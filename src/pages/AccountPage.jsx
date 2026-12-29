import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../context/AuthContext.jsx';
import { useI18n } from '../context/I18nContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { brandsRepo, clientsRepo, ordersRepo, productsRepo } from '../services/dataService.js';
import { Button } from '../components/ui/Button.jsx';
import { Input } from '../components/ui/Input.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { ProductCard } from '../components/storefront/ProductCard.jsx';
import { SkinWeatherAdvice } from '../components/storefront/SkinWeatherAdvice.jsx';

/**
 * Espace compte client :
 * - Historique des commandes
 * - Liste des favoris avec cœur animé
 * - Profil, langue (FR/AR/EN) et mode sombre
 */
export function AccountPage() {
  const { user, logout, updateProfile } = useAuth();
  const { t, lang, setLang, formatPrice } = useI18n();
  const { favorites } = useCart();
  const { darkMode, toggleDarkMode, reducedMotion } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('orders');
  const [orders, setOrders] = useState([]);
  const [favoriteProducts, setFavoriteProducts] = useState([]);
  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    city: user?.city || '',
  });
  const [profileErrors, setProfileErrors] = useState({});

  useEffect(() => {
    const allOrders = ordersRepo.getAll();
    const userOrders = user?.clientId
      ? allOrders.filter((o) => o.clientId === user.clientId)
      : allOrders.slice(0, 5);
    setOrders(userOrders);

    const allProducts = productsRepo.getAll();
    setFavoriteProducts(allProducts.filter((p) => favorites.includes(p.id)));
  }, [user, favorites]);

  const handleSaveProfile = (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!profileForm.name.trim()) nextErrors.name = t('auth.errorRequired');
    if (!profileForm.city.trim()) nextErrors.city = t('auth.errorRequired');
    setProfileErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    updateProfile(profileForm);
    if (user?.clientId) {
      clientsRepo.update(user.clientId, {
        name: profileForm.name.trim(),
        city: profileForm.city.trim(),
      });
    }
    showToast(t('common.save'), 'success');
  };

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <main className="pt-28 pb-24 max-w-[1200px] mx-auto px-5 sm:px-8">
      <header
        className="pb-8 border-b flex flex-col sm:flex-row sm:items-end justify-between gap-4"
        style={{ borderColor: 'var(--color-border)' }}
      >
        <div>
          <span
            className="text-[11px] uppercase tracking-[0.2em] block mb-2"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {user?.email}
          </span>
          <h1 className="font-display text-4xl sm:text-5xl">{t('account.title')}</h1>
        </div>
        <Button variant="secondary" onClick={handleLogout}>
          {t('nav.logout')}
        </Button>
      </header>

      {/* Conseil peau du jour personnalisé selon la ville de la cliente */}
      <div className="pt-8">
        <SkinWeatherAdvice compact />
      </div>

      {/* Navigation par onglets avec soulignement layoutId */}
      <div className="flex items-center gap-8 border-b pt-6" style={{ borderColor: 'var(--color-border)' }}>
        {[
          { id: 'orders', label: t('account.ordersTab') },
          { id: 'favorites', label: t('account.favoritesTab'), count: favoriteProducts.length },
          { id: 'preferences', label: t('account.preferencesTab') },
        ].map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className="relative pb-3 text-xs uppercase tracking-[0.16em] whitespace-nowrap transition-colors"
              style={{
                color: active ? 'var(--color-text)' : 'var(--color-text-muted)',
              }}
            >
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && (
                <span className="ms-1.5 tabular-nums opacity-70">({tab.count})</span>
              )}
              {active && (
                <motion.span
                  layoutId="account-tab-underline"
                  transition={{ duration: reducedMotion ? 0.01 : 0.38, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute bottom-0 inset-x-0 h-[2px]"
                  style={{ backgroundColor: 'var(--color-text)' }}
                />
              )}
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        {/* Onglet Commandes */}
        {activeTab === 'orders' && (
          <motion.section
            key="tab-orders"
            initial={reducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: reducedMotion ? 0.01 : 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="pt-8"
          >
            {orders.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-sm mb-4" style={{ color: 'var(--color-text-muted)' }}>
                  {t('account.noOrders')}
                </p>
                <Button to="/catalog" variant="secondary">{t('common.exploreCatalog')}</Button>
              </div>
            ) : (
              <div className="flex flex-col divide-y" style={{ borderColor: 'var(--color-border)' }}>
                {orders.map((ord) => (
                  <div
                    key={ord.id}
                    className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b"
                    style={{ borderColor: 'var(--color-border)' }}
                  >
                    <div>
                      <div className="flex items-center gap-3">
                        <span className="font-display text-lg tabular-nums">{ord.reference}</span>
                        <Badge
                          tone={
                            ord.status === 'delivered'
                              ? 'success'
                              : ord.status === 'cancelled'
                              ? 'danger'
                              : 'accent'
                          }
                          icon={ord.status === 'delivered' ? 'bi-check2' : 'bi-clock'}
                        >
                          {t(`account.status.${ord.status}`)}
                        </Badge>
                      </div>
                      <p className="text-xs mt-1 tabular-nums" style={{ color: 'var(--color-text-muted)' }}>
                        {ord.date} · {ord.city} · {t('account.itemsCount', { count: ord.items?.length || 1 })}
                      </p>
                    </div>
                    <span className="font-medium text-base tabular-nums">
                      {formatPrice(ord.total)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </motion.section>
        )}

        {/* Onglet Favoris */}
        {activeTab === 'favorites' && (
          <motion.section
            key="tab-favorites"
            initial={reducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: reducedMotion ? 0.01 : 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="pt-8"
          >
            {favoriteProducts.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-sm mb-4" style={{ color: 'var(--color-text-muted)' }}>
                  {t('account.noFavorites')}
                </p>
                <Button to="/catalog" variant="secondary">{t('common.exploreCatalog')}</Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
                {favoriteProducts.map((p, idx) => (
                  <ProductCard
                    key={p.id}
                    product={p}
                    brandName={brandsRepo.getById(p.brandId)?.name || ''}
                    index={idx}
                  />
                ))}
              </div>
            )}
          </motion.section>
        )}

        {/* Onglet Préférences & Profil */}
        {activeTab === 'preferences' && (
          <motion.section
            key="tab-preferences"
            initial={reducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: reducedMotion ? 0.01 : 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="pt-8 grid grid-cols-1 md:grid-cols-2 gap-12"
          >
            <form onSubmit={handleSaveProfile} className="flex flex-col gap-5" noValidate>
              <Input
                label={t('cart.fullName')}
                value={profileForm.name}
                error={profileErrors.name}
                onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
              />
              <Input
                label={t('cart.city')}
                value={profileForm.city}
                error={profileErrors.city}
                onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
              />
              <div className="pt-2">
                <Button type="submit">{t('common.save')}</Button>
              </div>
            </form>

            <div className="flex flex-col gap-6">
              <div>
                <span
                  className="text-[11px] uppercase tracking-[0.18em] block mb-3"
                  style={{ color: 'var(--color-text-muted)' }}
                >
                  {t('common.language')}
                </span>
                <div className="flex gap-2">
                  {['fr', 'ar', 'en'].map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setLang(code)}
                      className="px-4 py-2 border text-xs uppercase tracking-[0.14em]"
                      style={{
                        borderColor: lang === code ? 'var(--color-text)' : 'var(--color-border)',
                        backgroundColor: lang === code ? 'var(--color-surface)' : 'transparent',
                      }}
                    >
                      {code.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span
                  className="text-[11px] uppercase tracking-[0.18em] block mb-3"
                  style={{ color: 'var(--color-text-muted)' }}
                >
                  {t('common.darkMode')}
                </span>
                <Button variant="secondary" onClick={toggleDarkMode}>
                  <i className={`bi ${darkMode ? 'bi-sun' : 'bi-moon'}`} />
                  <span>{darkMode ? t('common.lightMode') : t('common.darkMode')}</span>
                </Button>
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </main>
  );
}
