import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DATA_DIR = path.resolve(ROOT_DIR, 'public', 'data');
const API_DATA_DIR = path.resolve(ROOT_DIR, 'data');
const API_STORE_PATH = path.resolve(API_DATA_DIR, 'api_catalog.json');

export type BeautyUniverse = 'makeup' | 'skincare';

export interface LocalizedText {
  fr: string;
  ar: string;
  en: string;
}

export interface ProductShade {
  id: string;
  name: string;
  hex: string;
}

export interface BeautyProduct {
  id: string;
  sku: string;
  name: LocalizedText;
  universe: BeautyUniverse;
  categoryId: string;
  brandId: string;
  brandName?: string;
  price: number;
  stock: number;
  volume: string;
  modelType: string;
  featured: boolean;
  rating: number;
  posterImage: string;
  hoverImage: string;
  shades: ProductShade[];
  description: LocalizedText;
  ingredients: LocalizedText;
  usage: LocalizedText;
  benefits: string[];
}

export interface ExternalBeautyProduct {
  id: string;
  externalId: string;
  source: string;
  universe: BeautyUniverse;
  title: string;
  brand: string;
  category: string;
  description: string;
  priceUsd: number;
  madPrice: number;
  rating: number;
  previewImage: string;
  images: string[];
  thumbnail: string;
  tags: string[];
  sku: string;
  productColors: ProductShade[];
}

interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

export const USD_TO_MAD_RATE = 10;
const EXTERNAL_CACHE_TTL_MS = 5 * 60 * 1000;
const FETCH_TIMEOUT_MS = 7000;

const DEFAULT_FALLBACK_IMAGES: Record<BeautyUniverse, string> = {
  skincare: '/src/assets/images/skincare_serum_editorial_1797450151132.jpg',
  makeup: '/src/assets/images/makeup_lipstick_editorial_1797450151094.jpg',
};

// Fixed allowlisted external API origins (no user-controlled URLs)
const MAKEUP_API_URL = 'https://makeup-api.herokuapp.com/api/v1/products.json?brand=maybelline';
const DUMMYJSON_BEAUTY_URL = 'https://dummyjson.com/products/category/beauty?limit=30';
const DUMMYJSON_SKINCARE_URL = 'https://dummyjson.com/products/category/skin-care?limit=30';
const OPEN_BEAUTY_FACTS_SKINCARE_URL =
  'https://world.openbeautyfacts.org/cgi/search.pl?search_terms=facial+serum+cream&search_simple=1&action=process&json=1&page_size=24';

const ALLOWED_SORTS = new Set(['featured', 'price_asc', 'price_desc', 'rating_desc', 'name_asc']);
const ALLOWED_MODEL_TYPES = new Set([
  'serum',
  'cream',
  'pump',
  'elixir',
  'lipstick',
  'palette',
  'mascara',
  'pencil',
  'brush',
  'tube',
  'mist',
  'guasha',
  'perfume',
  'compact',
  'nailpolish',
]);

const externalCache = new Map<BeautyUniverse, CacheEntry<{ source: string; items: ExternalBeautyProduct[] }>>();
const makeupHdImageById = new Map<string, string>();
let makeupWarmInFlight = false;

const HTML_ENTITY_MAP: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&rsquo;': '’',
  '&lsquo;': '‘',
  '&rdquo;': '”',
  '&ldquo;': '“',
  '&nbsp;': ' ',
  '&ndash;': '–',
  '&mdash;': '—',
  '&reg;': '®',
  '&trade;': '™',
  '&eacute;': 'é',
  '&egrave;': 'è',
  '&ecirc;': 'ê',
  '&agrave;': 'à',
  '&ccedil;': 'ç',
};

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&[a-zA-Z0-9]+;/g, (entity) => HTML_ENTITY_MAP[entity.toLowerCase()] ?? entity);
}

/**
 * Upgrades known low-resolution API thumbnail URLs to their full-resolution originals:
 * - Cloudfront (makeup-api): strips `_ra,w158,h184_pa,w158,h184` to get full RGBA transparent PNG
 * - Open Beauty Facts: upgrades `.400.jpg` / `.200.jpg` / `.100.jpg` to `.full.jpg`
 */
export function upgradeExternalImageUrl(parsed: URL): URL {
  const host = parsed.hostname.toLowerCase();
  const upgraded = new URL(parsed.toString());
  if (host === 'd3t32hsnjxo7q6.cloudfront.net') {
    upgraded.pathname = upgraded.pathname.replace(/_ra,w\d+,h\d+_pa,w\d+,h\d+/i, '');
  } else if (host === 'images.openbeautyfacts.org') {
    upgraded.pathname = upgraded.pathname.replace(/\.(100|200|400)\.jpg$/i, '.full.jpg');
  }
  return upgraded;
}

