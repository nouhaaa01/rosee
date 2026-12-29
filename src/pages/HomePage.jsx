import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { motion, useMotionValueEvent, useScroll, useTransform } from 'motion/react';
import { useTheme } from '../context/ThemeContext.jsx';
import { useI18n } from '../context/I18nContext.jsx';
import { brandsRepo, productsRepo } from '../services/dataService.js';
import { Button } from '../components/ui/Button.jsx';
import { BrandMarquee } from '../components/storefront/BrandMarquee.jsx';
import { ProductCard } from '../components/storefront/ProductCard.jsx';
import { SkinWeatherAdvice } from '../components/storefront/SkinWeatherAdvice.jsx';

// Chargement paresseux (lazy) de la visionneuse 3D pour préserver la vitesse initiale
const LazyViewer = lazy(() =>
  import('../components/three/Viewer.jsx').then((mod) => ({ default: mod.Viewer }))
);

const TRYON_SHADES = {
  skincare: [
    { id: 'petal', nameKey: 'hero.shades.petal', hex: '#E8C4C0' },
    { id: 'sage', nameKey: 'hero.shades.sage', hex: '#A9BCA8' },
    { id: 'amber', nameKey: 'hero.shades.amber', hex: '#DDB98C' },
  ],
  makeup: [
    { id: 'crimson', nameKey: 'hero.shades.crimson', hex: '#B3123F' },
    { id: 'plum', nameKey: 'hero.shades.plum', hex: '#5C162E' },
    { id: 'champagne', nameKey: 'hero.shades.champagne', hex: '#D9B68C' },
    { id: 'rosewood', nameKey: 'hero.shades.rosewood', hex: '#A95B67' },
  ],
};

/**
 * Page d'accueil éditoriale :
 * - Détection automatique d'univers au scroll (Skincare en haut, bascule fluide vers Make-up)
 * - Aucun bouton manuel de changement d'univers affiché
 * - Typographie monumentale (jusqu'à 12vw), parallaxe visuel et révélations au scroll
 * - Scène 3D React Three Fiber pilotée par le scroll et la souris
 */
