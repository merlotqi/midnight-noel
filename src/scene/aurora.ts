import * as THREE from 'three';
import { createSeededRandom, THEME_PALETTES, ThemeId } from '../utils/treeMath';

export interface SkyAndAuroraSystem {
  group: THREE.Group;
  update: (
    elapsed: number,
    delta: number,
    themeId: ThemeId,
    cameraAzimuth?: number,
    auroraIntensity?: number
  ) => void;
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
  uniform vec3 uAuroraTintA;
  uniform float uAuroraLevel;
  varying vec3 vWorldDir;

  void main() {
    float h = clamp(vWorldDir.y, -0.2, 1.0);
    float horizonBlend = smoothstep(-0.02, 0.26, h);
    float zenithBlend = smoothstep(0.24, 0.85, h);

    // Clean alpine midnight indigo sky gradient (zero muddy cyan light pollution near horizon)
    vec3 col = mix(uHorizonColor, uMidColor, horizonBlend);
    col = mix(col, uZenithColor, zenithBlend);

    // Whisper-soft upper-sky polar ambience scaled strictly by user's Aurora slider
    float upperAmbience = exp(-pow((h - 0.36) * 4.2, 2.0)) * 0.065 * uAuroraLevel;
    col += uAuroraTintA * upperAmbience;

    gl_FragColor = vec4(col, 1.0);
  }
`;

const AURORA_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPhaseOffset;
  uniform float uParallax;
  varying vec2 vUv;
  varying float vWave;

  void main() {
    vUv = uv;
    vec3 pos = position;
    float sway = uv.x * 5.8 + uTime * 0.19 + uPhaseOffset + uParallax;
    float wave1 = sin(sway) * 2.8;
    float wave2 = cos(uv.x * 11.0 - uTime * 0.13 + uPhaseOffset * 1.4) * 1.4;
    pos.z += (wave1 + wave2) * (0.35 + uv.y * 0.65);
    pos.y += sin(uv.x * 4.0 + uTime * 0.15 + uPhaseOffset) * 1.5;
    vWave = 0.5 + 0.5 * sin(sway * 0.85);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const AURORA_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPhaseOffset;
  uniform float uParallax;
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
      p = p * 2.03 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    float drift = uTime * 0.055 + uPhaseOffset + uParallax * 0.22;
    float curtain = fbm(vec2(vUv.x * 5.2 + drift, vUv.y * 1.05 - uTime * 0.025));
    float ribbonFold = fbm(vec2(vUv.x * 9.8 - drift * 0.65, vUv.y * 0.6));

    // Silky vertical polar light curtains
    float rays = pow(0.5 + 0.5 * sin(vUv.x * 46.0 + curtain * 8.0 + uTime * 0.25), 2.1);
    float fineRays = pow(0.5 + 0.5 * sin(vUv.x * 96.0 - ribbonFold * 5.5 - uTime * 0.18), 2.5);

    float edgeX = smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x);
    float lowerEdge = smoothstep(0.0, 0.24, vUv.y);
    float upperFade = pow(1.0 - vUv.y, 1.5);
    float verticalMask = lowerEdge * upperFade;

    float shimmer = (0.38 + 0.44 * rays + 0.18 * fineRays) * smoothstep(0.24, 0.82, curtain);
    float alpha = shimmer * edgeX * verticalMask * uOpacity;
    if (alpha < 0.004) discard;

    vec3 col = mix(uColorA, uColorB, clamp(vUv.y * 1.15 + vWave * 0.2, 0.0, 1.0));
    float fringe = exp(-pow((vUv.y - 0.2) * 6.0, 2.0)) * (0.38 + 0.62 * rays);
    col += uColorA * fringe * 0.42;

    gl_FragColor = vec4(col, alpha);
  }
`;

const STARFIELD_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  attribute float aSize;
  attribute float aPhase;
  attribute float aTint;
  varying float vTwinkle;
  varying float vTint;

