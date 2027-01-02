# src/world: the world as it is walked

`src/design/` holds the rules: what each place is, and how often, how near and how long each thing happens
([`../design/AGENTS.md`](../design/AGENTS.md)). This directory carries them out while somebody walks: the plan and its
saves, the chunks round the player, what is solid, the doors, and everything that happens to them on the way. A rule with a
number to tune goes in `design/`, and what remembers, waits or moves goes here.

| File | What it does |
| --- | --- |
| `WorldLayout.ts` | What each chunk is and what each edge between two is, worked out from the save, the fixed chunks, the curated plan and the seeded rules, in that order |
| `worldSave.ts`, `WorldShelf.ts`, `shelfDatabase.ts` | A world's save and how it is read back, and the shelf of every world walked |
| `PlanAhead.ts`, `planMirror.ts`, `airPlan.ts` | The plan worked out off the page by a worker that keeps a mirror of it (§ The plan ahead) |
| `chunkKeys.ts`, `zoneMap.ts` | The keys chunks and edges are kept by, and where the zones lie |
| `curatedPlan.ts`, `curatedMap.ts` | The curated world laid from its plan, frozen and patched, and drawn as a map |
| `onlyWay.ts`, `pockets.ts`, `roomBlocks.ts`, `tunnelRuns.ts`, `skyWalk.ts` | What the layout asks of many rooms at once: the one way left over a line across the walk, which rooms hang by one way in, which make one hall, and how tunnels and the ways over the clouds run on |
| `ChunkStreamer.ts`, `StandInRing.ts`, `StandInSheet.ts`, `nearby.ts`, `worldFiles.ts` | Building the chunks round the player nearest first, the stand-ins past those, what is drawn only from near, and what is fetched before the first room |
| `WorldPhysics.ts`, `Obstacles.ts`, `FootingIndex.ts` | What is solid and where a body stands, whether it has room, and what the ground underfoot is made of |
| `HeldFast.ts`, `FallenIn.ts` | Nobody is held (below) |
| `DoorSystem.ts`, `doorPlaces.ts`, `Knocking.ts` | Every door's state and motion, where someone stands at one, and the doors that knock |
| `sightLines.ts`, `lookingPlaces.ts`, `Gaze.ts` | What can be seen from where, and what holds the player's eye |
| `WayFinder.ts`, `WayThrough.ts`, `WayAhead.ts`, `WayCome.ts`, `hallAhead.ts`, `footholds.ts` | Finding ways on foot: to a place, out of a room, to where somebody would be met, and back |
| `LeadingLight.ts`, `Sensing.ts`, `signsRound.ts` | What shows the way on to someone lost, or keeping still |
| `restingPlaces.ts`, `placesToWake.ts`, `Sleeping.ts` | How a body rests on each kind of seat, where it may wake, and sleep in the dream |
| `Unease.ts`, `Bearing.ts`, `Shelter.ts` | The director of uneasy moments, how the player carries themselves, and whether they are out of the weather |
| `BeastHunt.ts`, `BeastPack.ts`, `StandingBeasts.ts`, `Stalker.ts`, `LurkingWolf.ts`, `wolfSpring.ts`, `crawling.ts` | The wolf, the goat and the wrecks that hunt, those that join in, those that still stand, and the wolf in the tunnel |
| `DreamerStatue.ts`, `statuePlaces.ts`, `StoodPlaces.ts`, `LookedAt.ts`, `LostPiece.ts`, `HandInHand.ts`, `Company.ts`, `InTheGlass.ts`, `TakenByDark.ts` | The statue that comes and goes, and each way of meeting it |
| `WaveFalling.ts`, `Abyss.ts`, `SeaDraining.ts`, `SeaLock.ts`, `LockPassage.ts`, `LockBasin.ts`, `StairPassage.ts` | The great wave coming in, what waits in the abyss, the sea going out of the rooms, the locks and lifts, and the emergency stair of the metro |
| `WeatherSpells.ts` | One weather turning into the next as the player walks |
| `LampWatch.ts` | When a bank of the lamps in the lid of the megastructure is switched near enough to be heard |
| `Uncovering.ts` | How much of the megastructure can be made out, more the deeper the player has come |
| `Autopilot.ts`, `Playthrough.ts` | A dream that walks itself, and the record it keeps ([`README.md`](../../README.md) § Playthroughs) |

## Rules

- **Only `WorldLayout` says what a chunk or an edge is**, and only building a chunk commits it. Whatever looks ahead reads
  the plan without committing anything.
- **The save must still read every world players have kept** (`worldSave.ts`). A new field is optional, and its absence means
  what it meant before the field was there.
- **Whatever takes longer than a frame is done a little each frame**, as a generator the frame steps on (`shared/steps.ts`
  runs one through where there is no frame to keep). Searches over the floor go this way.
- **Nothing is seen to come, go or move that should not.** The statue, the pieces and the beasts change only out of view
  (`statuePlaces.ts`, `sightLines.ts`).
- **`Math.random` belongs to passing moments alone** (§ Unease). Anything the save or a chunk keeps is seeded.

## The plan ahead

Settling a room goes through hundreds of others, and choosing the way on through thousands, which froze a phone for up to a
second every few rooms. So a worker does it (`PlanAhead.ts`), with a `WorldLayout` of its own over a copy of the save:

- it settles the rooms to be built, the stretch the dreamer chooses and the far view's plans, and bakes the air round the
  player (`rendering/atmosphere/AirBake.ts`);
- the page takes over only what each answer changed (`WorldLayout.adopt`), so the save is written as if the page had settled it.
  `tests/planMirror.test.ts` holds the two to the same rooms;
- **whatever changes the plan sets `dirty`**, which counts up `revision`: an answer the page's own changes have overtaken is
  let go, and the worker is told the world again;
- a phone has one worker to plan and to draw the chunks (`plansApart` in `rendering/quality.ts`), since in Safari each takes near
  a hundred megabytes before it has done anything. A room's plan goes first, then the chunks, and what lies far off with them in turn.
  The worker is let go of after so many answers, and the next is told the world whole;
- the page still plans for itself where there is no worker, as the world opens, and for a room the player is about to step into.

## Where worlds are kept

Every world the player has walked is kept, one save to a world, in two places:

- **The world being walked is in `localStorage`** (`worldSave.ts`), saved every few seconds. Only there is a
  save certain to be written as the tab closes, but there is room for only a few worlds.
- **The others are on the shelf** (`WorldShelf.ts`), in IndexedDB (`shelfDatabase.ts`). Opening a world puts
  the last one away and brings the new one out. A world leaves `localStorage` only once the shelf has it, and one
  nobody walked is not kept.

A world in both is newer in `localStorage`. The shelf keeps a small card beside each save, so the gallery of
dreams (`ui/KeptDreams.ts`) never reads whole worlds.

**In the desktop version the shelf is a folder of files** that a store may copy between computers (`travels` in
`shelfDatabase.ts`). It then holds the world being walked too, laid down each time the player leaves off, and of two
copies of a world the one walked longest is taken up.

As the player pauses or closes the tab, `App.leaveOff` draws the view once more and keeps it in the save, as a
small JPEG with the time (`save.left`). A world left before there were pictures shows a photograph of its room.

