import {
  BeamAnalysisResult,
  CraneParams,
  ForceVector,
  SourceMetadata,
  StationDataPoint,
  WingParams,
} from '../types';
import { GRAVITY_MS2 } from '../utils/units';
import {
  evaluateLiftDistribution,
  evaluateWingDragNpm,
  evaluateWingFuelNpm,
  evaluateWingWeightNpm,
  wingChordAt,
  wingDihedralYAt,
  wingLeadingEdgeZAt,
  wingShearCenterZAt,
  wingThicknessAt,
} from './LoadDistribution';
import { WING_LOAD_CASES, CRANE_LOAD_CASES } from './LoadCases';

export interface WingVectorContext {
  params: WingParams;
  arrowDensity: number;
  tabulatedRows: StationDataPoint[];
  importedRows: StationDataPoint[] | null;
  importedMeta: SourceMetadata | null;
  getSource: (id: string) => SourceMetadata;
  analysis: BeamAnalysisResult;
  /** When true, aligns all arrows squarely onto the straight horizontal cantilever beam (Z=0, no sweep/dihedral). */
  isStraightBeam?: boolean;
}

export function generateWingForceVectors(ctx: WingVectorContext): ForceVector[] {
  const {
    params,
    arrowDensity,
    tabulatedRows,
    importedRows,
    importedMeta,
    getSource,
    analysis,
    isStraightBeam = false,
  } = ctx;
  const L = params.spanM;
  const vectors: ForceVector[] = [];
  let nextId = 1;

  const caseInfo = WING_LOAD_CASES.find((c) => c.id === params.loadCase) ?? WING_LOAD_CASES[0];
  const useImported = params.liftDistribution === 'imported' && !!importedRows && importedRows.length >= 2;
  const isTabulated = params.liftDistribution === 'tabulated';

  const liftMeta = useImported && importedMeta ? importedMeta : getSource('illustrative_wing_lift');
  const weightMeta = useImported && importedMeta ? importedMeta : getSource('illustrative_wing_weight');
  const fuelMeta = useImported && importedMeta ? importedMeta : getSource('illustrative_wing_fuel');
  const engineMeta = getSource('illustrative_wing_engine');
  const dragMeta = getSource('illustrative_wing_drag');
  const thrustMeta = getSource('illustrative_wing_thrust');
  const dynMeta = getSource('illustrative_wing_dynamic');
  const calcMeta = getSource('calculated_solver');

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

  // Allocate spanwise stations and chordwise rows to reach requested arrowDensity (100..500)
  const activeCats =
    (activeLift ? 1 : 0) + (activeWeight ? 1 : 0) + (activeFuel ? 1 : 0) + (activeGust ? 1 : 0);
  const spanCount = Math.min(
    56,
    Math.max(22, Math.round(arrowDensity / Math.max(activeCats * 1.95, 2.0))),
  );
  const chordRowsLift = activeLift ? Math.max(2, Math.min(4, Math.round((arrowDensity * 0.44) / spanCount))) : 0;
  const chordRowsWeight = activeWeight ? Math.max(1, Math.min(3, Math.round((arrowDensity * 0.28) / spanCount))) : 0;
  const chordRowsFuel = activeFuel ? Math.max(1, Math.min(2, Math.round((arrowDensity * 0.19) / spanCount))) : 0;
  const dx = L / Math.max(spanCount - 1, 1);

  for (let i = 0; i < spanCount; i++) {
    const s = spanCount > 1 ? i / (spanCount - 1) : 0;
    const x = Math.min(L - 0.15, Math.max(0.25, s * L));
    const chord = wingChordAt(x, L);
    const leZ = wingLeadingEdgeZAt(x, L);
    const thick = wingThicknessAt(x, L);
    const dihY = isStraightBeam ? 0 : wingDihedralYAt(x, L);
    const scZ = isStraightBeam ? 0 : wingShearCenterZAt(x, L);

    // Tapered beam half-extents matching CantileverBeam.ts (BoxGeometry H=1.35, Z=1.85)
    const beamHalfH = 0.675 * (1 - 0.35 * s);
    const beamHalfW = 0.925 * (1 - 0.25 * s);

    // 1. Aerodynamic lift distributed arrows (upward cyan)
    if (activeLift) {
      const qL = evaluateLiftDistribution(x, L, params.liftDistribution, params.liftScaleFactor, tabulatedRows, importedRows);
      const liftDirSign = loadFactor >= 0 ? 1 : -1;
      const liftPerStation = qL * dx * Math.abs(loadFactor);
      const perArrow = liftPerStation / Math.max(chordRowsLift, 1);

      for (let r = 0; r < chordRowsLift; r++) {
        let z: number;
        let ySurf: number;
        if (isStraightBeam) {
          const t = chordRowsLift === 1 ? 0 : (r / (chordRowsLift - 1)) * 2 - 1;
          z = t * beamHalfW * 0.72;
          ySurf = liftDirSign >= 0 ? beamHalfH : -beamHalfH;
        } else {
          const frac = chordRowsLift === 1 ? 0.28 : 0.16 + (r / (chordRowsLift - 1)) * 0.34;
          z = leZ + frac * chord;
          ySurf = dihY + (liftDirSign >= 0 ? thick * 0.42 : -thick * 0.36);
        }
        const signedForce = perArrow * liftDirSign;

        vectors.push({
          id: nextId++,
          category: 'lift',
          origin: [x, ySurf, z],
          direction: [0, liftDirSign, 0],
          magnitudeN: Math.abs(signedForce),
          componentsN: [0, signedForce, 0],
          stationM: x,
          isConcentrated: false,
          label: `Lift q_L(${x.toFixed(1)}m)`,
          loadCaseLabel: caseInfo.label,
          sourceId: liftMeta.id,
          sourceMetadata: liftMeta,
        });
      }
    }

    // 2. Structural dead weight arrows (downward red)
    if (activeWeight) {
      const qW = evaluateWingWeightNpm(x, L, params.weightScaleFactor, useImported, tabulatedRows, importedRows, isTabulated);
      const gFactor = Math.abs(loadFactor);
      const signY = loadFactor >= 0 ? -1 : 1; // positive maneuver pulls downward inertia, neg pushes up
      const perArrow = (qW * dx * gFactor) / Math.max(chordRowsWeight, 1);

      for (let r = 0; r < chordRowsWeight; r++) {
        let z: number;
        let ySurf: number;
        if (isStraightBeam) {
          const t = chordRowsWeight === 1 ? 0 : (r / (chordRowsWeight - 1)) * 2 - 1;
          z = t * beamHalfW * 0.65;
          ySurf = signY * beamHalfH;
        } else {
          const frac = chordRowsWeight === 1 ? 0.48 : 0.30 + (r / (chordRowsWeight - 1)) * 0.42;
          z = leZ + frac * chord;
          ySurf = dihY + signY * thick * 0.45;
        }
        vectors.push({
          id: nextId++,
          category: 'weight',
          origin: [x, ySurf, z],
          direction: [0, signY, 0],
          magnitudeN: Math.abs(perArrow),
          componentsN: [0, signY * Math.abs(perArrow), 0],
          stationM: x,
          isConcentrated: false,
          label: `Structural Weight (${x.toFixed(1)}m)`,
          loadCaseLabel: caseInfo.label,
          sourceId: weightMeta.id,
          sourceMetadata: weightMeta,
        });
      }
    }

    // 3. Fuel mass arrows (downward yellow inside tank span)
    if (activeFuel) {
      const qF = evaluateWingFuelNpm(x, L, params.fuelFillRatio, useImported, tabulatedRows, importedRows, isTabulated);
      if (qF > 50) {
        const signY = loadFactor >= 0 ? -1 : 1;
        const perArrow = (qF * dx * Math.abs(loadFactor)) / Math.max(chordRowsFuel, 1);
        for (let r = 0; r < chordRowsFuel; r++) {
          let z: number;
          let ySurf: number;
          if (isStraightBeam) {
            const t = chordRowsFuel === 1 ? 0 : (r / (chordRowsFuel - 1)) * 2 - 1;
            z = t * beamHalfW * 0.4;
            ySurf = signY * beamHalfH;
          } else {
            const frac = chordRowsFuel === 1 ? 0.40 : 0.28 + (r / (chordRowsFuel - 1)) * 0.24;
            z = leZ + frac * chord;
            ySurf = dihY + signY * thick * 0.42;
          }
          vectors.push({
            id: nextId++,
            category: 'fuel',
            origin: [x, ySurf, z],
            direction: [0, signY, 0],
            magnitudeN: Math.abs(perArrow),
            componentsN: [0, signY * Math.abs(perArrow), 0],
            stationM: x,
            isConcentrated: false,
            label: `Fuel Load (${x.toFixed(1)}m)`,
            loadCaseLabel: caseInfo.label,
            sourceId: fuelMeta.id,
            sourceMetadata: fuelMeta,
          });
        }
      }
    }

    // 4. Incremental gust load arrows (green)
    if (activeGust && params.gustPeakNpm > 0 && i % 2 === 0) {
      const gustProfile = Math.sin(Math.PI * Math.min(1, s * 0.92 + 0.08));
      const forceN = params.gustPeakNpm * gustProfile * dx * 2;
      vectors.push({
        id: nextId++,
        category: 'inertial',
        origin: [
          x,
          isStraightBeam ? beamHalfH + 0.08 : dihY + thick * 0.55,
          isStraightBeam ? 0 : scZ - 0.15 * chord,
        ],
        direction: [0, 1, 0],
        magnitudeN: Math.abs(forceN),
        componentsN: [0, forceN, 0],
        stationM: x,
        isConcentrated: false,
        label: `Gust Increment (${x.toFixed(1)}m)`,
        loadCaseLabel: caseInfo.label,
        sourceId: dynMeta.id,
        sourceMetadata: dynMeta,
      });
    }

    // 5. Lateral crosswind arrows (purple)
    if (activeWind && i % 3 === 0) {
      const forceN = params.windPeakNpm * (0.65 + 0.35 * s) * dx * 3;
      vectors.push({
        id: nextId++,
        category: 'wind',
        origin: [x, isStraightBeam ? 0 : dihY, isStraightBeam ? -beamHalfW : leZ],
        direction: [0, 0, 1],
        magnitudeN: Math.abs(forceN),
        componentsN: [0, 0, forceN],
        stationM: x,
        isConcentrated: false,
        label: `Crosswind Load (${x.toFixed(1)}m)`,
        loadCaseLabel: caseInfo.label,
        sourceId: dynMeta.id,
        sourceMetadata: dynMeta,
      });
    }

    // 5b. Distributed wing aerodynamic drag arrows (pink, trailing edge pointing aft +Z)
    if (activeWingDrag && i % 2 === 0) {
      const qD = evaluateWingDragNpm(x, L, params.wingDragPeakNpm);
      const forceN = qD * dx * 2;
      if (forceN > 1) {
        vectors.push({
          id: nextId++,
          category: 'drag',
          origin: [
            x,
            isStraightBeam ? 0 : dihY + thick * 0.08,
            isStraightBeam ? beamHalfW : leZ + chord,
          ],
          direction: [0, 0, 1],
          magnitudeN: Math.abs(forceN),
          componentsN: [0, 0, forceN],
          stationM: x,
          isConcentrated: false,
          label: `Wing Aero Drag q_D(${x.toFixed(1)}m)`,
          loadCaseLabel: caseInfo.label,
          sourceId: dragMeta.id,
          sourceMetadata: dragMeta,
        });
      }
    }

    // 6. Net resultant vector along shear center every 3rd station (white)
    if (i % 3 === 0) {
      const stIdx = Math.min(analysis.stations.length - 1, Math.round(s * (analysis.stations.length - 1)));
      const st = analysis.stations[stIdx];
      const fY = st.qY_Npm * dx * 3;
      const fZ = st.qZ_Npm * dx * 3;
      const mag = Math.hypot(fY, fZ);
      if (mag > 1) {
        vectors.push({
          id: nextId++,
          category: 'resultant',
          origin: [x, isStraightBeam ? (fY >= 0 ? beamHalfH : -beamHalfH) : dihY, scZ],
          direction: [0, fY / mag, fZ / mag],
          magnitudeN: mag,
          componentsN: [0, fY, fZ],
          stationM: x,
          isConcentrated: false,
          label: `Station Resultant (${x.toFixed(1)}m)`,
          loadCaseLabel: caseInfo.label,
          sourceId: calcMeta.id,
          sourceMetadata: calcMeta,
        });
      }
    }
  }

  // Concentrated engine + pylon, forward thrust, and turbofan fan/nacelle drag vectors
  const ex = Math.min(L - 1, Math.max(2, params.engineStationM));
  const es = ex / Math.max(L, 0.1);
  const beamHalfHEng = 0.675 * (1 - 0.35 * es);
  const beamHalfWEng = 0.925 * (1 - 0.25 * es);
  const engDihY = isStraightBeam ? 0 : wingDihedralYAt(ex, L);
  const engLeZ = isStraightBeam ? 0 : wingLeadingEdgeZAt(ex, L);
  const engScZ = isStraightBeam ? 0 : wingShearCenterZAt(ex, L);
  const engGroupZ = engLeZ + 0.5;

  if (activeEngine) {
    const ez = isStraightBeam ? 0 : engScZ - params.engineOffsetM;
    const engineWeightN = params.engineMassKg * GRAVITY_MS2 * Math.abs(loadFactor);
    const signY = loadFactor >= 0 ? -1 : 1;

    vectors.push({
      id: nextId++,
      category: 'engine',
      origin: [ex, isStraightBeam ? signY * beamHalfHEng : engDihY - 1.15, ez],
      direction: [0, signY, 0],
      magnitudeN: engineWeightN,
      componentsN: [0, signY * engineWeightN, 0],
      stationM: ex,
      isConcentrated: true,
      label: `Engine + Pylon Load (${params.engineMassKg.toFixed(0)} kg × ${Math.abs(loadFactor).toFixed(2)}g)`,
      loadCaseLabel: caseInfo.label,
      sourceId: engineMeta.id,
      sourceMetadata: engineMeta,
    });
  }

  if (activeThrust) {
    vectors.push({
      id: nextId++,
      category: 'thrust',
      origin: [
        ex,
        isStraightBeam ? 0 : engDihY - 1.25,
        isStraightBeam ? -beamHalfWEng : engGroupZ - 2.48,
      ],
      direction: [0, 0, -1],
      magnitudeN: params.engineThrustN,
      componentsN: [0, 0, -params.engineThrustN],
      stationM: ex,
      isConcentrated: true,
      label: `Turbofan Net Thrust (-Z Forward)`,
      loadCaseLabel: caseInfo.label,
      sourceId: thrustMeta.id,
      sourceMetadata: thrustMeta,
    });
  }

  if (activeFanDrag) {
    const fanRamDragN = params.engineFanDragN * 0.65;
    const nacelleDragN = params.engineFanDragN * 0.35;

    // Fan / ram inlet drag positioned just outboard of the fan shroud lip pointing aft (+Z)
    vectors.push({
      id: nextId++,
      category: 'drag',
      origin: [
        isStraightBeam ? ex + 0.45 : ex + 0.98,
        isStraightBeam ? 0 : engDihY - 1.25,
        isStraightBeam ? beamHalfWEng : engGroupZ - 2.15,
      ],
      direction: [0, 0, 1],
      magnitudeN: fanRamDragN,
      componentsN: [0, 0, fanRamDragN],
      stationM: ex,
      isConcentrated: true,
      label: `Turbofan Fan / Ram Drag (+Z Aft)`,
      loadCaseLabel: caseInfo.label,
      sourceId: dragMeta.id,
      sourceMetadata: dragMeta,
    });

    // Nacelle external skin / core exhaust drag trailing behind the exhaust cone pointing aft (+Z)
    vectors.push({
      id: nextId++,
      category: 'drag',
      origin: [
        isStraightBeam ? ex - 0.45 : ex,
        isStraightBeam ? 0 : engDihY - 1.25,
        isStraightBeam ? beamHalfWEng : engGroupZ + 1.55,
      ],
      direction: [0, 0, 1],
      magnitudeN: nacelleDragN,
      componentsN: [0, 0, nacelleDragN],
      stationM: ex,
      isConcentrated: true,
      label: `Nacelle & Core Form Drag (+Z Aft)`,
      loadCaseLabel: caseInfo.label,
      sourceId: dragMeta.id,
      sourceMetadata: dragMeta,
    });
  }

  // Root support reaction arrow (large blue vector)
  const rY = analysis.rootReactionY_N;
  const rZ = analysis.rootReactionZ_N;
  const rMag = Math.hypot(rY, rZ);
  if (rMag > 1) {
    vectors.push({
      id: nextId++,
      category: 'reaction',
      origin: [0.05, 0, isStraightBeam ? 0 : wingShearCenterZAt(0, L)],
      direction: [0, rY / rMag, rZ / rMag],
      magnitudeN: rMag,
      componentsN: [0, rY, rZ],
      stationM: 0,
      isConcentrated: true,
      label: isStraightBeam ? 'Fixed Root Support Reaction Force' : 'Fixed Wing-Root Reaction Force',
      loadCaseLabel: caseInfo.label,
      sourceId: calcMeta.id,
      sourceMetadata: calcMeta,
    });
  }

  return vectors;
}

