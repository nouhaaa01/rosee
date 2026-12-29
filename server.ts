import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express, { type NextFunction, type Request, type Response } from 'express';
import dotenv from 'dotenv';
import {
  type BeautyProduct,
  type BeautyUniverse,
  USD_TO_MAD_RATE,
  fetchExternalMakeup,
  fetchExternalSkincare,
  getFallbackAssetPath,
  getUniverseMeta,
  getUniverseProductById,
  isAllowedProxyImageUrl,
  loadProductsStore,
  queryUniverseProducts,
  resolveLegacyMakeupHdImage,
  saveProductsStore,
  upgradeExternalImageUrl,
  validateProductPayload,
} from './server/beautyApi.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const DIST_DIR = path.resolve(__dirname, 'dist');
const INDEX_HTML_PATH = path.resolve(DIST_DIR, 'index.html');

const API_DATA_DIR = path.resolve(__dirname, 'data');
const API_AUTH_PATH = path.resolve(API_DATA_DIR, 'api_auth.json');
const MAX_PROXY_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_CACHE_ENTRIES = 80;
const IMAGE_PROXY_TIMEOUT_MS = 8000;

interface StoredAuthHash {
  salt: string;
  hash: string;
  createdAt: string;
}

const imageProxyCache = new Map<string, { buffer: Buffer; contentType: string; cachedAt: number }>();

