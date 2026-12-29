import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useCart } from '../../context/CartContext.jsx';
import { useI18n } from '../../context/I18nContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useTheme } from '../../context/ThemeContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { ThemeProductImage } from '../storefront/ThemeProductImage.jsx';
import { Button } from '../ui/Button.jsx';
import { Input } from '../ui/Input.jsx';

/**
 * Tiroir latéral animé du panier avec tunnel de commande en 3 étapes
 * (1. Panier -> 2. Livraison -> 3. Confirmation animée).
 */
export function CartDrawer() {
  const {
    items,
    subtotal,
    isDrawerOpen,
    setIsDrawerOpen,
    updateQuantity,
    removeFromCart,
    placeOrder,
  } = useCart();
  const { t, localize, formatPrice, isRtl } = useI18n();
  const { user } = useAuth();
  const { reducedMotion } = useTheme();
  const { showToast } = useToast();

  const [step, setStep] = useState(1);
  const [confirmedOrder, setConfirmedOrder] = useState(null);
  const [form, setForm] = useState({
    fullName: user?.name || '',
    phone: '+212 6 ',
    city: user?.city || 'Casablanca',
    address: '',
  });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (user) {
      setForm((prev) => ({
        ...prev,
        fullName: prev.fullName || user.name,
        city: prev.city || user.city || 'Casablanca',
      }));
    }
  }, [user]);

  const handleClose = () => {
    setIsDrawerOpen(false);
    setTimeout(() => {
      setStep(1);
      setConfirmedOrder(null);
      setErrors({});
    }, 300);
  };

  const validateShipping = () => {
    const nextErrors = {};
    if (!form.fullName.trim()) nextErrors.fullName = t('auth.errorRequired');
    if (form.phone.trim().length < 8) nextErrors.phone = t('auth.errorRequired');
    if (!form.city.trim()) nextErrors.city = t('auth.errorRequired');
    if (!form.address.trim()) nextErrors.address = t('auth.errorRequired');
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleConfirmOrder = (e) => {
    e.preventDefault();
    if (!validateShipping()) return;
    try {
      const order = placeOrder(form, user);
      setConfirmedOrder(order);
      setStep(3);
      showToast(t('cart.successTitle'), 'success');
    } catch (error) {
      showToast(error.message || t('common.error'), 'error');
    }
  };

  const slideOffset = isRtl ? '-100%' : '100%';

  return (
    <AnimatePresence>
      {isDrawerOpen && (
        <div className="fixed inset-0 z-[75] flex justify-end" role="dialog" aria-modal="true" aria-label={t('cart.title')}>
          {/* Fond assombri */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0.01 : 0.35 }}
            onClick={handleClose}
            className="fixed inset-0 backdrop-blur-sm"
            style={{ backgroundColor: 'var(--color-scrim)' }}
          />

          {/* Panneau tiroir */}
          <motion.aside
            initial={reducedMotion ? { opacity: 0 } : { x: slideOffset }}
            animate={{ x: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { x: slideOffset }}
            transition={{ duration: reducedMotion ? 0.01 : 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full max-w-md h-full flex flex-col border-s shadow-2xl"
            style={{
              backgroundColor: 'var(--color-bg)',
              borderColor: 'var(--color-border)',
              color: 'var(--color-text)',
            }}
          >
            {/* En-tête du tiroir */}
            <div className="px-6 py-5 border-b flex items-center justify-between" style={{ borderColor: 'var(--color-border)' }}>
              <h2 className="font-display text-2xl">{t('cart.title')}</h2>
              <button
                type="button"
                onClick={handleClose}
                aria-label={t('common.close')}
                className="w-9 h-9 border flex items-center justify-center hover:opacity-70"
                style={{ borderColor: 'var(--color-border)' }}
              >
                <i className="bi bi-x-lg text-sm" />
              </button>
            </div>

            {/* Barre de progression 3 étapes */}
            <div className="px-6 py-4 border-b" style={{ borderColor: 'var(--color-border)' }}>
              <div className="grid grid-cols-3 text-[11px] uppercase tracking-[0.14em] mb-2">
                {[
                  { id: 1, label: t('cart.step1') },
                  { id: 2, label: t('cart.step2') },
                  { id: 3, label: t('cart.step3') },
                ].map((s) => (
                  <span
                    key={s.id}
                    className={s.id === 2 ? 'text-center' : s.id === 3 ? 'text-end' : 'text-start'}
                    style={{
                      color: step >= s.id ? 'var(--color-text)' : 'var(--color-text-muted)',
                      fontWeight: step === s.id ? 600 : 400,
                    }}
                  >
                    {s.id}. {s.label}
                  </span>
                ))}
              </div>
              <div className="h-[2px] w-full overflow-hidden" style={{ backgroundColor: 'var(--color-border)' }}>
                <motion.div
                  className="h-full"
                  style={{ backgroundColor: 'var(--color-accent)' }}
                  animate={{ width: `${(step / 3) * 100}%` }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                />
              </div>
            </div>

            {/* Contenu selon l'étape avec transition fluide */}
            <div className="flex-1 overflow-y-auto px-6 py-6 overflow-x-hidden">
              <AnimatePresence mode="wait">
                {step === 1 && (
                  <motion.div
                    key="cart-step-1"
                    initial={reducedMotion ? false : { opacity: 0, x: isRtl ? -18 : 18 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: isRtl ? 18 : -18 }}
                    transition={{ duration: reducedMotion ? 0.01 : 0.32, ease: [0.22, 1, 0.36, 1] }}
                    className="h-full"
                  >
                    {items.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-center gap-6 py-12">
                        <i className="bi bi-bag text-4xl" style={{ color: 'var(--color-text-muted)' }} />
                        <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
                          {t('cart.empty')}
                        </p>
                        <Button to="/catalog" onClick={handleClose} variant="secondary">
                          {t('cart.emptyCta')}
                        </Button>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-5">
                        <AnimatePresence initial={false}>
                          {items.map((item) => (
                            <motion.div
                              key={`${item.productId}-${item.shade}`}
                              layout={!reducedMotion}
                              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: isRtl ? 24 : -24 }}
                              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                              className="flex gap-4 pb-5 border-b"
                              style={{ borderColor: 'var(--color-border)' }}
                            >
                              <ThemeProductImage
                                src={item.posterImage}
                                universe={item.universe}
                                shadeHex={item.shadeHex || null}
                                alt={localize(item.name)}
                                cutoutPaddingClass="p-1.5"
                                className="w-20 h-24 object-cover border shrink-0"
                                containerStyle={{ borderColor: 'var(--color-border)' }}
                              />
                              <div className="flex-1 flex flex-col justify-between min-w-0">
                                <div>
                                  <div className="flex items-start justify-between gap-2">
                                    <h3 className="font-display text-base leading-snug truncate">
                                      {localize(item.name)}
                                    </h3>
                                    <button
                                      type="button"
                                      onClick={() => removeFromCart(item.productId, item.shade)}
                                      aria-label={t('common.deleteItem')}
                                      className="text-xs opacity-60 hover:opacity-100"
                                    >
                                      <i className="bi bi-trash3" aria-hidden="true" />
                                    </button>
                                  </div>
                                  <div className="flex items-center gap-2 mt-1 text-xs" style={{ color: 'var(--color-text-muted)' }}>
                                    <span
                                      className="inline-block w-2.5 h-2.5 rounded-full border"
                                      style={{ backgroundColor: item.shadeHex, borderColor: 'var(--color-border)' }}
                                    />
                                    <span>{item.shade}</span>
                                  </div>
                                </div>

                                <div className="flex items-center justify-between pt-3">
                                  <div className="inline-flex items-center border" style={{ borderColor: 'var(--color-border)' }}>
                                    <button
                                      type="button"
                                      onClick={() => updateQuantity(item.productId, item.shade, -1)}
                                      className="w-7 h-7 flex items-center justify-center text-xs hover:opacity-70"
                                      aria-label={t('common.decrease')}
                                    >
                                      −
                                    </button>
                                    <span className="px-2.5 text-xs tabular-nums">{item.qty}</span>
                                    <button
                                      type="button"
                                      onClick={() => updateQuantity(item.productId, item.shade, 1)}
                                      className="w-7 h-7 flex items-center justify-center text-xs hover:opacity-70"
                                      aria-label={t('common.increase')}
                                    >
                                      +
                                    </button>
                                  </div>
                                  <span className="text-sm font-medium tabular-nums">
                                    {formatPrice(item.price * item.qty)}
                                  </span>
                                </div>
                              </div>
                            </motion.div>
                          ))}
                        </AnimatePresence>
                      </div>
                    )}
                  </motion.div>
                )}

                {step === 2 && (
                  <motion.form
                    key="cart-step-2"
                    id="checkout-form"
                    onSubmit={handleConfirmOrder}
                    initial={reducedMotion ? false : { opacity: 0, x: isRtl ? -18 : 18 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: isRtl ? 18 : -18 }}
                    transition={{ duration: reducedMotion ? 0.01 : 0.32, ease: [0.22, 1, 0.36, 1] }}
                    className="flex flex-col gap-5"
                  >
                    <Input
                      label={t('cart.fullName')}
                      value={form.fullName}
                      onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                      error={errors.fullName}
                    />
                    <Input
                      label={t('cart.phone')}
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      error={errors.phone}
                    />
                    <Input
                      label={t('cart.city')}
                      value={form.city}
                      onChange={(e) => setForm({ ...form, city: e.target.value })}
                      error={errors.city}
                    />
                    <Input
                      label={t('cart.address')}
                      value={form.address}
                      onChange={(e) => setForm({ ...form, address: e.target.value })}
                      error={errors.address}
                    />
                  </motion.form>
                )}

                {step === 3 && confirmedOrder && (
                  <motion.div
                    key="cart-step-3"
                    initial={reducedMotion ? false : { opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: reducedMotion ? 0.01 : 0.5, ease: [0.22, 1, 0.36, 1] }}
                    className="py-10 flex flex-col items-center text-center gap-5"
                  >
                    <motion.div
                      initial={reducedMotion ? false : { scale: 0.6, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ delay: 0.1, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                      className="w-14 h-14 border rounded-full flex items-center justify-center"
                      style={{ borderColor: 'var(--color-success)', color: 'var(--color-success)' }}
                    >
                      <i className="bi bi-check-lg text-2xl" />
                    </motion.div>
                    <h3 className="font-display text-2xl">{t('cart.successTitle')}</h3>
                    <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
                      {t('cart.successSubtitle')}
                    </p>
                    <div
                      className="w-full p-4 border text-xs flex flex-col gap-2"
                      style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}
                    >
                      <div className="flex justify-between">
                        <span style={{ color: 'var(--color-text-muted)' }}>{t('cart.orderRef')}</span>
                        <span className="font-semibold tabular-nums">{confirmedOrder.reference}</span>
                      </div>
                      <div className="flex justify-between">
                        <span style={{ color: 'var(--color-text-muted)' }}>{t('cart.subtotal')}</span>
                        <span className="font-semibold tabular-nums">{formatPrice(confirmedOrder.total)}</span>
                      </div>
                    </div>
                    <Button onClick={handleClose} className="w-full mt-2">
                      {t('cart.continueShopping')}
                    </Button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Pied du tiroir */}
            {items.length > 0 && step < 3 && (
              <div className="p-6 border-t flex flex-col gap-4" style={{ borderColor: 'var(--color-border)' }}>
                <div className="flex items-center justify-between text-sm">
                  <span style={{ color: 'var(--color-text-muted)' }}>{t('cart.subtotal')}</span>
                  <span className="font-semibold text-base tabular-nums">{formatPrice(subtotal)}</span>
                </div>
                <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                  {subtotal >= 600 ? t('cart.free') : t('cart.shipping')}
                </p>

                {step === 1 ? (
                  <Button onClick={() => setStep(2)} className="w-full">
                    {t('cart.checkout')}
                  </Button>
                ) : (
                  <div className="flex gap-3">
                    <Button variant="secondary" onClick={() => setStep(1)} className="flex-1">
                      {t('common.back')}
                    </Button>
                    <Button type="submit" form="checkout-form" className="flex-1">
                      {t('cart.confirmOrder')}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
