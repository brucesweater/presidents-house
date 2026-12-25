/**
 * Sky dome shader: Preetham atmospheric scattering (as three's Sky) extended with
 * twilight, city-glow, a phase-correct moon, a few stars, weather clouds/overcast/fog.
 * Output is linear HDR radiance; tone mapping happens in post-processing.
 */
export const SKY_VERT = /* glsl */ `
uniform vec3 uSunDir;
uniform float uRayleigh;
uniform float uTurbidity;
uniform float uMie;

varying vec3 vWorldPosition;
varying vec3 vSunDirection;
varying vec3 vBetaR;
varying vec3 vBetaM;
varying float vSunE;

const float e = 2.71828182845904523536;
const vec3 totalRayleigh = vec3(5.804542996261093E-6, 1.3562911419845635E-5, 3.0265902468824876E-5);
const vec3 MieConst = vec3(1.8399918514433978E14, 2.7798023919660528E14, 4.0790479543861094E14);
const float cutoffAngle = 1.6110731556870734;
const float steepness = 1.5;
const float EE = 1000.0;

float sunIntensity(float zenithAngleCos) {
  zenithAngleCos = clamp(zenithAngleCos, -1.0, 1.0);
  return EE * max(0.0, 1.0 - pow(e, -((cutoffAngle - acos(zenithAngleCos)) / steepness)));
}
vec3 totalMie(float T) {
  float c = (0.2 * T) * 10E-18;
  return 0.434 * c * MieConst;
}
void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPosition = worldPosition.xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position.z = gl_Position.w;
  vSunDirection = normalize(uSunDir);
  vSunE = sunIntensity(vSunDirection.y);
  float sunfade = 1.0 - clamp(1.0 - exp(vSunDirection.y), 0.0, 1.0);
  float rayleighCoefficient = uRayleigh - (1.0 * (1.0 - sunfade));
  vBetaR = totalRayleigh * rayleighCoefficient;
  vBetaM = totalMie(uTurbidity) * uMie;
}`;

