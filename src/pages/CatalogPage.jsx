import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { useI18n } from '../context/I18nContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { brandsRepo, productsRepo } from '../services/dataService.js';
import { ProductCard } from '../components/storefront/ProductCard.jsx';
import { Skeleton } from '../components/ui/Loader.jsx';
import { Button } from '../components/ui/Button.jsx';

/**
 * Catalogue éditorial asymétrique avec :
 * - Filtres animés (univers via layoutId, marque, prix max)
 * - Recherche avec debounce (300 ms)
 * - Tri (sélection, prix croissant/décroissant, note)
 */
export function CatalogPage() {
  const { t, localize, formatPrice } = useI18n();
  const { reducedMotion, setUniverse } = useTheme();
  const [searchParams, setSearchParams] = useSearchParams();

  const [products, setProducts] = useState([]);
  const [brands, setBrands] = useState([]);
  const [loading, setLoading] = useState(true);

  const initialUniverse = searchParams.get('universe');
  const initialCategory = searchParams.get('category') || 'all';
  const initialQuery = searchParams.get('q') || '';

  const [universeFilter, setUniverseFilter] = useState(
    initialUniverse === 'skincare' || initialUniverse === 'makeup' ? initialUniverse : 'all'
  );
  const [categoryFilter, setCategoryFilter] = useState(initialCategory);
  const [brandFilter, setBrandFilter] = useState('all');
  const [maxPrice, setMaxPrice] = useState(2000);
  const [sortBy, setSortBy] = useState('featured');
  const [searchInput, setSearchInput] = useState(initialQuery);
  const [debouncedSearch, setDebouncedSearch] = useState(initialQuery.trim().toLowerCase());

  useEffect(() => {
    const paramUni = searchParams.get('universe');
    const paramCat = searchParams.get('category');
    if (paramUni === 'skincare' || paramUni === 'makeup') {
      setUniverseFilter(paramUni);
    }
    if (paramCat) {
      setCategoryFilter(paramCat);
    }
  }, [searchParams]);

  useEffect(() => {
    setUniverse(universeFilter === 'makeup' ? 'makeup' : 'skincare');
  }, [universeFilter, setUniverse]);

  useEffect(() => {
    const loaded = productsRepo.getAll();
    setProducts(loaded);
    setBrands(brandsRepo.getAll());
    const ceiling = Math.max(1000, ...loaded.map((p) => Number(p.price) || 0));
    setMaxPrice(ceiling);
    const timer = setTimeout(() => setLoading(false), 180);
    return () => clearTimeout(timer);
  }, []);

  // Debounce de la recherche pour éviter le recalcul à chaque frappe
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim().toLowerCase());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const getBrandName = (brandId) =>
    brands.find((b) => b.id === brandId)?.name || '';

  const priceCeiling = useMemo(
    () => Math.max(1000, ...products.map((p) => Number(p.price) || 0)),
    [products]
  );

  const filteredProducts = useMemo(() => {
    const list = products.filter((item) => {
      if (universeFilter !== 'all' && item.universe !== universeFilter) return false;
      if (categoryFilter !== 'all' && item.categoryId !== categoryFilter) return false;
      if (brandFilter !== 'all' && item.brandId !== brandFilter) return false;
      if (item.price > maxPrice) return false;
      if (debouncedSearch) {
        const name = localize(item.name).toLowerCase();
        const desc = localize(item.description).toLowerCase();
        const brand = getBrandName(item.brandId).toLowerCase();
        if (
          !name.includes(debouncedSearch) &&
          !desc.includes(debouncedSearch) &&
          !brand.includes(debouncedSearch)
        ) {
          return false;
        }
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'price-asc') return a.price - b.price;
      if (sortBy === 'price-desc') return b.price - a.price;
      if (sortBy === 'rating') return (b.rating || 0) - (a.rating || 0);
      return Number(Boolean(b.featured)) - Number(Boolean(a.featured));
    });
  }, [products, brands, universeFilter, categoryFilter, brandFilter, maxPrice, debouncedSearch, sortBy, localize]);

  const resetFilters = () => {
    setUniverseFilter('all');
    setCategoryFilter('all');
    setBrandFilter('all');
    setMaxPrice(priceCeiling);
    setSortBy('featured');
    setSearchInput('');
    setDebouncedSearch('');
    setSearchParams({}, { replace: true });
  };

  return (
    <main className="pt-28 pb-24 max-w-[1440px] mx-auto px-5 sm:px-8">
      {/* En-tête du catalogue */}
      <header className="pb-10 border-b" style={{ borderColor: 'var(--color-border)' }}>
        <span
          className="text-[11px] uppercase tracking-[0.22em] block mb-3"
          style={{ color: 'var(--color-text-muted)' }}
        >
          {t('catalog.resultsCount', { count: filteredProducts.length })}
        </span>
        <h1 className="font-display text-4xl sm:text-6xl tracking-tight">
          {t('catalog.title')}
        </h1>
        <p className="mt-3 text-base max-w-xl" style={{ color: 'var(--color-text-muted)' }}>
          {t('catalog.subtitle')}
        </p>
      </header>

      {/* Barre de filtres animés */}
      <section
        aria-label={t('common.filters')}
        className="py-8 border-b grid grid-cols-1 md:grid-cols-12 gap-6 items-end"
        style={{ borderColor: 'var(--color-border)' }}
      >
        {/* Onglets d'univers avec layoutId */}
        <div className="md:col-span-4 flex flex-col gap-2">
          <span
            className="text-[11px] uppercase tracking-[0.16em]"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {t('catalog.universe')}
          </span>
          <div
            className="inline-flex border p-1 w-fit"
            style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}
          >
            {[
              { id: 'all', label: t('common.all') },
              { id: 'skincare', label: t('nav.skincare') },
              { id: 'makeup', label: t('nav.makeup') },
            ].map((tab) => {
              const active = universeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setUniverseFilter(tab.id)}
                  className="relative px-3.5 py-1.5 text-xs uppercase tracking-[0.14em] whitespace-nowrap"
                  style={{ color: active ? 'var(--color-on-accent)' : 'var(--color-text)' }}
                >
                  {active && (
                    <motion.span
                      layoutId="catalog-universe-tab"
                      transition={{ duration: reducedMotion ? 0.01 : 0.4, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute inset-0 z-0"
                      style={{ backgroundColor: 'var(--color-accent)' }}
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Recherche avec debounce */}
        <div className="md:col-span-3">
          <label
            htmlFor="catalog-search"
            className="text-[11px] uppercase tracking-[0.16em] block mb-2"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {t('common.search')}
          </label>
          <input
            id="catalog-search"
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={t('catalog.searchPlaceholder')}
            className="w-full bg-transparent border-b py-2 text-sm outline-none"
            style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
          />
        </div>

        {/* Marque */}
        <div className="md:col-span-2">
          <label
            htmlFor="catalog-brand"
            className="text-[11px] uppercase tracking-[0.16em] block mb-2"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {t('catalog.brand')}
          </label>
          <select
            id="catalog-brand"
            value={brandFilter}
            onChange={(e) => setBrandFilter(e.target.value)}
            className="w-full bg-transparent border-b py-2 text-sm outline-none"
            style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
          >
            <option value="all" style={{ color: '#111' }}>
              {t('common.all')}
            </option>
            {brands.map((b) => (
              <option key={b.id} value={b.id} style={{ color: '#111' }}>
                {b.name}
              </option>
            ))}
          </select>
        </div>

        {/* Prix max & Tri */}
        <div className="md:col-span-3 grid grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="catalog-price"
              className="text-[11px] uppercase tracking-[0.16em] block mb-2 tabular-nums"
              style={{ color: 'var(--color-text-muted)' }}
            >
              {formatPrice(maxPrice)}
            </label>
            <input
              id="catalog-price"
              type="range"
              min="100"
              max={priceCeiling}
              step="50"
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              className="w-full accent-current"
            />
          </div>

          <div>
            <label
              htmlFor="catalog-sort"
              className="text-[11px] uppercase tracking-[0.16em] block mb-2"
              style={{ color: 'var(--color-text-muted)' }}
            >
              {t('catalog.sortBy')}
            </label>
            <select
              id="catalog-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full bg-transparent border-b py-2 text-sm outline-none"
              style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
            >
              <option value="featured" style={{ color: '#111' }}>
                {t('catalog.sortFeatured')}
              </option>
              <option value="price-asc" style={{ color: '#111' }}>
                {t('catalog.sortPriceAsc')}
              </option>
              <option value="price-desc" style={{ color: '#111' }}>
                {t('catalog.sortPriceDesc')}
              </option>
              <option value="rating" style={{ color: '#111' }}>
                {t('catalog.sortRating')}
              </option>
            </select>
          </div>
        </div>
      </section>

      {/* Grille asymétrique */}
      <section className="pt-12">
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="flex flex-col gap-3">
                <Skeleton className="aspect-[3/4] w-full" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-5 w-3/4" />
              </div>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="py-20 text-center flex flex-col items-center gap-4">
            <h2 className="font-display text-2xl">{t('catalog.emptyTitle')}</h2>
            <p className="text-sm max-w-md" style={{ color: 'var(--color-text-muted)' }}>
              {t('catalog.emptyDesc')}
            </p>
            <Button variant="secondary" onClick={resetFilters}>
              {t('common.reset')}
            </Button>
          </div>
        ) : (
          <motion.div layout className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-14">
            <AnimatePresence mode="popLayout">
              {filteredProducts.map((product, index) => (
                <motion.div
                  key={product.id}
                  layout={!reducedMotion}
                  initial={reducedMotion ? false : { opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
                  transition={{ duration: reducedMotion ? 0.01 : 0.4, ease: [0.22, 1, 0.36, 1] }}
                  className={index % 3 === 1 ? 'lg:mt-8' : ''}
                >
                  <ProductCard
                    product={product}
                    brandName={getBrandName(product.brandId)}
                    index={index}
                  />
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>
        )}
      </section>
    </main>
  );
}
