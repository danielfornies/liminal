# src/rendering: light and air

How the world is lit and what hangs in its air. Each zone's `atmosphere` (`types/zones.ts`) says what its
place looks like. This directory blends those looks across borders and draws them. The surface node
materials that read all of it are in [`../materials/AGENTS.md`](../materials/AGENTS.md).

| Path | What it holds |
| --- | --- |
| `atmosphere/`, `AtmosphereRig.ts`, `SkyDome.ts` | The atmosphere map that blends every zone's sky, fill, sun, fog and zenith round the player |
| `structureBeyond.ts` | The endless structure a place may have where its sky would be |
| `cityBeyond.ts` | The city without end that stands over the neon rain's roofs |
| `rayStructure.ts` | What both walk their rays with: cells, boxes and softened bands |
| `EyeAdaptation.ts`, `PostProcessing.ts`, `filmGrade.ts`, `BeneathWave.ts`, `wreckage.ts` | Exposure, the eye's focus, glare, bloom, grade, heat shimmer, the dark of dread, and what is seen under the great wave |
| `farWayLook.ts` | How the ways over the clouds pale, sink into the cloud and thin away in the distance |
| `AmbientOcclusion.ts` | How corners and the feet of things darken, found from the view's depth |
| `bloom.ts` | The halos round what is bright |
| `HazeGrid.ts` | The haze of a view, marched once for all that is drawn in it |
| `SmallPasses.ts` | A chain of small passes over the view, worked out in one compute pass on WebGPU |
| `Arrivals.ts` | Rooms built or taken down coming and going slowly, in the lens's picture |
| `Strokes.ts` | Counts what comes or goes in a single frame, and how near, for `Arrivals.ts` |
| `LensBlur.ts` | What is out of focus blurring as through a lens: the far distance, what lies behind a near thing the eyes rest on, and what is close to the eye |
| `CloudNoise.ts`, `skyNoise.ts` | The noise the sea of cloud and the storm clouds are made of, baked a little a frame, and the flat noise the sky's own clouds, aurora and moon read |
| `CloudSea.ts`, `landBelow.ts` | The sea of cloud marched through the view, and the hills and mountains far below it |
| `SunShafts.ts`, `halfView.ts` | Shafts of low sun hanging in the air, cut by what stands in its way, and how a veil drawn at half the view's size is laid back over it |
| `lightField/` | Baked spread of every fixture's light through the rooms, with one bounce off every surface, and the wall map that stops it |
| `FixtureLights.ts`, `SpotLights.ts` | Point lights for the nearest fixtures, and light in shapes: shafts, cones, pools and fans |
| `spotGround.ts` | Where on the ground each spot's light may fall, so a surface goes only through those that may reach it |
| `PointReach.ts` | The point lights as the surfaces read them, and how far each gets past the walls, drawn into a tile around the lamp whenever a lamp or the walls change |
| `ContactShadows.ts` | The small shadows furniture throws under the lamps that light the view, found in each frame's depth |
| `PlanarReflection.ts` | The floor's one shared reflection |
| `MirrorProbe.ts` | The room the looking-glasses show |
| `RoomSheens.ts` | How each room looks to its own glossy surfaces, seen once from a fixed point in it |
| `RoomCapture.ts` | Six low views of the world round a point, which both of those draw |
| `SmallerCopies.ts` | The mirror's and the captures' ever smaller copies, worked out in one compute call on WebGPU |
| `WaterSurface.ts`, `WaterRipples.ts`, `WaterSpray.ts` | The pools' water simulated round the player, what strikes it, and the spray a splash throws up |
| `sea/` | The sea out to the horizon: its swell and breakers, the chart of its shore, what swims far off in it and what sifts down through it; and, indoors, the rooms it stands in and the doorways it falls out by |
| `eveningSky.ts` | What a low sun does to the sky: the fire along the horizon, the red and pink over it, the rays, and the high cloud lit from beneath |
| `DayClock.ts` | Moves the sun and the moon through the dream's hours and hands the light of each to every shader (`design/AGENTS.md` § The hours) |
| `weather/` | Wind, the weather laid over the air, storm clouds, lightning and its bolts, particles, the cover map, rain splashes, pool mist, swinging lamps |
| `Skyline.ts`, `ChimneyCathedrals.ts`, `skylinePlant.ts`, `PlantInstances.ts` | The organs of chimneys on the roofs of the works, the cathedrals of them past those, and what both are drawn with |
| `Glimpse.ts` | The figure at the edge of sight |
| `VigilChairs.ts` | The chairs that come to stand round a bed while somebody sleeps in it (`design/AGENTS.md` § Asleep in the dream), outside any chunk |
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
| `FramePace.ts` | Fits each frame to the machine by how long its frames take: how much of the work that can wait it has time for, and how sharp a picture it keeps up with |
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
   the haze hides;
