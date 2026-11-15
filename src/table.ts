import * as THREE from "three";
import { EDGE_HEIGHT, outlineRadius } from "./shape";
import { valueNoise } from "./terrain";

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
const DEPTH = 12;
const TAU = Math.PI * 2;

/** A tapering scale for the underside so it narrows toward a rocky point, with the tip drifting off-centre. */
const taper = (t: number): number => 1 - 0.93 * Math.pow(t, 1.5);
const tipOffset = (t: number): [number, number] => [-3.2 * t ** 1.6, 2.4 * t ** 1.6];

/**
 * The chunk of earth the meadow sits on: it follows the island outline, and its sides are layered
 * (turf, topsoil, subsoil, clay, bedrock) with uneven boundaries, tapering to a rocky underside.
 */
function createIsland(): THREE.Mesh {
  const rings = 24;
  const around = 96;
  const lip = 0.7;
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

  const colourAt = (d: number, a: number, noise: number): THREE.Color => {
    // Layer boundaries wander with the angle instead of running in straight lines.
    const e = d + (valueNoise(a * 2.4 + 3, d * 0.5) - 0.5) * 0.9;
    tint.copy(turf);
    tint.lerp(loam, sstep(e, 0.12, 0.34));
    tint.lerp(subsoil, sstep(e, 0.9, 1.3));
    tint.lerp(clay, sstep(e, 2.7, 3.3));
    tint.lerp(stone, sstep(e, 4.6, 5.4));
    tint.lerp(deep, sstep(e, 8, DEPTH));
    return tint.multiplyScalar(0.8 + noise * 0.4);
  };

  for (let j = 0; j <= rings + 1; j += 1) {
    const t = j <= 1 ? 0 : (j - 1) / rings;
    const y = j === 0 ? EDGE_HEIGHT : j === 1 ? EDGE_HEIGHT - lip : EDGE_HEIGHT - lip - (DEPTH - lip) * t;
    const [ox, oz] = tipOffset(t);
    for (let k = 0; k < around; k += 1) {
      const a = (k / around) * TAU;
      const size = outlineRadius(a) * taper(t) + (j === 0 ? 0 : 0.03);
      // Chunky, uneven rock: big slow bumps plus smaller ones, strongest in the middle of the body.
      const body = Math.sin(Math.PI * Math.min(1, t * 1.05)) ** 0.7;
      const bump = 1 + ((valueNoise(k * 0.3 + 3, j * 0.45 + 7) - 0.5) * 0.7 + (valueNoise(k * 0.9 + 9, j * 1.2) - 0.5) * 0.3) * body;
      const x = Math.cos(a) * size * Math.min(1.05, bump) + ox;
      const z = Math.sin(a) * size * Math.min(1.05, bump) + oz;
      const dy = j > 1 ? (valueNoise(k * 0.5 + 20, j * 0.8) - 0.5) * 1.6 * t : 0;
      positions.push(x, y + dy, z);
      const col = colourAt(EDGE_HEIGHT - y, a, valueNoise(k * 0.9, j * 1.3 + 40));
      colours.push(col.r, col.g, col.b);
    }
  }
  const tip = positions.length / 3;
  const [tx, tz] = tipOffset(1);
  positions.push(tx, EDGE_HEIGHT - DEPTH - 1.8, tz);
  const tipColour = colourAt(DEPTH, 0, 0.5);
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

/** Boulders clinging to the underside, and a few small rocks drifting loose below it. */
function createUnderRocks(): THREE.Group {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color: "#5f5c57", roughness: 1, flatShading: true });
  const clinging: Array<[number, number, number]> = [
    [0.9, 0.3, 2.2], [3.5, 0.45, 1.8], [2.1, 0.62, 1.5], [4.7, 0.38, 2.0], [5.6, 0.7, 1.2], [1.4, 0.8, 1.0], [0.1, 0.55, 1.3], [3.0, 0.82, 0.9], [5.0, 0.2, 1.6]
  ];
  for (const [angle, t, size] of clinging) {
    const [ox, oz] = tipOffset(t);
    const radius = outlineRadius(angle) * taper(t) * 0.95;
    const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(size, 0), material);
    rock.position.set(Math.cos(angle) * radius + ox, EDGE_HEIGHT - 0.7 - (DEPTH - 0.7) * t, Math.sin(angle) * radius + oz);
    rock.rotation.set(angle * 2, angle * 3, angle);
    rock.scale.set(1, 1.3, 1);
    group.add(rock);
  }
  const loose: Array<[number, number, number, number]> = [
    [-9, -9.5, 7, 0.7], [11, -12.5, -5, 0.5], [-14, -6.5, -9, 0.45], [4, -14.5, 12, 0.6], [15, -7.5, 8, 0.4], [-5, -15, -8, 0.5]
  ];
  for (const [x, y, z, size] of loose) {
    const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(size, 0), material);
    rock.position.set(x, y, z);
    rock.rotation.set(x, y, z);
    group.add(rock);
  }
  return group;
}

/**
 * A low, weathered dry-stone wall along parts of the edge, boulder clusters where the wall gives way,
 * and (invisible) physics walls all the way round so nothing can leave the island.
 */
