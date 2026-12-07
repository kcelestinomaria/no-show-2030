# No-Show 2030

> **A date is not a future. An event is.**

**No-Show 2030: Can You Save Scania Without Selling More Trucks?** is a short systems game that runs in a web browser. You play Scania's new strategic leadership team. Scania has invested heavily in electric long-haul trucks, but sales are below expectations, and the company still has economic and carbon targets to meet. Your job is to find new ways to create value without simply selling more trucks or putting more freight on the road.

You choose one of four strategies, pick the actions you want to take, and see two things: how the freight system's relationships change, and what the consequences could be, economic, environmental, for the system, and in risks and trade-offs.

The game was made for **DM2803 Transformative Change in Complex Systems** at KTH Royal Institute of Technology. Version 1 was a 3D planning game; this is version 2, rebuilt for a new brief. See [The earlier 3D game](#the-earlier-3d-game).

---

## Contents

1. [Quick start](#quick-start)
2. [How the game works](#how-the-game-works)
3. [The idea behind it](#the-idea-behind-it)
4. [How the code is organised](#how-the-code-is-organised)
5. [How the content is structured](#how-the-content-is-structured)
6. [How to change or add an action](#how-to-change-or-add-an-action)
7. [Testing and quality checks](#testing-and-quality-checks)
8. [Building and deploying](#building-and-deploying)
9. [Troubleshooting](#troubleshooting)
10. [FAQ](#faq)
11. [The earlier 3D game](#the-earlier-3d-game)

---

## Quick start

You need [Node.js](https://nodejs.org/) **24** (the version is in `.nvmrc`), npm (it comes with Node.js) and Git.

```bash
git clone https://github.com/kcelestinomaria/no-show-2030.git
cd no-show-2030
nvm use          # optional: switches to Node 24 if you use nvm
npm install
npm run dev
```

Open the address the terminal prints, usually **http://localhost:5173**. The page reloads by itself when you save a file. Press `Ctrl + C` to stop the server.

| Command              | What it does                                                        |
| -------------------- | ------------------------------------------------------------------- |
| `npm run dev`        | Starts the development server with live reload.                     |
| `npm test`           | Runs every test once (Vitest).                                      |
| `npm run test:watch` | Reruns the tests as you save.                                       |
| `npm run typecheck`  | Checks the TypeScript.                                              |
| `npm run lint`       | Checks the code with ESLint, including accessibility rules.         |
| `npm run format`     | Formats every file with Prettier. `format:check` only reports.      |
| `npm run build`      | Type-checks, then builds the static site into `dist/`.              |
| `npm run preview`    | Serves the built `dist/` folder, to test the real production build. |

While the dev server runs, **http://localhost:5173/dev/map-preview.html** shows the relationship map for any strategy and set of actions, with layout checks. It is for development only and is not part of the build.

**http://localhost:5173/play/** is **Truck Town**, a simple driving game made from the same map, with a room mode for our provotype. See [its README](src/features/play/README.md).

**Backend (optional).** Truck Town's rooms, accounts and scores use Supabase. The games run without it: rooms then work between windows of one browser. To run the backend locally you need Docker: `npm run db:start`, then copy the values from `npm run db:env` into `.env.local` (see `.env.example`). Why Supabase, and the full setup: [decision 0003](docs/decisions/0003-backend.md). Players sign in with just a username: [decision 0004](docs/decisions/0004-guest-sign-in.md). For the team: the [rooms API](docs/rooms-api.md), [live sync](docs/live-sync.md), [privacy](docs/privacy.md) and [deploying](docs/deploy.md). Admins see play data at `/admin/`.

---

## How the game works

The game has an introduction and four screens, shown as five steps at the top of the page.

| Step | Screen                                  | What the player does                                                                                                                                                                                           |
| ---- | --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | **Intro**                               | Reads the scenario and the four steps ahead.                                                                                                                                                                   |
| 2    | **A. Leverage point**                   | Reads the challenge, decoupling economic value from freight and truck sales growth, and the event-time idea behind it, with the three event states. Sees the four strategies.                                  |
| 3    | **B. Strategy**                         | Chooses **one** of four strategies: Better Freight Utilisation, Multimodal Logistics, Flexible Freight Demand or Circular Vehicle Lifecycle.                                                                   |
| 4    | **C. Actions and system relationships** | Ticks one or more of the strategy's three actions. Sees every actor involved and their role, and a map of how the relationships change. New and changed links are highlighted, and repeated links appear once. |
| 5    | **D. Consequences**                     | Sees the consequences in four categories, each tagged with its action and the events it depends on, plus who benefits and the unintended effects. Ends with reflection questions.                              |

A few behaviours worth knowing:

- **Next stays disabled until a choice is made**, with a short reason beside it. Earlier steps are always one click away in the step indicator, and Back and Restart are always on screen.
- **Switching strategy clears the chosen actions**, because they belong to the old strategy. If any are ticked, the game asks first.
- **The URL holds the whole journey**, for example `#/actions?strategy=multimodal-logistics&actions=road-rail,battery-swapping`. Refreshing keeps your place, the browser's Back button goes back a step, and a link can be shared. An out-of-date or edited link is corrected to the nearest valid step.
- **Sound is optional and off by default.** The speaker button in the header turns it on, and the choice is remembered in the browser.
- **On narrow screens** the relationship map opens as a list, with a toggle to see the map.

---

## The idea behind it

The leverage point is **decoupling Scania's economic value creation from freight and truck sales growth**. Setting future targets or producing more electric trucks is not enough: real change needs new business activities, new relationships and changes in the wider freight system.

The game frames this with **event-based time**, an idea the Kenyan philosopher **John S. Mbiti** described in _African Religions and Philosophy_ (1969). There are two ways to plan:

|              | Planning by date                                                      | Planning by event                                                                         |
| ------------ | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| What time is | An empty line. A year like 2030 is a place you can plan to arrive at. | Made of events. The near future is thick with what is under way; the far future is empty. |
| How you plan | Pick the date, then work out what must be built by then.              | Look at what is already happening, and build on that.                                     |

The game puts this to work on Screen D. Every consequence lists the events it depends on, and each event has a state:

- **Thin:** a date on a plan. Nothing is happening yet.
- **Adjacent:** a pilot or a letter of intent. Something is partly under way.
- **In motion:** it is actually happening.

A consequence that rests on thin events is a hope, not a forecast. The reflection questions ask the player which of those events Scania can start itself, and which belong to someone else.

Two cautions, which the game also shows on Screen A:

- This is **one philosopher's account**, and it has been challenged, for example by the Ghanaian philosopher **Kwame Gyekye**. Africa has many ideas of time, and both kinds of planning exist everywhere.
- It has nothing to do with the stereotype of "African time" meaning being late.

The event states are the team's simplified judgement for teaching, not sourced data.

---

## How the code is organised

The app is **Vite**, **React 18** and **TypeScript** in strict mode, with CSS Modules. There is no router and no state library.

Data flows one way: **typed content → pure functions → screens**.

```text
src/
  main.tsx          mounts the app and the global styles
  app/              the journey: state, URL sync, layout, and which screen shows
    journey.ts        the reducer, its actions and the rules for each step (pure, no React)
    hash.ts           reads and writes the journey in the URL hash (pure)
    JourneyProvider   holds the one store and gives screens what they need
    AppShell          header, step indicator, sound, Restart, Back and Next
    StepScreen        connects each step to its screen
  content/          every word and fact in the game, typed, no logic
  domain/           the data contract (types.ts), selectors and content checks (pure)
  features/         one folder per screen, plus the relationship map
    intro/  leverage/  strategy/  actions/  consequences/  system-map/
  ui/               shared pieces: Button, Card, Chip, InfoTip, StepIndicator, ScreenHeader, Icon
  styles/           tokens.css (colours, type, spacing, light and dark) and base.css
  lib/              small helpers: class names, media queries, storage, sound
legacy/             the earlier versions, not built
docs/               the plan, handoff notes and decisions
```

The rules that keep it maintainable:

- **Content and domain never import React.** Features may import `domain`, `content` and `ui`, and never each other. Where a screen needs another feature, such as the map on Screen C, `app/StepScreen` passes it in.
- **Screens take their state as props.** Only `app/` reads the journey. This keeps screens simple to test.
- **One store.** One reducer in `app/journey.ts` holds the step, the strategy and the actions. Everything else, such as the chosen actions or why Next is disabled, is computed from it.
- **No text in components.** All game text lives in `content/`, mostly `content/copy.ts`.
- **Styling uses tokens.** Components read colours, sizes and spacing from `styles/tokens.css`, which also defines the dark theme.

Decisions that shaped the game are recorded in [`docs/decisions/`](docs/decisions/). The build plan, with every task ticked, is [`docs/PLAN.md`](docs/PLAN.md).

---

## How the content is structured

All content follows the types in [`src/domain/types.ts`](src/domain/types.ts).

| File                   | What it holds                                                                                                                                                          |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `content/options/*.ts` | One file per strategy: its title, focus, summary and three **actions**.                                                                                                |
| `content/actors.ts`    | Every **actor** (people and organisations) and **system element** (facilities and outcomes) that can appear on the map, with an id and the other names the brief uses. |
| `content/baseline.ts`  | **Today's relationships**, the five links that exist before any action. The map compares against these.                                                                |
| `content/events.ts`    | The **events** consequences depend on, each with its state: thin, adjacent or in motion.                                                                               |
| `content/copy.ts`      | All other text: the intro, Screen A, screen titles, button labels and the reflection questions.                                                                        |

Each **action** has:

- `id`, `title` and `description`
- `actors`: each actor involved and their `role` in this action
- `relationships`: the links the action creates, each with `from`, `to`, a `label` and a `direction` (`one-way` or `two-way`). A link that changes one of today's links names it in `changes`.
- `consequences`: at least one in each category (`economic`, `environmental`, `system`, `risk`), each listing the events it depends on
- `beneficiaries` and `unintendedEffects`: short lines shown on Screen D

How the map is built: `buildSystemMap` in [`src/domain/selectors.ts`](src/domain/selectors.ts) merges the chosen actions' links with today's links. Two links are the same when they have the same ends, label and direction. Two-way links match in either order, so a link shared by two actions appears once and lists both. Each link is then marked **existing**, **changed** or **new**.

---

## How to change or add an action

Each strategy has **exactly three actions**, as the brief describes. So adding an action usually means replacing one or editing it. Follow these steps, then run `npm test`; the content checks name anything that is missing.

1. **Open the strategy's file** in `src/content/options/` and edit the action, or replace it with a new one. Give a new action a unique `id` (it appears in shared links).
2. **Actors.** List everyone involved under `actors`, with a one-sentence `role` each. Every `actorId` must exist in `content/actors.ts`. For a new actor, add it there with a unique id, its name and a category, and list any other names the brief uses under `aliases`.
3. **Relationships.** Add each link with `from`, `to`, `label` and `direction`. The ends can be actors or system elements from `content/actors.ts`; add a system element there if you need one. If the link changes one of today's links, set `changes` to that link's id from `content/baseline.ts`. Every actor on a link must also be listed under `actors`, so the map has a role to show.
4. **Consequences.** Write at least one consequence for each of the four categories, each with a unique `id`. List the events it depends on, for example `dependsOn: [events.roadRail]`. To add an event, add it to `content/events.ts`. An event must have the same state everywhere it is used.
5. **Beneficiaries and unintended effects.** Add at least one line to each.
6. **Map positions.** If the action brings a node onto this strategy's map for the first time, give it a position in `src/features/system-map/layouts.ts`. Open `/dev/map-preview.html` to see the result. The map tests check every combination of actions for overlapping nodes and labels, and name what overlaps.
7. **Run the checks:** `npm test`, `npm run lint` and `npm run typecheck`.

**To allow a fourth action**, change `ACTIONS_PER_OPTION` in `src/domain/integrity.ts`. Check the map preview for the busiest combinations, because the map layouts were tuned for three actions. Screen C's three-column checklist would also need a look.

**To change any other text**, edit `content/copy.ts`. No component holds game text.

---

## Testing and quality checks

- **Unit and component tests** (Vitest and Testing Library) sit next to the code they test, as `*.test.ts(x)`.
  - `domain/integrity.test.ts` checks that the content is complete and consistent.
  - `domain/selectors.test.ts` covers the map merge.
  - `app/journey.test.ts` and `app/hash.test.ts` cover the journey rules and links.
  - `app/flow.test.tsx` plays the whole game through the real app.
- **CI** (GitHub Actions) runs typecheck, lint, format check, tests and build on every pull request and every push to `main`. A second job builds the database from scratch with every migration and lints the schema. Nothing merges red.
- **Accessibility:** ESLint includes `jsx-a11y`. Controls are real buttons and checkboxes. The map has a text version and does not rely on colour alone. Reduced motion is respected. Before release, the app was checked with axe in a real browser on every screen (light and dark), played through with the keyboard only, and checked in Chrome and Safari's engine at 360, 768 and 1280 px.
- **Pull requests:** small, one task each, using the template in `.github/`. `CODEOWNERS` asks the owner of each folder to review.

---

## Building and deploying

```bash
npm run build     # creates dist/
npm run preview   # optional: test the built site at http://localhost:4173
```

`dist/` is a plain static website, so any static host can serve it, for example Vercel, Netlify, GitHub Pages or Cloudflare Pages. Use the build command `npm run build` and the output directory `dist`. The game uses only the URL hash, so no server rewrite rules are needed.

The page loads its fonts (Fraunces, Geist and Geist Mono) from Google Fonts. Without internet access it falls back to system fonts.

---

## Troubleshooting

| Problem                                | Fix                                                                                                                          |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `npm install` fails                    | Check that `node --version` shows 24. With nvm, run `nvm use`.                                                               |
| The dev server says the port is in use | Vite tries the next port by itself. Use the address it prints.                                                               |
| A content test fails after an edit     | Read the message: it names the action and what is missing, such as an unknown actor id or a category with no consequence.    |
| A map test fails after an edit         | A node needs a position, or two things overlap. Open `/dev/map-preview.html`, adjust `layouts.ts`, and run `npm test` again. |
| No sound                               | Sound is off by default. Click the speaker in the header. Browsers only play sound after you have clicked on the page.       |
| A shared link opens on an earlier step | The link was missing a choice the later step needs, for example a strategy, so the game opened at that choice.               |

---

## FAQ

**Why is it called "No-Show 2030"?**
2030 was invited, but it did not show up. A plan built around a year meets its target on a slide and misses it on the road, when the chargers, finance and customers the year depends on have not appeared.

**Is this a forecast?**
No. The actions and consequences come from the brief. The roles, event states, beneficiaries and unintended effects were written by the team for teaching. The point is the way of thinking: look at what each consequence depends on, and whether it is already happening.

**Why one strategy at a time?**
So each run has a clear story. "Try another strategy" on the last screen goes straight back to compare.

**Why does the philosophy appear on screen now?**
In version 1 it stayed under the rules on purpose. The new brief asks Screen A to introduce it, so it is shown there, with its source and the cautions above, and Screen D puts it to work through the event states.

**Who does the game leave out?**
The decisions belong to Scania's leadership team. Other actors, such as hauliers, drivers, railway operators and recyclers, appear with roles and relationships, but they do not choose. The game shows how the system could change, not whether those actors would agree.

---

## The earlier 3D game

Version 1, a 3D campaign game about committing trucks to four freight lanes, is tagged **`v1-campaign-game`**. Its code is kept in [`legacy/src-3d/`](legacy/src-3d/), with the earlier 2D version in [`legacy/src-classic/`](legacy/src-classic/). Neither is part of the build. To run version 1, check out the tag:

```bash
git checkout v1-campaign-game
npm install && npm run dev
```

---

## License

No license file has been added yet, so all rights are reserved by the authors by default. To reuse this work outside the project, contact the repository owner first.
