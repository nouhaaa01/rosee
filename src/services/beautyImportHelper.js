import { brandsRepo, categoriesRepo, productsRepo } from './dataService.js';
import { resolveProductImage } from '../utils/productImage.js';

export const USD_TO_MAD_RATE = 10;

const DEFAULT_FALLBACK_IMAGES = {
  skincare: '/src/assets/images/skincare_serum_editorial_1797450151132.jpg',
  makeup: '/src/assets/images/makeup_lipstick_editorial_1797450151094.jpg',
};

function slugify(value) {
  // Stabilise les identifiants créés depuis des noms qui peuvent contenir accents et espaces.
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function inferModelType(universe, item) {
  // Associe des mots-clés de l'API à un modèle 3D procédural existant.
  const text = `${item?.title || ''} ${item?.category || ''} ${(item?.tags || []).join(' ')}`.toLowerCase();
  if (universe === 'skincare') {
    if (/(gua[-_ ]?sha|roller|jade|quartz|stone)/.test(text)) return 'guasha';
    if (/(mist|spray|brume|thermal|toner|spritz)/.test(text)) return 'mist';
    if (/(tube|balm|baume|hand[-_ ]?cream|ointment|sp[f]|sunscreen)/.test(text)) return 'tube';
    if (/(cream|moistur|crème|butter|mask|masque)/.test(text)) return 'cream';
    if (/(cleanser|wash|soap|lotion|milk|nettoyant|micellar|gel)/.test(text)) return 'pump';
    if (/(elixir|oil|huile)/.test(text)) return 'elixir';
    return 'serum';
  }
  if (/(nail|polish|vernis|lacquer|manicure)/.test(text)) return 'nailpolish';
  if (/(perfume|parfum|fragrance|eau de|cologne|edp|edt)/.test(text)) return 'perfume';
  if (/(compact|cushion|pressed[-_ ]?powder|setting[-_ ]?powder|powder)/.test(text)) return 'compact';
  if (/(palette|eyeshadow|eye[-_ ]?shadow|shadow|blush|bronzer|highlighter)/.test(text)) return 'palette';
  if (/(mascara|lash)/.test(text)) return 'mascara';
  if (/(pencil|liner|eyeliner|kohl|brow|eyebrow)/.test(text)) return 'pencil';
  if (/(brush|applicator|pinceau|sponge)/.test(text)) return 'brush';
  if (/(gloss|lip[-_ ]?oil|elixir|serum|stain|liquid[-_ ]?lip|tint)/.test(text)) return 'elixir';
  if (/(mist|setting[-_ ]?spray|spray)/.test(text)) return 'mist';
  if (/(foundation|concealer|primer|bb|cc)/.test(text)) return 'pump';
  return 'lipstick';
}

function resolveOrCreateBrand(brandName, universe) {
  // Réutilise une marque équivalente pour éviter des doublons à chaque import.
  const cleanName = String(brandName || '').trim() || 'Maison Internationale';
  const existingBrands = brandsRepo.getAll();
  const matched = existingBrands.find(
    (b) => String(b.name || '').trim().toLowerCase() === cleanName.toLowerCase()
  );
  if (matched) return matched.id;

  const slug = slugify(cleanName) || Date.now().toString();
  const newId = `brand-api-${slug}`;
  const byId = existingBrands.find((b) => b.id === newId);
  if (byId) return byId.id;

  brandsRepo.create({
    id: newId,
    name: cleanName,
    country: 'International',
    status: 'active',
    universe,
    tagline: cleanName,
  });
  return newId;
}

function resolveOrCreateCategory(categorySlug, universe, item) {
  // Privilégie les catégories Rosée connues; crée une catégorie API seulement si nécessaire.
  const existingCategories = categoriesRepo.getAll();
  const text = `${item?.title || ''} ${item?.category || ''} ${(item?.tags || []).join(' ')}`.toLowerCase();

  if (universe === 'skincare') {
    if (/(serum|sérum|elixir|oil|drop)/.test(text) && existingCategories.some((c) => c.id === 'cat-serums')) {
      return 'cat-serums';
    }
    if (/(cleanser|wash|toner|tonic|micellar|gel|nettoyant)/.test(text) && existingCategories.some((c) => c.id === 'cat-cleansers')) {
      return 'cat-cleansers';
    }
    if (/(mask|masque|night|nuit)/.test(text) && existingCategories.some((c) => c.id === 'cat-masks')) {
      return 'cat-masks';
    }
    if (/(cream|crème|lotion|moistur|sunscreen|balm|baume)/.test(text) && existingCategories.some((c) => c.id === 'cat-creams')) {
      return 'cat-creams';
    }
  } else {
    if (/(lip|lipstick|gloss|stain|rouge)/.test(text) && existingCategories.some((c) => c.id === 'cat-lips')) {
      return 'cat-lips';
    }
    if (/(eye|mascara|shadow|palette|liner|brow|kohl)/.test(text) && existingCategories.some((c) => c.id === 'cat-eyes')) {
      return 'cat-eyes';
    }
    if (/(brush|applicator|pinceau)/.test(text) && existingCategories.some((c) => c.id === 'cat-brushes')) {
      return 'cat-brushes';
    }
    if (/(foundation|powder|blush|concealer|highlighter|bronzer)/.test(text) && existingCategories.some((c) => c.id === 'cat-complexion')) {
      return 'cat-complexion';
    }
  }

  const slug = slugify(categorySlug || universe);
  const apiCatId = `cat-api-${slug}`;
  const existingApiCat = existingCategories.find((c) => c.id === apiCatId);
  if (existingApiCat) return existingApiCat.id;

  const sameUniverseCat = existingCategories.find((c) => c.universe === universe);
  if (sameUniverseCat) return sameUniverseCat.id;

  const formattedLabel = String(categorySlug || universe)
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

  categoriesRepo.create({
    id: apiCatId,
    name: { fr: formattedLabel, ar: formattedLabel, en: formattedLabel },
    universe,
    status: 'active',
    description: { fr: formattedLabel, ar: formattedLabel, en: formattedLabel },
  });

  return apiCatId;
}

/**
 * Returns the deterministic local catalog ID for an imported external API product.
 */
export function buildImportedProductId(universe, apiProduct) {
  const raw = apiProduct?.externalId || apiProduct?.id || 'item';
  const clean = String(raw).replace(/^api-/, '').replace(/[^a-zA-Z0-9_-]/g, '-');
  return `api-${universe}-${clean}`;
}

/**
 * Imports selected normalized API products strictly scoped to a given universe into localStorage.
 */
export function importExternalProductsForUniverse(universe, selectedApiProducts = []) {
  const existingIds = new Set(productsRepo.getAll().map((p) => p.id));
  const imported = [];
  let skippedCount = 0;

  selectedApiProducts.forEach((apiProduct) => {
    const targetId = buildImportedProductId(universe, apiProduct);
    if (existingIds.has(targetId)) {
      skippedCount += 1;
      return;
    }

    const brandId = resolveOrCreateBrand(apiProduct.brand, universe);
    const categoryId = resolveOrCreateCategory(apiProduct.category, universe, apiProduct);
    const title = String(apiProduct.title || 'Produit').trim();
    const descriptionText = String(apiProduct.description || title).trim();
    const priceMad =
      Number(apiProduct.madPrice) > 0
        ? Math.round(Number(apiProduct.madPrice))
        : Math.max(10, Math.round(Number(apiProduct.priceUsd || apiProduct.price || 15) * USD_TO_MAD_RATE));
    const randomStock = Math.floor(Math.random() * (40 - 6 + 1)) + 6;
    const rawPoster =
      apiProduct.previewImage ||
      apiProduct.images?.[0] ||
      apiProduct.thumbnail ||
      DEFAULT_FALLBACK_IMAGES[universe];
    const posterImage = resolveProductImage(rawPoster, universe);
    const secondRaw = apiProduct.images?.find((img) => img && img !== rawPoster);
    const hoverImage = secondRaw ? resolveProductImage(secondRaw, universe) : '';

    const tags = Array.isArray(apiProduct.tags) && apiProduct.tags.length > 0 ? apiProduct.tags : [universe];
    const tagsLabel = tags.join(', ');

    const volMatch = `${title} ${descriptionText}`.match(/\b(\d+(?:[.,]\d+)?)\s*(fl\.?\s*oz|oz|ml|g|l)\b/i);
    const volume = volMatch
      ? `${volMatch[1].replace(',', '.')} ${volMatch[2].replace(/\s+/g, ' ').toLowerCase()}`
      : universe === 'skincare'
        ? '50 ml'
        : '4.5 g';

    const shades =
      Array.isArray(apiProduct.productColors) && apiProduct.productColors.length > 0
        ? apiProduct.productColors
        : [
            {
              id: `${targetId}-shade`,
              name: title.split(' ').slice(0, 2).join(' ') || 'Signature',
              hex: universe === 'makeup' ? '#B3123F' : '#E8C4C0',
            },
          ];

    const newProduct = {
      id: targetId,
      sku: apiProduct.sku || `${universe.slice(0, 2).toUpperCase()}-API-${Date.now().toString().slice(-4)}`,
      name: { fr: title, ar: title, en: title },
      universe,
      categoryId,
      brandId,
      price: priceMad,
      stock: randomStock,
      volume,
      modelType: inferModelType(universe, apiProduct),
      featured: false,
      rating: Number(apiProduct.rating) || 4.6,
      posterImage,
      hoverImage: hoverImage !== posterImage ? hoverImage : '',
      shades,
      description: { fr: descriptionText, ar: descriptionText, en: descriptionText },
      ingredients: { fr: tagsLabel, ar: tagsLabel, en: tagsLabel },
      usage: { fr: descriptionText, ar: descriptionText, en: descriptionText },
      benefits: tags.slice(0, 3),
    };

    productsRepo.create(newProduct);
    existingIds.add(targetId);
    imported.push(newProduct);
  });

  return {
    importedCount: imported.length,
    skippedCount,
    imported,
  };
}
