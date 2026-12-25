/**
 * Shadows and light rig. The dominant natural light (sun by day, moon by night) is a directional
 * light with cascaded shadow maps (three's CSM); a second unshadowed light provides lightning flashes.
 * Materials register here so the CSM hook is chained BEFORE our own shader patch.
 */
import { Color, DirectionalLight, FogExp2, Vector3, type Material, type PerspectiveCamera, type Scene } from 'three';
import { CSM } from 'three/examples/jsm/csm/CSM.js';
import type { QualityPreset } from '../core/quality';
import type { AtmosphereState } from './atmosphere';
import type { Celestial } from './celestial';
import type { PatchFn, StdMat } from './patchMaterial';
import type { WeatherParams } from './weather';

const tmpDir = new Vector3();

export class ShadowSystem {
  csm: CSM | null = null;
  private readonly registered = new Set<StdMat>();
  private preset: QualityPreset | null = null;
  private lastDir = new Vector3(0.4, -1, 0.3).normalize();

  constructor(private readonly scene: Scene, private readonly camera: PerspectiveCamera) {}

  /** (Re)build cascades for a quality preset. */
  configure(p: QualityPreset): void {
    if (this.preset && this.preset.shadowCascades === p.shadowCascades &&
        this.preset.shadowMapSize === p.shadowMapSize && this.preset.shadowFar === p.shadowFar && this.csm) {
      this.preset = p;
      return;
    }
    this.preset = p;
    if (this.csm) {
      this.csm.remove();
      this.csm.dispose();
    }
    this.csm = new CSM({
      camera: this.camera,
      parent: this.scene,
      cascades: p.shadowCascades,
      maxFar: p.shadowFar,
      mode: 'practical',
      shadowMapSize: p.shadowMapSize,
      shadowBias: -0.00025,
      lightDirection: this.lastDir.clone(),
      lightIntensity: 1,
      lightNear: 1,
      lightFar: 3000,
      lightMargin: 220
    });
    this.csm.fade = true;
    this.csm.lights.forEach((l, i) => {
      l.shadow.normalBias = 0.035 * (1 + i * 1.6);
      l.shadow.radius = 1.5;
    });
    for (const m of this.registered) this.attach(m);
  }

  /** Attach CSM (and then our patch) to a material and remember it for later rebuilds. */
  register(mat: StdMat): void {
    this.registered.add(mat);
    this.attach(mat);
  }

  unregister(mat: Material): void {
    this.registered.delete(mat as StdMat);
    this.csm?.shaders.delete(mat);
  }

  private attach(mat: StdMat): void {
    const csm = this.csm;
    if (!csm) return;
    const patch = (mat.userData['wh'] as { patch?: PatchFn } | undefined)?.patch;
    csm.setupMaterial(mat);
    const csmHook = mat.onBeforeCompile;
    mat.onBeforeCompile = (shader, renderer) => {
      csmHook.call(mat, shader, renderer);
      patch?.(shader, renderer);
    };
    mat.needsUpdate = true;
  }

  update(): void {
    this.csm?.update();
  }

  updateFrustums(): void {
    this.csm?.updateFrustums();
  }

  /** Point the shadow-casting light. `travel` is the direction light travels (from light to scene). */
  setLight(travel: Vector3, color: Color, intensity: number, shadowStrength: number): void {
    const csm = this.csm;
    if (!csm) return;
    this.lastDir.copy(travel);
    csm.lightDirection.copy(travel);
    for (const l of csm.lights) {
      l.color.copy(color);
      l.intensity = intensity;
      l.shadow.intensity = shadowStrength;
    }
  }

  dispose(): void {
    this.csm?.remove();
    this.csm?.dispose();
    this.csm = null;
    this.registered.clear();
  }
}

export class LightRig {
  readonly flash: DirectionalLight;
  readonly fog: FogExp2;
  /** The currently dominant natural light: 'sun' or 'moon'. */
  dominant: 'sun' | 'moon' = 'sun';
  private readonly col = new Color();

  constructor(private readonly scene: Scene, readonly shadows: ShadowSystem) {
    this.flash = new DirectionalLight(0xbfd0ff, 0);
    this.flash.castShadow = false;
    this.scene.add(this.flash, this.flash.target);
    this.fog = new FogExp2(0x99aabb, 0.0003);
    this.scene.fog = this.fog;
  }

  update(c: Celestial, a: AtmosphereState, w: WeatherParams, flashAzimuth: number): void {
    // Choose the brighter of sun / moon as the shadow-casting light (equal at the hand-over → no pop).
    const useMoon = a.sunIntensity < a.moonIntensity;
    this.dominant = useMoon ? 'moon' : 'sun';
    if (useMoon) {
      tmpDir.copy(c.moonDir).negate();
      this.col.copy(a.moonColor);
      this.shadows.setLight(tmpDir, this.col, a.moonIntensity, Math.max(a.shadowStrength, 0.6));
    } else {
      tmpDir.copy(c.sunDir).negate();
      this.col.copy(a.sunColor);
      this.shadows.setLight(tmpDir, this.col, a.sunIntensity, a.shadowStrength);
    }
    // Lightning: a bright unshadowed flash from a random azimuth, high in the sky.
    this.flash.intensity = w.lightning * 7;
    this.flash.position.set(Math.sin(flashAzimuth) * 100, 90, -Math.cos(flashAzimuth) * 100);
    this.scene.environmentIntensity = a.envIntensity;
    this.fog.color.copy(a.fogColor);
    this.fog.density = a.fogDensity;
  }
}
