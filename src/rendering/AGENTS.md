# src/rendering: light and air

How the world is lit and what hangs in its air. Each zone's `atmosphere` (`types/zones.ts`) says what its
place looks like. This directory blends those looks across borders and draws them. The surface node
materials that read all of it are in [`../materials/AGENTS.md`](../materials/AGENTS.md).

| Path | What it holds |
| --- | --- |
| `atmosphere/`, `AtmosphereRig.ts`, `SkyDome.ts` | The atmosphere map that blends every zone's sky, fill, sun, fog and zenith round the player |
| `structureBeyond.ts` | The endless structure a place may have where its sky would be |
| `CausewaySides.ts` | The open sides of a long crossing, from end to end at once |
| `structureStrikes.ts` | Which of its aerials lightning strikes, worked out on the CPU by the shader's own rolls |
| `cityBeyond.ts` | The city without end that stands over the neon rain's roofs |
| `rayStructure.ts` | What both walk their rays with: cells, boxes and softened bands |
| `EyeAdaptation.ts`, `PostProcessing.ts`, `filmGrade.ts`, `BeneathWave.ts`, `wreckage.ts` | Exposure, the eye's focus, glare, bloom, grade, heat shimmer, the dark of dread, and what is seen under the great wave |
| `farWayLook.ts` | How the ways over the clouds pale, sink into the cloud and thin away in the distance |
| `AmbientOcclusion.ts` | How corners and the feet of things darken and take on the colour of what stands near, found from the view's depth and colours |
| `bloom.ts` | The halos round what is bright |
| `HazeGrid.ts` | The haze of a view, marched once for all that is drawn in it |
| `SmallPasses.ts` | A chain of small passes over the view, worked out in one compute pass on WebGPU |
| `Arrivals.ts` | Rooms built or taken down coming and going slowly, in the lens's picture |
| `Strokes.ts` | Counts what comes or goes in a single frame, and how near, for `Arrivals.ts` |
| `LensBlur.ts` | What is out of focus blurring as through a lens: the far distance, what lies behind a near thing the eyes rest on, and what is close to the eye |
| `DreamLens.ts` | How far the dreamer's own eye bends the view, by the mood and the dread |
| `CloudNoise.ts`, `skyNoise.ts` | The noise the sea of cloud and the storm clouds are made of, baked a little a frame, and the flat noise the sky's own clouds, aurora and moon read |
| `CloudSea.ts`, `landBelow.ts` | The sea of cloud marched through the view, and the hills and mountains far below it |
| `SunShafts.ts`, `halfView.ts` | Shafts of low sun hanging in the air, cut by what stands in its way, and how a veil drawn at half the view's size is laid back over it |
| `lightField/` | Baked spread of every fixture's light through the rooms, with one bounce off every surface, and the wall map that stops it |
| `FixtureLights.ts`, `SpotLights.ts` | Point lights for the nearest fixtures, and light in shapes: shafts, cones, pools and fans |
| `spotGround.ts` | Where on the ground each spot's light may fall, so a surface goes only through those that may reach it |
| `PointReach.ts` | The point lights as the surfaces read them, and how far each gets past the walls, drawn into a tile around the lamp whenever a lamp or the walls change |
| `ContactShadows.ts` | The small shadows furniture throws under the lamps that light the view, found in each frame's depth |
| `LampShadows.ts` | The soft shadows the strongest lamps throw across their room |
| `CubeEye.ts` | The eye that looks out of a point six ways, for those and the captures of rooms |
| `PlanarReflection.ts` | The floor's one shared reflection |
| `MirrorProbe.ts` | The room the looking-glasses show |
| `RoomSheens.ts` | How each room looks to its own glossy surfaces, seen once from a fixed point in it |
| `RoomCapture.ts` | Six low views of the world round a point, which both of those draw |
| `SmallerCopies.ts` | The mirror's and the captures' ever smaller copies, worked out in one compute call on WebGPU |
| `WaterSurface.ts`, `WaterRipples.ts`, `WaterSpray.ts` | The pools' water simulated round the player, what strikes it, and the spray a splash throws up |
| `sea/` | The sea out to the horizon, and the sea in the rooms: [`sea/AGENTS.md`](sea/AGENTS.md) |
| `eveningSky.ts` | What a low sun does to the sky: the fire along the horizon, the red and pink over it, the rays, and the high cloud lit from beneath |
| `prism.ts` | The light of the sun faintly parted into its colours over the whole sky by day, as if a prism as big as the sky hung in it |
| `farHills.ts` | The blue hills along the horizon round La Florida, drawn by the sky (`u_summer`) |
| `DayClock.ts` | Moves the sun and the moon through the dream's hours and hands the light of each to every shader (`design/AGENTS.md` § The hours) |
| `weather/` | Wind, storms, what drifts and falls through the air, and what it does to surfaces and lamps: [`weather/AGENTS.md`](weather/AGENTS.md) |
| `Skyline.ts`, `ChimneyCathedrals.ts`, `skylinePlant.ts`, `PlantInstances.ts` | The organs of chimneys on the roofs of the works, the cathedrals of them past those, and what both are drawn with |
| `Glimpse.ts` | The figure at the edge of sight |
| `VigilChairs.ts` | The chairs that come to stand round a bed while somebody sleeps in it (`world/AGENTS.md` § Asleep in the dream), outside any chunk |
| `StatueFigure.ts` | The statue of the dreamer: carved and its shaders compiled ahead of time, then stood and taken away between two frames. Its shaders wait for its stone's textures: compiled before them, they are compiled again at first sight, a frame of 60 ms or more. It keeps the carvings it may need next, four at most. It is left out of the rooms' sheens, since a capture is kept |
| `BeastFigure.ts`, `wolfGait.ts`, `goatGait.ts`, `machineGait.ts` | The wolf, goat or wreck that hunts, a mesh for each rigid piece, and how they stand at each point of its stride (`beastPose.ts`), the wolf's creeping, down on its belly or dead on its side, the goat's on all fours, reared up, or down on its belly in a tunnel, where it bends at the waist, the wreck's from where it lies to a lurch on one good leg. The gait goes by metres walked, so its legs slow and freeze with it, and the sun's shadows are drawn again every few steps only while it is seen |
| `wolfTread.ts` | The paws of the wolf that hunts, in the world: one set down stays there until it is lifted, and then swings to where its leg needs it next, over whatever rises between. `wolfGait.ts` hangs the wolf over them: along the slope, up on its toes where a leg trails, and lower where one still would not reach. The ground is asked for as it is drawn (`WorldPhysics.drawnFloorAt`), which on a ridge is centimetres off what is walked on |
| `StatueEyes.ts` | The two points of light where the statue's eyes would be, and how brightly it is lit: by its place, and by each lamp near it as it burns now |
| `DoorwayLight.ts` | The light of the dream falling through the open door of a hallway of home |
| `TiredLamp.ts` | The one lamp turned down near the bench where the statue keeps a place, and how it comes on again |
| `drawOrder.ts` | The order solid things are drawn in: leaves last, near bands first, one material after another |
| `picture.ts` | How the player has the picture drawn, as the graphics menu sets it, and what of it is remembered |
| `quality.ts` | The quality presets: `geometryDetail`, `textureDetail`, `particles` and the rest; how a phone or a tablet draws them, and how wide the view is on a narrow screen |
| `OpeningWatch.ts` | Remembers the dream open, so one the browser closed or whose picture was lost is noticed and told of on the card. On a phone the next is drawn a lighter way |
| `FramePace.ts` | Fits each frame to the machine by how long its frames take: how much of the work that can wait it has time for, and how sharp a picture it keeps up with. The picture takes its new size before the next frame is drawn: after one, that one is shown black |
| `KeptSharpness.ts` | Remembers that sharpness from one dream to the next |
| `ShaderWarmer.ts` | Compiles a room's shaders before it is shown, so it never freezes the frame it appears in |

## Rules for rendering

- **Nothing switches at a zone border.** Anything that differs by zone goes through the atmosphere map and
  blends, rather than being read from the zone the player stands in.
- **Lamps light only their own rooms.** A new kind of light is stopped by the occlusion map
  (`occlusionConfig` in `lightField/LightField.ts`), as every point light and spot is.
