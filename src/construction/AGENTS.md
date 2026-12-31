# src/construction: building a chunk

`buildChunk.ts` builds one chunk. Its archetype lays out the room through a `ChunkContext`, then
oddities slip in, then `shell.ts` puts up the floor, ceiling and edge walls around whatever holes the room cut.
A worker does all that (`chunkWorker.ts`), so a heavy room never stalls a frame, and hands back the drawing
as plain data; the page only turns it into meshes. `world/ChunkStreamer.ts` asks for chunks nearest first,
and draws in place only the chunk the player may step into before a worker is done.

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
| `elements/` | Building pieces: stairs, ramps, galleries, levels, pools, lighting, fittings, doors, nature and its overgrowth, rock, caves, burrows, sweeps, tunnels, soft furnishings, the small fixings props are finished with |
| `props/` | Furniture and objects, one file per kind of place |
| `props/dreamer/` | The statue of the dreamer: its poses, hands, head and clothes (below) |
| `floorPlan/` | Corridors, rooms and doors laid out on a 0.5 m grid |
| `sculpt/` | Signed distance fields meshed by surface nets, for figures, sculptures and caves; decays for sculptures and for any prop; scanned sculptures, their files and the ways the dream sees them |
| `swellFaces.ts`, `swellColliders.ts` | Cut what is drawn and what is solid so it follows a long slope (§ Rooms on a long slope) |
| `terrain.ts` | Open ground, the pads levelled into it, and which ground it is where two kinds run into each other (`soilAt`), and the waves, paths and brooks of the downs (`design/downland.ts`), the great dunes of the desert (`design/desertland.ts`), the mud and water of the swamps (`design/mire.ts`), and the banks of slag and mud that are part of the ground (`design/groundBanks.ts`). A room may stand water in a hollow it shaped (`context.fillHollow`) or strip the ground to a soil of its own within an outline (`context.bareGround`) |
| `flooding.ts` | The bed under a flooded room (`design/floods.ts`): level at every dry doorway, down from there under the water, and on as deep into the next room where that is flooded too. **Stand whatever goes on such a floor at `context.groundHeight`** |
| `soilLayers.ts` | How much of the ground under it each ground of a chunk hides at every point of its grid, where two run into one another or one creeps in over a floor. The shell lays them with `mesh.laidQuad`, and `materials/nodes/laidCover.ts` breaks the border up |
| `walkGraph.ts` | Every floor of a built chunk a player can stand on, and which can be reached on foot |
| `joinedUp.ts` | Lays a room out again where its stairs leave a doorway cut off from the others. A door is hung only where nobody is shut in by its open leaves (`letsPast` in `elements/doors.ts`); otherwise it slides, or the doorway stays empty |
| `chunkWalls.ts` | What a chunk's walls let the eye past, for the view to leave out what it cannot see |
| `standIn.ts` | The rough likeness of a chunk too far off to build: its ground or floor, ceiling and edge walls |
| `landCrest.ts` | How high the top of a wall runs that is the land itself, near and far |
| `weld.ts` | Tells each corner of a drawing's triangles once, so the GPU places about a third as many |
| `casters.ts` | Joins what of a chunk throws a plain shadow into one shape, which only the sun's shadows draw: one draw a chunk, where each material was one. What is finer than the shadow map can show is left out of it |
| `merge.ts` | Draws every flat colour of a chunk together, and every lamp, however it blinks (`materials/paints.ts`) |
| `elements/paintedDoors.ts` | Hangs a door that is only part of a front as a leaf that shakes when it is tried (`addPaintedDoor`), and a prop's own door as one that opens (`addPropDoor`) |
| `hungLeaves.ts` | Draws all of a chunk's doors together, glass and handles too, each carried along as its leaf or its handle moves |
| `BoxedMesh.ts` | A mesh of a room, left out of a view by its box rather than by the sphere round it |
| `chunkWorker.ts` | The worker that lays out and draws chunks, and carves the statue of the dreamer and the beasts that hunt, on a `shared/WorkerPool.ts` pool |

**Scans load before any chunk is built.** What a room draws depends on the scanned sculptures in
`public/scans/` (`sculpt/scans.ts`). The page and each worker fetch them first, and the tests read them from
disk (`scripts/tests/loadScans.ts`). Building without them throws. A scan is drawn whole from its own
surface (`MeshBatcher.scan`), its coarse one standing in for it from far off and in the sun's shadows, and dreamt from its distance field like any sculpted solid. Its file is unpacked
only when first drawn. A dreamt animal is meshed by how much surface it has (`cellOf` in `sculpt/scanVisions.ts`),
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
  makes again from the terrain. `tests/chunkWorker.test.ts` checks every archetype.
- **Stay in budget.** `tests/budgetChecks.ts` keeps every archetype within a per-chunk triangle and light
  budget, drawn at the high preset's detail, with an oddity in every room. `tests/archetypeChecks.ts` checks that every room keeps its openings
  reachable from one another on foot, and its deepest and highest floors within reach.
- **The room checks are dealt out between files.** The runner gives each test file a core of its own, so
  `tests/archetypes.N.test.ts` and `tests/budget.N.test.ts` each build their share of the rooms side by side
  (`scripts/tests/dealt.ts`). Add a file to split them further, and give a new slow suite its time in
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

- **a square is merged once** for all that is on its way there, and one square a frame;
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
- **A tunnel that dips takes its shell down with it**, and only its water stands level, at `ChunkInfo.waterline`.
- **`context.steadily` keeps what it builds where it says**: the shell of a room over the clouds, the land far below, a slide through several rooms.
- An opening's height is its `level` and the slope at that point (`openingCells`). Neighbouring rooms agree on it.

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

## Architecture beyond the box

Every room's shell is softened as its zone's `form` asks (`softening.ts`):

- where two solid walls meet, the corner rounds off into a curved wall, tighter where columns or stairs stand
  close;
- coves curve the walls into the ceiling and, in the baths, into the floor, running round the corners and
  stopping cleanly at tall openings;
- wide openings to or from an arching zone get an arched head, worked out alike by both chunks so the two
  halves of the wall meet.

In a hall, a room no walls of its own divide, the walls lean in over it as the zone's `form.lean` asks, in
place of the ceiling cove. They rise plumb to a springing, then lean in one raked slope (`straight`), curve
over as a vault (`barrel`) or climb in the steep arc of a pointed vault (`pointed`). A lean stops short of
tall openings, lamps on the wall and structure standing high, as a cove does. Coves, leans and mouldings
are all one profile swept round the room's corners (`perimeter.ts`), meeting in a mitre where a corner is
tighter than the profile is deep.

A zone without an order may set `form.trim` (`WallTrim`) for a plain skirting round its indoor rooms: a
timber skirting with a picture rail and cornice at home, a low skirting in offices and stores, a shadow gap in
the gallery and the club, a rubber base in schools, a kerb in car parks and arcades. Caves, the underworld,
catacombs and every outdoor zone have none.

**A hall is taken out of its square first** (`elements/roomShape.ts`), as `design/roomShapes.ts` asks: masses of its own wall stand in its
corners and along its sides, floor to ceiling. It happens after the recipe and before the wall orders, only on free floor, and
leaves 1.1 m of walk before each mass, so a recipe need not think of it. A room divided by walls of its own, one that works its
own walls and a flooded one have none.

A zone's `form.order` works its walls in an architectural order (`elements/wallOrders.ts`):

- **Mouldings** run round every room indoors (`elements/mouldings.ts`): skirtings, dado and picture rails,
  string courses, entablatures and cornices. They stop short of openings, of whatever hangs on the wall
  and of structure standing close. The skirting and the crowning moulding also run down both faces of the
  zone's own full-height partitions, in `buildInteriorWall` and in floor plans; the finer rails do not.
