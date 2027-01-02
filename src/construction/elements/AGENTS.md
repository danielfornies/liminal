# src/construction/elements: building pieces

What rooms are built of: stairs, walls, vaults, facades, rock, water and light, a file to each kind of piece. A room recipe
puts them together through its `ChunkContext`. The rules every piece keeps are in
[`../AGENTS.md`](../AGENTS.md) § Rules for building, and furniture and objects are in [`../props/`](../props/AGENTS.md).

- **A new variant is an option on the piece there is**, never a second one beside it. Search here first.
- **A place on a wall comes from `construction/edgeFrame.ts`**: `wallFacePoint` for a point on its face, `edgeSpan`,
  `edgeLength` and `borderPoint` for its extent. `context.edgeKind(side)` says what an edge is.
- **Coordinates, turns and slack lines come from `src/shared/`** ([`../../shared/AGENTS.md`](../../shared/AGENTS.md)).

## Architecture beyond the box

Every room's shell is softened as its zone's `form` asks (`construction/softening.ts`):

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
are all one profile swept round the room's corners (`construction/perimeter.ts`), meeting in a mitre where a corner is
tighter than the profile is deep.

A zone without an order may set `form.trim` (`WallTrim`) for a plain skirting round its indoor rooms: a
timber skirting with a picture rail and cornice at home, a low skirting in offices and stores, a shadow gap in
the gallery and the club, a rubber base in schools, a kerb in car parks and arcades. Caves, the underworld,
catacombs and every outdoor zone have none.

**A hall is taken out of its square first** (`roomShape.ts`), as `design/roomShapes.ts` asks: masses of its own wall stand in its
corners and along its sides, floor to ceiling. It happens after the recipe and before the wall orders, only on free floor, and
leaves 1.1 m of walk before each mass, so a recipe need not think of it. A room divided by walls of its own, one that works its
own walls and a flooded one have none.

A zone's `form.order` works its walls in an architectural order (`wallOrders.ts`):

- **Mouldings** run round every room indoors (`mouldings.ts`): skirtings, dado and picture rails,
  string courses, entablatures and cornices. They stop short of openings, of whatever hangs on the wall
  and of structure standing close. The skirting and the crowning moulding also run down both faces of the
  zone's own full-height partitions, in `buildInteriorWall` and in floor plans; the finer rails do not.
- **Bays** are raised along a hall's walls once the room is built and before it is dressed, so whatever
  hangs on the walls goes between them. Uprights stand on the floor where it is free, or on a corbel above
  what stands there, and claim the floor they stand on (`OrderSite` in `orderSite.ts`). The wall's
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

`sacred.ts` holds the cathedral's own pieces (clustered piers, arch ribs, pointed arcades, lanterns, rose windows), and `props/sacredProps.ts` its furniture and the spires' trees, altars and reliquaries. A basilica's canopy, altarpiece, lamps, confessionals, plinths and gilded sculptures are in `props/basilicaProps.ts`. What has moved into a ruined church is in `props/ruinProps.ts`, and what hangs through its roof in `hangingGrowth.ts`.
Its vaults and dome are painted by `addVaultPictures` (`vaults.ts`) and `addDome` with `isPicture`, and a crypt's vault comes in where it is `fallen` (`addCrossVaults`, `addVaultBreak`).

The cathedral's windows and its rooms after Gaudí have pieces of their own:

- `stainedWindow.ts`: a window of lancets, roundels and roses in a plate of stone (`addStainedWindow`).
  Its design is `shared/windowDesign.ts`, which the shaders read too, so the light on the floor has the
  window's own shape (`rendering/AGENTS.md`).
- `gaudi.ts`: columns fluted both ways that branch like trees, and vaults of folded stars round an eye.
- `props/rockFigures.ts`: people the rock has not let go of, in walls and columns. They are sculptures, soft all over.
- `props/cubistFigures.ts`: people cut with a saw, all planes and sharp edges, a face seen from the front and the
  side at once. They are flat blocks, not sculptures, since surface nets round every edge. Draw them in
  `sawnStone`, whose grain is too faint to blur the planes.
