import * as THREE from 'three';
import { JibGeometryType } from '../types';
import { createLocalAxesGroup, createPanelTexture } from './StructuralSections';

export interface TowerCraneRefs {
  group: THREE.Group;
  jibContainer: THREE.Group;
  trussGroup: THREE.Group;
  boxJibMesh: THREE.Mesh;
  boxJibMat: THREE.MeshStandardMaterial;
  boxBasePositions: Float32Array;
  boxBaseColors: Float32Array;
  boxSpanNorms: Float32Array;
  trolleyGroup: THREE.Group;
  hookGroup: THREE.Group;
  wireRopeMesh: THREE.Mesh;
  referenceGroup: THREE.Group;
  failureGroup: THREE.Group;
  spanM: number;
  trussNodes: Array<{ mesh: THREE.Object3D; baseX: number; baseY: number; baseZ: number }>;
  disposables: Array<{ dispose: () => void }>;
}

function addStrut(
  parent: THREE.Object3D,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  radius: number,
  mat: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = Math.max(0.01, dir.length());
  const geo = new THREE.CylinderGeometry(radius, radius, len, 6);
  disposables.push(geo);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(p1).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  parent.add(mesh);
  return mesh;
}

/**
 * Builds a complete composite horizontal saddle-jib tower crane:
 * - Vertical steel lattice tower mast anchored to a concrete footing pad
 * - Slewing platform and operator cabin
 * - Counter-jib with stacked concrete counterweights
 * - Apex A-frame tower head with steel pendant tie-rods
 * - Selectable open lattice-truss jib OR tapered solid box-girder jib
 * - Dynamic trolley, steel wire rope, hook block, and suspended payload
 */
