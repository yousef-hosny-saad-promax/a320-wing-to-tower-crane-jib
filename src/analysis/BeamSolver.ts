import { BeamAnalysisResult, BeamStationResult, ConcentratedLoad } from '../types';
import { computeShearForceProfile } from './ShearForce';
import { computeBendingMomentProfile } from './BendingMoment';
import { computeTorsionProfile } from './Torsion';
import { computeDeflectionProfile } from './Deflection';

export interface BeamSolverInput {
  spanM: number;
  numStations?: number;
  /** Samples distributed loads (N/m) and torsion (N·m/m) at station y (m) */
  sampleDistributed: (y: number) => {
    qLift_Npm: number;
    qWeight_Npm: number; // negative (down)
    qFuel_Npm: number; // negative (down)
    qWind_Npm: number; // lateral (+Z)
    qDrag_Npm?: number; // aerodynamic drag aft (+Z)
    qInertial_Npm: number; // vertical (+up / -down)
    tDist_NmPerM: number; // torque about shear center
    ei_Nm2: number;
    gj_Nm2: number;
    halfDepthM: number; // c distance for nominal bending stress M*c/I
  };
  concentratedLoads: ConcentratedLoad[];
  elasticModulusPa: number;
  assumptions: string[];
}

export function solveCantileverBeam(input: BeamSolverInput): BeamAnalysisResult {
  const n = Math.max(21, input.numStations ?? 61);
  const L = Math.max(0.5, input.spanM);
  const yGrid: number[] = [];
  const qYGrid: number[] = [];
  const qZGrid: number[] = [];
  const tDistGrid: number[] = [];
  const eiGrid: number[] = [];
  const gjGrid: number[] = [];
  const halfDepthGrid: number[] = [];

  const qLiftArr: number[] = [];
  const qWeightArr: number[] = [];
  const qFuelArr: number[] = [];
  const qWindArr: number[] = [];
  const qDragArr: number[] = [];
  const qInertialArr: number[] = [];

  for (let i = 0; i < n; i++) {
    const y = (i / (n - 1)) * L;
    yGrid.push(y);
    const s = input.sampleDistributed(y);
    const qDrag = s.qDrag_Npm ?? 0;
    qLiftArr.push(s.qLift_Npm);
    qWeightArr.push(s.qWeight_Npm);
    qFuelArr.push(s.qFuel_Npm);
    qWindArr.push(s.qWind_Npm);
    qDragArr.push(qDrag);
    qInertialArr.push(s.qInertial_Npm);

    qYGrid.push(s.qLift_Npm + s.qWeight_Npm + s.qFuel_Npm + s.qInertial_Npm);
    qZGrid.push(s.qWind_Npm + qDrag);
    tDistGrid.push(s.tDist_NmPerM);
    eiGrid.push(Math.max(s.ei_Nm2, 1e3));
    gjGrid.push(Math.max(s.gj_Nm2, 1e3));
    halfDepthGrid.push(Math.max(s.halfDepthM, 0.05));
  }

  const shearY = computeShearForceProfile(yGrid, qYGrid, input.concentratedLoads, 'y');
  const shearZ = computeShearForceProfile(yGrid, qZGrid, input.concentratedLoads, 'z');
  const momentZ = computeBendingMomentProfile(yGrid, qYGrid, input.concentratedLoads, 'y');
  const momentY = computeBendingMomentProfile(yGrid, qZGrid, input.concentratedLoads, 'z');
  const { torque, twistRad } = computeTorsionProfile(yGrid, tDistGrid, gjGrid, input.concentratedLoads);
  const { slopeRad, deflectionM: deflectionY } = computeDeflectionProfile(yGrid, momentZ, eiGrid);
  const { deflectionM: deflectionZ } = computeDeflectionProfile(yGrid, momentY, eiGrid);

  // Category totals via trapezoidal integration
  const trapz = (arr: number[]) => {
    let sum = 0;
    for (let i = 0; i < n - 1; i++) {
      sum += 0.5 * (arr[i] + arr[i + 1]) * (yGrid[i + 1] - yGrid[i]);
    }
    return sum;
  };

  const totalLiftN = trapz(qLiftArr);
  const totalWeightN = trapz(qWeightArr);
  const totalFuelN = trapz(qFuelArr);
  const totalInertialN = trapz(qInertialArr);
  const totalEngineOrPayloadN = input.concentratedLoads.reduce((acc, c) => acc + c.forceY_N, 0);

  let maxAbsShearN = 0;
  let maxAbsMomentNm = 0;
  let maxAbsTorqueNm = 0;
  let maxAbsDeflectionM = 0;
  let maxAbsStressPa = 0;

  const stations: BeamStationResult[] = yGrid.map((y, i) => {
    const iM4 = Math.max(eiGrid[i] / Math.max(input.elasticModulusPa, 1), 1e-9);
    const nominalStressPa = (momentZ[i] * halfDepthGrid[i]) / iM4;

    maxAbsShearN = Math.max(maxAbsShearN, Math.hypot(shearY[i], shearZ[i]));
    maxAbsMomentNm = Math.max(maxAbsMomentNm, Math.hypot(momentZ[i], momentY[i]));
    maxAbsTorqueNm = Math.max(maxAbsTorqueNm, Math.abs(torque[i]));
    maxAbsDeflectionM = Math.max(maxAbsDeflectionM, Math.hypot(deflectionY[i], deflectionZ[i]));
    maxAbsStressPa = Math.max(maxAbsStressPa, Math.abs(nominalStressPa));

    return {
      y,
      qY_Npm: qYGrid[i],
      qZ_Npm: qZGrid[i],
      qLift_Npm: qLiftArr[i],
      qWeight_Npm: qWeightArr[i],
      qFuel_Npm: qFuelArr[i],
      qWind_Npm: qWindArr[i],
      qDrag_Npm: qDragArr[i],
      qInertial_Npm: qInertialArr[i],
      tDist_NmPerM: tDistGrid[i],
      shearY_N: shearY[i],
      shearZ_N: shearZ[i],
      momentZ_Nm: momentZ[i],
      momentY_Nm: momentY[i],
      torque_Nm: torque[i],
      slopeRad: slopeRad[i],
      deflectionY_m: deflectionY[i],
      deflectionZ_m: deflectionZ[i],
      twistRad: twistRad[i],
      ei_Nm2: eiGrid[i],
      nominalStressPa,
    };
  });

  const totalVerticalForceN = shearY[0] ?? 0;
  const totalHorizontalForceN = shearZ[0] ?? 0;

  return {
    spanM: L,
    stations,
    totalVerticalForceN,
    totalHorizontalForceN,
    totalLiftN,
    totalWeightN,
    totalFuelN,
    totalEngineOrPayloadN,
    totalInertialN,
    rootReactionY_N: -totalVerticalForceN,
    rootReactionZ_N: -totalHorizontalForceN,
    rootBendingMomentNm: momentZ[0] ?? 0,
    rootLateralMomentNm: momentY[0] ?? 0,
    rootTorqueNm: torque[0] ?? 0,
    maxAbsShearN,
    maxAbsMomentNm,
    maxAbsTorqueNm,
    maxAbsDeflectionM,
    maxAbsStressPa,
    tipDeflectionY_m: deflectionY[n - 1] ?? 0,
    tipDeflectionZ_m: deflectionZ[n - 1] ?? 0,
    assumptions: input.assumptions,
    provenance: 'CALCULATED VALUE',
  };
}
