import * as THREE from 'three';
import { createSeededRandom, THEME_PALETTES, ThemeId } from '../utils/treeMath';

export interface WinterEnvironmentSystem {
  group: THREE.Group;
  update: (elapsed: number, delta: number, themeId: ThemeId, waveBoost?: number) => void;
  dispose: () => void;
}

// =========================================================================
// Custom Cracked Alpine Frozen Lake Shader
// Renders dark glacial blue-slate ice, crisp organic white-blue frost cracks,
// subtle snow edge blending, and real-time shimmering golden reflections of
// the tree & glowing gift boxes (zero muddy washout / zero light pollution).
// =========================================================================
const FROZEN_LAKE_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FROZEN_LAKE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform vec3 uAuroraColor;
  uniform float uBoost;
  uniform sampler2D uCrackMap;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec2 posXZ = vWorldPos.xz;
    float dist = length(posXZ);

    // Sample procedural Voronoi/branching alpine ice crack & frost texture
    vec2 crackUv1 = posXZ * 0.055 + vec2(0.5);
    vec2 crackUv2 = posXZ * 0.11 - vec2(0.27, 0.41);
    vec4 c1 = texture2D(uCrackMap, crackUv1);
    vec4 c2 = texture2D(uCrackMap, crackUv2);
    float cracks = clamp(c1.r * 0.85 + c2.r * 0.35, 0.0, 1.0);
    float frostPatch = clamp(c1.g * 0.65 + c2.g * 0.35, 0.0, 1.0);

    // Fresnel view factor for authentic glassy dark ice glancing reflections
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 N = normalize(vec3((c1.b - 0.5) * 0.12, 1.0, (c2.b - 0.5) * 0.12));
    float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);

    // Rich dark alpine ice base (#071122 deep center -> cool slate-blue glancing reflections)
    vec3 deepIce = vec3(0.024, 0.055, 0.115);
    vec3 glancingIce = vec3(0.085, 0.165, 0.275);
    vec3 iceColor = mix(deepIce, glancingIce, fresnel * 0.72 + frostPatch * 0.24);

    // Subtle polar sky reflection tint far across the lake
    iceColor += uAuroraColor * fresnel * 0.09;

    // Crisp luminous frost cracks cutting across the frozen surface
    vec3 crackTint = mix(vec3(0.56, 0.72, 0.88), uSecondaryColor, smoothstep(7.5, 1.5, dist) * 0.55);
    iceColor += crackTint * cracks * (0.32 + fresnel * 0.26);

    // Real-time elongated golden shimmer reflection stretching toward the viewer beneath the tree & gifts
    vec2 camHoriz = normalize(vec2(cameraPosition.x, cameraPosition.z) + vec2(0.0001));
    float alongView = dot(posXZ, camHoriz);
    float acrossView = length(posXZ - camHoriz * alongView);

    // Soft bright reflection pool directly beneath the glowing gifts + elongated shimmering column
    float ripple = 0.78 + 0.22 * sin(alongView * 4.2 + noise(posXZ * 1.4) * 4.5 + uTime * 0.9);
    float baseGlow = exp(-dist * dist * 0.12);
    float shimmerColumn =
      smoothstep(-1.4, 1.4, alongView) *
      exp(-max(0.0, alongView) * 0.13) *
      exp(-acrossView * acrossView * (0.24 / (1.0 + max(0.0, alongView) * 0.15)));

    float reflStrength = (baseGlow * 0.92 + shimmerColumn * 0.76 * ripple) * (1.0 + uBoost * 0.45);
    vec3 reflColor = mix(uPrimaryColor, uSecondaryColor, clamp(baseGlow * 0.58 + ripple * 0.25, 0.0, 1.0));
    iceColor += reflColor * reflStrength * (0.85 + cracks * 0.38);

    // Smooth snowy ice-rim transition where the frozen lake meets the snowbanks (~r=14..20)
    float shoreNoise = noise(posXZ * 0.22) * 3.2;
    float snowShoreMix = smoothstep(13.5, 19.5, dist + shoreNoise);
    vec3 snowEdgeColor = vec3(0.24, 0.34, 0.48);
    iceColor = mix(iceColor, snowEdgeColor, snowShoreMix * 0.75);

    // Distance atmospheric blend into deep midnight winter horizon
    float fogFactor = 1.0 - exp(-pow(dist * 0.028, 2.0));
    vec3 horizonMist = vec3(0.045, 0.085, 0.155);
    iceColor = mix(iceColor, horizonMist, clamp(fogFactor, 0.0, 0.88));

    // Slightly semi-transparent near center so the live mirrored spiral particle tree gleams right through!
    float alpha = mix(0.68, 0.98, clamp(smoothstep(1.5, 9.5, dist) + snowShoreMix * 0.5, 0.0, 1.0));
    gl_FragColor = vec4(iceColor, alpha);
  }
