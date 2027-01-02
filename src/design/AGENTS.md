# src/design: the rules of the world

Everything you would tune lives here: what each chunk is, how places meet, the walk to the exit, what
strange things happen and how each zone looks and sounds. Room recipes are in
[`archetypes/AGENTS.md`](archetypes/AGENTS.md). `src/world/` carries these rules out as somebody walks, and what happens
to them on the way, from the dark that follows to the statue behind them, is told in
[`../world/AGENTS.md`](../world/AGENTS.md).

| File | What it decides |
| --- | --- |
| `worldConfig.ts` | Chunk size, families of themes (`regionConfig.families`), edge odds between zones (`enclosureEdgeRules`, `edgeOverrides`), opening sizes, hand-placed chunks, the bedroom |
| `journey.ts` | The shape of each world as one long walk |
| `hallways.ts`, `firstRooms.ts` | The hallway of home that leads out of the house and back to the exit, and the large rooms the dream may open with |
| `curated/` | The curated world, made by hand: its acts, their rooms and the edges between them, and its exit (`?world=curated`) |
| `presets.ts`, `dreamSteps.ts` | The kinds of dream a world can be, chosen on the title card (`?preset=`), and the places of a custom dream (`?dream=`) |
| `skyLines.ts` | How the ways over the clouds run on in lines from room to room, how high they hang and how they are climbed to |
| `skyLanes.ts` | Where the two lanes over the clouds run, cross from room to room and join, and how high they lie |
| `skySwells.ts` | The long gentle slopes the ways over the clouds climb and fall by |
| `skySlides.ts` | Where the one straight slide out of the sky sets off, how steeply it falls and what it keeps clear of |
| `transitions.ts` | How two zones meet, and what lies between two that are unrelated |
| `meetings.ts` | Which rooms suit which neighbours, so the room at a border belongs between the two |
| `thresholds.ts` | In what manner each place comes into each other: how many rooms deep, how thick, by which of its ways, and how wide the ways between are |
| `minglings.ts`, `strays.ts` | What each place leaks through its doorways into the next, and the things of each place that turn up elsewhere |
| `elevation.ts` | How the world rises and falls |
| `landForm.ts` | How the land comes down to the one sea of a dream, and at what level that lies |
| `precincts.ts` | Places standing in blocks within another: the halls in the fairs, factories in the burning yards, yards in the works, glasshouses in the gardens, flats in the night city and the waste ground, houses between the back gardens, and the mainframe in the megastructure and the neon rain |
| `finishes.ts` | Which of its zone's finishes a wing is done out in |
| `seaFloors.ts` | The floor of the sea off each kind of shore: its shapes, and what it is of |
| `coastRoads.ts` | The road along the top of the beach: where it runs, how the land is cut for it, and what it is of |
| `greatWave.ts` | How the great wave comes nearer from bay to bay, how it stands at each step, what it is like in each mood, and what the shore feels of it |
| `abyss.ts` | What waits past the lip of the abyss: when it calls, goes by and comes, and how long whoever is let go falls |
| `waveAnswer.ts` | How the last shore of a walk answers how it was walked |
| `washedUp.ts` | Where the great wave leaves whoever it takes, and what the climb from there is like |
| `highWater.ts` | The line the sea has left on the walls past the last shore, and what it leaves at home |
| `clifftops.ts` | What stands at the top of a cliff over the sea on each shore: its rock, its railing, and the wall or bank before it |
| `windingWay.ts` | The ways down a high cliff over the sea, a path or a stair cut in the rock, as the shape of the ground itself |
| `arrivals.ts` | What lies between the walk and the convent's cliff: a wood, a town, the nave of a cathedral |
| `cliffs.ts`, `convent.ts` | The convent on the cliff: which edges of its terraces are a railing and which living rock, and what is kept in its house |
| `coastBays.ts`, `coast.ts`, `coastLand.ts` | Where the sea lies beside the walk, which chunks are its own, and how the land goes down into it |
| `shores.ts` | What the shore is like beside each zone |
| `hours.ts` | The dream's clock: how day turns to evening, night and morning over the open places that keep hours |
| `winding.ts` | Stretches of the world where the ways curve and slant, several rooms in a row |
| `streetGrid.ts` | The night streets' grid of blocks: its streets, crossings and squares, and where it frays |
| `courts.ts` | Which kind of court stands in the middle of which building |
| `fronts.ts` | What each building is from the open place it stands in: its front, how high its wall is, and what of. The rock a deep place opens out of |
| `circulation.ts` | The plan each built place's ways make from room to room: doors in line, a spine, one winding path, a trunk and its branches |
| `roomShapes.ts` | What shape the halls of each built place are cut to |
| `longAisles.ts` | The floors of the mainframe that are one hall of machines, and which way its rows run |
| `escapeStair.ts` | The emergency stair between the metro and the open country: its flights and doors, where on it one end becomes the other, and when it goes round again |
| `deepLift.ts` | The lifts that did so before it, for the worlds that have one: the size of the car, how long the way in one takes, and which places a lift or a stair comes up in |
| `mallHalls.ts` | The rows of a shopping mall: its concourse and courts, the shops either side, the department stores and the corridors behind, and how each meets the next |
| `airportHalls.ts` | The rows of the airport: its concourse, its gates, the apron past the glass, the runway and the grass, and how each meets the next |
| `viaductLines.ts` | The roads of the viaducts: which way they run, what runs down each row, and the roads over and under them that nobody gets to |
| `metroLines.ts` | The lines of the metro: which way they run, where their stations are, how the tunnels swing, and which floors were given up |
| `metroDepots.ts` | The depots of the metro: which floors are one, and which trains stand on their tracks, car by car |
| `floods.ts` | Where the dark water has come up in given-up metro tunnels, sewers and caves, how deep, and in which rooms |
| `dips.ts` | The metro tunnels that go down a long gentle slope under dark water and up out of it again |
| `estateRailway.ts` | The railway through the estate on the hill: where its track lies across each room, its masts and how its wires hang |
| `cityGrid.ts` | The grid of the city: streets, cross streets, squares, and the buildings behind them |
| `blockPlan.ts` | The neon rain's plazas, lanes and stacked streets, and where each lies |
| `desertland.ts` | The great dunes of the desert, and where the few landmarks between them stand |
| `openYards.ts`, `roofChimneys.ts` | The yards of the works that lie open under a sky, and the organs of chimneys on the roofs round them |
| `chimneyCathedrals.ts` | The cathedrals of chimneys that stand past the works on every side, as big as mountains |
| `hillEstate.ts` | The estate on the hill among the back gardens: which ground is one, and its plan of streets |
| `homeHill.ts` | The hill the streets of home lie on, the house near the top of it, and what stands at its foot |
| `hillGround.ts` | The ground of that hill as it is laid, cut level under each house and each building |
| `streetNetwork.ts` | How the streets of an estate join up, so that none of them just ends |
| `streetPlan.ts` | The grid the streets of an estate are ruled by, for whatever has to know it before the estate is laid |
| `homeRailway.ts` | The one long railway of the streets of home, and the tunnel and the station it goes on into |
| `villaBuildings.ts` | The buildings among the villas of an estate: a garage, a bar, a shop, or something down a stair |
| `homeWindows.ts` | The windows of the player's home where it stands on a street: where they are, and when they are real |
| `quarters.ts` | The parts each zone falls into, one to a wing, and the great sights that stand at a wing's heart |
| `onceOnly.ts` | The rooms a world holds once, wherever it holds their place |
| `greatHall.ts` | How each room of the hall of the lion is told its place in it |
| `darkHalls.ts` | The halls kept in the dark, and the air in them |
| `causeways.ts` | The long crossings of the megastructure: where each runs, room after room, and how wide the walk is |
| `endlessRooms.ts` | The rooms of the megastructure with no walls: how deep in they lie, how many of their sides lead nowhere, and the weather that comes in |
| `steamRooms.ts` | The hot, wet rooms of the baths and the saunas, and the steam that stands in them |
| `moods.ts` | What each place feels like, and what that does to its rooms, lamps, oddities, music and unease |
| `zones/*.ts` | Each zone's height, enclosure, materials, form, edge odds, footsteps, soundscape and atmosphere, grouped by family |
| `doors.ts` | Which doorways hang doors, each zone's kind of door, and which way it opens |
| `doorManners.ts` | How each kind of door moves: how long it takes, how its weight and hinges show, how it springs back |
| `oddities.ts`, `strangeness.ts` | Strange things in rooms, and how strange each place is, rising along the walk |
| `churchRuin.ts` | What every room of a fallen church has: ivy, clawings, and how often somebody stands in a corner |
| `churchWings.ts` | What has become of each wing of the church: Gothic, fallen in or a basilica, and the finishes, moods and rooms that go with it |
| `hotelStars.ts` | How many stars each wing of a hotel has, and what follows from them |
| `wingStanding.ts` | How well a wing has fared, by a slow swell and by what lies round it: what the stars and the church's wings both go by |
| `turnedAway.ts`, `turnedCrowd.ts` | The halls of statues found with every back, or every face, to the way in, and the crowd that stands in them |
| `overgrowth.ts` | How far nature turns where the world frays: trees and plants turning, and growth in walls and floors |
| `fullness.ts` | How much a wing holds: bare, spare or lived in, by its mood and its zone |
| `dressing.ts`, `artworks.ts`, `furnishings.ts`, `hangings.ts`, `leftBehind.ts`, `seating.ts` | What every room is dressed with after it is built |
| `wallWorks.ts` | What each place's walls are worked with: borders, stripes, murals, posters, sprayed names, glass onto other rooms, and the rare arrow |
| `daises.ts` | The low platform a step or two up raised in the rooms where one belongs |
| `groundCover.ts` | The grass and moss open land grows, and the young trees and ferns a wood sends out into the land beside it |
| `stairLooks.ts` | Each zone's kinds of stair, in form and finish, shared out so that every room recipe has one of its own, and the guard of every rail its rooms leave to the builder |
| `lampLooks.ts` | Each zone's pendant and bulb: a lantern in the palace, an enamel shade in the back-of-house, a ring of light in the megastructure |
| `leadingLight.ts` | The lamp over the way on burning brighter for someone who has walked a while and got no further |
| `sensing.ts` | What shows the way on to someone who sits down or crouches and keeps still, by the mood of the place and how they have walked |
| `wayLights.ts`, `dayGlass.ts` | The windows and lamps a room mostly in gloom is given, and the small lights put up in a dark one wherever a player could stand and see none |
| `openingLooks.ts` | How each zone cases its doorways and frames its windows |
| `statueLooks.ts` | Each zone's statues: what they are carved in and how, their attitudes, clothes and plinths, and which museum scans stand among them |
| `furnitureLooks.ts` | Each zone's kinds of bench, chair, table and desk: gilt chairs in the palace, split-plank benches in the woods, cast blocks in the megastructure |
| `weather.ts` | What weather each open place can have, what each weather does, and how it turns |
| `belongings.ts` | What belongs in each place: the character of every zone, and the oddities, strays, art and statues that suit it |
| `neglect.ts` | What nobody looking after a place any more does to its rooms |
| `wear.ts`, `waitingStatues.ts` | How far gone a place is that people used to keep up, by its mood, and who is still waiting there |
| `moodHold.ts`, `moodAir.ts`, `moodBends.ts`, `moodMarks.ts` | How firmly a mood has hold of a room, and what it then does to its light and air, to its ceilings and props, and what it leaves there |
| `unease.ts` | Uneasy moments, the moods each plays in, how often, and each zone's `pressure` |
| `followingDark.ts` | How the dark that follows comes on, waits, draws off and catches up |
| `huntingBeasts.ts` | The wolf, the goat and the wrecks that hunt: how the wolf comes on, stops when stared at and turns to stone, how the goat comes from far off, how a wreck gets up and breaks down again, and what it costs to be caught |
| `wolfBreeds.ts` | The three wolves, the moods each is met in, and how large each is |
| `lurkingWolf.ts` | The wolf in the tunnel out of the swamp: who it sees looking in, how long it only looks back, and how it comes |
| `takenByDark.ts` | The dark taking the statue of the dreamer before their eyes: when, down what hall, and what each way of meeting it leaves |
| `lookedAt.ts` | The statue of the dreamer looking at another of what the dreamer stared at: when, at what and from where |
| `dreamerStatue.ts` | How often the statue of the dreamer comes, how near, and which pose answers what the player did |
| `reactions.ts` | What the dream learns from how each uneasy moment is met: its odds, how it returns changed, and when to stay quiet |
| `dreamer.ts` | How the way the dream is walked leans the places not yet built, and what holds the eye |
| `dreamtJourney.ts` | Which family each stretch ahead takes, and which of its themes come up most, by how the dream has been walked |
| `sleeping.ts` | What comes of falling asleep in the dream: being carried further on, or a knock that comes nearer each time they sleep on |
| `knocking.ts` | Which dead ends' doors knock, and how the knocking grows more insistent the more of them are walked past |
| `music.ts`, `musicLibrary.ts` | What music suits each zone, each recording's zones and moods, kindred moods, the timing and how the music gives way to recorded sounds; the library is written by the import script |
| `bedroomView.ts` | How the real bedroom is photographed for the exit's doorway |
| `nightlifeBeat.ts`, `technoStyles.ts` | When the clubs' beat is on and how much of it each room hears, and the styles its tracks are written in |
| `samples.ts`, `sampleLibrary.ts` | What each mood lets be heard of the recorded sounds (sets left playing, statues murmuring, things running on their own, whispers), what each zone hears far off, and where each recording came from |

**Adding a zone touches many tables here.** Most are `satisfies Record<ZoneId, …>`, so `pnpm type-check`
lists them. The `add-zone` skill walks through the rest.

## How the world stays stable

The world is a grid of 16 m chunks. `WorldLayout` answers two questions. What is each chunk: its zone,
archetype, variant and the height of its floor? And what is each shared edge between two chunks: wall,
door, wide opening or open? It checks these sources in order:

1. **The save**, one per seed and kind of dream (`world/AGENTS.md` § Where worlds are kept).
2. **Fixed chunks** in `worldConfig.ts`.
3. **The curated world's plan** (`curated/`), in that world alone.
4. **Seeded rules**: zone noise, archetype weights, edge rules per zone pair.

When a chunk is built, its answers are committed to the save, its floor height with them (chunks saved before
levels existed stand at 0). Places you have visited never change, even if you edit the rules later. Only
unvisited places pick up new rules. Architect edits write straight to the save.

## The curated world

Besides the worlds drawn from a seed, there is one world made by hand (`curated/`, `?world=curated`): one
long walk from the bedroom to the exit. Its plan is a `WorldPlan` (`types/world.ts`):

- **Acts** are its stretches, in the order they are walked: `curated/index.ts` lists them, with the world's
  name, seed and exit. Each act is a file of its own, named by its id, and has a `name` and a `note` of what
  it is meant to be.
- **The acts' rooms** (`chunks`) are all the world there is, with the bedroom. Every edge from them to
  anything beyond is walled, as the journey walls its band, and the world beyond is laid by the rules, as in
  Drift.
- **A room pins its zone**, and as much else of its record as the plan says: archetype, variant, level,
  finish, mood. The rules fill in the rest from the plan's `seed`.
- **An edge between two rooms** (`edges`, by edge key) pins a kind, whose opening the rules place, or a whole
  shape. It belongs to the act of the later of its two rooms. Floors that cannot meet still wall it.
- **The plan names the exit.** No journey is planned.

**In the curated world, the plan wins over the save.** The save keeps the edition of the plan it was laid by
(`planVersion`, a hash of the plan). When the plan changes, the save's places are laid again from the
plan and the rules. Progress stays: the time walked, the map, the doors moved and the ending. Someone
standing in a room the change touched, or by one of its edges, wakes in the bedroom.

### Working on it

The `curate-world` skill turns a description into acts and rooms. Draft a change by hand, pinning as little
as you like, then look at it and pin it:

- **`pnpm curated:map`** prints the world north up, a box to each chunk, with walls as lines and openings as
  gaps to scale along each edge. A room marked `*` leaves something to the rules, and one marked `!` is not
  reached on foot from the bedroom. Below the map, under each act's name and note, a line to each room says
  what it is and what the rules still decide of it (`world/curatedMap.ts`).
- **`pnpm curated:freeze`** pins everything the plan leaves to the rules, as the rules answer it: each room's
  archetype, variant, finish and mood, and the exact opening of each edge. The world it lays stays the same
  to the last room, and later changes to the rules never redesign it (`frozenPlan`, `world/curatedPlan.ts`).
- **The freeze writes each act's file again**, so the file holds data alone. Comments in it are lost, so
  intent goes in the act's `note`. An edge pinned anew goes to the later act of its two rooms.
- **`pnpm curated:patch <file>`** lays into the plan what was reshaped in architect mode, then freezes it.
  The save keeps which chunks and edges the architect changed (`edits`), apart from what the rules decided on
  the walk, and P in architect mode saves them as a plan patch (`planPatch`). A reshaped room keeps its act,
  and a new one beyond the walls joins the latest act beside it (`patchedPlan`). The patch also pins each
  edge between a reshaped room and the rest of the world, so the plan lays it as the architect saw it.

All three run the game's modules through Vite (`scripts/curated/curated.ts`).

`design/tests/curated.test.ts` checks the shipped plan:

- the exit can be reached on foot from the bedroom;
- the plan's pins hold;
- the world is walled in;
- it is pinned in full, so run the freeze before a commit.

It also keeps a snapshot of every room as built, so a change to any recipe, oddity or dressing a curated room
draws on fails it. Look at the rooms that changed, then accept the change with
`pnpm vitest run src/design/tests/curated.test.ts -u`. It is laid and dressed by the edition of the journey it was made under
(`curatedJourney`), so a rule that a later edition brings in leaves it alone.

Places too far off to build are still seen, as rough stand-ins (`construction/standIn.ts`). They read the
plan through `plannedInfo`, which commits nothing, so a place glimpsed from afar is decided only when it is
built.

## The journey

Every world is one long walk (`journey.ts`). From the bedroom door a band of places, several rooms wide,
winds out for 210 to 250 chunks to a far end, an hour or two on foot, and the exit waits there. How long
the walk is, and how many families it holds, belong to the edition of the rules a world was planned by
(`journeyEditions`), so a world already played keeps its own:

- **The band.** It sets off roughly the way the bedroom door faces, winds from side to side and swells and
  narrows as it goes. Round the bedroom it opens as a disc, and from edition 6 on that disc lies almost wholly
  ahead of the bedroom door (`aheadOfTheBedroom`), so the first rooms lead somewhere. In a dream that starts in the baths the disc
  holds the spa and its back-of-house. In any other it holds the dream's own first places. Every edge
  where it meets the world beyond is walled, so the world goes on past its walls (outdoors you see it over
  them) but is never walked into. It is wide enough for many ways through. Walls across the way on are
  rarer than walls between rooms side by side (`forwardWalls`).
- **Themes along the way.** Each world lays every family of themes its dream holds (`regionConfig.families`)
  one after the other along the band, each for a dozen rooms or so, and each a relative of the one before,
  sharing a theme with it. So the walk drifts from the baths through, say, the hotel and the palace, an
  arcade, the night streets, out to fields and the fairground. The fairs go from day to night this way: an overgrown park among the
  fields, a fair at dusk, then a night fair that leads on into the sprawl. Where one family gives way to
  the next, over the edition's `blend` chunks either side of a border that wanders, districts draw from both,
  and themes both share come up most. `weight` sets which relative comes next most often. A preset
  (`presets.ts`) can narrow the families, scale single themes, let unrelated families follow one another and
  shorten the blend.
- **The streets of home.** From the forty-sixth edition a Drift sets off down the estate on the hill (`homeStreets`, § The
  streets of home) and comes back to the exit by it. The walk is longer by both, and its families share what lies between.
- **Halls in the fairs.** From the ninth edition, a fair district is cut into precincts of three rooms,
  and most hold a hall two rooms square, long or wide (`precincts.ts`): glasshouses in the overgrown
  park, the fair under the roof at dusk and by night. Open fair is always left between two, so
  a walk goes off the midway under a roof and out again several times. Wide ways join a hall to its fair.
