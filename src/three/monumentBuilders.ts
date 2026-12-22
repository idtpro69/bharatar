import * as THREE from 'three';
import type { ARViewMode, MonumentPresetId } from '../types/heritage';
import {
  createGraniteTextureSet,
  createMarbleTextureSet,
  createSandstoneTextureSet,
} from './proceduralTextures';

interface OriginalMaterialSnapshot {
  material: THREE.Material;
  opacity: number;
  transparent: boolean;
  wireframe: boolean;
  color: THREE.Color;
  emissive?: THREE.Color;
  emissiveIntensity?: number;
  roughness?: number;
  metalness?: number;
}

function tagRestored(obj: THREE.Object3D, visibleInSolid = true): void {
  obj.userData.isRestoredPart = true;
  obj.userData.visibleInSolid = visibleInSolid;
}

function enableShadows(root: THREE.Object3D): void {
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      node.castShadow = true;
      node.receiveShadow = true;
    }
  });
}

function snapshotMaterials(root: THREE.Object3D): void {
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      const mat = node.material;
      if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
        if (!node.userData.origSnapshot) {
          const snap: OriginalMaterialSnapshot = {
            material: mat,
            opacity: mat.opacity,
            transparent: mat.transparent,
            wireframe: mat.wireframe,
            color: mat.color.clone(),
            emissive: mat.emissive.clone(),
            emissiveIntensity: mat.emissiveIntensity,
            roughness: mat.roughness,
            metalness: mat.metalness,
          };
          node.userData.origSnapshot = snap;
        }
      } else if (mat instanceof THREE.MeshBasicMaterial && !node.userData.origSnapshot) {
        node.userData.origSnapshot = {
          material: mat,
          opacity: mat.opacity,
          transparent: mat.transparent,
          wireframe: mat.wireframe,
          color: mat.color.clone(),
        } satisfies OriginalMaterialSnapshot;
      }
    }
  });
}

function createSpokedWheel(
  radius: number,
  thickness: number,
  rimMat: THREE.Material,
  carvedMat: THREE.Material,
  hubMat: THREE.Material,
): THREE.Group {
  const wheel = new THREE.Group();

  // Outer carved tire rim
  const outerRim = new THREE.Mesh(
    new THREE.TorusGeometry(radius, thickness * 0.42, 12, 32),
    rimMat,
  );
  outerRim.rotation.y = Math.PI / 2;
  wheel.add(outerRim);

  // Inner recessed disk
  const disk = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.9, radius * 0.9, thickness * 0.45, 24),
    carvedMat,
  );
  disk.rotation.z = Math.PI / 2;
  wheel.add(disk);

  // Inner ornamental ring
  const innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.52, thickness * 0.2, 8, 24),
    rimMat,
  );
  innerRing.rotation.y = Math.PI / 2;
  wheel.add(innerRing);

  // 16 radial carved spokes
  const spokeCount = 16;
  const spokeGeo = new THREE.BoxGeometry(thickness * 0.62, radius * 1.72, 0.055);
  for (let i = 0; i < spokeCount / 2; i++) {
    const spoke = new THREE.Mesh(spokeGeo, rimMat);
    spoke.rotation.x = (i / (spokeCount / 2)) * Math.PI;
    wheel.add(spoke);
  }

  // Central protruding lotus axle hub
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.22, radius * 0.28, thickness * 1.35, 16),
    hubMat,
  );
  hub.rotation.z = Math.PI / 2;
  wheel.add(hub);

  const axleCap = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.16, 12, 10),
    hubMat,
  );
  axleCap.scale.set(0.65, 1, 1);
  axleCap.position.x = thickness * 0.62;
  wheel.add(axleCap);

  return wheel;
}

function createStoneElephant(
  bodyMat: THREE.Material,
  darkMat: THREE.Material,
  plinthMat: THREE.Material,
): THREE.Group {
  const el = new THREE.Group();

  // Pedestal base
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.26, 1.05), plinthMat);
  base.position.y = 0.13;
  el.add(base);

  // Torso
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.68), bodyMat);
  body.position.set(0, 0.56, -0.04);
  el.add(body);

  // Rounded back saddle
  const saddle = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.52, 12), darkMat);
  saddle.rotation.x = Math.PI / 2;
  saddle.position.set(0, 0.72, -0.04);
  el.add(saddle);

  // Four sturdy carved legs
  const legGeo = new THREE.CylinderGeometry(0.085, 0.1, 0.34, 10);
  const legOffsets: [number, number][] = [
    [-0.15, 0.19],
    [0.15, 0.19],
    [-0.15, -0.25],
    [0.15, -0.25],
  ];
  for (const [lx, lz] of legOffsets) {
    const leg = new THREE.Mesh(legGeo, bodyMat);
    leg.position.set(lx, 0.42, lz);
    el.add(leg);
  }

  // Head
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.36, 0.34), bodyMat);
  head.position.set(0, 0.76, 0.34);
  el.add(head);

  // Flared ears
  const earGeo = new THREE.BoxGeometry(0.07, 0.28, 0.22);
  const earL = new THREE.Mesh(earGeo, darkMat);
  earL.position.set(-0.22, 0.76, 0.28);
  earL.rotation.y = 0.3;
  const earR = earL.clone();
  earR.position.x = 0.22;
  earR.rotation.y = -0.3;
  el.add(earL, earR);

  // Curved trunk via TubeGeometry
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.72, 0.48),
    new THREE.Vector3(0, 0.52, 0.58),
    new THREE.Vector3(0, 0.34, 0.55),
    new THREE.Vector3(0, 0.29, 0.43),
  ]);
  const trunk = new THREE.Mesh(
    new THREE.TubeGeometry(trunkCurve, 12, 0.068, 8, false),
    bodyMat,
  );
  el.add(trunk);

  // Twin tusks
  const tuskGeo = new THREE.ConeGeometry(0.03, 0.22, 8);
  const tuskL = new THREE.Mesh(tuskGeo, plinthMat);
  tuskL.position.set(-0.11, 0.58, 0.53);
  tuskL.rotation.x = Math.PI * 0.42;
  const tuskR = tuskL.clone();
  tuskR.position.x = 0.11;
  el.add(tuskL, tuskR);

  return el;
}

