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