- `carving.ts`: anything huge and hostile (a skeleton in a cave) is cut in hard planes with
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
- `worksLights.ts`: the light of the works, always in hard shapes: `addTaskLamp` hangs a narrow cold cone over whatever is
  being made, `addFloorLamp` aims a caged lamp up from the floor, `addSootyWindow` and `addSootyRoofLight` let day through
  half-painted glass in a beam, and `addFloorGrate` lays a grating, dark or with fire far under it.
- `props/plantBlocks.ts`: `addPlantBlock` fills a block of any size and height with one kind of plant (gears, rams, a boiler,
  manifolds, cabinets or a blower), solid to the way beside it, to build a warren out of machines.
- `props/tenementProps.ts`: what a block of flats shares: the lift in its cage, letter boxes, a pram, the corner shop's shelves,
  chillers, counter and strip curtain, a drum of washing still turning, and the sash windows of the light court.
- `props/cellProps.ts`: what a cell of the megastructure is lived in with, cast in its concrete: a bunk, a counter, a table for two.
- `props/houseProps.ts`: what only the empty houses have: a stone sink on brick piers.
- `props/assemblyProps.ts`: `addAssemblyLine` runs unfinished machines along a belt between hoods and a press, and
  `addOverheadLine` carries more of them by overhead. `drawLineShafts` and `gearTrain` in `props/machineProps.ts` turn under a roof.
- `props/junkProps.ts`: what heaps of scrap are made of, each thing told apart: washing machines, engines, crushed
  cars, gears, springs. All of a chunk's junk and wrecks wear one old paint (`wreckPaintOf`), so they are one draw.