4. where a place has one, the sea of cloud and the land far below it (`CloudSea.ts`, see Light and air);
5. where a place's air catches the sun, its shafts (`SunShafts.ts`, see Light and air);
6. the eye stopping down against glare or opening in the dark (`EyeAdaptation.ts`), metered from the
   frame before;
7. bloom of the light above a soft knee (`bloom.ts`), gathered at half the picture's size, then tone mapping;
8. what is out of focus blurred (`LensBlur.ts`), unless the player has turned blur off, then the film grade (`filmGrade.ts`), with what is new far off coming in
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
- a chunk is shown before its shaders are ready only once the player is about to step into it (`urgentMeters` in
  `world/ChunkStreamer.ts`). Until then its stand-in shows, however late it is, so a stand-in must bear being seen from near;
- what comes and goes with the weather is hidden then, so it is compiled apart (`WeatherRig.meshes`), and the cover map is
  drawn once behind the title. The first rain froze WebGL for half a second without either;
- three.js compiles one scene at a time, so warmings take turns, the room the player is nearest to first, and between its steps it leaves its own
  target bound: each frame starts by binding the screen again.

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
a cave or a room counts for next to nothing beside open air (`channels.skyShare`), or it stands in the sky as a dark column. So does a slot canyon, all crack (`sky.share`). Unlike
skies run into one another over `skyBlend.colour` metres. Rooms far from any open air keep the sky of their own place, for
their skylights. How low the haze lies before the sky goes by the air at the eye, one way for the whole sky (`hazeBefore` in
`SkyDome.ts`): read out along each ray, its steep threshold draws an edge up the sky where a clear place meets a dull one.

**The sun and the moon move every frame, and their shadows follow in steps** too small to see (`shadowStep` in
`DayClock.ts`), one to three a second, as each redraw costs a few milliseconds. The shadows keep the light they were drawn
under until the next. Where the light has to come from elsewhere altogether, as on the way from a desert at night into a
canyon that keeps no hours, it dims for a moment as behind a cloud and moves while it is out (`follow`).

**Leaves throw their shadows only near the player** (`shadeNearby` in `world/nearby.ts`, `castShadow: 'near'` on a material).
Only those of the gardens and glasshouses throw any: thousands of cards with holes in them, which the sun's shadows would
otherwise draw for every room there is.

Where a place has one (`Atmosphere.beyond`), an endless structure stands in place of its sky
(`structureBeyond.ts`):

- storeys of slab and colossal towers go on overhead, underfoot and past the last stand-in, each storey of
  a tower its own width, so they step in and overhang as they climb;
- spires hang from its slabs or stand on them, and some columns are wells with no slab at any storey;
- its towers are laid in bands of slit windows, ledges, louvres and translucent glazing, with risers of light
  up them, red lamps up the spires and cables hung with lamps from one to the next;
- its lights carry further through the haze than the walls they are set in, and soften as they go (`haze`),
  so far towers are lost while their windows still glow; far below they merge into sheets of light, like a
  city under cloud seen from a plane (`lightsBelow`);
- it grows paler the higher it climbs, towards a light far overhead that nothing reaches, and a ray that
  meets nothing ends in that light, or in the dark below;
- it is darker than the haze, so it stands out of it near by and melts into it far off;
- each ray walks its bays one at a time and stops at the first face, so it costs only where it shows.

The megastructure has one: it shows through the roofs its halls cut open and down the voids with no bottom.

Over the neon rain (`Atmosphere.cityBeyond`) a city goes on up, laid over the sky before the structure (`cityBeyond.ts`):

