# Evidence register

What backs each claim, how it was checked, and whether the model uses it. Last checked 2026-12-06.

Status words:

- **Read**: the number or wording was read on the source's own page or document in full text.
- **Confirmed by search**: author, title, journal, volume, issue and pages agree across several bibliographic records. The paper itself was not read.
- **Not confirmed**: seen only in a search summary, or not found when the page was read. Do not quote it.

## 1. Outside facts used for context

### 1.1 Freight emissions by mode (Read)

**Source.** Fraunhofer ISI and CE Delft (2020), _Methodology for GHG Efficiency of Transport Modes_, final report, Karlsruhe, 8 December 2020, for the European Environment Agency (framework contract EEA/ACC/18/001, Lot 1). It underlies the EEA briefing 01/2021, _Rail and waterborne: best for low-carbon motorised transport_ (24 March 2021, doi 10.2800/817894).

- Report: https://cedelft.eu/wp-content/uploads/sites/2/2021/05/CE_Delft_200258_Methodology_GHG_Efficiency_Transport_Modes.pdf (also on the Fraunhofer ISI site).
- Briefing: https://www.eea.europa.eu/en/analysis/publications/rail-and-waterborne-best-for-low-carbon-motorised-transport/
- The briefing's own chart (Figure 2) is an image with no numbers in its text, and the study page it links to is gone (HTTP 410). The numbers below come from the full report.

Well-to-wheel, gCO2e per tonne-km, EU-27, average values:

| Mode (report table)                   | 2014  | 2015  | 2016  | 2017  | 2018  |
| ------------------------------------- | ----- | ----- | ----- | ----- | ----- |
| Heavy goods vehicle (table 3.2)       | 142   | 142   | 140   | 136   | 137   |
| Rail freight (table 12.9)             | 26.87 | 25.69 | 25.52 | 25.45 | 23.99 |
| Inland waterway (tables 6.4, 12.15)   | 31.97 | 32.56 | 32.11 | 32.93 | 33.44 |
| Maritime shipping (tables 7.5, 12.17) | 6.93  | 6.96  | 6.94  | 6.76  | 6.57  |

- **Shares of an HGV in 2018, as the report states them:** maritime 5%, rail 18%, inland waterway 24%. The table values give 4.8%, 17.5% and 24.4%, so they agree. `src/model/evidence.test.ts` repeats this check.
- **Improvement 2014 to 2018, as the report states it:** rail freight 11% (table: 10.7%), HGV 3% (table: 3.5%).
- **Air cargo** is much higher than any other mode (the report puts it at about 16 times an HGV). It has two series in the report's table, which fall by 12.4% and 14.3% over 2014 to 2018. That explains why the EEA briefing says 12% and the report's text says 14%. The PDF's text layout is jumbled for this table, so we do not quote an air-cargo value. The model does not use it.
- **HGV payload assumption:** 12 tonnes. With 13.6 tonnes the 2018 value is 142, not 137.
- **Caution.** The PDF's text layout for the rail table is jumbled. The rail row was identified by cross-checking against the report's stated ratios, as above, and not by reading a clean label.
- **Limits the EEA states.** Values are averages, are not for calculating emissions of specific trips, and the data covers 2014 to 2018. Shifting freight between modes is limited by geography, distance, time-critical journeys and the need for door-to-door transport.

What this supports: the **direction and rough size** of the planet benefit of moving freight off HGVs. Moving a tonne-km from an HGV to rail cuts emissions by about 82%, to an inland waterway by about 76%, to shipping by about 95% (`modalSaving` in `src/model/evidence.ts`).

### 1.2 Empty running of road freight (Read, 2020 data)

**Source.** Eurostat news item, "A fifth of road freight kilometres by empty vehicles", 10 December 2021. https://ec.europa.eu/eurostat/web/products-eurostat-news/-/ddn-20211210-1 Dataset `road_go_ta_tott`. Measure: share of vehicle-kilometres driven by empty vehicles.

- EU, 2020: **20%** in total, **24%** for national transport, **13%** for international transport.
- Cyprus is highest at 44%. Austria and Ireland are at 34% each. Belgium is lowest at 6%. Italy and Romania have no data.
- This replaces the 1997 figure the plan called unusable.