- `props/statueManners.ts`: the manners each place carves its people in, from hooded to stacked of blocks
  (`design/AGENTS.md` § Each place's own statues). `drawMannered` draws one, and `addLocalFigure` stands a person of the
  place in a room.
- `ChunkContext.wallIn` does one room's walls out in a material of its own.

What the zone builds has its arrises rounded as `form.edgeRadius` asks, so a hall reads as soft plaster, worn
stone or eased concrete rather than cut card:

- the jambs of bare openings, edge walls' wide ones and those in `buildInteriorWall`, round into their reveal
  from sill to head (`JambRounding` in `construction/walls.ts`); a door's jambs stay square, cased or bare;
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

Soft things are drawn soft (`soft.ts`), each from where it stands in the chunk rather than from the
room's stream, so drawing one moves nothing else:

- `drawCushion`: a pillow or cushion that puffs out between the seams round its edge, its corners standing
  out; it takes the same centre, size and turn as `MeshBatcher.orientedBox`, and puffs along its thinnest size;
- `drawDrape`: cloth over a level top, a bedspread, a tablecloth or a towel over a rail, rounding over the
  edge and hanging down the sides it is given in folds that deepen towards a wavering hem.

Outdoors, a zone's `form.facade` dresses its edge walls as the fronts of buildings (`facades.ts`).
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
  The rooms of the neon rain put up blocks of their own as well (`design/archetypes/megablockKit.ts`), with small shops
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

- `premises` (the buildings among the villas, `premisesFacades.ts`): render under a flat roof, with the shutters of a garage, the lit
  windows and the striped awning of a bar, the windows of a shop, or glass bricks over a cellar. Where its wall is tall enough it
  has a floor over that, its blinds down. Only the sides on a street are dressed.
- `home` (the player's own house on a street, `homeFacade.ts`): cream render over a stone plinth, shutters beside the real
  windows of their rooms, a floor over it with its blinds down, a porch and a roof of tiles.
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
  - From too far off to be built, such a building is a box in its `facing` (`construction/standIn.ts`), with the windows `farFronts.ts` gives it.

A building to walk through that stands among the streets or in the neon rain says what it is over its way in, and
never in words (`entranceSigns.ts`): a hotel's canopy of bulbs, one red tube round a club's door, bulbs
running round an arcade's, a height bar and an arrow down at a car park's, a chair drawn in one line at a furniture
store's, a lit fanlight over the door of the flats, by night and in the waste ground, two white globes and a
lozenge at the way down to the metro. A new kind of building among them (`design/precincts.ts`) gets one sign of its own there, with one lamp.
Among the villas (`signsAmongVillas`) a bar has a glass drawn in light over its door, and whatever lies under the street a stair going down.

The player's home has an outside only over the clouds, and draws it itself (`skyGallery.ts`): a long low white
gallery of blind arches under a pitched roof, a gable at each of its ends, and a hull tapering away under it. Over hell on
earth it is of black rock and its arches are pointed. The sky beside it raises no wall there (`isAloftEdge`), nor
on a closed side whose neighbour lies far below, where the wall would hang in the air. The gallery says nothing of the
home inside, and must not come to look like a house: nobody is shown where the player lives.

The souk's houses are long abandoned: render flakes off, windows are boarded, shutters hang
from one hinge. The city's are lived in still: a light on here and there behind a curtain or a blind, and
a lit shop lighting the pavement in front of it. A façade draws from a stream of its own, after the room is furnished. Anything jutting out goes only where
the floor in front is free and the wall is not taken (`mountOnWall`). Nothing it adds collides.

Indoors, things hang on the edge walls (`wallDecor.ts`, `wallHangings.ts`, drawn with the parts in
`hangingParts.ts`). **A hanging draws only inside the stretch of wall it takes** (`coverOf`), so the
arrangements in `design/hangings.ts` can hang things a hand's breadth apart. `tests/wallDecor.test.ts`
checks every kind, tilted and in its every form. A hanging from a nail turns about its middle when hung
askew; one screwed to the wall (`fixed`) never does.

Walls are worked last, once the oddities are in and before the shell goes up (`wallWorks.ts`):
bands, stripes, papers, sprayed names, murals, windows and arrows, all but flat.

- **`wallFacesOf` finds the bare wall** (`wallFace.ts`), on the edge walls and on both faces of the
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

On the rock of a cave, `paintRock` (`rockArt.ts`) lays a picture over every bulge.

Rooms are not limited to walls along the grid. `elements/` has the pieces for curves, diagonals and many
levels:

- `organic.ts`: walls along any path (curved, sinuous, slanted), slabs of any outline at any height (bridges,
  galleries, landings), shafts dropping out of sight, and guards (railing, parapet, glass, a lip of rock)
  along any edge, sloping with stairs. A slab and a lip of rock may be hewn (see Caves).
- `bentShafts.ts`: a bar bent through any points with no joint in it (`windThrough`), and columns with manners
  (`addMannerlyColumn`): plain, leaning aside, tied in a knot or lifting a foot.
- `patterning.ts`: patterns that take no notice of what they are on: a slide thrown over everything drawn, flat from the lens
  and bent from anywhere else (`drawProjected`), and spots of light come out all over a thing (`drawSpotted`).
- `mirrorImages.ts`: illusions built rather than rendered: a thing drawn left for right as a glass would show it
  (`drawMirrored`), the shadow a lamp would throw of it on a wall (`drawShadowOf`), and a shape repeated smaller and
  further off, as between two facing mirrors (`drawReceding`).
- `tailoredWalls.ts`: an edge wall padded and buttoned like an old sofa (`padWall`), and a free-standing wall that does up
  with a zip and has come undone on a sky (`addZippedWall`).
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
- `mallHall.ts`: the shopfronts, the galleries and the glass roof of a shopping mall's concourse (`raiseConcourse`).
- `terminalHall.ts`: the ceiling of boards, the branching columns and the lamps of an airport's halls (`raiseTerminal`).
- `tunnelFittings.ts`: pipes, cables, trays and handrails that follow a lining round its bends (`runAlong`), paint that lies on it (`layOnLining`), and the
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
leaves in `doors.ts`). Each frames its doorways and windows alike, in one of the styles of
`design/openingLooks.ts`:

| Style | Doorway casing (`casings.ts`) | Window surround (`backlit.ts`) | Where |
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
| Chair (`surreal.ts`) | `joinery`, `rustic`, `gilt`, `stacking`, `cantilever`, `block` | `gilt` and velvet in the palace; steel-framed shells (`stacking`) in offices, shops and the city; tubular `cantilever`s in the concrete halls; a cast `block` in the megastructure; a ladder back (`rustic`) out of doors |
| Table legs (`props/homeProps.ts`) | `square`, `turned`, `trestle`, `panel`, `tube`, `plinth` | `turned` in the grand halls; `trestle`s out of doors; steel `tube` in offices and shops; a cast `plinth` on a seam of light in the megastructure |
| Desk (`props/officeProps.ts`) | `pedestal`, `twin`, `panel`, `teacher`, `tube`, `console` | a wooden `teacher`'s desk in the grand halls; a cast `console` lit along its front in the megastructure |

A new zone gets looks of its own in all four files. Where none of these suits it, give it a form, guard,
column, fitting, leaf, style or piece of its own here rather than reusing another place's signature.

Natural things are never boxes or plain uprights. `nature.ts` builds these kinds of form:

- limbs that bend, taper and wander out of round (`addLimb`, `wanderingPath`);
- lumps of rock that bulge, dent and break off flat (`addLump`);
- clumps of leaves: a small dark core under sprays of leaves, each spray a `cutout` card lit as if it faced
  out from the heart of its mass, so a crown shades as one soft body and its edge breaks into leaves
  (`addLeafClump`);
- leaves with nothing solid in them, which the sun finds its way through (`vines.ts`): a crown or a bush
  (`addLeafMass`), a roof over the poles of a pergola (`layVineRoof`), a curtain down a face of rock (`hangCurtain`) and a
  strand (`addStrand`). What each is of is an entry in `creepers`. Prefer them wherever a plant is seen from close by or from
  under it, since a clump's dark core shows there;
- **A tree of the streets of home throws its shade by patches nobody sees** (`addCrownShade` in `nature.ts`, `MeshBatcher.shading`): a few
  hundred plain triangles strewn through its crown, in the one draw that throws the rest of the chunk's shadows. Its leaves throw
  none. So the road is dappled as far off as there are shadows, and a crown is dark at its heart. A new tree there gets one.
  **Its crown is `addLeafMass`, never `addLeafClump`**, whose solid cores show between the leaves in full sun.
- drooping, ragged tiers of spruce boughs (`addSkirt`), feathered with fronds of needles hanging past their
  rims (`addBoughSprays`).

Sprays and fronds draw from a stream seeded by where they hang, so they leave the room's own stream alone.
A tree may stand bare (`TreeOptions.bare`): its crown is twigs, and a spruce's tiers are grey boughs.

Trees, logs, stumps and stones in the forest are made of them. A willow's limbs arch out and bow over,
hung with curtains of strands, each a pair of crossed `cutout` cards of hanging leaves (`willowStrands`).
Grass grows in tufts of crossed cards, each card one clump of blades fanning up from a tight root
(`grassTuft`, a `cutout` material), a sward in short wisps of two cards, and moss in low mounds
(`props/groundCover.ts`). Canyon walls are lofted through wavering, noise-displaced rings,
undercut at the foot and overhanging or stepping back as they rise (`addRockMass`, `rock.ts`).

### Borders in place of walls

Open land of a zone with `form.border` has no walls toward a neighbour under the sky (`borderOf`,
`landBorders.ts`); toward a building it keeps its wall. A `hedgebank` is a grassy bank with a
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
`corn` is a stand of corn. All the others stop a body as a wall does, and nothing is hung on them (`mountOnWall`). Corn (`corn.ts`) shows whole
plants along every face, in two ranks: a jointed stalk, dead leaves hanging at its foot, green ones arching out over the
way, a tassel. Behind them stands a painted rank too thick to see through. Nine plants of each kind are grown once and set
turned, leant and scaled. They show only from near by (`mesh.within`), since the haze and the painted rank stand for them
further off, and draw from a stream of their own (`cornStream`). Round a clearing, where a long face stands in view at
once, `isSparse` sets them further apart. Much thinner than that bares the painted rank.

**Nothing in the corn may look like a wall.** Its colliders keep to a grid, but the plants follow lines smoothed out of it
(`cornOutline.ts`), which slant, round their corners and wander. The painted rank bends along the same lines, is
lit the same whichever way it faces, is dark between bright leaves and ends in litter at its foot. A smooth or evenly
coloured one shows as a curtain. The corn grows taller and shorter over a few strides (`cornGrowthAt`), so no stand has a
level top. No edge between two fields is left bare, as that draws the grid of chunks: `plantCorn` plants right over it but
for the crossings both sides agree on.

### Crags

Open land of a zone with `form.crags`, as the forest is, has living rock where its edges close
(`raiseCrags`, `crags.ts`). It replaces the edge wall wherever crags stand on both sides and no door hangs:

- a ridge runs along each closed edge, split by a cleft or pierced by an arch at its gap, and now and then a stack
  stands at a corner where all four edges are open;
- a room may fill itself with rock round its ways (`mass`), tunnel through it (`tunnels`) and stand stacks of its own;
- A room may fill itself with rock (`CragMass`) and bore ways through it (`Tunnel`). A `low` one is passed crouched. `against`
  names the sides the rock runs right up to, broken off rough before an open one, so that nobody gets by behind it.
- `plantCrags` roots conifers and ferns on the crowns, out of reach, and in the winter dead trees and bare birches.

Rock sculpted as a solid is laid by `layRock` (`rockFace.ts`), split along its facets, crags and cliffs alike.

**The carved cliff** (`carvedCliff.ts`) is one solid from the brink to the water, worked out in world coordinates, so the
rooms along it raise the same rock at their border. It stands out over the stair above head height, and under the last leg
does as it likes. `raiseCliff` answers with a way to find the rock level with any point, for what grows on it or hangs down it.
The feet stay on the ground (`design/windingWay.ts`), never on the sculpted rock. Its houses are `props/cliffHouse.ts`.

**Something that stands across a border** is built by `context.acrossRooms`: every room it reaches into calls it alike, the one it
belongs to draws it, and each stops bodies by the part on its own floor.

**Rock near a border is made from the edges alone**, never from the room, so the chunks either side raise the same
rock and their meshes meet. `GroundInfo.corners` gives a chunk the edges beyond its corners for this. A room's own
rock gives way before an open side, so keep its tunnels clear of there: thin rock breaks up into holes.
`tests/crags.test.ts` checks that no crag shows an open back.

The ground of a room takes a shape of its own from `shapeGround` (`relief.ts`): mounds, hollows, banks
along ways. It settles back to the land at the border. Shape it before the trails' props, and raise crags after it.

**Keep a hole in the floor at least 4 m from an open border**, or the ground there, which must meet the land next door,
stands above the hole's level rim and shows its bare edge (`borderMeters` in `construction/terrain.ts`).

Snow and ice have pieces of their own: `snowpack.ts` lays a blanket of snow on a roof or a stack and heaps
drifts against what stands in the wind, and `ice.ts` lays frozen rivers and lakes, hangs icicles, freezes a
waterfall to a crag and opens a window of ice in the floor. Snow lying on everything else is the shader's work
(`materials/AGENTS.md` § Snow).

Caves are hollowed out instead (`carveCave`, `caveHollow.ts`):

- The air of a cave is one distance field of chambers, passages, clearings over stairs and chimneys,
  roughened by noise laid out in world space (`rockRelief.ts`). A cave's rock is `broken`: split along its joints
  into blocks, cut by gullies, stepped bed by bed in low ledges, teats hanging from its roof. Hell's is `molten`: sagged in
  folds, run in runnels, blown with blisters and split where it shrank.
- **The relief only cuts rock back below head height**, but for slow swells, so the ways stay as wide as they were laid.
  Along the seams it is the same whatever the grain, since a cave and a hall of hell may share a mouth.
- **The floor of a cave is rock too** (`rockFloor.ts`), and never a level way from door to door. Its lie comes from the world
  (`floorRelief` in `rockRelief.ts`): beds breaking off in low steps, tipped slabs and a worn runnel in a cave; sheets of
  set lava ending in blunt toes, pillows and splits in hell. It rises to meet the walls, and the zone's floor lies over the
  rock as grit where it gathers, in the hollows.
  - It is a relief of the chunk's ground, as on open land, so **whatever stands on it asks `context.groundHeight`** or is drawn
    in a frame. What needs a level place calls `context.flatten`, which on rock reaches less than a metre past it.
  - It is level in doorways, round stairs and along holes. Across an open edge it runs on into the next cave, both working
    it out alike from the world. Under a flood it only rises, so the water is never too deep to stand in.
  - `CaveOptions.floor` calms it (a mine was levelled once), keeps it low, or lays a shore of sand over it.
  - Squares of it that lie in the walls are not drawn, and neither is any rock well under it.
- **A narrow way over a drop is rough as well** (`layRoughRock`): hell's bridges, its circles and the ledges down a shaft. It is
  lumpy by a hand at most and walked as if even.
- The lip along lava is a levee (`leveeOfRock` in `hewn.ts`), broad at its foot and never the same height for long. Lay it
  before the cave is carved, or it is built as a row of boulders instead of melded into the rock.
- The rock is meshed from it on a lattice aligned to the world (`meshField`, `sculpt/surfaceNets.ts`). Two
  caves side by side shape their shared mouth from the edge alone, so their rock meets at the border.
- However narrow a cave's door, a body fits through it: the grid that stops bodies at the rock leaves the
  doorway's floor open (`doorwaysOf`), and `tests/caveWays.test.ts` checks it.
- Trails make for the middle of a bridge, so a room with a crack keeps a way along each bank to the bridge's foot
  (`waysToBridge` in `design/archetypes/cave.ts`), clear of rock and props. A chasm, a rope gorge and a lava channel all do.
- Over a hole in the floor (a fissure, a pool, an abyss) the air reaches down into it, so the hole stays open.
  `CaveOptions.rugged` folds the rock above head height into crags, leaving the walkable air as it was.
- A room may hew rock instead of building it (`hewRock`, `hewn.ts`): stairs, landings, tower
  buttresses, balconies, rims and bridges. The cave melds that rock into its own after roughening it, lumpy
  and filleted into the walls, and keeps open the air over every step and landing, blended into the rock.
  Hewn stairwells get no clearing, and the cave lays no colliders over their ground: the steps stop bodies
  themselves, and a tower's rock at the floor stops them with colliders of its own (`stops`). Where no cave
  is carved, each piece is built as it would be.
- A carved cave hands back `roofAt`, `wallSpots` and `wallAt`, the rock's surface straight behind a spot at
  another height, which a sheet of lava pouring down a wall follows.
- Growths hang from every roof in clusters (`hangGrowths` in `design/archetypes/cave.ts`) and stand at the foot of the walls (`growAtFoot`), cut
  from the room's own wet rock. `drawGrowth` in `props/rockProps.ts` seats a root on the uneven roof through `roofAt`. In hell
  they are blunt, bent and ringed, and tongues of set lava creep from the walls (`addLavaToe`).
- A pool with `tubes` (`addRockPool`) burns from under its water, its ripples running over the rock overhead. A stretch of
  caves keeps to one colour of tube (`litPool` in `design/archetypes/cave.ts`).
- Hell's rock is carved the same way, and its lava lies brim-full in a fissure (`addFissure` with the `lava`
  material and a `surface` just below the floor) whose lip is a rim of rock that no one steps over, broken
  only where a bridge meets it. Its fires little and great, chains, cages, bones, thorns, cracks and rills of
  lava, and statues of the damned are in `props/hellProps.ts`. The damned are `props/figures.ts`'s `tormented` style in the poses `writhing`,
  `screaming` and `clawingUp`; `drawSunkFigure` meshes only the chest and arms, for one sunk in the rock.
  The molten (`drawMoltenFigure`) are the `melting` style from the thighs up, in `hellMolten`, a black skin split by fire.

- Every open fire and candle is drawn with `mesh.flame`, one card for each flame, in a `flame` material
  (`src/materials/AGENTS.md` § Fire). A great fire is three flames set round one another over a bed of `ember`.

The fairs have roofs and structures of their own (`fairStructures.ts`): striped canvas peaked over
a room, walls of canvas with flaps, trusses of bulbs, a glazed iron roof with daylight through it, and the
coaster's track on its timber bents.

## Ruins and graves

- `ruins.ts` builds broken Gothic masonry: `addRuinWall` lays a wall as bays (window, solid, door,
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
the dark). `lightsInSight.ts` finds what can be seen from where.

## Nature turning

`overgrowth.ts` holds what nature turns into where the world frays (see `design/AGENTS.md` § Where
nature turns). Its pieces draw in the current frame, and those on a wall in a frame whose x runs along it,
y up it and z out of its face:

- mould: patches cut from a sheet of four real kinds, laid over one another flat on a wall (`addMould` in `mould.ts`,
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