export function buildHampiChariot(maxAnisotropy: number): THREE.Group {
  const root = new THREE.Group();
  root.name = 'hampi-chariot';

  const granite = createGraniteTextureSet(maxAnisotropy);
  const primaryStone = new THREE.MeshStandardMaterial({
    color: 0xd9b890,
    map: granite.map,
    bumpMap: granite.bumpMap,
    bumpScale: 0.035,
    roughness: 0.88,
    metalness: 0.04,
  });
  const darkCarvedStone = new THREE.MeshStandardMaterial({
    color: 0xa68158,
    map: granite.map,
    bumpMap: granite.bumpMap,
    bumpScale: 0.05,
    roughness: 0.94,
    metalness: 0.02,
  });
  const warmHighlightStone = new THREE.MeshStandardMaterial({
    color: 0xe6c9a3,
    roughness: 0.72,
    metalness: 0.08,
  });
  const restoredGoldTrim = new THREE.MeshStandardMaterial({
    color: 0xe8b95f,
    emissive: 0x7c5310,
    emissiveIntensity: 0.35,
    roughness: 0.36,
    metalness: 0.72,
  });

  // 1. Stepped granite jagati plinth
  const base1 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.24, 3.85), darkCarvedStone);
  base1.position.y = 0.12;
  root.add(base1);

  const base2 = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.42, 3.3), primaryStone);
  base2.position.y = 0.45;
  root.add(base2);

  // Carved horizontal molding band
  const molding = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 3.55), warmHighlightStone);
  molding.position.y = 0.74;
  root.add(molding);

  const axlePlatform = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.48, 3.05), darkCarvedStone);
  axlePlatform.position.y = 1.06;
  root.add(axlePlatform);

  const friezeBand = new THREE.Mesh(new THREE.BoxGeometry(3.08, 0.22, 3.36), primaryStone);
  friezeBand.position.y = 1.38;
  root.add(friezeBand);

  // 2. Four detailed carved stone wheels (two on each side)
  const wheelCoords: [number, number, boolean][] = [
    [-1.56, 0.85, false],
    [-1.56, -0.82, false],
    [1.56, 0.85, true],
    [1.56, -0.82, true],
  ];
  for (const [wx, wz, flip] of wheelCoords) {
    const w = createSpokedWheel(0.7, 0.22, primaryStone, darkCarvedStone, warmHighlightStone);
    w.position.set(wx, 0.74, wz);
    if (!flip) w.rotation.y = Math.PI;
    root.add(w);
  }

  // Front stone stepway ramp
  const stepsGroup = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const step = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.22, 0.24),
      i % 2 === 0 ? primaryStone : darkCarvedStone,
    );
    step.position.set(0, 0.25 + i * 0.22, 1.92 - i * 0.16);
    stepsGroup.add(step);
  }
  root.add(stepsGroup);

  // 3. Pillared rectangular sanctum (Garbhagriha)
  const sanctumCore = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.48, 2.35), darkCarvedStone);
  sanctumCore.position.y = 2.22;
  root.add(sanctumCore);

  // Deep doorway recess on front face
  const doorOuter = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.05, 0.16), warmHighlightStone);
  doorOuter.position.set(0, 2.02, 1.18);
  const doorRecess = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.84, 0.18), new THREE.MeshStandardMaterial({ color: 0x261a10, roughness: 0.98 }));
  doorRecess.position.set(0, 1.96, 1.2);
  root.add(doorOuter, doorRecess);

  // Carved Vijayanagara pilasters wrapping the sanctum
  const pillarGeo = new THREE.BoxGeometry(0.2, 1.46, 0.2);
  const pillarPositions: [number, number][] = [
    [-1.12, 1.18],
    [-0.58, 1.18],
    [0.58, 1.18],
    [1.12, 1.18],
    [-1.12, 0.4],
    [-1.12, -0.4],
    [-1.12, -1.18],
    [1.12, 0.4],
    [1.12, -0.4],
    [1.12, -1.18],
    [-0.45, -1.18],
    [0.45, -1.18],
  ];
  for (const [px, pz] of pillarPositions) {
    const pil = new THREE.Mesh(pillarGeo, primaryStone);
    pil.position.set(px, 2.22, pz);
    root.add(pil);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.28), warmHighlightStone);
    cap.position.set(px, 2.94, pz);
    root.add(cap);
  }

  // Projecting curved eaves (kapota cornice)
  const corniceLower = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.2, 3.0), warmHighlightStone);
  corniceLower.position.y = 3.06;
  root.add(corniceLower);

  const parapetBase = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.24, 2.62), primaryStone);
  parapetBase.position.y = 3.28;
  root.add(parapetBase);

  // Miniature corner kuta shrines around existing roof tier
  const kutaPositions: [number, number][] = [
    [-0.98, 1.05],
    [0.98, 1.05],
    [-0.98, -1.05],
    [0.98, -1.05],
  ];
  for (const [kx, kz] of kutaPositions) {
    const kuta = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.42), darkCarvedStone);
    kuta.position.set(kx, 3.52, kz);
    root.add(kuta);
  }

  // 4. Stepped Vijayanagara Shikhara / Vimana (partially lost upper brick tower)
  const shikharaGroup = new THREE.Group();
  const tier1 = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.46, 2.08), primaryStone);
  tier1.position.y = 3.62;
  shikharaGroup.add(tier1);

  const tier2 = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.44, 1.62), darkCarvedStone);
  tier2.position.y = 4.06;
  tagRestored(tier2, true);
  shikharaGroup.add(tier2);

  const tier3 = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.4, 1.2), restoredGoldTrim);
  tier3.position.y = 4.46;
  tagRestored(tier3, false); // Highlighted in Restored Form mode!
  shikharaGroup.add(tier3);

  const domeBase = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.22, 0.88), restoredGoldTrim);
  domeBase.position.y = 4.76;
  tagRestored(domeBase, false);
  shikharaGroup.add(domeBase);

  // Barrel-vaulted shala / stupi crowning cupola
  const cupola = new THREE.Mesh(
    new THREE.SphereGeometry(0.46, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.65),
    restoredGoldTrim,
  );
  cupola.scale.set(1.05, 0.85, 1.15);
  cupola.position.y = 4.86;
  tagRestored(cupola, false);
  shikharaGroup.add(cupola);

  const kalasha = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.42, 12), restoredGoldTrim);
  kalasha.position.y = 5.42;
  tagRestored(kalasha, false);
  shikharaGroup.add(kalasha);

  root.add(shikharaGroup);

  // 5. Twin sculpted stone elephants at the front
  const elLeft = createStoneElephant(primaryStone, darkCarvedStone, warmHighlightStone);
  elLeft.position.set(-0.68, 0, 2.38);
  const elRight = createStoneElephant(primaryStone, darkCarvedStone, warmHighlightStone);
  elRight.position.set(0.68, 0, 2.38);
  root.add(elLeft, elRight);

  enableShadows(root);
  snapshotMaterials(root);
  return root;
}