- towers stacked in tiers of 62 m, each tier a width of its own, half of them with no end, and skyways slung from one to the next;
- over two districts in five, a megablock whose underside is the sky: ribs with neon along them, lit bays, red lamps beating
  and pictures lying face down, with wells left open through it;
- windows, neon at the edges, signs of characters and pictures as big as houses on its walls, which move and fail as those
  in the street do;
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
  `overSky` lowers it by what it hides, and the pass reads from what is left how much sky shows through;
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

Two more rules keep bright surfaces from blinding:

- bloom spreads only the light above its threshold, so a lamp or a glint halos but a bright floor does not
  veil the view;
- the light a pool throws up onto its ceiling and walls is its lamps' light spread over the water, seen
  through the water's view factor, so a big pool is no brighter overhead than a small one.

Floors share one planar reflection, and only the nearest ceiling fixtures get point lights. A lamp keeps
its point light until another clearly outranks it, and fades as it gains or loses one (`lampHandover` in
`FixtureLights.ts`, `shared/heldSlots.ts`), so a room never turns lit or dark at a stroke as you walk. The mirror
shows the next room or two and nothing too small for its distance, with the hazed sky beyond, but every lamp
(`reflectionCut` in `PlanarReflection.ts`), and none of the ferns, which are too
small and low (`unmirrored` on a material). So it costs a fraction of the view rather than a second one.

Looking-glasses show their room as a dream would: soft, a beat late, and with no one in them, but once (`design/AGENTS.md` § The one in the looking-glass). A material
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

**The player can turn blur off** in the graphics menu (`ui/GraphicsMenu.ts`, `PictureSettings.blur`). Then neither what is
out of focus nor the edges of the view go soft, and there are no colour fringes. `sharpLens` still makes the small copy of
the view that the glow and `Arrivals.ts` read. The game has no motion blur; the eye's focus, easing as the view turns, is what
can look like it.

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
the night pools and the car park sink nearly black between their lamps, while daylit halls keep most of
their fill. The darkness blends across borders with the rest of the air (`channels.darkness`), so a dark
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

Under WebGL 2, which has no compute passes that write textures, the CPU bakes the field instead (`bakeChunk`
in `bake.ts`), a few rows a frame. So does a neighbourhood too full for the GPU's buffers (`packingCapacity`).
**The two bakes match byte for byte.** A change to one is made to the other, then checked by baking a chunk
both ways in the browser and comparing the texels.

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
It throws no spot or fill of its own, and is not drawn at all beyond 32 m.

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
bed or a desk never casts a room-sized shadow.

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
- the next frame's surfaces read the shadow where they stood in this one, and dim both that lamp's light and
  part of the light field's fill (`contactConfig.fill`), which lets furniture pass;
- a surface turned from a lamp, or hidden a frame ago, takes no shadow from it;
- they fade as they pass from one lamp to another, by the same `lampHandover` as the point lights;
- the shadows fade out between 14 and 22 m, and the `contactShadows` quality setting turns them off.

A pixel a lamp does not reach, because it is out, out of its range or behind a wall, skips that lamp's shading altogether
(`SurfaceLightingModel.shineLamps` in `materials/surfaceMaterial.ts`), where three.js would shade every lamp at every pixel.
Where no sun comes in, or a surface has its back to it, its shadows are not looked up either (`catches`, in the same
place). `sunShadowFilter` in `sunShadows.ts` reads them with one turn a pixel, where three.js turns each of its five
reads. **The sun is still the first light shaded, and never within an `If`**: three.js works out there what every later
light shares, so the lamps would go unlit wherever the sun does not shine.

The dark that follows the player (`design/AGENTS.md` § The dark that follows) is a line across the world,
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

