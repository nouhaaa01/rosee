/**
 * Indicateur éditorial sobre (sans pilule colorée envahissante)
 * associant icône et texte explicite pour l'accessibilité.
 */
export function Badge({ children, tone = 'neutral', icon, className = '' }) {
  const color =
    tone === 'success'
      ? 'var(--color-success)'
      : tone === 'danger'
      ? 'var(--color-danger)'
      : tone === 'accent'
      ? 'var(--color-secondary)'
      : 'var(--color-text-muted)';

  return (
    <span
      style={{ color }}
      className={`inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] font-medium whitespace-nowrap shrink-0 ${className}`}
    >
      {icon && <i className={`bi ${icon}`} aria-hidden="true" />}
      <span>{children}</span>
    </span>
  );
}
