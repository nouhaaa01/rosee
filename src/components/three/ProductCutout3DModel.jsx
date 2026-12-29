import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';

const DEPTH_SLICES = 24;
const MAX_STAGE_SIZE = 2.42;
const EXTRUDE_DEPTH = 0.24;

/**
 * Volumetric 3D cutout model for white-background / transparent API products.
 * Renders ONLY the isolated product silhouette floating in 3D space (zero white background,
 * zero rectangular card or frame) with mipmapped anisotropic textures and smooth
 * volumetric edge depth from every 360° orbit angle.
 */
export function ProductCutout3DModel({ cutoutCanvas, universe = 'skincare' }) {
  const maxAnisotropy = useThree((state) => state.gl.capabilities.getMaxAnisotropy());

  const { width, height, depth } = useMemo(() => {
    const natW = cutoutCanvas?.width || 1;
    const natH = cutoutCanvas?.height || 1;
    const aspect = natW / natH;

    let w;
    let h;
    if (aspect >= 1) {
      w = MAX_STAGE_SIZE * 0.92;
      h = w / aspect;
    } else {
      h = MAX_STAGE_SIZE;
      w = h * aspect;
    }
    const d = THREE.MathUtils.clamp(Math.min(w, h) * 0.14, 0.12, EXTRUDE_DEPTH);
    return { width: w, height: h, depth: d };
  }, [cutoutCanvas]);

  const frontTexture = useMemo(() => {
    if (!cutoutCanvas) return null;
    const tex = new THREE.CanvasTexture(cutoutCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = Math.max(4, Math.min(16, maxAnisotropy || 8));
    tex.needsUpdate = true;
    return tex;
  }, [cutoutCanvas, maxAnisotropy]);

  const planeGeo = useMemo(() => new THREE.PlaneGeometry(width, height), [width, height]);

  useEffect(() => {
    return () => {
      frontTexture?.dispose();
    };
  }, [frontTexture]);

  useEffect(() => {
    return () => {
      planeGeo.dispose();
    };
  }, [planeGeo]);

  const sideSlices = useMemo(() => {
    const list = [];
    const isMakeup = universe === 'makeup';
    for (let i = 1; i < DEPTH_SLICES; i++) {
      const t = i / DEPTH_SLICES;
      const z = -depth / 2 + t * depth;
      // Gentle smooth edge shading without flat dark-gray striping
      const edgeProx = Math.abs(t - 0.5) * 2;
      const lum = 0.76 + Math.pow(edgeProx, 1.4) * 0.18;
      const color = isMakeup
        ? new THREE.Color(lum, lum * 0.94, lum * 0.96)
        : new THREE.Color(lum, lum * 0.99, lum * 0.97);
      list.push({ z, hex: `#${color.getHexString()}`, key: i });
    }
    return list;
  }, [depth, universe]);

  if (!frontTexture) return null;

  return (
    <group position={[0, 0.02, 0]}>
      {/* Smooth inner volumetric slices creating solid 3D silhouette thickness when orbiting */}
      {sideSlices.map(({ z, hex, key }) => (
        <mesh key={key} geometry={planeGeo} position={[0, 0, z]}>
          <meshStandardMaterial
            map={frontTexture}
            alphaTest={0.45}
            color={hex}
            roughness={0.5}
            metalness={0.08}
            side={THREE.DoubleSide}
            envMapIntensity={0.9}
          />
        </mesh>
      ))}

      {/* Crisp front face — isolated HD product cutout, zero z-fighting */}
      <mesh geometry={planeGeo} position={[0, 0, depth / 2]} castShadow receiveShadow>
        <meshPhysicalMaterial
          map={frontTexture}
          alphaTest={0.28}
          roughness={0.32}
          metalness={0.06}
          clearcoat={0.2}
          clearcoatRoughness={0.28}
          envMapIntensity={1.15}
        />
      </mesh>

      {/* Crisp back face — grounded and clean when rotated 180° */}
      <mesh
        geometry={planeGeo}
        position={[0, 0, -depth / 2]}
        rotation={[0, Math.PI, 0]}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial
          map={frontTexture}
          alphaTest={0.28}
          roughness={0.36}
          metalness={0.06}
          clearcoat={0.14}
          clearcoatRoughness={0.32}
          envMapIntensity={1.05}
        />
      </mesh>
    </group>
  );
}