One lamp may be dim near the bench where the statue keeps a place (`TiredLamp.ts`, `design/AGENTS.md` § The empty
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

## The sea

The sea is one disc of water about the eye out to the horizon (`sea/Ocean.ts`, `materials/oceanMaterial.ts`), and a
medium everything under its level is seen through (`materials/nodes/sea.ts`).

- **The chart** (`SeaChart.ts`) holds how deep the sea is and how far out from the waterline each point lies, in 2 m
  texels round the player. Only the ocean's own material reads it.
- **The swell** (`swell.ts`) is worked out alike on the GPU, which draws it, and the CPU, which asks whether the sea has
  closed over the eye. Change both halves together.
- **Foam, spray and haze** share the reads of the pattern that the ripples already make (`foamAt` in
  `materials/oceanMaterial.ts`), so none of them costs a read of its own. The unevenness bends the lace of the foam, or it
  shows as a honeycomb. The harder the wind blows, the more crests turn white out on the open sea, and past
  `spindrift` metres off what it tears from them lies over the water as haze.
- **The breakers throw up spray** (`SurfSpray.ts`, `materials/surfSprayMaterial.ts`): one draw of quads, over half of them water that
  falls back at once and the rest mist that goes with the wind. Each finds a crest in the chart, in its vertices, as it was
  when the quad was thrown (`crestBy`), so whatever that asks must be asked of that moment and not of now, or spray jumps in
  the air. On a quiet day little leaves the water. It is not drawn from under the sea, or further from the surf than `reach`.
- **Under the sea** every surface and the sky are seen through `throughSea` in place of the haze: the daylight is
  swallowed with depth, red first, shafts of sun lean through it, lamps glow in it, and past the lip the bed's own
  light goes. The water also lights the bed itself, mostly from above (`litByWater`), so its shapes show under any sky,
  and it is never darker than `dimmest` in `sea/Ocean.ts`. The `sea` channel of the
  atmosphere map keeps rooms beside the sea dry below its level.
- **Down in the deep** the light goes more slowly than it would (`deep` in `seaLight`), so the bed can still be told from
  the water 80 m down. The surface is not drawn from where it can no longer be made out. A glowing thing there wants a
  luminance under 1: the eyes are wide open, and anything brighter burns out to white.
- **The water ahead is looked through in stretches that grow with distance**, so an eye that looks at open water meets the
  glow of a lamp near it as closely as one that looks at the bed.
- **Lights down in the abyss** (`Lures.ts`) come up out of the dark by whoever stands at the lip, drift and go out.
- **It is no aquarium.** Silt hangs in the water, thick by the shore and clearer further out (`murk` in `seaLight`), and
  rolls by in drifts. The water's light is greyed by it (`own` in
  `design/seaWaters.ts`). Keep the bed mostly empty and the far shapes few.
- **What the water hides is not drawn.** Chunks past `seenWithin` are left out while the eye is well under, and no room is
  captured for its sheen. That pays for the bed. `murkIn` says how much murk there is where the eye is, for the shader
  (`u_seaSky.y`) and for `seenWithin` alike, and is never less than out by the lip, so clear water costs no more than that.
  Past 16 m half the blades of the kelp are left out as well, which is most of what the bed weighs.
- **The water changes with its shore and its weather on the CPU alone** (`settleWater` and `shedLight` in `sea/Ocean.ts`, from
  `design/seaWaters.ts`): all of it is uniforms, so no shader does more for it. `u_seaLight` is the light of the day to an eye over the
  sea, as the great wave and the ship are tuned to, and what the weather lets down to an eye under it. Lightning is added to
  that without easing.
- **It is darker out to sea than back towards the shore** (`seaward` in `seaLight`), so the way down can be told by looking round.
- **Rain rings the surface from under it** (`ringsUnder` in `materials/oceanMaterial.ts`), worked out for the few metres where they show.
- **Jellyfish** (`Jellies.ts`) are one draw of light alone, in a box about the eye that comes round on itself as the specks do. Those that
  do not show are folded away to nothing, and so are the specks.
- **The surge** under the swell carries the weed, the specks in the water and the eye to and fro together (`surge` in
  `materials/nodes/sea.ts`, `rocking` in `sea/Ocean.ts`).
- **Surfaces are at the limit of 16 textures.** Never have one read the chart or the foam.
- **What swims** (`DeepShapes.ts`, its shapes in `swimmers.ts` and `whales.ts`) is a share of the light of the water behind it, so it is
  never paler than that water. Far off it is all darkness. From near, its back takes the day from above and its skin
  shows (`skinConfig`). Sharks and banks of fish come, cruise a while at the edge of sight, sheer off from the player and
  leave the water empty again (`stays` and `waits`).
  A humpback or a sperm whale comes once in a few minutes, one at a time, where the water is deep enough for it. By the lip
  all of them make off, and the water there is left to what lives past it.
