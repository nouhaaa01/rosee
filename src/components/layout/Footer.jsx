import { Link } from 'react-router-dom';
import { useI18n } from '../../context/I18nContext.jsx';

/**
 * Pied de page éditorial sobre.
 */
export function Footer() {
  const { t, lang, setLang } = useI18n();

  return (
    <footer
      className="border-t mt-24"
      style={{
        borderColor: 'var(--color-border)',
        backgroundColor: 'var(--color-surface)',
      }}
    >
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 py-14 grid grid-cols-1 md:grid-cols-12 gap-10">
        <div className="md:col-span-5 flex flex-col gap-3">
          <span className="font-display text-3xl">{t('brand')}</span>
          <p className="text-sm max-w-sm" style={{ color: 'var(--color-text-muted)' }}>
            {t('footer.tagline')}
          </p>
        </div>

        <div className="md:col-span-4 flex flex-col gap-2 text-xs uppercase tracking-[0.16em]">
          <Link to="/" className="py-1 hover:opacity-70">
            {t('nav.home')}
          </Link>
          <Link to="/catalog" className="py-1 hover:opacity-70">
            {t('nav.catalog')}
          </Link>
          <Link to="/account" className="py-1 hover:opacity-70">
            {t('nav.account')}
          </Link>
        </div>

        <div className="md:col-span-3 flex flex-col items-start md:items-end justify-between gap-6">
          <div className="flex items-center gap-2">
            {['fr', 'ar', 'en'].map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setLang(code)}
                className="px-3 py-1.5 border text-[11px] uppercase tracking-[0.14em]"
                style={{
                  borderColor: lang === code ? 'var(--color-text)' : 'var(--color-border)',
                }}
              >
                {code.toUpperCase()}
              </button>
            ))}
          </div>
          <div className="flex flex-col items-start md:items-end gap-1">
            <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
              {t('footer.weatherAttribution')}
            </p>
            <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
              {t('footer.rights')}
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
