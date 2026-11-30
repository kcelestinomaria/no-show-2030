# Handoff notes

## Luke → Celestine

### Done

L1–L13: repo setup, tooling, CI, all content, and the data logic.

### Where to start

Start at C1. For the map, you need:

- `buildSystemMap(actions, baseline)` in `src/domain/selectors.ts`. It returns the node ids and links to draw.
- `systemNodes` in `src/content/actors.ts`, for names. `kind` is `actor` or `element` (C6).
- `options` in `src/content/options`, and `baseline` in `src/content/baseline.ts`.
- `actorsFor(actions)`, for an actor's role in each chosen action (C10).

Run `nvm use` first: the project uses Node 24.

### How the map behaves

- Baseline links always stay on the map. `actionIds` is empty unless a chosen action uses the link.
- A link is `changed` only when the content says which baseline link it changes, in `changes`. Five links do.
- The same two nodes can have several links, so parallel links must not overlap. Scania and Hauliers have up to six.
- Link labels can be long. The longest is 47 characters.
- Use `link.id` as the React key.

### Not done

- The content has not been reviewed by the team.
- Screen labels and buttons are not in `content/copy.ts`, apart from the Screen D category names.

### Known issues

- Some actors have a role in an action but no link in the brief, such as Drivers, Terminal operators and Waterway operators. They appear in the actor panel but not on the map.
- A baseline actor on the map may have no role in the chosen actions, so selecting it has no role to show.
- The event states in `content/events.ts` are our judgement, not sourced data.

### Where the content departs from the brief

- "Transport operators", "Transport partners" and "All transport partners" are one system element.
- Battery charging and battery-swapping facilities are one system element, as in the brief's Screen C example.
- "Platform", "Scania's coordination platform" and "Logistics platform" are one system element. "Logistics platforms" in the actor list stays an actor.
- "Battery specialists" are the Battery suppliers actor.
- The last three arrows of Battery Second-Life have no verbs in the brief, so they are split into links with labels we wrote.
- Roles, event tags, beneficiaries, unintended effects and reflection questions are ours. Action texts and consequences are the brief's own words.

## Celestine → Nuh

### Done

C1–C15: tokens and base styles, the shared UI pieces, and the system map with its list view, preview page and tests. CI checks (typecheck, lint, format, test, build) pass.

### Where to start

Start at N1. What you need from my side:

- **Styles.** `src/main.tsx` already imports `styles/tokens.css` and `styles/base.css`. Use the tokens (`var(--space-4)`, `var(--ink-2)` and so on) and a CSS Module per component. The page scrolls; there is no fixed full-screen stage.
- **UI pieces.** Import from `src/ui`: `Button` (primary, secondary, ghost; `icon` and `iconEnd`), `Card` (`selected` for the chosen strategy), `Chip` (action numbers, `new` and `changed`, and the event states `thin`, `adjacent` and `in-motion` for Screen D), `StepIndicator`, `InfoTip`, `Icon` and `Kbd`.
- **The map.** On Screen C, render `<SystemMapView option={option} actions={chosenActions} />` from `src/features/system-map`. It includes the Map/List toggle, the key, and the role panel for a selected node. Memoise `chosenActions` (for example `useMemo(() => option.actions.filter(...), [option, ids])`), so links animate only when the selection really changes.
- **Map width.** Map text scales with its container. Give the map the full content width under the action checklist, not a narrow column beside it: at 1000px wide, labels render at 12.5px.
- **Preview.** Run `npm run dev` and open `/dev/map-preview.html` to see any strategy and action set. To move a node, edit `layouts.ts` and run `npm test`.

### So players never get stuck or buried in text

The 3D game had both problems. The pieces are built to prevent them, if the screens use them this way:

- Give `StepIndicator` an `onSelect`. Every earlier step then becomes a button, so the player can always go back. Later steps are not links.
- Keep Back and Restart visible on every screen. Disable Next until a choice is made (N9), and say why next to it in a few words.
- Put each fact on screen once. Use `InfoTip` for definitions and the event-time explanation instead of more paragraphs.
- On Screen D, show event states as `Chip`s, not sentences.

### Not done

- C16 is this note.
- No visual check in Safari or Firefox yet. I checked Chrome at 1280px and 390px, in the dark theme.

### Known issues

- When every action is chosen, some labels wait for hover or the list: 4 of 20 in Multimodal Logistics, 6 of 23 in Circular Vehicle Lifecycle and 1 of 17 in Flexible Freight Demand. This is deliberate, to keep the map from turning into a wall of text. Every new or changed link still shows a `+` or `↻` badge, and a test checks that.
- Actors with a role but no link, such as Drivers, are not on the map (see Luke's known issues). The actor panel on Screen C (N7) should list them.
- Label widths are estimated from character counts, measured for Geist. If the font changes, check the preview page: it measures the real text and flags any that overflows.
