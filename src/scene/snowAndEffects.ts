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
  update: (elapsed: number, delta: number, snowDensity: number, wind: number, themeId: ThemeId) => void;
  dispose: () => void;
}

// Custom 2-variety Snowflake Shader:
// - Variant 0 (left atlas tile): rotating 6-point crystalline snowflake
// - Variant 1 (right atlas tile): soft circular depth-of-field bokeh glow
// Plus subtle warm rim-light illumination when drifting near the Christmas tree
const SNOW_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform vec3 uTreeCenter;
  uniform vec3 uTreeGlowColor;

  attribute float aSize;
  attribute float aOpacity;
  attribute float aVariant;
  attribute float aRotation;
  attribute float aSpinSpeed;

  varying float vOpacity;
  varying float vVariant;
  varying float vAngle;
  varying vec3 vTint;

  void main() {
    vVariant = aVariant;
    vAngle = aRotation + uTime * aSpinSpeed;

    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    // Subtle warm golden rim light when snowflake passes near the Christmas tree
    float distToTree = length((worldPos.xyz - uTreeCenter) * vec3(1.0, 0.58, 1.0));
    float treeWarmth = smoothstep(6.2, 1.4, distToTree);

    vec3 iceCool = vec3(0.84, 0.92, 1.0);
    vTint = mix(iceCool, mix(uTreeGlowColor, vec3(1.0, 0.96, 0.88), 0.35), treeWarmth * 0.65);
    vOpacity = aOpacity * (1.0 + treeWarmth * 0.22);

    vec4 mvPos = viewMatrix * worldPos;
    float depth = max(1.4, -mvPos.z);
    // Softly fade ultra-close flakes so they never form distracting lens blotches
    float nearFade = smoothstep(1.6, 4.2, depth);
    vOpacity *= nearFade;

    float maxPx = aVariant > 0.5 ? 24.0 : 18.0;
    gl_PointSize = clamp(aSize * uPixelRatio * (104.0 / depth), 1.5, maxPx);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SNOW_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uSnowAtlas;
  varying float vOpacity;
  varying float vVariant;
  varying float vAngle;
  varying vec3 vTint;

  void main() {
    vec2 centered = gl_PointCoord - vec2(0.5);
    float c = cos(vAngle);
    float s = sin(vAngle);
    vec2 rotUv = vec2(centered.x * c - centered.y * s, centered.x * s + centered.y * c) + vec2(0.5);

    if (rotUv.x < 0.0 || rotUv.x > 1.0 || rotUv.y < 0.0 || rotUv.y > 1.0) discard;

    // Sample left tile [0..0.5] for crystalline 6-point flake, right tile [0.5..1.0] for DOF bokeh
    vec2 atlasUv = vec2(rotUv.x * 0.5 + (vVariant > 0.5 ? 0.5 : 0.0), rotUv.y);
    vec4 tex = texture2D(uSnowAtlas, atlasUv);
    float a = tex.a * vOpacity;
    if (a < 0.015) discard;

    gl_FragColor = vec4(vTint, a);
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
    gl_PointSize = clamp(aSize * uPixelRatio * (112.0 / max(1.0, -mvPos.z)), 1.0, 26.0);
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
  snowAtlasTexture: THREE.Texture,
  pixelRatio: number,
  maxSnowCount: number
): SnowAndEffectsSystem {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const rand = createSeededRandom(998877);

  // =========================================================================
  // 1. Realistic 3D Snowfall: 6-point crystals + crisp subtle DOF bokeh + wind
  // =========================================================================
  const MAX_SNOW = maxSnowCount;
  const SNOW_BOUNDS_XZ = 26;
  const SNOW_TOP_Y = 18.0;
  const SNOW_BOTTOM_Y = 0.06;

  const snowPos = new Float32Array(MAX_SNOW * 3);
  const snowVel = new Float32Array(MAX_SNOW * 3);
  const snowBaseFall = new Float32Array(MAX_SNOW);
  const snowDriftPhase = new Float32Array(MAX_SNOW);
  const snowDriftFreq = new Float32Array(MAX_SNOW);
  const snowSizes = new Float32Array(MAX_SNOW);
  const snowOpacities = new Float32Array(MAX_SNOW);
  const snowVariants = new Float32Array(MAX_SNOW);
  const snowRotations = new Float32Array(MAX_SNOW);
  const snowSpinSpeeds = new Float32Array(MAX_SNOW);

  for (let i = 0; i < MAX_SNOW; i++) {
    const i3 = i * 3;
    snowPos[i3] = (rand() - 0.5) * SNOW_BOUNDS_XZ * 2;
    snowPos[i3 + 1] = SNOW_BOTTOM_Y + rand() * (SNOW_TOP_Y - SNOW_BOTTOM_Y);
    snowPos[i3 + 2] = (rand() - 0.5) * SNOW_BOUNDS_XZ * 2;

    snowBaseFall[i] = 0.42 + rand() * 0.85;
    snowDriftPhase[i] = rand() * Math.PI * 2;
    snowDriftFreq[i] = 0.55 + rand() * 0.85;
    snowRotations[i] = rand() * Math.PI * 2;

    // 62% delicate crystalline 6-point flakes, 38% subtle soft bokeh dots
    const isBokeh = rand() < 0.38;
    snowVariants[i] = isBokeh ? 1.0 : 0.0;
    if (isBokeh) {
      const isCloseBokeh = rand() < 0.18;
      snowSizes[i] = isCloseBokeh ? 1.55 + rand() * 1.15 : 0.72 + rand() * 0.95;
      snowOpacities[i] = isCloseBokeh ? 0.18 + rand() * 0.14 : 0.28 + rand() * 0.28;
      snowSpinSpeeds[i] = (rand() - 0.5) * 0.3;
    } else {
      snowSizes[i] = 0.9 + rand() * 0.95;
      snowOpacities[i] = 0.46 + rand() * 0.34;
      snowSpinSpeeds[i] = (rand() - 0.5) * 1.45;
    }
  }

  const snowGeo = new THREE.BufferGeometry();
  const snowPosAttr = new THREE.BufferAttribute(snowPos, 3);
  snowPosAttr.setUsage(THREE.DynamicDrawUsage);
  snowGeo.setAttribute('position', snowPosAttr);
  snowGeo.setAttribute('aSize', new THREE.BufferAttribute(snowSizes, 1));
  snowGeo.setAttribute('aOpacity', new THREE.BufferAttribute(snowOpacities, 1));
  snowGeo.setAttribute('aVariant', new THREE.BufferAttribute(snowVariants, 1));
  snowGeo.setAttribute('aRotation', new THREE.BufferAttribute(snowRotations, 1));
  snowGeo.setAttribute('aSpinSpeed', new THREE.BufferAttribute(snowSpinSpeeds, 1));

  const initPalette = THEME_PALETTES['classic-gold'];
  const snowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uSnowAtlas: { value: snowAtlasTexture },
      uTreeCenter: { value: new THREE.Vector3(0, 4.2, 0) },
      uTreeGlowColor: { value: new THREE.Color(...initPalette.primary) },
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

  const cursorWorld = new THREE.Vector3();
  const targetGlowColor = new THREE.Color();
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
      trailSize[idx] = 0.85 + Math.random() * 1.35;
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
      const burstCount = 120;
      for (let k = 0; k < burstCount; k++) {
        const idx = fwCursor;
        fwCursor = (fwCursor + 1) % MAX_FIREWORKS;
        const i3 = idx * 3;

        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const speed = 2.2 + Math.random() * 4.9;

        fwPos[i3] = origin.x;
        fwPos[i3 + 1] = origin.y;
        fwPos[i3 + 2] = origin.z;

        fwVel[i3] = Math.sin(phi) * Math.cos(theta) * speed;
        fwVel[i3 + 1] = Math.cos(phi) * speed + 1.35;
        fwVel[i3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;

        const maxL = 0.9 + Math.random() * 0.95;
        fwLife[idx] = maxL;
        fwMaxLife[idx] = maxL;
        fwSize[idx] = 1.2 + Math.random() * 1.85;
        fwAlpha[idx] = 1.0;

        const roll = Math.random();
        const col =
          roll < 0.55 ? palette.primary : roll < 0.82 ? palette.secondary : palette.accent;
        fwColor[i3] = col[0];
        fwColor[i3 + 1] = col[1];
        fwColor[i3 + 2] = col[2];
      }
    },
    update(elapsed: number, delta: number, snowDensity: number, wind: number, themeId: ThemeId) {
      currentTheme = themeId;
      const dt = Math.min(delta, 0.05);
      const { activeCount, windStrength, fallSpeedMultiplier } = getSnowParameters(
        snowDensity,
        MAX_SNOW,
        wind
      );
      snowGeo.setDrawRange(0, activeCount);

      const palette = THEME_PALETTES[themeId];
      targetGlowColor.setRGB(palette.primary[0], palette.primary[1], palette.primary[2]);
      snowMat.uniforms.uTime.value = elapsed;
      snowMat.uniforms.uTreeGlowColor.value.lerp(targetGlowColor, 1 - Math.exp(-3.8 * dt));

      // Multi-frequency atmospheric winter wind gusts
      const gustX =
        Math.sin(elapsed * 0.32) * windStrength * 0.72 +
        Math.cos(elapsed * 0.71) * windStrength * 0.28 +
        windStrength * 0.36;
      const gustZ =
        Math.cos(elapsed * 0.27) * windStrength * 0.4 +
        Math.sin(elapsed * 0.58) * windStrength * 0.18;
      const damping = Math.exp(-3.4 * dt);

      for (let i = 0; i < activeCount; i++) {
        const i3 = i * 3;
        let x = snowPos[i3];
        let y = snowPos[i3 + 1];
        let z = snowPos[i3 + 2];

        if (cursorActive) {
          const rep = computeSnowRepulsion(
            x,
            y,
            z,
            cursorWorld.x,
            cursorWorld.y,
            cursorWorld.z,
            3.7,
            9.6 * dt
          );
          if (rep.repelled) {
            snowVel[i3] += rep.vx;
            snowVel[i3 + 1] += rep.vy;
            snowVel[i3 + 2] += rep.vz;
          }
        }

        snowVel[i3] *= damping;
        snowVel[i3 + 1] *= damping;
        snowVel[i3 + 2] *= damping;

        // Organic multi-frequency sinusoidal float so flakes weave naturally instead of dropping straight
        const p = snowDriftPhase[i];
        const f = snowDriftFreq[i];
        const flutterX = Math.sin(elapsed * f + p) * 0.48 + Math.cos(elapsed * (f * 1.9) + p * 1.6) * 0.22;
        const flutterZ = Math.cos(elapsed * (f * 0.85) + p * 1.3) * 0.42 + Math.sin(elapsed * (f * 1.7) + p) * 0.18;
        const updraft = Math.sin(elapsed * (f * 0.6) + p * 2.1) * 0.14;

        x += (gustX + flutterX + snowVel[i3]) * dt;
        y += (-snowBaseFall[i] * fallSpeedMultiplier + updraft + snowVel[i3 + 1]) * dt;
        z += (gustZ + flutterZ + snowVel[i3 + 2]) * dt;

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
        fwVel[i3 + 1] = fwVel[i3 + 1] * Math.exp(-1.2 * dt) - 3.6 * dt;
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
