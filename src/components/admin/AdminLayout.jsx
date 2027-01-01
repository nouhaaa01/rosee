import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useI18n } from '../../context/I18nContext.jsx';
import { useTheme } from '../../context/ThemeContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { resetAllStoreData } from '../../services/dataService.js';
import { confirmAction } from '../../utils/confirmDialog.js';

/**
 * Mise en page dédiée de l'atelier d'administration :
 * - Barre latérale fixe sur desktop, tiroir coulissant responsive sur mobile (compatible RTL).
 * - Barre supérieure contextuelle avec langue, mode sombre et profil administrateur.
 * - Bouton de réinitialisation globale des données locales avec confirmation SweetAlert2.
 */
export function AdminLayout({ title, subtitle, actions = null, onDataReset, children }) {
  const { user, logout } = useAuth();
  const { t, lang, setLang, isRtl } = useI18n();
  const { darkMode, toggleDarkMode, setUniverse, reducedMotion } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  // Maintient la palette neutre Skincare (crème / sombre) dans l'atelier d'administration
  useEffect(() => {
    setUniverse('skincare');
  }, [setUniverse]);

  const navItems = [
    { to: '/admin', end: true, icon: 'bi-grid-1x2', label: t('admin.nav.dashboard') },
    { to: '/admin/products', icon: 'bi-droplet', label: t('admin.nav.products') },
    { to: '/admin/categories', icon: 'bi-tags', label: t('admin.nav.categories') },
    { to: '/admin/brands', icon: 'bi-gem', label: t('admin.nav.brands') },
    { to: '/admin/clients', icon: 'bi-people', label: t('admin.nav.clients') },
    { to: '/admin/orders', icon: 'bi-bag-check', label: t('admin.nav.orders') },
    { to: '/admin/apis', icon: 'bi-braces-asterisk', label: t('admin.nav.apis') },
  ];

  /** Recharge les seeds après confirmation et demande aux pages ouvertes de relire leurs dépôts. */
  const handleResetDemo = async () => {
    const confirmed = await confirmAction({
      title: t('admin.dialogs.confirmResetTitle'),
      text: t('admin.dialogs.confirmResetText'),
      confirmText: t('admin.dialogs.confirmBtn'),
      cancelText: t('admin.dialogs.cancelBtn'),
      danger: true,
    });
    if (!confirmed) return;

    setResetting(true);
    try {
      const ok = await resetAllStoreData();
      if (ok) {
        showToast(t('admin.dialogs.resetSuccess'), 'success');
        if (typeof onDataReset === 'function') {
          onDataReset();
        } else {
          window.dispatchEvent(new CustomEvent('rosee:data-reset'));
        }
      }
    } finally {
      setResetting(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between p-5">
      <div>
        {/* En-tête de marque dans la sidebar */}
        <div
          className="pb-5 mb-5 border-b flex items-center justify-between gap-2"
          style={{ borderColor: 'var(--color-border)' }}
        >
          <Link
            to="/admin"
            onClick={() => setDrawerOpen(false)}
            className="flex flex-col"
          >
            <span className="font-display text-2xl leading-none">{t('brand')}</span>
            <span
              className="text-[11px] uppercase tracking-[0.18em] mt-1.5"
              style={{ color: 'var(--color-text-muted)' }}
            >
              {t('admin.studioLabel')}
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label={t('admin.closeSidebar')}
            className="lg:hidden w-9 h-9 border flex items-center justify-center"
            style={{ borderColor: 'var(--color-border)' }}
          >
            <i className="bi bi-x-lg text-sm" aria-hidden="true" />
          </button>
        </div>

        {/* Navigation vers le dashboard et les 5 entités */}
        <nav aria-label={t('admin.studioLabel')} className="flex flex-col gap-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={Boolean(item.end)}
              onClick={() => setDrawerOpen(false)}
              className="flex items-center gap-3 px-3.5 py-2.5 text-sm transition-colors border"
              style={({ isActive }) => ({
                backgroundColor: isActive ? 'var(--color-surface-elevated)' : 'transparent',
                borderColor: isActive ? 'var(--color-border)' : 'transparent',
                color: isActive ? 'var(--color-text)' : 'var(--color-text-muted)',
                fontWeight: isActive ? 600 : 400,
              })}
            >
              <i className={`bi ${item.icon} text-base`} aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      {/* Actions de pied de barre latérale */}
      <div
        className="pt-5 mt-6 border-t flex flex-col gap-2"
        style={{ borderColor: 'var(--color-border)' }}
      >
        <Link
          to="/"
          className="flex items-center gap-3 px-3.5 py-2.5 text-xs uppercase tracking-[0.14em] border transition-opacity hover:opacity-80"
          style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
        >
          <i className="bi bi-shop" aria-hidden="true" />
          <span className="whitespace-nowrap">{t('admin.backToStore')}</span>
        </Link>

        <button
          type="button"
          onClick={handleResetDemo}
          disabled={resetting}
          className="flex items-center gap-3 px-3.5 py-2.5 text-xs uppercase tracking-[0.14em] border transition-opacity hover:opacity-80 disabled:opacity-50 text-start"
          style={{ borderColor: 'var(--color-border)', color: 'var(--color-text-muted)' }}
        >
          <i className="bi bi-arrow-counterclockwise" aria-hidden="true" />
          <span className="truncate">{t('admin.resetData')}</span>
        </button>

        <button
          type="button"
          onClick={handleLogout}
          className="flex items-center gap-3 px-3.5 py-2.5 text-xs uppercase tracking-[0.14em] border transition-opacity hover:opacity-80 text-start"
          style={{ borderColor: 'var(--color-border)', color: 'var(--color-danger)' }}
        >
          <i className="bi bi-box-arrow-right" aria-hidden="true" />
          <span className="whitespace-nowrap">{t('nav.logout')}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div
      className="min-h-screen flex"
      style={{ backgroundColor: 'var(--color-bg)', color: 'var(--color-text)' }}
    >
      {/* Barre latérale fixe desktop */}
      <aside
        className="hidden lg:block w-[260px] shrink-0 border-e sticky top-0 h-screen overflow-y-auto"
        style={{
          borderColor: 'var(--color-border)',
          backgroundColor: 'var(--color-surface)',
        }}
      >
        {sidebarContent}
      </aside>

      {/* Tiroir mobile responsive */}
      <AnimatePresence>
        {drawerOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reducedMotion ? 0.01 : 0.25 }}
              onClick={() => setDrawerOpen(false)}
              className="fixed inset-0 backdrop-blur-sm"
              style={{ backgroundColor: 'var(--color-scrim)' }}
            />
            <motion.aside
              initial={reducedMotion ? { opacity: 0 } : { x: isRtl ? '100%' : '-100%' }}
              animate={{ x: 0, opacity: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { x: isRtl ? '100%' : '-100%' }}
              transition={{ duration: reducedMotion ? 0.01 : 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 w-[270px] max-w-[85vw] h-full border-e overflow-y-auto"
              style={{
                borderColor: 'var(--color-border)',
                backgroundColor: 'var(--color-surface)',
              }}
            >
              {sidebarContent}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Zone de contenu principale */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Barre supérieure contextuelle */}
        <header
          className="sticky top-0 z-30 h-16 px-4 sm:px-8 border-b flex items-center justify-between gap-4 backdrop-blur-md"
          style={{
            borderColor: 'var(--color-border)',
            backgroundColor: 'var(--color-glass)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={t('admin.openSidebar')}
              className="lg:hidden w-10 h-10 border flex items-center justify-center shrink-0"
              style={{ borderColor: 'var(--color-border)' }}
            >
              <i className="bi bi-list text-lg" aria-hidden="true" />
            </button>
            <div className="flex items-center gap-2 text-xs truncate" style={{ color: 'var(--color-text-muted)' }}>
              <span className="hidden sm:inline">{t('admin.studioLabel')}</span>
              <span className="hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-medium truncate" style={{ color: 'var(--color-text)' }}>
                {title}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Sélecteur de langue */}
            <div
              className="flex items-center border"
              style={{ borderColor: 'var(--color-border)' }}
              role="group"
              aria-label={t('common.language')}
            >
              {['fr', 'ar', 'en'].map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className="px-2.5 py-1.5 text-[11px] uppercase tracking-[0.12em] transition-colors whitespace-nowrap"
                  style={{
                    backgroundColor: lang === code ? 'var(--color-surface-elevated)' : 'transparent',
                    fontWeight: lang === code ? 600 : 400,
                    color: lang === code ? 'var(--color-text)' : 'var(--color-text-muted)',
                  }}
                >
                  {code.toUpperCase()}
                </button>
              ))}
            </div>

            {/* Mode clair / sombre */}
            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label={darkMode ? t('common.lightMode') : t('common.darkMode')}
              className="w-9 h-9 border flex items-center justify-center transition-opacity hover:opacity-80 shrink-0"
              style={{ borderColor: 'var(--color-border)' }}
            >
              <i className={`bi ${darkMode ? 'bi-sun' : 'bi-moon'}`} aria-hidden="true" />
            </button>

            {/* Profil connecté */}
            <span
              className="hidden md:inline text-xs ps-2 border-s truncate max-w-[180px]"
              style={{ borderColor: 'var(--color-border)', color: 'var(--color-text-muted)' }}
            >
              {user?.name || user?.email}
            </span>
          </div>
        </header>

        {/* Contenu principal */}
        <main className="flex-1 px-4 sm:px-8 py-8 max-w-[1440px] w-full mx-auto">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 mb-8 border-b" style={{ borderColor: 'var(--color-border)' }}>
            <div>
              <h1 className="font-display text-3xl sm:text-4xl font-normal tracking-tight">
                {title}
              </h1>
              {subtitle && (
                <p className="text-sm mt-1.5 max-w-2xl" style={{ color: 'var(--color-text-muted)' }}>
                  {subtitle}
                </p>
              )}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
          </div>

          {children}
        </main>

        {/* Pied de page sémantique pour compléter les landmarks HTML5 W3C */}
        <footer
          className="px-4 sm:px-8 py-4 border-t text-xs flex flex-col sm:flex-row items-center justify-between gap-2"
          style={{
            borderColor: 'var(--color-border)',
            color: 'var(--color-text-muted)',
          }}
        >
          <span>{t('footer.tagline')}</span>
          <span>{t('footer.weatherAttribution')} · {t('footer.rights')}</span>
        </footer>
      </div>
    </div>
  );
}
