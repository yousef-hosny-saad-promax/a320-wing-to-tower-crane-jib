import test from 'node:test';
import assert from 'node:assert/strict';
import { solveCantileverBeam } from './BeamSolver';
import { DataManager } from '../data/DataManager';
import { LoadManager } from '../loads/LoadManager';
import { GRAVITY_MS2 } from '../utils/units';

function approxEqual(actual: number, expected: number, relTol = 0.005, msg?: string) {
  const diff = Math.abs(actual - expected);
  const scale = Math.max(Math.abs(expected), 1);
  assert.ok(diff / scale <= relTol, `${msg ?? 'Value mismatch'}: got ${actual}, expected ${expected}`);
}

test('cantilever uniform upward load matches closed-form Euler-Bernoulli', () => {
  const L = 10;
  const q = 5000; // N/m upward
  const E = 70e9;
  const I = 0.02;
  const result = solveCantileverBeam({
    spanM: L,
    numStations: 101,
    elasticModulusPa: E,
    concentratedLoads: [],
    sampleDistributed: () => ({
      qLift_Npm: q,
      qWeight_Npm: 0,
      qFuel_Npm: 0,
      qWind_Npm: 0,
      qInertial_Npm: 0,
      tDist_NmPerM: 0,
      ei_Nm2: E * I,
      gj_Nm2: 0.4 * E * I,
      halfDepthM: 0.5,
    }),
    assumptions: ['test'],
  });

  approxEqual(result.totalVerticalForceN, q * L, 0.001, 'Total shear at root');
  approxEqual(result.rootReactionY_N, -q * L, 0.001, 'Root vertical reaction');
  approxEqual(result.rootBendingMomentNm, (q * L * L) / 2, 0.001, 'Root bending moment');
  approxEqual(
    result.tipDeflectionY_m,
    (q * Math.pow(L, 4)) / (8 * E * I),
    0.002,
    'Tip deflection w(L) = qL^4 / 8EI',
  );
});

test('cantilever point load at midspan matches closed-form formula', () => {
  const L = 20;
  const a = 12;
  const m = 5000;
  const P = -m * GRAVITY_MS2;
  const E = 200e9;
  const I = 0.05;
  const result = solveCantileverBeam({
    spanM: L,
    numStations: 101,
    elasticModulusPa: E,
    concentratedLoads: [
      { stationM: a, forceY_N: P, forceZ_N: 0, torqueX_Nm: 0, category: 'engine', label: 'Payload' },
    ],
    sampleDistributed: () => ({
      qLift_Npm: 0,
      qWeight_Npm: 0,
      qFuel_Npm: 0,
      qWind_Npm: 0,
      qInertial_Npm: 0,
      tDist_NmPerM: 0,
      ei_Nm2: E * I,
      gj_Nm2: 0.3 * E * I,
      halfDepthM: 0.8,
    }),
    assumptions: ['test'],
  });

  approxEqual(result.totalVerticalForceN, P, 0.001, 'Shear equals point load');
  approxEqual(result.rootBendingMomentNm, P * a, 0.001, 'Root bending moment = P * a');
  const expectedTipDefl = (P * a * a * (3 * L - a)) / (6 * E * I);
  approxEqual(result.tipDeflectionY_m, expectedTipDefl, 0.002, 'Tip deflection under eccentric load');
});

test('LoadManager generates >= 300 arrows and updates crane moment with trolley position', () => {
  const dm = new DataManager();
  const lm = new LoadManager(dm);

  const wingOut = lm.solveWing(
    {
      loadCase: 'combined',
      liftDistribution: 'elliptical',
      tipConfig: 'sharklet',
      showEngine: true,
      showFuelTanks: true,
      spanM: 15.5,
      liftScaleFactor: 1.0,
      weightScaleFactor: 1.0,
      fuelFillRatio: 0.75,
      engineMassKg: 3200,
      engineStationM: 5.2,
      loadFactor: 1.0,
      gustPeakNpm: 0,
      windPeakNpm: 0,
      wingDragPeakNpm: 2400,
      engineThrustN: 36000,
      engineFanDragN: 5500,
      liftOffsetM: 0.45,
      engineOffsetM: 1.1,
      elasticModulusPa: 71e9,
      inertiaRootM4: 0.042,
    },
    320,
  );

  assert.ok(wingOut.vectors.length >= 250, `Expected high vector density, got ${wingOut.vectors.length}`);
  assert.ok(wingOut.analysis.totalLiftN > 0, 'Total lift should be positive');
  assert.ok(wingOut.analysis.totalWeightN < 0, 'Total structural dead weight should be negative');

  const craneBase = {
    loadCase: 'payload' as const,
    jibGeometry: 'truss' as const,
    spanM: 32,
    counterJibLengthM: 11,
    jibWeightNpm: 2600,
    trolleyMassKg: 450,
    payloadMassKg: 6000,
    trolleyPositionM: 10,
    windLoadNpm: 0,
    windDirectionDeg: 0,
    hoistAccelMs2: 0,
    trolleyAccelMs2: 0,
    slewAccelTipMs2: 0,
    elasticModulusPa: 205e9,
    inertiaRootM4: 0.085,
  };

  const cNear = lm.solveCrane(craneBase, 300);
  const cFar = lm.solveCrane({ ...craneBase, trolleyPositionM: 28 }, 300);

  assert.ok(
    Math.abs(cFar.analysis.rootBendingMomentNm) > Math.abs(cNear.analysis.rootBendingMomentNm) * 2.5,
    'Moving trolley outward must substantially increase root bending moment magnitude',
  );
});

