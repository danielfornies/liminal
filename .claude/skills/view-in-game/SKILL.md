---
name: view-in-game
description: See a room, zone, oddity or uneasy moment of Wake Up in the running game, from a fixed camera or on foot, to check a change looks right. Use after building or changing an archetype, zone, material, light or oddity, or when asked to look at, screenshot or show something in the game.
---

The tests prove a room is walkable and in budget. Only looking at it shows whether it reads as the place it
should be. Look before calling a visual change done.

## 1. Start the game

```sh
pnpm develop          # run in the background; ready when it prints its Local: address, http://localhost:5173
```

Reuse a dev server that is already running rather than starting a second.

## 2. Build the URL

Combine the parameters (README → URL parameters):

| Parameter | Use |
| --- | --- |
| `?archetype=<id>` | Every chunk is that room. The id is its key in `archetypes`, such as `steamHall`. |
| `?zone=<id>` | Every chunk is that zone, with its rooms in their usual odds |
| `?oddity=<id>` | That oddity in every chunk where it fits |
| `?stars=<1 to 5>` | Every hotel done out as one of so many stars |
| `?turned=away\|towards` | Every hall of statues turned from the way in, or towards it |
| `?mood=<mood>` | Every chunk in that mood: its rooms, lamps, oddities and music. Uneasy moments come only in `eerie`, `creepy` and `menacing` |
| `?weather=<weather>` | That weather over the open air always, such as `storm`, `fog` or `dustStorm` |
| `?unease=<kind>` | That uneasy moment a few seconds in, and every half minute after |
| `?seed=<anything>` | Another world. Try two or three, since one seed shows one variant. |
| `?world=curated` | The curated world, made by hand (`design/curated/`). A change to its plan shows on reload. |
| `?dream=<zone>,<zone>,<zone>` | A world of that zone alone, laid as players meet it, with its own levels, climbs and edges |
| `?view=x,z,yaw,pitch[,height]` | Pins the camera in world metres and degrees, and skips the title screen. Yaw 0 looks towards −z, 90 towards −x and 180 towards +z. `height` raises the floor the camera stands on, not the eye. |
| `?quality=low` | Check that the room still reads on slow machines |

For example, `http://localhost:5173/?seed=7&archetype=steamHall&view=24,24,45,-10` looks into the chunk
at (1, 1) from its middle.

- **A preview is never saved.** With `?zone=`, `?archetype=`, `?mood=`, `?stars=` or `?turned=` the world starts from an empty save, so a
  changed recipe shows on reload. Without them, visited places come back as they were saved. To see a rule
  change in an ordinary world, use a seed you have not opened before.
- **A preview keeps the levels of the world beneath it.** `?zone=` and `?archetype=` change what each chunk is,
  but its floor height still comes from the district the rules would have laid there. To judge a zone's
  levels, climbs and edges, walk a custom dream of it alone (`?dream=street,street,street`), which is saved.
- `?view=` cameras often land inside cave rock. Find where the lamps stand first, by building the chunk in a
  throwaway test, then aim from there.
- Without `?view=` the title screen waits for a click, and walking needs pointer lock.

## 3. Look

Open the URL in whichever browser tool this session has, such as Claude in Chrome or the built-in browser,
and take screenshots. If there is none, drive headless Google Chrome yourself:

- Launch it with `--headless=new --use-angle=metal`, so it draws on the real GPU. Software rendering
  (`swiftshader`) never gets past "Generating surfaces…".
- Drive it with Playwright (`npx playwright`), or over its debugging port with Node's own `fetch` and
  `WebSocket`. Chrome's own `--screenshot` fires before the world is ready.
- The game is ready once `.title-screen:not(.end-screen).hidden` is in the page. That takes 20 to 60 seconds,
  and minutes on a loaded machine, so give the wait a timeout of five minutes.
- Open a fresh tab for each room and close it after. One tab reused room after room grows until textures
  fail to allocate.
- `scripts/thumbnails/capture.ts` does all of this for many rooms at once, trying each edge of the chunk
  until a view shows shapes.

If you cannot do either, give the user the URL to open.

Check the openings on every side, the light (do lamps light their own room, is anywhere black that
shouldn't be), what stands against the walls, and the edges where it meets its neighbours. Press M for the
map to see which chunk you are in. Report what you saw, with the URLs, so the user can open the same views.

Stop the dev server when you are done, if you started it.
