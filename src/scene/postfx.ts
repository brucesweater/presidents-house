/**
 * Post-processing chain (pmndrs/postprocessing + N8AO):
 *   RenderPass → N8AO ambient occlusion → exposure (eye adaptation) →
 *   [bloom + tone mapping + film look + vignette] → SMAA.
 * The chain is rebuilt when the quality preset or photo-mode options change.
 */
import { HalfFloatType, Uniform, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import {
  BloomEffect, BlendFunction, DepthOfFieldEffect, Effect, EffectComposer, EffectPass, RenderPass,
  SMAAEffect, SMAAPreset, ToneMappingEffect, ToneMappingMode, VignetteEffect, type Pass
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import type { QualityPreset } from '../core/quality';
import { FilmLookEffect } from './filmLook';

class ExposureEffect extends Effect {
  constructor() {
    super(
      'ExposureEffect',
      'uniform float exposure;\nvoid mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {\n  outputColor = vec4(inputColor.rgb * exposure, inputColor.a);\n}',
      { uniforms: new Map([['exposure', new Uniform(1)]]) }
    );
  }

  set exposure(v: number) {
    (this.uniforms.get('exposure') as Uniform<number>).value = v;
  }
}

export interface PostOptions {
  filmLook: boolean;
  dof: boolean;
}

export class PostFX {
  readonly composer: EffectComposer;
  readonly exposureFx = new ExposureEffect();
  film: FilmLookEffect | null = null;
  dof: DepthOfFieldEffect | null = null;
  n8ao: N8AOPostPass | null = null;
  bloom: BloomEffect | null = null;
  private preset: QualityPreset | null = null;
  private opts: PostOptions = { filmLook: false, dof: false };
  private width = 1;
  private height = 1;
  private passes: Pass[] = [];

  constructor(
    renderer: WebGLRenderer,
    private readonly scene: Scene,
    private readonly camera: PerspectiveCamera
  ) {
    this.composer = new EffectComposer(renderer, { frameBufferType: HalfFloatType, multisampling: 0 });
  }

  setSize(w: number, h: number): void {
    this.width = w;
    this.height = h;
    this.composer.setSize(w, h, false);
  }

  configure(p: QualityPreset, opts: PostOptions = this.opts): void {
    this.preset = p;
    this.opts = opts;
    this.rebuild();
  }

  private rebuild(): void {
    const p = this.preset;
    if (!p) return;
    for (const pass of this.passes) {
      this.composer.removePass(pass);
      pass.dispose();
    }
    this.passes = [];
    this.n8ao = null;
    this.bloom = null;
    this.film = null;
    this.dof = null;

    const add = (pass: Pass): void => {
      this.composer.addPass(pass);
      this.passes.push(pass);
    };

    add(new RenderPass(this.scene, this.camera));

    if (p.ao !== 'off') {
      const ao = new N8AOPostPass(this.scene, this.camera, this.width, this.height);
      ao.configuration.aoRadius = 3.2;
      ao.configuration.distanceFalloff = 1.4;
      ao.configuration.intensity = 3.6;
      ao.configuration.halfRes = p.aoHalfRes;
      ao.configuration.screenSpaceRadius = false;
      ao.configuration.gammaCorrection = false;
      ao.setQualityMode(p.ao);
      this.n8ao = ao;
      add(ao);
    }

    add(new EffectPass(this.camera, this.exposureFx));

    const fx: Effect[] = [];
    if (p.bloom) {
      this.bloom = new BloomEffect({
        intensity: 0.55, luminanceThreshold: 1.05, luminanceSmoothing: 0.35, mipmapBlur: true, radius: 0.72, levels: 7
      });
      fx.push(this.bloom);
    }
    fx.push(new ToneMappingEffect({ mode: ToneMappingMode.AGX }));
    if (this.opts.filmLook) {
      this.film = new FilmLookEffect();
      fx.push(this.film);
    }
    fx.push(new VignetteEffect({ offset: 0.32, darkness: 0.42, blendFunction: BlendFunction.NORMAL }));
    add(new EffectPass(this.camera, ...fx));

    if (this.opts.dof) {
      this.dof = new DepthOfFieldEffect(this.camera, { focusDistance: 0.02, focalLength: 0.05, bokehScale: 3, resolutionScale: 0.5 });
      add(new EffectPass(this.camera, this.dof));
    }
    if (p.smaa) add(new EffectPass(this.camera, new SMAAEffect({ preset: SMAAPreset.HIGH })));
    this.composer.setSize(this.width, this.height, false);
  }

  setExposure(v: number): void {
    this.exposureFx.exposure = v;
  }

  render(dt: number): void {
    this.composer.render(dt);
  }

  dispose(): void {
    this.composer.dispose();
  }
}
