import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { MeshTransmissionMaterial } from '@react-three/drei';
import { useProductLabelTexture } from './labelTexture.js';

// Modèles cosmétiques construits en géométrie Three.js, utilisés quand aucun GLB valide n'est disponible.
const SEGMENTS = 128;

// Crée le contour d'une face de flacon avec des coins arrondis avant son extrusion 3D.
function createRoundedRectShape(width, height, radius) {
  const shape = new THREE.Shape();
  const x = -width / 2;
  const y = -height / 2;
  const r = Math.min(radius, width / 2, height / 2);

  shape.moveTo(x + r, y);
  shape.lineTo(x + width - r, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + r);
  shape.lineTo(x + width, y + height - r);
  shape.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  shape.lineTo(x + r, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  return shape;
}

// Dessine une face carrée aux coins biseautés pour les boîtiers et emballages rigides.
function createChamferedSquareShape(size, chamfer) {
  const h = size / 2;
  const c = Math.min(chamfer, h * 0.6);
  const shape = new THREE.Shape();
  shape.moveTo(-h + c, -h);
  shape.lineTo(h - c, -h);
  shape.lineTo(h, -h + c);
  shape.lineTo(h, h - c);
  shape.lineTo(h - c, h);
  shape.lineTo(-h + c, h);
  shape.lineTo(-h, h - c);
  shape.lineTo(-h, -h + c);
  shape.closePath();
  return shape;
}

/**
 * Calcule une encre contrastée (sombre ou ivoire) selon la luminance réelle de la teinte produit
 * pour garantir que le nom exact gravé sur le flacon reste toujours net et lisible.
 */
function getContrastPalette(hex = '#E8C4C0') {
  try {
    const c = new THREE.Color(hex);
    const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    if (lum < 0.36) {
      return { ink: '#FAF5EE', accent: '#E4C8A2' };
    }
  } catch {
    // Repli encre sombre éditoriale
  }
  return { ink: '#1E1416', accent: '#8D6634' };
}

/**
 * Construit les 6 fards d'une palette à partir des teintes réelles du produit sélectionné,
 * complétées par des nuances harmonisées autour de la teinte active si le produit en a moins de 6.
 */
function buildPalettePans(activeHex = '#C28489', productShades = []) {
  const unique = [];
  const pushUnique = (hex) => {
    if (!hex || typeof hex !== 'string') return;
    const norm = hex.trim().toLowerCase();
    if (!unique.some((item) => item.toLowerCase() === norm)) {
      unique.push(hex.trim());
    }
  };

  pushUnique(activeHex);
  if (Array.isArray(productShades)) {
    productShades.forEach(pushUnique);
  }

  const base = new THREE.Color(activeHex || '#C28489');
  const hsl = { h: 0, s: 0, l: 0 };
  base.getHSL(hsl);

  const offsets = [
    { h: 0.02, s: -0.06, l: -0.14 },
    { h: -0.03, s: -0.08, l: 0.14 },
    { h: 0.05, s: -0.15, l: 0.26 },
    { h: -0.04, s: 0.05, l: -0.22 },
    { h: 0.0, s: -0.22, l: 0.34 },
  ];

  let idx = 0;
  while (unique.length < 6 && idx < offsets.length) {
    const off = offsets[idx++];
    const c = new THREE.Color().setHSL(
      (hsl.h + off.h + 1) % 1,
      THREE.MathUtils.clamp(hsl.s + off.s, 0.08, 0.88),
      THREE.MathUtils.clamp(hsl.l + off.l, 0.14, 0.9)
    );
    pushUnique(`#${c.getHexString()}`);
  }

  while (unique.length < 6) {
    unique.push(activeHex || '#C28489');
  }

  return unique.slice(0, 6);
}

/**
 * Matériau verre optique sans distorsion de bord pour éviter tout aspect flou ou dédoublé.
 */
function GlassShell({
  color = '#ffffff',
  lowQuality = false,
  tint = '#E8C4C0',
  roughness = 0.14,
}) {
  if (lowQuality) {
    return (
      <meshPhysicalMaterial
        color={tint}
        transparent
        opacity={0.38}
        roughness={roughness}
        metalness={0}
        ior={1.5}
        clearcoat={1}
        clearcoatRoughness={0.08}
        envMapIntensity={1.35}
        depthWrite={false}
      />
    );
  }

  return (
    <MeshTransmissionMaterial
      color={color}
      transmission={1}
      thickness={0.34}
      ior={1.5}
      roughness={roughness}
      chromaticAberration={0.015}
      anisotropicBlur={0}
      distortion={0}
      samples={6}
      resolution={512}
      attenuationColor={tint}
      attenuationDistance={1.6}
      envMapIntensity={1.35}
    />
  );
}

/**
 * Couche typographique affleurante (avant + dos) pour éviter tout effet "autocollant flottant"
 * et garder l'écriture parfaitement nette quel que soit l'angle ou la vitesse de rotation.
 */
function CylindricalLabel({
  texture,
  radius,
  height,
  y = 0,
  arc = Math.PI * 0.68,
  bothSides = true,
  metalness = 0.1,
  roughness = 0.45,
}) {
  if (!texture) return null;
  const r = radius + 0.0012;

  return (
    <group position={[0, y, 0]}>
      <mesh renderOrder={5}>
        <cylinderGeometry args={[r, r, height, 64, 1, true, -arc / 2, arc]} />
        <meshStandardMaterial
          map={texture}
          transparent
          roughness={roughness}
          metalness={metalness}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-4}
        />
      </mesh>
      {bothSides && (
        <mesh rotation={[0, Math.PI, 0]} renderOrder={5}>
          <cylinderGeometry args={[r, r, height, 64, 1, true, -arc / 2, arc]} />
          <meshStandardMaterial
            map={texture}
            transparent
            roughness={roughness}
            metalness={metalness}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-4}
          />
        </mesh>
      )}
    </group>
  );
}

/**
 * 1. FLACON DE SÉRUM EN VERRE DÉPOLI AVEC SÉRIGRAPHIE INTÉGRÉE & PIPETTE
 */
