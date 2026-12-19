# Wake Up

A walking simulator through endless empty places: thermal baths and saunas, offices, a grand hotel and a mirror palace, night streets, rain-soaked megablocks under neon, back alleys, the sewers beneath them, an arcade, a car park, concrete halls, amber halls of stone and still water, an endless megastructure, a furniture store after closing, empty lots, dark forest paths, narrow canyons, caves that go down and down, an abandoned fairground at dusk, a desert and a white-tiled dream of pools, each leaking into the next. Every game starts with you waking up in your bedroom; open its door and you are out in the world, and far off, at the other end of it, there is a way out. The exit leads home to your real bedroom: go to sleep there, and wake up for real, free to walk about your house until you go out of its front door. Built with three.js and TypeScript.

```sh
pnpm install
pnpm develop        # http://localhost:5173
pnpm test           # unit tests (Vitest)
pnpm type-check
pnpm lint:fix       # Biome
pnpm build
```

## Controls

| Key | Action |
| --- | --- |
| WASD / Shift | walk / run |
| C | crouch, and stand again; under a ceiling too low to stand, you stay down until there is room |
| E | open or close the door you look at; sit on the chair, bench or lounger you look at; lean on the railing in front of you; get up again (so does walking); at home, go to sleep in the bed, or go out of the front door |
| M | map |
| G | graphics quality (high → medium → low) |
| N | music on / off |
| Esc | pause |

