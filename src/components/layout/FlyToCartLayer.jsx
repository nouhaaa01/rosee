import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useCart } from '../../context/CartContext.jsx';
import { useTheme } from '../../context/ThemeContext.jsx';

/**
 * Anime une miniature du produit qui vole depuis le bouton d'ajout
 * jusqu'à l'icône panier dans la barre de navigation.
 */
export function FlyToCartLayer() {
  const { flyEvent, clearFlyEvent } = useCart();
  const { reducedMotion } = useTheme();
  const [target, setTarget] = useState(null);

  useEffect(() => {
    if (!flyEvent || reducedMotion) {
      if (flyEvent && reducedMotion) clearFlyEvent();
      return undefined;
    }

    const cartEl = document.querySelector('[data-cart-target]');
    if (cartEl) {
      const rect = cartEl.getBoundingClientRect();
      setTarget({
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      });
    } else {
      setTarget({ x: window.innerWidth - 48, y: 32 });
    }

    const timer = setTimeout(() => {
      clearFlyEvent();
      setTarget(null);
    }, 700);

    return () => clearTimeout(timer);
  }, [flyEvent, reducedMotion, clearFlyEvent]);

  return (
    <AnimatePresence>
      {flyEvent && target && !reducedMotion && (
        <motion.div
          key={flyEvent.id}
          aria-hidden="true"
          initial={{
            position: 'fixed',
            left: flyEvent.from.x - 24,
            top: flyEvent.from.y - 24,
            width: 48,
            height: 60,
            opacity: 1,
            scale: 1,
            zIndex: 96,
            pointerEvents: 'none',
          }}
          animate={{
            left: target.x - 10,
            top: target.y - 10,
            width: 20,
            height: 24,
            opacity: 0.2,
            scale: 0.45,
          }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          className="overflow-hidden border shadow-xl"
          style={{ borderColor: 'var(--color-border)' }}
        >
          <img
            src={flyEvent.image}
            alt=""
            className="w-full h-full object-cover"
            referrerPolicy="no-referrer"
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
