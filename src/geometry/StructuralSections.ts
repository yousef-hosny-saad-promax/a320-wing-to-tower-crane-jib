import * as THREE from 'three';

/**
 * Generates normalized supercritical-inspired airfoil cross-section points
 * around chord t in [0, 1] (LE at t=0, TE at t=1).
 * Returns closed loop ordered from TE -> upper -> LE -> lower -> TE.
 */
export function buildAirfoilProfile(numPointsPerSurface = 18): Array<{ u: number; v: number }> {
  const pts: Array<{ u: number; v: number }> = [];

  // Upper surface TE -> LE
  for (let i = numPointsPerSurface; i >= 0; i--) {
    const beta = (i / numPointsPerSurface) * Math.PI;
    const u = 0.5 * (1 - Math.cos(beta));
    // NACA 4-digit thickness + subtle supercritical aft camber
    const yt =
      5 *
      (0.2969 * Math.sqrt(Math.max(u, 0)) -
        0.126 * u -
        0.3516 * u * u +
        0.2843 * u * u * u -
        0.1036 * u * u * u * u);
    const yc = u < 0.65 ? 0.018 * Math.sin((u / 0.65) * Math.PI * 0.85) : 0.012 * (1 - (u - 0.65) / 0.35);
    pts.push({ u, v: yc + yt });
  }

  // Lower surface LE -> TE (skip duplicate LE)
  for (let i = 1; i <= numPointsPerSurface; i++) {
    const beta = (i / numPointsPerSurface) * Math.PI;
    const u = 0.5 * (1 - Math.cos(beta));
    const yt =
      5 *
      (0.2969 * Math.sqrt(Math.max(u, 0)) -
        0.126 * u -
        0.3516 * u * u +
        0.2843 * u * u * u -
        0.1036 * u * u * u * u);
    // Subtle reflex near TE on lower surface
    const yc = u < 0.65 ? 0.018 * Math.sin((u / 0.65) * Math.PI * 0.85) : 0.012 * (1 - (u - 0.65) / 0.35);
    pts.push({ u, v: yc - yt * 0.92 });
  }

  return pts;
}

/**
 * Generates a subtle procedural metallic panel bump/roughness texture on a Canvas.
 */
export function createPanelTexture(style: 'aluminum' | 'steel'): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = style === 'aluminum' ? '#d4dbe4' : '#cbd5e1';
  ctx.fillRect(0, 0, size, size);

  // Fine brushed streaks
  for (let y = 0; y < size; y += 2) {
    const alpha = (Math.sin(y * 0.37) * 0.5 + 0.5) * 0.06;
    ctx.fillStyle = y % 4 === 0 ? `rgba(255,255,255,${alpha})` : `rgba(15,23,42,${alpha})`;
    ctx.fillRect(0, y, size, 1);
  }

  // Subtle panel seam grid
  ctx.strokeStyle = style === 'aluminum' ? 'rgba(51,65,85,0.22)' : 'rgba(30,41,59,0.28)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const p = (i / 4) * size;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

/**
 * Maps a normalized intensity [0..1] to an engineering heatmap RGB color
 * (cool deep blue -> cyan -> green -> yellow -> red).
 */
export function sampleEngineeringHeatmap(t: number, target: THREE.Color): THREE.Color {
  const c = Math.max(0, Math.min(1, t));
  if (c < 0.25) {
    target.setRGB(0.08, 0.25 + (c / 0.25) * 0.65, 0.92);
  } else if (c < 0.5) {
    const k = (c - 0.25) / 0.25;
    target.setRGB(0.08 + k * 0.05, 0.9, 0.92 - k * 0.45);
  } else if (c < 0.75) {
    const k = (c - 0.5) / 0.25;
    target.setRGB(0.13 + k * 0.85, 0.9 - k * 0.08, 0.47 - k * 0.42);
  } else {
    const k = (c - 0.75) / 0.25;
    target.setRGB(0.98, 0.82 - k * 0.62, 0.05 + k * 0.1);
  }
  return target;
}

/**
 * Creates a clean coordinate triad axis helper with labeled colors.
 */
export function createLocalAxesGroup(length = 2.6): THREE.Group {
  const g = new THREE.Group();
  const mkAxis = (dir: THREE.Vector3, color: number) => {
    const shaftGeo = new THREE.CylinderGeometry(0.035, 0.035, length, 8);
    const coneGeo = new THREE.ConeGeometry(0.1, 0.28, 10);
    const mat = new THREE.MeshBasicMaterial({ color });
    const shaft = new THREE.Mesh(shaftGeo, mat);
    const cone = new THREE.Mesh(coneGeo, mat);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    shaft.quaternion.copy(q);
    shaft.position.copy(dir).multiplyScalar(length * 0.5);
    cone.quaternion.copy(q);
    cone.position.copy(dir).multiplyScalar(length + 0.12);
    const sub = new THREE.Group();
    sub.add(shaft, cone);
    return sub;
  };
  g.add(mkAxis(new THREE.Vector3(1, 0, 0), 0xff4d4f)); // Span (+X)
  g.add(mkAxis(new THREE.Vector3(0, 1, 0), 0x22e58b)); // Lift (+Y)
  g.add(mkAxis(new THREE.Vector3(0, 0, 1), 0x3b82f6)); // Aft (+Z)
  return g;
}
