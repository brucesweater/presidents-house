/** Shared vocabulary types. Kept dependency-free so every layer can import them. */

export type WeatherKind = 'clear' | 'partly' | 'overcast' | 'fog' | 'rain' | 'thunder' | 'snow';
export const WEATHER_KINDS: readonly WeatherKind[] = ['clear', 'partly', 'overcast', 'fog', 'rain', 'thunder', 'snow'];

export type SeasonName = 'spring' | 'summer' | 'autumn' | 'winter';
export type SeasonMode = 'auto' | SeasonName;

export type QualityName = 'low' | 'medium' | 'high' | 'ultra';
export type QualityMode = 'auto' | QualityName;

export type CameraMode = 'orbit' | 'walk' | 'fly';

export type ViewpointId =
  | 'pennsylvania-avenue'
  | 'lafayette-square'
  | 'north-portico'
  | 'rose-garden'
  | 'south-lawn'
  | 'ellipse'
  | 'truman-balcony'
  | 'aerial';

export type EventId =
  | 'christmas'
  | 'july4'
  | 'easter'
  | 'inauguration'
  | 'stateArrival'
  | 'marineOne'
  | 'fire1814'
  | 'mourning1865'
  | 'fire1929'
  | 'rainbow2015';

export const EVENT_IDS: readonly EventId[] = [
  'christmas', 'july4', 'easter', 'inauguration', 'stateArrival',
  'marineOne', 'fire1814', 'mourning1865', 'fire1929', 'rainbow2015'
];

export type FilmLookId = 'none' | 'daguerreotype' | 'albumen' | 'earlyBW' | 'kodachrome' | 'film80s' | 'digital';

export type LightingTech = 'candle' | 'gas' | 'electric' | 'modern';

export interface Vec3Tuple { 0: number; 1: number; 2: number; length: 3 }
