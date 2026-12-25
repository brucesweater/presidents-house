/**
 * App: owns the renderer, scene, camera rig, sky/lighting/post stack and the frame loop.
 * Feature modules (eras, weather FX, events, audio, ...) plug in as Systems.
 */
import { Scene, type PerspectiveCamera } from 'three';
import { EnvironmentProbe } from '../scene/environment';
import { applyEnvFrame } from '../scene/envUniforms';
import { computeCelestial, createCelestial, type Celestial } from '../scene/celestial';
import { createAtmosphere, updateAtmosphere, type AtmosphereState } from '../scene/atmosphere';
import { LightRig, ShadowSystem } from '../scene/lights';
import { PostFX } from '../scene/postfx';
import { SkyDome } from '../scene/sky';
import { WeatherModel } from '../scene/weather';
import { CameraRig } from './cameraRig';
import { decodeHash, encodeHash } from './hash';
import { DynamicResolution, PRESETS, detectQuality, type GpuInfo, type QualityPreset } from './quality';
import { createRenderer, ViewportSizer } from './renderer';
import type { AppState } from './state';
import type { AppStore } from './state';
import { dayOfYear, daysInMonth } from './timeUtil';
import type { QualityName } from './types';
import { viewpointById } from './viewpoints';
import { World } from './world';
import type { WebGLRenderer } from 'three';

export interface FrameContext {
  dt: number;
  time: number;
  state: Readonly<AppState>;
  c: Celestial;
  atmo: AtmosphereState;
  weather: WeatherModel;
  camera: PerspectiveCamera;
  app: App;
}

export interface System {
  update(ctx: FrameContext): void;
  dispose?(): void;
}

export interface LoadReporter {
  progress(p: number, label: string): void;
}

/** Let the browser paint between heavy sync steps (skipped in hidden tabs, where timers are throttled). */
function yieldToBrowser(): Promise<void> {
  if (document.hidden) return Promise.resolve();
  return new Promise((r) => setTimeout(r, 0));
}

export class App {
  readonly scene = new Scene();
  readonly renderer: WebGLRenderer;
  readonly sizer: ViewportSizer;
  readonly rig: CameraRig;
  readonly sky = new SkyDome();
  readonly shadows: ShadowSystem;
  readonly lights: LightRig;
  readonly post: PostFX;
  readonly probe: EnvironmentProbe;
  readonly weather = new WeatherModel();
  readonly celestial: Celestial = createCelestial();
  readonly atmosphere: AtmosphereState = createAtmosphere();
  readonly dyn = new DynamicResolution();
  readonly systems: System[] = [];
  world!: World;
  preset: QualityPreset = PRESETS.high;
  gpu: GpuInfo = { tier: 2, type: 'UNKNOWN', gpu: 'unknown', isMobile: false };

  private exposure = 1;
  private exposureInit = false;
  private celKey = -1;
  private last = 0;
  private time = 0;
  private needsResize = true;
  private running = false;
  private hashTimer = 0;
  private fpsEma = 60;
  private errored = new Set<string>();
  private paused = false;
  private forceProbe = false;

  constructor(readonly canvas: HTMLCanvasElement, readonly host: HTMLElement, readonly store: AppStore) {
    this.renderer = createRenderer(canvas);
    this.renderer.info.autoReset = false;
    this.sizer = new ViewportSizer(this.renderer, host);
    this.rig = new CameraRig(canvas);
    this.scene.add(this.sky.mesh);
    this.shadows = new ShadowSystem(this.scene, this.rig.camera);
    this.lights = new LightRig(this.scene, this.shadows);
    this.post = new PostFX(this.renderer, this.scene, this.rig.camera);
    this.probe = new EnvironmentProbe(this.renderer, this.sky);
    new ResizeObserver(() => { this.needsResize = true; }).observe(host);
    document.addEventListener('visibilitychange', () => { this.paused = document.hidden; this.last = 0; });
  }

