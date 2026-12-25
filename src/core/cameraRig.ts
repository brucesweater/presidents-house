/**
 * Camera rig: orbit controls with eased fly-to transitions between viewpoints.
 * Walk and fly modes plug in through the same rig (see camera/walk.ts and camera/fly.ts).
 */
import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { terrainHeight } from '../site/layout';
import type { CamPose } from './state';
import type { Viewpoint } from './viewpoints';

interface Transition {
  t: number;
  dur: number;
  fromPos: Vector3;
  toPos: Vector3;
  fromTarget: Vector3;
  toTarget: Vector3;
  fromFov: number;
  toFov: number;
  arc: number;
  done?: () => void;
}

const ease = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export class CameraRig {
  readonly camera: PerspectiveCamera;
  readonly controls: OrbitControls;
  private trans: Transition | null = null;
  /** Called when the user starts manipulating the camera (clears the selected viewpoint). */
  onUserMove: (() => void) | null = null;

  constructor(dom: HTMLElement) {
    this.camera = new PerspectiveCamera(40, 1, 0.5, 9000);
    this.controls = new OrbitControls(this.camera, dom);
    const c = this.controls;
    c.enableDamping = true;
    c.dampingFactor = 0.07;
    c.screenSpacePanning = true;
    c.minDistance = 2;
    c.maxDistance = 2600;
    c.maxPolarAngle = Math.PI * 0.985;
    c.rotateSpeed = 0.6;
    c.panSpeed = 0.9;
    c.zoomSpeed = 0.9;
    c.addEventListener('start', () => {
      this.trans = null;
      this.onUserMove?.();
    });
  }

  get transitioning(): boolean {
    return this.trans !== null;
  }

  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  setFov(fov: number): void {
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  /** Jump instantly. */
  snapTo(pos: readonly [number, number, number], target: readonly [number, number, number], fov?: number): void {
    this.trans = null;
    this.camera.position.set(pos[0], pos[1], pos[2]);
    this.controls.target.set(target[0], target[1], target[2]);
    if (fov !== undefined) this.setFov(fov);
    this.controls.update();
  }

  snapToViewpoint(v: Viewpoint): void {
    this.snapTo(v.pos, v.target, v.fov);
  }

  flyTo(pos: readonly [number, number, number], target: readonly [number, number, number], fov: number, seconds = 2.4, done?: () => void): void {
    const toPos = new Vector3(pos[0], pos[1], pos[2]);
    const dist = toPos.distanceTo(this.camera.position);
    this.trans = {
      t: 0,
      dur: Math.max(0.01, seconds),
      fromPos: this.camera.position.clone(),
      toPos,
      fromTarget: this.controls.target.clone(),
      toTarget: new Vector3(target[0], target[1], target[2]),
      fromFov: this.camera.fov,
      toFov: fov,
      arc: Math.min(dist * 0.12, 60),
      done
    };
  }

  flyToViewpoint(v: Viewpoint, seconds?: number, done?: () => void): void {
    this.flyTo(v.pos, v.target, v.fov, seconds, done);
  }

  getPose(): CamPose {
    const p = this.camera.position;
    const t = this.controls.target;
    return { pos: [p.x, p.y, p.z], target: [t.x, t.y, t.z] };
  }

  update(dt: number): void {
    if (this.trans) {
      const tr = this.trans;
      tr.t += dt / tr.dur;
      const k = ease(Math.min(tr.t, 1));
      this.camera.position.lerpVectors(tr.fromPos, tr.toPos, k);
      this.camera.position.y += Math.sin(Math.PI * k) * tr.arc;
      this.controls.target.lerpVectors(tr.fromTarget, tr.toTarget, k);
      this.setFov(MathUtils.lerp(tr.fromFov, tr.toFov, k));
      this.camera.lookAt(this.controls.target);
      if (tr.t >= 1) {
        this.trans = null;
        this.controls.update();
        tr.done?.();
      }
    } else {
      this.controls.update();
    }
    // Keep the camera above the ground.
    const p = this.camera.position;
    const minY = terrainHeight(p.x, p.z) + 0.9;
    if (p.y < minY) p.y = minY;
    // Adapt the near plane to the working distance to keep depth precision.
    const d = p.distanceTo(this.controls.target);
    const near = MathUtils.clamp(0.06 + d * 0.006, 0.12, 3);
    if (Math.abs(near - this.camera.near) > 0.02 * this.camera.near) {
      this.camera.near = near;
      this.camera.updateProjectionMatrix();
    }
  }
}
