import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useTheme } from '../../context/ThemeContext.jsx';
import { useI18n } from '../../context/I18nContext.jsx';
import { Scene } from './Scene.jsx';
import { ProductModel } from './ProductModel.jsx';
import {
  handleProductImageError,
  resolveProductImage,
} from '../../utils/productImage.js';
import {
  getThemedBackdropStyle,
  useProductCutout,
} from '../../utils/backgroundRemoval.js';
import { ApiProduct3DCard } from '../storefront/ApiProduct3DCard.jsx';

/**
 * Visionneuse 3D unifiée de Rosée :
 * - mode="hero" : scène éditoriale pilotée par la souris et le scroll
 * - mode="product" : inspecteur 360° pour les articles Rosée, ou carte article statique pour les produits issus des APIs
 */
export function Viewer({
  modelType = 'serum',
  glbUrl = null,
  shadeHex = '#E8C4C0',
  productLabel = {},
  universe = 'skincare',
  mode = 'product',
  scrollProgress = 0,
  hotspots = [],
  lightweight = false,
  disableWheelZoom = false,
  disable3d = false,
  fallbackImage = null,
  alt = '',
  className = '',
}) {
  const { reducedMotion, darkMode } = useTheme();
  const { t } = useI18n();
  const [activeHotspot, setActiveHotspot] = useState(null);
  const hotspotElsRef = useRef({});
  const resolvedAlt = alt || t('product.viewerAlt');

  const isApiProxyImage =
    typeof fallbackImage === 'string' && fallbackImage.trim().startsWith('/api/image-proxy');
  const shouldCheckCutout = mode === 'product' && !glbUrl && Boolean(fallbackImage);
  const cutoutData = useProductCutout(shouldCheckCutout ? fallbackImage : '', universe);
  const showStaticCard =
    mode === 'product' && !glbUrl && (disable3d || isApiProxyImage || cutoutData.isCutout);

  const fallbackVisual = (
    <div className="w-full h-full flex items-center justify-center p-6">
      {fallbackImage ? (
        <img
          src={resolveProductImage(fallbackImage, universe)}
          alt={resolvedAlt}
          onError={(e) => handleProductImageError(e, universe)}
          className="w-4/5 h-4/5 object-cover border shadow-lg"
          style={{ borderColor: 'var(--color-border)' }}
        />
      ) : (
        <div
          className="w-10 h-10 border-2 border-t-transparent rounded-full animate-spin"
          style={{ borderColor: 'var(--color-secondary)', borderTopColor: 'transparent' }}
        />
      )}
    </div>
  );

  // Carte 3D interactive pour les produits issus des APIs (aperçu Admin / détail)
  if (showStaticCard) {
    return (
      <div className={`w-full max-w-[420px] mx-auto pb-4 ${className}`}>
        <ApiProduct3DCard
          compact
          fallbackImage={fallbackImage}
          fallbackLabel={productLabel}
          universe={universe}
          shadeHex={shadeHex}
          alt={resolvedAlt}
        />
      </div>
    );
  }

  const visibleHotspots = mode === 'product' ? hotspots : [];
  const backdropStyle = {
    backgroundColor: 'var(--color-surface)',
    backgroundImage: `radial-gradient(circle at 50% 45%, ${shadeHex}33 0%, transparent 65%)`,
  };

  return (
    <div
      className={`relative w-full aspect-[3/4] max-h-[620px] overflow-hidden border ${className}`}
      style={{
        borderColor: 'var(--color-border)',
        ...backdropStyle,
        transition: 'background-color 800ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    >
      {shouldCheckCutout && !cutoutData.ready ? (
        <div
          className="w-full h-full flex items-center justify-center"
          style={getThemedBackdropStyle(universe, shadeHex, darkMode)}
        >
          <div
            className="w-9 h-9 border-2 border-t-transparent rounded-full animate-spin"
            style={{ borderColor: 'var(--color-secondary)', borderTopColor: 'transparent' }}
          />
        </div>
      ) : (
        <Scene
          universe={universe}
          orbit={mode === 'product'}
          reducedMotion={reducedMotion}
          scrollProgress={scrollProgress}
          lightweight={lightweight}
          disableWheelZoom={disableWheelZoom}
          fallbackVisual={fallbackVisual}
        >
          {({ lowQuality }) => (
            <ProductModel
              modelType={modelType}
              glbUrl={glbUrl}
              universe={universe}
              shadeHex={shadeHex}
              productLabel={productLabel}
              lowQuality={lowQuality}
              reducedMotion={reducedMotion}
              scrollProgress={mode === 'hero' ? scrollProgress : 0}
              followMouse={mode === 'hero'}
              instantSwitch={mode === 'product'}
              hotspots={visibleHotspots}
              hotspotElsRef={hotspotElsRef}
            />
          )}
        </Scene>
      )}

      {/* Points d'intérêt en superposition React native (sans racine DOM séparée) */}
      {visibleHotspots.length > 0 && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
          {visibleHotspots.map((spot) => {
            const isOpen = activeHotspot === spot.id;
            return (
              <div
                key={spot.id}
                ref={(el) => {
                  if (el) hotspotElsRef.current[spot.id] = el;
                  else delete hotspotElsRef.current[spot.id];
                }}
                className="absolute top-0 left-0 flex flex-col items-center transition-opacity duration-200"
                style={{ opacity: 0 }}
              >
                <button
                  type="button"
                  onClick={() => setActiveHotspot(isOpen ? null : spot.id)}
                  aria-label={spot.label}
                  className="pointer-events-auto w-7 h-7 rounded-full border flex items-center justify-center text-xs font-medium shadow-md transition-transform hover:scale-110"
                  style={{
                    backgroundColor: 'var(--color-surface-elevated)',
                    borderColor: 'var(--color-text)',
                    color: 'var(--color-text)',
                  }}
                >
                  {isOpen ? '−' : '+'}
                </button>
                <AnimatePresence>
                  {isOpen && (
                    <motion.div
                      initial={reducedMotion ? false : { opacity: 0, y: -4, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.96 }}
                      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                      className="pointer-events-auto mt-2 px-3 py-1.5 border text-[11px] whitespace-nowrap shadow-xl"
                      style={{
                        backgroundColor: 'var(--color-surface-elevated)',
                        borderColor: 'var(--color-border)',
                        color: 'var(--color-text)',
                      }}
                    >
                      {spot.label}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      )}

      {/* Indication discrète d'interaction en mode fiche produit */}
      {mode === 'product' && !lightweight && (
        <div
          className="pointer-events-none absolute bottom-3 inset-x-0 flex justify-center z-10"
          aria-hidden="true"
        >
          <span
            className="px-3 py-1 text-[10px] uppercase tracking-[0.2em] border"
            style={{
              backgroundColor: 'var(--color-glass)',
              borderColor: 'var(--color-border)',
              color: 'var(--color-text-muted)',
            }}
          >
            {t('product.interactCue')}
          </span>
        </div>
      )}
    </div>
  );
}
