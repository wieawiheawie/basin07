import * as THREE from "three";
import { HALF, valueNoise } from "./terrain";
import { scaleBoxUV } from "./wood";

export interface StaticBox {
  x: number; y: number; z: number;
  hx: number; hy: number; hz: number;
}

export interface Table {
  group: THREE.Group;
  boxes: StaticBox[];
}

/** Dry-stone wall texture: courses of blocks with mortar gaps and a little weathering. */
function createStoneTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  let seed = 0x5eed;
  const random = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  ctx.fillStyle = "#2f2b27";
  ctx.fillRect(0, 0, size, size);
  const courses = 8;
  const h = size / courses;
  for (let row = 0; row < courses; row += 1) {
    let x = -random() * 80;
    while (x < size) {
      const w = 70 + random() * 90;
      const tone = 0.75 + random() * 0.45;
      const warm = random() * 14;
      ctx.fillStyle = `rgb(${Math.round((118 + warm) * tone)},${Math.round((112 + warm * 0.5) * tone)},${Math.round(102 * tone)})`;
      ctx.beginPath();
      ctx.roundRect(x + 3, row * h + 3, w - 6, h - 6, 9);
      ctx.fill();
      for (let s = 0; s < 40; s += 1) {
        ctx.fillStyle = `rgba(${random() > 0.5 ? "20,16,12" : "230,225,210"},${0.03 + random() * 0.06})`;
        ctx.fillRect(x + 4 + random() * (w - 10), row * h + 4 + random() * (h - 10), 2 + random() * 6, 1 + random() * 3);
      }
      x += w;
    }
  }
  // Moss creeping up from the foot of the wall.
  const moss = ctx.createLinearGradient(0, size, 0, size * 0.55);
  moss.addColorStop(0, "rgba(60,95,40,0.35)");
  moss.addColorStop(1, "rgba(60,95,40,0)");
  ctx.fillStyle = moss;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

const sstep = THREE.MathUtils.smoothstep;

/** The chunk of earth the meadow sits on: layered soil that tapers to a rocky point, like a floating island. */
function createIsland(half: number, depth: number): THREE.Mesh {
  const rings = 26;
  const around = 72;
  const lip = 0.4;
  const positions: number[] = [];
  const colours: number[] = [];
  const indices: number[] = [];
  const loam = new THREE.Color("#3f2f1e");
  const subsoil = new THREE.Color("#7a5230");
  const clay = new THREE.Color("#8c7458");
  const stone = new THREE.Color("#6d6c68");
  const deep = new THREE.Color("#4a4a52");
  const tint = new THREE.Color();

  const colourAt = (d: number, noise: number): THREE.Color => {
    tint.copy(loam);
    tint.lerp(subsoil, sstep(d, 0.5, 1.2));
    tint.lerp(clay, sstep(d, 2.6, 3.6));
    tint.lerp(stone, sstep(d, 5, 6.5));
    tint.lerp(deep, sstep(d, 8, depth));
    return tint.multiplyScalar(0.82 + noise * 0.36);
  };

  // Ring 0 sits at the tabletop; ring 1 drops straight down to form the lip; the rest taper to a point.
  for (let j = 0; j <= rings + 1; j += 1) {
    const t = j <= 1 ? 0 : (j - 1) / rings;
    const y = j === 0 ? 0 : j === 1 ? -lip : -lip - (depth - lip) * t;
    const size = half * (1 - 0.93 * Math.pow(t, 0.85));
    const squareness = THREE.MathUtils.lerp(8, 2.2, Math.min(1, t * 1.3));
    for (let k = 0; k < around; k += 1) {
      const a = (k / around) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const e = 2 / squareness;
      const bump = 1 + (valueNoise(k * 0.55 + 3, j * 0.9 + 7) - 0.5) * 0.5 * Math.sin(Math.PI * Math.min(1, t * 1.05));
      const x = Math.sign(c) * Math.abs(c) ** e * size * bump;
      const z = Math.sign(s) * Math.abs(s) ** e * size * bump;
      const dy = j > 1 ? (valueNoise(k * 0.8 + 20, j * 1.1) - 0.5) * 0.9 * t : 0;
      positions.push(x, y + dy, z);
      const col = colourAt(-y, valueNoise(k * 0.9, j * 1.3 + 40));
      colours.push(col.r, col.g, col.b);
    }
  }
  const tip = positions.length / 3;
  positions.push(0, -depth - 1.4, 0);
  const tipColour = colourAt(depth, 0.5);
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
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, flatShading: true }));
  return mesh;
}

/** A few boulders clinging to the underside, for a more broken, natural silhouette. */
function createBoulders(half: number, depth: number): THREE.Group {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color: "#76736d", roughness: 1, flatShading: true });
  const specs = [
    [0.9, 0.25, 0.12, 2.2], [3.5, 0.45, 0.1, 1.7], [2.1, 0.62, 0.09, 1.5], [4.7, 0.38, 0.11, 2.0],
    [5.6, 0.7, 0.08, 1.2], [1.4, 0.8, 0.07, 1.0], [0.1, 0.55, 0.09, 1.3], [3.0, 0.82, 0.06, 0.9]
  ];
  for (const [angle, t, , size] of specs) {
    const radius = half * (1 - 0.93 * Math.pow(t!, 0.85)) * 0.92;
    const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(size!, 0), material);
    rock.position.set(Math.cos(angle!) * radius, -0.4 - (depth - 0.4) * t!, Math.sin(angle!) * radius);
    rock.rotation.set(angle! * 2, angle! * 3, angle!);
    rock.scale.set(1, 1.3, 1);
    group.add(rock);
  }
  return group;
}

/**
 * The meadow sits on a floating island of earth, ringed by a low dry-stone wall that keeps everything on.
 * Ground level (the tabletop in the physics) is y = 0; the ground in terrain.ts fills the inside of the wall.
 */
export function createTable(): Table {
  const group = new THREE.Group();
  const boxes: StaticBox[] = [];
  const texture = createStoneTexture();
  const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.95, metalness: 0 });

  const add = (width: number, height: number, depth: number, x: number, y: number, z: number): void => {
    const geometry = new THREE.BoxGeometry(width, height, depth);
    scaleBoxUV(geometry, 4);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    boxes.push({ x, y, z, hx: width / 2, hy: height / 2, hz: depth / 2 });
  };

  const W = HALF * 2 + 2;
  const R = HALF + 0.25;
  add(W, 0.4, W, 0, -0.2, 0);                // top slab (covered by the island lip)
  add(W, 1.5, 0.5, 0, 0.75, -R);             // wall, back
  add(W, 1.5, 0.5, 0, 0.75, R);              // wall, front
  add(0.5, 1.5, HALF * 2, -R, 0.75, 0);      // wall, left
  add(0.5, 1.5, HALF * 2, R, 0.75, 0);       // wall, right

  const island = createIsland(W / 2 + 0.02, 11);
  group.add(island, createBoulders(W / 2, 11));
  return { group, boxes };
}
