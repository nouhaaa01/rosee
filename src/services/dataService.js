import { CrudRepository } from '../models/CrudRepository.js';

const SEED_VERSION_KEY = 'rosee_seed_version';
const CURRENT_SEED_VERSION = '5';

/**
 * Instances des 5 dépôts de données de l'application Rosée.
 * Chaque dépôt lit son JSON initial puis persiste dans localStorage.
 */
export const productsRepo = new CrudRepository('rosee_products', '/data/products.json');
export const categoriesRepo = new CrudRepository('rosee_categories', '/data/categories.json');
export const brandsRepo = new CrudRepository('rosee_brands', '/data/brands.json');
export const clientsRepo = new CrudRepository('rosee_clients', '/data/clients.json');
export const ordersRepo = new CrudRepository('rosee_orders', '/data/orders.json');

/**
 * Initialise toutes les collections en parallèle au démarrage.
 * Synchronise automatiquement le modelType, les visuels et ajoute les nouveaux articles/catégories par défaut
 * sans jamais écraser les modifications ou les produits importés depuis les APIs.
 */
export async function initializeStoreData() {
  try {
    const [products, categories, brands, clients, orders] = await Promise.all([
      productsRepo.init(),
      categoriesRepo.init(),
      brandsRepo.init(),
      clientsRepo.init(),
      ordersRepo.init(),
    ]);

    const savedVersion = localStorage.getItem(SEED_VERSION_KEY);
    if (savedVersion !== CURRENT_SEED_VERSION) {
      const [prodRes, catRes] = await Promise.all([
        fetch('/data/products.json'),
        fetch('/data/categories.json'),
      ]);

      let nextCategories = categories;
      if (catRes.ok) {
        const freshCategories = await catRes.json();
        const existingCatIds = new Set(categories.map((c) => c.id));
        const missingCats = freshCategories.filter((c) => !existingCatIds.has(c.id));
        if (missingCats.length > 0) {
          nextCategories = [...categories, ...missingCats];
          categoriesRepo.saveAll(nextCategories);
        }
      }

      if (prodRes.ok) {
        const freshProducts = await prodRes.json();
        const freshMap = new Map(freshProducts.map((p) => [p.id, p]));
        const existingProdIds = new Set(products.map((p) => p.id));

        const synced = products.map((item) => {
          const fresh = freshMap.get(item.id);
          if (!fresh) return item;
          return {
            ...item,
            modelType: fresh.modelType,
            posterImage: fresh.posterImage,
            hoverImage: fresh.hoverImage,
            shades: item.id === 'prod-30' ? fresh.shades : item.shades,
          };
        });

        const missingProds = freshProducts.filter((p) => !existingProdIds.has(p.id));
        const mergedProducts = [...synced, ...missingProds];
        productsRepo.saveAll(mergedProducts);
        localStorage.setItem(SEED_VERSION_KEY, CURRENT_SEED_VERSION);
        return { products: mergedProducts, categories: nextCategories, brands, clients, orders };
      }
    }

    return { products, categories, brands, clients, orders };
  } catch (error) {
    console.error('Erreur lors du chargement initial des données:', error);
    return { products: [], categories: [], brands: [], clients: [], orders: [] };
  }
}

/**
 * Réinitialise l'ensemble des collections aux données d'origine.
 */
export async function resetAllStoreData() {
  try {
    await Promise.all([
      productsRepo.reset(),
      categoriesRepo.reset(),
      brandsRepo.reset(),
      clientsRepo.reset(),
      ordersRepo.reset(),
    ]);
    localStorage.setItem(SEED_VERSION_KEY, CURRENT_SEED_VERSION);
    return true;
  } catch (error) {
    console.error('Erreur lors de la réinitialisation complète:', error);
    return false;
  }
}