- **Factories in the yards.** From the twelfth edition, the burning yards and the works are cut up the same way. Most
  precincts of a yard hold a factory of two rooms or four, and most of the works a yard open to the smoke, so a walk
  through industry goes in under a roof and back out again every few rooms. A factory stands on the land of its yard,
  at one level (`proceduralElevation`). From the twenty-fifth edition every precinct of the works holds a yard of four rooms,
  and both yards and factories begin a few rooms from the bedroom (`worksYards`, `yardFactories`, `from`).
  From the twenty-sixth edition two precincts in five are one open yard from side to side, some 48 m across, with no factory
  in it (`wideYards`, `wideYardFactories`, `whole`). Blocks in every
  other place keep as far from the bedroom as pockets do (`pocketsFrom` in `world/zoneMap.ts`).
- **Glasshouses in the gardens.** Half the precincts of a Japanese garden hold a glasshouse of two rooms or four, so a
  walk goes in under the glass and out again. The two stand on the same shelves of the land (`shelvesOf` in
  `elevation.ts`), so most ways between them are level.
- **Places that stand in one another.** From the sixteenth edition, more districts are one place with a roofed part and an
  open one (`precincts.ts`), so a walk goes in and out of both many times:
  - **behind the night streets** stands a building to a block, a car park, an arcade, a shop, a club or a hotel, with a
    street on all four sides (`cityGrid.ts`). It has the level of its street, a way in from one side and out on the other;
  - **in the neon rain**, patches off the plazas hold halls of the megastructure, car parks, clubs and arcades, and
    **in the megastructure**, courts lie open to the rain with streets at the bottom;
  - clubs, arcades and car parks back on to the alleys, churches stand in graveyards and graveyards in the great church,
    caves run through the walls of canyons, and here and there a bath house stands in the snow.
  - **courts in the great buildings**, from the seventeenth edition: four rooms square, open to the sky, in the middle of
    schools, hotels, palaces, galleries, offices and the cathedral (`cloisters`, `innerCourts`). A court belongs to the
    building round it (`courtOdds` in `courts.ts`), and lies at the level of the highest room beside it, so any stair to it
    is climbed indoors. The concrete halls and the white-tiled dream have theirs
    from the nineteenth edition (`lakes`). From the twenty-seventh, no court lies under the ground.
  - **outposts**, from the eighteenth edition: great buildings by themselves in the wild, seen from far off. A hotel or a
    bath house stands in the snow, halls of amber stone among the dunes (`halls`), and a spring open to the sky in the
    middle of the baths. From the twenty-fourth edition the halls in the desert stand a long way apart (`loneHalls`). What such a building looks like from outside is in `fronts.ts`, by the place it stands in and what it is.
  - **glasshouses in the forest**, from the nineteenth edition (`hothouses`): a botanical house by itself among the trees,
    evening in all its windows, seen between the trunks from far off.
  - **strays**, from the same edition: a furniture store alone in the corn with a chair alight on its roof, and a block of
    offices all of glass on a green hill, the hill and the sky in its windows.
  - **homes**, from the nineteenth edition. Old flats stand behind the night streets, among the alleys and in the neon rain
    (`streetHomes`, `alleyHomes`, `rainHomes`), more often than anything else there, and as panel blocks by themselves in the
    waste ground (`panelBlocks`). Rows of empty houses stand between the back gardens (`houseRows`) but for the estate on the hill, so a walk goes in at a
    kitchen door and out into the next garden. Neither is ever a district or a pocket of its own.
    **Homes are built as the place round them is**: from the twenty-third edition the neon rain has no such flats
    (`laysTenementsInTheRain`), only those of its own blocks, as the megastructure has its own cells.
  - **yards**, from the twentieth edition: the plainest indoor places come out under the sky, on the deck of a car park,
    behind a club or an arcade, in the garden department of a furniture store, or in a storm channel off the sewers.
  - **blocks of the mainframe**, from the thirty-fifth edition (`machineCourts`, `rainMachines`): in the megastructure, and
    behind some of the fronts of the neon rain, a walk goes out of the vast and the dark by a small door into low bright
    aisles of machines, and out again. That door has ways of its own (`waysInto`), since the other blocks of both stand wide open.
  - **halls of the mainframe that run on**, from the thirty-sixth edition (`longAisles.ts`): its floors are then seven rooms
    wide (`wingIn` in `elevation.ts`), and two in five of them are one hall, with nothing between its rooms and every row in line with
    the next room's. A tower or a chasm stands open in the midst of one now and then.
  - **a convent on the cliffs**, from the forty-first edition (`cliffs`): terraces over the sea between the hotels, the baths and the
    church. It is three times as likely beside a bay (`seasideThemes` in `journey.ts`). Blocks of hotel, baths and church stand in it
    (`convent` in `precincts.ts`), and are the convent's own wings: `convent.ts` says which rooms they keep, `hotelStars.ts` gives
    them five stars and `churchWings.ts` whitewashes its church. Its odds are filtered out of older worlds (`laidIn`).
  - **a railway through the estate on the hill**, from the thirty-ninth edition (`railways`, `isRailwayRow` in `hillEstate.ts`), in
    place of a row of its houses;
  - **the metro under the city**, from the thirty-eighth edition (`metro`, `metroLines.ts`): a district of the night streets and
    the neon rain, and a pocket of the megastructure, the works and the clubs. Nothing stands between the rooms of a line but
    where the journey keeps two of its stretches apart. Its floors are nine rooms wide, each at one level under the lowest of the
    ground over it (`sinks` in `elevation.ts`), so a line is not broken by steps. `familyThemes` keeps it out of older worlds.
  - **Long passages behind the lines**, from the fifty-fifth edition (`longPassages`, `walks` in `metroLines.ts`): on most stretches
    the five rooms between two stations are one way on foot, with nothing between them, few doors in its sides and a wide way out at
    either end. The rest keep the rooms behind the doors.
  - **Dark water has come up in the lowest places** (`floods.ts`): a stretch of a line given up, a few rooms of sewer or a few
    caves lie under black water to wade through, waist deep at the most. How deep a room is flooded stays in its record
    (`ChunkRecord.flood`), so no room anybody has seen floods later. The curated world has none.
  - **Depots**, from the fifty-ninth edition (`depots`, `metroDepots.ts`): a floor in four of the metro is one from side to side. What
    stands on a track goes by the seed and the place alone, so two rooms never disagree about the train they share.
  - **Stations built lately**, from the sixtieth edition (`modernStations`, `metroLines.ts`): of the floors still in use, three in ten.
  - **Most of the water in the metro lies in a dip** (`dips.ts`): on a stretch of a given-up line, up to five tunnels between two
    stations go down about two metres and up again, track and all, and the water stands level at the bottom. No door opens off such a
    stretch. `world/tunnelRuns.ts` finds the run, and the first of its rooms built settles all of it in the save (`dips`), its ways too,
    so no room of it ever meets the next at another height.
  - **viaducts**, from the fifty-sixth edition (`viaducts`, `viaductLines.ts`): a district of the megastructure and the neon rain, gone
    into out of a car park or a hall by a wide way, and from a street by a door. Each stretch of them lies at one height, nine rooms wide,
    and a tower with a stair in it stands where one meets another a storey or two off.
  - **an airport**, from the fifty-seventh edition (`airport`, `airportHalls.ts`): a district of the offices and the shops, beside their
    car parks. It lies at one level and is done out one way from end to end (`airportFinishAt`). Since the fifty-eighth (`wideField`) each
    district of it is one airport, its rows laid across the walk, with an apron three rooms deep and a runway two rooms wide. Its one
    airliner takes nine rooms, in the first of a few places where all nine fit (`planeStandsAt`), and each keeps in its `variant` which of
    them it is. An airport with no such place has none. Since the sixtieth (`departures`) its concourse has check-in and security.
  - **a shopping mall**, from the sixty-fourth edition (`mall`, `mallHalls.ts`): a district of the shops, or of the city's streets. Each district
    of it is one mall, its rows laid along the walk, so whoever walks on goes down the concourse. Every `every` rooms the concourse opens into a
    court with a department store either side. It lies at one level and is done out one way from end to end (`mallFinishAt`). Where a stair stands on
    the line of the concourse, a wall comes between them, since the galleries stop short of it.
  - **an old town**, from the forty-eighth edition (`laysOldTown`): a district of the night city and of the church, and a pocket of the
    great houses, so that a walk may climb from the alleys through its lanes to a cathedral or its graves. `cameLater` in
    `journey.ts` keeps it out of older worlds. It stands on small shelves of the land (`wing` in `elevation.ts`), so there is a
    stair wherever the ground rises.
  - **houses in the corn**, from the twenty-first edition (`farmhouses`): a terrace out of some town with nothing round it but
    corn, in at a door and out into the rows again. Schools and offices have a second kind of court from then on
    (`courtSince` in `archetypes/archetype.ts`), so worlds planned before keep the courts they had.
  - Where a set changes what an older one gives, it stands before it in the table under a later `laidBy`, and shares its streams.
  - A set may bring ways of its own (`ways`), or into one of the places it holds (`waysInto`), and stand at its host's level (`onItsHost`). Older worlds have none of these.
- **A custom dream.** In place of a preset's families, the dreamer names the places themselves, in order:
  - Each step is a zone, and holds `stepLength` chunks of the band (12) to itself, with no pockets. From the twenty-fifth
    edition it holds whatever is part of the same place too (`partOf`, `stepStretch`), so a step through the works comes
    out into whole districts of open yards.
  - A step may name an archetype instead, and every room of its zone there is built from it, unless the room
    must climb to a higher neighbour and that archetype cannot (`askedArchetype` in `world/zoneMap.ts`).
  - Each chunk takes its step at its own place on the band, not at its district's centre, so no step is
    passed by. Steps give way over a short `stepBlend`.
  - The back-of-house still runs between unrelated indoor places.
  - The title card chooses steps from a gallery (`ui/DreamGallery.ts`): every place in `stepPlaces`, kin
    together, then its rooms (`roomsOfPlace`), each pictured by a photograph in `thumbnails/`.
- **Dead ends.** Off the band's sides hang blind ways, a few rooms deep. They sometimes turn once and
  sometimes end in a chamber of four rooms. **From edition 6 on they are one or two rooms deep, fewer
  and never plain** (`shortBlindWays`): most end in one of their zone's surreal rooms, where it has any
  (`wondrousOdds` in `archetypes/index.ts`). Each opens onto the band by one narrow door, always hung and
  always shut: a plain steel door indoors, a gate in the open, easy to pass by on the way on. A dead end is
  one wing of the theme behind its door, on one floor or on the open ground, with no wall inside it. Its last
  room is built from its zone's rarer rooms (the rarer, the likelier) that leave floor for something strange
  (`holdsOddities`), and holds an oddity, two where they fit. Over the clouds it ends in the open sky and nothing else. Half the
  time it is a glimpse of a theme from further on, or, past the last family, the white-tiled dream.
- **No dead ends by accident.** Planning looks for pockets, a few rooms of the band behind a single way in
  (`world/pockets.ts`). It opens a second way out of each, on the level and as far along the band as it can, or
  walls off a small one that can have none (`openPockets` in `WorldLayout`, `journeyConfig.pockets`). A few are
  left where neither can be done, most of them by the ways over the clouds.
- **Lines over the clouds.** From edition 5 on, the ways above the clouds and hell on earth are no maze
  (`skyLines.ts`, `skyLine` in `world/WorldLayout.ts`):
  - Each room opens on the neighbour that leads furthest on and on the one that leads furthest back, or on one
    to its side where it has only one of these. So the ways run side by side in long lines, a bridge between two
    now and then (`bridgeOdds`), and hardly any comes to a dead end. No blind way hangs off them.
  - They hang `altitude` metres over their own level. Where they meet open land, a room stands on it at the foot
    of the sky, level with the ground, and climbs `lift` metres in one go to a single room beyond (`isAscent`).
- **Lanes over the clouds.** From edition 13 on, those lines are two lanes far apart (`skyLanes.ts`), so nobody has to
  choose between five bridges side by side:
  - Each lane follows the band's middle line a set way to one side (`apart`), and a room opens wherever a lane crosses its
    border (`skyCrossing`). So a lane never comes to a dead end by itself, and runs smoothly at any angle to the grid.
  - A bridge joins the two every `bridgeEvery` rooms. Every other room is open air, never walked (`isOpenAir`).
  - Both lanes keep one level for `levelFor` rooms, then step together (`laneLevel`). A move of the floors ahead lifts a
    whole stretch over the clouds or none of it (`aloft` on a `Rise`), or it would break a lane in two. Only a step of
    more than a room climbs is eased where it stands, the lanes past it moving with it (`step` on a `Rise`).
  - Rooms with something standing in them come up where ways meet, and seldom along a lane (`alongTheWay`).
- **Out of the sky, down to the ground.** From edition 22 on (`comesToGround`), whoever leaves heaven or hell on earth comes
  down to the land itself, whatever lies past it:
  - **The room a lane leaves the sky by stands on the ground** (`footAt` in `world/WorldLayout.ts`), and the place past it
    begins at that level.
  - **Hell, caves, catacombs, sewers and the metro (`deepPlaces`) begin under the ground.** That room is then a crater,
    `skyLineConfig.crater` deep, its floor level with theirs and banks of land round it. Meadow lies over those places
    wherever the ways look down on them (`landOver`), since their bare roofs would show. Near the ways every
    room of theirs keeps that far under the ground, on the band and off it (`sunkUnderLand`). A storm channel counts
    as the sewers it stands in: it goes down with them, and stays open to the sky.
  - **The walk steps down to rooms kept under the ground**, a climb at a time over the last eight rooms before them
    (`mostBesideDeep`). No move of the floors ahead can lift them, so a cliff there would end the walk.
  - **The foot always leads on.** The rooms behind it are never walled off as a pocket, and may be left by a climb
    (`openPockets`).
  - **One straight slide goes all the way down** (`skySlides.ts`): from beside the way, up to seven rooms back, through the
    open air to that room's floor. It is planned once, in world metres, clear of every way, terrace and hill, and each
    room it crosses builds its own stretch. The save keeps it (`slides`) before any of those rooms is decided. Where none
    fits, about one time in twenty, the tower's stair is the way down.
  - **A walk that begins over the clouds climbs first** (`climbs` in `skyLanes.ts`). The home hangs level with the first
    room, so its lanes rise from there to their height, or the way down would be a few metres. From edition 28 on one
    tower outside the door climbs there instead.
- **Gone down to, and climbed out of.** From edition 27 on (`keepsLevels`), a walk that goes deep is never suddenly out in a
  garden, nor the other way round. `groundConfig` in `elevation.ts` holds the figures:
  - **Whatever is open to the sky lies on the ground**, wherever the walk comes from. Streets, corn, gardens and the blocks in
    the rain are built floors (`isOpenFloor`), and each stands on a shelf of the land. No move of the floors ahead (`rises`)
    lifts or sinks them.
  - **A court lies on the ground, or higher where the building round it does**, and never under it (`courtLevel`). Only the
    storm drains go down, with the sewers they are part of.
  - **Deep places lie under the ground** by at least what `under` says, hell deepest. Next to open country their first room is
    still a climb from it, and each room further in may lie a climb deeper. The rooms of other places come down to them in
    the same way (`mostBesideDeep`). A cave through the wall of a canyon stays level with it (`standsInTheOpen`).
  - **No deep place stands alone between two buildings** as the band that parts them, nor behind the blind door of a place that
    is not deep.
- **Long slopes over the clouds, and no way that ends in the air.** From edition 28 on (`skySwells`):
  - **Both lanes keep one level the whole stretch**, instead of stepping together. A step at a bend could come to more than any
    room climbs, and left a lane walled off in the air.
  - **The ways climb and fall a few metres every fifty or so** (`skySwells.ts`): two long waves along the walk, square across
    it, so no way tilts to one side. They come to nothing at the foot of the sky and by the hallways of home. How a room is
    lifted by them is in `construction/AGENTS.md` § Rooms on a long slope.
  - **They are joined often**: a bridge every five rooms, and one near each end (`skyLaneConfig.bridges`).
  - **A stretch of a lane that would stop in the air is left out** (`world/skyWalk.ts`), back to where two ways meet, and each
    foot of the sky climbs to the lane that leads furthest.
  - **A walk that begins over the clouds climbs to them in one go.** The home hangs among the clouds with no land in reach, and
    outside its door one tower rises out of them to the ways (`skyThresholds`), its wall going down through the clouds.
  - What the sky needs of a room comes before a room asked for by a custom dream, or a foot could be laid as a bridge.
- **Families chosen as walked.** From edition 4 on, each family after the first is chosen as the player
  nears it, by how the dream has been walked (`world/AGENTS.md` § The dreamer, The way ahead).
- **The way through.** When a world is first played, the layout finds every room of the band within reach
  of the bedroom by the rules (`reachFarEnd` in `world/WorldLayout.ts`), and makes sure the far end is one
  of them:
  - Where the far end is out of reach, it opens the walls nearest it that two rooms could cross.
  - Where none can be crossed, the floors too far apart for any room to climb, the place ahead starts at
    the height of the way in. Every built floor of the band from that room on moves up or down by the gap
    (`raiseAhead`). So a door out of hell, deep down, can open straight into a cathedral just as deep, which then climbs
    back to the ground before anything open to the sky.
    Rooms ahead keep their own rises and falls, and open ground never moves.
  - Only where nothing ahead can move does it level the next room alone (`bridgeCliff`).
  - It saves what it changed: the openings, and each move as a rise (`rises` in the save).
- **Built floors meet the land.** On the band, a built room beside open ground keeps its floor within reach
  of that ground, and rooms further in step towards it a climb at a time (`landRamp`). So halls sunk deep or
  raised high by the way ahead come back to the land before fields, fairs and woods, and the way never runs
  into a cliff where buildings give way to the land.
- **The exit.** From edition 8 on it stands at the end of the hallway home (§ The hallway of home), which leaves
  the band four times in five from the furthest rooms in reach, otherwise from anywhere past the middle. In
  older worlds, and where no room has space beside it for the hallway, it stands in a room of the band itself,
  chosen the same way and preferring rooms level with their neighbours.

Worlds whose exit was chosen before there were journeys (no `journey` in the save) keep no bounds, though
their unvisited places take the new themes.

## Between places

Themes belong to families (`regionConfig.families`), and `transitions.ts` says how two zones meet:

- **Kin** zones (the spa and the sauna, the hotel and the palace) meet through doors and wide openings as
  their enclosures allow.
- **Unrelated** indoor zones (an office and a sauna) never touch. One side of their border becomes a
  one-chunk band of something between them:
  - **From journey edition 7 on, a place kin to both**, where there is one: the catacombs between a cathedral and
    hell, the hotel between a spa and a palace. `transitionConfig.bands` weighs which places are drawn on, and
    a band keeps its kind for a stretch (`bandStretch`). The back-of-house stays one of them, and the only one where
    nothing else is kin to both.
  - **Before it, service corridors**, so you pass through the back-of-house, as in a real building. Where unrelated places do touch, such as an office opening onto a street, they mostly meet
  through a door, with no wide gap.
- **Open country whose weather never meets** has a room of other country between it from edition 33 on (`countryBetween`): a
  canyon between the sand and the snow or the mud, a wood between a garden and either. Any other country runs into its
  neighbour, as sand does into a wood, which looks better than a strip of something else.
- **Open places under skies at other hours** have a building between them from edition 54 on (`passages`), one that could stand in
  both. It is gone in at under the one sky and out of under the other:
  - a tenement or a car park between the night city and any country with a day, and an arcade between it and the fair at dusk;
  - a church at the edge of the old town, a fair's hall at the edge of the night fair, a factory between the yards and a garden;
  - a hotel or a church between the white terraces of the convent and the night, the snow, the smog or the swamp.

  Held ground, the estate on the hill and the convent's, never gives way: the other side does. Where such a building would come up
  against an unrelated one, it is the back-of-house (`countryAt` in `world/zoneMap.ts`). **A new open-air zone that keeps no
  hours belongs in this table.**
