# src/construction: building a chunk

`buildChunk.ts` builds one chunk. Its archetype lays out the room through a `ChunkContext`, then
oddities slip in, then `shell.ts` puts up the floor, ceiling and edge walls around whatever holes the room cut.
A worker does all that (`chunkWorker.ts`), so a heavy room never stalls a frame, and hands back the drawing
as plain data; the page only turns it into meshes. `world/ChunkStreamer.ts` asks for chunks nearest first,
and draws in place only the chunk the player may step into before a worker is done. What each chunk is, the same script works
out in a worker of its own (`world/AGENTS.md` § The plan ahead).

The worker also sums the drawing's faces for the light that bounces off them (`surfaceSums` in
`rendering/lightField/surfaces.ts`). A built chunk stays out of the scene, its stand-in showing, until its
shaders are compiled (`rendering/ShaderWarmer.ts`), so a room never freezes the frame it first appears in.
What a room is made of is decided in [`../design/archetypes/AGENTS.md`](../design/archetypes/AGENTS.md); this
directory holds the pieces it is made from.

| Path | What it holds |
| --- | --- |
| `ChunkContext.ts` | Everything a recipe builds through: `mesh`, `random`, `placement`, colliders, floors, holes, stairwells, lights, doors, seats, surfaces, emitters |
| `MeshBatcher.ts` | The geometry primitives: boxes (eased inside softened props), bevelled and rounded boxes, rounded pillars, lathes, tubes, tori, extrusions, polygons, walls |
| `Placement.ts` | Claimed floor, so nothing is placed on top of something else |
| `shell.ts`, `walls.ts`, `edgeFrame.ts`, `softening.ts`, `perimeter.ts` | The room's shell, its openings, its softened corners, its coves and leaning walls, and the sweep of a profile round the room |
| `beamWalls.ts` | Where the walls inside a chunk stop its sunbeams |
| `elements/` | Building pieces, a file to each kind: [`elements/AGENTS.md`](elements/AGENTS.md) |
| `props/` | Furniture and objects, one file per kind of place, and the statue of the dreamer: [`props/AGENTS.md`](props/AGENTS.md) |
| `floorPlan/` | Corridors, rooms and doors laid out on a 0.5 m grid |
| `sculpt/` | Signed distance fields meshed by surface nets, for figures, sculptures and caves; decays for sculptures and for any prop; scanned sculptures, their files and the ways the dream sees them |
| `swellFaces.ts`, `swellColliders.ts` | Cut what is drawn and what is solid so it follows a long slope (§ Rooms on a long slope) |
| `terrain.ts` | Open ground, the pads levelled into it, and which ground it is where two kinds run into each other (`soilAt`), and the waves, paths and brooks of the downs (`design/downland.ts`), the great dunes of the desert (`design/desertland.ts`), the mud and water of the swamps (`design/mire.ts`), and the banks of slag and mud that are part of the ground (`design/groundBanks.ts`). A room may stand water in a hollow it shaped (`context.fillHollow`) or strip the ground to a soil of its own within an outline (`context.bareGround`) |
| `flooding.ts` | The bed under a flooded room (`design/floods.ts`): level at every dry doorway, down from there under the water, and on as deep into the next room where that is flooded too. **Stand whatever goes on such a floor at `context.groundHeight`** |
| `elements/rockFloor.ts` | The uneven floor of a cave, as a relief of its ground (`elements/AGENTS.md`, under Caves) |
| `soilLayers.ts` | How much of the ground under it each ground of a chunk hides at every point of its grid, where two run into one another or one creeps in over a floor. The shell lays them with `mesh.laidQuad`, and `materials/nodes/laidCover.ts` breaks the border up |
| `walkGraph.ts` | Every floor of a built chunk a player can stand on, and which can be reached on foot |
| `joinedUp.ts` | Lays a room out again where its stairs leave a doorway cut off from the others, or its lanes do in a room that says it `isWarren`. A door is hung only where nobody is shut in by its open leaves (`letsPast` in `elements/doors.ts`); otherwise it slides, or the doorway stays empty |
| `chunkWalls.ts` | What a chunk's walls let the eye past, for the view to leave out what it cannot see |
| `standIn.ts` | The rough likeness of a chunk too far off to build: its ground or floor, ceiling and edge walls |
| `landCrest.ts` | How high the top of a wall runs that is the land itself, near and far |
| `lampSight.ts` | How far from a lamp its shadows begin: past its own shade, short of the furniture (`rendering/LampShadows.ts`) |
| `weld.ts` | Tells each corner of a drawing's triangles once, so the GPU places about a third as many |
| `casters.ts` | Joins what of a chunk throws a plain shadow into one shape, which only the sun's shadows draw: one draw a chunk, where each material was one. What is finer than the shadow map can show is left out of it |
| `merge.ts` | Draws every flat colour of a chunk together, and every lamp, however it blinks (`materials/paints.ts`) |
| `elements/paintedDoors.ts` | Hangs a door that is only part of a front as a leaf that shakes when it is tried (`addPaintedDoor`), and a prop's own door as one that opens (`addPropDoor`) |
| `hungLeaves.ts` | Draws all of a chunk's doors together, glass and handles too, each carried along as its leaf or its handle moves |
| `BoxedMesh.ts` | A mesh of a room, left out of a view by its box rather than by the sphere round it |
| `chunkWorker.ts` | The worker that lays out and draws chunks, and carves the statue of the dreamer and the beasts that hunt, on a `shared/WorkerPool.ts` pool |

