import { createContext, useContext, useEffect, useState } from 'react';

const STORAGE_DARK_KEY = 'rosee_dark_mode';

const ThemeContext = createContext(null);

/**
 * Gère les deux univers esthétiques ("skincare" et "makeup") par détection automatique
 * (selon le scroll sur l'accueil, le produit consulté ou le filtre actif),
 * ainsi que le mode sombre et prefers-reduced-motion.
 */
export function ThemeProvider({ children }) {
  const [universe, setUniverse] = useState('skincare');

  const [darkMode, setDarkMode] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_DARK_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [reducedMotion, setReducedMotion] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  // Applique data-universe sur <html> pour déclencher la transition CSS de 800 ms
  useEffect(() => {
    document.documentElement.setAttribute('data-universe', universe);
  }, [universe]);

  // Synchronise la classe .dark sur <html>
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_DARK_KEY, String(darkMode));
    } catch {
      // Ignorer
    }
  }, [darkMode]);

  // Écoute les préférences système d'accessibilité pour les animations réduites
  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e) => setReducedMotion(e.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const toggleDarkMode = () => {
    setDarkMode((prev) => !prev);
  };

  return (
    <ThemeContext.Provider
      value={{
        universe,
        setUniverse,
        darkMode,
        setDarkMode,
        toggleDarkMode,
        reducedMotion,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

/** Lit les préférences visuelles partagées par l'interface. */
export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme doit être utilisé dans un ThemeProvider');
  }
  return ctx;
}