- **A court opens onto other open ground by a door in its own wall, or not at all** (`walled`), from the same edition.
- **Where the world frays** (the same `strangenessAt` that brings oddities, above
  `transitionConfig.surrealFrom`), all of that falls away. There, the office door opens straight onto the
  desert, and a hotel corridor opens wide onto a bath hall.

### The room at the border

Where one place borders another, the room beside the border is likelier one that belongs between the two
(`suitedTo` in `meetings.ts`): the crypt beside the catacombs, the trolley bay beside the car park. Such rooms take
`meetingConfig.share` of the draws, and every other room can still come up. The room is drawn only among those that
climb and descend as the rules' own choice does, so no edge and no way through changes. Where the world frays, the
borders stop making sense and the lean falls away. Seven rooms are made for borders alone (`archetypes/AGENTS.md`
§ Rooms between two places).

### What leaks through a doorway

A few metres into a room, something of the place next door has come in (`minglings.ts`). Each place has its own
`leaks`, and several of them come through one way in:

- **underfoot**: wet footprints out of the baths, sand, leaves or soot blown in, petals and scraps, puddles, moss
  and tufts of grass;
- **in the walls and floor**: its tiles coming loose among the room's own, its dado showing through the plaster,
  mould, roots, papers, sprayed names, cracks of lava;
- **left standing**: a thing of its own from `strays.ts`, such as a lounger, a trolley or a gravestone's lantern, or
  something small dropped on the way.

**No two borders are crossed alike** (`thresholds.ts`). `comesIn` says in what manner each place comes into its neighbours, and
which of them it meets otherwise. It holds each way apart: a wood swallows a street, and the street hardly reaches the wood.

| Manner | What a player meets | Such as |
| --- | --- | --- |
| `seeps` | It thins out over three rooms: damp, soot, whatever is carried on the feet | baths, sewers, catacombs |
| `drifts` | Heaped at the way in, and a little of it still underfoot a room further on | fields, amber halls, fairs |
| `swallows` | It takes the place over, room after room | snow, woods, swamps, hell, the megastructure |
| `mingles` | Both are in the rooms either side, and neither goes further | arcade and club, street and alley |
| `heralds` | Its things turn up one at a time, two rooms before it does, and the border is a plain door | hotel, school, shops, cathedral |
| `sill` | A shut door, and no more past it than comes in on somebody's shoes | gallery, mainframe, palace |
| `cuts` | Its floor laid in whole and clean, to a line across the room where it stops | the tiled dream, heaven and hell |

- **What is felt from further off** is found as a room is first built, over the ways that lead to it on the level, and kept in its
  record (`seeps`, `settleSeeps` in `world/WorldLayout.ts`). A room built before any was has no `seeps`, and its neighbours come
  into it all alike.
- **The ways between two kin places** lean to what suits both manners (`thresholdOdds`), from edition 40 on: wide where they run
  together, a door where one is kept out. A pair in `edgeOverrides` keeps its own.
- A new zone needs its entry in `comesIn`, which `tsc` asks for. Give it a manner by what it is made of and who minds the floor.

**Now and then one line runs on through the wall** (`construction/elements/crossings.ts`): a painted stripe, a carpet
runner, a rill of water, mine rails, pipes, a neon tube or a root. Each room lays its own half, and both draw what
they share from the edge alone, so the halves meet.

- **Only rooms planned with it have any.** A new room keeps `mingles` in its record. Rooms visited before, the
  curated world's and previews have none, and are left as they were. A line needs it on both sides.
- **It goes in last**, on streams of its own, round whatever stands in the room and never across a way through. A room
  already dear to draw (`minglingConfig.mostTriangles`) takes nothing, nor does a hall of turned statues.
- **It fades where the world frays**, as the borders do.
- **A new zone** adds its row to `leaks`, and its rooms to `suitedTo`. `tests/minglings.test.ts` walks two worlds'
  borders and checks that nothing is cut off.

Every doorway has a sill through the depth of the wall. Wherever a wide opening joins two different floors, a
thin metal strip marks where one floor ends.

## The sea

One side of the walk, the same all its length, is a coast (`coastBays.ts`). In bays the sea comes up to the band's own
rooms, whatever they are, and between them headlands hold it off. Beyond the shore there is nothing but sea.

- **Which worlds have one.** Those planned by journey edition 10 (`coast` in `journeyEditions`) or later. Older worlds
  never gain a sea, and the curated world has one only where its plan says so.
- **How near it comes** (`lies` in `coastBays.ts`). From edition 14 a bay cuts into the band on its seaward side, down to
  its `shoulder`, so the shore lies a few rooms from the middle of the walk rather than past its whole width, except beside a step
  over the clouds, which has no way down to a beach. In a custom
  dream the first bay opens a few rooms from the bedroom, even in a dream of a single step: 2 or 3 until edition 62, and from then on
  5 to 7, or 4 in a dream too short for that (`atLeast`). Before edition 14, a dream of one step was too short to hold any bay. **Never change a lie walks already have**: add another.
- **It is unveiled little by little** (`unveils`, `BayKind`), in walks planned by edition 29 or later. Nobody can walk the
  whole dream along its beaches, and the first ones are only looked at:
  - Before any of it is seen it is **heard**, faintly, from the side it lies on (`src/audio/AGENTS.md` § Sound).
  - The first bay is **glimpsed**: a bank, or by the streets a wall, stands between the walk and the sea, with the sound of
    surf over it. About every 21 m is a gap a few metres wide with a strip of far water in it (`bankWhole`). No room there
    has its front on the sea, which would give it away.
  - The second is a **clifftop**: the whole sea from 17 m above it, behind a rope or a railing, and no way down.
  - **From edition 41 on that cliff is wound down** (`winding`, `windingWay.ts`), and so is one more past the cove. It stands
    25 m over the water, and the ground of its face is four legs of a path laid back and forth under each other, level at
    every turn. The turns are shared all along the shore, so whoever goes down by one way may come up by another. The last
    leg ends 5.6 m over the sea, behind a rail that is whole: this too is a sight of the sea, not a way into it.
  - **From edition 42 on it is a stair cut into the rock** (`carved` in `cliffWays`): 36 m over the water, nearly sheer, the
    legs no wider than one body needs and close under each other. Its turns stray along the shore and its face sways in and
    out (`turnAlong`, `swayAt`), so no two runs are alike. **Never change either way's numbers**: they are the ground of worlds
    already walked. Add another. Beside a grand hotel its shore is the `riviera` (`shores.ts`): grass on top, warm grey rock,
    blue water, and thinner haze over it than over any other, since it is seen from high up and far back.
  - **From edition 43 on it is the convent's** (`hanging` in `cliffWays`, `Gardens`): from the brink the cliff goes down in three
    ledges of garden, 4.2 m one under another, with a flight of steps along every wall (`flightsBy`), and the carved stair goes on
    from the last of them. **The convent stands there and nowhere else**: in the drift the ground behind such a cliff is its own,
    whatever the walk holds there (`isConventGround`), and away from one its terraces are never dealt (`seasideThemes`). A preview
    of any of its rooms lies at the top of the cliff too, so nobody ever sees it without the sea.
  - **From edition 44 on nobody comes to it over open ground** (`arrivals.ts`): the ground behind it, up to the walk along the brink,
    is one shut-in place after another along the cliff, each about 5 chunks long (`arrivalIn`), in the order of the edition's
    `arrivals`. The rooms of the walk there are that place's own (`arrivalRooms`), all open to one another, and a room of the
    sea keeps which it is as its `variant`. A new one goes at the end of `arrivals`, since saves hold its number.
  - **From edition 45 on the land climbs away behind it** (`climbs`, `landFormConfig.climb`): 3.2 m over the first 38 m inland, held up
    over whatever the hills do there and let go again by 112 m, so whoever comes out to the cliff comes down to it, and has the
    water in sight before the edge. Laid by itself the land drops off behind the brink, and its edge hides the whole sea.
  - From the third on, the shore can be walked, and from edition 30 on (`encloses`) some of it shuts the walk in. The third
    is a **cove**: a short beach between two headlands with one way down, which is the way back up. The plan picks it where
    the walk meets the beach (`WorldLayout.wayDownTo`) and the save keeps it (`waysDown`).
  - **The other way out of a cove is along the bed.** A row of lit street lamps (`lampsOut.ts`) goes from the foot of
    the way down across the beach and on under the water, to a lock 54 to 112 m out that always lets out further on.
    Nothing else stands on the beach there, and the way along them is kept clear: a coast road's railing breaks where
    they go through. The dreamer chooses more of the way ahead by a cove (`choosing.byCove`), or there would be nothing
    settled for it to lead to, and only then is it settled and saved (`WorldLayout.settleWayOut`, `waysOut`). A cove
    where no lock fits, or none in a straight line clear of every wall (`isStraightWay`), has no lamps. It is worked out
    as someone walks, so keep it to a few tens of milliseconds.
  - Of the bays after it, every other one is **cut off** by a spur of rock across the beach and out into the water
    (`onSpur`, `archetypes/seaSpur.ts`), the rest of the beach in sight past it. The way on is inland, or down on the bed and
    round its tip. From edition 32 on (`tideSpurs`) its tip stands 3.2 m under the sea at the lowest the tide draws out to in
    its bay (`spurIn` in `coast.ts`), 50 to 65 m out, so nobody strolls round it on the bared bed. Before, it ended 30 m out. No room of the walk leads out close beside it (`offSpur`), so nobody finds it at their door.
  - The bays between are **longer** than they were, and the last is always open, for the great wave is there. A short dream has
    a cove first if it has two bays, and nothing but an open shore if it has one.
  - **A beach ends at its headlands** in walks planned by edition 62 or later (`headlands`, `headlandsBy` in `coastBays.ts`), so that
    nobody walks for minutes along a shore that only leads back. A spur of rock stands across it a little past either end of its bay,
    in sight from the last way down to it, and no room within `byHeadland` rooms of it is walled off from the sand by chance. Before, a beach
    ran on round its headlands beside no room at all, for some 200 m and up to 800, to a wall nobody could see.
    - Past a headland the coast goes on, to be looked at. Its bed is shut off behind the rock, so whoever rounds the tip soon turns back.
    - **Nothing ever puts anyone down there** (`WorldLayout.leadsAshore`): no lock, door in the deep or wave. Ask it of any new way out of the sea.
    - `headlands.test.ts` checks how far every beach goes on past its last way inland.
  - `enclosedShore.test.ts` checks that a cove has one way down, and that nobody crosses a spur but round its tip, under water.
  - A walk of fewer than four bays holds back one at the most, and one of fewer
    than three none (`bayConfig.withheld`), so every walk with a sea has a beach in it.
  - **The drop is what keeps people out, never a locked door**, and no hatch or door in the deep lets anyone out under
    these cliffs. The guard at the brink stops them (`guardOut`), and `clifftop.test.ts` checks that nobody gets past it.
  - The first two bays come sooner and are shorter than the rest, so the first beach lies no further into the dream than it
    did. The headlands reach less far out (`reach`), so from above they have tips with open sea past them.
  - `?archetype=seaBank`, `?archetype=seaCliff` and `?archetype=windingCliff` with `?zone=sea` show each, and `?archetype=carvedCliff`
    or `?archetype=hangingGardens` alone the stair and the gardens on the riviera. `archetypes/seaCliff.ts` builds the first two, `archetypes/seaWinding.ts` the others. A spur stands only
    in a walk: `?dream=drift&seed=6&view=-40,-2152,-172,-4` looks at one.
- **Never beside the sky.** No sea lies beside a stretch over the clouds, nor any water, since nothing leads down to it
  from there: open sky does (`WorldLayout.isSea`). Sea that a walk already built stays.
- **Whose shore it is.** A chunk of the sea takes its finish from the room of the band inland of it (`shoreOf` in
  `shores.ts`): dunes by the desert, a wood by the forest, a sheer wall of concrete by the megastructure. **A building on
  it is that building from the sand** (`inTheWild` in `fronts.ts`), on whichever shore it stands: a cathedral has its lit windows,
  an office its glass, a fair its boards, the works their plant. Only rock, deep places and concrete halls take the shore's own wall.
  Each finish in
  `zones/sea.ts` carries the light of the place it borders, over a colour of water.
- **It is the same day on both sides of the doorway.** Near an open place the coast is lit by that place's own sky, sun and
  haze (`WorldLayout.lightAshore`), and its own light comes in over the metres of `shoreConfig.lent`. The weather comes along
  too (§ Weather), and so does a garden's evening (§ The hours).
- **How a room under a roof meets it.** Most have a doorway onto the beach, or a wall. Now and then one is a room with its
  front on the sea (`Archetype.seafront`), all glass towards the water with a way out that is never locked, about one to
  a walk (`WorldLayout.seafrontRoom`):
  - It stands only on the band, where it meets the beach on the level and no doorway stands above its floor, since a stair
    would come between it and its view.
  - No two lie within `shoreConfig.frontsApart` of one another, and one takes the place only of a room that climbs and
    descends as it does.
  - Its edge to the beach is `open`, so the light, the weather and the hour of the coast come in. The room raises its own
    front up to its ceiling (`frontCeilingOf` in `construction/walls.ts`), and the shore builds the rest of the house over
    it, dressed like its neighbours, so nothing further inland shows above the glass.
  - A walk that already holds that edge as a wall or a door keeps it, and the room it had.
- **How the land goes down.** `coastLand` works out the ground from how far `offshore` a point lies: a beach, the
  waterline, shallows, a bed that falls away, and at `lip` the abyss. The band's own ground is never touched. Where the
  land ends in a `cliff` or behind a `bank` (`LandsEnd`), it breaks off over the beach instead.
- **There are two seas** (`seaProfiles` in `coastLand.ts`), alike down to 11 m. The `deep`, of walks planned by edition 11 or
  later, goes on past the end of the daylight, down two long slopes with a terrace between them, to a floor 80 m down.
  The `shelf`, of edition 10, ends in the abyss at 17 m. **Never change a profile walks already have**: add another.
- **There is one sea, at one level** (`landForm.ts`), in walks planned by edition 31 or later (`oneSea`). Whoever has seen it
  and goes deeper never sees it again before they have climbed back:
  - **Its level is settled by how it is first met** (`landFormConfig.sea`). Home stands some 16 m over it where the first bay is
    looked down at, and 7 m where the first bay is a beach.
  - **The land comes down to it.** At a beach the ground stands a couple of metres over the water, at a clifftop 17, and the hills
    rise over some 100 m inland. No open ground lies under the sea, so going to it is going down.
  - **Built rooms come to the shore** (`shorePull` in `world/WorldLayout.ts`): beside it they stand level with the back of
    the beach or a storey over it, and rooms further in step down to them a climb at a time.
  - **A deep place comes out on a beach**, as a sea cave does, and nowhere else on the level.
  - The land is worked out from the walk's line and its bays alone. `ChunkInfo.landForm` takes the bays to the workers and
    `WorldRules` the rest, so anything that keeps what it worked out from the land keys it by `landKey`.
  - Before that edition the level belongs to each bay: where it meets the most of the floors along it. The first chunk built
    there saves it (`save.seas`), and a reef stands between two bays' waters.
- **A great wave comes nearer the further the dream is walked** (`greatWave.ts`, `rendering/sea/Tsunami.ts`), and in most
  dreams never arrives. At the first bay there is only the sea, its tide a little too far out. At the next a dark line lies on the
  horizon, then it is a wave, and at the last it hangs over the beach.
  - The bays of a walk share its coming out evenly (`waveSpan`). On the way to a bay it comes to the least of that bay's
    share, and while the player stays it comes on to the most, a little each time they look away. A dream with one bay
    has all of it there.
  - **It never draws back**, not even at a bay passed long ago. The save keeps how near it has come (`wave`).
  - **What it is like is the mood's**, never how near it is or whether it is there (`waveManners`, `waveMannerOf`): glassy
    and full of light in a serene bay, grey and half lost in haze in a lonely one, climbing without a sound in an eerie one,
    and black with a torn crest and a roar in a menacing one.
  - **Off each of the last two bays it does one impossible thing** (`waveWonder`), once it is near (`wonderFrom`). Off one its
    water stands still while it is stared at, its sound with it, and climbs again as they look away. Off the other something
    over half a kilometre long crosses inside its face now and then (`rendering/sea/WaveSwimmer.ts`). The seed says which comes
    first. Keep it to one thing a bay. `?wonder=stops` and `?wonder=swims` show each off every shore.
- **The ship before it has a story** (`rendering/sea/FarShip.ts`). As the wave comes on, the ship stands further out towards it
  and its lights go out one by one, until only the lamp on its foremast burns. Off a last bay that answers, it has turned for
  home with every light lit for someone who faced the dream, and is gone for someone who fled (`ships` in `waveAnswer.ts`).
  All of it changes only while nobody sees the ship.
- **The last bay answers the walk** (`waveAnswer.ts`). For someone who faced what the dream put before them, the wave is slow
  and nearly silent, and full of sunlight. For someone who fled, it is black, a third taller and leans out over the beach.
  - **What counts** (`walkedAs`): each door that knocked, opened or left knocking, each time they were kind to the statue or ran
    from it, and running a lot lately. One side must lead by `least`. Someone in between has a last bay like any other.
  - **The bay's mood follows the answer** (`answeringMood`), so its music and weather agree with its wave.
  - **For someone who fled, it comes a step early** at the bay before the last, and is all the way in as they reach the last.
  - The answer is settled with the bay's mood, as they first come near, and kept in the save (`waveAnswer`).
  - Nothing says any of this. `?zone=sea&wave=1` with `?dreamer=facing` or `?dreamer=fleeing` shows each.
- **It has already been here** (`highWater.ts`). In the first rooms under a roof past the last shore, a line runs round the
  walls at one height, with sand in the corners of some and now and then a chair on its back where the water put it down.
  - **The answer sets the line.** For someone who faced the dream it is at the knee, dry, with moss and seedlings along it. For
    someone who fled it is near the ceiling, and still wet. For anyone else it is overhead, crusted with salt.
  - **Only someone who saw the wave finds it**, over `rooms` chunks of the walk from the first such room built
    (`save.highWaterFrom`). The room's record keeps it (`highWater`), so no room already built gains one.
  - The home, the open air and the deep places have none. A room with the line has no borders or stripes on its walls.
  - `?highWater=low`, `over` or `wet` with a `?zone=` shows each.