function createOnionDomeGeometry(radius: number, height: number): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const profile: [number, number][] = [
    [0.74, 0.0],
    [0.79, 0.08],
    [0.95, 0.22],
    [1.04, 0.36],
    [1.0, 0.5],
    [0.86, 0.64],
    [0.64, 0.77],
    [0.37, 0.88],
    [0.14, 0.96],
    [0.015, 1.0],
  ];
  for (const [rx, ry] of profile) {
    pts.push(new THREE.Vector2(rx * radius, ry * height));
  }
  const geo = new THREE.LatheGeometry(pts, 36);
  geo.computeVertexNormals();
  return geo;
}

function createFinialGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.11, 0.04),
    new THREE.Vector2(0.04, 0.14),
    new THREE.Vector2(0.13, 0.28),
    new THREE.Vector2(0.045, 0.4),
    new THREE.Vector2(0.095, 0.52),
    new THREE.Vector2(0.032, 0.66),
    new THREE.Vector2(0.06, 0.82),
    new THREE.Vector2(0.006, 1.02),
  ];
  const geo = new THREE.LatheGeometry(pts, 18);
  geo.computeVertexNormals();
  return geo;
}

function createChhatri(
  marbleMat: THREE.Material,
  darkMat: THREE.Material,
  goldMat: THREE.Material,
  scale = 1,
): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.58, 0.14, 8), marbleMat);
  base.position.y = 0.07;
  g.add(base);

  const pilGeo = new THREE.CylinderGeometry(0.045, 0.055, 0.66, 8);
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const p = new THREE.Mesh(pilGeo, marbleMat);
    p.position.set(Math.cos(angle) * 0.42, 0.44, Math.sin(angle) * 0.42);
    g.add(p);
  }

  const eaves = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 0.11, 8), darkMat);
  eaves.position.y = 0.79;
  g.add(eaves);

  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.18, 16), marbleMat);
  drum.position.y = 0.92;
  g.add(drum);

  const dome = new THREE.Mesh(createOnionDomeGeometry(0.48, 0.64), marbleMat);
  dome.position.y = 0.98;
  g.add(dome);

  const finial = new THREE.Mesh(createFinialGeometry(), goldMat);
  finial.scale.setScalar(0.32);
  finial.position.y = 1.6;
  tagRestored(finial, true);
  g.add(finial);

  g.scale.setScalar(scale);
  return g;
}

function createMinaret(
  marbleMat: THREE.Material,
  trimMat: THREE.Material,
  goldMat: THREE.Material,
): THREE.Group {
  const m = new THREE.Group();
  // Octagonal plinth base
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.4, 0.34, 8), marbleMat);
  plinth.position.y = 0.17;
  m.add(plinth);

  // Tapering circular shaft
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.31, 3.05, 20), marbleMat);
  shaft.position.y = 1.86;
  m.add(shaft);

  // Three projecting balcony rings
  const balconyHeights = [1.15, 2.15, 3.12];
  const balconyRadii = [0.35, 0.31, 0.27];
  balconyHeights.forEach((by, idx) => {
    const r = balconyRadii[idx];
    const bal = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.04, r - 0.03, 0.11, 20), trimMat);
    bal.position.y = by;
    m.add(bal);
    const rail = new THREE.Mesh(new THREE.TorusGeometry(r + 0.02, 0.025, 6, 20), marbleMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.y = by + 0.08;
    m.add(rail);
  });

  // Top miniature chhatri cupola
  const top = createChhatri(marbleMat, trimMat, goldMat, 0.42);
  top.position.y = 3.36;
  m.add(top);

  return m;
}

