import {
  BeamAnalysisResult,
  ConcentratedLoad,
  CraneParams,
  ForceVector,
  StationDataPoint,
  WingParams,
} from '../types';
import { solveCantileverBeam } from '../analysis/BeamSolver';
import { DataManager } from '../data/DataManager';
import { GRAVITY_MS2 } from '../utils/units';
import {
  evaluateCraneEI,
  evaluateLiftDistribution,
  evaluateWingDragNpm,
  evaluateWingEI,
  evaluateWingFuelNpm,
  evaluateWingWeightNpm,
  wingChordAt,
  wingThicknessAt,
} from './LoadDistribution';
import { generateCraneForceVectors, generateWingForceVectors } from './LoadVectors';

export interface SolvedModelOutput {
  analysis: BeamAnalysisResult;
  vectors: ForceVector[];
}

export class LoadManager {
  constructor(private dataManager: DataManager) {}

  solveWing(params: WingParams, arrowDensity: number, isStraightBeam = false): SolvedModelOutput {
    const L = params.spanM;
    const tabulatedRows: StationDataPoint[] = this.dataManager.getTabulatedRows();
    const imported = this.dataManager.getImportedDataset();
    const importedRows = imported ? imported.rows : null;
    const useImported = params.liftDistribution === 'imported' && !!importedRows && importedRows.length >= 2;
    const isTabulated = params.liftDistribution === 'tabulated';

    const activeLift =
      params.loadCase === 'combined' ||
      params.loadCase === 'lift' ||
      params.loadCase === 'maneuver_pos' ||
      params.loadCase === 'maneuver_neg' ||
      params.loadCase === 'gust';
    const activeWeight =
      params.loadCase === 'combined' ||
      params.loadCase === 'weight' ||
      params.loadCase === 'maneuver_pos' ||
      params.loadCase === 'maneuver_neg';
    const activeFuel =
      params.showFuelTanks &&
      params.fuelFillRatio > 0 &&
      (params.loadCase === 'combined' ||
        params.loadCase === 'fuel' ||
        params.loadCase === 'maneuver_pos' ||
        params.loadCase === 'maneuver_neg');
    const activeEngine =
      params.showEngine &&
      (params.loadCase === 'combined' ||
        params.loadCase === 'engine' ||
        params.loadCase === 'maneuver_pos' ||
        params.loadCase === 'maneuver_neg');
    const activeGust = params.loadCase === 'gust' || (params.loadCase === 'combined' && params.gustPeakNpm > 0);
    const activeWind = params.windPeakNpm > 0 && (params.loadCase === 'combined' || params.loadCase === 'gust');
    const activeWingDrag =
      params.wingDragPeakNpm > 0 &&
      (params.loadCase === 'combined' ||
        params.loadCase === 'drag_thrust' ||
        params.loadCase === 'maneuver_pos' ||
        params.loadCase === 'maneuver_neg' ||
        params.loadCase === 'gust');
    const activeThrust =
      params.showEngine &&
      params.engineThrustN > 0 &&
      (params.loadCase === 'combined' ||
        params.loadCase === 'drag_thrust' ||
        params.loadCase === 'engine' ||
        params.loadCase === 'maneuver_pos' ||
        params.loadCase === 'maneuver_neg');
    const activeFanDrag =
      params.showEngine &&
      params.engineFanDragN > 0 &&
      (params.loadCase === 'combined' ||
        params.loadCase === 'drag_thrust' ||
        params.loadCase === 'engine' ||
        params.loadCase === 'maneuver_pos' ||
        params.loadCase === 'maneuver_neg');

    const loadFactor =
      params.loadCase === 'maneuver_pos'
        ? Math.max(0.1, Math.abs(params.loadFactor))
        : params.loadCase === 'maneuver_neg'
          ? -Math.max(0.1, Math.abs(params.loadFactor))
          : params.loadCase === 'combined'
            ? params.loadFactor
            : 1.0;

    const concentratedLoads: ConcentratedLoad[] = [];
    const ex = Math.min(L - 0.5, Math.max(1.5, params.engineStationM));
    if (activeEngine) {
      const fy = -params.engineMassKg * GRAVITY_MS2 * loadFactor;
      // Engine ahead of elastic axis produces nose-down torque opposing lift nose-up torque
      const torqueX = -fy * params.engineOffsetM;
      concentratedLoads.push({
        stationM: ex,
        forceY_N: fy,
        forceZ_N: 0,
        torqueX_Nm: torqueX,
        category: 'engine',
        label: 'Engine + Pylon',
      });
    }
    if (activeThrust) {
      concentratedLoads.push({
        stationM: ex,
        forceY_N: 0,
        forceZ_N: -params.engineThrustN,
        torqueX_Nm: 0,
        category: 'thrust',
        label: 'Turbofan Thrust',
      });
    }
    if (activeFanDrag) {
      concentratedLoads.push({
        stationM: ex,
        forceY_N: 0,
        forceZ_N: params.engineFanDragN,
        torqueX_Nm: 0,
        category: 'drag',
        label: 'Turbofan Fan & Nacelle Drag',
      });
    }

    const analysis = solveCantileverBeam({
      spanM: L,
      numStations: 61,
      elasticModulusPa: params.elasticModulusPa,
      concentratedLoads,
      sampleDistributed: (y) => {
        const s = y / Math.max(L, 0.1);
        const qLift = activeLift
          ? evaluateLiftDistribution(y, L, params.liftDistribution, params.liftScaleFactor, tabulatedRows, importedRows) *
            loadFactor
          : 0;
        const qWeight = activeWeight
          ? -evaluateWingWeightNpm(y, L, params.weightScaleFactor, useImported, tabulatedRows, importedRows, isTabulated) *
            loadFactor
          : 0;
        const qFuel = activeFuel
          ? -evaluateWingFuelNpm(y, L, params.fuelFillRatio, useImported, tabulatedRows, importedRows, isTabulated) *
            loadFactor
          : 0;
        const gustProfile = Math.sin(Math.PI * Math.min(1, s * 0.92 + 0.08));
        const qInertial = activeGust ? params.gustPeakNpm * gustProfile : 0;
        const qWind = activeWind ? params.windPeakNpm * (0.65 + 0.35 * s) : 0;
        const qDrag = activeWingDrag ? evaluateWingDragNpm(y, L, params.wingDragPeakNpm) : 0;

        // Distributed torsion about elastic axis (shear center)
        const tDist = (qLift + qInertial) * params.liftOffsetM - qWeight * (0.06 * wingChordAt(y, L));
        const ei = evaluateWingEI(y, L, params.elasticModulusPa, params.inertiaRootM4);
        const gj = ei * 0.38; // Illustrative torsional-to-bending rigidity ratio
        const halfDepthM = 0.5 * wingThicknessAt(y, L);

        return {
          qLift_Npm: qLift,
          qWeight_Npm: qWeight,
          qFuel_Npm: qFuel,
          qWind_Npm: qWind,
          qDrag_Npm: qDrag,
          qInertial_Npm: qInertial,
          tDist_NmPerM: tDist,
          ei_Nm2: ei,
          gj_Nm2: gj,
          halfDepthM,
        };
      },
      assumptions: [
        '1D Euler-Bernoulli cantilever beam fixed at fuselage root (y = 0).',
        'Small-deflection linear elasticity; no aeroelastic coupling or wingbox shear lag.',
        'Nominal stress σ = M·c/I represents simplified bending only — NOT certified FEA.',
        useImported
          ? `Lift/mass curves sampled from dataset: ${imported?.metadata.documentReference}.`
          : 'Built-in curves are explicitly labeled ILLUSTRATIVE MODEL values (not official Airbus data).',
      ],
    });

    const vectors = generateWingForceVectors({
      params,
      arrowDensity,
      tabulatedRows,
      importedRows,
      importedMeta: imported ? imported.metadata : null,
      getSource: (id) => this.dataManager.getSourceMetadata(id),
      analysis,
      isStraightBeam,
    });

    return { analysis, vectors };
  }