## Nobody is held

The player never steps where their body does not fit, neither into a gap nor off an edge into a slot (`walkCircle` in
`WorldPhysics.ts`), since there they would be pushed at from both sides and never get back out.

Someone who still pushes on for a few seconds and gets nowhere may be wedged, or down a hole with no way out. `HeldFast.ts`
then looks for a way they could go, crouched, off any edge and with every door open, a little each frame:

- **Where there is a way**, nothing happens, and the next look waits longer.
- **Where there is none**, their eyes fall shut, and open on the last place they came by that leads on.

It leaves alone whoever stands in water, who climbs out by themselves over whatever edge they push at (`wayOut` in
`player/PoolClimb.ts`), however deep it lies.

A crack in the ground (`addFissure`) is the one place nobody climbs out of. They fall as far as its water really lies, go under,
and `FallenIn.ts` has their eyes fall shut and open a few steps back from the edge (`player/tests/fissure.test.ts`). Its water
stands over their head, and nothing on the way through a room may lead over one but a bridge: the walk graph takes it for a hole.

It is a net, and no excuse for a room with a hole in it: mend the room. How soon it looks is in `heldConfig`.

## The light over the way on

**Someone getting nowhere is shown the way by a lamp.** Once they have walked `leadingLightConfig.lostAfter` seconds without
getting any further along the band than they have ever been, the lamp nearest where the way on foot leaves their room burns
brighter than the others, swelling and sinking slowly (`design/leadingLight.ts`, played out by `LeadingLight.ts`). That way
is looked for from where they stand (`App.lampOverWayOn`): about one room in forty can only be crossed by going round
through others, and a lamp over the opening on the map would lead them to a wall. It goes back to itself as they get on,
and moves from room to room with them until then. Standing still and looking is not getting nowhere, so it counts for
nothing. A room with no lamp within `within` metres of that place has none.

## Keeping still

**Someone who sits, lies, leans or crouches without a step is shown the way.** After a few seconds the sound of the place draws
back, and then one thing round them shows where the way on leaves the room (`design/sensing.ts`, played out by `Sensing.ts`).
Nothing says so.

- **A sign never lies**, as an arrow never does. It goes by the way on foot from where they are (`WayThrough.ts`), and where
  none is found there is no sign. The wind and the push from behind go by a point `shows` metres along that way, so nobody is
  led into a wall.
- **The mood gives it its manner** (`manners`). Gentle places draw them on from ahead: the wind comes round to blow that way
  (`rendering/weather/WindTurner.ts`), the lamp over the way burns brighter (§ The light over the way on), or a bird, a bell, a
  telephone a long way off or an old song is heard from there. An eerie one falls all but silent first. Dark places push: a door behind swings
  shut and then somebody knocks ahead, once, or the lamps behind sink.
- **One sign at a time**, the first the place has what it takes for (`signsRound.ts`), and not the same twice running. Only
  someone who stays on, with nothing yet but a sound, is given something to see as well, so the way can be found with the
  sound off.
- **How they have walked turns it.** Someone fleeing is pushed even in a gentle place (`pushedFrom`), and someone who opened the
  last door that knocked is shown sooner (`keener`).
- **One knuckle is a sign, three ask to be answered.** The knock ahead is a single one, so it is never taken for a door that
  knocks (§ Knocking doors), and it is heard through whatever hush there is.
- **What is seen outlasts their getting up** by `outlasts` seconds, or until they come as far as it shows.
- The wind keeps its heading while a front or towers of cloud stand upwind, which would swing round the sky with it.
- Nothing shows while something uneasy plays, beside the statue, or at home.

`?sense=<sign>` has only that one sign come, where the place has what it takes. It needs a whole world, not `?zone=`.
`tests/sensingRooms.test.ts` sits down in rooms of real dreams and holds every sign to the way on.

## Unease

Now and then, something is wrong (`design/unease.ts`, played out by `Unease.ts`):

- steps keep pace a beat behind yours, and stop when you turn round;
- the lamps around you stutter and die, the hum with them, and in the dark comes a breath or a knock;
- the sound of the place drains away to a ringing in the ears, until a door slams;
- a breath, or a whisper, comes close at one shoulder, often from just behind;
- someone runs far off;
- three knocks sound on the wall beside you;
- a door you passed swings shut behind you, the oftener the more you flee (§ The dreamer);
- a low drone swells with a quickening heartbeat as the dark closes in from the edges of the view, and cuts
  off dead;
- a dark figure stands at the edge of sight, gone when you look (`rendering/Glimpse.ts`), and out in the snow it is
  more often a wolf, its eyes as dark as the rest of it;
- the lamps go out one after another behind you, and the dark comes on after you (§ The dark that follows);
- in the forest and the snow a stone wolf you walked past comes growling after you, in the works a wrecked machine gets
  up off the ground and lurches after you, and in hell a goat comes from rooms away and never stops (§ The beasts that hunt).

Nothing ever happens, save that the last three can reach you. The dark leaves no mark. The beasts drag you off.

None of it begins while the player is in a refuge, a cabin that still keeps the weather out (`Shelter.ts`).
Nothing knocks there and no statue moves.

