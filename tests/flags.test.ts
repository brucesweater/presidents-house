import { describe, expect, it } from 'vitest';
import { ADMISSIONS, flagSpec, starLayout } from '../src/eras/flags';

describe('flag star counts', () => {
  it('matches the milestones in the brief', () => {
    expect(flagSpec(1792, 10, 13).stars).toBe(13);
    expect(flagSpec(1800, 11, 1)).toEqual({ stars: 15, stripes: 15 });
    expect(flagSpec(1817, 1, 1).stars).toBe(15);
    expect(flagSpec(1818, 7, 4)).toEqual({ stars: 20, stripes: 13 });
    expect(flagSpec(1861, 8, 1).stars).toBe(34);
    expect(flagSpec(1863, 7, 4).stars).toBe(35);
    expect(flagSpec(1865, 4, 15).stars).toBe(35);
    expect(flagSpec(1865, 7, 4).stars).toBe(36);
    expect(flagSpec(1896, 7, 4).stars).toBe(45);
    expect(flagSpec(1929, 12, 24).stars).toBe(48);
    expect(flagSpec(1959, 7, 4).stars).toBe(49);
    expect(flagSpec(1960, 7, 4).stars).toBe(50);
    expect(flagSpec(2026, 9, 26).stars).toBe(50);
  });

  it('never decreases with time', () => {
    let last = 0;
    for (let y = 1792; y <= 2026; y++) {
      const s = flagSpec(y, 12, 31).stars;
      expect(s).toBeGreaterThanOrEqual(last);
      last = s;
    }
  });

  it('has a layout with exactly n stars for every count', () => {
    for (const a of ADMISSIONS) expect(starLayout(a.n)).toHaveLength(a.n);
    expect(starLayout(13)).toHaveLength(13);
    expect(starLayout(15)).toHaveLength(15);
  });
});