function safeCompareSecret(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function readStoredAuthHash(): StoredAuthHash | null {
  try {
    if (!API_AUTH_PATH.startsWith(API_DATA_DIR + path.sep)) return null;
    if (!fs.existsSync(API_AUTH_PATH)) return null;
    const raw = fs.readFileSync(API_AUTH_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredAuthHash>;
    if (typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
      return { salt: parsed.salt, hash: parsed.hash, createdAt: String(parsed.createdAt || '') };
    }
    return null;
  } catch {
    return null;
  }
}

function verifyClaimedKey(provided: string, stored: StoredAuthHash): boolean {
  try {
    const derived = crypto.scryptSync(provided, stored.salt, 64);
    const expected = Buffer.from(stored.hash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

/**
 * Protects server-side mutating endpoints (POST / PUT / DELETE).
 * Prefers ROSEE_API_ADMIN_KEY from process.env; otherwise checks the one-time
 * scrypt-hashed key saved via /api/admin-key/setup.
 */
function requireApiAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const configuredKey = (process.env.ROSEE_API_ADMIN_KEY || '').trim();
  const storedAuth = configuredKey ? null : readStoredAuthHash();

  if (!configuredKey && !storedAuth) {
    res.status(503).json({
      error: 'Write operations are not configured yet. Activate an API key on /admin/apis or set ROSEE_API_ADMIN_KEY.',
    });
    return;
  }

  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const headerKey = typeof req.headers['x-api-key'] === 'string' ? req.headers['x-api-key'].trim() : '';
  const provided = bearerToken || headerKey;

  const valid = configuredKey
    ? Boolean(provided) && safeCompareSecret(provided, configuredKey)
    : Boolean(provided && storedAuth) && verifyClaimedKey(provided, storedAuth as StoredAuthHash);

  if (!valid) {
    res.status(401).json({ error: 'Unauthorized: invalid or missing API key.' });
    return;
  }

  next();
}

function sendFallbackAsset(res: Response, universe: BeautyUniverse): void {
  const fallbackPath = getFallbackAssetPath(universe);
  if (fs.existsSync(fallbackPath)) {
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.sendFile(fallbackPath);
    return;
  }
  res.status(404).end();
}

/**
 * Builds a dedicated Express router strictly scoped to a single universe ('makeup' or 'skincare').
 */
function createUniverseRouter(universe: BeautyUniverse) {
  const router = express.Router();

  // Metadata, taxonomy, stats, and available endpoints
  router.get('/meta', (_req: Request, res: Response) => {
    res.json(getUniverseMeta(universe));
  });

  // External live API proxy (strictly scoped to makeup or skincare)
  router.get('/external', async (req: Request, res: Response) => {
    try {
      const forceRefresh = req.query.refresh === 'true' || req.query.refresh === '1';
      const payload =
        universe === 'makeup'
          ? await fetchExternalMakeup(forceRefresh)
          : await fetchExternalSkincare(forceRefresh);

      res.json({
        api: universe,
        source: payload.source,
        usdToMadRate: USD_TO_MAD_RATE,
        count: payload.items.length,
        items: payload.items,
      });
    } catch (err) {
      console.error(`[api/${universe}/external] Error:`, err);
      res.status(502).json({
        api: universe,
        error: `Failed to fetch external ${universe} products.`,
      });
    }
  });

  // Filterable product list for this universe
  router.get('/', (req: Request, res: Response) => {
    const result = queryUniverseProducts(universe, {
      search: req.query.search,
      category: req.query.category,
      brand: req.query.brand,
      maxPrice: req.query.maxPrice,
      featured: req.query.featured,
      sort: req.query.sort,
      limit: req.query.limit,
      offset: req.query.offset,
    });
    res.json(result);
  });

  // Single product lookup strictly inside this universe
  router.get('/:id', (req: Request, res: Response) => {
    const id = String(req.params.id || '').trim();
    if (!id || id.length > 80) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const product = getUniverseProductById(universe, id);
    if (!product) {
      res.status(404).json({ api: universe, error: `${universe} product not found.` });
      return;
    }
    res.json({ api: universe, item: product });
  });

  // Create a product in this universe (protected by ROSEE_API_ADMIN_KEY)
  router.post('/', requireApiAdminAuth, (req: Request, res: Response) => {
    const validation = validateProductPayload(req.body, universe, false);
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }
    const store = loadProductsStore();
    const prefix = universe === 'makeup' ? 'mk' : 'sk';
    const newId = `${prefix}-${Date.now().toString(36)}`;
    const created: BeautyProduct = {
      ...(validation.data as BeautyProduct),
      id: newId,
      universe,
    };
    const nextStore = [created, ...store];
    if (!saveProductsStore(nextStore)) {
      res.status(500).json({ error: 'Failed to persist product.' });
      return;
    }
    res.status(201).json({ api: universe, item: created });
  });

  // Update a product strictly within this universe (protected by ROSEE_API_ADMIN_KEY)
  router.put('/:id', requireApiAdminAuth, (req: Request, res: Response) => {
    const id = String(req.params.id || '').trim();
    if (!id || id.length > 80) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const validation = validateProductPayload(req.body, universe, true);
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }
    const store = loadProductsStore();
    const index = store.findIndex((p) => p.universe === universe && p.id === id);
    if (index === -1) {
      res.status(404).json({ api: universe, error: `${universe} product not found.` });
      return;
    }
    const updated: BeautyProduct = {
      ...store[index],
      ...validation.data,
      id,
      universe,
    };
    store[index] = updated;
    if (!saveProductsStore(store)) {
      res.status(500).json({ error: 'Failed to persist product update.' });
      return;
    }
    res.json({ api: universe, item: updated });
  });

  // Delete a product strictly within this universe (protected by ROSEE_API_ADMIN_KEY)
  router.delete('/:id', requireApiAdminAuth, (req: Request, res: Response) => {
    const id = String(req.params.id || '').trim();
    if (!id || id.length > 80) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const store = loadProductsStore();
    const index = store.findIndex((p) => p.universe === universe && p.id === id);
    if (index === -1) {
      res.status(404).json({ api: universe, error: `${universe} product not found.` });
      return;
    }
    store.splice(index, 1);
    if (!saveProductsStore(store)) {
      res.status(500).json({ error: 'Failed to delete product.' });
      return;
    }
    res.json({ api: universe, deleted: true, id });
  });

  return router;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Health & API index
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      apis: {
        makeup: '/api/makeup',
        skincare: '/api/skincare',
      },
    });
  });

  // One-time admin key status (never returns any secret or hash)
  app.get('/api/admin-key/status', (_req: Request, res: Response) => {
    const envConfigured = Boolean((process.env.ROSEE_API_ADMIN_KEY || '').trim());
    const stored = envConfigured ? null : readStoredAuthHash();
    res.json({
      configured: envConfigured || Boolean(stored),
      source: envConfigured ? 'env' : stored ? 'claimed' : 'none',
      canClaim: !envConfigured && !stored,
    });
  });

  // One-time atomic bootstrap route to hash & lock a user-chosen API admin key
  app.post('/api/admin-key/setup', (req: Request, res: Response) => {
    const envConfigured = Boolean((process.env.ROSEE_API_ADMIN_KEY || '').trim());
    if (envConfigured) {
      res.status(409).json({ error: 'ROSEE_API_ADMIN_KEY is already configured via environment.' });
      return;
    }
    if (readStoredAuthHash()) {
      res.status(409).json({ error: 'Admin API key has already been configured and locked.' });
      return;
    }

    const rawKey = typeof req.body?.key === 'string' ? req.body.key.trim() : '';
    if (rawKey.length < 8 || rawKey.length > 128) {
      res.status(400).json({ error: 'API key must be between 8 and 128 characters.' });
      return;
    }

    try {
      if (!API_AUTH_PATH.startsWith(API_DATA_DIR + path.sep)) {
        res.status(500).json({ error: 'Invalid auth storage path.' });
        return;
      }
      if (!fs.existsSync(API_DATA_DIR)) {
        fs.mkdirSync(API_DATA_DIR, { recursive: true });
      }
      const salt = crypto.randomBytes(16).toString('hex');
      const hash = crypto.scryptSync(rawKey, salt, 64).toString('hex');
      const record: StoredAuthHash = {
        salt,
        hash,
        createdAt: new Date().toISOString(),
      };
      // Atomic exclusive write guarantees one-time claim
      fs.writeFileSync(API_AUTH_PATH, JSON.stringify(record, null, 2), { encoding: 'utf8', flag: 'wx' });
      res.status(201).json({ configured: true, source: 'claimed', canClaim: false });
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === 'EEXIST') {
        res.status(409).json({ error: 'Admin API key has already been configured and locked.' });
        return;
      }
      res.status(500).json({ error: 'Failed to save API key.' });
    }
  });

  // Same-origin strictly allowlisted image proxy with HD upgrade & graceful fallback
  app.get('/api/image-proxy', async (req: Request, res: Response) => {
    const universe: BeautyUniverse = req.query.universe === 'makeup' ? 'makeup' : 'skincare';
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const parsed = isAllowedProxyImageUrl(rawUrl);

    if (!parsed) {
      sendFallbackAsset(res, universe);
      return;
    }

    const candidates: string[] = [];
    const legacyHd = resolveLegacyMakeupHdImage(parsed);
    if (legacyHd) candidates.push(legacyHd.toString());

    const upgraded = upgradeExternalImageUrl(parsed).toString();
    if (!candidates.includes(upgraded)) candidates.push(upgraded);

    const original = parsed.toString();
    if (!candidates.includes(original)) candidates.push(original);

    // If an Open Beauty Facts .full.jpg URL was passed directly and fails, fall back to .400.jpg
    if (parsed.hostname.toLowerCase() === 'images.openbeautyfacts.org' && /\.full\.jpg$/i.test(parsed.pathname)) {
      const thumb = new URL(original);
      thumb.pathname = thumb.pathname.replace(/\.full\.jpg$/i, '.400.jpg');
      const thumbStr = thumb.toString();
      if (!candidates.includes(thumbStr)) candidates.push(thumbStr);
    }

    for (const targetUrl of candidates) {
      const cached = imageProxyCache.get(targetUrl);
      if (cached) {
        res.setHeader('Content-Type', cached.contentType);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.send(cached.buffer);
        return;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), IMAGE_PROXY_TIMEOUT_MS);
      try {
        const upstream = await fetch(targetUrl, {
          signal: controller.signal,
          redirect: 'error',
          headers: {
            Accept: 'image/avif,image/webp,image/png,image/jpeg,*/*;q=0.5',
            'User-Agent': 'RoseeBeautyStore/1.0',
          },
        });
        if (!upstream.ok) continue;

        const contentType = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
        if (!contentType.startsWith('image/') || contentType === 'image/svg+xml') continue;

        const contentLength = Number(upstream.headers.get('content-length') || '0');
        if (contentLength > MAX_PROXY_IMAGE_BYTES) continue;

        const buffer = Buffer.from(await upstream.arrayBuffer());
        if (buffer.length === 0 || buffer.length > MAX_PROXY_IMAGE_BYTES) continue;

        if (imageProxyCache.size >= MAX_IMAGE_CACHE_ENTRIES) {
          const oldestKey = imageProxyCache.keys().next().value;
          if (oldestKey) imageProxyCache.delete(oldestKey);
        }
        imageProxyCache.set(targetUrl, { buffer, contentType, cachedAt: Date.now() });

        res.setHeader('Content-Type', contentType);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.send(buffer);
        return;
      } catch {
        // try next fallback candidate
      } finally {
        clearTimeout(timer);
      }
    }

    sendFallbackAsset(res, universe);
  });

  // Mount the two dedicated APIs
  app.use('/api/makeup', createUniverseRouter('makeup'));
  app.use('/api/skincare', createUniverseRouter('skincare'));

  // 404 handler for unknown /api routes
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({
      error: 'API route not found.',
      availableApis: ['/api/makeup', '/api/skincare'],
    });
  });

  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(DIST_DIR));
    app.get('*', (_req: Request, res: Response) => {
      if (fs.existsSync(INDEX_HTML_PATH)) {
        res.sendFile(INDEX_HTML_PATH);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Rosée server listening on http://localhost:${PORT}`);
    console.log(`  Make-up API  -> http://localhost:${PORT}/api/makeup`);
    console.log(`  Skincare API -> http://localhost:${PORT}/api/skincare`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
