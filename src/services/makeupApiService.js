import {
  USD_TO_MAD_RATE,
  buildImportedProductId,
  importExternalProductsForUniverse,
} from './beautyImportHelper.js';

export const MAKEUP_API_BASE = '/api/makeup';
export { USD_TO_MAD_RATE };

function buildQueryString(params = {}) {
  // Écarte les filtres non renseignés pour ne transmettre que les paramètres utiles au serveur.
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
 * Fetches make-up products from the dedicated /api/makeup REST endpoint.
 */
export async function fetchMakeupCatalog(params = {}) {
  const res = await fetch(`${MAKEUP_API_BASE}${buildQueryString(params)}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

/**
 * Fetches metadata (categories, brands, stats, endpoints) from /api/makeup/meta.
 */
export async function fetchMakeupMeta() {
  const res = await fetch(`${MAKEUP_API_BASE}/meta`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

/**
 * Fetches a single make-up product by ID from /api/makeup/:id.
 */
export async function fetchMakeupProductById(id) {
  const res = await fetch(`${MAKEUP_API_BASE}/${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

/**
 * Fetches live normalized external make-up products via /api/makeup/external.
 */
export async function fetchExternalMakeupProducts({ refresh = false } = {}) {
  const query = refresh ? '?refresh=true' : '';
  const res = await fetch(`${MAKEUP_API_BASE}/external${query}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

/**
 * Returns the local catalog ID used to detect already-imported make-up items.
 */
export function getMakeupImportId(apiProduct) {
  return buildImportedProductId('makeup', apiProduct);
}

/**
 * Imports selected external make-up products into the local Rosée catalog.
 */
export function importMakeupProducts(selectedApiProducts = []) {
  return importExternalProductsForUniverse('makeup', selectedApiProducts);
}