function createChamferedMausoleumGeo(size: number, chamfer: number, height: number): THREE.ExtrudeGeometry {
  const h = size / 2;
  const c = chamfer;
  const shape = new THREE.Shape();
  shape.moveTo(-h + c, -h);
  shape.lineTo(h - c, -h);
  shape.lineTo(h, -h + c);
  shape.lineTo(h, h - c);
  shape.lineTo(h - c, h);
  shape.lineTo(-h + c, h);
  shape.lineTo(-h, h - c);
  shape.lineTo(-h, -h + c);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

export function buildTajMahal(maxAnisotropy: number): THREE.Group {
  const root = new THREE.Group();
  root.name = 'taj-mahal';

  const marble = createMarbleTextureSet(maxAnisotropy);
  const redStone = createSandstoneTextureSet(maxAnisotropy, '#9e5c4a', 404);

  const marbleMat = new THREE.MeshStandardMaterial({
    color: 0xf7f2ea,
    map: marble.map,
    bumpMap: marble.bumpMap,
    bumpScale: 0.012,
    roughness: 0.34,
    metalness: 0.06,
  });
  const marbleShadowMat = new THREE.MeshStandardMaterial({
    color: 0xd9d0c1,
    roughness: 0.56,
    metalness: 0.04,
  });
  const archVoidMat = new THREE.MeshStandardMaterial({
    color: 0x3b3530,
    roughness: 0.92,
    metalness: 0.02,
  });
  const inlayDarkMat = new THREE.MeshStandardMaterial({
    color: 0x4b4640,
    roughness: 0.55,
    metalness: 0.12,
  });
  const redTerraceMat = new THREE.MeshStandardMaterial({
    color: 0x9b5a49,
    map: redStone.map,
    bumpMap: redStone.bumpMap,
    bumpScale: 0.025,
    roughness: 0.86,
    metalness: 0.02,
  });
  const brassGoldMat = new THREE.MeshStandardMaterial({
    color: 0xd4a44d,
    emissive: 0x5c3e08,
    emissiveIntensity: 0.25,
    roughness: 0.28,
    metalness: 0.88,
  });

  // 1. Broad red sandstone base edge & raised square marble plinth
  const redBase = new THREE.Mesh(new THREE.BoxGeometry(7.9, 0.16, 7.9), redTerraceMat);
  redBase.position.y = 0.08;
  root.add(redBase);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.58, 7.2), marbleMat);
  plinth.position.y = 0.45;
  root.add(plinth);

  const plinthLip = new THREE.Mesh(new THREE.BoxGeometry(7.32, 0.08, 7.32), marbleShadowMat);
  plinthLip.position.y = 0.74;
  root.add(plinthLip);

  // 2. Central chamfered square mausoleum
  const bodyGeo = createChamferedMausoleumGeo(3.45, 0.56, 2.08);
  const mainBody = new THREE.Mesh(bodyGeo, marbleMat);
  mainBody.position.y = 0.76;
  root.add(mainBody);

  // Roof parapet trim
  const roofTrim = new THREE.Mesh(
    createChamferedMausoleumGeo(3.52, 0.56, 0.14),
    marbleShadowMat,
  );
  roofTrim.position.y = 2.84;
  root.add(roofTrim);

  // 3. Four monumental pishtaq (iwan) arched recesses & flanking niche bays
  for (let side = 0; side < 4; side++) {
    const faceGroup = new THREE.Group();
    faceGroup.rotation.y = (side * Math.PI) / 2;

    // Projecting pishtaq frame rising slightly above roofline
    const pishtaq = new THREE.Mesh(new THREE.BoxGeometry(1.52, 2.46, 0.22), marbleMat);
    pishtaq.position.set(0, 1.99, 1.71);
    faceGroup.add(pishtaq);

    // Subtle dark inlay rectangular frame
    const frameBorder = new THREE.Mesh(new THREE.BoxGeometry(1.42, 2.28, 0.235), inlayDarkMat);
    frameBorder.position.set(0, 1.98, 1.71);
    faceGroup.add(frameBorder);

    const frameInner = new THREE.Mesh(new THREE.BoxGeometry(1.28, 2.14, 0.245), marbleMat);
    frameInner.position.set(0, 1.96, 1.71);
    faceGroup.add(frameInner);

    // Recessed pointed arch interior
    const archBase = new THREE.Mesh(new THREE.BoxGeometry(0.96, 1.24, 0.255), archVoidMat);
    archBase.position.set(0, 1.4, 1.71);
    faceGroup.add(archBase);

    const archTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.48, 0.48, 0.255, 20, 1, false, 0, Math.PI),
      archVoidMat,
    );
    archTop.rotation.z = -Math.PI / 2;
    archTop.rotation.y = Math.PI / 2;
    archTop.position.set(0, 2.02, 1.71);
    faceGroup.add(archTop);

    // flanking double-tier niche recesses
    for (const nx of [-1.04, 1.04]) {
      for (const ny of [1.28, 2.16]) {
        const niche = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.62, 0.14), archVoidMat);
        niche.position.set(nx, ny, 1.7);
        faceGroup.add(niche);
      }
    }

    // Twin slender roof guldasta spires flanking pishtaq
    for (const gx of [-0.74, 0.74]) {
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.56, 8), marbleMat);
      spire.position.set(gx, 3.44, 1.78);
      faceGroup.add(spire);
      const lotusTip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), brassGoldMat);
      lotusTip.position.set(gx, 3.74, 1.78);
      tagRestored(lotusTip, true);
      faceGroup.add(lotusTip);
    }

    root.add(faceGroup);
  }

  // 4. Cylindrical drum + bulbous onion dome + gilded brass finial
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.08, 0.68, 32), marbleMat);
  drum.position.y = 3.22;
  root.add(drum);

  const drumBand = new THREE.Mesh(new THREE.CylinderGeometry(1.09, 1.09, 0.1, 32), inlayDarkMat);
  drumBand.position.y = 3.5;
  root.add(drumBand);

  const dome = new THREE.Mesh(createOnionDomeGeometry(1.36, 1.74), marbleMat);
  dome.position.y = 3.52;
  root.add(dome);

  // Subtle gilded inlay aura ring visible in Restored Form
  const domeGilding = new THREE.Mesh(createOnionDomeGeometry(1.39, 1.76), brassGoldMat);
  domeGilding.position.y = 3.52;
  tagRestored(domeGilding, false);
  root.add(domeGilding);

  const mainFinial = new THREE.Mesh(createFinialGeometry(), brassGoldMat);
  mainFinial.scale.setScalar(0.86);
  mainFinial.position.y = 5.24;
  tagRestored(mainFinial, true);
  root.add(mainFinial);

  // 5. Four corner domed chhatris on the mausoleum roof
  const chhatriOffsets: [number, number][] = [
    [-1.12, -1.12],
    [1.12, -1.12],
    [-1.12, 1.12],
    [1.12, 1.12],
  ];
  for (const [cx, cz] of chhatriOffsets) {
    const ch = createChhatri(marbleMat, marbleShadowMat, brassGoldMat, 0.86);
    ch.position.set(cx, 2.94, cz);
    root.add(ch);
  }

  // 6. Four slender tapering minarets at plinth corners
  const minaretOffsets: [number, number][] = [
    [-3.18, -3.18],
    [3.18, -3.18],
    [-3.18, 3.18],
    [3.18, 3.18],
  ];
  for (const [mx, mz] of minaretOffsets) {
    const min = createMinaret(marbleMat, marbleShadowMat, brassGoldMat);
    min.position.set(mx, 0.74, mz);
    root.add(min);
  }

  enableShadows(root);
  snapshotMaterials(root);
  return root;
}

function createToranaGateway(
  sandstoneMat: THREE.Material,
  carvedMat: THREE.Material,
  restoredMat: THREE.Material,
): THREE.Group {
  const gate = new THREE.Group();

  // Twin square carved pillars
  const pillarGeo = new THREE.BoxGeometry(0.28, 2.02, 0.28);
  const pilL = new THREE.Mesh(pillarGeo, sandstoneMat);
  pilL.position.set(-0.74, 1.01, 0);
  const pilR = pilL.clone();
  pilR.position.x = 0.74;
  gate.add(pilL, pilR);

  // Carved elephant/lion capital brackets
  const capGeo = new THREE.BoxGeometry(0.46, 0.28, 0.42);
  const capL = new THREE.Mesh(capGeo, carvedMat);
  capL.position.set(-0.74, 1.92, 0);
  const capR = capL.clone();
  capR.position.x = 0.74;
  gate.add(capL, capR);

  // Triple gracefully curved architraves with spiral volute ends
  const beamHeights = [2.24, 2.68, 3.1];
  const beamSpans = [1.56, 1.44, 1.28];
  beamHeights.forEach((by, idx) => {
    const span = beamSpans[idx];
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-span, by - 0.14, 0),
      new THREE.Vector3(-span * 0.45, by, 0),
      new THREE.Vector3(0, by + 0.14, 0),
      new THREE.Vector3(span * 0.45, by, 0),
      new THREE.Vector3(span, by - 0.14, 0),
    ]);
    const architrave = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 18, 0.105, 8, false),
      sandstoneMat,
    );
    architrave.scale.set(1, 1.15, 0.75);
    gate.add(architrave);

    // Spiral volute scroll caps at both ends
    for (const sx of [-span, span]) {
      const volute = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.2, 12), carvedMat);
      volute.rotation.x = Math.PI / 2;
      volute.position.set(sx, by - 0.14, 0);
      gate.add(volute);
    }
  });

  // Vertical spacer struts between beams
  for (const sx of [-0.74, 0, 0.74]) {
    const strut1 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.36, 0.16), carvedMat);
    strut1.position.set(sx, 2.48, 0);
    const strut2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.14), carvedMat);
    strut2.position.set(sx, 2.91, 0);
    gate.add(strut1, strut2);
  }

  // Crowning Dhammachakra wheel ornament (Restored highlight)
  const chakra = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 8, 16), restoredMat);
  chakra.position.set(0, 3.52, 0);
  tagRestored(chakra, false);
  gate.add(chakra);

  return gate;
}

