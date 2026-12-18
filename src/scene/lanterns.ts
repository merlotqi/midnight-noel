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
  flameSpriteMat: THREE.SpriteMaterial;
  currentY: number;
  currentAngle: number;
  currentRadius: number;
  launchScale: number;
  trailTimer: number;
}

// Organic backlit rice-paper sky lantern shader with warm candle core & natural sky fade
const ORGANIC_LANTERN_VERT = /* glsl */ `
  varying float vHeight;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying float vCamDist;
  varying float vWorldY;

  void main() {
    vHeight = clamp(position.y / 0.62, 0.0, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldY = worldPos.y;
    vec4 mvPos = viewMatrix * worldPos;
    vCamDist = -mvPos.z;
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const ORGANIC_LANTERN_FRAG = /* glsl */ `
  uniform vec3 uCandleCore;
  uniform vec3 uWarmPaper;
  uniform vec3 uDeepAmber;
  uniform vec3 uSkyFogColor;
  uniform float uIntensity;
  uniform float uFlicker;

  varying float vHeight;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying float vCamDist;
  varying float vWorldY;

  void main() {
    float ndv = clamp(abs(dot(normalize(vNormal), normalize(vViewDir))), 0.0, 1.0);

    float lowerGlow = exp(-pow((vHeight - 0.24) * 2.25, 2.0));
    float upperAmber = smoothstep(0.35, 0.98, vHeight);

    vec3 col = mix(uWarmPaper, uDeepAmber, upperAmber * 0.68);
    col = mix(col, uCandleCore, clamp(lowerGlow * 0.88 * (0.45 + 0.55 * ndv), 0.0, 1.0));
    col += uWarmPaper * pow(1.0 - ndv, 2.0) * 0.16;
    col *= uIntensity * uFlicker;

    // Gentle atmospheric distance & altitude fade into midnight sky
    float distFade = smoothstep(38.0, 12.0, vCamDist);
    float altFade = smoothstep(14.5, 9.2, vWorldY);
    float atmoMix = 1.0 - (0.35 + 0.65 * distFade * altFade);
    col = mix(col, uSkyFogColor, clamp(atmoMix * 0.55, 0.0, 0.65));

    float alpha = clamp((0.88 + 0.12 * lowerGlow) * (0.45 + 0.55 * distFade * altFade), 0.12, 0.97);
    gl_FragColor = vec4(col, alpha);
  }
