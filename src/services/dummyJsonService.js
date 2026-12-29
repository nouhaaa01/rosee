import { USD_TO_MAD_RATE } from './beautyImportHelper.js';
import {
  fetchExternalMakeupProducts,
  importMakeupProducts,
} from './makeupApiService.js';
import {
  fetchExternalSkincareProducts,
  importSkincareProducts,
} from './skincareApiService.js';

export { USD_TO_MAD_RATE };

/**
 * Compatibilité : agrège les deux APIs dédiées (/api/makeup/external et /api/skincare/external).
 */
export async function fetchBeautyProductsFromDummyJson() {
  const [makeupRes, skincareRes] = await Promise.all([
    fetchExternalMakeupProducts().catch(() => ({ items: [] })),
    fetchExternalSkincareProducts().catch(() => ({ items: [] })),
  ]);
  return [...(makeupRes.items || []), ...(skincareRes.items || [])];
}

/**
 * Compatibilité : importe une sélection mixte en routant chaque produit vers son univers dédié.
 */
export function importDummyJsonProducts(selectedApiProducts = []) {
  const makeupItems = selectedApiProducts.filter((item) => item?.universe === 'makeup');
  const skincareItems = selectedApiProducts.filter((item) => item?.universe !== 'makeup');

  const mk = importMakeupProducts(makeupItems);
  const sk = importSkincareProducts(skincareItems);

  return {
    importedCount: mk.importedCount + sk.importedCount,
    skippedCount: mk.skippedCount + sk.skippedCount,
    imported: [...mk.imported, ...sk.imported],
  };
}
