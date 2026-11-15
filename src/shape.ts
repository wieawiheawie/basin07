/** The island's irregular outline, shared by the ground, grass, wall and underside so they all agree. */

/** Half-size of the square grid the ground is built on. The island always fits inside it. */
export const GRID_HALF = 22;
import { valueNoise } from "./noise";

const TAU = Math.PI * 2;

function bump(theta: number, centre: number, width: number): number {
  let d = Math.abs(theta - centre) % TAU;
  if (d > Math.PI) d = TAU - d;
  return Math.exp(-((d / width) ** 2));
}

/** Noise that wraps around the circle, so the outline closes up without a seam. */
function around(theta: number, scale: number, seed: number): number {
  return valueNoise(Math.cos(theta) * scale + seed, Math.sin(theta) * scale + seed * 0.73);
}

/** Distance from the island's centre to its edge in direction `theta`. */
export function outlineRadius(theta: number): number {
  let r = 16.2;
  // Broad changes in width first, then finer unevenness along the coast.
  r += (around(theta, 0.8, 3) - 0.5) * 9;
  r += (around(theta, 1.8, 11) - 0.5) * 4.5;
  r += (around(theta, 4.2, 5) - 0.5) * 1.8;
  // A long ridge, a rounded shoulder and a small headland, each a different size...
  r += 6.0 * bump(theta, 5.95, 0.26);
  r += 3.4 * bump(theta, 2.55, 0.4);
  r += 2.6 * bump(theta, 4.3, 0.2);
  // ...and three coves of different depths between them.
  r -= 3.0 * bump(theta, 1.45, 0.3);
  r -= 3.6 * bump(theta, 3.55, 0.22);
  r -= 2.8 * bump(theta, 5.2, 0.26);
  // Always stay inside the ground grid.
  const reach = Math.max(Math.abs(Math.cos(theta)), Math.abs(Math.sin(theta)));
  return Math.max(8.5, Math.min(r, (GRID_HALF - 1.1) / reach));
}

/** Height of the turf where the ground meets the edge; it varies a little so the shore is uneven. */
export function edgeHeight(theta: number): number {
  return 0.22 + 0.3 * around(theta, 2.3, 17);
}

/** True if (x, z) is on the island, `margin` metres in from the edge. */
export function insideIsland(x: number, z: number, margin = 0): boolean {
  return Math.hypot(x, z) <= outlineRadius(Math.atan2(z, x)) - margin;
}

/** How far inside the edge (x, z) is: positive on the island, negative outside. */
export function edgeDistance(x: number, z: number): number {
  return outlineRadius(Math.atan2(z, x)) - Math.hypot(x, z);
}

/** Move a point that is outside the island onto its edge; points inside are left alone. */
export function snapToIsland(x: number, z: number): [number, number] {
  const rho = Math.hypot(x, z);
  const r = outlineRadius(Math.atan2(z, x));
  if (rho <= r || rho === 0) return [x, z];
  return [(x / rho) * r, (z / rho) * r];
}
