// Sourced numbers (tier A). Kept apart from params.ts because none of them is a model
// parameter: see docs/model/EVIDENCE.md for why, and for how each was checked.

/**
 * Average greenhouse gas emissions of freight transport, well-to-wheel, in gCO2e per
 * tonne-km, EU-27, 2014 to 2018 (index 0 is 2014).
 *
 * Source: Fraunhofer ISI and CE Delft (2020), "Methodology for GHG Efficiency of Transport
 * Modes", final report, Karlsruhe, 8 December 2020, for the European Environment Agency
 * (framework contract EEA/ACC/18/001 Lot 1). It underlies the EEA briefing 01/2021
 * "Rail and waterborne: best for low-carbon motorised transport" (doi 10.2800/817894).
 *
 * HGV: table 3.2 (assumes 12 t payload; 13.6 t changes the 2018 value from 137 to 142).
 * Rail: table 12.9 (EU-27 total; the PDF's text layout is jumbled, so the row was identified
 * by cross-checking against the report's own ratios, which the tests repeat).
 * Inland waterways: tables 6.4 and 12.15. Maritime: tables 7.5 and 12.17.
 * Values are averages, "should not be used for calculating GHG emissions for specific trips"
 * (EEA briefing).
 */
export const FREIGHT_GHG = {
  years: [2014, 2015, 2016, 2017, 2018],
  hgv: [142, 142, 140, 136, 137],
  rail: [26.87, 25.69, 25.52, 25.45, 23.99],
  inlandWaterway: [31.97, 32.56, 32.11, 32.93, 33.44],
  maritime: [6.93, 6.96, 6.94, 6.76, 6.57],
} as const;

/** What the report itself states for 2018, as a share of the HGV value. */
export const REPORTED_SHARE_OF_HGV_2018 = { rail: 0.18, inlandWaterway: 0.24, maritime: 0.05 };

/** What the report states for the change in gCO2e/tkm from 2014 to 2018. */
export const REPORTED_IMPROVEMENT_2014_2018 = { rail: 0.11, hgv: 0.03 };

/** Cut in emissions per tonne-km from moving freight from an HGV to another mode, 2018. */
export function modalSaving(mode: 'rail' | 'inlandWaterway' | 'maritime'): number {
  const last = FREIGHT_GHG.years.length - 1;
  return 1 - FREIGHT_GHG[mode][last] / FREIGHT_GHG.hgv[last];
}

/**
 * Share of road freight vehicle-kilometres driven empty, EU, 2020 (Eurostat, news item of
 * 10 December 2021, dataset road_go_ta_tott, measure: vehicle-kilometres).
 * https://ec.europa.eu/eurostat/web/products-eurostat-news/-/ddn-20211210-1
 */
export const EMPTY_RUNNING_2020 = { total: 0.2, national: 0.24, international: 0.13 };
