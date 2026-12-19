import { UnitSystem } from '../types';

export const GRAVITY_MS2 = 9.80665;

const N_TO_LBF = 0.2248089431;
const M_TO_FT = 3.280839895;
const M_TO_IN = 39.37007874;
const NM_TO_LBFFT = 0.7375621493;
const NPM_TO_LBFPERFT = N_TO_LBF / M_TO_FT;
const KG_TO_LB = 2.2046226218;
const PA_TO_PSI = 0.0001450377;

export function formatNumber(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (abs === 0) return '0';
  if (abs >= 1e6) return value.toExponential(2);
  return value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatForce(forceN: number, system: UnitSystem, preferKN = true): string {
  if (system === 'IMPERIAL') {
    const lbf = forceN * N_TO_LBF;
    if (Math.abs(lbf) >= 1000) return `${formatNumber(lbf / 1000, 2)} kip`;
    return `${formatNumber(lbf, 0)} lbf`;
  }
  if (preferKN && Math.abs(forceN) >= 1000) {
    return `${formatNumber(forceN / 1000, 2)} kN`;
  }
  return `${formatNumber(forceN, 0)} N`;
}

export function formatDistributedForce(qNpm: number, system: UnitSystem): string {
  if (system === 'IMPERIAL') {
    const lbfFt = qNpm * NPM_TO_LBFPERFT;
    if (Math.abs(lbfFt) >= 1000) return `${formatNumber(lbfFt / 1000, 2)} kip/ft`;
    return `${formatNumber(lbfFt, 1)} lbf/ft`;
  }
  if (Math.abs(qNpm) >= 1000) {
    return `${formatNumber(qNpm / 1000, 2)} kN/m`;
  }
  return `${formatNumber(qNpm, 0)} N/m`;
}

export function formatMoment(momentNm: number, system: UnitSystem): string {
  if (system === 'IMPERIAL') {
    const lbfft = momentNm * NM_TO_LBFFT;
    if (Math.abs(lbfft) >= 1e6) return `${formatNumber(lbfft / 1e6, 2)} MN·ft`;
    if (Math.abs(lbfft) >= 1000) return `${formatNumber(lbfft / 1000, 1)} kip·ft`;
    return `${formatNumber(lbfft, 0)} lbf·ft`;
  }
  if (Math.abs(momentNm) >= 1e6) {
    return `${formatNumber(momentNm / 1e6, 2)} MN·m`;
  }
  if (Math.abs(momentNm) >= 1000) {
    return `${formatNumber(momentNm / 1000, 1)} kN·m`;
  }
  return `${formatNumber(momentNm, 0)} N·m`;
}

export function formatLength(lengthM: number, system: UnitSystem, mmPrecision = false): string {
  if (system === 'IMPERIAL') {
    if (mmPrecision) {
      return `${formatNumber(lengthM * M_TO_IN, 2)} in`;
    }
    return `${formatNumber(lengthM * M_TO_FT, 2)} ft`;
  }
  if (mmPrecision) {
    return `${formatNumber(lengthM * 1000, 1)} mm`;
  }
  return `${formatNumber(lengthM, 2)} m`;
}

export function formatMass(massKg: number, system: UnitSystem): string {
  if (system === 'IMPERIAL') {
    return `${formatNumber(massKg * KG_TO_LB, 0)} lb`;
  }
  return `${formatNumber(massKg, 0)} kg`;
}

export function formatStress(stressPa: number, system: UnitSystem): string {
  if (system === 'IMPERIAL') {
    const ksi = (stressPa * PA_TO_PSI) / 1000;
    return `${formatNumber(ksi, 2)} ksi`;
  }
  const mpa = stressPa / 1e6;
  if (Math.abs(mpa) >= 1000) return `${formatNumber(mpa / 1000, 2)} GPa`;
  return `${formatNumber(mpa, 1)} MPa`;
}

export function scaleArrowLength(
  magnitudeN: number,
  maxMagnitudeN: number,
  mode: 'linear' | 'sqrt' | 'log' | 'normalized',
  userScale: number,
): number {
  const safeMax = Math.max(maxMagnitudeN, 1);
  const ratio = Math.max(0, magnitudeN) / safeMax;
  let normalizedLen = 0;

  switch (mode) {
    case 'normalized':
      normalizedLen = magnitudeN > 0 ? 0.65 : 0;
      break;
    case 'sqrt':
      normalizedLen = Math.sqrt(ratio);
      break;
    case 'log':
      normalizedLen = Math.log10(1 + ratio * 99) / 2;
      break;
    case 'linear':
    default:
      normalizedLen = ratio;
      break;
  }

  return Math.max(0.28, normalizedLen * 3.4) * userScale;
}