/**
 * Looks up a full-resolution Cloudfront RGBA PNG for legacy Makeup API S3 thumbnail URLs
 * (`.../api_featured_images/000/000/{id}/original/...`) already stored in local catalogs.
 */
export function resolveLegacyMakeupHdImage(parsed: URL): URL | null {
  if (parsed.hostname.toLowerCase() !== 's3.amazonaws.com') return null;
  const match = parsed.pathname.match(/\/donovanbailey\/products\/api_featured_images\/\d+\/\d+\/(\d+)\//i);
  if (!match) return null;
  const rawId = String(Number(match[1]));
  const mapped = makeupHdImageById.get(rawId) || makeupHdImageById.get(match[1]);
  if (mapped) {
    return isAllowedProxyImageUrl(mapped);
  }
  if (!makeupWarmInFlight) {
    makeupWarmInFlight = true;
    fetchExternalMakeup(false)
      .catch(() => {})
      .finally(() => {
        makeupWarmInFlight = false;
      });
  }
  return null;
}

function safeReadJsonFile<T>(baseDir: string, fileName: string, fallback: T): T {
  try {
    const resolved = path.resolve(baseDir, fileName);
    if (!resolved.startsWith(baseDir + path.sep)) {
      return fallback;
    }
    if (!fs.existsSync(resolved)) {
      return fallback;
    }
    const raw = fs.readFileSync(resolved, 'utf8');
    return JSON.parse(raw) as T;
  } catch (err) {
    console.error(`[beautyApi] Failed reading ${fileName}:`, err);
    return fallback;
  }
}

export function sanitizeImageUrl(url: unknown, universe: BeautyUniverse): string {
  const fallback = DEFAULT_FALLBACK_IMAGES[universe];
  if (typeof url !== 'string') return fallback;
  const trimmed = url.trim();
  if (!trimmed) return fallback;

  // Allow local Vite asset paths and same-origin image proxy URLs
  if (
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('/api/image-proxy?')
  ) {
    return trimmed;
  }
  // Upgrade protocol-relative URLs to https
  const candidate = trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return fallback;
  }
  return fallback;
}

const PROXY_ALLOWED_HOSTS = new Set([
  's3.amazonaws.com',
  'cdn.dummyjson.com',
  'images.openbeautyfacts.org',
  'd3t32hsnjxo7q6.cloudfront.net',
]);