**No room is drawn without the scans it has.** What a room draws depends on the scanned sculptures in
`public/scans/` (`sculpt/scans.ts`). The page fetches them first, and the tests read them from disk
(`scripts/tests/loadScans.ts`). Building without them throws `MissingScan`. A worker fetches them only then, and draws the
room again from the beginning, so **drawing a room must leave nothing behind when it breaks off**. A scan is drawn whole from its own
surface (`MeshBatcher.scan`), its coarse one standing in for it from far off and in the sun's shadows, and dreamt from its distance field like any sculpted solid. Its file is kept zipped, as
it came, until first drawn: all of them unpacked take 29 MB. A dreamt animal is meshed by how much surface it has (`cellOf` in `sculpt/scanVisions.ts`),
and no finer than detail 1, so it comes to 20,000 triangles or so at most.

**A scan can also be cut and painted.** `sculpt/cuts.ts` cuts any sculpted mesh along planes, parts it by where its
triangles lie, and lays a strip of it over itself, so a saddle cloth or a strap follows the body it is on. The
leaping horse (`props/leapingHorse.ts`) is the scanned rearing horse cut from its plinth and tipped forward. The
carousels draw its coarse surface on a ride and its fine one alone on a pole, and the rocking horse sets it on bows.

**A body is sculpted, never put together from balls and sticks.** The skulls (`props/skulls.ts`), the
scarecrow (`props/scarecrow.ts`) and the screaming face of the fun house are solids meshed once and drawn wherever
they are wanted. One drawn by the dozen is meshed fine and then thinned where it
is smooth (`sculpt/simplify.ts`), which keeps its features for fewer triangles than a coarser mesh.

## Rules for building

- **Draw a prop inside its own frame.** `context.withFrame(placement, draw)` turns and lifts everything drawn
  inside `draw`, so a prop is written once, facing one way, with its origin on the floor. A prop builder's
  signature is `(context, placement: PropPlacement, …options)`.
- **Draw a figure that faces someone through `context.turnToWayIn`.** In a turned room it turns the figure
  about its own middle to the way in (`design/turnedAway.ts`), inside its frame, so plinths and colliders stay.
  The figures of a turned hall are in `props/turnedFigures.ts`.
- **Stand things in the ground, not over it.** Open land falls away as steeply as one in one. A frame rests at the
  height of the ground under its middle alone, so whatever is wide, long or rooted asks for the ground round it:
  - a trunk starts from `trunkFoot` (`elements/nature.ts`), under the lowest ground it stands on, and its roots
    follow `context.groundInFrame`, or `context.drawnGroundInFrame` where a centimetre shows, as under a paw;
  - a thing lying down takes `context.lyingOnGround`, which tips it along the slope;
  - a thing with a flat base, such as a bench, levels its floor first (`context.flatten`). What already stands
    beside a levelled patch keeps the ground under it (`levelledAmong` in `terrain.ts`), but nothing inside it
    does, so level only free floor. The land comes down to it by a slope that is longer here and shorter there, so no
    square shows in the hills; only rooms whose record is `shaped` have that.