`;

/**
 * Generates a high-contrast tileable procedural frozen-ice crack + frost texture
 * (R = branching ice cracks, G = soft wind-swept snow frost, B = micro-ripple height).
 */
function createAlpineIceCrackTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Base channel values: R=0 (no crack), G=28 (minimal frost), B=128 (flat normal)
  ctx.fillStyle = 'rgb(0, 24, 128)';
  ctx.fillRect(0, 0, size, size);

  const rand = createSeededRandom(442299);

  // Soft wind-blown frost drifts in G channel
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 60; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 28 + rand() * 84;
    const ry = 12 + rand() * 36;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rand() * Math.PI);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
    g.addColorStop(0, 'rgba(0, 58, 36, 0.38)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Organic branching alpine glacial ice fracture lines in R channel (drawn across tile edges for seamless wrap)
  const drawWrappedLine = (x0: number, y0: number, x1: number, y1: number, lw: number, alpha: number) => {
    ctx.lineWidth = lw;
    ctx.strokeStyle = `rgba(255, 110, 80, ${alpha})`;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        ctx.beginPath();
        ctx.moveTo(x0 + ox, y0 + oy);
        ctx.lineTo(x1 + ox, y1 + oy);
        ctx.stroke();
      }
    }
  };

  for (let i = 0; i < 24; i++) {
    let x = rand() * size;
    let y = rand() * size;
    let angle = rand() * Math.PI * 2;
    const steps = 6 + Math.floor(rand() * 7);
    const baseW = 1.0 + rand() * 1.4;
    for (let s = 0; s < steps; s++) {
      angle += (rand() - 0.5) * 0.72;
      const len = 26 + rand() * 48;
      const nx = x + Math.cos(angle) * len;
      const ny = y + Math.sin(angle) * len;
      drawWrappedLine(x, y, nx, ny, baseW * (1 - s / (steps + 3)), 0.72);

      // Occasional fine crystalline fork
      if (rand() < 0.42) {
        const branchA = angle + (rand() < 0.5 ? 0.65 : -0.65);
        const branchLen = len * (0.45 + rand() * 0.4);
        drawWrappedLine(
          nx,
          ny,
          nx + Math.cos(branchA) * branchLen,
          ny + Math.sin(branchA) * branchLen,
          baseW * 0.55,
          0.48
        );
      }
      x = nx;
      y = ny;
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a single sculpted, star-fluted evergreen bough tier geometry with organic
 * radial pine branches and drooping tips (far more realistic than smooth geometric cones!).
 */
function createPineBoughTierGeometry(
  outerRadius: number,
  height: number,
  radialSegments = 20,
  boughCount = 7
): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(outerRadius, height, radialSegments, 4, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 0.001) continue;

    const angle = Math.atan2(z, x);
    // Normalized distance from apex (0) to bottom skirt (1)
    const downT = Math.max(0, Math.min(1, (height * 0.5 - y) / height));

    // Distinct radial pine bough lobes that flare and droop naturally under heavy winter snow
    const lobe = 0.74 + 0.26 * Math.pow(0.5 + 0.5 * Math.cos(angle * boughCount), 1.35);
    const micro = 0.94 + 0.06 * Math.sin(angle * (boughCount * 3) + downT * 5.0);
    const scaleR = 1.0 - downT * (1.0 - lobe * micro);
    const droopY = -downT * downT * (0.28 + 0.22 * lobe) * height;

    pos.setXYZ(i, x * scaleR, y + droopY, z * scaleR);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Custom PBR pine foliage shader (extends MeshStandardMaterial via onBeforeCompile)
 * that blankets every upward-facing pine bough slope in crisp moonlit alpine snow
 * while preserving deep dark-pine underside shadows and natural horizon fog.
 */
function createSnowLadenPineMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#0c2130'),
    roughness: 0.86,
    metalness: 0.02,
    envMapIntensity: 0.22,
  });

  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vWorldNormalSnow;
         varying vec3 vWorldPosSnow;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
         vec4 snowWp = vec4(transformed, 1.0);
         #ifdef USE_INSTANCING
           snowWp = instanceMatrix * snowWp;
         #endif
         snowWp = modelMatrix * snowWp;
         vWorldPosSnow = snowWp.xyz;

         vec3 snowN = objectNormal;
         #ifdef USE_INSTANCING
           snowN = mat3(instanceMatrix) * snowN;
         #endif
         vWorldNormalSnow = normalize(mat3(modelMatrix) * snowN);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vWorldNormalSnow;
         varying vec3 vWorldPosSnow;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         // Crisp snow accumulation on upward-facing branch tops over deep dark alpine spruce
         float branchNoise = fract(sin(dot(floor(vWorldPosSnow.xz * 4.5), vec2(12.9898, 78.233))) * 43758.5453);
         float upSlope = smoothstep(0.36, 0.74, vWorldNormalSnow.y + (branchNoise - 0.5) * 0.18);
         vec3 deepSpruce = vec3(0.025, 0.075, 0.105);
         vec3 alpineSnow = vec3(0.68, 0.79, 0.91);
         diffuseColor.rgb = mix(deepSpruce, alpineSnow, upSlope * 0.94);`
      );
  };

  return mat;
}