export const SKY_FRAG = /* glsl */ `
varying vec3 vWorldPosition;
varying vec3 vSunDirection;
varying vec3 vBetaR;
varying vec3 vBetaM;
varying float vSunE;

uniform float uMieG;
uniform vec3 uMoonDir;
uniform vec4 uMoon;        // x = lit fraction, y = limb angle (rad), z = visibility, w = angular radius (rad)
uniform float uStars;
uniform float uCityGlow;
uniform float uCloudCover;
uniform float uCloudDensity;
uniform float uOvercast;
uniform float uStorm;
uniform float uFog;
uniform float uFlash;
uniform float uTime;
uniform vec2 uCloudDrift;
uniform vec3 uFogColor;
uniform float uSunDisc;
uniform float uProbe;

const float PI = 3.141592653589793;
const float rayleighZenithLength = 8.4E3;
const float mieZenithLength = 1.25E3;
const float sunAngularDiameterCos = 0.999956676946448;
const float THREE_OVER_SIXTEENPI = 0.05968310365946075;
const float ONE_OVER_FOURPI = 0.07957747154594767;

float rayleighPhase(float c) { return THREE_OVER_SIXTEENPI * (1.0 + c * c); }
float hgPhase(float c, float g) {
  float g2 = g * g;
  return ONE_OVER_FOURPI * ((1.0 - g2) / pow(1.0 - 2.0 * g * c + g2, 1.5));
}

vec2 gradient2(vec2 i) {
  vec3 p = fract(i.xyx * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.xx + p.yz) * p.zy) * 2.0 - 1.0;
}
float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(gradient2(i), f);
  float b = dot(gradient2(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
  float c = dot(gradient2(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
  float d = dot(gradient2(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * 1.6;
}
float fbm2(vec2 p, float drift) {
  float r = 0.0;
  float a = 1.0;
  for (int i = 0; i < 5; i++) {
    r += a * noise2(p);
    a *= 0.5;
    p = p * 2.03 + drift;
  }
  return r;
}
float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}

float starField(vec3 d) {
  vec3 p = d * 150.0;
  vec3 ip = floor(p);
  vec3 fp = p - ip;
  float h = hash13(ip);
  if (h < 0.9975) return 0.0;
  vec3 c = vec3(hash13(ip + 1.7), hash13(ip + 3.1), hash13(ip + 5.3)) * 0.6 + 0.2;
  float dist = length(fp - c);
  float mag = (h - 0.9975) / 0.0025;
  float tw = 0.85 + 0.15 * sin(uTime * 2.5 + h * 900.0);
  return smoothstep(0.17, 0.0, dist) * (0.15 + 0.85 * mag * mag) * tw;
}

void main() {
  vec3 dir = normalize(vWorldPosition - cameraPosition);
  float up = clamp(dir.y, 0.0, 1.0);

  // ---- daylight (Preetham) ----
  float zenithAngle = acos(max(0.0, dir.y));
  float inv = 1.0 / (cos(zenithAngle) + 0.15 * pow(93.885 - ((zenithAngle * 180.0) / PI), -1.253));
  float sR = rayleighZenithLength * inv;
  float sM = mieZenithLength * inv;
  vec3 Fex = exp(-(vBetaR * sR + vBetaM * sM));
  float cosTheta = dot(dir, vSunDirection);
  vec3 betaRTheta = vBetaR * rayleighPhase(cosTheta * 0.5 + 0.5);
  vec3 betaMTheta = vBetaM * hgPhase(cosTheta, uMieG);
  vec3 ratio = (betaRTheta + betaMTheta) / (vBetaR + vBetaM);
  vec3 Lin = pow(vSunE * ratio * (1.0 - Fex), vec3(1.5));
  Lin *= mix(vec3(1.0), pow(vSunE * ratio * Fex, vec3(0.5)), clamp(pow(1.0 - vSunDirection.y, 5.0), 0.0, 1.0));
  vec3 daySky = Lin * 0.04 + vec3(0.0, 0.0003, 0.00075);

  // ---- twilight and night ----
  float sunAlt = asin(clamp(vSunDirection.y, -1.0, 1.0));
  float tw = smoothstep(-0.32, -0.02, sunAlt);
  float twW = 1.0 - smoothstep(-0.05, 0.20, sunAlt);
  vec3 zen = mix(vec3(0.0006, 0.0010, 0.0035), vec3(0.006, 0.014, 0.042), tw * tw);
  vec3 hor = mix(vec3(0.0035, 0.0040, 0.0075), vec3(0.050, 0.036, 0.050), tw);
  vec3 twSky = mix(hor, zen, pow(up, 0.45));
  vec2 sxz = normalize(vSunDirection.xz + vec2(1e-5));
  vec2 dxz = normalize(dir.xz + vec2(1e-5));
  float az = max(dot(sxz, dxz), 0.0);
  float band = exp(-up * up * 36.0) * pow(az, 2.5);
  float twStrong = smoothstep(-0.22, -0.03, sunAlt) * (1.0 - smoothstep(-0.03, 0.12, sunAlt));
  twSky += vec3(0.28, 0.10, 0.045) * band * twStrong;
  twSky += vec3(0.05, 0.028, 0.013) * uCityGlow * pow(1.0 - up, 3.5);
  vec3 sky = daySky + twSky * twW + vec3(0.05, 0.028, 0.013) * uCityGlow * pow(1.0 - up, 3.5) * (1.0 - twW);
  sky += vec3(0.55, 0.62, 0.85) * uFlash * 0.25;

  // ---- stars ----
  float visStars = uStars * smoothstep(0.02, 0.22, dir.y) * (1.0 - uProbe);
  if (visStars > 0.001) sky += vec3(0.75, 0.82, 1.0) * starField(dir) * 0.09 * visStars;

  // ---- moon ----
  if (uMoon.z > 0.001 && uProbe < 0.5) {
    float cm = dot(dir, uMoonDir);
    float ang = uMoon.w;
    float d = acos(clamp(cm, -1.0, 1.0));
    if (d < ang * 9.0) {
      float halo = (exp(-d / (ang * 3.2)) * 0.05 + exp(-d / (ang * 0.9)) * 0.12) * (1.0 - smoothstep(ang * 3.0, ang * 9.0, d));
      sky += vec3(0.65, 0.72, 0.9) * halo * 0.6 * uMoon.z * (uMoon.x * 0.8 + 0.1);
      if (d < ang) {
        vec3 r = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0)));
        vec3 u = cross(r, uMoonDir);
        vec2 p = vec2(dot(dir, r), dot(dir, u)) / sin(ang);
        float r2 = dot(p, p);
        vec3 N = vec3(p, sqrt(max(1.0 - r2, 0.0)));
        float alpha = acos(clamp(2.0 * uMoon.x - 1.0, -1.0, 1.0));
        vec2 limb = vec2(-sin(uMoon.y), cos(uMoon.y));
        vec3 L = vec3(limb * sin(alpha), cos(alpha));
        float lit = smoothstep(-0.03, 0.08, dot(N, L));
        float m = fbm2(p * 2.4 + 7.0, 0.0) * 0.5 + 0.5;
        float maria = smoothstep(0.42, 0.60, m);
        vec3 albedo = mix(vec3(0.95, 0.93, 0.86), vec3(0.46, 0.47, 0.52), maria * 0.75);
        vec3 col = albedo * (lit * 1.5 + 0.02) * pow(N.z, 0.12);
        float edge = 1.0 - smoothstep(ang * 0.92, ang, d);
        sky = mix(sky, col * 0.34, edge * uMoon.z);
      }
    }
  }

  // ---- sun disc ----
  float sundisc = clamp((cosTheta - sunAngularDiameterCos) * 50000.0, 0.0, 1.0) * uSunDisc;
  vec3 col = sky + sundisc * 32.0 * normalize(Fex + 0.001) * min(vSunE * 0.01, 1.4) * (1.0 - uOvercast);

  // ---- clouds ----
  if (dir.y > 0.0 && (uCloudCover > 0.02 || uOvercast > 0.02) && uFog < 0.98) {
    float elevation = 0.6;
    vec2 cloudUV = dir.xz / (dir.y * elevation + 0.0001);
    cloudUV = cloudUV * 0.00020 + uCloudDrift;
    float evolve = uTime * 0.006;
    float cloudNoise = clamp(fbm2(cloudUV * 1000.0, evolve) * 0.7 + 0.5, 0.0, 1.0);
    float region = noise2(cloudUV * 300.0) * 0.37 + 0.5;
    float cov = clamp(uCloudCover + (region - 0.5) * 0.6 * (1.0 - uOvercast), 0.0, 1.0);
    float threshold = 1.0 - cov;
    float cloudMask = smoothstep(threshold, threshold + 0.3, cloudNoise);
    cloudMask = mix(cloudMask, 1.0, uOvercast);
    float horizonFade = mix(smoothstep(0.0, 0.10, dir.y), 1.0, uOvercast);
    cloudMask *= horizonFade;

    float dayFactor = smoothstep(-0.08, 0.3, vSunDirection.y);
    vec3 sunColor = vSunE * Fex * 0.22 * 0.04;
    vec3 skyAmbient = Lin * 0.04 + vec3(0.0, 0.0003, 0.00075);
    float depth = max(0.0, cloudNoise - threshold);
    float beer = exp(depth * -4.0);
    float powder = 1.0 - beer * beer;
    float shade = mix(0.45, 1.0, clamp(beer * powder * 2.6, 0.0, 1.0));
    float silver = clamp(0.51 / pow(1.49 - cosTheta * 1.4, 1.5), 0.0, 3.0);
    float edge = cloudMask * (1.0 - cloudMask) * 4.0;
    vec3 lit = skyAmbient * 0.7 + sunColor * shade + sunColor * silver * edge * 0.6;
    lit *= max(dayFactor, 0.03);
    // Overcast lid: neutral grey following daylight, darker with storm.
    float lidLum = (0.012 + 0.50 * smoothstep(-0.10, 0.55, vSunDirection.y)) * mix(1.0, 0.32, uStorm);
    vec3 lid = vec3(0.98, 1.0, 1.04) * lidLum * (0.80 + 0.40 * cloudNoise);
    lid += vec3(0.28, 0.10, 0.045) * band * twStrong * 0.6 * (1.0 - uStorm);
    vec3 cloudColor = mix(lit, lid, uOvercast);
    cloudColor += vec3(0.05, 0.03, 0.016) * uCityGlow * 0.30 * (0.5 + cloudNoise);
    cloudColor += vec3(0.65, 0.72, 0.95) * uFlash * 0.9;
    float alpha = (1.0 - exp(depth * uCloudDensity * -12.0)) * horizonFade;
    alpha = mix(alpha, 1.0, uOvercast * horizonFade);
    col -= sky * 0.0;
    vec3 aerial = mix(col, cloudColor, mix(Fex, vec3(1.0), uOvercast));
    col = mix(col, aerial, alpha);
  }

  // Horizon haze / fog blend and ground colour below the horizon.
  float hz = smoothstep(0.11, -0.01, dir.y);
  col = mix(col, uFogColor, max(hz * 0.96, uFog));
  col *= mix(1.0, 0.4, smoothstep(0.0, -0.35, dir.y) * uProbe);
  col = mix(col, vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), 0.34 * uProbe);

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
