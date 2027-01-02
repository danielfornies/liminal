# src/materials: surfaces and shaders

Every surface in the world is a recipe in `catalog/*.ts`, spread into one table, `materialCatalog`. Builders,
props and zones name a material only by its `MaterialKey`, so `tsc` catches a key that does not exist.
Textures are generated procedurally. Wood, grounds, bark, stone, concrete and asphalt take their detail from
photographs of the real thing, laid by the generators at their real size (see Photographs).

Only what the dream shows is ever baked. A material and its texture are made the first time a chunk or a
stand-in asks for them (`MaterialLibrary.prepare`), on a pool of workers that lasts as long as the world. The preset's
`workers` caps how many, one on a phone or a tablet, since each takes tens of megabytes while the dream opens. There each is
let go of after a few textures, or once idle (`Tenure` in `shared/WorkerPool.ts`), since Safari gives back what the baking left
behind, up to 200 MB, only with the worker:

- the streamer holds a drawn chunk back, its stand-in showing, until its textures are baked; only the
  chunks round the player's own are built at once, drawn plain until their textures arrive;
- a stand-in waits for nothing. It is drawn in its textures' mean colours, which `meanColors.ts` tells before any is baked;
- loading waits for the textures of the first chunks that may be seen or walked into at once (`ChunkStreamer.surround`,
  `settle`), then for their shaders to compile (`rendering/ShaderWarmer.ts`), and for nothing else;
- the textures of everything further off bake after all that something waits on (`prepareAfar`), and move up as soon as
  something does.

**Run `pnpm surfaces:means` after adding a texture recipe or changing the colours of one.** It bakes them all in Chrome and
writes `meanColors.ts`. `tests/meanColors.test.ts` fails where a recipe has no colour there, but bakes only one recipe in
twelve again to see that its colour still holds. One left out costs only time: its stand-ins wait for the texture.

**The textures of places left behind are put away.** Every few seconds the library is told which textures anything in the
scene draws with (`tidy`). One that nothing has drawn or asked for in `textureKeeping.keepsFor` seconds lets go of its images,
on the graphics card and off it, and keeps one texel of its mean colour (`shelve` in `textures/gpuTextures.ts`). It goes sooner
where all those waiting so take more than `spare` of what is drawn, the longest unused first, so that a fast walk through many
places does not fill the card with the ones behind. A chunk that
needs it again waits for it as for a new one, and it comes back from the cache into the same `Texture`, so no material
changes and no shader is compiled again. Anything that draws a texture without asking for it through the library first shows
that mean colour until the next look.

A recipe's `size` is the texel grid its generator is written for, and the preset's `textureDetail` says how
many times finer than that each texture is baked, up to 1024 texels a side (`quality.ts`). At the high preset
(1.5) a wall or a floor stays sharp close to; the bake and the memory grow with the square of it, so a finer
detail would not fit the memory of a view. A generator
paints in its own grid, so it comes out the same, only finer:

- `TexelCanvas` makes the finer canvas and hands the generator `x` and `y`, whole numbers of its own grid, to
  hash or weave by, and `fx` and `fy`, the same place unrounded. **Use `fx` and `fy` for any edge, line or
  cell measured in texels** (a grout, a bar, a mosaic tile), and `u` and `v` for noise;
- a hash or a weave of `x` and `y` keeps its size at any detail, and `toTextureSet` steepens the normal map to
  match. Paintings are painted pixel by pixel and stay at their own size (`new TexelCanvas(…, true)`);
  hard-edged abstracts and the largest scenes are painted at 512 to 640 rows (`paintingRows` in
  `textures/paintingTexture.ts`), the rest at 384;
- a detail below 1, as the lowest preset has on a phone or a tablet (`inHand` in `quality.ts`), bakes at the generator's own
  size and halves the images after: they take most of what a view holds, and a phone's browser closes a page that holds too
  much. `recipe` halves them, so that the whole images never stay behind in the worker;
