import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { useI18n } from '../context/I18nContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { brandsRepo, categoriesRepo, productsRepo } from '../services/dataService.js';
import { Button } from '../components/ui/Button.jsx';
import { ProductCard } from '../components/storefront/ProductCard.jsx';
import { ThemeProductImage } from '../components/storefront/ThemeProductImage.jsx';
import { ApiProduct3DCard } from '../components/storefront/ApiProduct3DCard.jsx';
import { isApiImportedProduct } from '../utils/productImage.js';

const LazyViewer = lazy(() =>
  import('../components/three/Viewer.jsx').then((mod) => ({ default: mod.Viewer }))
);

/**
 * Fiche produit éditoriale avec :
 * - Visionneuse 3D grand format (OrbitControls bornés, rotation auto interrompue au toucher)
 * - Points d'intérêt cliquables dans l'espace 3D
 * - Galerie photo secondaire + retour instantané à la Vue 3D
 * - Pastilles de teintes recolorant le matériau 3D en direct
 * - Onglets animés (Description, Ingrédients, Utilisation) et produits associés
 */
export function ProductDetailPage() {
  const { id } = useParams();
  const { t, localize, formatPrice, isRtl } = useI18n();
  const { addToCart, toggleFavorite, isFavorite } = useCart();
  const { showToast } = useToast();
  const { reducedMotion, setUniverse } = useTheme();

  const [product, setProduct] = useState(null);
  const [brand, setBrand] = useState(null);
  const [category, setCategory] = useState(null);
  const [related, setRelated] = useState([]);

  const [selectedShade, setSelectedShade] = useState(null);
  const [viewMode, setViewMode] = useState('3d'); // '3d' | 'photo'
  const [activeImage, setActiveImage] = useState('');
  const [activeTab, setActiveTab] = useState('description');
  const stageRef = useRef(null);

  useEffect(() => {
    const found = productsRepo.getById(id);
    setProduct(found);
    if (found) {
      setUniverse(found.universe || 'skincare');
      setBrand(brandsRepo.getById(found.brandId));
      setCategory(categoriesRepo.getById(found.categoryId));
      setSelectedShade(found.shades?.[0] || null);
      setActiveImage(found.posterImage);
      setViewMode('3d');
      const others = productsRepo
        .getAll()
        .filter((p) => p.id !== found.id && p.universe === found.universe)
        .slice(0, 3);
      setRelated(others);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [id, setUniverse]);

  if (!product) {
    return (
      <main className="pt-32 pb-24 max-w-[1440px] mx-auto px-5 sm:px-8 text-center">
        <h1 className="font-display text-2xl mb-6">{t('catalog.emptyTitle')}</h1>
        <Button to="/catalog" variant="secondary">{t('common.back')}</Button>
      </main>
    );
  }

  const fav = isFavorite(product.id);
  const outOfStock = product.stock <= 0;

  const hotspots = [
    { id: 'h1', position: [-0.52, 0.35, 0.3], label: t('product.hotspot1') },
    { id: 'h2', position: [0.42, -0.25, 0.4], label: t('product.hotspot2') },
    { id: 'h3', position: [0.05, 0.85, 0.25], label: t('product.hotspot3') },
  ];

  const handleAddToCart = () => {
    if (outOfStock) return;
    const rect = stageRef.current?.getBoundingClientRect() || null;
    const ok = addToCart(product, selectedShade, 1, rect);
    if (ok) {
      showToast(`${localize(product.name)} — ${t('product.addedToast')}`, 'success');
    }
  };

  const handleFav = () => {
    const added = toggleFavorite(product.id);
    showToast(added ? t('product.favoriteAdded') : t('product.favoriteRemoved'), 'info');
  };

  const galleryImages = Array.from(
    new Set([product.posterImage, product.hoverImage].filter(Boolean))
  );
  const isStaticApiCard = isApiImportedProduct(product) && !product.glbUrl;

  return (
    <main className="pt-28 pb-24 max-w-[1440px] mx-auto px-5 sm:px-8">
      {/* Fil d'Ariane minimal */}
      <div
        className="flex items-center gap-2 text-xs uppercase tracking-[0.16em] pb-8"
        style={{ color: 'var(--color-text-muted)' }}
      >
        <Link to="/catalog" className="hover:opacity-70">
          {t('nav.catalog')}
        </Link>
        <span aria-hidden="true">/</span>
        <span>{localize(category?.name)}</span>
      </div>

      {/* Module principal en deux colonnes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
        {/* Colonne gauche : Carte produit statique (articles API) ou Visionneuse 3D (articles Rosée) */}
        <div className="lg:col-span-6 lg:sticky lg:top-24 flex flex-col gap-4">
          <div ref={stageRef}>
            {isStaticApiCard ? (
              <div className="mx-auto w-full max-w-[460px] pb-6">
                <ApiProduct3DCard
                  product={product}
                  brandName={brand?.name || t('brand')}
                  activeImage={activeImage || product.posterImage}
                  selectedShade={selectedShade}
                  onSelectShade={setSelectedShade}
                  onAddToCart={handleAddToCart}
                />
                <p
                  className="mt-6 text-center text-[10px] uppercase tracking-[0.2em]"
                  style={{ color: 'var(--color-text-muted)' }}
                >
                  {t('product.card3d.tiltHint')}
                </p>
              </div>
            ) : viewMode === '3d' ? (
              <Suspense
                fallback={
                  <div
                    className="w-full aspect-[3/4] max-h-[620px] border flex items-center justify-center"
                    style={{
                      borderColor: 'var(--color-border)',
                      backgroundColor: 'var(--color-surface)',
                    }}
                  >
                    <ThemeProductImage
                      src={product.posterImage}
                      universe={product.universe}
                      shadeHex={selectedShade?.hex || null}
                      alt={localize(product.name)}
                      cutoutPaddingClass="p-8"
                      className="w-full h-full object-cover"
                    />
                  </div>
                }
              >
                <LazyViewer
                  key={product.id}
                  mode="product"
                  universe={product.universe}
                  modelType={product.modelType || 'serum'}
                  glbUrl={product.glbUrl || null}
                  shadeHex={selectedShade?.hex || '#E8C4C0'}
                  productLabel={{
                    brand: brand?.name || 'Rosée',
                    title: localize(product.name),
                    volume: product.volume,
                    shade: selectedShade?.name || '',
                    shades: (product.shades || []).map((s) => s.hex),
                    sku: product.sku,
                    isRtl,
                  }}
                  hotspots={hotspots}
                  fallbackImage={product.posterImage}
                  alt={localize(product.name)}
                />
              </Suspense>
            ) : (
              <div
                className="relative w-full aspect-[3/4] max-h-[620px] overflow-hidden border"
                style={{
                  borderColor: 'var(--color-border)',
                  backgroundColor: 'var(--color-surface)',
                }}
              >
                <ThemeProductImage
                  src={activeImage || product.posterImage}
                  universe={product.universe}
                  shadeHex={selectedShade?.hex || null}
                  alt={localize(product.name)}
                  cutoutPaddingClass="p-8"
                  className="w-full h-full object-cover"
                />
              </div>
            )}
          </div>

          {/* Barre Galerie : masquée pour un article API mono-photo, complète avec Vue 3D pour les articles Rosée */}
          {(!isStaticApiCard || galleryImages.length > 1) && (
            <div className="flex items-center gap-3 overflow-x-auto pb-1">
              {!isStaticApiCard && (
                <button
                  type="button"
                  onClick={() => setViewMode('3d')}
                  className="w-20 h-24 shrink-0 border flex flex-col items-center justify-center gap-1 text-[10px] uppercase tracking-[0.14em] px-1 text-center"
                  style={{
                    borderColor: viewMode === '3d' ? 'var(--color-text)' : 'var(--color-border)',
                    backgroundColor: 'var(--color-surface)',
                    color: 'var(--color-text)',
                  }}
                >
                  <i className="bi bi-box text-lg" aria-hidden="true" />
                  <span>{t('common.view3d')}</span>
                </button>
              )}

              {galleryImages.map((img, i) => (
                <button
                  key={`${img}-${i}`}
                  type="button"
                  onClick={() => {
                    setActiveImage(img);
                    setViewMode('photo');
                  }}
                  className="w-20 h-24 shrink-0 border overflow-hidden transition-opacity"
                  style={{
                    borderColor:
                      (isStaticApiCard || viewMode === 'photo') && activeImage === img
                        ? 'var(--color-text)'
                        : 'var(--color-border)',
                    opacity:
                      (isStaticApiCard || viewMode === 'photo') && activeImage === img ? 1 : 0.65,
                  }}
                >
                  <ThemeProductImage
                    src={img}
                    universe={product.universe}
                    shadeHex={selectedShade?.hex || null}
                    alt=""
                    cutoutPaddingClass="p-2"
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Colonne droite : Informations, teintes, ajout panier, onglets */}
        <div className="lg:col-span-6 flex flex-col gap-8">
          <div className="border-b pb-6" style={{ borderColor: 'var(--color-border)' }}>
            <div
              className="flex items-center gap-2 text-xs uppercase tracking-[0.18em] mb-3"
              style={{ color: 'var(--color-text-muted)' }}
            >
              <span>{brand?.name}</span>
              <span aria-hidden="true">·</span>
              <span>{product.volume}</span>
              <span aria-hidden="true">·</span>
              <span style={{ color: outOfStock ? 'var(--color-danger)' : 'var(--color-success)' }}>
                {outOfStock ? t('common.outOfStock') : t('common.inStock')}
              </span>
            </div>

            <h1 className="font-display text-3xl sm:text-5xl tracking-tight">
              {localize(product.name)}
            </h1>

            <p className="mt-4 text-2xl font-medium tabular-nums">
              {formatPrice(product.price)}
            </p>
          </div>

          {/* Sélecteur de teintes qui recolore le modèle 3D en direct */}
          {product.shades?.length > 0 && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between text-xs uppercase tracking-[0.16em]">
                <span style={{ color: 'var(--color-text-muted)' }}>{t('product.shades')}</span>
                <span className="font-medium">{selectedShade?.name}</span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {product.shades.map((shade) => {
                  const active = selectedShade?.id === shade.id;
                  return (
                    <button
                      key={shade.id}
                      type="button"
                      onClick={() => setSelectedShade(shade)}
                      aria-label={shade.name}
                      className="relative w-9 h-9 rounded-full border transition-transform hover:scale-110"
                      style={{
                        backgroundColor: shade.hex,
                        borderColor: active ? 'var(--color-text)' : 'var(--color-border)',
                        transform: active ? 'scale(1.15)' : undefined,
                      }}
                    >
                      {active && (
                        <motion.span
                          layoutId="pdp-shade-ring"
                          transition={{ duration: reducedMotion ? 0.01 : 0.35, ease: [0.22, 1, 0.36, 1] }}
                          className="absolute -inset-1 rounded-full border pointer-events-none"
                          style={{ borderColor: 'var(--color-text)' }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Actions principales */}
          <div className="flex items-center gap-3">
            <Button
              size="lg"
              magnetic
              disabled={outOfStock}
              onClick={handleAddToCart}
              className="flex-1"
            >
              {outOfStock ? t('common.outOfStock') : t('common.addToCart')}
            </Button>

            <motion.button
              type="button"
              onClick={handleFav}
              animate={reducedMotion ? undefined : { scale: fav ? [1, 1.24, 1] : 1 }}
              whileTap={reducedMotion ? undefined : { scale: 0.85 }}
              transition={{ duration: 0.32 }}
              aria-label={fav ? t('product.favoriteRemoved') : t('product.favoriteAdded')}
              className="w-12 h-[50px] border flex items-center justify-center shrink-0"
              style={{
                borderColor: 'var(--color-border)',
                color: fav ? 'var(--color-danger)' : 'var(--color-text)',
              }}
            >
              <i className={`bi ${fav ? 'bi-heart-fill' : 'bi-heart'} text-lg`} />
            </motion.button>
          </div>

          {/* Bienfaits clés */}
          {product.benefits?.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              {product.benefits.map((benefit) => (
                <div
                  key={benefit}
                  className="p-3 border text-xs"
                  style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}
                >
                  {benefit}
                </div>
              ))}
            </div>
          )}

          {/* Onglets animés (Description / Ingrédients / Utilisation) */}
          <div className="pt-4">
            <div className="flex items-center gap-6 border-b" style={{ borderColor: 'var(--color-border)' }}>
              {['description', 'ingredients', 'usage'].map((tabKey) => {
                const active = activeTab === tabKey;
                return (
                  <button
                    key={tabKey}
                    type="button"
                    onClick={() => setActiveTab(tabKey)}
                    className="relative pb-3 text-xs uppercase tracking-[0.16em] whitespace-nowrap"
                    style={{
                      color: active ? 'var(--color-text)' : 'var(--color-text-muted)',
                    }}
                  >
                    {t(`product.tabs.${tabKey}`)}
                    {active && (
                      <motion.span
                        layoutId="pdp-tab-underline"
                        transition={{ duration: reducedMotion ? 0.01 : 0.35 }}
                        className="absolute bottom-0 inset-x-0 h-[2px]"
                        style={{ backgroundColor: 'var(--color-text)' }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
            <div className="pt-5 min-h-[72px]">
              <AnimatePresence mode="wait">
                <motion.p
                  key={activeTab}
                  initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                  transition={{ duration: reducedMotion ? 0.01 : 0.28, ease: [0.22, 1, 0.36, 1] }}
                  className="text-sm leading-relaxed"
                  style={{ color: 'var(--color-text-muted)' }}
                >
                  {localize(product[activeTab])}
                </motion.p>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>

      {/* Produits associés */}
      {related.length > 0 && (
        <section className="mt-24 pt-14 border-t" style={{ borderColor: 'var(--color-border)' }}>
          <h2 className="font-display text-3xl mb-10">{t('product.relatedTitle')}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-8">
            {related.map((item, idx) => (
              <ProductCard
                key={item.id}
                product={item}
                brandName={brandsRepo.getById(item.brandId)?.name || ''}
                index={idx}
              />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