- **Name materials by `MaterialKey`.** Each chunk merges into one mesh per material, so draw calls stay low
  however cluttered a room gets.
- **Root what bends in the wind.** `mesh.rooted(root, height, draw)` draws a tree that leans and rocks as one of that
  height does (`rendering/weather/treeSway.ts`). `addTree` does this itself.
- **Say what keeps the weather out.** `context.addRefuge(rect, height, door)` marks the inside of a small shelter in the
  open. With its door shut it is as good as indoors: no haze, little wind, nothing uneasy (`world/Shelter.ts`).
  Draw what stands in it inside `mesh.indoors`, which leaves it undrawn while the door is shut and nobody is near.
- `setLock` marks a chamber between the sea and the dry, and its two doors (`props/lockProps.ts`).
- **What only throws a shadow is drawn by `mesh.shading(draw)`**: plain triangles that go into the chunk's one caster and are never
  seen, for what would cost too much to throw its own.
- **Draw small things by the hundred only from near by.** `mesh.within(metres, draw)` leaves them undrawn while the chunk is
  further off (`world/nearby.ts`), and out of the sun's shadows. Stand something behind them that carries their look on,
  unless each is less than a pixel across from there, as a door's screws are.
- **Hand a round shape the sides it wants at detail 1.** `tube`, `sphere` and the rest scale them by the detail themselves.
  Passed through `mesh.segments` first, they are scaled twice, and a doorknob takes five times the triangles.
- **Call the crows to what lies dead.** `context.callCrows(point)` has them turn in the air over it
  (`rendering/weather/CrowFlight.ts`).
- **Hang a lamp from its hook.** `context.hanging({ pivot, length }, draw)` draws a lamp that swings in the
  wind, with the lights and cones it adds. Its parts go into a batch per material of their own, each vertex
  carrying the hook. `addBulb` with a `cableTop` and `addPendant` already hang theirs.
- **Drive what a machine moves.** `mesh.driven(drive, draw)` draws a part that turns, slides, slams or goes round with
  a crank for as long as anyone looks (`types/machinery.ts`, `shared/drives.ts`), at no cost to the processor: the
  shaders move it (`materials/nodes/drives.ts`).
  - Parts of one `rate` and `phase` keep time, so a crank, its rod and its piston go round together.
  - Nothing driven has a moving collider or casts a moving shadow. Whatever it sweeps is shut off by the machine's own
    still collider, or hangs over 3 m up.
  - Place a machine with `decay: 'whole'`, or the dream melts it and it stops.
  - **A machine of the works labours** (`labour`): it hauls itself up in hitches, strains there and drops. A tidy piston
    going up and down reads as a toy. `rock` with a fast, small angle is a shudder.
  - Say where it lands with `context.addBeat(position, beat, weight)`; `addStriker` does it itself. The ground shakes the
    eye there (`player/tremor.ts`, not for whoever asks their system for less motion), and the cables near it jolt.
- **Have what stands on a shore give way** with the drives of `GivesWay` (`types/machinery.ts`): `torn` boards, `felled` posts and boats
  `adrift`. They go so many seconds after the great wave has set out (`design/shoreGives.ts`), and stand as built until then, but for a
  boat, which rides the swell and lies on the bed once the tide has bared it. Shaders move them (`materials/nodes/shoreGives.ts`).
  - Draw what stops a body or bears it inside `context.holding(seconds, draw)`, so that goes when they do.
  - Place it with `decay: 'whole'`. Its luck is hashed, never drawn from `context.random`, or the rest of the room moves.
- **Let every line move.** A cable, wire, festoon or washing line is drawn inside `slung` or `dangling`
  (`elements/cables.ts`), with whatever hangs along it. It swings in the wind about its own ends, stirs in still air, and
  jolts with the beat it is given (`context.beatFelt` finds the one nearest). It costs no draw beyond the machines' own.
  The works' thick cables are a `hawser`, which moves only `strungConfig.hawserGive` as far (`shared/drives.ts`).
- **What floats on standing water** is drawn inside a `float`: it bobs, tips, turns a little and goes round, `travel` metres each
  way along and `floatConfig.wide` as far across (`props/flotsam.ts`). `clearRound` finds how far it may go and meet nothing.
- **Pour smoke and fire from a mouth** with `addSmoke` and `addFire` (`elements/plumes.ts`). Each fire that burns to a time
  of its own is a draw of its own, so keep to one or two a room.
