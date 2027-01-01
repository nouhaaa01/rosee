import { createContext, useCallback, useContext, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';

const ToastContext = createContext(null);

/**
 * Système de notifications discrètes (toasts) pour la boutique et l'admin.
 */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback((message, type = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3000);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        className="fixed bottom-6 end-6 z-[90] flex flex-col gap-2 pointer-events-none max-w-xs w-full"
        aria-live="polite"
      >
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-auto flex items-center gap-3 px-4 py-3 text-sm border backdrop-blur-md shadow-lg"
              style={{
                backgroundColor: 'var(--color-glass)',
                borderColor: 'var(--color-border)',
                color: 'var(--color-text)',
              }}
            >
              <i
                className={`bi ${
                  toast.type === 'error'
                    ? 'bi-exclamation-circle'
                    : toast.type === 'success'
                    ? 'bi-check2'
                    : 'bi-bag-check'
                }`}
                style={{
                  color:
                    toast.type === 'error'
                      ? 'var(--color-danger)'
                      : 'var(--color-secondary)',
                }}
              />
              <span className="font-medium leading-snug">{toast.message}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

/** Donne accès à la fonction de notification partagée. */
export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast doit être utilisé dans un ToastProvider');
  }
  return ctx;
}