- **Keep it cheap on slow machines.** New detail scales with a `quality.ts` setting, and skips its work in
  the distance where it would not show.

## The frame

The game draws with three.js's `WebGPURenderer`, on WebGPU where the browser has it and on WebGL 2 where it
does not. `PostProcessing.ts` builds each frame as one node pipeline:

1. the scene, drawn once into a half-float target, multisampled as the quality asks; the water copies what
   has been drawn behind it once, to see the floor through it bent (`viewUnderWater`);
2. the first of each pixel's samples of the scene's depth, copied once into a texture of its own, which every
   pass from here on reads instead (`firstSampleOf`);
3. ambient occlusion at half resolution (`AmbientOcclusion.ts`), looked for in a half-size copy of the scene's
   distances, which stays in the GPU's cache as its full depth does not, then evened out, and faded with what
   the haze hides. It brings light back from what closes a corner in (see Light and air), read from a quarter-size copy of
   the view;
4. where a place has one, the sea of cloud and the land far below it (`CloudSea.ts`, see Light and air);
5. where a place's air catches the sun, its shafts (`SunShafts.ts`, see Light and air);
6. the eye stopping down against glare or opening in the dark (`EyeAdaptation.ts`), metered from the
   frame before;
7. bloom of the light above a soft knee (`bloom.ts`), gathered at half the picture's size, then tone mapping;
8. where the scene is drawn in one sample a pixel, the steps along edges smoothed in the finished picture (FXAA, see Light and air);
9. what is out of focus blurred (`LensBlur.ts`), unless the player has turned blur off, then the film grade (`filmGrade.ts`), with what is new far off coming in
   slowly (`Arrivals.ts`).

After the frame, the small shadows under the lamps are found in its depth for the next frame
(`ContactShadows.ts`, see Light and air).

A shader met for the first time mid-frame compiles there and then, and the view freezes until it is done.
So nothing new is drawn before its shaders are ready (`ShaderWarmer.ts`):

- each material needs one shader for the scene's multisampled pass and one for the floor's mirror, and both
  are compiled, a piece at a time between frames, before a streamed chunk joins the scene;
- each new surface is then drawn once out of sight, a few at a time, since some graphics cards finish a shader only as it
  first draws (`tryOut`). Drawn all at once they made one job of 8 to 14 seconds on GitHub's Macs, against
  under 4 now, and the card was sometimes lost.
  Loading gives up on a stalled compile after `stallSeconds`, but never while the card is at these;
- loading compiles all that is built by then that way, then draws one frame behind the title, which compiles the
  shadows, the mirror and the passes after the scene, and keeps the title up until the GPU is through with them
  (`caughtUp`), or a busy machine freezes for seconds as the player sets off;
- three.js writes one shader out in a single go, which takes a phone several frames, so a patch of it (`patches/`) lets frames be
  drawn between the stages. **A new release of three.js needs the patch made again** (`pnpm patch`), or dropped once it no longer helps;
- by the same patch, a camera with `userData.whenCompiled` leaves out what is new to it until its shader is ready, and is told
  then: the sun's shadows and the map of what keeps the rain off, which are drawn again a moment later;
- three.js throws a shader away with the last mesh drawn with it, and the next one compiles mid-frame. What is made over and
  over by itself fills its mesh again instead of making another, as the squares of `world/StandInRing.ts` do;
- the passes of the pools' water run once behind the title (`WaterSurface.warm`), not at the first pool;
- a chunk is shown before its shaders are ready only once the player is about to step into it (`urgentMeters` in
  `world/ChunkStreamer.ts`). Until then its stand-in shows, however late it is, so a stand-in must bear being seen from near;
- what comes and goes with the weather is hidden then, so it is compiled apart (`WeatherRig.meshes`), and the cover map is
  drawn once behind the title. The first rain froze WebGL for half a second without either;
- three.js compiles one scene at a time, so warmings take turns, the room the player is nearest to first, and between its steps it leaves its own
  target bound: each frame starts by binding the screen again.

- **Whatever outlives a chunk holds nothing of it.** One leaf of a door, by its parents, keeps every mesh of its chunk, and a
  phone closes the page after minutes of rooms kept so. Remember a chunk or its parts by key, or weakly (`WeakMap`), or
  forget them as it is taken down (`LightField.letGo`). `holds` in `shared/tests/` tells whether something is still held.
- **On a phone the page keeps no copy of what the graphics card has.** Safari counts both, with every worker, and closes the
  page for too much. Textures let go of their images once drawn (`toTexture`), and a chunk of its triangles (`letGoOnceDrawn` in
  `construction/buildChunk.ts`), all but its doors' and its beasts', which move. Where mirrors or lamps' shadows look for them they
  stay, as `keepsTriangles` says. Chrome shows little of this: weigh a change in WebKit.
- **Never mark an attribute `DynamicDrawUsage`.** three.js sends such an attribute to the GPU again at every draw,
  changed or not: the doors of a school came to 3.6 MB a frame. `needsUpdate`, with `addUpdateRange` where only
  a part changed, sends it once.
- **Render targets read with v running down.** A lookup worked out with three.js's projection matrices,
  such as the floor's mirror or the sun's shadow map, flips its v.
- **`copyTextureToTexture` copies one slice** of a 3D texture unless it is given a `Box3` of its depth.

## Light and air

Nothing about the light switches when you cross into another zone. An atmosphere map around the player
(`atmosphere/`) blends every zone's sky and ground fill, sun, fog and zenith across chunk borders:

- open-air places melt into one another over a long stretch;
- rooms take in a little of the air beyond their doorways;
- walls keep each side to itself.

**A mood with hold of a place changes its air** (`mooded` in `atmosphere/atmosphereBlend.ts`, `design/moodAir.ts`), as factors on
its zone's own. It is worked out once for each place, mood and hold and goes into the map like any other air, so it costs a
frame nothing and blends across borders.

Every surface is lit by the air of its own place. **The haze of a view is marched once** into a coarse grid of it
(`HazeGrid.ts`), 160 by 90 rays in 56 layers, and every surface reads it once. It takes 0.1 ms, where a march at every pixel
took a third of an open view. The layers begin where a cabin's shelter ends, so its edge stays sharp. **Whatever draws the
scene draws it through `Haze.during`**, as the view, the floor's mirror and the rooms' captures do, or it shows another
view's haze.

WebGL, and a GPU with room for no more than 16 textures, have no grid. There each pixel marches through every place its view
crosses, in a step for every few metres, so what is near costs little, and no further than fog lets anything through
(`fogSteps` in `materials/nodes/air.ts`). Both take each step alike (`hazeOver`). **Under a roof a step tests once whether it is open to the sky** and
skips all the weather: a second test there slowed every room by 4%. The sky dome shows each place's own zenith, with stars over the night. It is drawn after
every solid surface, just inside the far plane, so only the pixels where the sky shows pay for it.

**The sky reads a soft copy of that map** (`atmosphere/skyMap.ts`), in which only places under it have a say in its colour:
a cave or a room counts for next to nothing beside open air (`channels.skyShare`), or it stands in the sky as a dark column. So does a slot canyon, all crack (`sky.share`). The viaducts, a place under a roof with none in sight, count in full by the same. Unlike
skies run into one another over `skyBlend.colour` metres. Rooms far from any open air keep the sky of their own place, for
their skylights. How low the haze lies before the sky goes by the air at the eye, one way for the whole sky (`hazeBefore` in
`SkyDome.ts`): read out along each ray, its steep threshold draws an edge up the sky where a clear place meets a dull one.

**The sun and the moon move every frame, and their shadows follow in steps** too small to see (`shadowStep` in
`DayClock.ts`), one to three a second, as each redraw costs a few milliseconds. The shadows keep the light they were drawn
under until the next. Where the light has to come from elsewhere altogether, as on the way from a desert at night into a
canyon it falls straight into, it dims for a moment as behind a cloud and moves while it is out (`follow`).

**Leaves throw their shadows only near the player** (`shadeNearby` in `world/nearby.ts`, `castShadow: 'near'` on a material).
Only those of the gardens and glasshouses throw any, and the trees of La Florida by patches of their own (`addCrownShade`): thousands of cards with holes in them, which the sun's shadows would
otherwise draw for every room there is.

