import { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Float, useGLTF } from '@react-three/drei';
import { getModel3dRecord } from '../../services/mediaStorage.js';
import {
  BrushModel,
  CompactModel,
  CreamJarModel,
  ElixirVialModel,
  GuaShaModel,
  LipstickModel,
  MascaraModel,
  MistBottleModel,
  NailPolishModel,
  PaletteModel,
  PencilModel,
  PerfumeBottleModel,
  PumpBottleModel,
  SerumBottleModel,
  TubeModel,
} from './fallbackModels.jsx';
import { ProductCutout3DModel } from './ProductCutout3DModel.jsx';

/**
 * Résout une URI de modèle 3D (URL standard ou URI locale idb-model://)
 * vers une URL consommable par Three.js useGLTF avec nettoyage mémoire automatique.
 */
function useResolvedGlbUrl(glbUrl) {
  const [resolvedUrl, setResolvedUrl] = useState(null);

  useEffect(() => {
    if (!glbUrl) {
      setResolvedUrl(null);
      return undefined;
    }

    if (!glbUrl.startsWith('idb-model://')) {
      setResolvedUrl(glbUrl);
      return undefined;
    }

    let active = true;
    let objectUrl = null;
    getModel3dRecord(glbUrl).then((record) => {
      if (!active || !record?.blob) return;
      objectUrl = URL.createObjectURL(record.blob);
      setResolvedUrl(objectUrl);
    });

    return () => {
      active = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [glbUrl]);

  return resolvedUrl;
}

/**
 * Chargeur GLB/GLTF avec support Draco & Meshopt, normalisation automatique
 * d'échelle/centrage (Box3), préservation des textures PBR existantes
 * et transition douce des matériaux de teinte.
 */
function GlbModel({ url, shadeHex }) {
  const { scene } = useGLTF(url, true, true);
  const tintMaterialsRef = useRef([]);
  const targetColor = useMemo(() => new THREE.Color(shadeHex || '#E8C4C0'), [shadeHex]);

  const normalized = useMemo(() => {
    const clone = scene.clone(true);
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxAxis = Math.max(size.x, size.y, size.z) || 1;
    const scale = 2.4 / maxAxis;
    clone.scale.setScalar(scale);
    clone.position.set(-center.x * scale, -center.y * scale, -center.z * scale);

    const tintTargets = [];
    clone.traverse((child) => {
      if (child.isMesh && child.material) {
        const mat = Array.isArray(child.material)
          ? child.material.map((m) => m.clone())
          : child.material.clone();
        child.material = mat;
        child.castShadow = true;
        child.receiveShadow = true;

        const matList = Array.isArray(mat) ? mat : [mat];
        const nameLower = child.name.toLowerCase();
        const isShadeMesh =
          nameLower.includes('shade') ||
          nameLower.includes('liquid') ||
          nameLower.includes('pigment') ||
          nameLower.includes('lipstick') ||
          nameLower.includes('tint');

        matList.forEach((m) => {
          m.envMapIntensity = 1.25;
          if (isShadeMesh && m.color) {
            tintTargets.push(m);
          }
        });
      }
    });

    tintMaterialsRef.current = tintTargets;
    return clone;
  }, [scene]);

  useFrame((_, delta) => {
    if (!tintMaterialsRef.current.length || !shadeHex) return;
    const step = Math.min(1, delta * 6);
    for (let i = 0; i < tintMaterialsRef.current.length; i++) {
      tintMaterialsRef.current[i].color.lerp(targetColor, step);
    }
  });

  return <primitive object={normalized} />;
}

/**
 * Précharge un modèle GLB distant/public avec décodeurs Draco et Meshopt.
 */
export function preloadProductGlb(url) {
  if (url && !url.startsWith('idb-model://')) {
    useGLTF.preload(url, true, true);
  }
}

class ModelErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidUpdate(prevProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

/**
 * Projette les coordonnées 3D des points d'intérêt vers les éléments DOM superposés
 * dans Viewer.jsx sans créer de racine React secondaire (compatible React 19).
 */
function HotspotTracker({ groupRef, hotspots, hotspotElsRef }) {
  const localVec = useMemo(() => new THREE.Vector3(), []);

  useFrame((state) => {
    if (!groupRef.current || !hotspots?.length || !hotspotElsRef?.current) return;
    const { width, height } = state.size;
    if (!width || !height) return;

    groupRef.current.updateWorldMatrix(true, false);

    for (let i = 0; i < hotspots.length; i++) {
      const spot = hotspots[i];
      const el = hotspotElsRef.current[spot.id];
      if (!el) continue;

      localVec.set(spot.position[0], spot.position[1], spot.position[2]);
      localVec.applyMatrix4(groupRef.current.matrixWorld);
      localVec.project(state.camera);

      const x = (localVec.x * 0.5 + 0.5) * width;
      const y = (-localVec.y * 0.5 + 0.5) * height;
      const visible = localVec.z < 1;

      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      el.style.opacity = visible ? '1' : '0';
      el.style.pointerEvents = visible ? 'auto' : 'none';
    }
  });

  return null;
}

/**
 * Orchestre le modèle 3D correspondant exactement au produit :
 * - Charge un modèle GLB/GLTF personnalisé si fourni, sinon le modèle procédural dédié
 * - Transition fluide par fondu d'échelle + rotation lors d'un changement d'univers/produit
 * - Flottement lent (Float), inertie souris et rotation pilotée par le scroll
 */
export function ProductModel({
  modelType = 'serum',
  glbUrl = null,
  cutoutData = null,
  universe = 'skincare',
  shadeHex = '#E8C4C0',
  productLabel = {},
  lowQuality = false,
  reducedMotion = false,
  scrollProgress = 0,
  followMouse = true,
  instantSwitch = false,
  hotspots = [],
  hotspotElsRef = null,
}) {
  const groupRef = useRef(null);
  const [renderedType, setRenderedType] = useState(modelType);
  const scaleRef = useRef(1);
  const spinOffsetRef = useRef(0);
  const resolvedGlbUrl = useResolvedGlbUrl(glbUrl);

  useEffect(() => {
    if (instantSwitch) {
      setRenderedType(modelType);
      scaleRef.current = 1;
      spinOffsetRef.current = 0;
      return undefined;
    }
    if (modelType === renderedType) return undefined;
    scaleRef.current = 0.05;
    spinOffsetRef.current += Math.PI * 1.1;
    const timer = setTimeout(() => {
      setRenderedType(modelType);
    }, 180);
    return () => clearTimeout(timer);
  }, [modelType, renderedType, instantSwitch]);

  useFrame((state, delta) => {
    if (!groupRef.current) return;

    const targetScale = instantSwitch || modelType === renderedType ? 1 : 0.05;
    scaleRef.current = instantSwitch
      ? 1
      : THREE.MathUtils.damp(scaleRef.current, targetScale, 8, delta);
    groupRef.current.scale.setScalar(scaleRef.current);

    if (reducedMotion) return;

    const targetRotY =
      spinOffsetRef.current +
      scrollProgress * Math.PI * 1.4 +
      (followMouse ? state.pointer.x * 0.34 : 0);
    const targetRotX = followMouse ? -state.pointer.y * 0.16 : 0;

    groupRef.current.rotation.y = THREE.MathUtils.damp(
      groupRef.current.rotation.y,
      targetRotY,
      4.5,
      delta
    );
    groupRef.current.rotation.x = THREE.MathUtils.damp(
      groupRef.current.rotation.x,
      targetRotX,
      4.5,
      delta
    );
  });

  const activeType = instantSwitch ? modelType : renderedType;

  const renderFallback = () => {
    if (cutoutData?.isCutout && cutoutData?.canvas) {
      return (
        <ProductCutout3DModel
          cutoutCanvas={cutoutData.canvas}
          universe={universe}
        />
      );
    }

    switch (activeType) {
      case 'lipstick':
        return <LipstickModel shadeHex={shadeHex} productLabel={productLabel} />;
      case 'cream':
        return <CreamJarModel shadeHex={shadeHex} lowQuality={lowQuality} productLabel={productLabel} />;
      case 'pump':
        return <PumpBottleModel shadeHex={shadeHex} lowQuality={lowQuality} productLabel={productLabel} />;
      case 'elixir':
        return <ElixirVialModel shadeHex={shadeHex} lowQuality={lowQuality} productLabel={productLabel} />;
      case 'palette':
        return <PaletteModel shadeHex={shadeHex} productLabel={productLabel} />;
      case 'mascara':
        return <MascaraModel shadeHex={shadeHex} productLabel={productLabel} />;
      case 'pencil':
        return <PencilModel shadeHex={shadeHex} productLabel={productLabel} />;
      case 'brush':
        return <BrushModel shadeHex={shadeHex} productLabel={productLabel} />;
      case 'tube':
        return <TubeModel shadeHex={shadeHex} productLabel={productLabel} />;
      case 'mist':
        return <MistBottleModel shadeHex={shadeHex} lowQuality={lowQuality} productLabel={productLabel} />;
      case 'guasha':
        return <GuaShaModel shadeHex={shadeHex} lowQuality={lowQuality} />;
      case 'perfume':
        return <PerfumeBottleModel shadeHex={shadeHex} lowQuality={lowQuality} productLabel={productLabel} />;
      case 'compact':
        return <CompactModel shadeHex={shadeHex} productLabel={productLabel} />;
      case 'nailpolish':
        return <NailPolishModel shadeHex={shadeHex} lowQuality={lowQuality} productLabel={productLabel} />;
      case 'serum':
      default:
        return <SerumBottleModel shadeHex={shadeHex} lowQuality={lowQuality} productLabel={productLabel} />;
    }
  };

  const content = (
    <group ref={groupRef}>
      {resolvedGlbUrl ? (
        <ModelErrorBoundary resetKey={resolvedGlbUrl} fallback={renderFallback()}>
          <Suspense fallback={renderFallback()}>
            <GlbModel url={resolvedGlbUrl} shadeHex={shadeHex} />
          </Suspense>
        </ModelErrorBoundary>
      ) : (
        renderFallback()
      )}

      {hotspots.length > 0 && (
        <HotspotTracker
          groupRef={groupRef}
          hotspots={hotspots}
          hotspotElsRef={hotspotElsRef}
        />
      )}
    </group>
  );

  if (reducedMotion) {
    return content;
  }

  return (
    <Float
      speed={1.4}
      rotationIntensity={0.18}
      floatIntensity={0.35}
      floatingRange={[-0.08, 0.08]}
    >
      {content}
    </Float>
  );
}