- **String cables from what a machine returns.** Props of the works return anchors, and `addCableWeb`
  (`elements/cables.ts`) ties them to one another, to walls and to the roof, never lower than a head. `addCableTrunks`
  hangs bundles as thick as a body, and `addCableRoots` lays cables over the ground, flat enough to walk over.
- **Scale curves with the quality.** `MeshBatcher` scales its curve segments by the quality preset's
  `geometryDetail`, and caches prepared shapes, since rooms repeat the same chair or cabinet dozens of times.
  Use its primitives instead of building `BufferGeometry` by hand. Bark, boughs, rock, moss and rounded boxes
  draw no finer than at detail 1 (`MeshBatcher.withoutRefinement`): roughness hides their facets, and a
  rounded box's every face is a grid as fine as its corners.
- **Draw a prop's finer parts in `context.withDetail`.** Seams, handles, screws, labels and wear draw from a
  stream of their own, seeded by where the prop stands, so adding them never moves anything the room builds
  after, even in a room already visited. With `fine`, the smallest are drawn only where
  `mesh.showsFineParts` (from `geometryDetail` 1 up), so the low preset skips them. Inside, call
  `context.random`, never a `random` taken from the context before.
- **Build a crowd out of solids, not out of fields.** `smoothUnion`, `subtract`, `intersect`, `placed` and `displace` know which
  of their parts can be met near a point (`Focus` in `sculpt/sdf.ts`), and the mesher narrows them to those, a block of its grid
  at a time. Bodies run together take half the time for it. A solid with a `field` of its own is asked whole at every point.
- **Build no arrays in what runs for every triangle or every sample of a field.** A room has a hundred thousand of the one
  and asks a field millions of times, and throwing the arrays away took a sixth of its building. Name each number
  instead, as `splitAt` in `elements/crags.ts` does. Where that changes the order of a sum, rooms come out different in the
  last digit, so compare them with those drawn before.
- **Finish small parts cheaply.** The batcher never gives a ball or turned piece under 5 cm in radius, or a bar under
  2 cm, more sides than it asks for, and draws a wire with four (`sidesOf` in `MeshBatcher.ts`). They weigh in
  `layoutTriangles` as if refined. A sphere or torus still costs fifty triangles or more.
  `elements/fixings.ts` draws studs, rivets, thin rings and bands for a fraction of that.
  Its `raisedFrame` lays stiles and rails on a plain face, for doors, panels and carved stone.
- **Turn a wheel, bend a blade** with `elements/turnedParts.ts`, never out of boxes. `drawRim` turns a profile about any axis for
  two triangles a face, where a ring of boxes takes twelve. `drawPlate` draws thin metal, plastic or cloth smooth through a grid
  of points, seen from both sides, and `drawBlade` twists it from a hub: fans, vanes and moulded chairs. None is
  thicker than its own faces, so nothing shows edge on.
- **No prop is a bare box or ball.** Give each cabinet its panels, handles and plinth, each sign its writing,
  and each bush or clipped tree tufts of `addLeafClump` round its outline. Draw them in the prop's own
  materials, or in plain ones the room already uses, so they add triangles but no draw call.
- **Read `mesh.layoutTriangles` to thin out a crowded room**, never the triangles drawn. It counts a room as
  drawn at detail 1 and leaves out what `withDetail` draws, so the oddities, art, dressing and things left
  behind a room gets are the same at every quality, and finer parts never crowd them out.
- **Give a prop a finer shape inside `mesh.weighing(triangles, draw)`**, with the triangles it had before. The room
  then thins out as it always did, and nothing else in it moves.
- **Colliders go with what stops a body.** `addWallCollider` is for walls, which also stop the light of lamps
  behind them. `addBoxCollider` is for furniture. A collider may carry a span `{ bottom, top }`, so it stops
  only bodies at its height.
  A run of glass, or one no taller than a person, marks its colliders `showsBeyond`, so the statue never comes or
  goes behind it as if hidden.
- **Mark what may sound.** A prop that may be heard calls `context.addEmitter`: a gramophone, a radio, a
  television that is on, a statue, or a thing that runs on its own, such as a fountain, a boiler, a lit
  arcade cabinet or a clock whose pendulum swings. Statues sound only in groups, which `contents()` forms.
  Whether anything plays is decided at runtime (`audio/AGENTS.md` § Recorded sounds), so marking one draws
  nothing from `random`.
