/**
 * Deep links: the URL hash encodes the whole shareable state, e.g.
 *   #year=1865&date=04-15&time=19:30&weather=fog&view=south-lawn
 */
import type { AppState, CamPose } from './state';
import { clampDay, daysInMonth, formatClock, pad2, parseClock } from './timeUtil';
import type { EventId, FilmLookId, QualityMode, SeasonMode, ViewpointId, WeatherKind, CameraMode } from './types';
import { EVENT_IDS, WEATHER_KINDS } from './types';

export const VIEWPOINT_IDS: readonly ViewpointId[] = [
  'pennsylvania-avenue', 'lafayette-square', 'north-portico', 'rose-garden',
  'south-lawn', 'ellipse', 'truman-balcony', 'aerial'
];
const SEASONS: readonly SeasonMode[] = ['auto', 'spring', 'summer', 'autumn', 'winter'];
const QUALITIES: readonly QualityMode[] = ['auto', 'low', 'medium', 'high', 'ultra'];
const MODES: readonly CameraMode[] = ['orbit', 'walk', 'fly'];
const FILMS: readonly FilmLookId[] = ['none', 'daguerreotype', 'albumen', 'earlyBW', 'kodachrome', 'film80s', 'digital'];

export interface HashResult {
  patch: Partial<AppState>;
  cam: CamPose | null;
}

function pick<T extends string>(list: readonly T[], v: string | null): T | undefined {
  return v !== null && (list as readonly string[]).includes(v) ? (v as T) : undefined;
}

export function decodeHash(hash: string): HashResult {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  const patch: Partial<AppState> = {};
  let cam: CamPose | null = null;

  const year = Number(q.get('year'));
  if (Number.isFinite(year) && year >= 1792 && year <= 2100) patch.year = Math.round(year);

  const date = /^(\d{1,2})-(\d{1,2})$/.exec(q.get('date') ?? '');
  if (date) {
    const m = Math.min(12, Math.max(1, Number(date[1])));
    patch.month = m;
    patch.day = Math.min(daysInMonth(patch.year ?? 2000, m), Math.max(1, Number(date[2])));
  }
  const t = parseClock(q.get('time') ?? '');
  if (t !== null) patch.minutes = t;

  const w = pick<WeatherKind>(WEATHER_KINDS, q.get('weather'));
  if (w) patch.weather = w;
  const s = pick<SeasonMode>(SEASONS, q.get('season'));
  if (s) patch.season = s;
  const v = pick<ViewpointId>(VIEWPOINT_IDS, q.get('view'));
  if (v) patch.view = v;
  const qual = pick<QualityMode>(QUALITIES, q.get('q'));
  if (qual) patch.quality = qual;
  const mode = pick<CameraMode>(MODES, q.get('mode'));
  if (mode) patch.cameraMode = mode;
  const film = pick<FilmLookId>(FILMS, q.get('film'));
  if (film) patch.film = film;

  const ev = q.get('ev');
  if (ev) {
    const set = new Set(ev.split(','));
    const events = {} as Record<EventId, boolean>;
    for (const id of EVENT_IDS) events[id] = set.has(id);
    patch.events = events;
  }
  if (q.get('hs') === '1') patch.halfStaff = true;
  const pres = Number(q.get('pres'));
  if (Number.isFinite(pres) && pres >= 1 && pres <= 47) patch.president = Math.round(pres);
  const cmp = Number(q.get('cmp'));
  if (Number.isFinite(cmp) && cmp >= 1792) {
    patch.compare = true;
    patch.compareYear = Math.round(cmp);
  }
  if (q.get('oval') === '1') patch.oval = true;

  const c = q.get('cam');
  if (c) {
    const n = c.split(',').map(Number);
    if (n.length === 6 && n.every((x) => Number.isFinite(x))) {
      cam = { pos: [n[0]!, n[1]!, n[2]!], target: [n[3]!, n[4]!, n[5]!] };
      patch.view = null;
    }
  }
  if (patch.day !== undefined) {
    patch.day = clampDay(patch.year ?? 2000, patch.month ?? 1, patch.day);
  }
  return { patch, cam };
}

const r1 = (n: number): string => (Math.round(n * 10) / 10).toString();

export function encodeHash(s: Readonly<AppState>, cam: CamPose | null): string {
  const q = new URLSearchParams();
  q.set('year', String(s.year));
  q.set('date', `${pad2(s.month)}-${pad2(s.day)}`);
  q.set('time', formatClock(s.minutes));
  if (s.weather !== 'clear') q.set('weather', s.weather);
  if (s.season !== 'auto') q.set('season', s.season);
  if (s.view) q.set('view', s.view);
  else if (cam) q.set('cam', [...cam.pos, ...cam.target].map(r1).join(','));
  if (s.cameraMode !== 'orbit') q.set('mode', s.cameraMode);
  if (s.quality !== 'auto') q.set('q', s.quality);
  if (s.film !== 'none') q.set('film', s.film);
  const ev = EVENT_IDS.filter((id) => s.events[id]);
  if (ev.length) q.set('ev', ev.join(','));
  if (s.halfStaff) q.set('hs', '1');
  if (s.president) q.set('pres', String(s.president));
  if (s.compare) q.set('cmp', String(s.compareYear));
  if (s.oval) q.set('oval', '1');
  return '#' + q.toString().replace(/%3A/gi, ':').replace(/%2C/gi, ',');
}