- **Bays** are raised along a hall's walls once the room is built and before it is dressed, so whatever
  hangs on the walls goes between them. Uprights stand on the floor where it is free, or on a corbel above
  what stands there, and claim the floor they stand on (`OrderSite` in `elements/orderSite.ts`). The wall's
  opening takes a surround in the order's idiom, outside a door's own casing: an architrave, a keystoned
  ring or a stepped portal. What a casing reaches is measured from the casing itself (`casingExtent`).

The orders:

- `classical` (palace): pilasters on pedestals under gilded capitals, gilt-framed panels between them.
- `colossal` (a basilica): the same nearly twice as large and gilded all over, a slab of marble in each bay under a round-headed window.
- `panelled` (hotel, but `classical` at five stars and none at one or two): timber panelling to the dado, between stiles. Neither stands where something already hangs, such as
  a penthouse's glass.
- `stepped` (amber halls): tall niches in stepped reveals between broad plain piers.
- `fins` (brutalist): deep board-marked fins with tie holes between them, under a downstand beam.
- `buttressed` (megastructure): colossal buttresses stepping back in three tiers, slit with seams of light.
- `ribbed` (sewers): brick piers, and ribs across the vault from them.
- `thermae` (spa, night pools): great blind arches with tiled lunettes between piers.
- `gothic` (cathedral): great windows of coloured glass between clustered shafts, ribs springing from them.
- `aureate` (Golden Spires): slender white piers under gilt capitals either side of tall windows of pale cloud.

`grandOrders.ts`, `concreteOrders.ts` and `vaultOrders.ts` draw them, each in the wall's own frame.

`elements/sacred.ts` holds the cathedral's own pieces (clustered piers, arch ribs, pointed arcades, lanterns, rose windows), and `props/sacredProps.ts` its furniture and the spires' trees, altars and reliquaries. A basilica's canopy, altarpiece, lamps, confessionals, plinths and gilded sculptures are in `props/basilicaProps.ts`. What has moved into a ruined church is in `props/ruinProps.ts`, and what hangs through its roof in `elements/hangingGrowth.ts`.
Its vaults and dome are painted by `addVaultPictures` (`elements/vaults.ts`) and `addDome` with `isPicture`, and a crypt's vault comes in where it is `fallen` (`addCrossVaults`, `addVaultBreak`).

The cathedral's windows and its rooms after Gaudí have pieces of their own:

- `elements/stainedWindow.ts`: a window of lancets, roundels and roses in a plate of stone (`addStainedWindow`).
  Its design is `shared/windowDesign.ts`, which the shaders read too, so the light on the floor has the
  window's own shape (`rendering/AGENTS.md`).
- `elements/gaudi.ts`: columns fluted both ways that branch like trees, and vaults of folded stars round an eye.
- `props/rockFigures.ts`: people the rock has not let go of, in walls and columns. They are sculptures, soft all over.
- `props/cubistFigures.ts`: people cut with a saw, all planes and sharp edges, a face seen from the front and the
  side at once. They are flat blocks, not sculptures, since surface nets round every edge. Draw them in
  `sawnStone`, whose grain is too faint to blur the planes.
- `elements/carving.ts`: anything huge and hostile (a skeleton in a cave) is cut in hard planes with
  `addCarving`: a list of stones, each the block its corners enclose, with `mirrored` halves and `splinter`s for teeth,
  horns and spines. Smooth forms are for what means no harm. `inPlanes` in `sculpt/planes.ts` cuts any sculpted
  mesh again the same way, broad planes or fine as it is asked. The dreadful is never the obvious emblem of its place,
  such as a demon's face, but something to look at twice: hell's great head (`props/screamingHead.ts`) is a real man's
  life mask with its jaw dragged down.
- `props/machineOrgans.ts`: what every sick machine of the works is put together from: motors, bellows, hoses, flanges, valves,
  cut pipes that crowd like barnacles (`drawPolyps`), vessels swollen and beaten out of shape (`drawTumour`) and a main
  burst from inside (`drawBurst`). **Each is a true part of some machine, joined where nobody would join it.** No weapon,
  no spike, no claw, and no horn for a head: they are ill, not armed.
- `props/growthProps.ts`: that sickness come up out of the ground: a growth of mains and vessels (`addGrowth`), an arch of them
  over a way (`addMainsArch`) and a lung that still fills (`drawLung`).
- `props/titan.ts`: the giant of the yards, never one machine, down on its knees with one arm in the ground.
- `props/brokenMachine.ts`: machines run together out of those organs, no limb the match of its fellow, one eye still lit. A `MachineHold` says how one holds itself, so the statue on its plinth, the wreck on the ground and
  the one that gets up are the same shape. `heldAs` puts one in the pose of a person.
  They stand as the statues of the works and its yards.
- `elements/worksLights.ts`: the light of the works, always in hard shapes: `addTaskLamp` hangs a narrow cold cone over whatever is
  being made, `addFloorLamp` aims a caged lamp up from the floor, `addSootyWindow` and `addSootyRoofLight` let day through
  half-painted glass in a beam, and `addFloorGrate` lays a grating, dark or with fire far under it.
- `props/plantBlocks.ts`: `addPlantBlock` fills a block of any size and height with one kind of plant (gears, rams, a boiler,
  manifolds, cabinets or a blower), solid to the way beside it, to build a warren out of machines.
- `props/tenementProps.ts`: what a block of flats shares: the lift in its cage, letter boxes, a pram, the corner shop's shelves,
  chillers, counter and strip curtain, a drum of washing still turning, and the sash windows of the light court.
- `props/cellProps.ts`: what a cell of the megastructure is lived in with, cast in its concrete: a bunk, a counter, a table for two.
- `props/houseProps.ts`: what only the empty houses have: a stone sink on brick piers.
- `props/assemblyProps.ts`: `addAssemblyLine` runs unfinished machines along a belt between hoods and a press, and
  `addOverheadLine` carries more of them by overhead. `drawLineShafts` and `gearTrain` in `machineProps.ts` turn under a roof.
- `props/junkProps.ts`: what heaps of scrap are made of, each thing told apart: washing machines, engines, crushed
  cars, gears, springs. All of a chunk's junk and wrecks wear one old paint (`wreckPaintOf`), so they are one draw.