export function SerumBottleModel({ shadeHex = '#E8C4C0', lowQuality = false, productLabel = {} }) {
  const liquidMatRef = useRef(null);
  const bulbLiquidMatRef = useRef(null);
  const targetColor = useMemo(() => new THREE.Color(shadeHex), [shadeHex]);

  const { ink, accent } = useMemo(() => getContrastPalette(shadeHex), [shadeHex]);

  const labelTex = useProductLabelTexture({
    brand: productLabel.brand || 'ROSÉE',
    title: productLabel.title || 'Sérum Rose de Dadès',
    volume: productLabel.volume || '30 ml',
    subtitle: productLabel.shade || '',
    ink,
    accent,
    layout: 'bottle',
    isRtl: productLabel.isRtl,
  });

  useFrame((_, delta) => {
    const step = Math.min(1, delta * 5);
    if (liquidMatRef.current) liquidMatRef.current.color.lerp(targetColor, step);
    if (bulbLiquidMatRef.current) bulbLiquidMatRef.current.color.lerp(targetColor, step);
  });

  const bottleGeometry = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, -1.15),
      new THREE.Vector2(0.5, -1.15),
      new THREE.Vector2(0.58, -1.07),
      new THREE.Vector2(0.6, -0.94),
      new THREE.Vector2(0.6, 0.24),
      new THREE.Vector2(0.57, 0.36),
      new THREE.Vector2(0.45, 0.44),
      new THREE.Vector2(0.27, 0.48),
      new THREE.Vector2(0.26, 0.65),
    ];
    const geo = new THREE.LatheGeometry(pts, SEGMENTS);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const liquidGeometry = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, -1.0),
      new THREE.Vector2(0.51, -1.0),
      new THREE.Vector2(0.52, 0.22),
      new THREE.Vector2(0.45, 0.32),
      new THREE.Vector2(0.0, 0.34),
    ];
    const geo = new THREE.LatheGeometry(pts, SEGMENTS);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const collarGeometry = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.24, 0.46),
      new THREE.Vector2(0.35, 0.46),
      new THREE.Vector2(0.36, 0.49),
      new THREE.Vector2(0.36, 0.94),
      new THREE.Vector2(0.33, 0.96),
      new THREE.Vector2(0.18, 0.96),
    ];
    const geo = new THREE.LatheGeometry(pts, SEGMENTS);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const bulbGlassGeometry = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.15, 0.95),
      new THREE.Vector2(0.18, 1.02),
      new THREE.Vector2(0.18, 1.26),
      new THREE.Vector2(0.14, 1.4),
      new THREE.Vector2(0.06, 1.46),
      new THREE.Vector2(0.0, 1.47),
    ];
    const geo = new THREE.LatheGeometry(pts, SEGMENTS);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const bulbInnerGeometry = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, 0.96),
      new THREE.Vector2(0.13, 0.96),
      new THREE.Vector2(0.13, 1.23),
      new THREE.Vector2(0.09, 1.35),
      new THREE.Vector2(0.0, 1.38),
    ];
    const geo = new THREE.LatheGeometry(pts, 64);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const stemGeometry = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, -0.82),
      new THREE.Vector2(0.025, -0.81),
      new THREE.Vector2(0.04, -0.68),
      new THREE.Vector2(0.042, 0.48),
    ];
    const geo = new THREE.LatheGeometry(pts, 48);
    geo.computeVertexNormals();
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      bottleGeometry.dispose();
      liquidGeometry.dispose();
      collarGeometry.dispose();
      bulbGlassGeometry.dispose();
      bulbInnerGeometry.dispose();
      stemGeometry.dispose();
    };
  }, [bottleGeometry, liquidGeometry, collarGeometry, bulbGlassGeometry, bulbInnerGeometry, stemGeometry]);

  return (
    <group position={[0, -0.1, 0]}>
      <mesh geometry={liquidGeometry} renderOrder={1}>
        <meshPhysicalMaterial
          ref={liquidMatRef}
          color={shadeHex}
          roughness={0.22}
          metalness={0.03}
          clearcoat={0.65}
          envMapIntensity={1.15}
        />
      </mesh>
      <mesh geometry={stemGeometry} renderOrder={2}>
        <meshPhysicalMaterial color="#ffffff" roughness={0.1} ior={1.5} />
      </mesh>
      <mesh geometry={bottleGeometry} castShadow receiveShadow renderOrder={3}>
        <GlassShell lowQuality={lowQuality} tint={shadeHex} roughness={0.2} />
      </mesh>
      <CylindricalLabel texture={labelTex} radius={0.6} height={0.9} y={-0.35} arc={Math.PI * 0.65} />
      <mesh geometry={collarGeometry} castShadow>
        <meshStandardMaterial color="#D9B68C" metalness={1} roughness={0.22} envMapIntensity={1.5} />
      </mesh>
      <mesh geometry={bulbInnerGeometry} renderOrder={1}>
        <meshPhysicalMaterial ref={bulbLiquidMatRef} color={shadeHex} roughness={0.2} clearcoat={0.8} />
      </mesh>
      <mesh geometry={bulbGlassGeometry} castShadow renderOrder={3}>
        <GlassShell lowQuality={lowQuality} tint={shadeHex} roughness={0.06} />
      </mesh>
    </group>
  );
}

/**
 * 2. ROUGE À LÈVRES ARCHITECTURAL CARRÉ CHANFREINÉ & CAPOT PRUNE GRAVÉ OR (AVANT + DOS)
 */
export function LipstickModel({ shadeHex = '#B3123F', productLabel = {} }) {
  const bulletMatRef = useRef(null);
  const targetColor = useMemo(() => new THREE.Color(shadeHex), [shadeHex]);

  const capLabelTex = useProductLabelTexture({
    brand: productLabel.brand || 'VELOURS',
    title: productLabel.title || 'Rouge Velours Impérial',
    volume: productLabel.volume || '3.8 g',
    ink: '#E8CA9F',
    accent: '#C99F68',
    layout: 'cap',
    isRtl: productLabel.isRtl,
  });

  useFrame((_, delta) => {
    if (bulletMatRef.current) {
      const step = Math.min(1, delta * 6);
      bulletMatRef.current.color.lerp(targetColor, step);
      bulletMatRef.current.sheenColor.lerp(targetColor, step);
    }
  });

  const baseGeo = useMemo(() => {
    const shape = createChamferedSquareShape(0.76, 0.14);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.92,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 4,
    });
    geo.rotateX(-Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const stepCollarGeo = useMemo(() => {
    const shape = createChamferedSquareShape(0.66, 0.11);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 3,
    });
    geo.rotateX(-Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const sleeveGeometry = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.28, 0.0),
      new THREE.Vector2(0.28, 0.52),
      new THREE.Vector2(0.25, 0.54),
    ];
    const geo = new THREE.LatheGeometry(pts, SEGMENTS);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const bulletGeometry = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, 0.48),
      new THREE.Vector2(0.24, 0.48),
      new THREE.Vector2(0.24, 0.96),
      new THREE.Vector2(0.2, 1.12),
      new THREE.Vector2(0.11, 1.24),
      new THREE.Vector2(0.0, 1.27),
    ];
    const geo = new THREE.LatheGeometry(pts, SEGMENTS);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (y > 0.82) {
        const factor = (y - 0.82) / 0.45;
        pos.setY(i, y - z * 0.56 * factor);
        pos.setZ(i, z - factor * 0.04);
      }
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }, []);

  const capGeo = useMemo(() => {
    const shape = createChamferedSquareShape(0.8, 0.15);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 1.16,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 4,
    });
    geo.rotateX(-Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      baseGeo.dispose();
      stepCollarGeo.dispose();
      sleeveGeometry.dispose();
      bulletGeometry.dispose();
      capGeo.dispose();
    };
  }, [baseGeo, stepCollarGeo, sleeveGeometry, bulletGeometry, capGeo]);

  return (
    <group position={[0, -0.08, 0]}>
      <group position={[-0.36, -0.3, 0.08]} rotation={[0.08, 0.38, -0.14]}>
        <mesh geometry={baseGeo} position={[0, -0.82, 0]} castShadow receiveShadow>
          <meshStandardMaterial color="#DFBF9A" metalness={1} roughness={0.26} envMapIntensity={1.55} />
        </mesh>
        <mesh geometry={stepCollarGeo} position={[0, 0.14, 0]} castShadow>
          <meshStandardMaterial color="#E5C8A3" metalness={1} roughness={0.2} envMapIntensity={1.6} />
        </mesh>
        <mesh geometry={sleeveGeometry} position={[0, 0.38, 0]} castShadow>
          <meshStandardMaterial color="#E6C9A2" metalness={1} roughness={0.18} envMapIntensity={1.6} />
        </mesh>
        <mesh geometry={bulletGeometry} position={[0, 0.38, 0]} castShadow>
          <meshPhysicalMaterial
            ref={bulletMatRef}
            color={shadeHex}
            roughness={0.5}
            metalness={0.02}
            sheen={0.95}
            sheenRoughness={0.45}
            clearcoat={0.15}
            envMapIntensity={1.1}
          />
        </mesh>
      </group>

      {/* Capot prune gravé or sur la face avant et arrière */}
      <group position={[0.66, -0.45, -0.22]} rotation={[0.14, -0.22, 0.24]}>
        <mesh geometry={capGeo} position={[0, -0.58, 0]} castShadow receiveShadow>
          <meshPhysicalMaterial
            color="#351421"
            roughness={0.26}
            metalness={0.48}
            clearcoat={0.75}
            clearcoatRoughness={0.18}
            envMapIntensity={1.45}
          />
        </mesh>
        {capLabelTex && (
          <>
            <mesh position={[0, 0.0, 0.431]} renderOrder={5}>
              <planeGeometry args={[0.46, 0.62]} />
              <meshStandardMaterial
                map={capLabelTex}
                transparent
                metalness={0.75}
                roughness={0.25}
                depthWrite={false}
                polygonOffset
                polygonOffsetFactor={-4}
              />
            </mesh>
            <mesh position={[0, 0.0, -0.431]} rotation={[0, Math.PI, 0]} renderOrder={5}>
              <planeGeometry args={[0.46, 0.62]} />
              <meshStandardMaterial
                map={capLabelTex}
                transparent
                metalness={0.75}
                roughness={0.25}
                depthWrite={false}
                polygonOffset
                polygonOffsetFactor={-4}
              />
            </mesh>
          </>
        )}
      </group>
    </group>
  );
}

/**
 * 3. POT DE CRÈME CYLINDRIQUE VERRE DÉPOLI GRAVÉ & COUVERCLE LAITON AFFLEURANT
 */
