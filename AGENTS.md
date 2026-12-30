# AGENTS.md: Wake Up

A walking simulator in three.js and TypeScript: a world of 16 m chunks built on demand from seeded rules,
one long walk from a bedroom to an exit. [`README.md`](README.md) says what the game is and how to play it.

This file routes. It says how to build and check the code, which rules hold everywhere, and where to read
next. Each directory's own `AGENTS.md` adds what is specific to it. A parent points to a child and never
summarises it, so every fact lives in one place.

## Commands

```sh
pnpm install
pnpm develop                                   # http://localhost:5173
pnpm test:affected                             # the suites the working diff reaches, only its rooms where it can
pnpm test                                      # every Vitest suite; GitHub runs them on every push
pnpm vitest run src/construction/tests -t <id> # one archetype's or oddity's checks, a few seconds
pnpm type-check
pnpm lint:fix                                  # Biome: format, organise imports, lint
pnpm build                                     # type-check, then vite build
pnpm playthrough                               # the game plays itself, photographed into a report
pnpm looks                                     # open a few places in Chrome; fail if one is broken or blank
pnpm ship                                      # once GitHub's tests pass, build and publish origin/main
pnpm surfaces:means                            # bake every texture and write down its mean colour
pnpm curated:map                               # the curated world as a map, and what is left to the rules
pnpm curated:freeze                            # pin all the curated world leaves to the rules
pnpm curated:patch <file>                      # lay a plan patch from architect mode into the curated world
```

There are no git hooks. **The `preflight` skill is the gate before a commit**, and runs only the tests the
change reaches. Every push runs every suite on GitHub (`.github/workflows/test.yml`), and looks at the game on
Windows (`.github/workflows/windows.yml`).

**A push to `main` deploys the game** once GitHub's tests pass on it: the newest commit goes to the live
site, and its release notes to `CHANGELOG.md`. `pnpm ship` does the same from the laptop. Never push to `main`
or ship unless the user asked for it.

## Working beside other sessions

Several sessions change this repository at once, and `main` moves many times a day.

- **One session, one worktree, one branch**, started from a fresh `origin/main`: `git fetch origin`, then
  `git worktree add -b <task> ../liminal-<task> origin/main`. Never edit or commit in a checkout another
  session uses.
- **A worktree needs its own `pnpm install --frozen-lockfile`.** A `node_modules` linked to another checkout's
  breaks that checkout's tools once the worktree is removed.
- **Land small and often**, once the user has asked for it. Bring the newest `origin/main` into the branch
  before each landing, and land each finished piece rather than the whole session at once.
- **Let GitHub test the branch before it reaches `main`**: push the branch first, then the same commit to
  `main`. A change to the docs alone may go straight to `main`.
- **Write the release notes last**, just before landing, since every session edits the top of `CHANGELOG.md`.
- **Keep the local `main` level with `origin/main`.** After each landing, and before reading or running
  anything in the main checkout, run `git -C <main checkout> pull --ff-only origin main`. The main checkout is
  the first line of `git worktree list`. Run `pnpm install --frozen-lockfile` there if the lockfile changed. If
  the pull refuses, tell the user, and never reset, stash or force it.
- **Remove the worktree and its branch once landed**, if nothing in them is uncommitted or missing from `main`.

## Source map

