import * as THREE from 'three';
import {
  wingChordAt,
  wingDihedralYAt,
  wingLeadingEdgeZAt,
  wingShearCenterZAt,
  wingThicknessAt,
} from '../loads/LoadDistribution';
import { WingTipConfig } from '../types';
import { buildAirfoilProfile, createLocalAxesGroup, createPanelTexture } from './StructuralSections';

export interface WingMeshRefs {
  group: THREE.Group;
  skinMesh: THREE.Mesh;
  skinMat: THREE.MeshStandardMaterial;
  ghostSkinMesh: THREE.Mesh;
  internalsGroup: THREE.Group;
  fuelGroup: THREE.Group;
  engineGroup: THREE.Group;
  sharkletGroup: THREE.Group;
  fenceGroup: THREE.Group;
  fuselageGroup: THREE.Group;
  referenceGroup: THREE.Group;
  failureGroup: THREE.Group;
  baseSkinPositions: Float32Array;
  baseSkinColors: Float32Array;
  skinSpanNorms: Float32Array;
  baseSparsData: Array<{ mesh: THREE.Object3D; baseX: number; baseY: number; baseZ: number }>;
  disposables: Array<{ dispose: () => void }>;
}

/**
 * Builds a high-detail composite A320-inspired semi-wing group:
 * - Lofted supercritical airfoil skin with vertex colors for heatmap/stress
 * - Internal wingbox (front spar, rear spar, ribs, stringers)
 * - Inner and outer fuel tank bay volumes
 * - Fuselage root barrel + fixed boundary wall indicator
 * - Selectable Sharklet or Wingtip Fence
 * - Composite Engine + Pylon assembly
 */
