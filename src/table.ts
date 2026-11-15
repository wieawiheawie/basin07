import * as THREE from "three";
import { valueNoise } from "./noise";
import { edgeHeight, outlineRadius } from "./shape";

export interface StaticBox {
  x: number; y: number; z: number;
  hx: number; hy: number; hz: number;
  /** Rotation about the vertical axis, in radians. */
  ry?: number;
}

export interface Table {
  group: THREE.Group;
  boxes: StaticBox[];
}

const sstep = THREE.MathUtils.smoothstep;
const TAU = Math.PI * 2;
const DEPTH = 13;

/** Wider land is thicker land: the keel hangs deepest under the broad parts of the island. */
const thickness = (theta: number): number => DEPTH * (0.55 + 0.6 * THREE.MathUtils.clamp((outlineRadius(theta) - 9) / 10, 0, 1));

/**
 * One cohesive mass of earth under the meadow. Its sides start almost vertical, curve in as they descend,
 * and finish in an uneven rocky keel that drifts off-centre. The rock is shaped by 3D noise with long vertical
 * ribs, so it reads as eroded cliff rather than stacked discs.
 */
function createIsland(): THREE.Mesh {
  const rings = 40;
  const around = 132;
  const lip = 0.8;
  const positions: number[] = [];
  const colours: number[] = [];
  const indices: number[] = [];
  const turf = new THREE.Color("#46702e");
  const loam = new THREE.Color("#3f2f1e");
  const subsoil = new THREE.Color("#8a5a2e");
  const clay = new THREE.Color("#8a7a66");
  const stone = new THREE.Color("#6f6d68");
  const deep = new THREE.Color("#4c4b52");
  const tint = new THREE.Color();

  /** Layer colour at depth `d` below the top, warped by the land so the boundaries wander and tilt. */
  const colourAt = (d: number, a: number, k: number, grain: number): THREE.Color => {
    const warp = (valueNoise(Math.cos(a) * 1.3 + 4, Math.sin(a) * 1.3 + d * 0.16) - 0.5) * 2.6 + (valueNoise(k * 0.12 + 9, d * 0.55) - 0.5) * 0.9;
    const e = d + warp;
    tint.copy(turf);
    tint.lerp(loam, sstep(e, 0.1, 0.4));
    tint.lerp(subsoil, sstep(e, 0.9, 1.5));
    tint.lerp(clay, sstep(e, 2.8, 3.6));
    tint.lerp(stone, sstep(e, 4.8, 5.8));
    tint.lerp(deep, sstep(e, 8.5, 13));
    return tint.multiplyScalar(0.8 + grain * 0.4);
  };

  // Where the keel ends up, off to one side.
  const tipX = -2.8;
  const tipZ = 2.2;

  for (let j = 0; j <= rings + 1; j += 1) {
    const t = j <= 1 ? 0 : (j - 1) / rings;
    for (let k = 0; k < around; k += 1) {
      const a = (k / around) * TAU;
      const top = edgeHeight(a);
      const depth = thickness(a);
      // Profile: nearly vertical first, then curving in toward a point.
      const profile = t >= 1 ? 0 : 0.5 * Math.pow(1 - Math.pow(t, 1.4), 0.6) + 0.5 * Math.pow(1 - t, 0.9);
      // Eroded rock: slow lumps plus vertical ribs (stretched in k, squashed in j).
      const lump = (valueNoise(Math.cos(a) * 1.6 + 30, Math.sin(a) * 1.6 + t * 2.4) - 0.5) * 0.75 + (valueNoise(k * 0.55 + 7, t * 2.2 + 3) - 0.5) * 0.45;
      const body = Math.sin(Math.PI * Math.min(1, t * 1.02)) ** 0.8;
      const scale = Math.max(0, profile * (1 + lump * body));
      const size = outlineRadius(a) * Math.min(1.02, scale) + (j === 0 ? 0 : 0.02);
      const drift = t ** 1.5;
      const x = Math.cos(a) * size + tipX * drift;
      const z = Math.sin(a) * size + tipZ * drift;
      // Ring heights wobble from place to place so no two neighbours share a level.
      const sag = (valueNoise(Math.cos(a) * 1.1 + 50, Math.sin(a) * 1.1 + t * 1.5) - 0.5) * 2.4 * t + (valueNoise(k * 0.4 + 12, t * 3) - 0.5) * 0.8 * t;
      const y = j === 0 ? top : j === 1 ? top - lip : top - lip - (depth - lip) * t - sag;
      positions.push(x, y, z);
      const col = colourAt(top - y, a, k, valueNoise(k * 0.8, j * 0.9 + 40));
      colours.push(col.r, col.g, col.b);
    }
  }
  const tip = positions.length / 3;
  positions.push(tipX, -DEPTH - 2.2, tipZ);
  const tipColour = colourAt(DEPTH, 0, 0, 0.5);
  colours.push(tipColour.r, tipColour.g, tipColour.b);

  for (let j = 0; j <= rings; j += 1) {
    for (let k = 0; k < around; k += 1) {
      const a = j * around + k;
      const b = j * around + ((k + 1) % around);
      const c = (j + 1) * around + k;
      const d = (j + 1) * around + ((k + 1) % around);
      indices.push(a, b, c, b, d, c);
    }
  }
  const last = (rings + 1) * around;
  for (let k = 0; k < around; k += 1) indices.push(last + k, last + ((k + 1) % around), tip);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, flatShading: true }));
}

/** Invisible walls along the outline keep crates on the island; there is no visible wall or decoration. */
function createBoundary(): StaticBox[] {
  const boxes: StaticBox[] = [];
  const inset = 0.15;
  const segments = 144;
  const point = (a: number): [number, number] => [Math.cos(a) * (outlineRadius(a) - inset), Math.sin(a) * (outlineRadius(a) - inset)];
  for (let k = 0; k < segments; k += 1) {
    const [x0, z0] = point((k / segments) * TAU);
    const [x1, z1] = point(((k + 1) / segments) * TAU);
    const length = Math.hypot(x1 - x0, z1 - z0);
    boxes.push({ x: (x0 + x1) / 2, y: 0.9, z: (z0 + z1) / 2, hx: length / 2 + 0.06, hy: 0.9, hz: 0.35, ry: -Math.atan2(z1 - z0, x1 - x0) });
  }
  // A floor under everything, so nothing slips below the ground.
  boxes.push({ x: 0, y: -0.2, z: 0, hx: 26, hy: 0.2, hz: 26 });
  return boxes;
}

/** The floating island: its irregular outline lives in shape.ts, the ground on top in terrain.ts. */
export function createTable(): Table {
  const group = new THREE.Group();
  group.add(createIsland());
  return { group, boxes: createBoundary() };
}