Where a place has one (`Atmosphere.beyond`), an endless structure stands in place of its sky
(`structureBeyond.ts`):

- it is a city of cast concrete, built on over itself far past any use, after *NaissanceE* and *Blame!*: huge plain masses,
  ribbed like stacks of slabs or cut with a recess as tall as a building, with a few strings of small windows, courses of milky
  glass and seams of cold light under its decks, as the halls have;
- **its bays keep no even beat.** Every `district` has a gulf four bays wide each way and, where they meet, a mass as broad as a quarter of
  a town without a gap in it. Towers keep their shape for one to four storeys (`tierOf`), so no step comes on a beat either;
- **something the size of a person is in sight nearly anywhere**: doors and a rail along the galleries, stairs in the recesses, lit
  footbridges over the canyons. Keep them: without them nothing tells how large the rest is;
- **it has no far end.** Mass keeps a little of its darkness however thick the haze (`tailAt`), and past the last bay looked through, ranks of it
  stand one behind another, each paler (`ranksBefore`);
- **all of it is indoors.** A `lid` closes it over, so high that it has weather under it, and there is no sky. Banks of great lamps in the
  lid, over every canyon, are its daylight. They follow the hours (`u_hourSun`): white by day, amber as they cool, out at dusk and a dim
  blue through the night. Nobody switches them all at once: each bank has a light of its own it turns at, heard after the seconds its
  sound takes to come down (`world/LampWatch.ts`). `SkyDome` works out no sky where the structure covers it;
- **what moves there is small and slow**: the cars of a few lifts (`liftOn`), a lamp carried over a walkway, the rain. Nothing large ever should;
- **every light on it comes from a lamp that is seen** (`lampsOn`): from the lid, only on what faces up and on walls that stand on a
  canyon, and from the troughs under some beams, a pool on the wall each runs into. The troughs and the windows burn all night;
- **it is uncovered little by little** (`u_vastness`, `world/Uncovering.ts`): at the border of the place the haze lies several times as thick,
  and draws back as the player goes deeper, until the lid shows;
- **nothing in it hangs in the air.** A tower stands in nearly every column of bays, each storey its own breadth and depth, so it
  steps in and overhangs as it climbs. All else is carried by towers: decks run round them on ribs, buildings are laid as beams
  through whole rows of them, and masts stand straight out of their walls over the drop, each ending in an upright aerial with a
  red light at its tip. Bundles of cable hang over the canyons, made fast in a tower on either side. No beam runs along a canyon,
  where nothing would hold it up;
- aerials and cables hang in one upright plane to a bay (`mastLine`), and only over the two canyons before the eye, so a ray tries a
  handful of planes (`wiresBefore`) rather than looking for a wire in every bay;
- struts as thick as a house lean out of the gulfs against the mass, in pairs (`strut`, `strutsBefore`): round, so each is one test against a line
  and no walk through the bays. A few buildings hang from the lid into the gulfs and end in the air (`hung`). Neither ever comes before a room that looks
  out, or across a long crossing;
