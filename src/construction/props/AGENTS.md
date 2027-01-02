# src/construction/props: furniture and objects

One file for each kind of place, such as `officeProps.ts` or `farmProps.ts`, and one for a thing that is a subject of its own,
such as `car.ts` or `airliner.ts`. The statue of the dreamer has a folder (`dreamer/`), and so has the
jet airliner (`jetliner/`). The rules every prop keeps are in
[`../AGENTS.md`](../AGENTS.md) § Rules for building.

- **Look for the thing before drawing it.** `git grep -n "export const add"` here lists every prop there is. One that several
  places use stays in the file it is in, and the others import it.
- **A prop is `addSomething(context, placement, …)`**, drawn round its own middle on a floor at 0 and facing +z, inside
  `context.withFrame(placement, …)`. The recipe claims its floor; the prop adds its colliders and its light.
- **Something large, smooth or moulded is laid on a `Skin`** (`../Skin.ts`), made once for each way it can look and drawn with `drawIn`. Broken
  panes and the glass on the floor under them are in `shatteredGlass.ts`, and what else a neglected room loses, such as its ceiling, its
  tiles and its wallpaper, in `ruin.ts`.
- **An aeroplane starts from `aircraft.ts`**, which swells a body through its sections, cuts wings and turns engines, and has its seats from
  `cabinSeat.ts`. `airliner.ts` is the small one and `jetliner/` the large.
- **What only shows from near goes in `context.withDetail`**, so that a low quality setting leaves it out.

## Likenesses

A few of the small things on tops are scanned whole, with their photographs still wrapped round them: an apple, a lemon, a lime, a
pomegranate, three vases, a turned bowl, a bath duck and a flask (`materials/textures/likenesses.ts`), all CC0 models from Poly Haven.

- `drawLikeness` draws one at its own size, finely near by and coarsely from far off, as `MeshBatcher.carved` has it. Their shapes
  are a few kilobytes each and go with the code (`likenessShapes.ts`), so no room waits for them.
- **One stands in for a plainer thing through `inPlaceOf`**, which still asks that what it would have drawn. So the numbers drawn
  after it and what it weighs in the room stay the same, and nothing moves in a room somebody has seen.
- To add one, give it a row in `likenesses.ts` and a material in `catalog/likenessMaterials.ts`, then run
  `node scripts/likenesses/import.ts`, `node scripts/photos/import.ts` and `pnpm surfaces:means`. Its model must be one piece, in
  one material whose picture never repeats.
- **Fruit in a bowl is heaped** (`heapedFruit`): a ring of it, each against the next, and one on top. Each is tipped and turned its
  own way, so no two look alike.

## Seen from a hand's breadth away

Somebody may crouch before a table and look. What stands on tops is drawn inside `MeshBatcher.closely`, which gives every round thing
sides enough that none shows, less than a millimetre off a true circle. `addSmallThing` does so for all of them, and a dining table
for its plates, glasses and bowl. It weighs in its room what it would without, so nothing moves. Use it for what is small and few:
a thing has at most 2,200 triangles near by, and a bowl heaped with fruit 3,500 (`tests/smallThings.test.ts`).

## The club's lights and crowds

The clubs' light moves by stepping, with no animated geometry (`clubProps.ts`). The behaviours in
`types/lights.ts` do the work, and a slot per distinct step keeps a chunk to a few dozen draws:

- **A chase or a sweep.** Fixtures or beams blink with phases a step apart, so a row of strobes chases down
  a corridor (`addStrobe`, `clubBlink`) and a fan of lasers seems to sweep (`addLaserFan`, `LaserFan`). A
  laser is a four-sided prism of a `volume` material, flaring as it goes and stopped where it meets a wall,
  the floor or the ceiling, with a glowing spot where it lands and a glaring lens at its source. Each fan
  hangs a light of its colour near where its beams land, so walls, floor and dancers take its colour.
  Fans share two periods and six steps, so beams of one colour batch together.
- **A wander through colours.** Floor tiles, LED cells, moving heads and their pools of light step through
  `clubColors`, each a few colours along from its neighbour (`clubCycle`, `addDiscoFloor`, `addLedWall`,
  `addMovingHead`). A lit floor is at most twelve slots, whatever its size.
- **Smoke.** `addSmokeBank` lays soft slabs of glowing air at a few heights, seen from below and above.
  In the warehouse, the main room and the laser hall, `addPartySmoke` rolls low billows of a smoke machine
  over the floor, lit through the club's colours as they change.
