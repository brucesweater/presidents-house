/**
 * Flagpole and a Verlet cloth flag. The cloth is a real particle simulation (structural + shear
 * constraints, pinned along the hoist) driven by the wind; the texture is drawn procedurally for
 * any star/stripe count (see eras/flags.ts).
 */
import {
  BufferAttribute, BufferGeometry, CanvasTexture, CylinderGeometry, Float32BufferAttribute, Group, Matrix4, Mesh, SRGBColorSpace,
  SphereGeometry, Vector3, type MeshStandardMaterial
} from 'three';
import { starLayout } from '../eras/flags';
import type { MaterialSet } from './materials';
import { mergeTransformed } from './geo';

const RED = '#b22234';
const BLUE = '#3c3b6e';

export function drawFlagTexture(stars: number, stripes: number, w = 760, h = 400): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (!g) return c;
  const sh = h / stripes;
  for (let i = 0; i < stripes; i++) {
    g.fillStyle = i % 2 === 0 ? RED : '#f4f1ea';
    g.fillRect(0, i * sh, w, Math.ceil(sh));
  }
  const cantonRows = stripes === 15 ? 8 : 7;
  const cw = stars <= 15 ? w * 0.42 : w * 0.4;
  const ch = sh * cantonRows;
  g.fillStyle = BLUE;
  g.fillRect(0, 0, cw, ch);
  g.fillStyle = '#f4f1ea';
  const pts = starLayout(stars);
  const r = Math.min(cw / Math.max(6, Math.sqrt(stars) * 2.6), ch / Math.max(5, Math.sqrt(stars) * 2.2)) * 0.62 * (stars > 30 ? 1.1 : 1.25);
  const pad = 0.05;
  for (const [u, v] of pts) {
    const cx = cw * (pad + u * (1 - 2 * pad));
    const cy = ch * (pad + v * (1 - 2 * pad));
    g.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = (k * Math.PI) / 5 - Math.PI / 2;
      const rr = k % 2 === 0 ? r : r * 0.382;
      const px = cx + Math.cos(a) * rr;
      const py = cy + Math.sin(a) * rr;
      if (k === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.fill();
  }
  return c;
}

export interface FlagOpts {
  width: number;
  height: number;
  nx?: number;
  ny?: number;
}

export class Flag {
  readonly group = new Group();
  private readonly nx: number;
  private readonly ny: number;
  private readonly rest: number;
  private readonly restY: number;
  private readonly pos: Float32Array;
  private readonly prev: Float32Array;
  private readonly geo: BufferGeometry;
  private readonly mat: MeshStandardMaterial;
  private tex: CanvasTexture | null = null;
  private yaw = 0;
  private time = Math.random() * 10;

