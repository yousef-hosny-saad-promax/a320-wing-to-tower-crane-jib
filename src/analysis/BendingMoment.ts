import { ConcentratedLoad } from '../types';

/**
 * Computes internal bending moment M(y) along a cantilever beam [0, L]
 * directly from applied distributed and concentrated loads for exact step accuracy:
 *   M(y) = ∫_y^L (s - y) q(s) ds + Σ_{s_k > y} P_k (s_k - y)
 *
 * Sign convention:
 *   Positive upward load q > 0 produces positive root bending moment M(0) > 0
 *   (wing upward lift bending), while downward load produces negative hogging moment.
 */
export function computeBendingMomentProfile(
  yGrid: number[],
  qGrid: number[],
  concentrated: ConcentratedLoad[],
  component: 'y' | 'z',
): number[] {
  const n = yGrid.length;
  const moment = new Array<number>(n).fill(0);

  // Compute exact distributed moment using piecewise linear integration over each segment [s_j, s_{j+1}]
  for (let i = 0; i < n; i++) {
    const yi = yGrid[i];
    let sum = 0;
    for (let j = i; j < n - 1; j++) {
      const a = yGrid[j] - yi;
      const b = yGrid[j + 1] - yi;
      const dy = b - a;
      const qa = qGrid[j];
      const qb = qGrid[j + 1];
      // Exact integral of (a + t*dy)*(qa + t*(qb - qa))*dy for t in [0, 1]
      const segMoment =
        dy * (a * (0.5 * qa + 0.5 * qb) + dy * ((1 / 6) * qa + (1 / 3) * qb));
      sum += segMoment;
    }

    for (const load of concentrated) {
      if (load.stationM > yi) {
        const p = component === 'y' ? load.forceY_N : load.forceZ_N;
        sum += p * (load.stationM - yi);
      }
    }
    moment[i] = sum;
  }

  return moment;
}