- **A machine that strikes calls `context.addStriker`** with the rate and phase of its drive, so each blow is heard as it is seen to land.
- **Hood the floodlights of a room with several** (`hooded` on `addFloodlight`). A bare one spills light to every side, and the
  shader follows it through the walls for every pixel in its reach, which cost over a millisecond a lamp at 1080p.
- **Keep what a chunk holds plain data.** A chunk's `ChunkInfo` and everything its `contents()` returns cross
  between threads, so they hold no functions and no class instances, short of `ground`, which the page
  makes again from the terrain. `tests/crossingChecks.ts` checks every archetype.
- **A worker knows only what it is told.** The edition, the dream and the chosen stretches of a world are kept by seed in each thread,
  so every request to draw a chunk carries them (`WorldRules` in `design/journey.ts`). Without them a worker lays the land and the
  streets of an older or another dream by the rules of a new Drift, metres off from where the page has them.
- **Stay in budget.** `tests/budgetChecks.ts` keeps every archetype within a per-chunk triangle and light
  budget, drawn at the high preset's detail, with an oddity in every room. `tests/archetypeChecks.ts` checks that every room keeps its openings
  reachable from one another on foot, and its deepest and highest floors within reach.
- **The room checks are dealt out between files.** The runner gives each test file a core of its own, so
  `tests/archetypes.N.test.ts`, `tests/budget.N.test.ts` and `tests/crossing.N.test.ts` each build their share of
  the rooms side by side (`scripts/tests/dealt.ts`). Add a file to split them further, and give a new slow suite its time in
  `scripts/tests/evenShards.ts`, which shares the files out between GitHub's machines; `house.test.ts` checks the house and the bedroom, and `homeHallways.test.ts` the hallways of home.
- **A change to a few recipes builds only their rooms.** `pnpm test:affected` names the recipe files a
  change reaches in `ROOM_FILES` when it reaches nothing all rooms share. The suites that build every
  archetype then take theirs from `tests/roomsUnderTest.ts`, and the oddity checks wait for the full run.

## Stand-ins in the distance

Past the built chunks, the world goes on in rough stand-ins out to the quality preset's `standInRadius`
(`world/StandInRing.ts`). Each one is drawn from the chunk's plan alone, by the same rules as its real shell:

- its rolling ground on coarser cells, coarser still further than `coarseFrom` chunks off, or its floor, or in the air the land falling away below it;
- its ceiling and roof indoors;
- its edge walls round their openings.

**Nothing on the horizon ends in a straight line.** What stands up against the sky is drawn from one rule by the chunk
and by its stand-in, so a place keeps its outline as it comes nearer:

- **a wall that is the land itself**, of rock, of mud or a hedge, has a crest that rises and falls (`landCrest.ts`) and a
  face with hollows in it (`elements/landFace.ts`). The face starts over the head of whoever walks by and over any way
  through (`tests/landWalls.test.ts`). It hides what stands behind it, and dips only where the same land goes on there;
- **a cave, a tomb or a hall of hell** opens out of an outcrop of rock where the country has no rock of its own (`outcrops` in
  `design/fronts.ts`), and a canyon out of a red cliff over the dunes, in place of a house or a plastered wall with a door in it;
- **where edges close on rock** (`form.crags`) their ridges stand before it, rough as a crag, with a ledge where snow lies in the
  north, and come round blunt on either side of a way through (`drawRidge` in `standIn.ts`);
- **a canyon** is full of rock but for its ways (`elements/farCanyon.ts`), in stacks that end at the same beds as the built
  rock (`design/canyonBeds.ts`), or an opening in its cliffs shows sky until the rock is built. A material's `beds` are drawn on
  it from afar;
- **a bank or a hedge between two fields** rises and sinks along its top (`drawFarBank` in `elements/landBorders.ts`);
- **the roofs of a city or a town** carry parapets, storeys set back, chimneys, tanks and masts (`elements/rooftops.ts`);
- **a cathedral** ends in gables, pinnacles and spires (`elements/minster.ts`);
- **the wall against the sea** breaks off at one height and another, and ends in spikes (`elements/seawall.ts`);
- **a building shows its outside** wherever it stands over the roof beside it, or over the front an open place gives it
  (`elements/outerWalls.ts`, a facing and windows for each kind of building, near to those of the front it wears in the wild).
  Its flat roof is `outerRoof`;
