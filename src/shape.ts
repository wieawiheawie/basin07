/** The island's irregular outline, shared by the ground, grass, wall and underside so they all agree. */

/** Half-size of the square grid the ground is built on. The island always fits inside it. */
export const GRID_HALF = 20;
/** Height of the turf where the ground meets the edge. */
export const EDGE_HEIGHT = 0.32;

const TAU = Math.PI * 2;

function bump(theta: number, centre: number, width: number): number {
  let d = Math.abs(theta - centre) % TAU;
  if (d > Math.PI) d = TAU - d;
  return Math.exp(-((d / width) ** 2));
}

/** Distance from the island's centre to its edge in direction `theta`. */
export function outlineRadius(theta: number): number {
  const wobble = 1 + 0.07 * Math.sin(2 * theta + 0.6) + 0.05 * Math.sin(3 * theta + 2) + 0.03 * Math.sin(5 * theta + 0.3);
  let r = 15.6 * wobble;
  r += 3.8 * bump(theta, 0.9, 0.42); // a longer ridge
  r += 2.2 * bump(theta, 3.95, 0.3); // a smaller protrusion
  r -= 2.3 * bump(theta, 2.35, 0.36); // shallow coves
  r -= 1.8 * bump(theta, 5.3, 0.3);
  // Always stay inside the ground grid.
  const reach = Math.max(Math.abs(Math.cos(theta)), Math.abs(Math.sin(theta)));
  return Math.min(r, (GRID_HALF - 1.1) / reach);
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