export function buildSanchiStupa(maxAnisotropy: number): THREE.Group {
  const root = new THREE.Group();
  root.name = 'sanchi-stupa';

  const sandstone = createSandstoneTextureSet(maxAnisotropy, '#c89b6c', 303);
  const darkSandstone = createSandstoneTextureSet(maxAnisotropy, '#9b7148', 505);

  const domeMat = new THREE.MeshStandardMaterial({
    color: 0xd9b082,
    map: sandstone.map,
    bumpMap: sandstone.bumpMap,
    bumpScale: 0.04,
    roughness: 0.9,
    metalness: 0.02,
  });
  const carvedMat = new THREE.MeshStandardMaterial({
    color: 0xbf8f60,
    map: darkSandstone.map,
    bumpMap: darkSandstone.bumpMap,
    bumpScale: 0.05,
    roughness: 0.94,
    metalness: 0.02,
  });
  const restoredPlasterMat = new THREE.MeshStandardMaterial({
    color: 0xf4e3bd,
    emissive: 0x805a14,
    emissiveIntensity: 0.32,
    roughness: 0.52,
    metalness: 0.12,
  });
  const goldChhatraMat = new THREE.MeshStandardMaterial({
    color: 0xdcb25a,
    emissive: 0x5c3e0a,
    emissiveIntensity: 0.28,
    roughness: 0.32,
    metalness: 0.72,
  });

  // 1. Broad circular stone circumambulation platform
  const floorDisc = new THREE.Mesh(new THREE.CylinderGeometry(3.85, 3.92, 0.18, 40), carvedMat);
  floorDisc.position.y = 0.09;
  root.add(floorDisc);

  // 2. Raised circular medhi (terrace)
  const medhi = new THREE.Mesh(new THREE.CylinderGeometry(2.68, 2.74, 0.68, 40), domeMat);
  medhi.position.y = 0.52;
  root.add(medhi);

  // Southern double stairway (sopana) climbing to medhi terrace
  for (let i = 0; i < 6; i++) {
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, 0.22), carvedMat);
    st.position.set(0, 0.2 + i * 0.11, 2.86 + (5 - i) * 0.09);
    root.add(st);
  }

  // 3. Massive hemispherical anda (dome)
  const andaPts: THREE.Vector2[] = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const angle = t * (Math.PI * 0.46);
    const r = Math.cos(angle) * 2.38;
    const y = Math.sin(angle) * 2.52;
    andaPts.push(new THREE.Vector2(Math.max(0.01, r), y));
  }
  const andaGeo = new THREE.LatheGeometry(andaPts, 40);
  andaGeo.computeVertexNormals();
  const anda = new THREE.Mesh(andaGeo, domeMat);
  anda.position.y = 0.84;
  root.add(anda);

  // Original white-lime plaster restoration shell shown in Restored Form mode
  const restoredAnda = new THREE.Mesh(andaGeo, restoredPlasterMat);
  restoredAnda.position.y = 0.84;
  restoredAnda.scale.setScalar(1.015);
  tagRestored(restoredAnda, false);
  root.add(restoredAnda);

  // 4. Crowning square harmika balustrade enclosure
  const harmikaSize = 1.06;
  const harmikaY = 3.4;
  const harmikaBase = new THREE.Mesh(
    new THREE.BoxGeometry(harmikaSize, 0.16, harmikaSize),
    carvedMat,
  );
  harmikaBase.position.y = harmikaY;
  root.add(harmikaBase);

  const railGeo = new THREE.BoxGeometry(harmikaSize, 0.42, 0.09);
  for (let s = 0; s < 4; s++) {
    const side = new THREE.Mesh(railGeo, domeMat);
    const a = (s * Math.PI) / 2;
    side.rotation.y = a;
    side.position.set(Math.sin(a) * (harmikaSize / 2 - 0.04), harmikaY + 0.28, Math.cos(a) * (harmikaSize / 2 - 0.04));
    root.add(side);
  }

  // 5. Central yashti mast & three-tiered chhatra (umbrella) spire
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 1.35, 12), carvedMat);
  mast.position.y = 4.02;
  root.add(mast);

  const umbrellaSpecs: [number, number][] = [
    [4.12, 0.46],
    [4.38, 0.36],
    [4.62, 0.26],
  ];
  for (const [uy, ur] of umbrellaSpecs) {
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(ur * 0.72, ur, 0.09, 20),
      goldChhatraMat,
    );
    disc.position.y = uy;
    tagRestored(disc, true);
    root.add(disc);
  }

  // 6. Outer circular vedika (balustrade) railing via InstancedMesh
  const vedikaRadius = 3.25;
  const postCount = 36;
  const postGeo = new THREE.BoxGeometry(0.14, 0.96, 0.18);
  const posts = new THREE.InstancedMesh(postGeo, carvedMat, postCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < postCount; i++) {
    const a = (i / postCount) * Math.PI * 2;
    // Leave narrow doorway gaps at the 4 cardinal gateways
    const mod = Math.abs(Math.sin(a * 2));
    if (mod < 0.22) {
      dummy.scale.set(0, 0, 0);
    } else {
      dummy.scale.set(1, 1, 1);
    }
    dummy.position.set(Math.sin(a) * vedikaRadius, 0.62, Math.cos(a) * vedikaRadius);
    dummy.rotation.y = a;
    dummy.updateMatrix();
    posts.setMatrixAt(i, dummy.matrix);
  }
  posts.computeBoundingSphere();
  root.add(posts);

  // Horizontal circular vedika rails
  for (const ry of [0.36, 0.62, 0.88, 1.08]) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(vedikaRadius, ry === 1.08 ? 0.09 : 0.055, 8, 48),
      domeMat,
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry;
    root.add(ring);
  }

  // Upper medhi terrace balustrade posts
  const upperPostCount = 28;
  const upperPosts = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.1, 0.56, 0.12),
    domeMat,
    upperPostCount,
  );
  for (let i = 0; i < upperPostCount; i++) {
    const a = (i / upperPostCount) * Math.PI * 2;
    dummy.scale.set(1, 1, 1);
    dummy.position.set(Math.sin(a) * 2.66, 1.12, Math.cos(a) * 2.66);
    dummy.rotation.y = a;
    dummy.updateMatrix();
    upperPosts.setMatrixAt(i, dummy.matrix);
  }
  upperPosts.computeBoundingSphere();
  root.add(upperPosts);

  // 7. Four cardinal ornate torana gateways
  for (let g = 0; g < 4; g++) {
    const torana = createToranaGateway(domeMat, carvedMat, goldChhatraMat);
    const angle = (g * Math.PI) / 2;
    torana.position.set(Math.sin(angle) * 3.55, 0.14, Math.cos(angle) * 3.55);
    torana.rotation.y = angle;
    root.add(torana);
  }

  enableShadows(root);
  snapshotMaterials(root);
  return root;
}

