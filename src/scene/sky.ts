import { BackSide, BoxGeometry, Color, Mesh, ShaderMaterial, Vector2, Vector3, Vector4, type IUniform, type Camera } from 'three';
import { smoothstep } from '../core/colorUtil';
import type { AtmosphereState } from './atmosphere';
import type { Celestial } from './celestial';
import { SKY_FRAG, SKY_VERT } from './skyShader';
import type { WeatherParams } from './weather';

export type SkyUniforms = Record<string, IUniform>;

/** Real angular radius of the Moon is 0.26°; we exaggerate ~2.3x so it reads at normal FOVs. */
const MOON_ANGULAR_RADIUS = 0.0105;

export function createSkyUniforms(): SkyUniforms {
  return {
    uSunDir: { value: new Vector3(0, 1, 0) },
    uRayleigh: { value: 1.1 },
    uTurbidity: { value: 2.4 },
    uMie: { value: 0.005 },
    uMieG: { value: 0.8 },
    uMoonDir: { value: new Vector3(0, 1, 0) },
    uMoon: { value: new Vector4(0.5, 0, 0, MOON_ANGULAR_RADIUS) },
    uStars: { value: 0 },
    uCityGlow: { value: 0 },
    uCloudCover: { value: 0.1 },
    uCloudDensity: { value: 0.4 },
    uOvercast: { value: 0 },
    uStorm: { value: 0 },
    uFog: { value: 0 },
    uFlash: { value: 0 },
    uTime: { value: 0 },
    uCloudDrift: { value: new Vector2(0, 0) },
    uFogColor: { value: new Color(0.6, 0.7, 0.8) },
    uSunDisc: { value: 1 },
    uProbe: { value: 0 }
  };
}

export function makeSkyMaterial(uniforms: SkyUniforms): ShaderMaterial {
  return new ShaderMaterial({
    name: 'WhSky',
    uniforms,
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: BackSide,
    depthWrite: false,
    fog: false
  });
}

export class SkyDome {
  readonly uniforms: SkyUniforms = createSkyUniforms();
  readonly mesh: Mesh;
  private drift = new Vector2();

  constructor() {
    this.mesh = new Mesh(new BoxGeometry(1, 1, 1), makeSkyMaterial(this.uniforms));
    this.mesh.scale.setScalar(4000);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -100;
    this.mesh.name = 'SkyDome';
  }

  /** Uniform set for the PMREM probe copy: shares everything except sun disc / probe flags. */
  probeUniforms(): SkyUniforms {
    return { ...this.uniforms, uSunDisc: { value: 0 }, uProbe: { value: 1 } };
  }

  update(dt: number, camera: Camera, c: Celestial, a: AtmosphereState, w: WeatherParams, time: number): void {
    const u = this.uniforms;
    this.mesh.position.copy(camera.position);
    (u['uSunDir']!.value as Vector3).copy(c.sunDir);
    u['uRayleigh']!.value = a.scatter.rayleigh;
    u['uTurbidity']!.value = a.scatter.turbidity;
    u['uMie']!.value = a.scatter.mie;
    u['uMieG']!.value = a.scatter.mieG;
    (u['uMoonDir']!.value as Vector3).copy(c.moonDir);
    const moonUp = smoothstep(-0.03, 0.05, c.moonAlt);
    const vis = moonUp * (0.22 + 0.78 * (1 - a.dayFactor)) * (1 - 0.92 * w.overcast) * (1 - w.fog);
    (u['uMoon']!.value as Vector4).set(c.moonFraction, c.moonLimbAngle, vis, MOON_ANGULAR_RADIUS);
    u['uStars']!.value = a.stars;
    u['uCityGlow']!.value = a.cityGlow;
    u['uCloudCover']!.value = w.cloud;
    u['uCloudDensity']!.value = w.cloudDensity;
    u['uOvercast']!.value = w.overcast;
    u['uStorm']!.value = w.storm;
    u['uFog']!.value = w.fog;
    u['uFlash']!.value = w.lightning;
    u['uTime']!.value = time;
    this.drift.x += Math.cos(w.windDir) * w.wind * dt * 4e-6;
    this.drift.y += Math.sin(w.windDir) * w.wind * dt * 4e-6;
    (u['uCloudDrift']!.value as Vector2).copy(this.drift);
    (u['uFogColor']!.value as Color).copy(a.fogColor);
  }
}
