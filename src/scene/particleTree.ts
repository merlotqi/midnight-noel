import * as THREE from 'three';
import {
  evaluateTreeSpiralPoint,
  generateTreeParticles,
  THEME_PALETTES,
  ThemeId,
  TREE_BASE_Y,
  TREE_HEIGHT,
  TREE_MAX_RADIUS,
  TreeMode,
} from '../utils/treeMath';

export interface ParticleTreeSystem {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  triggerShimmerWave: () => void;
  update: (elapsed: number, delta: number, themeId: ThemeId, mode: TreeMode) => void;
  getAssemblyProgress: () => number;
  getWaveBoost: () => number;
  dispose: () => void;
}

// =========================================================================
// Continuous Sweeping Golden Spiral Light Ribbon Shader
// Gives the iconic luminous golden helix ribbon with crisp core and zero haze
// =========================================================================
const SPIRAL_RIBBON_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uMirror;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec3 pos = position;

    if (uMirror > 0.5) {
      pos.y = -pos.y * 0.8 - 0.06;
      pos.x += sin(pos.y * 2.5 + uTime * 1.4) * 0.06;
      pos.z += cos(pos.y * 2.2 + uTime * 1.2) * 0.06;
    }

    vNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SPIRAL_RIBBON_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform float uOpacity;
  uniform float uWaveProgress;
  uniform float uMirror;

  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    float ndv = clamp(abs(dot(normalize(vNormal), normalize(vViewDir))), 0.0, 1.0);
    // Crisp glowing core filament along the center of the tube
    float core = pow(ndv, 1.35);

    // Subtle travelling liquid-gold shimmer pulses along the spiral length
    float travel = 0.8 + 0.2 * sin(vUv.x * 36.0 - uTime * 2.6);
    float endsFade = smoothstep(0.0, 0.035, vUv.x) * smoothstep(1.0, 0.96, vUv.x);

    // Bottom-to-top click light wave boost
    float waveDist = abs(vUv.x - uWaveProgress);
    float waveBoost = smoothstep(0.18, 0.0, waveDist) * step(-0.2, uWaveProgress) * step(uWaveProgress, 1.45);

    vec3 col = mix(uPrimaryColor, uSecondaryColor, clamp(core * 0.78 + waveBoost * 0.65, 0.0, 1.0));
    col *= (1.18 + waveBoost * 1.15) * travel;

    float mirrorAtten = uMirror > 0.5 ? (0.48 * exp(-vUv.x * 1.35)) : 1.0;
    float alpha = (core * 0.88 + 0.12) * endsFade * uOpacity * mirrorAtten * (1.0 + waveBoost * 0.6);
    if (alpha < 0.01) discard;

    gl_FragColor = vec4(col, alpha);
  }
