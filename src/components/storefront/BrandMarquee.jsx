import { useI18n } from '../../context/I18nContext.jsx';

/**
 * Bande de marques infinie à défilement fluide (pause au survol).
 */
export function BrandMarquee({ brands = [] }) {
  const { t } = useI18n();
  if (!brands.length) return null;

  // Duplique la liste pour assurer une boucle continue sans coupure
  const repeated = [...brands, ...brands];

  return (
    <section
      aria-label={t('home.marqueeLabel')}
      className="border-y py-6 overflow-hidden marquee-wrapper"
      style={{ borderColor: 'var(--color-border)' }}
    >
      <div className="marquee-track items-center">
        {repeated.map((brand, idx) => (
          <div
            key={`${brand.id}-${idx}`}
            className="flex items-center gap-10 px-6 sm:px-10 shrink-0"
          >
            <span className="font-display text-xl sm:text-2xl tracking-tight whitespace-nowrap">
              {brand.name}
            </span>
            <span
              className="text-[11px] uppercase tracking-[0.2em] whitespace-nowrap"
              style={{ color: 'var(--color-text-muted)' }}
            >
              {brand.country}
            </span>
            <span aria-hidden="true" style={{ color: 'var(--color-secondary)' }}>
              ·
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
