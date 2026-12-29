import { useState } from 'react';
import { motion } from 'motion/react';
import { useTheme } from '../../context/ThemeContext.jsx';

/**
 * Emplacement de présentation produit (Hero & Fiche produit) :
 * Affiche le visuel éditorial haute définition avec flottement, inclinaison souris
 * et teinte en direct. Sera enrichi par la scène Three.js R3F à l'étape 2.
 */
export function HeroShowcaseSlot({
  image,
  alt,
  activeShadeHex = '#E8C4C0',
  scrollRotate = null,
  scrollY = null,
  hotspots = [],
}) {
  const { reducedMotion } = useTheme();
  const [mouseOffset, setMouseOffset] = useState({ x: 0, y: 0 });
  const [activeHotspot, setActiveHotspot] = useState(null);

  const handleMouseMove = (e) => {
    if (reducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width - 0.5) * 14;
    const y = ((e.clientY - rect.top) / rect.height - 0.5) * 14;
    setMouseOffset({ x, y });
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setMouseOffset({ x: 0, y: 0 })}
      className="relative w-full aspect-[3/4] max-h-[620px] flex items-center justify-center overflow-hidden border"
      style={{
        borderColor: 'var(--color-border)',
        backgroundColor: 'var(--color-surface)',
      }}
    >
      {/* Halo chromatique dynamique lié à la teinte sélectionnée */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none transition-colors duration-700"
        style={{
          background: `radial-gradient(circle at 50% 45%, ${activeShadeHex}44 0%, transparent 66%)`,
        }}
      />

      <motion.div
        style={{
          rotate: reducedMotion || !scrollRotate ? 0 : scrollRotate,
          y: reducedMotion || !scrollY ? 0 : scrollY,
          x: reducedMotion ? 0 : mouseOffset.x,
        }}
        animate={
          reducedMotion
            ? undefined
            : {
                translateY: [0, -8, 0],
              }
        }
        transition={{
          translateY: { duration: 5.5, repeat: Infinity, ease: 'easeInOut' },
        }}
        className="relative w-[82%] h-[84%] overflow-hidden shadow-2xl border"
      >
        <img
          src={image}
          alt={alt}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover transition-transform duration-700"
          style={{
            transform: reducedMotion
              ? undefined
              : `scale(1.03) translate(${mouseOffset.x * 0.35}px, ${mouseOffset.y * 0.35}px)`,
          }}
        />
        {/* Voile pigmentaire subtil sur la teinte choisie */}
        <div
          aria-hidden="true"
          className="absolute inset-0 mix-blend-soft-light opacity-35 transition-colors duration-500 pointer-events-none"
          style={{ backgroundColor: activeShadeHex }}
        />
      </motion.div>

      {/* Points d'intérêt cliquables (sur la fiche produit) */}
      {hotspots.map((spot) => {
        const open = activeHotspot === spot.id;
        return (
          <div
            key={spot.id}
            style={{ top: spot.top, left: spot.left }}
            className="absolute z-20"
          >
            <button
              type="button"
              onClick={() => setActiveHotspot(open ? null : spot.id)}
              aria-label={spot.label}
              className="w-7 h-7 rounded-full border flex items-center justify-center text-[11px] font-medium backdrop-blur-md transition-transform hover:scale-110"
              style={{
                backgroundColor: 'var(--color-glass)',
                borderColor: 'var(--color-text)',
                color: 'var(--color-text)',
              }}
            >
              {open ? '−' : '+'}
            </button>
            {open && (
              <div
                className="mt-2 px-3 py-2 border text-xs whitespace-nowrap shadow-lg backdrop-blur-md"
                style={{
                  backgroundColor: 'var(--color-surface-elevated)',
                  borderColor: 'var(--color-border)',
                  color: 'var(--color-text)',
                }}
              >
                {spot.label}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