- `props/statueManners.ts`: the manners each place carves its people in, from hooded to stacked of blocks
  (`design/AGENTS.md` § Each place's own statues). `drawMannered` draws one, and `addLocalFigure` stands a person of the
  place in a room.
- `ChunkContext.wallIn` does one room's walls out in a material of its own.

What the zone builds has its arrises rounded as `form.edgeRadius` asks, so a hall reads as soft plaster, worn
stone or eased concrete rather than cut card:

- the jambs of bare openings, edge walls' wide ones and those in `buildInteriorWall`, round into their reveal
  from sill to head (`JambRounding` in `walls.ts`); a door's jambs stay square, cased or bare;
- square columns, gallery and deck piers and the baths' tiled pillars are drawn with
  `MeshBatcher.roundedPillar`, an upright box whose four vertical edges round off.

Nothing made is quite sharp, so the furniture of every zone has its edges eased by a centimetre. Where a
place's furniture is moulded rather than cut, `form.propEdgeRadius` eases them further:

- the baths' tiles and timber;
- the offices' laminate desks and cabinets;
- the hotel's polished wood and upholstery, and the palace's gilt and marble;
- the furniture store's showroom pieces, and the home's own furniture;
- the arcade's moulded cabinets, booths and counters.

Every box a prop draws inside its frame, with all its faces showing and none thinner than 4 cm, is cut back at
its edges, and light rolls over the cut as over a rounded edge (`MeshBatcher.box`). That costs 44 triangles
instead of 12, so a chair's slender legs and slats stay sharp, and at the low quality preset every box does.

Soft things are drawn soft (`elements/soft.ts`), each from where it stands in the chunk rather than from the
room's stream, so drawing one moves nothing else:

- `drawCushion`: a pillow or cushion that puffs out between the seams round its edge, its corners standing
  out; it takes the same centre, size and turn as `MeshBatcher.orientedBox`, and puffs along its thinnest size;
- `drawDrape`: cloth over a level top, a bedspread, a tablecloth or a towel over a rail, rounding over the
  edge and hanging down the sides it is given in folds that deepen towards a wavering hem.

Outdoors, a zone's `form.facade` dresses its edge walls as the fronts of buildings (`elements/facades.ts`).
The straight run of each wall is cut into houses a few metres wide, and one house stands over the opening,
its way through under it. Each style draws its houses in the wall's own frame (`facadeSite.ts`):

- `souk` (desert): whitewashed and mud-rendered houses, arched doors in rings of alternating stone, shutters,
  grilles and mashrabiyas, crenellated or beamed parapets, and domes or towers where a roof lies beyond.
- `fair` (the fair and the night fair, and the park where it meets a hall): the backs of booths, big-top
  flanks, a scenic railway's trestle, ghost-train fronts, painted scenery and gateways (`fairFacades.ts`).
  Only the night fair's bulbs burn, on one beat, and in the park ivy
  (`facadeIvy.ts`) has taken some of them.
- `city` (night streets): blocks of flats over shops (`cityFacades.ts`): brick tenements dressed in stone
  with iron fire escapes, rendered fronts with balconies and shutters, and post-war blocks of ribbon windows.
  Their shops are lit, dark or shuttered, a sign of glyphs over each and a neon blade sign here and there.
- `backs` (back alleys): the other side of those blocks, in common brick and stained render. Small, uneven
  windows are barred, bricked up, boarded or frosted, over concrete lintels. Extract vents, slung cables and
  rust streaks run across them, under a stepped or scuppered parapet. The alley's own pipes, fire escapes,
  units and back doors stay where the room hung them, and the front begins above the doors.

- `slab` (the neon rain): the megacity's blocks (`slabFacades.ts`), after the tong lau of Hong Kong: an arcade
  of pilotis and roller shutters at the foot, then storeys 3.1 m apart, each marked by a slab edge, with
  grilled windows, caged balconies, grids of air-conditioning units and laundry poles. Bays stand a little
  proud of one another and drainpipes run down the joints. Some blocks are of another order (`slabOrders.ts`, `orderOdds`):
  capsules bolted on with a round window each, storeys that step out as they climb, or a front worn inside out, with
  its lift, ducts and braces on the street. Whatever stands proud keeps within `slabReach`.
  The arcade (`slabArcade.ts`) has open shops with their goods lit, stair doors with rows of bells, niches of vending
  machines and shutters, a lit fascia over each, and bills, meters and lamps on its pilotis. `addWindowRows` draws the same front on the blocks
  the rooms build inside a chunk.
  The rooms of the neon rain put up blocks of their own as well (`archetypes/megablockKit.ts`), with small shops
  at their feet (`props/shopFronts.ts`). A room that covers a side with them adds it to `context.builtOver`, and
  that side gets no front. Their signs (`props/neonSigns.ts`) are motifs and characters in no alphabet. A chunk
  draws all its glowing parts at once however they blink, so a sign costs its triangles, and its lamp until the
  chunk's signs have lit `mostSignLamps`.
- `estate` (the empty lots and the overgrown park): large-panel blocks (`estateFacades.ts`), after the estates
  built from Berlin to Pripyat. Every bay is one width: a room's window, a kitchen's pair, a stack of balconies or a
  stair with its door at the foot. The wall itself is the panel, tarred joints drawn on it, or floor slabs showing
  between brick, so a front costs few triangles.

- `plant` (the burning yards): never a wall, but the face of a mountain of plant (`plantFacades.ts`). Furnace doors,
  manifolds and shutters stand at a body's height. Over them decks carry vessels, ducts, hoppers and tanks, tier on
  tier, up to `plantHeightAt`, the same from both sides of an edge, and chimneys go up out of the top. Some of them rise
  in clusters like spires (`spires`), a nave of them with its aisles and porch, into the smog. Afar, a
  stand-in draws the same heap's outline (`plantSteps`, `plantOutline`) in tiers that stand out by different depths, in the one
  cladding the real front has (`plantCladding`): colours picked tier by tier read as a patchwork. Both hang the same lamps
  (`plantLamps`), or every light in the works would jump as the player came up to it. It goes down to the ground, or the
  bare wall behind would stand as a pale slab before the chimneys past it. Over `nearHeight` it is drawn coarser and without rails.
  `drawPlantFace` dresses any other flank the same way, as those of the mountain a yard is built round
  (`props/plantMountain.ts`). Round an open yard it stands no higher than the roof behind it (`plantLimitOf`).
  Where the works come down to the sea, they show this face to the beach in place of the shore's own wall (`design/fronts.ts`).

- `suburb` (the back gardens): the backs of houses (`suburbFacades.ts`), each in its own brick or render under
  its own gable or slope of tiles, with a back door, a kitchen window, bedroom windows and a chimney.
  The villas of the estate among them are whole houses of their own, not fronts on a wall (`villas.ts`, and
  `estateHouses.ts` and `estateLateHouses.ts` for those that are not villas).
- `garden` (the Japanese gardens): a white plaster wall between dark posts under a little roof of tiles
  (`gardenFacades.ts`). Between two gardens it stands no higher than that (`edgeWallHeight`); before anything taller,
  bamboo shows over it. Wherever a glasshouse stands beside open ground, it shows its own front in place of the zone's
  (`addGlasshouseFront`), the evening in its panes.
- `seawall` (the shore under a menacing sky): the great wall against the sea (`seawall.ts`). Blades of its own concrete grow
  out of it, starting over anyone's reach, some ending in a spike over the crest, with black slits between them. One function
  draws it built and from afar, as `rooftops.ts` does its broken crest.
- `minster` (a cathedral standing in a wild place): the wall itself is of the cathedral's own stone (`wall: 'ownStone'` in `design/fronts.ts`), with
  buttresses rising into pinnacles, pairs of lancets, a few of them lit, a steep gable over each bay and now and then a spire
  (`minster.ts`). Its buttresses only reach their full depth over anyone's head (`tests/minster.test.ts`). One function draws
  it built and from afar.
- `gable`: the side of the next house where one has been pulled down (`gableFacades.ts`), wallpaper over wallpaper with the
  slant of the stairs. A room asks for it over its zone's own fronts (`context.frontStyle`).
- `farm` (the downs and the corn): barns and cottages (`farmFacades.ts`), never lower than the wall behind them,
  with gables and slate or iron roofs running back over it, hayloft doors under hoist beams, lean-tos and ivy.
  The downs build mostly in stone, the corn in boards. A side with a hedge bank or corn border gets no front.

- `court` (the courts in the middle of buildings): every bay the same all the way round, in the brick, stone or glass of the
  building they belong to, some windows lit (`courtFacades.ts`). A new kind of court adds one front to its table. A building
  that stands in the wild wears one of them too, by what it is (`wildFronts`). Two
  have no windowed wall (`yardFronts.ts`): a multi-storey car park, its decks standing 0.95 m out from the wall overhead
  and as high as `deck.levels` whatever the wall behind does, and the blind brick back of a club. The car park's helix
  is `carHelix.ts`, with nothing on it to walk on.
  The garden department and the storm channel have walls of their own as well (`groundFronts.ts`).

- `lodge`, `cabin`, `temple`, `store` and `office`: buildings that stand in a wild place (`design/fronts.ts`), as high as that table says. No
  crag rises along such an edge, no corner beside it is rounded, and a roof runs on along the next chunk of the same
  building, or ends in a hip or a gable where it stops (`FacadeSite.endOf`):
  - a great hotel in the snow, stone under a steep roof with dormers, and a bath house of logs (`lodgeFacades.ts`);
  - a temple in the desert (`templeFacades.ts`), its wall leaning back in the stone its halls are cut from. Over each hall
    the open ground before it raises two or three terraces, near and far alike (`templeRoof.ts`), clear of every ceiling
    under them. An amber hall whose ceiling goes higher than its zone's needs a casing there, as the stepped atrium has;
  - a furniture store and a block of offices in the farmland (`boxFacades.ts`).
  - From too far off to be built, such a building is a box in its `facing` (`standIn.ts`), with the windows `farFronts.ts` gives it.

A building to walk through that stands among the streets or in the neon rain says what it is over its way in, and
never in words (`elements/entranceSigns.ts`): a hotel's canopy of bulbs, one red tube round a club's door, bulbs
running round an arcade's, a height bar and an arrow down at a car park's, a chair drawn in one line at a furniture
store's, a lit fanlight over the door of the flats, by night and in the waste ground, two white globes and a
lozenge at the way down to the metro. A new kind of building among them (`design/precincts.ts`) gets one sign of its own there, with one lamp.

The player's home has an outside only over the clouds, and draws it itself (`elements/skyGallery.ts`): a long low white
gallery of blind arches under a pitched roof, a gable at each of its ends, and a hull tapering away under it. Over hell on
earth it is of black rock and its arches are pointed. The sky beside it raises no wall there (`isAloftEdge`), nor
on a closed side whose neighbour lies far below, where the wall would hang in the air. The gallery says nothing of the
home inside, and must not come to look like a house: nobody is shown where the player lives.

The souk's houses are long abandoned: render flakes off, windows are boarded, shutters hang
from one hinge. The city's are lived in still: a light on here and there behind a curtain or a blind, and
a lit shop lighting the pavement in front of it. A façade draws from a stream of its own, after the room is furnished. Anything jutting out goes only where
the floor in front is free and the wall is not taken (`mountOnWall`). Nothing it adds collides.

Indoors, things hang on the edge walls (`elements/wallDecor.ts`, `wallHangings.ts`, drawn with the parts in
`hangingParts.ts`). **A hanging draws only inside the stretch of wall it takes** (`coverOf`), so the
arrangements in `design/hangings.ts` can hang things a hand's breadth apart. `tests/wallDecor.test.ts`
checks every kind, tilted and in its every form. A hanging from a nail turns about its middle when hung
askew; one screwed to the wall (`fixed`) never does.

Walls are worked last, once the oddities are in and before the shell goes up (`elements/wallWorks.ts`):
bands, stripes, papers, sprayed names, murals, windows and arrows, all but flat.

- **`wallFacesOf` finds the bare wall** (`elements/wallFace.ts`), on the edge walls and on both faces of the
  room's own walls. It reads what the room has really drawn on and before each face, so nothing lands behind a
  locker, over a board or on a pane of glass. A wall no one can walk up to takes nothing.
- **Take the stretch you draw on** (`takeSpot`, `take`), so that nothing else goes up there and the mouldings
  stop short of it.
- **Bands on the edge walls wait for the shell** (`ChunkContext.wallBands`), which sweeps them round the
  room's corners once it has planned them.
- **A stain takes nothing** (`layStain`): it lies on the wall under whatever goes up later, runs into the corners, and thins
  out by `covers` along its height and at its ends. It asks `isBare`, not `isFree`, so it goes on behind a lamp.
- **Cut pieces from a sheet** (`sheetPiece` in `hangingParts.ts`), so that a dozen posters cost one draw.
- **What reads the drawing must come out alike at every quality**: it is read in steps of 5 cm, so the flats a
  curve is cut into do not matter.

On the rock of a cave, `paintRock` (`elements/rockArt.ts`) lays a picture over every bulge.

Rooms are not limited to walls along the grid. `elements/` has the pieces for curves, diagonals and many
levels:

- `organic.ts`: walls along any path (curved, sinuous, slanted), slabs of any outline at any height (bridges,
  galleries, landings), shafts dropping out of sight, and guards (railing, parapet, glass, a lip of rock)
  along any edge, sloping with stairs. A slab and a lip of rock may be hewn (see Caves).
- `stairs.ts`: straight flights in any direction (floating or solid, optionally wading into water),
  switchbacks, spiral stairs round a post or a well, and stairs winding down the walls of a shaft. Each
  zone's kinds of stair are chosen in `design/stairLooks.ts`.
- `stairForms.ts`: the signature forms, each built by one kind of place only: strata, vertebrae and hovering
  slabs in the megastructure, rows of lit ports in the mainframe, drawers in the furniture store, bones in the catacombs, toothed racks in the works,
  patches of scrap in the burning yards, steps whitened at both ends in the flats and painted steps worn to
  the wood in the empty houses. They are drawn in `stairFormsBuilt.ts` and `stairFormsOutdoors.ts` with the pieces of `stairFormKit.ts`. A form adds only to
  what is seen: every flight keeps the plain treads a player walks on, and its trimmings reach no more than
  `formReach` past its sides.
- `spiralClimb.ts`: a spiral up to a raised opening, before a balcony along its wall or beside its end,
  landing on a quarter of slab that meets the balcony. It turns enough metres per turn that the landing
  clears the turn below, and so that its foot faces the way in. It counts as a solid stairwell with an open
  foot (`context.solidStairs`), so a floor plan built round it leaves the foot in corridor.
  - A spiral wound up against a round wall (`SpiralOptions.wall`: a drum, a round tower) has no guard along that
    wall, which stops a body by itself. A drum hangs a slim handrail on brackets there, in the metal or timber
    of its room's railings; where those are massive, such as a parapet, its wall stays bare.
  - A spiral's open edges are guarded in one curve the whole way round (`spiralGuards.ts`), in the manner of its
    room's guard: a solid band, a bent sheet of glass with no posts, or bent bars on a few posts far apart. Never
    rail a spiral step by step, which stands a post on every tread.

- `ramps.ts`: helical ramps whose turns pass over one another, and straight sloping flights and landings
  for a square ramp well.
- `ceilingPlant.ts`: what hangs under a ceiling on rods: rectangular and round ducts, jet fans, cable trays,
  sprinkler lines, bundles of pipes, conduits and loose wiring.
- `slides.ts`: a straight slide down from a landing, its bed between low walls. Its floor is too slick to
  stand on (`addSlideFloor`): whoever steps onto it slides down to its foot, faster the steeper it is.
  Its walls stop a body in short stretches, so a way may cross over or under a long slide.
  A slide longer than a room is drawn a stretch to each chunk (`within`), the stretches meeting at the borders.
- `skyBridges.ts`: the kinds of bridge that carry the ways over the clouds, fair and fallen, each with its deck and rails.
- `roundTower.ts`: a round tower with a stair winding up against the inside of its wall, from a doorway at its
  foot to a gap at its head where a bridge leaves it, tall windows between its piers.
- `rotunda.ts`: round rooms, or polygons of `sides` faces, with gaps facing the chunk's openings, and domes with an oculus.
- `pool.ts`: pools sunk in the floor, square or round. A room may ask for a pool of another shape
  (`shape`, drawn in `poolShapes.ts`), always inside the rect it gives. Half the time it is a box, its
  corners rounded a little or a lot, or one corner left out as deck so the water turns an L. Otherwise it
  is drawn freehand (`poolOutlines.ts`): ends rounded off into half circles, round bays swelling out of a
  side or an end as in a hotel, two basins joined at a waist like an hourglass or a dumbbell, or a kidney.
  - A freehand pool is a distance field traced column by column along its length, so it is one run of water
    across any column; its coping is the outline pushed outwards.
  - Either kind may be shallow by the steps and slope away to the deep. The walls its steps and ladders
    stand against stay straight; a shape that loses them is drawn again.
  - Over the waist of a long hourglass a little bridge often arches from deck to deck, railed as the room
    rails its stairs.
  - Everything inside the hole cut for it, coping and deck, can be walked on (`tests/pools.test.ts`).
- `puddles.ts`: water standing on a floor, a blob whose edge wanders in and out with a drop or two beside
  it, its shape drawn from where it lies (`addPuddle`). Every puddle, spill and drip is drawn with it.
- `dais.ts`: low rounded platforms a step or two up, from a superellipse swelled into lobes. The top is
  registered with `context.standOn`, so a prop placed on it stands at its height (`standingHeight`).
- `basement.ts`: digs a storey under the whole chunk, with the slab above, a railed stairwell and a flight
  down. The archetype then builds the room below in a lowered frame.
- `levels.ts`: balconies under raised openings, stair towers of stacked switchbacks, galleries tier over
  tier, and outdoor terraces with their retaining walls. A terrace's railed flight or stair tower goes where
  it keeps clear of the other terraces and their stairs, with room to step off its foot (`addTerraces`);
  a terrace before a door runs further along its wall where that makes room. A raised opening is
  guarded past the end of its terrace, since nothing leads out of a corner between two of them (`guardPastFloor`).
  A tower's landings between
  floors stand in a recess under the terrace's top. In a style that is `hewn`, the towers and balconies are
  left in the rock: rock under every flight and landing, down to the floor, with aisles kept open to the foot
  of a tower that stands out in the room.
- `wallGallery.ts`: one gallery round the walls to every raised opening, with short flights between them and a single
  stair down, or two where one does not fit. It takes the place of a stair to each where those cut one another off (`design/archetypes/AGENTS.md`
  § Rooms on more than one level).
- `carvedStairs.ts`: stairs cut into the room's mass rather than set before a wall. A flight climbs in a lane
  between the wall and a solid cheek, under a coping, to a landing that is mass all the way down. The cheek
  rakes a parapet's height over the steps, or closes over them as a tunnel that looks into the room between
  piers. It tries these in turn, and leaves the opening to a tower where none fits:
  - a course winding down round the walls (`carvedCourse.ts`), at an easy pitch, then as steep as old stairs
    cut in stone. It turns in the corners, passes over doorways as deep portals through its mass, and lands
    before every other raised opening it meets;
  - a flight that doubles back on itself round a spine;
  - in a room built round its climb, a flight out in the room, between cheeks, onto a bridge across to the
    opening.

  A cut stair keeps off the floor before every raised opening it does not reach, where that opening's stair
  tower would stand. A hewn cut (`Carving.hewn`) leaves its cheeks and landings in the rock and makes no
  portals; a bridge is built either way.
- `podium.ts`: a platform of solid mass up a run of broad steps (`addPodium`), square and stepped along the
  sides it is open to, or round and stepped all about. Things set down on its top stand at its height, and
  `addColumn` stands on it with `between`.
- `galleries.ts`: a balcony along chosen walls of a tall room, guarded along the well's edge, on piers,
  reached by a switchback.
- `decks.ts`: a deck-access block. It has a building mass against one side, with open walkways stacked along
  its front, an optional passage through the ground floor, and an outside stair to the first walkway.
- `descent.ts`: the passage from the foot of a shaft to the neighbour below.
- `windingShaft.ts`: a hole broken through a floor, its walls bulging, a ledge of rock winding down against them behind a
  broken lip. No floor may run on under ground that is walked on, or whoever steps there drops to it (`footing` in
  `ramps.ts`).
  `addPillarShaft` leaves rock standing in the middle of the hole, and winds the ledge round that.
- `roundWell.ts`: a stair winding down the wall of a round well, round an open eye.
- `breach.ts`: a floor or an edge wall broken round something gone through it by force, dished in or heaved
  out (`addFloorBreach`, `addWallBreach`). See `design/AGENTS.md` § Dreams and oddities.
- `crossings.ts`: a line that runs on through the wall from one place into the next, each room laying its own half.
  See `design/AGENTS.md` § What leaks through a doorway.
- `sweep.ts`: a chunk of solid mass with a way swept through it, curving or slanting between its openings
  (`buildSweep`). The way is a distance field over the floor. Its walls are traced along the field's zero
  line on a 20 cm grid, shaded smooth along curves and broken sharp at corners, so any curve or angle comes
  out clean. Out of doors the mass is roofed and windowed as blocks of buildings (`windowsAlong`), and where
  an edge stands open it shows the neighbour a face of its own.
- `tunnel.ts`: the same way lined to a cross-section instead of walled square (`buildTunnel`). The section
  (`tunnelSections.ts`) is points of `[metres in from the way's side, height]`, and how deep a spot lies in the way
  says where on it the lining is, so it follows any bend or fork without a gap, and domes up over a hall. A tunnel
  opens in the back of a square porch inside each doorway, which leaves the door room to swing.
- `tunnelFittings.ts`: pipes, cables, trays and handrails that follow a lining round its bends (`runAlong`), and the
  ribs and rings of light round a tunnel (`addHoop`). `squareLining` lets the same runs follow a square way.
- `backlit.ts`: glass the sun shines through from somewhere unseen, on edge walls (`addBacklitWindow`,
  `letDaylightIn`), on any wall line (`addBacklitPanel`) and overhead (`addBacklitCeiling`). Each pane lights
  the room in front of it with daylight fill and marks it daylit.

### Each place builds in its own idiom

A spa stair and a megastructure stair must not be the same object in two materials. Besides the plain
forms any builder uses, stairs, guards, columns and lamps have pieces that belong to one kind of place:

| Place | Stairs (`stairs.ts`) | Guards (`organic.ts`) | Columns (`structure.ts`) | Lamps (`lighting.ts`) |
| --- | --- | --- | --- | --- |
| Megastructure | `monolith`: solid steps between massive cheeks, a seam of light along each cheek and under every riser | `seamed`: a thick parapet with a line of cold light along both faces | `pylon`: a stepped footing, a seam of light up each face, a haunch spreading into the slab | `halo`: a ring of cold light on three wires |
| Spa, Tiled Dream | `bullnose`: nosings that round over like a pool's edge | `tube`: one thick polished tube on far-spaced posts | `round` (spa) | `globe`: an opal globe under a cap |
| Night pools, arcade, Neon Rain | | | | `rod`: a glowing rod between two caps, pool-blue or neon |
| Sauna, woods, fair | `slatted`: treads of spaced slats like a bench | `timber`: square posts, a broad handrail and a middle rail | | `slatted`: a box of wooden slats (sauna); `lantern` (woods) |
| Palace, hotel, amber halls | `curtail`: nosed steps on a bottom step swept out round both ends | `balustrade`: turned balusters between a plinth and a broad handrail | `round` and `square`, under a plaster capital | `lantern`: glass between corner posts under a roof |
| Concrete halls, car park, offices | | | `bare` and `shaft`: square and round cast shafts from floor to slab | `drum`: a cast or fabric drum over a diffuser (halls, offices) |
| Back-of-house, streets, alleys, sewers, caves | | | | `enamel` shades and `cage` bulbs |

Besides those stairs, nearly every place has signature forms no other builds (`stairForms.ts`).
Each zone's stair looks are in `design/stairLooks.ts`, and its pendant and bulb in `design/lampLooks.ts`. **No
two room recipes of a zone share a stair** (`design/tests/stairLooks.test.ts`): a recipe's seat among its zone's
recipes picks its form and finish, then its guard, then how it turns (`seatedLook`). A new form for a zone goes
in the registry and in that zone's looks. A room keeps one stair look, and every guard it leaves to the builder, naming neither a style nor a material,
takes that look's guard: its balconies, bridges and pool edges are railed as its stairs are (`guardFor`).

Doorways and windows follow the same rule. Each zone hangs its own kind of door (`design/doors.ts`, the
leaves in `elements/doors.ts`). Each frames its doorways and windows alike, in one of the styles of
`design/openingLooks.ts`:

| Style | Doorway casing (`elements/casings.ts`) | Window surround (`backlit.ts`) | Where |
| --- | --- | --- | --- |
| `architrave` | moulded, on plinth blocks under a corniced head | a moulded surround round small panes | hotel, palace, home |
| `steel` | a pressed-steel frame | slim mullions and a transom | offices, shops, the city |
| `tiled` | a band of tile rounded over at its edges | the same band | the baths and the Tiled Dream |
| `timber` | plain boards under a head board | a timber cross | the sauna, the land, the fair, the caves |
| `stone` | a broad flat surround under a lintel | the same, over a projecting sill | amber halls, desert |
| `lintel` | a bare reveal under a heavy cast lintel | a deep box under the same lintel | concrete halls |
| `seam` | a bare reveal lined with cold light, a lit line above | a deep box lit along its head and sill | megastructure |
| `reveal` | nothing but the bare reveal | a deep box | sewers, canyons |

So does the furniture every place shares. Each zone has its own odds of each kind of bench, chair, table
and desk, and its own woods for bench seats (`design/furnitureLooks.ts`):

| Piece | Kinds | Their own places |
| --- | --- | --- |
| Bench (`props/spaProps.ts`) | `slats`, `slab`, `mesh`, `changing`, `monolith`, `log`, `park` | changing benches in the baths; a split plank on stumps (`log`) in the woods; iron-ended `park` benches at the fair and in the streets; a cast block lit along its foot (`monolith`) in the megastructure |
| Chair (`elements/surreal.ts`) | `joinery`, `rustic`, `gilt`, `stacking`, `cantilever`, `block` | `gilt` and velvet in the palace; steel-framed shells (`stacking`) in offices, shops and the city; tubular `cantilever`s in the concrete halls; a cast `block` in the megastructure; a ladder back (`rustic`) out of doors |
| Table legs (`props/homeProps.ts`) | `square`, `turned`, `trestle`, `panel`, `tube`, `plinth` | `turned` in the grand halls; `trestle`s out of doors; steel `tube` in offices and shops; a cast `plinth` on a seam of light in the megastructure |
| Desk (`props/officeProps.ts`) | `pedestal`, `twin`, `panel`, `teacher`, `tube`, `console` | a wooden `teacher`'s desk in the grand halls; a cast `console` lit along its front in the megastructure |

A new zone gets looks of its own in all four files. Where none of these suits it, give it a form, guard,
column, fitting, leaf, style or piece of its own here rather than reusing another place's signature.

Natural things are never boxes or plain uprights. `elements/nature.ts` builds these kinds of form:

- limbs that bend, taper and wander out of round (`addLimb`, `wanderingPath`);
- lumps of rock that bulge, dent and break off flat (`addLump`);
- clumps of leaves: a small dark core under sprays of leaves, each spray a `cutout` card lit as if it faced
  out from the heart of its mass, so a crown shades as one soft body and its edge breaks into leaves
  (`addLeafClump`);
- leaves with nothing solid in them, which the sun finds its way through (`elements/vines.ts`): a crown or a bush
  (`addLeafMass`), a roof over the poles of a pergola (`layVineRoof`), a curtain down a face of rock (`hangCurtain`) and a
  strand (`addStrand`). What each is of is an entry in `creepers`. Prefer them wherever a plant is seen from close by or from
  under it, since a clump's dark core shows there;
- drooping, ragged tiers of spruce boughs (`addSkirt`), feathered with fronds of needles hanging past their
  rims (`addBoughSprays`).

Sprays and fronds draw from a stream seeded by where they hang, so they leave the room's own stream alone.
A tree may stand bare (`TreeOptions.bare`): its crown is twigs, and a spruce's tiers are grey boughs.

Trees, logs, stumps and stones in the forest are made of them. A willow's limbs arch out and bow over,
hung with curtains of strands, each a pair of crossed `cutout` cards of hanging leaves (`willowStrands`).
Grass grows in tufts of crossed cards, each card one clump of blades fanning up from a tight root
(`grassTuft`, a `cutout` material), a sward in short wisps of two cards, and moss in low mounds
(`props/groundCover.ts`). Canyon walls are lofted through wavering, noise-displaced rings,
undercut at the foot and overhanging or stepping back as they rise (`addRockMass`, `elements/rock.ts`).

### Borders in place of walls

Open land of a zone with `form.border` has no walls toward a neighbour under the sky (`borderOf`,
`elements/landBorders.ts`); toward a building it keeps its wall. A `hedgebank` is a grassy bank with a
drystone wall and a hedge, low enough to look over. A `flowerbank` is a long round bank of turf, thick with the flower of its field.
`railings` are spear-tipped bars on a low coped wall, seen through into the mist. A `cliff` draws nothing: the canyon's rooms fill
their own edges with rock, so between two of them only the collider stands, and the rock runs on.
A `terraceRail` is a zigzag iron railing at the edge of a terrace, and stands only where `endsInRail` (`design/cliffs.ts`) says so: crags close
the other edges.
`slagbank` is a low bank of slag round the open yards of the works, and `mire` a bank of mud with roots out of it. **Such a bank is
the ground itself** (`bankLift` in `design/groundBanks.ts`), never a thing two chunks each draw half of: one slope for both
chunks beside it, for their stand-ins and for the feet on it, slumping where a way goes through. Only before land that is no
swamp, whose own border stands there, is a bank of mud drawn on the swamp's side alone (`drawMireBank`). A new kind of bank
is an entry in `bankForms`. **Anyone walks over a bank between two swamps**, which has no collider, unless it is all that keeps the
two apart (`ChunkEdge.isSheer`): that one stands higher than anyone and as steep as a wall (`sheerMire`).
`corn` is a stand of corn. All the others stop a body as a wall does, and nothing is hung on them (`mountOnWall`). Corn (`elements/corn.ts`) shows whole
plants along every face, in two ranks: a jointed stalk, dead leaves hanging at its foot, green ones arching out over the
way, a tassel. Behind them stands a painted rank too thick to see through. Nine plants of each kind are grown once and set
turned, leant and scaled. They show only from near by (`mesh.within`), since the haze and the painted rank stand for them
further off, and draw from a stream of their own (`cornStream`). Round a clearing, where a long face stands in view at
once, `isSparse` sets them further apart. Much thinner than that bares the painted rank.

**Nothing in the corn may look like a wall.** Its colliders keep to a grid, but the plants follow lines smoothed out of it
(`elements/cornOutline.ts`), which slant, round their corners and wander. The painted rank bends along the same lines, is
lit the same whichever way it faces, is dark between bright leaves and ends in litter at its foot. A smooth or evenly
coloured one shows as a curtain. The corn grows taller and shorter over a few strides (`cornGrowthAt`), so no stand has a
level top. No edge between two fields is left bare, as that draws the grid of chunks: `plantCorn` plants right over it but
for the crossings both sides agree on.

### Crags

Open land of a zone with `form.crags`, as the forest is, has living rock where its edges close
(`raiseCrags`, `elements/crags.ts`). It replaces the edge wall wherever crags stand on both sides and no door hangs:

- a ridge runs along each closed edge, split by a cleft or pierced by an arch at its gap, and now and then a stack
  stands at a corner where all four edges are open;
- a room may fill itself with rock round its ways (`mass`), tunnel through it (`tunnels`) and stand stacks of its own;
- A room may fill itself with rock (`CragMass`) and bore ways through it (`Tunnel`). A `low` one is passed crouched. `against`
  names the sides the rock runs right up to, broken off rough before an open one, so that nobody gets by behind it.
- `plantCrags` roots conifers and ferns on the crowns, out of reach, and in the winter dead trees and bare birches.

Rock sculpted as a solid is laid by `layRock` (`elements/rockFace.ts`), split along its facets, crags and cliffs alike.

**The carved cliff** (`elements/carvedCliff.ts`) is one solid from the brink to the water, worked out in world coordinates, so the
rooms along it raise the same rock at their border. It stands out over the stair above head height, and under the last leg
does as it likes. `raiseCliff` answers with a way to find the rock level with any point, for what grows on it or hangs down it.
The feet stay on the ground (`design/windingWay.ts`), never on the sculpted rock. Its houses are `props/cliffHouse.ts`.

**Something that stands across a border** is built by `context.acrossRooms`: every room it reaches into calls it alike, the one it
belongs to draws it, and each stops bodies by the part on its own floor.

**Rock near a border is made from the edges alone**, never from the room, so the chunks either side raise the same
rock and their meshes meet. `GroundInfo.corners` gives a chunk the edges beyond its corners for this. A room's own
rock gives way before an open side, so keep its tunnels clear of there: thin rock breaks up into holes.
`tests/crags.test.ts` checks that no crag shows an open back.

The ground of a room takes a shape of its own from `shapeGround` (`elements/relief.ts`): mounds, hollows, banks
along ways. It settles back to the land at the border. Shape it before the trails' props, and raise crags after it.

**Keep a hole in the floor at least 4 m from an open border**, or the ground there, which must meet the land next door,
stands above the hole's level rim and shows its bare edge (`borderMeters` in `terrain.ts`).

Snow and ice have pieces of their own: `elements/snowpack.ts` lays a blanket of snow on a roof or a stack and heaps
drifts against what stands in the wind, and `elements/ice.ts` lays frozen rivers and lakes, hangs icicles, freezes a
waterfall to a crag and opens a window of ice in the floor. Snow lying on everything else is the shader's work
(`materials/AGENTS.md` § Snow).

Caves are hollowed out instead (`carveCave`, `elements/caveHollow.ts`):

- The air of a cave is one distance field of chambers, passages, clearings over stairs and chimneys,
  roughened by noise laid out in world space (`elements/rockRelief.ts`). A cave's rock is `broken`: split along its joints
  into blocks, cut by gullies, stepped bed by bed in low ledges, teats hanging from its roof. Hell's is `molten`: sagged in
  folds, run in runnels, blown with blisters and split where it shrank.
- **The relief only cuts rock back below head height**, but for slow swells, so the ways stay as wide as they were laid.
  Along the seams it is the same whatever the grain, since a cave and a hall of hell may share a mouth.
- The rock is meshed from it on a lattice aligned to the world (`meshField`, `sculpt/surfaceNets.ts`). Two
  caves side by side shape their shared mouth from the edge alone, so their rock meets at the border.
- However narrow a cave's door, a body fits through it: the grid that stops bodies at the rock leaves the
  doorway's floor open (`doorwaysOf`), and `tests/caveWays.test.ts` checks it.
- Trails make for the middle of a bridge, so a room with a crack keeps a way along each bank to the bridge's foot
  (`waysToBridge` in `cave.ts`), clear of rock and props. A chasm, a rope gorge and a lava channel all do.
- Over a hole in the floor (a fissure, a pool, an abyss) the air reaches down into it, so the hole stays open.
  `CaveOptions.rugged` folds the rock above head height into crags, leaving the walkable air as it was.
- A room may hew rock instead of building it (`hewRock`, `elements/hewn.ts`): stairs, landings, tower
  buttresses, balconies, rims and bridges. The cave melds that rock into its own after roughening it, lumpy
  and filleted into the walls, and keeps open the air over every step and landing, blended into the rock.
  Hewn stairwells get no clearing, and the cave lays no colliders over their ground: the steps stop bodies
  themselves, and a tower's rock at the floor stops them with colliders of its own (`stops`). Where no cave
  is carved, each piece is built as it would be.
- A carved cave hands back `roofAt`, `wallSpots` and `wallAt`, the rock's surface straight behind a spot at
  another height, which a sheet of lava pouring down a wall follows.
- Growths hang from every roof in clusters (`hangGrowths` in `cave.ts`) and stand at the foot of the walls (`growAtFoot`), cut
  from the room's own wet rock. `drawGrowth` in `props/rockProps.ts` seats a root on the uneven roof through `roofAt`. In hell
  they are blunt, bent and ringed, and tongues of set lava creep from the walls (`addLavaToe`).
- A pool with `tubes` (`addRockPool`) burns from under its water, its ripples running over the rock overhead. A stretch of
  caves keeps to one colour of tube (`litPool` in `cave.ts`).
- Hell's rock is carved the same way, and its lava lies brim-full in a fissure (`addFissure` with the `lava`
  material and a `surface` just below the floor) whose lip is a rim of rock that no one steps over, broken
  only where a bridge meets it. Its fires little and great, chains, cages, bones, thorns, cracks and rills of
  lava, and statues of the damned are in `props/hellProps.ts`. The damned are `figures.ts`'s `tormented` style in the poses `writhing`,
  `screaming` and `clawingUp`; `drawSunkFigure` meshes only the chest and arms, for one sunk in the rock.
  The molten (`drawMoltenFigure`) are the `melting` style from the thighs up, in `hellMolten`, a black skin split by fire.

