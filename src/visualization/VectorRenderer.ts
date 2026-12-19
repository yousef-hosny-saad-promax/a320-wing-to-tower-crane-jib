import * as THREE from 'three';
import { BeamAnalysisResult, DisplayOptions, ForceVector, LOAD_CATEGORY_META, LoadCategory } from '../types';
import { scaleArrowLength } from '../utils/units';

const MAX_INSTANCES = 650;
const _up = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();
const _origin = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat = new THREE.Matrix4();
const _color = new THREE.Color();
const _pos = new THREE.Vector3();

const SEQUENTIAL_ORDER: LoadCategory[] = [
  'lift',
  'weight',
  'fuel',
  'engine',
  'thrust',
  'drag',
  'inertial',
  'wind',
  'resultant',
  'reaction',
];

function sampleDeflection(analysis: BeamAnalysisResult, x: number): { dy: number; dz: number } {
  const st = analysis.stations;
  if (!st.length) return { dy: 0, dz: 0 };
  const s = Math.max(0, Math.min(1, x / Math.max(analysis.spanM, 0.1)));
  const f = s * (st.length - 1);
  const i0 = Math.floor(f);
  const i1 = Math.min(st.length - 1, i0 + 1);
  const t = f - i0;
  return {
    dy: st[i0].deflectionY_m + (st[i1].deflectionY_m - st[i0].deflectionY_m) * t,
    dz: st[i0].deflectionZ_m + (st[i1].deflectionZ_m - st[i0].deflectionZ_m) * t,
  };
}

/**
 * High-performance GPU InstancedMesh renderer for 100-500+ interactive force vectors.
 * Renders shafts and arrowheads as two synchronized InstancedMeshes with exact
 * direction, magnitude-scaled length, category color coding, and raycast selection.
 */
export class VectorRenderer {
  public group = new THREE.Group();
  public shaftMesh: THREE.InstancedMesh;
  public headMesh: THREE.InstancedMesh;
  private shaftGeo: THREE.CylinderGeometry;
  private headGeo: THREE.ConeGeometry;
  private mat: THREE.MeshStandardMaterial;

  private activeVectors: ForceVector[] = [];
  private instanceToVectorIndex: number[] = [];
  private hoveredVectorId: number | null = null;
  private selectedVectorId: number | null = null;

