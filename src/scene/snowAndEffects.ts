import * as THREE from 'three';
import {
  computeSnowRepulsion,
  createSeededRandom,
  getSnowParameters,
  THEME_PALETTES,
  ThemeId,
} from '../utils/treeMath';

export interface SnowAndEffectsSystem {
  group: THREE.Group;
  setCursorWorldPosition: (pos: THREE.Vector3 | null, moved: boolean) => void;
  spawnFireworkBurst: (origin: THREE.Vector3, themeId: ThemeId) => void;
  update: (elapsed: number, delta: number, snowDensity: number, themeId: ThemeId) => void;
  dispose: () => void;
}

const SNOW_VERTEX_SHADER = /* glsl */ `
  uniform float uPixelRatio;
  attribute float aSize;
  attribute float aOpacity;
  varying float vOpacity;

  void main() {
    vOpacity = aOpacity;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(aSize * uPixelRatio * (110.0 / max(1.0, -mvPos.z)), 1.5, 28.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SNOW_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uSprite;
  varying float vOpacity;

  void main() {
    vec4 tex = texture2D(uSprite, gl_PointCoord);
    float a = tex.a * vOpacity;
    if (a < 0.02) discard;
    gl_FragColor = vec4(vec3(0.91, 0.96, 1.0), a);
  }
`;

const SPARK_VERTEX_SHADER = /* glsl */ `
  uniform float uPixelRatio;
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    vAlpha = aAlpha;
    vColor = aColor;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(aSize * uPixelRatio * (125.0 / max(1.0, -mvPos.z)), 1.0, 34.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SPARK_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uSprite;
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    vec4 tex = texture2D(uSprite, gl_PointCoord);
    float a = tex.a * vAlpha;
    if (a < 0.015) discard;
    gl_FragColor = vec4(vColor * 1.35, a);
  }
`;