export function buildA320Wing(spanM = 15.5): WingMeshRefs {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const profile = buildAirfoilProfile(18);
  const profileCount = profile.length;
  const spanSegs = 28;

  const panelTex = createPanelTexture('aluminum');
  disposables.push(panelTex);

  // Build lofted wing skin BufferGeometry
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const skinSpanNorms: number[] = [];

  const baseColor = new THREE.Color(0xcad4e0);

  for (let i = 0; i <= spanSegs; i++) {
    const s = i / spanSegs;
    const x = s * spanM;
    const chord = wingChordAt(x, spanM);
    const leZ = wingLeadingEdgeZAt(x, spanM);
    const thick = wingThicknessAt(x, spanM);
    const dihY = wingDihedralYAt(x, spanM);

    // Subtle geometric washout twist (-2.5 deg at tip)
    const twistRad = -s * ((2.5 * Math.PI) / 180);
    const cosT = Math.cos(twistRad);
    const sinT = Math.sin(twistRad);

    for (let j = 0; j < profileCount; j++) {
      const p = profile[j];
      const localZ = (p.u - 0.35) * chord;
      const localY = p.v * thick * 1.15; // NACA yt peaks near 0.50 -> realistic ~14.5% t/c wing profile
      const rotZ = localZ * cosT - localY * sinT;
      const rotY = localZ * sinT + localY * cosT;

      positions.push(x, dihY + rotY, leZ + 0.35 * chord + rotZ);
      uvs.push(s * 2.5, j / (profileCount - 1));
      colors.push(baseColor.r, baseColor.g, baseColor.b);
      skinSpanNorms.push(s);
    }
  }

  for (let i = 0; i < spanSegs; i++) {
    for (let j = 0; j < profileCount - 1; j++) {
      const a = i * profileCount + j;
      const b = (i + 1) * profileCount + j;
      const c = (i + 1) * profileCount + (j + 1);
      const d = i * profileCount + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const skinGeo = new THREE.BufferGeometry();
  skinGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  skinGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  skinGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  skinGeo.setIndex(indices);
  skinGeo.computeVertexNormals();
  disposables.push(skinGeo);

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    bumpMap: panelTex,
    bumpScale: 0.015,
    roughness: 0.38,
    metalness: 0.32,
    side: THREE.DoubleSide,
    transparent: false,
    opacity: 1.0,
  });
  disposables.push(skinMat);

  const skinMesh = new THREE.Mesh(skinGeo, skinMat);
  skinMesh.castShadow = true;
  skinMesh.receiveShadow = true;
  group.add(skinMesh);

  // Undeformed reference wireframe/ghost skin
  const ghostMat = new THREE.MeshBasicMaterial({
    color: 0x64748b,
    wireframe: true,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  disposables.push(ghostMat);
  const ghostSkinMesh = new THREE.Mesh(skinGeo, ghostMat);
  ghostSkinMesh.visible = false;
  group.add(ghostSkinMesh);

  // Internal Wingbox Structure (Front Spar, Rear Spar, Wing Ribs, Stringers)
  const internalsGroup = new THREE.Group();
  const baseSparsData: Array<{ mesh: THREE.Object3D; baseX: number; baseY: number; baseZ: number }> = [];

  const sparMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.42,
    metalness: 0.72,
  });
  const ribMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.5,
    metalness: 0.58,
  });
  const stringerMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.35,
    metalness: 0.78,
  });
  disposables.push(sparMat, ribMat, stringerMat);

  // Front and rear spar segments
  for (let i = 0; i < spanSegs; i++) {
    const s0 = i / spanSegs;
    const s1 = (i + 1) / spanSegs;
    const xm = 0.5 * (s0 + s1) * spanM;
    const dx = (s1 - s0) * spanM;
    const chord = wingChordAt(xm, spanM);
    const thick = wingThicknessAt(xm, spanM);
    const dihY = wingDihedralYAt(xm, spanM);
    const leZ = wingLeadingEdgeZAt(xm, spanM);

    for (const sparFrac of [0.22, 0.64]) {
      const z0 = wingLeadingEdgeZAt(s0 * spanM, spanM) + sparFrac * wingChordAt(s0 * spanM, spanM);
      const z1 = wingLeadingEdgeZAt(s1 * spanM, spanM) + sparFrac * wingChordAt(s1 * spanM, spanM);
      const y0 = wingDihedralYAt(s0 * spanM, spanM);
      const y1 = wingDihedralYAt(s1 * spanM, spanM);
      const segLen = Math.hypot(dx, y1 - y0, z1 - z0);
      const sparGeo = new THREE.BoxGeometry(segLen, Math.max(0.08, thick * 0.78), 0.09);
      disposables.push(sparGeo);
      const segMesh = new THREE.Mesh(sparGeo, sparMat);
      segMesh.position.set(xm, dihY, leZ + sparFrac * chord);
      const dir = new THREE.Vector3(dx, y1 - y0, z1 - z0).normalize();
      segMesh.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
      internalsGroup.add(segMesh);
      baseSparsData.push({
        mesh: segMesh,
        baseX: segMesh.position.x,
        baseY: segMesh.position.y,
        baseZ: segMesh.position.z,
      });
    }
  }

  // Chordwise ribs
  const ribCount = 15;
  for (let i = 0; i <= ribCount; i++) {
    const s = i / ribCount;
    const x = s * spanM;
    const chord = wingChordAt(x, spanM);
    const thick = wingThicknessAt(x, spanM);
    const dihY = wingDihedralYAt(x, spanM);
    const leZ = wingLeadingEdgeZAt(x, spanM);
    const ribLen = chord * 0.44;
    const ribGeo = new THREE.BoxGeometry(0.07, Math.max(0.06, thick * 0.72), ribLen);
    disposables.push(ribGeo);
    const rib = new THREE.Mesh(ribGeo, ribMat);
    rib.position.set(x, dihY, leZ + 0.43 * chord);
    internalsGroup.add(rib);
    baseSparsData.push({ mesh: rib, baseX: rib.position.x, baseY: rib.position.y, baseZ: rib.position.z });
  }

  // Stringers running along upper/lower wingbox chord center
  for (let k = 0; k < 2; k++) {
    const frac = k === 0 ? 0.34 : 0.52;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 16; i++) {
      const s = i / 16;
      const x = s * spanM;
      pts.push(
        new THREE.Vector3(
          x,
          wingDihedralYAt(x, spanM) + wingThicknessAt(x, spanM) * 0.36,
          wingLeadingEdgeZAt(x, spanM) + frac * wingChordAt(x, spanM),
        ),
      );
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.032, 6, false);
    disposables.push(tubeGeo);
    const strMesh = new THREE.Mesh(tubeGeo, stringerMat);
    internalsGroup.add(strMesh);
  }
  internalsGroup.visible = false;
  group.add(internalsGroup);

  // Inner & Outer Fuel Tank Bay Volumes
  const fuelGroup = new THREE.Group();
  const fuelMat = new THREE.MeshStandardMaterial({
    color: 0xffd60a,
    emissive: 0x785600,
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.38,
    roughness: 0.25,
    metalness: 0.1,
    depthWrite: false,
  });
  disposables.push(fuelMat);

  for (const tankRange of [
    [0.06, 0.50],
    [0.54, 0.78],
  ]) {
    const s0 = tankRange[0];
    const s1 = tankRange[1];
    const xm = 0.5 * (s0 + s1) * spanM;
    const len = (s1 - s0) * spanM;
    const chord = wingChordAt(xm, spanM);
    const thick = wingThicknessAt(xm, spanM);
    const dihY = wingDihedralYAt(xm, spanM);
    const z0 = wingLeadingEdgeZAt(s0 * spanM, spanM) + 0.43 * wingChordAt(s0 * spanM, spanM);
    const z1 = wingLeadingEdgeZAt(s1 * spanM, spanM) + 0.43 * wingChordAt(s1 * spanM, spanM);
    const geo = new THREE.BoxGeometry(len, thick * 0.54, chord * 0.36);
    disposables.push(geo);
    const mesh = new THREE.Mesh(geo, fuelMat);
    mesh.position.set(xm, dihY, 0.5 * (z0 + z1));
    mesh.rotation.y = -Math.atan2(z1 - z0, len);
    fuelGroup.add(mesh);
  }
  fuelGroup.visible = true;
  group.add(fuelGroup);

  // Wingtip Devices: Sharklet & Fence
  const tipX = spanM;
  const tipChord = wingChordAt(tipX, spanM);
  const tipLeZ = wingLeadingEdgeZAt(tipX, spanM);
  const tipDihY = wingDihedralYAt(tipX, spanM);
  const tipMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.32,
    metalness: 0.25,
  });
  const tipAccentMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.38,
    metalness: 0.2,
  });
  disposables.push(tipMat, tipAccentMat);

  // Sharklet
  const sharkletGroup = new THREE.Group();
  const sShape = new THREE.Shape();
  sShape.moveTo(0, 0);
  sShape.lineTo(tipChord * 0.85, 0);
  sShape.lineTo(tipChord * 1.15, 2.35);
  sShape.lineTo(tipChord * 0.65, 2.35);
  sShape.closePath();
  const sGeo = new THREE.ExtrudeGeometry(sShape, {
    depth: 0.1,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  sGeo.rotateY(-Math.PI / 2);
  disposables.push(sGeo);
  const sharkMesh = new THREE.Mesh(sGeo, tipAccentMat);
  sharkMesh.position.set(tipX + 0.06, tipDihY, tipLeZ + tipChord * 0.92);
  sharkMesh.rotation.z = -0.18;
  sharkletGroup.add(sharkMesh);
  group.add(sharkletGroup);

  // Classic A320 Wingtip Fence
  const fenceGroup = new THREE.Group();
  const fShape = new THREE.Shape();
  fShape.moveTo(0, 0);
  fShape.lineTo(tipChord * 0.92, 0);
  fShape.lineTo(tipChord * 1.05, 0.95);
  fShape.lineTo(tipChord * 0.45, 0.95);
  fShape.lineTo(0, 0);
  fShape.lineTo(tipChord * 0.42, -0.78);
  fShape.lineTo(tipChord * 0.88, -0.78);
  fShape.lineTo(tipChord * 0.92, 0);
  const fGeo = new THREE.ExtrudeGeometry(fShape, { depth: 0.07, bevelEnabled: false });
  fGeo.rotateY(-Math.PI / 2);
  disposables.push(fGeo);
  const fenceMesh = new THREE.Mesh(fGeo, tipMat);
  fenceMesh.position.set(tipX + 0.04, tipDihY, tipLeZ + tipChord * 0.05);
  fenceGroup.add(fenceMesh);
  fenceGroup.visible = false;
  group.add(fenceGroup);

  // Composite Engine & Pylon
  const engineGroup = new THREE.Group();
  const engMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.34, metalness: 0.4 });
  const engDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.7 });
  const engChromeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.16, metalness: 0.92 });
  disposables.push(engMat, engDarkMat, engChromeMat);

  const nacelleGeo = new THREE.CylinderGeometry(0.92, 0.76, 3.6, 24, 1, false);
  nacelleGeo.rotateX(Math.PI / 2);
  disposables.push(nacelleGeo);
  const nacelle = new THREE.Mesh(nacelleGeo, engMat);
  nacelle.position.set(0, -1.25, -0.65);
  nacelle.castShadow = true;

  const lipGeo = new THREE.TorusGeometry(0.9, 0.09, 12, 28);
  disposables.push(lipGeo);
  const lip = new THREE.Mesh(lipGeo, engChromeMat);
  lip.position.set(0, -1.25, -2.42);

  const coreGeo = new THREE.ConeGeometry(0.45, 1.35, 18);
  coreGeo.rotateX(Math.PI / 2);
  disposables.push(coreGeo);
  const core = new THREE.Mesh(coreGeo, engDarkMat);
  core.position.set(0, -1.25, 1.3);

  const fanDiskGeo = new THREE.CylinderGeometry(0.84, 0.84, 0.12, 20);
  fanDiskGeo.rotateX(Math.PI / 2);
  disposables.push(fanDiskGeo);
  const fanDisk = new THREE.Mesh(fanDiskGeo, engDarkMat);
  fanDisk.position.set(0, -1.25, -2.25);

  const pylonGeo = new THREE.BoxGeometry(0.32, 1.15, 2.35);
  disposables.push(pylonGeo);
  const pylon = new THREE.Mesh(pylonGeo, sparMat);
  pylon.position.set(0, -0.45, -0.3);

  engineGroup.add(nacelle, lip, core, fanDisk, pylon);
  engineGroup.position.set(5.2, wingDihedralYAt(5.2, spanM), wingLeadingEdgeZAt(5.2, spanM) + 0.5);
  group.add(engineGroup);

  // Fuselage root barrel + fixed boundary support flange
  const fuselageGroup = new THREE.Group();
  const fuseMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.58,
    metalness: 0.3,
    transparent: true,
    opacity: 0.72,
  });
  const clampMat = new THREE.MeshStandardMaterial({
    color: 0x3b82f6,
    roughness: 0.4,
    metalness: 0.6,
  });
  disposables.push(fuseMat, clampMat);

  const fuseGeo = new THREE.CylinderGeometry(2.02, 2.02, 11.5, 28);
  fuseGeo.rotateX(Math.PI / 2);
  disposables.push(fuseGeo);
  const fuseMesh = new THREE.Mesh(fuseGeo, fuseMat);
  fuseMesh.position.set(-2.02, 1.05, 1.0);
  fuselageGroup.add(fuseMesh);

  // Fixed boundary clamp ring plate at wing root x = 0
  const plateGeo = new THREE.BoxGeometry(0.24, 1.65, 5.9);
  disposables.push(plateGeo);
  const rootPlate = new THREE.Mesh(plateGeo, clampMat);
  rootPlate.position.set(-0.08, 0.05, wingLeadingEdgeZAt(0, spanM) + 2.6);
  fuselageGroup.add(rootPlate);
  group.add(fuselageGroup);

  // Reference lines: shear center centerline, span stations, local triad
  const referenceGroup = new THREE.Group();
  const scPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 20; i++) {
    const x = (i / 20) * spanM;
    scPts.push(new THREE.Vector3(x, wingDihedralYAt(x, spanM), wingShearCenterZAt(x, spanM)));
  }
  const scLineGeo = new THREE.BufferGeometry().setFromPoints(scPts);
  const scLineMat = new THREE.LineBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.85 });
  disposables.push(scLineGeo, scLineMat);
  referenceGroup.add(new THREE.Line(scLineGeo, scLineMat));

  // Station reference ticks every 25% span
  for (const frac of [0.25, 0.5, 0.75, 1.0]) {
    const x = frac * spanM;
    const c = wingChordAt(x, spanM);
    const le = wingLeadingEdgeZAt(x, spanM);
    const dy = wingDihedralYAt(x, spanM) + wingThicknessAt(x, spanM) * 0.56;
    const tickGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(x, dy, le),
      new THREE.Vector3(x, dy, le + c),
    ]);
    const tickMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55 });
    disposables.push(tickGeo, tickMat);
    referenceGroup.add(new THREE.Line(tickGeo, tickMat));
  }

  const triad = createLocalAxesGroup(2.5);
  triad.position.set(0, 0.25, wingShearCenterZAt(0, spanM));
  referenceGroup.add(triad);
  group.add(referenceGroup);

  // Conceptual Failure / Buckling Education Overlay Group
  const failureGroup = new THREE.Group();
  const buckleGeo = new THREE.BoxGeometry(spanM * 0.28, 0.14, 1.9);
  const buckleMat = new THREE.MeshBasicMaterial({
    color: 0xff4d4f,
    transparent: true,
    opacity: 0.48,
    wireframe: false,
    depthWrite: false,
  });
  disposables.push(buckleGeo, buckleMat);
  const buckleZone = new THREE.Mesh(buckleGeo, buckleMat);
  buckleZone.position.set(spanM * 0.16, 0.42, wingShearCenterZAt(spanM * 0.16, spanM));
  failureGroup.add(buckleZone);

  const ringGeo = new THREE.TorusGeometry(1.15, 0.06, 10, 28);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.72 });
  disposables.push(ringGeo, ringMat);
  const rootMomentRing = new THREE.Mesh(ringGeo, ringMat);
  rootMomentRing.rotation.y = Math.PI / 2;
  rootMomentRing.position.set(0.3, 0.1, wingShearCenterZAt(0, spanM));
  failureGroup.add(rootMomentRing);
  failureGroup.visible = false;
  group.add(failureGroup);

  const baseSkinPositions = new Float32Array(skinGeo.attributes.position.array);
  const baseSkinColors = new Float32Array(skinGeo.attributes.color.array);

  return {
    group,
    skinMesh,
    skinMat,
    ghostSkinMesh,
    internalsGroup,
    fuelGroup,
    engineGroup,
    sharkletGroup,
    fenceGroup,
    fuselageGroup,
    referenceGroup,
    failureGroup,
    baseSkinPositions,
    baseSkinColors,
    skinSpanNorms: new Float32Array(skinSpanNorms),
    baseSparsData,
    disposables,
  };
}

export function setWingTipConfig(refs: WingMeshRefs, cfg: WingTipConfig) {
  refs.sharkletGroup.visible = cfg === 'sharklet';
  refs.fenceGroup.visible = cfg === 'fence';
}