export function CreamJarModel({ shadeHex = '#E8C4C0', lowQuality = false, productLabel = {} }) {
  const creamMatRef = useRef(null);
  const targetColor = useMemo(() => new THREE.Color(shadeHex), [shadeHex]);

  const { ink, accent } = useMemo(() => getContrastPalette(shadeHex), [shadeHex]);

  const labelTex = useProductLabelTexture({
    brand: productLabel.brand || 'ROSÉE',
    title: productLabel.title || 'Crème Soie Revitalisante',
    volume: productLabel.volume || '50 ml',
    subtitle: productLabel.shade || '',
    ink,
    accent,
    layout: 'jar',
    isRtl: productLabel.isRtl,
  });

  useFrame((_, delta) => {
    if (creamMatRef.current) {
      creamMatRef.current.color.lerp(targetColor, Math.min(1, delta * 5));
    }
  });

  const jarGeometry = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, -0.68),
      new THREE.Vector2(0.84, -0.68),
      new THREE.Vector2(0.92, -0.6),
      new THREE.Vector2(0.94, -0.48),
      new THREE.Vector2(0.94, 0.16),
      new THREE.Vector2(0.91, 0.18),
      new THREE.Vector2(0.82, 0.18),
    ];
    const geo = new THREE.LatheGeometry(pts, SEGMENTS);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const creamCoreGeometry = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, -0.54),
      new THREE.Vector2(0.81, -0.54),
      new THREE.Vector2(0.82, 0.14),
      new THREE.Vector2(0.0, 0.16),
    ];
    const geo = new THREE.LatheGeometry(pts, SEGMENTS);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const lidGeometry = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.82, 0.17),
      new THREE.Vector2(0.945, 0.17),
      new THREE.Vector2(0.945, 0.64),
      new THREE.Vector2(0.91, 0.68),
      new THREE.Vector2(0.0, 0.68),
    ];
    const geo = new THREE.LatheGeometry(pts, SEGMENTS);
    geo.computeVertexNormals();
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      jarGeometry.dispose();
      creamCoreGeometry.dispose();
      lidGeometry.dispose();
    };
  }, [jarGeometry, creamCoreGeometry, lidGeometry]);

  return (
    <group position={[0, -0.02, 0]}>
      <mesh geometry={creamCoreGeometry} renderOrder={1}>
        <meshPhysicalMaterial
          ref={creamMatRef}
          color={shadeHex}
          roughness={0.38}
          clearcoat={0.3}
          envMapIntensity={1}
        />
      </mesh>
      <mesh geometry={jarGeometry} castShadow receiveShadow renderOrder={2}>
        <GlassShell lowQuality={lowQuality} tint={shadeHex} roughness={0.26} />
      </mesh>
      <CylindricalLabel texture={labelTex} radius={0.94} height={0.54} y={-0.18} arc={Math.PI * 0.62} />
      <mesh geometry={lidGeometry} castShadow receiveShadow>
        <meshStandardMaterial color="#DBC09B" metalness={1} roughness={0.25} envMapIntensity={1.55} />
      </mesh>
    </group>
  );
}

/**
 * 4. FLACON POMPE CYLINDRIQUE VERRE DÉPOLI AVEC TYPOGRAPHIE IVOIRE & BEC HORIZONTAL
 */
export function PumpBottleModel({ shadeHex = '#A9BCA8', lowQuality = false, productLabel = {} }) {
  const liquidMatRef = useRef(null);
  const targetColor = useMemo(() => new THREE.Color(shadeHex), [shadeHex]);

  const { ink, accent } = useMemo(() => getContrastPalette(shadeHex), [shadeHex]);

  const labelTex = useProductLabelTexture({
    brand: productLabel.brand || 'SAUGE',
    title: productLabel.title || 'Nettoyant Sauge & Chou Marin',
    volume: productLabel.volume || '150 ml',
    subtitle: productLabel.shade || '',
    ink,
    accent,
    layout: 'bottle',
    isRtl: productLabel.isRtl,
  });

  useFrame((_, delta) => {
    if (liquidMatRef.current) {
      liquidMatRef.current.color.lerp(targetColor, Math.min(1, delta * 5));
    }
  });

  const bottleGeometry = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, -1.2),
      new THREE.Vector2(0.46, -1.2),
      new THREE.Vector2(0.55, -1.1),
      new THREE.Vector2(0.57, -0.96),
      new THREE.Vector2(0.57, 0.28),
      new THREE.Vector2(0.52, 0.44),
      new THREE.Vector2(0.38, 0.54),
      new THREE.Vector2(0.24, 0.58),
    ];
    const geo = new THREE.LatheGeometry(pts, SEGMENTS);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const liquidGeometry = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, -1.06),
      new THREE.Vector2(0.49, -1.06),
      new THREE.Vector2(0.5, 0.25),
      new THREE.Vector2(0.42, 0.37),
      new THREE.Vector2(0.0, 0.39),
    ];
    const geo = new THREE.LatheGeometry(pts, SEGMENTS);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const collarGeometry = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.22, 0.54),
      new THREE.Vector2(0.32, 0.54),
      new THREE.Vector2(0.32, 1.02),
      new THREE.Vector2(0.18, 1.03),
    ];
    const geo = new THREE.LatheGeometry(pts, SEGMENTS);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const headGeometry = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.16, 1.03),
      new THREE.Vector2(0.23, 1.03),
      new THREE.Vector2(0.23, 1.28),
      new THREE.Vector2(0.2, 1.31),
      new THREE.Vector2(0.0, 1.31),
    ];
    const geo = new THREE.LatheGeometry(pts, SEGMENTS);
    geo.computeVertexNormals();
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      bottleGeometry.dispose();
      liquidGeometry.dispose();
      collarGeometry.dispose();
      headGeometry.dispose();
    };
  }, [bottleGeometry, liquidGeometry, collarGeometry, headGeometry]);

  return (
    <group position={[0, -0.05, 0]}>
      <mesh geometry={liquidGeometry} renderOrder={1}>
        <meshPhysicalMaterial
          ref={liquidMatRef}
          color={shadeHex}
          roughness={0.25}
          clearcoat={0.5}
          envMapIntensity={1.1}
        />
      </mesh>
      <mesh geometry={bottleGeometry} castShadow receiveShadow renderOrder={2}>
        <GlassShell lowQuality={lowQuality} tint={shadeHex} roughness={0.22} />
      </mesh>
      <CylindricalLabel texture={labelTex} radius={0.57} height={0.92} y={-0.34} arc={Math.PI * 0.65} />
      <mesh geometry={collarGeometry} castShadow>
        <meshStandardMaterial color="#D9B68C" metalness={1} roughness={0.24} envMapIntensity={1.5} />
      </mesh>
      <mesh geometry={headGeometry} castShadow>
        <meshStandardMaterial color="#D9B68C" metalness={1} roughness={0.22} envMapIntensity={1.5} />
      </mesh>
      <mesh position={[-0.29, 1.24, 0]} castShadow>
        <boxGeometry args={[0.42, 0.065, 0.13]} />
        <meshStandardMaterial color="#D9B68C" metalness={1} roughness={0.22} envMapIntensity={1.5} />
      </mesh>
    </group>
  );
}

/**
 * 5. FLACON CRISTAL CARRÉ FACETTÉ ÉLIXIR & BOUCHON DORÉ GRAVÉ (IDENTIQUE À LA PHOTO AURÉLIA)
 */
