/** window.__WH__: a small console/debug API used for testing and for capturing README screenshots. */
import type { App } from './app';
import type { AppState } from './state';
import { viewpointById } from './viewpoints';

export interface ShotOpts {
  patch?: Partial<AppState>;
  time?: string;
  pose?: { pos: [number, number, number]; target: [number, number, number]; fov?: number };
  scratch?: boolean;
}

export interface DebugApi {
  app: App;
  set(patch: Partial<AppState>): void;
  time(hhmm: string): void;
  stats(): Record<string, number | string>;
  capture(name: string, scratch?: boolean): Promise<string>;
  /** Set state (and optionally the camera), settle the frame and save a screenshot. */
  shot(name: string, opts?: ShotOpts): Promise<string>;
  pose(pos: [number, number, number], target: [number, number, number], fov?: number): void;
}

declare global {
  interface Window {
    __WH__?: DebugApi;
  }
}

export function installDebugApi(app: App): void {
  window.__WH__ = {
    app,
    set: (patch) => app.store.set(patch),
    time: (hhmm) => {
      const [h, m] = hhmm.split(':').map(Number);
      app.snapExposure();
      app.store.set({ minutes: (h ?? 0) * 60 + (m ?? 0) });
    },
    stats: () => app.stats(),
    capture: (name, scratch) => app.captureTo(name, scratch),
    shot: (name, o = {}) => {
      const patch: Partial<AppState> = { ...(o.patch ?? {}) };
      if (o.time) {
        const [h, m] = o.time.split(':').map(Number);
        patch.minutes = (h ?? 0) * 60 + (m ?? 0);
      }
      if (patch.weather) app.weather.setKind(patch.weather, true);
      if (o.pose) {
        patch.view = null;
        app.store.set(patch);
        app.rig.snapTo(o.pose.pos, o.pose.target, o.pose.fov);
      } else {
        app.store.set(patch);
        const v = app.store.state.view;
        if (v) app.rig.snapToViewpoint(viewpointById(v));
      }
      app.settle(patch.weather === 'snow' ? 30 : 4, 0.5);
      return app.captureTo(name, o.scratch ?? true);
    },
    pose: (pos, target, fov) => {
      app.store.set({ view: null });
      app.rig.snapTo(pos, target, fov);
    }
  };
}
