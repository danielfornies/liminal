# src/design/archetypes: room recipes

An archetype is a room recipe: `{ zone, label, weight, build(context) }` (`archetype.ts`). `build` lays out
one chunk's interior through the `ChunkContext`. The shell (floor, ceiling and edge walls with their
openings) goes up afterwards around whatever holes the recipe cut. The building pieces it calls are in
[`../../construction/AGENTS.md`](../../construction/AGENTS.md). To add one, follow the `add-archetype` skill.

## The contract

- **Draw randomness only from `context.random`**, so the same variant always builds the same room.
- **Build on a floor at 0, in chunk coordinates** from 0 to `context.size`. The chunk is lifted to its
  elevation afterwards.
- **Claim floor before you use it**: `context.placement.claim(rect)`, `claimAgainstRoomWall`,
  `claimFreeSpot`. Keep off stairwells (`context.clearOfStairs`) and the ways kept clear (`context.isClear`).
- **Keep every opening reachable from every other on foot.** Read the openings from
  `context.info.edges[side]`, and use `clearOfEdgeDoors` and `meetsEdgeDoor` to keep doorways free.
- **Stay within budget**: at the highest quality, at most 100,000 triangles on average and 32 lights in a
  chunk (`construction/tests/budgetChecks.ts`). Draw fine finishing parts in `context.withDetail`, so they
  are left out at the lowest quality.
- **Say how high it stands** where it raises its ceiling much over its zone's (`context.raiseCeiling`), in `raisedRooms` of
  `design/standingHeights.ts`, or its roof shoots up as the player comes near. The suites check it.

**Every room's id is its own across all zones**, since two rooms of one id would leave only the later in the
world. Where another zone has the name, start with the zone: `spaColonnade`, `brutalistLightWell`.
`src/design/tests/archetypes.test.ts` checks it.

The registry (`index.ts`) spreads each file's `…Archetypes` object into `archetypes`. It wraps every
recipe so that, around its own `build`, the room first climbs to raised openings. Afterwards a hall is cut to its
zone's shape (`construction/elements/roomShape.ts`) and raises its zone's order along its walls, and the room is dressed, has things left on its furniture and, on open
land, grows its grass and moss. A recipe never calls `shapeRoom`, `raiseWallOrder`, `dressRoom`, `leaveThingsBehind` or
`coverGround` itself. A hall of statues found turned gets its crowd instead of the dressing and what follows it
(`src/design/AGENTS.md` § Statues turned away).
**A new room of an old zone is spread last.** A room's stairs follow its place among its zone's rooms, so one put in
before others changes the stairs of all of them, in places already visited too.

| Field | Meaning |
| --- | --- |
| `weight` | Its odds among its zone's archetypes. 0 means the layout places it only by hand, as for the exit. |
| `connector` | It is built to climb to openings above its floor; its odds among its zone's climbing rooms. |
| `takesStairs: false` | No room for a stair tower, so the layout keeps it off the low side of a level change. |
| `windingStairs: false` | Its pit, pool or galleries leave only a walk along its walls, so no cut stair winds round them. |
| `holdsOddities: false` | Its ways or pools often fill it, leaving no floor for anything strange, so no dead end ends in it. |
| `descender` | It falls through a shaft to a neighbour storeys below: `{ weight, drops, into }`, `into` the zones it may fall to, any if left out. |
| `winds` | Its way curves or slants through solid mass; a winding stretch of the world favours it (`design/winding.ts`). |
| `keepsSquare` | It has a door of its own in a wall no edge knows of, as a lock or the exit does, so its hall is left square. |
| `worksWalls` | It works its own walls, windows and all, so its zone's order raises nothing along them. |
| `sameInEveryWorld` | Its random stream leaves out the seed, as for the bedroom and the house. |
| `landsEnd` | How the land meets the sea by a room of the sea that belongs only there: down a `beach`, off a `cliff`, or off one behind a `bank`. |
| `seafront` | Its front stands on the sea. The layout lays it only where its zone meets a beach, and a custom dream cannot ask for it. Its `weight` is 0. |
| `isRetired` | It is kept only for the worlds that hold one already. No new walk lays it, and the gallery of places leaves it out. Its `weight` is 0. |
| `streetPlace` | Where on a street grid it belongs: `way`, `crossing`, `square` or `lot` (`design/streetGrid.ts`). In a gridded zone, a room without one comes up only where the grid frays. |
| `blockPlace` | Where among the neon rain's blocks it belongs: `plaza`, `lanes` or `stacked` (`design/blockPlan.ts`). It comes up nowhere else there, and a plaza takes only its own rooms. |

Shared layout helpers are in `recipes.ts`: axis frames, grids, partitions, cellular plans, claiming spots,
turning to face things, `twinsIn` for things in rows that must all be exactly alike, and `layTrails`. Helpers for furnishing floor plans are in `planRecipes.ts`.

