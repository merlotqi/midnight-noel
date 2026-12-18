import * as THREE from 'three';
import { createSeededRandom, THEME_PALETTES, ThemeId } from '../utils/treeMath';

export interface WinterEnvironmentSystem {
  group: THREE.Group;
  update: (elapsed: number, delta: number, themeId: ThemeId) => void;
  dispose: () => void;
}

export function createWinterEnvironment(
  iceTextures: { bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture },
  glowTexture: THREE.Texture
): WinterEnvironmentSystem {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Reflective Dark Frozen Lake Plane (deep obsidian midnight ice that lets our live
  // mirrored particle tree & warm golden glow shimmer authentically beneath the ice)
  const lakeGeo = new THREE.CircleGeometry(46, 64);
  const lakeMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#040814'),
    roughness: 0.22,
    metalness: 0.12,
    envMapIntensity: 0.12,
    roughnessMap: iceTextures.roughnessMap,
    bumpMap: iceTextures.bumpMap,
    bumpScale: 0.04,
    clearcoat: 0.65,
    clearcoatRoughness: 0.22,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  });
  const lakeMesh = new THREE.Mesh(lakeGeo, lakeMat);
  lakeMesh.rotation.x = -Math.PI / 2;
  lakeMesh.position.y = 0.0;
  lakeMesh.renderOrder = 2;
  group.add(lakeMesh);
  disposables.push(lakeGeo, lakeMat);

  // Deep midnight lake abyss underneath to keep contrast rich below the mirrored reflection
  const abyssGeo = new THREE.CircleGeometry(54, 48);
  const abyssMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#02050c'),
    depthWrite: true,
  });
  const abyssMesh = new THREE.Mesh(abyssGeo, abyssMat);
  abyssMesh.rotation.x = -Math.PI / 2;
  abyssMesh.position.y = -8.5;
  abyssMesh.renderOrder = 0;
  group.add(abyssMesh);
  disposables.push(abyssGeo, abyssMat);

  // 2. Soft Radial Ground Pool Glow directly under the Christmas Tree (contact grounding)
  const groundGlowGeo = new THREE.PlaneGeometry(14.5, 14.5);
  const groundGlowMat = new THREE.MeshBasicMaterial({
    map: glowTexture,
    color: new THREE.Color('#f59e0b'),
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const groundGlow = new THREE.Mesh(groundGlowGeo, groundGlowMat);
  groundGlow.rotation.x = -Math.PI / 2;
  groundGlow.position.y = 0.025;
  groundGlow.renderOrder = 2;
  group.add(groundGlow);
  disposables.push(groundGlowGeo, groundGlowMat);

  // 3. Natural Distant Snowy Shoreline Ring & Perimeter Evergreen Grove (no floating void edges)
  const shorePoints: THREE.Vector2[] = [
    new THREE.Vector2(17.5, -0.05),
    new THREE.Vector2(21.0, 0.25),
    new THREE.Vector2(27.0, 1.35),
    new THREE.Vector2(36.0, 2.8),
    new THREE.Vector2(47.0, 1.9),
  ];
  const shoreGeo = new THREE.LatheGeometry(shorePoints, 64);
  // Gently undulate shoreline ridge heights organically
  const posAttr = shoreGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    if (y > 0.1) {
      const angle = Math.atan2(z, x);
      const ridge =
        Math.sin(angle * 5.0) * 0.45 +
        Math.cos(angle * 9.0 + 1.2) * 0.32 +
        Math.sin(angle * 13.0) * 0.18;
      posAttr.setY(i, y + ridge * Math.min(1, y * 0.6));
    }
  }
  shoreGeo.computeVertexNormals();
  const shoreMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#091326'),
    roughness: 0.92,
    metalness: 0.02,
    envMapIntensity: 0.15,
  });
  const shoreMesh = new THREE.Mesh(shoreGeo, shoreMat);
  shoreMesh.position.y = 0.02;
  group.add(shoreMesh);
  disposables.push(shoreGeo, shoreMat);

  // Distant Perimeter Pine Trees (Instanced composite 3-part silhouettes: trunk + lower bough + upper crown)
  const pineCount = 56;
  const rand = createSeededRandom(55123);

  const trunkGeo = new THREE.CylinderGeometry(0.11, 0.17, 1.1, 6);
  trunkGeo.translate(0, 0.55, 0);
  const lowerConeGeo = new THREE.ConeGeometry(1.15, 2.9, 7);
  lowerConeGeo.translate(0, 2.15, 0);
  const upperConeGeo = new THREE.ConeGeometry(0.76, 2.3, 7);
  upperConeGeo.translate(0, 3.65, 0);

  const trunkMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#050912'),
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.1,
  });
  const pineMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#0a1929'),
    roughness: 0.88,
    metalness: 0.02,
    envMapIntensity: 0.12,
  });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, pineCount);
  const lowerInst = new THREE.InstancedMesh(lowerConeGeo, pineMat, pineCount);
  const upperInst = new THREE.InstancedMesh(upperConeGeo, pineMat, pineCount);

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  for (let i = 0; i < pineCount; i++) {
    const angle = (i / pineCount) * Math.PI * 2 + (rand() - 0.5) * 0.12;
    const dist = 22.5 + rand() * 11.5;
    const scale = 0.85 + rand() * 0.9;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    const baseY = 0.45 + Math.max(0, (dist - 21) * 0.12);

    dummy.position.set(x, baseY, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(scale, scale * (0.9 + rand() * 0.25), scale);
    dummy.updateMatrix();

    trunkInst.setMatrixAt(i, dummy.matrix);
    lowerInst.setMatrixAt(i, dummy.matrix);
    upperInst.setMatrixAt(i, dummy.matrix);

    const shade = 0.65 + rand() * 0.45;
    tint.setRGB(0.05 * shade, 0.12 * shade, 0.2 * shade);
    lowerInst.setColorAt(i, tint);
    tint.setRGB(0.08 * shade, 0.17 * shade, 0.27 * shade);
    upperInst.setColorAt(i, tint);
  }

  trunkInst.instanceMatrix.needsUpdate = true;
  lowerInst.instanceMatrix.needsUpdate = true;
  upperInst.instanceMatrix.needsUpdate = true;
  if (lowerInst.instanceColor) lowerInst.instanceColor.needsUpdate = true;
  if (upperInst.instanceColor) upperInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  lowerInst.computeBoundingSphere();
  upperInst.computeBoundingSphere();

  group.add(trunkInst, lowerInst, upperInst);
  disposables.push(trunkGeo, lowerConeGeo, upperConeGeo, trunkMat, pineMat);

  const targetGlowColor = new THREE.Color();

  return {
    group,
    update(elapsed: number, delta: number, themeId: ThemeId) {
      const palette = THEME_PALETTES[themeId];
      targetGlowColor.setRGB(palette.primary[0], palette.primary[1], palette.primary[2]);
      const lerpAlpha = 1 - Math.exp(-3.5 * delta);
      groundGlowMat.color.lerp(targetGlowColor, lerpAlpha);
      groundGlowMat.opacity = 0.3 + Math.sin(elapsed * 1.9) * 0.04;
    },
    dispose() {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