export function ElixirVialModel({ shadeHex = '#D9B68C', lowQuality = false, productLabel = {} }) {
  const liquidMatRef = useRef(null);
  const targetColor = useMemo(() => new THREE.Color(shadeHex), [shadeHex]);

  // Gravure directement sur le bouchon doré (zéro plaque flottante sur les facettes du cristal)
  const capBandTex = useProductLabelTexture({
    brand: productLabel.brand || 'AURÉLIA',
    subtitle: `${productLabel.title || 'Élixir'} · ${productLabel.volume || '7 ml'}`,
    ink: '#24140E',
    accent: '#4A2B1D',
    layout: 'band',
    isRtl: productLabel.isRtl,
  });

  useFrame((_, delta) => {
    if (liquidMatRef.current) {
      liquidMatRef.current.color.lerp(targetColor, Math.min(1, delta * 5));
    }
  });

  const glassGeo = useMemo(() => {
    const shape = createChamferedSquareShape(0.92, 0.18);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 1.48,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.08,
      bevelSegments: 2,
    });
    geo.rotateX(-Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const innerElixirGeo = useMemo(() => {
    const shape = createChamferedSquareShape(0.7, 0.12);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 1.18,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    geo.rotateX(-Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const capGeometry = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, 0.56),
      new THREE.Vector2(0.47, 0.56),
      new THREE.Vector2(0.47, 1.32),
      new THREE.Vector2(0.44, 1.35),
      new THREE.Vector2(0.0, 1.35),
    ];
    const geo = new THREE.LatheGeometry(pts, SEGMENTS);
    geo.computeVertexNormals();
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      glassGeo.dispose();
      innerElixirGeo.dispose();
      capGeometry.dispose();
    };
  }, [glassGeo, innerElixirGeo, capGeometry]);

  return (
    <group position={[0, -0.05, 0]} rotation={[0.08, 0.25, -0.18]}>
      <mesh geometry={innerElixirGeo} position={[0, -0.78, 0]} renderOrder={1}>
        <meshPhysicalMaterial
          ref={liquidMatRef}
          color={shadeHex}
          roughness={0.14}
          metalness={0.48}
          clearcoat={1}
          envMapIntensity={1.55}
        />
      </mesh>
      <mesh geometry={glassGeo} position={[0, -0.94, 0]} castShadow receiveShadow renderOrder={2}>
        <GlassShell lowQuality={lowQuality} tint={shadeHex} roughness={0.05} />
      </mesh>
      <mesh geometry={capGeometry} castShadow>
        <meshStandardMaterial color="#DFBF9A" metalness={1} roughness={0.16} envMapIntensity={1.65} />
      </mesh>
      <CylindricalLabel
        texture={capBandTex}
        radius={0.47}
        height={0.34}
        y={0.94}
        arc={Math.PI * 0.68}
        metalness={0.3}
        roughness={0.4}
      />
    </group>
  );
}

/**
 * 6. PALETTE NOYER ARRONDI AVEC MARQUE GRAVÉE SUR LE COUVERCLE, 4 CLOUS & 6 FARDS
 */
export function PaletteModel({ shadeHex = '#C28489', productLabel = {} }) {
  const mainPanRef = useRef(null);
  const targetColor = useMemo(() => new THREE.Color(shadeHex), [shadeHex]);

  const lidBrandTex = useProductLabelTexture({
    brand: productLabel.brand || 'AVELINE',
    subtitle: productLabel.title || '',
    ink: '#E8CA9F',
    accent: '#D9B68C',
    layout: 'band',
    isRtl: productLabel.isRtl,
  });

  useFrame((_, delta) => {
    if (mainPanRef.current) {
      mainPanRef.current.color.lerp(targetColor, Math.min(1, delta * 5));
    }
  });

  const panShades = useMemo(
    () => buildPalettePans(shadeHex, productLabel.shades),
    [shadeHex, productLabel.shades]
  );

  const baseTrayGeo = useMemo(() => {
    const shape = createRoundedRectShape(2.1, 1.46, 0.14);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 3,
    });
    geo.rotateX(-Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const lidTrayGeo = useMemo(() => {
    const shape = createRoundedRectShape(2.1, 1.46, 0.14);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.1,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 3,
    });
    geo.rotateX(-Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const panGeo = useMemo(() => {
    const shape = createRoundedRectShape(0.48, 0.44, 0.05);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.04,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    geo.rotateX(-Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      baseTrayGeo.dispose();
      lidTrayGeo.dispose();
      panGeo.dispose();
    };
  }, [baseTrayGeo, lidTrayGeo, panGeo]);

  return (
    <group position={[0, -0.22, 0]} rotation={[0.38, -0.4, 0]}>
      <mesh geometry={baseTrayGeo} position={[0, -0.08, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#6B3A26" roughness={0.48} metalness={0.04} envMapIntensity={0.95} />
      </mesh>

      {[
        [-0.92, -0.6],
        [0.92, -0.6],
        [-0.92, 0.6],
        [0.92, 0.6],
      ].map(([x, z], idx) => (
        <mesh key={idx} position={[x, 0.105, z]}>
          <cylinderGeometry args={[0.025, 0.025, 0.015, 16]} />
          <meshStandardMaterial color="#D9B68C" metalness={1} roughness={0.2} />
        </mesh>
      ))}

      {panShades.map((hex, i) => {
        const col = i % 3;
        const row = Math.floor(i / 3);
        const x = (col - 1) * 0.58;
        const z = row === 0 ? -0.28 : 0.28;
        return (
          <mesh key={i} geometry={panGeo} position={[x, 0.08, z]} castShadow>
            <meshPhysicalMaterial
              ref={i === 0 ? mainPanRef : undefined}
              color={hex}
              roughness={i >= 3 ? 0.3 : 0.62}
              metalness={i >= 3 ? 0.24 : 0.04}
              sheen={0.5}
              envMapIntensity={1.1}
            />
          </mesh>
        );
      })}

      {/* Couvercle en noyer ouvert avec charnières, miroir et signature dorée intégrée en haut */}
      <group position={[0, 0.1, -0.72]} rotation={[-1.88, 0, 0]}>
        <mesh geometry={lidTrayGeo} position={[0, -0.05, 0.72]} castShadow>
          <meshStandardMaterial color="#6B3A26" roughness={0.48} metalness={0.04} />
        </mesh>
        <mesh position={[-0.65, -0.01, 0.02]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.035, 0.035, 0.16, 24]} />
          <meshStandardMaterial color="#D9B68C" metalness={1} roughness={0.2} />
        </mesh>
        <mesh position={[0.65, -0.01, 0.02]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.035, 0.035, 0.16, 24]} />
          <meshStandardMaterial color="#D9B68C" metalness={1} roughness={0.2} />
        </mesh>
        <mesh position={[0, -0.072, 0.69]}>
          <boxGeometry args={[1.74, 0.012, 1.04]} />
          <meshStandardMaterial color="#FAF4EE" metalness={0.98} roughness={0.05} envMapIntensity={1.8} />
        </mesh>
        {lidBrandTex && (
          <mesh position={[0, -0.072, 1.33]} rotation={[Math.PI / 2, 0, 0]} renderOrder={5}>
            <planeGeometry args={[1.15, 0.24]} />
            <meshStandardMaterial
              map={lidBrandTex}
              transparent
              metalness={0.75}
              roughness={0.26}
              depthWrite={false}
              polygonOffset
              polygonOffsetFactor={-4}
            />
          </mesh>
        )}
      </group>
    </group>
  );
}

/**
 * 7. MASCARA LAQUÉ PRUNE GRAVÉ OR (AVANT + DOS) & BROSSE GOUPILON DORÉE
 */
export function MascaraModel({ shadeHex = '#1C0F14', productLabel = {} }) {
  const brushMatRef = useRef(null);
  const targetColor = useMemo(() => new THREE.Color(shadeHex), [shadeHex]);

  const labelTex = useProductLabelTexture({
    brand: productLabel.brand || 'NOCTURNE',
    title: productLabel.title || 'Mascara Cils de Soie',
    volume: productLabel.volume || '9 ml',
    ink: '#E8CA9F',
    accent: '#C99F68',
    layout: 'cap',
    isRtl: productLabel.isRtl,
  });

  useFrame((_, delta) => {
    if (brushMatRef.current) {
      brushMatRef.current.color.lerp(targetColor, Math.min(1, delta * 6));
    }
  });

  const tubeGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, -1.25),
      new THREE.Vector2(0.24, -1.25),
      new THREE.Vector2(0.27, -1.16),
      new THREE.Vector2(0.27, 0.25),
      new THREE.Vector2(0.23, 0.34),
      new THREE.Vector2(0.16, 0.34),
    ];
    const geo = new THREE.LatheGeometry(pts, SEGMENTS);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const neckGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.14, 0.34),
      new THREE.Vector2(0.19, 0.34),
      new THREE.Vector2(0.19, 0.56),
      new THREE.Vector2(0.13, 0.56),
      new THREE.Vector2(0.13, 0.34),
    ];
    const geo = new THREE.LatheGeometry(pts, SEGMENTS);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const wandCapGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, 0.48),
      new THREE.Vector2(0.23, 0.48),
      new THREE.Vector2(0.25, 0.54),
      new THREE.Vector2(0.25, 1.24),
      new THREE.Vector2(0.2, 1.32),
      new THREE.Vector2(0.0, 1.32),
    ];
    const geo = new THREE.LatheGeometry(pts, SEGMENTS);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const brushGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, -0.7),
      new THREE.Vector2(0.095, -0.62),
      new THREE.Vector2(0.125, -0.35),
      new THREE.Vector2(0.1, -0.05),
      new THREE.Vector2(0.03, 0.05),
    ];
    const geo = new THREE.LatheGeometry(pts, 64);
    geo.computeVertexNormals();
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      tubeGeo.dispose();
      neckGeo.dispose();
      wandCapGeo.dispose();
      brushGeo.dispose();
    };
  }, [tubeGeo, neckGeo, wandCapGeo, brushGeo]);

  return (
    <group position={[0, -0.05, 0]}>
      <group position={[-0.38, 0, 0]} rotation={[0.04, 0.2, -0.06]}>
        <mesh geometry={tubeGeo} castShadow receiveShadow>
          <meshPhysicalMaterial color="#2A101C" roughness={0.12} clearcoat={1} envMapIntensity={1.45} />
        </mesh>
        <CylindricalLabel
          texture={labelTex}
          radius={0.27}
          height={0.86}
          y={-0.45}
          arc={Math.PI * 0.78}
          metalness={0.75}
          roughness={0.25}
        />
        <mesh position={[0, 0.34, 0]}>
          <torusGeometry args={[0.23, 0.016, 24, SEGMENTS]} />
          <meshStandardMaterial color="#D9B68C" metalness={1} roughness={0.18} />
        </mesh>
        <mesh geometry={neckGeo} castShadow>
          <meshStandardMaterial color="#D9B68C" metalness={1} roughness={0.22} envMapIntensity={1.6} />
        </mesh>
      </group>

      <group position={[0.42, 0.02, 0.1]} rotation={[-0.06, 0, 0.1]}>
        <mesh geometry={wandCapGeo} castShadow>
          <meshStandardMaterial color="#DFBF9A" metalness={1} roughness={0.22} envMapIntensity={1.6} />
        </mesh>
        <mesh position={[0, 0.15, 0]} castShadow>
          <cylinderGeometry args={[0.028, 0.028, 0.85, 24]} />
          <meshStandardMaterial color="#D9B68C" metalness={1} roughness={0.2} />
        </mesh>
        <mesh geometry={brushGeo} position={[0, -0.22, 0]} castShadow>
          <meshStandardMaterial ref={brushMatRef} color={shadeHex} roughness={0.86} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * 8. CRAYON KHÔL / LÈVRES EN BOIS ESPRESSO GRAVÉ OR (AVANT + DOS)
 */
export function PencilModel({ shadeHex = '#B3123F', productLabel = {} }) {
  const tipMatRef = useRef(null);
  const targetColor = useMemo(() => new THREE.Color(shadeHex), [shadeHex]);

  const barrelTex = useProductLabelTexture({
    brand: productLabel.brand || 'VELOURS',
    title: productLabel.title || 'Crayon Précision',
    volume: productLabel.volume || '1.2 g',
    ink: '#E8CA9F',
    accent: '#D9B68C',
    layout: 'barrel',
    isRtl: productLabel.isRtl,
  });

  useFrame((_, delta) => {
    if (tipMatRef.current) {
      tipMatRef.current.color.lerp(targetColor, Math.min(1, delta * 6));
    }
  });

  const goldCapGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, -1.42),
      new THREE.Vector2(0.135, -1.42),
      new THREE.Vector2(0.145, -1.36),
      new THREE.Vector2(0.145, -0.68),
      new THREE.Vector2(0.135, -0.68),
    ];
    const geo = new THREE.LatheGeometry(pts, SEGMENTS);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const bodyGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.142, -0.68),
      new THREE.Vector2(0.142, 0.84),
      new THREE.Vector2(0.125, 0.86),
    ];
    const geo = new THREE.LatheGeometry(pts, SEGMENTS);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const cedarConeGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.14, 0.84),
      new THREE.Vector2(0.055, 1.15),
      new THREE.Vector2(0.045, 1.15),
    ];
    const geo = new THREE.LatheGeometry(pts, SEGMENTS);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const tipGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.056, 1.14),
      new THREE.Vector2(0.038, 1.28),
      new THREE.Vector2(0.0, 1.42),
    ];
    const geo = new THREE.LatheGeometry(pts, SEGMENTS);
    geo.computeVertexNormals();
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      goldCapGeo.dispose();
      bodyGeo.dispose();
      cedarConeGeo.dispose();
      tipGeo.dispose();
    };
  }, [goldCapGeo, bodyGeo, cedarConeGeo, tipGeo]);

  return (
    <group rotation={[0.1, 0.25, -0.4]}>
      <mesh geometry={goldCapGeo} castShadow>
        <meshStandardMaterial color="#DFBF9A" metalness={1} roughness={0.22} envMapIntensity={1.6} />
      </mesh>
      <mesh geometry={bodyGeo} castShadow>
        <meshPhysicalMaterial color="#2B1C1E" roughness={0.34} clearcoat={0.4} envMapIntensity={1.1} />
      </mesh>
      <CylindricalLabel
        texture={barrelTex}
        radius={0.142}
        height={1.32}
        y={0.08}
        arc={Math.PI * 0.54}
        metalness={0.75}
        roughness={0.26}
      />
      <mesh geometry={cedarConeGeo} castShadow>
        <meshStandardMaterial color="#D8B38F" roughness={0.78} metalness={0.02} />
      </mesh>
      <mesh geometry={tipGeo} castShadow>
        <meshPhysicalMaterial ref={tipMatRef} color={shadeHex} roughness={0.42} sheen={0.6} />
      </mesh>
    </group>
  );
}

