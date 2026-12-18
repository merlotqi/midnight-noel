import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { createSkyAndAuroraSystem } from '../scene/aurora';
import { createWinterEnvironment } from '../scene/environment';
import { createLanternsAndOrnamentsSystem } from '../scene/lanterns';
import { createParticleTreeSystem } from '../scene/particleTree';
import { createSnowAndEffectsSystem } from '../scene/snowAndEffects';
import {
  createFrozenIceTextures,
  createRadialGlowTexture,
  createSnowflakeAtlasTexture,
  createStarFlareTexture,
} from '../scene/textures';
import {
  CAMERA_PRESETS,
  CameraMode,
  getOptimalParticleBudget,
  ThemeId,
  TreeMode,
} from '../utils/treeMath';
import { WishLanternData } from '../utils/wishes';

export interface ChristmasSceneCanvasProps {
  themeId: ThemeId;
  treeMode: TreeMode;
  cameraMode: CameraMode;
  fov: number;
  snowDensity: number;
  wind: number;
  auroraIntensity: number;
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
  cameraMode,
  fov,
  snowDensity,
  wind,
  auroraIntensity,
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

  const stateRef = useRef({
    themeId,
    treeMode,
    cameraMode,
    fov,
    snowDensity,
    wind,
    auroraIntensity,
    selectedWishId,
  });
  stateRef.current.themeId = themeId;
  stateRef.current.treeMode = treeMode;
  stateRef.current.cameraMode = cameraMode;
  stateRef.current.fov = fov;
  stateRef.current.snowDensity = snowDensity;
  stateRef.current.wind = wind;
  stateRef.current.auroraIntensity = auroraIntensity;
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
  const cameraModeApplyRef = useRef<((mode: CameraMode) => void) | null>(null);
  const fovApplyRef = useRef<((nextFov: number) => void) | null>(null);

  useEffect(() => {
    lanternSyncRef.current?.(wishes);
  }, [wishes]);

  useEffect(() => {
    lanternSelectRef.current?.(selectedWishId);
  }, [selectedWishId]);

  useEffect(() => {
    cameraModeApplyRef.current?.(cameraMode);
  }, [cameraMode]);

  useEffect(() => {
    fovApplyRef.current?.(fov);
  }, [fov]);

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
    renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = false;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('data-testid', 'christmas-webgl-canvas');
    container.appendChild(renderer.domElement);

    // Deep crisp alpine midnight atmosphere (zero cyan light-pollution fog wash)
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#030816');
    scene.fog = new THREE.FogExp2(0x091529, 0.0155);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.16;
    pmremGenerator.dispose();

    // Camera with full preview freedom (wide zoom, full pan, smooth mode presets, Free Cam flight)
    const isNarrow = width < 640;
    const initialFov = isNarrow ? Math.min(72, stateRef.current.fov + 8) : stateRef.current.fov;
    const camera = new THREE.PerspectiveCamera(initialFov, width / height, 0.1, 200);
    const orbitPreset = CAMERA_PRESETS.orbit;
    camera.position.set(
      orbitPreset.position[0],
      isNarrow ? 4.8 : orbitPreset.position[1],
      isNarrow ? 21.5 : orbitPreset.position[2]
    );

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(
      orbitPreset.target[0],
      isNarrow ? 3.7 : orbitPreset.target[1],
      orbitPreset.target[2]
    );
    controls.enablePan = true;
    controls.screenSpacePanning = true;
    controls.panSpeed = 0.85;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.055;
    controls.rotateSpeed = 0.78;
    controls.zoomSpeed = 0.95;
    controls.minDistance = 3.5;
    controls.maxDistance = 44.0;
    controls.minPolarAngle = 0.08;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.update();

