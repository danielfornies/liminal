# src/rendering/weather: the weather in the air

How wind, rain, cloud and lightning are drawn. Which weather a place can have, and when it turns, are rules
([`../../design/AGENTS.md`](../../design/AGENTS.md) § Weather). What is common to all that hangs in the air is in
[`../AGENTS.md`](../AGENTS.md) § Light and air.

The air has weather of its own (`weather/`). Two zone fields set it, and both blend across borders with the
rest of the atmosphere, so rain stays outside the walls and only a little comes in at a door:

- `particles` says what drifts through the air: rain, steam, sand, dust, ash, leaves, maple leaves, fireflies, seeds,
  vapour, drips, veils of dust or embers rising off fires;
- `weather` says how windy (`wind`), how hot (`heat`) and how steamy over its pools (`mist`) it is.

Over that lies the weather of the moment (`design/AGENTS.md` § Weather), one for all the air around the
player. Every place takes as much of it as it is open to the sky (`channels.open`): all of it outside, some at
a doorway, none under a roof. Every read of the air, `atmosphereLayer` in the shaders, lays it over the
place's own (`weatherAir.ts`), and the sky dome reads it too:

- overcast and storms dim the fill and the sun, darken the haze and the zenith and close the clouds in;
- fog and dust storms thicken the haze to a floor of their own, and tint it grey or brown. Mist out in the
  weather is lit by the sky as well as the lamps (`hazeGlow`), so fog in a dark wood is a pale green wall
  rather than a black one;
- the sun breaks through now and then over a place with `sunBreaks`, as the forest has, in clear weather and for
  about half a minute (`sunBreaks.ts`): the sky clears a little, the ground lights in patches and the shade
  lifts. Beams of a `fleeting` material stand only then, and are not drawn at all the rest of the time;
- fog lies low as well (`groundMist`, `groundMistConfig` in `weatherAir.ts`): a layer thickest at the feet,
  its top rising and sinking in billows that roll on the wind. It veils what is near, turns paler than its place,
  and lamps glow into it, before the sky (`hazeBefore` in `rendering/SkyDome.ts`) as before a wall. Surfaces and sky fog to one colour
  (`skyHaze`), so what is far melts into the sky;
- the eye opens a little as the weather takes the open air's light (`weatherExposure`), as it would under
  any grey sky, though a storm stays darker than a clear day;
- the haze lies in banks that drift on the wind, patchy in fog and dust storms, even in clear air. In fog it gathers into
  walls as well (`walls`, `fogWallConfig`), which go their own way at their own pace, so the fog never slides by all of a
  piece. Thick fog is a little brighter than thin (`fogShadeConfig`): fog of one brightness hides that it moves;
- how the fog lies is noise drawn once (`rendering/atmosphere/fogNoise.ts`) into **a layer of the atmosphere map of its own**, since
  the surfaces have no texture to spare. Each step of the haze reads it once for all it is used for (`fogLyingAt`). The
  CPU knows it too (`fogWallAt`), for what fades by the haze round the eye;
- over a place with `smog`, as the industry has, a ceiling of it hangs from about 19 m over the land there (`smogConfig`
  in `materials/nodes/smog.ts`). It thickens with height until the tallest chimneys are swallowed, and rolls on the wind.
  Surfaces, smoke and the sky are all seen through it, so a chimney fades into it with no edge. The yards
  round the eye say how thick it is, and the halls between them hardly (`gatherNearby`), so it clears over an open yard;
- rain falls only as hard as the weather rains: a zone's `particles.rain` is how thick it falls in a
  downpour, and blown sand and veils of dust, and torn leaves, thicken with the weather (`follows` on a look);
- each weather blows harder or softer (`wind`) and swings wider or narrower between lull and gust
  (`gustiness`), and each spell turns the wind's heading;
- in a storm, lightning (`Lightning.ts`) flickers a few times a strike. Overhead it lights everything
  open round the player and the whole cloud deck, and many a strike shows as a forked bolt from the cloud to the ground
  (`bolts.ts`). Far off it shows only as a glow low in the sky towards it, and the thunder comes long after
  (`audio/AGENTS.md`). Under a heavy storm the bellies of the clouds go nearly black (`brooding` in `rendering/SkyDome.ts`);