  constructor() {
    // Unit cylinder along +Y with base at y=0 and top at y=1
    this.shaftGeo = new THREE.CylinderGeometry(0.052, 0.052, 1.0, 8);
    this.shaftGeo.translate(0, 0.5, 0);

    // Unit cone along +Y with base at y=0 and tip at y=1
    this.headGeo = new THREE.ConeGeometry(0.145, 1.0, 10);
    this.headGeo.translate(0, 0.5, 0);

    this.mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.3,
      metalness: 0.15,
      emissive: 0x0f172a,
      emissiveIntensity: 0.2,
    });

    this.shaftMesh = new THREE.InstancedMesh(this.shaftGeo, this.mat, MAX_INSTANCES);
    this.headMesh = new THREE.InstancedMesh(this.headGeo, this.mat, MAX_INSTANCES);

    this.shaftMesh.frustumCulled = false;
    this.headMesh.frustumCulled = false;
    this.shaftMesh.count = 0;
    this.headMesh.count = 0;

    // Pre-allocate instanceColor buffers
    this.shaftMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_INSTANCES * 3), 3);
    this.headMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_INSTANCES * 3), 3);

    this.group.add(this.shaftMesh, this.headMesh);
  }

  setSelection(hoveredId: number | null, selectedId: number | null) {
    this.hoveredVectorId = hoveredId;
    this.selectedVectorId = selectedId;
  }

  getVectorFromInstance(instanceId: number | undefined): ForceVector | null {
    if (instanceId === undefined || instanceId < 0 || instanceId >= this.instanceToVectorIndex.length) {
      return null;
    }
    const idx = this.instanceToVectorIndex[instanceId];
    return this.activeVectors[idx] ?? null;
  }

  update(
    vectors: ForceVector[],
    analysis: BeamAnalysisResult,
    options: DisplayOptions,
    animPhase: number, // 0..1 progressive animation cycle
    isCraneMode: boolean,
  ): number {
    this.activeVectors = vectors;
    this.instanceToVectorIndex = [];

    // Max non-concentrated force magnitude for readable scaling of distributed arrows
    let maxDistMag = 1;
    let maxAnyMag = 1;
    for (const v of vectors) {
      if (v.magnitudeN > maxAnyMag) maxAnyMag = v.magnitudeN;
      if (!v.isConcentrated && v.magnitudeN > maxDistMag) maxDistMag = v.magnitudeN;
    }

    const deflScale = options.deformationScale;
    const L = Math.max(analysis.spanM, 1);
    const maxHeadHeight = isCraneMode ? 0.65 : 0.45;
    let count = 0;

    // Determine active animation mask
    const seqVisibleCount =
      options.animationMode === 'sequential_loads'
        ? Math.max(1, Math.ceil(animPhase * SEQUENTIAL_ORDER.length))
        : SEQUENTIAL_ORDER.length;

    for (let i = 0; i < vectors.length && count < MAX_INSTANCES; i++) {
      const v = vectors[i];
      if (!options.showCategory[v.category]) continue;

      if (options.animationMode === 'root_to_tip') {
        const s = v.stationM / L;
        if (s > animPhase * 1.05) continue;
      } else if (options.animationMode === 'sequential_loads') {
        const catOrder = SEQUENTIAL_ORDER.indexOf(v.category);
        if (catOrder >= seqVisibleCount) continue;
      }

      const refMax = v.isConcentrated ? Math.max(maxAnyMag, maxDistMag) : maxDistMag;
      const baseLen = scaleArrowLength(v.magnitudeN, refMax, options.vectorScaleMode, options.arrowScale);
      const totalLen = (v.isConcentrated ? baseLen * 1.38 + 0.85 : baseLen) * (isCraneMode ? 1.35 : 1.0);
      const headLen = Math.min(totalLen * 0.34, v.isConcentrated ? maxHeadHeight * 1.45 : maxHeadHeight);
      const shaftLen = Math.max(0.08, totalLen - headLen);

      const isSelected = v.id === this.selectedVectorId;
      const isHovered = v.id === this.hoveredVectorId;
      const radiusMult =
        (v.isConcentrated ? 2.15 : 0.92) *
        (isCraneMode ? 1.25 : 1.0) *
        (isSelected ? 1.65 : isHovered ? 1.35 : 1.0);

      // Apply beam deflection offset to arrow origin so arrows track deformed wing/jib
      const defl = sampleDeflection(analysis, v.stationM);
      _origin.set(
        v.origin[0],
        v.origin[1] + defl.dy * deflScale,
        v.origin[2] + defl.dz * deflScale,
      );

      _dir.set(v.direction[0], v.direction[1], v.direction[2]);
      if (_dir.lengthSq() < 1e-6) continue;
      _dir.normalize();
      _quat.setFromUnitVectors(_up, _dir);

      // Color highlight for selected / hovered vector
      _color.setHex(LOAD_CATEGORY_META[v.category].hex);
      if (isSelected) {
        _color.setHex(0xffffff);
      } else if (isHovered) {
        _color.lerp(new THREE.Color(0xffffff), 0.55);
      }

      // Shaft transform
      _pos.copy(_origin);
      _scale.set(radiusMult, shaftLen, radiusMult);
      _mat.compose(_pos, _quat, _scale);
      this.shaftMesh.setMatrixAt(count, _mat);
      this.shaftMesh.setColorAt(count, _color);

      // Arrowhead transform at end of shaft
      _pos.copy(_origin).addScaledVector(_dir, shaftLen);
      _scale.set(radiusMult, headLen, radiusMult);
      _mat.compose(_pos, _quat, _scale);
      this.headMesh.setMatrixAt(count, _mat);
      this.headMesh.setColorAt(count, _color);

      this.instanceToVectorIndex.push(i);
      count++;
    }

    this.shaftMesh.count = count;
    this.headMesh.count = count;
    this.shaftMesh.instanceMatrix.needsUpdate = true;
    this.headMesh.instanceMatrix.needsUpdate = true;
    if (this.shaftMesh.instanceColor) this.shaftMesh.instanceColor.needsUpdate = true;
    if (this.headMesh.instanceColor) this.headMesh.instanceColor.needsUpdate = true;

    this.shaftMesh.computeBoundingSphere();
    this.headMesh.computeBoundingSphere();

    return count;
  }

  getActiveVectorCount(): number {
    return this.shaftMesh.count;
  }

  dispose() {
    this.shaftGeo.dispose();
    this.headGeo.dispose();
    this.mat.dispose();
  }
}