  solveCrane(params: CraneParams, arrowDensity: number): SolvedModelOutput {
    const L = params.spanM;
    const tx = Math.max(1.5, Math.min(L - 0.5, params.trolleyPositionM));

    const activeWeight = params.loadCase === 'combined' || params.loadCase === 'self_weight';
    const activeTrolley = params.loadCase === 'combined' || params.loadCase === 'trolley_hoist';
    const activePayload = params.loadCase === 'combined' || params.loadCase === 'payload';
    const activeWind =
      params.windLoadNpm > 0 && (params.loadCase === 'combined' || params.loadCase === 'wind');
    const activeDynamic = params.loadCase === 'combined' || params.loadCase === 'dynamic';

    const windRad = (params.windDirectionDeg * Math.PI) / 180;
    const windZComponent = Math.cos(windRad);

    const concentratedLoads: ConcentratedLoad[] = [];
    if (activeTrolley) {
      concentratedLoads.push({
        stationM: tx,
        forceY_N: -params.trolleyMassKg * GRAVITY_MS2,
        forceZ_N: 0,
        torqueX_Nm: 0,
        category: 'engine',
        label: 'Trolley & Hoist',
      });
    }
    if (activePayload) {
      const staticN = params.payloadMassKg * GRAVITY_MS2;
      const dynHoistN = activeDynamic ? params.payloadMassKg * params.hoistAccelMs2 : 0;
      const totalN = Math.max(0, staticN + dynHoistN);
      const dynLateralSlewN = activeDynamic
        ? params.payloadMassKg * params.slewAccelTipMs2 * (tx / L)
        : 0;
      concentratedLoads.push({
        stationM: tx,
        forceY_N: -totalN,
        forceZ_N: dynLateralSlewN,
        torqueX_Nm: dynLateralSlewN * 0.45,
        category: 'engine',
        label: 'Suspended Payload',
      });
    }

    const analysis = solveCantileverBeam({
      spanM: L,
      numStations: 61,
      elasticModulusPa: params.elasticModulusPa,
      concentratedLoads,
      sampleDistributed: (y) => {
        const s = y / Math.max(L, 0.1);
        const qWeight = activeWeight ? -params.jibWeightNpm : 0;
        const massPerM = params.jibWeightNpm / GRAVITY_MS2;
        const qSlewZ = activeDynamic ? massPerM * params.slewAccelTipMs2 * s : 0;
        const qWindZ = activeWind ? params.windLoadNpm * windZComponent : 0;
        const qZ = qWindZ + qSlewZ;
        const ei = evaluateCraneEI(y, L, params.elasticModulusPa, params.inertiaRootM4);
        const gj = ei * 0.28;

        return {
          qLift_Npm: 0,
          qWeight_Npm: qWeight,
          qFuel_Npm: 0,
          qWind_Npm: qZ,
          qInertial_Npm: 0,
          tDist_NmPerM: qZ * 0.55,
          ei_Nm2: ei,
          gj_Nm2: gj,
          halfDepthM: 0.9,
        };
      },
      assumptions: [
        'Equivalent horizontal cantilever jib fixed at tower mast slewing ring (y = 0).',
        'Counter-jib ballast equilibrates overturning moment at the mast (not shown in jib span diagram).',
        'Trolley/payload modeled as concentrated point loads at exact slider station.',
        'Educational preliminary beam model — not certified crane design software (EN 14439 / FEM).',
      ],
    });

    const vectors = generateCraneForceVectors({
      params,
      arrowDensity,
      getSource: (id) => this.dataManager.getSourceMetadata(id),
      analysis,
    });

    return { analysis, vectors };
  }
}
