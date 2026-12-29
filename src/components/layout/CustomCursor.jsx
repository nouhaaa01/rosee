import { useEffect, useState } from 'react';
import { motion, useMotionValue, useSpring } from 'motion/react';
import { useTheme } from '../../context/ThemeContext.jsx';
import { useI18n } from '../../context/I18nContext.jsx';

/**
 * Curseur personnalisé fluide sur ordinateur (pointeur fin uniquement).
 * S'agrandit sur les liens/boutons et affiche "Voir" sur les cartes produits.
 */
export function CustomCursor() {
  const { reducedMotion } = useTheme();
  const { t } = useI18n();
  const [enabled, setEnabled] = useState(false);
  const [mode, setMode] = useState('default'); // 'default' | 'link' | 'view'

  const mouseX = useMotionValue(-100);
  const mouseY = useMotionValue(-100);
  const x = useSpring(mouseX, { stiffness: 420, damping: 32 });
  const y = useSpring(mouseY, { stiffness: 420, damping: 32 });

  useEffect(() => {
    if (reducedMotion || typeof window === 'undefined') {
      document.body.classList.remove('has-custom-cursor');
      return undefined;
    }
    const isFinePointer = window.matchMedia('(pointer: fine)').matches;
    if (!isFinePointer) return undefined;

    setEnabled(true);
    document.body.classList.add('has-custom-cursor');

    const handleMove = (e) => {
      mouseX.set(e.clientX);
      mouseY.set(e.clientY);

      const target = e.target;
      if (!target || typeof target.closest !== 'function') return;

      if (target.closest('[data-cursor="view"]')) {
        setMode('view');
      } else if (target.closest('a, button, [role="button"], input, select')) {
        setMode('link');
      } else {
        setMode('default');
      }
    };

    const handleLeave = () => {
      mouseX.set(-100);
      mouseY.set(-100);
    };

    window.addEventListener('mousemove', handleMove, { passive: true });
    document.addEventListener('mouseleave', handleLeave);

    return () => {
      document.body.classList.remove('has-custom-cursor');
      window.removeEventListener('mousemove', handleMove);
      document.removeEventListener('mouseleave', handleLeave);
    };
  }, [reducedMotion, mouseX, mouseY]);

  if (!enabled || reducedMotion) return null;

  const size = mode === 'view' ? 68 : mode === 'link' ? 36 : 14;

  return (
    <motion.div
      aria-hidden="true"
      className="fixed top-0 left-0 z-[95] pointer-events-none rounded-full flex items-center justify-center border"
      style={{
        x,
        y,
        translateX: '-50%',
        translateY: '-50%',
        width: size,
        height: size,
        backgroundColor: mode === 'view' ? 'var(--color-text)' : 'transparent',
        borderColor: 'var(--color-text)',
        color: 'var(--color-bg)',
        transition: 'width 220ms ease, height 220ms ease, background-color 220ms ease',
      }}
    >
      {mode === 'view' && (
        <span className="text-[10px] uppercase tracking-[0.18em] font-semibold">
          {t('common.view')}
        </span>
      )}
    </motion.div>
  );
}