`;

const STARDUST_WAKE_VERT = /* glsl */ `
  uniform float uPixelRatio;
  attribute float aSize;
  attribute float aAlpha;
  varying float vAlpha;

  void main() {
    vAlpha = aAlpha;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(aSize * uPixelRatio * (110.0 / max(1.0, -mvPos.z)), 1.0, 18.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const STARDUST_WAKE_FRAG = /* glsl */ `
  uniform sampler2D uSprite;
  uniform vec3 uColor;
  varying float vAlpha;

  void main() {
    vec4 tex = texture2D(uSprite, gl_PointCoord);
    float a = tex.a * vAlpha;
    if (a < 0.015) discard;
    gl_FragColor = vec4(uColor * 1.32, a);
  }
`;

export function createLanternsAndOrnamentsSystem(
  glowTexture: THREE.Texture,
  _isSoftwareGl: boolean,
  pixelRatio = 1
): LanternsAndOrnamentsSystem {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // =========================================================================
  // 1. Organic Warm Sky Wishing Lanterns (zero foreground ornament clutter)
  // =========================================================================
  const lanternProfile = [
    new THREE.Vector2(0.085, 0.0),
    new THREE.Vector2(0.14, 0.05),
    new THREE.Vector2(0.205, 0.17),
    new THREE.Vector2(0.25, 0.32),
    new THREE.Vector2(0.245, 0.45),
    new THREE.Vector2(0.205, 0.55),
    new THREE.Vector2(0.13, 0.61),
    new THREE.Vector2(0.04, 0.635),
    new THREE.Vector2(0.0, 0.64),
  ];
  const lanternBodyGeo = new THREE.LatheGeometry(lanternProfile, 24);
  const hitSphereGeo = new THREE.SphereGeometry(0.68, 10, 10);
  const hitProxyMat = new THREE.MeshBasicMaterial({ visible: false });
  disposables.push(lanternBodyGeo, hitSphereGeo, hitProxyMat);

  // =========================================================================
  // 2. Sweeping Golden Stardust Arc Trail Behind Ascending Lanterns
  // =========================================================================
  const MAX_WAKE = 380;
  const wakePos = new Float32Array(MAX_WAKE * 3);
  const wakeVel = new Float32Array(MAX_WAKE * 3);
  const wakeLife = new Float32Array(MAX_WAKE);
  const wakeMaxLife = new Float32Array(MAX_WAKE);
  const wakeSize = new Float32Array(MAX_WAKE);
  const wakeAlpha = new Float32Array(MAX_WAKE);
  let wakeCursor = 0;

  // Pre-seed a graceful curving golden stardust arc sweeping from the left of the tree base up into the night sky
  const rand = createSeededRandom(202612);
  const seedArcCount = 175;
  for (let i = 0; i < seedArcCount; i++) {
    const t = i / seedArcCount; // 0 = near base of tree -> 1 = near hero left sky lantern
    const i3 = i * 3;
    // Graceful S-curve swooping left and upward matching the iconic golden ribbon trail in the reference
    const curveX = -1.8 - Math.sin(t * Math.PI * 0.92) * 5.2 - t * 1.4;
    const curveY = 1.05 + Math.pow(t, 0.95) * 5.4 + Math.sin(t * Math.PI * 2.1) * 0.45;
    const curveZ = 1.2 + Math.sin(t * Math.PI) * 1.6 - t * 2.2;

    const spread = 0.08 + (1 - t) * 0.28;
    wakePos[i3] = curveX + (rand() - 0.5) * spread;
    wakePos[i3 + 1] = curveY + (rand() - 0.5) * spread;
    wakePos[i3 + 2] = curveZ + (rand() - 0.5) * spread;

    wakeVel[i3] = (rand() - 0.5) * 0.06;
    wakeVel[i3 + 1] = 0.06 + rand() * 0.08;
    wakeVel[i3 + 2] = (rand() - 0.5) * 0.06;

    // Long initial shimmer life so the swooping arc is immediately visible and gently drifts away
    const maxL = 5.5 + rand() * 4.5;
    wakeMaxLife[i] = maxL;
    wakeLife[i] = maxL * (0.45 + t * 0.55);
    wakeSize[i] = 0.6 + Math.pow(rand(), 1.5) * 1.2;
    wakeAlpha[i] = 0.72 * (0.4 + 0.6 * t);
  }
  wakeCursor = seedArcCount % MAX_WAKE;

  const wakeGeo = new THREE.BufferGeometry();
  const wakePosAttr = new THREE.BufferAttribute(wakePos, 3);
  const wakeSizeAttr = new THREE.BufferAttribute(wakeSize, 1);
  const wakeAlphaAttr = new THREE.BufferAttribute(wakeAlpha, 1);
  wakePosAttr.setUsage(THREE.DynamicDrawUsage);
  wakeAlphaAttr.setUsage(THREE.DynamicDrawUsage);
  wakeGeo.setAttribute('position', wakePosAttr);
  wakeGeo.setAttribute('aSize', wakeSizeAttr);
  wakeGeo.setAttribute('aAlpha', wakeAlphaAttr);

  const initPalette = THEME_PALETTES['classic-gold'];
  const wakeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uPixelRatio: { value: pixelRatio },
      uSprite: { value: glowTexture },
      uColor: { value: new THREE.Color(...initPalette.primary) },
    },
    vertexShader: STARDUST_WAKE_VERT,
    fragmentShader: STARDUST_WAKE_FRAG,
  });
  const wakePoints = new THREE.Points(wakeGeo, wakeMat);
  wakePoints.frustumCulled = false;
  wakePoints.renderOrder = 5;
  group.add(wakePoints);
  disposables.push(wakeGeo, wakeMat);

  function emitWakeSparkles(origin: THREE.Vector3, count: number, wide = false) {
    for (let k = 0; k < count; k++) {
      const idx = wakeCursor;
      wakeCursor = (wakeCursor + 1) % MAX_WAKE;
      const i3 = idx * 3;
      const spread = wide ? 0.24 : 0.1;
      wakePos[i3] = origin.x + (Math.random() - 0.5) * spread;
      wakePos[i3 + 1] = origin.y - 0.08 + (Math.random() - 0.5) * spread;
      wakePos[i3 + 2] = origin.z + (Math.random() - 0.5) * spread;

      wakeVel[i3] = (Math.random() - 0.5) * 0.24;
      wakeVel[i3 + 1] = -0.12 - Math.random() * 0.18;
      wakeVel[i3 + 2] = (Math.random() - 0.5) * 0.24;

      const maxL = wide ? 2.4 + Math.random() * 1.8 : 1.5 + Math.random() * 1.4;
      wakeMaxLife[idx] = maxL;
      wakeLife[idx] = maxL;
      wakeSize[idx] = 0.55 + Math.random() * 1.05;
      wakeAlpha[idx] = 0.85;
    }
  }

  const lanterns = new Map<string, LanternInstance>();
  let selectedWishId: string | null = null;

  function buildLanternInstance(wish: WishLanternData): LanternInstance {
    const lGroup = new THREE.Group();

    const paperMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: true,
      side: THREE.DoubleSide,
      uniforms: {
        uCandleCore: { value: new THREE.Color('#fff9e2') },
        uWarmPaper: { value: new THREE.Color('#fbbf24') },
        uDeepAmber: { value: new THREE.Color('#b45309') },
        uSkyFogColor: { value: new THREE.Color('#081426') },
        uIntensity: { value: 1.06 },
        uFlicker: { value: 1.0 },
      },
      vertexShader: ORGANIC_LANTERN_VERT,
      fragmentShader: ORGANIC_LANTERN_FRAG,
    });

    const body = new THREE.Mesh(lanternBodyGeo, paperMat);
    body.renderOrder = 4;

    const flameSpriteMat = new THREE.SpriteMaterial({
      map: glowTexture,
      color: new THREE.Color('#fff7d6'),
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const flameSprite = new THREE.Sprite(flameSpriteMat);
    flameSprite.position.y = 0.14;
    flameSprite.scale.set(0.42, 0.42, 1);
    flameSprite.renderOrder = 5;

    const haloMat = new THREE.SpriteMaterial({
      map: glowTexture,
      color: new THREE.Color('#f59e0b'),
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.position.y = 0.28;
    halo.scale.set(1.85, 1.85, 1);
    halo.renderOrder = 3;

    const hitProxy = new THREE.Mesh(hitSphereGeo, hitProxyMat);
    hitProxy.position.y = 0.31;
    hitProxy.userData = { kind: 'lantern', wishId: wish.id };

    lGroup.add(body, flameSprite, halo, hitProxy);
    group.add(lGroup);

    const startY = wish.isFreshLaunch ? 1.15 : wish.initialY;
    const startScale = wish.isFreshLaunch ? 0.28 : 0.96;

    return {
      data: wish,
      group: lGroup,
      hitProxy,
      paperMat,
      haloMat,
      flameSpriteMat,
      currentY: startY,
      currentAngle: wish.angle,
      currentRadius: wish.radius,
      launchScale: startScale,
      trailTimer: 0,
    };
  }

  const targetGlow = new THREE.Color();
  const targetOuterAmber = new THREE.Color();
  const targetPrimary = new THREE.Color();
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
          inst.flameSpriteMat.dispose();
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
      targetPrimary.setRGB(palette.primary[0], palette.primary[1], palette.primary[2]);
      const cAlpha = 1 - Math.exp(-3.6 * dt);

      wakeMat.uniforms.uColor.value.lerp(targetPrimary, cAlpha);

      lanterns.forEach((inst) => {
        const isSelected = inst.data.id === selectedWishId;
        inst.launchScale = THREE.MathUtils.damp(inst.launchScale, 0.96, 3.2, dt);

        const speedFactor = isSelected ? 0.14 : 1.0;
        const riseRate = inst.currentY < 4.2 && inst.data.isFreshLaunch ? 0.78 : inst.data.riseSpeed;
        inst.currentY += riseRate * speedFactor * dt;

        if (inst.currentY > 13.8) {
          inst.currentY = 1.15;
          inst.launchScale = 0.25;
        }

        inst.currentAngle += 0.044 * speedFactor * dt;
        const swayX = Math.sin(elapsed * 0.75 + inst.data.swayPhase) * 0.26;
        const swayZ = Math.cos(elapsed * 0.62 + inst.data.swayPhase) * 0.24;
        const altitudeRadius = inst.currentRadius + (inst.currentY - 3.0) * 0.16;

        inst.group.position.set(
          Math.cos(inst.currentAngle) * altitudeRadius + swayX,
          inst.currentY,
          Math.sin(inst.currentAngle) * altitudeRadius + swayZ
        );

        inst.group.rotation.z = Math.sin(elapsed * 1.1 + inst.data.swayPhase) * 0.05;
        inst.group.rotation.x = Math.cos(elapsed * 0.95 + inst.data.swayPhase) * 0.04;

        const targetScale = inst.launchScale * (isSelected ? 1.24 : 1.0);
        inst.group.scale.setScalar(targetScale);

        // Emit golden stardust trail behind freshly released or rising lanterns
        inst.trailTimer += dt;
        const emitInterval = inst.data.isFreshLaunch ? 0.032 : 0.12;
        if (inst.trailTimer >= emitInterval && inst.currentY < 9.5) {
          inst.trailTimer = 0;
          emitWakeSparkles(inst.group.position, inst.data.isFreshLaunch ? 3 : 1, inst.data.isFreshLaunch);
        }

        const flicker =
          0.93 +
          Math.sin(elapsed * 5.6 + inst.data.swayPhase * 3.0) * 0.045 +
          Math.sin(elapsed * 10.8 + inst.data.swayPhase) * 0.025;
        const altFade = THREE.MathUtils.smoothstep(14.0 - inst.currentY, 0.4, 4.4);

        inst.paperMat.uniforms.uWarmPaper.value.lerp(targetGlow, cAlpha * 0.45);
        inst.paperMat.uniforms.uDeepAmber.value.lerp(targetOuterAmber, cAlpha * 0.45);
        inst.paperMat.uniforms.uIntensity.value = isSelected ? 1.32 : 1.06;
        inst.paperMat.uniforms.uFlicker.value = flicker;

        inst.haloMat.color.lerp(targetGlow, cAlpha * 0.5);
        inst.haloMat.opacity = (isSelected ? 0.68 : 0.38) * flicker * altFade;
        inst.flameSpriteMat.opacity = (isSelected ? 1.0 : 0.85) * flicker * altFade;
      });

      // Update curving golden stardust wake particles
      for (let i = 0; i < MAX_WAKE; i++) {
        if (wakeLife[i] <= 0) {
          wakeAlpha[i] = 0;
          continue;
        }
        wakeLife[i] -= dt;
        const t = Math.max(0, wakeLife[i] / Math.max(0.01, wakeMaxLife[i]));
        const i3 = i * 3;
        wakePos[i3] += wakeVel[i3] * dt;
        wakePos[i3 + 1] += wakeVel[i3 + 1] * dt;
        wakePos[i3 + 2] += wakeVel[i3 + 2] * dt;
        wakeVel[i3] *= 0.985;
        wakeVel[i3 + 1] *= 0.985;
        wakeVel[i3 + 2] *= 0.985;
        wakeAlpha[i] = t * (0.65 + 0.35 * Math.sin(elapsed * 4.0 + i * 0.7)) * 0.82;
      }
      wakePosAttr.needsUpdate = true;
      wakeSizeAttr.needsUpdate = true;
      wakeAlphaAttr.needsUpdate = true;
    },
    dispose() {
      lanterns.forEach((inst) => {
        inst.paperMat.dispose();
        inst.haloMat.dispose();
        inst.flameSpriteMat.dispose();
      });
      lanterns.clear();
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
