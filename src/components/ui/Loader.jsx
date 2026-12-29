/**
 * Indicateur de chargement minimaliste.
 */
export function Loader({ label = '' }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12">
      <div
        className="w-7 h-7 border-2 border-t-transparent rounded-full animate-spin"
        style={{ borderColor: 'var(--color-secondary)', borderTopColor: 'transparent' }}
        aria-hidden="true"
      />
      {label && (
        <span
          className="text-[11px] uppercase tracking-[0.18em]"
          style={{ color: 'var(--color-text-muted)' }}
        >
          {label}
        </span>
      )}
    </div>
  );
}

/**
 * Squelette de chargement pour les grilles produits et fiches.
 */
export function Skeleton({ className = 'h-6 w-full' }) {
  return (
    <div
      className={`animate-pulse ${className}`}
      style={{ backgroundColor: 'var(--color-surface)' }}
      aria-hidden="true"
    />
  );
}
