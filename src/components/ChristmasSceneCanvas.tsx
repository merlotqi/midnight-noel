import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createSkyAndAuroraSystem } from '../scene/aurora';
import { createWinterEnvironment } from '../scene/environment';
import { createLanternsAndOrnamentsSystem } from '../scene/lanterns';
import { createParticleTreeSystem } from '../scene/particleTree';
import { createSnowAndEffectsSystem } from '../scene/snowAndEffects';
import {
  createFrozenIceTextures,
  createRadialGlowTexture,
  createStarFlareTexture,
} from '../scene/textures';
import { ThemeId, TreeMode } from '../utils/treeMath';
import { WishLanternData } from '../utils/wishes';

export interface ChristmasSceneCanvasProps {
  themeId: ThemeId;
  treeMode: TreeMode;
  snowDensity: number;
  wishes: WishLanternData[];
  selectedWishId: string | null;
  skipIntro: boolean;
  tooltipRef: React.RefObject<HTMLDivElement | null>;
  onSelectWish: (id: string | null) => void;
  onTreeBurst: () => void;
  onGpuDetected: (isSoftwareGl: boolean) => void;
  onWebglError: (message: string) => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const ChristmasSceneCanvas: React.FC<ChristmasSceneCanvasProps> = ({
  themeId,
  treeMode,
  snowDensity,
  wishes,
  selectedWishId,
  skipIntro,
  tooltipRef,
  onSelectWish,
  onTreeBurst,
  onGpuDetected,
  onWebglError,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  // Store mutable React state/callbacks in refs so WebGLRenderer mounts exactly once
  const stateRef = useRef({
    themeId,
    treeMode,
    snowDensity,
    selectedWishId,
  });
  stateRef.current.themeId = themeId;
  stateRef.current.treeMode = treeMode;
  stateRef.current.snowDensity = snowDensity;
  stateRef.current.selectedWishId = selectedWishId;

  const callbacksRef = useRef({
    onSelectWish,
    onTreeBurst,
    onGpuDetected,
    onWebglError,
  });
  callbacksRef.current = { onSelectWish, onTreeBurst, onGpuDetected, onWebglError };

  const lanternSyncRef = useRef<((next: WishLanternData[]) => void) | null>(null);
  const lanternSelectRef = useRef<((id: string | null) => void) | null>(null);

  useEffect(() => {
    lanternSyncRef.current?.(wishes);
  }, [wishes]);

  useEffect(() => {
    lanternSelectRef.current?.(selectedWishId);
  }, [selectedWishId]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    callbacksRef.current.onGpuDetected(isSoftwareGl);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      callbacksRef.current.onWebglError(
        'WebGL is unavailable in this browser context. Please enable hardware acceleration.'
      );
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const pixelRatio = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);

    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = false;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('data-testid', 'christmas-webgl-canvas');
    container.appendChild(renderer.domElement);

    // Scene, Fog & Studio Environment Reflections
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#050814');
    scene.fog = new THREE.FogExp2(0x060b18, 0.019);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.26;
    pmremGenerator.dispose();

    // Camera framed majestically on the particle tree & frozen lake reflection
    const isNarrow = width < 640;
    const camera = new THREE.PerspectiveCamera(isNarrow ? 52 : 45, width / height, 0.1, 160);
    const initialDist = isNarrow ? 21.8 : 14.8;
    camera.position.set(0, isNarrow ? 5.6 : 4.9, initialDist);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, isNarrow ? 3.8 : 4.15, 0);
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.055;
    controls.rotateSpeed = 0.72;
    controls.zoomSpeed = 0.85;
    controls.minDistance = 7.2;
    controls.maxDistance = 26.0;
    controls.minPolarAngle = 0.25;
    controls.maxPolarAngle = Math.PI * 0.485; // Keep camera gracefully above the frozen ice
    controls.update();

    // Warm/cool 3-point midnight winter lighting rig
    const hemiLight = new THREE.HemisphereLight('#7dd3fc', '#070e1d', 0.55);
    scene.add(hemiLight);

    const moonKeyLight = new THREE.DirectionalLight('#dbeafe', 0.95);
    moonKeyLight.position.set(-10, 18, 12);
    scene.add(moonKeyLight);

    const warmRimLight = new THREE.DirectionalLight('#fbbf24', 0.55);
    warmRimLight.position.set(11, 9, -12);
    scene.add(warmRimLight);

    // Procedural Textures
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const glowTexture = createRadialGlowTexture(128, 2.2);
    const starFlareTexture = createStarFlareTexture(256);
    const iceTextures = createFrozenIceTextures(maxAnisotropy);

    // Subsystems
    const skyAurora = createSkyAndAuroraSystem(pixelRatio);
    const environment = createWinterEnvironment(iceTextures, glowTexture);
    const particleTree = createParticleTreeSystem(
      glowTexture,
      starFlareTexture,
      pixelRatio,
      skipIntro
    );
    const snowEffects = createSnowAndEffectsSystem(glowTexture, pixelRatio);
    const lanternsSystem = createLanternsAndOrnamentsSystem(glowTexture, isSoftwareGl);

    scene.add(skyAurora.group);
    scene.add(environment.group);
    scene.add(particleTree.group);
    scene.add(snowEffects.group);
    scene.add(lanternsSystem.group);

    lanternsSystem.syncWishes(wishes);
    lanternsSystem.setSelectedWishId(stateRef.current.selectedWishId);
    lanternSyncRef.current = (next) => lanternsSystem.syncWishes(next);
    lanternSelectRef.current = (id) => lanternsSystem.setSelectedWishId(id);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Pre-allocated scratch helpers (zero GC in render loop)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2(0, 0);
    const cursorPlane = new THREE.Plane();
    const cursorHit = new THREE.Vector3();
    const camDir = new THREE.Vector3();
    const camRight = new THREE.Vector3();
    const camUp = new THREE.Vector3();
    const parallaxOffset = new THREE.Vector3();
    const baseTarget = new THREE.Vector3(0, 4.15, 0);
    const desiredTarget = new THREE.Vector3(0, 4.15, 0);

    let pointerDownX = 0;
    let pointerDownY = 0;
    let isDraggingOrbit = false;
    let parallaxTargetX = 0;
    let parallaxTargetY = 0;
    let parallaxSmoothX = 0;
    let parallaxSmoothY = 0;
    let lastHoverCheck = 0;
    let contextLost = false;

    const updateNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
      isDraggingOrbit = true;
    };

