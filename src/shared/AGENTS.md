# src/shared: helpers everything may use

Pure functions and small tools that know nothing of rooms, zones or three.js scenes. Anything may import from here, and
nothing here imports from outside but types. **Look here before writing arithmetic**: a line that mixes two points, turns
about a middle or clips a span is almost always one of these already.

| For | Use |
| --- | --- |
| A number between two others, held within bounds, or eased | `lerp`, `clamp`, `smoothstep`, `smoothFraction`, `dampFactor`, `floorMod` (`math.ts`) |
| A span `[from, to]` | `spanOf`, `middleOfSpan` (`math.ts`), `outsideOf` for what gaps leave of it (`geometry.ts`) |
| An angle | `turnTo`, `turnRound` (`math.ts`), `headingTo`, `yawTo`, `yawAlong`, `headingOf`, `turnAt` (`geometry.ts`) |
| Two points on the floor, `[x, z]` | `distanceBetween`, `lerp2`, `midpoint`, `directionTo`, `polar`, `polarOffset`, `unit2`, `quarterTurned`, `onAxis` (`geometry.ts`) |
| Outlines, paths and colliders on the floor | `boundsOf`, `clippedBy`, `clippedTo`, `pointInPolygon`, `pacedAlong`, `simplifyPath`, `colliderWithin` (`geometry.ts`) |
| The corners of a square, or the four ways out of a point | `cornersRound`, `cornersByRow`, `compass` (`geometry.ts`) |
| Two points in space, `[x, y, z]` | `plus`, `minus`, `times`, `dot`, `cross`, `unit`, `lerp3`, `distance3`, `groundDistance`, `onCircle`, `boxCorners` (`vectors.ts`; `groundDistance` in `geometry.ts`) |
| From the floor into space and back | `raised`, `toPlan` (`vectors.ts`) |
| A slack line | `slungAt` (`vectors.ts`), `sagAt` (`math.ts`) |
| A rect | `rectOf`, `rectBetween`, `rectAround`, `expandRect`, `rectCenter`, `rectSpan`, `rectContains`, `rectEncloses`, `depthOutside`, `subtractRects` (`rect.ts`) |
| Anything seeded | `SeededRandom`, `hash`, `hashUnit`, `valueNoise` (`random.ts`). `anyBetween` and `anyWithin` roll `Math.random`, for passing moments alone |
| Records and arrays | `typedEntries`, `typedKeys`, `recordOf`, `leaned` for weights that lean others (`objects.ts`), `joined`, `gridReader` (`arrays.ts`) |

The sides of a chunk are tables beside `Side` in `types/world.ts`: `oppositeSide`, `sideIndex`, `outwardOf`, `inwardOf` and
`turnsFromWall`. What needs a chunk's size is in `construction/edgeFrame.ts`, and what needs a room is in
`design/archetypes/recipes.ts`.

The other files each hold one thing two parts of the game must agree on:

- `doorMath.ts`: how a leaf stands at an angle, for the door that is drawn and the one that is walked into.
- `drives.ts`, `swell.ts`, `windowDesign.ts`, `flameCard.ts`: what is worked out alike on the CPU and in a shader.
- `lightBehavior.ts`: how bright a lamp is now, for its glow and its light together.
- `labyrinth.ts`, `plans.ts`: the way of a labyrinth, and the rooms of a hand-made world.
- `WorldClock.ts`, `heldSlots.ts`, `steps.ts`: time kept where pictures come slowly, a few slots shared out without a jump, and
  work done a step at a time.
- `WorkerPool.ts`, `indexedDb.ts`, `served.ts`, `desktop.ts`: the workers, the browser's database, where files under `public/` are
  served, and what the desktop version lends the game.

## Rules

- **A helper comes here once several places need it**, and the copies go in the same change.
- **Changing what one gives changes the world.** Rooms are built with these, so the last bit of a result matters: `lerp2(a, b, 0.5)`
  and `midpoint(a, b)` need not agree. Write a new helper rather than bend an old one.
- **They take `Readonly` points and give new ones.** Never alter what was handed in.