- **the neon rain has got in**: here and there between the towers, a few hundred metres apart, lies a pool of its light with its windows and signs on
  whatever stands in it (`quarter`, `quartersBefore`; the walls are the city's own, `livedOn` in `cityBeyond.ts`). Each is a ball of light in the haze worked out at
  once along a ray, not marched. They are far apart on purpose, and fade as the eye
  comes near (`shy`), since close to there is no city to find;
- rain falls down the canyons in sheets round the eye (`rainOver`), since the air's own drops only hang near by;
- lightning strikes those aerials, or leaps from one to the towers across (`structureStrikes.ts`, `struckLight`), and lights the faces
  round it. **That file works out the same aerials as the shader**: change a roll, a chance or a place in the one and change it in the other;
- **the light comes up out of the depths** (`abyss`): the haze burns brighter the deeper it lies and dims overhead, so near
  masses stand nearly black against it, their tops the darkest of them, and melt into it far off;
- rows of bays stand empty from end to end as canyons, which only the beams cross, so the eye goes on between the towers until the
  haze closes. The column the eye looks out from is a well (`wellAt`), and in a room that looks out (`u_looksOut`) two canyons
  cross there, so straight out from any side there is no end;
- the haze hides its concrete less than it hides a wall, and its lights less still (`haze`), so there is mass behind mass;
- each ray walks its bays one at a time and stops at the first face, or where the haze has closed (`shownTo`), so it costs only
  where it shows. SwiftShader runs every branch whether it is taken or not, so its timings count what a real card skips. **A roll of its own for every piece is what makes it slow**: several come out of one (`rollsOf`), and where
  the towers stand takes none.

The megastructure has one: it shows through the roofs its halls cut open and down the voids with no bottom. A wall drawn in
a `beyond` material (`endlessView`) shows it too, over whatever rooms stand behind. It looks along each ray as the dome does
(`skyAlong` in `SkyDome.ts`), so the two meet without a seam, and a pixel pays for one or the other, never both.

Over the neon rain (`Atmosphere.cityBeyond`) a city goes on up, laid over the sky before the structure (`cityBeyond.ts`):

- towers stacked in tiers of 62 m, each tier a width of its own, half of them with no end, and skyways slung from one to the next;
- over two districts in five, a megablock whose underside is the sky: ribs with neon along them, lit bays, red lamps beating
  and pictures lying face down, with wells left open through it;
- **its dark is the point of it**: great masses, most of their windows out, with a few very large signs on them, and the light in the air
  between. The haze is lit from the streets in a colour that changes from quarter to quarter (`glow`, `streetLight`), concrete near by stands
  nearly black before it and sinks into it far off, and whole rows of lots stand empty as canyons (`tower.canyons`), so there is always
  somewhere to look on between. More small signs would only level it;
- characters down its walls, and pictures as big as houses made of lamps in panels (`lampsOfScreen`), which move and fail as those in the street
  do. One of them is an eye that looks about and blinks (`eyeArt`);
- searchlights lean over and sweep round through the haze (`beamsBefore`), cut off by whatever stands nearer than they pass;
- its lowest tier hangs 46 m over the land, clear of every block that is built. Past the last of those its towers reach the ground;
- it covers only what it stands in, so clouds and lightning show between its towers;
- it is there from outside too, over the district it belongs to, and fades out over its border, but never from over a sea
  of cloud, where nothing of the ground shows.

Like the structure, it costs only the pixels where the sky would show. Only what belongs to
the eye follows the player: exposure and grade adapt, gradually, to the places in view.

Where a place has one (`Atmosphere.cloudSea`), a sea of cloud lies over the land below (`CloudSea.ts`):

- its bases roll gently near the height of the land where the ways climb from it, sinking with it further out;
  its heaps rise in rounded crowns, low in one stretch and towering in the next, and open in gaps;
- loose banks ride a sheet that climbs and sinks across the sky (`banks`), so some pass over the ways at every
  height. The cloud thins right round the eye (`clearAround`), so nobody walks blind;
- each ray is marched through the deck, up to what the depth shows or out to the horizon. The cloud and the land
  below are drawn at half the view's size and laid over it by depth, so they never bleed over an edge
  (`veilAt`). The four texels of a block start their marches a quarter step apart, and the laying over evens them out;
- how the sea lies (its land, how much there is, its region and cover) never changes with height, so it is drawn once a
  frame into a map round the eye (`mapOfLies`) that each step reads. What varies with height is read from the noise;
- a short march takes fewer steps, but never longer ones than `shortestStep` on average: much longer and the cloud
  below the ways turns to grain. The land's colour is worked out only where the cloud lets it through;
- **glass over the sky has cloud behind it and before it**: the dome writes `skyOpacity` as its alpha, glass with
  `overSky` lowers it by what it hides, and the pass reads from what is left how much sky shows through.
  The endless structure lowers it too, down to the 1 of a solid thing where there is nothing else to see, so a sea of
  cloud near by never lies over it;
- **from up on the ways, all that shows below is a far landscape seen as from a plane** (`cloudSeaConfig.beside`). As the
  eye climbs, the sea lies over the places beside it too, open in the same gaps, and the land falls away under them
  (`landBelowConfig.under`). Whatever stands there pales with distance into what lies behind it (`lostBeside`). The ways
  and slides out in the sea are only veiled, so the way down stays in sight. On the ground nothing changes;
- it drifts and reshapes with the sky's clouds (`u_cloudDrift`), each size of billow at its own pace (`churn`), and its shadows drift over the land below;
- where the land has fallen away (`ZoneDefinition.aloft`), rays looking down past all that is drawn march a
  relief of hills and ranges of mountains, with forests, rock, snow and lakes, paling into the haze
  (`landBelow.ts`). Land that has not fallen is left to the sky's haze, or the country would lie bright along the
  horizon of a town that has the ways in the air near it.

Their noise (`CloudNoise.ts`) is baked a few rows a frame from the start of the walk, faster once a sea of cloud comes
near (`u_cloudSeaNear`), and all at once only behind the title. With no sea of cloud near the pass is not drawn, and costs
one comparison a pixel. Lightning lights the deck from within, brightest round where it struck
(`u_weatherFlash`), so a storm below flashes through the clouds under your feet.

Where a place has one (`Atmosphere.aurora`), an aurora the red of blood hangs in its sky (`auroraOver` in
`SkyDome.ts`): two sheets of curtain folding high overhead at different paces, their
hems brightest, rays shimmering up through them, brightening and dying away stretch by stretch. It
reads its strength from the sky's map, so it fades in and out at the borders of the place.

That aurora lets go of balls of fire (`Fireballs.ts`), a sky full of them, slow and trailing flame, all falling far off in
**the direction of the exit**. They are one instanced draw at the far side of the view, added to the sky's light without
touching its opacity, so the clouds close over them. **None falls at first**: they set out one after another the longer
somebody walks under the aurora (`gathers`), and stay small and far off. `fireballConfig` holds how many, how slow and how wide.

The barren winter's aurora is another (`polarAurora`): green curtains hemmed in violet, shown only as brightly as the
weather's `aurora` (`u_polarAurora`), so it comes and goes with the `northernLights`.

A place can give its shadows a colour of their own while its lights stay white (`grade.shade` in
`types/zones.ts`). The pool halls sink into olive-green in their corners, and the night pools into olive murk.
A wing done out in another finish may carry its own grade, and the air blends it through the doorways like any
other place's, so the offices turn from one yellow to another from building to building.

The eye also copes with glare and with the dark. It meters the view itself, centre-weighted. Where a place is
brighter than comfortable even at its own exposure, as a white-tiled pool hall under a skylight is, it stops
down part of the way, quickly, and opens again slowly (`eyeConfig` in `EyeAdaptation.ts`). Where the view
is nearly black, as between a cave's lamps or in a wing whose power has failed, it opens a little beyond
the place's exposure (`dusk`, `widest`). The rock and the walls come out of the black, and the place still
reads as dark.

In the summer of La Florida (`u_summer`, set by `App` in any room of that estate) the eye bears two thirds more glare before it
stops down, so white walls blaze, the land is seen further out before the air takes it (`summer` in `standInMaterial.ts`), and hills
stand along the horizon (`farHills.ts`).

Two more rules keep bright surfaces from blinding:

- bloom spreads only the light above its threshold, so a lamp or a glint halos but a bright floor does not
  veil the view;
- the light a pool throws up onto its ceiling and walls is its lamps' light spread over the water, seen
  through the water's view factor, so a big pool is no brighter overhead than a small one.

**What stands near a surface throws its colour on it** (`withBounce` in `AmbientOcclusion.ts`): the floor under a red chair
turns red, and the foot of a white wall takes the green of the carpet. The light field bounces light too, but in cells of a metre
or two. This is the last metre, worked out for each pixel:

- each look for what shuts light out also remembers where the highest of it stood, and reads its colour there once;
- how pale a surface is and how much light falls on it are not known apart, only its colour. So what comes back is counted
  against the two colours together, and **nothing comes out brighter than it was drawn**;
- it knows only what is in the view, so a colour thrown from outside it goes as the thing leaves the picture.

Floors share one planar reflection, and only the nearest ceiling fixtures get point lights. A lamp keeps
its point light until another clearly outranks it, and fades as it gains or loses one (`lampHandover` in
`FixtureLights.ts`, `shared/heldSlots.ts`), so a room never turns lit or dark at a stroke as you walk. The mirror
shows the next room or two and nothing too small for its distance, with the hazed sky beyond, but every lamp
(`reflectionCut` in `PlanarReflection.ts`), and none of the ferns, which are too
small and low (`unmirrored` on a material). So it costs a fraction of the view rather than a second one.

**The mirror is sharp where a thing meets the floor and softer the higher it stands**, as light scattered by a rough floor is
(`materials/nodes/floorMirror.ts`):

- solid surfaces drawn in the mirror write into alpha what share of the way from the eye past the floor lies beyond it, which the
  height of the thing and the height of the eye tell between them;
- the floor reads that first, a little sharper than it means to blur, then reads the mirror as many levels sharper as it says;
- bumps in the floor shift the mirror by the same share, so a chair's feet meet their own reflection;
- what is see-through, and the sky, count as endlessly far off. **Any new solid material the mirror shows ends in
  `mirroredAlpha`**, or it is blurred as the sky is.

Looking-glasses show their room as a dream would: soft, a beat late, and with no one in them, but once (`world/AGENTS.md` § The one in the looking-glass). A material
with `mirror` shows the room round the nearest mirror, seen from a point out in front of it in six small views
(`MirrorProbe.ts`, `mirrorTexels` in `quality.ts`). A flat glass and the fair's bent ones read it alike:

- the reflected ray is followed to the walls of the room, taken as a box, and the view looked up there, so the
  room stands where it should in the glass as the eye moves;
- it sees 32 m, to the far wall of the next room, or an archway in a dark room would mirror as bright sky;
- one view is drawn every other frame, and only within 12 m of a mirror, under a millisecond, where a planar
  pass for each glass would draw the room a second time and could not bend;
- the capture draws only the chunks round it, and its texture is drawn into before any shader binds it:
  three.js remakes a sampled texture that is drawn into later, under shaders still bound to the old one;
- each view is drawn into a target of its own, then copied into the cube. When the window changes size, the
  floor's mirror and the lamps' small shadows are made anew, and three.js goes on drawing a still surface with
  the old ones until it is drawn into a new target, or one of a new size. So `App.resize` calls `relink`, which
  gives the captures a new target. **Whatever else draws the rooms into a target that keeps its size needs the
  same**, or every room it sees after a resize comes out as one and the same picture;
- the capture leaves the glass out, so mirrors facing each other show the wall behind the other;
- a room with glass overhead, as the club's mirrored room has, is seen from one point in its middle for all its
  glass, so walking under pane after pane never has the capture drawn anew.

Glossy surfaces mirror the room they stand in: polished marble shows the pink walls round it, a wet street the
lit windows over it. Each chunk within two of the player's is seen once, from a fixed point in its widest room
(`RoomSheens.ts`, `sheenTexels` in `quality.ts`), and laid in one atlas, sharp to soft:

- **a surface reads the capture of its own chunk, never the one round the eye**, so nothing on it changes as
  the player walks; over the line between two chunks one room's passes into the other's
  (`materials/nodes/roomSheen.ts`);
- a capture holds how the room looks against its average brightness, and the light falling on the surface says
  how bright, so a dark room beside a lit one stays dark and a power cut dims both;
- it is drawn under the lamps nearest its own point, burning steadily, not those nearest the player
  (`App.lampsFrom`);
- three.js brings a lamp's colour up to date once a frame, however many views the frame draws, so
  `surfaceMaterial.ts` has the lamps' nodes do so for each view. Otherwise the player's view is lit by the
  capture's lamps on every frame that draws one, and flickers;
- a capture hides the chunks far from it, as the floor's mirror does, so neither draws the sun's shadow map, which
  would miss their walls and let the sun through them (`withoutSunShadows`);
- it comes in over two seconds, once the light of its chunk is settled, and before it a surface mirrors three.js's studio. Looking-glasses have no
  texture to spare for it, and show their own capture.

What is out of focus blurs as through a lens (`LensBlur.ts`). Each point spreads into a disc, the wider the
further it is out of focus, so a lamp far behind what you look at becomes a bright disc rather than a haze
(`lensConfig`):

- the far distance is always a little soft, but for the sky, so the stars keep their points, and the open sea. Water
  writes no depth, so the lens would go by the bed under it: the sea would be smeared as far as its bed is built, and
  sharp from a line on (`sea/openWater.ts`). What stands far out in it, as the ship does, is as sharp as the water;
- eyes resting on something near see what lies well past it blurred, the sky as well;
- things close to the eye blur while it rests on something further off, and spread over the sharp things behind
  them.

The eye's one texel eases towards how near the thing in the middle of the view is (`focusConfig` in
`EyeAdaptation.ts`). It looks past what fills little of the middle, such as a railing or a leaf, so a vista stays
clear. Eyes on anything more than about 5 m off leave what is behind it as it is.

