import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { useI18n } from '../../context/I18nContext.jsx';
import { useTheme } from '../../context/ThemeContext.jsx';
import { useCart } from '../../context/CartContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { getThemedBackdropStyle } from '../../utils/backgroundRemoval.js';
import { ThemeProductImage } from './ThemeProductImage.jsx';

/**
 * Interactive CSS 3D collectible card for API-imported products.
 * Uses hardware-accelerated perspective tilt, parallax Z-depth on the isolated product cutout,
 * cursor-tracked specular sheen, shifting ground shadow, and a smooth 180° flip for product details.
 */
export function ApiProduct3DCard({
  product = null,
  brandName = '',
  activeImage = '',
  selectedShade = null,
  onSelectShade = null,
  fallbackLabel = {},
  fallbackImage = '',
  universe: universeProp = null,
  shadeHex: shadeHexProp = null,
  alt = '',
  flipped: controlledFlipped = null,
  onFlipChange = null,
  onAddToCart = null,
  compact = false,
  className = '',
}) {
  const { localize, formatPrice, t } = useI18n();
  const { darkMode, reducedMotion } = useTheme();

  const [internalFlipped, setInternalFlipped] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 36, gy: 24, active: false });
  const cardRef = useRef(null);
  const cutoutRef = useRef(null);

  const isFlipped = controlledFlipped !== null ? controlledFlipped : internalFlipped;
  const setFlipped = (next) => {
    const value = typeof next === 'function' ? next(isFlipped) : next;
    if (onFlipChange) onFlipChange(value);
    else setInternalFlipped(value);
  };

  const universe = product?.universe || universeProp || 'skincare';
  const isMakeup = universe === 'makeup';
  const isDarkSurface = isMakeup || darkMode;

  const shades = product?.shades || [];
  const activeShadeObj = selectedShade || shades[0] || null;
  const shadeHex = activeShadeObj?.hex || shadeHexProp || (isMakeup ? '#D9B68C' : '#A9BCA8');

  const displayBrand = brandName || fallbackLabel.brand || '';
  const displayTitle = product ? localize(product.name) : fallbackLabel.title || alt || '';
  const displayVolume = product?.volume || fallbackLabel.volume || '';
  const displaySku = product?.sku || fallbackLabel.sku || '';
  const displayPrice = product ? formatPrice(product.price) : null;
  const displayRating = product?.rating > 0 ? Number(product.rating).toFixed(1) : null;
  const displayImage = activeImage || product?.posterImage || fallbackImage;

  const hasBackDetails = Boolean(
    product && (localize(product.description) || localize(product.ingredients) || localize(product.usage))
  );
  const canFlip = hasBackDetails || Boolean(displaySku || displayVolume || shades.length > 0);

  const textPrimary = isDarkSurface ? '#F9F1EC' : '#211819';
  const textMuted = isDarkSurface ? 'rgba(249, 241, 236, 0.72)' : 'rgba(33, 24, 25, 0.68)';
  const frameBorder = isMakeup
    ? 'rgba(217, 182, 140, 0.34)'
    : isDarkSurface
      ? 'rgba(246, 239, 234, 0.2)'
      : 'rgba(62, 43, 35, 0.18)';
  const innerLine = isMakeup
    ? 'rgba(217, 182, 140, 0.22)'
    : isDarkSurface
      ? 'rgba(246, 239, 234, 0.12)'
      : 'rgba(255, 252, 248, 0.64)';
  const glassStripBg = isMakeup
    ? 'rgba(20, 9, 14, 0.66)'
    : isDarkSurface
      ? 'rgba(22, 18, 16, 0.72)'
      : 'rgba(255, 250, 245, 0.68)';

  const backdropStyle = getThemedBackdropStyle(universe, shadeHex, darkMode);

  const handlePointerMove = (e) => {
    if (reducedMotion || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const maxAngle = compact ? 10 : 14;
    const ry = (px - 0.5) * maxAngle * 2;
    const rx = (0.5 - py) * maxAngle * 2;
    setTilt({
      rx,
      ry,
      gx: px * 100,
      gy: py * 100,
      active: true,
    });
  };

  const handlePointerLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 36, gy: 24, active: false });
  };

  const handleFlipToggle = (e) => {
    e.stopPropagation();
    setFlipped((prev) => !prev);
  };

  const rotY = tilt.ry + (isFlipped ? 180 : 0);
  const rotX = isFlipped ? -tilt.rx : tilt.rx;
  const shadowX = (-tilt.ry * 1.15).toFixed(1);
  const shadowY = (24 + tilt.rx * 0.85).toFixed(1);

  return (
    <div
      className={`relative select-none ${className}`}
      style={{ perspective: '1300px' }}
    >
      {/* Dynamic floating shadow responding to 3D tilt angle */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-5 left-[10%] right-[10%] h-10 rounded-full transition-all duration-300"
        style={{
          transform: `translate3d(${shadowX}px, 0, -40px)`,
          background: isMakeup
            ? 'radial-gradient(ellipse at center, rgba(0, 0, 0, 0.62) 0%, rgba(0, 0, 0, 0) 74%)'
            : isDarkSurface
              ? 'radial-gradient(ellipse at center, rgba(0, 0, 0, 0.55) 0%, rgba(0, 0, 0, 0) 74%)'
              : 'radial-gradient(ellipse at center, rgba(44, 30, 22, 0.34) 0%, rgba(44, 30, 22, 0) 74%)',
          filter: 'blur(12px)',
          opacity: tilt.active ? 0.92 : 0.72,
        }}
      />

      {/* Interactive 3D body */}
      <div
        ref={cardRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className={`relative w-full aspect-[3/4] ${compact ? 'max-h-[520px]' : 'max-h-[620px]'}`}
        style={{
          transformStyle: 'preserve-3d',
          transform: reducedMotion
            ? `rotateY(${isFlipped ? 180 : 0}deg)`
            : `rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translate3d(0, ${
                tilt.active ? '-4px' : '0px'
              }, 0)`,
          transition: tilt.active
            ? 'transform 140ms ease-out'
            : 'transform 680ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {/* ================= FRONT FACE ================= */}
        <div
          className="absolute inset-0 overflow-hidden border flex flex-col"
          style={{
            ...backdropStyle,
            borderColor: frameBorder,
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
            transformStyle: 'preserve-3d',
            boxShadow: isMakeup
              ? `0 ${shadowY}px 48px -18px rgba(0, 0, 0, 0.78), inset 0 1px 0 rgba(255, 240, 220, 0.22)`
              : isDarkSurface
                ? `0 ${shadowY}px 44px -18px rgba(0, 0, 0, 0.7), inset 0 1px 0 rgba(255, 245, 235, 0.14)`
                : `0 ${shadowY}px 44px -18px rgba(48, 34, 28, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.72)`,
          }}
        >
          {/* Subtle architectural arch light backdrop */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-[12%] top-[10%] bottom-[16%] rounded-t-full border"
            style={{
              borderColor: innerLine,
              background: isMakeup
                ? 'linear-gradient(180deg, rgba(217, 182, 140, 0.12) 0%, rgba(179, 18, 63, 0.04) 68%, rgba(0, 0, 0, 0) 100%)'
                : isDarkSurface
                  ? 'linear-gradient(180deg, rgba(255, 246, 236, 0.08) 0%, rgba(169, 188, 168, 0.04) 70%, rgba(0, 0, 0, 0) 100%)'
                  : 'linear-gradient(180deg, rgba(255, 252, 248, 0.54) 0%, rgba(255, 252, 248, 0.12) 68%, rgba(255, 252, 248, 0) 100%)',
              transform: 'translateZ(6px)',
            }}
          />

          {/* Fine editorial inner hairline frame */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-3 border"
            style={{
              borderColor: innerLine,
              transform: 'translateZ(12px)',
            }}
          />

          {/* Specular cursor-tracked sheen */}
          {!reducedMotion && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 transition-opacity duration-300"
              style={{
                opacity: tilt.active ? 1 : 0.22,
                background: `radial-gradient(circle 280px at ${tilt.gx}% ${tilt.gy}%, ${
                  isMakeup
                    ? 'rgba(255, 232, 200, 0.24)'
                    : isDarkSurface
                      ? 'rgba(255, 246, 235, 0.16)'
                      : 'rgba(255, 255, 255, 0.56)'
                } 0%, rgba(255, 255, 255, 0) 68%)`,
                mixBlendMode: isMakeup ? 'screen' : 'soft-light',
                transform: 'translateZ(18px)',
              }}
            />
          )}

          {/* Top editorial bar */}
          <div
            className="relative z-20 flex items-center justify-between gap-3 px-5 pt-5"
            style={{ transform: 'translateZ(26px)' }}
          >
            <div
              className="min-w-0 flex items-center gap-2 text-[10px] uppercase tracking-[0.18em] truncate"
              style={{ color: textMuted }}
            >
              {displayBrand && <span className="truncate font-medium">{displayBrand}</span>}
              {displayBrand && displayVolume && <span aria-hidden="true">·</span>}
              {displayVolume && <span className="shrink-0">{displayVolume}</span>}
            </div>

            {canFlip && (
              <button
                type="button"
                onClick={handleFlipToggle}
                aria-label={t('product.card3d.flipToBack')}
                title={t('product.card3d.flipToBack')}
                className="w-9 h-9 shrink-0 flex items-center justify-center border backdrop-blur-md transition-transform hover:scale-105 cursor-pointer"
                style={{
                  backgroundColor: glassStripBg,
                  borderColor: frameBorder,
                  color: textPrimary,
                }}
              >
                <i className="bi bi-arrow-repeat text-sm" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Floating isolated product cutout with true Z-depth parallax */}
          <div
            className="relative z-10 flex-1 min-h-0 flex items-center justify-center"
            style={{
              transform: reducedMotion ? 'none' : 'translateZ(46px)',
              transformStyle: 'preserve-3d',
            }}
          >
            {/* Subtle grounded shadow cast onto the card backdrop */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-[8%] left-1/2 -translate-x-1/2 w-[56%] h-[8%] rounded-full"
              style={{
                background: isMakeup
                  ? 'radial-gradient(ellipse at center, rgba(0, 0, 0, 0.65) 0%, rgba(0, 0, 0, 0) 72%)'
                  : isDarkSurface
                    ? 'radial-gradient(ellipse at center, rgba(0, 0, 0, 0.56) 0%, rgba(0, 0, 0, 0) 72%)'
                    : 'radial-gradient(ellipse at center, rgba(56, 39, 30, 0.28) 0%, rgba(56, 39, 30, 0) 72%)',
                transform: reducedMotion ? 'translateX(-50%)' : 'translate3d(-50%, 0, -28px)',
              }}
            />

            <ThemeProductImage
              imgRef={cutoutRef}
              src={displayImage}
              universe={universe}
              shadeHex={shadeHex}
              alt={displayTitle || alt}
              loading="eager"
              cutoutPaddingClass={compact ? 'p-5' : 'p-7'}
              smartQuality={true}
              transparentBackdrop={true}
              showStudioDecor={false}
              className="w-full h-full"
              imgClassName={
                !reducedMotion && tilt.active ? 'scale-[1.045]' : 'scale-100'
              }
            />
          </div>

          {/* Bottom floating glass editorial strip */}
          <div
            className="relative z-20 mx-3 mb-3 px-4 py-3.5 border backdrop-blur-md flex items-center justify-between gap-4"
            style={{
              backgroundColor: glassStripBg,
              borderColor: frameBorder,
              color: textPrimary,
              transform: 'translateZ(30px)',
            }}
          >
            <div className="min-w-0 flex flex-col gap-0.5">
              <div className="flex items-center gap-2">
                {activeShadeObj && (
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 border"
                    style={{
                      backgroundColor: activeShadeObj.hex,
                      borderColor: isDarkSurface ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.2)',
                    }}
                    title={activeShadeObj.name}
                  />
                )}
                <span className="font-display text-sm sm:text-base leading-snug truncate">
                  {displayTitle}
                </span>
              </div>
              {activeShadeObj?.name && (
                <span
                  className="text-[11px] truncate"
                  style={{ color: textMuted }}
                >
                  {activeShadeObj.name}
                </span>
              )}
            </div>

            <div className="flex flex-col items-end shrink-0">
              {displayPrice && (
                <span className="text-sm font-medium tabular-nums">
                  {displayPrice}
                </span>
              )}
              {displayRating && (
                <span
                  className="text-[11px] tabular-nums"
                  style={{ color: textMuted }}
                >
                  ★ {displayRating}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* ================= BACK FACE ================= */}
        <div
          className="absolute inset-0 overflow-hidden border flex flex-col"
          style={{
            ...backdropStyle,
            borderColor: frameBorder,
            color: textPrimary,
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
            transform: 'rotateY(180deg)',
            transformStyle: 'preserve-3d',
            boxShadow: isMakeup
              ? `0 ${shadowY}px 48px -18px rgba(0, 0, 0, 0.78)`
              : `0 ${shadowY}px 44px -18px rgba(48, 34, 28, 0.34)`,
          }}
        >
          {/* Matte tinted overlay for high readability on back face */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundColor: isMakeup
                ? 'rgba(20, 9, 14, 0.72)'
                : isDarkSurface
                  ? 'rgba(20, 17, 15, 0.78)'
                  : 'rgba(250, 244, 238, 0.78)',
            }}
          />

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-3 border"
            style={{ borderColor: innerLine }}
          />

          <div className="relative z-10 flex flex-col h-full p-6 gap-4">
            {/* Back header */}
            <div className="flex items-start justify-between gap-3 border-b pb-3.5" style={{ borderColor: frameBorder }}>
              <div className="min-w-0">
                <div
                  className="flex items-center gap-2 text-[10px] uppercase tracking-[0.18em] mb-1"
                  style={{ color: textMuted }}
                >
                  {displayBrand && <span>{displayBrand}</span>}
                  {displaySku && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{displaySku}</span>
                    </>
                  )}
                </div>
                <h3 className="font-display text-lg sm:text-xl leading-tight line-clamp-2">
                  {displayTitle}
                </h3>
              </div>

              <button
                type="button"
                onClick={handleFlipToggle}
                aria-label={t('product.card3d.flipToFront')}
                title={t('product.card3d.flipToFront')}
                className="w-9 h-9 shrink-0 flex items-center justify-center border cursor-pointer hover:opacity-80 transition-opacity"
                style={{
                  borderColor: frameBorder,
                  color: textPrimary,
                  backgroundColor: glassStripBg,
                }}
              >
                <i className="bi bi-arrow-left text-sm" aria-hidden="true" />
              </button>
            </div>

            {/* Price / Volume / Rating strip */}
            <div
              className="flex items-center justify-between gap-3 text-xs uppercase tracking-[0.14em]"
              style={{ color: textMuted }}
            >
              <span>{displayVolume || (isMakeup ? t('nav.makeup') : t('nav.skincare'))}</span>
              <div className="flex items-center gap-3">
                {displayRating && <span className="tabular-nums">★ {displayRating}</span>}
                {displayPrice && (
                  <span className="font-medium tabular-nums text-sm" style={{ color: textPrimary }}>
                    {displayPrice}
                  </span>
                )}
              </div>
            </div>

            {/* Shades switcher if multiple */}
            {shades.length > 0 && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.16em]" style={{ color: textMuted }}>
                  <span>{t('product.shades')}</span>
                  <span style={{ color: textPrimary }}>{activeShadeObj?.name}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {shades.slice(0, 8).map((s) => {
                    const isActive = activeShadeObj?.id === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => onSelectShade?.(s)}
                        aria-label={s.name}
                        title={s.name}
                        className="w-7 h-7 rounded-full border transition-transform hover:scale-110 cursor-pointer"
                        style={{
                          backgroundColor: s.hex,
                          borderColor: isActive ? textPrimary : frameBorder,
                          boxShadow: isActive ? `0 0 0 2px ${glassStripBg}, 0 0 0 3px ${textPrimary}` : 'none',
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {/* Scrollable details */}
            <div className="flex-1 min-h-0 overflow-y-auto pr-1 flex flex-col gap-3.5 text-sm leading-relaxed">
              {product && localize(product.description) && (
                <div>
                  <div className="text-[10px] uppercase tracking-[0.16em] mb-1" style={{ color: textMuted }}>
                    {t('product.tabs.description')}
                  </div>
                  <p style={{ color: textPrimary }} className="opacity-90 text-[13px]">
                    {localize(product.description)}
                  </p>
                </div>
              )}

              {product && localize(product.ingredients) && (
                <div>
                  <div className="text-[10px] uppercase tracking-[0.16em] mb-1" style={{ color: textMuted }}>
                    {t('product.tabs.ingredients')}
                  </div>
                  <p style={{ color: textMuted }} className="text-xs leading-relaxed">
                    {localize(product.ingredients)}
                  </p>
                </div>
              )}

              {product && localize(product.usage) && (
                <div>
                  <div className="text-[10px] uppercase tracking-[0.16em] mb-1" style={{ color: textMuted }}>
                    {t('product.tabs.usage')}
                  </div>
                  <p style={{ color: textMuted }} className="text-xs leading-relaxed">
                    {localize(product.usage)}
                  </p>
                </div>
              )}
            </div>

            {onAddToCart && product && (
              <button
                type="button"
                disabled={product.stock <= 0}
                onClick={(e) => {
                  e.stopPropagation();
                  onAddToCart(e);
                }}
                className="w-full py-3 px-4 text-[11px] uppercase tracking-[0.18em] font-medium border transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
                style={{
                  backgroundColor: textPrimary,
                  borderColor: textPrimary,
                  color: isDarkSurface ? '#1A0F14' : '#FBF5F1',
                }}
              >
                {product.stock <= 0 ? t('common.outOfStock') : t('common.addToCart')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Fullscreen interactive 3D Card popup opened when clicking an API product in the catalog/grid.
 * Rendered via Portal so it always floats cleanly above all cards and sticky headers.
 */
export function ApiProduct3DCardModal({
  open,
  onClose,
  product,
  brandName = '',
}) {
  const { localize, t } = useI18n();
  const { reducedMotion } = useTheme();
  const { addToCart, toggleFavorite, isFavorite } = useCart();
  const { showToast } = useToast();

  const [selectedShade, setSelectedShade] = useState(null);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    if (open && product) {
      setSelectedShade(product.shades?.[0] || null);
      setFlipped(false);
    }
  }, [open, product]);

  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;

  const fav = product ? isFavorite(product.id) : false;
  const outOfStock = !product || product.stock <= 0;

  const handleAddToCart = (e) => {
    if (!product || outOfStock) return;
    const rect = e?.currentTarget?.getBoundingClientRect?.() || null;
    const ok = addToCart(product, selectedShade || product.shades?.[0], 1, rect);
    if (ok) {
      showToast(`${localize(product.name)} — ${t('product.addedToast')}`, 'success');
    }
  };

  const handleFav = () => {
    if (!product) return;
    const added = toggleFavorite(product.id);
    showToast(added ? t('product.favoriteAdded') : t('product.favoriteRemoved'), 'info');
  };

  return createPortal(
    <AnimatePresence>
      {open && product && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={localize(product.name)}
          initial={reducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0.01 : 0.28 }}
          onClick={onClose}
          className="fixed inset-0 z-[120] flex flex-col items-center justify-center p-4 sm:p-6 overflow-y-auto"
          style={{
            backgroundColor: 'rgba(14, 9, 11, 0.78)',
            backdropFilter: 'blur(14px)',
            WebkitBackdropFilter: 'blur(14px)',
          }}
        >
          {/* Close bar */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] flex items-center justify-between gap-3 mb-3 text-xs uppercase tracking-[0.18em]"
            style={{ color: 'rgba(249, 241, 236, 0.76)' }}
          >
            <span className="flex items-center gap-2">
              <i className="bi bi-arrows-move text-xs" aria-hidden="true" />
              <span>{t('product.card3d.tiltHint')}</span>
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.close')}
              className="w-10 h-10 flex items-center justify-center border cursor-pointer hover:opacity-80 transition-opacity"
              style={{
                borderColor: 'rgba(249, 241, 236, 0.24)',
                backgroundColor: 'rgba(28, 15, 20, 0.56)',
                color: '#F9F1EC',
              }}
            >
              <i className="bi bi-x-lg text-sm" aria-hidden="true" />
            </button>
          </div>

          {/* Centered interactive 3D card */}
          <motion.div
            onClick={(e) => e.stopPropagation()}
            initial={
              reducedMotion
                ? false
                : { opacity: 0, scale: 0.86, y: 28, rotateX: 14, rotateY: -8 }
            }
            animate={{ opacity: 1, scale: 1, y: 0, rotateX: 0, rotateY: 0 }}
            exit={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.9, y: 18 }
            }
            transition={{
              duration: reducedMotion ? 0.01 : 0.48,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="w-full max-w-[400px] sm:max-w-[420px]"
            style={{ perspective: '1400px' }}
          >
            <ApiProduct3DCard
              product={product}
              brandName={brandName}
              selectedShade={selectedShade}
              onSelectShade={setSelectedShade}
              flipped={flipped}
              onFlipChange={setFlipped}
              onAddToCart={handleAddToCart}
            />
          </motion.div>

          {/* Clean action strip below the 3D card */}
          <motion.div
            onClick={(e) => e.stopPropagation()}
            initial={reducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: reducedMotion ? 0.01 : 0.36, delay: reducedMotion ? 0 : 0.08 }}
            className="w-full max-w-[420px] mt-7 flex flex-col gap-3"
          >
            {/* Shades selector row */}
            {product.shades?.length > 1 && (
              <div className="flex items-center justify-center flex-wrap gap-2.5 pb-1">
                {product.shades.slice(0, 8).map((shade) => {
                  const active = selectedShade?.id === shade.id;
                  return (
                    <button
                      key={shade.id}
                      type="button"
                      onClick={() => setSelectedShade(shade)}
                      aria-label={shade.name}
                      title={shade.name}
                      className="w-7 h-7 rounded-full border transition-transform hover:scale-110 cursor-pointer"
                      style={{
                        backgroundColor: shade.hex,
                        borderColor: active ? '#F9F1EC' : 'rgba(249, 241, 236, 0.32)',
                        boxShadow: active
                          ? '0 0 0 2px rgba(14, 9, 11, 0.8), 0 0 0 3.5px #F9F1EC'
                          : 'none',
                      }}
                    />
                  );
                })}
              </div>
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={outOfStock}
                onClick={handleAddToCart}
                className="flex-1 h-11 px-4 text-[11px] uppercase tracking-[0.18em] font-medium border transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
                style={{
                  backgroundColor: '#F9F1EC',
                  borderColor: '#F9F1EC',
                  color: '#1C0F14',
                }}
              >
                {outOfStock ? t('common.outOfStock') : t('common.addToCart')}
              </button>

              <button
                type="button"
                onClick={() => setFlipped((prev) => !prev)}
                className="h-11 px-3.5 text-[11px] uppercase tracking-[0.14em] border flex items-center gap-1.5 cursor-pointer hover:opacity-85 transition-opacity whitespace-nowrap"
                style={{
                  backgroundColor: 'rgba(28, 15, 20, 0.6)',
                  borderColor: 'rgba(249, 241, 236, 0.28)',
                  color: '#F9F1EC',
                }}
              >
                <i className="bi bi-arrow-repeat text-sm" aria-hidden="true" />
                <span>{flipped ? t('product.card3d.frontView') : t('product.card3d.backView')}</span>
              </button>

              <button
                type="button"
                onClick={handleFav}
                aria-label={fav ? t('product.favoriteRemoved') : t('product.favoriteAdded')}
                className="w-11 h-11 shrink-0 border flex items-center justify-center cursor-pointer hover:opacity-85 transition-opacity"
                style={{
                  backgroundColor: 'rgba(28, 15, 20, 0.6)',
                  borderColor: 'rgba(249, 241, 236, 0.28)',
                  color: fav ? '#FF6B8B' : '#F9F1EC',
                }}
              >
                <i className={`bi ${fav ? 'bi-heart-fill' : 'bi-heart'} text-base`} aria-hidden="true" />
              </button>
            </div>

            <Link
              to={`/product/${product.id}`}
              onClick={onClose}
              className="text-center py-2 text-[11px] uppercase tracking-[0.2em] hover:opacity-100 transition-opacity"
              style={{ color: 'rgba(249, 241, 236, 0.8)' }}
            >
              {t('product.card3d.viewFullPage')} →
            </Link>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
