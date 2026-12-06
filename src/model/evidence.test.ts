import { describe, expect, it } from 'vitest';
import {
  EMPTY_RUNNING_2020,
  FREIGHT_GHG,
  modalSaving,
  REPORTED_IMPROVEMENT_2014_2018,
  REPORTED_SHARE_OF_HGV_2018,
} from './evidence';

// The numbers were typed in from a PDF whose text layout is jumbled. These tests repeat the
// report's own stated ratios against them, so a mistyped value fails here.

const last = FREIGHT_GHG.years.length - 1;
const first = 0;

describe('sourced freight emissions', () => {
  it('reproduces the shares of an HGV that the report states for 2018', () => {
    for (const mode of ['rail', 'inlandWaterway', 'maritime'] as const) {
      const share = FREIGHT_GHG[mode][last] / FREIGHT_GHG.hgv[last];
      expect(Math.round(share * 100) / 100).toBeCloseTo(REPORTED_SHARE_OF_HGV_2018[mode], 2);
    }
  });

  it('reproduces the improvements the report states for 2014 to 2018', () => {
    const change = (a: readonly number[]) => (a[first] - a[last]) / a[first];
    expect(change(FREIGHT_GHG.rail)).toBeCloseTo(REPORTED_IMPROVEMENT_2014_2018.rail, 1);
    expect(Math.abs(change(FREIGHT_GHG.hgv) - REPORTED_IMPROVEMENT_2014_2018.hgv)).toBeLessThan(
      0.01,
    );
  });

  it('has every mode cleaner than a heavy goods vehicle, in order: sea, rail, waterway', () => {
    const l = (m: keyof typeof FREIGHT_GHG) => (FREIGHT_GHG[m] as readonly number[])[last];
    expect(l('maritime')).toBeLessThan(l('rail'));
    expect(l('rail')).toBeLessThan(l('inlandWaterway'));
    expect(l('inlandWaterway')).toBeLessThan(l('hgv'));
  });

  it('gives the saving from moving a tonne-km off the road', () => {
    expect(modalSaving('rail')).toBeCloseTo(0.825, 2);
    expect(modalSaving('inlandWaterway')).toBeCloseTo(0.756, 2);
    expect(modalSaving('maritime')).toBeCloseTo(0.952, 2);
  });

  it('keeps the empty-running share consistent: international is below total, national above', () => {
    expect(EMPTY_RUNNING_2020.international).toBeLessThan(EMPTY_RUNNING_2020.total);
    expect(EMPTY_RUNNING_2020.total).toBeLessThan(EMPTY_RUNNING_2020.national);
  });
});