/**
 * 9. PINCEAU SCULPTEUR NOYER MASSIF GRAVÉ OR (AVANT + DOS)
 */
export function BrushModel({ shadeHex = '#6E422B', productLabel = {} }) {
  const handleMatRef = useRef(null);
  const targetColor = useMemo(() => new THREE.Color(shadeHex), [shadeHex]);

  const handleTex = useProductLabelTexture({
    brand: productLabel.brand || 'AVELINE',
    title: productLabel.title || 'Pinceau Sculpteur',
    volume: productLabel.sku || 'n°01',
    ink: '#E8CA9F',
    accent: '#D9B68C',
    layout: 'barrel',
    isRtl: productLabel.isRtl,
  });

  useFrame((_, delta) => {
    if (handleMatRef.current) {
      handleMatRef.current.color.lerp(targetColor, Math.min(1, delta * 5));
    }
  });

  const handleGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, -1.42),
      new THREE.Vector2(0.08, -1.4),
      new THREE.Vector2(0.11, -1.32),
      new THREE.Vector2(0.16, -0.5),
      new THREE.Vector2(0.2, 0.16),
      new THREE.Vector2(0.18, 0.28),
    ];
    const geo = new THREE.LatheGeometry(pts, SEGMENTS);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const ferruleGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.18, 0.26),
      new THREE.Vector2(0.21, 0.3),
      new THREE.Vector2(0.26, 0.72),
      new THREE.Vector2(0.22, 0.74),
    ];
    const geo = new THREE.LatheGeometry(pts, SEGMENTS);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const bristlesGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.23, 0.72),
      new THREE.Vector2(0.36, 0.94),
      new THREE.Vector2(0.4, 1.18),
      new THREE.Vector2(0.28, 1.4),
      new THREE.Vector2(0.0, 1.48),
    ];
    const geo = new THREE.LatheGeometry(pts, SEGMENTS);
    geo.computeVertexNormals();
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      handleGeo.dispose();
      ferruleGeo.dispose();
      bristlesGeo.dispose();
    };
  }, [handleGeo, ferruleGeo, bristlesGeo]);

  return (
    <group rotation={[0.1, 0.22, -0.32]}>
      <mesh geometry={handleGeo} castShadow>
        <meshStandardMaterial ref={handleMatRef} color={shadeHex} roughness={0.52} metalness={0.04} />
      </mesh>
      {handleTex && (
        <group position={[0, -0.52, 0]}>
          <mesh renderOrder={5}>
            <cylinderGeometry args={[0.193, 0.143, 1.1, 48, 1, true, -Math.PI * 0.26, Math.PI * 0.52]} />
            <meshStandardMaterial
              map={handleTex}
              transparent
              metalness={0.75}
              roughness={0.28}
              depthWrite={false}
              polygonOffset
              polygonOffsetFactor={-4}
            />
          </mesh>
          <mesh rotation={[0, Math.PI, 0]} renderOrder={5}>
            <cylinderGeometry args={[0.193, 0.143, 1.1, 48, 1, true, -Math.PI * 0.26, Math.PI * 0.52]} />
            <meshStandardMaterial
              map={handleTex}
              transparent
              metalness={0.75}
              roughness={0.28}
              depthWrite={false}
              polygonOffset
              polygonOffsetFactor={-4}
            />
          </mesh>
        </group>
      )}
      <mesh geometry={ferruleGeo} castShadow>
        <meshStandardMaterial color="#DFBF9A" metalness={1} roughness={0.24} envMapIntensity={1.55} />
      </mesh>
      <mesh geometry={bristlesGeo} castShadow>
        <meshPhysicalMaterial color="#34231F" roughness={0.82} sheen={0.7} sheenColor="#C49A82" />
      </mesh>
    </group>
  );
}

