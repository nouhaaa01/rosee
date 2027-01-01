const WEATHER_API_URL = 'https://api.open-meteo.com/v1/forecast';
const WEATHER_CACHE_KEY = 'rosee_weather_cache_v1';
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

// Table des coordonnées des villes marocaines présentes dans public/data/clients.json (Casablanca par défaut)
export const MOROCCO_CITIES_COORDS = {
  casablanca: { name: 'Casablanca', lat: 33.5731, lon: -7.5898 },
  rabat: { name: 'Rabat', lat: 34.0209, lon: -6.8416 },
  marrakech: { name: 'Marrakech', lat: 31.6295, lon: -7.9811 },
  tanger: { name: 'Tanger', lat: 35.7595, lon: -5.834 },
  tangier: { name: 'Tanger', lat: 35.7595, lon: -5.834 },
  fes: { name: 'Fès', lat: 34.0181, lon: -5.0078 },
  agadir: { name: 'Agadir', lat: 30.4278, lon: -9.5981 },
  meknes: { name: 'Meknès', lat: 33.8935, lon: -5.5473 },
};

function normalizeCityKey(city) {
  // Rend les noms accentués et les variantes de casse comparables à la table de coordonnées.
  return String(city || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function resolveCityCoordinates(cityName) {
  const key = normalizeCityKey(cityName);
  // Les villes inconnues utilisent Casablanca pour garder une requête météo exploitable.
  return MOROCCO_CITIES_COORDS[key] || MOROCCO_CITIES_COORDS.casablanca;
}

/** Lit le cache météo par ville; un stockage illisible ne bloque pas la requête réseau. */
function readWeatherCache() {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/** Persiste les réponses météo sans faire échouer l'affichage si le quota navigateur est atteint. */
function writeWeatherCache(cacheMap) {
  try {
    localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(cacheMap));
  } catch {
    // Ignorer si quota localStorage atteint
  }
}

/**
 * Récupère la météo du jour (température, humidité, indice UV max) depuis Open-Meteo
 * avec cache localStorage de 30 minutes et repli sur la dernière valeur en cache en cas d'échec.
 */
export async function fetchCityWeather(cityName = 'Casablanca') {
  const resolved = resolveCityCoordinates(cityName);
  const cacheKey = normalizeCityKey(resolved.name);
  const cacheMap = readWeatherCache();
  const cachedEntry = cacheMap[cacheKey];

  if (cachedEntry && Date.now() < cachedEntry.expiresAt) {
    return {
      ...cachedEntry.data,
      fromCache: true,
      stale: false,
    };
  }

  try {
    const url =
      `${WEATHER_API_URL}?latitude=${resolved.lat}&longitude=${resolved.lon}` +
      `&current=temperature_2m,relative_humidity_2m&daily=uv_index_max&timezone=auto&forecast_days=1`;

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Open-Meteo HTTP ${response.status}`);
    }

    const json = await response.json();
    const temperature = Number(json?.current?.temperature_2m);
    const humidity = Number(json?.current?.relative_humidity_2m);
    const uvIndex = Number(json?.daily?.uv_index_max?.[0] ?? 0);

    if (Number.isNaN(temperature) || Number.isNaN(humidity)) {
      throw new Error('Réponse Open-Meteo incomplète');
    }

    const weatherData = {
      city: resolved.name,
      temperature: Math.round(temperature * 10) / 10,
      humidity: Math.round(humidity),
      uvIndex: Math.round(uvIndex * 10) / 10,
      updatedAt: new Date().toISOString(),
    };

    cacheMap[cacheKey] = {
      data: weatherData,
      expiresAt: Date.now() + CACHE_TTL_MS,
    };
    writeWeatherCache(cacheMap);

    return {
      ...weatherData,
      fromCache: false,
      stale: false,
    };
  } catch (error) {
    console.warn('Open-Meteo indisponible, bascule vers le cache:', error);

    if (cachedEntry?.data) {
      return {
        ...cachedEntry.data,
        fromCache: true,
        stale: true,
      };
    }

    const anyFallback = Object.values(cacheMap)[0];
    if (anyFallback?.data) {
      return {
        ...anyFallback.data,
        fromCache: true,
        stale: true,
      };
    }

    return {
      error: true,
      city: resolved.name,
    };
  }
}

/**
 * Génère exactement 2 conseils beauté à partir des seuils météo :
 * - UV >= 6 -> protection solaire
 * - humidité < 40 % -> hydratation
 * - température > 30 -> textures légères
 * - sinon -> routine douce
 */
export function buildSkinAdviceList(weather) {
  if (!weather || weather.error) return [];

  const rules = [];
  if (weather.uvIndex >= 6) {
    rules.push({
      id: 'uv',
      icon: 'bi-sun',
      titleKey: 'weather.rules.uvTitle',
      descKey: 'weather.rules.uvDesc',
      ctaKey: 'weather.rules.uvCta',
      catalogUrl: '/catalog?universe=skincare&category=cat-creams',
    });
  }
  if (weather.humidity < 40) {
    rules.push({
      id: 'hydration',
      icon: 'bi-droplet',
      titleKey: 'weather.rules.hydrationTitle',
      descKey: 'weather.rules.hydrationDesc',
      ctaKey: 'weather.rules.hydrationCta',
      catalogUrl: '/catalog?universe=skincare&category=cat-serums',
    });
  }
  if (weather.temperature > 30) {
    rules.push({
      id: 'lightTexture',
      icon: 'bi-wind',
      titleKey: 'weather.rules.lightTitle',
      descKey: 'weather.rules.lightDesc',
      ctaKey: 'weather.rules.lightCta',
      catalogUrl: '/catalog?universe=skincare&category=cat-serums',
    });
  }

  // Complète les règles météo prioritaires avec des conseils neutres pour garder deux cartes.
  if (rules.length < 2) {
    rules.push({
      id: 'gentleRoutine',
      icon: 'bi-flower1',
      titleKey: 'weather.rules.gentleTitle',
      descKey: 'weather.rules.gentleDesc',
      ctaKey: 'weather.rules.gentleCta',
      catalogUrl: '/catalog?universe=skincare&category=cat-cleansers',
    });
  }
  if (rules.length < 2) {
    rules.push({
      id: 'nightCare',
      icon: 'bi-moon-stars',
      titleKey: 'weather.rules.balmTitle',
      descKey: 'weather.rules.balmDesc',
      ctaKey: 'weather.rules.balmCta',
      catalogUrl: '/catalog?universe=skincare&category=cat-creams',
    });
  }

  return rules.slice(0, 2);
}
