import type { ViewpointId } from './types';

export interface Viewpoint {
  id: ViewpointId;
  label: string;
  /** Number-key shortcut 1–8. */
  key: number;
  pos: readonly [number, number, number];
  target: readonly [number, number, number];
  fov: number;
  blurb: string;
}

/** Saved viewpoints, positions in scene metres (see site/layout.ts). */
export const VIEWPOINTS: readonly Viewpoint[] = [
  {
    id: 'pennsylvania-avenue', label: 'Pennsylvania Avenue', key: 1,
    pos: [-4, 5.4, -138], target: [0, 10.5, -13], fov: 38,
    blurb: 'The classic North Front from the avenue: the North Portico, its fountain and the North Lawn.'
  },
  {
    id: 'lafayette-square', label: 'Lafayette Square', key: 2,
    pos: [14, 6.4, -268], target: [0, 11, -13], fov: 30,
    blurb: 'Across the park, past the Jackson statue, toward the White House.'
  },
  {
    id: 'north-portico', label: 'North Portico', key: 3,
    pos: [17, 7.2, -46], target: [-1, 12, -19], fov: 52,
    blurb: 'A close look at the Ionic columns, pediment and hanging lantern.'
  },
  {
    id: 'rose-garden', label: 'Rose Garden', key: 4,
    pos: [-26, 1.7, 34], target: [-60, 4.5, 2], fov: 55,
    blurb: 'Looking toward the West Colonnade and the Oval Office bow.'
  },
  {
    id: 'south-lawn', label: 'South Lawn', key: 5,
    pos: [50, 3.4, 92], target: [0, 10, 8], fov: 46,
    blurb: 'The South Front and its bow, portico and Truman Balcony from the lawn.'
  },
  {
    id: 'ellipse', label: 'The Ellipse', key: 6,
    pos: [-16, -2.2, 272], target: [0, 10.5, 0], fov: 24,
    blurb: 'The postcard view from the Ellipse, with the fountain and South Lawn in front.'
  },
  {
    id: 'truman-balcony', label: 'Truman Balcony', key: 7,
    pos: [-1, 13.3, 19.6], target: [96, 14, 900], fov: 58,
    blurb: 'From the Truman Balcony, looking south toward the Washington Monument.'
  },
  {
    id: 'aerial', label: 'Aerial', key: 8,
    pos: [-190, 128, 235], target: [0, 6, 6], fov: 42,
    blurb: 'A drone-style aerial view over the South Lawn.'
  }
];

export function viewpointById(id: ViewpointId): Viewpoint {
  const v = VIEWPOINTS.find((x) => x.id === id);
  if (!v) throw new Error(`unknown viewpoint ${id}`);
  return v;
}