    const onPointerMove = (e: PointerEvent) => {
      updateNdc(e.clientX, e.clientY);
      parallaxTargetX = pointerNdc.x;
      parallaxTargetY = pointerNdc.y;

      // Project cursor onto a plane facing the camera through the tree center for stardust & snow repulsion
      camera.getWorldDirection(camDir);
      cursorPlane.setFromNormalAndCoplanarPoint(camDir, baseTarget);
      raycaster.setFromCamera(pointerNdc, camera);
      if (raycaster.ray.intersectPlane(cursorPlane, cursorHit)) {
        snowEffects.setCursorWorldPosition(cursorHit, true);
      }

      // Throttled hover cursor feedback over clickable lanterns & tree
      const now = performance.now();
      if (!isDraggingOrbit && now - lastHoverCheck > 70) {
        lastHoverCheck = now;
        const lanternProxies = lanternsSystem.getInteractableProxies();
        const hitLantern = raycaster.intersectObjects(lanternProxies, false).length > 0;
        const hitTree = !hitLantern && raycaster.intersectObject(particleTree.hitProxy, false).length > 0;
        renderer.domElement.style.cursor = hitLantern || hitTree ? 'pointer' : 'grab';
      }
    };

    const onPointerLeave = () => {
      snowEffects.setCursorWorldPosition(null, false);
      parallaxTargetX = 0;
      parallaxTargetY = 0;
      isDraggingOrbit = false;
    };

    const onPointerUp = (e: PointerEvent) => {
      isDraggingOrbit = false;
      const distMoved = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      if (distMoved > 6) return; // Was an orbit drag, not a click

      updateNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);

      // Priority 1: Check interactive floating wishing lanterns
      const lanternHits = raycaster.intersectObjects(lanternsSystem.getInteractableProxies(), false);
      if (lanternHits.length > 0) {
        const wishId = lanternHits[0].object.userData.wishId as string | undefined;
        if (wishId) {
          callbacksRef.current.onSelectWish(wishId);
          return;
        }
      }

      // Priority 2: Click anywhere on the tree to trigger light shimmer wave + firework burst
      const treeHits = raycaster.intersectObject(particleTree.hitProxy, false);
      if (treeHits.length > 0) {
        particleTree.triggerShimmerWave();
        snowEffects.spawnFireworkBurst(treeHits[0].point, stateRef.current.themeId);
        callbacksRef.current.onTreeBurst();
        if (stateRef.current.selectedWishId) {
          callbacksRef.current.onSelectWish(null);
        }
        return;
      }