| Path | What it holds | Read |
| --- | --- | --- |
| `src/types/` | Shared types: geometry, world, chunk, zones, lights | |
| `src/shared/` | Pure helpers: seeded random, maths, vectors, rects, door motion, IndexedDB requests, `served.ts`, which names every file under `public/` wherever the game is served from, `desktop.ts`, what the desktop version lends the game, and `WorldClock.ts`, which keeps the world to its time where pictures come slowly | |
| `src/design/` | World rules: layout, journey, zones, oddities, unease, doors, dressing, music tuning | [`src/design/AGENTS.md`](src/design/AGENTS.md) |
| `src/design/archetypes/` | Room recipes, one file per place | [`src/design/archetypes/AGENTS.md`](src/design/archetypes/AGENTS.md) |
| `src/world/` | `WorldLayout` (the plan), saves, the shelf of worlds kept, `ChunkStreamer`, physics, doors at runtime, unease at runtime | [`src/design/AGENTS.md`](src/design/AGENTS.md) |
| `src/construction/` | Chunk building: `ChunkContext`, `MeshBatcher`, shell, elements, props, floor plans | [`src/construction/AGENTS.md`](src/construction/AGENTS.md) |
| `src/materials/` | Material catalog, procedural textures, node materials, water | [`src/materials/AGENTS.md`](src/materials/AGENTS.md) |
| `src/rendering/` | Atmosphere, light field, spots, reflection, weather, post-processing | [`src/rendering/AGENTS.md`](src/rendering/AGENTS.md) |
| `src/audio/` | Procedural ambience, footsteps, doors, dread, the music director | [`src/audio/AGENTS.md`](src/audio/AGENTS.md) |
| `src/player/` | Input by keys and mouse, by thumbs (`touch.ts`) or by a gamepad (`pad.ts`), controller, stamina, wading, climbing out of pools, wet feet, sitting, waking up, the ground shaking underfoot | |
| `src/ui/` | Title, the view out of focus behind it (`Backdrop.ts`, its places in `backdrops/`), the gallery of dreams kept, eyelids, HUD, minimap, prompts, touch controls, the gamepad on the cards and in the world (`PadControls.ts`), the graphics menu (`GraphicsMenu.ts`), architect tools, full screen (`fullScreen.ts`) and installing the game as an app (`install.ts`); the cards' titles (`cardTitle.ts`), the neon sign of the signature (`neon.ts`, `neon.css`), the pointers (`pointers/`), and the typefaces, Spectral for what the cards offer and Ysabeau for small print and the walk. On the cards, asleep is out of focus and awake is plain: what is chosen comes into focus, and the last card is daylight | |
| `index.html`, `src/boot.ts` | The signature, DAFO, shown while the game downloads, and the way from it to the title card | [`infra/AGENTS.md`](infra/AGENTS.md) |
| `src/App.ts`, `src/Game.ts`, `src/main.ts` | One world and its frame loop; the title card, its music and the switch between worlds without a reload; URL parameters | |
| `infra/`, `.github/workflows/` | Hosting, the music store, deploys | [`infra/AGENTS.md`](infra/AGENTS.md) |
| `desktop/` | The game as a program for Windows, Mac and Linux | [`desktop/AGENTS.md`](desktop/AGENTS.md) |
| `scripts/desktop/`, `scripts/stores/` | Try out the desktop version, and check the build against a store's limits | [`desktop/AGENTS.md`](desktop/AGENTS.md) |
| `scripts/music/` | The music import (README → Music) | |
| `scripts/sounds/` | The imports of the player's recorded steps and breathing, of doors, of near thunder, and of the recorded sounds of places | [`src/audio/AGENTS.md`](src/audio/AGENTS.md) |
| `scripts/photos/` | The import of the photographs of real surfaces some textures lay | [`src/materials/AGENTS.md`](src/materials/AGENTS.md) |
| `scripts/curated/` | The curated world's map, freeze and patch | [`src/design/AGENTS.md`](src/design/AGENTS.md) |
| `scripts/scans/` | The import of sculptures scanned in museums into `public/scans/` | [`src/design/AGENTS.md`](src/design/AGENTS.md) |
| `scripts/surfaces/` | Bakes every texture and writes its mean colour into `src/materials/meanColors.ts` | [`src/materials/AGENTS.md`](src/materials/AGENTS.md) |
| `scripts/bedroom/` | Photographs the real bedroom for the exit's doorway, into `public/bedroom/` | [`src/materials/AGENTS.md`](src/materials/AGENTS.md) |
| `scripts/playthrough/` | Follows a dream that walks itself (`world/Autopilot.ts`, `world/Playthrough.ts`), photographs it and writes the report, with what `findings.ts` makes of it | [`README.md`](README.md) § Playthroughs |
| `scripts/looks/` | Opens a few places that use most of what the game draws with, and fails if one does not open, complains or stays blank | |
| `scripts/icons/` | Draws the icons of the game as an app into `public/icons/`, which `public/manifest.webmanifest` names | |
| `scripts/backdrops/` | Photographs the places behind the title card, into `src/ui/backdrops/` | |
| `scripts/thumbnails/` | Photographs every room for the title card's gallery of places, into `thumbnails/`. The build packs them (`thumbnailPacks` in `vite.config.ts`) | |

## Rules that hold everywhere

- **The same seed builds the same world.** Anything that becomes geometry, layout or save state draws only
  from a `SeededRandom` it was handed, such as `context.random` in a room recipe. Each concern draws from a
  stream of its own (oddities, dressing and things left behind hash their own), so adding a draw in one never
  shifts another. `Math.random` is only for passing moments that leave nothing behind, such as an uneasy
  moment in `world/Unease.ts`.
- **Visited places never change.** A built chunk commits its answers to the save, so a rule change reaches
  only unvisited places. Never change what an existing save already holds, or how it is read. There are
  two exceptions: a change to the curated world's plan lays its places again (`src/design/AGENTS.md`), and a world
  shut in behind its own front door begins again (`isShutIn` in `world/worldSave.ts`).
- **Every room stays walkable.** Every opening must reach every other on foot, and the deepest and highest
  floors must be in reach. `src/construction/tests/archetypeChecks.ts` checks this for every archetype and
  oddity. **Nobody may ever be held anywhere**: should a place shut someone in all the same, `world/HeldFast.ts` brings
  them away (`src/design/AGENTS.md` § Nobody is held).
- **Every chunk stays in budget.** `src/construction/tests/budgetChecks.ts` caps triangles and lights per
  chunk.
- **Chunks build at floor 0, in chunk coordinates from 0 to 16 m.** Elevation is applied afterwards.

## Conventions

[`CODING_GUIDELINES.md`](CODING_GUIDELINES.md) is normative for every change: reuse, types, comments,
naming, tests and the voice of everything written here. Read it before writing code.

- **Commit messages** are one line in the imperative, about what a player now meets rather than about the
  code. Examples: "Bead the spa tiles a little more sparsely, so their glints are fewer". "Let the dream turn
  uneasy now and then: steps that follow, lamps that fail…". A body, in the same voice, is optional for a
  bigger change. Use no prefixes and no ticket numbers.
- **Docs move with the code.** A change that adds or alters a place, a rule or a tuning knob updates the
  `AGENTS.md` of that directory in the same commit, and the README when a player-facing control or URL
  parameter changes.
- **Never commit `public/music/`.** The music lives in a private store (`infra/AGENTS.md`).

## Skills

`.claude/skills/` holds the procedures for the common tasks. Each `SKILL.md` is plain Markdown that any agent
can follow:

| Skill | Use it to |
| --- | --- |
| `preflight` | Gate the working diff before a commit |
| `add-archetype` | Add a room recipe to a zone |
| `add-zone` | Add a new kind of place |
| `add-oddity` | Add something strange that slips into rooms |
| `curate-world` | Shape the curated world, the one long walk made by hand |
| `view-in-game` | See a room, oddity or uneasy moment in the running game |
| `deploy` | Publish the game or the music |