export function buildCustomHologram(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'custom-hologram';

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0xd4a373,
    emissive: 0xd4a373,
    emissiveIntensity: 0.75,
    roughness: 0.3,
    metalness: 0.5,
  });
  const gridMat = new THREE.LineBasicMaterial({
    color: 0xd4a373,
    transparent: true,
    opacity: 0.55,
  });
  const shellMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    wireframe: true,
    transparent: true,
    opacity: 0.25,
  });

  // Outer measurement grid floor
  const grid = new THREE.GridHelper(5.2, 12, 0xd4a373, 0x334155);
  grid.position.y = 0.02;
  root.add(grid);

  // Translucent architectural analysis volume
  const innerVol = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.6, 3.2), shellMat);
  innerVol.position.y = 1.85;
  root.add(innerVol);

  // Wireframe bounding edges
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(3.6, 4.0, 3.6)),
    gridMat,
  );
  edges.position.y = 2.0;
  root.add(edges);

  // 8 precision corner brackets
  const armGeo = new THREE.BoxGeometry(0.55, 0.07, 0.07);
  const corners = [
    [-1, -1, -1],
    [1, -1, -1],
    [-1, 1, -1],
    [1, 1, -1],
    [-1, -1, 1],
    [1, -1, 1],
    [-1, 1, 1],
    [1, 1, 1],
  ];
  for (const [cx, cy, cz] of corners) {
    const corner = new THREE.Group();
    corner.position.set(cx * 1.8, cy === -1 ? 0.04 : 4.0, cz * 1.8);

    const ax = new THREE.Mesh(armGeo, frameMat);
    ax.position.x = -cx * 0.25;
    const ay = new THREE.Mesh(armGeo, frameMat);
    ay.rotation.z = Math.PI / 2;
    ay.position.y = -cy * 0.25;
    const az = new THREE.Mesh(armGeo, frameMat);
    az.rotation.y = Math.PI / 2;
    az.position.z = -cz * 0.25;

    corner.add(ax, ay, az);
    root.add(corner);
  }

  // Subtle horizontal scan ring
  const scanRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.35, 0.025, 8, 48),
    frameMat,
  );
  scanRing.rotation.x = Math.PI / 2;
  scanRing.position.y = 1.6;
  scanRing.userData.isScanRing = true;
  root.add(scanRing);

  snapshotMaterials(root);
  return root;
}

export function buildDravidianTemple(maxAnisotropy: number): THREE.Group {
  const root = new THREE.Group();
  root.name = 'dravidian-temple';

  const granite = createGraniteTextureSet(maxAnisotropy);
  const darkGranite = createSandstoneTextureSet(maxAnisotropy, '#997553', 707);

  const primaryMat = new THREE.MeshStandardMaterial({
    color: 0xd9b385,
    map: granite.map,
    bumpMap: granite.bumpMap,
    bumpScale: 0.04,
    roughness: 0.88,
    metalness: 0.04,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xb18860,
    map: darkGranite.map,
    bumpMap: darkGranite.bumpMap,
    bumpScale: 0.05,
    roughness: 0.93,
    metalness: 0.03,
  });
  const darkVoidMat = new THREE.MeshStandardMaterial({
    color: 0x261b12,
    roughness: 0.96,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe6b85a,
    emissive: 0x6b470c,
    emissiveIntensity: 0.35,
    roughness: 0.3,
    metalness: 0.82,
  });

  // 1. Courtyard stone floor & prakara perimeter wall
  const floor = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.2, 8.2), trimMat);
  floor.position.y = 0.1;
  root.add(floor);

  const wallHeight = 0.72;
  const sideWallGeo = new THREE.BoxGeometry(0.24, wallHeight, 8.0);
  const wallL = new THREE.Mesh(sideWallGeo, primaryMat);
  wallL.position.set(-3.48, 0.56, 0);
  const wallR = wallL.clone();
  wallR.position.x = 3.48;
  const wallBack = new THREE.Mesh(new THREE.BoxGeometry(7.2, wallHeight, 0.24), primaryMat);
  wallBack.position.set(0, 0.56, -3.96);
  const frontWallL = new THREE.Mesh(new THREE.BoxGeometry(2.6, wallHeight, 0.24), primaryMat);
  frontWallL.position.set(-2.3, 0.56, 3.96);
  const frontWallR = frontWallL.clone();
  frontWallR.position.x = 2.3;
  root.add(wallL, wallR, wallBack, frontWallL, frontWallR);

  // 2. Towering Chola pyramidal Sri Vimana (9 stepped tiers)
  const sanctumBase = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.32, 3.2), primaryMat);
  sanctumBase.position.set(0, 0.86, -1.1);
  root.add(sanctumBase);

  const doorRecess = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.92, 0.2), darkVoidMat);
  doorRecess.position.set(0, 0.72, 0.48);
  root.add(doorRecess);

  const tierCount = 9;
  for (let i = 0; i < tierCount; i++) {
    const t = i / tierCount;
    const width = 2.85 - t * 1.95;
    const h = 0.34 - t * 0.06;
    const y = 1.66 + i * 0.31;
    const tier = new THREE.Mesh(
      new THREE.BoxGeometry(width, h, width),
      i % 2 === 0 ? primaryMat : trimMat,
    );
    tier.position.set(0, y, -1.1);
    root.add(tier);

    // Subtle horizontal cornice rim
    const rim = new THREE.Mesh(new THREE.BoxGeometry(width + 0.16, 0.07, width + 0.16), primaryMat);
    rim.position.set(0, y + h * 0.48, -1.1);
    root.add(rim);
  }

  // Monolithic octagonal crowning shikhara dome (Kumbam) + gilded kalasha
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 0.24, 8), trimMat);
  neck.position.set(0, 4.42, -1.1);
  const kumbam = new THREE.Mesh(new THREE.SphereGeometry(0.56, 8, 12), primaryMat);
  kumbam.scale.set(1, 0.85, 1);
  kumbam.position.set(0, 4.72, -1.1);
  const finial = new THREE.Mesh(createFinialGeometry(), goldMat);
  finial.scale.setScalar(0.62);
  finial.position.set(0, 5.14, -1.1);
  tagRestored(finial, true);
  root.add(neck, kumbam, finial);

  // Subtle gilded temple crown highlight in Restored Form
  const restoredAura = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 10), goldMat);
  restoredAura.scale.set(1, 0.86, 1);
  restoredAura.position.set(0, 4.72, -1.1);
  tagRestored(restoredAura, false);
  root.add(restoredAura);

  // 3. Pillared Mandapa hall connecting sanctum
  const mandapaBase = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.34, 1.9), trimMat);
  mandapaBase.position.set(0, 0.37, 1.15);
  const mandapaRoof = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.22, 2.05), primaryMat);
  mandapaRoof.position.set(0, 1.48, 1.15);
  root.add(mandapaBase, mandapaRoof);

  const pilGeo = new THREE.CylinderGeometry(0.08, 0.1, 1.0, 8);
  for (const px of [-1.05, -0.4, 0.4, 1.05]) {
    for (const pz of [0.5, 1.8]) {
      const p = new THREE.Mesh(pilGeo, primaryMat);
      p.position.set(px, 0.96, pz);
      root.add(p);
    }
  }

  // 4. Nandi Pavilion shrine in forecourt
  const nandiBase = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.32, 1.25), trimMat);
  nandiBase.position.set(0, 0.36, 2.7);
  const nandiRoof = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.18, 1.36), primaryMat);
  nandiRoof.position.set(0, 1.28, 2.7);
  const nandiBody = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.62), trimMat);
  nandiBody.position.set(0, 0.68, 2.7);
  root.add(nandiBase, nandiRoof, nandiBody);

  // 5. Ceremonial Eastern Gopuram Gateway
  for (let i = 0; i < 4; i++) {
    const gw = 2.2 - i * 0.34;
    const gd = 1.15 - i * 0.15;
    const gTier = new THREE.Mesh(new THREE.BoxGeometry(gw, 0.44, gd), i % 2 === 0 ? primaryMat : trimMat);
    gTier.position.set(0, 0.44 + i * 0.44, 3.96);
    root.add(gTier);
  }
  const gPortal = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.85, 1.2), darkVoidMat);
  gPortal.position.set(0, 0.62, 3.96);
  const gRoof = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.15, 12), trimMat);
  gRoof.rotation.z = Math.PI / 2;
  gRoof.position.set(0, 2.18, 3.96);
  root.add(gPortal, gRoof);

  enableShadows(root);
  snapshotMaterials(root);
  return root;
}

