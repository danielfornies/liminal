# Coding Guidelines

Normative for every change in this repository. The commands and the rules of the world are in
[`AGENTS.md`](AGENTS.md), and each directory's own `AGENTS.md` adds what is specific to it. Check a
finished change with the `preflight` skill.

`biome.json` already decides what a linter can decide, and `pnpm lint:fix` applies it. That covers
formatting, import order, unused imports, `any`, function length and type aliases over interfaces. Nothing
below restates those. Everything here is a judgement Biome and `tsc` cannot make for you.

## 1. Reuse before adding

- **Search before writing.** `git grep` the concept first. Room layout helpers live in
  `src/design/archetypes/recipes.ts` and `planRecipes.ts`, and building pieces in
  `src/construction/elements/`. Props are grouped by place in `src/construction/props/`, and pure maths and
  rects in `src/shared/`.
- **One concept, one definition.** A second type with the same shape, a second constant with the same value
  or a second helper with the same job is a bug. Extend or parameterise the existing one instead.
- **Extend, don't fork.** A variant of an existing prop or room is an option on the existing function, never
  a copy with two lines changed.
- **Data duplicates too.** Material keys, zone ids, door styles and odds tables each have one home. Add a
  named entry there rather than a second literal.
- **Where a new helper belongs.** If several places use it, it goes in `src/shared/`. If several rooms use
  it, it goes in `archetypes/recipes.ts` or a `construction/elements/` file. If one file uses it, it stays
  local and unexported.
- **Delete what you replaced** in the same change, with the imports that reached it. An unused import or
  local is an error, and `pnpm lint:fix` does not remove it for you.

## 2. Types: make illegal states unrepresentable

- **Use discriminated unions, not co-optional properties.** Properties that cannot coexist, or must appear
  together, belong in a union behind a literal discriminant, as `Collider` does with `shape`.
- **`?` means "absent is a valid state"**, not "required in some other mode". If a field is mandatory in
  one mode, model the modes.
- **Derive, never restate.** `keyof`, indexed access, `Pick`, `Omit` and `typeof` keep one source of truth.
  `ZoneId` comes from `zoneIds`, `MaterialKey` from the catalog and `ArchetypeId` from the registry. A
  hand-written list of the same ids drifts silently.
- **Use literal unions, not `string` or `number`**, whenever the value set is known. Use an `as const` array
  or object when the values are needed at runtime too.
- **Use `satisfies` on registries and tables** (`satisfies Record<ZoneId, …>`). Then adding a zone, oddity
  or material makes `tsc` list every table that needs an entry.
- **Don't cast where a narrowing check would do.** `as` discards the case the compiler found, so add the
  type guard or fix the type instead. `as const` is not a cast in this sense.
- **Return precisely.** Return what the function produces, not a union covering every caller.
- **Shared types go in `src/types/`**, one file per grouping. Internal types stay in the file that uses them.

## 3. Comments and docs

- **Comment only what the code cannot state**: a unit, an invariant, an ordering constraint, a workaround
  and its cause.
- **Never narrate the next line.** A comment restating the statement below it doubles what a reader has to
  keep correct.
- **Explain a concept once, where it belongs**: at the type, the module or the directory's `AGENTS.md`. Point
  at that from everywhere else.
- **Document the end state, not the change.** Don't write "was renamed", "no longer" or "used to". The diff
  carries history.
- **A JSDoc says what a thing is in the world**, in a sentence or two, as the existing ones do: "A cooling
  room down part of the chunk, a cold plunge pool in it and benches along its walls". Add `@param` only
  where the name does not already carry it.
- **Keep prose short.** Use at most three lines per paragraph and two paragraphs per block, and switch to a
  list beyond that.

## 4. Structure and imports

- **A registry `index.ts` is the directory's public surface.** `archetypes/index.ts`, `zones/index.ts` and
  `materialCatalog.ts` spread each file's records into one table. A new record is exported from its file and
  spread there. Nothing else goes through the registry.
- **No re-exports** outside those registries. Import a symbol from the file that defines it.
- **Export nothing that need not be public.**

## 5. Naming

- **Never abbreviate.** Write `context`, not `ctx`. The same goes for `index` not `idx`, `parameters` not
  `params`, `previous` not `prev`, `position` not `pos`, `direction` not `dir` and `error` not `err`.
- **Two exceptions: loop counters, and `config`.** The world's knobs are already `worldConfig`,
  `oddityConfig`, `doorConfig` and so on.
- **Use the words of the world**, as this table lists them:

| Concept | Name | Not |
| --- | --- | --- |
| A 16 m square of the world | chunk | tile, cell |
| What separates two chunks: `wall`, `door`, `wide`, `open` | edge | border, link |
| A kind of place: spa, office, forest | zone | biome, theme in code |
| A room recipe within a zone | archetype | template, room type |
| Zones a journey walks through together | family | region, group |
| A side of a chunk: `n` faces −z, `s` +z, `w` −x, `e` +x | side | direction |
| Rotation about the vertical | `turns`, in quarter turns | rotation, angle |
| Something strange slipped into a room | oddity | anomaly, glitch |

- **Units.** Distances are metres, durations seconds and angles radians. A name carries its unit only where
  the value could be read otherwise: `densityPerMeter`, `settleSeconds`, `repeatMeters`.
- **Spelling.** Prose and comments are in British English: colour, metres, centre, grey. Identifiers keep
  the spelling three.js and the existing code already use for that concept, such as `color`.

## 6. Syntax Biome leaves to you

- **Use arrow functions, not `function` declarations.** A one-expression arrow omits the braces and the
  `return`.
- **Put a blank line after a single-line `if`** with no `else`, such as a guard or an early `continue`,
  when more code follows.

## 7. Domain rules

- **Randomness is seeded.** Room recipes draw only from `context.random`, and anything else that leaves
  something in the world hashes a stream of its own from the seed. See `AGENTS.md` § Rules that hold
  everywhere.
- **Coordinates are `[x, z]` on the floor plane** (`Vec2`), `[x, y, z]` with y up (`Vec3`). Room recipes work
  in chunk coordinates from 0 to `context.size`, on a floor at 0.
- **Claim floor before placing on it.** A prop goes where `context.placement.claim(rect)` succeeded. Stairs
  and kept-clear ways are respected with `context.clearOfStairs` and `context.isClear`.
- **Materials are named by `MaterialKey`**, never by a three.js material.

## 8. Tests

- **Tests go in a `tests/` subdirectory beside the source they cover**:
  `src/<area>/tests/<Name>.test.ts`, never a sibling `<Name>.test.ts`.
- **A new archetype or oddity is tested by the suites that iterate over all of them**
  (`construction/tests/archetypeChecks.ts`, `budgetChecks.ts`). Make it pass those, don't skip it.
- **Assert, don't log.** A test whose body prints instead of expecting something is not a test.

## 9. Writing

Everything written here for someone else to read shares one voice, whether a person or an agent writes it.
That covers `AGENTS.md` files, skills, comments, commit messages and the summary at the end of a task.

- **Write whole sentences, one idea each**, in the present tense and active voice.
- **Describe what a player meets**, in plain words, before the mechanism: "a door that shuts behind you",
  then `doorShut` in `design/unease.ts`.
- **Bold only what the reader must not miss.**
- **Keep it short.** No filler: "simply", "note that", "as you can see", emoji.

Apply the voice to what you write or rewrite. A file you only pass through is not a reason for a voice pass.