export function isAllowedProxyImageUrl(rawUrl: string): URL | null {
  try {
    const normalized = rawUrl.trim().startsWith('//') ? `https:${rawUrl.trim()}` : rawUrl.trim();
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    parsed.protocol = 'https:';
    const host = parsed.hostname.toLowerCase();
    if (!PROXY_ALLOWED_HOSTS.has(host)) return null;
    if (host === 's3.amazonaws.com' && !parsed.pathname.startsWith('/donovanbailey/')) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function getFallbackAssetPath(universe: BeautyUniverse): string {
  const filename =
    universe === 'makeup'
      ? 'makeup_lipstick_editorial_1797450151094.jpg'
      : 'skincare_serum_editorial_1797450151132.jpg';
  return path.resolve(ROOT_DIR, 'src', 'assets', 'images', filename);
}

export function toProxiedImageUrl(rawUrl: unknown, universe: BeautyUniverse): string {
  const sanitized = sanitizeImageUrl(rawUrl, universe);
  if (sanitized.startsWith('/src/assets/') || sanitized.startsWith('/assets/')) {
    return sanitized;
  }
  const allowed = isAllowedProxyImageUrl(sanitized);
  if (!allowed) {
    return DEFAULT_FALLBACK_IMAGES[universe];
  }
  const upgraded = upgradeExternalImageUrl(allowed);
  return `/api/image-proxy?url=${encodeURIComponent(upgraded.toString())}&universe=${universe}`;
}

function sanitizeHexColor(hex: unknown, fallback: string): string {
  if (typeof hex !== 'string') return fallback;
  const trimmed = hex.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed : fallback;
}

function cleanPlainText(value: unknown, maxLen = 600): string {
  if (typeof value !== 'string') return '';
  return decodeHtmlEntities(value.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function getSeedCatalog() {
  const products = safeReadJsonFile<BeautyProduct[]>(PUBLIC_DATA_DIR, 'products.json', []);
  const categories = safeReadJsonFile<Array<Record<string, unknown>>>(PUBLIC_DATA_DIR, 'categories.json', []);
  const brands = safeReadJsonFile<Array<Record<string, unknown>>>(PUBLIC_DATA_DIR, 'brands.json', []);
  return { products, categories, brands };
}

export function loadProductsStore(): BeautyProduct[] {
  try {
    if (fs.existsSync(API_STORE_PATH) && API_STORE_PATH.startsWith(API_DATA_DIR + path.sep)) {
      const raw = fs.readFileSync(API_STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as BeautyProduct[];
    }
  } catch (err) {
    console.error('[beautyApi] Failed reading API store, falling back to seed:', err);
  }
  return getSeedCatalog().products;
}

export function saveProductsStore(items: BeautyProduct[]): boolean {
  try {
    if (!API_STORE_PATH.startsWith(API_DATA_DIR + path.sep)) {
      return false;
    }
    if (!fs.existsSync(API_DATA_DIR)) {
      fs.mkdirSync(API_DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(API_STORE_PATH, JSON.stringify(items, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error('[beautyApi] Failed saving API store:', err);
    return false;
  }
}

export function getUniverseMeta(universe: BeautyUniverse) {
  const allProducts = loadProductsStore().filter((p) => p.universe === universe);
  const { categories, brands } = getSeedCatalog();
  const universeCategories = categories.filter((c) => c.universe === universe);
  const universeBrands = brands.filter((b) => b.universe === universe);

  const prices = allProducts.map((p) => Number(p.price) || 0).filter((n) => n > 0);
  const minPrice = prices.length ? Math.min(...prices) : 0;
  const maxPrice = prices.length ? Math.max(...prices) : 0;
  const inStockCount = allProducts.filter((p) => Number(p.stock) > 0).length;

  return {
    api: universe,
    endpointBase: `/api/${universe}`,
    endpoints: {
      list: `/api/${universe}`,
      detail: `/api/${universe}/:id`,
      meta: `/api/${universe}/meta`,
      external: `/api/${universe}/external`,
    },
    externalSources:
      universe === 'makeup'
        ? ['Makeup API (makeup-api.herokuapp.com)', 'DummyJSON Beauty (fallback)']
        : ['DummyJSON Skin-Care', 'Open Beauty Facts (enrichment)'],
    stats: {
      totalProducts: allProducts.length,
      inStockCount,
      categoriesCount: universeCategories.length,
      brandsCount: universeBrands.length,
      minPriceMad: minPrice,
      maxPriceMad: maxPrice,
    },
    categories: universeCategories,
    brands: universeBrands,
  };
}

export interface QueryOptions {
  search?: unknown;
  category?: unknown;
  brand?: unknown;
  maxPrice?: unknown;
  featured?: unknown;
  sort?: unknown;
  limit?: unknown;
  offset?: unknown;
}

export function queryUniverseProducts(universe: BeautyUniverse, query: QueryOptions) {
  const { brands } = getSeedCatalog();
  const brandNameMap = new Map(
    brands.map((b) => [String(b.id), String(b.name || '')])
  );

  let items = loadProductsStore().filter((p) => p.universe === universe);

  const search = typeof query.search === 'string' ? query.search.trim().toLowerCase() : '';
  const category = typeof query.category === 'string' ? query.category.trim() : '';
  const brand = typeof query.brand === 'string' ? query.brand.trim() : '';
  const maxPriceRaw = Number(query.maxPrice);
  const hasMaxPrice = Number.isFinite(maxPriceRaw) && maxPriceRaw > 0;
  const featuredOnly = query.featured === 'true' || query.featured === '1';
  const sort = typeof query.sort === 'string' && ALLOWED_SORTS.has(query.sort) ? query.sort : 'featured';

  if (search) {
    items = items.filter((p) => {
      const haystack = [
        p.sku,
        p.name?.fr,
        p.name?.en,
        p.name?.ar,
        p.description?.fr,
        p.description?.en,
        brandNameMap.get(p.brandId) || '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(search);
    });
  }

  if (category && category !== 'all') {
    items = items.filter((p) => p.categoryId === category);
  }

  if (brand && brand !== 'all') {
    items = items.filter(
      (p) =>
        p.brandId === brand ||
        (brandNameMap.get(p.brandId) || '').toLowerCase() === brand.toLowerCase()
    );
  }

  if (hasMaxPrice) {
    items = items.filter((p) => Number(p.price) <= maxPriceRaw);
  }

  if (featuredOnly) {
    items = items.filter((p) => Boolean(p.featured));
  }

  switch (sort) {
    case 'price_asc':
      items.sort((a, b) => Number(a.price) - Number(b.price));
      break;
    case 'price_desc':
      items.sort((a, b) => Number(b.price) - Number(a.price));
      break;
    case 'rating_desc':
      items.sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0));
      break;
    case 'name_asc':
      items.sort((a, b) => (a.name?.fr || '').localeCompare(b.name?.fr || ''));
      break;
    case 'featured':
    default:
      items.sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
      break;
  }

  const total = items.length;
  const parsedLimit = Number(query.limit);
  const parsedOffset = Number(query.offset);
  const offset = Number.isFinite(parsedOffset) && parsedOffset >= 0 ? Math.floor(parsedOffset) : 0;
  const limit =
    Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(100, Math.floor(parsedLimit)) : total || 50;

  const paged = items.slice(offset, offset + limit).map((item) => ({
    ...item,
    brandName: brandNameMap.get(item.brandId) || 'Maison Rosée',
  }));

  return {
    api: universe,
    source: 'rosee-catalog',
    total,
    count: paged.length,
    offset,
    limit,
    items: paged,
  };
}

export function getUniverseProductById(universe: BeautyUniverse, id: string): BeautyProduct | null {
  const cleanId = id.trim();
  if (!cleanId) return null;
  const matched = loadProductsStore().find((p) => p.universe === universe && p.id === cleanId);
  return matched || null;
}

export function validateProductPayload(
  rawBody: unknown,
  universe: BeautyUniverse,
  isPartial = false
): { valid: true; data: Partial<BeautyProduct> } | { valid: false; error: string } {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return { valid: false, error: 'Payload must be a JSON object.' };
  }

  const body = rawBody as Record<string, unknown>;
  const data: Partial<BeautyProduct> = { universe };

  if (!isPartial || body.sku !== undefined) {
    const sku = cleanPlainText(body.sku, 40);
    if (!sku || sku.length < 3) {
      return { valid: false, error: 'SKU is required (min 3 characters).' };
    }
    data.sku = sku;
  }

  if (!isPartial || body.name !== undefined) {
    if (typeof body.name === 'string') {
      const text = cleanPlainText(body.name, 140);
      if (!text) return { valid: false, error: 'Product name is required.' };
      data.name = { fr: text, en: text, ar: text };
    } else if (body.name && typeof body.name === 'object') {
      const n = body.name as Record<string, unknown>;
      const fr = cleanPlainText(n.fr || n.en || n.ar, 140);
      if (!fr) return { valid: false, error: 'Product name (fr) is required.' };
      data.name = {
        fr,
        en: cleanPlainText(n.en || fr, 140) || fr,
        ar: cleanPlainText(n.ar || fr, 140) || fr,
      };
    } else {
      return { valid: false, error: 'Product name is required.' };
    }
  }

  if (!isPartial || body.price !== undefined) {
    const price = Number(body.price);
    if (!Number.isFinite(price) || price <= 0 || price > 100000) {
      return { valid: false, error: 'Price must be a positive number.' };
    }
    data.price = Math.round(price * 100) / 100;
  }

  if (!isPartial || body.stock !== undefined) {
    const stock = Number(body.stock ?? 10);
    if (!Number.isFinite(stock) || stock < 0 || stock > 100000) {
      return { valid: false, error: 'Stock must be zero or positive.' };
    }
    data.stock = Math.floor(stock);
  }

  if (!isPartial || body.categoryId !== undefined) {
    const defaultCat = universe === 'makeup' ? 'cat-lips' : 'cat-serums';
    data.categoryId = cleanPlainText(body.categoryId || defaultCat, 64) || defaultCat;
  }

  if (!isPartial || body.brandId !== undefined) {
    const defaultBrand = universe === 'makeup' ? 'brand-velours' : 'brand-rosee';
    data.brandId = cleanPlainText(body.brandId || defaultBrand, 64) || defaultBrand;
  }

  if (body.volume !== undefined || !isPartial) {
    data.volume = cleanPlainText(body.volume || (universe === 'skincare' ? '50 ml' : '4.5 g'), 32);
  }

  if (body.modelType !== undefined || !isPartial) {
    const requested = cleanPlainText(body.modelType, 24);
    const fallbackModel = universe === 'makeup' ? 'lipstick' : 'serum';
    data.modelType = ALLOWED_MODEL_TYPES.has(requested) ? requested : fallbackModel;
  }

  if (body.featured !== undefined || !isPartial) {
    data.featured = Boolean(body.featured);
  }

  if (body.rating !== undefined || !isPartial) {
    const rating = Number(body.rating ?? 4.7);
    data.rating = Number.isFinite(rating) ? Math.min(5, Math.max(1, Math.round(rating * 10) / 10)) : 4.7;
  }

  if (body.posterImage !== undefined || !isPartial) {
    data.posterImage = sanitizeImageUrl(body.posterImage, universe);
  }

  if (body.hoverImage !== undefined || !isPartial) {
    data.hoverImage = sanitizeImageUrl(body.hoverImage || data.posterImage, universe);
  }

  if (body.description !== undefined || !isPartial) {
    const fallbackDesc = data.name?.fr || '';
    if (typeof body.description === 'string') {
      const desc = cleanPlainText(body.description, 800) || fallbackDesc;
      data.description = { fr: desc, en: desc, ar: desc };
    } else if (body.description && typeof body.description === 'object') {
      const d = body.description as Record<string, unknown>;
      const fr = cleanPlainText(d.fr || d.en || d.ar || fallbackDesc, 800);
      data.description = {
        fr,
        en: cleanPlainText(d.en || fr, 800),
        ar: cleanPlainText(d.ar || fr, 800),
      };
    } else {
      data.description = { fr: fallbackDesc, en: fallbackDesc, ar: fallbackDesc };
    }
  }

  if (body.ingredients !== undefined || !isPartial) {
    const fallbackIng =
      universe === 'skincare'
        ? 'Rosa Damascena Flower Water, Plant Squalane.'
        : 'Pigments minéraux purs, Huile d’argan.';
    if (typeof body.ingredients === 'string') {
      const text = cleanPlainText(body.ingredients, 600) || fallbackIng;
      data.ingredients = { fr: text, en: text, ar: text };
    } else if (body.ingredients && typeof body.ingredients === 'object') {
      const ing = body.ingredients as Record<string, unknown>;
      const fr = cleanPlainText(ing.fr || ing.en || fallbackIng, 600);
      data.ingredients = {
        fr,
        en: cleanPlainText(ing.en || fr, 600),
        ar: cleanPlainText(ing.ar || fr, 600),
      };
    } else {
      data.ingredients = { fr: fallbackIng, en: fallbackIng, ar: fallbackIng };
    }
  }

  if (body.usage !== undefined || !isPartial) {
    const fallbackUsage =
      universe === 'skincare'
        ? 'Appliquer matin et soir sur peau propre.'
        : 'Appliquer délicatement selon l’intensité souhaitée.';
    if (typeof body.usage === 'string') {
      const text = cleanPlainText(body.usage, 600) || fallbackUsage;
      data.usage = { fr: text, en: text, ar: text };
    } else if (body.usage && typeof body.usage === 'object') {
      const u = body.usage as Record<string, unknown>;
      const fr = cleanPlainText(u.fr || u.en || fallbackUsage, 600);
      data.usage = {
        fr,
        en: cleanPlainText(u.en || fr, 600),
        ar: cleanPlainText(u.ar || fr, 600),
      };
    } else {
      data.usage = { fr: fallbackUsage, en: fallbackUsage, ar: fallbackUsage };
    }
  }

  if (body.shades !== undefined || !isPartial) {
    const defaultHex = universe === 'makeup' ? '#B3123F' : '#E8C4C0';
    if (Array.isArray(body.shades) && body.shades.length > 0) {
      data.shades = body.shades.slice(0, 12).map((sh, idx) => {
        const s = (sh || {}) as Record<string, unknown>;
        return {
          id: cleanPlainText(s.id || `shade-${idx + 1}`, 40),
          name: cleanPlainText(s.name || `Nuance ${idx + 1}`, 60),
          hex: sanitizeHexColor(s.hex, defaultHex),
        };
      });
    } else {
      data.shades = [{ id: 'default-shade', name: data.name?.fr || 'Original', hex: defaultHex }];
    }
  }

  if (body.benefits !== undefined || !isPartial) {
    if (Array.isArray(body.benefits) && body.benefits.length > 0) {
      data.benefits = body.benefits.slice(0, 6).map((b) => cleanPlainText(b, 80)).filter(Boolean);
    } else {
      data.benefits =
        universe === 'skincare' ? ['Formule botanique', 'Haute tolérance'] : ['Pigment pur', 'Longue tenue'];
    }
  }

  return { valid: true, data };
}

async function fetchJsonWithTimeout(url: string, timeoutMs = FETCH_TIMEOUT_MS): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'RoseeBeautyStore/1.0',
      },
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

function isSkincareText(text: string): boolean {
  return /(serum|cream|moistur|cleanser|toner|lotion|spf|sunscreen|mask|hydrat|soin|balm|gel|exfoliat|micellar|hyaluronic|retinol|niacinamide|eye contour|night)/i.test(
    text
  );
}

function isMakeupText(text: string): boolean {
  return /(lipstick|lip|gloss|mascara|eyeshadow|shadow|palette|blush|foundation|concealer|powder|highlighter|eyeliner|liner|brow|bronzer|primer|nail|polish|brush|kohl)/i.test(
    text
  );
}

function mapLocalProductsToExternal(universe: BeautyUniverse): ExternalBeautyProduct[] {
  const { products, brands } = getSeedCatalog();
  const brandNameMap = new Map(brands.map((b) => [String(b.id), String(b.name || '')]));

  return products
    .filter((p) => p.universe === universe)
    .map((p) => ({
      id: `${universe}-local-${p.id}`,
      externalId: p.id,
      source: 'rosee-catalog',
      universe,
      title: p.name?.fr || p.name?.en || p.sku,
      brand: brandNameMap.get(p.brandId) || 'Maison Rosée',
      category: p.categoryId,
      description: p.description?.fr || p.description?.en || '',
      priceUsd: Math.max(5, Math.round((Number(p.price) / USD_TO_MAD_RATE) * 100) / 100),
      madPrice: Number(p.price) || 100,
      rating: Number(p.rating) || 4.8,
      previewImage: sanitizeImageUrl(p.posterImage, universe),
      images: [sanitizeImageUrl(p.posterImage, universe), sanitizeImageUrl(p.hoverImage, universe)],
      thumbnail: sanitizeImageUrl(p.posterImage, universe),
      tags: Array.isArray(p.benefits) ? p.benefits : [universe],
      sku: p.sku,
      productColors: Array.isArray(p.shades) ? p.shades : [],
    }));
}

function normalizeDummyJsonItem(item: Record<string, unknown>, universe: BeautyUniverse, categorySlug: string): ExternalBeautyProduct {
  const rawImages = Array.isArray(item.images) ? item.images : [];
  const primaryImage = toProxiedImageUrl(rawImages[0] || item.thumbnail, universe);
  const images = rawImages
    .map((img) => toProxiedImageUrl(img, universe))
    .filter(Boolean);
  if (images.length === 0) images.push(primaryImage);

  const priceUsd = Math.max(1, Number(item.price) || 15);
  const tags = Array.isArray(item.tags) ? item.tags.map((t) => cleanPlainText(t, 40)).filter(Boolean) : [categorySlug];
  const extId = String(item.id ?? '');

  return {
    id: `${universe}-dj-${extId}`,
    externalId: `dj-${extId}`,
    source: `dummyjson:${categorySlug}`,
    universe,
    title: cleanPlainText(item.title, 140) || 'Produit',
    brand: cleanPlainText(item.brand, 80) || 'Maison Internationale',
    category: categorySlug,
    description: cleanPlainText(item.description, 600),
    priceUsd: Math.round(priceUsd * 100) / 100,
    madPrice: Math.max(10, Math.round(priceUsd * USD_TO_MAD_RATE)),
    rating: Number(item.rating) || 4.5,
    previewImage: primaryImage,
    images,
    thumbnail: toProxiedImageUrl(item.thumbnail || primaryImage, universe),
    tags,
    sku: cleanPlainText(item.sku, 40) || `${universe.slice(0, 2).toUpperCase()}-DJ-${extId}`,
    productColors: [
      {
        id: `shade-${extId}`,
        name: cleanPlainText(item.title, 30) || 'Signature',
        hex: universe === 'makeup' ? '#B3123F' : '#E8C4C0',
      },
    ],
  };
}

export async function fetchExternalMakeup(forceRefresh = false): Promise<{ source: string; items: ExternalBeautyProduct[] }> {
  const cached = externalCache.get('makeup');
  if (!forceRefresh && cached && Date.now() - cached.timestamp < EXTERNAL_CACHE_TTL_MS) {
    return cached.data;
  }

  const results: ExternalBeautyProduct[] = [];
  const seenTitles = new Set<string>();
  const usedSources: string[] = [];

  // 1. Crisp studio packshots from DummyJSON Beauty (makeup-only filter)
  try {
    const raw = (await fetchJsonWithTimeout(DUMMYJSON_BEAUTY_URL)) as { products?: Array<Record<string, unknown>> };
    const list = Array.isArray(raw?.products) ? raw.products : [];
    let addedFromDummy = 0;
    for (const item of list) {
      if (addedFromDummy >= 10) break;
      const title = cleanPlainText(item.title, 140);
      const text = `${title} ${cleanPlainText(item.description, 300)} ${Array.isArray(item.tags) ? item.tags.join(' ') : ''}`;
      if (!isMakeupText(text) && isSkincareText(text)) continue;
      if (!title || seenTitles.has(title.toLowerCase())) continue;

      seenTitles.add(title.toLowerCase());
      results.push(normalizeDummyJsonItem(item, 'makeup', 'beauty'));
      addedFromDummy += 1;
    }
    if (addedFromDummy > 0) usedSources.push('dummyjson.com/beauty');
  } catch (err) {
    console.warn('[beautyApi] DummyJSON beauty unavailable:', (err as Error).message);
  }

  // 2. Dedicated Makeup API (makeup-api.herokuapp.com) — prefer full RGBA Cloudfront PNG over 158x184 S3 thumbnail
  try {
    const raw = await fetchJsonWithTimeout(MAKEUP_API_URL);
    if (Array.isArray(raw)) {
      let addedFromMkApi = 0;
      for (const entry of raw) {
        const item = entry as Record<string, unknown>;
        const rawId = String(item.id ?? '').trim();

        // Populate HD lookup map for legacy S3 URLs even if we cap the list
        const preferredRaw = sanitizeImageUrl(item.image_link || item.api_featured_image, 'makeup');
        const preferredAllowed = isAllowedProxyImageUrl(preferredRaw);
        const preferredUpgraded = preferredAllowed ? upgradeExternalImageUrl(preferredAllowed).toString() : '';
        if (rawId && preferredUpgraded && preferredUpgraded.includes('d3t32hsnjxo7q6.cloudfront.net')) {
          makeupHdImageById.set(rawId, preferredUpgraded);
        }

        if (addedFromMkApi >= 20) continue;
        const title = cleanPlainText(item.name, 140);
        const priceNum = Number(item.price);
        if (!title || !Number.isFinite(priceNum) || priceNum <= 0) continue;
        const key = title.toLowerCase();
        if (seenTitles.has(key)) continue;

        if (preferredRaw === DEFAULT_FALLBACK_IMAGES.makeup && !item.image_link && !item.api_featured_image) continue;
        const img = toProxiedImageUrl(preferredRaw, 'makeup');

        const rawColors = Array.isArray(item.product_colors) ? item.product_colors : [];
        const shades: ProductShade[] = rawColors.slice(0, 6).map((c, idx) => {
          const color = (c || {}) as Record<string, unknown>;
          return {
            id: `mk-${rawId}-c${idx}`,
            name: cleanPlainText(color.colour_name, 40) || `Teinte ${idx + 1}`,
            hex: sanitizeHexColor(color.hex_value, '#B3123F'),
          };
        });

        const productType = cleanPlainText(item.product_type, 40) || 'makeup';
        const tags = Array.isArray(item.tag_list)
          ? item.tag_list.slice(0, 4).map((t) => cleanPlainText(t, 40)).filter(Boolean)
          : [productType];

        seenTitles.add(key);
        results.push({
          id: `makeup-mkapi-${rawId}`,
          externalId: `mkapi-${rawId}`,
          source: 'makeup-api',
          universe: 'makeup',
          title,
          brand: cleanPlainText(item.brand, 60).replace(/\b\w/g, (m) => m.toUpperCase()) || 'Maybelline',
          category: productType.replace(/_/g, ' '),
          description: cleanPlainText(item.description, 600) || title,
          priceUsd: Math.round(priceNum * 100) / 100,
          madPrice: Math.max(10, Math.round(priceNum * USD_TO_MAD_RATE)),
          rating: Number(item.rating) > 0 ? Number(item.rating) : 4.6,
          previewImage: img,
          images: [img],
          thumbnail: img,
          tags: tags.length > 0 ? tags : [productType],
          sku: `MK-API-${rawId.padStart(4, '0')}`,
          productColors:
            shades.length > 0 ? shades : [{ id: `mk-${rawId}-default`, name: 'Signature', hex: '#B3123F' }],
        });
        addedFromMkApi += 1;
      }
      if (addedFromMkApi > 0) usedSources.push('makeup-api.herokuapp.com');
    }
  } catch (err) {
    console.warn('[beautyApi] Makeup API unavailable:', (err as Error).message);
  }

  const payload =
    results.length > 0
      ? { source: usedSources.join(' + '), items: results }
      : { source: 'rosee-catalog (offline-fallback)', items: mapLocalProductsToExternal('makeup') };

  externalCache.set('makeup', { data: payload, timestamp: Date.now() });
  return payload;
}

export async function fetchExternalSkincare(forceRefresh = false): Promise<{ source: string; items: ExternalBeautyProduct[] }> {
  const cached = externalCache.get('skincare');
  if (!forceRefresh && cached && Date.now() - cached.timestamp < EXTERNAL_CACHE_TTL_MS) {
    return cached.data;
  }

  const results: ExternalBeautyProduct[] = [];
  const seenTitles = new Set<string>();
  const seenBaseTitles = new Set<string>();
  const seenImages = new Set<string>();
  const usedSources: string[] = [];

  // Primary: DummyJSON dedicated skin-care category (high-resolution studio WebP packshots)
  try {
    const raw = (await fetchJsonWithTimeout(DUMMYJSON_SKINCARE_URL)) as { products?: Array<Record<string, unknown>> };
    const list = Array.isArray(raw?.products) ? raw.products : [];
    for (const item of list) {
      const title = cleanPlainText(item.title, 140);
      if (!title || seenTitles.has(title.toLowerCase())) continue;
      seenTitles.add(title.toLowerCase());
      results.push(normalizeDummyJsonItem(item, 'skincare', 'skin-care'));
    }
    if (results.length > 0) usedSources.push('dummyjson.com/skin-care');
  } catch (err) {
    console.warn('[beautyApi] DummyJSON skin-care unavailable:', (err as Error).message);
  }

  // Secondary enrichment: Open Beauty Facts skincare search (upgraded to .full.jpg & deduplicated)
  try {
    const raw = (await fetchJsonWithTimeout(OPEN_BEAUTY_FACTS_SKINCARE_URL)) as {
      products?: Array<Record<string, unknown>>;
    };
    const list = Array.isArray(raw?.products) ? raw.products : [];
    let addedObFacts = 0;
    for (const item of list) {
      if (addedObFacts >= 12) break;
      const title = cleanPlainText(item.product_name_fr || item.product_name_en || item.product_name, 120);
      const imageUrl = item.image_front_url || item.image_url;
      if (!title || title.length < 5 || !imageUrl) continue;
      const key = title.toLowerCase();
      // Normalize variant phrases so identical photos ("With/Without Essential Oil") don't duplicate
      const baseTitle = key.replace(/\b(with|without|avec|sans)\s+essential\s+oils?\b/gi, '').replace(/\s+/g, ' ').trim();
      if (seenTitles.has(key) || seenBaseTitles.has(baseTitle)) continue;

      const rawSanitized = sanitizeImageUrl(imageUrl, 'skincare');
      if (rawSanitized === DEFAULT_FALLBACK_IMAGES.skincare) continue;
      const imageKey = rawSanitized.split('/').slice(-2).join('/').toLowerCase();
      if (seenImages.has(imageKey)) continue;

      const sanitizedImg = toProxiedImageUrl(rawSanitized, 'skincare');

      const brand = cleanPlainText(item.brands, 60).split(',')[0].trim() || 'Laboratoire Botanique';
      const code = cleanPlainText(item.code, 32) || String(addedObFacts + 1);
      const ingredientsText = cleanPlainText(
        item.ingredients_text_fr || item.ingredients_text_en || item.ingredients_text,
        500
      );
      const priceUsd = 18 + (addedObFacts % 7) * 6;

      seenTitles.add(key);
      seenBaseTitles.add(baseTitle);
      seenImages.add(imageKey);
      results.push({
        id: `skincare-obf-${code}`,
        externalId: `obf-${code}`,
        source: 'open-beauty-facts',
        universe: 'skincare',
        title,
        brand,
        category: 'skin-care',
        description: ingredientsText || `${brand} — ${title}`,
        priceUsd,
        madPrice: Math.round(priceUsd * USD_TO_MAD_RATE),
        rating: 4.5 + ((addedObFacts % 5) * 0.1),
        previewImage: sanitizedImg,
        images: [sanitizedImg],
        thumbnail: sanitizedImg,
        tags: ['skincare', 'open-beauty-facts'],
        sku: `SK-OBF-${code.slice(-6)}`,
        productColors: [{ id: `sk-obf-${code}`, name: 'Texture Pure', hex: '#E8C4C0' }],
      });
      addedObFacts += 1;
    }
    if (addedObFacts > 0) usedSources.push('world.openbeautyfacts.org');
  } catch (err) {
    console.warn('[beautyApi] Open Beauty Facts unavailable:', (err as Error).message);
  }

  // Supplement from DummyJSON beauty items that are actually skincare if list is small
  if (results.length < 6) {
    try {
      const raw = (await fetchJsonWithTimeout(DUMMYJSON_BEAUTY_URL)) as { products?: Array<Record<string, unknown>> };
      const list = Array.isArray(raw?.products) ? raw.products : [];
      for (const item of list) {
        const title = cleanPlainText(item.title, 140);
        const text = `${title} ${cleanPlainText(item.description, 300)} ${Array.isArray(item.tags) ? item.tags.join(' ') : ''}`;
        if (!isSkincareText(text)) continue;
        if (seenTitles.has(title.toLowerCase())) continue;
        seenTitles.add(title.toLowerCase());
        results.push(normalizeDummyJsonItem(item, 'skincare', 'skin-care'));
      }
    } catch {
      // ignore
    }
  }

  const payload =
    results.length > 0
      ? { source: usedSources.join(' + '), items: results }
      : { source: 'rosee-catalog (offline-fallback)', items: mapLocalProductsToExternal('skincare') };

  externalCache.set('skincare', { data: payload, timestamp: Date.now() });
  return payload;
}
