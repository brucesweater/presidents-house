import { Store } from './store';
import type {
  CameraMode, EventId, FilmLookId, QualityMode, SeasonMode, ViewpointId, WeatherKind
} from './types';
import { EVENT_IDS } from './types';

export interface AppState {
  /** Calendar year 1792..(current). Together with month/day/minutes forms the New York wall-clock instant. */
  year: number;
  month: number;
  day: number;
  /** Minutes since local midnight, 0..1440 (fractional while the day is playing). */
  minutes: number;
  weather: WeatherKind;
  season: SeasonMode;
  quality: QualityMode;
  cameraMode: CameraMode;
  view: ViewpointId | null;
  playing: boolean;
  /** Simulated minutes per real second while playing. */
  playSpeed: number;
  events: Record<EventId, boolean>;
  halfStaff: boolean;
  audio: boolean;
  audioVolume: number;
  uiHidden: boolean;
  photo: boolean;
  film: FilmLookId;
  compare: boolean;
  compareYear: number;
  compareSplit: number;
  tour: string | null;
  /** President number 1..47 (Cleveland 22/24, Trump 45/47) or null. */
  president: number | null;
  hotspots: boolean;
  oval: boolean;
}

export interface CamPose {
  pos: [number, number, number];
  target: [number, number, number];
}

/** Real "today" in New York, used for the default view. */
export function nyToday(): { year: number; month: number; day: number } {
  const p = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', year: 'numeric', month: 'numeric', day: 'numeric'
  }).formatToParts(new Date());
  const g = (t: string): number => Number(p.find((x) => x.type === t)?.value ?? 0);
  return { year: g('year'), month: g('month'), day: g('day') };
}

export function defaultEvents(): Record<EventId, boolean> {
  const o = {} as Record<EventId, boolean>;
  for (const id of EVENT_IDS) o[id] = false;
  return o;
}

export function createDefaultState(): AppState {
  const t = nyToday();
  return {
    year: t.year,
    month: t.month,
    day: t.day,
    minutes: 17 * 60 + 40,
    weather: 'clear',
    season: 'auto',
    quality: 'auto',
    cameraMode: 'orbit',
    view: 'ellipse',
    playing: false,
    playSpeed: 90,
    events: defaultEvents(),
    halfStaff: false,
    audio: false,
    audioVolume: 0.6,
    uiHidden: false,
    photo: false,
    film: 'none',
    compare: false,
    compareYear: 1800,
    compareSplit: 0.5,
    tour: null,
    president: null,
    hotspots: true,
    oval: false
  };
}

export type AppStore = Store<AppState>;