/**
 * 10. TUBE APOTHICAIRE EN ALUMINIUM SERTI & BOUCHON HEXAGONAL LAITON
 */
export function TubeModel({ shadeHex = '#9EB19D', productLabel = {} }) {
  const tubeMatRef = useRef(null);
  const targetColor = useMemo(() => new THREE.Color(shadeHex), [shadeHex]);
  const { ink, accent } = useMemo(() => getContrastPalette(shadeHex), [shadeHex]);

  const labelTex = useProductLabelTexture({
    brand: productLabel.brand || 'SAUGE',
    title: productLabel.title || 'Baume Réparateur',
    volume: productLabel.volume || '50 ml',
    subtitle: productLabel.shade || '',
    ink,
    accent,
    layout: 'bottle',
    isRtl: productLabel.isRtl,
  });

  useFrame((_, delta) => {
    if (tubeMatRef.current) {
      tubeMatRef.current.color.lerp(targetColor, Math.min(1, delta * 5));
    }
  });

  // Corps conique qui s'aplatit progressivement vers une base sertie plate
  const bodyGeo = useMemo(() => {
    const geo = new THREE.CylinderGeometry(0.38, 0.56, 1.98, 64, 24, false);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const t = THREE.MathUtils.clamp((y + 0.99) / 1.98, 0, 1); // 0 = base sertie, 1 = épaule ronde
      const flattenZ = THREE.MathUtils.lerp(0.11, 0.92, Math.pow(t, 0.72));
      const widenX = THREE.MathUtils.lerp(1.06, 1.0, t);
      pos.setX(i, x * widenX);
      pos.setZ(i, z * flattenZ);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }, []);

  const shoulderGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, 0.98),
      new THREE.Vector2(0.34, 0.98),
      new THREE.Vector2(0.24, 1.07),
      new THREE.Vector2(0.16, 1.09),
      new THREE.Vector2(0.16, 1.2),
    ];
    const geo = new THREE.LatheGeometry(pts, 64);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const hexCapGeo = useMemo(() => {
    const geo = new THREE.CylinderGeometry(0.26, 0.25, 0.24, 6, 1);
    geo.computeVertexNormals();
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      bodyGeo.dispose();
      shoulderGeo.dispose();
      hexCapGeo.dispose();
    };
  }, [bodyGeo, shoulderGeo, hexCapGeo]);

  return (
    <group position={[0, -0.06, 0]}>
      {/* Corps aluminium mat */}
      <mesh geometry={bodyGeo} castShadow receiveShadow>
        <meshStandardMaterial
          ref={tubeMatRef}
          color={shadeHex}
          roughness={0.58}
          metalness={0.22}
          envMapIntensity={1.05}
        />
      </mesh>

      {/* Base sertie striée */}
      <mesh position={[0, -1.03, 0]} castShadow>
        <boxGeometry args={[1.18, 0.12, 0.12]} />
        <meshStandardMaterial color={shadeHex} roughness={0.55} metalness={0.28} envMapIntensity={1.0} />
      </mesh>

      {/* Étiquette avant / dos affleurante */}
      {labelTex && (
        <>
          <mesh position={[0, 0.08, 0.34]} rotation={[-0.085, 0, 0]} renderOrder={5}>
            <planeGeometry args={[0.66, 0.88]} />
            <meshStandardMaterial
              map={labelTex}
              transparent
              roughness={0.5}
              metalness={0.05}
              depthWrite={false}
              polygonOffset
              polygonOffsetFactor={-4}
            />
          </mesh>
          <mesh position={[0, 0.08, -0.34]} rotation={[0.085, Math.PI, 0]} renderOrder={5}>
            <planeGeometry args={[0.66, 0.88]} />
            <meshStandardMaterial
              map={labelTex}
              transparent
              roughness={0.5}
              metalness={0.05}
              depthWrite={false}
              polygonOffset
              polygonOffsetFactor={-4}
            />
          </mesh>
        </>
      )}

      {/* Col aluminium brossé */}
      <mesh geometry={shoulderGeo} castShadow>
        <meshStandardMaterial color="#DCD8D2" metalness={0.85} roughness={0.28} envMapIntensity={1.35} />
      </mesh>

      {/* Bouchon hexagonal laiton brossé */}
      <mesh geometry={hexCapGeo} position={[0, 1.24, 0]} castShadow>
        <meshStandardMaterial color="#DFBF9A" metalness={1} roughness={0.24} envMapIntensity={1.6} />
      </mesh>
      <mesh position={[0, 1.11, 0]} castShadow>
        <cylinderGeometry args={[0.175, 0.175, 0.1, 48]} />
        <meshStandardMaterial color="#C9A87D" metalness={1} roughness={0.26} envMapIntensity={1.5} />
      </mesh>
    </group>
  );
}

/**
 * 11. BRUME THERMALE ÉLANCÉE EN VERRE DÉPOLI & ATOMISEUR LAITON SOUS CAPOT CRISTAL
 */
export function MistBottleModel({ shadeHex = '#EFC8C4', lowQuality = false, productLabel = {} }) {
  const liquidMatRef = useRef(null);
  const targetColor = useMemo(() => new THREE.Color(shadeHex), [shadeHex]);
  const { ink, accent } = useMemo(() => getContrastPalette(shadeHex), [shadeHex]);

  const labelTex = useProductLabelTexture({
    brand: productLabel.brand || 'ROSÉE',
    title: productLabel.title || 'Brume Thermale',
    volume: productLabel.volume || '100 ml',
    subtitle: productLabel.shade || '',
    ink,
    accent,
    layout: 'bottle',
    isRtl: productLabel.isRtl,
  });

  useFrame((_, delta) => {
    if (liquidMatRef.current) {
      liquidMatRef.current.color.lerp(targetColor, Math.min(1, delta * 5));
    }
  });

  const bottleGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, -1.28),
      new THREE.Vector2(0.42, -1.28),
      new THREE.Vector2(0.47, -1.2),
      new THREE.Vector2(0.47, 0.46),
      new THREE.Vector2(0.43, 0.56),
      new THREE.Vector2(0.24, 0.62),
    ];
    const geo = new THREE.LatheGeometry(pts, SEGMENTS);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const liquidGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, -1.16),
      new THREE.Vector2(0.4, -1.16),
      new THREE.Vector2(0.4, 0.42),
      new THREE.Vector2(0.0, 0.43),
    ];
    const geo = new THREE.LatheGeometry(pts, SEGMENTS);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const dipTubeGeo = useMemo(() => new THREE.CylinderGeometry(0.018, 0.018, 1.8, 24), []);
  const overcapGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.27, 0.88),
      new THREE.Vector2(0.27, 1.46),
      new THREE.Vector2(0.23, 1.5),
      new THREE.Vector2(0.0, 1.5),
    ];
    const geo = new THREE.LatheGeometry(pts, SEGMENTS);
    geo.computeVertexNormals();
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      bottleGeo.dispose();
      liquidGeo.dispose();
      dipTubeGeo.dispose();
      overcapGeo.dispose();
    };
  }, [bottleGeo, liquidGeo, dipTubeGeo, overcapGeo]);

  return (
    <group position={[0, -0.08, 0]}>
      <mesh geometry={liquidGeo} renderOrder={1}>
        <meshPhysicalMaterial
          ref={liquidMatRef}
          color={shadeHex}
          roughness={0.18}
          clearcoat={0.75}
          envMapIntensity={1.2}
        />
      </mesh>
      <mesh geometry={dipTubeGeo} position={[0.02, -0.22, 0]} rotation={[0, 0, -0.05]} renderOrder={2}>
        <meshPhysicalMaterial color="#FFFFFF" transparent opacity={0.55} roughness={0.12} ior={1.48} />
      </mesh>
      <mesh geometry={bottleGeo} castShadow receiveShadow renderOrder={3}>
        <GlassShell lowQuality={lowQuality} tint={shadeHex} roughness={0.22} />
      </mesh>
      <CylindricalLabel texture={labelTex} radius={0.47} height={1.0} y={-0.36} arc={Math.PI * 0.68} />

      {/* Collier & buse d'atomiseur laiton */}
      <mesh position={[0, 0.74, 0]} castShadow>
        <cylinderGeometry args={[0.28, 0.28, 0.34, 64]} />
        <meshStandardMaterial color="#DFBF9A" metalness={1} roughness={0.22} envMapIntensity={1.6} />
      </mesh>
      <mesh position={[0, 1.12, 0]} castShadow>
        <cylinderGeometry args={[0.17, 0.17, 0.44, 48]} />
        <meshStandardMaterial color="#E5C8A3" metalness={1} roughness={0.2} envMapIntensity={1.65} />
      </mesh>
      {/* Micro-buse pulvérisation frontale */}
      <mesh position={[0, 1.21, 0.17]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.045, 0.045, 0.025, 24]} />
        <meshStandardMaterial color="#2B1C1E" roughness={0.4} metalness={0.3} />
      </mesh>

      {/* Capot cristal protecteur */}
      <mesh geometry={overcapGeo} castShadow renderOrder={4}>
        <GlassShell lowQuality={lowQuality} tint="#FFFFFF" roughness={0.08} />
      </mesh>
    </group>
  );
}

