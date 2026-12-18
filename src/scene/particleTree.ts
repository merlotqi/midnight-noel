import * as THREE from 'three';
import {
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
  dispose: () => void;
}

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
  attribute float aSize;
  attribute float aPhase;
  attribute float aHeight;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vBoost;

  mat2 rot2(float a) {
    float c = cos(a);
    float s = sin(a);
    return mat2(c, -s, s, c);
  }

  void main() {
    // 1. Entrance swirl assembly (0 -> 1)
    float introEase = smoothstep(0.0, 1.0, uAssembly);
    float swirlAngle = (1.0 - introEase) * 5.2;
    vec3 treePos = mix(aIntroPos, position, introEase);
    treePos.xz = rot2(swirlAngle) * treePos.xz;

    // Gentle living tree breathing & slow rotation
    float treeSpin = uTime * 0.16;
    treePos.xz = rot2(treeSpin) * treePos.xz;
    treePos.y += sin(uTime * 1.4 + aPhase) * 0.04 * introEase;

    // 2. Galaxy vortex target with differential orbital spin
    vec3 galaxyPos = aGalaxyPos;
    float gRadius = length(galaxyPos.xz);
    float gSpin = uTime * (0.28 + 0.55 / (1.0 + gRadius * 0.45));
    vec3 gCentered = galaxyPos - vec3(0.0, 4.5, 0.0);
    gCentered.xz = rot2(gSpin) * gCentered.xz;
    galaxyPos = gCentered + vec3(0.0, 4.5, 0.0);

    // 3. Smooth spiral morph between Tree and Galaxy
    float morphEase = smoothstep(0.0, 1.0, uMorph);
    vec3 finalPos = mix(treePos, galaxyPos, morphEase);
    // Mid-transition ethereal spiral arc lift
    float midArc = sin(morphEase * 3.14159265);
    finalPos.xz = rot2(midArc * 1.85) * finalPos.xz;
    finalPos.y += midArc * 0.55 * sin(aPhase);

    // Mirror below frozen ice surface when rendering lake reflection pass
    if (uMirror > 0.5) {
      finalPos.y = -finalPos.y * 0.82 - 0.08;
      // Subtle icy ripple distortion on reflection
      finalPos.x += sin(finalPos.y * 3.0 + uTime * 1.8) * 0.06;
      finalPos.z += cos(finalPos.y * 2.6 + uTime * 1.5) * 0.06;
    }

    // 4. Shimmer wave rippling bottom -> top on click
    float waveDist = abs(aHeight - uWaveProgress);
    float waveBoost = smoothstep(0.24, 0.0, waveDist) * step(-0.2, uWaveProgress) * step(uWaveProgress, 1.45);
    // Outward sparkle pulse as the wave passes
    finalPos.xz *= 1.0 + waveBoost * 0.12;

    // Select palette color based on particle slot
    vec3 baseCol = uColorPrimary;
    if (aColorSlot > 2.5) {
      baseCol = uColorAccent;
    } else if (aColorSlot > 1.5) {
      baseCol = uColorHighlight;
    } else if (aColorSlot > 0.5) {
      baseCol = uColorSecondary;
    }

    float twinkle = 0.62 + 0.38 * sin(uTime * 2.8 + aPhase * 3.0);
    // Lift color toward warm incandescent white during shimmer wave
    vColor = mix(baseCol, vec3(1.0, 0.96, 0.84), waveBoost * 0.72);
    vBoost = waveBoost;

    // Slightly lower per-particle alpha in Galaxy mode so spiral arms stay vivid and never clip to white
    float modeAlpha = mix(0.66, 0.48, morphEase);
    float mirrorFade = uMirror > 0.5 ? (0.48 * exp(-aHeight * 0.95)) : 1.0;
    vAlpha = (modeAlpha * (0.65 + 0.35 * twinkle) + waveBoost * 0.45) * introEase * mirrorFade;

    vec4 mvPos = modelViewMatrix * vec4(finalPos, 1.0);
    float modeSize = mix(1.0, 0.76, morphEase);
    float pointScale = aSize * modeSize * (1.0 + waveBoost * 0.75) * (uMirror > 0.5 ? 1.28 : 1.0);
    gl_PointSize = clamp(pointScale * uPixelRatio * (86.0 / max(1.0, -mvPos.z)), 1.4, 24.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const TREE_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uSprite;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vBoost;

  void main() {
    vec4 tex = texture2D(uSprite, gl_PointCoord);
    float a = tex.a * vAlpha;
    if (a < 0.012) discard;
    vec3 col = vColor * (0.96 + vBoost * 0.75);
    gl_FragColor = vec4(col, a);
  }
`;

/**
 * Creates a composite 5-part sculpted 3D Christmas star topper (ExtrudeGeometry star,
 * faceted brass medallion, concentric filigree halo ring, and volumetric flare sprites).
 */
function createCompositeStarTopper(starFlareTexture: THREE.Texture, glowTexture: THREE.Texture): {
  starGroup: THREE.Group;
  starMaterial: THREE.MeshStandardMaterial;
  haloRingMaterial: THREE.MeshStandardMaterial;
  flareSprite: THREE.Sprite;
  coreSprite: THREE.Sprite;
  disposables: Array<{ dispose: () => void }>;
} {
  const starGroup = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // Part 1: Sculpted 8-point beveled star silhouette via ExtrudeGeometry
  const starShape = new THREE.Shape();
  const points = 8;
  for (let i = 0; i < points * 2; i++) {
    const angle = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const isMajor = i % 4 === 0;
    const isMinorTip = i % 2 === 0 && !isMajor;
    const radius = isMajor ? 0.56 : isMinorTip ? 0.34 : 0.14;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) starShape.moveTo(x, y);
    else starShape.lineTo(x, y);
  }
  starShape.closePath();

  const starGeo = new THREE.ExtrudeGeometry(starShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.032,
    bevelSegments: 2,
  });
  starGeo.center();

  const starMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fde68a'),
    emissive: new THREE.Color('#f59e0b'),
    emissiveIntensity: 1.5,
    metalness: 0.88,
    roughness: 0.16,
  });
  const starMesh = new THREE.Mesh(starGeo, starMaterial);
  starGroup.add(starMesh);
  disposables.push(starGeo, starMaterial);

  // Part 2: Crossed perpendicular star blades for full 360-degree 3D silhouette
  const crossMesh = new THREE.Mesh(starGeo, starMaterial);
  crossMesh.rotation.y = Math.PI / 2;
  crossMesh.scale.set(0.84, 0.84, 0.84);
  starGroup.add(crossMesh);

  // Part 3: Faceted central jewel core (contrasting matte/glow finish)
  const coreGeo = new THREE.OctahedronGeometry(0.16, 0);
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color('#fffbeb'),
    emissiveIntensity: 2.2,
    metalness: 0.15,
    roughness: 0.45,
  });
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  starGroup.add(coreMesh);
  disposables.push(coreGeo, coreMat);

  // Part 4: Delicate spun-gold filigree orbital halo ring
  const haloGeo = new THREE.TorusGeometry(0.68, 0.014, 12, 48);
  const haloRingMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fbbf24'),
    emissive: new THREE.Color('#f59e0b'),
    emissiveIntensity: 0.9,
    metalness: 0.92,
    roughness: 0.22,
  });
  const haloMesh = new THREE.Mesh(haloGeo, haloRingMaterial);
  haloMesh.rotation.x = Math.PI * 0.22;
  starGroup.add(haloMesh);
  disposables.push(haloGeo, haloRingMaterial);

  // Part 5: Volumetric optical flare & warm radial aura sprites
  const flareMat = new THREE.SpriteMaterial({
    map: starFlareTexture,
    color: new THREE.Color('#fde68a'),
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const flareSprite = new THREE.Sprite(flareMat);
  flareSprite.scale.set(3.4, 3.4, 1);
  starGroup.add(flareSprite);
  disposables.push(flareMat);

  const glowMat = new THREE.SpriteMaterial({
    map: glowTexture,
    color: new THREE.Color('#fbbf24'),
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const coreSprite = new THREE.Sprite(glowMat);
  coreSprite.scale.set(2.2, 2.2, 1);
  starGroup.add(coreSprite);
  disposables.push(glowMat);

  return { starGroup, starMaterial, haloRingMaterial, flareSprite, coreSprite, disposables };
}

export function createParticleTreeSystem(
  glowTexture: THREE.Texture,
  starFlareTexture: THREE.Texture,
  pixelRatio: number,
  skipIntro = false
): ParticleTreeSystem {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const particleCount = 4800;
  const buffers = generateTreeParticles(particleCount);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(buffers.treePositions, 3));
  geometry.setAttribute('aGalaxyPos', new THREE.BufferAttribute(buffers.galaxyPositions, 3));
  geometry.setAttribute('aIntroPos', new THREE.BufferAttribute(buffers.introPositions, 3));
  geometry.setAttribute('aColorSlot', new THREE.BufferAttribute(buffers.colorMixIndices, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(buffers.sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(buffers.phases, 1));
  geometry.setAttribute('aHeight', new THREE.BufferAttribute(buffers.heights, 1));
  disposables.push(geometry);

  const initPalette = THEME_PALETTES['classic-gold'];

  const makeMaterial = (isMirror: boolean) =>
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

  const treeMaterial = makeMaterial(false);
  const mirrorMaterial = makeMaterial(true);
  disposables.push(treeMaterial, mirrorMaterial);

  const treePoints = new THREE.Points(geometry, treeMaterial);
  treePoints.frustumCulled = false;
  treePoints.renderOrder = 3;
  group.add(treePoints);

  // Mirrored underwater/sub-ice reflection of the glowing particle tree
  const mirrorPoints = new THREE.Points(geometry, mirrorMaterial);
  mirrorPoints.frustumCulled = false;
  mirrorPoints.renderOrder = 1;
  group.add(mirrorPoints);

  // Composite 3D tree-topper Star
  const starRig = createCompositeStarTopper(starFlareTexture, glowTexture);
  starRig.starGroup.position.set(0, TREE_BASE_Y + TREE_HEIGHT + 0.32, 0);
  group.add(starRig.starGroup);
  disposables.push(...starRig.disposables);

  // Dedicated warm point light inside the tree that responds to theme & shimmer waves
  const treeLight = new THREE.PointLight('#fbbf24', 18, 22, 1.5);
  treeLight.position.set(0, 3.6, 0);
  group.add(treeLight);

  // Invisible conical raycast proxy for effortless click-to-light-up on the tree
  const hitGeo = new THREE.ConeGeometry(TREE_MAX_RADIUS * 1.06, TREE_HEIGHT + 0.9, 16, 1);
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
    update(elapsed: number, delta: number, themeId: ThemeId, mode: TreeMode) {
      // Smooth entrance swirl assembly (~2.7s)
      if (assemblyProgress < 1.0) {
        assemblyProgress = Math.min(1.0, assemblyProgress + delta * 0.37);
      }

      // Smooth damped Tree <-> Galaxy morph
      const morphTarget = mode === 'galaxy' ? 1.0 : 0.0;
      morphProgress = THREE.MathUtils.damp(morphProgress, morphTarget, 3.4, delta);

      // Update upward shimmer light wave
      if (waveActive) {
        waveProgress += delta * 1.15;
        if (waveProgress > 1.55) {
          waveActive = false;
          waveProgress = -1.0;
        }
      }

      // Smoothly transition theme colors
      const palette = THEME_PALETTES[themeId];
      targetPrimary.setRGB(palette.primary[0], palette.primary[1], palette.primary[2]);
      targetSecondary.setRGB(palette.secondary[0], palette.secondary[1], palette.secondary[2]);
      targetHighlight.setRGB(palette.highlight[0], palette.highlight[1], palette.highlight[2]);
      targetAccent.setRGB(palette.accent[0], palette.accent[1], palette.accent[2]);
      targetStar.set(palette.starColor);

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

      // Animate radiant pulsing Star (glides from treetop to cosmic galaxy core)
      const starTargetY = THREE.MathUtils.lerp(TREE_BASE_Y + TREE_HEIGHT + 0.34, 4.5, morphProgress);
      const introScale = THREE.MathUtils.smoothstep(assemblyProgress, 0.52, 1.0);
      const pulse = 1.0 + Math.sin(elapsed * 2.6) * 0.08;
      const starWaveBoost = waveActive && waveProgress > 0.78 ? Math.max(0, 1 - Math.abs(waveProgress - 1.0) * 3.5) : 0;

      starRig.starGroup.position.y = starTargetY + Math.sin(elapsed * 1.8) * 0.06;
      starRig.starGroup.rotation.y = elapsed * 0.55;
      starRig.starGroup.scale.setScalar(introScale * (pulse + starWaveBoost * 0.4));

      starRig.starMaterial.color.lerp(targetStar, cAlpha);
      starRig.starMaterial.emissive.lerp(targetPrimary, cAlpha);
      starRig.starMaterial.emissiveIntensity = 1.45 + Math.sin(elapsed * 2.6) * 0.3 + starWaveBoost * 1.8;
      starRig.haloRingMaterial.color.lerp(targetPrimary, cAlpha);
      starRig.haloRingMaterial.emissive.lerp(targetPrimary, cAlpha);
      (starRig.flareSprite.material as THREE.SpriteMaterial).color.lerp(targetStar, cAlpha);
      (starRig.coreSprite.material as THREE.SpriteMaterial).color.lerp(targetPrimary, cAlpha);
      const flareScale = (3.2 + Math.sin(elapsed * 2.6) * 0.45 + starWaveBoost * 1.8) * introScale;
      starRig.flareSprite.scale.set(flareScale, flareScale, 1);

      // Modulate central warm tree light
      treeLight.color.lerp(targetPrimary, cAlpha);
      treeLight.intensity = (16 + Math.sin(elapsed * 2.1) * 2.0 + (waveActive ? 14 : 0)) * introScale;
    },
    dispose() {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