- Every open fire and candle is drawn with `mesh.flame`, one card for each flame, in a `flame` material
  (`src/materials/AGENTS.md` § Fire). A great fire is three flames set round one another over a bed of `ember`.

The fairs have roofs and structures of their own (`elements/fairStructures.ts`): striped canvas peaked over
a room, walls of canvas with flaps, trusses of bulbs, a glazed iron roof with daylight through it, and the
coaster's track on its timber bents.

## Ruins and graves

- `elements/ruins.ts` builds broken Gothic masonry: `addRuinWall` lays a wall as bays (window, solid, door,
  gap) with ragged tops and a collider for each standing bay, `addRuinArch` and `addRuinPier` stand alone,
  and `addFallenMasonry` strews what fell. A room claims floor bay by bay, so a trail through it becomes a
  breach.
- The dead are in `props/catacombProps.ts` (candles, skulls, stacked bones, loculi banks and arcosolia in relief,
  sarcophagi, ossuary arches and chandeliers), `props/buriedProps.ts` (vault lamps, stalls, the robed dead who stand
  in them) and `props/recumbent.ts` (the stone sleepers on tomb lids), and the graveyard in `props/graveProps.ts` (headstones, monuments, iron fences, yews, a
  lych-gate, mausoleums, pews). A catacomb burns at most 11 candles a chunk (`candleBurns`, in
  `design/archetypes/catacombKit.ts`), so its fire lights stay inside the budget.
