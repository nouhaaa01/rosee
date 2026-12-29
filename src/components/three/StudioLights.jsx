import { Environment, Lightformer } from '@react-three/drei';

/**
 * Éclairage de studio photo haute couture :
 * - Environnement synthétique avec Lightformers (softboxes + bandes de reflet)
 *   pour faire vibrer le verre optique et le laiton brossé.
 * - Lumière clé chaude + lumière de contour arrière + remplissage doux.
 */
export function StudioLights({ universe = 'skincare' }) {
  const isMakeup = universe === 'makeup';

  return (
    <>
      {/* Lumière principale douce (Key Light) */}
      <directionalLight
        position={[4.5, 6, 4.5]}
        intensity={isMakeup ? 2.1 : 1.7}
        color={isMakeup ? '#FFF2E6' : '#FFF8F3'}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={0.5}
        shadow-camera-far={18}
        shadow-camera-left={-3}
        shadow-camera-right={3}
        shadow-camera-top={3}
        shadow-camera-bottom={-3}
        shadow-bias={-0.0005}
      />

      {/* Lumière de contour (Rim Light) pour détacher les silhouettes */}
      <directionalLight
        position={[-4.5, 3.2, -4]}
        intensity={isMakeup ? 2.2 : 1.5}
        color={isMakeup ? '#D9B68C' : '#E8C4C0'}
      />

      {/* Remplissage hémisphérique nuancé */}
      <hemisphereLight
        args={[
          isMakeup ? '#FFE6EA' : '#FFFFFF',
          isMakeup ? '#2B141D' : '#D9CEC8',
          isMakeup ? 0.55 : 0.75,
        ]}
      />

      {/* Softboxes de studio via Lightformer */}
      <Environment key={universe} resolution={256} frames={1}>
        <group rotation={[-Math.PI / 3, 0, 0.3]}>
          {/* Grande softbox supérieure */}
          <Lightformer
            form="rect"
            intensity={2.6}
            color="#FFF7F0"
            scale={[8, 4, 1]}
            position={[0, 4, 2]}
          />
          {/* Bande de reflet gauche (souligne les biseaux du verre) */}
          <Lightformer
            form="rect"
            intensity={3.2}
            color={isMakeup ? '#F5D3B3' : '#FFFFFF'}
            scale={[1.2, 9, 1]}
            position={[-5, 1, 1]}
            target={[0, 0, 0]}
          />
          {/* Bande de reflet droite */}
          <Lightformer
            form="rect"
            intensity={2.2}
            color={isMakeup ? '#E8B8C0' : '#E6F0E6'}
            scale={[1.4, 8, 1]}
            position={[5, 0.5, -1]}
            target={[0, 0, 0]}
          />
          {/* Anneau de réflexion doux */}
          <Lightformer
            form="ring"
            intensity={1.5}
            color="#FFF3E8"
            scale={4}
            position={[0, -3, 3]}
            target={[0, 0, 0]}
          />
        </group>
      </Environment>
    </>
  );
}
