---
name: add-zone
description: Add a new kind of place (a zone) to Wake Up, with its look, sound, materials, rooms, doors, moods, music and place in the journey, or move a zone between families. Use when asked for a new place, theme, environment or district, such as "add a library" or "add a frozen lake".
---

A zone is a kind of place: its height, enclosure, materials, form, edge odds, footsteps, soundscape and
atmosphere. Most of what makes it a place is in its rooms, so a zone is not done until it has rooms worth
walking through. Read [`src/design/AGENTS.md`](../../../src/design/AGENTS.md) first.

## 1. Decide where it belongs

- **Its family** (`regionConfig.families` in `src/design/worldConfig.ts`). Two zones are kin, and meet
  through doors and wide openings, only if some family names both. A zone named by no family is never laid
  on the journey.
- **Indoor or outdoor.** Inside and outside never meet without a wall. Unrelated indoor zones meet through a
  band of `service`.
- **Its nearest relative.** Pick the existing zone most like it, and copy from that zone in every step below.

## 2. Register it

1. Add its id to `zoneIds` in `src/types/world.ts`.
2. Define it in the family's file in `src/design/zones/`, `as const satisfies Record<string, ZoneDefinition>`.
   A new file is spread into `zones` in `zones/index.ts`.
3. Run `pnpm type-check`. Every table that needs an entry fails by name. Today that is the door odds and
   style (`doors.ts`), the music it calls for (`zoneMusic` in `music.ts`), the odds of each mood
   (`moodConfig.zones` in `moods.ts`), the level profile (`elevation.ts`), the statues (`statueLooks.ts`),
   the oddities' home (`oddities.ts`), the things left behind (`leftBehind.ts`) and the unease `pressure`
   (`unease.ts`). Fill each from the nearest relative, then adjust.
4. The optional tables are not caught by `tsc`, so walk them by hand: the room dressing and fans
   (`dressing.ts`), the stair and balcony look (`archetypes/levels.ts`), and the presets that should include
   it (`presets.ts`). An open-air zone also needs its odds of each weather (`weatherConfig.zones` in
   `weather.ts`, which a test checks), and a `rain` particle density and `rain` bed for any rain it can have.

## 3. Place it in the world

- Add it to its family's `zones` (as a district) or `pockets` (as a place that slips in), with a weight.
- A district also needs a length and its neighbours in `src/design/placeOrder.ts`, or a Drift never comes through it. What a Drift
  comes through changes with it, so that goes by a new edition (`journeyEditions`).
- Where it meets a particular neighbour by design, add an `edgeOverrides` entry in `worldConfig.ts`, keyed
  by the two ids sorted and joined by `|`.

## 4. Give it materials and rooms

- Materials for its shell and props, following `src/materials/AGENTS.md` § Adding a material.
- At least two archetypes with `weight > 0`, following the `add-archetype` skill. If its level profile lets
  it change storeys, check its rooms climb: indoor rooms do in place unless they set `takesStairs: false`.
- If its doors are a new kind, add the style to `doors.ts` and its sounds to `audio/doorSounds.ts`.
- If its music needs hints from track titles, add them in `design/music.ts`.

## 5. Check it

```sh
pnpm type-check
pnpm test          # the walkability and budget suites build every archetype; others check transitions and journeys
```

See it with the `view-in-game` skill: `?zone=<id>` for the zone alone, and a few seeds with a preset that
includes its family, to see it meet its neighbours.

## 6. Document it

- Add the place to `src/design/archetypes/AGENTS.md` and its doors to `src/design/AGENTS.md` § Doors.
- Add its name to the list of places in the opening paragraph of `README.md`.

Then run the `preflight` skill.
