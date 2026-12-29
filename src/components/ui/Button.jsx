import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion, useMotionValue, useSpring } from 'motion/react';
import { useTheme } from '../../context/ThemeContext.jsx';

/**
 * Bouton éditorial réutilisable avec effet magnétique optionnel sur desktop,
 * état de chargement animé et variantes cohérentes avec les deux univers.
 * Supporte la prop `to` pour rendre directement un lien <Link> sans imbriquer <button> dans <a>.
 */
export function Button({
  children,
  variant = 'primary',
  size = 'md',
  magnetic = false,
  loading = false,
  disabled = false,
  className = '',
  type = 'button',
  to = null,
  onClick,
  ...props
}) {
  const { reducedMotion } = useTheme();
  const ref = useRef(null);
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, { stiffness: 260, damping: 18 });
  const y = useSpring(rawY, { stiffness: 260, damping: 18 });

  const handleMouseMove = (e) => {
    if (!magnetic || reducedMotion || disabled || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.18;
    const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.18;
    rawX.set(dx);
    rawY.set(dy);
  };

  const handleMouseLeave = () => {
    rawX.set(0);
    rawY.set(0);
  };

  const sizeClasses =
    size === 'sm'
      ? 'px-4 py-2 text-xs'
      : size === 'lg'
      ? 'px-8 py-4 text-sm'
      : 'px-6 py-3 text-xs';

  const variantStyle =
    variant === 'primary'
      ? {
          backgroundColor: 'var(--color-accent)',
          color: 'var(--color-on-accent)',
          borderColor: 'var(--color-accent)',
        }
      : variant === 'secondary'
      ? {
          backgroundColor: 'transparent',
          color: 'var(--color-text)',
          borderColor: 'var(--color-border)',
        }
      : variant === 'danger'
      ? {
          backgroundColor: 'var(--color-danger)',
          color: '#FFFFFF',
          borderColor: 'var(--color-danger)',
        }
      : {
          backgroundColor: 'transparent',
          color: 'var(--color-text)',
          borderColor: 'transparent',
        };

  const baseClassName = `inline-flex items-center justify-center gap-2 border uppercase tracking-[0.16em] font-medium whitespace-nowrap shrink-0 transition-opacity duration-200 hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed ${sizeClasses} ${className}`;

  if (to) {
    return (
      <motion.span
        ref={ref}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        whileTap={reducedMotion ? undefined : { scale: 0.97 }}
        style={{ x: magnetic ? x : 0, y: magnetic ? y : 0 }}
        className="inline-flex"
      >
        <Link
          to={to}
          onClick={onClick}
          style={variantStyle}
          className={baseClassName}
          {...props}
        >
          <span>{children}</span>
        </Link>
      </motion.span>
    );
  }

  return (
    <motion.button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      whileTap={reducedMotion || disabled ? undefined : { scale: 0.97 }}
      style={{ x: magnetic ? x : 0, y: magnetic ? y : 0, ...variantStyle }}
      className={baseClassName}
      {...props}
    >
      {loading && (
        <span
          className="inline-block w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin"
          aria-hidden="true"
        />
      )}
      <span>{children}</span>
    </motion.button>
  );
}
