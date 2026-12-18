import * as THREE from 'three';
import { createSeededRandom, THEME_PALETTES, ThemeId } from '../utils/treeMath';

export interface SkyAndAuroraSystem {
  group: THREE.Group;
  update: (elapsed: number, delta: number, themeId: ThemeId) => void;
  dispose: () => void;
}

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uZenithColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGlowTint;
  varying vec3 vWorldDir;

  void main() {
    float h = clamp(vWorldDir.y, -0.2, 1.0);
    float horizonBlend = smoothstep(-0.08, 0.24, h);
    float zenithBlend = smoothstep(0.18, 0.85, h);

    vec3 col = mix(uHorizonColor, uMidColor, horizonBlend);
    col = mix(col, uZenithColor, zenithBlend);

    // Subtle atmospheric horizon band glow
    float band = exp(-abs(h - 0.06) * 9.5) * 0.16;
    col += uGlowTint * band;

    gl_FragColor = vec4(col, 1.0);
  }
`;

const AURORA_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPhaseOffset;
  varying vec2 vUv;
  varying float vWave;

  void main() {
    vUv = uv;
    vec3 pos = position;
    float wave1 = sin(uv.x * 7.0 + uTime * 0.24 + uPhaseOffset) * 2.2;
    float wave2 = cos(uv.x * 13.0 - uTime * 0.17 + uPhaseOffset * 1.7) * 1.1;
    pos.z += (wave1 + wave2) * (0.4 + uv.y * 0.6);
    pos.y += sin(uv.x * 5.0 + uTime * 0.19 + uPhaseOffset) * 1.15;
    vWave = wave1 * 0.25 + 0.5;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const AURORA_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPhaseOffset;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uOpacity;

  varying vec2 vUv;
  varying float vWave;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.04 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    // Vertical glowing curtain streaks characteristic of real aurora borealis
    float drift = uTime * 0.08 + uPhaseOffset;
    float curtain = fbm(vec2(vUv.x * 6.5 + drift, vUv.y * 1.35 - uTime * 0.04));
    float rays = pow(0.5 + 0.5 * sin(vUv.x * 46.0 + curtain * 7.5 + uTime * 0.35), 2.2);
    float fineStreaks = noise(vec2(vUv.x * 26.0 - drift * 1.6, vUv.y * 2.5));

    // Softly fade ribbon edges horizontally and vertically (brighter lower edge, feathery top)
    float edgeX = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
    float bottomEdge = smoothstep(0.0, 0.22, vUv.y);
    float topFade = pow(1.0 - vUv.y, 1.45);
    float verticalEnvelope = bottomEdge * topFade;

    float intensity = (0.45 + 0.55 * rays) * (0.55 + 0.45 * fineStreaks) * curtain;
    float alpha = intensity * edgeX * verticalEnvelope * uOpacity;

    vec3 col = mix(uColorA, uColorB, clamp(vUv.y * 1.15 + vWave * 0.25, 0.0, 1.0));
    // Warm luminous lower fringe
    col += uColorA * 0.35 * (1.0 - vUv.y) * rays;

    gl_FragColor = vec4(col, alpha);
  }
`;

const STARFIELD_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  attribute float aSize;
  attribute float aPhase;
  varying float vTwinkle;

  void main() {
    vTwinkle = 0.55 + 0.45 * sin(uTime * 1.6 + aPhase);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uPixelRatio * (180.0 / max(1.0, -mvPos.z));
    gl_Position = projectionMatrix * mvPos;
  }
`;

const STARFIELD_FRAGMENT_SHADER = /* glsl */ `
  varying float vTwinkle;
  void main() {
    vec2 c = gl_PointCoord - vec2(0.5);
    float d = length(c) * 2.0;
    if (d > 1.0) discard;
    float alpha = pow(1.0 - d, 2.4) * vTwinkle;
    vec3 col = mix(vec3(0.75, 0.88, 1.0), vec3(1.0, 0.96, 0.86), vTwinkle);
    gl_FragColor = vec4(col, alpha * 0.85);
  }
