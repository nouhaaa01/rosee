import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import fr from '../i18n/fr.json';
import ar from '../i18n/ar.json';
import en from '../i18n/en.json';

const DICTIONARIES = { fr, ar, en };
const STORAGE_LANG_KEY = 'rosee_lang';

const I18nContext = createContext(null);

/**
 * Fournit la traduction multilingue (FR / AR / EN) avec bascule automatique RTL
 * pour l'arabe et sauvegarde de la langue choisie dans localStorage.
 */
export function I18nProvider({ children }) {
  const [lang, setLang] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_LANG_KEY);
      return saved && DICTIONARIES[saved] ? saved : 'fr';
    } catch {
      return 'fr';
    }
  });

  // Met à jour les attributs lang et dir sur <html> à chaque changement de langue
  useEffect(() => {
    const html = document.documentElement;
    html.setAttribute('lang', lang);
    html.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
    try {
      localStorage.setItem(STORAGE_LANG_KEY, lang);
    } catch {
      // Ignorer si localStorage est indisponible
    }
  }, [lang]);

  /**
   * Récupère une clé imbriquée (ex: "hero.titleSkincare") et remplace {param}.
   */
  const t = useCallback(
    (key, params = {}) => {
      const dict = DICTIONARIES[lang] || DICTIONARIES.fr;
      const parts = key.split('.');
      let value = dict;
      for (const part of parts) {
        value = value?.[part];
        if (value === undefined) break;
      }
      if (typeof value !== 'string') return key;
      return Object.entries(params).reduce(
        (acc, [paramKey, paramVal]) => acc.replace(`{${paramKey}}`, String(paramVal)),
        value
      );
    },
    [lang]
  );

  /**
   * Récupère le texte localisé d'un champ objet { fr, ar, en }.
   */
  const localize = useCallback(
    (field) => {
      if (!field) return '';
      if (typeof field === 'string') return field;
      return field[lang] || field.fr || field.en || '';
    },
    [lang]
  );

  /**
   * Formate un prix en MAD selon la langue active.
   */
  const formatPrice = useCallback(
    (amount) => {
      const num = Number(amount) || 0;
      const currencyLabel = lang === 'ar' ? 'د.م' : 'MAD';
      return `${num.toLocaleString(lang === 'ar' ? 'ar-MA' : 'fr-MA')} ${currencyLabel}`;
    },
    [lang]
  );

  return (
    <I18nContext.Provider
      value={{
        lang,
        setLang,
        isRtl: lang === 'ar',
        t,
        localize,
        formatPrice,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}

/** Lit la langue et les fonctions de traduction partagées par l'interface. */
export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n doit être utilisé dans un I18nProvider');
  }
  return ctx;
}