  void main() {
    vTwinkle = 0.5 + 0.5 * sin(uTime * 1.45 + aPhase);
    vTint = aTint;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(aSize * uPixelRatio * (150.0 / max(1.0, -mvPos.z)), 1.0, 5.2);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const STARFIELD_FRAGMENT_SHADER = /* glsl */ `
  varying float vTwinkle;
  varying float vTint;
  void main() {
    vec2 c = gl_PointCoord - vec2(0.5);
    float d = length(c) * 2.0;
    if (d > 1.0) discard;
    float alpha = pow(1.0 - d, 2.7) * (0.4 + 0.6 * vTwinkle);
    vec3 coolStar = vec3(0.78, 0.89, 1.0);
    vec3 warmStar = vec3(1.0, 0.94, 0.82);
    vec3 col = mix(coolStar, warmStar, vTint);
    gl_FragColor = vec4(col, alpha * 0.86);
  }
`;

export function createSkyAndAuroraSystem(pixelRatio: number): SkyAndAuroraSystem {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Clean Midnight Alpine Sky Dome (#030816 zenith -> #081326 mid -> #12233e horizon)
  const skyGeo = new THREE.SphereGeometry(115, 36, 28);
  const initialPalette = THEME_PALETTES['classic-gold'];
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenithColor: { value: new THREE.Color('#030816') },
      uMidColor: { value: new THREE.Color('#081326') },
      uHorizonColor: { value: new THREE.Color('#12233e') },
      uAuroraTintA: { value: new THREE.Color(...initialPalette.auroraA) },
      uAuroraLevel: { value: 0.48 },
    },
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyDome);
  disposables.push(skyGeo, skyMat);

  // 2. Crisp Distant Starfield (1,500 stars across the clear alpine night dome)
  const starCount = 1500;
  const rand = createSeededRandom(77331);
  const starPositions = new Float32Array(starCount * 3);
  const starSizes = new Float32Array(starCount);
  const starPhases = new Float32Array(starCount);
  const starTints = new Float32Array(starCount);

  for (let i = 0; i < starCount; i++) {
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(0.1 + rand() * 0.9);
    const r = 78 + rand() * 20;
    starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = r * Math.cos(phi);
    starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    starSizes[i] = 0.7 + Math.pow(rand(), 2.9) * 2.1;
    starPhases[i] = rand() * Math.PI * 2;
    starTints[i] = rand();
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 1));
  starGeo.setAttribute('aTint', new THREE.BufferAttribute(starTints, 1));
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

  // 3. Restrained High-Altitude Aurora Borealis Ribbons (controlled cleanly by Aurora slider)
  const auroraMaterials: Array<{ mat: THREE.ShaderMaterial; baseOpacity: number; parallaxFactor: number }> = [];
  const ribbonConfigs = [
    { radius: 42, arc: Math.PI * 1.12, height: 17, y: 14.8, rotY: Math.PI * 0.96, phase: 0.2, opacity: 0.92, parallax: 0.3 },
    { radius: 50, arc: Math.PI * 1.24, height: 20, y: 17.5, rotY: Math.PI * 1.08, phase: 2.5, opacity: 0.72, parallax: 0.2 },
    { radius: 58, arc: Math.PI * 1.38, height: 22, y: 20.5, rotY: Math.PI * 0.88, phase: 4.4, opacity: 0.56, parallax: 0.14 },
  ];

  for (const cfg of ribbonConfigs) {
    const geo = new THREE.CylinderGeometry(
      cfg.radius,
      cfg.radius * 1.05,
      cfg.height,
      72,
      10,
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
        uParallax: { value: 0 },
        uColorA: { value: new THREE.Color(...initialPalette.auroraA) },
        uColorB: { value: new THREE.Color(...initialPalette.auroraB) },
        uOpacity: { value: cfg.opacity * 0.65 },
      },
      vertexShader: AURORA_VERTEX_SHADER,
      fragmentShader: AURORA_FRAGMENT_SHADER,
    });
    const ribbon = new THREE.Mesh(geo, mat);
    ribbon.position.y = cfg.y;
    ribbon.rotation.y = cfg.rotY;
    group.add(ribbon);
    auroraMaterials.push({ mat, baseOpacity: cfg.opacity, parallaxFactor: cfg.parallax });
    disposables.push(geo, mat);
  }

  const targetColorA = new THREE.Color();
  const targetColorB = new THREE.Color();
  let smoothedAurora = 0.52;

  return {
    group,
    update(
      elapsed: number,
      delta: number,
      themeId: ThemeId,
      cameraAzimuth = 0,
      auroraIntensity = 0.52
    ) {
      const palette = THEME_PALETTES[themeId];
      targetColorA.setRGB(palette.auroraA[0], palette.auroraA[1], palette.auroraA[2]);
      targetColorB.setRGB(palette.auroraB[0], palette.auroraB[1], palette.auroraB[2]);
      const lerpAlpha = 1 - Math.exp(-3.2 * delta);
      smoothedAurora = THREE.MathUtils.damp(smoothedAurora, Math.max(0, Math.min(1, auroraIntensity)), 4.5, delta);

      skyMat.uniforms.uAuroraTintA.value.lerp(targetColorA, lerpAlpha);
      skyMat.uniforms.uAuroraLevel.value = smoothedAurora;
      starMat.uniforms.uTime.value = elapsed;

      // Map user slider [0..1] smoothly: 0 = pure dark starlit sky, 0.52 = lush reference aurora, 1.0 = vivid polar lights
      const intensityScale = smoothedAurora * 1.72;
      for (const { mat, baseOpacity, parallaxFactor } of auroraMaterials) {
        mat.uniforms.uTime.value = elapsed;
        mat.uniforms.uParallax.value = cameraAzimuth * parallaxFactor;
        mat.uniforms.uColorA.value.lerp(targetColorA, lerpAlpha);
        mat.uniforms.uColorB.value.lerp(targetColorB, lerpAlpha);
        mat.uniforms.uOpacity.value = baseOpacity * intensityScale;
      }
    },
    dispose() {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