- **In the creepier dreams it comes in over the last shore** (`waveFall.ts`, played out by `world/WaveFalling.ts`).
  - **It hangs further off there than it might** (`hangs`), and its water stands still for whoever stares at it, whatever wonder
    the seed gave that bay. All the walk it came nearer only while nobody looked, so by now they know to look.
  - **Then it sets out before their eyes** (`grace`, or `patience` for someone who never looks), from far off and in one run.
    Nothing they do holds it. It never sets out in a fog, for nobody could have looked at it.
  - **It is one run, never a jerk** (`waveRun`): it gathers way, and all the way in its water climbs a little faster (`hastens`).
    Keep that slow: water that races up it makes it small.
  - **It fills more of the view all the way in** (`waveFills`), and its crest stays in sight with the sky over it until it is thrown.
    Taller than that, it is a curtain, and nobody can tell what it is.
  - **There is time to get away for someone who goes at once** (`comes`). Whoever is off the shore as it lands, or shut in a lock
    on the bed of the sea, hears it go over. The lamps fail, the ground shakes, and from then on there is only the sea (`save.waveOver`).
  - **They see what becomes of it if they look back** (`spentWaterAt`). It lands `short` of them, and the splash of that stands up
    before all of it (`splash`). Its white water runs up the beach after them, slower and slower, stops some metres off, stands,
    and draws back.
  - **It never halts as it breaks.** Its face runs on at the pace it came in at, while its crest is thrown ahead, falls ever faster
    and lands inland of them (`throws`, `crestThrown`). From there the sea comes back at them as the white water at its foot
    comes up behind, and the two meet where they are as it strikes (`whiteWaterAt`).
  - **Its crest comes down over them** (`begins`, `shut`) in little over five seconds (`breaks`), over the beach and the houses, until the last of the sky is shut out
    ahead of whoever runs from it. The lamps fail. What falls off it lands on them, more and more, until it is all there is
    (`pours`). All of it goes `quiet` for a breath, just before it strikes.
  - **The sea it drew out comes back before it** (`floods`), up the beach and round whoever runs, `deep` enough to have to wade.
  - **The ground goes under them** (`quake.ts`) from when it sets out (`quakes`): a tremble, long heaves, and blows at no beat
    anybody could learn, which throw the head aside and take some of their pace. None of it for someone who asked for less motion.
  - **Everything is drawn out to it first** (`shoreGives.ts`). The wind gets up and blows towards the wave, a boat moored by a jetty is
    drawn out with nobody near it, and the jetty goes board by board, from its far end in to the shore.
    - Its last bay holds until it is struck, the lamp lit and the chair on it, for someone may be sitting there.
    - Whoever stands on the rest of it has the boards go from under them. What they stood on and what stopped them goes with what was
      seen there (`holds` on a floor or a collider, `ChunkStreamer.giveWay`).
    - The wind drops some seconds before it strikes, and nothing moves then but the wave.
    - Nobody builds that again: a jetty by that beach is a few posts from then on (`isTornDown` in `ChunkInfo`).
  - **Then they are `under` it** with their eyes open, rolled over in black water full of what was in people's houses,
    some of which runs into them (`knocks`), the light less each time and their heart slowing until it stops
    (`heartbeatsUnder`). The water runs until its way is spent, hangs still, and draws back (`currentUnder`). Nothing they do helps.
  - **Whoever does not is taken, and comes round in the same dream** where the wave has left them (`washedUp.ts`, `App.washUp`). It
    never comes again there (`save.waveOver`). How they met it says where, and then how they have walked (`washedUpAt`):
    - someone who ran and all but got away is thrown `inland`, into a flooded room a few chunks past the shore;
    - someone who went down to the water to meet it is set down by the `bell`, a diving bell with its lamp lit, and is not hurt;
    - someone who sat and let it come opens their eyes on the open `slope`, half the climb behind them, not hurt either;
    - someone who stared at it until it struck is left at the `lip` of the abyss, looking over it;
    - someone the shore answered as having fled comes round in the `descent`, among the people of stone who go down into the dark;
    - someone who has slept in one bed of the dream after another is woken by a knock, in their own `bed` on the bottom of the sea;
    - someone who has gone down its dead ends comes round before a `door` with the light on behind it, which comes out off another shore;
    - of the rest, in some dreams (`washedUpConfig.lion`), someone who never came to the hall of the lion, and has none ahead of them, comes
      round under the `lion` itself, its hall gone from round it (`seaLion`, `awaitsLion`): the dream then lays no hall of it;
    - anyone else in what this `shore` has on its bed (`roomOff`): the nave off the graves, the hotel's corridor off the resort,
      and off a shore with nothing of the kind the sleeper's own bedroom, in whose bed they wake. **Whoever set off down the streets of
      the estate on the hill, or comes to the sea from them, comes round in one of those streets** (`drownedStreet`), whatever the shore.
  - **What held their eye longest in the dream lies by them there** (`returns` in the record of the room, `returning.ts`).
  - **The beach it came in over is a wreck from then on** (`save.struck`, `isStruck` in `ChunkInfo`), whoever it took and whoever it
    went over: `construction/props/shoreWreck.ts` lays what it had with it over each room of it once that is built.
  - **From the bed they climb**: up the slope, onto the beach and into the rooms the wave has been through (`drowned.ts`). Whatever takes
    them by the lip before they are ashore brings them back to where the wave left them (`save.washedUp`), never to the beach.
  - **The mood of the shore is in the climb** (`climbOf`). Off a creepy one lamps are lit up the slope, one after another, as if somebody
    had gone before them (`save.lampsHome`, laid as the lamps out of a cove are). Off a menacing one the wave is still draining away:
    it draws at them down the slope and lets go again (`undertowAt`), the water is dark with silt, and what lives past the lip is heard
    close behind all the way. **The undertow is always slower than they walk**, and has no hold on someone who crouches.
  - **The sea stands longer in the rooms past the shore for someone it took** (`drains`, `save.waveTook`), and nature has turned in
    them (`steeped` in a room's record), so having got away from it is worth something.
  - `WorldLayout.leftOnBed` lays the room in the nearest chunk of the bed nobody has built, so it changes no place already met.
  - `?zone=sea&mood=creepy&washed=` with `lip`, `descent` or a shore such as `graves` begins there. In a whole
    dream it begins from its last shore: `?dream=hotel,street,hotel,hotel,metro&washed=inland`.
  - Older saves may hold a dream that began again after the wave (`save.sunken`, `sunkenDream.ts`): the sea in all of it. No new one begins.
  - `?zone=sea&mood=menacing&wave=1&falls=0..1` holds it so far along its way in.
- **It has been through the rooms past that shore** (`drowned.ts`). Where the last bay is creepy or menacing, its wave a black one
  (`comesIn`), the sea stands in the rooms of the walk past that shore, all the way to the front door.
  - **It is draining away.** It stands at the waist by the shore and lower in each reach of the walk after it, down to the ankles
    (`seaStandsAt`), so the water itself says how far there is to go. The room's record keeps it (`drowned`, metres over the floor).
  - **Places it would make sense in** (`places`): cheap hotels and never good ones (`bestStars`), flats, schools, offices, car
    parks, the metro, sewers, ruins and crypts. No desert, no home, nowhere over the clouds. A room with a floor lower than its
    doors is spared, for it would fill to the ceiling; `construction/tests/drowned.test.ts` checks every other.
  - **It falls out of a doorway into a lower room** (`sillsOf` in `seaCurrents.ts`), over the lip and in a fan across the water or the
    floor beyond, as far as the door stands open, and is walked through (`rendering/sea/SeaSpills.ts`). The lower room never fills
    for it. So any two rooms may meet, whatever stands in each.
  - **It has picked things up** (`construction/props/flotsam.ts`): papers, planks, a door, a mattress, whatever the place had
    lying about, and mats of weed and froth. They bob and turn by themselves, and where the room drains go round: down with the
    current, and back up beside it in the slack (the `float` drive).
  - **Some rooms drain by the way on** (`seaCurrents.ts`), pulling at whoever wades there and at what floats. The pull is always
    slower than they wade, stops short of the door, and has no hold on someone who crouches. **It never holds anybody.**
  - **Whoever answers a knock lets some of it out** (`draining.ts`, played out by `world/SeaDraining.ts`). Opening a door heard
    knocking, on the way or at a dead end, sinks it by one reach of the walk (`byKnock`) in every room at once, over
    `seconds`, and it draws whoever wades near to that door meanwhile (`drawnBy`). Five doors empty the deepest rooms. A door
    left knocking lets nothing out, and doors on the way knock `sooner` there while any is left.
    - **The rooms stay as they were built.** Only the level moves (`save.drained`, `u_drained`), so the algae still shows
      where it stood. Its materials say so with `drains`, a room of it with `holdsSea`, and what floats comes to rest on the floor.
    - **No quiet water is ever seen to start.** A current gathers and slackens by `gathers` and no faster, spreads out from its door
      (`drawConfig` in `seaCurrents.ts`), and keeps to the rooms that door belongs to. It dies away at one door before it sets in at
      another, and takes hold of whoever wades into it little by little.
    - **What it leaves is wet** (`drying`): as high as it stood, the walls run with it, and a floor it has left keeps its puddles.
    - `?drowned=0.88&drained=0.36` has that much of it gone already.
  - **Now and then it comes back** (`floodingConfig` in `draining.ts`), one of the uneasy moments (`flood` in `unease.ts`). It runs in by the
    way behind them in waves, the lamps falter, and it rises in every room at once, stands, and goes out as it came.
    - **It never rises over the eyes of someone who crouches** (`over`), in the deepest room near, and does not come at all where it
      could hardly rise. Nothing of it is kept.
    - `?unease=flood&drowned=0.5` with a `?zone=` shows it.
  - **What grows there** is algae along the water, a dried strip where it stood before, and mould (`seaGrowth.ts`).
  - **One room in three or so has a scene of its own** (`scenes` in `flotsam.ts`): lanterns let go on the water, a bed afloat, every
    paper there was, or duckweed from wall to wall.
  - **The walk leans to wet places from there on** (`soakedOdds`): the families of places chosen past that shore are those the sea
    could stand in, or that are swamp and graves already, and hardly ever a desert.
  - Nobody can lie down on a bed under it. `?drowned=0.7` with a `?zone=` has it stand so high in every room that takes it.
- **A bay has one mood from end to end** (`bayMood` in `moods.ts`), so the wave, the music and the weather agree along a
  beach. It is settled as anyone first comes near and kept in the save (`bayMoods`). The dreamer's leaning may turn it, the
  last bays lean darker, and two bays running never have the same kind of wave.
  - **It is never seen to jump.** Fog hides it, and it may be nearer as the fog lifts.
  - The tide draws out before it, the further the nearer it is, and bares the bed to walk on (`rendering/sea/Tide.ts`).
  - Once it is near, the shore tells (`omen`): the light falls, and with most of its moods the birds stop and the wind gets
    up, or drops. It is heard some eight rooms inland.
- **Walking in.** Nobody swims, drowns or runs out of breath. Down to the lip the bed is walked like any ground,
  and there the water grows heavier with each step until the next does not come (`abyssPace` in
  `player/wading.ts`). **Never put a wall there.**
- **What lives past the lip** (`abyss.ts`, played out by `world/Abyss.ts`) is heard from far up the slope, and seen only by
  someone who stands at the lip. Its times and distances are in `abyssConfig`:
  - **Its voice is far off** all the way down (`heard`, `abyssDistance`), and close only at the lip.
  - **At the lip a cold light wells up far down now and then** (`glow`), and shapes too big to make out whole pass before it.
    **They are never seen nearer than that**, until it comes: whole and close by, it frightens nobody.
  - **Whoever lingers is come for** (`comes`). Something clicks close by, its voice stops and the lamps fail (`hushed`), and
    then it is there. Going back up the slope in time is enough, though it remembers for a while (`forgets`).
  - **Whoever pushes on is let go** (`insists`). They plunge into the dark with hardly a say in where, and it finds them on
    the way down (`falls`). Nothing brings them back up.
  - **It harms as the beasts that hunt do**: all goes dark, and they come round on the nearest beach
    (`WorldLayout.beachNear`), facing the sea, hurt for a minute or so. Nothing in the save changes but where they are. Where no
    beach is in reach, it leaves them be and the water holds them.
  - `?zone=sea&abyss` begins the walk just short of the lip.
- **A way along the bottom.** A lit door on the bed of the deep comes out on the bed off another shore, a dozen rooms off or
  more and as deep as they went in, for whoever has walked down that far (`WorldLayout.otherShore`). It goes one way, and the
  climb to the beach is before them.
- **The way in from the bottom.** Here and there an iron lock is run into the bed, its door open and a lamp over it, in the
  colour its place has on the map (`seaHatch`). It shuts and drains round whoever steps in, its lamps fail for a moment, and
  its other door opens on a stair down into a pump room off the walk (`lockRoom`), some 7 to 34 rooms along from the shore above. Shut that
  door on yourself and it takes you back down. How it works is in `seaLock.ts`, `world/SeaLock.ts` and `world/LockPassage.ts`.
  - The layout settles where a lock lets out as its chunk is saved, and keeps it (`save.locks`): beside a room under a roof
    that nobody has been near, on the outside of the band, on ahead and in another kind of place where it can. Little is
    settled ahead of someone on the shore, so most lead back, but for a cove's own.
  - **Its two ends are about as deep as each other**, and it lets out indoors (`isAsDeep`, `isRoofedRound`). Whoever drains the
    sea off themselves is still deep down, and climbs out from there. `lockConfig.fits` holds what it asks: first a room within
    two storeys of the bed, under the ground, with little but roofs round it; and where there is none, one within three storeys,
    never above the ground, with more roofs round it than not. No room next door is ever open to the sky.
  - **Every lock leads somewhere**: where neither kind of room is left, another stretch of the bed is laid instead.
  - **Deep places have locks of their own** (`deepPlaces`: hell, caves, catacombs, sewers, the metro), which let out onto the bed off the
    shore of somewhere else. They are settled 5 or 6 chunks ahead of what is being built (`settleDeepLocks`), before anything
    round them is decided. A whole walk has up to about five.
  - **Its other door is never seen from the sea.** The bed is heaped over the back of the lock (`bankOverLock`), so what lies
    behind that door can only be under the ground, and from it the way leads down: at the dry end the lock is let into rock
    about 4 m over the floor (`wayDown` in `archetypes/seaLocks.ts`). Keep both, or its two sides contradict each other.
  - **The metro has a room of its own under a lock** (`metroFloodRoom`), in place of the pump room off any other place (`lockZoneOf`).
  - **The metro's lifts are locks without the water** (`end: 'lift'` on a `LockPlace`), worked by the same `SeaLock` and `LockPassage`: one
    shuts by itself on whoever steps in, and opens at its other end. Only worlds that settled one have them.
  - **Its emergency stairs hold nobody** (`StairPlace`, `world/StairPassage.ts`). The door draws itself shut behind whoever climbs, the lamps
    fail for a moment past the middle landing, and they come from the foot to the head of it in mid-stride, 7 to 70 rooms along. The
    door they came by still opens to their hand. Where the dream frays (`escapeStairRounds`) they come round to the first landing
    again instead, once or twice.
  - `settleLifts` settles both ends of a stair 5 or 6 chunks ahead, from whichever the walk nears first, and the save keeps them
    (`save.lifts`, `by: 'stair'`; an entry without it is a lift). The hut takes the place of a room of the band nobody has been near,
    and the lobby stands outside it as a lock's room does.
  - Both ends are alike to the last bolt, since the crossing is made between them in the dark. **Change nothing inside one
    end alone** (`construction/props/lockProps.ts`).
- **The floor is the shore's, run on down** (`seaFloors.ts`). Each shore has a function of the world point that gives
  how far the bed rises or sinks there (`lift`) and its ground (`soil`). Below about 20 m the bed of the deep takes over
  from them all (`deepBed`): pale mud, spines of black rock down the slope, and gullies between. The shores':
  - bars and rip channels off a strand; drowned dunes with ledges of bared rock between them; a forest floor with the
    stream that ran through it; ridges of rubble and the furrows ice ploughed;
  - the streets of a city, with kerbs, cellars and heaps; the broken apron of a sea wall; a resort's terraces and
    pools; the scour under a pier; the mounds of a graveyard; flows of basalt, split and still hot;
  - flats of mud off a swamp, cut into forking creeks.
  - Shores blend where they meet, by the shore at each chunk's corner (`CoastGround.shores`). Every chunk works the
    floor out alike, so keep it a function of the point alone, and draw nothing.
  - Keep it so it can be walked: `tests/coast.test.ts` goes down every shore a stride at a time.
  - The ground is drawn in cells half a metre wide, so a shape or a soil narrower than a metre comes out as teeth.
- **Great shapes lie on that floor** in walks planned by edition 47 or later (`seaForms.ts`, `formed` in `CoastGround`), so that
  no two stretches of it are alike:
  - The bed is dealt out in plots 48 m wide. Each holds one form or none, by the odds of its shore (`formOdds`): a table of
    rock, a hole, a few stacks, waves of sand, rings and spokes drawn in the sand (`wheel`), a round of steps going down
    (`theatre`) or rows of low heaps (`mounds`). A new one is an entry in `shapes`, and its odds. The deep has odds of its own.
  - A canyon winds down the bed every 156 m or so, from the shallows to the deep, but not through what was laid level
    (`canyonShare`). Here and there a groove runs straight out beside it, as if something had been dragged (`inDrag`).
  - Each form breaks through in the rock of its shore (`rockUnder`), and takes away as much of the shore's own floor as `lost` says.
  - **Every hole and canyon has a way out on foot**: `tests/coast.test.ts` checks that nobody is held in any.
  - **Never change what lies on the bed of worlds already walked.** Another set of forms is another edition.
- **The water is its shore's too, as far down as the day comes** (`seaWaters.ts`), and gives way to the water of the deep between
  62 and 128 m out:
  - `murk` is how far it can be seen through, `swallows` what it takes of the light coming down, `tint` and `own` its colour, and
    `shafts` how plainly the sun stands in it. Off a wood it is brown with what is steeped in it, off a marsh olive, off the snow a
    clear hard blue, off the riviera green to the bottom.
  - `motes` are what hangs in it: leaves off the wood, needles of ice coming up off the snow, bubbles by the pier, sparks off black rock.
  - `jellies` is how many jellyfish a bloom has there (`bloomAt`). Most of the sea has none.
- **What the weather does up there is seen down here** (`seaSkyConfig`). Under cloud there are no beams and the light is flat, a storm
  darkens it and stirs up the silt of the shallows, rain rings the surface overhead, lightning lights all of the water at once, and
  the polar aurora goes green through it. By night the moon stands in it as the sun does by day.
- **A coast road** runs along the top of the beach by the streets and by the snow (`coastRoads.ts`), round every bend of
  the bay, and breaks off where the sea has had it. The land is cut and banked for it at a fixed distance back from
  the waterline, so every chunk lays the same road. `coastRoadConfig.surfaces` says which shores have one.
- **What is rooted in the bed** stands where the floor says (`archetypes/seaGround.ts`): stumps, headstones at the heads
  of their mounds, piles down the scour, the paint on the road, stones where it is stony.
- **What lies on the bed** is strewn by `archetypes/seaThings.ts`, by depth and by shore, and what the place ashore lost to the
  sea by `archetypes/seaRelics.ts`. Near things keep still. What moves is far off, and turns away (`rendering/sea/DeepShapes.ts`).

`?zone=sea` lays a plain coast to the south, with another shore every five chunks east. `?archetype=` with a room that has
its front on the sea lays a row of them along such a coast, their glass to the south.

## The hours

Open places with `hours` in their atmosphere share one slow clock (`hours.ts`), about 24 minutes round: a long day, a
gold evening, a red sun on the horizon, a dusk of red and pink, a violet twilight, a night of stars, and a rosy morning on
the other side of the sky.

- A walk begins by day, so its first evening comes within minutes. The sun sets over the sea where there is one.
- **The sun never stops on its way** (`sunHeights`): the light of an hour holds while the sun goes on through it, and
  it sinks out of sight under the horizon.
- **By night the moon stands in its place** (`moonWay`), low enough to be met by an eye looking ahead, and over the sea
  where there is one. The two change places while neither shines. A place whose own time is night, such as the night
  streets, shows the moon at all hours.
- The heat that shakes the air over the desert goes with the light, and by night it is still.
- An hour is a set of factors on a place's own light, so the woods in the snow have another evening than the desert. **What
  makes an evening is added to every place alike** (`glow`, `blush`, `rays`, `wisps`), so even a grey shore has a red one, and
  drawn as `rendering/AGENTS.md` § The evening sky says. A lid of cloud or a mist dulls it.
- `vivid` makes the colours of the whole picture richer for the hour. Without it the film turns red to peach.
- **`rays` are nothing while the sun and the moon change places**, since they fan out from wherever the light comes from.
- **A lamp may wait for the evening** (`dusk` in `types/lights.ts`): it comes on once the light has gone far enough, and out again in
  the morning (`shared/lightBehavior.ts`).
- Under a roof the hour stands as it was outside. A place whose light is its whole mood, such as hell or the neon
  rain, keeps no hours: leave `hours` out.
- **A place sunk deep between walls keeps them `overhead`**, as the canyon does: the light only ever falls straight in, down the
  beams its rooms are laid for (`sunInto` in `archetypes/canyon.ts`). By day it is the sun's. It fades as the sun sinks behind the
  walls, there is none at dusk, and by night the moon stands over the slot and its beams are blue (`overheadLight`).
- **A place may stay in its evening for ever** (`hours: 'gold'`), as the botanical gardens do, under a roof of glass or
  none. Its sun stands still, low on the side it sets (`heldGold`), whatever the hour is elsewhere. On the way in from a
  place at another hour the light veils over, and comes back from the west.
  Whoever leaves it walks out into that same evening: the clock goes on from `heldGoldSecond`.
- **Open country that can be seen from open country keeps the same clock**, or a field would go dark beside a hill still at noon. What
  keeps none is always dark, or has a building or a wood round it (§ Between places). The yard behind a club is always under the
  night of the streets (`openYards.ts`).
- **`sunShafts`** says how strongly a place's air catches that sun, in shafts cut by whatever stands in its way
  (`rendering/AGENTS.md`). The cutting is the room's work: window bars, slats, leaves and trunks.
- `?hour=` holds the clock.

## Levels and land

The world is not one floor. `elevation.ts` gives every chunk the world height of its floor:

- **A hall in a fair stands on the fair's land**, at the height of the ground where its precinct begins, so
  its chunks share one floor and the midway runs in through its openings.
- **Built places stand on whole storeys** (4.5 m). The world is split into wings a few chunks across, and
  each wing takes one level. It follows the lie of the land, closely in the city and loosely indoors, but
  the night streets keep one level for blocks at a time (`steady`, and a `follow` of their own), and the neon
  rain over wings 14 chunks across (`wing`), so its plazas are one floor. The corn and the back gardens lie
  on shelves of the hills about 7 chunks across, which follow the land (`wing` and `follow`), and the botanical
  gardens on shelves of 9. Some
  districts go deeper the further in you walk (`profiles`): the concrete halls sink up to eight storeys, the
  poolrooms and night pools five, the car park four, while offices and hotels climb. A slow swell rides under
  every built place (`drift`), so no one level is the ground floor, and a wing often sits a storey or two off
  its neighbours (`jitter`). The wings round the first room stay at 0. Caves sink deeper the further you go
  into them, so a cave district can go down many storeys.
- **Open land rolls** (`land`): a long tilt, broad hills and winding valleys, coming down to the sea where a walk has one
  (`landForm.ts`), one surface over the whole world, so neighbouring chunks of field or desert meet wherever they touch. Near a built place the ground
  bends to meet its doorways, over a longer slope the further it has to come. An archetype's pads (pools,
  ruins, swing sets) are levelled into the hill. Near a chunk's border the land cannot level all the way, so
  a bank of earth runs from the ground at the edge of a hole down to what fills it (`addHoleBanks` in
  `construction/shell.ts`).