  async init(load: LoadReporter): Promise<void> {
    load.progress(0.08, 'Detecting graphics capability');
    const det = await detectQuality();
    this.gpu = det.info;
    const q = this.store.state.quality === 'auto' ? det.name : this.store.state.quality;
    load.progress(0.2, 'Configuring renderer');
    this.applyQuality(q);
    load.progress(0.35, 'Building the White House and grounds');
    await yieldToBrowser();
    this.world = new World(this.shadows);
    this.scene.add(this.world.root);
    load.progress(0.7, 'Lighting the sky');
    await yieldToBrowser();

    this.wireStore();
    this.applyInitialHash();
    this.weather.setKind(this.store.state.weather, true);
    this.tickAstronomy(true);
    this.probe.update(0, this.atmosphere, this.celestial, true);
    this.scene.environment = this.probe.texture;
    load.progress(0.85, 'Compiling shaders');
    await yieldToBrowser();
    try {
      if (document.hidden) this.renderer.compile(this.scene, this.rig.camera);
      else await this.renderer.compileAsync(this.scene, this.rig.camera);
    } catch { /* compile hints are best-effort */ }
    load.progress(1, 'Ready');
  }

  private wireStore(): void {
    const { store } = this;
    store.onKeys(['quality'], (s) => {
      const q: QualityName = s.quality === 'auto' ? this.autoQuality : s.quality;
      this.applyQuality(q);
    });
    store.onKeys(['weather'], (s) => this.weather.setKind(s.weather));
    store.onKeys(['view'], (s) => {
      if (s.view) this.rig.flyToViewpoint(viewpointById(s.view));
    });
    this.rig.onUserMove = () => store.set({ view: null });
  }

  private autoQuality: QualityName = 'high';

  private applyInitialHash(): void {
    const { patch, cam } = decodeHash(location.hash);
    if (Object.keys(patch).length) this.store.set(patch);
    const s = this.store.state;
    if (cam) this.rig.snapTo(cam.pos, cam.target);
    else if (s.view) this.rig.snapToViewpoint(viewpointById(s.view));
    else this.rig.snapToViewpoint(viewpointById('ellipse'));
  }

  applyQuality(name: QualityName): void {
    this.autoQuality = this.store.state.quality === 'auto' ? name : this.autoQuality;
    const p = PRESETS[name];
    this.preset = p;
    this.shadows.configure(p);
    this.post.configure(p);
    this.probe.size = p.envSize;
    this.dyn.reset();
    this.sizer.renderScale = 1;
    this.needsResize = true;
  }

  addSystem(s: System): void {
    this.systems.push(s);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    const loop = (now: number): void => {
      requestAnimationFrame(loop);
      if (this.paused) return;
      this.frame(now);
    };
    requestAnimationFrame(loop);
  }

  private resize(): void {
    if (!this.sizer.update(this.preset.pixelRatioMax)) return;
    this.post.setSize(this.sizer.width, this.sizer.height);
    this.rig.setAspect(this.sizer.width / this.sizer.height);
    this.shadows.updateFrustums();
  }

  /** Advance the play-day clock. */
  private advanceClock(dt: number): void {
    const s = this.store.state;
    if (!s.playing) return;
    let minutes = s.minutes + dt * s.playSpeed;
    let { year, month, day } = s;
    if (minutes >= 1440) {
      minutes -= 1440;
      day += 1;
      if (day > daysInMonth(year, month)) {
        day = 1;
        month += 1;
        if (month > 12) { month = 1; year += 1; }
      }
    }
    this.store.set({ minutes, day, month, year });
  }

  private tickAstronomy(force = false): void {
    const s = this.store.state;
    const key = s.year * 1e9 + s.month * 1e7 + s.day * 1e5 + Math.round(s.minutes * 4);
    if (!force && key === this.celKey) return;
    this.celKey = key;
    const prev = this.celestial.utcMs;
    computeCelestial(s.year, s.month, s.day, s.minutes, this.celestial);
    // A large jump in time (preset, date change, deep link): refresh the sky lighting and eye
    // adaptation immediately so the old environment never shows under the new exposure.
    if (!force && prev !== 0 && Math.abs(this.celestial.utcMs - prev) > 12 * 60000) {
      this.forceProbe = true;
      this.snapExposure();
    }
  }

  frame(now: number): void {
    if (!this.world) return;
    const dt = this.last === 0 ? 1 / 60 : Math.min((now - this.last) / 1000, 0.1);
    this.last = now;
    this.time += dt;
    this.fpsEma += (1 / Math.max(dt, 1e-4) - this.fpsEma) * 0.05;
    try {
      this.renderer.info.reset();
      this.advanceClock(dt);
      this.step(dt);
    } catch (e) {
      const msg = e instanceof Error ? `${e.message}\n${e.stack ?? ''}` : String(e);
      if (!this.errored.has(msg)) {
        this.errored.add(msg);
        console.error('[frame]', msg);
      }
    }
    if (this.dyn.update(dt, this.preset.targetFps, !document.hidden)) {
      this.sizer.renderScale = this.dyn.scale;
      this.needsResize = true;
    }
    this.syncHash(dt);
  }