- **What lives in the abyss** (`GreatThing.ts`) is drawn only for someone at the lip or past it (`design/AGENTS.md` § The sea).
  Out in the dark nothing shows it but the glow (`AbyssGlow.ts`), a light on a sphere round the eye:
  - **A shape there is the glow less what it stops** (`glow` in `deepConfig`), worked out from the same `lightAlong` as the glow
    itself, so the water between closes over it with distance. One flat colour makes a paper cut-out of it.
  - Past `lost` it is discarded: beyond the sphere it would have the glow both on it and before it.
  - Keep the shapes few, unlike in size and mostly under the edge of the bed. Two are enough.
  - **Its shape** (`leviathan.ts`) is a shark's gone wrong, put together from flat shards. Keep it all blades: smooth rounds
    and paddles make a dinosaur of it, horns a dragon, and plates all alike a machine.
  - As it strikes, its head is thrown back by half of what its jaws are open, so one goes over the eye and one under.
    Vertices with a negative `skin.y` are its lower jaw, by how far they lie from its hinge. Its two halves part as they drop.
  - Its eyes shine by themselves (`eyeshine`), so little that they are seen only as it comes (`eyes` in `deepConfig`).
- **All that swims alone shares one material**, and how each moves is in the `gait` of its mesh. The warming of a shark's
  shader so serves the whales and the great thing too, which would otherwise hold up the picture as they first come.
- **The wave that never arrives** (`Tsunami.ts`) stands across the whole horizon, as near as the walk has brought it
  (`design/greatWave.ts`). It keeps as far from the eye however anyone walks. **Nobody may see it come**: it comes nearer
  only while the player looks away or the sea is out of sight, and by less than they could swear to while they watch.
  It lies square to `WorldLayout.outToSea`, one way for a whole walk. **Never turn it by `u_seaOutward`**: that follows each
  bend of the beach underfoot, and swings whatever stands on the horizon by 50° in ten metres of walking.
- **In a creepy dream it comes in** (`fall`, from `design/waveFall.ts`): it stands nearer and steeper, its crest out over the beach, with
  only so much of the air before it as there is way left (`whole` in `waveAir`). It is the one thing that may be seen to come.
  - As it runs in it darkens, is drawn up into `fluted` black water with torrents of froth between, which pour up it (`pours`),
    and ploughs the sea up white at its foot (`boils`).
  - **Never let a pattern on it be read at a size that goes by how far off it is.** It is watched as it comes, and all of the
    pattern would slide along the face. Read each at its own size, and let one give way to the other.
  - **Its crest comes down in a barrel** (`closes`), one curve from its foot up its face, over the eye and down to the ground
    inland (`round` in `materials/tsunamiMaterial.ts`), a curtain of water falling before it. It shuts the sky out, so what is
    left of that is a slit ahead, and `light` in `world/WaveFalling.ts` dims the rest.
  - **White water runs in before it** (`sea/Breaker.ts`): fronts of foam with rags of spray torn off the top. The wave lies behind
    everything, but these stand in the place, and go over the rocks and houses one after another.
    - They write no depth, or the lens takes them to be out of focus. So their rows are drawn with the nearest last.
    - Their foam is cut from noise in three dimensions that moves with the front. Laid along their faces it smears at every fold.
  - **What falls off it round the player** is `sea/Deluge.ts`: sheets of white water, the nearest in front of the eyes. Each is
    two falls, one through the other, in heads hardly longer than they are wide: drawn out any longer, it hangs like a curtain.
  - **The tide turns** (`Tide.surge`): the level of the sea itself comes up the beach, so it is waded in and sounds like any water.
  - **Nothing far off comes in slowly while its crest comes down** (`isAtOnce` in `Arrivals.ts`). The view kept as a room is built
    would lie over the moving water, as it was a second ago, with a bright line round it.
  - Whoever it strikes sees nothing of the place after that, only `BeneathWave.ts`: a place of its own, drawn to a texture
    the film grade shows instead. It holds black water in clouds, grit and bubbles, and all of `wreckage.ts` carried round
    the eye. It is made ready as the crest begins to come down, so that nothing is compiled as it strikes.
