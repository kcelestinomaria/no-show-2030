# 0002: System map layout (C4)

Status: accepted. Decided on 2026-11-30.

## Decision

The map uses a **fixed position table per strategy**, not a force-directed layout. Node positions live in `src/features/system-map/layouts.ts`. Everything else is computed from them by pure functions in `geometry.ts`: link curves, label placement and the overlap checks.

## Why

- **Nothing moves when an action is toggled.** Each strategy has one table, so a node stays put whichever actions are on. Each link's curve is worked out from the full strategy (every action chosen), so adding or removing an action never bends the other links. The player sees what changed, not a reshuffle.
- **The maps are small.** A strategy shows 8 to 16 nodes. Placing them by hand takes minutes and reads better than a physics result: Scania and the hauliers sit in the middle, today's system sits at the bottom.
- **It can be tested.** The same input always gives the same picture, so a unit test checks all 28 combinations (4 strategies × 7 action sets) for overlapping nodes, overlapping labels, labels on nodes, and links that cross a node they do not connect.
- **No dependency.** A force layout would need d3-force or similar, plus settling, seeding and a fix for jitter.

## How labels work

Labels carry most of the text on the map, so they follow the team's rule for this game: one signal per fact, and detail on demand.

- A label is placed greedily (changed links first, then new, then today's) at the first spot along its curve that hits no node and no other label.
- A label that does not fit is shown on hover or focus instead. A new or changed link without a label gets a small `+` or `↻` badge, so its status is always visible. A test checks this for every combination.
- Hovering or focusing a node dims everything else and places that node's labels again, so labels that had no room in the full picture appear.
- The relationship list (the **List** toggle) has every relationship as text.

Text widths are estimated from character counts, using widths measured in Chrome with Geist plus a margin. The dev preview page (`/dev/map-preview.html`) measures the real text in the browser and flags any that spills out of its box.

## Trade-offs

- A new strategy, or a node added to a strategy, needs a position. Until it has one, the map falls back to a ring layout and the position-table test fails, so the gap is caught.
- With every action chosen, the busiest maps (Multimodal Logistics with 20 links, Circular Vehicle Lifecycle with 16 nodes) leave a few labels for hover. That is deliberate: the alternative is a wall of text.

## How to change a position

1. Run `npm run dev` and open `http://localhost:5173/dev/map-preview.html`.
2. Edit the strategy's table in `layouts.ts`. The preview reloads.
3. Run `npm test`. The geometry tests list any overlap by node or link.
