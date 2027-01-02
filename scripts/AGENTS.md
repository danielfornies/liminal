# scripts: tools run by hand and on GitHub

Each folder holds one tool, and the top of its main file says how to run it and what it needs. Those with a name in
`package.json` are in the root [`AGENTS.md`](../AGENTS.md) § Commands.

| Path | What it does |
| --- | --- |
| `browser.ts` | Drives headless Google Chrome, for every script that photographs the running game, and reads the options they share |
| `gameModules.ts` | Loads the game's own modules through Vite, for a script that needs its tables |
| `tests/` | Runs only the suites a change reaches (`affected.ts`), deals the suites out over GitHub's machines (`evenShards.ts`, `dealt.ts`), and gives the tests their scans (`loadScans.ts`) |
| `playthrough/` | Follows a dream that walks itself (`world/Autopilot.ts`, `world/Playthrough.ts`), photographs it and writes the report, with what `findings.ts` makes of it ([`README.md`](../README.md) § Playthroughs) |
| `looks/` | Opens a few places that use most of what the game draws with, and fails if one does not open, complains or stays blank |
| `curated/` | The curated world's map, freeze and patch ([`src/design/AGENTS.md`](../src/design/AGENTS.md) § The curated world) |
| `surfaces/` | Bakes every texture and writes its mean colour into `src/materials/meanColors.ts` |
| `likenesses/` | Imports the shapes of small things scanned with their photographs ([`src/construction/props/AGENTS.md`](../src/construction/props/AGENTS.md) § Likenesses) |
| `photos/` | Imports the photographs of real surfaces some textures lay ([`src/materials/AGENTS.md`](../src/materials/AGENTS.md) § Photographs) |
| `scans/` | Imports sculptures scanned in museums into `public/scans/` ([`src/design/AGENTS.md`](../src/design/AGENTS.md) § Scanned sculptures) |
| `music/` | Imports the music ([`README.md`](../README.md) § Music) |
| `sounds/` | Imports the player's recorded steps and breathing, doors, near thunder, and the recorded sounds of places ([`src/audio/AGENTS.md`](../src/audio/AGENTS.md)) |
| `thumbnails/` | Photographs every room for the title card's gallery of places, into `thumbnails/`. The build packs them (`thumbnailPacks` in `vite.config.ts`) |
| `backdrops/` | Photographs the places behind the title card, into `src/ui/backdrops/` |
| `bedroom/` | Photographs the real bedroom for the exit's doorway, into `public/bedroom/` |
| `icons/` | Draws the icons of the game as an app and in a tab into `public/icons/`, which `public/manifest.webmanifest` names |
| `licences/` | Lists what others made for the game and the licence of each, in `public/THIRD_PARTY_LICENSES.md`, and asks their sources whether they are free to use (`sources.ts`) |
| `desktop/`, `stores/` | Try out the desktop version, and check the build against a store's limits ([`desktop/AGENTS.md`](../desktop/AGENTS.md)) |

## Rules

- **Node runs these as they are**, stripping their types. So a relative import names its file with `.ts`, and nothing may need
  compiling, such as an `enum`. `pnpm type-check` covers only what `src/` imports of them.
- **Whatever imports the game's modules goes through Vite** (`gameModules.ts`), since those name each other without `.ts`.
- **An import is run again safely**: what it downloaded is in a cache, and it only makes what is missing or named.
- **What is imported is credited** in the `CREDITS.md` beside it, and then listed with `pnpm licences`. The tests fail while the
  list is out of date, or while a file is credited to nobody.
