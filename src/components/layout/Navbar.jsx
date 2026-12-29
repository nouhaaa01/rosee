import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { useTheme } from '../../context/ThemeContext.jsx';
import { useI18n } from '../../context/I18nContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useCart } from '../../context/CartContext.jsx';

/**
 * Barre de navigation éditoriale :
 * - Transparente en haut de page, se masque en descendant et revient en remontant.
 * - Contrat à 3 zones sur une ligne : Marque · Liens · Panier & Menu plein écran.
 */
export function Navbar() {
  const { darkMode, toggleDarkMode, reducedMotion } = useTheme();
  const { lang, setLang, t } = useI18n();
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const { totalCount, setIsDrawerOpen } = useCart();
  const location = useLocation();
  const navigate = useNavigate();

  const [hidden, setHidden] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const lastY = useRef(0);

  // Ferme le menu plein écran à chaque changement de page
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  // Détection du sens de défilement pour masquer / afficher la barre
  useEffect(() => {
    const onScroll = () => {
      const currentY = window.scrollY;
      setScrolled(currentY > 28);
      if (currentY > 120 && currentY > lastY.current + 6) {
        setHidden(true);
      } else if (currentY < lastY.current - 6 || currentY <= 40) {
        setHidden(false);
      }
      lastY.current = currentY;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleLogout = () => {
    logout();
    setMenuOpen(false);
    navigate('/');
  };

  return (
    <>
      <motion.header
        initial={false}
        animate={{ y: hidden && !menuOpen ? '-100%' : '0%' }}
        transition={{ duration: reducedMotion ? 0.01 : 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="fixed top-0 inset-x-0 z-50 transition-colors duration-500"
        style={{
          backgroundColor: scrolled ? 'var(--color-glass)' : 'transparent',
          backdropFilter: scrolled ? 'blur(12px)' : 'none',
          borderBottom: scrolled ? '1px solid var(--color-border)' : '1px solid transparent',
        }}
      >
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8 h-16 sm:h-20 flex items-center justify-between gap-8">
          {/* Zone 1 : Marque seule sur une ligne */}
          <Link
            to="/"
            className="font-display text-2xl sm:text-[26px] tracking-tight whitespace-nowrap shrink-0"
            style={{ color: 'var(--color-text)' }}
          >
            {t('brand')}
          </Link>

          {/* Zone 2 : Liens de navigation concis */}
          <nav
            aria-label={t('common.mainNav')}
            className="hidden md:flex items-center gap-7 text-xs uppercase tracking-[0.18em]"
          >
            {[
              { to: '/', label: t('nav.home'), match: (p) => p === '/' },
              {
                to: '/catalog',
                label: t('nav.catalog'),
                match: (p) => p.startsWith('/catalog') || p.startsWith('/product'),
              },
              {
                to: isAuthenticated ? '/account' : '/login',
                label: isAuthenticated ? user.name : t('nav.login'),
                match: (p) => p.startsWith('/account') || p.startsWith('/login'),
              },
              ...(isAdmin
                ? [{ to: '/admin', label: t('nav.admin'), match: (p) => p.startsWith('/admin') }]
                : []),
            ].map((item) => {
              const active = item.match(location.pathname);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="relative whitespace-nowrap shrink-0 py-1.5 transition-opacity hover:opacity-75"
                >
                  {item.label}
                  {active && (
                    <motion.span
                      layoutId="navbar-active-underline"
                      transition={{ duration: reducedMotion ? 0.01 : 0.45, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute bottom-0 inset-x-0 h-[1px]"
                      style={{ backgroundColor: 'var(--color-text)' }}
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Zone 3 : Sélecteur de langue, Session/Déconnexion, Panier & Menu */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Sélecteur de langue visible directement dans la navbar */}
            <div
              className="flex items-center border shrink-0"
              style={{ borderColor: 'var(--color-border)' }}
              role="group"
              aria-label={t('common.language')}
            >
              {['fr', 'ar', 'en'].map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className="px-2 py-1.5 text-[10px] sm:text-[11px] uppercase tracking-[0.1em] transition-colors whitespace-nowrap"
                  style={{
                    backgroundColor: lang === code ? 'var(--color-surface)' : 'transparent',
                    fontWeight: lang === code ? 600 : 400,
                    color: lang === code ? 'var(--color-text)' : 'var(--color-text-muted)',
                  }}
                >
                  {code.toUpperCase()}
                </button>
              ))}
            </div>

            {/* Nom utilisateur sur mobile + Bouton de déconnexion visible */}
            {isAuthenticated && (
              <div className="flex items-center gap-1.5 shrink-0">
                <Link
                  to="/account"
                  className="md:hidden text-xs truncate max-w-[72px] hover:opacity-75"
                  style={{ color: 'var(--color-text)' }}
                >
                  {user.name.split(' ')[0]}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label={t('nav.logout')}
                  title={t('nav.logout')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-2 border text-[11px] uppercase tracking-[0.14em] whitespace-nowrap shrink-0 transition-opacity hover:opacity-80"
                  style={{
                    borderColor: 'var(--color-border)',
                    color: 'var(--color-danger)',
                  }}
                >
                  <i className="bi bi-box-arrow-right" aria-hidden="true" />
                  <span className="hidden xl:inline">{t('nav.logout')}</span>
                </button>
              </div>
            )}

            <button
              type="button"
              data-cart-target
              onClick={() => setIsDrawerOpen(true)}
              aria-label={t('nav.cart')}
              className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 border text-xs uppercase tracking-[0.16em] whitespace-nowrap shrink-0 transition-colors"
              style={{
                borderColor: 'var(--color-border)',
                color: 'var(--color-text)',
              }}
            >
              <i className="bi bi-bag" aria-hidden="true" />
              <span className="hidden sm:inline">{t('nav.cart')}</span>
              <motion.span
                key={totalCount}
                initial={reducedMotion ? false : { scale: 1.35 }}
                animate={{ scale: 1 }}
                transition={{ duration: 0.25 }}
                className="tabular-nums font-semibold"
              >
                ({totalCount})
              </motion.span>
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label={t('nav.menu')}
              aria-expanded={menuOpen}
              className="inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 border transition-colors shrink-0"
              style={{
                borderColor: 'var(--color-border)',
                color: 'var(--color-text)',
              }}
            >
              <i className={`bi ${menuOpen ? 'bi-x-lg' : 'bi-list'} text-base`} aria-hidden="true" />
            </button>
          </div>
        </div>
      </motion.header>

      {/* Menu plein écran aux liens animés + préférences (Univers, Langue, Mode sombre, Session) */}
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0.01 : 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-40 pt-24 pb-10 px-6 sm:px-12 overflow-y-auto flex flex-col justify-between"
            style={{
              backgroundColor: 'var(--color-bg)',
              color: 'var(--color-text)',
            }}
          >
            <div className="max-w-[1200px] w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 pt-6">
              {/* Liens principaux géants */}
              <nav aria-label={t('common.mobileNav')} className="lg:col-span-7 flex flex-col gap-4">
                {[
                  { to: '/', label: t('nav.home'), index: '01' },
                  { to: '/catalog', label: t('nav.catalog'), index: '02' },
                  {
                    to: isAuthenticated ? '/account' : '/login',
                    label: isAuthenticated ? t('nav.account') : t('nav.login'),
                    index: '03',
                  },
                  ...(isAdmin ? [{ to: '/admin', label: t('nav.admin'), index: '04' }] : []),
                ].map((item, idx) => (
                  <motion.div
                    key={item.to}
                    initial={reducedMotion ? false : { opacity: 0, y: 24 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      delay: reducedMotion ? 0 : idx * 0.07,
                      duration: 0.5,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  >
                    <Link
                      to={item.to}
                      onClick={() => setMenuOpen(false)}
                      className="group flex items-baseline gap-5 py-2 border-b"
                      style={{ borderColor: 'var(--color-border)' }}
                    >
                      <span
                        className="text-xs tabular-nums"
                        style={{ color: 'var(--color-text-muted)' }}
                      >
                        {item.index}.
                      </span>
                      <span className="font-display text-4xl sm:text-6xl transition-transform duration-300 group-hover:translate-x-3">
                        {item.label}
                      </span>
                    </Link>
                  </motion.div>
                ))}
              </nav>

              {/* Panneau Langue, Mode sombre & Compte */}
              <div className="lg:col-span-5 flex flex-col gap-8 lg:ps-8">

                {/* Sélecteur de langue */}
                <div className="flex flex-col gap-3">
                  <span
                    className="text-[11px] uppercase tracking-[0.2em]"
                    style={{ color: 'var(--color-text-muted)' }}
                  >
                    {t('common.language')}
                  </span>
                  <div className="flex items-center gap-2">
                    {[
                      { code: 'fr', label: 'FR' },
                      { code: 'ar', label: 'AR · العربية' },
                      { code: 'en', label: 'EN' },
                    ].map((opt) => (
                      <button
                        key={opt.code}
                        type="button"
                        onClick={() => setLang(opt.code)}
                        className="px-4 py-2 border text-xs uppercase tracking-[0.14em] whitespace-nowrap"
                        style={{
                          borderColor:
                            lang === opt.code ? 'var(--color-text)' : 'var(--color-border)',
                          backgroundColor:
                            lang === opt.code ? 'var(--color-surface)' : 'transparent',
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Mode sombre & session */}
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={toggleDarkMode}
                    className="inline-flex items-center gap-2 px-4 py-2.5 border text-xs uppercase tracking-[0.14em]"
                    style={{ borderColor: 'var(--color-border)' }}
                  >
                    <i className={`bi ${darkMode ? 'bi-sun' : 'bi-moon'}`} aria-hidden="true" />
                    <span>{darkMode ? t('common.lightMode') : t('common.darkMode')}</span>
                  </button>

                  {isAuthenticated && (
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="inline-flex items-center gap-2 px-4 py-2.5 border text-xs uppercase tracking-[0.14em]"
                      style={{
                        borderColor: 'var(--color-border)',
                        color: 'var(--color-danger)',
                      }}
                    >
                      <i className="bi bi-box-arrow-right" aria-hidden="true" />
                      <span>{t('nav.logout')}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div
              className="max-w-[1200px] w-full mx-auto pt-8 border-t flex flex-col sm:flex-row justify-between gap-2 text-xs"
              style={{ borderColor: 'var(--color-border)', color: 'var(--color-text-muted)' }}
            >
              <span>{t('footer.tagline')}</span>
              <span>{isAuthenticated ? `${user.name} (${user.role})` : ''}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