- **a court** has a wing behind each of its walls, which stand taller than the rooms round it (`elements/courtRoofs.ts`). The room
  behind raises the wing over its own roof, and the court lays slates on it where the building is old enough, as on schools and
  palaces in the wild. Its walls stand as high from afar as when they are built (`design/standingHeights.ts`), in the same facing and
  with the same windows (`courtFrontAfar` in `elements/courtFacades.ts`), or they would jump as they come near;
- **a room taller than its zone's** stands so from afar as well (`heightFromAfar` in `design/standingHeights.ts`): a storey over
  the highest floor it climbs to, or as high as its recipe raises it, by a table there. Pool halls, galleries and spas are lit by
  a `lantern`, a row of tall windows under their eaves, or a tall one stands over a court as a blank block;
- **a glasshouse** keeps its brick, the evening in its arched windows and the iron over it (`elements/farGlasshouse.ts`);
- **a street of the estate on the hill** goes on to where the haze takes it: its road, its garden walls, poles, lamps and planes, and
  a house on each plot (`elements/farEstate.ts`), on the lines the built street keeps (`streetSections` in `design/hillEstate.ts`);
- **behind low fronts**, as those of a fair are, the flank of the building beyond shows, with a few windows lit
  (`elements/flanks.ts`);
- **houses have another side**, rows of windows over open land that raises no wall of its own there, by the style of their front
  (`backs` in the same file). Where that land lies lower the wall goes down to it (`edgeWallFoot` in `walls.ts`), or the houses hang
  in the air.

Past the built chunks the houses of a front are plain faces with windows (`elements/farFronts.ts`). A terrace keeps the walls,
the slates and the odds of a gable and a chimney it is built with (`terraceOf`, `terraceRoofs`), or its roofs make an even saw. A
Japanese garden's wall is plastered as high up as the real one.

**Woods go on to the horizon** (`elements/farTrees.ts`): spruces, birches, dead trees, the wrung trunks of the swamps, the
old yews of the graveyards, the maples and bamboo of the gardens, one simple shape for each kind, a spruce in ragged tiers. Where
snow lies, it lies on far trees, crags and roofs too, and thins out over the border of the north (`snowRound` in
`world/StandInRing.ts`). How many of each stand in a room is counted from what its
recipe really plants. A new room of a wooded zone takes what its zone has in `wooded`. If it grows something else it needs
its line in `planted`, and a new garden always does, in `gardens`.

A stand-in has no room, no other props and no lamps but those of the works: a few hundred triangles at most, and twice that
for a yard heaped with plant on every side (`tests/standIn.test.ts`). Its one material lights it with its place's air alone
and dims it by the zone's `darkness`, as the light field would (`materials/standInMaterial.ts`), but whatever glows burns as
brightly as it does near to (`burning`). It is seen through the same haze as what is built, the outsides of buildings too: a
roof with a haze of its own turns from grey to brown as it is built. When the real chunk is built, the stand-in goes at once,
and the eye sees it do so slowly (`rendering/Arrivals.ts`).

**The world never ends in an edge.** Over the last of the ring's reach the land is lost in the air of the horizon behind it
(`farAir` in `materials/standInMaterial.ts`), in banks rather than along a line. Only the ground is lost: whatever stands upright
keeps most of itself, or a dark wall hangs over a pale hole, and what stands over the eye keeps its outline. At the very `rim`
that pales as well, towards the colour of the sky at its own height, and comes out of the air as the player walks up to it. In
sight of the sea the ground is not lost, since there the land beyond is drawn with the water (`oceanMaterial.ts`).

The ring merges the stand-ins of each square of chunks into one mesh (`sectorChunks`), so the whole ring costs a handful of
draws rather than one for each. Only the main camera draws them (`standInLayer`), since the floor's mirror reaches no farther
than the next room or two:

- **one that comes or goes touches only its own stretch of its square's mesh**, on the page and on the graphics card
  (`world/StandInSheet.ts`). Only a square with no room left is laid out anew, which for a whole square takes as long as several frames;