- the front of a dust storm or a blizzard (`fronts.ts`) is a wall drawn in the sky alone, before anything of the
  storm is in the air: a few reads of the sky's noise a pixel while it stands, and one comparison otherwise. The front of a
  storm is a shelf of cloud instead (`shelfOf`), a lid whose torn edge slides from the horizon to overhead, paler and
  greener the deeper one looks in under it. The storm's lightning falls only on that side while it comes (`aside` in
  `Lightning.ts`), and lights the shelf from within;
- in a room of the megastructure that looks out, most strikes fall among its towers, a few bays off (`strikeAmong`,
  `rendering/structureStrikes.ts`): down into an aerial or from one building to another, the thunder on top of the flash;
- the rain, snow and sand fall by the wall of haze the eye is in (`squallAt`), in what is seen and in what is heard. Heavy
  haze takes the sky's colour in front of what is far (`meltsFrom`), or things stand blue against a sky of sand;
- **storm clouds** tower over the horizon where the weather has `thunderheads` (`Thunderheads.ts`):
  - they are marched as volumes, but only one tile a frame of a picture of the whole sky, which takes about a second. The
    sky passes from each picture to the next, so they boil and grow without a step, and cost it two reads a pixel;
  - the picture holds how they take the sun, the sky and lightning, not their colour, so a flash or a sunset shows on them
    at once;
  - lightning strikes in them (`strikable`), and lights them from within by their creases. **Keep that light wide rather
    than bright**, or it burns out to a white blob that hides the bolt;
  - they come up a little to one side of where the player looks (`start`), never overhead, and rain hangs under them.

Wind blows from one slowly veering heading, turned by the weather's spell, in gust fronts that travel
across the world (`wind.ts`). The same function runs on the CPU, in the shaders and in the sound,
and showers come and go with it. For someone keeping still it comes round to blow along the way on (`WindTurner.ts`,
`world/AGENTS.md` § Keeping still). **It always turns about the player** (`WindPivot`): turned about the world's origin, gusts
and the waves in the grass would race past anyone who had walked far from home.

- **Particles** are one instanced quad mesh per kind, a box of them wrapped round the eye and carried by the
  wind. They are drawn only where the atmosphere map says their kind is in the air, lit by the light field
  and the spots, and faded into the haze.
  - Rain falls in fine, faint drops that show mostly in the lamplight. Each gust that reaches the eye sweeps
    it sideways, harder in a gale (`gustCarry`).
  - Sand blows low over the desert in gusts, with veils of fine dust dragged along the ground behind it, and
    leaves tumble across the fields and the fairs by day and at dusk. Red maple leaves come down in the Japanese gardens
    in still air too.
  - Snow falls in flakes that tumble and wander, driven flat across the view in a blizzard, and spindrift smokes along
    the ground in the gusts.
  - Thistledown and grass seed hang over the forest, the fields, the fair and the overgrown park. Fireflies blink in the forest.
  - Warm vapour hangs in the baths, the sewers and the smoky arcade, and drops fall from the damp ceilings
    of the caves, the sewers, the baths and the car park.
  - Nothing is drawn close enough to the eye to smear across it.
- **Crows** (`CrowFlight.ts`) are not quite alive. They turn slowly in a column high over a sign a room
  called them to, a kill or a wolf of stone, each trailing after-images of itself, and they slow until they hang still
  in the air as the player comes near. One draw holds them all, moved in the shader. With no sign near there
  are none.
- **Shelter**: in a refuge `u_shelteredReach` keeps the haze off for the few metres round the eye, so a cabin is clear
  inside and the weather stands at its windows (`world/Shelter.ts`).
- **The wolf's tunnel** (`Lair`) keeps a dark of its own under the open sky: a box round it in which every surface and all the haze
  go black but for what `shinesInTheDark` (`leftInLair` in `materials/nodes/followingDark.ts`). The haze also stands off a few metres from
  its mouth (`clearedByLair`), or nobody would see the hole in the swamp's fog. Only the nearest tunnel has them.
