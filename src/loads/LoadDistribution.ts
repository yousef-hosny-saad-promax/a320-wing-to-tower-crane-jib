import { LiftDistributionType, StationDataPoint } from '../types';
import { interpolateStationValue } from '../data/DataManager';

/**
 * Shared geometric envelope of the illustrative single-aisle swept tapered semi-wing.
 * Local coordinates:
 *   x = spanwise station y from wing root (0..spanM)
 *   y = vertical (+up)
 *   z = chordwise (+aft / trailing edge, -forward / leading edge)
 */
export function wingChordAt(x: number, spanM: number): number {
  const s = Math.max(0, Math.min(1, x / Math.max(spanM, 0.1)));
  // Cranked trailing edge approximation (root 5.2m -> Yehudi kink ~3.6m -> tip 1.45m)
  if (s < 0.35) {
    const t = s / 0.35;
    return 5.2 - t * 1.45;
  }
  const t = (s - 0.35) / 0.65;
  return 3.75 - t * 2.3;
}

export function wingLeadingEdgeZAt(x: number, spanM: number): number {
  const s = Math.max(0, Math.min(1, x / Math.max(spanM, 0.1)));
  // ~25 deg leading-edge sweep aft (+Z)
  return -1.45 + s * (spanM * 0.43);
}

export function wingShearCenterZAt(x: number, spanM: number): number {
  const le = wingLeadingEdgeZAt(x, spanM);
  const c = wingChordAt(x, spanM);
  return le + 0.38 * c;
}

export function wingThicknessAt(x: number, spanM: number): number {
  const s = Math.max(0, Math.min(1, x / Math.max(spanM, 0.1)));
  const c = wingChordAt(x, spanM);
  const tcRatio = 0.145 * (1 - s * 0.32); // 14.5% root to ~9.9% tip
  return c * tcRatio;
}

export function wingDihedralYAt(x: number, spanM: number): number {
  const s = Math.max(0, Math.min(1, x / Math.max(spanM, 0.1)));
  return s * spanM * Math.tan((5.0 * Math.PI) / 180);
}

export function evaluateLiftDistribution(
  y: number,
  spanM: number,
  type: LiftDistributionType,
  peakScaleFactor: number,
  tabulatedRows: StationDataPoint[],
  importedRows: StationDataPoint[] | null,
): number {
  const L = Math.max(0.1, spanM);
  const s = Math.max(0, Math.min(1, y / L));
  const basePeakNpm = 48000 * peakScaleFactor;

  switch (type) {
    case 'uniform':
      return basePeakNpm * 0.68;
    case 'tabulated':
      return interpolateStationValue(tabulatedRows, y, 'liftNpm') * peakScaleFactor;
    case 'imported':
      if (importedRows && importedRows.length >= 2) {
        return interpolateStationValue(importedRows, y, 'liftNpm') * peakScaleFactor;
      }
      return basePeakNpm * Math.sqrt(Math.max(0, 1 - s * s));
    case 'elliptical':
    default:
      return basePeakNpm * Math.sqrt(Math.max(0, 1 - s * s));
  }
}

/**
 * Illustrative spanwise aerodynamic wing drag q_D(y) (aft +Z), combining
 * chord-proportional parasitic profile drag and modest induced drag near outer span.
 */
export function evaluateWingDragNpm(y: number, spanM: number, peakDragNpm: number): number {
  const peak = Math.max(0, peakDragNpm);
  if (peak <= 0) return 0;
  const s = Math.max(0, Math.min(1, y / Math.max(spanM, 0.1)));
  const profileShape = 0.65 * (1 - 0.55 * s) + 0.35 * Math.sqrt(Math.max(0, 1 - s * s));
  return peak * Math.max(0.15, profileShape);
}

export function evaluateWingWeightNpm(
  y: number,
  spanM: number,
  weightScaleFactor: number,
  useImported: boolean,
  tabulatedRows: StationDataPoint[],
  importedRows: StationDataPoint[] | null,
  isTabulated: boolean,
): number {
  const L = Math.max(0.1, spanM);
  const s = Math.max(0, Math.min(1, y / L));
  if (useImported && importedRows && importedRows.length >= 2) {
    return Math.abs(interpolateStationValue(importedRows, y, 'weightNpm')) * weightScaleFactor;
  }
  if (isTabulated) {
    return Math.abs(interpolateStationValue(tabulatedRows, y, 'weightNpm')) * weightScaleFactor;
  }
  // Tapered structural dead-weight (negative = downward)
  return (10800 * Math.pow(1 - 0.72 * s, 1.45)) * weightScaleFactor;
}

export function evaluateWingFuelNpm(
  y: number,
  spanM: number,
  fillRatio: number,
  useImported: boolean,
  tabulatedRows: StationDataPoint[],
  importedRows: StationDataPoint[] | null,
  isTabulated: boolean,
): number {
  const clampedFill = Math.max(0, Math.min(1, fillRatio));
  if (clampedFill <= 0) return 0;
  const L = Math.max(0.1, spanM);
  const s = Math.max(0, Math.min(1, y / L));

  if (useImported && importedRows && importedRows.length >= 2) {
    return Math.abs(interpolateStationValue(importedRows, y, 'fuelNpm')) * clampedFill;
  }
  if (isTabulated) {
    return Math.abs(interpolateStationValue(tabulatedRows, y, 'fuelNpm')) * clampedFill;
  }

  // Representative inner tank (0.04..0.52) and outer tank (0.54..0.80)
  if (s >= 0.04 && s <= 0.80) {
    const tankProfile = Math.max(0, 1 - s * 1.12);
    const ribGap = s > 0.51 && s < 0.55 ? 0.35 : 1.0;
    return 12600 * tankProfile * ribGap * clampedFill;
  }
  return 0;
}

export function evaluateWingEI(
  y: number,
  spanM: number,
  elasticModulusPa: number,
  inertiaRootM4: number,
): number {
  const s = Math.max(0, Math.min(1, y / Math.max(spanM, 0.1)));
  // Box beam inertia scales roughly with c * t^2 ~ chord * (depth)^2
  const taperRatio = Math.pow(1 - 0.68 * s, 2.35);
  return Math.max(elasticModulusPa * inertiaRootM4 * taperRatio, 1e6);
}

export function evaluateCraneEI(
  y: number,
  spanM: number,
  elasticModulusPa: number,
  inertiaRootM4: number,
): number {
  const s = Math.max(0, Math.min(1, y / Math.max(spanM, 0.1)));
  // Slight taper near jib tip for realistic crane jib stiffness
  const taperRatio = 1 - 0.35 * s;
  return Math.max(elasticModulusPa * inertiaRootM4 * taperRatio, 1e6);
}