- **a square far off changes once** for all that is on its way there, and one square a frame;
- **they are planned and drawn by the worker that plans ahead** (`world/PlanAhead.ts`). The page draws one only where it is missed at once;
- **a ring at rest does no work**, until a chunk is built or taken down or the player walks into the next one;
- **before the world is shown** only the nearer stand-ins are drawn (`atOnceWithin`), and the rest follow;
- **where the reach grows, `farPlane` grows with it** (`rendering/farPlane.ts`). What stands past it is pressed in depth before it.

### The ways over the clouds go on further

Nothing hides a way over the clouds, so the eye follows it much further than land. A second ring draws the ways alone, out to
`farWayRadius` in the quality preset, wherever `WorldLayout.carriesWay` says one runs (`elements/farWays.ts`):

- **a way keeps its line.** The room and the far view lay it by the same rules, in `elements/skyPaths.ts`. Change a way there, and
  never in one of the two alone;
- **a bridge keeps its outline.** The far view calls the bridge's own builder with `isFar`, which takes long steps and leaves out
  what is too fine to see. A new kind of bridge steps along with `run.steps` and bends through `run.bend`;
- **a way never ends in the air.** It pales into the haze and thins away before the last room drawn (`rendering/farWayLook.ts`);
- **its slope lifts it corner by corner**, so draw it in short pieces.

A far room of either ring comes in over several frames, planned, then drawn, then set in its mesh, or a runner would feel each one.

## Land under and over the ways in the sky

The land under a chunk in the air (`buildLandBelow` in `shell.ts`) is one surface, so each chunk works it out from the world
point and what lies beside it:

- **Round a crater** (`ChunkInfo.crater`) it banks down from the ground to the floor, but for the sides a way leaves by.
- **Under a long slide** it is cut away in a cleft (`slideCleft` in `design/skySlides.ts`), so no hill stands in its way.
- **Over a deep place** (`ChunkInfo.landOver`) `buildLandOver` lays the land in place of the roof: knolls of bare rock, or meadow
  where the sky is over it. Its sides are rock too (`outerWalls.ts`). All of it is drawn in the light of the open air rather
  than the room's. Its edge hangs down to the land only over a closed side with sky beside it, or it would hang in the ways
  in (`tests/landOver.test.ts`).

A stand-in draws all three as its chunk does, so nothing changes as the real one comes in.

## Rooms on a long slope

The ways over the clouds climb and fall by a few metres over a hundred (`ChunkInfo.swell`, `design/skySwells.ts`), and a tunnel of
the metro goes down under dark water and up again (`design/dips.ts`). A recipe
still builds on a level floor at 0, and the slope is laid over the whole room at the end:

- **What is drawn** is lifted corner by corner, long faces first cut along the creases of the slope (`swellFaces.ts`), so a
  joint a few millimetres proud of the glass lies as flush as on a level floor.
- **What is solid** is cut into pieces of two metres, each lifted by its own amount (`swellColliders.ts`).
- **The floor** is lifted where it is asked for: `regionHeight` for a patch of floor, `worldGroundHeight` for the ground.
- Lamps, spots, seats, rails and whatever sounds are lifted whole, by the slope beneath them.
- **The shell goes with the slope**: the ground, the edge walls and the fronts on them, or the lawns and houses of a hill would stay
  behind while the street and the trees rise. `tests/groundUnderfoot.test.ts` holds what is drawn to what is walked on.
- **A tunnel that dips** keeps only its water level, at `ChunkInfo.waterline`.
- **`context.steadily` keeps what it builds where it says**: the shell of a room over the clouds (`ZoneDefinition.aloft`), which is the land far below, and a slide through several rooms.
- **`context.raised` stands what it builds higher as it is**, with its doors and lamps: the front of a building among the villas, which
  the street draws, and which is level whatever the street does (`onEdge` in `shell.ts`, which keeps it steady too).
- A room in the open is seen from afar on its slope as well (`standInOf`).
- An opening's height is its `level` and the slope at that point (`openingCells`). Neighbouring rooms agree on it.
- A way on over the ground, such as a tunnel in the air, is no opening of the plan. Both rooms it joins say where it is with
  `addRaisedWay`, and the checks hold them to it as they do to a doorway. One that `passesOver` a room, such as the aisle of a plane with
  no door there, need only lead to the others that do (`openingGroups`).

## Only what the eye can see

