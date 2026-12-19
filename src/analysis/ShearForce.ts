import { ConcentratedLoad } from '../types';

/**
 * Computes internal shear force V(y) along a cantilever beam [0, L]
 * integrated backwards from the free tip (y = L) to the fixed root (y = 0):
 *   V(y) = ∫_y^L q(s) ds + Σ_{s_k >= y} P_k
 */
export function computeShearForceProfile(
  yGrid: number[],
  qGrid: number[],
  concentrated: ConcentratedLoad[],
  component: 'y' | 'z',
): number[] {
  const n = yGrid.length;
  const shear = new Array<number>(n).fill(0);

  // Distributed integral backward via trapezoidal rule
  for (let i = n - 2; i >= 0; i--) {
    const dy = yGrid[i + 1] - yGrid[i];
    const avgQ = 0.5 * (qGrid[i] + qGrid[i + 1]);
    shear[i] = shear[i + 1] + avgQ * dy;
  }

  // Add step contributions of concentrated point loads at stations >= y_i
  for (const load of concentrated) {
    const p = component === 'y' ? load.forceY_N : load.forceZ_N;
    if (Math.abs(p) < 1e-9) continue;
    for (let i = 0; i < n; i++) {
      if (load.stationM >= yGrid[i] - 1e-9) {
        shear[i] += p;
      }
    }
  }

  return shear;
}
