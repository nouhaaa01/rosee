import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { useI18n } from '../../context/I18nContext.jsx';
import { useCart } from '../../context/CartContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useTheme } from '../../context/ThemeContext.jsx';
import { isApiImportedProduct } from '../../utils/productImage.js';
import { ThemeProductImage } from './ThemeProductImage.jsx';
import { ApiProduct3DCardModal } from './ApiProduct3DCard.jsx';

/**
 * Carte produit éditoriale avec image poster webp/jpg qui change au survol,
 * inclinaison 3D optionnelle, cœur animé, ajout rapide, et ouverture en carte 3D interactive
 * au clic pour les produits issus des APIs.
 */
export function ProductCard({ product, brandName = '', tilt = false, index = 0 }) {
  const { localize, formatPrice, t } = useI18n();
  const { addToCart, toggleFavorite, isFavorite } = useCart();
  const { showToast } = useToast();
  const { reducedMotion } = useTheme();

  const [hovered, setHovered] = useState(false);
  const [tiltStyle, setTiltStyle] = useState('perspective(900px) rotateX(0deg) rotateY(0deg)');
  const [cardModalOpen, setCardModalOpen] = useState(false);
  const imgRef = useRef(null);

  const fav = isFavorite(product.id);
  const outOfStock = product.stock <= 0;
  const lowStock = product.stock > 0 && product.stock <= 5;
  const isApiProduct = isApiImportedProduct(product) && !product.glbUrl;

  const handleMouseMove = (e) => {
    if (!tilt || reducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTiltStyle(
      `perspective(900px) rotateX(${(-py * 6).toFixed(2)}deg) rotateY(${(px * 6).toFixed(2)}deg)`
    );
  };

  const handleMouseLeave = () => {
    setHovered(false);
    if (tilt) setTiltStyle('perspective(900px) rotateX(0deg) rotateY(0deg)');
  };

  const handleQuickAdd = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (outOfStock) return;
    const rect = imgRef.current?.getBoundingClientRect() || e.currentTarget.getBoundingClientRect();
    const ok = addToCart(product, product.shades?.[0], 1, rect);
    if (ok) {
      showToast(`${localize(product.name)} — ${t('product.addedToast')}`, 'success');
    }
  };

  const handleToggleFav = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const added = toggleFavorite(product.id);
    showToast(added ? t('product.favoriteAdded') : t('product.favoriteRemoved'), 'info');
  };

  const imageContent = (
    <>
      <ThemeProductImage
        imgRef={imgRef}
        src={product.posterImage}
        universe={product.universe}
        shadeHex={product.shades?.[0]?.hex || null}
        alt={localize(product.name)}
        loading="lazy"
        cutoutPaddingClass="p-5"
        className={`w-full h-full object-cover transition-all duration-700 ${
          hovered && product.hoverImage && product.hoverImage !== product.posterImage
            ? 'opacity-0 scale-105'
            : 'opacity-100 group-hover:scale-[1.03]'
        }`}
      />
      {product.hoverImage && product.hoverImage !== product.posterImage && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 w-full h-full transition-all duration-700 ${
            hovered ? 'opacity-100 scale-100' : 'opacity-0 scale-105'
          }`}
        >
          <ThemeProductImage
            src={product.hoverImage}
            universe={product.universe}
            shadeHex={product.shades?.[0]?.hex || null}
            alt=""
            loading="lazy"
            cutoutPaddingClass="p-5"
            className="w-full h-full object-cover"
          />
        </div>
      )}
    </>
  );

  return (
    <>
      <motion.article
        initial={reducedMotion ? false : { opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.15 }}
        transition={{
          duration: reducedMotion ? 0.01 : 0.6,
          delay: reducedMotion ? 0 : Math.min(index * 0.06, 0.36),
          ease: [0.22, 1, 0.36, 1],
        }}
        onMouseEnter={() => setHovered(true)}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          transform: tilt && !reducedMotion ? tiltStyle : undefined,
          transition: 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="group flex flex-col"
      >
        {/* Visuel poster : ouvre la carte 3D interactive pour les articles API, sinon la fiche produit */}
        <div
          className="relative aspect-[3/4] overflow-hidden border"
          style={{
            borderColor: 'var(--color-border)',
            backgroundColor: 'var(--color-surface)',
          }}
        >
          {isApiProduct ? (
            <button
              type="button"
              onClick={() => setCardModalOpen(true)}
              data-cursor="view"
              aria-label={`${localize(product.name)} — ${t('product.card3d.openHint')}`}
              className="relative block w-full h-full text-start cursor-pointer"
            >
              {imageContent}
            </button>
          ) : (
            <Link
              to={`/product/${product.id}`}
              data-cursor="view"
              className="relative block w-full h-full"
            >
              {imageContent}
            </Link>
          )}

          {/* Bouton discret d'indice carte 3D au survol (uniquement articles API) */}
          {isApiProduct && (
            <button
              type="button"
              onClick={() => setCardModalOpen(true)}
              aria-label={t('product.card3d.openHint')}
              title={t('product.card3d.openHint')}
              className="absolute top-3 start-3 z-10 w-9 h-9 flex items-center justify-center border backdrop-blur-md opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
              style={{
                backgroundColor: 'var(--color-glass)',
                borderColor: 'var(--color-border)',
                color: 'var(--color-text)',
              }}
            >
              <i className="bi bi-layers text-sm" aria-hidden="true" />
            </button>
          )}

          {/* Bouton favori discret en haut à droite (frère du Link/button pour conformité W3C) */}
          <motion.button
            type="button"
            onClick={handleToggleFav}
            whileTap={reducedMotion ? undefined : { scale: 0.8 }}
            aria-label={fav ? t('product.favoriteRemoved') : t('product.favoriteAdded')}
            className="absolute top-3 end-3 z-10 w-9 h-9 flex items-center justify-center border backdrop-blur-md transition-colors cursor-pointer"
            style={{
              backgroundColor: 'var(--color-glass)',
              borderColor: 'var(--color-border)',
              color: fav ? 'var(--color-danger)' : 'var(--color-text)',
            }}
          >
            <i className={`bi ${fav ? 'bi-heart-fill' : 'bi-heart'} text-sm`} aria-hidden="true" />
          </motion.button>

          {/* Bouton ajout rapide en bas au survol (frère du Link/button pour conformité W3C) */}
          <div className="absolute inset-x-3 bottom-3 z-10 opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300">
            <button
              type="button"
              disabled={outOfStock}
              onClick={handleQuickAdd}
              className="w-full py-2.5 px-4 text-[11px] uppercase tracking-[0.18em] font-medium border backdrop-blur-md disabled:opacity-60 cursor-pointer"
              style={{
                backgroundColor: 'var(--color-glass)',
                borderColor: 'var(--color-border)',
                color: 'var(--color-text)',
              }}
            >
              {outOfStock ? t('common.outOfStock') : t('common.addToCart')}
            </button>
          </div>
        </div>

        {/* Métadonnées propres sans pilules */}
        <div className="pt-4 flex flex-col gap-1.5">
          <div
            className="flex items-center gap-2 text-[11px] uppercase tracking-[0.14em]"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {brandName && <span>{brandName}</span>}
            {brandName && <span aria-hidden="true">·</span>}
            <span>{product.volume}</span>
            {(outOfStock || lowStock) && (
              <>
                <span aria-hidden="true">·</span>
                <span style={{ color: outOfStock ? 'var(--color-danger)' : 'var(--color-secondary)' }}>
                  {outOfStock ? t('common.outOfStock') : t('common.lowStock')}
                </span>
              </>
            )}
          </div>

          <div className="flex items-baseline justify-between gap-4">
            {isApiProduct ? (
              <button
                type="button"
                onClick={() => setCardModalOpen(true)}
                className="font-display text-lg leading-snug hover:opacity-75 text-start cursor-pointer"
              >
                {localize(product.name)}
              </button>
            ) : (
              <Link to={`/product/${product.id}`} className="font-display text-lg leading-snug hover:opacity-75">
                {localize(product.name)}
              </Link>
            )}
            <span className="text-sm font-medium tabular-nums whitespace-nowrap shrink-0">
              {formatPrice(product.price)}
            </span>
          </div>

          {/* Pastilles de teintes disponibles */}
          {product.shades && product.shades.length > 1 && (
            <div className="flex items-center gap-1.5 pt-1" aria-label={t('product.shades')}>
              {product.shades.map((s) => (
                <span
                  key={s.id}
                  title={s.name}
                  className="w-3 h-3 rounded-full border"
                  style={{ backgroundColor: s.hex, borderColor: 'var(--color-border)' }}
                />
              ))}
            </div>
          )}
        </div>
      </motion.article>

      {isApiProduct && (
        <ApiProduct3DCardModal
          open={cardModalOpen}
          onClose={() => setCardModalOpen(false)}
          product={product}
          brandName={brandName}
        />
      )}
    </>
  );
}