  private step(dt: number): void {
    if (this.needsResize) {
      this.needsResize = false;
      this.resize();
    }
    const s = this.store.state;
    this.tickAstronomy();
    this.weather.update(dt, this.time);
    const w = this.weather.p;
    updateAtmosphere(this.atmosphere, {
      c: this.celestial, w, tech: 'modern', doy: dayOfYear(s.year, s.month, s.day), cityGlow: 1
    });
    const a = this.atmosphere;
    this.sky.update(dt, this.rig.camera, this.celestial, a, w, this.time);
    if (this.probe.update(dt, a, this.celestial, this.forceProbe)) this.scene.environment = this.probe.texture;
    this.forceProbe = false;
    this.lights.update(this.celestial, a, w, this.weather.flashAzimuth);

    const ctx: FrameContext = {
      dt, time: this.time, state: s, c: this.celestial, atmo: a, weather: this.weather,
      camera: this.rig.camera, app: this
    };
    for (const sys of this.systems) sys.update(ctx);

    const envFrame = {
      time: this.time, wet: w.wet, snow: w.snowCover, mist: a.mist, mistColor: a.fogColor, mistBase: 3.4
    };
    this.world.update(envFrame, dt, this.weather.gust(), w.windDir);
    applyEnvFrame(this.world.env, envFrame);

    this.rig.update(dt);
    this.shadows.update();

    // Eye adaptation: ease the exposure toward the atmosphere's target in log space.
    const target = Math.log(a.exposure);
    if (!this.exposureInit) {
      this.exposure = target;
      this.exposureInit = true;
    } else {
      const tau = target > this.exposure ? 1.4 : 0.6;
      this.exposure += (target - this.exposure) * (1 - Math.exp(-dt / tau));
    }
    this.post.setExposure(Math.exp(this.exposure));
    this.post.render(dt);
  }

  private syncHash(dt: number): void {
    this.hashTimer += dt;
    if (this.hashTimer < 0.6) return;
    this.hashTimer = 0;
    const h = encodeHash(this.store.state, this.store.state.view ? null : this.rig.getPose());
    if (h !== location.hash) history.replaceState(null, '', h);
  }

  get fps(): number {
    return this.fpsEma;
  }

  /** Force the exposure to its target immediately (screenshots, time jumps). */
  snapExposure(): void {
    this.exposureInit = false;
  }

  stats(): Record<string, number | string> {
    const i = this.renderer.info;
    return {
      fps: Math.round(this.fps), frameMs: Math.round(this.dyn.frameMs * 10) / 10,
      drawCalls: i.render.calls, triangles: i.render.triangles,
      geometries: i.memory.geometries, textures: i.memory.textures,
      scale: Math.round(this.sizer.dpr * 100) / 100, quality: this.preset.name,
      gpu: this.gpu.gpu, exposure: Math.round(Math.exp(this.exposure) * 100) / 100
    };
  }

  /** Run a few frames synchronously so exposure, probe, weather and snow settle (tests / screenshots). */
  settle(frames = 4, dt = 0.05): void {
    this.snapExposure();
    this.forceProbe = true;
    for (let i = 0; i < frames; i++) {
      this.needsResize = this.needsResize || i === 0;
      this.step(dt);
      this.time += dt;
    }
  }

  /** Render a frame now and post the canvas to the dev server (docs/screenshots/<name>, or .scratch/). */
  async captureTo(name: string, scratch = false): Promise<string> {
    this.settle(3);
    const blob = await new Promise<Blob | null>((res) => this.canvas.toBlob(res, 'image/png'));
    if (!blob) return 'capture failed';
    const r = await fetch(`/__save?name=${encodeURIComponent(name)}${scratch ? '&dir=scratch' : ''}`, { method: 'POST', body: blob });
    return r.ok ? `saved ${scratch ? '.scratch' : 'docs/screenshots'}/${name} (${blob.size} bytes, ${this.canvas.width}x${this.canvas.height})` : `save failed: ${r.status}`;
  }
}
