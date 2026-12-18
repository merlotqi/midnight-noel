import * as THREE from 'three';
import { createSeededRandom, THEME_PALETTES, ThemeId } from '../utils/treeMath';
import { WishLanternData } from '../utils/wishes';

export interface LanternScreenProjection {
  id: string;
  x: number;
  y: number;
  visible: boolean;
}

export interface LanternsAndOrnamentsSystem {
  group: THREE.Group;
  getInteractableProxies: () => THREE.Object3D[];
  syncWishes: (wishes: WishLanternData[]) => void;
  setSelectedWishId: (id: string | null) => void;
  getWishScreenPosition: (
    id: string,
    camera: THREE.Camera,
    width: number,
    height: number
  ) => LanternScreenProjection | null;
  update: (elapsed: number, delta: number, themeId: ThemeId) => void;
  dispose: () => void;
}

interface LanternInstance {
  data: WishLanternData;
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  paperMat: THREE.ShaderMaterial;
  haloMat: THREE.SpriteMaterial;
  currentY: number;
  currentAngle: number;
  currentRadius: number;
  launchScale: number;
}

interface OrnamentInstance {
  group: THREE.Group;
  angle: number;
  radius: number;
  baseY: number;
  phase: number;
  coreMat: THREE.MeshStandardMaterial;
  glassMat: THREE.ShaderMaterial;
}

// Translucent blown-glass Fresnel shader for luminous ornaments (crisp rim glow on GPU & software WebGL)
const GLASS_ORNAMENT_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const GLASS_ORNAMENT_FRAG = /* glsl */ `
  uniform vec3 uRimColor;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    float ndv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 2.3);
    vec3 col = mix(uRimColor * 0.35, uRimColor * 1.45 + vec3(0.25), fresnel);
    float alpha = 0.1 + fresnel * 0.72;
    gl_FragColor = vec4(col, alpha);
  }
`;

// Warm backlit candlelit rice-paper lantern shader
const PAPER_LANTERN_VERT = /* glsl */ `
  varying float vHeight;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vHeight = clamp(position.y / 0.65, 0.0, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const PAPER_LANTERN_FRAG = /* glsl */ `
  uniform vec3 uWarmCore;
  uniform vec3 uOuterAmber;
  uniform float uIntensity;
  varying float vHeight;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    float ndv = clamp(abs(dot(normalize(vNormal), normalize(vViewDir))), 0.0, 1.0);
    // Brightest near inner candle flame at lower-middle third, warming to rich amber toward top & edges
    float flameGradient = exp(-pow((vHeight - 0.32) * 2.1, 2.0));
    vec3 col = mix(uOuterAmber, uWarmCore, clamp(flameGradient * 0.8 + ndv * 0.35, 0.0, 1.0));
    col *= uIntensity;
    // Subtle translucent paper edge glow
    float alpha = 0.84 + (1.0 - ndv) * 0.14;
    gl_FragColor = vec4(col, alpha);
  }
