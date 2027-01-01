# desktop: the game as a program

The same build as the site's, `dist/`, shown by Electron in a window of its own, for Windows, Mac and Linux. It needs no
connection. Electron carries the browser engine Chrome does, so a place draws here as fast as in Chrome.

| File | What it does |
| --- | --- |
| `src/main.ts` | The window: full screen or not, the menu, what may be opened from it, and quitting |
| `src/gameFiles.ts` | Answers the page's requests from the built game, music in parts |
| `src/DreamFiles.ts` | The player's dreams, a file for each |
| `src/preload.ts` | What the page is lent: `Desktop` in `../src/types/desktop.ts`, which the game reads from `../src/shared/desktop.ts` |
| `electron-builder.yml` | What is packed, and for whom |
| `../scripts/desktop/tryOut.ts` | Plays the packaged program as a player does, and fails if anything is amiss |
| `../scripts/stores/itch.ts` | Checks the build against itch.io's limits |
| `../.github/workflows/stores.yml` | Makes and tries out all of it on GitHub's machines, with the music |

```sh
pnpm build                       # in the main folder first: the game itself
cd desktop && pnpm install       # a project of its own, with a lockfile of its own
pnpm start                       # open the built game in a window
pnpm package                     # pack it for this computer's system, into release/
```

The packages for all three systems come from GitHub: run *Stores* from the Actions tab and download them from the run's
page, where they stay for a week. The same run photographs the places a store's page shows, 1920 by 1080, for thirty
days (`storeRooms` in `../scripts/thumbnails/capture.ts`).

## Rules

- **Never change `origin` or `homeFolder`** in `src/main.ts`, not even with the game's name. What a player has, their
  settings and their dreams, is found by them.
- **The game's code never asks which system it runs on.** It asks `desktop` for what it needs, and does without in a
  browser. Add to `Desktop` rather than reaching for Electron.
- **The window shows the game and nothing else.** The page has no Node, and a link to elsewhere opens in the player's
  browser.
- **A dream is a file** (`dreams/*.dream` in the folder below), written as the player pauses or closes the game. The
  world being walked is also in `localStorage`, as in a browser. Of the two, the one walked longest is taken up
  (`travels` in `../src/world/shelfDatabase.ts`), so a store may copy the files from one computer to another.

| System | The player's folder |
| --- | --- |
| Windows | `%APPDATA%\wake-up` |
| Mac | `~/Library/Application Support/wake-up` |
| Linux | `~/.config/wake-up` |

For Steam Cloud, name `dreams/*.dream` in that folder and nothing beside it: the rest belongs to the one computer.

## Game Mode on a Mac

A Mac with Apple's own chip puts a game before everything else it runs, in full screen alone, where the program names itself
a game (`category`) and says it takes Game Mode (`extendInfo`), both in `electron-builder.yml`. The Mac decides: a
controller in the menu bar shows that it has.

## What signing would change

The packages are not signed by anyone Windows or Apple knows. A player who downloads one from a web page is warned of
it, and on a Mac must allow it in the system's settings. Steam's own program opens a game without that warning on
Windows. A Mac wants an Apple Developer account all the same: set `identity`, `hardenedRuntime` and `notarize` in
`electron-builder.yml` once there is one.
