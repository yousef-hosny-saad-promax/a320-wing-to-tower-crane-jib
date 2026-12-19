import { BeamAnalysisResult } from '../types';
import { WingMeshRefs } from '../geometry/A320Wing';
import { BeamMeshRefs } from '../geometry/CantileverBeam';
import { TowerCraneRefs } from '../geometry/TowerCrane';

function sampleBeamAt(analysis: BeamAnalysisResult, x: number): { dy: number; dz: number; twist: number } {
  const st = analysis.stations;
  if (!st.length) return { dy: 0, dz: 0, twist: 0 };
  const s = Math.max(0, Math.min(1, x / Math.max(analysis.spanM, 0.1)));
  const f = s * (st.length - 1);
  const i0 = Math.floor(f);
  const i1 = Math.min(st.length - 1, i0 + 1);
  const t = f - i0;
  return {
    dy: st[i0].deflectionY_m + (st[i1].deflectionY_m - st[i0].deflectionY_m) * t,
    dz: st[i0].deflectionZ_m + (st[i1].deflectionZ_m - st[i0].deflectionZ_m) * t,
    twist: st[i0].twistRad + (st[i1].twistRad - st[i0].twistRad) * t,
  };
}

export function applyWingDeformation(
  refs: WingMeshRefs,
  analysis: BeamAnalysisResult,
  scaleFactor: number,
  engineStationM: number,
) {
  const geo = refs.skinMesh.geometry;
  const posAttr = geo.attributes.position as any;
  const base = refs.baseSkinPositions;
  const count = posAttr.count;

  for (let i = 0; i < count; i++) {
    const bx = base[i * 3];
    const by = base[i * 3 + 1];
    const bz = base[i * 3 + 2];
    const d = sampleBeamAt(analysis, bx);
    // Subtle visual twist clamping to prevent geometry inversion under huge scales
    const twist = Math.max(-0.35, Math.min(0.35, d.twist * scaleFactor * 0.4));
    const dzOffset = d.dz * scaleFactor;
    posAttr.setXYZ(i, bx, by + d.dy * scaleFactor + Math.sin(twist) * bz * 0.15, bz + dzOffset);
  }
  posAttr.needsUpdate = true;
  geo.computeVertexNormals();

  // Offset internal wingbox ribs & spars to track skin deformation
  for (const item of refs.baseSparsData) {
    const d = sampleBeamAt(analysis, item.baseX);
    item.mesh.position.set(
      item.baseX,
      item.baseY + d.dy * scaleFactor,
      item.baseZ + d.dz * scaleFactor,
    );
  }

  // Offset engine assembly at its station
  const ed = sampleBeamAt(analysis, engineStationM);
  refs.engineGroup.position.x = engineStationM;
  refs.engineGroup.position.y = ed.dy * scaleFactor + (engineStationM / Math.max(analysis.spanM, 1)) * analysis.spanM * Math.tan((5 * Math.PI) / 180);
  refs.engineGroup.position.z = -1.45 + (engineStationM / Math.max(analysis.spanM, 1)) * (analysis.spanM * 0.43) + 0.5 + ed.dz * scaleFactor;

  // Offset wingtip sharklet & fence
  const tipD = sampleBeamAt(analysis, analysis.spanM);
  refs.sharkletGroup.position.set(0, tipD.dy * scaleFactor, tipD.dz * scaleFactor);
  refs.fenceGroup.position.set(0, tipD.dy * scaleFactor, tipD.dz * scaleFactor);
}

export function applyBeamDeformation(
  refs: BeamMeshRefs,
  analysis: BeamAnalysisResult,
  scaleFactor: number,
) {
  const geo = refs.beamMesh.geometry;
  const posAttr = geo.attributes.position as any;
  const base = refs.basePositions;

  for (let i = 0; i < posAttr.count; i++) {
    const bx = base[i * 3];
    const by = base[i * 3 + 1];
    const bz = base[i * 3 + 2];
    const d = sampleBeamAt(analysis, bx);
    posAttr.setXYZ(i, bx, by + d.dy * scaleFactor, bz + d.dz * scaleFactor);
  }
  posAttr.needsUpdate = true;
  geo.computeVertexNormals();
}

export function applyCraneDeformation(
  refs: TowerCraneRefs,
  analysis: BeamAnalysisResult,
  scaleFactor: number,
  trolleyPositionM: number,
) {
  // Move truss bays vertically/laterally along deflection curve
  const bayCount = refs.trussNodes.length;
  const bayLen = refs.spanM / Math.max(bayCount, 1);
  for (let i = 0; i < bayCount; i++) {
    const xMid = (i + 0.5) * bayLen;
    const d = sampleBeamAt(analysis, xMid);
    refs.trussNodes[i].mesh.position.set(0, d.dy * scaleFactor, d.dz * scaleFactor);
  }

  // Deform solid box-girder jib
  const geo = refs.boxJibMesh.geometry;
  const posAttr = geo.attributes.position as any;
  const base = refs.boxBasePositions;
  for (let i = 0; i < posAttr.count; i++) {
    const bx = base[i * 3];
    const by = base[i * 3 + 1];
    const bz = base[i * 3 + 2];
    const d = sampleBeamAt(analysis, bx);
    posAttr.setXYZ(i, bx, by + d.dy * scaleFactor, bz + d.dz * scaleFactor);
  }
  posAttr.needsUpdate = true;
  geo.computeVertexNormals();

  // Move trolley, steel wire rope, and suspended hook physically to trolleyPositionM
  const tx = Math.max(1.5, Math.min(refs.spanM - 0.5, trolleyPositionM));
  const td = sampleBeamAt(analysis, tx);
  const dy = td.dy * scaleFactor;
  const dz = td.dz * scaleFactor;

  refs.trolleyGroup.position.set(tx, dy, dz);
  refs.wireRopeMesh.position.set(tx, dy - 0.45 - 2.3, dz);
  refs.hookGroup.position.set(tx, dy - 5.05, dz);
}