    // Calibrated Post-Processing Bloom (high threshold = zero light-pollution wash on dark sky/woods)
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      composer.setPixelRatio(pixelRatio);
      composer.setSize(width, height);
      composer.addPass(new RenderPass(scene, camera));

      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.65, // calibrated crisp strength
        0.52, // tight radius
        0.62 // high threshold — blooms only star, ribbon core, sparkles, gifts, lanterns
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    }

    // Natural crisp alpine moonlight 3-point rig so snow-laden pine boughs read richly
    const hemiLight = new THREE.HemisphereLight('#9ec5f0', '#071224', 0.62);
    scene.add(hemiLight);

    const moonKeyLight = new THREE.DirectionalLight('#d8e9ff', 1.15);
    moonKeyLight.position.set(-14, 24, 16);
    scene.add(moonKeyLight);

    const coolBackRim = new THREE.DirectionalLight('#6da8e0', 0.45);
    coolBackRim.position.set(16, 12, -18);
    scene.add(coolBackRim);

    // 100% Procedural Canvas Textures
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const glowTexture = createRadialGlowTexture(128, 2.8);
    const snowAtlasTexture = createSnowflakeAtlasTexture(128);
    const starFlareTexture = createStarFlareTexture(512);
    const iceTextures = createFrozenIceTextures(maxAnisotropy);

    const { treeCount, snowCount } = getOptimalParticleBudget(width, pixelRatio);

    // Subsystems
    const skyAurora = createSkyAndAuroraSystem(pixelRatio);
    const environment = createWinterEnvironment(iceTextures, glowTexture, maxAnisotropy);
    const particleTree = createParticleTreeSystem(
      glowTexture,
      starFlareTexture,
      pixelRatio,
      treeCount,
      skipIntro
    );
    const snowEffects = createSnowAndEffectsSystem(
      glowTexture,
      snowAtlasTexture,
      pixelRatio,
      snowCount
    );
    const lanternsSystem = createLanternsAndOrnamentsSystem(glowTexture, isSoftwareGl, pixelRatio);

    scene.add(skyAurora.group);
    scene.add(environment.group);
    scene.add(particleTree.group);
    scene.add(snowEffects.group);
    scene.add(lanternsSystem.group);

    lanternsSystem.syncWishes(wishes);
    lanternsSystem.setSelectedWishId(stateRef.current.selectedWishId);
    lanternSyncRef.current = (next) => lanternsSystem.syncWishes(next);
    lanternSelectRef.current = (id) => lanternsSystem.setSelectedWishId(id);

    // Camera transition state (smooth damped preset glides, cancelled immediately on user drag)
    const transitionPos = new THREE.Vector3();
    const transitionTarget = new THREE.Vector3();
    let isTransitioning = false;
    let cinematicAngle = 0.2;

    const applyCameraMode = (mode: CameraMode) => {
      const preset = CAMERA_PRESETS[mode];
      const narrowNow = (container.clientWidth || window.innerWidth) < 640;
      const distBoost = narrowNow && mode !== 'top-down' ? 1.32 : 1.0;

      if (mode === 'cinematic') {
        cinematicAngle = Math.atan2(camera.position.x, camera.position.z);
        isTransitioning = false;
        return;
      }

      transitionPos.set(
        preset.position[0] * distBoost,
        preset.position[1],
        preset.position[2] * distBoost
      );
      transitionTarget.set(preset.target[0], preset.target[1], preset.target[2]);
      isTransitioning = true;
    };

    cameraModeApplyRef.current = applyCameraMode;
    fovApplyRef.current = (nextFov: number) => {
      const narrowNow = (container.clientWidth || window.innerWidth) < 640;
      camera.fov = narrowNow ? Math.min(82, nextFov + 8) : nextFov;
      camera.updateProjectionMatrix();
    };

    const onControlsStart = () => {
      isTransitioning = false;
    };
    controls.addEventListener('start', onControlsStart);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Free Cam keyboard navigation state (WASD / Arrows + Q/E + Shift boost)
    const pressedKeys = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      pressedKeys.add(e.code);
      if (stateRef.current.cameraMode === 'free') {
        isTransitioning = false;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      pressedKeys.delete(e.code);
    };
    const onWindowBlur = () => {
      pressedKeys.clear();
    };

    // Pre-allocated scratch helpers (zero GC in render loop)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2(0, 0);
    const cursorPlane = new THREE.Plane();
    const cursorHit = new THREE.Vector3();
    const camDir = new THREE.Vector3();
    const camForwardFlat = new THREE.Vector3();
    const camRight = new THREE.Vector3();
    const moveDelta = new THREE.Vector3();
    const worldUp = new THREE.Vector3(0, 1, 0);
    const treeCenterTarget = new THREE.Vector3(0, 3.8, 0);

    let pointerDownX = 0;
    let pointerDownY = 0;
    let isDraggingOrbit = false;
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

      camera.getWorldDirection(camDir);
      cursorPlane.setFromNormalAndCoplanarPoint(camDir, treeCenterTarget);
      raycaster.setFromCamera(pointerNdc, camera);
      if (raycaster.ray.intersectPlane(cursorPlane, cursorHit)) {
        snowEffects.setCursorWorldPosition(cursorHit, true);
      }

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
      isDraggingOrbit = false;
    };

    const onPointerUp = (e: PointerEvent) => {
      isDraggingOrbit = false;
      const distMoved = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      if (distMoved > 6) return;

      updateNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);

      const lanternHits = raycaster.intersectObjects(lanternsSystem.getInteractableProxies(), false);
      if (lanternHits.length > 0) {
        const wishId = lanternHits[0].object.userData.wishId as string | undefined;
        if (wishId) {
          callbacksRef.current.onSelectWish(wishId);
          return;
        }
      }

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

      if (stateRef.current.selectedWishId) {
        callbacksRef.current.onSelectWish(null);
      }
    };

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      const narrow = w < 640;
      camera.fov = narrow ? Math.min(82, stateRef.current.fov + 8) : stateRef.current.fov;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer) {
        composer.setSize(w, h);
      }
      if (bloomPass) {
        bloomPass.resolution.set(w, h);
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
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);

    // Frame-rate independent render loop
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
        const {
          themeId: curTheme,
          treeMode: curMode,
          cameraMode: curCamMode,
          snowDensity: curSnow,
          wind: curWind,
          auroraIntensity: curAurora,
          selectedWishId: curWishId,
        } = stateRef.current;

        // 1. Smooth damped camera mode transitions (cancelled immediately if user drags)
        if (isTransitioning) {
          const tAlpha = 1 - Math.exp(-4.6 * delta);
          camera.position.lerp(transitionPos, tAlpha);
          controls.target.lerp(transitionTarget, tAlpha);
          if (
            camera.position.distanceToSquared(transitionPos) < 0.006 &&
            controls.target.distanceToSquared(transitionTarget) < 0.006
          ) {
            camera.position.copy(transitionPos);
            controls.target.copy(transitionTarget);
            isTransitioning = false;
          }
        } else if (curCamMode === 'cinematic' && !isDraggingOrbit) {
          // 2. Cinematic smooth sweeping crane orbit showcasing tree, lake reflection & snow forest
          cinematicAngle += delta * 0.17;
          const sweepRadius = 15.2 + Math.sin(elapsed * 0.25) * 2.4;
          const sweepY = 4.2 + Math.sin(elapsed * 0.34) * 1.45;
          const targetCamX = Math.sin(cinematicAngle) * sweepRadius;
          const targetCamZ = Math.cos(cinematicAngle) * sweepRadius;
          const cLerp = 1 - Math.exp(-2.8 * delta);
          camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetCamX, cLerp);
          camera.position.y = THREE.MathUtils.lerp(camera.position.y, sweepY, cLerp);
          camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetCamZ, cLerp);
          controls.target.lerp(treeCenterTarget, cLerp);
        } else if (curCamMode === 'free' && pressedKeys.size > 0) {
          // 3. Free Cam WASD / Arrows + Q/E smooth 3D flight across lake & pine woods
          const speed = (pressedKeys.has('ShiftLeft') || pressedKeys.has('ShiftRight') ? 13.5 : 7.5) * delta;
          camera.getWorldDirection(camDir);
          camForwardFlat.set(camDir.x, 0, camDir.z);
          if (camForwardFlat.lengthSq() > 1e-5) camForwardFlat.normalize();
          camRight.crossVectors(camForwardFlat, worldUp).normalize();

          moveDelta.set(0, 0, 0);
          if (pressedKeys.has('KeyW') || pressedKeys.has('ArrowUp')) moveDelta.add(camForwardFlat);
          if (pressedKeys.has('KeyS') || pressedKeys.has('ArrowDown')) moveDelta.sub(camForwardFlat);
          if (pressedKeys.has('KeyD') || pressedKeys.has('ArrowRight')) moveDelta.add(camRight);
          if (pressedKeys.has('KeyA') || pressedKeys.has('ArrowLeft')) moveDelta.sub(camRight);
          if (pressedKeys.has('KeyE')) moveDelta.y += 1;
          if (pressedKeys.has('KeyQ')) moveDelta.y -= 1;

          if (moveDelta.lengthSq() > 0) {
            moveDelta.normalize().multiplyScalar(speed);
            camera.position.add(moveDelta);
            controls.target.add(moveDelta);
            // Keep camera gracefully above the frozen lake ice and inside the alpine valley
            if (camera.position.y < 0.75) {
              const lift = 0.75 - camera.position.y;
              camera.position.y += lift;
              controls.target.y += lift;
            }
            const horizDist = Math.hypot(camera.position.x, camera.position.z);
            if (horizDist > 36) {
              const clampScale = 36 / horizDist;
              camera.position.x *= clampScale;
              camera.position.z *= clampScale;
            }
          }
        }

        controls.update();

        const cameraAzimuth = Math.atan2(camera.position.x, camera.position.z);
        particleTree.update(elapsed, delta, curTheme, curMode);
        const waveBoost = particleTree.getWaveBoost();

        skyAurora.update(elapsed, delta, curTheme, cameraAzimuth, curAurora);
        environment.update(elapsed, delta, curTheme, waveBoost);
        snowEffects.update(elapsed, delta, curSnow, curWind, curTheme);
        lanternsSystem.update(elapsed, delta, curTheme);

        if (bloomPass) {
          bloomPass.strength = 0.65 + waveBoost * 0.22;
        }

        if (composer && !isSoftwareGl) {
          composer.render();
        } else {
          renderer.render(scene, camera);
        }

        // Track floating Wish Tooltip via direct DOM transform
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

    frameId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);

      controls.removeEventListener('start', onControlsStart);
      domEl.removeEventListener('pointerdown', onPointerDown);
      domEl.removeEventListener('pointermove', onPointerMove);
      domEl.removeEventListener('pointerleave', onPointerLeave);
      domEl.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('webglcontextlost', onContextLost);
      domEl.removeEventListener('webglcontextrestored', onContextRestored);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);

      controls.dispose();
      composer?.dispose();
      skyAurora.dispose();
      environment.dispose();
      particleTree.dispose();
      snowEffects.dispose();
      lanternsSystem.dispose();
      glowTexture.dispose();
      snowAtlasTexture.dispose();
      starFlareTexture.dispose();
      iceTextures.bumpMap.dispose();
      iceTextures.roughnessMap.dispose();
      iceTextures.normalMap.dispose();
      envTarget.dispose();
      renderer.dispose();

      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
      lanternSyncRef.current = null;
      lanternSelectRef.current = null;
      cameraModeApplyRef.current = null;
      fovApplyRef.current = null;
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