/**
 * Builds a charming miniature alpine log cabin nestled in the snowy forest
 * with a snow-blanketed pitched roof and warm glowing candlelit windows.
 */
function createCozyWinterCabin(): { group: THREE.Group; disposables: Array<{ dispose: () => void }> } {
  const cabin = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const wallGeo = new THREE.BoxGeometry(1.5, 0.95, 1.15);
  const wallMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1c1718'),
    roughness: 0.92,
    metalness: 0.04,
  });
  const walls = new THREE.Mesh(wallGeo, wallMat);
  walls.position.y = 0.48;

  // Snow-capped pitched roof
  const roofGeo = new THREE.ConeGeometry(1.28, 0.78, 4);
  roofGeo.rotateY(Math.PI / 4);
  const roofMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#7f98b5'),
    roughness: 0.85,
    metalness: 0.02,
  });
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = 1.28;
  roof.scale.set(1.08, 1.0, 0.92);

  // Warm hearthlit window panes
  const winGeo = new THREE.PlaneGeometry(0.32, 0.34);
  const winMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ffbe55'),
  });
  const winFront1 = new THREE.Mesh(winGeo, winMat);
  winFront1.position.set(-0.34, 0.5, 0.585);
  const winFront2 = new THREE.Mesh(winGeo, winMat);
  winFront2.position.set(0.34, 0.5, 0.585);

  const chimneyGeo = new THREE.BoxGeometry(0.22, 0.6, 0.22);
  const chimney = new THREE.Mesh(chimneyGeo, wallMat);
  chimney.position.set(0.42, 1.32, -0.15);

  cabin.add(walls, roof, winFront1, winFront2, chimney);
  disposables.push(wallGeo, wallMat, roofGeo, roofMat, winGeo, winMat, chimneyGeo);

  return { group: cabin, disposables };
}

