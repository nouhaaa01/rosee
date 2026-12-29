import { useTheme } from '../../context/ThemeContext.jsx';
import { getThemedBackdropStyle, useProductCutout } from '../../utils/backgroundRemoval.js';
import { handleProductImageError } from '../../utils/productImage.js';

/**
 * Product image renderer that leaves existing Rosée editorial photos untouched,
 * and seamlessly replaces stark white packshot backgrounds with a transparent cutout
 * floating over the sculpted Rosée universe studio backdrop (or directly over a
 * transparent layer when mounted inside the interactive 3D card).
 */
export function ThemeProductImage({
  src,
  universe = 'skincare',
  shadeHex = null,
  alt = '',
  className = '',
  imgClassName = '',
  containerStyle = {},
  loading = 'lazy',
  cutoutPaddingClass = 'p-2.5',
  smartQuality = false,
  transparentBackdrop = false,
  showStudioDecor = true,
  imgRef = null,
}) {
  const { darkMode } = useTheme();
  const cutout = useProductCutout(src, universe);
  const themedBg = transparentBackdrop ? {} : getThemedBackdropStyle(universe, shadeHex, darkMode);
  const isMakeup = universe === 'makeup';

  const studioDecor =
    !transparentBackdrop && showStudioDecor ? (
      <>
        {/* Soft architectural arch backlight behind API packshots */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-[14%] top-[10%] bottom-[13%] rounded-t-full border"
          style={{
            borderColor: isMakeup
              ? 'rgba(217, 182, 140, 0.16)'
              : darkMode
                ? 'rgba(246, 239, 234, 0.12)'
                : 'rgba(255, 252, 248, 0.56)',
            background: isMakeup
              ? 'linear-gradient(180deg, rgba(217, 182, 140, 0.08) 0%, rgba(179, 18, 63, 0.03) 65%, rgba(0, 0, 0, 0) 100%)'
              : darkMode
                ? 'linear-gradient(180deg, rgba(255, 248, 240, 0.06) 0%, rgba(169, 188, 168, 0.04) 70%, rgba(0, 0, 0, 0) 100%)'
                : 'linear-gradient(180deg, rgba(255, 252, 248, 0.42) 0%, rgba(255, 252, 248, 0.1) 68%, rgba(255, 252, 248, 0) 100%)',
          }}
        />
        {/* Grounded studio plinth plane at the base */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[20%]"
          style={{
            background: isMakeup
              ? 'linear-gradient(180deg, rgba(16, 7, 11, 0) 0%, rgba(16, 7, 11, 0.44) 100%)'
              : darkMode
                ? 'linear-gradient(180deg, rgba(18, 14, 12, 0) 0%, rgba(18, 14, 12, 0.42) 100%)'
                : 'linear-gradient(180deg, rgba(174, 152, 134, 0) 0%, rgba(160, 138, 120, 0.24) 100%)',
          }}
        />
      </>
    ) : null;

  // While a candidate external API image is being processed, show the themed studio backdrop cleanly (no white flash)
  if (!cutout.ready) {
    return (
      <div
        className={`relative flex items-center justify-center overflow-hidden ${className}`}
        style={{ ...themedBg, ...containerStyle }}
        aria-busy="true"
      >
        {studioDecor}
      </div>
    );
  }

  // Regular editorial Rosée photos: render identically with zero changes
  if (!cutout.isExternal) {
    return (
      <img
        ref={imgRef}
        src={cutout.src}
        alt={alt}
        loading={loading}
        onError={(e) => handleProductImageError(e, universe)}
        className={className}
        style={containerStyle}
      />
    );
  }

  // External API photo whose background was NOT removed (e.g. dark/wood/lifestyle photo):
  // frame inside the upgraded Rosée studio backdrop without harsh cropping on tall bottles
  if (!cutout.isCutout) {
    const aspect = cutout.aspect || 1;
    const preserveFull = transparentBackdrop || smartQuality || aspect < 0.65 || aspect > 1.35;
    if (preserveFull) {
      return (
        <div
          className={`relative flex items-center justify-center overflow-hidden ${cutoutPaddingClass} ${className}`}
          style={{ ...themedBg, ...containerStyle }}
        >
          {studioDecor}
          <img
            ref={imgRef}
            src={cutout.src}
            alt={alt}
            loading={loading}
            onError={(e) => handleProductImageError(e, universe)}
            className={`relative z-[1] w-full h-full object-contain select-none transition-transform duration-500 ${
              transparentBackdrop ? '' : 'rounded-[2px]'
            } ${imgClassName}`}
            style={{
              filter: isMakeup
                ? 'drop-shadow(0 18px 26px rgba(0, 0, 0, 0.56))'
                : darkMode
                  ? 'drop-shadow(0 16px 24px rgba(0, 0, 0, 0.45))'
                  : 'drop-shadow(0 16px 22px rgba(48, 34, 28, 0.24))',
            }}
          />
        </div>
      );
    }

    return (
      <div
        className={`relative flex items-center justify-center overflow-hidden ${cutoutPaddingClass} ${className}`}
        style={{ ...themedBg, ...containerStyle }}
      >
        {studioDecor}
        <img
          ref={imgRef}
          src={cutout.src}
          alt={alt}
          loading={loading}
          onError={(e) => handleProductImageError(e, universe)}
          className={`relative z-[1] w-full h-full object-contain select-none transition-transform duration-500 ${imgClassName}`}
          style={{
            filter: isMakeup
              ? 'drop-shadow(0 16px 24px rgba(0, 0, 0, 0.5))'
              : darkMode
                ? 'drop-shadow(0 14px 20px rgba(0, 0, 0, 0.4))'
                : 'drop-shadow(0 14px 20px rgba(48, 34, 28, 0.22))',
          }}
        />
      </div>
    );
  }

  // Cap excessive upscaling solely on small API packshots (< 520px) so they never look blurry/pixelated
  const maxNative = Math.max(cutout.width || 0, cutout.height || 0);
  const shouldCapUpscale = smartQuality && maxNative > 0 && maxNative < 520;
  const imgSizeStyle = shouldCapUpscale
    ? {
        maxWidth: `min(100%, ${Math.round(cutout.width * 1.3)}px)`,
        maxHeight: `min(100%, ${Math.round(cutout.height * 1.3)}px)`,
        width: 'auto',
        height: 'auto',
      }
    : undefined;

  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden ${cutoutPaddingClass} ${className}`}
      style={{ ...themedBg, ...containerStyle }}
    >
      {studioDecor}
      {/* Subtle grounded studio pedestal shadow beneath the isolated product */}
      {!transparentBackdrop && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[10%] left-1/2 -translate-x-1/2 w-[58%] h-[8%] rounded-full"
          style={{
            background: isMakeup
              ? 'radial-gradient(ellipse at center, rgba(0, 0, 0, 0.62) 0%, rgba(0, 0, 0, 0) 72%)'
              : darkMode
                ? 'radial-gradient(ellipse at center, rgba(0, 0, 0, 0.52) 0%, rgba(0, 0, 0, 0) 72%)'
                : 'radial-gradient(ellipse at center, rgba(56, 39, 30, 0.26) 0%, rgba(56, 39, 30, 0) 72%)',
          }}
        />
      )}
      <img
        ref={imgRef}
        src={cutout.src}
        alt={alt}
        loading={loading}
        onError={(e) => handleProductImageError(e, universe)}
        className={`relative z-[1] object-contain select-none transition-transform duration-500 ${
          shouldCapUpscale ? '' : 'w-full h-full'
        } ${imgClassName}`}
        style={{
          ...imgSizeStyle,
          filter: isMakeup
            ? 'drop-shadow(0 18px 26px rgba(0, 0, 0, 0.58))'
            : darkMode
              ? 'drop-shadow(0 16px 22px rgba(0, 0, 0, 0.48))'
              : 'drop-shadow(0 14px 20px rgba(48, 34, 28, 0.26))',
        }}
      />
    </div>
  );
}