export interface CraneVectorContext {
  params: CraneParams;
  arrowDensity: number;
  getSource: (id: string) => SourceMetadata;
  analysis: BeamAnalysisResult;
}

export function generateCraneForceVectors(ctx: CraneVectorContext): ForceVector[] {
  const { params, arrowDensity, getSource, analysis } = ctx;
  const L = params.spanM;
  const vectors: ForceVector[] = [];
  let nextId = 1;

  const caseInfo = CRANE_LOAD_CASES.find((c) => c.id === params.loadCase) ?? CRANE_LOAD_CASES[0];
  const craneMeta = getSource('illustrative_crane_model');
  const calcMeta = getSource('calculated_solver');

  const activeWeight = params.loadCase === 'combined' || params.loadCase === 'self_weight';
  const activeTrolley = params.loadCase === 'combined' || params.loadCase === 'trolley_hoist';
  const activePayload = params.loadCase === 'combined' || params.loadCase === 'payload';
  const activeWind =
    params.windLoadNpm > 0 && (params.loadCase === 'combined' || params.loadCase === 'wind');
  const activeDynamic = params.loadCase === 'combined' || params.loadCase === 'dynamic';

  // Distribute self-weight, wind, inertial, and resultant arrows matching arrowDensity
  const perStationArrows =
    (activeWeight ? 2 : 0) +
    (activeWind ? 1 : 0) +
    (activeDynamic && Math.abs(params.slewAccelTipMs2) > 0.05 ? 0.5 : 0) +
    0.25;
  const spanCount = Math.max(24, Math.min(110, Math.round(arrowDensity / Math.max(perStationArrows, 1))));
  const dx = L / Math.max(spanCount - 1, 1);
  const jibHalfWidth = 0.85;
  const windRad = (params.windDirectionDeg * Math.PI) / 180;
  const windDirZ = Math.cos(windRad);
  const windDirX = Math.sin(windRad);

  for (let i = 0; i < spanCount; i++) {
    const s = spanCount > 1 ? i / (spanCount - 1) : 0;
    const x = Math.min(L - 0.15, Math.max(0.4, s * L));

    if (activeWeight) {
      // Place 2 chord rows of self-weight arrows along the jib steel chords
      for (const zSign of [-1, 1]) {
        const forceN = (params.jibWeightNpm * dx) * 0.5;
        vectors.push({
          id: nextId++,
          category: 'weight',
          origin: [x, -0.1, zSign * jibHalfWidth],
          direction: [0, -1, 0],
          magnitudeN: forceN,
          componentsN: [0, -forceN, 0],
          stationM: x,
          isConcentrated: false,
          label: `Jib Self-Weight (${x.toFixed(1)}m)`,
          loadCaseLabel: caseInfo.label,
          sourceId: craneMeta.id,
          sourceMetadata: craneMeta,
        });
      }
    }

    if (activeWind) {
      const windPerStation = params.windLoadNpm * dx;
      const wz = windDirZ;
      const wx = windDirX;
      const mag = Math.hypot(wx, wz) || 1;
      vectors.push({
        id: nextId++,
        category: 'wind',
        origin: [x, 0.85, -jibHalfWidth - 0.05],
        direction: [wx / mag, 0, wz / mag],
        magnitudeN: windPerStation,
        componentsN: [(wx / mag) * windPerStation, 0, (wz / mag) * windPerStation],
        stationM: x,
        isConcentrated: false,
        label: `Lateral Wind Load (${x.toFixed(1)}m)`,
        loadCaseLabel: caseInfo.label,
        sourceId: craneMeta.id,
        sourceMetadata: craneMeta,
      });
    }

    if (activeDynamic && Math.abs(params.slewAccelTipMs2) > 0.05 && i % 2 === 0) {
      const massPerM = params.jibWeightNpm / GRAVITY_MS2;
      const slewF = massPerM * params.slewAccelTipMs2 * s * dx * 2;
      const dirZ = slewF >= 0 ? 1 : -1;
      vectors.push({
        id: nextId++,
        category: 'inertial',
        origin: [x, 1.55, 0],
        direction: [0, 0, dirZ],
        magnitudeN: Math.abs(slewF),
        componentsN: [0, 0, slewF],
        stationM: x,
        isConcentrated: false,
        label: `Slewing Tangential Inertia (${x.toFixed(1)}m)`,
        loadCaseLabel: caseInfo.label,
        sourceId: craneMeta.id,
        sourceMetadata: craneMeta,
      });
    }

    if (i % 4 === 0) {
      const stIdx = Math.min(analysis.stations.length - 1, Math.round(s * (analysis.stations.length - 1)));
      const st = analysis.stations[stIdx];
      const fY = st.qY_Npm * dx * 4;
      const fZ = st.qZ_Npm * dx * 4;
      const mag = Math.hypot(fY, fZ);
      if (mag > 1) {
        vectors.push({
          id: nextId++,
          category: 'resultant',
          origin: [x, 0.85, 0],
          direction: [0, fY / mag, fZ / mag],
          magnitudeN: mag,
          componentsN: [0, fY, fZ],
          stationM: x,
          isConcentrated: false,
          label: `Distributed Resultant (${x.toFixed(1)}m)`,
          loadCaseLabel: caseInfo.label,
          sourceId: calcMeta.id,
          sourceMetadata: calcMeta,
        });
      }
    }
  }

  const tx = Math.max(1.5, Math.min(L - 0.5, params.trolleyPositionM));

  // Concentrated trolley + hoist carriage load
  if (activeTrolley) {
    const fTrolley = params.trolleyMassKg * GRAVITY_MS2;
    vectors.push({
      id: nextId++,
      category: 'engine',
      origin: [tx, -0.3, 0],
      direction: [0, -1, 0],
      magnitudeN: fTrolley,
      componentsN: [0, -fTrolley, 0],
      stationM: tx,
      isConcentrated: true,
      label: `Trolley & Hoist Carriage (${params.trolleyMassKg.toFixed(0)} kg)`,
      loadCaseLabel: caseInfo.label,
      sourceId: craneMeta.id,
      sourceMetadata: craneMeta,
    });
  }

  // Suspended payload force transmitted through hoist cable
  if (activePayload) {
    const staticPayloadN = params.payloadMassKg * GRAVITY_MS2;
    const dynHoistN = activeDynamic ? params.payloadMassKg * params.hoistAccelMs2 : 0;
    const totalPayloadN = Math.max(0, staticPayloadN + dynHoistN);

    vectors.push({
      id: nextId++,
      category: 'engine',
      origin: [tx, -4.8, 0],
      direction: [0, -1, 0],
      magnitudeN: totalPayloadN,
      componentsN: [0, -totalPayloadN, 0],
      stationM: tx,
      isConcentrated: true,
      label: `Suspended Payload F = m·(g + a_h) (${params.payloadMassKg.toFixed(0)} kg)`,
      loadCaseLabel: caseInfo.label,
      sourceId: craneMeta.id,
      sourceMetadata: craneMeta,
    });

    if (activeDynamic && Math.abs(params.trolleyAccelMs2) > 0.05) {
      const fHoriz = params.payloadMassKg * params.trolleyAccelMs2;
      const dirX = fHoriz >= 0 ? 1 : -1;
      vectors.push({
        id: nextId++,
        category: 'inertial',
        origin: [tx, -4.8, 0],
        direction: [dirX, 0, 0],
        magnitudeN: Math.abs(fHoriz),
        componentsN: [fHoriz, 0, 0],
        stationM: tx,
        isConcentrated: true,
        label: `Trolley Braking / Accel Inertia`,
        loadCaseLabel: caseInfo.label,
        sourceId: craneMeta.id,
        sourceMetadata: craneMeta,
      });
    }
  }

  // Counter-jib equilibrium counterweight visual load (opposite side of mast)
  vectors.push({
    id: nextId++,
    category: 'weight',
    origin: [-params.counterJibLengthM * 0.72, 0.2, 0],
    direction: [0, -1, 0],
    magnitudeN: 165000,
    componentsN: [0, -165000, 0],
    stationM: 0,
    isConcentrated: true,
    label: 'Counterweight Ballast (Illustrative)',
    loadCaseLabel: caseInfo.label,
    sourceId: craneMeta.id,
    sourceMetadata: craneMeta,
  });

  // Tower root support reaction vector
  const rY = analysis.rootReactionY_N;
  const rZ = analysis.rootReactionZ_N;
  const rMag = Math.hypot(rY, rZ);
  if (rMag > 1) {
    vectors.push({
      id: nextId++,
      category: 'reaction',
      origin: [0.0, 0.5, 0],
      direction: [0, rY / rMag, rZ / rMag],
      magnitudeN: rMag,
      componentsN: [0, rY, rZ],
      stationM: 0,
      isConcentrated: true,
      label: 'Tower Mast Root Support Reaction',
      loadCaseLabel: caseInfo.label,
      sourceId: calcMeta.id,
      sourceMetadata: calcMeta,
    });
  }

  return vectors;
}
