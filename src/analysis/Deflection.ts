/**
 * Integrates the Euler-Bernoulli curvature equation for a fixed-root cantilever:
 *   d²w / dy² = M(y) / (E * I(y))
 *   Boundary conditions at root y = 0: w(0) = 0, dw/dy(0) = 0
 *
 * Uses trapezoidal integration for slope and exact linear-curvature integration
 * for deflection to stay accurate even on moderate station counts.
 */
export function computeDeflectionProfile(
  yGrid: number[],
  momentGrid: number[],
  eiGrid: number[],
): { slopeRad: number[]; deflectionM: number[] } {
  const n = yGrid.length;
  const slopeRad = new Array<number>(n).fill(0);
  const deflectionM = new Array<number>(n).fill(0);

  for (let i = 1; i < n; i++) {
    const dy = yGrid[i] - yGrid[i - 1];
    const k0 = momentGrid[i - 1] / Math.max(eiGrid[i - 1], 1);
    const k1 = momentGrid[i] / Math.max(eiGrid[i], 1);
    slopeRad[i] = slopeRad[i - 1] + 0.5 * (k0 + k1) * dy;
    // Exact integral of slope when curvature varies linearly over [y_{i-1}, y_i]
    deflectionM[i] =
      deflectionM[i - 1] +
      slopeRad[i - 1] * dy +
      dy * dy * ((1 / 3) * k0 + (1 / 6) * k1);
  }

  return { slopeRad, deflectionM };
}