**Not confirmed.** An earlier draft of this register quoted "21.8% in 2023". The page that was supposed to hold it, and two other Eurostat pages, did not contain it when read in full. It came from a search summary. **Do not use it** until someone finds the page and records the link.

### 1.3 Scania's targets (Read, current pages)

**Source.** https://www.scania.com/group/en/home/sustainability/initiatives-and-commitments/scania-s-science-based-targets.html (_Scania's decarbonisation targets_) and https://www.scania.com/targets.html (_Sustainability ambitions and targets_). The targets page refers to Scania's 2025 sustainability goals and its Sustainability statement 2025. Neither page carries its own date.

- **Operations (scope 1 and 2), science-based, absolute:** target a 50% cut by 2025 against 2015. Outcome reported: -53.7% (166,296 t CO2e in 2015, 77,024 t in 2025).
- **Vehicles in use (scope 3, category 11), science-based, intensity:** target a 20% cut by 2025 against 2015, in CO2e per vehicle-km, well-to-wheel. Outcome reported: -11.1%. Scania says it was not on track. The page labels the row "2025" but the comment refers to vehicles produced in 2024.
- **New interim targets for 2022 to 2032:** "halving emissions every decade", including a 50% cut in operational emissions until 2032. The page prints no vehicle percentage for 2032 and no base year for the operations target.
- **Supply chain:** in 2022, across European operations, an ambition to buy 100% green steel, batteries, aluminium and cast iron by 2030.

**Not confirmed.** "50% of vehicle sales electrified by 2030" does not appear on either current page. It appeared in older search results (2021 news items). **Do not quote it.** The plan's text that "Scania's own pages state a 50% ambition for 2030" should be changed before it is shown to anyone. If it is wanted, find the current Scania source first.

### 1.4 Rebound effect (Confirmed by search)

Sorrell, S., Dimitropoulos, J. & Sommerville, M. (2009), _Empirical estimates of the direct rebound effect: a review_, Energy Policy 37(4), 1356 to 1371, doi 10.1016/j.enpol.2008.11.026. Headline finding: for household energy services in OECD countries the direct rebound should generally be below 30%. The review covers households only, not freight or the whole economy, and notes biases that may overstate the effect. The range table was not read.

The model's `rebound` is 15% (range 0 to 30%). **This is an extrapolation to freight and stays tier C.**

## 2. References for the model's structure

All of these were **Confirmed by search** on 2026-12-06 unless marked. They give the model its structure, not its numbers.

