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
| `?mood=<mood>` | Every chunk in that mood: its rooms, lamps, oddities and music. Uneasy moments come only in `eerie`, `creepy` and `menacing` |
| `?weather=<weather>` | That weather over the open air always, such as `storm`, `fog` or `dustStorm` |
| `?unease=<kind>` | That uneasy moment a few seconds in, and every half minute after |
| `?seed=<anything>` | Another world. Try two or three, since one seed shows one variant. |
| `?world=curated` | The curated world, made by hand (`design/curated.ts`). A change to its plan shows on reload. |
| `?view=x,z,yaw,pitch[,height]` | Pins the camera in world metres and degrees, and skips the title screen |
| `?quality=low` | Check that the room still reads on slow machines |

For example, `http://localhost:5173/?seed=7&archetype=steamHall&view=24,24,45,-10` looks into the chunk
at (1, 1) from its middle.

- **A preview is never saved.** With `?zone=`, `?archetype=` or `?mood=` the world starts from an empty save, so a
  changed recipe shows on reload. Without them, visited places come back as they were saved. To see a rule
  change in an ordinary world, use a seed you have not opened before.
- Without `?view=` the title screen waits for a click, and walking needs pointer lock.

## 3. Look

Open the URL in whichever browser tool this session has, such as Claude in Chrome or the built-in browser,
and take screenshots. If there is none, give the user the URL to open.

Check the openings on every side, the light (do lamps light their own room, is anywhere black that
shouldn't be), what stands against the walls, and the edges where it meets its neighbours. Press M for the
map to see which chunk you are in. Report what you saw, with the URLs, so the user can open the same views.

Stop the dev server when you are done, if you started it.