- An open grave and a family vault's pit are floor holes: a full-height collider closes each, so the pit floor
  is never a floor the walkability check expects to reach.

## Daylight and lamps

Skylights, sunbeams and backlit glass mark where the day comes in (`ChunkContext.addNaturalLight`). Lamps put
up after them mostly stay off where the day already lights the floor (`lampsOffAt`, seeded by where the lamp
hangs): `ceilingLightGrid` and `lightPlan` do this themselves, and hand-placed lamps ask `lampsOffAt`. So a
room lets its daylight in first and puts its lamps up after.

Once the shell is up, small lights go up in a dark room wherever none is in sight (`design/AGENTS.md` § A light in
the dark). `elements/lightsInSight.ts` finds what can be seen from where.

## Things coming apart

`sculpt/propDecay.ts` works a dream's decay into whatever a prop was drawn with, in the prop's own frame:
melted, twisted, sliced, pixelated, grown over, stretched, bored through or doubled, partway along one of its
axes. `MeshBatcher.withDecay` applies it to everything drawn inside it, and `ChunkContext.withFrame` decides,
for an outermost frame, whether the dream has got at the prop (see `design/AGENTS.md`).

## Nature turning

`elements/overgrowth.ts` holds what nature turns into where the world frays (see `design/AGENTS.md` § Where
nature turns). Its pieces draw in the current frame, and those on a wall in a frame whose x runs along it,
y up it and z out of its face:

- mould: patches cut from a sheet of four real kinds, laid over one another flat on a wall (`addMould` in `elements/mould.ts`,
  which grows the algae of a waterline too);
- cushions of lichen on any surface (`addLichen`), flowers of many kinds on one plant (`addHybridFlowers`)
  and crystal shards (`addCrystals`);
- roots creeping up a wall (`addCreepingRoots`), a bough out of one (`addBoughFromWall`), roots heaving
  through the floor (`addRootHeave`) and a body sunk into a wall (`addBodyInWall`).

`drawTurned` works one turn into a natural thing, and `drawRipened` what it began with and what it has turned to since, each
part from a seed of its own, so that none moves or goes as the rest grows. Wringing, swelling and doubling are the props' own decays.
Blooming, lichen and crystal go through `MeshBatcher.rework`, which hands back what a drawing left, one part
per material, in the frame's own coordinates. The turn spreads points over it for flowers, lichen or shards,
and turns crystal whatever lies below a line part way up.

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

## The club's lights and crowds

The clubs' light moves by stepping, with no animated geometry (`props/clubProps.ts`). The behaviours in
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
- **Stages** (`props/clubStageProps.ts`): podiums, hung cages and pens of chain-link, mirrored ceilings and columns,
  rings and fins of light, and an island club's daybeds. A lamp whose light nothing shows is left out: many
  overlapping lamps cost more of a frame than the props they stand by.