`;

// =========================================================================
// Pure Golden Spiral Stardust & Diamond Fairy Light Particle Shader
// =========================================================================
const TREE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uAssembly;
  uniform float uMorph;
  uniform float uWaveProgress;
  uniform float uMirror;
  uniform vec3 uColorPrimary;
  uniform vec3 uColorSecondary;
  uniform vec3 uColorHighlight;
  uniform vec3 uColorAccent;

  attribute vec3 aGalaxyPos;
  attribute vec3 aIntroPos;
  attribute float aColorSlot;
  attribute float aRole;
  attribute float aSize;
  attribute float aPhase;
  attribute float aHeight;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vBoost;
  varying float vRole;
  varying float vTwinkle;

  mat2 rot2(float a) {
    float c = cos(a);
    float s = sin(a);
    return mat2(c, -s, s, c);
  }

  void main() {
    float introEase = smoothstep(0.0, 1.0, uAssembly);
    float swirlAngle = (1.0 - introEase) * 5.2;
    vec3 treePos = mix(aIntroPos, position, introEase);
    treePos.xz = rot2(swirlAngle) * treePos.xz;

    // Gentle turntable rotation matching the continuous spiral ribbon
    float treeSpin = uTime * 0.14;
    treePos.xz = rot2(treeSpin) * treePos.xz;
    treePos.y += sin(uTime * 1.3 + aPhase) * 0.025 * introEase;

    // Galaxy mode swirling 3D vortex
    vec3 galaxyPos = aGalaxyPos;
    float gRadius = length(galaxyPos.xz);
    float gSpin = uTime * (0.26 + 0.52 / (1.0 + gRadius * 0.45));
    vec3 gCentered = galaxyPos - vec3(0.0, 4.3, 0.0);
    gCentered.xz = rot2(gSpin) * gCentered.xz;
    galaxyPos = gCentered + vec3(0.0, 4.3, 0.0);

    float morphEase = smoothstep(0.0, 1.0, uMorph);
    vec3 finalPos = mix(treePos, galaxyPos, morphEase);
    float midArc = sin(morphEase * 3.14159265);
    finalPos.xz = rot2(midArc * 1.85) * finalPos.xz;
    finalPos.y += midArc * 0.48 * sin(aPhase);

    // Mirrored reflection pass beneath the dark frozen lake
    if (uMirror > 0.5) {
      finalPos.y = -finalPos.y * 0.8 - 0.06;
      finalPos.x += sin(finalPos.y * 2.5 + uTime * 1.4) * 0.06;
      finalPos.z += cos(finalPos.y * 2.2 + uTime * 1.2) * 0.06;
    }

    // Bottom-to-top click light wave
    float waveDist = abs(aHeight - uWaveProgress);
    float waveBoost = smoothstep(0.22, 0.0, waveDist) * step(-0.2, uWaveProgress) * step(uWaveProgress, 1.45);
    finalPos.xz *= 1.0 + waveBoost * 0.1;

    vec3 baseCol = uColorPrimary;
    if (aColorSlot > 2.5) {
      baseCol = uColorAccent;
    } else if (aColorSlot > 1.5) {
      baseCol = uColorHighlight;
    } else if (aColorSlot > 0.5) {
      baseCol = uColorSecondary;
    }

    float fastSparkle = pow(0.5 + 0.5 * sin(uTime * 3.3 + aPhase * 4.2), 2.4);
    float gentlePulse = 0.68 + 0.32 * sin(uTime * 1.8 + aPhase * 2.1);
    float twinkle = mix(gentlePulse, 0.42 + 0.9 * fastSparkle, step(0.5, aRole) * step(aRole, 1.5));

    vColor = mix(baseCol, vec3(1.0, 0.98, 0.9), waveBoost * 0.7);
    vBoost = waveBoost;
    vRole = aRole;
    vTwinkle = twinkle;

    // Fine, crisp champagne-gold particles with zero muddy over-accumulation
    float roleAlpha = aRole < 0.5 ? 0.58 : (aRole < 1.5 ? 0.86 : 0.44);
    float modeAlpha = mix(roleAlpha, roleAlpha * 0.78, morphEase);
    float mirrorFade = uMirror > 0.5 ? (0.48 * exp(-aHeight * 1.05)) : 1.0;
    vAlpha = (modeAlpha * twinkle + waveBoost * 0.45) * introEase * mirrorFade;

    vec4 mvPos = modelViewMatrix * vec4(finalPos, 1.0);
    float roleSize = aRole < 0.5 ? 0.82 : (aRole < 1.5 ? 1.15 : 0.72);
    float modeSize = mix(1.0, 0.82, morphEase);
    float pointScale = aSize * roleSize * modeSize * (1.0 + waveBoost * 0.65) * (uMirror > 0.5 ? 1.15 : 1.0);
    gl_PointSize = clamp(pointScale * uPixelRatio * (74.0 / max(1.0, -mvPos.z)), 1.2, 22.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const TREE_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uSprite;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vBoost;
  varying float vRole;
  varying float vTwinkle;

  void main() {
    vec2 p = gl_PointCoord - vec2(0.5);
    float r = length(p) * 2.0;
    if (r > 1.0) discard;

    vec4 tex = texture2D(uSprite, gl_PointCoord);
    float shape = tex.a;

    // Sharp 4-point diamond star glint for fairy sparkles (role == 1)
    if (vRole > 0.5 && vRole < 1.5) {
      float ax = abs(p.x);
      float ay = abs(p.y);
      float spikeH = exp(-ay * 22.0) * smoothstep(0.5, 0.02, ax);
      float spikeV = exp(-ax * 22.0) * smoothstep(0.5, 0.02, ay);
      float diamondCore = pow(max(0.0, 1.0 - r * 1.65), 2.5);
      shape = clamp(diamondCore * 0.95 + (spikeH + spikeV) * 0.78, 0.0, 1.0);
    }

    float a = shape * vAlpha;
    if (a < 0.015) discard;

    float hdrGain = (vRole > 0.5 && vRole < 1.5) ? (1.15 + vTwinkle * 0.32) : 0.95;
    vec3 col = vColor * (hdrGain + vBoost * 0.75);
    gl_FragColor = vec4(col, a);
  }
`;