export function buildTowerCrane(spanM = 32, counterLenM = 11): TowerCraneRefs {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const steelTex = createPanelTexture('steel');
  disposables.push(steelTex);

  const craneYellow = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    roughness: 0.42,
    metalness: 0.38,
  });
  const craneDark = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.52,
    metalness: 0.65,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.88,
    metalness: 0.05,
  });
  const cableMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.25,
    metalness: 0.9,
  });
  const cabGlassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.12,
    metalness: 0.5,
    transparent: true,
    opacity: 0.68,
  });
  const cargoMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    roughness: 0.48,
    metalness: 0.28,
  });
  disposables.push(craneYellow, craneDark, concreteMat, cableMat, cabGlassMat, cargoMat);

  // 1. Vertical lattice tower mast (below slewing ring y = 0 down to y = -16)
  const mastHeight = 16;
  const mastHalf = 1.05;
  const mastBays = 6;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addStrut(
        group,
        new THREE.Vector3(sx * mastHalf, -mastHeight, sz * mastHalf),
        new THREE.Vector3(sx * mastHalf, 0, sz * mastHalf),
        0.13,
        craneYellow,
        disposables,
      );
    }
  }
  for (let i = 0; i < mastBays; i++) {
    const y0 = -mastHeight + (i / mastBays) * mastHeight;
    const y1 = -mastHeight + ((i + 1) / mastBays) * mastHeight;
    addStrut(group, new THREE.Vector3(-mastHalf, y1, -mastHalf), new THREE.Vector3(mastHalf, y1, -mastHalf), 0.075, craneYellow, disposables);
    addStrut(group, new THREE.Vector3(-mastHalf, y1, mastHalf), new THREE.Vector3(mastHalf, y1, mastHalf), 0.075, craneYellow, disposables);
    addStrut(group, new THREE.Vector3(-mastHalf, y1, -mastHalf), new THREE.Vector3(-mastHalf, y1, mastHalf), 0.075, craneYellow, disposables);
    addStrut(group, new THREE.Vector3(mastHalf, y1, -mastHalf), new THREE.Vector3(mastHalf, y1, mastHalf), 0.075, craneYellow, disposables);
    // Diagonals
    addStrut(group, new THREE.Vector3(-mastHalf, y0, mastHalf), new THREE.Vector3(mastHalf, y1, mastHalf), 0.055, craneYellow, disposables);
    addStrut(group, new THREE.Vector3(-mastHalf, y0, -mastHalf), new THREE.Vector3(mastHalf, y1, -mastHalf), 0.055, craneYellow, disposables);
    addStrut(group, new THREE.Vector3(mastHalf, y0, -mastHalf), new THREE.Vector3(mastHalf, y1, mastHalf), 0.055, craneYellow, disposables);
    addStrut(group, new THREE.Vector3(-mastHalf, y0, -mastHalf), new THREE.Vector3(-mastHalf, y1, mastHalf), 0.055, craneYellow, disposables);
  }

  // Ground concrete footing block
  const padGeo = new THREE.BoxGeometry(5.5, 1.1, 5.5);
  disposables.push(padGeo);
  const pad = new THREE.Mesh(padGeo, concreteMat);
  pad.position.set(0, -mastHeight - 0.55, 0);
  pad.receiveShadow = true;
  group.add(pad);

  // 2. Slewing platform ring & Operator Cab
  const slewGeo = new THREE.CylinderGeometry(1.42, 1.42, 0.55, 24);
  disposables.push(slewGeo);
  const slew = new THREE.Mesh(slewGeo, craneDark);
  slew.position.set(0, 0.28, 0);
  group.add(slew);

  const cabGeo = new THREE.BoxGeometry(1.75, 1.85, 1.45);
  disposables.push(cabGeo);
  const cab = new THREE.Mesh(cabGeo, craneYellow);
  cab.position.set(1.2, 1.15, 1.65);
  const glassGeo = new THREE.BoxGeometry(1.05, 1.1, 1.49);
  disposables.push(glassGeo);
  const cabGlass = new THREE.Mesh(glassGeo, cabGlassMat);
  cabGlass.position.set(1.58, 1.25, 1.65);
  group.add(cab, cabGlass);

  // 3. Apex A-frame tower head & pendant tie-rods
  const apexY = 6.2;
  addStrut(group, new THREE.Vector3(-0.9, 0.5, -0.9), new THREE.Vector3(0, apexY, 0), 0.14, craneYellow, disposables);
  addStrut(group, new THREE.Vector3(-0.9, 0.5, 0.9), new THREE.Vector3(0, apexY, 0), 0.14, craneYellow, disposables);
  addStrut(group, new THREE.Vector3(0.9, 0.5, -0.9), new THREE.Vector3(0, apexY, 0), 0.14, craneYellow, disposables);
  addStrut(group, new THREE.Vector3(0.9, 0.5, 0.9), new THREE.Vector3(0, apexY, 0), 0.14, craneYellow, disposables);

  // Tie rods to counter-jib and main jib
  addStrut(group, new THREE.Vector3(0, apexY, 0), new THREE.Vector3(-counterLenM * 0.85, 1.4, -0.7), 0.045, cableMat, disposables);
  addStrut(group, new THREE.Vector3(0, apexY, 0), new THREE.Vector3(-counterLenM * 0.85, 1.4, 0.7), 0.045, cableMat, disposables);
  addStrut(group, new THREE.Vector3(0, apexY, 0), new THREE.Vector3(spanM * 0.42, 1.9, 0), 0.045, cableMat, disposables);
  addStrut(group, new THREE.Vector3(0, apexY, 0), new THREE.Vector3(spanM * 0.78, 1.75, 0), 0.045, cableMat, disposables);

  // 4. Counter-jib & concrete counterweight blocks
  const cJibGeo = new THREE.BoxGeometry(counterLenM, 0.72, 1.8);
  disposables.push(cJibGeo);
  const cJib = new THREE.Mesh(cJibGeo, craneDark);
  cJib.position.set(-counterLenM * 0.5, 0.85, 0);
  cJib.castShadow = true;
  group.add(cJib);

  for (let b = 0; b < 4; b++) {
    const cwGeo = new THREE.BoxGeometry(0.9, 2.2, 2.55);
    disposables.push(cwGeo);
    const cw = new THREE.Mesh(cwGeo, concreteMat);
    cw.position.set(-counterLenM + 1.2 + b * 1.12, 1.5, 0);
    cw.castShadow = true;
    group.add(cw);
  }

  // 5. Working Jib Container (deflected dynamically)
  const jibContainer = new THREE.Group();
  group.add(jibContainer);

  // Mode A: Open Steel Lattice-Truss Jib (triangular cross-section)
  const trussGroup = new THREE.Group();
  const trussNodes: Array<{ mesh: THREE.Object3D; baseX: number; baseY: number; baseZ: number }> = [];
  const bays = 16;
  const bayLen = spanM / bays;
  const halfW = 0.85;
  const jibH = 1.95;

  for (let i = 0; i < bays; i++) {
    const x0 = i * bayLen;
    const x1 = (i + 1) * bayLen;
    const h0 = jibH * (1 - 0.18 * (i / bays));
    const h1 = jibH * (1 - 0.18 * ((i + 1) / bays));
    const bayGroup = new THREE.Group();

    const pTop0 = new THREE.Vector3(x0, h0, 0);
    const pTop1 = new THREE.Vector3(x1, h1, 0);
    const pBL0 = new THREE.Vector3(x0, 0, -halfW);
    const pBL1 = new THREE.Vector3(x1, 0, -halfW);
    const pBR0 = new THREE.Vector3(x0, 0, halfW);
    const pBR1 = new THREE.Vector3(x1, 0, halfW);

    // Chords
    addStrut(bayGroup, pTop0, pTop1, 0.085, craneYellow, disposables);
    addStrut(bayGroup, pBL0, pBL1, 0.075, craneYellow, disposables);
    addStrut(bayGroup, pBR0, pBR1, 0.075, craneYellow, disposables);
    // Vertical/angled cross frames
    addStrut(bayGroup, pBL1, pTop1, 0.045, craneYellow, disposables);
    addStrut(bayGroup, pBR1, pTop1, 0.045, craneYellow, disposables);
    addStrut(bayGroup, pBL1, pBR1, 0.045, craneDark, disposables);
    // Diagonal web bracing
    const flip = i % 2 === 0;
    addStrut(bayGroup, flip ? pBL0 : pBL1, flip ? pTop1 : pTop0, 0.04, craneYellow, disposables);
    addStrut(bayGroup, flip ? pBR0 : pBR1, flip ? pTop1 : pTop0, 0.04, craneYellow, disposables);
    addStrut(bayGroup, flip ? pBL0 : pBR0, flip ? pBR1 : pBL1, 0.035, craneDark, disposables);

    trussGroup.add(bayGroup);
    trussNodes.push({ mesh: bayGroup, baseX: 0, baseY: 0, baseZ: 0 });
  }
  jibContainer.add(trussGroup);

  // Mode B: Solid Tapered Box-Girder Jib (vertex-colored for heatmaps)
  const boxSegs = 32;
  const boxGeo = new THREE.BoxGeometry(spanM, 1.4, 1.65, boxSegs, 2, 2);
  boxGeo.translate(spanM * 0.5, 0.72, 0);
  const bp = boxGeo.attributes.position as THREE.BufferAttribute;
  const boxColors = new Float32Array(bp.count * 3);
  const boxSpanNorms = new Float32Array(bp.count);
  const yCol = new THREE.Color(0xeab308);
  for (let i = 0; i < bp.count; i++) {
    const x = bp.getX(i);
    const s = Math.max(0, Math.min(1, x / spanM));
    boxSpanNorms[i] = s;
    const taper = 1 - 0.34 * s;
    bp.setY(i, 0.72 + (bp.getY(i) - 0.72) * taper);
    boxColors[i * 3] = yCol.r;
    boxColors[i * 3 + 1] = yCol.g;
    boxColors[i * 3 + 2] = yCol.b;
  }
  boxGeo.setAttribute('color', new THREE.BufferAttribute(boxColors, 3));
  boxGeo.computeVertexNormals();
  disposables.push(boxGeo);

  const boxJibMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    bumpMap: steelTex,
    bumpScale: 0.02,
    roughness: 0.45,
    metalness: 0.52,
  });
  disposables.push(boxJibMat);
  const boxJibMesh = new THREE.Mesh(boxGeo, boxJibMat);
  boxJibMesh.visible = false;
  boxJibMesh.castShadow = true;
  jibContainer.add(boxJibMesh);

  // 6. Trolley, Wire Rope & Suspended Payload
  const trolleyGroup = new THREE.Group();
  const trolBodyGeo = new THREE.BoxGeometry(1.7, 0.48, 1.98);
  disposables.push(trolBodyGeo);
  const trolBody = new THREE.Mesh(trolBodyGeo, craneDark);
  trolBody.position.set(0, -0.22, 0);
  trolleyGroup.add(trolBody);
  trolleyGroup.position.set(18, 0, 0);
  jibContainer.add(trolleyGroup);

  const ropeHeight = 4.6;
  const ropeGeo = new THREE.CylinderGeometry(0.04, 0.04, ropeHeight, 8);
  disposables.push(ropeGeo);
  const wireRopeMesh = new THREE.Mesh(ropeGeo, cableMat);
  wireRopeMesh.position.set(18, -0.45 - ropeHeight * 0.5, 0);
  jibContainer.add(wireRopeMesh);

  const hookGroup = new THREE.Group();
  const hookBlockGeo = new THREE.BoxGeometry(0.55, 0.55, 0.38);
  disposables.push(hookBlockGeo);
  const hookBlock = new THREE.Mesh(hookBlockGeo, craneYellow);
  const cargoGeo = new THREE.BoxGeometry(1.9, 1.3, 1.45);
  disposables.push(cargoGeo);
  const cargo = new THREE.Mesh(cargoGeo, cargoMat);
  cargo.position.set(0, -1.05, 0);
  cargo.castShadow = true;
  hookGroup.add(hookBlock, cargo);
  hookGroup.position.set(18, -0.45 - ropeHeight, 0);
  jibContainer.add(hookGroup);

  // Reference axes & centerline
  const referenceGroup = new THREE.Group();
  const axisLineGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0.85, 0),
    new THREE.Vector3(spanM, 0.85, 0),
  ]);
  const axisLineMat = new THREE.LineBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.7 });
  disposables.push(axisLineGeo, axisLineMat);
  referenceGroup.add(new THREE.Line(axisLineGeo, axisLineMat));
  const triad = createLocalAxesGroup(3.0);
  triad.position.set(0, 0.5, 0);
  referenceGroup.add(triad);
  group.add(referenceGroup);

  // Conceptual Failure / Buckling Overlay
  const failureGroup = new THREE.Group();
  const compGeo = new THREE.BoxGeometry(spanM * 0.25, 0.38, 2.0);
  const compMat = new THREE.MeshBasicMaterial({
    color: 0xff4d4f,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  disposables.push(compGeo, compMat);
  const compZone = new THREE.Mesh(compGeo, compMat);
  compZone.position.set(spanM * 0.14, 0.1, 0);
  failureGroup.add(compZone);
  failureGroup.visible = false;
  jibContainer.add(failureGroup);

  return {
    group,
    jibContainer,
    trussGroup,
    boxJibMesh,
    boxJibMat,
    boxBasePositions: new Float32Array(boxGeo.attributes.position.array),
    boxBaseColors: new Float32Array(boxColors),
    boxSpanNorms,
    trolleyGroup,
    hookGroup,
    wireRopeMesh,
    referenceGroup,
    failureGroup,
    spanM,
    trussNodes,
    disposables,
  };
}

export function setCraneJibGeometry(refs: TowerCraneRefs, jibType: JibGeometryType) {
  refs.trussGroup.visible = jibType === 'truss';
  refs.boxJibMesh.visible = jibType === 'box';
}