The blur is gathered at a third of the view's width and height, in four passes, and costs about 0.3 ms a frame at
1080p more than a plain blur of the distance would:

- the film grade shows the blurred picture alone where a thing is out of focus, never mixed with the sharp one,
  which would read as fog, and skips its own soft focus there;
- every pixel of the view goes into the reduced one. Leave any out, and the smallest lamps flicker as you turn.

**The view bends a little, as through the dreamer's own eye** (`DreamLens.ts`, `bentUv` in `filmGrade.ts`). The middle comes 14%
nearer and the sides curve away, which takes back some of how a wide view stretches them. Where the place turns against them it deepens
to 20%, too slowly to see:

- the film grade reads the finished picture from the bent place, so it costs no pass and no reading of its own;
- nothing past the edge of the drawn view is ever shown, so whatever asks what is in view may go on asking the camera;
- what goes by the screen rather than the view stays straight: the dark round the edges, the fringes and the grain;
- *dream lens* in the graphics menu turns it off (`PictureSettings.lens`).

**The player can turn blur off** in the graphics menu (`ui/GraphicsMenu.ts`, `PictureSettings.blur`). Then neither what is
out of focus nor the edges of the view go soft, and there are no colour fringes. `sharpLens` still makes the small copy of
the view that the glow and `Arrivals.ts` read. The game has no motion blur; the eye's focus, easing as the view turns, is what
can look like it.

**No picture is left with steps along its edges unless the player asks for it** (`EdgeLevel` in `quality.ts`,
`PictureSettings.edges`). `samplesFor` says how many samples a pixel the scene is drawn in:

- `high` and `medium` draw in several, which keeps branches and wires whole, and lets leaves and laid ground end softly
  (`alphaToCoverage`). The samples are set as a dream opens;
- so does a phone on WebGPU even at `low`. On GitHub's Macs four samples at a phone's size cost nothing that could be
  measured, and some 35 MB. On WebGL they took a tenth to a fifth of a frame more;
- `low` draws in one elsewhere, and FXAA smooths the tone-mapped picture before the lens and the film grade, so it
  never smears their grain. It costs one more pass and one more texture the size of the view.

**No room appears in one frame** (`Arrivals.ts`). A room is built all at once, trees, lamps and all, about 45 m from
the eye, where the blur is already nearly full. In the frame it appears or goes, the lens's picture of the frame before is
kept, and what it differs in from the picture now is laid over the view and fades over `arrivalConfig.seconds`:

- **no surface is see-through for it**, so it costs nothing in the scene, and about 0.01 ms a frame while nothing comes or goes;
- **it begins between 18 and 30 m off**, so nothing near fades as a rule. A room that comes late on a slow machine, nearer than that,
  brings it as near as the room is (`arrivalConfig.reach`);
- **whatever comes or goes at a stroke counts it**: rooms, the first light in them and textures that come late, through `Strokes.note`, which hears how
  near they are, and stand-ins by `StandInRing.version`. Anything else that changes the view in one frame does the same;
- **no colour goes past the two it lies between**, the old one and the new. The difference is soft and the view sharp, so a bright
  line would run round everything new that stands against the sky;
- **the kept view is moved with the eye**, by the distances kept with it. After a leap of 3 m or more there is none;
- under WebGL 2, which has no compute passes, the views kept are drawn instead (`asideOf` in `SmallPasses.ts`).

**Nothing built is left out of the view because a room before it is not** (`world/sightLines.ts`). Rooms out of sight are not drawn, and
the sight runs on past a chunk that is not built yet. Stopped there, it left a hole behind every room that came late.

Past the built chunks, rough stand-ins carry the world
on into the haze (see [`../construction/AGENTS.md`](../construction/AGENTS.md)).

The light field (`lightField/`) bakes how every fixture's light spreads through the rooms around it, walls
casting their shadows. It then lets the light bounce once off whatever it falls on, in that surface's colour:

- light turns corners and spills through doorways into the darker hall beside a lit one;
- a burgundy carpet warms the walls above it, and green tiles tint the ceiling of a white-lit corridor;
- pale walls throw the light round a room, and bare concrete swallows most of it.

**A cell also knows which way its light comes from** (`way` in `bake.ts`), each lamp and each lit surface pulling as hard as it
is bright, and a surface takes more of the light the more it faces that way (`lightFieldOn` in `materials/nodes/air.ts`). So the
side of a wardrobe turned from the lamp falls into shade, and the relief of a wall shows:

- lamps on every side pull against one another, so light from all round is the same to every side;
- `facingShare` says how much more a surface takes that faces all of it, and how much less one turned away;
- the way lies in the upper half of the light's own texture, since a surface may read only 16 of them. Each half holds one
  layer more than it needs, a copy of the first, where the layers wrap round (`heldLayers`);
- the haze and everything else with no side to it reads the light alone (`sampleLightField`).

Its cells run on from chunk to chunk however far apart their floors lie, or a lamp's glow ends along a line, on the ground
and in the open water alike:

- layers lie by the height of the world and wrap round the texture (`lowestLayer` in `bake.ts`), so cells blend across a
  border with those as high as they are;
- what stops light is told by the floor it stands on (`lightStoppersOf` in `LightField.ts`), so both chunks tell it alike. In
  the sea only walls do, since the field knows no heights and a low rock's shadow would stand up to the surface.

The worker that draws a chunk sorts its triangles once into patches 2 m across, one for each way a face
looks, each with its area and each material's share (`surfaceSums` in `surfaces.ts`). The page lays the
materials' mean colours over them once their textures are baked (`patchesOf`, `MaterialLibrary.albedo`). A patch takes in the
lamps it faces, little from a lamp below it, since most shine down. It sends its share on only to the side
it faces, so a lit wall never lights the room behind it (`bounceConfig` in `bake.ts`). Walls are tested
once for each 2 m square of the world, not for each patch, which keeps the bake as cheap as the floor-only
bounce was. No two lamps are alike: each drifts a little warmer or greener, brighter or dimmer.
A room's mood dims or brightens all its lamps and leans them warm or cold (`design/AGENTS.md` § Moods).
A slow mood over the world makes the dark between lamps run deeper in some wings than others. How dark a
place goes where no lamp reaches is each zone's `darkness` (`types/zones.ts`). The night streets, the hotel,
the night pools and the car park sink nearly black between their lamps, while light bounces on through daylit halls. The darkness blends across borders with the rest of the air (`channels.darkness`), so a dark
wood thins into the bright land beside it rather than ending at the chunk's edge.

**A room seen from afar never changes its light at a stroke.** A chunk is lit as soon as it is built, by the
lamps and walls built around it so far, and once more when all its neighbours are, which may be only as the
player walks towards it. The second bake eases in over a few seconds (`easeSeconds` in `LightField.ts`).

Under WebGPU the GPU bakes the field (`ComputeBake.ts`), a chunk at a time, and a small pass a frame eases each
slot that has a new bake into the texture the surfaces sample. The page only packs what the bake reads
(`packing.ts`), about a millisecond a chunk, and four compute passes do the rest:

1. which fixtures each 2 m square of surfaces sees past the walls;
2. the light the patches of each square send on;
3. which fixtures and squares each metre column of cells sees;
4. the light of every cell, and its ambient fill.

