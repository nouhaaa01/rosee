export const FALLBACK_PRODUCT_IMAGES = {
  skincare: '/src/assets/images/skincare_serum_editorial_1797450151132.jpg',
  makeup: '/src/assets/images/makeup_lipstick_editorial_1797450151094.jpg',
};

const PROXY_IMAGE_HOSTS = new Set([
  's3.amazonaws.com',
  'cdn.dummyjson.com',
  'images.openbeautyfacts.org',
  'd3t32hsnjxo7q6.cloudfront.net',
]);

export function getFallbackProductImage(universe) {
  return universe === 'makeup'
    ? FALLBACK_PRODUCT_IMAGES.makeup
    : FALLBACK_PRODUCT_IMAGES.skincare;
}

/**
 * Upgrades known low-resolution API thumbnail URLs to full resolution:
 * - Cloudfront (makeup-api): strips `_ra,w158,h184_pa,w158,h184` to unlock full RGBA PNG
 * - Open Beauty Facts: upgrades `.100/.200/.400.jpg` to `.full.jpg`
 */
function upgradeKnownApiImageUrl(parsed) {
  const host = parsed.hostname.toLowerCase();
  if (host === 'd3t32hsnjxo7q6.cloudfront.net') {
    parsed.pathname = parsed.pathname.replace(/_ra,w\d+,h\d+_pa,w\d+,h\d+/i, '');
  } else if (host === 'images.openbeautyfacts.org') {
    parsed.pathname = parsed.pathname.replace(/\.(100|200|400)\.jpg$/i, '.full.jpg');
  }
  return parsed;
}

/**
 * Normalizes product image URLs and routes supported external hosts through the
 * same-origin /api/image-proxy endpoint to avoid CORS/hotlink failures.
 */
export function resolveProductImage(rawUrl, universe = 'skincare') {
  const fallback = getFallbackProductImage(universe);
  if (typeof rawUrl !== 'string') return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed) return fallback;

  // Already local, blob, or uploaded data image
  if (
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }

  // Already proxied — upgrade the nested target URL if it points to a known thumbnail
  if (trimmed.startsWith('/api/image-proxy?')) {
    try {
      const dummy = new URL(trimmed, 'http://local');
      const inner = dummy.searchParams.get('url');
      if (inner) {
        const innerParsed = upgradeKnownApiImageUrl(new URL(inner));
        dummy.searchParams.set('url', innerParsed.toString());
        return `${dummy.pathname}${dummy.search}`;
      }
    } catch {
      // keep trimmed
    }
    return trimmed;
  }

  const normalized = trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
  try {
    const parsed = upgradeKnownApiImageUrl(new URL(normalized));
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return fallback;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      PROXY_IMAGE_HOSTS.has(host) &&
      (host !== 's3.amazonaws.com' || parsed.pathname.startsWith('/donovanbailey/'))
    ) {
      const safeUniverse = universe === 'makeup' ? 'makeup' : 'skincare';
      return `/api/image-proxy?url=${encodeURIComponent(parsed.toString())}&universe=${safeUniverse}`;
    }
    return parsed.toString();
  } catch {
    return fallback;
  }
}

/**
 * Safe one-time onError handler that swaps broken product photos to the
 * matching local Rosée editorial image.
 */
export function handleProductImageError(event, universe = 'skincare') {
  const img = event?.currentTarget;
  if (!img || img.dataset.fallbackApplied === '1') return;
  img.dataset.fallbackApplied = '1';
  img.src = getFallbackProductImage(universe);
}

/**
 * Returns true for products imported from external beauty APIs (/api/makeup, /api/skincare)
 * so the app can render a crisp editorial product card without 3D cutout animation.
 */
export function isApiImportedProduct(product) {
  if (!product) return false;
  const id = String(product.id || '');
  const sku = String(product.sku || '');
  const poster = String(product.posterImage || '');
  return (
    id.startsWith('api-') ||
    sku.includes('-API-') ||
    sku.startsWith('SK-OBF-') ||
    poster.startsWith('/api/image-proxy')
  );
}