export function buildHillFort(maxAnisotropy: number): THREE.Group {
  const root = new THREE.Group();
  root.name = 'hill-fort';

  const basalt = createSandstoneTextureSet(maxAnisotropy, '#7c7065', 808);
  const rampartStone = createSandstoneTextureSet(maxAnisotropy, '#9b8773', 909);

  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x6f6459,
    map: basalt.map,
    bumpMap: basalt.bumpMap,
    bumpScale: 0.06,
    roughness: 0.96,
    metalness: 0.02,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xb19b82,
    map: rampartStone.map,
    bumpMap: rampartStone.bumpMap,
    bumpScale: 0.045,
    roughness: 0.88,
    metalness: 0.04,
  });
  const darkGateMat = new THREE.MeshStandardMaterial({
    color: 0x26201b,
    roughness: 0.95,
  });
  const saffronMat = new THREE.MeshStandardMaterial({
    color: 0xd96b27,
    emissive: 0x6b2806,
    emissiveIntensity: 0.32,
    roughness: 0.5,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const restoredTimberMat = new THREE.MeshStandardMaterial({
    color: 0xe6b55d,
    emissive: 0x734a0a,
    emissiveIntensity: 0.4,
    roughness: 0.42,
    metalness: 0.48,
  });

  // 1. Multi-tier Sahyadri basalt cliff plateau
  const cliffBase = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 5.1, 0.9, 10), rockMat);
  cliffBase.position.y = 0.45;
  const plateau = new THREE.Mesh(new THREE.CylinderGeometry(3.85, 4.35, 0.65, 10), rockMat);
  plateau.position.y = 1.22;
  root.add(cliffBase, plateau);

  // 2. Fortified curtain rampart walls & crenellated merlons
  const wallY = 2.02;
  const wallDefs: [number, number, number, number, number][] = [
    [0, -2.55, 5.1, 0.95, 0.44],
    [-2.55, 0, 0.44, 0.95, 5.1],
    [2.55, 0, 0.44, 0.95, 5.1],
    [-1.65, 2.55, 1.85, 0.95, 0.44],
    [1.65, 2.55, 1.85, 0.95, 0.44],
  ];
  for (const [wx, wz, sx, sy, sz] of wallDefs) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), wallMat);
    w.position.set(wx, wallY, wz);
    root.add(w);
  }

  // 4 Cylindrical projecting corner bastions (buruj)
  const bastionGeo = new THREE.CylinderGeometry(0.72, 0.84, 1.38, 16);
  const corners: [number, number][] = [
    [-2.6, -2.6],
    [2.6, -2.6],
    [-2.6, 2.6],
    [2.6, 2.6],
  ];
  for (const [bx, bz] of corners) {
    const b = new THREE.Mesh(bastionGeo, wallMat);
    b.position.set(bx, 2.18, bz);
    root.add(b);
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.08, 6, 16), rockMat);
    crown.rotation.x = Math.PI / 2;
    crown.position.set(bx, 2.86, bz);
    root.add(crown);
  }

  // 3. Arched Maha Darwaja entrance gateway
  const gateTowerL = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.65, 0.9), wallMat);
  gateTowerL.position.set(-0.78, 2.34, 2.58);
  const gateTowerR = gateTowerL.clone();
  gateTowerR.position.x = 0.78;
  const gateLintel = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.46, 0.86), wallMat);
  gateLintel.position.set(0, 2.95, 2.58);
  const gateVoid = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.18, 0.6), darkGateMat);
  gateVoid.position.set(0, 2.1, 2.58);
  root.add(gateTowerL, gateTowerR, gateLintel, gateVoid);

  // 4. Stepped inner water cistern tank (Ganga Sagar motif)
  const tankBorder = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.24, 1.4), wallMat);
  tankBorder.position.set(-1.15, 1.62, 0.85);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x2f5f75,
    roughness: 0.14,
    metalness: 0.35,
  });
  const water = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.26, 1.08), waterMat);
  water.position.set(-1.15, 1.62, 0.85);
  root.add(tankBorder, water);

  // 5. Elevated Royal Citadel Court (Raj Sabha) + Restored Canopy
  const citadelPlinth = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.56, 2.2), wallMat);
  citadelPlinth.position.set(0.35, 1.84, -0.85);
  root.add(citadelPlinth);

  const throneBlock = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.45, 0.8), rockMat);
  throneBlock.position.set(0.35, 2.34, -1.05);
  root.add(throneBlock);

  // Restored royal timber pavilion highlighted in Restored Form
  const pavilionRoof = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.2, 1.75), restoredTimberMat);
  pavilionRoof.position.set(0.35, 3.4, -0.85);
  tagRestored(pavilionRoof, false);
  root.add(pavilionRoof);

  for (const px of [-0.75, 1.45]) {
    for (const pz of [-1.55, -0.15]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.28, 8), restoredTimberMat);
      col.position.set(px, 2.74, pz);
      tagRestored(col, false);
      root.add(col);
    }
  }

  // Ceremonial flag mast & saffron standard
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 2.0, 8), rockMat);
  pole.position.set(2.6, 3.85, -2.6);
  const flagShape = new THREE.Shape();
  flagShape.moveTo(0, 0);
  flagShape.lineTo(0.95, 0.22);
  flagShape.lineTo(0.55, 0.34);
  flagShape.lineTo(0.95, 0.46);
  flagShape.lineTo(0, 0.68);
  flagShape.closePath();
  const flag = new THREE.Mesh(new THREE.ShapeGeometry(flagShape), saffronMat);
  flag.position.set(2.62, 4.18, -2.6);
  root.add(pole, flag);

  enableShadows(root);
  snapshotMaterials(root);
  return root;
}