export function createWinterEnvironment(
  _iceTextures: {
    bumpMap: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
    normalMap: THREE.CanvasTexture;
  },
  _glowTexture: THREE.Texture,
  maxAnisotropy = 4
): WinterEnvironmentSystem {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // =========================================================================
  // 1. Cracked Reflective Alpine Frozen Lake Surface
  // =========================================================================
  const crackMap = createAlpineIceCrackTexture(maxAnisotropy);
  disposables.push(crackMap);

  const initPalette = THEME_PALETTES['classic-gold'];
  const lakeGeo = new THREE.CircleGeometry(42, 80);
  const lakeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uPrimaryColor: { value: new THREE.Color(...initPalette.primary) },
      uSecondaryColor: { value: new THREE.Color(...initPalette.secondary) },
      uAuroraColor: { value: new THREE.Color(...initPalette.auroraA) },
      uBoost: { value: 0 },
      uCrackMap: { value: crackMap },
    },
    vertexShader: FROZEN_LAKE_VERT,
    fragmentShader: FROZEN_LAKE_FRAG,
  });
  const lakeMesh = new THREE.Mesh(lakeGeo, lakeMat);
  lakeMesh.rotation.x = -Math.PI / 2;
  lakeMesh.position.y = 0.0;
  lakeMesh.renderOrder = 2;
  group.add(lakeMesh);
  disposables.push(lakeGeo, lakeMat);

  // Deep glacial lake bed beneath the mirrored tree reflection
  const abyssGeo = new THREE.CircleGeometry(58, 48);
  const abyssMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#030916'),
    depthWrite: true,
  });
  const abyssMesh = new THREE.Mesh(abyssGeo, abyssMat);
  abyssMesh.rotation.x = -Math.PI / 2;
  abyssMesh.position.y = -9.5;
  abyssMesh.renderOrder = 0;
  group.add(abyssMesh);
  disposables.push(abyssGeo, abyssMat);

  // =========================================================================
  // 2. Sculpted Undulating Snowbanks & Moonlit Shoreline Cove
  // =========================================================================
  const shoreProfile: THREE.Vector2[] = [
    new THREE.Vector2(14.0, -0.18),
    new THREE.Vector2(16.8, 0.14),
    new THREE.Vector2(20.5, 0.52),
    new THREE.Vector2(27.5, 1.15),
    new THREE.Vector2(38.0, 2.2),
    new THREE.Vector2(54.0, 3.6),
  ];
  const shoreGeo = new THREE.LatheGeometry(shoreProfile, 96);
  const sPos = shoreGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < sPos.count; i++) {
    const x = sPos.getX(i);
    const y = sPos.getY(i);
    const z = sPos.getZ(i);
    const angle = Math.atan2(z, x);
    const r = Math.hypot(x, z);

    // Pull snowbanks slightly closer on left/right flanks to create an intimate alpine cove frame
    const covePinch = 1.0 - Math.pow(Math.cos(angle), 2.0) * 0.22;
    const nx = x * covePinch;
    const nz = z * covePinch;

    const drift =
      Math.sin(angle * 3.0 + 0.7) * 0.28 +
      Math.cos(angle * 7.0 - 0.5) * 0.16 +
      Math.sin(r * 0.35 + angle * 5.0) * 0.14;
    const ny = y > -0.05 ? Math.max(-0.08, y + drift * Math.min(1, (r - 13) * 0.12)) : y;
    sPos.setXYZ(i, nx, ny, nz);
  }
  shoreGeo.computeVertexNormals();
  const snowBankMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#6f8aa8'),
    roughness: 0.88,
    metalness: 0.02,
    envMapIntensity: 0.2,
  });
  const shoreMesh = new THREE.Mesh(shoreGeo, snowBankMat);
  group.add(shoreMesh);
  disposables.push(shoreGeo, snowBankMat);

  // Subtle snow-dusted boulders nestled along the foreground cove shoreline
  const rockGeo = new THREE.DodecahedronGeometry(0.55, 1);
  const rockMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#27384d'),
    roughness: 0.92,
    metalness: 0.05,
  });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, 22);
  const rand = createSeededRandom(55123);
  const dummy = new THREE.Object3D();

  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + (rand() - 0.5) * 0.2;
    const covePinch = 1.0 - Math.pow(Math.cos(a), 2.0) * 0.22;
    const dist = (15.2 + rand() * 3.2) * covePinch;
    dummy.position.set(Math.cos(a) * dist, 0.08 + rand() * 0.12, Math.sin(a) * dist);
    dummy.rotation.set(rand() * 1.2, rand() * Math.PI * 2, rand() * 0.8);
    dummy.scale.set(0.8 + rand() * 1.4, 0.45 + rand() * 0.5, 0.8 + rand() * 1.3);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);
  disposables.push(rockGeo, rockMat);

  // =========================================================================
  // 3. Layered Atmospheric Misty Alpine Mountain Ridges
  // =========================================================================
  const buildMountainRing = (
    radius: number,
    baseHeight: number,
    peakAmp: number,
    seedPhase: number,
    colorHex: string
  ) => {
    const segs = 128;
    const geo = new THREE.CylinderGeometry(radius, radius * 1.06, baseHeight, segs, 6, true);
    const p = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const angle = Math.atan2(z, x);
      const topNorm = (y + baseHeight * 0.5) / baseHeight; // 0 bottom .. 1 top ridge
      if (topNorm > 0.05) {
        const ridge =
          Math.abs(Math.sin(angle * 3.0 + seedPhase)) * peakAmp * 0.58 +
          Math.abs(Math.cos(angle * 7.0 - seedPhase * 1.3)) * peakAmp * 0.34 +
          Math.sin(angle * 15.0 + seedPhase * 2.1) * peakAmp * 0.14;
        // Gently open a serene valley pass directly behind the centerpiece Christmas tree (-Z)
        const centerValley = 1.0 - 0.35 * Math.exp(-Math.pow(angle + Math.PI * 0.5, 2.0) * 3.2);
        p.setY(i, y + ridge * topNorm * centerValley);
      }
    }
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(colorHex),
      roughness: 0.94,
      metalness: 0.0,
      side: THREE.BackSide,
      envMapIntensity: 0.14,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = baseHeight * 0.42;
    group.add(mesh);
    disposables.push(geo, mat);
  };

  buildMountainRing(52, 8.5, 9.5, 0.4, '#162742');
  buildMountainRing(68, 12.0, 14.5, 2.1, '#0e1b31');

  // =========================================================================
  // 4. Lush Multi-Tiered Snow-Laden Alpine Pine Forest (6 sculpted bough whorls)
  // =========================================================================
  const trunkGeo = new THREE.CylinderGeometry(0.11, 0.22, 1.4, 7);
  trunkGeo.translate(0, 0.7, 0);

  const tierGeos = [
    createPineBoughTierGeometry(2.15, 1.55, 24, 9),
    createPineBoughTierGeometry(1.78, 1.48, 24, 9),
    createPineBoughTierGeometry(1.42, 1.38, 21, 8),
    createPineBoughTierGeometry(1.08, 1.28, 18, 7),
    createPineBoughTierGeometry(0.75, 1.15, 15, 6),
    createPineBoughTierGeometry(0.44, 0.98, 12, 5),
  ];
  const tierYOffsets = [1.55, 2.48, 3.36, 4.18, 4.92, 5.58];
  tierGeos.forEach((g, idx) => {
    g.rotateY(idx * 0.48); // Stagger bough lobes per tier for natural layered spruce silhouette
    g.translate(0, tierYOffsets[idx], 0);
  });

  const trunkMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#141010'),
    roughness: 0.96,
    metalness: 0.0,
  });
  const snowPineMat = createSnowLadenPineMaterial();

  // Curated placements: heroic foreground framing pines on left/right + lush encircling alpine woods
  const treeSpecs: Array<{ x: number; y: number; z: number; scale: number; rotY: number }> = [
    // Hero left & right framing snow-laden pines (matching the reference framing!)
    { x: -13.2, y: 0.1, z: 3.4, scale: 1.52, rotY: 0.4 },
    { x: -15.8, y: 0.35, z: -1.8, scale: 1.32, rotY: 1.9 },
    { x: -11.8, y: 0.18, z: -5.5, scale: 1.15, rotY: 2.8 },
    { x: 13.4, y: 0.1, z: 3.1, scale: 1.56, rotY: 1.2 },
    { x: 15.6, y: 0.35, z: -2.2, scale: 1.3, rotY: 3.4 },
    { x: 11.6, y: 0.2, z: -5.8, scale: 1.18, rotY: 4.5 },
  ];

  // Fill the encircling alpine cove shoreline & hills organically, leaving an open sightline down the center lake
  const forestCount = 86;
  for (let i = 0; i < forestCount; i++) {
    const a = (i / forestCount) * Math.PI * 2 + (rand() - 0.5) * 0.09;
    // Keep front camera corridor (+Z) open so the initial view is completely unobstructed
    const frontOpen = Math.abs(Math.atan2(Math.sin(a - Math.PI * 0.5), Math.cos(a - Math.PI * 0.5)));
    if (frontOpen < 0.42 && rand() < 0.85) continue;

    const covePinch = 1.0 - Math.pow(Math.cos(a), 2.0) * 0.2;
    const dist = (17.2 + Math.pow(rand(), 0.78) * 18.5) * covePinch;
    const x = Math.cos(a) * dist;
    const z = Math.sin(a) * dist;
    const baseY = 0.15 + Math.max(0, (dist - 16.5) * 0.085);
    const scale = 0.72 + rand() * 0.88;
    treeSpecs.push({ x, y: baseY, z, scale, rotY: rand() * Math.PI * 2 });
  }

  const totalTrees = treeSpecs.length;
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, totalTrees);
  const tierInsts = tierGeos.map((g) => new THREE.InstancedMesh(g, snowPineMat, totalTrees));

  for (let i = 0; i < totalTrees; i++) {
    const spec = treeSpecs[i];
    dummy.position.set(spec.x, spec.y, spec.z);
    dummy.rotation.set(0, spec.rotY, 0);
    dummy.scale.set(spec.scale, spec.scale * (0.94 + (i % 5) * 0.04), spec.scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);
    for (const ti of tierInsts) {
      ti.setMatrixAt(i, dummy.matrix);
    }
  }

  trunkInst.instanceMatrix.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  group.add(trunkInst);
  for (const ti of tierInsts) {
    ti.instanceMatrix.needsUpdate = true;
    ti.computeBoundingSphere();
    group.add(ti);
  }
  disposables.push(trunkGeo, trunkMat, snowPineMat, ...tierGeos);

  // =========================================================================
  // 5. Two Cozy Warm-Windowed Winter Cabins Tucked Into the Snowy Woods
  // =========================================================================
  const rightCabin = createCozyWinterCabin();
  rightCabin.group.position.set(11.4, 0.35, -14.2);
  rightCabin.group.rotation.y = -0.55;
  rightCabin.group.scale.setScalar(1.05);
  group.add(rightCabin.group);
  disposables.push(...rightCabin.disposables);

  const leftCabin = createCozyWinterCabin();
  leftCabin.group.position.set(-12.2, 0.42, -16.8);
  leftCabin.group.rotation.y = 0.62;
  leftCabin.group.scale.setScalar(0.92);
  group.add(leftCabin.group);
  disposables.push(...leftCabin.disposables);

  const targetPrimary = new THREE.Color();
  const targetSecondary = new THREE.Color();
  const targetAurora = new THREE.Color();

  return {
    group,
    update(elapsed: number, delta: number, themeId: ThemeId, waveBoost = 0) {
      const palette = THEME_PALETTES[themeId];
      targetPrimary.setRGB(palette.primary[0], palette.primary[1], palette.primary[2]);
      targetSecondary.setRGB(palette.secondary[0], palette.secondary[1], palette.secondary[2]);
      targetAurora.setRGB(palette.auroraA[0], palette.auroraA[1], palette.auroraA[2]);
      const lerpAlpha = 1 - Math.exp(-3.6 * delta);

      lakeMat.uniforms.uTime.value = elapsed;
      lakeMat.uniforms.uPrimaryColor.value.lerp(targetPrimary, lerpAlpha);
      lakeMat.uniforms.uSecondaryColor.value.lerp(targetSecondary, lerpAlpha);
      lakeMat.uniforms.uAuroraColor.value.lerp(targetAurora, lerpAlpha);
      lakeMat.uniforms.uBoost.value = THREE.MathUtils.damp(
        lakeMat.uniforms.uBoost.value,
        waveBoost,
        5.0,
        delta
      );
    },
    dispose() {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