- **The desert's dunes** (`desertland.ts`) stand on the land in the same way, as tall as houses and sinking to a level pan
  round each landmark. The workers that draw the ground are not told a world's edition, so nothing the ground is worked
  out from may go by it.
- **The swamps are one ground of their own** (`mire.ts`), worked out from the world point alone as the downs are.
  Water lies level and land does not, so the swamp goes down the land in broad flats, each holding its water behind a
  lip of mud, at most about a metre deep. Where it meets other land, each corner of a chunk says how much of the ground
  is swamp (`GroundInfo.mire`), and no water lies until nearly all of it is. The land is banked up to that water by degrees
  (`bankedUp`): **no ledge may stand in the ground**, for it stops whoever walks there. A closed edge between two of its rooms is a bank
  heaped out of the same mud (`groundBanks.ts`).
- **Grounds run into one another, and nowhere along a line.** Where the sand of the desert meets the leaf litter of a
  wood, the border between them wanders a few metres either side of the chunk's own, and the two chunks agree on it
  whether or not a wall stands there (`soilAt` in `construction/terrain.ts`). The looser of the two lies over the other
  and thins out across it, in tongues, crumbs and single grains (`construction/soilLayers.ts`). `soils.ts` says which
  grounds are loose, and which lies over which: a new ground takes its place in that list.
- **The ash of the works lies over clinker.** The wind bares it up the banks round the open yards, most on their lee, and in patches
  at their feet (`isBlownBare` in `groundBanks.ts`). Each patch costs every frame for the ash that thins out over it, so the
  middle of a yard and the crowded yards have none.
