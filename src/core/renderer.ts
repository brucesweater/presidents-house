import { NoToneMapping, PCFShadowMap, SRGBColorSpace, WebGLRenderer } from 'three';

export function hasWebGL2(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!c.getContext('webgl2');
  } catch {
    return false;
  }
}

/**
 * WebGL2 renderer. Tone mapping is left off here: it happens in the post-processing chain so
 * exposure / eye adaptation, bloom and the film looks all operate on linear HDR values.
 */
export function createRenderer(canvas: HTMLCanvasElement): WebGLRenderer {
  const r = new WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    stencil: false,
    depth: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false
  });
  r.outputColorSpace = SRGBColorSpace;
  r.toneMapping = NoToneMapping;
  r.shadowMap.enabled = true;
  r.shadowMap.type = PCFShadowMap;
  r.shadowMap.autoUpdate = true;
  r.setClearColor(0x0a0b0e, 1);
  return r;
}

export class ViewportSizer {
  /** Multiplier applied by dynamic resolution (≤ 1). */
  renderScale = 1;
  width = 1;
  height = 1;
  dpr = 1;

  constructor(private readonly renderer: WebGLRenderer, private readonly host: HTMLElement) {}

  /** Recompute size and pixel ratio. Returns true if anything changed. */
  update(maxDpr: number): boolean {
    const w = Math.max(2, Math.floor(this.host.clientWidth));
    const h = Math.max(2, Math.floor(this.host.clientHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr) * this.renderScale;
    if (w === this.width && h === this.height && Math.abs(dpr - this.dpr) < 1e-3) return false;
    this.width = w;
    this.height = h;
    this.dpr = dpr;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    return true;
  }
}
