import * as THREE from 'three';
import { BeamAnalysisResult } from '../types';
import { sampleEngineeringHeatmap } from '../geometry/StructuralSections';
import { WingMeshRefs } from '../geometry/A320Wing';
import { BeamMeshRefs } from '../geometry/CantileverBeam';
import { TowerCraneRefs } from '../geometry/TowerCrane';

const _col = new THREE.Color();

function sampleIntensity(
  analysis: BeamAnalysisResult,
  s: number,
  mode: 'load' | 'stress',
): number {
  const st = analysis.stations;
  if (!st.length) return 0;
  const idx = Math.min(st.length - 1, Math.max(0, Math.round(s * (st.length - 1))));
  const row = st[idx];
  if (mode === 'stress') {
    const maxS = Math.max(analysis.maxAbsStressPa, 1);
    return Math.abs(row.nominalStressPa) / maxS;
  }
  // Distributed load intensity magnitude
  const qMag = Math.hypot(row.qY_Npm, row.qZ_Npm);
  const maxQ = st.reduce((m, r) => Math.max(m, Math.hypot(r.qY_Npm, r.qZ_Npm)), 1);
  return qMag / maxQ;
}

export function applyWingHeatmap(
  refs: WingMeshRefs,
  analysis: BeamAnalysisResult,
  showHeatmap: boolean,
  showStress: boolean,
) {
  const geo = refs.skinMesh.geometry;
  const colAttr = geo.attributes.color as THREE.BufferAttribute;

  if (!showHeatmap && !showStress) {
    colAttr.array.set(refs.baseSkinColors);
    colAttr.needsUpdate = true;
    return;
  }

  const mode: 'load' | 'stress' = showStress ? 'stress' : 'load';
  for (let i = 0; i < colAttr.count; i++) {
    const s = refs.skinSpanNorms[i];
    const t = sampleIntensity(analysis, s, mode);
    sampleEngineeringHeatmap(t, _col);
    colAttr.setXYZ(i, _col.r, _col.g, _col.b);
  }
  colAttr.needsUpdate = true;
}

export function applyBeamHeatmap(
  refs: BeamMeshRefs,
  analysis: BeamAnalysisResult,
  showHeatmap: boolean,
  showStress: boolean,
) {
  const geo = refs.beamMesh.geometry;
  const colAttr = geo.attributes.color as THREE.BufferAttribute;

  if (!showHeatmap && !showStress) {
    colAttr.array.set(refs.baseColors);
    colAttr.needsUpdate = true;
    return;
  }

  const mode: 'load' | 'stress' = showStress ? 'stress' : 'load';
  for (let i = 0; i < colAttr.count; i++) {
    const s = refs.spanNorms[i];
    const t = sampleIntensity(analysis, s, mode);
    sampleEngineeringHeatmap(t, _col);
    colAttr.setXYZ(i, _col.r, _col.g, _col.b);
  }
  colAttr.needsUpdate = true;
}

export function applyCraneHeatmap(
  refs: TowerCraneRefs,
  analysis: BeamAnalysisResult,
  showHeatmap: boolean,
  showStress: boolean,
) {
  const geo = refs.boxJibMesh.geometry;
  const colAttr = geo.attributes.color as THREE.BufferAttribute;

  if (!showHeatmap && !showStress) {
    colAttr.array.set(refs.boxBaseColors);
    colAttr.needsUpdate = true;
    return;
  }

  const mode: 'load' | 'stress' = showStress ? 'stress' : 'load';
  for (let i = 0; i < colAttr.count; i++) {
    const s = refs.boxSpanNorms[i];
    const t = sampleIntensity(analysis, s, mode);
    sampleEngineeringHeatmap(t, _col);
    colAttr.setXYZ(i, _col.r, _col.g, _col.b);
  }
  colAttr.needsUpdate = true;
}