**A chunk's bake is spread over three frames or more**, the first two passes, the third and the last, and nothing else is handed to the
card after one of them in the same frame (`CardShare`). The page's budget cannot tell how long the card will be at it.

Under WebGL 2, which has no compute passes that write textures, the CPU bakes the field instead (`bakeChunk`
in `bake.ts`), a few rows a frame. So does a neighbourhood too full for the GPU's buffers (`packingCapacity`).
**The two bakes match byte for byte.** A change to one is made to the other, then checked by baking a chunk
both ways in the browser and comparing the texels.

**Whatever lights a place has a source in it.** Fill that comes from nowhere is what makes a render look like one, so there is
next to none under a roof, about a twentieth of the light in the middling room:

- three.js's studio lights no surface. It is only what a gloss mirrors before its room is captured, as brightly as light falls there;
- lamps hardly lift the fill of their zone (`ambientTerms` in `bake.ts`). What reaches a corner has bounced there, in the
  colour of the lamps and the walls. In a pale, bright hall it goes on from wall to wall (`bouncesAgain`), and in a dark place
  it stops at the first, so `darkness` says how much of a room its lamps can fill;
- out of doors the fill is the sky's own (`hemisphere`, and `environment` for how strongly it glows besides). Lamps add nothing to it;
- **a room that comes out too dark needs a lamp or a window**, not more `hemisphere`. A glasshouse is the exception: its fill is the sky
  through the glass.

A place sunk between walls, such as a slot canyon, gets little of the sky down to its floor: its fill
grows from faint on the sand to full at the rim (`skyRim` on a chunk, `sunkenFill` in `bake.ts`).

A sunbeam under a skylight slants, and stops at the walls round its room (`Beam.within`), so it never hangs in
the room next door. The walls on the chunk's edges always stop it, and a line of walls inside the chunk does
where it closes at least half of the beam's width (`construction/beamWalls.ts`).

The floor's mirror lies in one plane at a time: the floor of the chunk the player is in, even from a stair high
over it (`App.followLevel`). It fades out of one plane before it fades into the next. **In a room with dark water
standing in it, the plane is the water's** (`mirrorLevel`), and the mirror reaches the length of a tunnel and leaves out the sky, which would
show through every floor it cannot draw. **Whatever reads the mirror
must be `reflective` in `MaterialLibrary.roleOf`**, glass floors too: the mirror's own camera leaves those out, as
WebGPU refuses to draw a picture that reads itself.

Sunbeams down into the canyons are cut by the sun itself. A shadowed beam (`addShadowedSunShaft`) leans
along the sun from the canyon's rim and is ray-marched through the sun's own shadow map (`sunlit` in
`materials/nodes/sunlit.ts`), so the rock it passes shapes it and it lights only what the sun reaches.
It takes the colour and the strength of the hour (`u_hourSun`), so by night the same beam is the moon's. It throws no spot or
fill of its own, and is not drawn at all beyond 32 m.

### The parted light

By day the whole sky is a little out of its own colour, as if a prism nobody can see hung high up in it and parted the light
of the sun (`partedLight` in `prism.ts`). It is the only rainbow under the open sky, so no room raises one:

- **No edge may show between two colours.** They take a good part of the sky to run through once, swell out of line and wander
  over minutes. They pull the sky towards a colour and leave it as bright as it was.
- It asks nothing of a zone. It goes by how strongly the sun shines there, so night and the moon have none.
- A lid of cloud or a mist keeps most of it out. It gives out towards the horizon, where the land pales into haze that has none of it.

### The evening sky

As the sun goes down the sky takes fire on its side (`eveningSky.ts`), by the `glow`, `blush`, `rays` and `wisps` of the hour
(`HourLight` in `design/hours.ts`):

- **It has a side.** It is yellow where the sun goes down, orange along the horizon either way, red and pink over that, and
  violet overhead. Over the far horizon lies a band of rose. So the haze of the hour itself stays dark and cool.
- **The haze takes it on** (`glowInHaze`), before the sky, the surfaces and the sea alike. Anything new that fades to the
  colour of the horizon adds `afterglow` too, or it stands grey against the fire.
- **Rays fan out from the sun over the whole sky**, brighter and darker by turns, turn slowly, and draw together again
  opposite it. Once it has gone they rise from under the horizon. They are drawn, not cast: no cloud there cuts them.
- **Thin high cloud comes out for the evening** in clear weather too, combed and rippled, and all cloud is lit from beneath.
- **The sun swells, flattens and reddens** as it sinks (`sunLook` in `SkyDome.ts`), and burns through haze that would hide it at noon.
- Any open air catches the low sun a little (`openAirCatches` in `AtmosphereRig.ts`), so trunks and pylons cut it into shafts.

By day and by night it costs next to nothing: the bands, the rays and the high cloud are worked out only while there are any.

In the botanical gardens the air itself catches the sun (`Atmosphere.sunShafts`). `SunShafts` marches every pixel from the
eye to what it shows, up to 40 m, and the air glows wherever the sun's shadow map lets the sun through, most of all
towards the sun.

- Nothing is placed by hand: a window bar, a slat or a leaf cuts the light because it casts a shadow. So **what should
  cut it must cast one**, as the big leaves do (`houseLeaf` in `catalog/gardenMaterials.ts`), and glass casts none.
- It is drawn at half the view's size, in `shaftSteps` steps a pixel by the quality, and costs about a millisecond.
  Where no air catches the sun it is not drawn.

Some light falls in shapes no point light can make. `SpotLights` hands the surface shader the nearest of
these spots each frame (`types/lights.ts`, `materials/nodes/spots.ts`):

- **Shafts**: sunlight or moonlight through a skylight lands in a sharp patch, barred by the glazing,
  blurring the further it falls, down into a pool's basin.
- **Windows**: day through a stained window lands on floor, walls and figures as the window's own panes and
  tracery, in its own colours (`materials/nodes/stainedLight.ts`, `ChunkContext.addWindowLight`). The dusty air
  before it glows with the same pattern (`materials/windowBeamMaterial.ts`), marched in a few steps, thinner for
  larger windows, and gone beyond 44 m. The shafts cost about 6 to 8 ms a frame at 1080p on a laptop in rooms
  that are all window, so measure before adding steps.
- **Cones**: a hooded lamp (a street lamp, a bulb over a back door) throws a pool of light with a soft rim.
- **Floods**: a work floodlight aimed at the rock of a cave throws a soft-edged patch where it lands, and
  the lit patch glows back into the chamber as a fixture of the light field (`addFloodlight`). Drips and
  dust show faintly where they cross its beam. One that is `hooded` spills nothing outside its beam, so only the pixels in it
  pay for the walk through the walls: use it wherever a room has more than one, as the works do.
- **Doorways**: through the door between a hallway of home and the dream falls the light of the place beyond, a hooded
  flood in the colour of its sky, sun and lamps at this hour, under its weather (`DoorwayLight.ts`). It grows as the
  door opens and is gone when it shuts. It would light the wall outside as well, so it is there only for someone in the
  hallway, who cannot see that wall.
- **Pools**: the lamps under the water light the basin, the water swallowing red first. The water throws a
  rippling net of light up onto the ceiling and the walls near it, from its own lamps and from the room's
  light falling on it. Finding whether a wall stands between is the dear part, so **a surface asks only once it knows
  there is light worth throwing** (`leastThrown` in `materials/nodes/spots.ts`). Ponds in the open would otherwise cost
  half a frame, for light nobody sees.
- **Lava**: a pool of lava lights the rock over it and round it in patches that drag along with the lava, hot where it wells
  up and a dull red where it has crusted over (`ChunkContext.addLavaLight`). The higher up a wall, the further out over
  the lava its light comes from. High over the pool the patches run together. No power failure puts it out.
- **Lustres**: a great candelabra throws a figure over the walls, ceiling and floor of its room, worked out from the way each
  surface lies from it, with no texture (`ChunkContext.addLustre`, `lustreFigures` in `types/lights.ts`): the `star` its arms
  cut, the `prisms` of its glass, the `lace` of pierced gilt, or the lapping arcs of `candles`. It gives only the figure, so the room needs
  lamps as well, and the fainter those are the clearer it reads. It stops at the walls of its room (`within`), since light that
  passes over head height is not stopped by the map of the walls.