- the preset applies after a reload, and the cache keeps each detail apart (`material:key@detail`).

**Relief shades itself as it is baked** (`hollowConfig` in `textures/TexelCanvas.ts`), at no cost to a frame. What lies lower than
what is round it, such as a grout, a joint or a pore, goes darker and duller, and what stands proud wears a little paler, by the
same slopes as the normal map. So give a joint its `relief`, and paint it only as dark as its stuff is. The whole is then
lightened to keep the mean colour it was painted in.

**What is baked is packed for the graphics card** (`textures/packedImage.ts`), in blocks of four texels by four that it reads
as they are. Each image takes a byte a texel, so a surface takes under a third of what it would as it was painted:

- a computer's card reads BC7 and BC5 (`bcBlocks.ts`), and a phone's ASTC (`astcBlocks.ts`). `blockFamilyOf` asks the card
  which. One that reads neither is given the images as they were painted;
- a colour is laid on the one line that runs through a block's colours best (`blockLine.ts`). Three unrelated colours within
  four texels come out a little mixed, so keep a hard pattern a few texels wide;
- a normal map keeps its two slopes alone, and the shader works out the rest. Phones have them in the colours and the alpha,
  which `nodes/pairedNormal.ts` reads;
- the card cannot make the smaller sizes of a packed image, so the worker packs each of them too;
- the grain and the wear are never packed, since their four channels have nothing to do with each other;
- a browser without a graphics card unpacks them for every pixel it draws, and is slower for it. `?textures=plain` packs nothing.

**Paint on a canvas that is read back with `willReadFrequently`**, as `paintedCanvas` does. Safari keeps any other on the
graphics card, and in a worker it failed to give murals and paintings back.

The page lets go of its copy of an image as soon as the graphics card has its own (`textures/gpuTextures.ts`), so
**nothing can read a texture's pixels after it is drawn**: work out what is needed of them first, as its mean is.

The workers keep what they bake in the browser's IndexedDB (`textures/TextureCache.ts`), so the next visit,
or the next world, reads those textures back instead of baking them again. The cache belongs to
`virtual:texture-version`, a hash of every file the worker imports (`vite.config.ts`). Changing any recipe,
generator or helper they use empties it on the next load, in development too.

| Path | What it holds |
| --- | --- |
| `catalog/*.ts` | Material recipes, one file per kind of place; `helpers.ts` has `plain`, `glow`, `tiles`, `grout`, `swatches`, `hex`, `laidAt` |
| `materialSpec.ts` | What a recipe can say: `standard`, `emissive`, `glass`, `water`, `falls`, `volume`, `flame`, `plume` and `beyond`, with their options |
| `wallSheets.ts` | Where each band, poster, picture and flat colour lies on the sheets that walls are worked from |
| `meanColors.ts` | The mean colour of every texture, written by `pnpm surfaces:means` |
| `materialCatalog.ts` | The table, `MaterialKey`, and `muralMaterials` |
| `textures/` | The procedural generators (tiles, plaster, wood, stone, panels, patterns, murals, paintings, the grain every surface shares), the photographs they lay (`photoCatalog.ts`, `surfacePhotos.ts`), the worker that bakes them and what packs them for the graphics card (`packedImage.ts`); a place's own surfaces, such as zellige or granite setts, in a file per kind of place beside its catalog file |
| `MaterialLibrary.ts` | Makes the three.js materials from the recipes on first use, bakes their textures, and shares them |
| `paints.ts`, `PaintTable.ts` | Which materials are a few numbers alone, and the table those numbers lie in (see Paints) |
| `flameMaterial.ts` | Fire: see Fire |
| `surfaceMaterial.ts`, `nodes/` | The node materials every standard surface is drawn with, and the shader pieces they share |
| `waterMaterial.ts`, `fallsMaterial.ts`, `seaSpillMaterial.ts`, `volumeMaterial.ts`, `beamMaterial.ts`, `windowBeamMaterial.ts` | Water, falling water, the sea going over the lip of a doorway, light volumes, beams, and the air lit by a stained window |
| `addedLight.ts` | How light hanging in the air is drawn: added to what is behind it, and both its sides at once |
| `beyondMaterial.ts` | A wall that is not there, open onto what stands in place of the sky |
| `plumeMaterial.ts` | Smoke and fire, billowing up a tube open at its mouth, and the smoke seen far off over the roofs |
| `movedPosition.ts` | What moves a batch in the shaders: nothing, the wind or a machine (`Motion`) |
| `footstepSurfaces.ts` | How a step sounds on each material one can stand on |