/**
 * 12. PIERRE GUA SHA EN QUARTZ ROSE SCULPTÉE AVEC FEUILLE D'OR GRAVÉE
 */
export function GuaShaModel({ shadeHex = '#EFC7C8', lowQuality = false }) {
  const stoneMatRef = useRef(null);
  const targetColor = useMemo(() => new THREE.Color(shadeHex), [shadeHex]);

  useFrame((_, delta) => {
    if (stoneMatRef.current) {
      stoneMatRef.current.color.lerp(targetColor, Math.min(1, delta * 5));
    }
  });

  const stoneGeo = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(0.0, -1.16);
    shape.bezierCurveTo(0.54, -1.18, 0.96, -0.45, 0.98, 0.25);
    shape.bezierCurveTo(1.0, 0.78, 0.62, 1.14, 0.28, 1.0);
    shape.bezierCurveTo(0.12, 0.94, 0.05, 0.64, -0.02, 0.62);
    shape.bezierCurveTo(-0.12, 0.6, -0.22, 1.02, -0.5, 1.12);
    shape.bezierCurveTo(-0.88, 1.24, -1.04, 0.72, -0.84, 0.16);
    shape.bezierCurveTo(-0.62, -0.42, -0.44, -1.14, 0.0, -1.16);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.075,
      bevelSize: 0.065,
      bevelSegments: 10,
      curveSegments: 64,
    });
    geo.translate(0, 0, -0.07);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const coreGeo = useMemo(() => {
    const geo = stoneGeo.clone();
    geo.scale(0.84, 0.84, 0.52);
    return geo;
  }, [stoneGeo]);

  useEffect(() => {
    return () => {
      stoneGeo.dispose();
      coreGeo.dispose();
    };
  }, [stoneGeo, coreGeo]);

  return (
    <group position={[0, 0.02, 0]} rotation={[0.08, 0.24, -0.06]}>
      {/* Veines internes minérales */}
      <mesh geometry={coreGeo} renderOrder={1}>
        <meshPhysicalMaterial
          ref={stoneMatRef}
          color={shadeHex}
          roughness={0.35}
          metalness={0.04}
          sheen={0.55}
          sheenColor="#FFF4F4"
          envMapIntensity={1.15}
        />
      </mesh>

      {/* Enveloppe quartz poli translucide */}
      <mesh geometry={stoneGeo} castShadow receiveShadow renderOrder={2}>
        <GlassShell lowQuality={lowQuality} tint={shadeHex} roughness={0.14} />
      </mesh>

      {/* Petite incrustation feuille d'or gravée sur la pointe inférieure */}
      <mesh position={[-0.04, -0.68, 0.146]} rotation={[0, 0, 0.2]}>
        <circleGeometry args={[0.075, 24]} />
        <meshStandardMaterial color="#DFBF9A" metalness={1} roughness={0.22} envMapIntensity={1.6} />
      </mesh>
      <mesh position={[-0.04, -0.68, -0.146]} rotation={[0, Math.PI, -0.2]}>
        <circleGeometry args={[0.075, 24]} />
        <meshStandardMaterial color="#DFBF9A" metalness={1} roughness={0.22} envMapIntensity={1.6} />
      </mesh>
    </group>
  );
}

/**
 * 13. FLACON EAU DE PARFUM ARCHITECTURAL EN CRISTAL & BOUCHON PRUNE FACETTÉ
 */
export function PerfumeBottleModel({ shadeHex = '#D78A6A', lowQuality = false, productLabel = {} }) {
  const liquidMatRef = useRef(null);
  const targetColor = useMemo(() => new THREE.Color(shadeHex), [shadeHex]);

  const labelTex = useProductLabelTexture({
    brand: productLabel.brand || 'NOCTURNE',
    title: productLabel.title || 'Eau de Parfum',
    volume: productLabel.volume || '50 ml',
    ink: '#F1D4A6',
    accent: '#C99F68',
    layout: 'cap',
    isRtl: productLabel.isRtl,
  });

  useFrame((_, delta) => {
    if (liquidMatRef.current) {
      liquidMatRef.current.color.lerp(targetColor, Math.min(1, delta * 5));
    }
  });

  const glassGeo = useMemo(() => {
    const shape = createRoundedRectShape(1.42, 0.72, 0.08);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 1.72,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.06,
      bevelSegments: 4,
    });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, -1.2, 0);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const juiceGeo = useMemo(() => {
    const shape = createRoundedRectShape(1.16, 0.5, 0.05);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 1.44,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 2,
    });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, -1.04, 0);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const capGeo = useMemo(() => {
    const geo = new THREE.CylinderGeometry(0.49, 0.49, 0.42, 8);
    geo.computeVertexNormals();
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      glassGeo.dispose();
      juiceGeo.dispose();
      capGeo.dispose();
    };
  }, [glassGeo, juiceGeo, capGeo]);

  return (
    <group position={[0, -0.05, 0]}>
      {/* Jus ambré-rosé */}
      <mesh geometry={juiceGeo} renderOrder={1}>
        <meshPhysicalMaterial
          ref={liquidMatRef}
          color={shadeHex}
          roughness={0.12}
          metalness={0.18}
          clearcoat={1}
          envMapIntensity={1.45}
        />
      </mesh>

      {/* Flacon lourd en cristal taillé */}
      <mesh geometry={glassGeo} castShadow receiveShadow renderOrder={2}>
        <GlassShell lowQuality={lowQuality} tint={shadeHex} roughness={0.05} />
      </mesh>

      {/* Gravure dorée sur la face avant et arrière */}
      {labelTex && (
        <>
          <mesh position={[0, -0.52, 0.425]} renderOrder={5}>
            <planeGeometry args={[0.92, 0.68]} />
            <meshStandardMaterial
              map={labelTex}
              transparent
              metalness={0.78}
              roughness={0.24}
              depthWrite={false}
              polygonOffset
              polygonOffsetFactor={-4}
            />
          </mesh>
          <mesh position={[0, -0.52, -0.425]} rotation={[0, Math.PI, 0]} renderOrder={5}>
            <planeGeometry args={[0.92, 0.68]} />
            <meshStandardMaterial
              map={labelTex}
              transparent
              metalness={0.78}
              roughness={0.24}
              depthWrite={false}
              polygonOffset
              polygonOffsetFactor={-4}
            />
          </mesh>
        </>
      )}

      {/* Col atomiseur laiton brossé */}
      <mesh position={[0, 0.78, 0]} castShadow>
        <cylinderGeometry args={[0.25, 0.27, 0.42, 64]} />
        <meshStandardMaterial color="#DFBF9A" metalness={1} roughness={0.24} envMapIntensity={1.65} />
      </mesh>

      {/* Bouchon octogonal prune profond */}
      <mesh geometry={capGeo} position={[0, 1.18, 0]} rotation={[0, Math.PI / 8, 0]} castShadow>
        <meshPhysicalMaterial
          color="#351421"
          roughness={0.22}
          metalness={0.52}
          clearcoat={0.85}
          clearcoatRoughness={0.14}
          envMapIntensity={1.5}
        />
      </mesh>
    </group>
  );
}