- **Fans**: a ventilation fan with a lamp behind it glows between its turning blades
  (`construction/elements/fans.ts`, placed by `design/dressing.ts`). Their shadows sweep slowly round the
  floor, walls and ceiling in front, dimming the room's own light too, so they read even in a lit room. They
  turn up in the back-of-house, the car park, the megastructure, the concrete halls, the alleys and a few
  others.

**A surface goes only through the spots that may light the ground it stands over.** A map of 2 m squares round the player
(`spotGround`) holds a bit for each spot in every square its light may fall on. The footprints in `spotGround.ts` mirror the
limits each kind has in `nodes/spots.ts`, so **a change to one changes the other**: a footprint too wide only costs time,
and one too narrow cuts the light off along a straight line. `tests/spotGround.test.ts` holds them together. In a hall of the
works or the cathedral this takes a fifth to a quarter off the drawing of the view.

Lamps light only their own rooms. A top-down map of the walls around the player (`occlusionConfig` in
`lightField/LightField.ts`, filled as each chunk's light is baked) stops every fixture's point light and
every spot at the walls between it and the surface it would light. So the pool in the hall next door never
ripples on the bedroom ceiling. Walls (`Collider.wall`) and solids known to stand above head height, such as
columns, stop the light, in the light field's bake as well (`castsLightShadow`). Furniture lets it past, so a
bed or a desk never casts a room-sized shadow in the map. The two strongest lamps throw theirs themselves (`LampShadows.ts`, below).

Point lights read that map once a texel, not once a pixel. `PointReach.ts` marches it outward from each
lamp (`wallsBetween` in `materials/nodes/walls.ts`) into a tile as wide as the lamp reaches, and every surface looks its
light up there. It does so again only when a lamp moves or reaches further, or a chunk's walls enter the map, so anything
new that changes either has to say so (`LightField.wallChanges`). It also packs the lamps into `u_lamps`, `lampCount` at most, which surfaces
shade in one loop as far as the last that burns (`u_lampsLit`). The sun is the scene's only three.js light, and **another added to the scene would be shaded as
a second sun**.

Furniture casts small shadows of its own under the lamps that light the view (`ContactShadows.ts`): on the
floor along the foot of a partition, under a chair, beside a bed. Each frame a ray from every pixel walks
about a metre towards each of the three lamps that light the view most, through that frame's depth:

- whatever it passes behind shades the pixel, fully right against the surface and less further along;
- the next frame's surfaces read the shadow where they stood in this one, and dim that lamp's light;
- **they take as much from the light field as that lamp gave it there** (`fillThrough` in `materials/nodes/contactShade.ts`), since
  the field lets furniture pass. What other lamps gave, and what bounced, stays. So a shadow is deep in a room with one lamp and
  faint under a ceiling full of them. It works the lamp's share out as the bake does (`fieldFalloff`, `spreadOf`, `gain`), so **a
  change to how the field spreads a lamp's light is made there too**;
- a surface turned from a lamp, or hidden a frame ago, takes no shadow from it;
- they fade as they pass from one lamp to another, by the same `lampHandover` as the point lights;
- the shadows fade out between 14 and 22 m, and the `contactShadows` quality setting turns them off.

**The strongest of those lamps throw soft shadows right across their room** (`LampShadows.ts`), two of them at high and medium
quality: a chair's legs reach over the floor, and a door frame cuts the light of the hall:

- each has a cube of the distances to what stands round it, 512 texels a side, drawn from where it burns. A surface looks back
  through a disc as wide as the light in the lamp (`bulb`), so a shadow is sharp at the foot of a chair and melts as it falls. Much wider, and the legs and
  slats of a chair melt away altogether;
- behind a wall a lamp has no light to shadow, so `PointReach` is asked first how much of it gets there;
- a cube is drawn two views a frame, and **only for a new lamp, or once something that throws a shadow came, went or moved**
  (`App.haveCastersMoved`). In a still room it costs only the looks;
- **three.js leaves out whatever has no shader ready yet, and says nothing of it.** So a view counts what it asked for against what
  was drawn, and is drawn again until nothing is missing (`mostTries` bounds it). Otherwise the first cubes of a dream stay empty;
- they are found in the same half-size pass as the small shadows, into the same mask, and the darker of the two counts. So
  nothing is darkened twice, and no surface's shader knows of them;
- they pass from lamp to lamp by `lampHandover`, and a lamp shows none before its cube is whole;
- a lamp hangs in a shade that would shut it in, so each cube begins past it, as far out as the chunk's triangles say
  (`shadowsBegin` in `construction/lampSight.ts`), and never as far as the nearest wall or table;
- what has holes cut in it, such as leaves and grilles, throws none, or its cards would stand there as boards;
- a phone draws none until somebody asks for them in the graphics menu (`lampShadowsFor` in `quality.ts`), and then only one
  lamp's. They need the contact shadows' pass, so they bring it with them.

A pixel a lamp does not reach, because it is out, out of its range or behind a wall, skips that lamp's shading altogether
(`SurfaceLightingModel.shineLamps` in `materials/surfaceMaterial.ts`), where three.js would shade every lamp at every pixel.
Where no sun comes in, or a surface has its back to it, its shadows are not looked up either (`catches`, in the same
place). `sunShadowFilter` in `sunShadows.ts` reads them with one turn a pixel, where three.js turns each of its five
reads. **The sun is still the first light shaded, and never within an `If`**: three.js works out there what every later
light shares, so the lamps would go unlit wherever the sun does not shine.

The dark that follows the player (`world/AGENTS.md` § The dark that follows) is a line across the world,
`u_followingDark`, with nothing lit behind it. The dead lamps give no point light or spot (`App.suppliedAt`), and
`leftByDark` (`materials/nodes/followingDark.ts`) takes what light is left from everything drawn there:

- it is the last thing done to a surface, a glow and each stretch of the haze, in `applyAtmosphericFog`, so the
  light field, daylight, reflections and glowing lamps all go dark together;
- **whatever is drawn without that haze calls `leftByDark` itself**, as beams, volumes, particles and the sky do;
- it is always in the shaders, at strength 0, so none compiles as it comes;
- **only the statue's eyes shine through it** (`shinesInTheDark` on `HazedMaterial`), dimmed by the haze alone;
- the rooms' sheens are captured without it, since a capture is kept (`App.lampsFrom`).

Caught, the picture goes black in the grade (`blackout`), as it does for each blink in which the statue moves while the dark
comes for it (`world/TakenByDark.ts`).

One lamp may be dim near the bench where the statue keeps a place (`TiredLamp.ts`, `world/AGENTS.md` § The empty
place). `u_tiredLamp` says where its light is and how much is left of it, and only glowing things read it
(`materials/nodes/tiredLamp.ts`): the glass within a metre of the light, and the cone of air under it. Its point light
and spot dim with it (`App.liftAt`). A lamp with another close by, as in a strip of them, is never chosen, for half of
it would stay lit. As the room warms, the lamps near the bench turn amber and brighten (`LampSway` in
`FixtureLights.ts`), the light field fills the room more (`u_lightFieldStrength`), and the grade's tint warms.

## Water

The pools' water round the player is simulated on the GPU (`WaterSurface.ts`), in a window of 6 cm texels
about 15 m across that follows the player (`waterSurfaceConfig`, `waterTexels` in `quality.ts`):

- a fall into a pool punches a hole that closes into a jet, then throws a train of rings, long ones running
  ahead of short ones, as on real water;
- the rings glance off the pool's walls and steps, cross one another and die away over a few seconds;
- a body wading pushes a bow wave ahead and leaves a hollow and a wake behind, out of the water itself;
- each leg shoving through leaves a hollow of its own, wider and deeper the deeper the water, and the water closes
  over the place a body heaves itself out of;
- foam gathers where the water is struck hard or crests steeply, and thins over a few seconds.

It stays cheap:

- each step is one pass over the window, and texels off the water skip it;
- waves of wavenumber k run at frequency sqrt(g k) from a small fitted kernel (`waveKernel`, after
  Tessendorf's iWave), and walls are wherever the mask, laid from the chunks' floor regions, holds no water;
- a last pass lays the slope, height and foam into a filtered texture, which the water, the caustics beneath
  and toys afloat read once a pixel (`materials/nodes/waterDisturbance.ts`);
- water left alone for `quietSeconds` is no longer stepped, and a window with no pool in it costs nothing.

`WaterRipples.ts` turns feet, falls and drips into dips in the water, some a moment late, such as the drops a
splash throws falling back. `WaterSpray.ts` throws a crown of drops, a jet and a mist out of the water where
something falls in, or a little where a foot kicks through the shallows. Each droplet flies, slowed by the air,
on a path worked out in the shader.

The water itself (`materials/waterMaterial.ts`) shows the floor through it bent by its slope, and dims it along
the refracted ray down to the floor, red first. So the shallows show their floor plainly and the deep end goes
dark and blue-green. Over that lie the room's mirror, by Fresnel, and the foam.

**Dark water standing in rooms has a `film`** (`materialSpec.ts`): a skin of dust and froth on it and silt in it, all of it carried along as
the water runs. `sea/SeaRooms.ts` tells every shader how high it stands in the room in each slot of the light field and which way it
goes, and `materials/nodes/seaRooms.ts` reads that:

- the surfaces take the damp that climbs out of it, the wet it leaves as it sinks, and the net of light it throws on walls and
  ceilings (`seaOnSurface`, `lightOffSea`). Where no such water stands near, one branch on `u_seaIndoors` skips all of it.
- **Neither reads a texture.** The surfaces already read as many as WebGPU allows a shader, so both are worked out.
- its mirror goes down and up with it (`mirrorFollows` in `App.ts`).
- it falls out of doorways as one draw for all of them (`sea/SeaSpills.ts`, `materials/seaSpillMaterial.ts`).

To show what is under it, the view so far is copied before the first water is drawn, which stops the pass and starts it
again: half a millisecond, whatever the water covers. While hills, walls or trees hide all the water in the frame, only
one frame in eight is stopped (`ViewUnderWater` in `materials/nodes/viewUnderWater.ts`). The graphics card counts what
shows of each water, and that is known a few frames later. **A water surface is never drawn twice in a frame**
(`forceSinglePass`), or it asks for more counts than three.js keeps, and the whole frame is lost.

## The skyline of the works

Two things stand over the works, and neither belongs to a chunk. Both are drawn with the pieces in `skylinePlant.ts`:

- **The organs on the roofs** (`Skyline.ts`, `design/roofChimneys.ts`) stand as far out as the stand-ins do, over rooms built
  and rooms stood in for alike, so nothing about them changes as one gives way to the other. They are six draws: storeys,
  chimneys and ranks of pipes, all instanced, one for the smoke and two for the fires, which leap to two different times.
- **The cathedrals past them** (`ChimneyCathedrals.ts`, `design/chimneyCathedrals.ts`) belong to the sky. They stay as far off
  however long the walk, and come out of the sky over a few seconds as the works begin. They are seven draws, and cost about
  1.5 ms at 1080p, all of it in their pixels.

How they are seen:

- **Through the air of the open sky** they stand against (`throughOpenAir`), never that of the dark halls under them. The
  haze thins with height, so they stand dark against the clouds. **The cathedrals keep more of it than the roofs do**
  (`haze`): whatever is further off must be the paler, or the plain stand-ins before it show as white slabs.
- **The clouds take their tops** raggedly (`belowClouds`), and drift across them. What is gone is discarded, so that it hides
  nothing behind it.
- **The cathedrals lie past the far plane**, so each corner keeps its place on the screen but is drawn as deep as if it lay
  just short of it (`drawnFarOff`). Two faces of theirs less than two metres apart may flicker.
- **None stands in the sea** (`givesWay`): once it is in view, the cathedrals on its side go. Their pieces are then left out of the
  draw (`leaveOut`), since what the shader discards costs its pixels all the same and hides nothing behind it.
- **What burns in them glows by its albedo** (`glows`), as they are lit by the sky alone.
- **Shaders compile off the frame** before anything shows (`Unveiler`), and the cathedrals are laid a step to a frame.
- **Only what is in view is drawn** (`PlantInstances.ts`). They stand all round the eye, some 1.8 million triangles, so each
  piece is tested against the four sides of the view before every draw. Never test how far off it is, since the cathedrals lie past the
  far plane, and keep the pieces in order, since the clouds make some of them half seen through.
- **Corners alike are told once** (`welded`), as in the rooms. Without either, their corners alone cost the works 1.6 ms.
- **Only the main camera draws them.** Nothing of them collides, lights a room or throws a shadow.

## Measuring

**Light must not depend on where the eye stands.** To check it, hold the view still and move only the position
that picks the lamps and captures: any patch of the view that changes brightness at a stroke is a fault.

**A surface's shader is priced by the most it ever holds at once**, at every pixel, even in a branch no pixel takes. So
work out what needs much, such as the spots, before the results of the rest pile up, and write what is done several
times over once, in a loop. Leave a part out and time the scene to find what crosses the line. The smog of the
works costs a forest without any a tenth of its view, most of it for the length of the code in a branch nothing takes.

**A loop's empty turns are not free either.** Hand the shader how many there are to go through, as `u_lampsLit` does:
going through every lamp with none lit took a tenth of the view outdoors.

**A pass costs the GPU about 0.05 ms to begin, however little it draws**, and a tiny one more, since it keeps only a
corner of the GPU busy: the lens's 64×36 tiles took 0.22 ms. So chain small passes in `SmallPasses.ts`, which works the
same ones out, to the last bit, in one compute call. The bloom takes half the time there, and the lens a third. The
ambient occlusion gains nothing by it, since its passes are long enough to be worth beginning.

**three.js makes a drawn texture's mipmaps in a pass for each level and side**: nine for the floor's mirror every frame,
about 0.5 ms, and over forty at once for a cube. `SmallerCopies.ts` makes the same ones in one compute call for under
0.1 ms. Give one to any texture that is drawn into again and again and read at more than one level.

**three.js works a shared value out where it is first named.** When that is within an `If` or a loop, what comes after
it reads nothing, or starts over at every turn, and the light this loses looks like speed. Name such a value before the
branch, as `direct` in `surfaceMaterial.ts` does with the totals of the light, and compare the pictures.

**A `Fn` with a layout is a shader function of its own**, and cannot read a texture. Leave the layout off one that does.

A surface may read 16 textures, the most every GPU promises, and 16 samplers, and one of the beach's reads all of them. The
haze grid is a seventeenth, asked for only where the GPU has room (`hazeGridLimits`). A material that passes the limit
silently fails to draw, with only an error in the console, so read the console after adding one.

Measure in headless Chrome on the real GPU (`--use-angle=metal`, see the `view-in-game` skill). Timings on a
busy machine swing by half, so count rather than time where you can:

- **Count draws**: wrap the draw calls in an init script, and key them by the target bound to split passes.
- **Pure CPU** is the time of a frame at 320×180, where the pixel work vanishes. At full size the GPU's work
  shows up wherever drawing starts, in whichever pass blocks first.
- **Find freezes with vsync on.** With it off the GPU's queue stays full, and uploads block for hundreds of
  milliseconds that a player never meets. Wrap the device's pipeline creation to see a shader compiled
  mid-frame.
- **GPU timestamps mean nothing** of a whole frame in headless Chrome on this hardware: every pass reads the same. They do
  tell for one pass recorded and played again by itself, with Dawn's `timestamp_quantization` off. Always time the same
  build twice beside the others: what those two differ by is what the numbers are worth.
- **Compare pictures as well as timings**: a surface that has lost a light is faster too. Give both builds the same
  weather, the same clock and the same seconds of game time to settle, not the same number of frames. Two pictures
  of one build then differ by almost nothing.
- **When no mesh explains a slow place, compare its uniforms** with those of a fast one (`App.shared`), and take away what
  differs a piece at a time: surfaces share one shader, so what makes each pixel dear is often a branch the place turns on.
- **Never compare two renderers in one page**: a second canvas slows the first. Compare two servers back to
  back from the same `?view=`.
- **`?view=` lifts every per-frame budget**, so measure streaming stalls without it, walking the player from
  a script.