| Idea                                   | Reference                                                                                                                                                                                                                                                                                                                                                                      | Where in the model                         |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| Bargaining                             | Nash, J. (1950), The bargaining problem, Econometrica 18(2), 155 to 162 (JSTOR 1907266)                                                                                                                                                                                                                                                                                        | `bargaining.ts`                            |
| Alternating offers                     | Rubinstein, A. (1982), Perfect equilibrium in a bargaining model, Econometrica 50(1), 97 to 109 (JSTOR 1912531; some indexes give 97 to 110)                                                                                                                                                                                                                                   | Background only                            |
| Value in coalitions                    | Shapley, L. S. (1953), A value for n-person games, in Contributions to the Theory of Games II, Annals of Mathematics Studies 28, 307 to 317, Princeton UP                                                                                                                                                                                                                      | Background only                            |
| Trust: ability, benevolence, integrity | Mayer, R. C., Davis, J. H. & Schoorman, F. D. (1995), An integrative model of organizational trust, Academy of Management Review 20(3), 709 to 734 (doi 10.2307/258792)                                                                                                                                                                                                        | `trust.ts`                                 |
| Cooperation sustained by the future    | Axelrod, R. (1984), _The Evolution of Cooperation_, Basic Books (the ISBN differs between records, so check a catalogue before citing it)                                                                                                                                                                                                                                      | `trust.ts`                                 |
| Embeddedness                           | Granovetter, M. (1985), Economic action and social structure: the problem of embeddedness, American Journal of Sociology 91(3), 481 to 510 (doi 10.1086/228311)                                                                                                                                                                                                                | Framing                                    |
| Structural holes                       | Burt, R. S. (1992), _Structural Holes: The Social Structure of Competition_, Harvard UP (ISBNs differ between records)                                                                                                                                                                                                                                                         | Keystone risk                              |
| Transaction costs and dependency       | Williamson, O. E. (1985), _The Economic Institutions of Capitalism_, Free Press (ISBNs differ between records)                                                                                                                                                                                                                                                                 | Keystone risk                              |
| Relational view of the firm            | Dyer, J. H. & Singh, H. (1998), The relational view, Academy of Management Review 23(4), 660 to 679 (doi 10.2307/259056)                                                                                                                                                                                                                                                       | Framing                                    |
| Servitisation                          | Vandermerwe, S. & Rada, J. (1988), Servitization of business: adding value by adding services, European Management Journal 6(4), 314 to 324                                                                                                                                                                                                                                    | Context for the content                    |
| Servitisation and finance              | Neely, A. (2008), Exploring the financial consequences of the servitization of manufacturing, Operations Management Research 1(2), 103 to 118 (doi 10.1007/s12063-009-0015-5; one record dates it 2009, the issue is December 2008)                                                                                                                                            | Context; the "service paradox"             |
| Decoupling                             | Haberl, H. et al. (2020), A systematic review of the evidence on decoupling of GDP, resource use and GHG emissions, part II, Environmental Research Letters 15, 065003 (doi 10.1088/1748-9326/ab842a). Finding: relative decoupling is common, long-term absolute decoupling is rare.                                                                                          | Framing and limits                         |
| Geometric mean for "both at once"      | UNDP (2010), Human Development Report 2010, technical notes. The HDI moved from an arithmetic to a geometric mean so that the dimensions are no longer perfect substitutes.                                                                                                                                                                                                    | `score.ts`                                 |
| Car-following traffic model            | Treiber, M., Hennecke, A. & Helbing, D. (2000), Congested traffic states in empirical observations and microscopic simulations, Physical Review E 62, 1805 to 1824 (doi 10.1103/PhysRevE.62.1805)                                                                                                                                                                              | Not used by the model (Nuh's traffic, N18) |
| Global sensitivity analysis            | Saltelli, A. et al. (2008), _Global Sensitivity Analysis: The Primer_, Wiley (ISBN 978-0-470-05997-5)                                                                                                                                                                                                                                                                          | `sensitivity.ts`                           |
| Flow                                   | Csikszentmihalyi, M. (1990), _Flow: The Psychology of Optimal Experience_, Harper & Row. The challenge and skill balance idea is confirmed; the 1990 edition details are **not confirmed**.                                                                                                                                                                                    | Round clock design                         |
| Time as actual and potential           | Mbiti, J. S. (1969), _African Religions and Philosophy_ (Heinemann). The actual and potential time distinction is confirmed from secondary sources. The 1969 Heinemann edition is **not confirmed** (another source gives Doubleday, 1970). Gyekye's challenge: review in _Second Order_ 4(1), 1975, 86 to 94, as cited by a secondary source; the review itself was not read. | Event states (thin, adjacent, in motion)   |

## 3. Parameters

Every parameter and its tier is in `src/model/params.ts`. **All are still tier C (team judgement).** The sourced numbers above are in `src/model/evidence.ts` and are not model parameters. That is deliberate:

- Scores are scaled **per town** (profit and planet are divided by that town's own full-promise reference). A sourced emissions ratio that applies to a whole strategy would therefore cancel out of every score and every comparison between rooms. It would only change how planet value is split **between relationships inside one town**.
- To use the numbers there, someone has to decide which relationships in a town move freight off the road, and by how much. That is a modelling choice the team should make and defend, not one to hide inside a constant.

What the sourced numbers can do today: back the **direction** of the planet value in Multimodal Logistics and Better Freight Utilisation, and give a baseline (20% of road freight kilometres are driven empty) that the utilisation strategy improves on.

## 4. How to move parameters up a tier

1. **Within-town planet weights.** Decide which relationships carry a road-to-rail, road-to-waterway or fewer-empty-kilometres effect, and weight their avoided emissions by `modalSaving` and the empty-running share. Mark the weights tier B, and the choice of which relationships tier C.
2. **Event chances.** Ask the Illuminators to place the 23 events in `src/content/events.ts` as thin, adjacent or in motion, and compare with ours.
3. **Rebound.** Look for freight-specific estimates. If none exist, keep tier C and say so.
4. **Bargaining and trust parameters.** Fit `alpha`, `steepness` and the trust weights from play data once there are sessions.
5. **Confirm the loose ends:** the 2023 empty-running figure and any current Scania statement on electrified sales share, if the team wants them.
