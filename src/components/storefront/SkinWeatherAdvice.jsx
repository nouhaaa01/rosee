import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useI18n } from '../../context/I18nContext.jsx';
import { useTheme } from '../../context/ThemeContext.jsx';
import { clientsRepo } from '../../services/dataService.js';
import {
  buildSkinAdviceList,
  fetchCityWeather,
  resolveCityCoordinates,
} from '../../services/weatherService.js';
import { Skeleton } from '../ui/Loader.jsx';

/**
 * Composant « Conseil peau du jour » alimenté par l'API Open-Meteo :
 * - Détecte la ville de la cliente connectée (Casablanca par défaut)
 * - Affiche température, humidité, indice UV max avec squelette de chargement
 * - Génère 2 conseils beauté ciblés avec liens vers le catalogue correspondant
 */
export function SkinWeatherAdvice({ compact = false }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const { reducedMotion } = useTheme();

  const clientCity =
    user?.city ||
    (user?.clientId ? clientsRepo.getById(user.clientId)?.city : null) ||
    'Casablanca';
  const resolvedCity = resolveCityCoordinates(clientCity).name;

  const [weather, setWeather] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);

    fetchCityWeather(clientCity)
      .then((result) => {
        if (active) setWeather(result);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [clientCity]);

  const adviceList = buildSkinAdviceList(weather);

  return (
    <motion.section
      aria-label={t('weather.title')}
      initial={reducedMotion ? false : { opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: reducedMotion ? 0.01 : 0.6, ease: [0.22, 1, 0.36, 1] }}
      className={`border ${compact ? 'p-6 sm:p-8' : 'p-6 sm:p-10'}`}
      style={{
        borderColor: 'var(--color-border)',
        backgroundColor: 'var(--color-surface)',
      }}
    >
      {loading ? (
        <div className="flex flex-col gap-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="flex flex-col gap-2">
              <Skeleton className="h-3 w-40" />
              <Skeleton className="h-8 w-64" />
            </div>
            <div className="flex gap-6">
              <Skeleton className="h-12 w-20" />
              <Skeleton className="h-12 w-20" />
              <Skeleton className="h-12 w-20" />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t" style={{ borderColor: 'var(--color-border)' }}>
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        </div>
      ) : weather?.error ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span
              className="text-[11px] uppercase tracking-[0.2em] block mb-1.5"
              style={{ color: 'var(--color-text-muted)' }}
            >
              {t('weather.kicker')} · {resolvedCity}
            </span>
            <h2 className="font-display text-2xl sm:text-3xl">{t('weather.title')}</h2>
            <p className="text-sm mt-2" style={{ color: 'var(--color-text-muted)' }}>
              {t('weather.unavailable')}
            </p>
          </div>
          <Link
            to="/catalog?universe=skincare"
            className="text-xs uppercase tracking-[0.16em] underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            {t('common.exploreCatalog')}
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {/* En-tête météo : ville + 3 métriques en direct */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.2em] mb-2" style={{ color: 'var(--color-text-muted)' }}>
                <span>{t('weather.kicker')}</span>
                <span aria-hidden="true">·</span>
                <span>{weather.city}</span>
                {weather.stale && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{t('weather.cachedBadge')}</span>
                  </>
                )}
              </div>
              <h2 className="font-display text-2xl sm:text-3xl tracking-tight">
                {t('weather.title')}
              </h2>
            </div>

            <div className="grid grid-cols-3 gap-6 sm:gap-10">
              <div>
                <span
                  className="text-[11px] uppercase tracking-[0.14em] block"
                  style={{ color: 'var(--color-text-muted)' }}
                >
                  {t('weather.temperature')}
                </span>
                <span className="font-display text-2xl sm:text-3xl tabular-nums">
                  {weather.temperature}°C
                </span>
              </div>
              <div>
                <span
                  className="text-[11px] uppercase tracking-[0.14em] block"
                  style={{ color: 'var(--color-text-muted)' }}
                >
                  {t('weather.humidity')}
                </span>
                <span className="font-display text-2xl sm:text-3xl tabular-nums">
                  {weather.humidity}%
                </span>
              </div>
              <div>
                <span
                  className="text-[11px] uppercase tracking-[0.14em] block"
                  style={{ color: 'var(--color-text-muted)' }}
                >
                  {t('weather.uvIndex')}
                </span>
                <span className="font-display text-2xl sm:text-3xl tabular-nums">
                  {weather.uvIndex}
                </span>
              </div>
            </div>
          </div>

          {/* 2 conseils personnalisés avec liens vers les soins adaptés */}
          <div
            className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-6 border-t"
            style={{ borderColor: 'var(--color-border)' }}
          >
            {adviceList.map((advice, idx) => (
              <motion.article
                key={advice.id}
                initial={reducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: reducedMotion ? 0.01 : 0.45,
                  delay: reducedMotion ? 0 : idx * 0.08,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="p-5 border flex flex-col justify-between gap-4"
                style={{
                  borderColor: 'var(--color-border)',
                  backgroundColor: 'var(--color-surface-elevated)',
                }}
              >
                <div>
                  <div className="flex items-center gap-2.5 mb-2">
                    <i
                      className={`bi ${advice.icon} text-base`}
                      style={{ color: 'var(--color-secondary)' }}
                      aria-hidden="true"
                    />
                    <h3 className="font-display text-xl">{t(advice.titleKey)}</h3>
                  </div>
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--color-text-muted)' }}>
                    {t(advice.descKey)}
                  </p>
                </div>

                <div>
                  <Link
                    to={advice.catalogUrl}
                    className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.16em] underline underline-offset-4 hover:opacity-75"
                  >
                    <span>{t(advice.ctaKey)}</span>
                    <i className="bi bi-arrow-right" aria-hidden="true" />
                  </Link>
                </div>
              </motion.article>
            ))}
          </div>
        </div>
      )}
    </motion.section>
  );
}
