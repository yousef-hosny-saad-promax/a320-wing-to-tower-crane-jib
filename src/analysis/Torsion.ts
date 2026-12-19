import { ConcentratedLoad } from '../types';

/**
 * Computes internal torsional moment T(y) about the elastic/shear center axis
 * integrated backward from the free tip (y = L) to the fixed root (y = 0),
 * and twist angle theta(y) forward from fixed root theta(0) = 0.
 */
export function computeTorsionProfile(
  yGrid: number[],
  tDistGrid: number[],
  gjGrid: number[],
  concentrated: ConcentratedLoad[],
): { torque: number[]; twistRad: number[] } {
  const n = yGrid.length;
  const torque = new Array<number>(n).fill(0);

  for (let i = n - 2; i >= 0; i--) {
    const dy = yGrid[i + 1] - yGrid[i];
    const avgT = 0.5 * (tDistGrid[i] + tDistGrid[i + 1]);
    torque[i] = torque[i + 1] + avgT * dy;
  }

  for (const load of concentrated) {
    if (Math.abs(load.torqueX_Nm) < 1e-9) continue;
    for (let i = 0; i < n; i++) {
      if (load.stationM >= yGrid[i] - 1e-9) {
        torque[i] += load.torqueX_Nm;
      }
    }
  }

  const twistRad = new Array<number>(n).fill(0);
  for (let i = 1; i < n; i++) {
    const dy = yGrid[i] - yGrid[i - 1];
    const avgRate =
      0.5 *
      (torque[i - 1] / Math.max(gjGrid[i - 1], 1) +
        torque[i] / Math.max(gjGrid[i], 1));
    twistRad[i] = twistRad[i - 1] + avgRate * dy;
  }

  return { torque, twistRad };
}