// =========================================================================
// Translucent Glowing Golden Gift Box Shader (for festive cluster at base)
// =========================================================================
const GIFT_BOX_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vUv = uv;
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const GIFT_BOX_FRAG = /* glsl */ `
  uniform vec3 uBoxColor;
  uniform vec3 uEdgeColor;
  uniform float uOpacity;
  uniform float uTime;

  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    float ndv = clamp(abs(dot(normalize(vNormal), normalize(vViewDir))), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 1.9);

    // Crisp luminous wireframe edge bevel around each translucent gift face
    vec2 edgeDist = min(vUv, 1.0 - vUv);
    float border = smoothstep(0.08, 0.0, min(edgeDist.x, edgeDist.y));

    // Glowing golden ribbon cross along face centers
    float ribX = smoothstep(0.11, 0.045, abs(vUv.x - 0.5));
    float ribY = smoothstep(0.11, 0.045, abs(vUv.y - 0.5));
    float ribbon = max(ribX, ribY);

    float pulse = 0.94 + 0.06 * sin(uTime * 1.9);
    // Warm rich honey-amber frosted glass body with bright champagne ribbon & edges
    vec3 warmBody = uBoxColor * vec3(0.72, 0.56, 0.34);
    vec3 col = mix(warmBody, uBoxColor * 1.08, fresnel * 0.65);
    col = mix(col, uEdgeColor * 1.25, clamp(border * 0.68 + ribbon * 0.82, 0.0, 1.0));
    col *= pulse;

    float alpha = clamp((0.68 + fresnel * 0.18 + border * 0.18 + ribbon * 0.22) * uOpacity, 0.0, 0.94);
    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * Builds the continuous tapered glowing golden spiral tube following evaluateTreeSpiralPoint.
 */
function createSpiralRibbonGeometry(): THREE.BufferGeometry {
  const sampleCount = 190;
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= sampleCount; i++) {
    const t = i / sampleCount;
    const pt = evaluateTreeSpiralPoint(t, 0);
    points.push(new THREE.Vector3(pt.x, pt.y, pt.z));
  }
  const curve = new THREE.CatmullRomCurve3(points);
  const tubularSegments = 220;
  const radialSegments = 6;
  const baseRadius = 0.06;
  const geo = new THREE.TubeGeometry(curve, tubularSegments, baseRadius, radialSegments, false);

  // Taper tube thickness gracefully from lush lower base coil to delicate spire near the star
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const center = new THREE.Vector3();
  const vert = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    const t = Math.max(0, Math.min(1, uv.getX(i)));
    curve.getPointAt(t, center);
    vert.fromBufferAttribute(pos, i);
    const taper = 1.12 - t * 0.72;
    vert.sub(center).multiplyScalar(taper).add(center);
    pos.setXYZ(i, vert.x, vert.y, vert.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a cluster of 7 translucent glowing golden gift boxes with bright ribbon bows
 * resting on the frozen ice at the base of the tree (plus mirrored sub-ice reflections).
 */
function createGlowingGiftCluster(): {
  giftsGroup: THREE.Group;
  mirrorGiftsGroup: THREE.Group;
  boxMat: THREE.ShaderMaterial;
  mirrorBoxMat: THREE.ShaderMaterial;
  bowMat: THREE.MeshBasicMaterial;
  mirrorBowMat: THREE.MeshBasicMaterial;
  disposables: Array<{ dispose: () => void }>;
} {
  const giftsGroup = new THREE.Group();
  const mirrorGiftsGroup = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const initPalette = THEME_PALETTES['classic-gold'];
  const makeBoxMat = (opacity: number, isMirror: boolean) =>
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: !isMirror,
      side: THREE.FrontSide,
      blending: THREE.NormalBlending,
      uniforms: {
        uBoxColor: { value: new THREE.Color(initPalette.giftColor) },
        uEdgeColor: { value: new THREE.Color(...initPalette.secondary) },
        uOpacity: { value: opacity },
        uTime: { value: 0 },
      },
      vertexShader: GIFT_BOX_VERT,
      fragmentShader: GIFT_BOX_FRAG,
    });

  const boxMat = makeBoxMat(0.95, false);
  const mirrorBoxMat = makeBoxMat(0.42, true);
  const bowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#fef3c7'),
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const mirrorBowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#f59e0b'),
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  disposables.push(boxMat, mirrorBoxMat, bowMat, mirrorBowMat);

  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const bowLoopGeo = new THREE.TorusGeometry(0.14, 0.026, 8, 20);
  disposables.push(unitBoxGeo, bowLoopGeo);

  const giftSpecs: Array<{
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    rotY: number;
  }> = [
    { x: -1.18, z: 0.72, w: 0.78, h: 0.68, d: 0.74, rotY: 0.24 },
    { x: -0.58, z: 1.12, w: 0.68, h: 0.56, d: 0.66, rotY: -0.18 },
    { x: 0.58, z: 1.06, w: 0.74, h: 0.66, d: 0.7, rotY: 0.16 },
    { x: 1.24, z: 0.62, w: 0.66, h: 0.82, d: 0.64, rotY: -0.32 },
    { x: 0.1, z: -0.98, w: 0.82, h: 0.72, d: 0.76, rotY: 0.42 },
    { x: -0.96, z: -0.64, w: 0.64, h: 0.58, d: 0.64, rotY: -0.45 },
    { x: 0.98, z: -0.58, w: 0.72, h: 0.62, d: 0.68, rotY: 0.36 },
  ];

  const populateCluster = (
    target: THREE.Group,
    bMat: THREE.ShaderMaterial,
    rMat: THREE.MeshBasicMaterial,
    renderOrder: number
  ) => {
    for (const g of giftSpecs) {
      const boxGroup = new THREE.Group();
      const box = new THREE.Mesh(unitBoxGeo, bMat);
      box.scale.set(g.w, g.h, g.d);
      box.position.y = g.h * 0.5;
      box.renderOrder = renderOrder;
      boxGroup.add(box);

      // Pair of glowing ribbon bow loops crowning each gift
      const bow1 = new THREE.Mesh(bowLoopGeo, rMat);
      bow1.position.set(-0.08, g.h + 0.08, 0);
      bow1.rotation.set(0.25, 0.35, 0.55);
      bow1.renderOrder = renderOrder;

      const bow2 = new THREE.Mesh(bowLoopGeo, rMat);
      bow2.position.set(0.08, g.h + 0.08, 0);
      bow2.rotation.set(-0.25, -0.35, -0.55);
      bow2.renderOrder = renderOrder;

      boxGroup.add(bow1, bow2);
      boxGroup.position.set(g.x, 0.02, g.z);
      boxGroup.rotation.y = g.rotY;
      target.add(boxGroup);
    }
  };

  populateCluster(giftsGroup, boxMat, bowMat, 4);
  populateCluster(mirrorGiftsGroup, mirrorBoxMat, mirrorBowMat, 1);
  mirrorGiftsGroup.scale.set(1, -0.82, 1);
  mirrorGiftsGroup.position.y = -0.04;

  return {
    giftsGroup,
    mirrorGiftsGroup,
    boxMat,
    mirrorBoxMat,
    bowMat,
    mirrorBowMat,
    disposables,
  };
}

/**
 * Builds a razor-crisp 8-point golden crystalline Bethlehem star with clean
 * optical diffraction spikes and zero wide circular halo pollution.
 */
function createCrystallineStarTopper(
  starFlareTexture: THREE.Texture,
  glowTexture: THREE.Texture
): {
  starGroup: THREE.Group;
  crystalMat: THREE.MeshPhysicalMaterial;
  flareSprite: THREE.Sprite;
  auraSprite: THREE.Sprite;
  disposables: Array<{ dispose: () => void }>;
} {
  const starGroup = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const crystalMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#fffbeb'),
    emissive: new THREE.Color('#fbbf24'),
    emissiveIntensity: 1.75,
    metalness: 0.85,
    roughness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 0.9,
  });
  disposables.push(crystalMat);

  // 6 major slender faceted crystal spires
  const majorSpireGeo = new THREE.ConeGeometry(0.105, 0.68, 4);
  majorSpireGeo.translate(0, 0.34, 0);
  disposables.push(majorSpireGeo);

  const majorAxes: Array<[number, number, number, number]> = [
    [0, 0, 0, 1.2],
    [Math.PI, 0, 0, 1.0],
    [0, 0, -Math.PI / 2, 1.0],
    [0, 0, Math.PI / 2, 1.0],
    [Math.PI / 2, 0, 0, 0.84],
    [-Math.PI / 2, 0, 0, 0.84],
  ];
  for (const [rx, ry, rz, sy] of majorAxes) {
    const spire = new THREE.Mesh(majorSpireGeo, crystalMat);
    spire.rotation.set(rx, ry, rz);
    spire.scale.set(1, sy, 1);
    starGroup.add(spire);
  }

  // 8 diagonal needle rays for authentic 8-point Bethlehem star silhouette
  const minorSpireGeo = new THREE.ConeGeometry(0.05, 0.42, 4);
  minorSpireGeo.translate(0, 0.21, 0);
  disposables.push(minorSpireGeo);

  const diagVec = new THREE.Vector3();
  const upVec = new THREE.Vector3(0, 1, 0);
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const spire = new THREE.Mesh(minorSpireGeo, crystalMat);
        diagVec.set(sx, sy, sz).normalize();
        spire.quaternion.setFromUnitVectors(upVec, diagVec);
        starGroup.add(spire);
      }
    }
  }

  // Pure incandescent diamond core
  const coreGeo = new THREE.OctahedronGeometry(0.14, 0);
  const coreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffffff') });
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  starGroup.add(coreMesh);
  disposables.push(coreGeo, coreMat);

  // Tight crisp 8-point diffraction starburst sprite (no wide ring halo)
  const flareMat = new THREE.SpriteMaterial({
    map: starFlareTexture,
    color: new THREE.Color('#fff5d6'),
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const flareSprite = new THREE.Sprite(flareMat);
  flareSprite.scale.set(3.2, 3.2, 1);
  flareSprite.renderOrder = 6;
  starGroup.add(flareSprite);
  disposables.push(flareMat);

  // Subtle compact warm aura behind core
  const auraMat = new THREE.SpriteMaterial({
    map: glowTexture,
    color: new THREE.Color('#fbbf24'),
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const auraSprite = new THREE.Sprite(auraMat);
  auraSprite.scale.set(1.9, 1.9, 1);
  auraSprite.renderOrder = 5;
  starGroup.add(auraSprite);
  disposables.push(auraMat);

  return {
    starGroup,
    crystalMat,
    flareSprite,
    auraSprite,
    disposables,
  };
}

export function createParticleTreeSystem(
  glowTexture: THREE.Texture,
  starFlareTexture: THREE.Texture,
  pixelRatio: number,
  particleCount: number,
  skipIntro = false
): ParticleTreeSystem {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const buffers = generateTreeParticles(particleCount);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(buffers.treePositions, 3));
  geometry.setAttribute('aGalaxyPos', new THREE.BufferAttribute(buffers.galaxyPositions, 3));
  geometry.setAttribute('aIntroPos', new THREE.BufferAttribute(buffers.introPositions, 3));
  geometry.setAttribute('aColorSlot', new THREE.BufferAttribute(buffers.colorMixIndices, 1));
  geometry.setAttribute('aRole', new THREE.BufferAttribute(buffers.roles, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(buffers.sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(buffers.phases, 1));
  geometry.setAttribute('aHeight', new THREE.BufferAttribute(buffers.heights, 1));
  disposables.push(geometry);

  const initPalette = THEME_PALETTES['classic-gold'];

  // =========================================================================
  // 1. Iconic Continuous Sweeping Golden Spiral Light Ribbon (+ Sub-Ice Mirror)
  // =========================================================================
  const ribbonGeo = createSpiralRibbonGeometry();
  disposables.push(ribbonGeo);

  const makeRibbonMat = (isMirror: boolean) =>
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uMirror: { value: isMirror ? 1.0 : 0.0 },
        uPrimaryColor: { value: new THREE.Color(...initPalette.primary) },
        uSecondaryColor: { value: new THREE.Color(...initPalette.secondary) },
        uOpacity: { value: skipIntro ? 0.88 : 0.0 },
        uWaveProgress: { value: -1.0 },
      },
      vertexShader: SPIRAL_RIBBON_VERT,
      fragmentShader: SPIRAL_RIBBON_FRAG,
    });

  const ribbonMat = makeRibbonMat(false);
  const mirrorRibbonMat = makeRibbonMat(true);
  disposables.push(ribbonMat, mirrorRibbonMat);

  const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
  ribbonMesh.renderOrder = 3;
  group.add(ribbonMesh);

  const mirrorRibbonMesh = new THREE.Mesh(ribbonGeo, mirrorRibbonMat);
  mirrorRibbonMesh.renderOrder = 1;
  group.add(mirrorRibbonMesh);

  // =========================================================================
  // 2. Pure Golden Spiral Stardust & Diamond Sparkle Particles (+ Mirror)
  // =========================================================================
  const makeParticleMaterial = (isMirror: boolean) =>
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uAssembly: { value: skipIntro ? 1.0 : 0.0 },
        uMorph: { value: 0.0 },
        uWaveProgress: { value: -1.0 },
        uMirror: { value: isMirror ? 1.0 : 0.0 },
        uSprite: { value: glowTexture },
        uColorPrimary: { value: new THREE.Color(...initPalette.primary) },
        uColorSecondary: { value: new THREE.Color(...initPalette.secondary) },
        uColorHighlight: { value: new THREE.Color(...initPalette.highlight) },
        uColorAccent: { value: new THREE.Color(...initPalette.accent) },
      },
      vertexShader: TREE_VERTEX_SHADER,
      fragmentShader: TREE_FRAGMENT_SHADER,
    });

  const treeMaterial = makeParticleMaterial(false);
  const mirrorMaterial = makeParticleMaterial(true);
  disposables.push(treeMaterial, mirrorMaterial);

  const treePoints = new THREE.Points(geometry, treeMaterial);
  treePoints.frustumCulled = false;
  treePoints.renderOrder = 4;
  group.add(treePoints);

  const mirrorPoints = new THREE.Points(geometry, mirrorMaterial);
  mirrorPoints.frustumCulled = false;
  mirrorPoints.renderOrder = 1;
  group.add(mirrorPoints);

  // =========================================================================
  // 3. Translucent Glowing Golden Gift Boxes Cluster (+ Sub-Ice Reflections)
  // =========================================================================
  const giftRig = createGlowingGiftCluster();
  group.add(giftRig.giftsGroup, giftRig.mirrorGiftsGroup);
  disposables.push(...giftRig.disposables);

  // =========================================================================
  // 4. Crisp 8-Point Golden Crystalline Tree-Topper Star
  // =========================================================================
  const starRig = createCrystallineStarTopper(starFlareTexture, glowTexture);
  starRig.starGroup.position.set(0, TREE_BASE_Y + TREE_HEIGHT + 0.34, 0);
  group.add(starRig.starGroup);
  disposables.push(...starRig.disposables);

  // Focused warm point light radiating gently from the tree onto surrounding snowbanks & gifts
  const treeLight = new THREE.PointLight('#fbbf24', 12, 22, 1.7);
  treeLight.position.set(0, 3.4, 0);
  group.add(treeLight);

  // Invisible conical raycast proxy for click-to-ignite
  const hitGeo = new THREE.ConeGeometry(TREE_MAX_RADIUS * 1.08, TREE_HEIGHT + 0.9, 16, 1);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitProxy = new THREE.Mesh(hitGeo, hitMat);
  hitProxy.position.set(0, TREE_BASE_Y + (TREE_HEIGHT + 0.6) * 0.5, 0);
  hitProxy.userData.kind = 'tree';
  group.add(hitProxy);
  disposables.push(hitGeo, hitMat);

  let assemblyProgress = skipIntro ? 1.0 : 0.0;
  let morphProgress = 0.0;
  let waveProgress = -1.0;
  let waveActive = false;

  const targetPrimary = new THREE.Color();
  const targetSecondary = new THREE.Color();
  const targetHighlight = new THREE.Color();
  const targetAccent = new THREE.Color();
  const targetStar = new THREE.Color();
  const targetGift = new THREE.Color();

  return {
    group,
    hitProxy,
    triggerShimmerWave() {
      waveProgress = -0.15;
      waveActive = true;
    },
    getAssemblyProgress() {
      return assemblyProgress;
    },
    getWaveBoost() {
      if (!waveActive) return 0;
      return Math.max(0, 1 - Math.abs(waveProgress - 0.45) * 1.3);
    },
    update(elapsed: number, delta: number, themeId: ThemeId, mode: TreeMode) {
      if (assemblyProgress < 1.0) {
        assemblyProgress = Math.min(1.0, assemblyProgress + delta * 0.38);
      }

      const morphTarget = mode === 'galaxy' ? 1.0 : 0.0;
      morphProgress = THREE.MathUtils.damp(morphProgress, morphTarget, 3.4, delta);

      if (waveActive) {
        waveProgress += delta * 1.15;
        if (waveProgress > 1.55) {
          waveActive = false;
          waveProgress = -1.0;
        }
      }

      const palette = THEME_PALETTES[themeId];
      targetPrimary.setRGB(palette.primary[0], palette.primary[1], palette.primary[2]);
      targetSecondary.setRGB(palette.secondary[0], palette.secondary[1], palette.secondary[2]);
      targetHighlight.setRGB(palette.highlight[0], palette.highlight[1], palette.highlight[2]);
      targetAccent.setRGB(palette.accent[0], palette.accent[1], palette.accent[2]);
      targetStar.set(palette.starColor);
      targetGift.set(palette.giftColor);

      const cAlpha = 1 - Math.exp(-4.5 * delta);
      for (const mat of [treeMaterial, mirrorMaterial]) {
        mat.uniforms.uTime.value = elapsed;
        mat.uniforms.uAssembly.value = assemblyProgress;
        mat.uniforms.uMorph.value = morphProgress;
        mat.uniforms.uWaveProgress.value = waveProgress;
        mat.uniforms.uColorPrimary.value.lerp(targetPrimary, cAlpha);
        mat.uniforms.uColorSecondary.value.lerp(targetSecondary, cAlpha);
        mat.uniforms.uColorHighlight.value.lerp(targetHighlight, cAlpha);
        mat.uniforms.uColorAccent.value.lerp(targetAccent, cAlpha);
      }

      // Sync continuous golden spiral ribbon with particle tree rotation & morph dissolve
      const treeVisibility = THREE.MathUtils.smoothstep(assemblyProgress, 0.45, 1.0) * (1 - morphProgress);
      const ribbonSpin = -elapsed * 0.14;
      ribbonMesh.rotation.y = ribbonSpin;
      mirrorRibbonMesh.rotation.y = ribbonSpin;
      ribbonMesh.visible = treeVisibility > 0.01;
      mirrorRibbonMesh.visible = treeVisibility > 0.01;

      for (const rMat of [ribbonMat, mirrorRibbonMat]) {
        rMat.uniforms.uTime.value = elapsed;
        rMat.uniforms.uPrimaryColor.value.lerp(targetPrimary, cAlpha);
        rMat.uniforms.uSecondaryColor.value.lerp(targetSecondary, cAlpha);
        rMat.uniforms.uOpacity.value = 0.88 * treeVisibility;
        rMat.uniforms.uWaveProgress.value = waveProgress;
      }

      // Animate glowing gift boxes at tree base (fade/scale cleanly during Galaxy mode)
      const giftScale = Math.max(0.001, treeVisibility);
      giftRig.giftsGroup.visible = treeVisibility > 0.02;
      giftRig.mirrorGiftsGroup.visible = treeVisibility > 0.02;
      giftRig.giftsGroup.scale.setScalar(0.85 + 0.15 * giftScale);
      giftRig.mirrorGiftsGroup.scale.set(0.85 + 0.15 * giftScale, -(0.85 + 0.15 * giftScale) * 0.82, 0.85 + 0.15 * giftScale);

      giftRig.boxMat.uniforms.uTime.value = elapsed;
      giftRig.boxMat.uniforms.uBoxColor.value.lerp(targetGift, cAlpha);
      giftRig.boxMat.uniforms.uEdgeColor.value.lerp(targetSecondary, cAlpha);
      giftRig.boxMat.uniforms.uOpacity.value = 0.96 * treeVisibility;

      giftRig.mirrorBoxMat.uniforms.uTime.value = elapsed;
      giftRig.mirrorBoxMat.uniforms.uBoxColor.value.lerp(targetGift, cAlpha);
      giftRig.mirrorBoxMat.uniforms.uEdgeColor.value.lerp(targetSecondary, cAlpha);
      giftRig.mirrorBoxMat.uniforms.uOpacity.value = 0.42 * treeVisibility;

      giftRig.bowMat.color.lerp(targetStar, cAlpha);
      giftRig.bowMat.opacity = 0.92 * treeVisibility;
      giftRig.mirrorBowMat.color.lerp(targetPrimary, cAlpha);
      giftRig.mirrorBowMat.opacity = 0.36 * treeVisibility;

      // Animate crisp 8-point crystalline tree-topper star
      const starTargetY = THREE.MathUtils.lerp(TREE_BASE_Y + TREE_HEIGHT + 0.34, 4.3, morphProgress);
      const introScale = THREE.MathUtils.smoothstep(assemblyProgress, 0.52, 1.0);
      const pulse = 1.0 + Math.sin(elapsed * 2.2) * 0.055;
      const starWaveBoost =
        waveActive && waveProgress > 0.78 ? Math.max(0, 1 - Math.abs(waveProgress - 1.0) * 3.5) : 0;

      starRig.starGroup.position.y = starTargetY + Math.sin(elapsed * 1.6) * 0.04;
      starRig.starGroup.rotation.y = elapsed * 0.36;
      starRig.starGroup.scale.setScalar(introScale * (pulse + starWaveBoost * 0.32));

      starRig.crystalMat.color.lerp(targetStar, cAlpha);
      starRig.crystalMat.emissive.lerp(targetPrimary, cAlpha);
      starRig.crystalMat.emissiveIntensity = 1.65 + Math.sin(elapsed * 2.2) * 0.22 + starWaveBoost * 1.7;
      (starRig.flareSprite.material as THREE.SpriteMaterial).color.lerp(targetStar, cAlpha);
      (starRig.auraSprite.material as THREE.SpriteMaterial).color.lerp(targetPrimary, cAlpha);

      const flareScale = (3.15 + Math.sin(elapsed * 2.2) * 0.3 + starWaveBoost * 1.6) * introScale;
      starRig.flareSprite.scale.set(flareScale, flareScale, 1);

      treeLight.color.lerp(targetPrimary, cAlpha);
      treeLight.intensity = (12 + Math.sin(elapsed * 1.9) * 1.5 + (waveActive ? 10 : 0)) * introScale;
    },
    dispose() {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
