import { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, OrbitControls, PerformanceMonitor } from '@react-three/drei';
import { StudioLights } from './StudioLights.jsx';
import { Effects } from './Effects.jsx';

/**
 * Détecte un moteur WebGL logiciel (SwiftShader / llvmpipe) afin d'adapter
 * le coût de rendu sans dégrader la lisibilité de la scène.
 */
function detectSoftwareWebGL() {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererStr = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return false;
  }
}

class SceneErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

/**
 * Pilote doucement la position et l'angle de la caméra selon le scroll (Accueil).
 */
function ScrollCameraRig({ scrollProgress = 0, enabled = true, reducedMotion = false }) {
  useFrame((state, delta) => {
    if (!enabled || reducedMotion) return;
    const targetZ = 4.4 - scrollProgress * 0.55;
    const targetY = 0.25 + scrollProgress * 0.4;
    const targetX = Math.sin(scrollProgress * Math.PI) * 0.22;
    state.camera.position.x = THREE.MathUtils.damp(state.camera.position.x, targetX, 4, delta);
    state.camera.position.z = THREE.MathUtils.damp(state.camera.position.z, targetZ, 4, delta);
    state.camera.position.y = THREE.MathUtils.damp(state.camera.position.y, targetY, 4, delta);
    state.camera.lookAt(0, 0, 0);
  });
  return null;
}

/**
 * Scène R3F haute fidélité :
 * - Monte le Canvas uniquement à l'approche de l'écran (IntersectionObserver)
 * - Met la boucle en pause hors écran (frameloop="demand") pour la performance
 * - Configure ACESFilmicToneMapping, SRGBColorSpace, PerformanceMonitor et ContactShadows
 */
export function Scene({
  universe = 'skincare',
  children,
  orbit = false,
  reducedMotion = false,
  scrollProgress = 0,
  lightweight = false,
  disableWheelZoom = false,
  fallbackVisual = null,
}) {
  const containerRef = useRef(null);
  const [hasEntered, setHasEntered] = useState(
    typeof IntersectionObserver === 'undefined'
  );
  const [inView, setInView] = useState(true);
  const [lowQuality, setLowQuality] = useState(false);
  const [autoRotate, setAutoRotate] = useState(!reducedMotion);
  const [contextLost, setContextLost] = useState(false);

  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setInView(entry.isIntersecting);
        if (entry.isIntersecting) {
          setHasEntered(true);
        }
      },
      { rootMargin: '200px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setAutoRotate(!reducedMotion);
  }, [reducedMotion]);

  const effectiveLowQuality = lowQuality || isSoftwareGl || isMobile || lightweight;
  const dpr = effectiveLowQuality ? [1, 1.25] : [1, 2];
  const enablePost = !effectiveLowQuality && !reducedMotion;

  return (
    <div ref={containerRef} className="relative w-full h-full">
      {!hasEntered ? (
        fallbackVisual
      ) : !contextLost ? (
        <SceneErrorBoundary fallback={fallbackVisual}>
          <Canvas
            frameloop={inView ? 'always' : 'demand'}
            dpr={dpr}
            shadows={!isSoftwareGl}
            camera={{ position: [0, 0.25, 4.4], fov: 36, near: 0.1, far: 40 }}
            gl={{
              antialias: !isSoftwareGl,
              powerPreference: 'high-performance',
              alpha: true,
            }}
            onCreated={({ gl }) => {
              gl.toneMapping = THREE.ACESFilmicToneMapping;
              gl.toneMappingExposure = 1.08;
              gl.outputColorSpace = THREE.SRGBColorSpace;

              const canvasEl = gl.domElement;
              canvasEl.addEventListener('webglcontextlost', (e) => {
                e.preventDefault();
                setContextLost(true);
              });
              canvasEl.addEventListener('webglcontextrestored', () => {
                setContextLost(false);
              });
            }}
          >
            <PerformanceMonitor
              onDecline={() => setLowQuality(true)}
              onIncline={() => setLowQuality(false)}
            />

            <Suspense fallback={null}>
              <StudioLights universe={universe} />

              {typeof children === 'function' ? children({ lowQuality: effectiveLowQuality }) : children}

              <ContactShadows
                key={universe}
                position={[0, -1.48, 0]}
                opacity={0.4}
                scale={6.2}
                blur={2.6}
                far={3.5}
                resolution={effectiveLowQuality ? 256 : 512}
                frames={1}
              />

              <Effects enabled={enablePost} />
            </Suspense>

            {orbit ? (
              <OrbitControls
                enablePan={false}
                enableZoom={!disableWheelZoom}
                enableDamping={!isSoftwareGl}
                dampingFactor={0.06}
                minDistance={2.8}
                maxDistance={6.2}
                minPolarAngle={Math.PI / 4.2}
                maxPolarAngle={Math.PI / 1.7}
                autoRotate={autoRotate && !reducedMotion && inView}
                autoRotateSpeed={1.1}
                onStart={() => setAutoRotate(false)}
              />
            ) : (
              <ScrollCameraRig
                scrollProgress={scrollProgress}
                enabled={!orbit}
                reducedMotion={reducedMotion}
              />
            )}
          </Canvas>
        </SceneErrorBoundary>
      ) : (
        fallbackVisual
      )}
    </div>
  );
}