- **It is always coming.** Its water climbs the face without a pause, faster the steeper it stands (`rush` in
  `materials/tsunamiMaterial.ts`), and swells swallowed at its foot climb with it and lift the crest as they arrive. The crest
  gives back what each lifts while the next is on its way up. Never send anything down the face: it stops the climb.
- **Its crest smokes.** The spray blown off it stands over the crest and hardly behind it: any further back, and the crest
  hides it from a shore so low down. It shines before the sun. At the foot the mist stands up in heads that climb with the
  water. All of it goes by the bay's `foam` and `ragged`, and the silent wave has none.
- **It must look as big as it is.** Keep what is drawn on it under a few hundred metres across, low in contrast and behind
  haze, the thickest along its foot. The haze thins as it comes, and small ripples and threads show from `fineFrom` metres.
  Close by, bend each pattern by its own share of noise: straight threads show as a comb, and the lace of foam as a leopard's coat.
  Broad ropes and white shapes bring it near and make a drawing of it. It is the sea's own water stood
  on end: the same ripples, and the same sky mirrored in it (`skyIn`). A ship (`FarShip.ts`)
  lies on the sea before it, for the wave to be measured by, and has a story of its own (`design/AGENTS.md` § The sea). It floats in the water and never on the wave: the
  sea cuts its hull off and mirrors it, and the haze has it as it has the sea there (`seaVeil`). It lies past the far plane,
  so its material sets how deep it lies itself (`farOff` in `materials/shipMaterial.ts`). Each of its lights is told apart by
  `lasts` in its geometry. Keep its windows few and large, or they run together from the shore.
- **Its foot runs out 1.5 times its height before it**, less the nearer it is (`apron`). Bring it nearer than that and it
  stands on the beach.
- **It keeps its own time** (`time` in `createTsunamiState`), which stands still while it is stared at off the bay where it does
  that. Everything drawn on it goes by that clock and never by `u_time`, but for the mist along its foot, which drifts on.
- **What swims in it is drawn in its water**, under the foam and bent by the ripples, high on the face where the light comes
  through, and dark against that light. Where the wave is black it is pale, or it could not be seen.
- **It takes after its bay's mood** (`WaveManner` in `design/greatWave.ts`): how fast its water climbs, how dark, glassy, foaming
  and ragged it is, how grey, and how plainly it stands out of the haze. Each is a uniform (`look` in `materials/tsunamiMaterial.ts`),
  1 being the usual, so all of them are one shader. It changes from one to another only while nobody sees it, as it comes nearer.
  However plainly it stands, its foot keeps its mist: a dark wave meets a bright sea along a cut without it.
- **Two of its manners are kept for the last shore** (`radiant` and `looming`, `design/waveAnswer.ts`). `sun` lets sunlight through
  its upper half, gold at the crest and green below, as strong as the day is. `tall` makes it higher and steeper, and never
  moves its foot.
- **The air has the wave as it has the land** (`waveAir`), by the haze and the smog on the way out as far as anything is drawn.
  In thin air it pales and still hides the clouds behind it. In thick weather it goes, and shows the sky itself, so that a roof
  lost in the same air never stands before it as a hole. Rain leaves a trace of it. Fog leaves nothing, since it comes nearer then.
- **Haze over the sea is summed along the way** (`a` of `horizonAir`), never read at one point: fog lies in banks, and one
  before the eye has the rocks white while a black wave shows through it. Water close by takes as much haze as the sand beside
  it (`nearVeil`), or foam lies dark on a white shore.
- **Nothing that belongs to the sky stands before the wave**: `u_greatWave` says which way it lies and how far it has come into
  view, and the cathedrals of chimneys give way to it.
- **Past the last stand-in the sea's disc draws the land too**, as heath and field in the haze (`landFarOff` in
  `materials/oceanMaterial.ts`), or the ground behind a beach ends in a hard line with the sky under it.
- **What runs out to the horizon fades to `horizonAir`** (`skyAir.ts`), worked out in the vertices: the sky's own colour
  there. The haze of a single point 60 m off differs from it in fog, and shows as a dark band under the sky.