- **Loose ground creeps in over what is built.** Sand, soil or snow beside a street, a square or a car park runs a couple
  of metres in over it through every opening that is level with it (`creepingSoils`). One paving wears over another in the
  same way, tar over bricks and bricks over cobbles, in the order `pavings` has them. Then the ground grows what it grows
  (`groundCover.ts`):
  - grass in drifts a few metres across, laid out over the whole world so they run on across chunk
    borders (`driftAt`), and thick at the edge of a wood where the light gets in. In a drift, tussocks of
    tall tufts crowd together over a low sward of short ones (`sward` in each ground's growth), and between
    drifts the sward thins to a stubble;
  - cushions of moss under the trees;
  - dry tufts on the sand;
  - young trees and ferns where the wood's ground reaches out into the land beside it.

A zone with a `centredDoorWidth` (the school) opens its doors to its own kind at the middle of the edge, that wide, so
corridors meet corridors. A preview of one archetype (`?archetype=`) takes the finish its wing would, so every era of a
zone shows.

Where two levels meet, the edge between them is walled, unless one room reaches the other on foot. How rooms
climb and descend is in [`archetypes/AGENTS.md`](archetypes/AGENTS.md) § Rooms on more than one level.

## Doors

Doorways hang real doors (`doors.ts`). They hang almost always between different places, and inside a theme
as often as it is used to: every hotel room has one, a spa hall rarely does. Each zone has its own kind:

- panelled wood in the hotel, and gilded double doors in the palace, the golden spires, the flower hills
  and above the clouds;
- heavy oak under iron straps and studs in the cathedral;
- padded black leather in tufted pillows, with a round window ringed in chrome, in the clubs;
- bronze studded with bosses in the amber halls, and boarded teak in the concrete halls;
- veneered doors with a glass slit in the offices and the school;
- teak doors with a porthole in the baths, glass doors in the arcade, the furniture store, the gallery and the glasshouses,
  and pine and glass at the sauna;
- steel fire doors in the back-of-house, the car park, the alleys and the burning yards;
- panelled front doors in the flats and the empty houses;
- steel security doors with a barred hatch and a glowing keypad in the megablocks;
- blast doors with a seam of cold light in the megastructure and the works;
- ledged plank doors on strap hinges in the caves, the barren winter, the swamps and, seldom, the old town;
- iron gates in the streets, the sewers, the canyons, the desert, the fairs, the cemetery, the
  catacombs and hell, and paling gates in the fields, the downs, the corn, the back gardens and the forest.

Its doorways are cased, and its windows framed, in its own style (`openingLooks.ts`, see
`construction/elements/AGENTS.md` § Each place builds in its own idiom).

Openings wider than 1.5 m hang a pair of leaves.

**A door opens into the building, or else with the walk.** Where one side is outdoors it opens indoors, and the
home's doors open into the home. Between two rooms, or two stretches of open land, it opens ahead of a player on their
way to the exit, into the room further along. A dead end's opens into the dead end. The first of the two rooms built
settles it in the save (`WorldLayout.settleDoors`, `save.opensInto`). A door hung before that was kept hangs as it did.
The doors inside a floor plan open into their rooms, and a toilet stall's outwards, as real ones do.

It belongs to the room it opens into, and opens in one of three ways:

- **Swinging** into that room, as far as the room lets it.
- **Sliding** into a pocket in the wall beside the opening: one leaf, or a pair parting from the middle.
  Some places prefer these (`doorConfig.slideOdds`): glass doors in the spa and the arcade, back-of-house
  doors and an old palace's parlour doors. Wherever a room is too tight for a leaf to swing, the door slides
  instead, so narrow corridors and cramped cells keep their doors. A doorway stays empty only if neither
  fits.
- **Sinking** into the floor through a slot in the sill, only where the world frays
  (`doorConfig.sinkOdds`), and never over a basement or a pit that would show it.

Sliding and sinking leaves have flush pulls, and they roll or grind instead of creaking.

**A door is worked by its handle.** The knob turns, the lever dips, the ring lifts or the bar gives, and only
then does the latch let the leaf go. The handle's travel and the rattle are in `doorMotion` (`world/DoorSystem.ts`).

**Each kind of door moves in its own manner** (`doorManners.ts`):

- a bedroom door gives, swings easily and drifts to its stop, and is drawn shut by hand;
- a fire door gives slowly against its closer, which sweeps it shut, checks it and throws it home;
- a kitchen's porthole door is flung open, and flaps on its sprung hinges as it comes back;
- a plank door catches on its old hinges, a garden gate shakes, and bronze and oak must first be got moving;
- a blast door draws its bolts, and goes at the one pace its motor has.

A pace is a list of speeds along the way, and says nothing of how long it takes: that is `seconds`. A leaf springs back
into its room only, never through its frame. A door drawn as part of something else can have a manner unlike its style
(`Door.manner`): a `stall`, a `shutter`, a `lift`. A new `DoorStyle` needs its manner here and its voice in
`audio/doorSounds.ts`, or `tsc` fails.

**A door that will not open says so.** Tried, its handle is worked three times, its leaf knocks against the
latch and the gap there flashes open, it rattles, and from then on the prompt says it is locked. A door is `sealed` where nothing lies behind it: a
locked room of a floor plan, a gallery's painted doors, an alley's back doors. Keep these few, since a locked
door reads as a way on: the odds of a locked room are at most 0.12 (`locked` in each `PlanStyle`).

**Whatever looks like a door can be tried.** A door that is only part of a front (a house's or a shop's, a
rolled-down shutter, a motel room's, a lift's) is drawn inside `addPaintedDoor`
(`construction/elements/paintedDoors.ts`), which hangs what is drawn as a `sealed` leaf that shakes. A prop's own door
left open (a toilet stall's, a cabin's, a field gate, a frame standing alone) is drawn inside `addPropDoor`, which hangs
it as it was left (`Door.ofProp`), to be shut and opened like any other. On a prop that comes apart with age, either is only drawn.

Doors start shut, ajar
or open. A leaf that opens on you has you step back out of its way (`giveWay` in `player/PlayerController.ts`), or out along
it where a wall stands behind you. It stops for you instead where there is nowhere dry and level to step to, and always as it
shuts. You cannot walk through a shut one. Every door you move is kept in the save. The code behind each part:

- `construction/elements/doors.ts` builds the leaves as their own meshes, pivoting on their hinges or
  sliding along their own line.
- `shared/doorMath.ts` works out where a leaf stands at any point in its motion.
- `world/DoorSystem.ts` moves the leaves, aims at them and adds their colliders to the physics.
- `audio/doorSounds.ts` gives each kind its latch, hinges, rollers and thud.

## Dreams and oddities

Now and then the world forgets what a place is for. After a room is built and before its shell goes up,
`oddities.ts` may slip something strange into it, and always something, two where they fit, into the last
room of a dead end, but over the clouds, where there is no floor to spare for it:

- a stray object from another zone, or a familiar object at the wrong scale;
- a set of furniture hanging from the ceiling;
- doors that don't work:
  - a lit door frame standing on its own, glowing from the front and empty from behind;
  - a door too small to use;
  - a door in a solid wall that opens onto bricks, a painted sky or nothing;
- a stair that climbs to nothing, or a cable that hangs out of the dark;
- a mirror ball floating in a room, but never under the sky, which is kept empty;
- a painted sky in place of a ceiling or wall;
- rows of empty chairs facing a wall, or a curtain hung across the room;
- water out of place: a lamp afloat in a pool, or a pool where no pool should be;
- a chandelier in the open air;
- figures:
  - a sculpture, such as a figure, a veiled bust or a cast of someone mourning, sometimes sunk into the floor
    or turned away;
  - a colossus, such as a giant head, a hand rising from the ground or a toppled or buried figure, scaled to
    the room's headroom;
  - a tableau of figures frozen around a supper table, a family, a congregation, a sleeper, a vigil or an
    embrace;
- animals cast in stone, bronze or plaster:
  - a beast life size where no beast belongs, such as a horse in an office or a bull in a pool hall;
  - a procession nose to tail, a herd, or an audience of animals turned to a painting;
  - a small animal as big as a car, or a whole ark of them the size of mice;
  - a row in which one beast turns, statue by statue, into another, or back into raw rock;
  - a sphinx or a winged bull, a beast buried to its back in the floor, or one under a dust sheet;
  - water animals adrift in a pool, birds hung turning from the ceiling, animals stacked on one another's
    backs, someone kneeling by a dog lying down;
- empty plinths, a hall of statues, a statue facing a mirror, a sculptor's form with no subject;
- paintings on an easel or the walls, of faceless portraits, corridors, shores, windows and houses at night,
  some turned to face the wall, or a row of easels all turned to the same wall;
- something gone through a solid wall: a beast's forequarters, a giant face or a hand bursting out of it, or
  a great ball or a colossal head driven into it face first.

Whatever has gone through a floor or a wall did so by force, and the surface broke round it as it would
(`construction/elements/breach.ts`):

- Driven in from the room, as a sinking stray or a sunk statue is, the surface dishes into a crater. Slabs
  break in a ring, pressed down at the thing and standing proud at the lip, and cracks run on beyond.
- Bursting out, as a buried giant, a rising hand or a beast in the floor does, the slabs heave up round it.
  Raw concrete and bent rods of reinforcing show, and rubble is thrown wide.
- Hard floors and walls break into slabs that keep their tiles lined up. Turf tears into sods over dark
  earth, and sand only heaps and slides. What breaks off a wall lies at its foot.

The breakage is seeded by where it stands, so it never shifts a room's own stream.

The dream starts plausible and comes loose as it goes on (`strangenessAt`, tuned in `strangenessConfig`):

- The first rooms past the bedroom are ordinary: hardly an oddity, no room built to be strange, and the
  back-of-house between unrelated places.
- It grows stranger the further the walk goes, and the deeper it goes into each stretch of places
  (`progressAt` in `journey.ts`). A new stretch begins plausible again, though less so the later it comes.
- Over that, a slow noise lets whole wings stay ordinary or fray together, so it never rises evenly.

Rooms built to be strange (`surreal.ts`, `surrealDreams.ts`) come up only as it rises (`plausibleOdds`). A
room's mood lets in more or fewer oddities (§ Moods), and so does the way the dream was walked (`world/AGENTS.md` § The dreamer). Their odds are in `oddityConfig`. Oddities draw on their own
random stream, so they never disturb the rooms they visit. Each oddity has a `weight(context)`, which is 0
where it cannot happen, and a `place(context, random)` that returns false when it found no room. The last
room of a dead end goes through every oddity there is, again and again (`deadEndRounds`), until two fit.

**What is out of place still suits the place** (`belongings.ts`), from edition 63 on. Every zone has a `Character`, such as
`transit`, `home` or `bath`. Dreams begun under an earlier edition ask nothing of it (`keepsToPlace`).

- **Oddities** come as often as `oddityFit` lets them for the character: no chandelier hangs at a gate, and chairs face a
  wall where people sat and waited.
- **Strays** are what somebody could have left there (`strayFit`): a pram on a platform, never a font. They lean to the tones
  of the mood as well.
- **Art and statues** are of a sort (`PieceSort`), and `artFit` says which sorts a character takes. The museums' scans stand
  only where `takesAntiques`, so a terminal has people in stone but no lions.
- **How a statue holds itself** goes by the mood (`stances`).

A new zone goes in `characters`, and `tsc` asks for it. Look over the fits for a new oddity or stray, since one left out comes as
often anywhere.

Every room is also dressed after it is built (`dressing.ts`), on a random stream of its own. **One wing, one thing, and
in many wings nothing:**

- **How full a wing is** (`fullnessOf` in `fullness.ts`) is one draw for the whole wing. A `bare` one holds what its
  recipes build and nothing else, a `spare` one a thing here and there, a `livedIn` one more. Solitary, lonely and eerie
  wings are bare more often than not, curious and melancholy ones are full. `fullnessConfig.zones` makes a shop fuller
  than most and a plain barer.
- **What a wing is dressed with** (`wingTheme`) is one draw too: art, a statue in the water, toys afloat, a tableau,
  things on the walls, a rug, or furniture from one pool of `furnishings.ts`. Every room of the wing that is dressed has
  the same work of art, turned its own way, or the same piece of furniture. The dreamt themes come up more the stranger the
  wing is.
- **What is left on furniture tops** (`leftBehind.ts`) is the same few kinds all through a wing: two in a spare one, six in
  a lived-in one. The stranger the wing, the likelier the rarest are (`evenedOdds`).
- Oddities come seldomer in a bare wing, never two at once but in a lived-in one, and no animal stands in it. The end of a
  dead end keeps its two whatever its wing.

A room is furnished once: with one piece where it belongs, or a row of that same piece, never a mixture. A new zone adds
its themes to `dressings` in `dressing.ts`, and the odds of all of them together say how often its rooms are dressed.

Under the ceilings of the car park, the back-of-house, the concrete halls, the sewers, the offices and a few other
indoor zones hang ducts, round ducts, jet fans, cable trays, sprinkler lines, bundles of pipes, conduits and loose
wiring (`ceilingPlant.ts`, drawn by `construction/elements/ceilingPlant.ts`). Each zone has its own odds and kinds. A
wing draws its services once (`servicesOf`) and runs them side by side along one line, so that they go into a wall and come
out of it in the next room; a run keeps clear of the lamps. A new zone with a ceiling to hang things from adds its entry there.

What hangs on the edge walls comes from a set for each kind of place (`hangings` in `hangings.ts`), and goes
up in arrangements, not one piece at a time:

- one thing on its own, at its kind's height;
- something over a sideboard, a desk, a sofa or a bed standing against the wall;
- a mirror or a tapestry between a matched pair, such as two sconces;
- a loose cluster of small things round eye height: photographs, plates, certificates;
- a row of one kind, hung by their middles, tops or feet along one line;
- things that belong together, such as a phone beside its calendar or a hose reel under its alarm bell;
- a frame put down on the floor, leaning against the wall and never hung.

Nothing goes up where furniture or a wall would hide it. Each set's `askew` says how often a piece hangs
crooked, and a neglected place has more left leaning on the floor. The pieces themselves, over forty kinds,
most in several forms, are in `construction/elements/wallDecor.ts` and `wallHangings.ts`. The home furniture lives in `construction/props/homeProps.ts`
and `homeFurniture.ts`, and the small things left about in `smallThings.ts` and `curios.ts`.

### Worked walls

Over what hangs on them, walls are worked as their place would work them (`wallWorks.ts`, drawn by
`construction/elements/wallWorks.ts`):

- the baths run mosaic borders round their halls and lay murals of reefs, herons and divers;
- the hotel, the palace, the amber halls, the cathedral and the spires run carved friezes in plaster, gilt or
  stone, and the sauna in pine;
- offices, schools, concrete halls, car parks and the megastructure sweep painted stripes up their walls, and
  the back-of-house stripes them in the colours of its pipes;
- the infants' corridors have friezes of hands and paper dolls, and the fair under the roof one of a big top;
- alleys, streets, megablocks, sewers, car parks, clubs and the abandoned park are sprayed with names, tags and
  stencils that spell nothing, and pasted with posters;
- the cathedral, the catacombs and the palace keep old frescoes, flaking off their walls. The palace's great halls have whole ones,
  a painted sky to a ceiling and two scenes for the walls (`textures/palaceFrescoTexture.ts`);
- most indoor places now and then have a window of glass nobody sees clearly through, onto the light of another
  kind of room: a classroom behind the school's corridor, a club behind the night pools;
- caves and hell have pictures painted on the rock itself (`paintedByHand` in `archetypes/cave.ts`).

A room takes at most `wallWorkConfig.most` of its zone's works. They go up after the oddities, each on a stream
of its own, so nothing in the room moves for them. The forest, the meadow, the skyway, the cemetery, the canyons,
the desert and the fairs out of doors have no walls that would take them: rock, open air, or fronts with
dressing of their own.

### The way on

**An arrow always points the way on to the exit.** A player follows one, so nothing may draw an arrow that
does not. Where the way on is not known, or does not run along what the arrow is on, no arrow is drawn: a sign
shows a plain mark in its place.

- The layout finds the side each room of the journey is left by (`onwardFrom` in `world/WorldLayout.ts`): the
  first step of the shortest way through the rooms ahead to one further along the band that itself leads on, or
  to the exit, and never back against an arrow already kept. The
  room keeps it in its record (`onward`), so an arrow never turns once it is seen. Dead ends lead nowhere on,
  and have none, nor has a preview of one room.
- On a room's floors and signs, ask `wayAlong` (`construction/elements/wayOn.ts`). On its walls, ask `wayOn`
  of the wall's faces (`wallFace.ts`), which follows the way on foot round the partitions between.
- One room in fourteen or so points the way on with an arrow on its wall (`wallWorkConfig.arrow`), and nearly one in five
  of those with more than two ways out (`arrowAtFork`), in its
  place's manner: brass plates in the hotel, white paint in the car park.

### A light in the dark

**A room has light to see it by, and the light has a source.** Nothing fills a room but its lamps and windows
(`rendering/AGENTS.md`), so one whose lamps have nearly all failed, or that was given too few, would be gloom from wall to
wall. Once a room is finished, `liftTheGloom` (`wayLights.ts`) judges how much light somebody standing anywhere in it gets:

- **How much is enough** goes by the `darkness` of the zone (`gloomConfig.enough`): an office needs a good deal, and a club or
  a cave next to none. A pool, a sunbeam or any other shape of light nearby is always enough;
- **a room mostly in gloom first has the day let in** through glass of its own kind (`dayGlass.ts`), on a wall with nothing on it.
  Places below ground or shut away have none;
- **then the zone's own lamps go up** (`lampLooks.ts`), on a wall or hung from the roof, until no more than
  `gloomConfig.share.to` of the floor is in gloom. The corners that are left stay dark;
- glasshouses and the like, with the day all through them, the halls kept dark (`darkHalls.ts`) and the works in the
  gallery whose light is part of them (`context.keepItsLight`) are left alone.

**Nobody is ever left in the pitch dark.** Lamps fail at random, and in a wing whose power is failing nearly all of
them do. So once a dark room is finished, its shell up, `lightTheDark` (`wayLights.ts`) walks every floor in reach
and puts up a small light wherever none is in sight:

- **Which rooms**: those under a roof whose zone's `darkness` is `wayLightConfig.darkness` or more, and every
  burrow. The home is left alone.
- **What counts as a light**: a lamp that burns, a shape of light, or a glowing surface such as lava, with no wall
  and no floor between (`construction/elements/lightsInSight.ts`).
- **What goes up**: glow moss on the rock of the caves, and elsewhere the zone's own bulb, burning low, on the
  nearest wall or hung from the roof. Each goes where it shows from the most blind places, up to `most`.

A lamp a recipe hangs may therefore fail as often as suits the place. `tests/wayLights.test.ts` checks the darkest
zones and every burrow. The uneasy moment when the lamps die still darkens these lights too, for a few seconds.

Before it is dressed, a room where a raised platform belongs may raise a dais on its free floor (`raiseDais`
in `daises.ts`): a throne room, a chapel, a lecture theatre, a bar with a stage, a showroom, a lido. `daisConfig.rooms`
lists those rooms and their odds; no other room raises one. The dais is a rounded, lobed platform one or two
steps up, in the zone's floor indoors and paved in the open, sometimes with a piece of the zone's furniture
on top. It shrinks to fit, and stays out of doorways, stairwells and ways kept clear.
Statues, figures and colossi are in `construction/props/sculptureProps.ts`, `statueManners.ts` and `figures.ts`. Animals are in
`animals.ts`: eighteen species, from a horse to a snake, each in its own poses and sometimes dreamt strange,
drawn out thin, bored through, melting, many-legged, two-headed or headless. Props can be
tilted and scaled (`PropPlacement.pose`), and their colliders scale with them.

Where the world frays, ordinary things come apart too, the ways its statues do. Any prop drawn in its own
frame may be melted into a puddle of itself, twisted, sliced into sliding slabs, pixelated into drifting
blocks, swollen with growths, stretched too tall, bored through or doubled
(`construction/sculpt/propDecay.ts`). The odds rise with the strangeness of the wing, and more at the end of a
dead end (`ChunkContext.withFrame`), and the room's mood raises or lowers them. They are seeded by where the prop stands, so no room's own stream
shifts, and never reach home. Only a thing standing on its own comes apart: nothing walked on, no door,
nothing the size of a room. A room may ask for it outright with `PropPlacement.decay`, or keep a prop whole
with `decay: 'whole'`.

### Things to look at

A room marks what is worth looking at (`ChunkContext.addSight`). Seats turn to face those sights, and each may
carry a tone (`tones` in `types/dreamer.ts`): `nostalgic`, `tender`, `wondrous`, `sombre` or `dreadful`.

- **Paintings** take the tone of their subject (`paintingTones` in `artworks.ts`): a house at night is
  nostalgic, a pastoral tender, a battle dreadful.
- **Art** takes the tone of its maker (`toned` in `artworks.ts`): a plaster cast of a rocking horse is
  nostalgic, a veiled figure or one buried to its shoulders dreadful, a giant head wondrous.
- **Lesser sights** (`ChunkContext.addLesserSight`) are things worth a look that no seat turns to, so the
  rooms built around them stay as they were. These are small things, hangings, furnishings and oddities.
- **Hangings** take theirs from `hangingTones` in `hangings.ts`: an old photograph or calendar is nostalgic,
  a wall clock or wreath sombre, crossed blades dreadful. A child's drawing is tender and pencil marks of a
  child's heights nostalgic. A mirror under a cloth and days scratched off on a wall are dreadful.
- **Things left behind** take theirs from `thingTones` in `leftBehind.ts`: toys and keepsakes nostalgic,
  flowers and plush tender, a doll or a mask dreadful, a globe wondrous.
- **Furnishings** take theirs from `furnishingTones` in `furnishings.ts`: a piano or a rocking horse
  nostalgic, a cot tender, a dress form or a pram dreadful, the surreal pieces mostly wondrous.
- **Toys afloat** in a pool are nostalgic, and a **tableau** is sombre (`dressing.ts`).
- **Oddities** take theirs from `oddityTones` in `oddities.ts`. One that marks no sight of its own leaves a
  lesser sight on the floor it took, or at the middle of the room where it took none, as a sky indoors does.

### Each place's own statues

A statue says where you are (`statueLooks.ts`). Its zone's look gives the stone and metal it is made in, its poses,
its plinth, and its manner, the trade of whoever carved it (`StatueManner`):

- **Made another way**: hooded and fluted in the cathedral, winged in the graveyard, the spires and over the clouds
  and with a wing broken off in hell on earth, rigid and kingly in the amber halls, blown smooth in the desert and
  the abandoned park, bound in the catacombs and the alleys, dripping in the caves and sewers, gouged out of a log
  in the saunas and fields, barked and rooted in the forest, half freed from its block in the canyons, cut in planes
  in the concrete halls, stacked of blocks in the megastructure, run together out of the parts of other machines in the works and
  its yards, built of cubes in the arcade, jointed in the
  furniture store, the car park, the megablocks and the fair under the roof, and faceless in the Tiled Dream and
  the clubs.
- **Plain, in character**: divers by the night pools, porters in the hotel, clowns at the night fair, workers in the
  back-of-house, people in hats and coats on the streets, founders with a book in the school. `outfits` dresses
  them, and `scans` says which museum pieces suit the place.
- **The gallery and the homes** keep everything.

One room keeps to one manner, drawn from a stream of its own. A statue dreamt strange or coming apart keeps the
dream's style instead, and so do halls of turned statues. The people of a tableau are made as the statues are.
Moss or snow (`settled`) lies on a statue only under the open sky.

**A mannered statue stands about as tall as a plain figure in its pose**, so every fit holds, and costs about what a scan
does (`construction/tests/statueManners.test.ts`). Prefer materials the zone already draws: a new one is a draw call.

### Scanned sculptures

Some of the art is real sculpture. Most is scanned in museums: Mars and Mercury, Hermes fastening his sandal, a
sleeping Hermaphroditus, a skeletal *transi*, busts of Napoleon and double herms of philosophers. Beasts stand
among them: Jacquemart's rhinoceros, a Khmer lion, the Townley greyhounds, a polar bear over a seal, Glycon the
snake god, a siren and four kinds of sphinx. A few animals are modelled as sculpture instead.
`scans.ts` lists each, with where it is held, what it shows (`ScanKind`) and how tall it stands.

- **Where they stand.** `addStatue` stands a scan of a fitting kind in place of a plain carved figure about
  three times in five, as tall as the figure would be, out of those its place keeps (`scans` in `statueLooks.ts`). A seated pose may take a seated scan. In
  `artworks.ts`, most busts are scans, and seated figures, groups and sleepers lying on low blocks come up
  among the small pieces, and animals among the small and the large.
- **Animals in place of modelled ones.** A plain animal from `addAnimal` gives way to a scan of its species in
  its pose about seven times in ten (`carves` in `scans.ts`), where the scan fits the room it would have taken.
  One in the air or carrying another stays as modelled (`modelled`).
- **One idea to a place.** Under the sky, a room with something of its own to come upon (`context.addSight`) is given
  nothing besides: no art, furniture, animal, oddity or stray from next door (`context.isSpokenFor`).
  What stands in a room belongs to that room's idea, however strange the idea is. Oddities come less than half as
  often under the sky as indoors (`underSky`), since one is seen there from many rooms at once.
- **Lines of the world** (`worldLines.ts`): a brook, a path or a row of lamps that goes on for hundreds of metres lies where a
  slow noise is 0. Each chunk works out its own stretch, so the line needs nothing of the chunks beside it.
- **Animals at large.** `letBeastIn` (`dressing.ts`) stands an animal straight on the ground now and then in rooms of the
  forest, the meadow, the waste ground, the desert, the canyons, the caves, the cemetery and the abandoned park.
  Each zone has its odds in `beastOdds`. They are carved in moss, weathered stone and old bronze, and in white
  stone in the meadow. Where trees or rock stand close, a smaller one stands among them.
- **How the dream sees them** (`scanVisionOf` in `construction/sculpt/scanVisions.ts`). Where the wing is
  plausible a scan is nearly always whole; the further it frays, the more often it is dreamt, and the
  stranger the ways weigh. It may be:
  - decayed partway up, as the modelled statues are;
  - morphed partway into another scan of its kind;
  - blended with another, melted into one;
  - broken and glued to the top of another, turned and tipped, a crust of glue round the seam;
  - evolved, buds of its own head sprouting from its shoulders;
  - and an animal alone: `mirrored`, two foreparts grown together back to back; `stilted`, its legs drawn out up
    to four times as long; `echoed`, caught in several moments of one movement, melted into one; or `unhewn`,
    half of it still in the rough block.

  Whole scans may still come apart as any prop does (see above). A scan with parts too thin for its distance
  field, such as a crab's legs, is marked `slight` and stays whole.
- **Chimeras** (`construction/props/chimeras.ts`) are put together out of cut scans, as they were carved rather than from their
  fields. The casts marked `apart` for them stand nowhere else.
- **In open country they were never put there.** In the wild zones (`wildCountry` in `artworks.ts`) no piece stands on
  a plinth or a dais. Each is sunk a little into the ground and leans, as if it had stopped there long ago, and
  what comes up is a creature, a body half buried or a head in the earth, seldom an abstract form.
- **Cut beasts** (`props/cubistBeasts.ts`, `props/frozenBeasts.ts`). In the forest and the winter wolves are cut with a
  saw, all planes and teeth, and their eyes are dark: lit eyes mean a wolf that is alive. Which of three wolves they are goes by the mood (`wolfBreeds.ts`). They stand watching a
  way, in mid leap, or round a stag they brought down, with stone crows on it. On a slope each is cut anew, its paws on the
  ground under them and its body along it (`standingOn`), and weighs what it does on level ground.
- **A row of them changing.** The `metamorphosis` piece and oddity stand four or five statues nose to tail, each a
  step further on: one beast turning into another, or worn back into the rock it was cut from.
- **Kept apart.** A scan marked `apart` stands in one room alone and never among the art, as the palace's lion does.
- **Looking ahead.** Thorvaldsen carved his lion with its head turned aside. A scan marked `looksAhead` has it turned to the
  front as it is imported (`scripts/scans/lookingAhead.ts`), which is made to that lion's measure and fits no other.
- **Adding one.** Add its entry to `scans.ts` from a page on Three D Scans, Poly Haven or SMK Open, then run
  `node scripts/scans/import.ts --look <id>`. Set `upright` until its look stands it on its feet facing
  front, and run `node scripts/scans/import.ts <id>` to write its file. Give an animal its `legs`, if it
  stands clear on them. Where only someone signed in can download it, name its file as the `archive` and put it in
  `node_modules/.cache/liminal-scans/` by hand. Take only works long in the public domain, or models under CC0. Every scan is fetched before
  the first room is built, at 80 to 200 KB each, so take one only for something no other shows.

### Statues turned away

Now and then the player walks into a hall crowded with statues, and every one has its back to the way in.
More rarely, every one faces it. Nothing sounds, nothing moves and nothing says why (`turnedAway.ts`).

- **Where.** The sculpture hall and the stone hall (`turnedConfig.rooms`). One or two turned statues read as
  ordinary placement, so a turned room needs a crowd, and only these halls have the floor for one.
- **The crowd** (`turnedCrowd.ts`). Up to `crowd.most` more figures stand about the floor the room left free,
  on low plinths or on none. They are people only, scanned in museums (`turnedFigures`), mostly draped ones.
  A floor that takes fewer than `crowd.least` leaves the room unturned.
- **The hall's own statues** become figures of the same kind on the same plinths, and fall silent. Everything
  is cast in `turnedConfig.material`, dark against the pale walls.
- **What a turned room goes without.** It has no dressing, things left behind, beast, dais, growth or
  oddities, and the sculpture hall leaves out its centre artwork.
- **Which way.** Each figure turns to the middle of the opening walked in by: the one onto the room least far
  along the walk (`wayIn` in the room's record). Turned away, each stands up to `askew` off square. Turned
  towards, each is exact.
- **How often.** A new room of those is found turned away with odds `odds.away`, and towards with
  `odds.towards`, from a stream of its own. Each step of fleeing (`fleeingOf`) makes both `fleeing` likelier
  again, up to twice. The record keeps it (`turned`), so a room already planned never turns, and the curated
  world's rooms never do.
- **Seeing it.** `?turned=away` or `?turned=towards` turns every such room, as a preview that is never saved.
  Add `?archetype=stoneHall` to go straight to one.

## Winding stretches

The world is not all square halls. In stretches some four chunks across, the rooms that sweep a way through
solid mass are ten times likelier (`winds`, see `archetypes/AGENTS.md` § Ways that bend). There several come
in a row, so a corridor curves on through them, a street bends between its blocks or slants across, before
the halls square up again (`winding.ts`).

- **About a third of the world winds** where it is plausible (`windingConfig.share`). Where it frays, up to
  two thirds does (`fraying`), so the dream loses its right angles as it comes loose.
- **The mood leans it** (`winding` in `MoodTraits`). A dreamy or eerie wing winds about twice as often, a
  lonely or creepy one more often too, and a hopeful one keeps more of its right angles.

Where such a room meets an open edge, the way crosses it at a point and width the edge itself decides,
hashed from the seed and the edge (`mouthAcross` in `archetypes/recipes.ts`). Two of them side by side then meet
in one street, and a street beyond sees a frontage either side of the way.

## The street grid

The night streets are laid out as a city lays them (`streetGrid.ts`). Each world draws one grid of blocks:

- Streets run one way, with cars parked along both kerbs and the fronts of buildings either side.
- A cross street cuts through every three or four chunks (`periods`), and now and then a block two streets
  deep opens into a square (`squareShare`).
- Between two streets side by side stand the backs of their blocks: a wall, now and then a passage through
  (`blockOdds`), or from the sixteenth edition most often a building (`buildingAt` in `cityGrid.ts`). A street never
  climbs to the one behind its block, however the two lie (`backOntoBlock`).
- From the eighteenth edition the blocks with no building (`lotAt`) are empty lots. A lot is one thing from end to end,
  open to the cross street at each end and beside each street either the side of the next house or the pavement (`lotOdds`).

Each room says where on the grid it belongs (`streetPlace`), and the layout picks rooms that suit their
place. Where the world frays (`fraying`, by the strangeness that brings oddities), the grid gives way edge
by edge to the zone's own odds, and its rooms to those that belong nowhere on it: blocks adrift, fronts with
nothing behind, the bending street.

## Where nature turns

Where the world frays, nature turns too, as it does inside the Shimmer (`overgrowth.ts`). A room's
overgrowth, from 0 to 1, rises with how far its wing has frayed (`frayingOf` in `strangeness.ts`) and with
its mood's `strangeness`, and more at the end of a dead end. It is never at home. The further it has gone:

- **The more natural things turn.** Each tree, stump, fern, log, reed bed or potted plant drawn through
  `addNatural` may turn, seeded by where it stands. It may bloom with flowers of no one kind, mottle with
  rings of lichen, wring like a cloth, swell with tumours, stand twice in one place, turn to crystal from the
  ground up, or grow round a body half out of its trunk. Flowers and lichen come first, a body last
  (`turnsFrom`), and every turn reaches further where overgrowth is higher.
- **The mood leans the turns** (`turnsByMood`). A dreamy wing crystallises, blooms and doubles, a hopeful
  one only flowers, a creepy one swells and grows bodies, and a menacing one wrings and swells.
- **The growth gets into the building.** After the room is dressed, `overgrowRoom` grows up to `mostPieces`
  things into it, on a stream of its own:
  - roots up the walls, sinking into them and out again higher up;
  - mould spreading over a wall: black, blue-green, brown with damp, or dry rot;
  - a bough burst out of a wall above head height, breaking it, turning up with leaves and flowers;
  - roots heaving the floor up and breaking it;
  - a body sunk into a wall to the shoulders, grown over, the mould spreading out round it;
  - in the open, clumps of flowers of no one kind.

**It ripens.** Whatever has turned at one overgrowth is there at any greater one, and more comes on top of it:

- **A thing has one course** (`courseAt`), the same however far the room has got. It begins with flowers or lichen and may
  go on to turn stranger, keeping what came first. A menacing room knows neither, so its things go straight to the stranger.
  Growths swell where they stand, crystal creeps further, and wringing starts from lower down.
- **Each piece in the walls and floor comes at an overgrowth of its own** (`ripenRoom`), the last to come likely the strangest,
  and mould goes on spreading. A room holds up to `mostPieces` only where overgrowth is nearly full. Whether it will come to
  a body in a wall is settled first (`bodyInWallOdds`), and what that costs is saved for it.
- **What will turn is paid for from the start** (`ripening`), at the price of what it comes to (`costs`), so no tree turns back
  to make way for another. A new turn needs its price there, measured in the leafiest rooms.
- **Only rooms planned with it ripen.** A new room keeps `ripens` in its record. In rooms visited before, and the curated
  world's, each overgrowth is a throw of its own, and they are left as they were.

What grows out of a wall takes only as much of it as it `touches` (`takeWall`): a cornice or a border stops short of whatever
has taken the wall at its height, and runs on over the rest.

A turn draws the thing as it would be, from the room's own stream, and adds what it adds from a stream of its
own (`ChunkContext.withRandom`), so no room builds differently after it. `?overgrowth=0..1` turns nature that
far everywhere, to look at it.

A turned tree costs two or three times its own triangles, so a room has an `allowance` for what nature's
turning adds over what would stand there untouched (`ripening.allowance` where it ripens). Once it is spent, the rest stays as it was. A body comes
only while `bodyCost` of it is left, so a room holds one at most, and `budgetChecks.ts` allows the allowance on
top of a leafy room's average.

## Finishes

A zone may list `finishes`, other sets of floor, ceiling and wall materials, besides its own `materials`. Each
wing of the world (the same wings that take one level, `elevation.ts`) is done out in one of them, so the
offices are carpet in one building and something else in the next (`finishes.ts`). The choice is made when a
chunk is first committed and kept in its record (`finish`), so a visited room keeps its finish; older saves
read as the zone's own materials. Open land keeps its own ground under every finish.

A finish may also give its wing a light of its own (`grade` on `ZoneFinish`, see `rendering/AGENTS.md`), so the
colour of the shadows changes from building to building:

- The offices are yellow: mustard among the wallpaper, a sickly yellow-green over the lino, a paler cream among
  the fabric panels and honey along the panelling.
- The arcade and the club run into each other: games set up in an old warehouse, worn tile under raw brick,
  stained concrete or rusted sheet, the shadows going rust; and a club in an old arcade, its tile still round
  the foot of the walls.
- Mustard tile in the store sinks into old-kitchen mustard, yellow brick on the streets into sodium orange, and
  rusted alleys into a red like old blood.
- Autumn birch turns the forest's moss to amber, violet cliffs give the canyon a lavender shade, and the salt
  flats go a cold blue in the desert's ochre.
- The hotel's go by its stars (§ The stars of a hotel): burgundy silk, bottle-green tartan, blue silk sunk into midnight, fans
  on sea green, one storey red from carpet to ceiling, one in black, white and silver, ivory and gilt, emerald, the
  orange lozenges of 1974, two that the damp has got at, red flock coming away from its plaster, and a storey that burned. A finish added to it needs a place in `hotelStarConfig.finishes`.
- The palace's ebony sinks into plum under its gilt, and the megastructure's riveted works into rust under its cold steel.
- The hammam sinks into terracotta among the spa's sea-green, the saunas' salt brick into rose under their
  ember, and the tiled dream's butter and mint wings into butter and mint.

## The stars of a hotel

Every wing of the hotel has from one star to five (`hotelStars.ts`), and what it is done out in, how it is lit, what its
doors are and how it feels follow from them.

- **What lies round it decides them.** A slow swell raises and lowers the stars from wing to wing, mostly by one at a time,
  and the places round a wing pull at it by the moods they are found in (`pullOf`): down towards sewers, alleys, caves and
  car parks, up towards baths, galleries and sunlit country. So the walk into a dark place goes through a hotel gone to seed.
- **They lean the mood** (`hotelStarConfig.moods`): one star is creepy or eerie and never serene, five serene or hopeful and
  never creepy. Lamps, music, oddities and uneasy moments follow from the mood as anywhere.
- **They lean the rooms** (`hotelStarConfig.rooms`): no penthouse in a motel, no dormitory in a palace of a hotel.
- **What a hotel can afford** is in `archetypes/hotelStarKit.ts`: its lamps, runners, doors and armchairs, and what lies about.
  Its bathrooms (`bathLookOf`) go from mould, rust and broken glass, and in the worst wings a covered mirror, a drawn curtain or a bath full of black
  water under a failing bulb, through avocado on tan and plain white tile, to marble
  or emerald to over head height with gold taps and a lamp left on.
- **Something is wrong with nearly every wing of one star** (`hotelHorrors.ts`), one thing from end to end: doors nailed up with a red
  light under one of them, a ceiling down in black water, bare red bulbs, a ward's beds and wheelchairs, candles for lamps,
  sheets hung across the way with somebody among them, chairs in a row before a television, or shop dummies with their
  faces to the wall, crazed and filthy, a head or an arm lying by them (`construction/props/brokenDummies.ts`). It is drawn from the wing's own stream and changes the wing's lamps and doors
  (`hotelHorrorConfig.looks`). `archetypes/hotelHorrorKit.ts` stages it: down a corridor, on a landing, in the middle of a
  lobby, behind the desk, and in about two guest rooms of three. A new one needs a look, a corridor scene and its odds of each room scene, and `tsc`
  lists them. It frightens by what has been left there: nothing moves, nobody is hurt, and there is always a way past.
- `?stars=1` to `?stars=5` does every hotel out as one of so many, for a look: `?zone=hotel&stars=1`.

**Some wings are one thing from end to end** (`hotelRuns.ts`, from edition 34). In a run of corridors each one lies along the same
line as the last and meets it through a way at the middle of the wall. In a run of lobbies nothing stands between them.

**Every door has its number** (`roomNumbers.ts`, drawn by `construction/elements/roomNumbers.ts`): its floor and its place along
the corridor, odd down one side and even down the other, growing as one walks and by a hundred with each storey. A hotel in
order has a 12A for its thirteenth room. Where the world frays, soonest in the worst wings, a wing skips, counts down, has
one number for every door or has gone on counting (`numberMannerOf`). A number is worked out from where the door is, so it never changes.

## What has become of the church

Every wing of the cathedral is one of three kinds (`churchWings.ts`), all through: what it is done out in, its light, its
rooms, its mood and how its walls are worked.

- **Gothic**, as it was built: grey stone and coloured glass.
- **Ruined**: weathered stone, a cold day that stops short of the corners, and the wind in it. Its rooms are the fallen ones, and it is
  creepy, eerie or menacing and never serene. **It is overgrown, and something has moved in.** `churchRuin.ts` lets both into every room:
  ivy on the walls, clawings over anybody's head, and now and then a figure of black stone in a corner with a track leading to it.
  Creepers and roots hang through whatever gaps its roof has (`elements/hangingGrowth.ts`). Uneasy moments press harder there (`rooms` in
  `unease.ts`), and far off something heavy is heard moving (`distant.ruinedChurch` in `samples.ts`).
- **A basilica**: walls of gold mosaic, coloured marble, gilded coffers and painted vaults, round arches in place of pointed ones, the
  `colossal` order on its walls, amber glass, and sculptures cast in gold. It is serene, curious or dreamy, and never creepy.
  **It is spotless, too rich and too large, and nothing in it is horrible.**

- **What lies round a wing decides it**, as it does a hotel's stars (`wingStanding.ts`): it falls in towards the graves, the
  catacombs and hell, and grows rich towards a palace or the hills of heaven. So a walk goes from one to the other through the Gothic.
- **Its rooms** are in `churchConfig.rooms`. A room of a basilica never stands in a Gothic wing, nor a nave of pointed arches in a
  basilica. Where a room comes up anyway in a wing it has no place in, as when a dream asks for it by name, it brings the finish of
  its own kind (`churchFinishFor`). A new room of the cathedral that belongs to one kind is named there under all three.
- **A finish added to the cathedral** needs a place in `churchConfig.finishes`. The third is dealt no longer, and stays for the rooms
  already visited in it.
- **The golden spires are another place.** They are white and gold with a light from nowhere, and climb. A basilica is what people
  built: gold laid stone by stone on marble in every colour, daylight from its windows, all on one floor.

## The plan of each place

**No two built places are walked alike** (`circulation.ts`), in worlds planned by edition 40 or later. Seen from above, each has a
plan of its own, and the plan decides the edges between two of its rooms that lie level:

| Plan | Where | What it is |
| --- | --- | --- |
| `roundTheHeart` | baths | Rooms round one great room at the heart of the wing, open to it |
| `pilgrimage` | golden spires | One way that goes once about the heart, and comes into it only at the last room |
| `roundTheCore` | offices | A ring of open floor round a core with one door |
| `spine` | back-of-house, school | One long straight way in three, its rooms off either side by a door |
| `enfilade` | palace | Doors in line from room to room, and few ways to the next row |
| `vistas` | gallery | Every way wide and at the middle of its wall, so one sees through on all four sides |
| `midway` | fair | One broad way straight through, rides open to it, hoardings behind them |
| `rounds` | night fair | Rounds of booths about a middle, with one sure gap in each |
| `doglegs` | alleys | Always on round a corner, never straight ahead |
| `snicket` | old town | One way open to the sky and the next a low passage under a house, never across from one another |
| `meander` | furniture store, arcade, night pools, sauna, abandoned park | One path that winds past everything, with a few doors that cut through |
| `trunkAndBranches` | sewers | A trunk every four lines, and branches that run down to it and seldom join |
| `greatHalls` | concrete halls, clubs | Halls of four rooms or two, laid like bricks |
| `decks` | car park, works | Long floors open from end to end, a wall between one and the next |
| `range` | glasshouses | One middle path from house to house that never turns |
| `procession` | amber halls | Ways that narrow from room to room to a small door, and begin again |
| `nave` | cathedral | One hall from end to end, with chapels off it |
| `warren` | catacombs | Many small doors, none opposite another |
| `loops` | hotel | Corridors round one block of rooms after another, so that one comes back to the same door |
| `comb` | mainframe | One way across, and long aisles off it shut in side by side |
| `wheel` | indoor fair | Four spokes from the ride at the hub to a rim all the way round |
| `sieve` | tiled dream | Hardly a whole wall |

- **A plan never walls anybody in.** Walls across the way on are still halved, and pockets still opened. Keep a new plan's rooms
  joined, and unlike every other plan: `tests/circulation.test.ts` compares them all.
- **A stair keeps its freedom**: where two floors differ, the edge goes by the zone's own odds and places.
- **A wing that is all one thing goes before the plan**: a hotel's runs of corridors and lobbies (`hotelRuns.ts`), and the
  mainframe's long aisles (`longAisles.ts`).
- A plan runs on from wing to wing only with `runsOn`. The rest, such as the metro, the streets and the caves, have ways of their own.
  The megastructure stays without one too: its streets and flights of steps need the wide ways a plan of halls would close.

**Nor are their halls one shape** (`roomShapes.ts`, built by `construction/elements/roomShape.ts`). Every hall is laid on the same
square, and each place cuts it down in its own way: the baths to rounds and exedrae, the sewers to tanks, the amber halls to
setbacks, the palace to octagons, the catacombs to what the picks left.

- Only halls whose record is `shaped` are cut, so no room visited before is, nor any of the curated world's.
- A new indoor zone needs an entry, unless it is cut from rock or laid out by plans of its own.

## Quarters

A chunk's room is not drawn from its whole zone. Each wing keeps to one **quarter** of it (`quarters.ts`): the
allotments or the condemned estate, the painters' rooms or the sculptors', the staff rooms or the plant. What stands
side by side belongs together, and another part of the place begins round a corner.

- **A quarter is a list of rooms that make one place.** A wing draws one by how often its rooms would come up in the
  wing's mood. A room of another quarter comes up now and then (`beyond`), and one of no quarter comes up in any.
- **The great sights stand at a wing's heart** (`greatSights`): the one chunk its wing is laid round. The zone's sights
  are dealt out over its wings in turn, some wings having none, so no wing has the same one as the wing beside it, and
  they are rare anywhere else. A new room built round one thing seen from afar goes in that list, and any other new
  room in the quarter it belongs to.
- **An open yard of the works is one room all through** (`ashField`, by `liesOpen` in `openYards.ts`), and no other yard
  has any of it.
- **A room gives way to another beside its like.** Where the room drawn already stands next door, it is drawn again with
  its odds cut to `repeats.leaves` (`variedOdds`), among the rooms that climb and descend as it does. A wing that is one
  room over and over by design keeps to it: there no other room is `atHome`.
- **A cabin in the snow stands alone** (`lone`, `crowdsCabin`). The next cabin is at least three chunks off, and no watchtower,
  burnt house, mine, logging camp or crowd of snow people stands beside one: whichever comes second is drawn again. A great
  sight never gives way, so a cabin gives way to it where the sight came first. The cabin's own `weight` is high to make up for
  those that give way.
- **The estate on the hill has a plan instead** (`hillEstate.ts`). Over half of the ground of the back gardens is an estate, in
  cells of its own rather than in wings. A room there is a street, a side street, a crossing, the avenue, a plot or a green by
  where it lies (`estatePlaceAt`), one plan to a world. Where only the next stretch of a street lies higher, the street climbs
  to it (`climbsAsStreet`). No car ever strays onto it.
  - **From edition 37 on nobody gets into a garden** (`shutGardens`). The edges round a plot are shut to the walk (`estateEdge`)
    and open to the eye (`ChunkEdge.isFenced`): its builders raise no wall there but the garden's own. A way out of the estate
    leaves by the road. A dead end holds no street and no house (`oddsOffStreet`). Older worlds keep their open gates, or the
    way to their exit might be cut.
  - **From the same edition its streets are long** (`layouts.long`): a side street comes only every 96 m, each estate lies on one
    level (`estateHeart`), and it keeps all its ground, with no pocket and no row of empty houses in it (`keepsItsGround`). A
    street may end, but no wall is laid across one halfway.
  - **From edition 49 on no street just ends** (`joinedStreets`, `streetNetwork.ts`). The streets are ruled over the whole band and
    joined up there: wherever the land runs out under one, it turns along the edge into the next street, or stops at the corner
    before. `streetArmsAt` says which sides a street goes on by, and the builders read it as `ChunkInfo.streetArms`: a crossing
    may be a corner or a T, with a garden wall along each side no street leaves by.
    - Where one runs on into another place it always leads there. Nothing at all stands across the end of it towards open country,
      and a building there shows its own front (`frontOf` in `fronts.ts`), never the backs of a row of houses. A garden wall shared with a building has a door in it now and
      then (`doors`), and a gate in line with that.
    - Whole blocks are parks (`parks`), and the grid is shifted (`shift`) so that the home stands on a plot between two streets.
  - **From edition 50 on some of its plots are buildings anyone may walk into** (`villaBuildings.ts`). Half of the blocks between two
    side streets hold one, a plot to three long: a garage, a bar or a furniture shop on the street, or a club, service corridors or
    pools a storey under it, down a stair.
    - Each is a room or a few of another zone, laid over the plan last of all (`proceduralZone`). Everything else still takes the plot for a
      plot, so its neighbours' gardens stay shut.
    - **It is a way on, never a dead end**: in off one street at one end, and out at the other end onto the next street, or into
      whatever lies past the estate. `villaDoorOn` says which edges have its doors.
    - No room of one stands out over its roof (`underVillaRoof`). A room that raises its ceiling needs its height in `standingHeights.ts`.
    - None stands within three chunks of the front door of home, and the ones on the way out come again on the way back.
  - **From edition 51 on the streets of home have one long railway** (`homeRailway.ts`), a row of houses wide, from one end of them to the
    other, with a level crossing wherever a side street comes to it. Anywhere else railways come one row in twelve, as before.
    - **It leads on.** Where the walk has ground past the end of it, in about three worlds in four, it goes into the ground by a mouth
      anyone may walk into (`railwayEdge`), and is a line of the metro there: two tunnels, a station, and up to three more, with the
      rooms behind its doors down one side.
    - Those rooms are laid over the plan last of all (`proceduralZone`), level with the street, and are a floor of the metro of their
      own (`floorOf` in `metroLines.ts`), so the metro's rooms need know nothing of it but where the line lies straight.
    - The city lies where it comes out (`byRail` in `journeyConfig.ways`).
    - Where there is no ground for a tunnel its end is a mouth with a chained gate, as the ends of any other railway are.
  - **It has a summer of its own** (`inSummer`), mostly blue, that keeps the hours and turns sooner than elsewhere, often to a
    storm seen from far off (`weather`).
- **The desert has no quarters.** It is bare dunes with one landmark at a time, dealt out over cells of its own
  (`desertRoomAt` in `desertland.ts`).
- **The border between two wings shows** (`borders`). The graveyard's hedges, the garden walls and the works' fences run
  along it with gates in them, and never stand alone within a wing. Indoors a door leads from one quarter to the next,
  except in the megastructure, which only goes on.
- **Dead ends draw from the whole zone**, rarest first, so what waits at the end of one is a surprise.

## Rooms a world holds once

Some rooms are too much to meet twice. `onceOnlyRooms` in `onceOnly.ts` lists them: the palace's hall of the lion and the
wolf's tunnel at the end of the swamp (`world/AGENTS.md` § The wolf in the tunnel). The rules never deal them (`weight` 0), and a custom dream cannot ask for one.

- **Every walk with its place in it has one.** As the walk first nears that place, before its first room is saved,
  `settleOnceOnly` in `world/WorldLayout.ts` lays it on the way on, a room in from the first where it can. Where nothing on
  the way will do, it goes to the nearest room on foot that will. The save keeps where (`once`).
- **The lion's hall takes several rooms** (`hallOnTheWay`), all saved at once with nothing between them. The door on the way in
  stands as near the middle of its wall as it can, so the lion is as good as straight ahead (`wideHallConfig`).
  - **Nine in a square** where they will go (`greatHall`). Nine rooms of a palace hardly ever share a floor, so the hall is laid on
    one that many of them and their neighbours share. Before it is kept, the world is asked, with the hall in it, whether the
    way on still comes into it on the level and every room round about is still come to on foot. Each such try holds up a frame,
    so there are only a few (`tries`).
  - Else **four in a square or two in a row** that share a floor as they are (`levelHall`), and one room only where not even two will do.
- **It goes only where it fits** (`mayHoldOnceOnly`): a room nobody has been near, with no stair to climb, and for the lion
  no side thrown open already. Where a place has none yet, it is looked for again as each new room is built.
- **In some dreams the lion lies under the sea instead** (`seaLion`), for someone the great wave takes who never came to its hall:
  `once` then holds that chunk of the bed, and no hall is laid any more (§ The sea, `washedUp.ts`).
- **The curated world pins its own.** Previews have none, but for `?archetype=`.

**A room full of steam** (`steamRooms.ts`) has a thicker, warmer haze than the halls beside it, which the lamps light, with
banks drifting through it, drops falling from its roof and no dust. A new steam room is an entry in `steamRooms`. What is hot
in it steams of itself: see **Mist** in `rendering/weather/AGENTS.md`.

**A hall kept in the dark** (`darkHalls.ts`) has an air of its own, in which hardly anything shows but what a lamp falls on.
It meets the rooms beside it by doors alone, or their light would fill it, and nothing is hung on its walls. No small lights
go up in it either (`wayLights.ts`): what stands in the middle is lit from above, and a glow no brighter than a night light
finds each door.

## Moods

Every place has a mood (`moods.ts`, words in `types/moods.ts`): `serene`, `dreamy`, `curious`, `hopeful`,
`solitary`, `lonely`, `melancholy`, `eerie`, `creepy` or `menacing`. A whole wing shares one, so a stretch
of offices is lonely and the next eerie, and so does a whole bay of the sea (§ The sea). The mood and the place shape each other:

- **Place to mood.** Each zone has its odds of each mood (`moodConfig.zones`): the sewers lean creepy, the
  fields hopeful. Where the world frays, wings lean dreamy and eerie (`fraying`), and the last room of a dead
  end leans darker (`deadEnd`). Some rooms bring their own mood whatever the wing's (`rooms`): crawls and
  secret passages are creepy, rooms gone wrong eerie, and the night fair's ghost trains and fun houses
  creepy. A zone of one mood keeps it wherever it lies, as hell on earth stays menacing.
- **A mood can change the place.** A wing of the ways above the clouds whose mood is menacing is laid as hell
  on earth (`fallen` in `world/zoneMap.ts`, `archetypes/AGENTS.md`). The sky off the band takes after the band's room
  beside it, so no storm that nobody can walk to stands as a dark stripe in a fair sky.
- **Mood to place.** A wing's mood makes the rooms that suit it (`suits`) `favour` times likelier. Its
  `traits` dim or brighten the lamps and lean them warm or cold, let in more oddities and decay or fewer,
  bend more or fewer of its ways (§ Winding stretches), say which music suits the place and how readily it comes (`audio/AGENTS.md` § Music), and how hard the
  place presses towards an uneasy moment. Its row in `sampleConfig.moods` says which recorded sounds
  are heard there (`audio/AGENTS.md` § Recorded sounds).
- **The mood takes hold of the place** (`moodHold.ts`). A room's `hold`, from 0 to 1, is how far its mood takes it from the
  ordinary (`reach`: none for a hopeful one, all the way for an eerie one), less where the world is plausible and more where
  it frays and at the end of a dead end. It is settled for a whole wing and kept in the record, so rooms built before it, and
  the curated world, have none and stay as they are. Hell has none: it is the end of the way there already (`past`).
  `?hold=0..1` holds every room so firmly, to look at it with a `?mood=`.
  - **The air** (`moodAir.ts`, `rendering/AGENTS.md` § Light and air): its haze, its fill, its sun, its shadows' colour, its
    wind, what drifts in it and the colour its lamps lean to. A dreamy place goes milky and rose-violet, an eerie one a still
    green like old glass, a creepy one dark and yellow, a menacing one red in its shadows with the wind getting up. They are
    factors on the zone's own look, so a new zone needs nothing.
  - **The weather**, which the mood leans up to twice as hard.
  - **The building** (`moodBends.ts`). Ceilings rise, half as high again in a dreamy room (`ceilings`), and so do the fronts
    round open ground (`fronts`, through `standingHeight`). They never sink, or a doorway would not fit, and openings go by the zone's own
    height, as both rooms beside one know that. A room whose recipe raises its ceiling keeps the height it chose.
  - **What stands in it.** A prop drawn through `withFrame` may have left its place (`postures`): adrift off the floor in a dreamy
    room, part of the way into it in an eerie one, down at one corner in a menacing one. It is the same prop moved, so it costs
    a frame nothing. `decay: 'whole'` keeps one where it is. Things on nails hang more askew (`crooked`).
  - **What is strange in it.** Oddities and the small things left about lean to the tones that suit the mood (`tones`): wonder in a
    dreamy place, dread in a creepy one. The places kept empty (`keptEmpty`) let one in once the hold is firm (`fillsFrom`).
  - **A mark** (`moodMarks.ts`), in the places with little of their own to bend, such as caves, canyons, tunnels and open land: stones going up in a
    winding line with nothing under them, though never under the sky, rain that stopped before the floor, black thorns all leaning one way, bare
    footprints that go on up the wall, or one chair. A whole wing has the same one. A new zone of that kind goes in `sparse`.
- **Places that people kept up go by the mood too** (`wear.ts`). `wearOf` is how far gone a room is, from 0 to 1, and `wearStateOf` names it:
  `kept`, `tired`, `left` or `wrecked`. The metro, its trains, the airport, its plane and the shopping mall ask for it. Draw what it does to a room from a
  stream of its own, so that nothing else in the room moves with the mood.
- **What was let go shows** (`neglect.ts`), in most of the places people kept up, from edition 63 on. `signsOf` is what each loses first: an
  office its ceiling tile by tile, a hotel its wallpaper by the strip, a car park its lamps. `shown` is how many of them a room has by its
  `WearState`, and a `kept` one has none. They lie where nobody is stopped by them (`construction/props/ruin.ts`).
- **Trees die back with the mood.** A hopeful wood is in leaf, and a menacing one mostly bare grey trunks.
  `blight` is the share of trees that stand bare, wherever trees grow (`standsBare`, seeded by where each
  tree stands), and it adds dead trunks to a wood's kinds.

The mood is chosen when a chunk is first committed and kept in its record (`mood`), so a visited room keeps
it. Chunks placed by hand, or saved before there were moods, have none: their lamps and oddities are as
their zone's, and the music and unease read them as the zone's commonest mood (`moodOf`). `?mood=<mood>`
gives every new chunk that mood, to look at it. The dream colours a place's traits towards a mood of its own
(`tint`, `world/AGENTS.md` § The dreamer).

## One film

Every place has a light and a colour of its own, but all of them are shot on the same film. `tests/zoneLooks.test.ts` holds the
grade of each zone, finish and room to one range, so that none looks like a picture out of another game:

- saturation from 0.6, as in the megastructure and the swamp, to 1.16, as on the estate in its summer;
- contrast from 1 to 1.22, and a vignette of at least 0.15;
- a colour in the shadows (`shade`), always.

**What makes a place unlike the next is its light, its haze and what it is built of**, never a stronger grade. Ground that fills the
view, such as turf or snow, keeps to colours found in the land beside it.

## Weather

The open air has weather, and it changes as you walk (`weather.ts`, words in `types/weather.ts`): `clear`,
`overcast`, `mist`, `fog`, `gale`, `drizzle`, `rain`, `dustStorm`, `distantStorm`,
`thunderhead`, `storm`, `snowfall`, `blizzard` or `northernLights`.

- **What a place can have.** Each open-air zone has its odds of each weather (`weatherConfig.zones`). The
  fields see everything, the desert is mostly clear with gales and dust storms (only there), and it always
  rains on the megablocks. Some rooms lean it (`rooms`): fog over the bog, storms at the pylon line. The mood
  leans it too (`weather` in `MoodTraits`): fog where it is eerie, storms where it is menacing. The stranger the
  place, the more its rarest weathers come (`evenedOdds` in `fullness.ts`).
- **Fog and mist.** Fog can come over every open-air place outside heaven but the megablocks, where it always
  rains: often in the forest and the graveyard, now and then at the fairs and in the canyon, rarely in the desert.
  Heaven has only `mist`, thin and high, with nothing low over the ground.
  - **It comes in walls** (`walls`), a hundred metres and more across with clear air between, which drift slowly over the
    player. What stood in plain sight a minute ago is gone, and something else comes out where nothing was.
  - **No two spells are as thick** (`thickness`): one is a haze over the grass, the next hides the end of the path.
  - Between two walls a place keeps most of the haze it has of its own, so the swamps never clear.
- **The megastructure has weather indoors** (`endlessWeather` in `endlessRooms.ts`): fog, rain and storms under its lid. It comes in only to the
  rooms that look out (`Atmosphere.openAir`, by `zoneUnderSky`), which keep the hours too, `overhead`, as the lamps in the lid do. It
  turns quickly there, and in the halls between goes on unseen, heard through the walls.
- **The swamps have only fog.** Any other weather lights their haze and lets their sky go dark over it.
- **Thunderheads.** In the `thunderhead` weather storm clouds kilometres high stand over the horizon in a clear sky,
  lightning going about inside them and down through them to the ground (`thunderheads`). They grow and come slowly
  nearer. Their storm is always far off, and it can turn into one overhead. In a `distantStorm` they are smaller
  and further away.
  - They need the horizon, so they come over open country: the desert, the downs, the fields, the corn, the sea. The
    forest has none.
  - Never close the sky under them (`clouds`), or nobody sees them.
- **Fronts** (`fronts`). A dust storm and a blizzard come at the player as a wall that stands low on the horizon upwind, then
  climbs the sky over a minute or so, the old weather still clear before it. The wind and the first dust run ahead. Only as
  it gets here does the haze close in. A `storm` comes the same way behind a shelf of black cloud, which slides out over the
  land and passes overhead before the first of the rain (`frontKinds`).
  Under it everything hushes (`fronts.hush`): the wind drops, the trees and the grass stand still and the birds stop. Only
  the storm's lightning goes before it (`fronts.lightning`), far off in the shelf, its thunder late. Then the first gust
  strikes, harder than the storm behind it.
- **Squalls.** Rain, snow and blown sand come in sheets, in full in each wall of haze and easing between two, so the player
  sees a grey wall cross the land and then it pours.
- **Snow.** Only the barren winter has `snowfall`, `blizzard` and `northernLights`. A blizzard leaves a few white
  metres to see by, and thins in its lulls. The aurora comes on hard clear nights.
- **How it turns.** One weather holds over the player for a spell of a few minutes (`spellSeconds`), then
  stays, or turns over `turnSeconds` into one it can become (`turns`). So a storm comes on through a distant
  one or out of the rain. The mood sets the pace (`weatherPace`): menacing places turn quickly, serene ones
  slowly. Walk into a place that cannot have the weather, out of the desert in a dust storm, and it gives way
  after `outOfPlaceSeconds`. Each spell turns the wind's heading a little (`veer`).
- **The sky is settled before the player steps out under it.** Under a roof, the first open place in reach decides the
  weather (`WeatherSpells.foresee`), so nothing turns in the doorway.
- **The sea takes whatever weather comes to it** (`weatherConfig.follows`), even one it would never have itself, holds it a
  while, and only then turns by its own odds.
- **A glasshouse has the weather of the gardens outside it** (`weatherConfig.underGlass`).
- **Under a roof** the weather of the last open place goes on, unseen, but heard in the rain and the thunder.

`world/WeatherSpells.ts` runs it. It is a passing thing: nothing of it is saved, though it draws on the seed,
so one walk brings the same weather. What each weather does to the air (`WeatherTraits`) is drawn as
`rendering/weather/AGENTS.md` says. `?weather=<weather>` holds one weather always, to look at it.

## The bedroom

Every game starts in the player's bedroom (`archetypes/bedroom.ts`, zone `bedroom` in `zones/home.ts`), held
at the origin by `worldConfig.bedroomConfig`. It is the same room in every world. The archetype is
`sameInEveryWorld`, so its random stream leaves out the seed. The layout gives it fixed edges: walls on three
sides and one shut panelled door (`planDoor`) on the fourth. The room fills the chunk's north-west corner,
and the rest of the chunk lies sealed behind its walls. No oddity or dressing ever reaches it. It is hushed:
no hum, no wind and nothing stirring in the distance, only your own steps, until the door at the end of the hallway opens on the
world's sounds. Its window looks out on a moonlit night (`paintedNight`), and on the day in the real bedroom.

A new game opens with the eyes shut. Once you enter, `player/sleep.ts` moves the eye from the pillow. The
eyes open and blink (`ui/Eyes.ts`), you sit up, swing round onto the edge of the bed and stand facing the
door, and the controls are yours. A world first played before there was a bedroom keeps the hall it started
in.

## The house before the dream

What wakes you is a knock at the front door, and beyond the bedroom door lies the rest of your house. From journey
edition 15 on, and in the curated world, you cross it to answer (`archetypes/house.ts`, built in the `bedroom` zone):

- **It is ordinary, and the same house you come home to** (§ The exit and the house), so what the dream leaves in it
  shows against what you saw before you went. Nothing strange or frightening ever happens in it.
- **Where a hallway leads out of it, it is night**: dark but for two lights left on, one in the hall and a lamp in the living room,
  under a moonlit sky.
- **Where it stands on a street, it is day** (§ The streets of home), from edition 49 on. Its windows are holes in its walls with
  a pane in them (`homeWindows.ts`, `construction/elements/homeWindow.ts`): the street is seen from the rooms and the rooms from
  the street, whose front of the house `homeFacade.ts` draws. The bedroom's curtains are drawn, so the empty street is first seen
  from the living room.
  - Its rooms are of `variant` 1 whatever the hour, for the windows to be in the same places, and on the day of the finish
    `daylight`, which brings that light. Once the dream is over nothing stands outside, so they look out on painted skies, at
    night and in the morning.
- **The front door knocks until you open it** (`home` in `knockConfig`), so the way on can be heard. The dream
  remembers nothing of that answer.
- **It is some twelve metres from the bed to the front door** (`bedroomConfig.frontDoor`). Keep it short: every new
  world begins here.

The front door opens on the hall of the house again. A world of an earlier edition keeps the hallway straight out of
its bedroom door (`hallways` in `journeyEditions` says which door each edition sets off from).

## The streets of home

Every Drift begins on the streets the player knows, on a calm clear day, with nobody about (`homeStreetsAt` in `journey.ts`).
They are the estate on the hill (`hillEstate.ts`), and all planned at the level of the front door. From edition 49 on that opens on a patio of
a few metres (`archetypes/homePatio.ts`), and the gate of the patio on the middle of a street. Before, a hallway led to them.

- **On the way out nothing is wrong with them** but that they are empty. No oddity, uneasy moment, statue or blind way is met
  there, their strangeness is 0 and their mood `serene`, and nothing the dreamer does turns them. The sky stays clear
  (`isStill` in `weather.ts`) and the hour stands still in the middle of the afternoon (`homeSecond` in `hours.ts`, `DayClock.stands`) for as long as anyone
  stays: the light still white, and the sun far enough down that every tree, pole and wall lays its shade across the road.
- **From edition 52 on they lie on a big gentle hill** (`homeHill.ts`). The house stands near the top, 7.5 m over its foot,
  and the long streets go down at about one in fifteen, the side streets a little steeper between one street and the next.
  - **The avenue and the railway lie on the flat at the foot**, seven and eight streets and plots out, and so does everything the streets
    lead on to. The avenue is on both sides of the hill, the one railway (`homeRailway.ts`) past it on either.
  - The plan knows nothing of it. Every room keeps the one level, and the hill is laid over them as a slope (`ChunkInfo.swell`).
    Only the floor of the house is lifted whole (`WorldLayout.homeFloor`), so **whatever puts the player in the house asks for its height**.
  - A street is all but level from kerb to kerb, and so is a side street. The ground between them takes the fall, and a
    house there stands on a level cut into it (`terrace`).
  - **A building anyone may walk into is level all through** (`hillGround.ts`), as high as the hill in the middle of its plot, and the
    `forecourt` before its walls goes up or down to its doors. On the slope it is one plot long, and none stands right over the avenue.
  - **From edition 53 on the same hill is there on the way back** (`climbsHome`). The walk comes onto it at the foot, and climbs to the
    front door it ends at, which is off one of the highest streets (`nearTop`). The top lies where the walk ends, and `wayBackFrom` lays the
    streets there so that this is beside the street it began on. Before, those streets are flat.
- **On the way back they are the same streets, gone wrong.** They come last, and the exit is always off the far end of them: from edition 49 on it is your own front door, past a patio and a
  gate, on one of the last of the streets. A
  room is drawn as the one that stands in its place on the way out (`streetTwin`), so the same houses come in the same
  order. The walk comes onto them over open ground (`isWayHome`), whatever it comes out of. Their mood is `eerie`, and they grow stranger all the way to the exit (`homecoming` in `strangenessConfig`).
- **Where you leave them by is where you come to** (`ways` in `journeyConfig`), from edition 49 on. The band stays wide past them, and
  another family of places lies to the left, ahead and to the right (`wayFromHomeAt`), on the level of the street. The stretch
  after next leans to kin of the one you came by (`familyOddsAt`).
- **The land round them lies level with them** (`streets` in `landForm.ts`), on the way out and on the way back, so no street meets
  a cliff. Nothing over the clouds or under the ground comes right before the way back: a meadow does (`wayHomeZone`).
- **No bay of the sea comes near them**, on either way. The walk opens wide round home and never narrows on them, or a street
  could run off its side before the first crossing.
- **Only a walk of its own has them**: not a custom dream, a preview, or the ground beyond the walls of the curated world
  (`useHomeStreets`). To see them, start a Drift of a new seed.

## The hallway of home

The dream begins and ends in the same place: the hallway outside the player's own bedroom, gone wrong
(`hallways.ts`, `archetypes/homeHallway.ts`). A dream that sets off down the streets of home has only the one at its end, from
edition 49 on: its way out is a `Hallway` of no rooms, and its door onto the dream the front door (`thresholdOf`). It keeps the big rooms from being given away at the front door,
and makes the way to the exit a walk home. Worlds of journey edition 8 on have both, and so has the curated world.

- **Out of the house** it starts as its hall does, with the same two doors, painting, runner and
  light in the same places (`houseHall` in `archetypes/house.ts`), so you step out of your front door into the hall
  you just walked down. Then it is
  too long and turns where no house could, at least twice in three rooms. Each room of it has less than the one
  before, until walls and boards are bare.
- **It ends at a large room.** Its last door opens on one of the `firstRooms` of that place, or at the end of a street of home
  (`ontoStreets`), never on
  back-of-house, at the level of the bedroom, and with no higher room beside it where the band has such a spot,
  so no stair crosses the first sight of the dream.
- **It never ends at a wall.** Over the clouds only air lies between two rooms no lane crosses between (`skyLanes.ts`).
  A dream that begins there takes a hallway that ends where a lane does, one that runs on clear of the home
  (`leadsOn`), turning only once if it must. A save laid before this, with its exit in the hallway itself, begins
  again (`isShutIn` in `world/worldSave.ts`).
- **Home to the exit** it runs the other way, from bare walls back to the runner and the doors, its paper browned
  with age (`finishes` of the `bedroom` zone). It steps aside once, then runs dead straight for more than two
  rooms, the lamp over your own front door at its far end.
- **There is one way through**, and nothing else in it: it is of the `bedroom` zone, so no oddity, dressing,
  statue, uneasy moment or sound of the dream reaches it. The doors on its walls are locked.
- **Its open door lets the dream in**: the light of the place beyond falls into the hallway as the door opens
  (`rendering/AGENTS.md`, `DoorwayLight.ts`), and only then is its thunder heard.
- **Its door onto the dream** stands in the middle of the wall and is wider than the bedroom's (`dreamDoor`),
  since rooms with round or thick inner walls leave no way through behind a narrower one, or one off to a side.

The way out follows from the seed alone and lies on the band. The way home lies outside the band, over chunks
the journey never uses, or through the open air between the lanes over the clouds where no room has space beside
it out there. It is chosen with the exit, and the save keeps the exit and the room the hallway leaves
from (`exitFrom`). `WorldLayout` answers for both before any other rule, and tells the builder which hallway a
room is of, how far from home and where it crosses its edges (`ChunkInfo.hallway`). In the curated world they are
the rooms of the `bedroom` zone in the plan but for the house (`plannedHallways`).

`world/tests/hallways.test.ts` checks where they lie, and `construction/tests/homeHallways.test.ts` that they, and
the rooms they open onto, can be walked.

## The exit and the house

One chunk, most often at the far end of the journey, holds the way out of the dream (`archetypes/exit.ts`). Where it is
depends on the seed and is kept in the save. It is your own front door, at the end of the hallway home, with a lamp on
over it and a mat before it. It opens on the dark, and in the dark behind it you are home.

**Coming in.** A low, ominous stretch of music breaks in (`homecomingMusic` in `music.ts`), the door falls shut behind
you, and your eyes open on your own house (`comingIn` in `player/sleep.ts`). It is still the night you left it in, its
lamps out and its front door locked (`WorldLayout.returnHome`, `ChunkInfo.returned`). The dream is gone: from now on
nothing stands but the bedroom and the house (`WorldLayout.isGone`).

**Going to bed.** Nothing says what to do. Two things tell it:

- the only light in the house is the lamp by your bed, through the open bedroom door;
- your eyes grow heavy and the house falls quiet, more so the longer you stay up (`player/Drowsiness.ts`).

Look at the bed and press **E** to sleep. After some two minutes you drop off wherever you are, and wake in bed all
the same.

**The morning.** You wake for real (`WorldLayout.wakeHome`): the bedroom in daylight with the lamp off, the alarm clock
ticking, birds outside every window, and the same house beyond the door (zone `house`), with what the dream left in it
(`world/AGENTS.md` § The house woken to). Like the bedroom, it is the same in every world, and no oddity reaches it.

**Going out.** The front door opens on the light of the morning and nothing else. Step up to it and you go on into the
light, which fills the view (`App.goOut`, `goingOut` in `player/sleep.ts`). Then the last card shows how long it took,
how many places you dreamed through, and what the dream made of how you walked it, with only a new world to follow.
**Never show what is out there**: where the player lives is theirs to say.

Where you are in this ending is kept in the save (`escaped`, `awake`, `wentOut`), and a world that has ended shows its
last card again. `?home=night` opens the coming in, and saves nothing. Two kinds of older world differ:

- where the exit was laid before there were hallways it stands by itself, a doorway of light marked EXIT with your
  bedroom beyond it (`bedroomView.ts`, `materials/AGENTS.md` § The bedroom beyond the exit), and the view whites out on
  the way through;
- a world without a bedroom ends at the exit, with the last card.

The house ends one of two ways, by how the dreamer took the statue (`isEstranged` in `dreamerStatue.ts`). It
is settled once, on waking at home, and kept as `save.echo.estranged`. Neither the house nor the card says a word
of it.

- **Trusted, or hardly met:** the coat the statue wears hangs on the stand by the front door, dark and plain,
  and nothing else with it (`construction/props/AGENTS.md` § The statue of the dreamer).
- **Estranged:** the stand is bare. The kitchen has a window it otherwise lacks, seen from the hall over the
  table laid for breakfast. Out on the lawn stands the statue in its coat, looking in, as
  worn as they left it (`worn`, settled with it).

It is estranged only from someone who found it at least `estranged.found` times, fled more often than they were
kind to it, and were not kind the last time. `kindAnswers` lists the kind answers, stopping
before its raised palm among them. In any doubt the coat hangs, as for a walk begun before the answers were
counted. `?home=trusted` and `?home=estranged` open each, and save nothing.

The garden (`archetypes/houseGarden.ts`) fills the sealed strip between the house's east wall and the chunk's
edge:

- a clipped hedge hides the edge walls, leaf by leaf, with ragged shoots along its top (`clippedHedge` and
  `hedgeFringe`). The churchyards' `yewHedge` is painted for dusk, and looks like cloth in daylight;
- `skyAfar` hides what is over the hedge. It is laid by where one looks, so it is as far off from every spot, and
  it curves at every turn, since a crease gathers shade and shows as a line across the sky;
- the sun is a floodlight from the north, as daylight alone comes from everywhere and leaves the statue flat.

**Keep everything out there lower than the ceiling, and leave the window without a pane**: a lamp's glint on
one gives the garden away.
