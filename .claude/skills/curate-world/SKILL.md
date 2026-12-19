---
name: curate-world
description: Shape the curated world of Wake Up, the one long walk made by hand, from a description of what should be in it to rooms pinned in its plan, walkable and checked. Use when asked to add, change, move, extend or remove a stretch, act, room, doorway or the exit of the curated world, to lay in a plan patch saved in architect mode, or to show what it holds.
---

Read first, since this skill does not restate them:

- [`src/design/AGENTS.md`](../../../src/design/AGENTS.md) § The curated world: what a plan pins and how
  saves follow it;
- [`src/design/archetypes/AGENTS.md`](../../../src/design/archetypes/AGENTS.md): the rooms there are, and
  § Rooms on more than one level.

The plan is `src/design/curated/`. `index.ts` holds the world's name, seed and exit, and its acts in the
order they are walked. Each act has a file of its own, named by its id.

## 1. See what is there

```sh
pnpm curated:map      # the world north up, then each act's rooms under its name and note
```

Read the acts the request touches. Say back, in a sentence or two, where the change goes in the walk.

## 2. Turn the description into rooms

- **The world is one long walk.** A new act carries on from the last room of the act before it, and the
  exit stands at the end of the last act. Side rooms and dead ends may open off the way, but the way on
  stays one.
- **Choose a zone for each room, then a room recipe** (`archetype`) from that zone's rooms, by what the
  description asks for. Any archetype runs in any zone, but its own zone's materials suit it best. To find
  one, search `src/design/archetypes/` for its `label` or its JSDoc.
- **Pin what the description cares about, and leave the rest to the rules.** A room needs only its `zone`.
  Pin `archetype`, `mood` or `elevation` where the description decides them, and `variant` to try another
  arrangement of the same room.
- **Levels.** Built floors step by whole storeys of 4.5 m. A room below a neighbour climbs to it only if it
  climbs (`climbsIn` in `archetypes/index.ts`), and by no more than four storeys. Where two floors cannot
  meet, their edge is a wall whatever the plan says. Pin `elevation: 0` throughout a stretch that should be
  walked on one floor.
- **Open ground** (field, forest, desert, canyon) lies on the land. Leave its `elevation` to the rules, and
  keep a built room next to it within 6 m of the ground there.
- **Edges.** Pin the kind of each edge along the way on (`door`, `wide`, `open`), keyed by `edgeKey` of the
  room and side (`world/chunkKeys.ts`: `h:x:z` for north and south edges, `v:x:z` for west and east). Leave
  the edges between rooms side by side to the rules. An edge goes in the act of the later of its two rooms.
- **Strangeness.** `deadEnd: true` builds a room as the end of a dead end, stranger than any other and
  always holding two oddities.

## 3. Write it

- A new act is a new file, `src/design/curated/<id>.ts`, in the form the other acts have. Give it a `name`
  and a `note` that says in plain words what the act is meant to be. Then add it to `acts` in `index.ts`,
  in walk order.
- Move `exit` in `index.ts` when the walk grows past it. The exit's room pins only its zone and level.
- **Keep notes in `note`, not in comments.** The freeze writes each act's file again.

### Or reshape it in the game

Where the user reshaped the curated world themselves in architect mode (README → Controls) and saved a plan
patch with P, lay it in instead of writing rooms by hand:

```sh
pnpm curated:patch ~/Downloads/curated-patch.json   # lays the rooms and edges in, then freezes
```

A new room joins the act beside it. Say what the patch added, and bring that act's `note` up to date. If
the command warns that the patch was made on another edition of the plan, check on the map that it puts no
newer room back as it was.

## 4. Check it, then pin it

```sh
pnpm curated:map      # no room marked `!`, and the exit reached on foot
pnpm curated:freeze   # pins all the plan left to the rules
pnpm curated:map      # now "Everything is pinned."
pnpm vitest run src/design/tests/curated.test.ts
```

The test keeps a snapshot of every room as built, so new and changed rooms fail it. Accept them with `-u`
once the map shows what was meant.

If a room reads wrong, change its pins and run the map again. The rules answer the same every time, so to
see another arrangement of a room, pin another `variant`, and to see another room, pin another `archetype`.

## 5. Look at it

Use the `view-in-game` skill with `?world=curated&view=x,z,yaw,pitch`, where `x` and `z` are world metres:
the middle of chunk `(cx, cz)` is `((cx + 0.5) * 16, (cz + 0.5) * 16)`. Look along the way through each new
act. Then run the `preflight` skill.