function createEdge(): { group: THREE.Group; boxes: StaticBox[] } {
  const group = new THREE.Group();
  const boxes: StaticBox[] = [];
  const inset = 0.3;
  const point = (a: number, r: number): [number, number] => [Math.cos(a) * r, Math.sin(a) * r];

  // Physics: a closed ring of short boxes along the outline.
  const segments = 120;
  for (let k = 0; k < segments; k += 1) {
    const a0 = (k / segments) * TAU;
    const a1 = ((k + 1) / segments) * TAU;
    const [x0, z0] = point(a0, outlineRadius(a0) - inset);
    const [x1, z1] = point(a1, outlineRadius(a1) - inset);
    const length = Math.hypot(x1 - x0, z1 - z0);
    boxes.push({ x: (x0 + x1) / 2, y: 0.9, z: (z0 + z1) / 2, hx: length / 2 + 0.06, hy: 0.9, hz: 0.35, ry: -Math.atan2(z1 - z0, x1 - x0) });
  }
  // A floor under everything, so nothing slips below the ground.
  boxes.push({ x: 0, y: -0.2, z: 0, hx: 22, hy: 0.2, hz: 22 });

  // Walk the outline in short steps, placing stones where the wall exists and boulders where it doesn't.
  const stoneGeometry = new THREE.BoxGeometry(1, 1, 1);
  const rockGeometry = new THREE.IcosahedronGeometry(1, 0);
  const stones: THREE.Matrix4[] = [];
  const stoneColours: THREE.Color[] = [];
  const rocks: THREE.Matrix4[] = [];
  const rockColours: THREE.Color[] = [];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const euler = new THREE.Euler();
  let seed = 0xc0ffee;
  const random = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const grey = new THREE.Color();

  let angle = 0;
  while (angle < TAU) {
    const r = outlineRadius(angle) - inset;
    const [x, z] = point(angle, r);
    const tangent = angle + Math.PI / 2;
    const present = valueNoise(angle * 2.3 + 5, 3) > 0.34;
    const step = 0.55 + random() * 0.25;
    if (present) {
      // Up to three courses of stones; the top ones go missing in places, as if the wall has crumbled.
      const crumble = valueNoise(angle * 5 + 1, 9);
      const courses = crumble > 0.62 ? 3 : crumble > 0.32 ? 2 : 1;
      for (let c = 0; c < courses; c += 1) {
        const w = 0.5 + random() * 0.32;
        const h = 0.34 + random() * 0.16;
        const d = 0.42 + random() * 0.18;
        const stagger = (c % 2) * 0.22;
        const sx = x + Math.cos(angle + Math.PI / 2) * stagger;
        const sz = z + Math.sin(angle + Math.PI / 2) * stagger;
        p.set(sx, EDGE_HEIGHT * 0.5 + 0.1 + c * 0.38 + h / 2 - 0.1, sz);
        q.setFromEuler(euler.set((random() - 0.5) * 0.12, -tangent + (random() - 0.5) * 0.18, (random() - 0.5) * 0.1));
        s.set(w, h, d);
        stones.push(m.clone().compose(p, q, s));
        // Warm grey, greener toward the foot of the wall (moss), lighter on top.
        const tone = 0.27 + random() * 0.2;
        grey.setRGB(tone * (0.95 + random() * 0.1), tone * (0.93 + random() * 0.08), tone * 0.84);
        grey.lerp(new THREE.Color("#4f7a34"), Math.max(0, 0.45 - c * 0.2) * (0.4 + random() * 0.6));
        stoneColours.push(grey.clone());
      }
    } else if (random() < 0.7) {
      // Where the wall gives way: a boulder or two, half sunk into the earth.
      const size = 0.45 + random() * 0.7;
      p.set(x + (random() - 0.5) * 0.4, EDGE_HEIGHT * 0.5 + size * 0.45, z + (random() - 0.5) * 0.4);
      q.setFromEuler(euler.set(random() * 3, random() * 3, random() * 3));
      s.set(size * (1 + random() * 0.4), size * (0.7 + random() * 0.3), size * (1 + random() * 0.3));
      rocks.push(m.clone().compose(p, q, s));
      const tone = 0.26 + random() * 0.2;
      rockColours.push(new THREE.Color(tone, tone * 0.97, tone * 0.9));
    }
    angle += step / Math.max(8, r);
  }

  const build = (geometry: THREE.BufferGeometry, matrices: THREE.Matrix4[], colours: THREE.Color[]): void => {
    const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), Math.max(1, matrices.length));
    matrices.forEach((matrix, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, colours[i]!);
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  build(stoneGeometry, stones, stoneColours);
  build(rockGeometry, rocks, rockColours);
  return { group, boxes };
}

/**
 * The meadow sits on a floating island of earth with an irregular, naturally eroded outline (see shape.ts).
 * Ground level in the physics is y = 0; the ground in terrain.ts covers the island.
 */
export function createTable(): Table {
  const group = new THREE.Group();
  const edge = createEdge();
  group.add(createIsland(), createUnderRocks(), edge.group);
  return { group, boxes: edge.boxes };
}