export function createSnowAndEffectsSystem(
  glowTexture: THREE.Texture,
  pixelRatio: number
): SnowAndEffectsSystem {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const rand = createSeededRandom(998877);

  // =========================================================================
  // 1. 3D Falling Snow with varying depth, wind drift & cursor repulsion
  // =========================================================================
  const MAX_SNOW = 1800;
  const SNOW_BOUNDS_XZ = 24;
  const SNOW_TOP_Y = 17.5;
  const SNOW_BOTTOM_Y = 0.05;

  const snowPos = new Float32Array(MAX_SNOW * 3);
  const snowVel = new Float32Array(MAX_SNOW * 3); // Extra velocity from cursor repulsion
  const snowBaseFall = new Float32Array(MAX_SNOW);
  const snowDriftPhase = new Float32Array(MAX_SNOW);
  const snowSizes = new Float32Array(MAX_SNOW);
  const snowOpacities = new Float32Array(MAX_SNOW);

  for (let i = 0; i < MAX_SNOW; i++) {
    const i3 = i * 3;
    snowPos[i3] = (rand() - 0.5) * SNOW_BOUNDS_XZ * 2;
    snowPos[i3 + 1] = SNOW_BOTTOM_Y + rand() * (SNOW_TOP_Y - SNOW_BOTTOM_Y);
    snowPos[i3 + 2] = (rand() - 0.5) * SNOW_BOUNDS_XZ * 2;

    snowBaseFall[i] = 0.55 + rand() * 0.95;
    snowDriftPhase[i] = rand() * Math.PI * 2;
    // Varying depth / bokeh sizes (some soft close flakes, many crisp distant flakes)
    const isBokehFlake = rand() < 0.18;
    snowSizes[i] = isBokehFlake ? 2.1 + rand() * 1.8 : 0.65 + rand() * 1.15;
    snowOpacities[i] = isBokehFlake ? 0.34 + rand() * 0.25 : 0.45 + rand() * 0.48;
  }

  const snowGeo = new THREE.BufferGeometry();
  const snowPosAttr = new THREE.BufferAttribute(snowPos, 3);
  snowPosAttr.setUsage(THREE.DynamicDrawUsage);
  snowGeo.setAttribute('position', snowPosAttr);
  snowGeo.setAttribute('aSize', new THREE.BufferAttribute(snowSizes, 1));
  snowGeo.setAttribute('aOpacity', new THREE.BufferAttribute(snowOpacities, 1));

  const snowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uPixelRatio: { value: pixelRatio },
      uSprite: { value: glowTexture },
    },
    vertexShader: SNOW_VERTEX_SHADER,
    fragmentShader: SNOW_FRAGMENT_SHADER,
  });

  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.frustumCulled = false;
  snowPoints.renderOrder = 5;
  group.add(snowPoints);
  disposables.push(snowGeo, snowMat);

  // =========================================================================
  // 2. Magic Wand Golden Stardust Cursor Trail (220 particle ring buffer)
  // =========================================================================
  const MAX_TRAIL = 220;
  const trailPos = new Float32Array(MAX_TRAIL * 3);
  const trailVel = new Float32Array(MAX_TRAIL * 3);
  const trailLife = new Float32Array(MAX_TRAIL);
  const trailMaxLife = new Float32Array(MAX_TRAIL);
  const trailSize = new Float32Array(MAX_TRAIL);
  const trailAlpha = new Float32Array(MAX_TRAIL);
  const trailColor = new Float32Array(MAX_TRAIL * 3);
  let trailCursor = 0;

  const trailGeo = new THREE.BufferGeometry();
  const trailPosAttr = new THREE.BufferAttribute(trailPos, 3);
  const trailAlphaAttr = new THREE.BufferAttribute(trailAlpha, 1);
  const trailSizeAttr = new THREE.BufferAttribute(trailSize, 1);
  const trailColorAttr = new THREE.BufferAttribute(trailColor, 3);
  trailPosAttr.setUsage(THREE.DynamicDrawUsage);
  trailAlphaAttr.setUsage(THREE.DynamicDrawUsage);
  trailSizeAttr.setUsage(THREE.DynamicDrawUsage);
  trailColorAttr.setUsage(THREE.DynamicDrawUsage);

  trailGeo.setAttribute('position', trailPosAttr);
  trailGeo.setAttribute('aAlpha', trailAlphaAttr);
  trailGeo.setAttribute('aSize', trailSizeAttr);
  trailGeo.setAttribute('aColor', trailColorAttr);

  const sparkMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uPixelRatio: { value: pixelRatio },
      uSprite: { value: glowTexture },
    },
    vertexShader: SPARK_VERTEX_SHADER,
    fragmentShader: SPARK_FRAGMENT_SHADER,
  });

  const trailPoints = new THREE.Points(trailGeo, sparkMat);
  trailPoints.frustumCulled = false;
  trailPoints.renderOrder = 7;
  group.add(trailPoints);
  disposables.push(trailGeo, sparkMat);

  // =========================================================================
  // 3. Festive Firework Sparks Burst Pool (420 particles)
  // =========================================================================
  const MAX_FIREWORKS = 420;
  const fwPos = new Float32Array(MAX_FIREWORKS * 3);
  const fwVel = new Float32Array(MAX_FIREWORKS * 3);
  const fwLife = new Float32Array(MAX_FIREWORKS);
  const fwMaxLife = new Float32Array(MAX_FIREWORKS);
  const fwSize = new Float32Array(MAX_FIREWORKS);
  const fwAlpha = new Float32Array(MAX_FIREWORKS);
  const fwColor = new Float32Array(MAX_FIREWORKS * 3);
  let fwCursor = 0;

  const fwGeo = new THREE.BufferGeometry();
  const fwPosAttr = new THREE.BufferAttribute(fwPos, 3);
  const fwAlphaAttr = new THREE.BufferAttribute(fwAlpha, 1);
  const fwSizeAttr = new THREE.BufferAttribute(fwSize, 1);
  const fwColorAttr = new THREE.BufferAttribute(fwColor, 3);
  fwPosAttr.setUsage(THREE.DynamicDrawUsage);
  fwAlphaAttr.setUsage(THREE.DynamicDrawUsage);
  fwSizeAttr.setUsage(THREE.DynamicDrawUsage);
  fwColorAttr.setUsage(THREE.DynamicDrawUsage);

  fwGeo.setAttribute('position', fwPosAttr);
  fwGeo.setAttribute('aAlpha', fwAlphaAttr);
  fwGeo.setAttribute('aSize', fwSizeAttr);
  fwGeo.setAttribute('aColor', fwColorAttr);

  const fwPoints = new THREE.Points(fwGeo, sparkMat);
  fwPoints.frustumCulled = false;
  fwPoints.renderOrder = 8;
  group.add(fwPoints);
  disposables.push(fwGeo);

  // Cursor state (zero-GC pre-allocated Vector3)
  const cursorWorld = new THREE.Vector3();
  let cursorActive = false;
  let currentTheme: ThemeId = 'classic-gold';

  function emitTrailParticles(origin: THREE.Vector3, count: number) {
    const palette = THEME_PALETTES[currentTheme];
    for (let k = 0; k < count; k++) {
      const idx = trailCursor;
      trailCursor = (trailCursor + 1) % MAX_TRAIL;
      const i3 = idx * 3;
      trailPos[i3] = origin.x + (Math.random() - 0.5) * 0.22;
      trailPos[i3 + 1] = origin.y + (Math.random() - 0.5) * 0.22;
      trailPos[i3 + 2] = origin.z + (Math.random() - 0.5) * 0.22;

      trailVel[i3] = (Math.random() - 0.5) * 0.75;
      trailVel[i3 + 1] = 0.2 + Math.random() * 0.65;
      trailVel[i3 + 2] = (Math.random() - 0.5) * 0.75;

      const maxL = 0.55 + Math.random() * 0.65;
      trailLife[idx] = maxL;
      trailMaxLife[idx] = maxL;
      trailSize[idx] = 0.85 + Math.random() * 1.4;
      trailAlpha[idx] = 0.95;

      const useWarm = Math.random() < 0.7;
      const col = useWarm ? palette.primary : palette.secondary;
      trailColor[i3] = col[0];
      trailColor[i3 + 1] = col[1];
      trailColor[i3 + 2] = col[2];
    }
  }

  return {
    group,
    setCursorWorldPosition(pos: THREE.Vector3 | null, moved: boolean) {
      if (!pos) {
        cursorActive = false;
        return;
      }
      cursorActive = true;
      cursorWorld.copy(pos);
      if (moved) {
        emitTrailParticles(cursorWorld, 4);
      }
    },
    spawnFireworkBurst(origin: THREE.Vector3, themeId: ThemeId) {
      const palette = THEME_PALETTES[themeId];
      const burstCount = 110;
      for (let k = 0; k < burstCount; k++) {
        const idx = fwCursor;
        fwCursor = (fwCursor + 1) % MAX_FIREWORKS;
        const i3 = idx * 3;

        // Spherical golden firework distribution
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const speed = 2.2 + Math.random() * 4.8;

        fwPos[i3] = origin.x;
        fwPos[i3 + 1] = origin.y;
        fwPos[i3 + 2] = origin.z;

        fwVel[i3] = Math.sin(phi) * Math.cos(theta) * speed;
        fwVel[i3 + 1] = Math.cos(phi) * speed + 1.3;
        fwVel[i3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;

        const maxL = 0.85 + Math.random() * 0.95;
        fwLife[idx] = maxL;
        fwMaxLife[idx] = maxL;
        fwSize[idx] = 1.25 + Math.random() * 1.9;
        fwAlpha[idx] = 1.0;

        const roll = Math.random();
        const col =
          roll < 0.55 ? palette.primary : roll < 0.82 ? palette.secondary : palette.accent;
        fwColor[i3] = col[0];
        fwColor[i3 + 1] = col[1];
        fwColor[i3 + 2] = col[2];
      }
    },
    update(elapsed: number, delta: number, snowDensity: number, themeId: ThemeId) {
      currentTheme = themeId;
      const dt = Math.min(delta, 0.05);
      const { activeCount, windStrength, fallSpeedMultiplier } = getSnowParameters(
        snowDensity,
        MAX_SNOW
      );
      snowGeo.setDrawRange(0, activeCount);

      // Update active snowflakes with horizontal wind drift and cursor repulsion physics
      const windX = Math.sin(elapsed * 0.35) * windStrength * 0.7 + windStrength * 0.45;
      const windZ = Math.cos(elapsed * 0.28) * windStrength * 0.35;
      const damping = Math.exp(-3.4 * dt);

      for (let i = 0; i < activeCount; i++) {
        const i3 = i * 3;
        let x = snowPos[i3];
        let y = snowPos[i3 + 1];
        let z = snowPos[i3 + 2];

        // Cursor repulsion field pushes snowflakes gently away
        if (cursorActive) {
          const rep = computeSnowRepulsion(
            x,
            y,
            z,
            cursorWorld.x,
            cursorWorld.y,
            cursorWorld.z,
            3.6,
            9.5 * dt
          );
          if (rep.repelled) {
            snowVel[i3] += rep.vx;
            snowVel[i3 + 1] += rep.vy;
            snowVel[i3 + 2] += rep.vz;
          }
        }

        // Decay repulsion momentum
        snowVel[i3] *= damping;
        snowVel[i3 + 1] *= damping;
        snowVel[i3 + 2] *= damping;

        const swirl = Math.sin(elapsed * 1.1 + snowDriftPhase[i]) * 0.45;
        x += (windX + swirl + snowVel[i3]) * dt;
        y += (-snowBaseFall[i] * fallSpeedMultiplier + snowVel[i3 + 1]) * dt;
        z += (windZ + Math.cos(elapsed * 0.9 + snowDriftPhase[i]) * 0.35 + snowVel[i3 + 2]) * dt;

        // Wrap vertically and horizontally seamlessly
        if (y < SNOW_BOTTOM_Y) {
          y = SNOW_TOP_Y;
          x = (Math.random() - 0.5) * SNOW_BOUNDS_XZ * 2;
          z = (Math.random() - 0.5) * SNOW_BOUNDS_XZ * 2;
          snowVel[i3] = 0;
          snowVel[i3 + 1] = 0;
          snowVel[i3 + 2] = 0;
        }
        if (x > SNOW_BOUNDS_XZ) x -= SNOW_BOUNDS_XZ * 2;
        if (x < -SNOW_BOUNDS_XZ) x += SNOW_BOUNDS_XZ * 2;
        if (z > SNOW_BOUNDS_XZ) z -= SNOW_BOUNDS_XZ * 2;
        if (z < -SNOW_BOUNDS_XZ) z += SNOW_BOUNDS_XZ * 2;

        snowPos[i3] = x;
        snowPos[i3 + 1] = y;
        snowPos[i3 + 2] = z;
      }
      snowPosAttr.needsUpdate = true;

      // Update Magic Wand Stardust Trail
      for (let i = 0; i < MAX_TRAIL; i++) {
        if (trailLife[i] <= 0) {
          trailAlpha[i] = 0;
          continue;
        }
        trailLife[i] -= dt;
        const t = Math.max(0, trailLife[i] / trailMaxLife[i]);
        const i3 = i * 3;
        trailPos[i3] += trailVel[i3] * dt;
        trailPos[i3 + 1] += trailVel[i3 + 1] * dt;
        trailPos[i3 + 2] += trailVel[i3 + 2] * dt;
        trailVel[i3] *= 0.95;
        trailVel[i3 + 1] *= 0.96;
        trailVel[i3 + 2] *= 0.95;
        trailAlpha[i] = t * t;
      }
      trailPosAttr.needsUpdate = true;
      trailAlphaAttr.needsUpdate = true;
      trailSizeAttr.needsUpdate = true;
      trailColorAttr.needsUpdate = true;

      // Update Firework Sparks
      for (let i = 0; i < MAX_FIREWORKS; i++) {
        if (fwLife[i] <= 0) {
          fwAlpha[i] = 0;
          continue;
        }
        fwLife[i] -= dt;
        const t = Math.max(0, fwLife[i] / fwMaxLife[i]);
        const i3 = i * 3;
        fwVel[i3] *= Math.exp(-1.5 * dt);
        fwVel[i3 + 1] = fwVel[i3 + 1] * Math.exp(-1.2 * dt) - 3.6 * dt; // Gravity arc
        fwVel[i3 + 2] *= Math.exp(-1.5 * dt);

        fwPos[i3] += fwVel[i3] * dt;
        fwPos[i3 + 1] = Math.max(0.08, fwPos[i3 + 1] + fwVel[i3 + 1] * dt);
        fwPos[i3 + 2] += fwVel[i3 + 2] * dt;
        fwAlpha[i] = Math.pow(t, 1.35);
      }
      fwPosAttr.needsUpdate = true;
      fwAlphaAttr.needsUpdate = true;
      fwSizeAttr.needsUpdate = true;
      fwColorAttr.needsUpdate = true;
    },
    dispose() {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