## Adding a material

1. Add it to the catalog file of its place, `as const satisfies Record<string, MaterialSpec>`. A flat colour
   is `plain('#rrggbb', roughness)`, and a light is `glow(…)`.
2. A textured one wraps its generator in `recipe(() => …)`, so it is baked once, on first use, in the worker
   (`textures/textureWorker.ts`). Give it a `seed` no other texture in the catalog uses, and set
   `repeatMeters` to the metres one repeat covers.
   **Bake nothing broad and distinct into a texture that repeats**, such as a stain, a scuff or a worn
   patch: across a floor the same blot comes back on a grid. Give the material `patches` instead, `grime` where it
   is metal, and `standingWater` for puddles. A tile or brick of a far paler or darker tone than its fellows is such a blot too.
3. If one can stand on it, give it a `footstep` (or list it in `footstepSurfaceOf`). If you leave both out,
   the floor just below it is heard, or, with none within reach, the zone's usual floor. Leave it out of what
   only lies on the ground, such as a painted line or a tuft. Loose stones are `gravel`; cobbles and other set
   stones are `concrete`.
4. A material the zone's shell uses is named in the zone's `materials`, or in one of its `finishes`;
   anything else, by the prop or element that draws it.

Falling water (`fallsMaterial.ts`) is a `falls`, drawn on the sheets of `construction/elements/fallingWater.ts`. It gives no light
of its own: the light field and the sky of its place light it, so a fall in the dark needs a lamp near it.
`whiteness` is for water broken white by a long drop (`riverFall`). A fall is drawn after the pools, or they would hide its foot.

Lava (`catalog/infernalMaterials.ts`) is emissive with a `lava` flow, `pool` or `fall`. `nodes/lava.ts` draws it from the
surface's position in the world, so the pattern runs on across chunks, and slowly, for lava is as thick as honey:

- a `pool` is plates of black crust that jostle as they creep, rucked into ropes, the fire showing between them;
- a `fall` is a thick sheet hanging in folds, rafts of crust riding down on it;
- where the lava wells up hot (`lavaSwell`) the plates part. **The light a pool throws reads the same swell** (`spotLava` in
  `nodes/spots.ts`), so the rock brightens over the lava that brightens. Change them together;
- keep its `luminance` low. Lava that covers much of a view burns out to flat yellow above about 2.

Where it covers much of the view, use `lavaBank` and `lavaRill`, which burn low enough to see people against.

Glass lit from behind by the day (`catalog/backlitMaterials.ts`, `textures/backlitTextures.ts`) is emissive
and not dimmed with the zone's sun, since the sun it lets in is somewhere beyond the building: frosted panes,
glass block, reeded, leaded and milk glass, paper screens, louvres and frosting with the shadows of leaves
lying on it. `construction/elements/backlit.ts` hangs it. `backlitBottles` is a bar's wall of bottles, painted, four
shelves to a repeat, since hundreds of small lit things cost far more than a picture of them. `backlitNightCity` is a whole skyline the same way.

`stillBlackWater` is a plain, dark, glossy surface to lay level where water is only to be looked at: it mirrors the room
and costs nothing, where a real pool costs every view of the neighbourhood over a millisecond.

What is centuries old is in `catalog/agedMaterials.ts` (`textures/agedTextures.ts`): brick laid by hand and gone round, limewash and
enamel flaking off older coats, river cobbles and rock hewn with a chisel. The old town and the back alleys are built of nothing newer. Their
blots are the material's `patches`, never baked.

