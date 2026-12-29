import { forwardRef, useId } from 'react';
import { AnimatePresence, motion } from 'motion/react';

/**
 * Champ de saisie éditorial avec ligne inférieure fine, label clair
 * et message d'erreur animé.
 */
export const Input = forwardRef(function Input(
  { label, error, id, className = '', type = 'text', ...props },
  ref
) {
  const generatedId = useId();
  const inputId = id || generatedId;

  return (
    <div className={`flex flex-col gap-1.5 w-full ${className}`}>
      {label && (
        <label
          htmlFor={inputId}
          className="text-[11px] uppercase tracking-[0.16em] font-medium"
          style={{ color: 'var(--color-text-muted)' }}
        >
          {label}
        </label>
      )}
      <input
        ref={ref}
        id={inputId}
        type={type}
        className="w-full bg-transparent border-b py-2.5 px-1 text-sm outline-none transition-colors duration-200 focus:border-b-2"
        style={{
          color: 'var(--color-text)',
          borderColor: error ? 'var(--color-danger)' : 'var(--color-border)',
        }}
        {...props}
      />
      <AnimatePresence mode="wait">
        {error && (
          <motion.p
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2 }}
            className="text-xs flex items-center gap-1.5"
            style={{ color: 'var(--color-danger)' }}
            role="alert"
          >
            <i className="bi bi-exclamation-circle" aria-hidden="true" />
            <span>{error}</span>
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
});