- **The tide** (`Tide.ts`) draws out before a great wave: the sea sinks by up to about 5 m, slowly, and bares the
  bed. The chart holds the sea at rest, so anything that asks how deep it is, or how far out, takes `u_seaTide` off.
  Only the breakers are counted from the waterline at rest (`atRest` in `swell.ts`): counted from the edge as it draws out,
  every one of them would be thrown back at each step it takes.
- **The water in a lock is its own** (`LockWater.ts`, `materials/lockWaterMaterial.ts`). Its door shut, the sea outside is put away
  (`Ocean.lock`): `u_sea.x` is then the level in the chamber, `u_seaOutward.w` shuts out the day, and nothing past its ends is
  drawn. The surface is a real one: shallow water on a 7 cm grid, worked out on the CPU (`world/LockBasin.ts`, under 1 ms a
  frame), which finds the drain, turns, opens a whirl over it and slaps against the walls. Its ripples and foam are
  carried along by its flow. Keep the foam thin: more of it, and it reads as paint.
- **What a lock does shows on it** (`LockSigns.ts`, `materials/lockSignsMaterial.ts`): an amber lamp sweeps the walls while it
  works, a column of lights by the door goes out from the top as the water falls and leaves one green, the walls run
  wet and the pipes blow steam. All of it is drawn only from within a lock's chunk.
- **Sealed, a lock is lit by its own lamps alone** (`lampsShining` in `App.ts`), so none of its surfaces weighs those outside.
- With no sea near, `u_sea.y` is 0, every branch of this is skipped, and nothing of it is drawn.
- **Only surfaces the sea reaches know of it** (`ChunkInfo.bySea`: its own chunks and those round them). Their materials
  are made apart (`MaterialLibrary.get`), so every other place runs a shader with none of this in it. A branch never
  taken still slowed every surface by up to 1 ms a frame. From under the sea, no other chunk is drawn, nor any
  stand-in.
- Lamps glow into the water before the sky as they do before a surface (`lampsInSea`). Leave them out of one of the two
  and what stands far off shows as a cut-out.

## Weather

The air has weather of its own (`weather/`). Two zone fields set it, and both blend across borders with the
rest of the atmosphere, so rain stays outside the walls and only a little comes in at a door:

- `particles` says what drifts through the air: rain, steam, sand, dust, ash, leaves, maple leaves, fireflies, seeds,
  vapour, drips, veils of dust or embers rising off fires;
- `weather` says how windy (`wind`), how hot (`heat`) and how steamy over its pools (`mist`) it is.

Over that lies the weather of the moment (`design/AGENTS.md` § Weather), one for all the air around the
player. Every place takes as much of it as it is open to the sky (`channels.open`): all of it outside, some at
a doorway, none under a roof. Every read of the air, `atmosphereLayer` in the shaders, lays it over the
place's own (`weather/weatherAir.ts`), and the sky dome reads it too:

- overcast and storms dim the fill and the sun, darken the haze and the zenith and close the clouds in;
- fog and dust storms thicken the haze to a floor of their own, and tint it grey or brown. Mist out in the
  weather is lit by the sky as well as the lamps (`hazeGlow`), so fog in a dark wood is a pale green wall
  rather than a black one;
- the sun breaks through now and then over a place with `sunBreaks`, as the forest has, in clear weather and for
  about half a minute (`weather/sunBreaks.ts`): the sky clears a little, the ground lights in patches and the shade
  lifts. Beams of a `fleeting` material stand only then, and are not drawn at all the rest of the time;
- fog lies low as well (`groundMist`, `groundMistConfig` in `weather/weatherAir.ts`): a layer thickest at the feet,
  its top rising and sinking in billows that roll on the wind. It veils what is near, turns paler than its place,
  and lamps glow into it, before the sky (`hazeBefore` in `SkyDome.ts`) as before a wall. Surfaces and sky fog to one colour
  (`skyHaze`), so what is far melts into the sky;
- the eye opens a little as the weather takes the open air's light (`weatherExposure`), as it would under
  any grey sky, though a storm stays darker than a clear day;
- the haze lies in banks that drift on the wind, patchy in fog and dust storms, even in clear air. In fog it gathers into
  walls as well (`walls`, `fogWallConfig`), which go their own way at their own pace, so the fog never slides by all of a
  piece. Thick fog is a little brighter than thin (`fogShadeConfig`): fog of one brightness hides that it moves;
