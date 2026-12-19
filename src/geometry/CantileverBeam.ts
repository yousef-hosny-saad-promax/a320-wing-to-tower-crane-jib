import * as THREE from 'three';
import { createLocalAxesGroup } from './StructuralSections';

export interface BeamMeshRefs {
  group: THREE.Group;
  beamMesh: THREE.Mesh;
  beamMat: THREE.MeshStandardMaterial;
  basePositions: Float32Array;
  baseColors: Float32Array;
  spanNorms: Float32Array;
  disposables: Array<{ dispose: () => void }>;
}

/**
 * Intermediate equivalent horizontal cantilever beam showing the structural abstraction
 * bridging the Airbus A320 wing and the horizontal tower crane jib.
 */
export function buildCantileverBeam(spanM = 18): BeamMeshRefs {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const segs = 32;
  const beamGeo = new THREE.BoxGeometry(spanM, 1.35, 1.85, segs, 2, 2);
  beamGeo.translate(spanM * 0.5, 0, 0);

  const posAttr = beamGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const spanNorms = new Float32Array(posAttr.count);
  const baseCol = new THREE.Color(0x64748b);

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const s = Math.max(0, Math.min(1, x / spanM));
    spanNorms[i] = s;
    // Slight structural taper toward free tip
    const taper = 1 - 0.35 * s;
    posAttr.setY(i, posAttr.getY(i) * taper);
    posAttr.setZ(i, posAttr.getZ(i) * (1 - 0.25 * s));
    colors[i * 3] = baseCol.r;
    colors[i * 3 + 1] = baseCol.g;
    colors[i * 3 + 2] = baseCol.b;
  }
  beamGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  beamGeo.computeVertexNormals();
  disposables.push(beamGeo);

  const beamMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.65,
  });
  disposables.push(beamMat);

  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.castShadow = true;
  beamMesh.receiveShadow = true;
  group.add(beamMesh);

  // Fixed root concrete/steel support wall
  const wallGeo = new THREE.BoxGeometry(0.9, 6.2, 5.2);
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.52, metalness: 0.35 });
  disposables.push(wallGeo, wallMat);
  const wall = new THREE.Mesh(wallGeo, wallMat);
  wall.position.set(-0.45, 0, 0);
  group.add(wall);

  // Anchor hatch bars representing fixed cantilever boundary (u=0, w=0, dw/dy=0)
  const barMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.6 });
  disposables.push(barMat);
  for (let i = -2; i <= 2; i++) {
    const barGeo = new THREE.BoxGeometry(1.1, 0.14, 4.9);
    disposables.push(barGeo);
    const bar = new THREE.Mesh(barGeo, barMat);
    bar.position.set(-0.95, i * 1.15, 0);
    bar.rotation.z = 0.52;
    group.add(bar);
  }

  const triad = createLocalAxesGroup(2.5);
  triad.position.set(0.1, 0.9, 0);
  group.add(triad);

  return {
    group,
    beamMesh,
    beamMat,
    basePositions: new Float32Array(beamGeo.attributes.position.array),
    baseColors: new Float32Array(colors),
    spanNorms,
    disposables,
  };
}