`;

export function createSkyAndAuroraSystem(pixelRatio: number): SkyAndAuroraSystem {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Deep Midnight Sky Dome
  const skyGeo = new THREE.SphereGeometry(95, 32, 24);
  const initialPalette = THEME_PALETTES['classic-gold'];
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenithColor: { value: new THREE.Color('#03050d') },
      uMidColor: { value: new THREE.Color('#070d1f') },
      uHorizonColor: { value: new THREE.Color('#101c34') },
      uGlowTint: { value: new THREE.Color(...initialPalette.auroraA) },
    },
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyDome);
  disposables.push(skyGeo, skyMat);

  // 2. Distant Midnight Starfield
  const starCount = 950;
  const rand = createSeededRandom(77331);
  const starPositions = new Float32Array(starCount * 3);
  const starSizes = new Float32Array(starCount);
  const starPhases = new Float32Array(starCount);

  for (let i = 0; i < starCount; i++) {
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(0.12 + rand() * 0.88); // Upper hemisphere above horizon
    const r = 68 + rand() * 18;
    starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = r * Math.cos(phi);
    starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    starSizes[i] = 0.8 + Math.pow(rand(), 2.5) * 2.4;
    starPhases[i] = rand() * Math.PI * 2;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 1));
  const starMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
    },
    vertexShader: STARFIELD_VERTEX_SHADER,
    fragmentShader: STARFIELD_FRAGMENT_SHADER,
  });
  const starPoints = new THREE.Points(starGeo, starMat);
  group.add(starPoints);
  disposables.push(starGeo, starMat);

  // 3. Layered Volumetric Aurora Borealis Ribbons arched across the background sky
  const auroraMaterials: THREE.ShaderMaterial[] = [];
  const ribbonConfigs = [
    { radius: 36, arc: Math.PI * 1.15, height: 19, y: 15.2, rotY: Math.PI * 0.98, phase: 0.0, opacity: 0.92 },
    { radius: 42, arc: Math.PI * 1.3, height: 22, y: 17.8, rotY: Math.PI * 1.07, phase: 2.4, opacity: 0.72 },
    { radius: 31, arc: Math.PI * 0.9, height: 14, y: 12.6, rotY: Math.PI * 0.87, phase: 4.9, opacity: 0.62 },
  ];

  for (const cfg of ribbonConfigs) {
    // Open curved cylinder arc facing inward toward the center scene
    const geo = new THREE.CylinderGeometry(
      cfg.radius,
      cfg.radius * 1.04,
      cfg.height,
      64,
      8,
      true,
      -cfg.arc * 0.5,
      cfg.arc
    );
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPhaseOffset: { value: cfg.phase },
        uColorA: { value: new THREE.Color(...initialPalette.auroraA) },
        uColorB: { value: new THREE.Color(...initialPalette.auroraB) },
        uOpacity: { value: cfg.opacity },
      },
      vertexShader: AURORA_VERTEX_SHADER,
      fragmentShader: AURORA_FRAGMENT_SHADER,
    });
    const ribbon = new THREE.Mesh(geo, mat);
    ribbon.position.y = cfg.y;
    ribbon.rotation.y = cfg.rotY;
    group.add(ribbon);
    auroraMaterials.push(mat);
    disposables.push(geo, mat);
  }

  const targetColorA = new THREE.Color();
  const targetColorB = new THREE.Color();

  return {
    group,
    update(elapsed: number, delta: number, themeId: ThemeId) {
      const palette = THEME_PALETTES[themeId];
      targetColorA.setRGB(palette.auroraA[0], palette.auroraA[1], palette.auroraA[2]);
      targetColorB.setRGB(palette.auroraB[0], palette.auroraB[1], palette.auroraB[2]);
      const lerpAlpha = 1 - Math.exp(-3.2 * delta);

      skyMat.uniforms.uGlowTint.value.lerp(targetColorA, lerpAlpha);
      starMat.uniforms.uTime.value = elapsed;

      for (const mat of auroraMaterials) {
        mat.uniforms.uTime.value = elapsed;
        mat.uniforms.uColorA.value.lerp(targetColorA, lerpAlpha);
        mat.uniforms.uColorB.value.lerp(targetColorB, lerpAlpha);
      }
    },
    dispose() {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
