import {
  USD_TO_MAD_RATE,
  buildImportedProductId,
  importExternalProductsForUniverse,
} from './beautyImportHelper.js';

export const SKINCARE_API_BASE = '/api/skincare';
export { USD_TO_MAD_RATE };

function buildQueryString(params = {}) {
  // Même contrat de filtres que l'API make-up, appliqué au catalogue skincare.
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '' && value !== 'all') {
      sp.set(key, String(value));
    }
  });
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

/**
 * Fetches skincare products from the dedicated /api/skincare REST endpoint.
 */
export async function fetchSkincareCatalog(params = {}) {
  const res = await fetch(`${SKINCARE_API_BASE}${buildQueryString(params)}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

/**
 * Fetches metadata (categories, brands, stats, endpoints) from /api/skincare/meta.
 */
export async function fetchSkincareMeta() {
  const res = await fetch(`${SKINCARE_API_BASE}/meta`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

/**
 * Fetches a single skincare product by ID from /api/skincare/:id.
 */
export async function fetchSkincareProductById(id) {
  const res = await fetch(`${SKINCARE_API_BASE}/${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

/**
 * Fetches live normalized external skincare products via /api/skincare/external.
 */
export async function fetchExternalSkincareProducts({ refresh = false } = {}) {
  const query = refresh ? '?refresh=true' : '';
  const res = await fetch(`${SKINCARE_API_BASE}/external${query}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

/**
 * Returns the local catalog ID used to detect already-imported skincare items.
 */
export function getSkincareImportId(apiProduct) {
  return buildImportedProductId('skincare', apiProduct);
}

/**
 * Imports selected external skincare products into the local Rosée catalog.
 */
export function importSkincareProducts(selectedApiProducts = []) {
  return importExternalProductsForUniverse('skincare', selectedApiProducts);
}
