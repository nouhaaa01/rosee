import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import * as THREE from 'three';
import { useTheme } from '../../context/ThemeContext.jsx';
import { useI18n } from '../../context/I18nContext.jsx';

/**
 * Écran d'ouverture éditorial avec logo Rosée et barre de progression réelle
 * synchronisée avec le chargement des données JSON, des polices et des ressources 3D
 * (THREE.DefaultLoadingManager), suivi d'un lever de rideau fluide.
 */
export function Preloader({ ready }) {
  const { reducedMotion } = useTheme();
  const { t } = useI18n();

  const [threeProgress, setThreeProgress] = useState(100);
  const [fontsReady, setFontsReady] = useState(false);
  const [displayProgress, setDisplayProgress] = useState(0);
  const [visible, setVisible] = useState(() => {
    try {
      return sessionStorage.getItem('rosee_intro_done') !== 'true';
    } catch {
      return true;
    }
  });

  // Suit les chargements réels Three.js (modèles GLB, textures, HDR) s'il y en a au démarrage
  useEffect(() => {
    if (!visible) return undefined;

    const manager = THREE.DefaultLoadingManager;
    const prevStart = manager.onStart;
    const prevProgress = manager.onProgress;
    const prevLoad = manager.onLoad;
    const prevError = manager.onError;

    manager.onStart = (url, loaded, total) => {
      if (total > 0) setThreeProgress(Math.round((loaded / total) * 100));
      prevStart?.(url, loaded, total);
    };
    manager.onProgress = (url, loaded, total) => {
      if (total > 0) setThreeProgress(Math.round((loaded / total) * 100));
      prevProgress?.(url, loaded, total);
    };
    manager.onLoad = () => {
      setThreeProgress(100);
      prevLoad?.();
    };
    manager.onError = (url) => {
      setThreeProgress(100);
      prevError?.(url);
    };

    return () => {
      manager.onStart = prevStart;
      manager.onProgress = prevProgress;
      manager.onLoad = prevLoad;
      manager.onError = prevError;
    };
  }, [visible]);

  // Suit le chargement des polices typographiques (Fraunces / Manrope / Tajawal)
  useEffect(() => {
    if (!visible) return undefined;
    let active = true;
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (active) setFontsReady(true);
      });
    } else {
      setFontsReady(true);
    }
    return () => {
      active = false;
    };
  }, [visible]);

  // Calcule la progression réelle combinée (données JSON + polices + ressources 3D)
  useEffect(() => {
    if (!visible) return undefined;

    if (reducedMotion && ready) {
      setDisplayProgress(100);
      setVisible(false);
      return undefined;
    }

    const dataScore = ready ? 50 : 18;
    const fontScore = fontsReady ? 25 : 8;
    const threeScore = Math.round((threeProgress / 100) * 25);
    const target = Math.min(100, dataScore + fontScore + threeScore);

    const frame = requestAnimationFrame(() => {
      setDisplayProgress((prev) => (target > prev ? target : prev));
    });

    return () => cancelAnimationFrame(frame);
  }, [ready, fontsReady, threeProgress, visible, reducedMotion]);

  // Déclenche le lever de rideau dès que tout est prêt à 100 %
  useEffect(() => {
    if (ready && fontsReady && displayProgress >= 100) {
      const timer = setTimeout(() => {
        setVisible(false);
        try {
          sessionStorage.setItem('rosee_intro_done', 'true');
        } catch {
          // Ignorer si sessionStorage est bloqué
        }
      }, 360);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [ready, fontsReady, displayProgress]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ y: 0 }}
          exit={{ y: '-100%' }}
          transition={{ duration: reducedMotion ? 0.01 : 0.85, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center px-6"
          style={{
            backgroundColor: 'var(--color-bg)',
            color: 'var(--color-text)',
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col items-center gap-7 w-full max-w-xs"
          >
            <span className="font-display text-4xl sm:text-5xl tracking-tight">
              {t('brand')}
            </span>

            <div
              className="w-full h-[1px] overflow-hidden relative"
              style={{ backgroundColor: 'var(--color-border)' }}
            >
              <motion.div
                className="h-full"
                style={{ backgroundColor: 'var(--color-text)' }}
                animate={{ width: `${displayProgress}%` }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              />
            </div>

            <div
              className="w-full flex items-center justify-between text-[10px] uppercase tracking-[0.24em] tabular-nums"
              style={{ color: 'var(--color-text-muted)' }}
            >
              <span>{t('brand')} · 2026</span>
              <span>{displayProgress}%</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
