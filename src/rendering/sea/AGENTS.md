# src/rendering/sea: the sea

How the sea is drawn, from its swell to what lives in it. Where it lies, how it rises and what it does to a walk are rules
([`../../design/AGENTS.md`](../../design/AGENTS.md) § The sea), and pools and wading are in [`../AGENTS.md`](../AGENTS.md) § Water.

The sea is one disc of water about the eye out to the horizon (`Ocean.ts`, `materials/oceanMaterial.ts`), and a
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
  and it is never darker than `dimmest` in `Ocean.ts`. The `sea` channel of the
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
- **The water changes with its shore and its weather on the CPU alone** (`settleWater` and `shedLight` in `Ocean.ts`, from
  `design/seaWaters.ts`): all of it is uniforms, so no shader does more for it. `u_seaLight` is the light of the day to an eye over the
  sea, as the great wave and the ship are tuned to, and what the weather lets down to an eye under it. Lightning is added to
  that without easing.
- **It is darker out to sea than back towards the shore** (`seaward` in `seaLight`), so the way down can be told by looking round.
- **Rain rings the surface from under it** (`ringsUnder` in `materials/oceanMaterial.ts`), worked out for the few metres where they show.
- **Jellyfish** (`Jellies.ts`) are one draw of light alone, in a box about the eye that comes round on itself as the specks do. Those that
  do not show are folded away to nothing, and so are the specks.
- **The surge** under the swell carries the weed, the specks in the water and the eye to and fro together (`surge` in
  `materials/nodes/sea.ts`, `rocking` in `Ocean.ts`).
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
  - As it runs in it darkens, is drawn up into `fluted` water with froth on it, which pours up it (`pours`), and ploughs the sea
    up white at its foot (`boils`).
  - **It must look wet.** Its flutes are relief: they take the light on one side and mirror the sky, and light comes green through the
    thin of it under the crest. Without those it is black cloth with a pattern printed on it.
  - **Its froth is lace on lace**, drawn out by the climb and thin at its edges (`froths`), thickest at the foot and the crest (`cover`).
    Bend it by a few metres only: any more, and it is marbled paper.
  - **Its crest goes on up out of its face and only then over.** Bent there at once, it has a fold right across it, like a cloth.
  - **Never let a pattern on it be read at a size that goes by how far off it is.** It is watched as it comes, and all of the
    pattern would slide along the face. Read each at its own size, and let one give way to the other.
  - **Its crest comes down in a barrel** (`closes`), one curve from its foot up its face, over the eye and down to the ground
    inland (`round` in `materials/tsunamiMaterial.ts`), a curtain of water falling before it. It shuts the sky out, so what is
    left of that is a slit ahead, and `light` in `world/WaveFalling.ts` dims the rest.
  - **White water runs in before it** (`Breaker.ts`): fronts of foam with rags of spray torn off the top. The wave lies behind
    everything, but these stand in the place, and go over the rocks and houses one after another.
    - The sea hides the foot of them where it lies over that, for it writes no depth itself: otherwise all that is under water near by is cut
      out of them.
    - They write no depth, or the lens takes them to be out of focus. So their rows are drawn with the nearest last.
    - Their hollows darken by degrees and never to one flat shade, they have hardly a colour, and their upper half comes apart into spray. Flat
      shades and firm tops make snow on a rock of them, and even round heads make cotton wool.
    - Their foam is cut from noise in three dimensions that moves with the front. Laid along their faces it smears at every fold.
  - **What falls off it round the player** is `Deluge.ts`: sheets of white water, the nearest in front of the eyes. Each is
    two falls, one through the other, in heads hardly longer than they are wide: drawn out any longer, it hangs like a curtain.
    It is all there is to see for half a second at the most, and darkens as it thickens: any longer, and it is noise on a screen.
  - **The tide turns** (`Tide.surge`): the level of the sea itself comes up the beach, so it is waded in and sounds like any water.
  - **Nothing far off comes in slowly while its crest comes down** (`isAtOnce` in `rendering/Arrivals.ts`). The view kept as a room is
    built would lie over the moving water, as it was a second ago, with a bright line round it.
  - Whoever it strikes sees nothing of the place after that, only `rendering/BeneathWave.ts`: a place of its own, drawn to a texture
    the film grade shows instead. It holds black water in clouds, grit and bubbles, and all of `rendering/wreckage.ts` carried round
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
- **What runs out to the horizon fades to `horizonAir`** (`rendering/skyAir.ts`), worked out in the vertices: the sky's own colour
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