      // Clicked empty night sky — dismiss wish tooltip if open
      if (stateRef.current.selectedWishId) {
        callbacksRef.current.onSelectWish(null);
      }
    };

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      const narrow = w < 640;
      camera.fov = narrow ? 52 : 45;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      // Adjust camera distance smoothly when crossing desktop <-> mobile breakpoint
      const currentDist = camera.position.distanceTo(controls.target);
      const targetDist = narrow ? 21.8 : 14.8;
      if (Math.abs(currentDist - targetDist) > 3.5) {
        const dir = camera.position.clone().sub(controls.target).normalize();
        camera.position.copy(controls.target).addScaledVector(dir, targetDist);
        controls.update();
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const onContextRestored = () => {
      contextLost = false;
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('pointerdown', onPointerDown);
    domEl.addEventListener('pointermove', onPointerMove);
    domEl.addEventListener('pointerleave', onPointerLeave);
    domEl.addEventListener('pointerup', onPointerUp);
    domEl.addEventListener('webglcontextlost', onContextLost);
    domEl.addEventListener('webglcontextrestored', onContextRestored);
    window.addEventListener('resize', onResize);

    // Frame-rate independent animation loop with software-WebGL afterDraw pacing
    let disposed = false;
    let frameId = 0;
    let lastTime = performance.now();
    let elapsed = skipIntro ? 3.5 : 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 90);
      }
    };

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const rawDelta = (now - lastTime) / 1000;
      lastTime = now;
      const delta = Math.min(Math.max(rawDelta, 0.001), 0.1);
      elapsed += delta;

      if (!contextLost) {
        const { themeId: curTheme, treeMode: curMode, snowDensity: curSnow, selectedWishId: curWishId } =
          stateRef.current;

        // Gentle mouse/touch parallax tilt on camera target (never fights user orbit)
        if (!isDraggingOrbit) {
          parallaxSmoothX = THREE.MathUtils.damp(parallaxSmoothX, parallaxTargetX, 3.0, delta);
          parallaxSmoothY = THREE.MathUtils.damp(parallaxSmoothY, parallaxTargetY, 3.0, delta);
          camRight.setFromMatrixColumn(camera.matrixWorld, 0);
          camUp.setFromMatrixColumn(camera.matrixWorld, 1);
          parallaxOffset
            .copy(camRight)
            .multiplyScalar(parallaxSmoothX * 0.55)
            .addScaledVector(camUp, parallaxSmoothY * 0.35);
          desiredTarget.copy(baseTarget).add(parallaxOffset);
          controls.target.lerp(desiredTarget, 1 - Math.exp(-4.0 * delta));
        }

        controls.update();

        skyAurora.update(elapsed, delta, curTheme);
        environment.update(elapsed, delta, curTheme);
        particleTree.update(elapsed, delta, curTheme, curMode);
        snowEffects.update(elapsed, delta, curSnow, curTheme);
        lanternsSystem.update(elapsed, delta, curTheme);

        renderer.render(scene, camera);

        // Update floating Wish Tooltip screen position directly on DOM ref (zero 60Hz setState)
        const tipEl = tooltipRef.current;
        if (tipEl && curWishId) {
          const vw = container.clientWidth || window.innerWidth;
          const vh = container.clientHeight || window.innerHeight;
          const proj = lanternsSystem.getWishScreenPosition(curWishId, camera, vw, vh);
          if (proj && proj.visible) {
            const clampedX = Math.max(165, Math.min(vw - 165, proj.x));
            const clampedY = Math.max(150, Math.min(vh - 180, proj.y - 16));
            tipEl.style.transform = `translate3d(${clampedX}px, ${clampedY}px, 0) translate(-50%, -100%)`;
          } else {
            tipEl.style.transform = `translate3d(${vw * 0.5}px, ${vh * 0.28}px, 0) translate(-50%, -50%)`;
          }
        }
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    // Start render loop
    if (isSoftwareGl) {
      frameId = window.requestAnimationFrame(tick);
    } else {
      frameId = window.requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);

      domEl.removeEventListener('pointerdown', onPointerDown);
      domEl.removeEventListener('pointermove', onPointerMove);
      domEl.removeEventListener('pointerleave', onPointerLeave);
      domEl.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('webglcontextlost', onContextLost);
      domEl.removeEventListener('webglcontextrestored', onContextRestored);
      window.removeEventListener('resize', onResize);

      controls.dispose();
      skyAurora.dispose();
      environment.dispose();
      particleTree.dispose();
      snowEffects.dispose();
      lanternsSystem.dispose();
      glowTexture.dispose();
      starFlareTexture.dispose();
      iceTextures.bumpMap.dispose();
      iceTextures.roughnessMap.dispose();
      envTarget.dispose();
      renderer.dispose();

      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
      lanternSyncRef.current = null;
      lanternSelectRef.current = null;
    };
    // Mount WebGLRenderer once per component lifecycle
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={mountRef}
      className="fixed inset-0 w-full h-full z-0"
      aria-label="Interactive 3D Christmas winter wonderland scene"
    />
  );
};