Save for the wolf, the wreck and the goat, they come only where the mood is uneasy: `eerie`, `creepy` or `menacing` (the mood's `unease` trait). Each
kind plays only in the moods it lists (`uneaseConfig.kinds`), and some only a few times in a world (`times`):
the far-off runner and the swell once, the dark twice, the figure and the hush three times, the wolf and the wreck six. The goat has no limit. The save counts them (`unease`).
The dark counts once it has come `near`. One turned back before that was hardly noticed, and counts only after
`uneaseConfig.dark.unnoticed` of them.

None comes in the first minutes of play, and after each the world lets things be for a while
(`settleSeconds`, `cooldown`). Their odds follow each zone's `pressure`: high in the sewers, the caves, the
car park and the forest, low in the open fields, none at home. Burrows press three times as hard, dead ends
harder, and so does the world where it frays. Some uneasy places are haunted (`isHaunted`, `haunting`):
walking into one sets a moment off, even a little before the rest after the last is over. The same places
are haunted every time. The sounds are in `audio/dread.ts`. The dark closing in is the
grade's `u_dread`. Failing lamps dim the fixture and spot lights near the player, and the room's light with
them. Unease, the statue that comes and goes (§ The statue behind you) and the beat of a knocking door (§ The
dreamer) are the only parts of the world that roll `Math.random`: they leave nothing behind.

### The dark that follows

Lamps die behind the player with a clunk each, up to a front that stands in the world, and the place's sound
drains as it nears (`design/followingDark.ts`, tuned in `uneaseConfig.dark`). It moves by how they move:

- **Walk**, and it comes up to `follows` metres behind, then keeps pace.
- **Jog or sprint**, and it gains on them, `gaining` faster than they go, so a long run brings it up to them.
- **Stop**, and it stops where it is. After `patience` seconds of standing still it draws off, or after
  `patienceWarned` where the statue holds up its palm to them (§ The statue before the dark).
- **Turn and walk into it**, and in under a second (`faced`) it draws off for good, the lamps coming back on.
  Before it is `near` they cannot make it out, so walking its way only holds it there.

If it catches them, all goes black for a few seconds with only their own breathing to hear. Then the light
returns to the same room, and they can walk and open doors all the while. It swings round behind them as they
turn a corner, and leaves by itself after `longest`. It comes only to someone walking under a roof, and draws off
where they come out under the sky. It leaves nothing in the world. It never comes of itself before the player has seen
it take the statue (§ The dark takes the statue).

### The beasts that hunt

Three beasts come after the player: a stone wolf in the forest and the snow, a goat in hell, and the wrecked machines of
the works and the burning yards (`design/huntingBeasts.ts`, played out by `BeastHunt.ts`). One kind hunts at a time, and only
wrecks hunt together. What sets one apart from another is in `beasts`.

**There are three wolves**, and the mood of a place says which is met there (`design/wolfBreeds.ts`, cut in
`construction/props/wolfBuilds.ts`). Statue and hunter are the same breed, so what comes is what was walked past:

| Breed | Moods | To whoever meets it |
| --- | --- | --- |
| `watchful` | `serene`, `dreamy`, `curious`, `hopeful`, `solitary`, or none | As large as a wolf is, with long eyes that look straight at them |
| `starved` | `lonely`, `melancholy`, `eerie` | All legs and ribs, as tall at the shoulder as the old one, with small sunken eyes. It is met most in the snow |
| `old` | `creepy`, `menacing` | Very large and maned, its head under its shoulders. The one in the tunnel is one too |

`?mood=` shows each, as in `?archetype=wolfRidge&mood=menacing`.

**A wolf that is alive has a whole face.** The saw has slipped the two halves of a stone one's apart; they have met by the time it
comes, so its eyes are level (`cutApart`).

**The wolf** wakes behind the back of a player who has walked past it (`huntConfig`):

- **It sleeps** until they have seen it from near and left it out of view (`wakes` in `beasts`), so no stare harms or wakes
  one that stands in its place. The first they pass in a world always wakes, and some of those after it. Any mood will do.
- **Its place stands empty** while it hunts (`StandingBeasts.ts`). Those that may wake are the wolves `addCutWolf`
  stands in the forest and the winter, a kill's among them, never one stopped in a leap
  (`ChunkContext.standBeast`).
- **Look away**, and it stalks nearer, faster than they walk. Behind the back of someone who jogs it gains on them too
  (`chasing`), and only a sprint is faster. Far off and unseen it keeps up even with that (`arriving`), so sprinting wins
  room, not safety.
- **Stare at it**, and it slows until it stops in the middle of a step. It still covers ground as it slows, so a late
  look can be too late. Only the middle of the view counts (`middle`).
- **Keep staring** for `holds` seconds once it has stopped, from within `holdsWithin` metres, and its eyes go out. It is
  stone for good. Left well behind, it is back in its place once nobody sees either. From further off a stare only
  stops it.
- **Let it come within two metres**, or a little more of a larger one, and it springs (`wolfSpring.ts`, timed by `springs` in `beasts`):
  - It crouches where it is and snarls as they are turned to face it. Then it crosses the rest in a burst, its paws ahead of
    it and its jaws wide.
  - It bears them down and stands over them, and its jaws close round their face as their eyes shut. However large it is and
    however low they are, its head ends right before their eyes.
  - Someone who has asked their system for less motion is neither turned nor thrown (`struck`).
  - The dark cuts its cry off, and it drags them away. It is gone from where it once stood too. The save keeps which
    (`wolvesGone`), and how many have hunted (`unease`).
- **Its paws stay where they come down**, each on the ground under it, however steep that is and however it turns
  (`rendering/wolfTread.ts`), as do those of the one in the tunnel.

It sets out straight for them or for the way they walked past it, and follows that, cutting corners. It never leaves
the kinds of place it hunts in, enters water or comes within `fromRefuge` metres of a cabin. Held up by any of these, or by something it
cannot get round, for `patience` seconds, it turns to stone where it stands.

**The goat** wakes from no statue. No goat stands in hell as a statue, for that would give away what walks there. It sets out from
a room far off some time after the player comes into hell, and always knows where they are (`stalkConfig`):

- **Far off it is only heard**, its hooves and now and then a scream. `Stalker.ts` walks it from room to room over the
  plan of the world, by the shortest way on foot, so it comes through places not yet built. It hurries while it is very far.
- **It steps out into the world unseen**, a few rooms off, where those stand built, and finds its way over their floors, up
  and down their stairs and round what stands in them (`WayFinder.ts`). Both searches are spread over frames.
- **Nothing stops it**, no stare and no distance. It keeps one `pace`, a little slower than a walk, so it reaches only someone
  who stops, turns back or loses their way. A shut door holds it for a few seconds, and it is heard striking it.
- **It comes on all fours**, its elbows higher than its back. Within a few metres it rears up onto its hind legs and walks
  (`rears`), save under a roof too low for it.
- **It crawls through tunnels** on its belly, its head along the ground (`crawls`), and slower than someone crouched, so
  they get away down one too. It goes down before the mouth and rises only once all of it is out. It squares up to the
  mouth, folds round the corner at its waist and keeps to the middle (`crawling.ts`). There it lunges low instead of
  leaping.
- **It gives up only where they leave hell**, and nothing of it is heard anywhere else (`hears` in `App.ts`). Once
  it has caught them it rests a while, and sets out again from far off.

**A wreck** lies on its face where it broke down (`layWreck` in `design/archetypes/industryKit.ts`). Those with their legs gone never
move. One that is whole wakes as a wolf does, behind someone who has walked right by it (`wakes`):

- **They must have passed it**, seen, within a few metres and on its own floor. One down on the hall floor sleeps on
  under someone on a deck above. It waits until they are well on their way and cannot see it.
- **It gets up**, onto its knees and then its feet, in `rises` seconds, its eye and its furnace lighting.
- **It draws on the lamps round it** each time it cries out, so they sag and stutter as it gets up (`powerDrawn` in `App.ts`).
- **It lurches after them**, stamping with one foot and scraping the other after it. No stare stops it. It is slower than
  the goat (`pace`), finds its way as the goat does and breaks down doors, so it is easy to walk away from and hard to be
  rid of.
- **It never reaches for them.** Near them it clutches at its own head, and it comes down on them because it gives way.
- **Its motor catches** every so often (`catches`), and it is thrown forward for a second or so, roaring, faster than a walk. That
  reaches someone who lingers near it, not someone who walks on.
- **It is no good on stairs**, up or down (`stumbles`). It goes there at less than half its pace, its motor never throws it
  forward, and thrown at the foot of one it trips over it. Every few seconds it misses its footing and goes down on its
  knees, so stairs are the way to get rid of it.
- **Others get up too** (`joined`, `BeastPack.ts`), one every so often and three at most, each only once they have
  walked past it as they did the first. They keep off one another's heels.
- **It breaks down again** after `lasts` seconds on its feet, once another of them has the player, or where they leave the
  works. Left behind, it is back where it lay. One that caught them is gone for good, as a wolf is.

**A wolf's eyes are eyes**, never two dots (`construction/props/wolfEyes.ts`): long and slanted under the brow, or small and
sunk in the skull of a starved one, and blank. They have
no pupil and no iris, only the burning, molten down the middle and
dark red at the lids. **Only a wolf that is alive has them**: the one that hunts, until it is stone again, and the one in the
tunnel. The stone wolves and the one at the edge of sight have none, so lit eyes always mean it is coming. From afar they are
drawn a little longer than they are, so that they still read as eyes.

**The goat's eyes look back** (`construction/props/goatEyes.ts`): round and black in a burning rim, with a pale iris and a goat's
pupil, a black bar with a thread of fire in it. Everything in hell is red, so they are the one cold thing there. The bars
stay level with the ground however its head is tipped, as a goat's do. Its brow leaves them wide open, for under a lower one it looks tired.

**Caught by any of them**, the player is dragged off (`dragConfig`). All is dark, with only the sound of it (`audio/dragging.ts`).
They come round on the floor of a room they had come through (`WayCome.ts`), five rooms back for the goat and two for
the others, or as many as there are. For a minute or two they limp and soon run out of breath (`hurt` in `player/Stamina.ts`).
The map, the discoveries and everything else in the save stay as they were.

### The wolf in the tunnel

The swamp ends in a bank from one side to the other, and the only way out is a hole in it too low to stand up in
(`wolfTunnel` in `design/archetypes/wolfTunnel.ts`). A wolf is lying in there, as Gmork lies in his in *The Neverending Story*. It is no
uneasy moment that may or may not come: every walk out of a swamp has it, once (`design/lurkingWolf.ts`, played out by
`LurkingWolf.ts`).

- **The hole is pitch dark**, though it stands under the open sky (`rendering/weather/AGENTS.md`). Nothing in it is heard.
- **From a few steps off it is only a dark hole.** Come right up to it and face it, or begin to creep in, and two green eyes
  catch fire (`looksIn`): straight in under the bank, from as near as the bank lets anyone come upright, or nearer.
- **It stares**, its eyes flaring and dying down to a steady burn (`eyesKindled`), and does not move for several seconds. It growls
  from the moment they open, louder and louder. Then it creeps on towards them (`wakes`), or comes at once for whoever makes off.
- **It is an old one, and larger than any in the wild** (`size`), its shoulders as high as a person. It is the only one whose eyes are green.
- **In the dark its eyes loom** larger, further apart and brighter than they are (`looms`), or they would be two specks from there. They
  come down to their own size as the rest of it comes into the light.
- **It comes**, on its belly as far as the mouth, and on its feet from there, faster than anyone runs (`comes`). No stare stops
  it. Out of its reach, it is back in its hole once nobody sees it.
- **It springs as any wolf does, and all goes dark**, its eyes flaring as it comes (`springs`). A bough breaks. They come round on the ground before the hole, hurt, with the wolf dead
  beside them, run through on a broken stake. It lies there for good, to one side of the way in and never across it, and the tunnel is empty. The save keeps that (`wolfSlain`).

**Nothing else leads on.** `tunnelOut` in `WorldLayout.ts` stands it in the last room of the swamp on the way on, where
that comes out on open land, or as near to it as it can. `onlyWay` then walls off every other way over that line, right across the
walk (`onlyWay.ts`), in rooms nobody has been near. A room that only the far side reached goes over to the far side, so none is
cut off. Where both sides open onto one beach, whoever will may wade round. A walk whose every swamp room lies by the sea, or
comes out under a roof, has none.

`?archetype=wolfTunnel` has one in every room, and the wolf alive again on each reload.

### The statue behind you

Turn round, and someone cut from slate stands where nobody stood (`design/dreamerStatue.ts`, played out by
`DreamerStatue.ts`; the figure itself is in `construction/AGENTS.md`). It is no uneasy moment and has no
mood of its own: it waits while one plays, but for the dark (§ The statue before the dark). Its only sound is a sigh.

- **It sighs when it has come in behind them**, a few seconds after and once more if they have not found it
  (`statueConfig.sigh`), heard from where it stands. Anywhere else, and once found, it is silent.
- **It never changes while it could be seen.** It comes and goes only outside the view and a margin round it, its
  shadow too, or behind a wall. Where the player's room or its own holds a looking-glass, it does neither.
- **It stands on open, level, dry floor** (`statuePlaces.ts`), clear of doors, openings, stairs and low lamps, with
  room to pass it all round. It is never found at home, nor in the first minutes (`settleSeconds`).
- **Behind means avoided.** The first time it waits at the far end of the room. Each time the player breaks into a
  run from it, it stands a step nearer (`distances`), never within arm's reach.
- **Its pose answers what they last did** (`postures`): fled, stared, sat down by it, or passed on. It sits only on a
  free bench or pew with nothing at its knees, and stands where a look round finds none.
- **Walk up to it and it stays.** It goes only once they have left it and turned away. The next time it stands
  ahead, beside the opening the journey leaves the room by, and points through it. **It never lies**: with no
  way on known, it does not point.
- **Where it breaks says how it was met** (`stateFound`, `construction/props/AGENTS.md` § The statue of the dreamer). Running
  from it, or leaving it to the dark, takes its body apart, a third more each time (`wearOf`). Staring at it opens its head. Walking past it, more
  than once, leaves its waist missing. A kindness (`kindAnswers`) mends a step of each, and draws it together once
  nothing is left to mend. So the first answer already shows at its next coming, and nothing explains it.
- **It is broken before it comes, and never changes while it stands**, as what the save remembers changes only as it
  goes. Its raised palm and the one on the lawn at the end (`save.echo`) are as broken as the rest.
- **In the dark it has eyes** (`statueConfig.eyes`): two points of light, level with each other however far its head has
  come apart. They open slowly where little light falls on its face, or as the lamps round it die, and are gone at once in
  the light. So whoever can make out its face finds it blank.
- **In the dark it may look at the way on** (`statueConfig.looksOn`). It looks at them first. If the way on lies well aside
  of them, then the next time they glance back it faces the opening they are not taking (`turnedToWayOn`). It turns once a
  visit, unseen, and only where it can see that opening. From far round the hood hides its eyes, and its body tells it.
- **It may keep a place for them** on a bench (§ The empty place), stand where they stood (§ Where they stood), go in
  first at a door they left knocking (§ It goes first) or hold out its hand (§ The hand).
- **It is seen `times.behind` times in a world, and `times.ahead` ahead.** A coming nobody noticed does not count,
  and none follows its last meeting (§ The last meeting).

The save keeps the counts, the nearness, the last answer, how often each was given and what was stared at
(`statue`, `types/statue.ts`), with which of its scenes were found, and nothing of it is in a chunk. Architect mode shows the counts and answers. `?statue=behind`, `ahead`, `looking`
or a pose brings it within seconds, again and again, and leaves the save as it was. A `:0` to `:3` after it, as in
`behind:2`, keeps it that many thirds apart. Two more figures, `0` to `2`, open its head and empty its waist, as in
`behind:312`, and `:kind` draws it together. Pointing ahead needs a
journey, so try it in a whole world, not with `?zone=`.

### A piece of the statue

Something stands on the floor of a lit room on the way: a stone hand reaching up out of its sleeve, a hooded head, or a
slab of someone's waist. Stay by it for a few seconds, look away, and it is gone. The next time the statue is found, a step
of what was broken is whole (`LostPiece.ts`, tuned in `statueConfig.pieces`).

- **It is what is most plainly missing** (`pieceLost`): the waist of one passed by, the head of one stared at, or else the
  forearm of one run from. A statue that is whole loses nothing, and nor does one met for the last time.
- **There is one for each time the statue was met**, never while it stands. It lies beside the opening the journey leaves
  the room by, only where there is light to see it. One nobody saw is laid again further on.
- **Staying by it is a kind answer** (`gathered`), like sitting down near the statue: it counts towards peace.
- **Nothing says so.** It has no prompt, no sound and no count, and it goes only unseen, so that it never reads as something
  to collect.

`?statue=piece` lays one within seconds, again and again. A state after it says how the statue broke, and so which piece: `piece:1`
the hand, `piece:010` the head and `piece:002` the waist.

### The statue looking at what they looked at

Some way on, they come into a room and someone in stone is standing before a painting, a horse or a piano, looking
at it: a thing of a kind they stared at earlier (`design/lookedAt.ts`, found by `LookedAt.ts` and placed by
`lookingPlaces.ts`).

- **Once in a world, to someone who has met it.** It takes the place of one coming behind or ahead, and counts
  as that one once seen. Where nothing fitting is near, the coming is as it would have been.
- **What it keeps in mind** is each motif held in view `held` seconds at a stretch (`rememberStared`), kept in its
  own memory. It looks for the very same thing, the latest first, and then any painting for a painting. A small
  thing left behind, an oddity that is the room itself and a picture hung overhead (`raised` on its sight) are
  never looked at.
- **It stands in a room on the way** up to `rooms` on, built and never walked into, so the thing is another one.
  It is turned to the thing, a few steps off on the same open floor any coming takes. It counts as found once
  they see it from inside that room.
- **The thing shows past it.** From where they come in they see its back or a back three-quarter (`turned`), at
  least `shows.share` of the thing's width beside it, and both in clear view. Where that cannot be had, or the
  thing's radius is under `distance.narrowest`, it does not come to it.
- **It comes and goes unseen**, as ever. While its place is in view it holds that coming back for `patience`
  seconds. Unseen, it waits longer than behind them (`leaves`), and a coming nobody saw does not spend it.
- **It shares the comings with the empty place.** It goes first where both have somewhere, and after one nobody
  saw it leaves the next coming to the others.

### The statue before the dark

The lamps die behind the player, they hurry on, and round the next corner the statue stands in the light, facing
them, its palm raised. Stop, and the dark stops too, then soon draws off. This is how the dream teaches that the
dark gains on whoever runs from it, with no word or sound.

- **It never blocks or harms.** Run past, and the dark does as it always does.
- **It never lies.** It comes only while the dark comes on. Where the dark goes before they find it, it leaves as
  soon as it can do so unseen. Rather than vanish in sight, it stays to be found late, and that counts for nothing.
- **Its place is where they are going** (`WayAhead.ts`, tuned in `statueConfig.warning`): hidden from them
  now, come upon from `seenFrom` metres through a door or round a corner, lit by a lamp on the side they see, and
  met from the front by as many of the ways on as can be. If they turn elsewhere it looks again. The search is spread over many
  frames, and the dark never waits for it. With no such place, the dark comes alone.
- **It happens once in a world**, to someone who has met the statue before. It counts (`warned`) once they see it
  while the dark comes, and takes none of its `times` behind or ahead.
- **Their answer is remembered.** Stopping until the dark draws off is `heeded`: next time it stands ahead and
  points the way. Running past is `fled`. The dream learns nothing about the dark itself from a stop before the
  palm (§ What works on the dreamer).

`App` passes plain facts between the two (`types/followingDark.ts`): `Unease.ts` and `DreamerStatue.ts`
do not know each other. `?statue=warning` brings both within seconds, again and again, and works with `?zone=`.

### The dark takes the statue

Down a long lit hall, all goes black for a blink. As the light returns, someone in stone is running up the hall towards
the player, looking back over a shoulder at lamps that die behind them. Another blink and they are nearer, stumbling.
Another, and they are down on one knee, a hand held out. Then the dark has them. Two eyes open in it, and it comes on.

This is how the dark that follows is first met, and each long walk should hold it once (`design/takenByDark.ts`, played out by
`TakenByDark.ts`). It is due after about twenty minutes (`takenConfig.due`), and takes the first hall that fits
after that, whatever its mood.

- **What the player does decides it** (`answerToTaken`). Walk into the dark, and it draws off, and the statue stands there
  with open arms, a step of it mended: `rescued`, a kind answer. Stand by until the dark leaves, and it is `left`, a step
  more broken. Run, or be caught, and it is `fled`. Broken so, it has lost a hand, which may lie further on
  (§ A piece of the statue).
- **The dark is the same dark.** Once it has the statue, `Unease.follow` takes it on from where it stands, by the rules
  above, but it counts among no `times`, teaches the dream nothing, and forgives a moment's more walking on (`grace`).
- **Its eyes come with it**, nearer whenever the player looks away, or, watched, as they shut and open again. They are
  larger and brighter than the statue's in a dim room (`takenConfig.eyes`), and the dark leaves their light alone.
- **Nobody ever sees stone move.** It comes and moves only in the black of a blink, in the dark with its eyes shut, or out
  of view. The blinks are more than a second apart, so nothing flickers.
- **The hall** (`hallAhead.ts`) runs from the player the way they look, never from the hallway of home, roofed, clear and level for at least
  `hall.from[0]` metres, with the statue in the light and nothing beside it to hide it. Looks for one are frequent and must
  stay cheap: the likeliest reasons against it are tried first.
- **It counts once they have seen it** (`taken`). An attempt nobody saw, or broken off by a pause, comes again further on.

`?statue=taken` plays it within seconds in the first hall looked down, again and again, and works with `?zone=`.

### The empty place

The statue sits at one end of a bench or a sofa, and the other end is free. Nothing says why. Sit down there, and for
a while nothing happens at all. Stay, and the room answers (`statueConfig.beside`): a lamp that was dim comes on, the
light warms, and the sound of the place draws back. It stays so while they are in the room, and fades once they leave.

- **It is one of the statue's ordinary comings**, met behind or ahead, and counts as one. So it comes no oftener for it.
  Wherever the look for a place finds such a bench, out of view in the room or in the next `rooms` on the way, it sits
  there instead. A coming that is due waits up to `patience` seconds for one, and then comes as it would have.
- **It comes only to someone who has met the statue**, and until they have stayed once. Getting up too soon spoils
  nothing: the room cools again, and the place may be kept for them another time.
- **Two share one bench** (`besideOn` in `statuePlaces.ts`). The statue keeps to one end, its elbows clear of the
  arm, with `apart` metres at least from its hips to theirs. The two halves of a divided bench count as one. A bench
  too short, with things left lying near where either sits (`Seat.strewn`), or with no room to pass its knees, is left
  alone. The player is offered the free part alone (`seatsLeft`).
- **Nothing uneasy begins** from when they sit down until the room has cooled, the dark included, and no door knocks.
  What was already playing ends first, and only then do the still seconds count (`Company.ts`).
- **It never touches them or turns to them**, and it is still sitting there when they get up. It goes unseen, as ever.
- **Nothing in the room changes for good.** The dim lamp is a working lamp turned down (`rendering/TiredLamp.ts`),
  out of sight. Only what the statue remembers is saved: staying is `joined`, a kind answer, and next time it stands
  ahead and points the way.

`?statue=beside` keeps a place within seconds, again and again. Benches are far apart, so try it where there are
some: `?zone=street&archetype=busStation` or `?zone=brutalist&archetype=clerestoryConcourse`.

### Where they stood

They linger somewhere, walk on, look back, and someone in stone is standing on that very spot, looking at what they
looked at. Where they sat, it sits.

- **They linger** by staying within `still` metres for `least` seconds (`statueConfig.stood`, followed by
  `StoodPlaces.ts`). The last `kept` places are kept in mind for the visit alone, each with the way they faced longest.
- **It comes while the place is near**, out of view, and in plain sight once they turn round (`placeWhereStood` in
  `statuePlaces.ts`). Where the spot is too tight to pass it, it stands up to a step back. It sits only on a seat
  any sitting coming could take.

### It goes first

A door knocks, and they walk past. They look back, and the statue has its hand on the handle. They look away and back
again: nobody is there, the door stands open, and the knocking has stopped.

- **The door is one still knocking** that they heard, came within `near` metres of and are leaving (`statueConfig.door`,
  `KnockingDoors.left`). For someone who has left a door knocking before, any they hear will do. A door
  knocking on the way counts as well as a dead end's.
- **It stands beside the doorway, never in it** (`doorPlaces.ts`), past the free edge of the leaf, so they can still
  open the door themselves. That answers the knock as ever. Only a single swinging leaf has a handle for it.
- **It goes in only once found.** The door it leaves open is no answer of theirs: it is neither opened nor passed, and
  the dream neither lets go nor presses harder.

Both of these are occasions (`occasionKinds`): each happens once in a world, to someone who has met the statue, and takes the
place of an ordinary coming, up to `occasions.early` seconds before it is due. One that nobody saw leaves the next
coming to the others.

### The hand

Once met a few times (`statueConfig.hand`), it is found holding out its hand. Look at it from close by, and E takes it.
The view settles before the statue, and the sound of the place falls away to almost nothing for as long as they stay.
Moving lets go, and the sound comes slowly back (`HandInHand.ts`).

- **It takes the place of one coming behind them**, once in a world. Straight after they stopped at its palm or joined it on
  its bench, it points the way first. Someone who ran may find it so again among its ordinary poses, and any hand it
  holds out may be taken, but not once they have run from it.
- **Nothing uneasy begins** and no door knocks from when they take it until the sound is back.
- **Taking it is `held`**, a kind answer. The next time it stands ahead and points the way.

`?statue=stood`, `door` and `hand` bring each within seconds, again and again. `door` has every dead end's door knock, so it
needs a whole world, not `?zone=`, and that world is not saved.

### The last meeting

Near the end of the walk, someone who has been kind to the statue finds it once more on the way to the exit. It
has put its coat off, and stands with its palms open, facing them (`unburdened`, carved `bare`). Home again,
they find the coat by the front door (§ Home). Nothing says a word of either.

- **It is for those who made peace with it** (`hasMadePeace`, tuned in `statueConfig.parting`): met at least
  `met` times, its raised palm among them, and kind to it the last time or more often than they fled. Nobody is
  both this and `isEstranged`.
- **It is within `rooms` rooms of the exit on foot** (`WorldLayout.isNearExit`), so never where no exit is known,
  such as under `?zone=`.
- **It takes the place of the next ordinary coming**, after the same rest, so the statue comes no more often. It
  comes even to someone who has met it all its other `times`.
- **Its place is on the way on** (`WayAhead.ts`, searched `openly`): ahead and in the light, as before the
  dark, but it may also stand where the player only looks away. Out of doors daylight lights it too, from
  `daylight` up. With no such place it looks again further on, and the walk may end without it.
- **It is the last.** It counts (`unburdened`) once they have had it in sight for `seen` seconds within `sight`
  metres. After that the statue never comes again, nor its raised palm. One passed unseen is looked for again.
- **It is whole**, for the only time: every cut in it has closed to a seam. Wear counts from nothing afterwards.
- **Their answer counts as any other.** Someone who runs from it, and has then fled more often than they were
  kind, comes home to a bare stand: it has its coat back on, out on the lawn, and has come apart by that one flight.

`?statue=parting` brings it within seconds, again and again, anywhere with a way on.

### The one in the looking-glass

They come into a small washroom, and in the glass over the basin someone cut from slate stands behind them, beside the
door they came in by. They turn round, and the room is empty. They turn back, and so is the glass (`InTheGlass.ts`,
tuned in `inGlassConfig`).

- **A room marks its glass** with `context.setInGlass`: where the glass hangs and where they stand. Only `hotelWashroom`
  does. The curated world holds one on the way to its exit, and a custom dream may ask for one; the rules never lay it.
- **They are drawn in the glass alone**, on a mesh layer that only the capture of the mirrors' room draws
  (`inGlassLayer`). They have no body, so the player walks through where they stand, and the lowest quality, which
  draws no mirrors, has none of this.
- **They come and go while the glass is out of view**, a shut door hiding it as a wall does. They are there before the door is opened, and go once they
  have been seen for `seen` seconds and nobody looks. The save keeps that (`mirrored`), so it happens once in a world.
- **There is one of them.** They make way while the statue stands near, and the statue does not come while the
  player is in the room with the glass. After the last meeting they are not there.
- **It needs no earlier meeting**, takes no turn of the statue's, and is no answer to anything. They are as far apart as
  the statue is.

`?archetype=hotelWashroom` makes every room one, and has them come back each time.

### What works on the dreamer

The dream learns which moments move the player (`design/reactions.ts`, tuned in `uneaseConfig.reactions`). It reads
what they do, never what they may feel:

- **The reaction** is the first thing they do that breaks from how they were moving (`Bearing.ts`): they
  look back, stop short or break into a run. It counts from when the moment can be made out until
  `afterSeconds` after the last of it. Going on standing still, running or looking round is no reaction.
- **Walking on ignores it**, but only where they cannot have missed it. A figure never looked at, a door shut
  further off than `doorHeardWithin` or a voice held back by the music teaches nothing. Neither does a moment
  met sitting down, or already standing still.
- **The odds lean.** A kind that moves them comes up to `odds[1]` times as often, and one they ignore no less
  than `odds[0]` times. Each kind keeps its moods and its `times`, and none comes twice running where another
  fits.
- **What works returns changed** (`variationOf`): from the other side, nearer or further, quicker or slower,
  with more or fewer knocks, breaths or steps. A kind that does not work plays as it always does.
- **The dream goes quiet for someone who expects it.** Looking back or stopping short again and again after a
  moment holds the next one off, a haunted place's too, for at most `longestHold` seconds beyond the usual rest.

The save keeps what was learnt (`reactions`), and it fades over `fadeSeconds` of walking. The HUD in architect
mode shows each kind's odds and how it was met. A moment tried out with `?unease=` learns for that visit alone,
and keeps to its schedule.

## The dreamer

The dream answers how it is walked. Opening a door or walking past it, running or standing still, holding
something in view: the save remembers it (`dreamer`, `types/dreamer.ts`). The dream reads what the player did,
never a guess at what they feel, so the same world walked the same way is the same dream. Neither way of
walking is the right one: each is its own dream, and both reach the exit.

### What it remembers

- **Knocking doors**, and how each was answered (below).
- **Blind ways** (`design/wandering.ts`): each dead end the player steps into is strayed down, and each whose door
  they walk `keptBeyond` chunks past without stepping in is kept past (`dreamer.ways`). One kept past and
  strayed down later counts as strayed.
- **Pace**: seconds spent sprinting, and standing or sitting still (`lingeringSpeed`). A jog is only a way to get along
  and counts for nothing, but in an eerie, creepy or menacing place it counts as half a flight (`haste`).
- **What holds the eye** (`Gaze.ts`): seconds spent looking at things of each tone, counted once the
  eye has rested on one for `gaze.settleSeconds`, near the middle of the view, close enough and with no wall
  between. A glance counts for nothing.
- **What it was**: seconds spent looking at each thing, by what it is (its `motif`), for the `kept` things held
  longest (`dreamer.stared`, below).

Time spent running, standing still and looking fades over `fadeSeconds` of walking, so the dream follows how
the player walks now (`looked`). Knocks count by how recent they are (`knockRecency`), and blind ways likewise, each for less (`wayRecency`). The seconds spent
looking are also kept whole, never fading (`beheld`), for the house woken to.

### Where the dream leans

What the player did leans the places not yet built (`leaningOf`). Each sign leans towards some moods
(`dreamerConfig.leans`):

- opening a knocking door towards serene, hopeful and curious places, and passing one towards eerie and
  creepy ones;
- straying down dead ends towards curious and dreamy places, and keeping past them towards lonely and solitary
  ones;
- standing still towards serene and dreamy places, and running towards lonely and eerie ones;
- looking at nostalgic things towards melancholy, at tender ones towards hopeful, at wondrous ones towards
  dreamy and curious, at sombre ones towards lonely, and at dreadful ones towards creepy and eerie.

**A new wing may take a mood of the dreamer's** in place of its own (`dreamtWingMood` in `design/moods.ts`), with odds
that grow with all the signs together, up to `most`. The mood must be one its zone can have, so hell never
turns hopeful. A room keeps the mood of a room of its wing already built beside it, so a wing stays of one mood.

**Each room not yet built is drawn again** (`dreamtRoom` in `WorldLayout.ts`), for its wing's mood and
towards the rooms that suit where the dream leans (`leanedRoomOdds` in `design/moods.ts`). A room suits the moods it
brings or is listed under in `moodConfig.suits`. Its odds stay between `choosing.rooms[0]` and
`choosing.rooms[1]` times its own, so every room of a zone still comes up.

The room is drawn only among the rooms the rules could have built there that climb and descend as the rules'
own choice does. So every edge stays as it was, and every way through the journey with it. A dream that leans
nowhere keeps the rules' room. The curated world pins every room, and nothing leans it.

**Every room not yet built is coloured towards the mood the dream leans to most** (`tintOf`, kept in its
record as `tint`), whatever its own mood. Its traits lie part of the way towards that mood's, as far as the
dream leans and at most `dreamerConfig.tint` (`tintedTraits` in `design/moods.ts`): its lamps and their warmth, how
bare its trees stand, its weather and how fast it turns, the music it calls for and how readily, and how hard
it presses towards an uneasy moment. So even a wing that keeps its own mood shows something of the dreamer.

**The dream grows stranger, or holds together, as it is walked** (`strangeningOf`, tuned in
`dreamerConfig.strangening`):

- Walking past knocking doors, straying down dead ends and lingering over wondrous or dreadful things loosen
  it. Opening knocking doors, keeping to the way and lingering over tender or nostalgic things keep it
  plausible.
- A room not yet built takes its odds of an oddity times between `odds[0]` and `odds[1]`, by all the signs
  together.
- The tone looked at longest lately, once held `held.least` seconds, brings its own oddities `held.more` times
  as often. The others only give way to them, so every oddity can still come up.

Each room keeps both in its record as it is planned (`stranger` and `held`), so it is the same room whenever
it is built again.

### What you stare at comes back

A thing worth looking at may say what it is (`motif` on its sight, `types/dreamer.ts`): an oddity, a
painting of a subject (`markPainting`), an animal cast as art, a toned piece of furniture, or a toned thing
left behind. Held in view, it is counted as itself as well as by its tone (`stare` in `design/returning.ts`).

The thing held longest lately, once held `returningConfig.least` seconds, may come back into a room not yet
built, with odds that grow to `odds` as it is held `full` seconds (`returnsAt`). The room keeps it in its
record (`returns`), and it is set in before the room's oddities (`bringBack`), a little wrong:

- an oddity slips in again;
- a painting stands on easels in a row, all of that subject;
- a piece of furniture stands three to five times over in a row;
- an animal comes back cast in stone or metal, as much bigger than life as the free floor allows;
- a small thing left behind comes back as big as a person, or as near it as the free floor allows.

It takes only the floor the room left free (`returningConfig.room`), and where it finds none it does not
come. It is marked as itself, so holding it in view again keeps it coming back.

### Seeing it

In architect mode the HUD shows what the dream makes of the walk: the moods it leans to and how hard, how it
turns the places ahead and the one underfoot (tint, odds of an oddity, the tone whose oddities come up more,
what comes back, a fear returned), and what it remembers, with the things stared at longest. `?dreamer=fleeing`, `facing`, `wandering` or `lingering` starts the walk as a dreamer
who has walked that way a while (`dreamerPresets`), in place of what the save remembers.

### Knocking doors

Now and then someone knocks on a door, as someone knocked on the front door (`design/knocking.ts`, played out by
`Knocking.ts`), and the leaf jumps in its frame at each knuckle (`DoorSystem.knockOn`). At a dead end's door:

- **Whether a door knocks** is decided as the player first comes within earshot of it, seeded by the door,
  and only for a dead end's door still shut. The odds rise with `insistence`: how many knocking doors in a
  row the player has walked past since they last opened one.
- **It knocks while the player is in earshot**, more often, louder and heard from further off the more
  insistent it is (`knockConfig`). It is the bedroom's recording, heard from where the door stands.
- **Opening it answers it**, and the knocking stops. Walking on until it is out of earshot, and
  `passedBeyond` further, leaves it passed. Either answer goes into the save, in order (`dreamer.knocks`),
  and that door never knocks again.

So a fear avoided lingers: walk past one knocking door, and the next is likelier to knock, and harder. Open
one, and the dream lets go. What waits behind is the dead end as it was always going to be.

**On the way**, any other shut door that opens may knock too, in the curated world as well (`knockConfig.onTheWay`): one
at a time, minutes apart, and near enough to be seen. Those are only company. Neither opening one nor walking past
is remembered, so they never make the dream press harder. Where the sea stands in the rooms, opening any of these lets
some of it out (`design/draining.ts`). No door of a prop knocks, nor a locked one.

### Asleep in the dream

**A bed in the dream can be lain down in**, and whoever stays there drifts off (`design/sleeping.ts`, played out by
`Sleeping.ts`), as at home (`design/AGENTS.md` § The exit and the house). So does whoever sits so long that they look nowhere else. Nothing
says so but the lids.

- **The first sleep in a bed carries them on**, up to `carries.times` in a world. They wake 9 to 16 rooms further along the way,
  in another bed where one of the rooms looked at has one, or else coming round on its floor (`placesToWake.ts`), always
  where a way leads on. The dream is a little stranger ahead for it (`dreamerConfig.slept`).
- **In a bed they know, somebody knocks**, once in a world. They wake where they lay down, and a soft knock is far off. Each time
  they sleep on, `calls` has it nearer: at the door of the room, then with a fist, the lamps lower, the colour going, and first
  one chair and then more standing round the bed, turned to it (`rendering/VigilChairs.ts`).
- **After the last there is no knock.** For `silence` seconds there is no sound at all. Then comes a bang, the lamps go out, and the
  door stands open.
- **Opening that door at any step answers it**, in the silence too, as any knocking door is answered. Walking off leaves it knocking.
- **Whoever slept through it all carries the dread on** (`dreamer.dreads`): the dream presses as hard as it does on anyone
  (`insistenceOf`), and every place is darker to them than it is (`dreadedMood`), until they open any door that knocks.
- **Nothing in the room changes for good.** The chairs, the dimmed lamps and the lost colour are of the moment, come and go only
  while their eyes are shut or nobody sees, and leave the way out clear.
- **Nobody's ears are hurt.** The knock and the bang have a loudest (`loudestKnock` in `audio/RecordedSounds.ts`). Keep it.
- A strewn bed is not offered, nor any bed at home but the player's own. Beside the statue nobody nods off, and nothing else
  uneasy comes while somebody is at the door.

`?sleep=carried` and `?sleep=called` have every sleep come to that, sooner, and leave the save as it was. Beds are few, so try
it in a dream of rooms that have one: `?dream=guestRooms,throughFlat,stateBedroom,mattressHall,dormitory`.

### The fear avoided returns

While the last knocking door met was walked past, the fear behind it comes back ahead (`design/fear.ts`). A room of
the way, never down a dead end and never within `fearConfig.from` chunks of the bedroom, may be planned as
that fear returned, with odds that grow with insistence (`fearConfig.odds`). Its record keeps the door's key
(`fear`).

- It is built as the last room of a dead end would be in its zone: darker in mood (`wingMood` as for a dead
  end), as strange (`addOddities` always lets two in where they fit), and pressing harder towards an uneasy
  moment.
- It is the very room behind the door walked past, where that room is of the same zone and climbs and
  descends as the room the rules chose there; otherwise a room of those with space for oddities. Every edge
  stays as the journey laid it (`WorldLayout.fearReturned`).
- Its doors always knock, whatever the insistence (`isFearDoor`). It stands on the way on, so the dreamer
  meets it sooner or later. Opening one answers it, and the dream lets go, as with any knocking door; walking
  away from one heard knocking passes it again.
- Its mood stays its own: the rooms of its wing do not take it up.

### Doors that shut behind

A player who flees (`fleeingOf`: a step for each knocking door passed in a row, and one more while they run
more than they stand still) hears more doors swing shut behind them: the uneasy moment `doorShut` is
`fleeing.doorShut` times likelier for each step. From `fleeing.locksFrom` steps on, the door shut stays shut,
and only rattles in its frame when tried (`save.locked`). A door locks only between two chunks that still meet
another way within a few chunks (`WorldLayout.meetsWithout`), never a dead end's door, so no room and no exit
is ever cut off. Opening a knocking door lets every lock go.

### The way ahead

In a world of journey edition 4 on, the dreamer chooses each family as they come near it
(`design/dreamtJourney.ts`, `WorldLayout.dreamAhead`):

- **When.** Each stretch after the first takes its family once the player stands within `choosing.ahead`
  chunks of where it begins. That is far enough off that nothing it may change is built, or seen as a
  stand-in, yet. A stretch beginning within `choosing.from` chunks more of the bedroom keeps the rules' family.
- **Which.** Among the families the rules allow next (`familyOddsAt`), a family is likelier the better its
  places' moods suit where the dream leans. A dreamer who passes knocking doors and stares at dreadful
  things is led down into caves, sewers and the underworld more often. One who opens them and lingers over
  tender things is led out into open air and light. Within the family chosen, its themes that suit the
  leaning best come up more (`DreamtStretch.themes`), but at most `choosing.themes[1]` times as often and
  never less than `choosing.themes[0]` times, so the walk still meets most of each family's places. The
  families after it follow on by the rules, so the walk still passes through every family once, behaviour
  choosing only their order.
- **A dreamer who leans nowhere** walks the journey the rules laid, unchanged.
- **The way through, found again.** A zone sets its own levels, so a stretch chosen differently can leave a
  cliff no room climbs. The layout forgets the rises and opened walls planning laid where the change reaches
  (`layAhead`), from where the stretch's districts may begin on, wherever nothing is built. Then it finds the
  way on from where the player stands, as at the start (`reachFarEnd`), as far as `choosing.reach` chunks
  past the stretch's start. Each stretch chosen later finds it on from there. The last reaches the far end,
  and chooses the exit again if it can no longer be reached.

The choices go into the save, in order (`save.stretches`). Nothing built ever changes.

### The house woken to

In the morning, the bedroom and the house beyond its door hold something of the dream (`echoOf`,
saved as `save.echo` once the house is made, read by `design/archetypes/house.ts` and `design/archetypes/bedroom.ts`):

- **Its three paintings** take the tones of what held the eye longest over the whole walk (`beheld`), the
  longest first: the living room's, then the hall's, then the entrance's. A tone needs `echo.least` seconds.
- **Letters pushed under the door** lie on the mat for someone who walked past most knocking doors, and
  **fresh flowers** stand on the kitchen table for someone who opened most.
- **Shoes kicked off and a jacket dropped** greet someone who ran the dream's last stretch, and **an open book**
  on the coffee table someone who lingered.
- **Something of the sea** has come home with whoever saw the great wave (`sea`): a shell on the bedside table, by the
  clock, or sand on the front door's mat for someone the last shore answered as having fled. `?home=trusted` and
  `?home=estranged` show them.
- **The thing held in view longest lately** (`kept`, once held `echo.kept` seconds) waits in the real
  bedroom, ordinary: a small thing left behind on the bedside table without a lamp, an animal there as a
  porcelain figurine, a painting's subject in the frame over the bed (`keepFromTheDream`). Furniture and
  oddities leave nothing.

The credits roll as the player goes out, and then the last card answers the walk in a line for each thing the dream remembers (`answersOf` in
`ui/EndScreen.ts`): what the dreamer could not stop looking at, whether they opened the doors that knocked or
left them knocking, wandered down the blind ways or kept to the way (`ways`), took their time or ran.

A dream that left nothing leaves the house as it always was, and the card says nothing of it.