**Architect mode** is switched on and off with the key left of 1 (`§` on a Mac ISO keyboard, `` ` `` elsewhere), in development and in the deployed game alike. On purpose, no list of controls in the game mentions it. Its edits apply to the chunk you stand in or the edge you face. Changes are saved and the area rebuilds in place.

| Key | Edit |
| --- | --- |
| Z / Shift+Z | cycle zone |
| [ / ] | cycle archetype |
| R | reroll the variant |
| E / Shift+E | cycle the faced edge (wall, door, wide, open); doors don't open in this mode |
| Backspace | hand this chunk back to the seeded rules |
| X / I | export / import the world as JSON |

## URL parameters

- `?seed=anything`: the world seed. The same seed always gives the same world.
- `?quality=high|medium|low`
- `?view=x,z,yawDegrees,pitchDegrees[,height]`: pins the camera and skips the title screen. Use it for screenshots; `height` stands the camera on a floor above or below the ground, such as a bridge or the bottom of a shaft.
- `?zone=<id>` / `?archetype=<id>`: builds every chunk as that zone or room recipe, for checking one in isolation.
- `?oddity=<id>`: puts that oddity (see below) in every chunk where it fits, for checking one in isolation.
- `?unease=<kind>`: plays that uneasy moment (see Unease) a few seconds after entering and every half minute after, wherever you are, for trying one out: `follower`, `brownout`, `hush`, `breath`, `whisper`, `runner`, `knock`, `doorShut`, `swell` or `glimpse`.

## How the world stays stable

The world is a grid of 16 m chunks. `WorldLayout` answers two questions: what each chunk is (zone, archetype, variant, and the height of its floor), and what each shared edge between two chunks is (wall, door, wide opening or open). It checks three sources in order:

1. **The save** (`localStorage`, per seed).
2. **Fixed chunks** in `design/worldConfig.ts`.
3. **Seeded rules**: zone noise, archetype weights, edge rules per zone pair.

When a chunk is built, its answers are committed to the save, its floor height with them (chunks saved before levels existed stand at 0). Places you have visited never change, even if you edit the rules later; only unvisited places pick up new rules. Architect edits write straight to the save.

## Designing the world

Everything you would tune lives in `src/design/`:

- `journey.ts`: the shape of each world as one long walk (see The journey).
- `worldConfig.ts`: chunk size, families of themes and districts, door and opening sizes, how likely each kind of edge is between two zones, and hand-placed chunks.
- `elevation.ts`: how the world rises and falls (see Levels and land).
- `zones/*.ts`: each zone's height, enclosure (indoor or outdoor), materials, form (rounded corners, coves, arches), edge odds, footsteps, soundscape and atmosphere (fog, sky, light, exposure, reflections, grade), grouped by family.
- `archetypes/*.ts`: room recipes. An archetype is `{ zone, label, weight, build(context) }`. `build` places elements and props through the `ChunkContext`, using the `SeededRandom` it is given, so the same variant always builds the same room. Shared layout helpers are in `archetypes/recipes.ts`. To add an archetype, export it from its file and spread it into `archetypes/index.ts`; `weight` sets its odds among its zone's archetypes, and `connector` marks a room built to climb to openings above its floor, `takesStairs: false` one with no room for a stair, and `descender` one that falls through a shaft to a room below (see Levels and land).

Materials are recipes in `materials/catalog/*.ts`, with textures generated procedurally at load time.

Rooms on open ground that fill up with obstacles, such as the forest and the fair, first wind a trail from every opening to a hub with `layTrails` (`archetypes/recipes.ts`), which keeps it clear, so no tree or stall can cut one way in off from another.

Some places at the edges of the map:

- **Forest paths** (`archetypes/forest.ts`, family `land`): a dark wood whose canopy shuts out the sky, with marked trails, fallen logs and ferns, and now and then a lantern still lit on a crook. A clearing has a ring of stones, a cairn, a doorframe or a table laid for supper in the middle. A spruce plantation stands in straight rows, with a hunter's high seat looking down a ride.
- **Canyons** (`archetypes/canyon.ts`, family `depths`, which also reaches into the `land` family): a slot canyon a corridor wide and fifty times as deep, its walls leaning together overhead and a boulder wedged high between them; a wash where the slot opens into a sandy room with a water-worn chute and a pool of old rain; and a natural arch of rock far overhead.
- **Caves** (`archetypes/cave.ts`, family `depths`): a cavern of stalagmites, stalactites and a black pool under a lamp left on its pole; a crawlway a body's width or two wide, lit by a cable of work lamps, most of them dead; a chasm crossed by a plank bridge; a fallen roof letting a column of day onto a heap of stone and ferns; a sinkhole whose stair winds down to the level below; and a rockfall heaped into a stair up to a ledge where the cave goes on. Caves sink deeper the further you go into them (`elevation.ts`), so a cave district can go down many storeys.
- **Rain megablocks** (`archetypes/megablock.ts`, family `sprawl`, with the sewers and the back alleys): night streets between blocks that rise out of sight, hung with neon at every height and huge adverts, with food stalls, steam and puddles; a plaza at the foot of the blocks round a drained fountain; and an underpass beneath a block raised on pillars as wide as rooms. The signs spell nothing: abstract glyphs of light, no words or names.
- **Sewers** (`archetypes/sewer.ts`, family `sprawl`): a brick channel tunnel between walkways; a junction chamber round a deep sump under a manhole's beam; a storm cistern of massive pillars standing in water; and an overflow cascade, a shaft of stepped weirs with a stair winding down beside it. None of them climbs (`takesStairs: false`).
- **Amber halls** (`archetypes/amberHalls.ts`, family `grand`): bare stone interiors in warm, low sun: a hall of still water crossed by timber causeways to an island; a stepped atrium three storeys high with a beam of light on one plinth; a gallery of stone fins with bars of sun across the floor; and an archive of bronze drawer stacks round a single lamp-lit table.

Natural things are never boxes or plain uprights: `construction/elements/nature.ts` builds limbs that bend, taper and wander out of round (`addLimb`, `wanderingPath`), lumps of rock or leaves that bulge, dent and break off flat (`addLump`), and drooping, ragged tiers of spruce boughs (`addSkirt`). Trees, logs, stumps and stones in the forest are made of them. Canyon and cave walls are lofted through wavering, noise-displaced rings, undercut at the foot and overhanging or stepping back as they rise (`addRockMass`, `construction/elements/rock.ts`).
- **Megastructure** (`archetypes/megastructure.ts`, its own family, kin to the concrete halls): a void crossed by grated bridges, with a stair winding down its walls; a stair canyon climbing to a door that opens onto nothing; a pipe gallery; and a colonnade of pillars too big for any building. Its other spaces vary the scale (`archetypes/megastructureSpaces.ts`): a chasm spanned by arches at three heights; a sea of rooftops seen from above, crossed on narrow bridges; a street of monoliths with alleys between them; a light well where one column of pale light falls the whole height of the dark; and a low passage cut through solid mass. Every solid wall is honeycombed with dark cells.
- **Furniture store** (`archetypes/furnitureStore.ts`, family `retail`, with the car park and the arcade): a showroom path with arrows on the floor between staged room sets, a self-serve warehouse of pallet racking, a bed department, and the checkouts.
- **Abandoned fair** (`archetypes/fair.ts`, family `fairground`, which runs into the empty lots and the forest): a midway of stalls under festoons, a carousel, a big wheel and the dodgems, almost every bulb dead.

### Burrows

Every zone's range of sizes runs from its great halls down to burrows (`archetypes/burrows.ts`): a chunk that is solid mass but for a hall inside each opening, a chamber somewhere in the middle, and straight passages between them. A passage is either too low to walk upright, so you pass it crouched (C; the prompt says so when a low ceiling is ahead), too narrow for two, or flooded, so you wade through it with the vault a hand over your head. `construction/elements/burrows.ts` hollows the mass out on a 10 cm grid: walls, barrel vaults or flat soffits, sunk floors with steps down into the water, and over each passage a collider that stops a body upright but not crouched (`worldConfig.crouch`). The burrows so far:

- **Flooded culverts** (spa): tiled vaults springing just above thigh-deep water, to a cistern; the only light comes up through the water.
- **Drowned passage** (night pools): black tile, the water to the chest, the vault just clearing your head.
- **Crawl ducts** (back-of-house), **culverts** (concrete halls) and **maintenance crawlways** (megastructure): dry ducts about 1.3 m high, piped and cabled, with a caged bulb here and there.
- **Servants' passages** (hotel) and **passages in the walls** (palace): a metre wide, between hidden halls.
- **Ginnels** (back alleys): covered passages a body wide through a block of houses, between yards walled to the sky.

The halls and the way across the chamber are kept clear of anything placed later, even of what is set down by checking the floor rather than claiming it, such as furniture adrift in the water (`ChunkContext.keptClear`). None of them climb (`takesStairs: false`), and they are rare, so dead ends, which favour a zone's rarer rooms, find them more often.

## The journey

Every world is one long walk (`design/journey.ts`). From the bedroom door a band of places, several rooms wide, winds out for 36 to 46 chunks to a far end, and the exit waits there:

- **The band.** It sets off roughly the way the bedroom door faces, winds from side to side and swells and narrows as it goes, and opens round the bedroom as a disc: in a dream that starts in the baths it holds the spa and its back-of-house, and in any other the bedroom door opens straight into the dream's own first places. Every edge where it meets the world beyond is walled, so the world goes on past its walls (outdoors you see it over them) but is never walked into. It is wide enough for many ways through, and walls across the way on (between one room and the next) are rarer than walls between rooms side by side (`forwardWalls`).
- **Themes along the way.** Each world draws a few families of themes (`regionConfig.families`) and lays them one after the other along the band: the baths round the bedroom first, then each a relative of the one before, sharing a theme with it, so the walk drifts from the baths through, say, the hotel and the palace, an arcade, the night streets, out to fields and the fairground. Where one family gives way to the next, over `blend` chunks either side of a border that wanders, districts draw from both, and themes both share come up most. `weight` sets how often a family comes up.
- **Dead ends.** Off the band's sides hang blind ways, a few rooms deep, sometimes turning once and sometimes ending in a chamber of four rooms. Each opens onto the band by one narrow door, always hung and always shut: a plain steel door indoors, a gate in the open, easy to pass by on the way on. A dead end is one wing of the theme behind its door, on one floor or on the open ground, with no wall inside it, so whoever opens the door walks to its end. Its last room is built from its zone's rarer rooms (the rarer, the likelier), always holds two oddities, and half the time is a glimpse of a theme from further on, or past the last family, the white-tiled dream.
- **The exit.** When a world is first played, the layout finds every room of the band within reach of the bedroom by the rules. Where they leave the far end out of reach, it opens the walls nearest the far end that two rooms could cross, or failing that, sets the next built room at a level that meets the last one reached, and saves what it changed. It then sets the exit, four times in five, at the furthest rooms in reach, and otherwise anywhere past the middle of the band, preferring rooms level with their neighbours. On the band, a built room beside open ground keeps its floor within reach of that ground, so the way never runs into a cliff where buildings give way to the land.

Worlds whose exit was chosen before there were journeys (no `journey` in the save) keep no bounds, though their unvisited places take the new themes.

## Between places

Themes belong to families (`regionConfig.families`), and `design/transitions.ts` says how two zones meet:

- **Kin** zones (the spa and the sauna, the hotel and the palace) meet through doors and wide openings as their enclosures allow.
- **Unrelated** indoor zones (an office and a sauna) never touch. One side of their border becomes a one-chunk band of service corridors, so you pass through the back-of-house (locker rooms, showers, back passages) between them, as in a real building. Where unrelated places do touch, such as an office opening onto a street, they mostly meet through a door, with no wide gap.
- **Where the world frays** (the same `strangenessAt` noise that brings oddities, above `transitionConfig.surrealFrom`), all of that falls away. There, the office door opens straight onto the desert, and a hotel corridor opens wide onto a bath hall.

Every doorway has a sill through the depth of the wall, and wherever a wide opening joins two different floors, a thin metal strip marks where one floor ends.

## Levels and land

The world is not one floor. `design/elevation.ts` gives every chunk the world height of its floor:

- **Built places stand on whole storeys** (4.5 m). The world is split into wings a few chunks across, and each wing takes one level. It follows the lie of the land (closely in the city, loosely indoors), goes deeper the further into some districts you walk (`profiles`: the concrete halls sink up to eight storeys, the poolrooms and night pools five, the car park four; offices and hotels climb), rides a slow swell under every built place (`drift`), so no one level is the ground floor, and often sits a storey or two off its neighbours (`jitter`). The wings round the first room stay at 0.
- **Open land rolls** (`land`): a long tilt, broad hills and winding valleys, one surface over the whole world, so neighbouring chunks of field or desert meet wherever they touch. Near a built place the ground bends to meet its doorways, over a longer slope the further it has to come, and an archetype's pads (pools, ruins, swing sets) are levelled into the hill.

Where two levels meet, the edge between them is walled, unless one room reaches the other on foot:

- **Climbing.** The lower room climbs where the rise is at most `maximumRise`: the opening sits high in its wall, at the upper floor, with a sill beneath it. Every indoor room climbs in place, before it is built: a balcony under the opening and a stair tower against the wall (`addWallTower`), which the room then builds round (`context.stairwells` keeps columns and walls off it). Rooms with no space for that set `takesStairs: false`, and the layout keeps them off the low side of a level change. Rooms built to climb (`connector`) turn up there now and then (`connectorChance`): a **stair hall** in the zone's own finish, the brutalist **monolith stair** and **gallery atrium**, the hotel's **spiral** and **ballroom galleries**, the megastructure's **stair canyon**, the spa's **balcony baths**, the caves' **rockfall**, and outdoors, **terraces** against a retaining wall. Each one's stair leads to a real doorway, never to a blind balcony. Their pieces are in `construction/elements/levels.ts`.
- **Descending.** A room above a neighbour storeys below may be a shaft that falls to it (`descender` on its archetype, with the drops it takes; `descentChance`): the brutalist **abyss**, the megastructure **void crossing**, the office **stairwell void**, the car park **helix ramp**, the sewers' **overflow cascade** and the caves' **sinkhole**. The edge opens as a door at the neighbour's floor (`sunk`), and a short passage runs from the foot of the shaft to it (`construction/elements/descent.ts`). The well stair starts on the wall that ends its last flight beside the passage.

Each chunk is built in its own frame and lifted to its height, so archetypes keep building on a floor at 0. Physics, doors, footsteps, the light field (one floor level per slot), the planar reflection (it follows the floor you stand on; floors on other levels fade it out), caustics and the haze (it thins with height above your feet) all work from the chunk's own floor.

## Doors

Doorways hang real doors (`design/doors.ts`): almost always between different places, and inside a theme as it is used to (every hotel room has one, a spa hall rarely does). Each zone has its own kind: panelled wood in the hotel, gilded double doors in the palace, veneered office doors with a glass slit, glass doors in the baths, steel fire doors in the back-of-house, the car park and the megastructure, glass in the furniture store, pine and glass at the sauna, steel doors in the megablocks and the caves, iron gates in the sewers and the canyons, grand double doors in the amber halls, and gates between open-air places. Openings wider than 1.5 m hang a pair of leaves.

A door belongs to one of the two rooms it joins (to the building, where one side is outdoors), and opens in one of three ways:

- **Swinging** into that room, as far as the room lets it.
- **Sliding** into a pocket in the wall beside the opening: one leaf, or a pair parting from the middle. Some places prefer these (glass doors in the spa and the arcade, back-of-house doors, an old palace's parlour doors; `doorConfig.slideOdds`). Wherever a room is too tight for a leaf to swing, the door slides instead, so narrow corridors and cramped cells keep their doors. A doorway stays empty only if neither fits: the room is too tight to swing a leaf, and the wall beside the opening too short or too low for a pocket.
- **Sinking** into the floor through a slot in the sill, only where the world frays (`doorConfig.sinkOdds`), and never over a basement or a pit that would show it.

Sliding and sinking leaves have flush pulls, and they roll or grind instead of creaking. Doors start shut, ajar or open. Press **E** while looking at a door, or through its doorway, to open or close it. A leaf stops for anyone standing in its way, and you cannot walk through a shut one. Every door you move is kept in the save. The leaves are their own meshes, pivoting on their hinges or sliding along their own line (`construction/elements/doors.ts`). `shared/doorMath.ts` works out where a leaf stands at any point in its motion, `world/DoorSystem.ts` moves them, aims at them and adds their colliders to the physics, and `audio/doorSounds.ts` gives each kind its latch, hinges, rollers and thud.

One oddity uses them: a real door hung on a solid wall that opens onto bricks, a painted sky or nothing at all.

## Architecture beyond the box

Every room's shell is softened as its zone's `form` asks (`construction/softening.ts`): where two solid walls meet, the corner rounds off into a curved wall, tighter where columns or stairs stand close; coves curve the walls into the ceiling and, in the baths, into the floor, running round the corners and stopping cleanly at tall openings; and wide openings to or from an arching zone get an arched head, worked out alike by both chunks so the two halves of the wall meet.

Rooms are not limited to walls along the grid. `construction/elements/` has the pieces for curves, diagonals and many levels:

- `organic.ts`: walls along any path (curved, sinuous, slanted), slabs of any outline at any height (bridges, galleries, landings), shafts dropping out of sight, and guards (railing, parapet, glass) along any edge, sloping with stairs.
- `stairs.ts`: straight flights in any direction (floating or solid, optionally wading into water), switchbacks, spiral stairs round a post or a well, and stairs winding down the walls of a shaft.
- `ramps.ts`: helical ramps whose turns pass over one another.
- `rotunda.ts`: round rooms with gaps facing the chunk's openings, and domes with an oculus.
- `basement.ts`: digs a storey under the whole chunk, with the slab above, a railed stairwell and a flight down; the archetype then builds the room below in a lowered frame.
- `levels.ts`: balconies under raised openings, stair towers of stacked switchbacks, galleries tier over tier, and outdoor terraces with their retaining walls.
- `galleries.ts`: a balcony along chosen walls of a tall room, guarded along the well's edge, on piers, reached by a switchback.
- `decks.ts`: a deck-access block: a building mass against one side, with open walkways stacked along its front, an optional passage through the ground floor, and an outside stair to the first walkway.

Physics is layered, so floors can stack. A floor region can be any polygon, flat or sloped, and a collider can carry a `{ bottom, top }` span: it stops only bodies at its height, so you walk under a bridge and over the pit beneath it. A body stands on the highest floor within a step (`worldConfig.maximumStep`) of its feet, or on the bare ground beneath a gallery.

Rooms built this way include the abyss, the monolith stair and the curved gallery (concrete halls), the rotunda (thermal halls), the drowned stair (night pools), the stairwell void (offices), the spiral gallery (hotel), the helix ramp (car park), subway stairs (back alleys), the overpass (night streets), the stepwell (desert), and the void crossing and stair canyon (megastructure).

## Floor plans

Most rooms are not one box. `construction/floorPlan/` lays a chunk out as a real architect would draw it, on a 0.5 m grid, and builds it:

1. **Corridors** come first, in one of three layouts: a *spine* (one corridor across, sometimes crossed by a second), a *ring* round a core (sealed, as for lifts and risers, or open to the sky as a lightwell), or a *warren* of narrow service passages. Every opening of the chunk gets a short vestibule joined to the nearest corridor, and stray corridor pieces are joined up.
2. **Rooms** fill the blocks left between corridors, in rows facing the corridor; a deep block gets a second row, reached through the first (inner rooms) or from a back corridor. Slivers become alcoves or sealed space.
3. **Doors**: each room gets a door off the corridor; some rooms are locked (a shut leaf, nothing inside), and neighbours may be joined by connecting doors, lined up into an enfilade where the style asks.

`PlanStyle` sets the layouts allowed, the corridor width, room sizes, door size and the odds of locked and connecting rooms; `PlanFinish` sets the wall finish, door leaves and casings, and fire screens across long corridors. The archetype then furnishes `plan.rooms` and lights `plan.corridors`; shared helpers for that are in `archetypes/planRecipes.ts`.

Archetypes built on plans: the office wing and archive basement (offices), the service warren and plant basement (service), the hotel wing (hotel) and the state apartments (palace). The ballroom gallery (hotel) and gallery atrium (concrete halls) ring tall halls with balconies; deck access (night streets) and tenement decks (back alleys) stack walkways along a block.

## Dreams and oddities

Now and then the world forgets what a place is for. After a room is built and before its shell goes up, `design/oddities.ts` may slip something strange into it, and always two things into the last room of a dead end:

- a stray object from another zone
- a set of furniture hanging from the ceiling
- a lit door frame standing on its own, glowing from the front and empty from behind
- a stair that climbs to nothing
- floating rocks and spheres
- a painted sky in place of a ceiling or wall
- a door too small to use
- rows of empty chairs facing a wall
- a curtain hung across the room
- a lamp afloat in a pool
- a pool where no pool should be
- a familiar object at the wrong scale
- a chandelier in the open air
- a cable that hangs out of the dark
- a door in a solid wall that opens onto bricks, a painted sky or nothing
- a sculpture: a figure, a veiled bust, a cast of someone mourning, sometimes sunk into the floor or turned away
- a colossus: a giant head, a hand rising from the ground, a toppled or buried figure, scaled to the room's headroom
- a tableau: figures frozen around a supper table, a family, a congregation, a sleeper, a vigil, an embrace
- paintings on an easel or the walls, of faceless portraits, corridors, shores, windows and houses at night, some turned to face the wall

Every room is also dressed after it is built (`design/dressing.ts`): each zone has its own odds of art (`design/artworks.ts`), furniture from a wide catalogue (`design/furnishings.ts`) and tableaux, on a random stream of its own. The home furniture lives in `construction/props/homeProps.ts`; statues, figures and colossi are in `construction/props/sculptureProps.ts` and `figures.ts`.

How strange a place gets follows a slow `strangenessAt` noise over the world, so whole wings stay ordinary while others drift into the uncanny; the odds and wing size are in `oddityConfig`. Oddities draw on their own random stream, so they never disturb the rooms they visit. Props can now be tilted and scaled (`PropPlacement.pose`), and their colliders scale with them.

Some rooms are surreal by design (`archetypes/surreal.ts`):

- an inverted office
- a room built inside a palace hall
- stairs to nowhere in the concrete halls
- a colonnade hanging over the spa
- a hotel dormitory
- a living room left out in the field, on the street or in the desert

The **Tiled Dream** zone (`zones/baths.ts`, `archetypes/poolrooms.ts`) is a family of white-tiled pool halls under even, sourceless light. It has wading halls, a sky basin with a door standing in the water, a slide hall with a spiral stair, and tiled quarters. The pieces these rooms share are in `construction/elements/surreal.ts`.

## Unease

Now and then, something is wrong (`design/unease.ts`, played out by `world/Unease.ts`). Steps keep pace a beat behind yours, and stop when you turn round; the lamps around you stutter and die, the hum with them, and in the dark a breath or a knock; the sound of the place drains away to a ringing in the ears, until a door slams; breath, or a whisper, close at one shoulder; someone running far off; three knocks on the wall beside you; a door you passed swings shut behind you; a low drone swells with a quickening heartbeat as the dark closes in from the edges of the view, and cuts off dead; a dark figure stands at the edge of sight, gone when you look (`rendering/Glimpse.ts`). Nothing ever happens.

None comes in the first minutes of play, and after each the world lets things be for a while (`settleSeconds`, `cooldown`). Their odds follow each zone's `pressure`: high in the sewers, the caves, the car park and the forest, low in the open fields, none at home. Burrows press three times as hard, dead ends harder, and so does the world where it frays. The sounds are in `audio/dread.ts`; the dark closing in is the grade's `u_dread`, and failing lamps dim the fixture and spot lights near the player and the room's light with them.

## Sound

`audio/` is fully procedural. Each zone's `soundscape` mixes eleven looping beds (`water`, `hum`, `buzz`, `rain`, `wind`, `steam`, `drone`, `city`, `fire`, `birds`, `clock`; `audio/soundBeds.ts`) at its own levels, and crossfades as you walk between zones. Beds bring their accents with them: drips with water, ticks with rain, crackles with fire, and with birds, songs of a few kinds (`audio/birdsong.ts`), heard from the window as you turn. The clock ticks from its nightstand the same way. Distant unexplained thuds, creaks, knocks and clanks (`audio/soundEvents.ts`) come at the zone's `eventsPerMinute`, and everything passes through a reverb as wet as the zone's `reverb`. Outdoors the wind and rain beds follow the weather: they swell as each gust front passes and the showers come and go, a gust rushes past as a sweep of filtered noise, and where leaves blow, it rustles them (`weather` in `audio/AudioEngine.ts`).

## Hosting

The game is a static build on an Azure Static Web App (Free plan, $0). Anyone with the link can play it, with no sign-in, but it is kept out of search engines: `staticwebapp.config.json` sends `X-Robots-Tag: noindex, nofollow, noarchive` with every file, and `index.html` carries the same `robots` meta tag. There is deliberately no `robots.txt` blocking crawlers, since a crawler that may not fetch a page never sees its `noindex`, and can still list the bare address.

```sh
az group create -n liminal-rg -l eastus2                      # once
az deployment group create -g liminal-rg -f infra/main.bicep  # once, and after editing it
pnpm run deploy                                               # build this working tree and upload it
```

Every push to `main` deploys it (`.github/workflows/deploy.yml`), once the tests pass. It builds the pushed commit, with the deployment token from the `AZURE_STATIC_WEB_APPS_TOKEN` secret.

The music is not in the repository. It lives in a private blob container, `music`, in the storage account `main.bicep` creates beside the site; nothing in it can be read anonymously. `infra/upload-music.sh` mirrors `public/music/` into it (sending only what changed) and puts a read-only key, valid two years, in the `MUSIC_CONTAINER_URL` secret; the workflow's `infra/fetch-music.sh` downloads the music with it before building, and fails the deploy rather than ship the game silent. Built into the site, the music is as public as the game. Run `infra/upload-music.sh` after every import, and again within two years to renew the key. The key hangs on the container's stored access policy `deploy-read`, so deleting the policy revokes it at once:

```sh
az storage container policy delete -c music -n deploy-read \
  --account-name "$(az storage account list -g liminal-rg --query "[?tags.purpose=='liminal-music'].name | [0]" -o tsv)"
```

To deploy by hand, `pnpm run deploy` (`infra/deploy.sh`) needs `az login` and Docker, which runs the uploader: it has no build for Apple Silicon. It builds the working tree, uncommitted changes included. Pass it a `dist` folder built elsewhere to deploy that instead. It takes the music from `public/music/`. The Free plan holds 250 MB, and an upload of about 150 MB or more can outlast the two minutes its signature is valid on a slow connection; the clips come to about 90 MB (AAC at 128 kbps).


## Music

Over the procedural ambience, now and then, comes a stretch of recorded music chosen for the place: only the drones and atmosphere of the recordings, never their busier stretches. The recordings are not in the repository; make the clips from a folder of AIFF files (macOS, as it encodes with `afconvert`), then upload them for the deploys (Hosting, below):

```sh
node scripts/music/import.ts ~/Documents      # analyse, write the library, cut and encode to public/music/
node scripts/music/import.ts --no-encode      # only re-analyse
node scripts/music/import.ts --all            # keep every passage, not only the still ones
infra/upload-music.sh                         # mirror public/music/ to the private music container
```

The import measures every second of every track (level, brightness, low end, noisiness, pulse, change) and splits each track into **passages** where its character shifts. It keeps only the stillest half of them by pulse and change (`stillest` in the script), at most eight minutes of any one recording (`longestPerRecording`), cuts each unbroken run of kept passages out of its recording as a **clip**, and ranks every kept passage on five mood axes against the rest: `brightness`, `depth`, `motion`, `intensity` and `texture` (`types/music.ts`). It writes them to `design/musicLibrary.ts`, encodes the clips and removes encodings no longer used. It leaves out recordings heard elsewhere in the folder: of two versions of one recording it keeps the higher sample rate, and a long track that only strings others together is dropped.

`audio/MusicDirector.ts` plays them. After a silence it picks the passage that best suits the place, fades it in, and plays a piece of a minute or two, carrying on into the clip's next passage while that still suits, then fades out and rests for several minutes, so most of the time there is only the ambience. Settle somewhere the piece does not suit and it crossfades to one that does; recordings heard lately are passed over for a while. A session starts quieter and opens out over its first minutes. In strange wings (`design/strangeness.ts`, the same noise the oddities follow) the rests shorten, the dreamier recordings are favoured and the tape runs slightly slow. Everything to tune is in `design/music.ts`: each zone's mood, hints from the tracks' titles, and the timing. Without the files the game is silent of music and says so once in the console.

## The bedroom

Every game starts in the player's bedroom (`archetypes/bedroom.ts`, zone `bedroom` in `zones/home.ts`), held at the origin by `worldConfig.bedroomConfig`. It is the same room in every world: the archetype is `sameInEveryWorld`, so its random stream leaves out the seed, and the layout gives it fixed edges, walls on three sides and one shut panelled door (`planDoor`) on the fourth. The room fills the chunk's north-west corner; the rest of the chunk lies sealed behind its walls. No oddity or dressing ever reaches it. It is hushed: no hum, no wind and nothing stirring in the distance, only your own steps, until its door opens on the world's sounds.

A new game opens with the eyes shut. Once you enter, `player/sleep.ts` moves the eye from the pillow: the eyes open and blink (`ui/Eyes.ts`), you sit up, swing round onto the edge of the bed and stand facing the door, and the controls are yours. Open the door and the world lies beyond it. A world first played before there was a bedroom keeps the hall it started in.

## The exit

One chunk, most often at the far end of the journey (see The journey), holds a glowing door marked EXIT; where it is depends on the seed and is kept in the save. Walking through it takes you home: the view whites out and clears on you standing just inside your bedroom door, the real bedroom this time, in daylight with the lamp off, the alarm clock ticking and birds singing outside the window, its door locked on the dream behind you. Look at the bed and press **E** to sleep: you lie down, your eyes close, and you wake again, in the real world. Then the card shows how long it took and how many places you dreamed through.

Keep wandering, and the bedroom door opens on your house (`archetypes/house.ts`, zone `house`), not on the dream: a hall, a tiled bathroom, a kitchen with the table laid, and a living room in the same daylight, birds outside every window. It is built on reaching the exit (`WorldLayout.wakeHome`), in the chunk beyond the bedroom door (`bedroomConfig.house`), in place of whatever of the dream stood there, and walled off from the dream on every side; a world whose exit was reached before the house existed finds it there on loading. Like the bedroom, it is the same in every world and no oddity reaches it. Its front door, at the end of the entrance hall, is the end of the game: opening it, the morning rises to fill the view, then the last card shows, with only a new world to follow. Reloading that world shows the card again. Where you are in this ending is kept in the save (`escaped`, `awake`, `wentOut`).

## Detail and budgets

Props are built from bevelled boxes, lathed profiles, tori and extruded outlines (`MeshBatcher`), with their curve segments scaled by the quality preset's `geometryDetail`. Prepared shapes are cached, since rooms repeat the same chair or cabinet dozens of times. `construction/tests/budget.test.ts` keeps every archetype within a per-chunk triangle and light budget, and `archetypes.test.ts` checks that every room keeps its openings reachable from one another on foot, and its deepest and highest floors within reach.

## Layout

```
src/
  types/          shared types (geometry, world, chunk, zones)
  shared/         pure helpers: seeded random, math, rects
  design/         world rules, zones, archetypes
  world/          WorldLayout (the plan), saves, ChunkStreamer, physics
  construction/   chunk building: MeshBatcher, shell, walls, elements, props
  materials/      catalog, procedural textures, GLSL patches, water
  rendering/      atmosphere, planar reflection, fixture lights, post-processing
  player/         input, controller and waking up
  audio/          procedural ambience, footsteps and the music director
  ui/             title, eyelids, HUD, minimap, architect tools
  App.ts          composition root
```

## Light and air

Nothing about the light switches when you cross into another zone. An atmosphere map around the player (`rendering/atmosphere/`) blends every zone's sky and ground fill, sun, fog and zenith across chunk borders: open-air places melt into one another over a long stretch, rooms take in a little of the air beyond their doorways, and walls keep each side to itself. Every surface is lit by the air of its own place, the haze is marched along each view ray through every place it crosses, and the sky dome shows each place's own zenith, with stars over the night. Only what belongs to the eye follows the player: exposure and grade adapt, gradually, to the places in view.

The eye also copes with glare. It meters the view itself, centre-weighted, and where a place is brighter than comfortable even at its own exposure, as a white-tiled pool hall under a skylight is, it stops down part of the way, quickly, and opens again slowly (`eyeConfig` in `rendering/EyeAdaptation.ts`). It never opens beyond a place's exposure, so dark places stay dark. Bloom spreads only the light above its threshold, so a lamp or a glint halos but a bright floor does not veil the view. The light a pool throws up onto its ceiling and walls is its lamps' light spread over the water, seen through the water's view factor, so a big pool is no brighter overhead than a small one.

Each chunk merges into one mesh per material, so draw calls stay low however cluttered a room gets. Floors share one planar reflection, and only the nearest ceiling fixtures get real point lights.

The light field (`rendering/lightField/`) bakes how every fixture's light spreads through the rooms around it, walls casting their shadows, and then lets it bounce once off the floors: a lit floor sends a share of its light on, so it turns corners and spills through doorways into the darker hall beside a lit one, tinted by the lamps that lit it. No two lamps are alike (each drifts a little warmer or greener, brighter or dimmer), and a slow mood over the world makes the dark between lamps run deeper in some wings than others. How dark a place goes where no lamp reaches is each zone's `darkness` (`types/zones.ts`): the night streets, the hotel, the night pools and the car park sink nearly black between their lamps, while daylit halls keep most of their fill.

Some light falls in shapes no point light can make. `SpotLights` hands the surface shader the nearest of these spots each frame (`types/lights.ts`, `materials/glsl/spots.pars.glsl`):

- **Shafts**: sunlight or moonlight through a skylight lands in a sharp patch, barred by the glazing, blurring the further it falls, down into a pool's basin.
- **Cones**: a hooded lamp (a street lamp, a bulb over a back door) throws a pool of light with a soft rim.
- **Pools**: the lamps under the water light the basin, the water swallowing red first, and the water throws a rippling net of light up onto the ceiling and the walls near it, from its own lamps and from the room's light falling on it.
- **Fans**: a ventilation fan with a lamp behind it (`construction/elements/fans.ts`, placed by `design/dressing.ts` in the back-of-house, the car park, the megastructure, the concrete halls, the alleys and a few others) glows between its turning blades, and their shadows sweep slowly round the floor, walls and ceiling in front, dimming the room's own light too, so they read even in a lit room.

Lamps light only their own rooms. A top-down map of the walls around the player (`occlusionConfig` in `rendering/lightField/LightField.ts`, filled as each chunk's light is baked) stops every fixture's point light and every spot at the walls between it and the surface it would light, so the pool in the hall next door never ripples on the bedroom ceiling. Walls (`Collider.wall`) and solids known to stand above head height, such as columns, stop the light, in the light field's bake as well (`castsLightShadow`); furniture lets it past, so a bed or a desk never casts a room-sized shadow.

The air has weather of its own (`rendering/weather/`). A zone's `particles` say what drifts through its air (rain, steam, sand, dust, ash, leaves, fireflies) and its `weather` how windy (`wind`), how hot (`heat`) and how steamy over its pools (`mist`) it is; both blend across borders with the rest of the atmosphere, so rain stays outside the walls and only a little comes in at a door. Wind blows from one slowly veering heading in gust fronts that travel across the world (`rendering/weather/wind.ts`), the same function on the CPU, in the shaders and in the sound, and showers come and go with it:

- **Particles** are one instanced quad mesh per kind, a box of them wrapped round the eye and carried by the wind, drawn only where the atmosphere map says their kind is in the air, lit by the light field and the spots, and faded into the haze. Rain falls in fine, faint drops that show mostly in the lamplight, sand blows low over the desert in gusts, leaves tumble across the fields and the fair, and fireflies blink in the forest. Nothing is drawn close enough to the eye to smear across it.
- **Cover**: rain and blown sand keep to the open air. A map of the highest thing over each patch of ground around the player, drawn from straight above as a depth-only pass of the chunks (`CoverMap`), stops them under roofs, awnings, walkways and ceilings, and keeps the rings of the drops off the ground beneath; it is drawn again only where it rains, and only once the player has moved some way or the chunks around have changed.
- **Mist** curls off the steaming pools of the baths in low, wide wisps, lit from beneath by the pools' own lamps (`PoolMist`).
- **Wet surfaces**: tiled walls and floors in the steam bead with condensation that glints and, on walls, runs (`condensation` on a material), and in the rain the streets and the pools' water ring with drops (`rainRings`; `materials/glsl/wetness.glsl`).
- **Sway**: foliage leans and flutters with each gust, more the higher it stands and the more exposed to the wind its place is (`sway`).
- **Heat**: over the desert the far distance shimmers, rising ripples displacing only what is far from the eye (`heat` in the grade pass).

All of it is cheap: the particles live on their own layer, so the floor reflection and the ambient occlusion never draw them, the wet surfaces skip their bead work in the distance, and the quality preset's `particles` share thins the motes on slower machines.