export function HomePage() {
  const { universe, setUniverse, reducedMotion } = useTheme();
  const { t, localize, isRtl } = useI18n();

  const [products, setProducts] = useState([]);
  const [brands, setBrands] = useState([]);
  const [activeShade, setActiveShade] = useState(TRYON_SHADES.skincare[0]);
  const [scrollProgress, setScrollProgress] = useState(0);

  const heroRef = useRef(null);
  const parallaxRef = useRef(null);
  const makeupTriggerRef = useRef(null);

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });

  const { scrollYProgress: interludeProgress } = useScroll({
    target: parallaxRef,
    offset: ['start end', 'end start'],
  });

  const interludeImageY = useTransform(
    interludeProgress,
    [0, 1],
    reducedMotion ? ['0%', '0%'] : ['-10%', '10%']
  );

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    setScrollProgress(latest);
  });

  // Détection automatique de l'univers selon la position du scroll
  useEffect(() => {
    const handleScroll = () => {
      const triggerEl = makeupTriggerRef.current;
      if (!triggerEl) {
        setUniverse('skincare');
        return;
      }
      const rect = triggerEl.getBoundingClientRect();
      const nextUniverse = rect.top < window.innerHeight * 0.62 ? 'makeup' : 'skincare';
      setUniverse((prev) => (prev === nextUniverse ? prev : nextUniverse));
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [setUniverse]);

  useEffect(() => {
    setProducts(productsRepo.getAll());
    setBrands(brandsRepo.getAll());
  }, []);

  useEffect(() => {
    setActiveShade(TRYON_SHADES[universe][0]);
  }, [universe]);

  const skincareFeatured = products.filter((p) => p.universe === 'skincare').slice(0, 3);
  const makeupFeatured = products.filter((p) => p.universe === 'makeup').slice(0, 3);

  const heroFallbackImage =
    universe === 'skincare'
      ? '/src/assets/images/skincare_serum_editorial_1797450151132.jpg'
      : '/src/assets/images/makeup_lipstick_editorial_1797450151094.jpg';

  const heroTitle =
    universe === 'skincare' ? t('hero.titleSkincare') : t('hero.titleMakeup');
  const titleLines = heroTitle.split(' ');
  const firstLine = titleLines.slice(0, Math.ceil(titleLines.length / 2)).join(' ');
  const secondLine = titleLines.slice(Math.ceil(titleLines.length / 2)).join(' ');

  const getBrandName = (brandId) =>
    brands.find((b) => b.id === brandId)?.name || '';

  return (
    <main className="pt-20">
      {/* SECTION 1 : HERO ÉDITORIAL + SCÈNE 3D */}
      <section
        ref={heroRef}
        className="max-w-[1440px] mx-auto px-5 sm:px-8 pt-8 pb-20 lg:pb-28"
      >
        <div
          className="pb-6 border-b flex items-center justify-between gap-4"
          style={{ borderColor: 'var(--color-border)' }}
        >
          <p
            className="text-[11px] uppercase tracking-[0.22em]"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {universe === 'skincare' ? t('hero.kickerSkincare') : t('hero.kickerMakeup')}
          </p>
          <span
            className="hidden sm:inline-block text-[10px] uppercase tracking-[0.24em]"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {t('hero.scrollCue')}
          </span>
        </div>

        {/* Grille asymétrique Hero : Typographie géante + Scène 3D R3F */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 pt-10 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-between gap-10">
            <div>
              <h1 className="font-display font-normal leading-[0.94] tracking-tight text-[clamp(2.9rem,8.4vw,7.6rem)]">
                <span className="block overflow-hidden pb-1">
                  <motion.span
                    key={`${universe}-l1`}
                    initial={reducedMotion ? false : { y: '100%' }}
                    animate={{ y: '0%' }}
                    transition={{ duration: 0.78, ease: [0.22, 1, 0.36, 1] }}
                    className="block"
                  >
                    {firstLine}
                  </motion.span>
                </span>
                <span className="block overflow-hidden pb-2">
                  <motion.span
                    key={`${universe}-l2`}
                    initial={reducedMotion ? false : { y: '100%' }}
                    animate={{ y: '0%' }}
                    transition={{ duration: 0.88, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                    className="block italic"
                    style={{ color: 'var(--color-secondary)' }}
                  >
                    {secondLine}
                  </motion.span>
                </span>
              </h1>

              <motion.p
                key={`${universe}-sub`}
                initial={reducedMotion ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="mt-8 text-base sm:text-lg max-w-xl leading-relaxed"
                style={{ color: 'var(--color-text-muted)' }}
              >
                {universe === 'skincare' ? t('hero.subtitleSkincare') : t('hero.subtitleMakeup')}
              </motion.p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Button to="/catalog" size="lg" magnetic>
                  {t('hero.ctaPrimary')}
                </Button>
              </div>
            </div>

            {/* Essayeur de teintes qui recolore directement le modèle 3D */}
            <div
              className="border-t pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              style={{ borderColor: 'var(--color-border)' }}
            >
              <div>
                <span
                  className="text-[11px] uppercase tracking-[0.2em] block"
                  style={{ color: 'var(--color-text-muted)' }}
                >
                  {t('hero.shadeTesterTitle')}
                </span>
                <span className="font-display text-lg mt-1 block">{t(activeShade.nameKey)}</span>
              </div>

              <div className="flex items-center gap-3">
                {TRYON_SHADES[universe].map((shade) => {
                  const selected = activeShade.id === shade.id;
                  return (
                    <button
                      key={shade.id}
                      type="button"
                      onClick={() => setActiveShade(shade)}
                      aria-label={t(shade.nameKey)}
                      className="relative w-8 h-8 rounded-full border transition-transform hover:scale-110"
                      style={{
                        backgroundColor: shade.hex,
                        borderColor: selected ? 'var(--color-text)' : 'var(--color-border)',
                        transform: selected ? 'scale(1.15)' : undefined,
                      }}
                    >
                      {selected && (
                        <motion.span
                          layoutId="hero-shade-ring"
                          transition={{ duration: reducedMotion ? 0.01 : 0.35, ease: [0.22, 1, 0.36, 1] }}
                          className="absolute -inset-1 rounded-full border pointer-events-none"
                          style={{ borderColor: 'var(--color-text)' }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <Suspense
              fallback={
                <div
                  className="w-full aspect-[3/4] max-h-[620px] border flex items-center justify-center"
                  style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}
                >
                  <img
                    src={heroFallbackImage}
                    alt={heroTitle}
                    className="w-4/5 h-4/5 object-cover"
                    referrerPolicy="no-referrer"
                  />
                </div>
              }
            >
              <LazyViewer
                mode="hero"
                universe={universe}
                modelType={universe === 'skincare' ? 'serum' : 'lipstick'}
                shadeHex={activeShade.hex}
                productLabel={
                  universe === 'skincare'
                    ? {
                        brand: getBrandName(skincareFeatured[0]?.brandId) || t('brand'),
                        title: skincareFeatured[0] ? localize(skincareFeatured[0].name) : '',
                        volume: skincareFeatured[0]?.volume || '30 ml',
                        shade: t(activeShade.nameKey),
                        isRtl,
                      }
                    : {
                        brand: getBrandName(makeupFeatured[0]?.brandId) || t('brand'),
                        title: makeupFeatured[0] ? localize(makeupFeatured[0].name) : '',
                        volume: makeupFeatured[0]?.volume || '3.8 g',
                        shade: t(activeShade.nameKey),
                        isRtl,
                      }
                }
                scrollProgress={scrollProgress}
                fallbackImage={heroFallbackImage}
                alt={heroTitle}
              />
            </Suspense>
          </div>
        </div>
      </section>

      {/* SECTION 2 : BANDE DE MARQUES INFINIE */}
      <BrandMarquee brands={brands} />

      {/* SECTION 3 : COLLECTION SKINCARE */}
      <section className="max-w-[1440px] mx-auto px-5 sm:px-8 py-20 lg:py-28">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <div>
            <span
              className="text-[11px] uppercase tracking-[0.22em] block mb-3"
              style={{ color: 'var(--color-text-muted)' }}
            >
              {t('nav.skincare')}
            </span>
            <h2 className="font-display text-3xl sm:text-5xl tracking-tight">
              {t('home.featuredTitle')}
            </h2>
          </div>
          <p className="text-sm max-w-md" style={{ color: 'var(--color-text-muted)' }}>
            {t('home.featuredSubtitle')}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {skincareFeatured.map((product, idx) => (
            <div key={product.id} className={idx === 1 ? 'md:mt-10' : ''}>
              <ProductCard
                product={product}
                brandName={getBrandName(product.brandId)}
                tilt
                index={idx}
              />
            </div>
          ))}
        </div>

        {/* Conseil peau du jour alimenté par Open-Meteo */}
        <div className="mt-16">
          <SkinWeatherAdvice />
        </div>
      </section>

      {/* SECTION 3B : INTERLUDE ÉDITORIAL PLEIN ÉCRAN & PARALLAXE AU SCROLL (12vw) */}
      <section
        ref={parallaxRef}
        className="relative w-full overflow-hidden border-t py-20 lg:py-32"
        style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}
      >
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6">
              <span
                className="text-[11px] uppercase tracking-[0.24em] block mb-4"
                style={{ color: 'var(--color-text-muted)' }}
              >
                {t('home.editorialAuthor')}
              </span>
              <p className="font-display italic leading-[0.88] tracking-tight text-[clamp(3.6rem,12vw,10.5rem)] select-none">
                {t('brand')}
              </p>
              <p
                className="mt-6 text-base sm:text-lg max-w-md leading-relaxed"
                style={{ color: 'var(--color-text-muted)' }}
              >
                « {t('home.editorialQuote')} »
              </p>
            </div>

            <div className="lg:col-span-6">
              <div
                className="relative w-full aspect-[4/3] overflow-hidden border"
                style={{ borderColor: 'var(--color-border)' }}
              >
                <motion.img
                  src="/src/assets/images/skincare_cream_jar_1797450154095.jpg"
                  alt={t('home.featuredTitle')}
                  style={{ y: interludeImageY, scale: 1.16 }}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4 : CHAPITRE MAKE-UP (DÉCLENCHE LA BASCULE AUTOMATIQUE D'UNIVERS AU SCROLL) */}
      <section
        ref={makeupTriggerRef}
        className="border-t py-20 lg:py-28"
        style={{ borderColor: 'var(--color-border)' }}
      >
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
            <div>
              <span
                className="text-[11px] uppercase tracking-[0.22em] block mb-3"
                style={{ color: 'var(--color-secondary)' }}
              >
                {t('nav.makeup')}
              </span>
              <h2 className="font-display text-3xl sm:text-5xl tracking-tight">
                {t('hero.titleMakeup')}
              </h2>
            </div>
            <p className="text-sm max-w-md" style={{ color: 'var(--color-text-muted)' }}>
              {t('hero.subtitleMakeup')}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {makeupFeatured.map((product, idx) => (
              <div key={product.id} className={idx === 1 ? 'md:mt-10' : ''}>
                <ProductCard
                  product={product}
                  brandName={getBrandName(product.brandId)}
                  tilt
                  index={idx}
                />
              </div>
            ))}
          </div>

          <div className="mt-14 flex justify-center">
            <Button to="/catalog" variant="secondary" size="lg" magnetic>
              {t('common.exploreCatalog')}
            </Button>
          </div>
        </div>
      </section>

      {/* SECTION 5 : BIENFAITS RÉVÉLÉS AU SCROLL & CITATION ÉDITORIALE */}
      <section
        className="border-t py-20 lg:py-28"
        style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}
      >
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-5">
              <h2 className="font-display text-3xl sm:text-4xl tracking-tight mb-6">
                {t('home.benefitsTitle')}
              </h2>
              <blockquote className="font-display italic text-2xl sm:text-3xl leading-snug">
                « {t('home.editorialQuote')} »
              </blockquote>
              <p
                className="mt-4 text-xs uppercase tracking-[0.2em]"
                style={{ color: 'var(--color-text-muted)' }}
              >
                {t('home.editorialAuthor')}
              </p>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-6">
              {[1, 2, 3].map((num, idx) => (
                <motion.div
                  key={num}
                  initial={reducedMotion ? false : { opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{
                    duration: 0.65,
                    delay: reducedMotion ? 0 : idx * 0.1,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="p-6 border flex flex-col gap-3"
                  style={{
                    borderColor: 'var(--color-border)',
                    backgroundColor: 'var(--color-bg)',
                  }}
                >
                  <span
                    className="text-xs tabular-nums"
                    style={{ color: 'var(--color-text-muted)' }}
                  >
                    0{num}.
                  </span>
                  <h3 className="font-display text-xl">{t(`home.benefit${num}Title`)}</h3>
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--color-text-muted)' }}>
                    {t(`home.benefit${num}Desc`)}
                  </p>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
