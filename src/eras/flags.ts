/**
 * U.S. flag star/stripe counts for any date, computed from state admission dates.
 * Rule: a star is added on the 4 July following a state's admission (Flag Act of 1818),
 * with the special 15-star / 15-stripe flag of 1795–1818.
 */

export interface Admission {
  n: number;
  state: string;
  y: number;
  m: number;
  d: number;
}

/** States 14–50 with admission dates (the 13 originals are implicit). */
export const ADMISSIONS: readonly Admission[] = [
  { n: 14, state: 'Vermont', y: 1791, m: 3, d: 4 },
  { n: 15, state: 'Kentucky', y: 1792, m: 6, d: 1 },
  { n: 16, state: 'Tennessee', y: 1796, m: 6, d: 1 },
  { n: 17, state: 'Ohio', y: 1803, m: 3, d: 1 },
  { n: 18, state: 'Louisiana', y: 1812, m: 4, d: 30 },
  { n: 19, state: 'Indiana', y: 1816, m: 12, d: 11 },
  { n: 20, state: 'Mississippi', y: 1817, m: 12, d: 10 },
  { n: 21, state: 'Illinois', y: 1818, m: 12, d: 3 },
  { n: 22, state: 'Alabama', y: 1819, m: 12, d: 14 },
  { n: 23, state: 'Maine', y: 1820, m: 3, d: 15 },
  { n: 24, state: 'Missouri', y: 1821, m: 8, d: 10 },
  { n: 25, state: 'Arkansas', y: 1836, m: 6, d: 15 },
  { n: 26, state: 'Michigan', y: 1837, m: 1, d: 26 },
  { n: 27, state: 'Florida', y: 1845, m: 3, d: 3 },
  { n: 28, state: 'Texas', y: 1845, m: 12, d: 29 },
  { n: 29, state: 'Iowa', y: 1846, m: 12, d: 28 },
  { n: 30, state: 'Wisconsin', y: 1848, m: 5, d: 29 },
  { n: 31, state: 'California', y: 1850, m: 9, d: 9 },
  { n: 32, state: 'Minnesota', y: 1858, m: 5, d: 11 },
  { n: 33, state: 'Oregon', y: 1859, m: 2, d: 14 },
  { n: 34, state: 'Kansas', y: 1861, m: 1, d: 29 },
  { n: 35, state: 'West Virginia', y: 1863, m: 6, d: 20 },
  { n: 36, state: 'Nevada', y: 1864, m: 10, d: 31 },
  { n: 37, state: 'Nebraska', y: 1867, m: 3, d: 1 },
  { n: 38, state: 'Colorado', y: 1876, m: 8, d: 1 },
  { n: 39, state: 'North Dakota', y: 1889, m: 11, d: 2 },
  { n: 40, state: 'South Dakota', y: 1889, m: 11, d: 2 },
  { n: 41, state: 'Montana', y: 1889, m: 11, d: 8 },
  { n: 42, state: 'Washington', y: 1889, m: 11, d: 11 },
  { n: 43, state: 'Idaho', y: 1890, m: 7, d: 3 },
  { n: 44, state: 'Wyoming', y: 1890, m: 7, d: 10 },
  { n: 45, state: 'Utah', y: 1896, m: 1, d: 4 },
  { n: 46, state: 'Oklahoma', y: 1907, m: 11, d: 16 },
  { n: 47, state: 'New Mexico', y: 1912, m: 1, d: 6 },
  { n: 48, state: 'Arizona', y: 1912, m: 2, d: 14 },
  { n: 49, state: 'Alaska', y: 1959, m: 1, d: 3 },
  { n: 50, state: 'Hawaii', y: 1959, m: 8, d: 21 }
];

const key = (y: number, m: number, d: number): number => y * 10000 + m * 100 + d;

export interface FlagSpec {
  stars: number;
  stripes: number;
}

export function flagSpec(year: number, month: number, day: number): FlagSpec {
  const k = key(year, month, day);
  if (k < key(1795, 5, 1)) return { stars: 13, stripes: 13 };
  if (k < key(1818, 7, 4)) return { stars: 15, stripes: 15 };
  // Most recent 4 July on or before the date
  const julyThis = key(year, 7, 4);
  const cut = k >= julyThis ? julyThis : key(year - 1, 7, 4);
  let stars = 13;
  for (const a of ADMISSIONS) if (key(a.y, a.m, a.d) < cut) stars = a.n;
  return { stars, stripes: 13 };
}

/** Star centres in the canton, normalised to [0,1]². */
export function starLayout(n: number): [number, number][] {
  const pts: [number, number][] = [];
  if (n === 13) {
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * Math.PI * 2 - Math.PI / 2;
      pts.push([0.5 + 0.36 * Math.cos(a) * 0.9, 0.5 + 0.36 * Math.sin(a) * 1.5]);
    }
    return pts;
  }
  if (n === 50) {
    for (let r = 0; r < 9; r++) {
      const cnt = r % 2 === 0 ? 6 : 5;
      for (let c = 0; c < cnt; c++) {
        const x = r % 2 === 0 ? (c + 0.5) / 6 : (c + 1) / 6;
        pts.push([x, (r + 0.5) / 9]);
      }
    }
    return pts;
  }
  const rows = n <= 15 ? 5 : Math.max(3, Math.round(Math.sqrt(n / 1.3)));
  const base = Math.floor(n / rows);
  const extra = n - base * rows;
  for (let r = 0; r < rows; r++) {
    const cnt = base + (r < extra ? 1 : 0);
    for (let c = 0; c < cnt; c++) pts.push([(c + 0.5) / cnt, (r + 0.5) / rows]);
  }
  return pts;
}