/**
 * 14. POUDRIER ROND JOAILLERIE PRUNE & LAITON OUVERT AVEC MIROIR
 */
export function CompactModel({ shadeHex = '#DEC2AE', productLabel = {} }) {
  const powderMatRef = useRef(null);
  const targetColor = useMemo(() => new THREE.Color(shadeHex), [shadeHex]);

  const lidTex = useProductLabelTexture({
    brand: productLabel.brand || 'AVELINE',
    subtitle: productLabel.title || '',
    ink: '#E8CA9F',
    accent: '#C99F68',
    layout: 'band',
    isRtl: productLabel.isRtl,
  });

  useFrame((_, delta) => {
    if (powderMatRef.current) {
      powderMatRef.current.color.lerp(targetColor, Math.min(1, delta * 5));
    }
  });

  const baseShellGeo = useMemo(() => new THREE.CylinderGeometry(1.02, 0.96, 0.24, 96), []);
  const rimGeo = useMemo(() => new THREE.TorusGeometry(0.86, 0.095, 28, 96), []);
  const powderGeo = useMemo(() => new THREE.CylinderGeometry(0.76, 0.76, 0.14, 96), []);

  useEffect(() => {
    return () => {
      baseShellGeo.dispose();
      rimGeo.dispose();
      powderGeo.dispose();
    };
  }, [baseShellGeo, rimGeo, powderGeo]);

  return (
    <group position={[0, -0.32, 0]} rotation={[0.42, -0.38, 0]}>
      {/* Base laquée prune */}
      <mesh geometry={baseShellGeo} castShadow receiveShadow>
        <meshPhysicalMaterial
          color="#3A1525"
          roughness={0.18}
          metalness={0.45}
          clearcoat={0.9}
          envMapIntensity={1.45}
        />
      </mesh>

      {/* Anneau intérieur laiton brossé */}
      <mesh geometry={rimGeo} position={[0, 0.11, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <meshStandardMaterial color="#DFBF9A" metalness={1} roughness={0.22} envMapIntensity={1.6} />
      </mesh>

      {/* Galet de poudre pressée teinté en direct */}
      <mesh geometry={powderGeo} position={[0, 0.09, 0]} receiveShadow>
        <meshPhysicalMaterial
          ref={powderMatRef}
          color={shadeHex}
          roughness={0.78}
          metalness={0.08}
          sheen={0.65}
          sheenColor="#FFF4EC"
          envMapIntensity={0.9}
        />
      </mesh>

      {/* Anneaux pressés concentriques */}
      {[0.24, 0.44, 0.62].map((r, i) => (
        <mesh key={i} position={[0, 0.163, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[r, 0.008, 12, 64]} />
          <meshStandardMaterial color="#C8AC8A" metalness={0.2} roughness={0.65} />
        </mesh>
      ))}

      {/* Charnière dorée arrière */}
      <mesh position={[0, 0.14, -0.99]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.055, 0.055, 0.36, 24]} />
        <meshStandardMaterial color="#DFBF9A" metalness={1} roughness={0.2} />
      </mesh>

      {/* Couvercle ouvert avec miroir rond */}
      <group position={[0, 0.14, -0.99]} rotation={[-1.82, 0, 0]}>
        <mesh position={[0, -0.08, 0.99]} castShadow receiveShadow>
          <cylinderGeometry args={[1.02, 0.98, 0.16, 96]} />
          <meshPhysicalMaterial
            color="#3A1525"
            roughness={0.18}
            metalness={0.45}
            clearcoat={0.9}
            envMapIntensity={1.45}
          />
        </mesh>
        {/* Anneau doré entourant le miroir */}
        <mesh position={[0, -0.155, 0.99]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.84, 0.055, 24, 96]} />
          <meshStandardMaterial color="#DFBF9A" metalness={1} roughness={0.2} envMapIntensity={1.65} />
        </mesh>
        {/* Miroir */}
        <mesh position={[0, -0.165, 0.99]} rotation={[Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.8, 96]} />
          <meshStandardMaterial color="#FAF3EC" metalness={0.99} roughness={0.04} envMapIntensity={1.9} />
        </mesh>
        {/* Gravure marque sur la face externe du couvercle */}
        {lidTex && (
          <mesh position={[0, 0.005, 0.99]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={5}>
            <planeGeometry args={[1.1, 0.28]} />
            <meshStandardMaterial
              map={lidTex}
              transparent
              metalness={0.78}
              roughness={0.24}
              depthWrite={false}
              polygonOffset
              polygonOffsetFactor={-4}
            />
          </mesh>
        )}
      </group>
    </group>
  );
}

/**
 * 15. VERNIS À ONGLES LAQUE COUTURE EN FLACON CARRÉ CRISTAL & CAPOT PRUNE
 */
export function NailPolishModel({ shadeHex = '#8C142B', lowQuality = false, productLabel = {} }) {
  const lacquerMatRef = useRef(null);
  const targetColor = useMemo(() => new THREE.Color(shadeHex), [shadeHex]);

  const capTex = useProductLabelTexture({
    brand: productLabel.brand || 'VELOURS',
    title: productLabel.title || 'Vernis Couture',
    volume: productLabel.volume || '12 ml',
    ink: '#E8CA9F',
    accent: '#C99F68',
    layout: 'barrel',
    isRtl: productLabel.isRtl,
  });

  useFrame((_, delta) => {
    if (lacquerMatRef.current) {
      lacquerMatRef.current.color.lerp(targetColor, Math.min(1, delta * 5));
    }
  });

  const glassGeo = useMemo(() => {
    const shape = createRoundedRectShape(0.96, 0.88, 0.14);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.98,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.06,
      bevelSegments: 4,
    });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, -1.16, 0);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const lacquerGeo = useMemo(() => {
    const shape = createRoundedRectShape(0.76, 0.68, 0.09);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.72,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 3,
    });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, -0.96, 0);
    geo.computeVertexNormals();
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      glassGeo.dispose();
      lacquerGeo.dispose();
    };
  }, [glassGeo, lacquerGeo]);

  return (
    <group position={[0, -0.06, 0]}>
      {/* Laque brillante intense */}
      <mesh geometry={lacquerGeo} renderOrder={1}>
        <meshPhysicalMaterial
          ref={lacquerMatRef}
          color={shadeHex}
          roughness={0.08}
          metalness={0.08}
          clearcoat={1}
          clearcoatRoughness={0.04}
          envMapIntensity={1.55}
        />
      </mesh>

      {/* Flacon verre cristal lourd */}
      <mesh geometry={glassGeo} castShadow receiveShadow renderOrder={2}>
        <GlassShell lowQuality={lowQuality} tint={shadeHex} roughness={0.05} />
      </mesh>

      {/* Collier laiton brossé */}
      <mesh position={[0, 0.14, 0]} castShadow>
        <cylinderGeometry args={[0.25, 0.25, 0.44, 64]} />
        <meshStandardMaterial color="#DFBF9A" metalness={1} roughness={0.22} envMapIntensity={1.65} />
      </mesh>

      {/* Capot haut laqué prune */}
      <mesh position={[0, 0.86, 0]} castShadow>
        <cylinderGeometry args={[0.245, 0.25, 1.06, 64]} />
        <meshPhysicalMaterial
          color="#2D111E"
          roughness={0.14}
          metalness={0.35}
          clearcoat={0.95}
          clearcoatRoughness={0.08}
          envMapIntensity={1.5}
        />
      </mesh>

      {/* Gravure verticale dorée sur le capot (avant & dos) */}
      <CylindricalLabel
        texture={capTex}
        radius={0.249}
        height={0.86}
        y={0.86}
        arc={Math.PI * 0.52}
        metalness={0.78}
        roughness={0.22}
      />
    </group>
  );
}