- **Glare.** Some rigs are there to dazzle: blinders that flash four lamps in the eyes (`addBlinder`), a
  mirror ball bursting into beams (`addMirrorBall`'s `burst`), jets of CO2 lit from inside as they fire
  (`addCo2Jet`), ceilings of LED dots rolling with colour (`addLedDots`) and chevrons of light bars chasing
  down a ceiling (`addLightBars`).

Dancing crowds are statues in four poses (`dancingUp`, `dancingSway`, `dancingTwist` and `dancingHands` in
`props/figures.ts`), cast in black lacquer and meshed coarsely (`addFigure`'s `crowd`: `loose` about 2,400
triangles a figure, `packed` fewer), so a crowd fits the budget. A hall scatters them with `dancersIn`, and the
mirror maze stands a symmetric dancer either side of a slab as its reflection.

Others do not dance: they watch whoever comes (`addWatcher`), arms crossed, whispering behind a hand, pointing,
filming on a lit phone or drinking (`watchingPoses`). In a room packed wall to wall, only the front row is
drawn `packed`. Those behind it are `behind`, meshed coarser still, and neither has fingers.

Dancers who have run together are one sculpture each (`props/fusedBodies.ts`): figures' bodies set down
turned and moved (`placed` in `sculpt/sdf.ts`) and melted into one. Each form comes in three shapes, cached
by name, and a whole `throng` of eight costs about what four dancers standing apart do.

## The statue of the dreamer

One statue is always the same person: someone of no clear age or gender, a little taller than the player, hooded and
barefoot in a coat a size too big (`props/dreamer/`). It is slate cut into hard planes and come apart along clean cuts,
its pieces slid out of line, as if seen at several moments at once. **Only its hands and feet are lifelike.** Only the
house draws it, in the garden of its estranged ending (`design/AGENTS.md` § The exit and the house), and
none of its poses are among those the world's own statues pick from (`figures.ts`).

- **Poses** (`poses.ts`) place the hips, the neck, each wrist and each ankle, and say which way elbows and
  knees point. `dreamerBody` works out the joints. A new pose is a new entry in `dreamerPoses` and `poses`.
- **Which way to turn it.** It faces +z. `pointing` points to its own right, towards -x, so turn the whole
  statue to aim it. `lookingBack` and `facingWall` are meant to be met from behind, and `facingWall` lays its
  hands on a wall about 0.36 m in front of its origin. `sitting` and `grieving` need a seat about 0.45 m high.
  `fleeing`, `stumbling` and `reaching` are the only poses caught in flight, for the dark that takes it.
  `atDoorRight` and `atDoorLeft`, one the other mirrored, have a hand on a handle beside them, where `doorHandAt` in
  `world/doorPlaces.ts` says.
- **Stones** (`stone.ts`) are convex blocks. `stoneOf` takes the points round one and runs its small planes together
  into great ones, and `meshStones` bevels every edge. Set the points in the frame of the trunk or the head
  (`frames.ts`), so that they follow any pose. Fewer, larger planes look cut; many small ones look like a poor mesh.
- **Hands** (`hand.ts`) take a gesture, the way the fingers run and the way the palm faces. They are a little
  bigger than life, so a gesture reads across a dim room. Feet are in `foot.ts`. Both are solids, meshed finely.
- **The head** (`head.ts`) is a hood round a blank face of two great planes, one looking ahead and one away. **Never
  carve eyes, a nose or a mouth into it.** In the dark alone, two points of light show where eyes would be
  (`dreamerEyes`, lit by `rendering/StatueEyes.ts`), level with the floor and just clear of the foremost piece of the
  face, so that the gaze stays whole while the head does not. What it feels shows in the tilt of its head, its
  shoulders and its hands, so a pose has to say it all.
- **The coat** (`coat.ts`) hangs open to the knee in great folds, pushed out by a leg that strides, and lies along each
  thigh when it sits or crouches. Its studs, half belt, pocket flaps and cuff straps are what it is known by.
- **The same coat, empty** (`hangingCoat.ts`), hangs in dark cloth from the stand by the front door of the
  house (`addCoatStand` with `left: 'dreamerCoat'`), and nowhere else, unless the statue stands outside in it.
  Its folds are set down on their own, so **a detail added to the coat is added to both**.
- **Under the coat** (`clothes.ts`) are a hooded sweatshirt and straight trousers, turned up over the ankles. Nothing on
  them carries a mark or a word.

**Where it is broken says how it was met.** `DreamerState` (`slips.ts`) holds what has become of it, any of it together,
in any pose:

- **`wear`, from 0 to 1: run from, its body comes apart**, in three steps, each told from the last across a dim room:
  - first its head and chest slide further, and a slab below the waist is drawn out sideways, like a drawer;
  - then a second slab comes out at the shoulders, and a forearm that hangs at rest leaves its elbow;
  - at the last the cut across its chest stands wide open, and a slab through its shins is drawn out the other way.
- **`split`, 1 or 2: stared at, its head opens.** The crown lifts off its brow, then a slice of its cheek slides out.
- **`gone`, 1 or 2: passed by, its waist is missing**, and what is above it hangs over the gap.
- **`mended`: met kindly, it is drawn together**, its cuts still showing.
- **`piece`: only a piece of it** (`pieces.ts`), a quarter bigger than on the statue so that it is not taken for litter:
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
(`drawStatue` in `buildChunk.ts`), coarser on low quality, and `rendering/StatueFigure.ts` stands it in the world.
Both take a `DreamerState`; give `prepare`, `isReady` and `show` of `StatueFigure` the same one.

The stone wolves and the wrecks that may wake are drawn with their chunk but apart from its other meshes (`ChunkContext.standBeast`),
so that one can be taken out of the picture while it hunts (`beastStatues` of a `BuiltChunk`). The one that walks is no
chunk's: a worker carves it in rigid pieces (`ChunkStreamer.carveBeast`, `props/huntingBeast.ts`), and
`rendering/BeastFigure.ts` walks it.

- **The wolf** (`props/huntingWolf.ts`) is the standing wolf of `cubistBeasts.ts` cut at its joints, so a change to that
  wolf changes this one too, but for how that is fitted to a slope (`standingOn`): this one stands on its own paws
  (`rendering/wolfTread.ts`). The `stake` it carries is drawn only once it lies dead of it (`design/lurkingWolf.ts`).
- **The goat** (`props/cubistGoat.ts`) is cut piece by piece from the start. A `GoatHold` says where its trunk, head,
  claws and hooves are held, and `goatStance` bends the limbs to reach them. The holds of its gait are in
  `rendering/goatGait.ts`. Its eyes are no part of its head's mesh: `rendering/BeastFigure.ts` hangs them there, as it does a
  wolf's, to level and light them. No statue of it stands anywhere (`src/design/AGENTS.md` § The beasts that hunt).
- **The wreck** (`props/huntingMachine.ts`) is `brokenMachine.ts` in its pieces, about 30 draws, patched as its plates say
  (`wreckPatches`), so the one that gets up looks the same as the one that lay there. It takes some 6,700 triangles.

What bends at joints shares `props/jointed.ts`, which hangs one piece from the next.