- how the fog lies is noise drawn once (`atmosphere/fogNoise.ts`) into **a layer of the atmosphere map of its own**, since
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
- in a storm, lightning (`weather/Lightning.ts`) flickers a few times a strike. Overhead it lights everything
  open round the player and the whole cloud deck, and many a strike shows as a forked bolt from the cloud to the ground
  (`weather/bolts.ts`). Far off it shows only as a glow low in the sky towards it, and the thunder comes long after
  (`audio/AGENTS.md`). Under a heavy storm the bellies of the clouds go nearly black (`brooding` in `SkyDome.ts`);
- the front of a dust storm or a blizzard (`weather/fronts.ts`) is a wall drawn in the sky alone, before anything of the
  storm is in the air: a few reads of the sky's noise a pixel while it stands, and one comparison otherwise. The front of a
  storm is a shelf of cloud instead (`shelfOf`), a lid whose torn edge slides from the horizon to overhead, paler and
  greener the deeper one looks in under it. The storm's lightning falls only on that side while it comes (`aside` in
  `weather/Lightning.ts`), and lights the shelf from within;
- the rain, snow and sand fall by the wall of haze the eye is in (`squallAt`), in what is seen and in what is heard. Heavy
  haze takes the sky's colour in front of what is far (`meltsFrom`), or things stand blue against a sky of sand;
- **storm clouds** tower over the horizon where the weather has `thunderheads` (`weather/Thunderheads.ts`):
  - they are marched as volumes, but only one tile a frame of a picture of the whole sky, which takes about a second. The
    sky passes from each picture to the next, so they boil and grow without a step, and cost it two reads a pixel;
  - the picture holds how they take the sun, the sky and lightning, not their colour, so a flash or a sunset shows on them
    at once;
  - lightning strikes in them (`strikable`), and lights them from within by their creases. **Keep that light wide rather
    than bright**, or it burns out to a white blob that hides the bolt;
  - they come up a little to one side of where the player looks (`start`), never overhead, and rain hangs under them.

Wind blows from one slowly veering heading, turned by the weather's spell, in gust fronts that travel
across the world (`weather/wind.ts`). The same function runs on the CPU, in the shaders and in the sound,
and showers come and go with it. For someone keeping still it comes round to blow along the way on (`weather/WindTurner.ts`,
`design/AGENTS.md` § Keeping still). **It always turns about the player** (`WindPivot`): turned about the world's origin, gusts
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
- **Crows** (`weather/CrowFlight.ts`) are not quite alive. They turn slowly in a column high over a sign a room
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
  `weather/WeatherRig.ts`). It is 0 where no rain falls near, and then surfaces skip all of this.
- **Sway**: foliage leans and flutters with each gust, more the higher it stands and the more exposed to the
  wind its place is (`sway`).
- **Trees** bend from their roots (`weather/treeSway.ts`): the trunk leans with the gust and rocks slowly about
  that lean, and the limbs dip the further they reach. The taller a tree, the further its crown goes and the
  slower it rocks; a stout trunk hardly gives. A forest tree is drawn inside `mesh.rooted`, which gives its
  vertices the root and height they bend by, in the channel the lamps' hooks use. Trees throw and take their
  shadows at rest, since the sun's shadows are drawn only now and then.
- **Swinging lamps**: a lamp hung on a cable or a rod leans away from the wind and swings to and fro at its
  own pendulum rate, slowly on a long cable and quickly on a short one. Indoors a draught stirs it a little.
  Its point light and its cone of light swing with it, so its pool of light slides over the floor and
  walls beneath (`weather/swing.ts`). The shader swings the lamp's batch and `FixtureLights` the light, with
  the same function and the same wind sampled at the lamp's hook.
- **Clouds** ride the wind's heading, idling in a calm and racing in a gale, a little faster over exposed
  places, and swelling slowly with the gusts. They reshape as they go: billows part and merge, and whole
  banks build and thin away. The mist banks along the horizon and the sea of cloud ride the same wind
  (`cloudConfig` in `weather/WeatherRig.ts`).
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
(`particleChannels` in `atmosphere/atmosphereBlend.ts`). The shaders read rain through `rainAt`, never a
fixed layer.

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
