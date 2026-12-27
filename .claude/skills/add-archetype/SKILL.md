---
name: add-archetype
description: Add a room recipe (an archetype) to a zone of Wake Up, or change one, from the idea of the room to a recipe that builds, stays walkable and within budget, and is documented. Use when asked for a new room, hall, space or variant in any place, a room that climbs or descends, or a burrow.
---

Read first, since this skill does not restate them:

- [`src/design/archetypes/AGENTS.md`](../../../src/design/archetypes/AGENTS.md): the contract, the fields,
  and the rooms that already exist;
- [`src/construction/AGENTS.md`](../../../src/construction/AGENTS.md): the building pieces and the budget.

## 1. Find its nearest relative

Read the zone's archetype file, and one room that already does something like the new one. A room with
corridors and doors off them starts from a floor plan (`sauna.ts` `steamHall`, `office.ts`). A room on open
ground full of things starts from `layTrails` (`forest.ts`, `fair.ts`). A tall room with balconies starts
from `construction/elements/galleries.ts`. Reuse its helpers rather than writing new ones.

## 2. Write the recipe

In the zone's file (`src/design/archetypes/<zone>.ts`):

```ts
/** What the player finds there, in a sentence or two, in the voice of the other JSDoc. */
const coldStore: Archetype = {
    zone: 'service',
    label: 'Cold store',
    weight: 1,
    build: (context) => {
        const { random, size } = context;
        // Claim floor before using it, draw only from `random`, build on a floor at 0.
    },
};

export const serviceArchetypes = { …, coldStore } satisfies Record<string, Archetype>;
```

- `weight` is relative to the zone's other rooms, so read theirs before choosing. The last room of a dead end
  favours a zone's rarer rooms, so a low weight still gets found. In the desert any weight over 0 only puts the room among
  its landmarks, which are dealt out evenly (`design/desertland.ts`).
- If the room suits a mood its zone's wings can have, list it in that mood's `suits` in `design/moods.ts`. If
  it carries a mood of its own whatever the wing's, as a crawl is creepy, put it in `rooms` there.
- Set `takesStairs: false` if there is no wall to spare for a stair tower. Set `holdsOddities: false` if its
  ways or pools leave no floor for anything strange, so no dead end ends in it. Set `connector` or
  `descender` only if the room itself climbs or falls to its neighbour, and then it must reach every raised or
  sunk opening on foot.
- If the room raises its ceiling, put its height in `raisedRooms` in `design/standingHeights.ts`.
- Props come from `src/construction/props/<place>Props.ts`. A new prop goes there, drawn inside
  `context.withFrame(placement, …)`, with a collider if a body should not walk through it. A new material
  follows `src/materials/AGENTS.md` § Adding a material.
- Light it with the zone's fixtures (`construction/elements/lighting.ts`, `recipes.ts` `ceilingLightGrid`),
  and with spots or shafts where light falls in shapes.

A new zone file's `…Archetypes` object is spread into `archetypes` in `index.ts`. An existing file needs
nothing more there.

## 3. Check it

```sh
pnpm vitest run src/construction/tests -t <archetypeId>   # walkable, in budget, every oddity fits
pnpm type-check
```

Then see it with the `view-in-game` skill (`?archetype=<archetypeId>`), from more than one seed. Look at its
openings on every side and at the light. A room that is walkable in the test but reads wrong in the game is
not done.

Last, photograph it for the title card's gallery of places. With `pnpm develop` running, run
`node scripts/thumbnails/capture.ts --missing`, and commit the new `public/thumbnails/<archetypeId>.webp`.
Retake a changed room with `--rooms <archetypeId>`.

## 4. Document it

Add it to the place's entry in `src/design/archetypes/AGENTS.md`, in the voice of the rest. If it climbs,
descends or is a burrow, add it to that section's list as well. Then run the `preflight` skill.