  constructor(m: MaterialSet, opts: FlagOpts) {
    this.nx = opts.nx ?? 26;
    this.ny = opts.ny ?? 14;
    this.rest = opts.width / (this.nx - 1);
    this.restY = opts.height / (this.ny - 1);
    const n = this.nx * this.ny;
    this.pos = new Float32Array(n * 3);
    this.prev = new Float32Array(n * 3);
    for (let j = 0; j < this.ny; j++) {
      for (let i = 0; i < this.nx; i++) {
        const k = (j * this.nx + i) * 3;
        this.pos[k] = i * this.rest;
        this.pos[k + 1] = -j * this.restY;
        this.pos[k + 2] = 0;
        this.prev[k] = this.pos[k]!;
        this.prev[k + 1] = this.pos[k + 1]!;
      }
    }
    this.geo = new BufferGeometry();
    this.geo.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(35048));
    const uv: number[] = [];
    const idx: number[] = [];
    for (let j = 0; j < this.ny; j++) for (let i = 0; i < this.nx; i++) uv.push(i / (this.nx - 1), 1 - j / (this.ny - 1));
    for (let j = 0; j < this.ny - 1; j++) {
      for (let i = 0; i < this.nx - 1; i++) {
        const a = j * this.nx + i;
        idx.push(a, a + this.nx, a + 1, a + 1, a + this.nx, a + this.nx + 1);
      }
    }
    this.geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    this.geo.setIndex(idx);
    this.geo.computeVertexNormals();
    this.geo.computeBoundingSphere();
    this.mat = m.make('#ffffff', { key: 'flag', wet: 0.3, snow: 0 }, { roughness: 0.82, doubleSide: true });
    const mesh = new Mesh(this.geo, this.mat);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    this.setSpec(50, 13);
  }

  setSpec(stars: number, stripes: number): void {
    this.tex?.dispose();
    this.tex = new CanvasTexture(drawFlagTexture(stars, stripes));
    this.tex.colorSpace = SRGBColorSpace;
    this.tex.anisotropy = 4;
    this.mat.map = this.tex;
    this.mat.needsUpdate = true;
  }

  /** dt seconds; wind speed m/s; windDir radians (direction the wind blows toward, XZ plane, 0 = +X). */
  update(dt: number, wind: number, windDir: number): void {
    const step = Math.min(dt, 1 / 30);
    this.time += step;
    // Turn the flag downwind smoothly (group yaw so local +X points downwind).
    let dy = windDir - this.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.yaw += dy * (1 - Math.exp(-step / 1.2));
    this.group.rotation.y = -this.yaw;

    const { nx, ny, pos, prev } = this;
    const t = this.time;
    const w = 0.25 + wind * 0.55;
    for (let j = 0; j < ny; j++) {
      for (let i = 1; i < nx; i++) {
        const k = (j * nx + i) * 3;
        const px = pos[k]!;
        const py = pos[k + 1]!;
        const pz = pos[k + 2]!;
        const vx = (px - prev[k]!) * 0.985;
        const vy = (py - prev[k + 1]!) * 0.985;
        const vz = (pz - prev[k + 2]!) * 0.985;
        const phase = t * 3.1 - i * 0.55 + j * 0.25;
        const ax = w * (2.2 + 1.3 * Math.sin(phase));
        const ay = -3.2 + w * 0.35 * Math.sin(phase * 0.7 + 1.1);
        const az = w * 2.0 * Math.sin(phase * 1.3 + i * 0.3) * (i / nx);
        prev[k] = px;
        prev[k + 1] = py;
        prev[k + 2] = pz;
        pos[k] = px + vx + ax * step * step;
        pos[k + 1] = py + vy + ay * step * step;
        pos[k + 2] = pz + vz + az * step * step;
      }
    }
    for (let it = 0; it < 6; it++) {
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++) {
          if (i + 1 < nx) this.link(j * nx + i, j * nx + i + 1, this.rest);
          if (j + 1 < ny) this.link(j * nx + i, (j + 1) * nx + i, this.restY);
          if (i + 1 < nx && j + 1 < ny) {
            const d = Math.hypot(this.rest, this.restY);
            this.link(j * nx + i, (j + 1) * nx + i + 1, d);
            this.link(j * nx + i + 1, (j + 1) * nx + i, d);
          }
        }
        // pin the hoist
        const k = j * nx * 3;
        pos[k] = 0;
        pos[k + 1] = -j * this.restY;
        pos[k + 2] = 0;
      }
    }
    (this.geo.getAttribute('position') as BufferAttribute).needsUpdate = true;
    this.geo.computeVertexNormals();
  }

  private link(a: number, b: number, len: number): void {
    const p = this.pos;
    const ia = a * 3;
    const ib = b * 3;
    const dx = p[ib]! - p[ia]!;
    const dy = p[ib + 1]! - p[ia + 1]!;
    const dz = p[ib + 2]! - p[ia + 2]!;
    const d = Math.hypot(dx, dy, dz) || 1e-6;
    const diff = (d - len) / d;
    const pinnedA = a % this.nx === 0;
    const pinnedB = b % this.nx === 0;
    const wa = pinnedA ? 0 : pinnedB ? 1 : 0.5;
    const wb = pinnedB ? 0 : pinnedA ? 1 : 0.5;
    p[ia] = p[ia]! + dx * diff * wa;
    p[ia + 1] = p[ia + 1]! + dy * diff * wa;
    p[ia + 2] = p[ia + 2]! + dz * diff * wa;
    p[ib] = p[ib]! - dx * diff * wb;
    p[ib + 1] = p[ib + 1]! - dy * diff * wb;
    p[ib + 2] = p[ib + 2]! - dz * diff * wb;
  }

  dispose(): void {
    this.tex?.dispose();
    this.geo.dispose();
  }
}

/** A tapered white flagpole with a gilt ball finial. Origin at the base. */
export function buildFlagpole(m: MaterialSet, height: number, radius = 0.09): Group {
  const g = new Group();
  g.name = 'Flagpole';
  const pole = m.make('#f1f0ec', { key: 'pole', wet: 0.4, snow: 0.5 }, { roughness: 0.32, metalness: 0.55 });
  const gilt = m.make('#c9a24a', { key: 'gilt', wet: 0.3, snow: 0 }, { roughness: 0.3, metalness: 0.9 });
  const shaft = new CylinderGeometry(radius * 0.55, radius, height, 12);
  shaft.translate(0, height / 2, 0);
  const base = new CylinderGeometry(radius * 1.9, radius * 2.4, 0.5, 12);
  base.translate(0, 0.25, 0);
  const pm = new Mesh(mergeTransformed([{ geometry: shaft, matrix: new Matrix4() }, { geometry: base, matrix: new Matrix4() }]), pole);
  pm.castShadow = true;
  pm.receiveShadow = true;
  const ball = new Mesh(new SphereGeometry(radius * 1.5, 12, 10), gilt);
  ball.position.set(0, height + radius, 0);
  ball.castShadow = true;
  g.add(pm, ball);
  return g;
}

export function poleTop(g: Group, height: number): Vector3 {
  return g.localToWorld(new Vector3(0, height, 0));
}