The view draws only the chunks some sight from the eye reaches (`world/sightLines.ts`), which is less than half of those
built around a room indoors. The sight runs through the openings between rooms and over everything in the open air. It
goes by what each chunk says of its walls (`chunkWalls.ts`):

- **A wall is taken for solid** but for its opening. An archetype that leaves one out, or stands something with holes in
  its place, says so with `builtOver`, `cragged` or `hollowThrough`, or whatever lies past it vanishes.
- **A roof is taken for hidden** by the outdoor walls before it, which rise past it, unless the eye stands higher than they
  do. A room with a hole in its ceiling looks out over its walls, and its own roof always shows.
- **Nothing reaches into the next chunk** from behind a wall, since it goes when its own chunk does.

Every mesh of a room is also tested by its box against whatever view is drawn, the mirrors, sheens and sun's shadows too
(`BoxedMesh.ts`). three.js goes by the sphere round a mesh, which reaches far past a floor or a wall. What a shader moves
keeps its sphere, since it leaves the box it is at rest in. Whatever rewrites a mesh's corners works its box out again.

The mirrors and the sheens still draw rooms out of sight. The floor's mirror needs them too: it is blurred, so the foot of a
wall takes in a little of what lies past it. The sun's shadows need every room, so on the frames that draw them, one out of
sight is left to the sun alone (`leaveToTheSun` in `world/ChunkStreamer.ts`). To check a new kind of wall, draw
the same frozen frame through `ChunkStreamer.drawOnly` and without it, from many places: not a pixel may differ.

## Things coming apart

`sculpt/propDecay.ts` works a dream's decay into whatever a prop was drawn with, in the prop's own frame:
melted, twisted, sliced, pixelated, grown over, stretched, bored through or doubled, partway along one of its
axes. `MeshBatcher.withDecay` applies it to everything drawn inside it, and `ChunkContext.withFrame` decides,
for an outermost frame, whether the dream has got at the prop (see `design/AGENTS.md`).

## Layered physics

Floors can stack. A floor region can be any polygon, flat or sloped, and a sloped one may be a slide. A collider can carry a
`{ bottom, top }` span, so it stops only bodies at its height: you walk under a bridge and over the pit
beneath it. A body stands on the highest floor within a step (`worldConfig.maximumStep`) of its feet, or on
the bare ground beneath a gallery.

Each chunk is built in its own frame and lifted to its height, so archetypes keep building on a floor at 0.
Physics, doors, footsteps, the light field, the planar reflection, caustics and the haze all work from the
chunk's own floor.

## Floor plans

Most rooms are not one box. `floorPlan/` lays a chunk out as a real architect would draw it, on a 0.5 m grid,
and builds it:

1. **Corridors** come first, in one of three layouts:
   - a *spine*: one corridor across, sometimes crossed by a second;
   - a *ring* round a core, sealed as for lifts and risers, or open to the sky as a lightwell;
   - a *warren* of narrow service passages.

   Every opening of the chunk gets a short vestibule joined to the nearest corridor, and stray corridor
   pieces are joined up. The stairwells stand in corridor too. A stair cut into the walls is solid to the
   floor, so it is laid first as a cell of its own (`spaces.stair`): no wall crosses it, and a corridor only
   reaches its foot, never runs through it.
2. **Rooms** fill the blocks left between corridors, in rows facing the corridor. A deep block gets a second
   row, reached through the first (inner rooms) or from a back corridor. Slivers become alcoves or sealed
   space.
3. **Doors**: each room gets a door off the corridor, a real one that opens and shuts (`hangRoomDoor`). A few
   rooms are locked: nothing is inside, and the door only rattles (`Door.sealed`), a blind down behind any glass.
   `PlanStyle.solid` walls some rooms up instead, with no door, as the core round an office's one great room is.
   Neighbours may be joined by connecting doors, lined up into an enfilade where the style asks. An open
   leaf stands back into the room only where the room has floor for it and a way round its edge, and that
   floor is kept clear, so a leaf never shuts a narrow room off.

`PlanStyle` sets the layouts allowed, the corridor width, room sizes, door size and the odds of locked and
connecting rooms. `PlanFinish` sets the wall finish, the style of its doors and their casings, and fire
screens across long corridors. The archetype calls `layFloorPlan` and `buildFloorPlan`, then furnishes `openRooms(plan)` and
lights the corridors, with helpers from `design/archetypes/planRecipes.ts`.