- **Stages** (`clubStageProps.ts`): podiums, hung cages and pens of chain-link, mirrored ceilings and columns,
  rings and fins of light, and an island club's daybeds. A lamp whose light nothing shows is left out: many
  overlapping lamps cost more of a frame than the props they stand by.
- **Glare.** Some rigs are there to dazzle: blinders that flash four lamps in the eyes (`addBlinder`), a
  mirror ball bursting into beams (`addMirrorBall`'s `burst`), jets of CO2 lit from inside as they fire
  (`addCo2Jet`), ceilings of LED dots rolling with colour (`addLedDots`) and chevrons of light bars chasing
  down a ceiling (`addLightBars`).

Dancing crowds are statues in four poses (`dancingUp`, `dancingSway`, `dancingTwist` and `dancingHands` in
`figures.ts`), cast in black lacquer and meshed coarsely (`addFigure`'s `crowd`: `loose` about 2,400
triangles a figure, `packed` fewer), so a crowd fits the budget. A hall scatters them with `dancersIn`, and the
mirror maze stands a symmetric dancer either side of a slab as its reflection.

Others do not dance: they watch whoever comes (`addWatcher`), arms crossed, whispering behind a hand, pointing,
filming on a lit phone or drinking (`watchingPoses`). In a room packed wall to wall, only the front row is
drawn `packed`. Those behind it are `behind`, meshed coarser still, and neither has fingers.

Dancers who have run together are one sculpture each (`fusedBodies.ts`): figures' bodies set down
turned and moved (`placed` in `sculpt/sdf.ts`) and melted into one. Each form comes in three shapes, cached
by name, and a whole `throng` of eight costs about what four dancers standing apart do.

## The statue of the dreamer

One statue is always the same person: someone of no clear age or gender, a little taller than the player, hooded and
barefoot in a coat a size too big (`props/dreamer/`). It is slate cut into hard planes and come apart along clean cuts,
its pieces slid out of line, as if seen at several moments at once. **Only its hands and feet are lifelike.** Only the
house draws it, in the garden of its estranged ending (`design/AGENTS.md` § The exit and the house), and
none of its poses are among those the world's own statues pick from (`figures.ts`).

- **Poses** (`dreamer/poses.ts`) place the hips, the neck, each wrist and each ankle, and say which way elbows and
  knees point. `dreamerBody` works out the joints. A new pose is a new entry in `dreamerPoses` and `poses`.
- **Which way to turn it.** It faces +z. `pointing` points to its own right, towards -x, so turn the whole
  statue to aim it. `lookingBack` and `facingWall` are meant to be met from behind, and `facingWall` lays its
  hands on a wall about 0.36 m in front of its origin. `sitting` and `grieving` need a seat about 0.45 m high.
  `fleeing`, `stumbling` and `reaching` are the only poses caught in flight, for the dark that takes it.
  `atDoorRight` and `atDoorLeft`, one the other mirrored, have a hand on a handle beside them, where `doorHandAt` in
  `world/doorPlaces.ts` says.
- **Stones** (`dreamer/stone.ts`) are convex blocks. `stoneOf` takes the points round one and runs its small planes together
  into great ones, and `meshStones` bevels every edge. Set the points in the frame of the trunk or the head
  (`dreamer/frames.ts`), so that they follow any pose. Fewer, larger planes look cut; many small ones look like a poor mesh.
- **Hands** (`dreamer/hand.ts`) take a gesture, the way the fingers run and the way the palm faces. They are a little
  bigger than life, so a gesture reads across a dim room. Feet are in `dreamer/foot.ts`. Both are solids, meshed finely.
- **The head** (`dreamer/head.ts`) is a hood round a blank face of two great planes, one looking ahead and one away. **Never
  carve eyes, a nose or a mouth into it.** In the dark alone, two points of light show where eyes would be
  (`dreamerEyes`, lit by `rendering/StatueEyes.ts`), level with the floor and just clear of the foremost piece of the
  face, so that the gaze stays whole while the head does not. What it feels shows in the tilt of its head, its
  shoulders and its hands, so a pose has to say it all.
- **The coat** (`dreamer/coat.ts`) hangs open to the knee in great folds, pushed out by a leg that strides, and lies along each
  thigh when it sits or crouches. Its studs, half belt, pocket flaps and cuff straps are what it is known by.
- **The same coat, empty** (`dreamer/hangingCoat.ts`), hangs in dark cloth from the stand by the front door of the
  house (`addCoatStand` with `left: 'dreamerCoat'`), and nowhere else, unless the statue stands outside in it.
  Its folds are set down on their own, so **a detail added to the coat is added to both**.
- **Under the coat** (`dreamer/clothes.ts`) are a hooded sweatshirt and straight trousers, turned up over the ankles. Nothing on
  them carries a mark or a word.

**Where it is broken says how it was met.** `DreamerState` (`dreamer/slips.ts`) holds what has become of it, any of it together,
in any pose:

- **`wear`, from 0 to 1: run from, its body comes apart**, in three steps, each told from the last across a dim room:
  - first its head and chest slide further, and a slab below the waist is drawn out sideways, like a drawer;
  - then a second slab comes out at the shoulders, and a forearm that hangs at rest leaves its elbow;
  - at the last the cut across its chest stands wide open, and a slab through its shins is drawn out the other way.
- **`split`, 1 or 2: stared at, its head opens.** The crown lifts off its brow, then a slice of its cheek slides out.
- **`gone`, 1 or 2: passed by, its waist is missing**, and what is above it hangs over the gap.
- **`mended`: met kindly, it is drawn together**, its cuts still showing.
- **`piece`: only a piece of it** (`dreamer/pieces.ts`), a quarter bigger than on the statue so that it is not taken for litter:
  its hooded head, a forearm standing on its elbow, or a slab of its waist. It is cut from the same stones, so **what changes on the
  statue changes on its pieces**.
- **`bare`: it has put its coat off.** It stands in the sweatshirt, a little smaller, and where nothing has broken it
  since, **in one piece**: every cut has closed to a seam. `unburdened` is the pose made for it: arms loose, palms turned
  forward, as someone who has set something down.

A slip cuts the stones of some parts along a plane and slides what lies past it, or takes it away (`slipped`). **A hand and its forearm
never slip**, for a hand may be on a door, a wall or a face. The stone and the figure stay the same at every step, so it
is always known for the same person.

`dreamerStatue(pose, state)` draws it by itself, to show outside any chunk, as plain data a worker can hand
over. It takes over a tenth of a second, far more than a frame, so **make it ahead in a worker**, never as
it is needed. `drawDreamerStatue` draws it into a chunk's mesh, where it takes about 32,000 triangles.

The one that comes and goes behind the player is no chunk's. `ChunkStreamer.carveStatue` asks a chunk worker for it
(`drawStatue` in `construction/buildChunk.ts`), coarser on low quality, and `rendering/StatueFigure.ts` stands it in the world.
Both take a `DreamerState`; give `prepare`, `isReady` and `show` of `StatueFigure` the same one.

The stone wolves and the wrecks that may wake are drawn with their chunk but apart from its other meshes (`ChunkContext.standBeast`),
so that one can be taken out of the picture while it hunts (`beastStatues` of a `BuiltChunk`). The one that walks is no
chunk's: a worker carves it in rigid pieces (`ChunkStreamer.carveBeast`, `huntingBeast.ts`), and
`rendering/BeastFigure.ts` walks it.

- **The wolf** (`huntingWolf.ts`) is the standing wolf of `cubistBeasts.ts` cut at its joints, so a change to that
  wolf changes this one too, but for how that is fitted to a slope (`standingOn`): this one stands on its own paws
  (`rendering/wolfTread.ts`), and its face is whole. What sets its three breeds apart is in `wolfBuilds.ts`: each head by
  itself, and how the body departs from one set of frames. All weigh the same on their room (`wolfWeights`), so a room
  holds the same whichever it has. The `stake` it carries is drawn only once it lies dead of it (`design/lurkingWolf.ts`).
- **The goat** (`cubistGoat.ts`) is cut piece by piece from the start. A `GoatHold` says where its trunk, head,
  claws and hooves are held, and `goatStance` bends the limbs to reach them. The holds of its gait are in
  `rendering/goatGait.ts`. Its eyes are no part of its head's mesh: `rendering/BeastFigure.ts` hangs them there, as it does a
  wolf's, to level and light them. No statue of it stands anywhere (`src/world/AGENTS.md` § The beasts that hunt).
- **The wreck** (`huntingMachine.ts`) is `brokenMachine.ts` in its pieces, about 30 draws, patched as its plates say
  (`wreckPatches`), so the one that gets up looks the same as the one that lay there. It takes some 6,700 triangles.

What bends at joints shares `jointed.ts`, which hangs one piece from the next.
