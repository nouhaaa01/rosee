import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useTheme } from '../../context/ThemeContext.jsx';
import { useI18n } from '../../context/I18nContext.jsx';

/**
 * Fenêtre modale accessible avec fermeture Escape et transition douce.
 */
export function Modal({
  isOpen,
  onClose,
  title,
  children,
  maxWidth = 'max-w-lg',
  flexLayout = false,
}) {
  const { reducedMotion } = useTheme();
  const { t } = useI18n();

  useEffect(() => {
    if (!isOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          data-lenis-prevent
          className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0.01 : 0.3 }}
            onClick={onClose}
            className="fixed inset-0 backdrop-blur-sm"
            style={{ backgroundColor: 'var(--color-scrim)' }}
          />
          <motion.div
            data-lenis-prevent
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: reducedMotion ? 0.01 : 0.4, ease: [0.22, 1, 0.36, 1] }}
            className={`relative z-10 w-full ${maxWidth} ${
              flexLayout
                ? 'h-[90vh] max-h-[820px] flex flex-col overflow-hidden'
                : 'max-h-[88vh] overflow-y-auto overscroll-contain'
            } border p-5 sm:p-7 shadow-2xl`}
            style={{
              backgroundColor: 'var(--color-surface-elevated)',
              borderColor: 'var(--color-border)',
              color: 'var(--color-text)',
            }}
          >
            <div
              className="shrink-0 flex items-center justify-between pb-4 mb-5 border-b"
              style={{ borderColor: 'var(--color-border)' }}
            >
              <h3 className="text-xl font-display font-medium">{title}</h3>
              <button
                type="button"
                onClick={onClose}
                aria-label={t('common.close')}
                className="w-9 h-9 flex items-center justify-center border transition-opacity hover:opacity-70"
                style={{ borderColor: 'var(--color-border)' }}
              >
                <i className="bi bi-x-lg text-sm" aria-hidden="true" />
              </button>
            </div>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
