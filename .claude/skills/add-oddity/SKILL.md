---
name: add-oddity
description: Add an oddity to Wake Up, something strange that slips into a finished room (a door to nowhere, furniture on the ceiling, a sky indoors), or change how often one appears. Use when asked for something uncanny, surreal or out of place in rooms.
---

An oddity is placed after a room is built and before its shell goes up, only on floor the room left free.
How often and where is in [`src/design/AGENTS.md`](../../../src/design/AGENTS.md) § Dreams and oddities.

## 1. Write it

In `src/design/oddities.ts`, beside the others:

```ts
/** What the player finds, in a sentence. */
const stoppedClocks = (context: ChunkContext, random: SeededRandom): boolean => {
    // Find a place, and return false when there is none. Never force it.
};
```

- **Draw only from `random`**, the oddity's own stream, never from `context.random`. Then an oddity never
  changes the room it visits.
- **Claim floor** with `context.placement.claim` or `claimFreeSpot`, and keep off `context.keptClear`
  and stairwells. The room must stay walkable with the oddity in it.
- **Respect the headroom and the ceiling.** Reuse `headroom`, `ceilingClear` and `lightsUnderEdge` from the
  same file.
- New props go in `src/construction/props/`, and a strange pose is `PropPlacement.pose`.

## 2. Register it

Add it to the `oddities` table with a `weight(context)`. The weight is relative to the others (`strayObject`
is 5, most are 1 to 3), and **0 where it cannot happen**: outdoors, too low, no water. The tests reach it by
its id through `oddityIds`, as does `?oddity=<id>`.

## 3. Check it

```sh
pnpm vitest run src/construction/tests -t "oddity <id>"   # it finds a place in some rooms
pnpm vitest run src/construction/tests                    # and blocks the way in none
```

Then see it with the `view-in-game` skill (`?oddity=<id>`), in a few zones.

## 4. Document it

Add it to the list in `src/design/AGENTS.md` § Dreams and oddities, in the voice of the rest. Then run the
`preflight` skill.