- **Cover**: rain, snow and blown sand keep to the open air. A map of the highest thing over each patch of ground
  around the player (`CoverMap`) stops them under roofs, awnings, walkways and ceilings. It also keeps the
  ground beneath dry, and stands the splashes on whatever is highest. It is drawn from straight above as a
  depth-only pass of the chunks, and drawn again only where it rains, once the player has moved some way
  or the chunks around have changed.
  **What is narrower than three quarters of a metre or so, three texels, is no roof**: a second pass takes branches, beams, ropes and
  roots out of the map (`withoutSlender`), and a roof keeps its very edges. Snow and rain fall past them, and no bare
  square is left under one.
- **Mist** lies over the steaming pools of the baths in a low bank drawn out in strands, and wisps curl up
  out of it, rising faster as they climb and fraying apart. It fades in from the water, not cut off by it, and
  shows thicker looked at across the pool than from above. The pools' own lamps light it from beneath
  (`PoolMist`, `poolMistMaterial.ts`).
  - The same wisps climb off **hot stones**: a sauna's stove, the slab of a hammam, the floor of a steam room. A prop that
    is hot says so with `context.addSteam`. There are never more than `poolMistConfig.capacity` near the player.
- **Wet surfaces**: tiled walls and floors in the steam bead with condensation that glints and, on walls,
  runs (`condensation` on a material).
- **Rain on the ground and on things** (`materials/nodes/wetness.ts`). Every surface the cover map
  leaves open to the sky gets wet as the rain falls, whatever its material, and dries slowly once it stops:
  - porous surfaces darken and everything takes a film of water, the street lamps glinting in it;
  - the ground's hollows fill with puddles that spread the longer it rains (`puddles` on a material), outwards from
    those that stand there in any weather (`standingWater`);
  - while it falls, whatever lies level, and the pools' water, rings with the drops landing on it;
  - drops run down walls, windows and the sides of things, more on the side the wind drives the rain at;
  - drops burst in tiny crowns where they land, on the ground and on cars, benches and walls alike
    (`RainSplashes`).

  How soaked it all is follows the rain near the player (`u_rainSoak`, `soakConfig` in
  `WeatherRig.ts`). It is 0 where no rain falls near, and then surfaces skip all of this.
- **Sway**: foliage leans and flutters with each gust, more the higher it stands and the more exposed to the
  wind its place is (`sway`).
- **Trees** bend from their roots (`treeSway.ts`): the trunk leans with the gust and rocks slowly about
  that lean, and the limbs dip the further they reach. The taller a tree, the further its crown goes and the
  slower it rocks; a stout trunk hardly gives. A forest tree is drawn inside `mesh.rooted`, which gives its
  vertices the root and height they bend by, in the channel the lamps' hooks use. Trees throw and take their
  shadows at rest, since the sun's shadows are drawn only now and then.
- **Swinging lamps**: a lamp hung on a cable or a rod leans away from the wind and swings to and fro at its
  own pendulum rate, slowly on a long cable and quickly on a short one. Indoors a draught stirs it a little.
  Its point light and its cone of light swing with it, so its pool of light slides over the floor and
  walls beneath (`swing.ts`). The shader swings the lamp's batch and `FixtureLights` the light, with
  the same function and the same wind sampled at the lamp's hook.
- **Clouds** ride the wind's heading, idling in a calm and racing in a gale, a little faster over exposed
  places, and swelling slowly with the gusts. They reshape as they go: billows part and merge, and whole
  banks build and thin away. The mist banks along the horizon and the sea of cloud ride the same wind
  (`cloudConfig` in `WeatherRig.ts`).
- **Heat**: over the desert the far distance shimmers, rising ripples displacing only what is far from the
  eye (`heat` in the grade pass). It dies down with the evening, and by night the air is still (`HourLight.heat`).

All of it is cheap:

- the particles live on their own layer, so the floor reflection and the ambient occlusion never draw them;
- the wet surfaces skip their bead work in the distance;
- the quality preset's `particles` share thins the motes on slower machines;
- each kind is one draw, made only where some of it is near the eye, so a place pays only for its own;
- the big soft kinds (steam, vapour, veils) fade out well before the eye, so their quads never fill the
  screen.

A new kind takes a channel of the atmosphere vector, which grows its GPU layers as needed
(`particleChannels` in `rendering/atmosphere/atmosphereBlend.ts`). The shaders read rain through `rainAt`, never a
fixed layer.