test('straight cantilever beam mode aligns all force vectors squarely onto the Z=0 beam with zero dihedral', () => {
  const dm = new DataManager();
  const lm = new LoadManager(dm);
  const beamOut = lm.solveWing(
    {
      loadCase: 'combined',
      liftDistribution: 'elliptical',
      tipConfig: 'sharklet',
      showEngine: true,
      showFuelTanks: true,
      spanM: 15.5,
      liftScaleFactor: 1.0,
      weightScaleFactor: 1.0,
      fuelFillRatio: 0.72,
      engineMassKg: 3200,
      engineStationM: 5.2,
      loadFactor: 1.0,
      gustPeakNpm: 0,
      windPeakNpm: 0,
      wingDragPeakNpm: 2400,
      engineThrustN: 36000,
      engineFanDragN: 5500,
      liftOffsetM: 0.45,
      engineOffsetM: 1.15,
      elasticModulusPa: 71e9,
      inertiaRootM4: 0.042,
    },
    320,
    true,
  );

  for (const v of beamOut.vectors) {
    assert.ok(
      Math.abs(v.origin[2]) <= 0.93,
      `Vector ${v.label} Z origin ${v.origin[2]} falls off the horizontal beam width`,
    );
    assert.ok(
      Math.abs(v.origin[1]) <= 0.7,
      `Vector ${v.label} Y origin ${v.origin[1]} floats off the horizontal beam height`,
    );
  }
});

test('wing mode includes forward turbofan thrust, fan/nacelle drag, and aft wing drag with Z equilibrium', () => {
  const dm = new DataManager();
  const lm = new LoadManager(dm);
  const baseWing = {
    loadCase: 'drag_thrust' as const,
    liftDistribution: 'elliptical' as const,
    tipConfig: 'sharklet' as const,
    showEngine: true,
    showFuelTanks: true,
    spanM: 15.5,
    liftScaleFactor: 1.0,
    weightScaleFactor: 1.0,
    fuelFillRatio: 0.72,
    engineMassKg: 3200,
    engineStationM: 5.2,
    loadFactor: 1.0,
    gustPeakNpm: 0,
    windPeakNpm: 0,
    wingDragPeakNpm: 2400,
    engineThrustN: 45000,
    engineFanDragN: 6000,
    liftOffsetM: 0.45,
    engineOffsetM: 1.15,
    elasticModulusPa: 71e9,
    inertiaRootM4: 0.042,
  };

  const out = lm.solveWing(baseWing, 320, false);
  const thrustVecs = out.vectors.filter((v) => v.category === 'thrust');
  const fanDragVecs = out.vectors.filter((v) => v.category === 'drag' && v.isConcentrated);
  const wingDragVecs = out.vectors.filter((v) => v.category === 'drag' && !v.isConcentrated);

  assert.equal(thrustVecs.length, 1, 'Expected one forward turbofan thrust vector');
  assert.ok(thrustVecs[0].direction[2] < -0.99, 'Thrust must point forward (-Z)');
  assert.equal(fanDragVecs.length, 2, 'Expected fan/ram and nacelle form drag vectors');
  assert.ok(
    fanDragVecs.every((v) => v.direction[2] > 0.99),
    'Turbofan fan/nacelle drag must point aft (+Z)',
  );
  assert.ok(wingDragVecs.length >= 10, 'Expected distributed wing drag arrows along trailing edge');
  assert.ok(
    wingDragVecs.every((v) => v.direction[2] > 0.99),
    'Wing aerodynamic drag must point aft (+Z)',
  );
  // With 45 kN forward thrust vs ~25 kN wing drag + 6 kN fan drag, net Z force is negative (forward)
  assert.ok(
    out.analysis.totalHorizontalForceN < -5000,
    `Expected net forward force (-Z), got ${out.analysis.totalHorizontalForceN}`,
  );
  approxEqual(
    out.analysis.rootReactionZ_N,
    -out.analysis.totalHorizontalForceN,
    0.001,
    'Root Z reaction must equilibrate net drag - thrust',
  );
});
