/**
 * Sky-driven image-based lighting. The physical sky is rendered into a PMREM cube whenever
 * the sun/moon/weather have moved enough, so reflections and ambient light always match the sky.
 */
import { BoxGeometry, Mesh, PMREMGenerator, Scene, WebGLRenderTarget, type Texture, type WebGLRenderer } from 'three';
import type { AtmosphereState } from './atmosphere';
import type { Celestial } from './celestial';
import { makeSkyMaterial, type SkyDome } from './sky';

export class EnvironmentProbe {
  private readonly pmrem: PMREMGenerator;
  private readonly probeScene = new Scene();
  private readonly probeMesh: Mesh;
  private target: WebGLRenderTarget | null = null;
  private lastSig = '';
  private sinceLast = 10;
  size = 128;

  constructor(renderer: WebGLRenderer, sky: SkyDome) {
    this.pmrem = new PMREMGenerator(renderer);
    this.pmrem.compileCubemapShader();
    this.probeMesh = new Mesh(new BoxGeometry(1, 1, 1), makeSkyMaterial(sky.probeUniforms()));
    this.probeMesh.scale.setScalar(50);
    this.probeMesh.frustumCulled = false;
    this.probeScene.add(this.probeMesh);
  }

  get texture(): Texture | null {
    return this.target?.texture ?? null;
  }

  /** Regenerate if the sky changed noticeably. Returns true when a new environment was rendered. */
  update(dt: number, a: AtmosphereState, c: Celestial, force = false): boolean {
    this.sinceLast += dt;
    const sig = [
      Math.round(c.sunDir.x * 70), Math.round(c.sunDir.y * 70), Math.round(c.sunDir.z * 70),
      Math.round(c.moonDir.x * 40), Math.round(c.moonDir.y * 40), Math.round(c.moonFraction * 12),
      Math.round(a.dayFactor * 40),
      Math.round(a.exposure * 4),
      Math.round(a.stars * 4),
      Math.round(a.cityGlow * 8),
      Math.round(a.flash * 6),
      a.fogColor.getHexString(),
      this.size
    ].join('|');
    if (!force && (sig === this.lastSig || this.sinceLast < 0.35)) return false;
    this.lastSig = sig;
    this.sinceLast = 0;
    const prev = this.target;
    this.target = this.pmrem.fromScene(this.probeScene, 0, 0.1, 100, { size: this.size });
    prev?.dispose();
    return true;
  }

  dispose(): void {
    this.target?.dispose();
    this.pmrem.dispose();
    this.probeMesh.geometry.dispose();
    (this.probeMesh.material as { dispose(): void }).dispose();
  }
}
