import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { useTheme } from '../../context/ThemeContext.jsx';

/**
 * Carte KPI éditoriale interactive avec animation de compteur (count-up),
 * retour visuel fluide au survol et courbe sparkline SVG.
 */
export function KpiCard({
  label,
  value = 0,
  formatter = (v) => String(Math.round(v)),
  sparkline = [],
  icon,
  tone = 'neutral',
  onClick = null,
}) {
  const { reducedMotion } = useTheme();
  const [displayVal, setDisplayVal] = useState(value);

  useEffect(() => {
    if (reducedMotion) {
      setDisplayVal(value);
      return undefined;
    }

    const startVal = 0;
    const duration = 650;
    let rafId = 0;
    const startTime = performance.now();

    const tick = (now) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayVal(startVal + (value - startVal) * eased);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, reducedMotion]);

  const sparkPath = (() => {
    const pts = sparkline.length >= 2 ? sparkline : [4, 7, 5, 9, 8, 12];
    const min = Math.min(...pts);
    const max = Math.max(...pts);
    const span = max - min || 1;
    return pts
      .map((val, idx) => {
        const x = (idx / (pts.length - 1)) * 116 + 2;
        const y = 28 - ((val - min) / span) * 22;
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  })();

  const accentColor =
    tone === 'danger'
      ? 'var(--color-danger)'
      : tone === 'success'
      ? 'var(--color-success)'
      : 'var(--color-accent-strong)';

  const Tag = onClick ? motion.button : motion.div;

  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick || undefined}
      whileHover={reducedMotion ? undefined : { y: -3 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className={`border p-5 flex flex-col justify-between gap-4 text-start w-full transition-colors ${
        onClick ? 'cursor-pointer hover:border-[var(--color-text)]' : ''
      }`}
      style={{
        borderColor: 'var(--color-border)',
        backgroundColor: 'var(--color-surface-elevated)',
      }}
    >
      <div className="flex items-center justify-between gap-2 w-full">
        <span
          className="text-[11px] uppercase tracking-[0.16em] font-medium truncate"
          style={{ color: 'var(--color-text-muted)' }}
        >
          {label}
        </span>
        {icon && <i className={`bi ${icon} text-sm shrink-0`} style={{ color: accentColor }} aria-hidden="true" />}
      </div>

      <div className="flex items-end justify-between gap-3 w-full">
        <span className="font-display text-2xl sm:text-3xl tabular-nums leading-none">
          {formatter(displayVal)}
        </span>

        <svg
          width="88"
          height="28"
          viewBox="0 0 120 32"
          fill="none"
          className="shrink-0 opacity-85"
          aria-hidden="true"
        >
          <path
            d={sparkPath}
            stroke={accentColor}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </Tag>
  );
}
