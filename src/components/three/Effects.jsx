import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';

/**
 * Post-traitement cinématographique discret :
 * - Bloom léger uniquement sur les hautes lumières métalliques et reflets
 * - Vignette subtile pour encadrer la composition
 * Désactivé automatiquement sur mobile, WebGL logiciel ou mode mouvement réduit.
 */
export function Effects({ enabled = true }) {
  if (!enabled) return null;

  return (
    <EffectComposer multisampling={4} enableNormalPass={false}>
      <Bloom
        mipmapBlur
        luminanceThreshold={0.97}
        luminanceSmoothing={0.2}
        intensity={0.16}
      />
      <Vignette eskil={false} offset={0.25} darkness={0.26} />
    </EffectComposer>
  );
}