export function buildMonumentModel(
  presetId: MonumentPresetId,
  maxAnisotropy: number,
): THREE.Group {
  switch (presetId) {
    case 'hampi-chariot':
      return buildHampiChariot(maxAnisotropy);
    case 'taj-mahal':
      return buildTajMahal(maxAnisotropy);
    case 'sanchi-stupa':
      return buildSanchiStupa(maxAnisotropy);
    case 'dravidian-temple':
      return buildDravidianTemple(maxAnisotropy);
    case 'hill-fort':
      return buildHillFort(maxAnisotropy);
    case 'custom':
    default:
      return buildCustomHologram();
  }
}

export function applyARViewMode(
  root: THREE.Group,
  mode: ARViewMode,
  opacity: number,
): void {
  const clampedOpacity = THREE.MathUtils.clamp(opacity, 0, 1);

  root.traverse((node) => {
    if (root.name === 'custom-hologram') {
      if (node instanceof THREE.Mesh && node.material instanceof THREE.Material) {
        const isVol = node.material instanceof THREE.MeshBasicMaterial;
        node.material.transparent = true;
        node.material.opacity = isVol ? clampedOpacity * 0.35 : clampedOpacity * 0.9;
      } else if (node instanceof THREE.LineSegments && node.material instanceof THREE.LineBasicMaterial) {
        node.material.opacity = clampedOpacity * 0.65;
      }
      return;
    }

    if (node.userData.isRestoredPart) {
      if (mode === 'solid') {
        node.visible = Boolean(node.userData.visibleInSolid);
      } else {
        node.visible = true;
      }
    }

    if (!(node instanceof THREE.Mesh)) return;
    const snap = node.userData.origSnapshot as OriginalMaterialSnapshot | undefined;
    const mat = node.material;
    if (!snap || !(mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial)) {
      return;
    }

    const isTransparentNow = clampedOpacity < 0.99 || mode === 'xray' || (mode === 'restored' && Boolean(node.userData.isRestoredPart && !node.userData.visibleInSolid));

    if (mode === 'solid') {
      mat.wireframe = false;
      mat.color.copy(snap.color);
      if (snap.emissive) mat.emissive.copy(snap.emissive);
      mat.emissiveIntensity = snap.emissiveIntensity ?? 0;
      mat.roughness = snap.roughness ?? 0.8;
      mat.metalness = snap.metalness ?? 0.05;
      mat.opacity = clampedOpacity;
      mat.transparent = isTransparentNow;
      mat.depthWrite = clampedOpacity > 0.35;
    } else if (mode === 'restored') {
      mat.wireframe = false;
      if (node.userData.isRestoredPart) {
        mat.color.setHex(0xf3c669);
        mat.emissive.setHex(0xb87616);
        mat.emissiveIntensity = node.userData.visibleInSolid ? 0.55 : 0.72;
        mat.roughness = 0.32;
        mat.metalness = 0.65;
        mat.opacity = node.userData.visibleInSolid ? clampedOpacity : clampedOpacity * 0.82;
        mat.transparent = true;
        mat.depthWrite = clampedOpacity > 0.4;
      } else {
        mat.color.copy(snap.color);
        if (snap.emissive) mat.emissive.copy(snap.emissive);
        mat.emissiveIntensity = 0.04;
        mat.roughness = snap.roughness ?? 0.8;
        mat.metalness = snap.metalness ?? 0.05;
        mat.opacity = clampedOpacity;
        mat.transparent = isTransparentNow;
        mat.depthWrite = clampedOpacity > 0.35;
      }
    } else if (mode === 'xray') {
      mat.wireframe = true;
      mat.color.setHex(node.userData.isRestoredPart ? 0xf5d08a : 0x5cc9f5);
      mat.emissive.setHex(node.userData.isRestoredPart ? 0xd4a373 : 0x1d7ca6);
      mat.emissiveIntensity = 0.85;
      mat.roughness = 0.4;
      mat.metalness = 0.1;
      mat.opacity = Math.max(0.18, clampedOpacity * 0.9);
      mat.transparent = true;
      mat.depthWrite = false;
    }
    mat.needsUpdate = true;
  });
}

export function disposeMonumentGroup(group: THREE.Group | null): void {
  if (!group) return;

  const disposedGeometries = new Set<THREE.BufferGeometry>();
  const disposedMaterials = new Set<THREE.Material>();
  const disposedTextures = new Set<THREE.Texture>();

  group.traverse((node) => {
    if (node instanceof THREE.Mesh || node instanceof THREE.LineSegments || node instanceof THREE.InstancedMesh) {
      if (node.geometry && !disposedGeometries.has(node.geometry)) {
        disposedGeometries.add(node.geometry);
        node.geometry.dispose();
      }
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      for (const mat of materials) {
        if (!mat || disposedMaterials.has(mat)) continue;
        disposedMaterials.add(mat);

        const record = mat as unknown as Record<string, unknown>;
        for (const key of ['map', 'bumpMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) {
          const val = record[key];
          if (val instanceof THREE.Texture && !disposedTextures.has(val)) {
            disposedTextures.add(val);
            val.dispose();
          }
        }
        mat.dispose();
      }
    }
  });

  group.clear();
}