`;

export function createLanternsAndOrnamentsSystem(
  glowTexture: THREE.Texture,
  _isSoftwareGl: boolean
): LanternsAndOrnamentsSystem {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // =========================================================================
  // 1. Floating Translucent Glowing Ornaments (12 composite 4-part ornaments)
  // =========================================================================
  const ornamentShellGeo = new THREE.SphereGeometry(0.22, 22, 16);
  const ornamentCoreGeo = new THREE.OctahedronGeometry(0.072, 1);
  const ornamentCapGeo = new THREE.CylinderGeometry(0.052, 0.072, 0.075, 12);
  const ornamentLoopGeo = new THREE.TorusGeometry(0.042, 0.011, 8, 16);
  const brassMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#eab308'),
    metalness: 0.9,
    roughness: 0.22,
    envMapIntensity: 0.9,
  });
  disposables.push(ornamentShellGeo, ornamentCoreGeo, ornamentCapGeo, ornamentLoopGeo, brassMat);

  const rand = createSeededRandom(314159);
  const ornaments: OrnamentInstance[] = [];

  for (let i = 0; i < 12; i++) {
    const ornamentGroup = new THREE.Group();
    const glassMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uRimColor: { value: new THREE.Color('#fde68a') },
      },
      vertexShader: GLASS_ORNAMENT_VERT,
      fragmentShader: GLASS_ORNAMENT_FRAG,
    });
    const coreMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fffbeb'),
      emissive: new THREE.Color('#fbbf24'),
      emissiveIntensity: 1.85,
      roughness: 0.35,
      metalness: 0.1,
    });
    disposables.push(glassMat, coreMat);

    // Part 1: Translucent blown-glass Fresnel shell
    const shell = new THREE.Mesh(ornamentShellGeo, glassMat);
    shell.renderOrder = 4;
    // Part 2: Glowing inner filament jewel
    const core = new THREE.Mesh(ornamentCoreGeo, coreMat);
    // Part 3: Brushed brass crown cap
    const cap = new THREE.Mesh(ornamentCapGeo, brassMat);
    cap.position.y = 0.225;
    // Part 4: Brass hanging filigree ring
    const loop = new THREE.Mesh(ornamentLoopGeo, brassMat);
    loop.position.y = 0.285;

    ornamentGroup.add(core, shell, cap, loop);
    const scale = 0.78 + rand() * 0.42;
    ornamentGroup.scale.setScalar(scale);

    const hRatio = (i + 0.5) / 12;
    const baseY = 1.6 + hRatio * 6.2;
    const radius = 2.8 + (1 - hRatio) * 1.9 + (rand() - 0.5) * 0.65;
    const angle = (i / 12) * Math.PI * 2 + rand() * 0.4;

    group.add(ornamentGroup);
    ornaments.push({
      group: ornamentGroup,
      angle,
      radius,
      baseY,
      phase: rand() * Math.PI * 2,
      coreMat,
      glassMat,
    });
  }

  // =========================================================================
  // 2. Interactive Wishing Lanterns (Shared Geometries, Composite 4-Part Group)
  // =========================================================================
  const lanternProfile = [
    new THREE.Vector2(0.11, 0.0),
    new THREE.Vector2(0.15, 0.08),
    new THREE.Vector2(0.24, 0.26),
    new THREE.Vector2(0.26, 0.44),
    new THREE.Vector2(0.21, 0.58),
    new THREE.Vector2(0.08, 0.64),
    new THREE.Vector2(0.0, 0.65),
  ];
  const lanternBodyGeo = new THREE.LatheGeometry(lanternProfile, 18);
  const lanternRimBottomGeo = new THREE.TorusGeometry(0.115, 0.015, 8, 20);
  const lanternRimTopGeo = new THREE.TorusGeometry(0.16, 0.014, 8, 20);
  const flameGeo = new THREE.SphereGeometry(0.068, 10, 10);
  const hitSphereGeo = new THREE.SphereGeometry(0.62, 10, 10);

  const rimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#451a03'),
    metalness: 0.72,
    roughness: 0.42,
  });
  const flameMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#fffbeb'),
  });
  const hitProxyMat = new THREE.MeshBasicMaterial({
    visible: false,
  });

  disposables.push(
    lanternBodyGeo,
    lanternRimBottomGeo,
    lanternRimTopGeo,
    flameGeo,
    hitSphereGeo,
    rimMat,
    flameMat,
    hitProxyMat
  );

  const lanterns = new Map<string, LanternInstance>();
  let selectedWishId: string | null = null;

  function buildLanternInstance(wish: WishLanternData): LanternInstance {
    const lGroup = new THREE.Group();

    const paperMat = new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      uniforms: {
        uWarmCore: { value: new THREE.Color('#fff1c1') },
        uOuterAmber: { value: new THREE.Color('#d97706') },
        uIntensity: { value: 1.05 },
      },
      vertexShader: PAPER_LANTERN_VERT,
      fragmentShader: PAPER_LANTERN_FRAG,
    });

    // Part 1: Tapered backlit rice-paper lantern body (LatheGeometry)
    const body = new THREE.Mesh(lanternBodyGeo, paperMat);
    // Part 2: Bronze base wireframe rim
    const bottomRim = new THREE.Mesh(lanternRimBottomGeo, rimMat);
    bottomRim.rotation.x = Math.PI / 2;
    bottomRim.position.y = 0.01;
    // Part 3: Upper collar ring
    const topRim = new THREE.Mesh(lanternRimTopGeo, rimMat);
    topRim.rotation.x = Math.PI / 2;
    topRim.position.y = 0.6;
    // Part 4: Inner warm candle flame core
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.y = 0.14;

    // Soft additive ambient lantern aura
    const haloMat = new THREE.SpriteMaterial({
      map: glowTexture,
      color: new THREE.Color('#f59e0b'),
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.position.y = 0.32;
    halo.scale.set(2.1, 2.1, 1);

    // Invisible forgiving hit sphere for reliable clicks on moving lanterns
    const hitProxy = new THREE.Mesh(hitSphereGeo, hitProxyMat);
    hitProxy.position.y = 0.32;
    hitProxy.userData = { kind: 'lantern', wishId: wish.id };

    lGroup.add(body, bottomRim, topRim, flame, halo, hitProxy);
    group.add(lGroup);

    const startY = wish.isFreshLaunch ? 1.15 : wish.initialY;
    const startScale = wish.isFreshLaunch ? 0.25 : 0.92;

    return {
      data: wish,
      group: lGroup,
      hitProxy,
      paperMat,
      haloMat,
      currentY: startY,
      currentAngle: wish.angle,
      currentRadius: wish.radius,
      launchScale: startScale,
    };
  }

  const targetGlow = new THREE.Color();
  const targetOuterAmber = new THREE.Color();
  const targetOrnamentCore = new THREE.Color();
  const _projVec = new THREE.Vector3();

  return {
    group,
    getInteractableProxies() {
      const proxies: THREE.Object3D[] = [];
      lanterns.forEach((inst) => proxies.push(inst.hitProxy));
      return proxies;
    },
    syncWishes(wishes: WishLanternData[]) {
      const incomingIds = new Set(wishes.map((w) => w.id));
      for (const [id, inst] of lanterns.entries()) {
        if (!incomingIds.has(id)) {
          group.remove(inst.group);
          inst.paperMat.dispose();
          inst.haloMat.dispose();
          lanterns.delete(id);
        }
      }
      for (const wish of wishes) {
        if (!lanterns.has(wish.id)) {
          lanterns.set(wish.id, buildLanternInstance(wish));
        }
      }
    },
    setSelectedWishId(id: string | null) {
      selectedWishId = id;
    },
    getWishScreenPosition(
      id: string,
      camera: THREE.Camera,
      width: number,
      height: number
    ): LanternScreenProjection | null {
      const inst = lanterns.get(id);
      if (!inst) return null;
      _projVec.copy(inst.group.position);
      _projVec.y += 0.72;
      _projVec.project(camera);

      const visible = _projVec.z >= -1 && _projVec.z <= 1;
      const x = ((_projVec.x + 1) * 0.5) * width;
      const y = ((-_projVec.y + 1) * 0.5) * height;
      return { id, x, y, visible };
    },
    update(elapsed: number, delta: number, themeId: ThemeId) {
      const dt = Math.min(delta, 0.05);
      const palette = THEME_PALETTES[themeId];
      targetGlow.set(palette.lanternGlow);
      targetOuterAmber.set(palette.accentHex);
      targetOrnamentCore.setRGB(palette.primary[0], palette.primary[1], palette.primary[2]);
      const cAlpha = 1 - Math.exp(-3.8 * dt);

      // Animate suspended translucent glass ornaments
      for (let i = 0; i < ornaments.length; i++) {
        const o = ornaments[i];
        const orbit = o.angle + elapsed * 0.09;
        const bob = Math.sin(elapsed * 1.15 + o.phase) * 0.24;
        o.group.position.set(
          Math.cos(orbit) * o.radius,
          o.baseY + bob,
          Math.sin(orbit) * o.radius
        );
        o.group.rotation.y = elapsed * 0.5 + o.phase;
        o.coreMat.emissive.lerp(targetOrnamentCore, cAlpha);
        o.glassMat.uniforms.uRimColor.value.lerp(targetGlow, cAlpha);
      }

      // Animate floating wishing lanterns rising gracefully into the midnight sky
      lanterns.forEach((inst) => {
        const isSelected = inst.data.id === selectedWishId;
        inst.launchScale = THREE.MathUtils.damp(inst.launchScale, 0.92, 3.2, dt);

        const speedFactor = isSelected ? 0.14 : 1.0;
        const riseRate = inst.currentY < 3.4 && inst.data.isFreshLaunch ? 0.65 : inst.data.riseSpeed;
        inst.currentY += riseRate * speedFactor * dt;

        if (inst.currentY > 12.2) {
          inst.currentY = 1.05;
          inst.launchScale = 0.25;
        }

        inst.currentAngle += 0.052 * speedFactor * dt;
        const swayX = Math.sin(elapsed * 0.85 + inst.data.swayPhase) * 0.24;
        const swayZ = Math.cos(elapsed * 0.72 + inst.data.swayPhase) * 0.24;
        const altitudeRadius = inst.currentRadius + (inst.currentY - 3.0) * 0.14;

        inst.group.position.set(
          Math.cos(inst.currentAngle) * altitudeRadius + swayX,
          inst.currentY,
          Math.sin(inst.currentAngle) * altitudeRadius + swayZ
        );

        inst.group.rotation.z = Math.sin(elapsed * 1.2 + inst.data.swayPhase) * 0.055;
        inst.group.rotation.x = Math.cos(elapsed * 1.05 + inst.data.swayPhase) * 0.045;

        const targetScale = inst.launchScale * (isSelected ? 1.24 : 1.0);
        inst.group.scale.setScalar(targetScale);

        const flicker = 0.93 + Math.sin(elapsed * 6.5 + inst.data.swayPhase * 3.0) * 0.07;
        inst.paperMat.uniforms.uOuterAmber.value.lerp(targetOuterAmber, cAlpha * 0.45);
        inst.paperMat.uniforms.uIntensity.value = (isSelected ? 1.32 : 1.02) * flicker;
        inst.haloMat.color.lerp(targetGlow, cAlpha * 0.5);
        inst.haloMat.opacity = (isSelected ? 0.82 : 0.52) * flicker;
      });
    },
    dispose() {
      lanterns.forEach((inst) => {
        inst.paperMat.dispose();
        inst.haloMat.dispose();
      });
      lanterns.clear();
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