Options on a standard material switch on parts of the surface shader. Switch on only what the surface
needs, since each one costs on every pixel it covers:

| Option | What it does |
| --- | --- |
| `reflection` | Takes part in the floor's planar reflection |
| `caustics` | Shows the ripple of light under or near water |
| `condensation` | Beads with drops that glint and, on walls, run |
| `puddles` | Gathers puddles in its hollows in the rain, spreading as the shower builds |
| `standingWater` | Puddles that stand in the same hollows whether it rains or not, over so great a share of the ground: wet streets, car parks |
| `wear` | The scuffs and scratches of years of use, from the photograph of a worn floor (see Grain) |
| `beds` | Rock laid down in beds so many metres thick. A stand-in draws them on it, paler and darker, where it is too far off for the texture |
| `grime` | Rust and old grease eating into a metal or its paint, from the mottling of the grain. A flat paint may have it and stays a paint |
| `patches` | Blotches that never repeat: damp stains, scuffs, polish worn into lanes, dry grass, moss (see Grain) |
| `sway` | Leans and flutters with the wind |
| `wave` | Waves of wind run over grass and corn: the top of a card (`v` = 1) bends, its foot stays put |
| `givesWay` | Tall cards of reeds fold down below the eye and away from it, from so many metres off, so nobody who wades in has blades across their eyes |
| `litFromAbove` | Cards of grass are lit as their normals say from either face, so none turns dark seen from behind |
| `outside` | The outside of a building over its own rooms, such as a roof: lit by the open air the eye is in, as the air over a room is that of the room. A stand-in shows it through that open air too |
| `afloat` | Rides a pool's swell and ripples (`Surface.position` in `surfaceMaterial.ts`) |
| `solid` | A pattern running through it in three dimensions, such as marble veins, an old glaze's crackle, patina or the dark `runs` rain leaves down old stone; its cracks may smoulder, hot at the foot of a wall and cooling as they climb (`smoulders`, hell's basalt) |
| `translucency` | Light soaking through, as in marble, alabaster, porcelain and leaves |
| `clearcoat` | A thin clear layer: a glaze, a lacquer, car paint |
| `iridescence` | An oily film whose colour runs through the rainbow as the eye moves: crystal and lichen where nature has turned |
| `cutout` | Holes where the texture's alpha is low: fences, leaves, grilles |
| `film` | Something thin lying on another surface, hiding as much of it as its texture's alpha says, softly and however far off: mould, algae, scum |
| `castShadow` | `false` throws none, and `'near'` only near the player, for leaves by the thousand |
| `unmirrored` | Left out of the floor's mirror, being too small and low to show there |

An emissive material that is `afar` lays its texture across the sky by where one looks, not by where the
surface stands: `skyAfar`, the painted sky seen over a garden through a window. It has no parallax, so it needs
no distance. Ambient occlusion still finds its creases, so lay it in curves.

## The bedroom beyond the exit

The exit's doorway (`bedroomDoorway`, `ontoBedroom`) shows the real bedroom, which stands far off at the world's
origin and is not real until the player walks through. So it is a photograph with the depth of every pixel, in
`public/bedroom/`. `nodes/bedroomBeyond.ts` follows each look through that depth to what it lands on, so the room
shifts behind the doorway as a real one would. It costs only the pixels of the doorway.

- **Run `node scripts/bedroom/photograph.ts` again after changing the bedroom, its light or `design/bedroomView.ts`.**
  It photographs the room in the running game, so it takes a minute and needs Google Chrome.
- The photograph is the same in every world, so it does not show what this dreamer kept from the dream
  (`keepFromTheDream` in `archetypes/bedroom.ts`).
- It loads when the exit's room is built (`bedroomPhotograph.ts`). Until then the doorway is full of light.

## Fire