A wing of a hotel, office, service or changing suite hangs a suspended soffit over its corridors, while its
rooms keep their height (`lowerCorridors`). The corridor's lights, pipes and bulbs hang from the soffit
(`lightPlan`'s `soffit`).

A cellular plan runs its corridor down the middle by default. With `corridorAt` the corridor lies off-centre on a
side drawn at random: a shallow row of rooms one side, a deep one the other. The hotel guest corridor, the
service corridor and the office corridor use it. In the guest corridor the deep rooms have an entry bay and a
bathroom of their own (`furnishStay`), and in the office they hold a second run of desks.

Rooms on open ground that fill up with obstacles, such as the forest and the fair, first wind a trail from
every opening to a hub with `layTrails`. The trail is kept clear, so no tree or stall can cut one way in off
from another. A room that asks for joined trails meets each open side where its neighbour does
(`crossingOf`), so paths run on from one chunk into the next. A trail to a raised opening starts at the foot
of the stair cut up to it (`context.stairFeet`).
**What a room is named for must really stand in it.** A plain claim on a trail is refused without a word, and the
room ships without it. So:

- What stands beside a way or in the middle of one is claimed with `claimAcrossWays`, which also claims the floor
  to walk round it, or with `layRound`, which bends the trails about it.
- What stands in a pool or on a dais is not claimed, since `addPool`, `addPlatform`, `addSunkenFloor` and
  `raiseFloor` have already taken their whole floor. `spotsApart` keeps such things off one another.
- What belongs in a corner passes `ignoreCorners`, and what stands flat against a wall a smaller `borderMargin`.
- What runs in under carved rock, such as the pool of a lava fall, tests only the floor that shows.

Something too big to stand between the trails, such
as a ghost train or a big top, is set in the middle first. The trails end at it, and a ring of clear ground round it joins them (`centrePiece` in `fair.ts`).

## Some places at the edges of the map

- **Forest paths** (`forest.ts`, family `land`): a dark wood whose canopy shuts out the sky, with marked
  trails. The ground rolls under it, and
  crags stand where other places have walls (`construction/elements/AGENTS.md` § Crags). `relief` says how much the ground
  of a room rolls; a room that shapes its ground and raises its rock itself sets `relief: 'own'`.
  - **One stretch of the wood grows one thing on its floor** (`woodFloors`): ferns, trunks a storm laid all one way,
    mossy stones, toadstools or nothing. Its waymarks are one colour, and where it has lanterns, each place along it has
    one, all lit or all out, so they lead on through the dark.
  - The birch grove is birches and nothing else, and the autumn wood broad rusty trees well apart, both over bare ground.
  - A clearing has a ring of stones, a cairn, a doorframe or a table laid for supper in the middle.
  - A spruce plantation stands on one grid that runs on from chunk to chunk, its trunks bare to well over head height,
    with a hunter's high seat looking down a ride.
  - The wild country (`forestWilds.ts`): a narrow gorge with trees high along both rims, which runs on into the
    next gorge; a lane sunk between banks hung with roots; a ravine under a rope bridge; a swallow hole whose
    trails lead down to the mouths of caves; a den, a crag with caves right through it that meet at a court open
    to the sky; and a tor, stacks of rock round a bare hilltop.
  - A light in the trees: one lit thing alone in a gap of the wood, a bench under a street lamp, a telephone, a bed,
    a piano by candlelight. `loneLights.ts` holds the scenes, and clearings and tors take them too. A new one is
    an entry there, within 1.9 m of its middle.
  - `sunThrough` leaves a gap in the crowns, where the sun stands in beams whenever the cloud parts
    (`rendering/weather/AGENTS.md`).
  - A cabin among the trees (`woodCabin` in `openCabins.ts`, below).
- **Barren winter** (`winter.ts`, `winterWilds.ts`, family `frozen`, a pocket of the `land` and the `depths`): snow
  over rock that was never level, in a dusk that never ends. Dead trees and birches stand bare, spruces carry snow,
  and crags close the edges as in the forest. Nothing in it says who left, or why.
  - Open land: a snowfield with poles marking a way across, prints that stop, or one thing lit in all of it; a lake
    of black ice; a line of poles and their wires; a plantation felled to a grid of stumps, all but one tree; a hot spring steaming among the stones.
  - Shelter: a log cabin to walk into, its lamp lit and its stove going, only just empty, or left to the snow
    (Cabins, below); a homestead burnt down to its chimney; a watchtower; a hut over a hole in the ice.
    The cabin is alone, with few trees and little else in the snow round it, and no other near (`lone` in `design/quarters.ts`).
  - Rock and ice: canyons with a frozen river for a floor, which runs on from one into the next; an icefall; a den
    hung with icicles; a mine mouth; a crevasse under a plank bridge; a bare ridge with cut wolves along it, one of them far too big.
  - Stranger things: people made of snow, all pointing at one empty place; a street of blocks of ice
    in two files, each with something held in it; a great dead tree with a kill at its foot and crows turning high over it; a plane that did not reach where it was going.
  - One stretch of it has one thing showing through the snow (`windfall`, `throughSnow`): rocks, trunks a storm laid all
    one way, dead grass, or nothing. `bootPrints` leaves a line of steps along a trail.
- **The Swamps of Sadness** (`swamp.ts`, props in `swampProps.ts` and `swampWays.ts`, family `mire`, a pocket of most
  dark families): thick wet mud and standing water from one side to the other, in a cold fog that never lifts. The
  ground is the swamp in every room of it (`design/mire.ts`), so **never call `context.flatten` on it**. Each room adds
  one thing and nothing else, and all that is here is going under.
  - Open mire with a dead tree or two; a wood that drowned standing; one tree so old that its roots stand over the way.
  - A herd that was crossing in single file, the last of it rearing and only a muzzle left of the first; someone still
    hauling on the rope of a horse that stopped; a crowd half under, all of them turned to the one tree that stands.
  - A causeway of planks gone down in the mud; rows of posts, one for each of those it took; a tortoise as big as a hill.
  - Three rooms where it is not all mud (`swampWilds.ts`): a bed of dead reeds taller than anyone with lanes of black water
    through it, the one dry place in the swamp with nothing on it, and a farmhouse gone down to its eaves with a light still in
    its gable. Reeds are drawn on two cards beside the water and on one behind that, since cards over cards are what they cost.
    They fold away from whoever leaves the lanes and wades in (`givesWay`), and close again behind them.
  - Its end (`wolfTunnel.ts`): a bank of earth and roots from side to side, higher than anyone can climb, over a tunnel
    to be crawled through that bends before any light comes down it, and skulls trodden into the ground before its mouth. Its weight is 0,
    since a world holds it once and lays it itself (`world/AGENTS.md` § The wolf in the tunnel). Its floor is level as far in as the wolf
    lies, and from there runs up or down to where the land lies on the far side. `ChunkContext.lair` says where everything in it is.
  - The people and the beasts are museum scans set into the mud at one of three depths (`sinkingPeople`,
    `sinkingBeasts`), with a coat of mud that has run down them. What each stands on stays under the mud.
- **Cabins** (`elements/cabin.ts`, `elements/cabinKeepers.ts`) stand alone in open country: of logs in the winter and
  the forest, a stone `bothy` in the fields and an `adobeRoom` in the desert (`openCabins.ts`).
  - One that is `kept` or `empty` has a real door to open and shut, and is a refuge: the haze, the wind and the
    uneasy moments stay outside (`addRefuge`). A `lost` one has its door down and the weather in.
  - Somebody's life is still inside. A cabin has one of nine keepers, such as a naturalist, a radio operator or a
    mender of clocks, and the keeper says what lies on the table and the shelves and hangs on the walls. A new
    keeper is an entry in `cabinKeepers.ts`.
  - `standCabin` stands one clear of every way through the room, its door in reach, with its wood stacked against the back
    wall unless it is `lost`. One other thing at most tells who lives there (`nearby`): a well, a stump, some beehives.
- **The works** (`worksDepths.ts`, `worksHalls.ts`, `worksRooms.ts`, family `industry`, a pocket of the megastructure, the raw concrete,
  the neon blocks and the `underworld`): machines that have outlived whoever they worked for, in near darkness
  under more cable than air. No one is there, and nothing has stopped.
  - **It is an industrial disease, not a war.** Machines have grown into one another, swollen, burst and been patched, and
    they labour on in what looks like pain. Everything is greased, rusted and out of true, in cold greys and dull greens.
    No spikes, totems, wrecked cars or gates of scrap, and nothing in clean bright paint.
  - **It presses in, runs on and goes up** (`worksDepths.ts`), and the three come up more than any other room of it:
    - between the machines, a warren whose walls are plant from floor to roof, turning and pounding at arm's length;
    - the assembly lines, two of them side by side, robots bent over half-made machines under hard cold lamps, and a third
      line carrying more of them through furnaces overhead;
    - the machine shaft, 28 m of decks, cages, bucket chains and cranes round one drive column, all of it moving.
  - Halls of one machine over and over: presses as tall as houses, engines with their insides showing, a forest of
    rams rising out of the floor and coming down from the roof, trains of gears that truly mesh.
  - Robots grown over with motors, hoses and cut pipes, one with only a stump for a tool, twitching over a line of glowing
    billets behind a fence that is bent and torn, and others hung from the roof.
  - A warehouse without an end: its racking stands in the same rows in every hall (`rackRows`), so the alleys run on.
  - A smelter, its ladles tipping steel over a trench of more of it; a floor that has fallen into the storey
    below, burning, with a gangway across; a control room round the map of a core that is mostly red; a switch
    hall arcing in the dark.
  - **Its light is never even** (`construction/elements/worksLights.ts`). It comes in hard shapes with black between them: a
    narrow cone on the work, two caged lamps on the floor aimed up at the plant, fire under a grating, and now and then a
    beam through a sooty window. `finishHall` gives a hall all of it. Light what is worth seeing and leave the rest dark.
  - The ways of a hall are laid with gratings (`layGrates`), some with fire far under them.
- **The burning yards** (`gasworks.ts`, family `industry`): the same works under a sallow sky, on dead ground. The two
  stand within one another (`design/precincts.ts`), so a walk goes in under a factory's roof and out into the smoke again.
  They are one place to the player, called The Works in the gallery and on screen (`partOf` of the zone). They stay two
  zones in the code, since a zone is either indoors or outdoors and its light, sky and sound follow from that.
  - A ceiling of smog hangs over the yards (`smog` of the zone, `rendering/AGENTS.md`). The tallest chimneys stand together
    like the piers and spires of a cathedral, and go up into it. Keep anything meant to be swallowed over 33 m high
    (`smogHides` in `plantFacades.ts`).
  Fields of chimneys, mains knotted over the way under bursting flares, pipe racks, a substation, a cooling tower
  to stand inside, a scrapyard under its crane, a reactor still burning in its broken hall, tank farms, ponds that
  glow green and wells nodding at nothing. A mountain of plant stands in the open with a way through its foot
  between two furnaces, and a machine as tall as a house is down on its knees, grown into the ground (`weldedTitan`).
  - One yard has no plant in it at all (`slagRidges` in `leftGrounds.ts`): slag tipped in long ridges, all one way over the whole world.
  - **Two yards in five lie open** (`openYards.ts` here and in `design/`): bare ash under a sky with hardly any smog, haze or
    heat in it (`zoneUnderSky`), a low bank of slag before the yards beside it, and the plant round it no higher than
    the roofs. Leave them bare: they are there for the sky and the skyline. On the ground there is only ash, the clinker
    the wind has bared and its loose lumps (`strewClinker`).
  - **The skyline is a cathedral of chimneys and a pipe organ.** On the roofs of the works stand towers clothed in ranks of
    pipes, a taller chimney at every corner and a sheaf of them for a spire (`design/roofChimneys.ts`). Past them whole
    cathedrals of the same, as big as mountains, climb tier over tier until the clouds take their spires
    (`design/chimneyCathedrals.ts`). Smoke and fire come out where the sound would. No room builds any of it, and nobody
    reaches it.
  - Nowhere is it shut in by a wall: its sides are heaps of plant up to 38 m high, with chimneys over them
    (`construction/AGENTS.md`, façade `plant`).
  - `industryKit.ts` lays both. `layAisles` or `layRingWay` reserves the ways first, `standMachines` then stands the
    biggest plant wherever it still fits, and `finishHall` or `finishYard` adds light, lesser plant, waste
    and the cables between whatever anchors the machines returned: a web overhead, trunks as thick as a body, and
    roots that snake over the ground.
  - A yard is given over to one kind of waste (`props/wasteProps.ts`): slag, burst drums or cut plate. Never mix them.
  - `layWreck` lays a wrecked machine in half the halls and most yards. A whole one may get up
    (`world/AGENTS.md` § The beasts that hunt).
- **Canyons** (`canyon.ts`, family `depths`, which also reaches into the `land` family):
  - a slot canyon fifty times as deep as it is wide, its walls leaning together overhead: over a whole stretch it is a
    squeeze, a corridor or broad enough for the sun to lie on the sand (`slotBreadths`);
  - the narrows, where the river has the whole floor from wall to wall and the only way on is to wade it;
  - a lone tower worn almost through at the neck, in a round of sand the way parts to go round;
  - a cliff village under an overhang (`addCliffVillage` in `construction/elements/cliffVillage.ts`), every window
    dark but one;
  - a wash where the slot opens into a sandy room with a water-worn chute and a pool of old rain;
  - a natural arch of rock far overhead;
  - a blue fall (`canyonFalls.ts`), where the river still comes over the cliff in one drop into a jade pool, a lantern
    showing through it from the dry hollow behind;
  - a tomb front cut in the cliff over a court, after Petra (`addRockCutTomb` in
    `construction/elements/rockCutTomb.ts`), its door open on a bare chamber.

  The rock lies in beds at one height all through the canyon (`bedTops`), dipping a little over a long way, so ledges and
  colours run on from room to room. `frontCourt` keeps a block of the cliff free for something built into it, clear of
  the trails.

  Sunbeams fall from the rim wherever the sun reaches the sand along the way, and nowhere it does not. In
  the narrow slots (the slot, the ladder slot, the pictograph wall and the arch) the wall is notched down
  towards the sun in a place or two, so the sun gets in under the overhangs there (`sunGap`).
- **Desert** (`desert.ts`): **great bare dunes, and one thing at a time a long way from the next.** About 97 chunks in a
  hundred are `dunes`, with nothing on them. The lie of it is worked out over the whole world in `design/desertland.ts`:
  - The dunes stand up to 8.5 m high, one behind another across the wind, with a long side, a sharp crest and a slip face.
    They sink to a level pan round each landmark, so it is come upon from a crest.
  - Every other room of the desert is a landmark, dealt out to a cell of 5 chunks (`desertRoomAt`): never nearer than 3.5
    chunks to another, nor beside a hall of stone, and the same one not again for a long way. A weight over 0 only puts a
    room among them; how large it is changes nothing, and the desert has no quarters.
  - Now and then the lamps of a lost road go over the dunes in a line, one to a chunk, a stretch at a time
    (`design/worldLines.ts`).
  - No oddities (`keptEmpty` in `design/oddities.ts`), but at the end of a dead end. No beasts and no tufts, and a colossal
    sculpture very rarely.

  Its buildings are in `construction/elements/desertBuildings.ts`:
  - The temple (`obeliskCourt`) has obelisks along the way in, each further gone than the last, a pylon gate
    cut with signs, and a hall of papyrus columns with a dark shrine at its end, after Karnak and Edfu.
  - The caravanserai is a walled square with a tiled gate in two sides, arched galleries round a court with a
    well, a dome and a windcatcher on its roof.
  - The house the dunes came into (`sandHouse.ts`) is three painted rooms with their doors in line, after Kolmanskop. Its
    sand is the ground itself, shaped by `duneOver` and brought level under the boards by `levelUnder`.

  Every other landmark is one thing in bare sand, with no scrub or rubble set round it:
  - Yardangs are keels of rock the wind has carved (`addWindKeel` in `rockProps.ts`), their prows all to one wind across
    a whole stretch, with lanes between them. They stand in for `desertSweep`, whose weight is 0.
  - Cars are planted nose down in a row (`form: 'planted'`), or one alone is going under.
  - A salt pan has its salt raked into ranks of cones, or a boat, or a chair, or nothing: one to a stretch (`saltSights`).
  - A row of columns beside the arcade goes under the sand, each deeper than the last.
- **Empty lots** (`field.ts`): waste ground between panel blocks, each room one arrangement that makes sense.
  Its timber buildings are in `construction/elements/farmBuildings.ts`:
  - A pulled-down house left as its floor, the bath, cooker, armchairs, bed and stair each where they stood.
  - A playground sunk in a hollow, so it shows only from its lip.
  - A sitting room carried out round a fire in a drum.
  - The allotments are four plots about the crossing of two lanes, each with a shed and long beds (`layPlot`).
  - Each lot is one thing and the grass round it, with nothing dumped beside it: a block of flats that stopped at its
    concrete frame and runs on into the next lot (`panelRuins`), long glasshouses of one glass side by side, tables
    all alike round one fire, a bus stop under its lamp, a line of pylons.
- **Green downs** (`downs.ts`, family `land`): long green waves of hills, long grass before the wind, and **nothing
  set down on them**. What there is to come upon is the land itself, worked out over the whole world in
  `design/downland.ts` and laid by the terrain, so it runs on through every chunk alike:
  - Waves about 50 m from crest to crest and three times as long, all lying one way.
  - A brook along the floor of each valley, to wade, with a chalk path beside it.
  - Now and then another path, off over the hills.
  - One great tree by itself, very rarely (`loneTree`).
  - Now and then a shape in the land itself (`downsLandforms.ts`): a long barrow, a ring bank with one way in, a chalk pit bitten
    out of a hill, a round bowl deep enough to lose the horizon in, a dew pond, a maze cut in the turf. They are made of ground alone
    (`shapeGround`, `context.fillHollow`, `context.bareGround`), and stand clear of every path and brook (`drySpot`).
  - No oddities (`keptEmpty` in `design/oddities.ts`), but at the end of a dead end. No art, beasts, furniture or flowers.
- **Corn fields** (`cornfield.ts`, family `land`): corn at the end of its year, over head height, is the wall, under a dim
  grey-green dusk that is often fog. `plantCorn`
  (`countryKit.ts`) fills the chunk but for the ways from every opening (`waysTo`) and each room's clearings:
  a gathering of scarecrows, a combine stopped in its swath, a farmhouse with its porch lamp on (its corn planted thinner, `isSparse`), a windpump, a
  tithe barn, a ring of doors. Great crop circles 32 m across are pressed through many fields at once (`cropCircle`).
  - On an open side both chunks pick the same spot for the way, so it runs on unbroken. The corn closes the rest of the
    edge (`openingsOf`), so a prop as long as the chunk needs a way round it of its own, as the airliner has (`crossings`).
  - **Between the rows** (`cornRows`): long straight lanes, all one way over the whole world and at the same places in every
    chunk, so they run on through a wing into the haze. Over about half of them the corn leans in and closes overhead.
    Nothing stands in them.
  - **Lost in the corn** (`cornMaze`): a maze of narrow ways, most of them blind, with now and then a scarecrow at the end of
    one. It has wings of its own (`design/quarters.ts`), so only some of the fields are mazes.
  - **The cut field** (`cutField` in `cutGrounds.ts`): stubble in rows (`layStubble`) with the corn in a wall round it, and in half of them
    one dead tree. Cut fields side by side are one field.
- **Back gardens** (`backyards.ts`, family `land`): boarded fences with gaps rotted through (`addPaling`), and between
  them narrow gardens, each with a path of slabs down to its shed. Every garden of a row holds the same one thing in the
  same place (`GardenKind`). Others are a pool gone green or drained with a party in it, every swing of the street in one
  garden, a way through sheets on washing lines, a lit tree house, a lane between two rows of gardens. Closed sides
  are the backs of houses (`form.facade: 'suburb'`), one terrace to a wing: two walls, one roof and one paint on its doors.
  An orchard grows at the bottom of some. **In most wings nobody came back** (`letGo` in `design/groundCover.ts`): long
  grass stands to the waist along the fences, the walls and the path, and thins out over the middle of the lawn. Whatever is
  still walked goes in `context.keptClear`, and the grass leaves it open.
  Two gardens are made of nothing but how they are cut and fenced (`cutGrounds.ts`): one lawn still mown in stripes with nothing on
  it, and a garden fenced round inside another, inside another, with a chair in the last.
- **The estate on the hill** (`hillEstate.ts`, among the back gardens; its plan in `design/hillEstate.ts`), after the
  hillside estates of a Mediterranean town: long straight streets of villas in summer, every blind down, and **not one car**.
  - Each length of garden wall is one of eleven kinds (`GardenWallKind` in `props/estateProps.ts`): lattice blocks on
    brick, clay ones on stone, boards on grey blocks, white plaster rising in curves between posts with a pyramid on each,
    slats, a clipped hedge on brick, green netting over a low white wall, panels of concrete, or pierced blocks with eyes, rings or flowers
    in them (`props/breezeBlocks.ts`). Some of the drives have a little roof of tiles or slate over their gates. In each wall
    there is one gate, a letterbox on its post, clear of the pole and the lamp. **The gate of a house is shut**, and that of a green
    stands open (`isGardenEntered`), in worlds that shut their gardens. Bougainvillea or ivy
    hangs over the walls low enough for it (`drapeOver` in `props/estateTrees.ts`).
  - A **street** (`villaStreet`) has timber poles in step from room to room, so its wires run on, and lamps that come
    on at dusk, as a few of the windows do. The road has been dug up and mended, and the town's own things stand along the kerb
    (`props/estateStreetProps.ts`): a litter bin on a lamp, a sign by a drive that nobody may stop here, a cabinet of wires.
    A **crossing** (`villaCrossing`) has signs with a bar in place of a word, and a round mirror. Where its world joins its
    streets up (`ChunkInfo.streetArms`) it may be a corner or a T: a garden wall runs along each side no street leaves by
    (`wallShutSide`).
  - Before the **front door of the player's home** on a street lies its patio (`homePatio.ts`): clay tiles, a bench, an olive in
    a pot, and a gate in line with the door. Before a door of any other building it is a path of slabs.
  - Before a **building among the villas** there is no garden wall (`openOntoBuilding`): a forecourt is paved up to its door
    (`forecourt.ts`), with the tables of a bar, a chair out of a shop, or two pots and a bicycle at the head of a stair.
  - Between the streets stand **villas** (`villaPlot`, `elements/villas.ts`), the **ochre house** that was there first
    (`ochreVilla`), the **white wall** with planes cut to their knuckles (`whiteWallGarden`), and a **lot of umbrella pines**
    nobody built on (`pineLot`).
  - One street in three is the **avenue** (`estateAvenue.ts`, `avenueEvery` in the plan): a promenade under two rows of planes,
    red carpets of tile down the middle of it, with a narrow road on either side. Where a side street comes to it there is a
    crossing (`avenueCrossing`), a roundabout (`estateRoundabout`) or a round square with a rail about it (`roundSquare`). It has
    no poles, so no wires cross it. Its gardens are too narrow for a gate to stand open into, so one that is not shut folds back along
    the wall (`isFolded`).
  - Three houses were built last (`estateHouses.ts`, `elements/estateLateHouses.ts`): one in **steps**, each floor set back behind
    a terrace (`steppedHouse`), one under **slate** (`slateHouse`), and one of brick with **fins** before its windows (`finHouse`).
  - Four more houses stand on plots of their own (`elements/estateHouses.ts`): a **pink cottage** under a wind pump
    (`pinkCottage`), one behind a **round terrace** of brick (`terraceHouse`), one of three floors with a **terrace for a roof**
    (`roofTerraceHouse`), and a **row of three** (`rowOfHouses`). One corner is a **park of Aleppo pines** (`pinePark`).
  - One row of houses in twelve is a **railway** (`estateRailway.ts`, its line in `design/estateRailway.ts`, props in
    `props/railwayProps.ts`): one track on broken stone under a wire, giant reeds down one side of it. It lies straight at its crossings and
    bends aside between them, by a function of the seed alone. A street beside it has weeds and a fence of wire where its garden wall
    would be (`layVerge` in `estateVerge.ts`).
    - Where a side street comes to it there is a **level crossing** (`levelCrossing`), on foot only: whoever goes over may walk
      along the line too. **No sign says a word.**
    - **The track never stops short.** Where it does not run on into the next room it goes into a bank, by a tunnel with a chained
      gate and the dark behind it (`trackEndAt`), and where a way out lies behind that bank there is a way round it. The railway of the
      streets of home goes on through an open one (`goesUnder`), onto the track of a `metroTunnel`.
    - Beside a crossing the metro's emergency stair may come up in a hut (`railwayStairHead`), never on a stretch no crossing leads to.
  - Where the hill rises a level, the **climbing street** goes up it in one steep ramp, the walls stepping up beside it. It is
    laid by name, and falls back on the terraces wherever more than its own next stretch lies higher.
- **The convent on the cliff** (zone `cliffTerraces`, `cliffTerraces.ts`, `cliffKit.ts`, `conventRooms.ts`, props in `conventProps.ts`,
  a pocket of the `grand`, the `baths` and the `sacred`): the terraces of an old house of friars that is a hotel now, at noon, over
  the sea. **It is what a grand hotel, the baths, a church and a ruin have in common**, so each of them goes in and out of it.
  - Outdoors are a colonnade of fat white columns under leaves and lemons, with benches between them; a path that winds up a crag
    between pole rails; terraces of lemon trees and beds of wattle; a deck roofed in split cane round a painted table; a cloister
    with no roof, its net of stone against the sky; a hot pool before a ruined arcade; and a chapel by the way.
  - Ways are laid by `layTerracePath` and `layTerraceWays`: slabs of pale stone, stones on edge down both sides, and flights of
    long steps with noses of brick where they climb, never one step alone. **Whatever grows over a way is a roof of vines** (`layVineRoof`), with the
    sun let through it here and there (`letSunThrough`), as over the colonnades and `addPergola`. Where two terraces meet
    and no way goes through, there is a crag, or a zigzag railing with the drop behind it (`endsInRail` in `design/cliffs.ts`).
  - On the way out to its cliff (`cliffArrivals.ts`) are a wood of umbrella pines, dark under one roof of needles with the light
    standing in it in shafts and clear ways through it straight out to sea (`stonePineWood`, `isInView`), and the nave of a cathedral without a roof (`fallenNave`): golden piers and
    arcades that run out to the sea room after room, great arches over them, and at the end one window as high as the nave. The third is a town (`whiteTown`, `cliffTown.ts`): white and
    ochre houses wall to wall over lanes 2.7 m wide, some of them built over the lane, with washing, vines and arches between.
    **Each is laid by `layArrival` over the rooms of the walk and on over the land behind the brink**, from the world's own
    coordinates, so it is one place. The sea is only ever seen through it, between trunks or down a lane, until its end.
  - Indoors are the hall of white vaults with lanterns at four heights (`conventHall`), the friars' corridor
    (`friarsCorridor`), the baths in the undercroft (`undercroftBaths`) and the friars' church (`friarsChapel`). They come up now
    and then in any hotel, baths or cathedral, and nearly always in the convent's own wings (`design/convent.ts`).
  - The cloister (`conventCloister`) is a court for a hotel, the baths or a cathedral, under pointed arches that cross each other
    (`addInterlacedArcade`), and a room of the convent by itself.
- **The old town** (`oldTown.ts`, its plan in `oldTownPlan.ts`, its houses in `props/oldTownHouse.ts`, families `city` and `sacred`):
  a medieval hill with houses heaped on it, by night. **It is very narrow, very
  steep and very tall**: a lane is 1.25 to 1.6 m wide and goes up in steps between houses of three to seven storeys.
  - **The lanes come first** (`planLanes`). One goes from each way in to a yard in the middle, turns two to four times on the way,
    and climbs or falls to the level of the yard, which stands up to 6 m over the lowest door (`hill` of a `TownRecipe`). A room
    that lies under its neighbour climbs to it by the same lanes. Only where no lane is long enough does it fall back on the terraces.
  - **Everything else is houses** (`planHouses`), wall to wall, with no ground left over. Each storey stands out further over the lane
    than the one below, until the roofs all but touch (`tiersOf`).
  - **Nothing in it is square.** It is planned on a grid and then bent (`bendOf`). Lay whatever you add through `bend`, or it stands
    in a wall.
  - Some houses stand right over a lane (`planOver`), which goes under them at just over head height. In `oldTownArchways` nearly all do.
  - **One thing stands over all the roofs**: the bell tower of `oldTownBelfry` (`raiseBellTower`), a great sight. It takes the ground of
    a house by the yard and leans, further where nobody lives. Its clock has stopped, or has no hands at all.
  - **A blind lane ends in `oldTownCourt`**, the one room of the town on the level, and the only one with floor to spare for
    something strange. The others have none (`holdsOddities: false`).
  - **No light in it comes from nowhere.** The sky gives a trace of moon, and all the rest has a flame in it: an oil lamp over a door
    (`props/oilLamp.ts`), or a candle behind a window, which lights the lane as much as it shows (`addPane`). Three or four lamps burn in a room and
    the rest hang dry (`burning` in `oldTown.ts`), so most of a lane lies in the dark. Never brighten it with the zone's fill: move a lamp.
  - **Nothing in it is new.** Its walls, steps, doors and cobbles are the surfaces of `agedMaterials.ts`. Give whatever you add the same.
  - A room is walked before it is let stand (`context.isWarren`), and laid again where two houses pinch a lane shut.
  - **Its mood decides who lives there** (`warmthOf`). In a serene or hopeful wing the windows are lit, the shutters open, and flowers
    hang from every sill. In a creepy or menacing one the shutters are to, or hang by one hinge, and few of the lamps still burn. The houses are the same.
  - The doors rattle and never open. Nobody is ever seen, and nothing stands about in the lanes, for there is no room to pass it.
- **Caves** (`cave.ts`, family `depths`). Each is hollowed out of solid rock
  (`construction/elements/caveHollow.ts`): domed chambers and round passages under a low roof that drips,
  with natural mouths where one cave runs into the next and a rock face where the cave gives way to the
  canyon. **Each cave is lit by one thing of its own**, and everything else in it is left dark. Most keep a lamp bolted to the
  rock a few metres in from each mouth, so the ways on show as lights (`lightTheWay`), strung on a line of their own, so a
  wing whose power is failing takes fewer of them; where that would spoil the dark, moss or worms mark the mouths instead.
  What a cave is lit by claims its floor before the rock is carved (`nookBy`), and the rock opens round it.
  Some caves have hands, herds and hunts painted in ochre on the rock at eye height. **No cave has a path laid through it**: the
  ways are uneven rock with grit in its hollows, here wider and there narrower.
  - **a cavern, a mine gallery or a bat roost may lie under black water** (`design/floods.ts`), and a cavern is then lit by moss alone;
  - a cavern of stalagmites and stalactites, lit over a whole stretch by a pool with tubes burning under its water, by a fire
    before painted walls, or by moss;
  - a glow-worm grotto (`glowWorms.ts`): nothing in it but a night sky of small blue lights on the roof, running out along
    every passage;
  - a crystal grotto, its crystals all of one kind in a stretch, one great cluster and small ones along the walls;
  - a bat roost round one blade of day from a crack in its crown;
  - flowstone terraces that were a show cave once, their coloured floodlights still on (`showGlass`);
  - a crawlway a body's width or two wide, lit by a cable of work lamps, some of them dead. Its passages have a
    `core` the rock never bulges into (`CaveSpace` in `caveHollow.ts`), so it is never too tight to pass;
  - a chasm crossed by a plank bridge, a pale light coming up it from far below;
  - a fallen roof letting a column of day down a chimney onto a heap of stone and ferns;
  - a roof pierced by chimneys, each letting down a shaft of day;
  - a mine gallery shored with timber, its carts left in bays cut into the rock;
  - a lake under a low roof, lit in most stretches by tubes under its water, their ripples on the rock; in others black, one
    lantern out on it, in the bow of an empty boat or on a stepping stone;
  - a river fall (`caveFalls.ts`), a river coming down a shaft from the open sky into a black lake, the day that falls with
    it the only light;
  - an ice cave, blue as the inside of a glacier, a frozen lake for its floor;
  - a sinkhole broken through to the level below, a ledge of rock winding down round it and a thread of water falling
    down its middle, lit from under the floor;
  - a rockfall heaped into a stair up to a ledge where the cave goes on.
- **Night streets** (`street.ts`, family `city`), laid out on a grid of blocks (`design/AGENTS.md` § The
  street grid), the fronts of the blocks either side of every street:
  - on a street: a boulevard with a car at each kerb (`parkingLane`), a tram stop, a bus station, a petrol
    station, a crossing with barriers, an overpass, a deck-access block;
  - on a crossing: crossroads and a roundabout, their pavement corners rounded to a 3 to 4 m kerb radius;
  - in a square: a square ruled into flags round a statue, a fountain, a column or a kiosk, with trees, benches and
    a café's tables under parasols; a market whose stalls are all one stall; and a pocket park.
  - in an empty lot behind the street (`streetLots.ts`), one thing to a lot (`lotOf`), under one lamp to a room: a car park with
    one car in it, its hazard lights going; a ball court in a cage; and the gap where a house was pulled down, its rooms
    still on the side of the next one and the fire lit in the bottom one, a chair before it.
  - Nothing is left lying about. A stretch has **one thing along its kerbs** (`streetThingOf`), the same in every
    street of it: trees, benches, hollow telephone boxes, bicycles, scooters, hydrants, or only its lamps. A pavement
    reserves its whole floor, so `kerbRow` and `cornerThings` go down before it is laid.
  - **The cars of a stretch** have an idea too, shared with the car parks (`carIdeaOf` in `cityRecipes.ts`): parked as
    anywhere, all under dust sheets and nose to tail, the same car over and over, or hardly one left. A sheeted car
    costs less than half a bare one, which is why only they stand in lines.
  - Where the grid frays (`streetFraying.ts`): blocks adrift, turned every way across the street, leaning,
    sunk or hanging over the way; and fronts with nothing behind, propped on timbers round an empty middle.
- **Neon Rain** (the megablocks, `megablock.ts`, family `sprawl`, with the sewers and the back alleys): a walk
  between the tight and the enormous, laid out by `design/blockPlan.ts`. `megablockKit.ts` holds what its rooms
  share: blocks, windows, signs and walkways (`layDecks`). The signs spell nothing: motifs and characters in no
  alphabet (`construction/AGENTS.md`), a third of them blinking, swapping or failing. Over its open streets stands
  a city without end (`rendering/cityBeyond.ts`).
  - Its streets are hung with adverts at three heights: boards square to the front on struts over the pavement, so they
    face whoever walks along it (`streetBoards`), screens and banners several storeys tall above them (`adverts`), and
    signs on scaffolds along the roofs (`addBlockRow`);
  - **stacked streets** (`megablockStacks.ts`): shops at the paving and along walkways 4.3 and 8.6 m up, bridges
    across, stairs between them, and ways out beneath the blocks; and a knot of bridges over a crossing, one cut
    slantwise over the rest at the second storey;
  - **lanes** (`megablockLanes.ts`) 2.5 to 3.1 m wide, crooked through solid blocks from every opening to a
    court, with storeys built across them, rooms and washing hung out over them, and a stair up two walls of the
    court to a gallery of shops;
  - **plazas** (`megablockPlaza.ts`) of two chunks by two, under one tower that hangs from 21 m to 62 m on four
    pylons, with a well up its middle. Walkways round the pylons join over the borders, and a hologram stands on
    the steps in the middle. Each chunk builds a quarter (`plazaAt`), and all four are of one kind (`blockOdds`). Two
    kinds have no tower (`megablockSquares.ts`): a square sunk in steps to a black floor, every fifth step edged with
    light, whose hollow runs on from quarter to quarter (`context.hollowThrough`), and bare wet paving under one great
    ring of light;
  - night streets between blocks that rise out of sight, hung with neon at every height and huge adverts, with
    food stalls, steam and puddles; a small square round a drained fountain; an underpass beneath a block;
  - roofs planted in ranks with one thing to a stretch of them: antenna masts higher towards the middle, ventilators or
    cooling units (`roofCrops` in `megablock.ts`);
  - the court inside a block (`megablockCourt.ts`), come into under its cells: steel doors and galleries on all four sides
    (`dwellingKit.ts`, in the block's own panels and one neon to a wing), washing hung across, a square of rain overhead and
    not one sign;
  - a sky bridge (`megablockHeights.ts`), where the street gives out over a gulf between blocks whose
    windows go down storey after storey into the rain, neon running down its walls.
  - **where it meets the megastructure** (`concreteAndNeon.ts`, favoured along their border by `design/meetings.ts`):
    - a street at the foot of the structure (`buttressStreet`): neon down one hand, and on the other one wall with no top, ribs raking up it with
      lamps let into the ground between them, a number in no numerals painted as tall as a house, and the way on cut through the wall itself;
    - a lantern market (`lanternMarket`) under the structure's beams: shops down both sides, yellow paper lanterns under awnings on lattices of rod,
      crates and bicycles left before them. It is the one warm place there, so keep cold light out of it;
    - the megastructure has the outfall basin (`outfallBasin`): a building on one stem in black water, widening as it climbs until it is the
      ceiling, with pipes that pour from every side of it.
  - Nothing lies about its streets: air conditioners go up the blocks in stacks, one to a storey (`services`), and
    the only rubbish is one row of bins, all alike, put out for collection (`binsPutOut`).
  - Blocks built against an open edge leave the way over it free where `mouthAcross` puts it, as the sweeps do, so
    the streets of two chunks meet. A room that covers an edge wall with blocks names it in `context.builtOver`, and no front is
    drawn behind them.
- **Sewers** (`sewer.ts`, `sewerVaults.ts`, `sewerShaft.ts`, family `sprawl`). None of them climbs (`takesStairs: false`). They are tunnels
  first and rooms second: most of a walk is the egg-shaped tube and the wider trunk sewer (`tunnels.ts`), and a few of those in
  a row stand flooded to the waist (`design/floods.ts`). **Each hall is one
  idea under brick, in one light**, and no pipes or lamps are scattered over its walls.
  - A brick barrel from wall to wall (`roofWithBarrel`) roofs the three halls with a channel. In the channel tunnel bare bulbs
    hang down its middle. In the outfall the only light is a great round mouth of pale night at the end of the water. In the
    third a stair of five broad steps stands in the channel, and only water comes down it.
  - The chandelier hall (a great sight) is four brick piers round black water, with one lit crystal chandelier low over it.
  - The junction chamber has a round culvert in every wall that has room, all at one height, pouring into a sump under one
    beam from the street.
  - The rest are ribs of brick close as an animal's over an egg junction, a row of pumps all alike, a siphon arching over a
    sump, and a storm cistern of massive pillars standing in water.
  - The way down is a drop shaft (`sewerCascade` in `sewerShaft.ts`): a round brick well under a brick dome, a stair winding down
    against its wall. One thing comes down its open middle, the same all over a stretch: a ring of water with the light of the
    street inside it, water stepping down round weirs, or a string of lamps and no water at all.
  - What must stand against a wall asks for it first (`roomOnWall`), and the channel is laid to it.
  - Its walkways are mostly bare. In some wings one of the two holds a row of one thing (`lineWalkway`): the same chair
    drawn up to the water, the same bin along the wall, or crates.
- **Metro** (`metro.ts`, `metroRooms.ts`, props in `metroProps.ts`, families `city` and `sprawl`, and pockets elsewhere). Two
  lines run side by side through room after room, with a station every seven rooms and what is behind their doors in the row
  between (`design/metroLines.ts`). **No name, word or real emblem stands anywhere in it**: its sign is a lozenge.
  - The **tunnel** is a tube of iron rings with a track down it that swings slowly aside and back, so its middle comes from
    `metroSwing`, never from the room's own stream. Doors with a lamp over them stand in its side.
  - **A track never stops, least of all at a wall** (`metroLineKit.ts`, checked in `construction/tests/metroTracks.test.ts`). Where
    a line does not run on into the next room, its tunnel bends away into the dark with the track in it, a fence across it, and
    the way on foot goes past beside the fence. It bends as far in from the end as the doors there ask. A lone room between two
    others without a track, and with doors wherever it might bend, has had its track taken up.
  - The **platform** is its own tube beside the track, or one broad vault over both, with steps down to the rails at its ends.
  - Behind them are the **ticket hall**, the **relay room**, the **shelter** and the tiled passage of `tunnels.ts`.
  - Or the whole row behind a stretch is one **long passage** on foot from station to station (`metroWalks.ts`), a tiled tube that
    swings slowly aside (`walkSwing`), so there is always a bend before its end. Every other room of it may part round a pier, one way up a
    few steps and the other down. On a line given up the tiles thin out the further in it goes (`walkDepth`), to bare clay and pit props.
  - Some floors are no line but a **depot** (`metroDepot.ts`, `props/depotProps.ts`, `design/metroDepots.ts`): sheds of three tracks side
    by side, with trains left on them, pits under gratings, and shut doors where the tracks leave. The cars (`props/metroCar.ts`) have
    the true measures of one, 15.3 m long and 2.7 m wide, a car to a room.
    - A train that stands open can be walked through from end to end, from room to room (`addRaisedWay`). Each car of it has one door open
      on either side, over a staging with steps at both ends, so whoever walks between two trains goes up and over.
    - Where a room has a way out on both sides its cars stand open too, or nobody could get across.
    - Every sixth room is a crossing, clear of trains, and a room at the end of a shed is kept clear by its `variant`.
    - What a car has lost goes by its `wear` and its `look`, one of `carLooks`: panes, seats, straps. What is sprayed on it is
      laid over it afterwards (`sprayCar`), from a stream of its own.
  - **The mood says how far gone it is** (`metroWearOf`, `design/wear.ts`): in a hopeful one it could open tomorrow, in a melancholy one
    its lamps are out and its walls are sprayed (`metroWear.ts`), and in a menacing one the glass is on the floor. Paint on a
    curved wall is laid by `layOnLining`, broken glass by `props/shatteredGlass.ts`.
  - **In a city by the sea** (`isMosaic`, one floor in five or so) the tunnels are arches of concrete, and the stations low broad
    halls in white tile (`hall` in `stations`), their dado, columns and benches covered in broken mosaic (`metroShards`).
  - **Built lately** (`isModern`, `props/modernMetroProps.ts`), since the sixtieth edition: the same low broad halls in granite and white panels,
    light in lines, steel benches, and glass between the platform and the track with doors in it. One pair may stand open on nothing. The
    steps at the ends of a platform go round it, so nobody depends on that. Its ticket halls have gates of glass and no desk.
    From edition 63 on (`isModernThrough`) its escalators have sides of steel and glass, and its passages one line of light and blank
    hoardings lit from behind.
  - A **floodgate** hangs half down over a tunnel now and then (`hangFloodgate`), just high enough to walk under. A sea lock that
    lets out off a line does so in a room of the metro's own (`metroFloodRoom` in `seaLocks.ts`).
  - The **emergency stair** (`liftRooms.ts`, `escapeStairProps.ts`) goes up behind an iron door in a lobby outside the walk, and comes out
    of a brick hut in the woods, the snow, the corn, a waste lot or beside the railway of the estate (`design/escapeStair.ts`). It is four
    short flights with a lamp to each landing and hardly any light between. **The whole of it stands at both ends, alike to the last
    screw**, since whoever climbs it is moved from one to the other halfway: change nothing inside one end alone.
  - The **emergency lift** (`liftProps.ts`, `design/deepLift.ts`) did the same before it. Its rooms are retired (`isRetired`), and stand
    only in the worlds that settled one. A short climb is always a stair; keep a lift for depth, or for something strange.
  - The way up is the **escalators**, stopped, or the **escape shaft**, a stair wound up inside iron rings. Neither the
    tunnel nor the platform climbs, but for a few (`keepsToLine`).
  - **A floor given up is lived in** (`isGivenUp`), and is never less far gone than `left`: rusted rings, a barricade, a camp round a fire, roots through
    the lining, and light from what glows on its own. A whole floor is so, or none of it.
  - **A tunnel given up may stand in black water**, its track running on down under it: whole, down a long slope and up again
    (`design/dips.ts`), or with only its floor lowered (`design/floods.ts`). `isFlooded` tells either. No camp or barricade is
    left there, only roots.
  - the back alley is a lane 3 to 5 m wide between the tall brick backs of two blocks, built out from the
    walls (`laneOf`, `backBlock` in `alley.ts`) and kept as wide as its doorways, parted where a way out opens behind
    them, one lamp hung on a wire over it (`lampOverLane`); the fire escape well climbs
    on a switchback stair, a landing and a steep flight to each storey.
  - Each back alley room is about one thing, repeated and never strewn (`rankAlong`): a stretch of lanes has bins, skips,
    bicycles or doors all down one wall (`alleyIdeaOf`, one draw to a wing by `wingRandom`), the courtyard nine
    tables laid for two, the garages one car at every door but one, the bike shed ten places of one bicycle.
  - **Three rooms are the lanes of the old town with the city built on top** (`steepAlleys.ts`): `steepAlley`, `underTheBacks` and
    `washingWell`. They are laid by the town's own `buildTown`, in a manner of brick and iron (`fittings` of a `TownManner`,
    `props/backFittings.ts`), four to eight storeys high, and come up most beside the town (`meetings.ts`). Its lamps are
    the town's, and burn oil.
- **The flats** (`flats.ts`, `flatShops.ts`, `flatKit.ts`, props in `tenementProps.ts`, family `city`): the old tenement block behind
  the night streets, so a walk goes off a street into a building and out on the next one. Tile to the shoulder, damp
  distemper, few lamps, the rain and the city heard through the wall. It stands only in blocks within
  the streets, the alleys and the waste ground (`precincts.ts`), since it only makes sense with them round it.
  - **No room of it is a hall with something in the middle.** The house is one mass, and `hollowHouse` in `flatKit.ts` hollows
    out of it only what a room needs, with passages a body and a half wide in from each way in, all under one low ceiling. What a
    room is about is built along its walls, wherever nothing opens through them (`buildAlong`).
  - The entrance turns a corner to a passage with letter boxes from floor to ceiling down one side of it.
  - The corner shop has shelves to the ceiling, its counter in the window under a shutter stopped half way, and behind a curtain of
    strips the armchair and the radio of whoever keeps it. Its window looks on a covered way on the street's side.
  - The launderette is long and narrow, with machines built into both its walls. One tube in three works, so the one drum still
    turning lights the bench.
  - The cellar is a maze of lanes between cages of wire (`cellarPlan`), seen through from end to end, with a lamp and a chair in
    one cage at a turn.
  - The back stair goes down round the lift in a hall hardly wider than its well. The house stands over the way out at its foot, so it is
    built with `overWayBelow`, which keeps its walls from stopping anyone down there.
  - The landing is a dim passage of front doors, one of them ajar on a lit hall.
  - The light court is the one place the sky gets in: a well five storeys deep, cobbled, with other people's
    lit windows and their washing above it (`riseHouse`).
  - The flat is walked through from its front door to its back one (`homePlan`): a home of five to ten rooms, the smallest that
    takes a bath the bathroom, the largest to sit in (`roomsOfHome`). The television and the kitchen lamp are on.
  - Its stairs stand as open flights with iron bars round the lift, so the zone carves and coils nothing in `levels.ts`, and its sun
    is 0, which keeps skylights out of the stair halls.
- **The empty houses** (`emptyHouses.ts`, `emptyHouseKit.ts`, family `land`): rows of houses between the back gardens, left for
  years, with faded paper and the day coming in through grimed windows at the garden ends. They take the plans of the flats
  (`flatKit.ts`), and few things stand in them.
  - **The same house three times** (`sameHouse`): three houses of a terrace with holes knocked through their party walls, and in each the
    same chair at the same television. One might have been left yesterday, one is under dust sheets, and the garden has the third.
    They run in that order or backwards.
  - **Open to the sky** (`openToSky`): no roof and no upper floor, only the two papers of the two storeys on the walls, grass for a
    carpet, a tree in the front room, and a corner of upstairs with a bed on it at the top of its stair.
  - **Front rooms** (`frontRooms`): front room after front room in a line, each the same armchair turned to the same television under the paper
    of another decade. In one of them the chair has turned round.
  - **All their kitchens** (`longKitchen`): a row of the same stone sink, each under its own window, and all the tables pushed end to end and laid.
  - **The house with its floors out** (`guttedHouse.ts`): the connector. Every floor has been taken out, and the walls still have its
    rooms on them, four to a floor in papers of their own, with sawn joists where the boards were, a door shut on each landing that
    is gone, and one chimney with a fireplace for every floor. One of the fires, out of reach, is lit. In a low house the
    lamp hangs from the top.
  - Three rooms hold nothing but how the houses were built (`bareHouses.ts`): one loft over the whole terrace, a chimney and a pane to each
    house (`sharedLoft`); the stairs of every house side by side, each up to the same shut door (`everyStair`); and four empty
    rooms with the paper still clean where the pictures and the wardrobe were (`whereTheyHung`).
  - The way down goes to a brick cellar, never more than three storeys, since any deeper its last flight has no headroom.
  - A garden window (`addGardenWindow`) goes only in a wall that gives on a garden (`gardenSides`). A front room that can take none
    has a weak bulb, or it would be black.
- **Amber halls** (`amberHalls.ts`, `amberRooms.ts`, family `grand`): bare stone interiors in warm, low sun,
  drawn from Kahn's slots of light, Ando's walls and water, Zumthor's stone baths and Scarpa's channels, and
  from desert granaries and cisterns.
  - a hall of still water crossed by timber causeways to an island;
  - a stepped atrium three storeys high with a beam of light on one plinth;
  - a gallery of stone fins with bars of sun across the floor;
  - an archive of bronze drawer stacks round a single lamp-lit table.
  - Its rooms (`amberRooms.ts`) are each made of one thing, drawn in `amberHallProps.ts`: a **scriptorium** of one desk and
    the scroll written at it, hung in loops from the floor to the roof down both sides; a **loom room** whose one loom lets
    its threads out over the whole hall; a **granary** that is a hill of grain under the stream it still grows from; the
    **hall of the stopped sun**, where it rests on the floor in a ring of stone and is the only light; a **terrace** of
    nine bowls of black water; a cistern of columns on a 4.8 m grid out of dark water, with two timber walks; a chapel of
    light, benches in rows either side of an aisle facing a wall cut through with a cross of sun; and stone baths, four
    pools (or a resting slab) in blocks cut by a cross of dry walkways under slits of sun.
  - A thread or a shaft of sun costs more than it looks: thirty-two threads are enough for the loom, and one shaft for a room.
- **Megastructure** (`megastructure.ts`, its own family, kin to the concrete halls). Brutalism at a scale
  no one was meant for, with something of the far future in it. Its halls rise 30 m and often 40 to 60 m to
  a ceiling lost in the haze, and its chunks mostly open wide into one another. Every solid wall is
  honeycombed with dark cells for its first storeys. Above them colossal ribs stand out of the wall, and
  between the ribs it is laid in bands up into the haze: rows of slit windows many of them lit, deep ledges
  underlit by seams of cold light, and runs of greebled plant and ducts (`cellWalls`, `highCells` in
  `megastructureParts.ts`). Its parapets, stairs and pylons carry the same seams (`construction/elements/AGENTS.md`
  § Each place builds in its own idiom).
  - Its faces are dressed as buildings someone might live in (`megastructureFacades.ts`, `dressFace`): bays of
    translucent glass with a light somewhere behind them, balconies, outer stairs, risers, and ledges of masts,
    dishes and red beacons. Cables sag from one building to the next (`webOfCables`), towers climb on past
    a roof cut open (`towersOver`), and lit windows go on down the walls of a pit until the haze takes them
    (`lightsGoingDown`). All of it is drawn through `context.withDetail`, so it never shifts a room's layout.
  - a void crossed by grated bridges, with a stair winding down its walls;
  - a stair canyon climbing to a door that opens onto nothing;
  - a pipe gallery;
  - a colonnade of pillars too big for any building.
  - Its other spaces vary the scale (`megastructureSpaces.ts`): a chasm spanned by arches at three heights;
    a sea of rooftops seen from above, crossed on narrow bridges; a street of monoliths with alleys between
    them; a light well where one column of pale light falls the whole height of the dark; and a low passage
    cut through solid mass.
  - Its vistas (`megastructureVistas.ts`) are built to be looked up or down: a canyon of lights, a slot
    falling out of sight between walls pocked with thousands of lit specks, crossed by one heavy bridge
    under a hanging spire; a shaft platform, a machine-topped tower standing up out of a bottomless shaft
    with stairs zigzagging down its walls; a spire well, whose walls close in overhead round a spire hung
    out of the light; and a slab stair, a hall of shattered blocks round a floating stair to a door under
    a red sign.
  - **Two rooms show the structure up, down and ahead at once** (`megastructureEndless.ts`). Where a side of one leads nowhere
    there is no wall, only the view (`endlessView`, `openView`), and `design/endlessRooms.ts` sees that a good many do and deals one
    such room to every few. The **crossing without end** has no floor, roof or walls: bridges meet on the head of a pier as
    broad as a house, with a bench and a lamp. The **brink** is a hall whose far half has gone, with a walk cast out over the drop
    to a bench facing nothing. With a way in on every side it is a crossing.
    - **They lie deep in the place** (`endlessDepth`): none along its border, brinks from the second room in, and crossings from the third,
      so the vastness is come upon by degrees. The haze over the structure draws back in step (`world/Uncovering.ts`).
    - They are open to the weather and the hours under the lid (`design/AGENTS.md` § Weather).
  - **A causeway is one walk through up to ten rooms** (`causeway`, `design/causeways.ts`, from the sixty-first edition): under three metres wide, out over
    a gulf, with a `lowPassage` to come out of at each end, and two minutes long at a walk. Every district large enough has one.
    - The world lays it by itself, along the longest run of rooms a square of it has. It is level from end to end, and no edge along its sides can
      ever be opened (`sealed` in `world/WorldLayout.ts`).
    - What is past its sides is drawn for all of it at once (`rendering/CausewaySides.ts`), or the halls beside it would show.
    - The structure leaves a lane three bays wide round it, and **shows it from anywhere else** as a line of lamps on piers (`u_causeway`), so it can be
      seen before it is come to and after it is crossed.
    - **Nothing in them may seem to float.** A deck is as deep as a girder, and rests on a pier, a corbel (`corbelUnder`) or fins
      that step back to the face it is cast from. Its edges are low concrete walls, never a line of light, and a lamp is a
      plain block of white light.
    - Every way in is a doorway in the foot of a tower that stands in the same void (`raiseGate`). Piers fill the corners between
      (`raiseFrame`), tied by beams, but never a corner between two open sides, where one would stand in the view.
    - The view stands in front of the real wall, and takes it with `mountOnWall`, so no moulding comes through.
  - The stair lattice (`megastructureLattice.ts`) is all stairs to nowhere: flights that end on landings in the air, and
    over them others crossing from wall to wall with lit rails, every third with its steps on the underside.
  - People live in it, in a quarter of its own (`megastructureStreets.ts`, `megastructureHomes.ts`): a slot of a street
    under a roof forty metres up, capsules hung out over it and a way through under the cells to whatever is behind them; a
    square with one tree under one cold lamp; a car deck open to a drop, every car sheeted but the one with its headlamps on;
    a tower of cells with its front wall gone, one of which can be walked into; and pods bolted up and down a pillar. Its
    climb is a **street of steps** with a hatch every few of them (`steppedStreet`), and its other descent a **well of
    hatches** (`frontDoorWell`).
  - **Whoever lives here lives in the structure, never in a house set into it.** Nothing in it is rendered, papered, boarded
    or curtained, and no door is a front door. `dwellingKit.ts` holds what its homes share: hatches in deep portals, hooded
    slits of glass, capsules, galleries behind parapets (`addGalleries`), and a cell that can be walked into (`addOpenHome`).
    `homeLookOf` takes what they are made of from the finish of the wing they stand in, so they match it by themselves.
    Inside, bunks, counters and tables are cast where they stand (`props/cellProps.ts`).
  - One or two of its homes are lit in each room, a line of light down the hatch, and nothing lies about. That light only
    tells against the dark, so a new room there keeps the rest unlit.
- **Shopping mall** (`mall.ts`, `mallShops.ts`, `construction/elements/mallHall.ts`, props in `mallProps.ts`, families `retail` and `city`): a mall
  on a grey afternoon, open and empty. **No name, number, word or price stands anywhere in it**: a fascia has only the pale patches where letters were.
  - **The concourse** is raised the same round every room of it (`raiseConcourse`, `concourse` in `mallKit.ts`): shopfronts 1.3 m out from the walls
    on two storeys, galleries on columns, and a vault of glass over the floor between, whose day is its light. Two are never alike, as each front is
    drawn by lot: a window with a light on, a grille, a shutter, a hoarding, or glass on the floor.
  - On its floor stand **planters** with seats round them, **stalls** under sheets, **horses for a coin** and a booth for photographs, the dry
    **fountain**, and the **food court**, whose counters have lit boards with nothing on them.
  - **The upper floor can be walked only in a court with escalators**, both galleries and a bridge, as far as the grilles let down across them.
    Everywhere else it is there to be looked at, and holds no floor.
  - Behind the fronts are **shops** (stocked, bare or gutted), **department stores** and the **corridors** the stock came by. They hang their lamps
    under a dropped ceiling with `context.underSoffit`, as the real one is 8.6 m up.
  - It ages by its mood (`wear.ts`): lit windows go to grilles, then to hoardings, then to broken glass; the palms dry up; panes come out of the roof.
    In the creepier moods the mannequins have left the windows, and all face one way (`outOfTheWindows`).
- **Airport** (`airport.ts`, `construction/elements/airportField.ts`, props in `airportProps.ts`, families `work` and `retail`): an airport
  at the hour when nothing flies, its lamps turned down. **No name, number, word or arrow stands anywhere in it**, on the board least
  of all. Its rows run on through room after room (`design/airportHalls.ts`).
  - The **concourse**: two walkways that have stopped, the great board over seats with every flap turned to black, shops with their
    shutters down and light under one of them, and a baggage carousel going round very slowly with one suitcase on it.
  - Before the gates (`airportDepartures.ts`, `props/departureProps.ts`): **check-in**, two ranks of desks behind a line that folds back and
    forth between its belts, and **security**, two machines and an arch to each in a wall of milky glass that stops short at both ends.
  - What the halls share, their lamps, their seats and the statues that stand in line, is in `airportKit.ts`.
  - The **gates** along it: seats back to back before a wall of glass, and a desk where a screen may have been left on. A door in the
    glass stands open onto the field now and then. Neither the hall nor the field builds a wall there (`airportSide`): the hall glazes it.
  - The halls are raised over whatever stands in them (`raiseTerminal` in `construction/elements/terminalHall.ts`): a ceiling of pale
    boards that swells from side to side and meets the next room's, on white steel columns that branch. Keep what stands in a hall clear of
    `columns`, or that column is left out.
  - **The mood says how far gone the halls are** (`design/wear.ts`): boards down from the ceiling, seats gone, panes cracked or out. In
    the uncanny moods statues wait in the seats and in line at the desk (`design/waitingStatues.ts`), and in a menacing one the line has
    turned round.
  - The **field**, open to the night: the apron, painted in stands; steps on wheels that can be climbed to where a plane's door would be;
    one airliner; the runway, its white lamps going off both ways; and the grass past it. Its lamps are drawn from afar too
    (`drawFarField`), so they never stop short.
  - The **airliner** (`props/jetliner/`) has the true measures of the commonest one there is, 37.6 m long and 34 m across, so it stands
    over nine rooms (`standOf`). Each room draws the triangles whose middles lie in it, near by and from afar. `form.ts` holds its
    measures. Change it there, and not by eye.
  - A **skybridge** (`props/skybridge.ts`) runs to its door from a door in the gate's glass: up a stair with walls, through the round room
    it turns on, and along the tunnel to the cabin. Steps go down from its cab to the apron. It passes from one room into the next over
    the ground, which a room says with `addRaisedWay`.
  - The **cabin** (`jetliner/cabin.ts`) runs through three rooms, from the cockpit's door to the back galley, and lets out by the door at
    the back, down steps on wheels. Over the middle room its aisle only `passesOver`. The whole plane has one mood (`planeMoodAt` in
    `WorldLayout.ts`), so it is as far gone at its tail as at its nose: lockers open, masks down, somebody still in a seat.
  - No stair stands out on the field (`isOnField`): where the next airport lies higher, there is a wall.
- **Viaducts** (`viaduct.ts`, `construction/elements/viaductDecks.ts`, families `megastructure` and `sprawl`): empty roads in the air
  by night, one over another, in a fog with no bottom to it (`design/viaductLines.ts`). **No sign on them says anything**, and none
  points.
  - Every room is a length of road: a road both ways, a road one way or a gangway of grating down each row, with the air between it and
    the next, and a road across them all every few rooms. Where two stretches meet, both have a deck all along that side.
  - What is not road is cut from the floor, with a parapet along every brink (`brinksOf`). **A closed side between two of them has no
    wall** (`isAir`), so a road that was never joined to anything stops in the air, its bars sticking out, behind a board with a red lamp.
  - The roads over and under (`spansNear`) are laid over the whole world alike, so each runs on from room to room. Nobody can get to
    one. Their lamps light nothing but themselves.
  - Along them are **signs** as big as a room, **toll booths** with every arm up and one light on, and a **lay-by** with a telephone on a
    post and now and then a car.
  - From afar a room is drawn as its roads alone (`drawFarViaduct`).
- **Mainframe** (`mainframe.ts`, props in `mainframeProps.ts`, families `megastructure`, `sprawl` and `work`). The machines
  that ran the place, added to long after everyone had gone, and still computing something. It is what the megastructure is
  not: low, close, shut in behind doors, and lit by the machines themselves.
  - **It is cold, clean and awake, never broken.** Nothing in it rusts, leaks or sparks, which is the works' part. What is
    wrong with it is that it is all still running.
  - a **maze of racks** five cells across, most of its ways blind, with a desk and a lit screen at the end of one or two. A
    pillar that breathes cold stands at every corner, slots in the floor let its blue light up, and a few walls are glass, so
    the way on is seen before it is found. A rack is left out wherever a doorway needs its floor;
  - a **wall of screens** of up to thirty-two, before rows of consoles with nobody at them. In one room out of four
    every screen shows the same thing (`oneThing`). What hangs off its back is there to be walked behind;
  - a **tape hall**, always in the cream, teak and warm light of when it was new (`finishIn`): banks of drives in one colour of
    enamel, their reels turning, round a processor that counts on a panel of lamps.
  - its great halls (`mainframeDepths.ts`): a **tower of racks**, a ring of them round a trunk of cables, tier on tier until the
    haze has them; a **chasm of machines** crossed by one narrow bridge; and **endless aisles**, rows as high as a house
    under lines of light, which run on from room to room where the floor is one hall (`design/longAisles.ts`). A row stands at the same
    four places across every room, so never move one;
  - a **memory room**, a slot between two walls of glass slabs, red from floor to roof. Shelf after shelf goes dark and comes
    back (`forgetting`), some slabs are half drawn out, and a few lie on the floor in the order somebody took them down;
  - the crawl **under the floor** (`underFloor` in `burrows.ts`), lit through the slots by the aisles overhead.
  - Machines far off or high up are bays with a line of lamps to a shelf (`addRackCliff`), a tenth of what a rack costs. Racks
    anyone can walk up to are `addTwinRack`.
  - Rooms here take a stair wherever they can. Where they do not, stair halls fill the borders between its floors.
  - **Every small lamp keeps to one of five blinks** (`blinks`), so thousands of them are a few rows of paint and one draw.
    Their glows burn low, or the colour is lost in the glare. `signalRed` is a light too: a red cable is `plasticRed`.
  - What screens show is a sheet of sixteen pictures (`materials/textures/screenTextures.ts`), named in order by
    `screenPictures`. A new picture takes the place of one of them, or the sheet grows by a row.
  - Where its halls open up, the structure goes on past them without end. The arch chasm, the monolith
    street, the catwalk grid, the light well, the colonnade, the stair lattice and the slab stair often cut
    their roofs open (`openOntoStructure`), and the chasm and the catwalk grid often fall away with no bottom
    (`addChasm` with `endless`), as the sea of rooftops always does. The canyon of lights and the spire well
    always open their roofs, and the canyon and the shaft platform always fall away. Above and below lie
    storeys of slab and colossal pylons, drawn where the sky would be (`rendering/structureBeyond.ts`). These
    choices draw from a stream of their own (`openingRandom`).
- **Furniture store** (`furnitureStore.ts`, family `retail`, with the car park and the arcade): a showroom
  path between staged room sets, with arrows on the floor where it is the way on (`design/AGENTS.md` § The way
  on), where some sets have a lightbox for a window; a
  self-serve warehouse of pallet racking five beams high to 8.8 m, its blocks back to back with a numbered
  board and guard posts at each aisle head and location cards on the beams; and the
  checkouts. Off the path lie departments that each sell one thing (`furnitureStoreHalls.ts`), and an exit with a hot-dog
  bistro, tall tables and bays of nested trolleys.
- **Car park** (`parking.ts`, `parkingLevels.ts`, `parkingSets.ts`): bays are painted in full, with a back line, a kerb line at
  the lane, columns every second line and now and then a blue bay for the disabled (`bayRow`). What has become of the cars is
  one idea to a stretch (`carIdeaOf`), and nothing lies about between them. The rooms are
  the bay rows either side of a lane, an island of back-to-back bays (`bayHall`), a four-metre drive lane
  between long walls with parallel bays behind them (`driveTunnel`), the helix ramp, and a square **ramp
  well** (`rampWell`): five flights between corner landings wind down round a concrete block to the storey
  below, the way out running under the second flight. Ducts, jet fans, cable trays and sprinkler lines hang
  from its ceilings (`design/ceilingPlant.ts`).
- **Fairs**, one set of rides in three open places and two halls that stand among them. Each room in `fair.ts` is a factory over a `FairStyle`: the
  zone, its odds of lit bulbs, its kind of light, its stripes, its rink deck and whether its iron has rusted.
  Every fair is laid out as a theme park gone to seed (`fairPark.ts`):
  - Paved promenades wind from every opening to a hub, kerbed, branching now and then into a dead-end spur
    with a bench. The beds between them are all of one shape and one planting in a room, and a kerb never runs
    over other paving. Only the lakeside has a pond.
  - **One hand painted a fair.** Every ride, stall, booth and pole of a wing wears the same two paints
    (`fairPaint`), and what a stall gives away is in them too.
  - Lamps go round things in order: one ring of poles and bulbs round a ride (`festoonRing`), benches in a ring
    facing it, a ticket booth at one corner (`boothAtCorner`). A ring burns as one lamp, for the frame's sake.
  - A lane of stalls runs straight through its room (`layStallLane`), each side of it one trade from end to end
    (`stallRows`). Every second stall is lit. Nothing is strewn about, neither on the ground nor on the counters.
  - Rides stand set back behind low railings, a gate where a path meets each, on a paved round or a kerbed
    forecourt. The big wheel has a zigzag queue of rails before its gate.
  - Every fair room calls `layPark` first, which winds the paths and keeps them clear, and `plantPark` last,
    which draws them and fills the ground left over.

  - Behind the rides the sky is crossed by a scenic railway (`addCoasterLine`): some rows of chunks, by the
    seed alone, carry its track on from one chunk to the next. A recipe whose own structure reaches that high
    says `standsTall` and takes none.
  - `fairWonders.ts` adds the sights found round a corner, each with its night and park takes: a great wheel
    walked under, a helter-skelter climbed by its spiral stair to a deck and ridden down, a coaster yard, a
    big top with its ring and bleachers, a mirror maze that opens on a carousel and a dark ride's black flats, with real faces pressed through them (`drawPressedFace`).

  The open places:
  - **Overgrown park** (`ghostPark.ts`, family `overgrown`, with the forest and the fields): a fair left
    decades ago in pale daylight, shut in by the blocks of the town it was built for, after Pripyat. A rusted wheel with yellow gondolas, dodgems in the leaves under a bare
    roof, birches grown up through it all (`grownOver`). In one place the ride itself is gone (`whereARideStood` in
    `leftGrounds.ts`), and nothing has grown on the round it stood on.
  - **Abandoned fair** (`fair.ts`, family `fairground`, which runs into the empty lots and the forest): at
    dusk, almost every bulb dead. Its rooms: the midway and sideshow alley (a paved lane between stall rows),
    the carousel, tea cups, swing ride, helter-skelter and ring of horses, the big wheel, dodgems, ghost
    train, haunted house, hall of mirrors and tent camp, then a plaza (a fountain, a clock tower or a
    bandstand), a lakeside promenade and the gate, with turnstiles and ticket booths.
  - **Night fair** (`nightFair.ts`, family `nightFair`, which runs on into the clubs, the sprawl and the
    megastructure): the same rides lit up at night, with a carnival gate of bulb letters, a fun house behind
    a screaming face with a clown painted over it, its mouth the door, a freak show and a waltzer under an
    arch. In an eerie, creepy, menacing or melancholy wing it burns warm bulbs, a carnival; in any other,
    neon (`carnivalMoods`).
  - The walk runs from day to night through them, never straight from the park to the night fair.

  The halls (`design/precincts.ts` places them):
  - **Fair under the roof** (`nightFair.ts`, zone `fairHall`): the night fair under striped canvas on
    trusses of bulbs, painted flats seen from behind round its walls, and spotlights throwing cones of
    coloured air down on each ride (`underTheRoof`). It is also met from the arcade and the megastructure.
    `hallRides.ts` adds its older rides: a carousel under a glass roof of its own, a penny arcade with its orchestrion,
    lit from its cabinets, and dodgems in a ballroom. They are those of `fair.ts`, built with a `roofed` `FairStyle`,
    which takes no wheel.

- **Botanical gardens** (family `gardens`): one district of glasshouses and Japanese gardens, where the sun is always about
  to set (`hours: 'gold'`). **The light comes first**: a room here is judged by where its shafts fall.
  - **Glasshouses** (`winterGardenArchetypes`, zone `winterGarden`): brick piers with tall arched windows, dark iron overhead, and
    planting so thick the paths are the only floor. `underGlass` (`gardenKit.ts`) puts the house round a recipe, under one of
    its `roofs` (barrel, dome, triangles or slats) and in one of its `climates`, which say how misted the glass is.
    `layGardenPaths` winds paving from every way in to a hub, and `plantThickly` fills what the paths leave, tallest first.
    - In `palmHouse.ts`: a palm house round one great traveller's palm, a palm court of tubs in straight rows, a shade house
      under slats, and a walk at the height of the crowns, met only below a door a storey up.
    - In `climateHouses.ts`: a gully of ferns, one row of cacti each taller than the last, the same orchid two hundred times
      turned to look at the one empty pot, and a fig that has filled its house.
    - In `leftGrounds.ts`: a house dug over in straight ridges from wall to wall, with nothing planted in it.
    - The lily house, the open cage and the glasshouse in a glasshouse are below, among the strange rooms.
  - **Japanese gardens** (`japaneseGarden.ts`, zone `japaneseGarden`): out of doors, each room one thing. A red bridge over a still
    pond, a hall on an island, a pavilion under willows, raked gravel with fifteen stones of which one is always hidden,
    a grove of bamboo, a walk under maples and a round gate. Where a wall closes them in it is low and white, so the next
    garden's trees stand over it.
    - In `japaneseHills.ts`: a stream from corner to corner under cherries in flower, with a cedar bridge and a tea house,
      and a hill of clipped bushes with a pavilion on top, from where you see over the walls.
    - In `japaneseHouses.ts`, the insides that are there to look out of: a house of straw mats and paper walls round a pond
      behind glass, and a hall of boards so dark and smooth that the maples stand on their heads in it.
    - `japaneseKit.ts` holds what they share: ponds and their banks, lily pads, maples and what they let fall.
  - Keep them quiet: water, stone, and one colour to a room. A pond is waded (`pondDepth`), and mirrors the garden once more,
    so what stands round it is drawn twice.

- **Cathedral** (`cathedral.ts`, `cathedralGrown.ts`, `cathedralRuins.ts`, family `sacred`, which also reaches into `heaven`): a
  Gothic church of grey stone, done out pale, soot-dark or ruined, under pointed vaults on clustered shafts
  (the `gothic` order). Tall windows of coloured glass throw their own pattern across the floor, through dusty air.
  - The nave is an aisled hall between pointed arcades, with pews, grave slabs, a font and sometimes a pulpit.
  - The crossing lifts a lantern high over an effigy tomb or a font. The choir has facing oak stalls, and a
    high altar on a step before a gilt screen and a rose window.
  - The chantry chapels are altar bays behind low oak screens with votive candles. The chapter house is an
    octagon with a window of lancets under tracery in every face, ribs fanning from one pier, and stone seats round it.
  - The cloister walks round a mossy garth with a well, and the crypt is an undercroft of groin vaults ribbed
    over squat piers on a square grid, running on past the walls into the next crypt (`addCrossVaults`, in
    `construction/elements/vaults.ts`), without a window, lit by its candles alone. The bell tower is a spiral stair up to a bell frame.
  - The ruined nave stands open to the sky, its piers whole, broken or gone, one heap of fallen vault under the hole it left, among moss and ivy. The
    burnt chapel holds charred pews and fallen beams, dark but for embers all the way up its aisle.
  - **A stretch of the church has one glass** (`design/churchGlass.ts`): gold, crimson, sea blue, clear grey, starry night or
    leaf green on every wall of every room, or the sunrise and sunset of the Sagrada Família, cool on the walls the sun comes
    up behind and burning where it goes down. The mood leans it. Small panes follow it (`smallGlassOf` in `sacredKit.ts`).
  - **A room with a story of its own breaks from its stretch** (`roomGlazings` and `windowless` in the same file, which the golden spires read too). The chapels
    stand in starry night, the drowned nave in sea blue, the Nativity in leaf green and the ruined nave in clear grey,
    while the crypt, the burnt chapel and the Passion have no window at all. Give a new room its own light there.
  - Two halls hold one thing each (`cathedralHalls.ts`): a drowned nave, its pews in their rows in still black water that
    has the whole floor, candles adrift down the aisle; and a labyrinth, a bare hall with a way of pale stone laid seven
    times round its floor to one candle (`shared/labyrinth.ts`, which the turf maze of the downs is cut to as well).
  - Five rooms are grown rather than laid (`cathedralGrown.ts`), after Gaudí's Sagrada Família.
    - The forest of stone: columns that branch from glowing knots into a vault of folded stars, tiers of windows
      round it. Giants stand half in the rock, and bodies have grown into the feet of some trees. Where the world
      frays, the knots are eyes.
    - The crown of stone: eight columns leaning in to one enormous eye of light, with someone in stone hanging
      in the air under it.
    - The hall of the Nativity: a crowd coming out of the wall in one mass that drips like wax, and a pillar of
      bodies winding up to the vault. Everything in it is soft.
    - The hall of the Passion: its opposite, all hard planes, after Subirachs and Picasso. Somebody stands bound to
      a broken column among people with two faces, helms or no face at all.
    - The chapel of glass: a great traceried window in every wall that can take one, and one figure kneeling
      where the colours meet, or a giant's head sunk in the floor.
  - **Each wing of it is Gothic, ruined or a basilica** (`design/AGENTS.md` § What has become of the church). The rooms of the last
    two are in files of their own:
    - In the ruins (`cathedralFallen.ts`): the roofless choir, arches going over it one after another, most of them broken off
      in the air, the stalls still facing each other in the grass and one candle lit on the altar; and the fallen crypt, a ragged
      hole in its vault with the day coming down on a hill of masonry, and the lids of the coffins moved.
    - **Somebody is in each of them.** In the choir one crouches on a broken pier and another stands behind the altar. In the crypt a
      black track leads from a coffin whose lid is off to whoever stands in the darkest corner.
    - In the basilica (`basilica.ts`, props in `basilicaProps.ts`): the great nave under a gilt coffered barrel, a figure in gold
      before each pier and a lamp hung in each arch; the domed crossing, its dome painted with people looking in, over a canopy on
      winding columns with nothing under it; and the fresco gallery, a low passage whose every wall and vault is a picture, golden
      heads on pillars between them.
    - The golden altar stands free at one end of its hall, and can be walked round: four winding columns, the Laocoön in gold in the
      middle, and over it a burst of rays with daylight at its heart. Its candles are lit.
    - The hall of saints has robed figures in gold twice life size on their plinths. One plinth is empty, and all the others have
      turned to look at it. The confessionals stand in two ranks with their curtains drawn, a light on behind one.
    - **Nobody painted in it has a face**, and in one picture in four they have all left (`ceilingPictures` in `materials/wallSheets.ts`).
- **Golden Spires** (`celestial.ts`, family `heaven`): white marble and gold that climbs storey over storey into
  a light with no source, its walls worked in gilt tracery (the `aureate` order).
  - The hall of golden trees has white-trunked, gilt-limbed trees under a glowing vault, on a floor inlaid
    with gold rings.
  - The spire stair winds up round a column of gold light. In its corners stand gabled tabernacles with a gilt niche
    (`construction/elements/gardenPieces.ts`).
  - The sanctuary is a round hall under a dome on a drum, open at the oculus to one beam that falls on a golden
    altar, a ring of slender piers under a ring beam round it.
  - The blossom garden is quartered like a cloister garth: four marble beds, a white blossom tree in each, round a
    basin, in white walls without a window under a roof of sky.
  - The reliquary is made like the inside of its own casket: a round chamber gold to the point of its vault, with no
    window and no lamp but the little gold house in the middle.
  - The seam of light (`lightSeam.ts`) is a bare white hall without a window, open along one thin straight line over its floor and up
    its walls, with the gold behind it.
- **Flower Hills** (`heavenFields.ts`, zone `meadow`, family `heaven`): rolling hills in flower under a pink
  sky, gravel paths winding over their tops from every opening to a hub, and white arches standing
  in the flowers. Its ground grows tufts of flowers among the grass (`flowers` in `design/groundCover.ts`).
  - The hills are sown in fields of one flower each, poppies, cornflowers, daisies, lavender or buttercups, tens of
    metres across, which meet along ragged lines (`design/flowerFields.ts`). A bed never mixes them. The trees in
    blossom are all pink or all white over a stretch.
  - The flower hill has beds of tufts, trees in pink and white blossom and a white bench by the path.
  - The garden temple, a great sight, is a ring of white columns under a dome, open all round, the paths meeting beneath it.
  - The house in the poppies (`poppyWalls`) is three roofless white rooms one inside another, red poppies for a floor.
    Its doorways stand in line, or each room is entered from another side. Green arrows on its whole walls point along
    them where that is the way on.
  - In `heavenLandforms.ts`, somebody has drawn on the hills. The bulb fields are sown in ruled stripes, a colour to each,
    which run on over the whole world, with one straight lane down a furrow; they are a quarter of their own. The spiral hill,
    a great sight, is cut into one path that winds up to a bench. Both stand alone, so no wild flowers grow among theirs.
  - The white arches stand astride the paths with flowers spilling through. The sunflower field is
    sunflowers in rows taller than a head.
  - The bench in the flowers (`rainbowFoot`) is retired.
- **Above the Clouds** (`skyway.ts`, zone `skyway`, family `heaven`): the floor gives way, and railed ways of
  glass and white stone cross the air very high over the land. **There are no right angles and no mazes**: a
  way runs long and straight, or sweeps in a long curve, from opening to opening, along one of two lanes about 45 m
  apart (`design/skyLanes.ts`, see `design/AGENTS.md` § The journey). Most rooms hold no way at all and are open air
  (`openSky`), with nothing in them. **Leave them empty**: the emptiness is what makes the bridges look high.
  - **The bridge is the variety** (`construction/elements/skyBridges.ts`). One kind carries the ways for a stretch of
    five rooms or so (`bridgeOf`). In heaven it is an arcade, a suspension bridge, a pointed nave with no walls, a bare
    deck on a deep keel, or a colonnade. Over hell on earth it is a ribcage, black masts leaning away, a basalt
    viaduct, a knife of a keel, or a nave with its ribs broken. All of it stands outside the rails, under the deck or
    well overhead. A new kind crosses each border at one height, and says whether its deck is of glass and how it is railed.
  - **The way out is one long straight slide to the ground** (`buildStraightSlides`, planned by `design/skySlides.ts`). It sets off
    from a landing beside the way, rooms before the end, and comes down at the foot of the sky (`skyFoot`), where the tower's
    stair climbs back up. Before a deep place that foot is the floor of a crater. **It never bends**, and every
    room it crosses keeps clear of it.
  - In worlds planned before edition 22, a lane that comes to a built place far below ends in a tower instead (`skyChute`,
    `stormChute`): slides fall round it to the door, and a stair inside climbs back up. Keep both for those worlds.
  - Two ends make one way (`wayAcross`). Three or more meet on a round terrace (`hubRadius`). Where a
    neighbour is skyway too, the crossing follows a slow swing in the world shared by its whole row of rooms
    (`swing`), so a way runs on through many rooms as one long curve.
  - **The ways climb and fall in long gentle slopes** (`design/skySwells.ts`). Build them level: the slope lifts whatever a
    room holds once it is built. Anything that must stay where it is drawn, as the land below or a slide through several
    rooms, goes in `context.steadily`.
  - The lines the ways run along are in `construction/elements/skyPaths.ts`, since they are drawn from far off too
    (`construction/AGENTS.md` § Stand-ins in the distance).
  - The ways are one distance field, and one slab is traced round it and railed along its sides
    (`traceField` in `construction/elements/sweep.ts`). A line of the field that lies exactly on the tracing
    grid breaks the outline, so keep cuts off it.
  - Where its bridge is glazed, a way is paved in glossy glass, in panes with gilt joints (`addPaneJoints`). Its colour
    holds for a stretch of rooms (`glassTints`): clear, rose, amber or violet, and ruby or smoke in hell on earth.
  - **They are climbed to from the ground in one great climb** at the foot of the sky (`skyFoot`), wherever a
    room over the clouds lies beside open land. The hill carries on under it (`standsOnLand`), and in the
    middle stands a round tower 36 m high or more (`planAscent`, `construction/elements/roundTower.ts`), a
    stair winding up against the inside of its wall round a thread of light. In worlds planned
    before edition 22, straight slides fall from its head side after side round the tower, back down to the hill, leaving
    room under them for every way in (`ascentCorners`).
  - **Outside the door of a home that hangs among the clouds** the same tower rises with no land under it (`cloudTower`,
    `stormTower`). Never bring a hill up to that door: whoever leaves the house steps out into nothing but clouds.
  - **Between the ways, a climb is a straight stair with a straight slide beside it** (`addSlide`). A long one
    slants across the room to fit (`tilts`), its foot kept clear of the borders and facing the way that comes to
    it. A round tower stands in the air only where no straight stair fits (`towersTo`).
  - The land falls away 200 m under the skyway, from the foot of the sky to a chunk in (`aloft` on the zone,
    `buildLandBelow` in `construction/shell.ts`). The house and the hallway of home hang in the air, so no land
    climbs to them, as a long white gallery (`construction/elements/skyGallery.ts`). Out of reach of what is drawn,
    the hills and mountains below are marched in the frame (`rendering/landBelow.ts`), under a sea of cloud whose loose banks drift over the
    ways at times (`rendering/CloudSea.ts`).
  - **Nothing hangs on the rails, and no lamp stands on the ways.**
  - **The sky over the clouds and the flower hills is empty.** A ship, a balloon or a whale up there distracts from the
    solitude of the walk. Nothing flies, floats or hangs from nothing there, and neither the `floatingThing` oddity nor the
    stones a mood hangs up (`moodMarks.ts`) come under any open sky. The rooms built round such a thing (the moon, the swings, the ship, the halo, the balloons, the kites)
    are retired (`isRetired`). Give these places wonders that stand on something.
  - The cloud walk is the plain way, now and then with a bench on its terrace. The
    stair into the sky climbs to its raised openings, and is built only where there is one.
  - The island in the sky is a round lawn in flower on a cone of rock, with a tree in blossom on it. The
    gate in the clouds is a white arch across the round terrace, facing the first way in.
- **Hell on Earth** (zone `fallenSky`, in `skyway.ts`, family `underworld`, a pocket of `heaven`): the ways
  above the clouds gone dark. A wing of the skyway whose mood is menacing is laid as hell on earth instead
  (`fallen` in `world/zoneMap.ts`), and its mood stays menacing. Because the underworld holds it too, heaven
  and the underworld are kin, so a dreamer who leans dark is led on from heaven down into hell.
  - Its rooms are the skyway's own, built again in its zone: the path above the storm (`fallenWalk`), the
    stair into the red sky (`fallenStair`), its foot on the land (`fallenFoot`) and the gate over the storm
    (`fallenGate`). Its ways are the same ones broken (`brokenWay` in `elements/skyPaths.ts`): straight slabs
    slewed to one side and the other, where heaven's sweep. Where a way meets a place it cannot open onto, the wall is a black cliff.
  - **The aurora is its only light.** No lamp burns there, and the light on the ways is the aurora's red
    (`Atmosphere.aurora`, the hemisphere of the zone). A storm is nearly always rolling in the cloud below, flashing through
    the sea of cloud, its thunder coming from under your feet. Balls of fire fall far off, only once somebody has walked
    there for a while (`rendering/Fireballs.ts`).
  - Its ways end as heaven's do, one straight slide going down to the ground, its rims lit red, or into a crater before hell.
  - In worlds planned before edition 22, a way may end at the slide into hell (`hellChute`): straight slides, their
    rims lit red, fall side after side round a hollow black tower, from 13.5 m to 90 m into the earth, to a
    floor at the door to hell. A stair winds up inside the tower, so the way back is on foot.
- **Catacombs** (`catacombs.ts`, `catacombHalls.ts`, families `sacred` and `underworld`): low galleries cut in
  soft rock under the church, sinking a storey for every room in, lit by candles that are mostly out.
  - Burial galleries are cut as the Romans cut them (`catacombGalleries.ts`): passages about a metre and a
    half wide that bend and branch on the slant, their walls banks of loculi in relief (`addLoculiBank`), some
    sealed with a slab, some open on bones. Cubicula, square chambers of three metres, open off them with no
    door, arcosolia round their walls (`addArcosolium`) or a tomb along one. A branch ends in a cubiculum or
    a bricked-up niche. A maze of galleries is the same with the walls brushing both shoulders.
  - **There is always a light to make for.** A stretch of galleries keeps one lamp burning where they meet, or one by each tomb
    (`addVaultLamp`); every hall is lit from one place, and candles on ledges only help.
  - An ossuary chapel has bone arches on piers of skulls and a chandelier of bones. A well of bones is a shaft walled
    in skulls, the same chandelier let down into its mouth so the light comes up out of the floor, its stair winding
    down to the galleries below. A flooded crypt lies under black
    water but for a deck along the walls, two rows of piers in it and candles adrift.
  - A hall of effigies holds stone coffins in ranks under groin vaults on squat piers, everybody carved lying as that stretch
    buried people (`drawRecumbent`: praying, hands crossed, or under a sheet), one lid pushed aside and a light in it.
  - Two halls have their walls full of people (`catacombWalls.ts`). The tower of the dead goes up 25 m, niche over niche, a small
    lamp in every fourth, its floor bare but for a ladder to a niche made up as a bed. In the corridor of the dead they stand in
    two rows of stalls in robes, heads bowed; one stall is empty, and one of them is looking up.
- **Old Cemetery** (`cemetery.ts`, `abbey.ts`, family `sacred`): graves on rolling ground at dusk in the mist,
  bounded by iron railings on a low wall (`form.border`) that let the next graves show through, laid out as Victorian garden cemeteries and parish churchyards are.
  - Sections of three rows of stones all facing one way with a grass path between sections (`layRow`). A stretch of them is
    of one age, and one thing at most stands among them: yews, dead trees or an angel.
  - Four railed family plots of one size squared off by grass walks, the same monument in each over a whole stretch; a
    street of mausolea of one size and stone in two ranks, their fronts to a gravel way that runs on through the next
    rooms; an open grave shored and bearered, a runway of boards to its edge and a spade in the clay.
  - **A ground of white stones** (`whiteStones` in `burialGrounds.ts`): plain stones all alike in ranks that run on from chunk
    to chunk, and nothing else. Now and then one has its back to the rest and a lantern lit at it.
  - **A circle of tombs** (`tombCircle`, a great sight): ten doors facing out under one cornice, an old tree grown out of the
    turf on top, one door ajar on a light. The way goes round it.
  - The ways in: a lych-gate set in the churchyard wall (`boundaryWall`) with an avenue of yews, and the gate
    chapels, two small chapels for the two faiths under one lintel in the middle of the room, a gravel drive running
    through between them and yews down both its sides (`addGateChapels`).
  - A ruined Cistercian abbey on its real plan: the church, an aisled nave between two broken arcades with a
    square east end of three lancets (`ruinedAbbey`), and the cloister, a garth with a lavabo ringed by an arcade
    and walked round, the church wall to the north, chapter house east, refectory south, cellarer west (`abbeyCloister`).
  - A parish church gone to ruin, its roof all rafters over a nave of pews, a chancel arch and a narrower
    chancel with a triple lancet and an altar slab; and a family vault whose stair winds down into the dark.
- **Hell** (`hell.ts`, family `underworld`, a pocket of the `depths`): below the deepest caves, where the rock
  burns. It is hollowed out as the caves are, its rock run and set in folds and crags, and goes down three storeys
  for every room in. Most rooms are low and close; now and then one opens into a vast hall of lava.
  - Lava runs brim-full in a channel just below the floor, lipped with a rim of rock and crossed by a bridge
    of rock or of iron hung on chains. The foot of every wall smoulders, its cracks burning orange and cooling as they
    climb (`hellBasaltHot`). It lies in a lake in the middle of a chamber, black islets in it and the ways running round, and pours down a wall into a
    pool. An abyss with a red glow far down it is crossed on chains. The lava creeps
    under a black crust (`materials/nodes/lava.ts`), its light dragging over the rock with it, always behind a lip or a parapet, never where you can walk into it.
  - Its stairs are hewn, never built: every flight, landing, tower and balcony is left standing in the rock as
    the cave is carved, the flights climbing in tunnels and ledges cut into it, lipped with rock rather than
    railed (`hews` in `carvings`, `levels.ts`; `construction/elements/hewn.ts`).
  - **A stretch of hell is made of one ordeal** (`ordeals` in `hell.ts`), thick in every room of it and nothing beside
    it: thorns and spikes of basalt overhead, little fires down both sides of every way, the damned sunk to the hips in
    the walls with every third one molten, rills and seams of lava, walls scored by nails, or hooks on chains. The
    commonest is none, bare hot rock. A room with something of its own says so (`ordeal` in its `Dressing`).
  - **Nothing of an ordeal stands on the floor** but fires no taller than a hand: the ways fill most of it, and a spike
    in the way is only in the way.
  - A figure in the rock leans out further than the rock overhangs (`addSunkFigure`). Set straight in, it is buried whole.
  - A hall of cages hung in ranks at one height, fires burning beneath them; a hall with a ring of hearths nobody tends. In
    both the hearths are the light, and the fires at the mouths only glow (`dimMouths`); a great iron
    gate with a red crack between its leaves and a giant of the damned either side; a warren of low burrows;
    and an inferno, a hall lost in smoke above a broad river of lava with a colossus beside it.
  - A hot squeeze a shoulder's width wide; the descent, a jagged hole with fire falling down the middle of it
    and a ledge winding down round it, the fire its only light; and a slope of slag banked into a stair up to a ledge.
- **Nightclub** (`club.ts`, `clubVenues.ts`, `clubHalls.ts`, `clubCrushes.ts`, `clubCrowd.ts`, `clubRigging.ts`, family `nightlife`, a pocket of the city and the sprawl, kin to the
  arcade and the back alleys): a club that never closes, its crowds cast in black and most of them looking at you, done out in black paint, raw
  brick and slab, or plum velvet. Its beat plays for minutes at a time, a new track each time, and rests a little: a distant thud
  through the walls of its small rooms, loud in its halls (`design/nightlifeBeat.ts`). The light
  moves by steps: strobes that chase, lasers that sweep, tiles and panels that wander through colours.
  - Great rooms after the clubs there really are (`clubVenues.ts`), each done out in its own floor and walls whatever
    its wing's finish (`ChunkContext.finishIn`). The dancers over the crowd are cast in gold, chrome or sequins
    (`props/clubStageProps.ts`).
    - The podium hall, a superclub's: a great drum with three dancing on it under rings of light, four lesser
      podiums with poles round it, and fins of light running colour along the walls.
    - The island pool club, after Ibiza: white walls and neon arches, open to the dusk over a lit pool with
      dancers on drums in the water, palms, linen-hung daybeds and strings of bulbs.
    - The mirrored room: low and velvet, its whole ceiling mirror, so the dancers dance upside down overhead,
      with mirrored columns and horseshoe booths.
    - The cages: a rusted works with people shut in pens of chain-link down its walls, black against red tubes, and
      dancers in cages hung on chains.
    - The power station: colossal concrete piers, shuttered windows, speakers hung on chains, hard white beams.
    - Smoke comes and goes with the room: thick in the power station, now and then on the podium hall's and the
      cages' floors, hardly ever in the mirrored room or on the island.
  - Tight rooms: a black corridor with a coat check, a store and a smokers' room off it, a red light over every
    door; a narrow strobe corridor of identical doors; the toilets, with ultraviolet tags on the walls; booths
    behind a velvet rope, their tables ringed with light under a ceiling of LED dots; a chill-out room of
    beanbags in one colour, all turned to a lava lamp as tall as a person or, in other wings, to two dance machines;
    the DJ's back room; and a hall of mirrors where a frozen dancer
    on one side of the glass has its twin on the other.
  - The corridors, the strobe run and the tunnel of light are about two metres wide, and people line them
    (`lineTheWay`) against one wall and then the other, never two abreast. Most watch you come. More stand
    about in the toilets, the chill-out room and the DJ's.
  - Every door of a black corridor opens on the same small room, all over a wing (`furnishCell`): a coat rail, boxes, a
    smokers' room, or someone standing with their face to the back wall.
  - Rooms packed from wall to wall (`clubCrushes.ts`), where winding ways a body wide are all that is left:
    - The crush: low, under LED dots and chasing strobes, nearly everyone along the way turned to look at you.
    - The circle: the crowd has drawn back round a hard white light, every way crosses the middle of it, and
      nobody is dancing.
    - The queue: velvet ropes under a strip light, the crowd behind them looking you up and down, and two on the
      door a head taller than anyone, arms folded, pointing you out.
  - A close passage that presses in too: a tunnel of light
    hooped with rings that roll through colours, small rooms off it holding fused dancers, a figure with its
    face in the corner, a blinder that flashes at whoever looks in, or a mirror.
  - Huge halls rising 8 to 12 m into smoke, billows of it rolling over the warehouse's, the main room's and
    the laser hall's floors: a warehouse rave on a grid of concrete pillars under trusses of
    moving heads and blinders; the main room, with a DJ's island stage, a floor of lit tiles, a mirror ball
    bursting into beams, an LED wall and a mezzanine. Both have a bar along a wall (`barAlongWall` in
    `clubHalls.ts`) under a ceiling dropped over it. The VIP booths stand on a dais of three low steps behind
    their rope; a laser hall of crossing fans of green, red, violet and cyan; a packed floor of dancers
    under chasing strobes; the arena, a stage under an LED wall, beams crossing in an X from its truss, CO2
    jets firing off it and blinders flashing at banks of the crowd; and the hall of the fused (below).
  - The crowds are black lacquered dancers frozen mid-move, arms up and heads back, turned every way, the
    lasers caught in their gloss (`props/figures.ts`, `props/clubProps.ts`). They murmur like a crowd far off,
    as statues do. The floors are polished black and mirror the beams. In the halls, banks of the crowd stand
    pressed into one body (`throng`).
  - **The club grows hysterical as the world frays** (`hysteriaOf` in `clubHalls.ts`): a quarter of the way
    where it is plausible, all the way where it frays most. The more hysterical, the more dancers are cast in
    a style of the dream's (many-armed, stacked heads, headless, melting), and the more of the crowd has run
    together into pale wax (`props/fusedBodies.ts`): knots grown together at the waist, towers of bodies with
    one plunged in head first on top, a mound of flesh with bodies surfacing, one pair of legs carrying three
    bodies, and chains of dancers sunk into one another's backs. The hall of the fused holds little else.
- **School** (`school.ts`, `schoolPlan.ts`, `schoolRooms.ts`, `schoolHalls.ts`, `schoolLectures.ts`, `schoolStairs.ts`,
  `schoolSets.ts`, `schoolStudies.ts`, family `learning`, with the offices and the fields): every school at once after the last
  bell. A wing takes one of seven finishes, and the finish is its era (`schoolEraOf` in `schoolRooms.ts`): a 1970s
  secondary in green tile (finish 0), an infants' wing in sky blue, an old grammar school of parquet and
  panelling, a university of terrazzo and concrete, and three modern primaries (finishes 4 to 6) of smooth
  plaster over an orange, blue or yellow dado on purple or grey carpet or orange lino. Its props are in
  `props/schoolProps.ts`, `props/classroomProps.ts`, `props/modernClassProps.ts` and `props/lectureProps.ts`,
  its helpers in `schoolKit.ts`.
  - **Corridors line up.** Between two school chunks a door opens at the middle of the edge, 2.2 m wide
    (`centredDoorWidth` in `zones/learning.ts`, read by `WorldLayout`), so the 2.8 m corridor of `planSchool`
    meets the next chunk's. A cross corridor runs from every side whose opening lies on that line. An opening
    off the line, as from another zone, leaves a classroom a way runs through (`passage`), furnished without desks.
  - **Floors.** The school's level profile climbs up to three storeys (`elevation.ts`). Where a wing stands a
    storey above its neighbour, the lower chunk is a stairwell or one of the zone's rooms that take stairs.
    The corridor wings and halls do not take stairs, so the stairwell is the way up.
  - a classroom wing (commonest): a corridor with a 45 to 60 m² classroom either side and a door onto it. The
    corridor wall carries lockers, coat pegs, cubbies, display boards, honours boards, radiators, benches, a
    fountain, a fire extinguisher or a vending machine, by era (`corridorFittings`). The rooms by era: infants'
    with low tables of four to six, a carpet nook, a sink with trays, cubbies, displays and bunting; grammar with
    iron double desks, a master's platform with a high desk, a blackboard and an easel; secondary with paired
    tables and moulded chairs, a whiteboard, projector and screen, posters; university seminar rooms with a U of tables; a modern primary (`modernClassroom`) with a whiteboard beside an
    interactive screen, a teacher's desk, a sink, tray units on castors, a reading corner of rug, beanbags and
    a shelf, a bench of computers, painting boards, a strip of portraits and a letter frieze, and triangular
    pennants across the room. Its tables are one layout the room picks, repeated over the floor: blocks of four
    tables for six on red or blue shell chairs, rings of six trapezoid tables with white shells on orange
    seats, wave tables in orange and green on mushroom stools, or tables for two with sled-base chairs.
    Modern wings glaze only the corridor's long sides, so boards and friezes keep the front and back walls;
  - **the halls each made of one thing** (`schoolSets.ts`, props in `props/schoolHallProps.ts`), every one of them set out
    in lines or in rings with one of its things not like the rest:
    - streets of lockers two storeys high, one standing open with the light of the lane coming out of it;
    - story time: three rings of tiny chairs looking in at one three times too big;
    - a dinner hall under a barrel of plaster and oak ribs (`roofWithBarrel` in `grandKit.ts`, which the sewers share), two
      tables the length of it and the same yellow tray at every place;
    - an assembly hall where rows of chairs face a red curtain the height of the room and one lit chair before it, and
      where a door behind the curtain lets you in at the back of it;
    - an exam under a clock three metres across, with one desk turned to face the others;
    - a refectory of one table that goes the whole way round, and a chair in the middle;
    - a great hall walled with honours boards up to the roof, one of them still blank;
  - a stairwell (a connector, weight 0): a tall hall built round the stair hall's dog-leg stairs with half landings
    and rails, windows as tall as the hall (`raiseOverOpenings` lifts the ceiling before they are cut), noticeboards, an
    extinguisher and exit signs. One thing goes the whole way up the well, by the kind of school (`stairWells.ts`): paper
    planes stopped in their flight, a pendulum over a ring of pegs, or pupils' chairs stood on one another to the roof;
  - a sports hall of thirty-six climbing ropes in line, and in `schoolStudies.ts` a science lab lit by nothing but the gas
    burners on its benches, an art room where a ring of easels all hold the same portrait of whoever sat in the empty chair
    between them, and a library of low shelves in two rings or of steel stacks in line;
  - a lecture theatre (`schoolLectures.ts`): straight tiers of red tablet-arm chairs raised from the lecturer's floor,
    lit by the white screen of a projector left running,
    two aisles of steps with lit nosings, side aisles and a back walkway at floor level, a panelled back wall;
  - a lecture amphitheatre: nine curved terrazzo tiers of tablet-arm chairs fanning from the lecturer's floor;
  - a campus quad.

- **Art gallery** (`gallery.ts`, `galleryModern.ts`, `galleryHalls.ts`, `galleryVaults.ts`, `galleryExtra.ts`,
  `galleryTurbine.ts`, `galleryIndustrial.ts`, `galleryCourts.ts`, `galleryAbsurd.ts`, `galleryUpended.ts`, family
  `art`, with the palace, the amber halls
  and the concrete halls): white rooms, vaulted picture halls and halls built too big for any door, in the manner
  of the great old museums and of a modern one in an old power station. Paintings come from the old, surreal and
  abstract subjects in `design/artworks.ts`. Its props are in `props/galleryProps.ts`, its helpers in
  `galleryKit.ts`: `dressWalls` and `dressFloor` give a room its own colour or brick or concrete over the wing's
  finish, and paintings hang on that as on the wall itself.
  - **Vaulted halls** (`galleryVaults.ts`, built by `vaultedHall` from a `VaultedStyle`):
    - the long gallery: two solid walls inset 2 m from the chunk's sides, each with one doorway where the chunk
      opens, slate-blue (or lilac, green) over a stone dado with grilles, four big gilt canvases a side at eye
      level with a rope before each, pilaster pairs under the ribs, granite floor (chequered now and then), a
      coffered barrel vault with a lunette and a rectangular skylight over every bay, a statue on the axis;
    - the gilded gallery: the same hall with a sky-blue vault coffered and ribbed in gold, silk walls and glass
      cases of treasure down the middle.
  - **Picture halls** (`galleryHalls.ts`): a rotunda under a painted or white dome ribbed to its oculus, a gold
    cornice at its foot, canvases in two tiers round its wall, columns and statues; the room of the small
    picture, a portrait behind glass on a dark panel with a curved brass barrier and rope queues; a room of dark
    paintings under a black ceiling with a spot over every canvas.
  - **Library, panels, stone** (`galleryExtra.ts`):
    - a museum library: a double-height room with a balcony of balusters round two or three sides (`addGallery`,
      with its stair), bookcases along the walls under huge canvases, long reading tables;
    - a room of early panels: white walls, dark boards, small gilded panels hung in clusters of four to six and a
      low white two-step platform with a figure among glass cases;
    - a stone hall: two walls of thick piers with deep doorways down a hall with a barrel vault and a glazed slot,
      grey terrazzo, statues on the axis. The walls stop short of the chunk's ends so the doors there stay open.
  - **Turbine hall** (`galleryTurbine.ts`): 16 to 20 m high over a polished reflective floor, steel trusses, a
    glass strip down the roof, glazed light boxes projecting from one long wall at two or three levels, a
    ledge along a wall with a long ramp down from it, a bridge overhead and one work taking the floor (a hung
    sun, a crack, a huge piece sized to the hall).
  - **Industrial halls** (`galleryIndustrial.ts`): a raw concrete tank, round, with a projection before benches or
    a shaft of daylight on a piece; a brick gallery of oak boards, trusses and white partitions hung with
    abstract work on both faces.
  - **Courts** (`galleryCourts.ts`): a sculpture court under a glass roof, its floor in granite, limestone or
    terrazzo rising in two limestone steps to a terrace with a horse or a figure on a plinth, trees in tubs; a
    hall under a glass pyramid in a steel lattice, a pit sunk in its granite floor with stairs down on every side
    and a figure at its foot.
  - **White rooms** (`gallery.ts`, `galleryModern.ts`):
    - a white cube, now and then walled in grey, lilac, blue or ochre, with one show in it (`whiteCubeShows`): a
      series of one subject, a single piece in the middle of a bare room, or a line of pictures no bigger than a
      hand (`hangInLine`); a salon hang in silk;
    - a hall of vast canvases 9 to 11 m high; a sculpture hall, barrel-vaulted with a statue in every blind arch and one colossal piece on its axis (`standCentrepiece` in `design/artworks.ts`); a cast court of plaster, holding a column in two
      lengths or one traveller with a suitcase twelve times over (`castCourtWorks`);
    - a museum atrium (`museumAtrium`): a stair hall with an information desk and a colossal piece;
    - an installation hall with nothing in it but one work that takes the whole floor (`installations`): a thicket
      of threads with a hollow in its heart, ranks of one object, a hill of pigment, a red block cut through by a
      passage, or one huge form;
    - a quiet room; a black box with a film; an enfilade of cabinets (`cabinetEnfilade`); a print room of one
      subject.
  - **Where nobody stopped anybody**, a wing of its own (`design/quarters.ts`). Each room is one absurd idea carried out with
    all the care a museum has: ropes, benches, labels, good light. **It never winks**: nothing in it is there to say that it is
    a joke, and nothing beside the idea is odd. None is after a work that exists, and a new one must not be either.
    - The ideas (`galleryAbsurd.ts`): the monument to a pea, steps, winding columns and a gilt canopy over one pea on a
      cushion; the queue, ropes laid back and forth with empty shoes standing in line for a door that comes up to the knee; the
      sea, leaking, a storm that comes in over the foot of its frame on to the boards, buckets under it; the room of
      useless things, twelve plinths with household things that cannot be used (`props/uselessThings.ts`, a new one is an
      entry in `drawings`); the piano that went on, its keyboard climbing out of its end in a spiral and through the roof; the
      room that listens, plaster ears on every wall round one chair; and the pictures leave, a file of framed pictures walking
      out on bare legs past the patches where they hung.
    - The building as the work (`galleryUpended.ts`): the room on its side, drawn as it stood and tipped over whole by
      `asItStood`; the room, to scale, a model of itself with the same ways in, and in it the model, a pencil lying across a
      corner of the walls of all of them (`drawModel`); columns that stand aside from a way winding between them; the
      upholstered room, padded and buttoned to the ceiling, its only cushions of marble; and the wall that came undone, with a
      zip, a day inside it and the night round the back.
    - Four of this wing no gallery could have made (`impossibleGalleries` in `index.ts`): the leaving pictures, the room on its side,
      the columns and the undone wall. They come up only where the world has grown strange, as the surreal rooms do, and at the
      end of a dead end. The rest may be met anywhere.
    - They do their walls out with `context.wallIn`, not `dressWalls`, so that no seam shows beside a tall opening, and are built
      `undisturbed` (`galleryKit.ts`): nothing is dressed, left lying or painted on the walls beside the one idea, and no lamp is
      added to its light, so the recipe itself must give enough to see by.
  - **Light and looking-glass**, the wing beside it, by the same rules: one idea a room, no wink, no work that exists.
    - In `galleryMirrors.ts` the mirror is wrong about one thing: a great frame with no glass, everything before it set up again
      behind it the wrong way round, and one mistake among it; a dead chandelier that burns in the black pool under it; a
      looking-glass stopped as it burst into the room; the well with no end, walked over on a pane; and cabinets that go on for
      ever in forty centimetres (`addEndlessCabinet`, a new shape is an entry in `endlessFigures`).
    - In `galleryLights.ts` the light does what light does not: it stands for the shafts of columns; it hangs in lengths of neon
      that are a door from one pair of shoes and nowhere else (`addScatteredDoor`); it comes out of one lamp dark; it throws
      the shadows of other things (a new one is an entry in `mismatches`); and it turns overhead as a kaleidoscope.
    - **A real mirror is soft and never shows another mirror**, so a reflection that has to be sharp, endless or mistaken is
      built (`elements/mirrorImages.ts`). A room of neon lies on `galleryBlackGlass`, which hangs all of it under the floor again.
    - The pool, the burst, the columns, the dark lamp and the shadows are among the `impossibleGalleries`.
  - **One thing over and over**, a third wing by the same rules (`galleryPatterns.ts`): something repeated until it is a place,
    in light of its own. No work that exists, here least of all: spots go on what we have made up.
    - The room that is flat from here throws one slide over furnished walls, floor and ceiling (`drawProjected`), so that from a
      white spot on the floor the furniture cannot be seen. A new slide is an emissive `thrown…` material
      (`textures/thrownTextures.ts`) and an entry in `slides`.
    - The mercury garden and the colony grow the same `swellings` (`props/patternPieces.ts`): of looking-glass in a papered room,
      and of black lacquer come out in spots that breathe (`drawSpotted`). Both are among the `impossibleGalleries`.
    - The rest are the gullet, neon ribs down the length of the hall; the tide that stopped, lanterns hung to the shape of a
      sea; the picture that will not keep still, two wheels of bent spokes, one of them hardly turning; the lantern with holes in it,
      whose light goes round floor and ceiling with it; and the line that would not stop, over every surface there is.
  - **Tunnels and chimeras**, a fourth wing (`galleryTunnels.ts`): tunnels of light, each inside a room of light that has
    nothing to do with it (`props/tunnelPieces.ts`). Their light runs, and the lamps that go with it run too, over glass, floor
    and bronze: a throat of bent looking-glass under a tide of lanterns, frames of light whirling about the way through, and
    two tunnels that cross where a chimera goes round.
    - **A chimera is made of scans** (`props/chimeras.ts`): cut clean, turned, joined, gilded at the seams, and thinned to about
      the triangles of one scan, with a coarse one far off, so it costs what a statue does. A new one is an entry in
      `chimeras`. Thin first and cut after, or the edges come out ragged.
    - A tunnel deals its ribs into `groups` that light together, since every group is a drawing of its own.
  - The vault cuts the ceiling open (`ceilingHoles`), so `hangPainting`, which wants clear wall, goes first
    and `addBarrelVault` last.
  - **Paintings.** Each subject has three canvases, each painted from a seed of its own
    (`paintingMaterialOf(subject, variant)` in `materials/catalog/artMaterials.ts`); the genre files are
    `classicPaintings.ts`, `surrealPaintings.ts` and `abstractPaintings.ts` in `materials/textures/`.
    `drawPainting` and `hangPainting` choose the canvas from where the picture hangs, without drawing from
    `context.random`, except for the subjects in `firstCanvasSubjects`, which keep their first. Frames: gilt
    for old masters, `gothic` for a deep gilt frame with pinnacles, `modernFrames` or `bare` for recent work.
    `hangAltarpiece` hangs a gold-ground cluster.
    Every classic subject and the figurative surreal ones are repainted stroke by stroke after they are composed
    (`paintingFinish.ts`: oil or light); the abstracts stay crisp. Figures, faces and horses are in `paintingFigures.ts`.
    The jokes (`absurdPaintings.ts`, `absurdSubjects`): an egg going down into the sea, chairs out at grass, a storm in a
    teacup, a sitter with a long neck. Only the absurd rooms hang them. They are in no other list, since a longer list would
    change the pictures in rooms already visited.
  - **Pieces** (`props/artPieceProps.ts`, picked in `archetypes/galleryPieces.ts`): `addHugePiece` raises mirrored
    blobs, curved steel to walk between, stacks of boxes, standing stones, a totem, a hanging spiral, a thin
    walking figure, a tower of lit radios, a giant spider, a dress form covered in spines, giant apples, bulbs
    and chairs and a beast on stilts. Its `plinth` option stands the smaller pieces on a low round white plinth.

- **Courtyards** (`courts.ts`, zone `courtyard`, of no family: they stand only in the middle of buildings, `design/precincts.ts`).
  Four chunks make one court, each building a quarter turned to the middle (`courtOf` in `courtKit.ts`), and the
  building's own windows look down on it from all sides (`elements/courtFacades.ts`). **One thing to a court, and nothing
  else in it**. `courtOf` on an archetype names the buildings it may stand in:
  - the convent's cloister, for a hotel, the baths or a cathedral: a Christmas fir among cyclamen, or rocking chairs round a fire;
  - a school's playground under one hopscotch that winds in from the walls to a ball in the middle;
  - a hotel's four pools; a palace's parterre, each quarter the mirror of the next; a lawn between offices, a desk on it;
  - a gallery's raked gravel between blank walls, for one huge work; a cathedral's cloister, a walk under arches round a
    garth with one old tree;
  - one hot bath as wide as the court, in the middle of the baths, a black rock in it to hold on to;
  - in the concrete halls, a lake held up to the chest between walls, with the ways through it cut to the ground and a
    rowing boat afloat at eye level (`courtLake.ts`);
  - in the white-tiled dream, knee-deep water from wall to wall and one pool ladder going up out of it into the sky;
  - in the car parks, the open deck (`courtYards.ts`): painted bays with nothing in them, the building's decks going up
    all round with their lamps on, and the round ramp in one corner, overhead from its first turn;
  - behind the clubs and arcades, every string of bulbs still lit, run down from the walls to one hoop over one white chair.
  - in the furniture store, a lawn mown in stripes, one room set standing on it with its sign and lamp hung from the sky,
    and the store's arrows going round it (`courtGrounds.ts`);
  - in the sewers, a storm channel 3 m deep with walkable sides, a skin of water on its bed with the sky in it, and a flood
    line on its walls, over the doors and over anyone's head. The walk and aprons round the top stay level, so every door is
    met on the flat (`courtGrounds.ts`).
  - on the school's playing field, the exam (`courtDrifts.ts`): file on file of the same desk and paper on the mown grass,
    lines unbroken across the four rooms, a walk left all round them, and one chair gone over. Laid from edition 21;
  - in the offices too, every sheet of paper come down and drifted to the sills, a mound walked on as it is seen, parted
    before each door and stair, and one lit window open over it (`courtFacades.ts`). Laid from edition 21.
  Each court has fronts of its own height (`design/standingHeights.ts`), from a blank 7.6 m to 15.5 m of church.

- **The sea** (`seaBed.ts`, `seaDeep.ts`, `seaRooms.ts`): each room lies as far out from the waterline as its `offshore` says, in metres and
  for each of the two seas (`design/AGENTS.md` § The sea), so the coast is always walked in order:
  - a beach with what the tide left on it; the shallows, rocks standing out of the water;
  - where the land breaks off instead (`landsEnd`), the clifftop with its railing, or the bank or wall that hides all but
    a strip of the water (`seaCliff.ts`);
  - where the land stands highest, the cliff that a path winds down (`seaWinding.ts`, its shape in `design/windingWay.ts`): a bench
    at every turn with the water under it, and steps between them. On a resort's shore the hotel is built against the rock:
    white houses stand at the turns, one over another, bougainvillea hangs down the face and the convent's colonnade
    (`raiseColonnade`) runs along the brink;
  - the same cliff higher and nearly sheer, with a stair cut into it (`carvedCliff`, in the same file; its rock in
    `construction/elements/carvedCliff.ts`). Every run of the stair is one of three things (`stretchOf`): a passage through a
    buttress with a window on the sea, a roof of vines on poles that the sun comes through in beams, or open, with nothing
    beside it but a lip of rock, a rope on iron pins or a rail of poles. No run has what the one over it has. Scrub grows in
    thickets where the rock steps back, and boulders lie in the water at the foot;
  - over that stair, the convent's gardens (`hangingGardens`, laid by `seaGardens.ts`): ledges held up by walls of rough stone, flowers
    planted along the top of each and hanging down it, a paved walk and a railing at every edge. A scene stands every 13 m along
    a ledge (`round`), **always turned to the sea**: the colonnade, a white house built back into the wall, sofas before a broken arcade,
    a warm pool at the railing, a deck under cane, lemons, the chapel, an old tree over two benches. A new one is an entry in
    `sceneOf`, set out by how far it lies out to sea and along the shore of its middle. One that stands across the border of two rooms is laid by
    `context.acrossRooms`. Lines and places on a cliff's face are in `faceLines.ts`;
  - where a beach is cut off, and at the headlands it ends at, the spur of rock across it (`seaSpur.ts`), which the layout lays by hand;
  - the bed, with kelp, wrecks, whales' bones and drowned statues; the dim, where less and less stands;
  - in the deep, the slope, a single file of lamps going down some of it, and the floor below. Among their mud and rock are
    black smokers (`addSmoker`), people of drowned stone going down together, one of whom has turned round, the bow of a
    ship with lamps lit behind her portholes, jaws to walk in by with a lure hung in them (`addGreatJaws`), and an empty
    diving bell on its cable (`addDivingBell`). The bed slopes, so what lies in pieces has each of them on the ground under
    it (`groundInFrame`), and a wreck lies along the slope (`settled`). **No daylight reaches there, so whatever is to be seen needs a light by
    it.** Most of that is what grows there: meadows of stalks with glowing tips, one colour to a stretch (`growGlow`);
  - Now and then a door stands down there with the light on behind it (`seaDoor`). It comes out on a dry beach, of another
    kind of place where one is near enough (`setWayToShore`, `WorldLayout.otherShore`).
  - Rarer still, an iron lock (`seaHatch` in `seaLocks.ts`), its door up the slope towards the shore and the rest of it buried
    under a bank, comes out high in the rock of a pump room, over a stair down to the floor, in a place under a roof
    (`lockRoom`, laid only by the layout). Small lamps on stakes lead down to it, in the colour of the
    place it lets out into. See `design/AGENTS.md` § The sea.
  - Something black has come up through the drain of every lock and taken hold of it (`addGrowth` in `props/lockProps.ts`).
    **Inside, it grows alike at both ends**, since the one becomes the other in the dark; outside, each has its own.
  - Rarest of all, a lake lies at the bottom of the sea (`seaBrine`), black and still, with a shore of shells and a rowing boat afloat
    on it, its lantern lit.
  - the lip, bare but for now and then one last thing set facing the dark: an armchair, a lamp still lit, a door, a
    bed or an angel; and the abyss, which holds nothing and is never reached.
  - **What one shore alone has** (`seaRooms.ts`, built from `props/shoreProps.ts`) names it in `shores`. Each stands in water
    that still has the day in it, on ground levelled for it, and comes up a few times in a bay:
    - off the graves, a flooded nave with a window alight; off the dunes, a temple and its god's head;
    - off the sea walls, a fort on legs with a lamp on, high over the water; an outfall as wide as a road, to walk through,
      which the city has too; and at their foot a stair as wide as a street, straight down into the water (`addSeaStair`),
      laid along the least line over the bed so that it never sinks into it;
    - off the city, a tenement to walk into, a window lit on a floor nobody can reach; off the hotel, the bandstand,
      its chandelier lit over two dancers of stone, and a length of its corridor, lamps on, its doors locked and rattling
      (`addHotelCorridor`); off the fair, the big wheel, half out of the water;
    - off black rock, a cave bored through a stack, fire in a crack down its floor;
    - off the wood, the marsh and the riviera, a corner of the sleeper's own bedroom, the lamp by the bed still on (`seaBedroom`);
    - off the city, a street of the estate on the hill as well (`drownedStreet` in `seaStreet.ts`): two houses with every blind down but
      one, which has stuck short of its sill with the light on behind it, a street lamp lit, the bins put out, and a garden gate
      standing open that is the way on up;
    - whoever the great wave takes comes round in one of these (`ownRooms` in `design/washedUp.ts`), so each has open floor;
    - from most beaches, a jetty to walk out on; above the snow, the wood and the strand, a cabin with its door on the latch.
  - By the streets and the snow the beach has the coast road over it (`coastRoad.ts`): its worn lines, a car left on it now
    and then, a rusted railing and mostly dead lamps by the city, leaning poles by the snow. It draws from a stream of its
    own, and the tide leaves less on a beach under it.
  - Every room first gets what is rooted in its shore's floor (`layShoreBed` in `seaGround.ts`, one entry a shore), then
    whatever of the reefs and kelp forests runs through it (`layWildBed`): both go on from room to room, with bare bed
    between.
  - **Every stretch of the coast has one idea, or none.** Nothing made by people is strewn there:
    - `seaTales.ts` tells what was done on a stretch, in lines that run on from room to room, all facing the sea and going
      on under it: rows of chairs, a queue of cars under street lamps, mourners of stone, an avenue of obelisks. Nearly half
      the stretches have no tale. A new one is an entry in its shore's list in `tales`.
    - `layGreatThing` (`seaThings.ts`) lays the great things of the bed one kind to a stretch: ships here, heads there.
    - `seaRelics.ts` lays what the shore itself lost to the sea, as far down as the day comes, one kind to a stretch as well: a
      fair's horses making for the deep, a telephone box with its light on, a motel's sign still lit, a drowned stand of trees,
      jars, mines on their chains. A stretch has either these or the great things (`isLostStretch`). A new one is an entry in its
      shore's list in `relics`.
    - Whatever stands at the heart of a wheel drawn on the bed (`layWheelHearts`) is one thing, upright, facing the shore.
    - `strewSeaThings` scatters only what the sea itself moves or what grows: rocks, wrack, driftwood, ice.
    - A room of `seaRooms.ts` has nothing in it but its own, and no oddity comes to the sea (`keptEmpty` in `oddities.ts`).
  - **What lives there gathers** (`seaLife.ts`, its shapes in `props/reefProps.ts`): sea grass and urchins where there is light, fans of
    coral and sponge on rock below, sea pens in the mud down to 46 m. Each shore has its own (`lives`), in rich stretches with bare
    bed between. The smallest of it, and the smallest stones, are drawn only from near (`smallThingsWithin`).
  - One room in eleven has a shoal hanging in it that has stopped (`hangStoppedShoal`), every fish turned to the deep. What swims
    is never in the rooms, and never stops.
  - Wrecks are the ribs of wooden ships (`addShipRibs`) or the bow of an iron one, plates gone from her sides
    (`addIronWreck`). Statues are cut in drowned stone or cast in bronze the sea has had for a century.

## Rooms with their front on the sea

Fifteen kinds of place under a roof have a room that looks out on the beach they meet (`seafrontRooms.ts`; where they are
laid is in `design/AGENTS.md` § The sea). The others, such as caves, sewers, crypts and the works, only have doorways onto it. **Each does one thing, facing the water**, and nothing else comes in: no art, no
oddity, nothing from a neighbour, only what was left on its desks and tables.

- the hotel's ballroom, its gilt chairs in rows before the long windows, one of them turned to watch whoever comes in;
- the palace's throne, a red carpet running from its foot out to the beach;
- the office's boardroom, every chair on the one side of its table; the school's classroom, its desks turned from the board;
- the gallery's white room, whose only work is the sea in a gilt frame, with a rope and a bench before it;
- the car park's deck, open to the wind, its cars nosed up to the wall; the store's beds, made up and priced for the view;
- the brutalist hall, shut but for one slot at the height of the eye; the megastructure's, one armchair and a lamp before
  glass 26 m high; the amber hall's bare piers, with nothing in it at all;
- the arcade's cabinets, turned round to play to the window; the club's crowd, stopped and looking out;
- the cathedral's pews, facing clear glass where an altar would be; the baths' row of empty loungers;
- the white rooms' pool, run to the foot of the glass so that its water seems to go on into the sea's.

A new one is a call to `seafrontRoom` (`seafrontKit.ts`): a `SeafrontStyle` for its wall, bays, glazing and door, and a
`furnish` that sets out its one thing. In its frame `along` grows towards the water, `facingAlong(1)` turns a thing to face
it, and `setOutRows` lays rows of one thing. The floor before the way out is already kept clear.

## Rooms between two places

Seven rooms are half one place and half the next (`betweenRooms.ts` under a roof, `betweenLands.ts` in the open). Each
runs towards the place it leads into wherever that lies beside it (`frameTowards`), and comes up most there
(`design/meetings.ts`). They are full of their own things, so no dead end finishes in one (`holdsOddities: false`). Each
is laid in one of several ways:

- **Where the lamps go out** (`lightsOutBaths`, spa to night pools): a bath hall whose tiles turn black a few squares
  at a time (`tileOver`) while its lamps stutter and die. One long pool, two end to end, three plunge pools or two
  channels.
- **Sacristy stair** (`sacristy`, cathedral to catacombs): oak presses and rails of vestments under a low ceiling, and a
  stair down into a crypt, cut stone at its foot and bones further in. An ossuary, tombs or a fallen crypt.
- **The last cabinets** (`lastCabinets`, arcade to club): rows of machines that go dark one after the next, then a
  cleared floor with a lit floor, lasers, moving heads or a wall of LEDs, and someone dancing.
- **The room as an exhibit** (`exhibitRoom`, gallery to anywhere): the place next door set up as a work of art, its
  floor, its walls and its things roped off under spotlights, a real door in it. `exhibits` lists what each of
  twenty-two places is shown by: one thing over and over in rows, or one thing alone.
- **Playing field** (`playingField`, field to school): a football or rugby pitch, a netball court or a running track,
  its lines half gone, with changing cabins, a scoreboard and a lost ball.
- **Scorched hillside** (`scorchedHillside`, meadow to hell): flowers, then dry grass, then ash and dead trunks, towards
  an iron door, one of the damned or a door frame left standing. The ground dries, thins and blackens by layers (`layAsh`).
- **Tiles in the leaves** (`tilesInLeaves`, forest to poolrooms): white tile breaking up through the leaf litter
  (`breakThrough`), then a pool, the corner of a room, pillars or a doorway.

## Rooms of every place

Each zone has many more rooms than the few above. The larger sets live in files of their own:

| Zone | File | Some of its rooms |
| --- | --- | --- |
| Home | `bedroom.ts`, `homeHallway.ts`, `house.ts`, `houseGarden.ts` | the bedroom, the hallway that leads out of it and home to the exit, and the house, by night and by day; the layout alone lays them (`design/AGENTS.md` § The hallway of home) |
| Offices | `officeFloors.ts`, `officeHalls.ts`, with `officeKit.ts` for what the floors share | a dozen floors each of one thing (below); a boardroom and a reception, each one sized room with corridors to it and the building's solid core round it, an office in it now and then (`roomOnFloor`); a call centre, cubicles (a column in the aisle every 7.2 m, in the open office every 14.4 m), a cubicle maze, a server room of glazed cold aisles |
| Furniture store | `furnitureStoreHalls.ts` | ten departments, each one thing (below), and the exit bistro |
| Hotel | `hotelWays.ts`, `hotelFloors.ts`, `hotel.ts` (the lobby stands 5 to 7 m tall under a beamed ceiling, its side rooms under ceilings of 3 m), `hotelHalls.ts`, `hotelRooms.ts`, `hotelStays.ts`, `hotelSuite.ts` | a bar lounge, the breakfast room, a linen store, a cloakroom, a conservatory, a reception of echoes, a lift lobby, a telephone room, a washroom one has to walk through (`hotelWashroom.ts`, weight 0, so only where a plan pins it: a wall shuts the lobby off, and the way on is through a small room in black marble whose wide glass faces whoever comes in, with someone in it who is not there, `world/AGENTS.md` § The one in the looking-glass); guest rooms with open doors and bathrooms of their own, a grand suite, a floor of flats, a penthouse over a night city, the staff quarters |
| Palace | `palace.ts`, `palaceHalls.ts`, `palaceRooms.ts`, `palaceStair.ts`, `palaceCandelabras.ts` | an imperial grand staircase, a chapel built as a nave between arcaded aisles, a dozen halls each of one thing and four each of one great candelabra (below) |
| Amber halls | `amberRooms.ts` | a scriptorium, a cistern, a sun chapel, a basin terrace, a loom room, a granary, a hall of the stopped sun, stone baths |
| Concrete halls | `brutalist.ts`, `brutalistHalls.ts`, `brutalistCivic.ts`, `brutalistMasses.ts` | a foyer in split levels, a lecture theatre, a council chamber, a waffle hall, an undercroft, a city hall's brick concourse, a light court, a bridge shaft over a drop to a pale glow |
| Megastructure | `megastructureHalls.ts` | a cooling tower, a conveyor hall under portal gantries, a slab gallery between two ranks of raking piers, a cable forest whose cables run down to anchor blocks, a room in the wall (what stands at eye level is in `construction/elements/megaPieces.ts`) |
| Megastructure, lived in | `megastructureStreets.ts`, `megastructureHomes.ts`, with `dwellingKit.ts` for what the homes share | a street under a roof, a square under a slab, a car deck over a drop, a street of steps, cells with a wall gone, a well of hatches, pods on a pillar |
| Spa, sauna, service | `spaPlaces.ts`, `spaBaths.ts`, `spaFalls.ts`, `saunaPlaces.ts`, `servicePlaces.ts`, `serviceHalls.ts` | a hammam, a ring of water falling from an eye in the ceiling round a dry stone (`waterCurtain`, `addFallRing`), a caldarium, a swim hall with a spectator deck and a strip of changing cabins, a cloister bath whose pool lies in a court ringed by a low-ceilinged walk, a grand pool in a vaulted nave with arcaded aisles, an onsen whose wash row comes before the water (`addWashRow`, `addVaultOnArcades` in `bathRecipes.ts`); six baths of one form each (`spaBaths.ts`): three waters in a line of rooms, a crossing of marble columns with a tall pool in each corner, cold cells lit through their water, one deep round well under a shaft, sixteen small pools like a board with one drained, and ranks of loungers turned to a wall of light; treatment rooms with the same couch in each; five great rooms of the saunas, each made of one thing (`saunaPlaces.ts`, below); an air handling plant of plinthed units with ducts across the ceiling (`servicePlaces.ts`); the service corridor carries crash rails, jamb guards, lintel plates and notices (`fitServiceCorridor` in `service.ts`), and the plant floor under the plant basement holds tanks, boilers, pumps or air handlers |
| Night pools, Tiled Dream | `nightPools.ts`, `nightPlaces.ts`, `poolrooms.ts`, `dreamPlaces.ts` | a leisure lagoon, vaulted baths with cubicles in the aisles, a pier hall, a moon cistern, lap lanes ruled like a training pool; a racing hall, a Victorian cubicle bath, a slide hall, pool corridors, terraced basins, a dive hall (`addRaceFittings`, `addPaceClockOn`, `addCubicleRow`, `municipalSides` in `bathRecipes.ts`) |

The concrete halls follow the civic buildings of the 1960s and 70s, on an 8 m column grid whose columns stand at 4 and 12 m
in every chunk, so a bay carries on across the edge. `brutalistKit.ts` holds what they share: `addRibs` hangs downstand beams
or waffle ribs from a soffit, and `dimLights` hangs the troffers. `leftBehind` leaves one thing in a hall, in a line, the
same in every hall of the stretch (chairs, blocks, plinths, mattresses, a fallen slab), and in as many stretches nothing.
The megastructure and the surreal rooms use it too. The megastructure's bridges and landings carry a line of one thing
down an edge, or nothing (`alongTheEdge` in `megastructure.ts`): dead work lamps, cable reels or drums.

`brutalistMasses.ts` holds the halls made of one mass each, with nothing beside it (`standAlone`): a field of blocks in a grid
whose heights swell over a head and sink again from hall to hall (`monolithField`), a dark hall whose only light comes through
a slit in one free-standing wall, benches turned to it (`oneLight`), and blocks the size of vans piled round a small bare
chamber with day falling into it (`piledBlocks`).

- **Terrace atrium**: a theatre's foyer in split levels. A terrace of 1.7 or 2.04 m against one wall, a bar on it under its
  sign, and a lower one of 1.02 m against the opposite wall, each under a broad flight of 4 to 6 m, café tables on both.

**Each hall of the service floors is built of one thing** (`serviceHalls.ts`), drawn in `plantProps.ts` and `laundryProps.ts`:

- **Boiler room**: two ranks of boilers as tall as houses facing each other across a nave, their fires lit, the flues
  going up into the dark. Two of the fires give light, the rest only glow.
- **Pump hall**: three iron vessels as long as lorries side by side on cradles, lanes a body wide between them.
- **Laundry**: seven rails of wet sheets hung nearly to the floor, bulbs low among them, now and then somebody under one.
- **Linen store**: racks of folded sheets up to 6 m high, going up out of the light.
- **Changing hall**: everyone's clothes hoisted to the ceiling on chains, as the mines had them, over rows of benches the
  chains are locked to (`changingProps.ts`). All are one cloth to a wing. One set is let down, under the only lamp.
- **Showers**: forty-nine showers all alike over an open tiled floor, one of them running under the one good lamp.
- **Air plant** (`servicePlaces.ts`): two rows of machines all alike breathing up into one great round duct.
- **Staff room**: a small room with one long table, by `roomOnFloor` in a finish of its own (`FloorFinish`).

**So is each public room of the hotel** (`hotelHalls.ts`), drawn in `hotelHallProps.ts`:

- **Bar lounge**: one black bar up to 10 m long under a wall of lit bottles, and across the floor a row of green
  armchairs all alike, turned to it. The bar takes the longest stretch of wall that fits it, so it always stands. The
  bottles are painted (`backlitBottles`): drawn one by one they cost a millisecond a frame.
- **Dining room** (`diningRoom`, a supper club): eight velvet booths in a ring, a red lamp in each, all open to a round dance
  floor with a spotlight on nobody. A booth steps inwards where a doorway wants its place.
- **Breakfast room**: ranks of tables under white cloths, each laid for one, every chair facing the windows.
- **Linen store**: a hill of tied bundles under the chute they fell from.
- **Cloakroom**: coats travelling by behind the counter on three conveyors, in at one hatch and out at the other.
- **Ballroom** (`hotel.ts`): a bare floor, and every balloon that was let go of against its ceiling, all of one colour.
- **Reception of echoes** (`hotelRooms.ts`): the same desk on all four sides of a closed square, a bell and a ledger on
  each, and no way behind it, between walls of pigeonholes with their keys in (`keyRack`) up to a ceiling of 7.4 m.
- **Lift lobby** (`hotelRooms.ts`): the lifts stand free in the middle in a block of stone, three a side, every dial at
  another floor (`addLiftCore`). One car is there, open and lit.
- **Telephone room** (`hotelRooms.ts`): four ranks of nine wooden booths (`addPhoneBooths`), all dark but the one whose
  receiver has been left hanging. That one rings now and then.
- **Penthouse** (`hotelStays.ts`): one lamp in a sunken pit, and a city by night the whole height of the glass
  (`addNightGlass`, painted in `backlitNightCity`).
- **Conservatory** (`hotelRooms.ts`): one palm grown up to the glass, and wicker chairs in a ring, turned to it.
- **Grand reception** (`hotelWays.ts`): a desk nine metres long before a wall of keys, five clocks at five hours over it, and
  a carpet laid up to it between columns. With one star or two it is a counter under tubes, beside a drinks machine.
- **Endless lobby** (`hotelWays.ts`): columns eight metres apart and four chairs round a lamp between them, the same in every
  chunk, so that a run of them (`../AGENTS.md` § The stars of a hotel) goes on out of sight. Its ceiling stands at one height
  everywhere, and must.
- **Endless corridor** (`hotelWays.ts`): a door every few steps, nearly all of them locked, down the middle of the chunk and
  through into the next. `layLongCorridor` lays it, and a `CorridorManner` makes it another corridor on the same line.
- **The friars' corridor** (`friarsCorridor`, `conventRooms.ts`): the same under a barrel vault of plaster thrown on by hand. Sisal
  over tiles waxed nearly black, lamps all down one wall, black benches with red cushions down the other. It joins the corridors of
  any hotel (`design/hotelRuns.ts`), so a carpeted one may turn into it at a door.
- **Floors round a stair** (`hotelFloors.ts`): two to four storeys of the same corridor over the ground floor, round the same locked rooms, and
  a stair doubling back up the middle of them. It climbs as well: a door to a higher neighbour opens on the storey that
  stands level with it. Where a way in stands off its storeys, it is a stair hall instead.

What the hotel's rooms share by its stars is in `hotelStarKit.ts`: draw a hotel's lamps with `addHotelLamp`, its doors with
`starDoor` or `starLookOf(context).door`, number them with `numberPlanDoors`, `numberRooms` or
`numberEdgeDoor`, and tile a bathroom with `tileBathroom` (`hotelStayKit.ts`), which gives back what its fittings are of. The washroom of
the curated world keeps its black marble whatever its stars, since whoever stands in its glass has to show against it.

In a wing of one star `starLookOf(context).horror` names what is wrong with it, and `hotelHorrorKit.ts` stages that. A new room of the
hotel with a corridor calls `stageCorridor`, or `stagePlan` for a floor plan, once its doors are hung, on a stream of
its own. `construction/tests/hotelHorrors.test.ts` builds every horror in each room that stages one, so add the room there.

**And five decks of the car park** (`parkingSets.ts`), drawn in `parkingProps.ts`:

- **Flooded deck**: the bottom one, three of the same car side by side under green water, their headlamps on, and no other light;
- **Ticket hall**: a lane through six pairs of gates, every arm raised on green but for one pair, down on red.
- **Car wash**: three gantries in a tunnel of brushes over a sheet of water, a car still in the middle one.
- **Rooftop deck**: a birch parked in every bay, under a ceiling of glass.
- **Valet lane**: one car six times over in three files, lamps lit, every driver's door open. It keeps to the middle of
  the deck, since the middle 11 m of a room is clear of every doorway.

**So is each department of the furniture store** (`furnitureStoreHalls.ts`), drawn in `storeHallProps.ts`:

- **Kitchens**: one kitchen, its island 10 m long under a row of brass lamps.
- **Lighting**: a swell of paper lamps at every height, a few of them lit. The rest only glow.
- **Carpets**: a maze of knotted carpets hung from the roof to the floor.
- **Children's department**: one table and its chairs, so large that you walk under them.
- **Restaurant**: every table with its chairs up on it, legs in the air.
- **Returns**: a switchback of belts and posts, and one counter at the end of it.
- **Clock department** (`marketHall`): walls of stopped clocks, and one that runs.
- **Showroom of the unsold** (`dreamShowroom`): a sofa 11.6 m long before a small television.
- **Beds** (`bedDepartment` in `furnitureStore.ts`): twenty beds all made up alike, one bedside lamp on. The mattress
  hall stacks its stock.

**And each great room of the saunas** (`saunaPlaces.ts`), drawn in `saunaHallProps.ts`:

- **Banya**: birch bundles drying on poles from wall to wall just overhead, over one stove between two benches.
- **Salt sauna**: ranks of pillars of rose salt thick as a small room, lit through their joints.
- **Smoke sauna**: a trench of embers down a charred hall, benches along both sides.
- **Lakeside sauna**: a floor of still black water, a boardwalk over it and a wall of white glass. The water is a skin
  of `stillBlackWater`, since a real pool costs the whole neighbourhood over a millisecond a frame.
- **Cooling terrace**: ranks of black tubs, a bulb over each, most of them dead.

**And each hall of the palace, in stuffs of its own**, laid with `context.finishIn`, so that no two share a floor and walls
(`palaceHalls.ts`, `palace.ts` and `palaceRooms.ts`, drawn in `palaceHallProps.ts`):

- **Hall of mirrors**: a gilded vault between arches of glass, its chandeliers let down to the height of your chest.
- **Enfilade**: five gilt doorways one behind another in rose silk, from a gateway down to one your own height.
- **State apartments**: blue damask, and in every room the same gilt chair.
- **Salon**: a street between red velvet curtains nine metres high. The doors to its cabinets are behind them.
- **Throne hall**: a flight of red velvet steps in a black hall, up to one small throne under the only light. It climbs
  4 m against a solid wall. Where there is none it stands free, climbed from both ends.
- **Library**: stacks of books 7.6 m high with lanes between them, a gap through each. The books are painted (`bookWall`).
- **Portrait gallery**: one sitter in every frame, whose face you cannot see.
- **Music salon**: nine black concert grands in ranks.
- **Kitchen**: a bare table 11 m long under a rail of copper pans, from one you could sit in to one for an egg.
- **Gilded ring**: gold walls, and sixteen gilt chairs looking in at nothing.
- **Orangery**: an orchard of clipped trees in tubs, five by five.
- **State bedroom**: a bed railed off under a lowered ceiling, and nothing else.
- **Hall of the lion** (`lionHall.ts`): a floor of black and white squares under a roof too dark to see, and raised in the
  middle of it Thorvaldsen's lion, half as large again as life (`recumbentLion` in `../scans.ts`), in marble as black as pitch under a
  polish (`marbleJet`), so nothing of it shows but what shines on it.
  - The hall lies over nine chunks in a square, 48 m across, with the lion in the middle of the middle one, on a block taller
    than anyone, which stands straight on the floor. Where so many will not go, it lies over four or two, the lion where they meet, or over one.
  - Each chunk is told its place, and which way the lion looks, by its `variant` (`../greatHall.ts`). The lion looks at the door on
    the way in.
  - The lamps fade with the player's distance, so from the door of the greatest hall the floor runs off into the dark, and the lion
    comes out of it as one walks up to it.
  - Its weight is 0, since a world holds it once and lays it itself (`../AGENTS.md` § Rooms a world holds once).
  - The same lion on the same block (`layLion`) may lie on the bed of the sea instead (`seaLion` in `seaDeep.ts`), on what is left of its
    floor, with no walls.
- **Crown of light**: a hundred lamps over green marble under a painted sky, thirteen metres high. As bright as day.
- **Crystal falls**: three falls of cut glass in a pale hall. Small rainbows wander over everything.
- **Room of lace**: one lamp in a globe of pierced gilt, which covers a bare room in stars.
- **Candlelit gallery**: frescoes over the doors, seen only by a wheel of candles and four trees of them. The dimmest.

Looking-glasses fill the walls of all but the lace room, in every stretch no opening cuts into (`alongEdge`). The candelabras are in
`props/candelabraProps.ts`, and the figures they throw are `lustre` spots (`src/rendering/AGENTS.md`). `throwStar` gives an
ordinary chandelier over a metre in radius its own star, as in the hall of mirrors, the gilded ring and the grand staircase.

**A hall made of one thing says `context.standAlone()`**, so no dressing, dais or passing oddity comes in beside it.

**Behind every door of a service wing is the same room.** `furnishServiceRoom` in `service.ts` draws once to a wing what
stands along the back walls, lockers, workbenches, shelves, drums, laundry carts, showers, boxes or nothing, and leaves
a quarter of the rooms empty. `leaveCleaning` does the same for what the cleaners left.

**Things set down on a floor go in ranks.** `rankOf` in `grandKit.ts` stands up to `count` of one thing one behind
another or side by side, all alike and all facing one way, wherever the room has the floor for it. The palace, hotel,
school, church, gallery and concrete recipes all place their loose furniture with it, so nothing stands anyhow.

**What is left about is one idea to a wing**, drawn by `wingRandom`, and in many wings nothing:
- `leftInOffice` (`officeKit.ts`) leaves a rank of chairs, water coolers, cabinets, boxes, coat stands, televisions or
  photocopiers on an office floor.
- `furnishWalls` (`bathRecipes.ts`) lines the walls of the baths with one thing, or with spouts all running, and
  `furnishPoolside` sets one thing two to a side round a flooded hall. A room's corners hold nothing: its rounding takes
  their floor.
- The hotel lobby has plants, urns or luggage carts down both long sides, the furniture store one thing at the end of
  every rack (`leaveFlatPacks`), and the neon lanes bins or vending machines along their walls (`lineWalls`).
- A ranger station has a row of tents, of charcoal mounds or of woodpiles about it, and the sky tunnel's side rooms have
  loungers or benches, never both.

**The office floors that are each one thing** (`officeFloors.ts`, drawn in `officeHallProps.ts`) stand alone
(`standAlone`), each with a height, a finish and a light of its own:
- a **records hall** nine metres high, a town of filing drawers with lanes an arm-span wide, two blocks of a quarter run
  into one now and then to shut a lane, and one drawer drawn out over a lane;
- a **mailroom** of brass post tubes, out of the ceiling all round and down together over one table;
- a **break room** lit by nothing but two facing ranks of one vending machine, whose front is painted (`vendingFront`);
- five **glass booths** on a dark floor, one chair in each. Sheets of glass one behind another are what a frame pays most
  for, so a booth is one pane to a side, and no more than two booths stand in a line;
- a **move-out floor** with the marks of its desks on the carpet and the desks in a twisting tower to the skylight;
- a **presentation** to rows of empty chairs, the projector left on; an **atrium** round one tree; **one desk** under one
  lamp; a **garden floor** of long grass; a **floor of columns**; a lane of **cages**, a chair locked in each, solid but
  for their gates; a **typing pool** under an overseer's platform; **cubicles** with a bath in each (`fusedRoom`).

- **Landmarks**, one in each of thirty-four zones, so that a room met behind an ordinary door opens far beyond it.
  None of those indoors takes stairs, and every opening reaches the others round the sides.
  Lights and sheets of glass are what they cost most in, so each keeps to a few:
  - **Well of doors** (`hotelWell.ts`): a lobby under 25 m of galleries with the same numbered doors, a caged lift
    stopped overhead and chandeliers at two heights. Galleries above the second are drawn coarsely.
  - **Office in rings** (`officeRings.ts`): desks in circles about an empty glass box on a stem, storeys of other
    offices looking in. Its desks and lamp rings stay out of refinement (`mesh.withoutRefinement`).
  - **Stairwell void** (`officeWell.ts`): the well goes down through floor after floor of the same office between steel frames, and up
    through three more, each with the same desk in the same place. On one the lights are off and the chair is turned round.
  - **Planetarium** (`schoolPlanetarium.ts`): a projected night in a dome that opens in an ordinary ceiling, a black
    town cut out round its foot, tablet chairs in rings about the projector.
  - **Sauna in the round** (`saunaRound.ts`): four quarters of steps (`addRoundTier` in `elements/rotunda.ts`)
    climbing from one great stove, and a way round behind the last row.
  - **Stacked showrooms** (`stackedShowrooms.ts`): three storeys of furnished rooms open to one hall like a doll's
    house. Their furniture is plain solids (`furnishings`), as it is only seen from across the hall.
  - **The great fan** (`fanShaft.ts`): a plant room open overhead into a round well, a fan as wide as the room driven
    round in it (`mesh.driven`), its light breathing at the rate the blades pass.
  - **Hall of frames** (`galleryFrames.ts`): eight empty frames to walk through, each turned further than the last. Their
    lower edges are sunk in the floor, so no frame may turn past about 24 degrees.
  - **Pinball table** (`pinballTable.ts`): bumpers, slingshots, flippers and a steel ball on a painted field, a wire ramp
    overhead and a stuck score over the opening at its head.
  - **The unfinished game** (`chessHall.ts`): a chessboard for a floor, and what is left of two armies of marble pieces
    taller than a person, each on a square of its own (`outlines`).
  - **Car tower** (`carTower.ts`): seven storeys of cars nosed into a ring of berths over a turntable. The cars overhead
    are a few flat sides each (`berthedCar`), and only the one on the turntable is a real one.
  - **Aquarium** (`aquarium.ts`): a round walk about a tank as tall as the hall. The whale and the carp are swum round it
    by two drives (`mesh.driven`), so they cost two draws however many there are.
  - **Diving well** (`divingTower.ts`): a 27 m shaft over a deep pool, boards winding up a mast whose ladder starts out of
    reach.
  - **Under the bath** (`plughole.ts`): the roof of a sewer is an enamel bath on four brass paws, lit through its plughole,
    its plug and bead chain on the floor.
  - **Feet of the colossus** (`colossusFeet.ts`): two sculpted feet whose shins leave through the ceiling. `footOf` is one
    solid to a height, and the left foot is it mirrored.
  - **Ship aground** (`strandedShip.ts`): a coaster lofted from `strakes` along its length, heeled over in the dunes. It lies
    off the middle, so there is a way round both its ends.
  - **The fallen bell** (`fallenBell.ts`): two skins of bronze open at a crack (`crackAt`), wide enough to walk in by.
  - **The late train** (`wedgedCarriage.ts`): a lit carriage jammed between the cliffs over an open court.
  - **Roof of umbrellas** (`umbrellaRoof.ts`): a hundred open umbrellas on wires over a yard, a few with a lamp in them.
  - **The wave that stopped** (`tiledWave.ts`): one `section` of a breaking wave swept along the floor, swelling and sinking
    as `swellAt` says. Its tiles are laid along its surface, and its lip only blocks the way where it hangs below a head.
  - **Stair in the woods** (`stairInTheWoods.ts`): a carpeted flight up to a landing with an armchair on it.
  - **The street that goes up** (`foldedStreet.ts`): a road that bends off the ground and back over itself. Everything on it
    is placed by `onRoad`. It is a `square` on the street grid.
  - **Carp of light** (`hologramCarp.ts`): the block plaza with carp drawn in thin lines swimming over it, by two drives.
  - **Bones of the leviathan** (`leviathan.ts`): ribs over the way through a cavern, and a skull with its jaws open, all
    cut in hard planes (`addCarving`).
  - **Late supper** (`lateSupper.ts`): a table laid for fourteen, thirteen of them under sheets.
  - **The ball that came down** (`fallenMirrorBall.ts`): a mirror ball on the dance floor. It and the dots it throws on
    floor and ceiling are one drive, and the dots are flat glowing quads, not lights.
  - **The mountain overhead** (`hangingZiggurat.ts`): tiers of concrete hung point down over a basin of black water.
  - **The pendulum** (`greatPendulum.ts`): a weight on a 38 m rod rocked by one drive. Its point stays over head height
    all along its swing, so only the posts round it are solid.
  - **The machine that came through** (`boringMachine.ts`): a tunnelling machine stood across a hall, its cutting face
    driven round.
  - **Among the pipes** (`organWalk.ts`): organ pipes planted wherever the ways are not, taller the further from them.
  - **The scream** (`hellMouth.ts`): a man's head, twice as tall as you, come half out of the rock with his jaw torn down and
    a goat's horn at one temple (`props/screamingHead.ts`). It lies wherever the ways leave room, nearest one corner, and
    one lamp before it is what makes the face readable.
  - **The molten way** (`moltenWay.ts`): a corridor with lava banked along both sides (`banksAlong`), people melting in it
    and in the walls, faces too big among them. Its path crosses an open side at `openMouthAt`, where the rock leaves its
    mouth, or the lava would cut the way off.
  - **The church under the snow** (`buriedChurch.ts`): a spire and a belfry level with the drift, open on one side.
  - **The orrery** (`orrery.ts`): worlds on arms, each a drive of its own, their arms leaving the column at different heights.
  - **The lighthouse above the clouds** (`cloudLighthouse.ts`): a tower on the round terrace of the sky's ways.
  - **Where the balloons go up** (`balloonField.ts`): retired. One balloon tied down and the rest over it. They carry no lights:
    by day a lamp shows nothing and costs a frame as much.
  - **Smaller than the flowers** (`giantFlowers.ts`): the paths of the flower hills under poppies and daisies as tall as trees.
  - **Swings from nowhere** (`skySwings.ts`): retired. Swings hung from a height you cannot see, over a terrace in the sky.
  - **The weighing** (`greatScales.ts`): scales as tall as the hall, a lit house in one pan and a feather in the other.
  - **The lily house** (`lilyHouse.ts`): lily pads as broad as tables in a basin with a rim to sit on, under the dome of a glasshouse.
  - **What fell here** (`fallenWings.ts`): two wings standing either side of a terrace of the fallen sky. It weighs 0, for
    worlds that hold one already: spikes by a way read as litter in the way.
  - **The hill of candles** (`waxHill.ts`): one skin of wax over a height worked out point by point (`waxAt`), people sunk in
    it and two hundred candles on it. Three lights standing off it do for all the flames.
  - **The veiled procession** (`veiledProcession.ts`): hooded mourners (`props/mourners.ts`) in two files to an open tomb,
    towards whichever side has the most room. One has turned, and points at whoever comes behind.
  - **The ring of doors** (`cornfield.ts`): nine doors off nine houses round a clearing in the corn. All of them open; a room is
    kept behind one, and one is full of light.
  - **The balanced stones** (`poisedStones.ts`): five boulders on a waist of rock as thick as a man, in a court broad enough to
    see to the top of them.
  - **The ladder to the moon** (`nearMoon.ts`): retired. A moon as big as a house over a corner of a sky terrace, the same craters every
    night, and a lit window where the ladder ends.
  - **The broken halo** (`brokenHalo.ts`): a ring of gold with rays, in four pieces, turning over a terrace of the fallen sky. It
    is retired.
  - **The model village** (`modelVillage.ts`): lit houses to your knee (`props/modelHouse.ts`) round a church your own height. Its
    fence is left open wherever a way comes in.
  - **Birches in the steam** (`birchBath.ts`): a wood coming up through the boards of a sauna and out through its ceiling.
  - **The open cage** (`openCage.ts`): a birdcage up to the glass roof of a glasshouse, its door open on one side and its bars
    bent outward on the other, so there is a way straight through. Its feathers are as long as you are.
  - **Inside the machine** (`clawPit.ts`): the floor of a grabbing machine among prizes your own size (`props/plushToys.ts`), all
    looking up at the claw but one. The claw is `driven`, so it never rests and nothing it passes may stand higher than its points.
  - **The sleeper in the bath** (`sleepingGiant.ts`): a round night pool with a giant in it, all under water but a face (the scan
    of Goethe's life mask), two knees and four fingers.
  - **The great harp** (`greatHarp.ts`): strung in the colours a harpist finds its strings by. The way on goes under its body.
  - **The picture in the corn** (`cornfield.ts`): a drive-in, still showing somebody in a cornfield with their back to you.
  - **The ship at anchor** (`skyAnchor.ts`): retired. An anchor fast in a sky terrace, its chain going up to a ship.
  - **A glasshouse in a glasshouse** (`nestedHouses.ts`): four, one in another, their doors never on the same side, and a model of
    them all on a table in the last. The model is the same drawing, scaled.
  - **Kites with nobody** (`kiteMeadow.ts`): retired. Kites on one wind, their strings ending in loops at the height of a hand.
  - **The whirl of chairs** (`chairWhirl.ts`): every chair of a school hall going round in the air, a waterspout up to the skylight,
    each storey `driven` slower than the one below. The desks stand round it without their chairs.
  - **The house with no back** (`openHouse.ts`): a back garden's house with its whole wall gone, both floors furnished and lit and
    walked through, and garden chairs in rows on the grass to face it.
  - **The boating lake** (`ghostParkLake.ts`): swan boats on green water, all turned to face the end of the landing.
  - **The wheel that went over** (`ghostParkLake.ts`): the park's great wheel on its side, held up by the birches through its spokes.
    What is lower than a person is solid; past that you walk about under it.
  - **The village under the lake** (`drownedVillage.ts`): model houses (`props/modelHouse.ts`) on the bed of a cave's lake, their
    windows lit and the point of the steeple out of the water.
  - **The thousand mouths** (`thousandMouths.ts`): a sewer hall whose walls are all pipe ends, fitted the widest first. Only pipes
    over head height reach out into the room.
  - **The tree of bones** (`boneTree.ts`): a tree in a hall of the catacombs, its trunk and boughs all long bones, skulls hung in
    it for fruit.
  - **The mound of embers** (`emberMound.ts`): the stove of a sauna grown into a hill of glowing stones, benches in rings round
    it and a ladle as big as a boat hung over it.
  - **The flight that landed** (`cornAirliner.ts`): a small airliner with two propellers (`props/airliner.ts`) on its wheels in the corn, lit,
    its stair down and the luggage set out in a line. You can walk aboard. Its seats and lights go by the mood.
  - One lamp wide enough for a whole room costs 1 to 2 ms a frame, more than anything else in these rooms. Let lit windows do it.
- **Lecture theatre**: seven rows on a rake of 0.22 m risers a metre apart, three blocks of four seats, a dais with a lectern
  and a demonstration bench, sliding blackboards on the front wall under a screen, ribs across the ceiling.
- **Council chamber**: the chair's dais and desk at one end, the clerk's table, a horseshoe with a chair outside each arm,
  and a public gallery in two steps behind a rail. The upper step stands only where the lower one does.
- **Waffle hall** and **pillar hall** drop their ceilings to 4 to 5 m (`lowerCeiling`) where no stair climbs through, so
  their ribs and globes hang from `context.headroom`. Coffers are 1.6 m across with a rib at each 8 m column line; some glow.
- **Civic concourse** (`brutalistCivic.ts`): a brick floor (`dressFloor`), four piers, an inverted ziggurat of three soffits
  over the middle with a luminous panel in the lowest, service counters under signs and an island information desk.

The hotel's rooms to stay in share `hotelStayKit.ts`. A guest room is drawn in a frame of its own (`stayFrame`),
so one recipe furnishes it however the plan turned it, and `addEnsuite` walls a tiled bathroom into a front
corner behind its own door. The guest wing, guest rooms and studio flats all use `furnishStay`. A flat is
lived in, under dust sheets or bare, and its bedroom takes the state of its living room.

The city's new rooms are in each zone's own file, built from `cityRecipes.ts`: a roundabout and a market
square, a bowling alley and a food court, a car wash bay and a rooftop deck, a noodle-bar row and a capsule
wall, a washing courtyard and a fire escape well, an outfall grille and a pumping station. The land's are too,
with `openLand.ts`: an orchard and a glasshouse, an open-air lido, an oasis and a motel, a birch grove and a bog, a ghost train
and a hall of mirrors, a rope bridge and a pictograph wall, a crystal grotto and a lake shore. Pieces the
grand rooms share are in `grandKit.ts`, and those of the baths in `bathRecipes.ts`, `nightRecipes.ts` and
`dreamRecipes.ts`.

Now and then a close room comes down on you: its ceiling drops to a hand or two over your head, 2.4 to 2.55 m
(`lowerCeiling` in `cityRecipes.ts`, odds `crushingOdds` in each file). The arcade's game hall, neon passage,
pachinko hall, food court and games annex do so, as do the club's corridors, toilets, chill-out room and crush.
The odds draw from a stream of their own. What hangs or stands reads the drop ceiling from `context.headroom`.

The arcade (`arcade.ts`) follows Japanese game centres, bowling centres, pachinko parlours and karaoke complexes. A
stretch of it is lit in **one colour of neon** (`neonOf`), every machine of a row is the same machine with no gap in the
row, and what the shops hold and the shape of their signs is one choice to a stretch. In some stretches everything is
switched off but one cabinet in each row (`switchedOff`).

- **Game hall and floor with booths**: cabinets back to back in rows with a service aisle between, neon over every aisle,
  a rank of crane games against one wall (`craneRank`) and change machines against another (`changeCorner`). The
  floor with booths adds a prize redemption desk, toilets and a staff room off the floor (`serviceCounter`).
- **Bowling alley**: lanes in pairs a ball return apart, the approach in carpet before the foul lines, a ball rack
  at each pair, a settee and a hung scoring monitor to every pair, a shoe-hire counter on the wall and the
  pinsetters' masking unit across the far ends. It takes no stairs.
- **Pachinko hall**: three islands of machines back to back, a stool at every machine, boxes of balls at
  the island ends, change machines and the prize exchange along the walls.
- **Food court**: stalls along the walls, each a `serviceCounter` under a lit menu, a grid of tables between, a tray
  return by a wall. **Karaoke booths**: four ranks of booths back to back on three corridors, a reception desk at
  one end and a drinks machine at the other. **Games annex**: two rows of claw
  machines, air hockey between them and a dance machine at the end.

The pools of most baths, and the lido's, take a shape of their own (`shape: 'varied'` on `addPool`): a box
rounded or turned an L, ends rounded off, round bays out of a side, an hourglass, a dumbbell or a kidney,
often shallow at the steps and deep at the far end. The bigger the pool, the likelier an hourglass, and a
long one is often crossed by a little bridge at its waist. Rooms with something standing in the water, such
as piers, causeways or columns, keep a square pool.

A long pool goes where `poolSite` (`recipes.ts`) puts it, never where the recipe assumes the middle is free. Stairs
stand before the room is built, so the pool turns to the other axis, moves over towards a wall or stops short, and
the foot of every stair stays dry. The vaulted baths, like the grand pool, leave out their vault where a stair would
run through its arcades.

Many rooms let the day in through glass lit from behind (`letDaylightIn`, `construction/elements/backlit.ts`),
and put fewer lamps up where it falls.

## Burrows

Every zone's range of sizes runs from its great halls down to burrows (`burrows.ts`). A burrow is a chunk
that is solid mass but for a hall inside each opening, a chamber somewhere in the middle, and straight
passages between them. A passage is one of three kinds:

- too low to walk upright, so you pass it crouched (C; the prompt says so when a low ceiling is ahead);
- too narrow for two;
- flooded, so you wade through it with the vault a hand over your head.

`construction/elements/burrows.ts` hollows the mass out on a 10 cm grid: walls, barrel vaults or flat
soffits, and sunk floors with steps down into the water. Over each passage goes a collider that stops a body
upright but not crouched (`worldConfig.crouch`). The burrows so far:

- **Flooded culverts** (spa): tiled vaults springing just above thigh-deep water, to a cistern. The only
  light comes up through the water.
- **Drowned passage** (night pools): black tile, the water to the chest, the vault just clearing your head.
- **Crawl ducts** (back-of-house), **culverts** (concrete halls) and **maintenance crawlways**
  (megastructure): dry ducts about 1.3 m high, piped and cabled, with a lamp of the zone's own here and there.
- **Servants' passages** (hotel) and **passages in the walls** (palace): a metre wide, between hidden halls.
- **Ginnels** (back alleys): covered passages a body wide through a block of houses, between yards walled to
  the sky.
- One more for most other zones: cable crawls (offices), stock tunnels (furniture store), priest holes
  (palace), trunk passages (hotel), a duct warren (megablocks), a cave squeeze (caves), storm pipes (sewers),
  drain runs (back-of-house), rat runs (back alleys), cistern culverts (concrete halls), cable ducts
  (megastructure), a bone crawl (catacombs) and a scorched squeeze (hell).

The halls and the way across the chamber are kept clear of anything placed later (`ChunkContext.keptClear`).
That includes what is set down by checking the floor rather than claiming it, such as furniture adrift in the
water. None of them climb (`takesStairs: false`). They are rare, so dead ends, which favour a zone's rarer
rooms, find them more often, but for the tightest squeezes and pipes, which leave no floor for an oddity
(`holdsOddities: false`).

## Ways that bend

Every zone built rather than grown, but the home, has a room that breaks the grid (`sweeps.ts`). The chunk is
solid but for one way swept through it, walled in the zone's own finish, and the way takes one of three forms:

- **curved**: a single sweep, a bow or an S between two openings, swelling and pinching as it goes; to three
  or four openings, ways that curl into a round hall from the same hand, like the arms of a pinwheel, and
  wind round a pier in its middle if it is wide;
- **angled**: straight in from each opening, then on the slant, mitred at every bend; facing openings zigzag,
  perhaps through a hall set askew, and three or four meet in a hall of five, six or eight sides turned off
  the grid;
- **round**: a ring of corridor round a great drum, or a rotunda round a pier.

Each zone weighs the forms as suits it:

- The offices, service corridors, concrete halls, megastructure, megablocks and school corridors slant.
- The baths, hotel, palace, store, sewers and club curve.
- The gallery and the golden spires curve and ring round drums. The cathedral's ambulatory mostly rings a
  drum, or meets in a hall of many sides like a chapter house.
- The catacombs' burial passages wind narrow, curving or slanting, and come up more often than other sweeps.
- Out of doors the mass is blocks of buildings with rows of windows. The night streets bend, the alleys go
  crooked and the megablocks' canyon streets slant, lit by street lamps or bulbs on the walls. The desert's
  lanes wind under the open sky.

Some ways are lined as their place would be (`dressing`), along whatever stretches of wall run straight enough
to stand a flat thing against:

- a curving gallery hangs paintings;
- a school corridor stands banks of lockers;
- a burial passage keeps ledges of candles, its only light, between stacks of bones and shelves of skulls.

Places grown rather than built wind already: the forest, the winter, canyon, caves, hell, fields, cemetery and fairs,
the fair hall under its roof among them, whose paths wind from every opening.

`construction/elements/sweep.ts` traces the walls from the way's distance field (see
`construction/AGENTS.md`). A strip along the middle of every way is kept clear, so whatever dresses the room
never cuts one opening off from another. None of them climb (`takesStairs: false`). Some leave no
floor for an oddity (`holdsOddities: false`): the school's bending corridor, the gallery's curving one, the
sewers' tunnel, the night pools' corridor, the club's black corridor, its crush, circle and queue, and the
catacombs' burial passage.

Where a place would really have them, pipes, trays and cables run along the way under its ceiling and bend with it
(`runs`): the service corridors, concrete halls, car park, sewers, megastructure and club. They draw from a stream
of their own, and the room then hangs no straight runs across itself (`fitsItsCeiling`).

## Tunnels

Some ways are bored rather than walled (`tunnels.ts`): laid out like the ways that bend, but lined to a round,
vaulted or pointed section by `construction/elements/tunnel.ts`. **Only a place that would really have a tunnel gets
one.** Most zones have none.

- **Fully round, as wide as a metro's**: the metro's own (`metro.ts`), the concrete halls' bore, ribbed and lit by failing tubes; the
  megastructure's, ringed with ribs and hoops of cold light; the neon rain's, under the megablocks, ringed with
  pink and cyan neon.
- **Vaulted**: a service tunnel full of pipes, the car park's road tunnel with jet fans under its crown, a brick
  railway arch off the alleys, the metro's tiled passage, and the catacombs' burial passage.
- **Egg-shaped or round and narrower**: the brick sewer with water down its middle, a tiled subway under the street,
  and a white tunnel in the poolrooms.
- **Pointed**: the cathedral's ribbed passage.

A tunnel's `TunnelStyle` names its sections, its lamps, the hoops that ring it and the runs along its lining. Whatever
goes into the room later fits under its crown (`ChunkContext.liningCrown`).

## Rooms on more than one level

- **Climbing.** The lower room climbs where the rise is at most `maximumRise`. The opening sits high in its
  wall, at the upper floor, with a sill beneath it.
  - **Every indoor room climbs in place**, before it is built (`climbToRaisedOpenings` in `levels.ts`), and
    the room builds round its stair (`context.stairwells` keeps columns and walls off it). Most rooms whose
    stairs have solid steps cut them into their own walls, as often as their zone does and from its own
    mass (`carvings` in `levels.ts`; `construction/elements/carvedStairs.ts`):
    - a flight between the wall and a solid cheek, winding down round the corners of the room from a landing of
      solid mass before the opening, over the doorways in its way and past any other raised opening it can serve;
    - the same stair climbing through a tunnel in the mass, open to the room between piers, a bulb hanging in it;
    - in a stair hall only, a flight out in the room between cheeks, rising onto a bridge across to the
      opening, since only a room built round its climb leaves the floor beneath a bridge free.

    A walk is kept clear along every cut stair, so nothing set down shuts in its foot.

    The rest, and any opening no cut fits, get a balcony under the opening and a stair tower against the
    wall (`addWallTower`), cast in the mass the zone cuts its stairs from. The stair halls and the
    balcony baths cut their stairs the same way. A zone that `hews` its stairs (hell) leaves all of them in the
    rock of its caves, towers and balconies too.
  - **Rooms built to climb** (`connector`) turn up there now and then (`connectorChance`). Each one's stair
    leads to a real doorway, never to a blind balcony. They are:
    - a **stair hall** and a **spiral hall** in the zone's own finish, where the zone has no climbing room
      of its own; the spa, brutalist and megastructure zones build them among theirs too
      (`sharedConnectors` in `index.ts`). A spiral hall winds up to each opening, and a stair hall does as
      often as its zone does (`spirals` in `levels.ts`; `construction/elements/spiralClimb.ts`). A spiral
      stands before a balcony under the opening or against the wall beside it. It winds free round a slim
      newel, round a core of the zone's mass that rises to the ceiling, or round a newel inside a round
      drum of that mass, through a door at its foot. Rooms not built to climb never wind up, since they
      do not keep clear of a spiral's ground;
      Each has one thing in its open middle that goes the whole way up, its zone's own (`stairWells.ts`): a claw let
      down in the arcade, tyres laid to the roof of the car park, water falling through the sewer. A new zone with
      these halls takes an entry there, unless its bare walls are the point of it;
    - the **grand flight** (`grandSteps.ts`), shared by the places built on a grand scale: one flight up to 8 m
      wide, straight up between columns to a platform before a doorway a storey up. With no doorway at that
      height, or too many others to reach, it is a stair hall;
    - the sewer's **flight sewer** (`sewerFlight.ts`): one broad stair up a brick tunnel the height of two, the water coming down the
      middle of it by steps of its own;
    - one flight with one idea to each zone, where a single doorway stands a storey up, and the stair hall anywhere else
      (`layOnlyFlight`): the poolrooms' **steps out of the water** (`poolSteps.ts`), the sauna's **benches for a hundred**
      (`saunaSteps.ts`), the furniture store's **steps of beds** (`storeSteps.ts`), the arcade's **keyboard**
      (`arcadeSteps.ts`), the club's **red frames** (`clubSteps.ts`), the office's hills of **filing cabinets**
      (`officeSteps.ts`), the car park's **ramp with a car stopped on it** (`parkingRamp.ts`), the service corridors'
      **throat of pipes** (`serviceSteps.ts`) and the fair hall's **steps up and slides down** (`fairSteps.ts`). A new one
      takes its idea from its zone, and nothing else stands in the room;
    - the metro's **escalators** (`metroRooms.ts`): one bank to a doorway a storey up, or two that double back at a landing to one two
      storeys up (`findDoubled`); and its **escape shaft**, a spiral hall in iron. Its stair hall is shared with every other place;
    - the school's **sitting steps** (`sittingSteps` in `schoolStairs.ts`): one broad flight, more than half of it oak tiers as tall as
      a seat, a cushion in every place, for the whole school to be told something;
    - the **lane of steps** of the alleys, the streets and the megablock (`stepLane.ts`): steep steps between two houses, a lamp on a
      wire over each end. It stands whole blocks beside the steps where the room lets it, slim houses where it does not;
    - these and the grand flight stand on one piece, `straightFlight.ts`, which finds the ground for a flight straight up to a doorway
      a storey above. Where two doorways are raised, or one is further up, each falls back on the hall or the terraces;
    - the brutalist **monolith stair** and **gallery atrium**;
    - the hotel's **spiral** and **ballroom galleries**, and its **floors round a stair**;
    - the megastructure's **stair canyon** and **street of steps** (`megastructureStreets.ts`, `layOnlyFlight`), and the spa's
      **balcony baths**;
    - the caves' **rockfall** and hell's **slag fall**;
    - the cathedral's **bell tower** and the golden spires' **spire stair**;
    - the **stair into the sky** above the clouds, and the **foot of the sky**, which alone climbs further than
      `maximumRise` (`skyLineConfig.ascent`);
    - the gallery's **museum atrium**;
    - outdoors, **terraces** against a retaining wall, round a square with at most one thing in it from its own zone
      (`terraceHearts.ts`), so the squares of a street, an alley and a garden are not one square repeated.

    **A new form of climb belongs in a room built round it.** Many rooms that climb in place build lanes,
    pools and partitions over anything deeper than a wall tower, so a larger stair there is cut off.
- **No doorway is ever cut off.** Two or three doorways raised to nearly one height leave no room for a stair to each, as
  where caves meet rolling land. So a finished room with a raised doorway is walked before anyone sees it (`joinedUp` in
  `construction/joinedUp.ts`):
  - Where a doorway cannot be reached from the others, the room is laid out again, with one gallery round its walls
    to all of them, or as few as will fit (`construction/elements/wallGallery.ts`). `context.climbsFailed` says how often that has happened.
  - A room that joins up the first time is left exactly as it is.
  - A room that sets something big down in its middle keeps it off the stairs, as the leviathan does (`offStairs`).
  - A room whose own galleries leave no room for that one goes without them past `climbsBeforeGivingUp`, as the balcony
    baths and the ballroom gallery do.
- **Descending.** A room above a neighbour storeys below may be a shaft that falls to it (`descender`, with
  the drops it takes; `descentChance`). The rooms that do are:
  - the brutalist **abyss** (`brutalistWell.ts`), a block as big as a house hung down its well on four cables with the only
    light let into its underside, and the megastructure **void crossing**, the one shaft with bridges over it, and **well of
    hatches** (`megastructureHomes.ts`), a hatch at every turn of its stair (`wellStairTurns`);
  - the office **stairwell void** and the car park **helix ramp** and **ramp well**;
  - the sewers' **drop shaft**;
  - the caves' **sinkhole** and **great pillar** (`cavePillar.ts`), a pillar of flowstone left standing in the hole, the way
    winding down round it with the drop on its outside;
  - the catacombs' **well of bones** and **bell well** (`bellWell.ts`), a cord for everybody in the tomb at its foot, each up
    to a bell under the roof, one of them ringing;
  - hell's **descent** and **circles** (`hellCircles.ts`), three horseshoes of rock each lower than the last, the damned
    standing in the banks as the wall along every brink, one of them turned round, and ice at the bottom giving the light.
    The sinkhole, the pillar and the descent are `buildSinkhole`: a hole of so many corners, broken so far in, with a ledge
    down its wall or round its pillar (`construction/elements/windingShaft.ts`);
  - hell on earth's **slide into hell**, which falls only into hell.

  The edge opens as a door at the neighbour's floor (`sunk`). A short passage runs from the foot of the shaft
  to it (`construction/elements/descent.ts`). The well stair starts on the wall that ends its last flight
  beside the passage.

  **No two zones share a shaft.** What hangs, falls or is laid open in the middle is what tells one from another, so a new one
  starts from that and never from a square hole with a rail round it.

  **A zone with one shaft is mostly that shaft**, since six in ten rooms over a drop become it. A second with the same `drops`
  halves that, and moves no edge of a world already planned.

## Rooms built on plans and many levels

- **Built on floor plans** (`construction/floorPlan/`): the office wing and archive basement (offices), the
  service warren and plant basement (service), the hotel wing (hotel) and the state apartments (palace). The
  archetype furnishes `plan.rooms` and lights `plan.corridors`.
- **Galleries and decks**: the ballroom gallery (hotel) and gallery atrium (concrete halls) ring tall halls
  with balconies. Deck access (night streets) and tenement decks (back alleys) stack walkways along a block.
- **Beyond the box**: the abyss, the monolith stair and the curved gallery (concrete halls), the domed rotunda
  (thermal halls), the drowned stair (night pools), the stairwell void (offices), the spiral gallery (hotel),
  the helix ramp (car park), subway stairs (back alleys), the overpass (night streets), the stepwell (desert),
  and the void crossing and stair canyon (megastructure).

## Surreal rooms and the Tiled Dream

Some rooms are surreal by design (`surreal.ts`). They come up only where the world has grown strange
(`plausibleOdds` in `index.ts`): never in the first rooms of the walk, and seldom where a new stretch begins. They are:

- an inverted office;
- a room built inside a palace hall;
- stairs to nowhere in the concrete halls;
- a colonnade hanging over the spa;
- a hotel dormitory: twelve beds in ranks under canopies on cords from a ceiling of 8.4 m (`addBedCanopy`), one moved;
- a living room left out in the field, on the street or in the desert.

More are in `surrealDreams.ts`. **Each is one thing gone wrong, set out in order**, and stands alone:

- **Room of doors** (hotel): twenty-five of the same empty frame in ranks. One in the middle opens on a sky.
- **Stair forest** (concrete halls): four flights side by side, each higher than the last, and over each its reflection
  hanging from the ceiling. The light falls between them.
- **Listing office**: every desk leans the same way.
- **Indoor beach** (spa): one row of loungers along the water, each under its parasol.
- **Furniture graveyard** (furniture store): the same wardrobe in ranks like headstones, a mound of earth before each.
- **Narrowing corridor** (hotel): walls that close to a point.
- **Floor overhead** (hotel): a dinner laid on the ceiling, and the chandelier growing out of the floor. It is drawn the
  right way up in a frame rolled over at ceiling height, so anything can be hung head down that way.
- **Doubled salon** (palace): a salon laid out twice, the other way about, either side of a gilt frame with no glass.

The **Tiled Dream** zone (`zones/baths.ts`, `poolrooms.ts`) is a family of white-tiled pool halls under even,
sourceless light. It has wading halls, a sky basin with a door standing in the water, a slide hall with a
spiral stair, tiled quarters, and two rooms drawn from real pool buildings: a competition hall and a cubicle bath.
The pieces these rooms share are in `construction/elements/surreal.ts`. It is tile and water and little else: `dressing.ts` gives
it only toys afloat and, now and then, somebody standing in a pool. In the tiled quarters three of the four bays hold the same
square of water, and the one dry bay holds one thing.

- **Competition hall**: a hall 6.5 to 7.5 m high over a laylight, a four-lane pool 2 to 2.2 m deep with ropes, a starting
  block on the coping at each lane, backstroke flags across the water near either end, a pace clock on the end wall and
  ladders at the finish. A bank of spectators' boards and a strip of cubicles stand along the sides (`municipalSides`).
- **Cubicle bath**: a Victorian bath hall: a long pool under roof lights, a row of changing cubicles down each side
  with a walk behind it, their doors onto the poolside, a lowered gallery over each row and a way left through it.
- **Dry walk and slide hall**: a lifeguard's chair, a foot bath, a shower post and a kickboard rack stand in the corners
  of the wading hall, and the slide ends in a pool as deep as a child's chest with an attendant's chair beside it.
- **Sunken cabins** (`nightPlaces.ts`, `addShutCabins`): two rows of louvred cabins face one another across a flooded hall, all
  shut, a light on behind one door.
- **Night pools** take the same real fittings: the lagoon has a rinse at its entry and a lifeguard's chair, the vaulted
  baths a row of cubicles against the wall of each aisle, and the lap lanes are 1.8 m wide with flags, clock and rack.

## Grand halls shared by the palace and the gallery (`grandKit.ts`)

- **Inset walls** (`buildInsetWall`, `buildArcadedWall`, `doorwayOf`): two walls down a vaulted hall's length,
  `inset` metres in from the chunk's sides, a doorway in each where the chunk opens, and a lowered ceiling over
  the strip behind. The gallery's long and gilded halls, the palace's hall of mirrors and the sculpture hall
  all build on them; the arcaded wall faces its wall with blind arches and puts the doorway in the nearest bay.
- **Nave** (`buildNave`): arcades down both sides of a hall, a lowered ceiling over each aisle and a clerestory
  wall rising to the nave's ceiling, glazed on request. The palace's chapel is a nave.
  Rooms that use it set `takesStairs: false`, since its arcades run the room's length.
- The palace's **grand staircase** (`palaceStair.ts`) is an imperial stair: one flight to a half landing, two
  returns up to a gallery that crosses the hall over the stair's foot.

## Broad steps (`grandSteps.ts`)

Nine places have a hall where a short run of steps, as before a temple or a cathedral, goes up about a metre
to a platform among columns: the palace's **temple hall**, the cathedral's **great steps**, the amber halls'
**sun terrace**, the spa's **marble steps**, the golden spires' **golden steps**, the gallery's **sculpture steps**,
the concrete halls' **tribune**, the megastructure's **pylon steps** and the Tiled Dream's **tiled steps**.

- **One recipe builds them all** (`steppedHall`), from a `StepStyle` for each zone: its stone, its columns, what
  the steps lead up to (a statue, an altar, a monolith), what stands at their foot and how the hall is lit.
- **The platform** (`addPodium`) stands against a solid wall, its steps the width of the hall or falling away
  on three sides, or out in the middle, square or round, with a walk all about it.
- **The columns** run along the head of the steps, up to the ceiling or carrying a lintel under it.
- None of them climbs (`takesStairs: false`).