Flames lick, tear and throw sparks, and a candle's stands smooth and barely stirs. All of it is
`flameMaterial.ts`: a `flame` material is drawn only by `MeshBatcher.flame`, which lays one card a flame, and
the shader turns the card to the eye and tears it with rising noise.

- **A flame's height sets how it burns.** Below about 5 cm it is a still teardrop, blue at the wick; from 20 cm it
  is ragged, and from 35 cm it throws sparks. A smaller flame flickers faster.
- Each flame moves to a phase of its own, taken from where its foot stands. Its brightness keeps
  step with the light it throws. Flames are paints (see Paints), so all those of a chunk are one draw.
- Flames are glowing air (`airLayer`), added over the scene, so three that overlap are three times as bright.
- `fireGlow` and `candleFlame` are solid lumps of light for the inside of a lamp, not for a naked flame.
- Coals are `ember`, an emissive with a `lava` of `coals`: dark lumps with the heat breathing in their gaps.

## Paints

Each draw costs the processor time, so a chunk draws alike materials together. A flat colour with no texture or
option (`plain`), a flat glow (`glow`), glowing air and flames are **paints**: `paintKindOf` says which, and
`merge.ts` in `construction/` lays all of one kind in a single mesh. Each corner names its row in the `PaintTable`, which holds
its colour, metalness, roughness and grime.

- A lamp that blinks, flickers or cycles has a row of its own in each chunk, and changes that row alone. So a wall
  of lights all out of step is one draw.
- **A new option on a flat surface makes it a draw of its own** in every chunk that shows it. Prefer a `plain`
  for small parts of props.

## Sheets of many things

Walls are worked from sheets (`catalog/wallMaterials.ts`): one texture holds eight bands, eight posters and
sixteen papers, or twelve sprayed pieces, so a wall full of them is one material and one draw. `wallSheets.ts`
says where on its sheet each thing lies. The painters in `textures/` lay the sheet out by it, and the builders cut
it by it, so change a layout there alone.

- A band runs on without a seam along the sheet's width, so it repeats along a wall. All friezes share one
  carved texture, in the colour of what they are cut from.
- `wallPaint` holds the flat colours of stripes and arrows, a row to each.
- What is written on a poster or sprayed on a wall is made of strokes of no alphabet, and spells nothing.
- `muralMaterials` is what the oldest murals draw from. Add a new mural to the place that hangs it, not to that
  list, or the murals of visited baths change.

## Snow

Where snow lies (`Atmosphere.snowCover`), every standard surface under the open sky gathers it on whatever faces up,
broken along its edge by noise and by the surface's own relief, with a little rime on the side the wind comes from
(`nodes/snowCover.ts`). The rime follows the relief under it. On a smooth wall it is a faint veil, or it would lie in even blots. The cover map keeps it off what a roof shelters, and it thins across the border of the place.
None of it runs while `u_snowNear` is 0, so other places pay one comparison.

A recipe's `snow` says how it takes it: left out it lies as thick as the surface lets it, `thin` dusts it, as on ice,
and `never` keeps it off, as on snow itself.

## Photographs

Wood, grounds, bark, stone, concrete, asphalt, plaster, carpet, cloth and rust look real because they are: their grain, needles, pebbles
and pores come from CC0 photographs of real surfaces from Poly Haven, each listed in
`textures/photoCatalog.ts` with the metres it covers. The generator still draws the layout, so seeded variety stays:

- wood (`textures/woodTextures.ts`) cuts each board, block or panel from a stretch of its own of `oak` or
  `weatheredWood`, its grain along the board, which runs along `u`: a plank's `meters` are its length, then the width of
  all its boards. A board longer than the photograph fades from one stretch of it into another, so no knot comes back
  every half metre. Floors with a `length` are butted end to end;
- a ground or bark (`photoGroundTexture`) lays its photograph in patches, each shifted its own way, turned
  too unless it has a grain (bark), and blended into the next, so the photograph's own repeat never shows;
- rock, bedded strata, cut stone, setts, concrete, asphalt and soil keep their own generators' stains,
  joints and cracks, and `overlayPhoto` lays a photograph's pores and fissures over them;
- plaster and old paint (`plasterTexture`) keep only their soft mottling and take every stroke and pit from the photograph, `plaster`
  unless another is named, as smooth concrete names `concrete`. Weathered stone names `rock`. Given no `meters` it lays none and is quite
  smooth, for the white walls of a gallery and a polished floor;
- carpet takes the relief of its loops from the photograph and next to none of its dye (`pileContrast`), since yellow threads
  run through the one there is;
- cloth (`fabricTexture`, `fabricPanelTexture`) repeats its photograph edge to edge (`tiledPhoto`), so its threads run on unbroken;
- crag rock (`cragRockTexture`) lays the photograph of a cliff in patches that are never turned, their borders along
  its own joints, so its ledges and cracks run on level;
- a photograph is read as the texture's texels see it (`photo(name, texelMeters)`): it is halved until
  its pixels are no smaller than half a texel, so detail too fine to draw blurs rather than shimmers;
- `paintPhoto` tones the photograph to the material's `color` and roughness, keeping its variation, and
  lends its normal map to the texture's (`Texel.tilt`).

A generator that lays a photograph draws for the metres its texture covers, so its material spreads
`laidAt(repeatMeters, (meters) => …)` rather than naming a `recipe` and `repeatMeters` apart. The bake
loads a photograph the first time a generator asks for it (`photo(name)` throws `MissingPhoto`, and
`bakeJob` loads it and bakes again), so a player downloads only what the dream shows. A worker forgets its photographs
once it has had nothing to bake for a while (`textureWorker.ts`), at some ten megabytes each.

The likenesses (`textures/likenesses.ts`, [`../construction/props/AGENTS.md`](../construction/props/AGENTS.md) § Likenesses) are the
other kind: small things whose photograph is wrapped round their own shape, kept at 512 texels.

To add one, add its Poly Haven id and size to `photoCatalog.ts` and run `node scripts/photos/import.ts`. It
fetches the 1K colour, normal and AO/roughness/metal maps into `public/textures/<name>/`, writes
`public/textures/CREDITS.md` and warns where the catalogue's metres differ from Poly Haven's. The colour and
AO/roughness/metal maps are kept as WebP, about a third of Poly Haven's JPEG. The normal map stays a JPEG, since
WebP flattens its relief.
**Changing a photograph's files under the same name keeps the textures players have cached**: give it a new
asset or name.

## One ground laid over another

Where a ground gives way to the next, the upper one is the same material with holes in it (`get` with `laid`).
`nodes/laidCover.ts` works out how much of it is there at each pixel, from the cover at its corners and three readings of
the shared grain. No texture has ragged edges painted into it, so any ground can be laid over any other.

- It is **solid, and never blended**. It takes some of a pixel's four samples and leaves the rest to what lies under it
  (`alphaToCoverage`). Drawn before that and nearer, it spares the light of all it hides. Blended instead, both grounds
  are lit all along the border, and a view full of it draws a sixth slower.
- It lies **level with what is under it**, drawn a hair nearer by `polygonOffset`, the looser the nearer. A step between
  the two shows as a hairline wherever the upper one ends.
- Only the border is drawn twice: nothing is laid in a cell that one ground hides whole (`leastCover` in
  `construction/shell.ts`).

## Grain

Close to, every lit surface shows a grain: a fine relief and speckle, and a mottling a few metres across.
Rough surfaces take most of the relief; polished ones mostly an unevenness in their gloss. It is one tiling
image of linear data (`textures/grainTexture.ts`), baked in the worker once at load and shared by every
standard material as `u_grain`. `nodes/grain.ts` reads it twice a pixel, in the surface's own frame,
so it keeps to a prop or a door as it moves. Its smaller mipmaps hold no change, so far off it fades away.
Its mottling counts from the world's origin, through the object's own, so it runs on across chunk edges.

Two options lay more over the grain, in the same pass and counted from the world's origin too:

- `wear` takes the scuffs, scratches and specks of the photograph `wear`, a worn concrete floor, baked as
  `u_wear` with its broad stains taken out and its loudest marks eased back (`textures/wearTexture.ts`). It is laid in two layers of different
  sizes and turns, one or the other showing in broad stretches, so no mark comes back on a grid.
- `patches` draws blotches from two layers of the mottling at sizes that never line up. Each material sets
  how much of it they cover, their size, the colour they turn it towards and the roughness they add. Two walls
  that face each other are stained apart, so a corridor never mirrors itself.

## Node materials

The game draws with three.js's `WebGPURenderer`, which falls back to WebGL 2 where a browser has no WebGPU.
Every shader is written in TSL, three.js's shading language in TypeScript, and compiled to WGSL or GLSL.

`surfaceMaterial.ts` extends three.js's standard and physical node materials. Its `Surface` adds, at the
steps three.js builds a material in:

- sway, wave, giving way and afloat, in the position;
- the solid pattern, in the colour;
- the grain, then condensation and the rain on whatever it reaches (soaking, puddles, rings, rivulets), in
  the normal and roughness (`nodes/grain.ts`, `nodes/wetness.ts`);
- its own lighting model, in which a bump leans further than it does to read the light field, so relief shows which side the
  lamps are on, and mirrors nothing where the surface itself is in the way: the sun through the air of the surface's own place, point lights stopped by the
  walls (`nodes/spots.ts`, `pointReach`) and shaded by what stands near (`nodes/contactShade.ts`), the sky
  and ground fill, the light field, spots and fans;
- caustics, the smoulder in a solid pattern's cracks, the floor's mirror and the room a looking-glass shows
  (`mirror` on a material), then the haze before it
  (`nodes/air.ts`), with the smog that hangs over the industry (`nodes/smog.ts`), and the dark that follows (`nodes/followingDark.ts`), in the output.

`HazedMaterial` is the plain, unlit material that glowing things are drawn with, hazed the same way.

- **Uniforms every surface reads live in `sharedUniforms.ts`**, one set shared by all materials.
- **What is see-through and two-sided is drawn twice**, back and then front, with shaders for each, unless it sets
  `forceSinglePass`. Light that is added comes out the same in any order, so it always sets it (`addedLight`).
- **Materials alike share a shader.** three.js keys a shader by the material's type and the nodes set on
  it, never by what its setup methods add. So a material class that adds features there names them in
  `customProgramCacheKey`, as `programKeyOf` does, and reads its own values through `materialReference`
  (`SurfaceSettings`), never through a `uniform` of its own, which every material sharing the shader would
  read. A value read in the position is bound to its material, since shadows and the cover map draw it with
  a stand-in.
- **A layout `Fn` must not read a uniform**: three.js caches it as one WGSL function, so pass the time and
  the like in as parameters. Helpers that read shared uniforms are plain functions, inlined.
- **Keep with `toVar` what more than one branch reads.** three.js writes a value out wherever a branch first reads it, so the
  lit colour, read on either side of an `If` or a `select`, brings all of the lighting along each time. The shaders are most
  of what a phone runs out of memory for.
- **Look the walls up once for every kind of spot**: a kind in `nodes/spots.ts` writes where its light comes from on its
  `SpotWay`, and gives the light as it falls in the open.
- **Leave out what a preset never shows**, as `hasRoomSheens` does for the rooms' sheen on a phone, rather than compile it
  and multiply it by nothing.
- **Name every loop's index with `namedLoop`**: three.js calls every index `i`, so a loop inside another,
  or a helper with a loop called from one, would hide the outer index. WGSL keeps some words for itself,
  such as `patch`, and a loop of that name fails only in the browser's console.
- **Read data textures at level 0** (`.level(float(0))`): they have no mipmaps, and WGSL allows an implied
  level only where every pixel of a group runs the same branch.
- How the light and the air themselves work is in [`../rendering/AGENTS.md`](../rendering/AGENTS.md).
