# Wake Up

A walking simulator through endless empty places, built with three.js and TypeScript.

Every game starts with you waking up in your bedroom at night to a knock at the front door. Cross your house, open it, and
you are out in the world. Far off, at the other end of it, there is a way out. The exit leads home to your real bedroom:
go to sleep there, and wake up for real, free to walk about your house until you go out of its front door.

- [Running it](#running-it)
- [The places](#the-places)
- [Controls](#controls)
- [Starting, and your dreams](#starting-and-your-dreams)
- [URL parameters](#url-parameters)
- [Playthroughs](#playthroughs)
- [As a program](#as-a-program)
- [How it is made](#how-it-is-made)
- [Music](#music)
- [Hosting](#hosting)
- [Licence](#licence)

## Running it

It needs [Node](https://nodejs.org) and [pnpm](https://pnpm.io). GitHub tests it on Node 26 and pnpm 12.

```sh
pnpm install
pnpm develop        # http://localhost:5173
pnpm test           # every test (Vitest)
pnpm type-check
pnpm lint:fix       # Biome
pnpm build          # into dist/
pnpm preview        # serve what was built
```

The rest of the commands are in [`AGENTS.md`](AGENTS.md) § Commands.

## The places

Each leaks into the next, and none has anybody in it.

| | |
| --- | --- |
| **Baths** | Thermal halls and saunas, pools at night, a white-tiled dream of pools |
| **Work** | Offices, service corridors, a car park, a school after the last bell from the infants' classrooms to the lecture theatres and a quad under the sky |
| **Grand houses** | A grand hotel, a mirror palace, amber halls of stone and still water, courtyards with all the windows of a great building looking down on them |
| **Art** | A gallery of white rooms, old masters hung to the ceiling, halls of statues, contemporary work too big for any door, and a wing where nobody stopped anybody: a room on its side, a queue of empty shoes, a wall with a zip, and another of light and looking-glass: a door that is there from one place, a lamp that shines dark, and a third of one thing over and over: spots, ribs, lanterns, a line that would not stop; and tunnels of light with chimeras in them, made of the sculptures of a dozen museums |
| **The city at night** | Streets and the old flats between them, back alleys, rain-soaked megablocks under neon, an arcade, a nightclub that never closes |
| **The old town** | A medieval hill heaped with houses, its lanes hardly wider than you are, all of them stairs, and every window lit or none |
| **Under the city** | Sewers, and a metro of iron tunnels and stations nobody waits in |
| **Going somewhere else** | An airport at night, its belts stopped and its board blank, with a runway behind the glass |
| **Concrete and machines** | Concrete halls, an endless megastructure, empty roads on viaducts one over another, mazes of racks, tape and screens still computing for nobody, works where presses, engines and robots were never told to stop, and the yards of chimneys, flares and ruined reactors that burn outside them |
| **Shops and fairs** | A furniture store after closing, a shopping mall on a grey afternoon with two storeys of shopfronts under glass and nobody in it, an abandoned fairground at dusk, one grown over with birches, a night fair of neon and carnival bulbs, big tops and halls under striped canvas |
| **Suburbs** | Empty lots, abandoned back gardens and the empty houses between them, a hillside estate of shuttered villas in the sun with nobody in its streets |
| **Open country** | Green downs under a sky too blue, corn fields taller than you, dark forest paths, a desert, narrow canyons, caves that go down and down |
| **Gardens** | Botanical gardens where the sun is always about to set, glasshouses of iron and brick full of palms, Japanese gardens of red bridges, maples and raked gravel |
| **Winter and the swamp** | Barren dead woods, frozen rivers and cabins under the northern lights; thick mud where people and horses of stone are going under in the fog |
| **Holy ground** | A cathedral, Gothic, fallen to ruin or a basilica of gold and painted vaults, its catacombs, and an old cemetery round a ruined abbey |
| **Heaven and hell** | Spires of white stone and gold, hills in flower under a pink sky, stairs climbing out of them onto white ways above the clouds, the same ways gone dark under a blood-red aurora, and hell below the caves |
| **The sea** | It comes up to the edge of nearly all of them, and can be walked down into as far as the dark. On the terraces of a cliff over it stands a convent made into a hotel, with its colonnades, cloisters, baths and church |

## Controls

| Key | Action |
| --- | --- |
| WASD or the arrows | walk |
| Shift | tap it to jog, until you tap it again or stop; hold it to sprint, until you tire. Walk or stand still to get your strength back. Hills and stairs are harder going up |
| C | crouch, and stand again; under a ceiling too low to stand, you stay down until there is room |
| E | open or close the door you look at; sit on the chair, bench or lounger you look at, or lie down in the bed; lean on the railing in front of you; take a hand held out to you; get up again (so does walking); at home, go to sleep in the bed |
| M | map |
| G | graphics: the quality, the resolution, blur and the dream lens on or off, and the field of view, none of which changes until you press *apply* |
| N | music on / off |
| Esc | pause |

On a phone or a tablet, thumbs do it instead, whichever way round it is held:

| Touch | Action |
| --- | --- |
| Drag on the left | walk from wherever the thumb comes down; drawn past the inner ring, jog; drawn to the outer one, sprint |
| Drag on the right | look round |
| Tap on the right, or on the prompt | what the prompt says: open or close a door, sit, lean, get up, crouch |
| The buttons | crouch and stand, the map, pause |

With a gamepad, the sticks and buttons do it, from the first one pressed until the mouse or a key is touched again:

| Gamepad | Action |
| --- | --- |
| Left stick | walk, faster the further it is drawn; on a card, move the choice, as the arrows do |
| A press of the left stick | jog, until you press it again or stop |
| Any trigger or shoulder button | sprint |
| Right stick | look round; in a gallery, scroll |
| A or X (✕ or □) | what the prompt says; on a card, take what is chosen |
| B (○) | crouch, and stand again; on a card, go back |
| Y or View (△ or Create) | map |
| Menu (Options) | pause, and go on |

The paused card lists what the hands can do, for whichever of these you hold; the card you start from does not. Music is on
the paused card, and graphics are on the card whenever no dream is loading. A phone or a tablet starts at low graphics.
Leaving the game for another app pauses it and keeps the dream.

**Full screen** is on the card too, before you enter and whenever you pause, on a computer and on Android. In Chrome and
Edge, Esc then still only pauses, and leaves full screen when held down; in other browsers it does both at once.

**As an app**, installed on a phone or a tablet, the game opens from an icon of its own and always has the whole screen.
On Android, press *install as an app* on the card. On an iPhone or an iPad it is *Share → Add to Home Screen*, and there
the app keeps its own dreams, apart from the browser's: *Keep a copy* takes one across. It needs a connection, as the page
does.

### Architect mode

The key left of 1 switches it on and off (`§` on a Mac ISO keyboard, `` ` `` elsewhere), in development and in the deployed
game alike. On purpose, no list of controls in the game mentions it. Its edits apply to the chunk you stand in or the edge
you face. They are saved, and the area rebuilds in place. Its HUD also shows what the dream makes of how you walk: the
moods it leans to, how it colours the places ahead and the one you stand in, what it remembers, and which uneasy moments
move you.

| Key | Edit |
| --- | --- |
| Z / Shift+Z | cycle zone |
| [ / ] | cycle archetype |
| R | reroll the variant |
| E / Shift+E | cycle the faced edge (wall, door, wide, open); doors don't open in this mode |
| Backspace | hand this chunk back to the seeded rules |
| X / I | export / import the world as JSON |
| P | in the curated world, save what you reshaped as a plan patch, `curated-patch.json`, for `pnpm curated:patch` to lay into its plan |

## Starting, and your dreams

The game opens on a choice: *Continue* the world you walked last, where you left it, or start a *New world*, choosing its
kind of dream and its seed. Only then does a world load, and *Enter* steps into it. Paused, *New world* leaves the world
you are in for another, without reloading the page.

Behind the card is the view you had as you left the last world, far out of focus. With none to go back to, or for a new
world, it is one place of the dream after another: the great wave, the ceiling of the megastructure and others.

*Your dreams* holds every world you have walked, each a picture of what you saw as you left it. Choose one to go back to
it, or forget it for good. They are kept on your own disk, in the browser's storage for the game, and nothing asks for
permission. Clearing the site's data in the browser forgets them all. *Keep a copy* writes a dream to a file, and *load a
copy* reads it back, in this browser or on another computer.

## URL parameters

A URL naming a world, or a way of looking at one, opens it at once, without the choice.

### Which world

| Parameter | What it does |
| --- | --- |
| `?seed=anything` | The world seed. The same seed always gives the same world |
| `?preset=<id>` | The kind of dream a new world is (below). The same seed under another preset is another world |
| `?dream=spa,hotel,grandPool,desert` | A custom dream that walks through these places in this order, about twelve rooms' walk each, to the exit at the end of the last. A step names a zone, or an archetype to build every room of its stretch from. The title card sets the same thing: *New world*, then *Custom* beside the dream dial, and pick the places from a gallery of photographs |
| `?world=curated` | The curated world, made by hand rather than drawn from a seed. Its first draft is a short walk from the bedroom through the house and a hotel and a palace to the exit |
| `?home=night\|trusted\|estranged` | A world at its end: `night` as you come in through your own front door, or waking in your own bed the next morning, the house as someone finds it who went up to the statue, or who ran from it all the way. Nothing is saved |

The presets are in `src/design/presets.ts`: `drift`, `longWinter`, `heavyGround`, `ironLung`, `greyHours`, `farWeather`,
`closingTime`, `goldenHour`, `gildedSleep`, `vespers`, `lastTrain`, `stillWater`, `holyGround`, `afterHours`, `schoolTrip` and
`fever`.

### How the picture is drawn

These leave the choice on the card.

| Parameter | What it does |
| --- | --- |
| `?quality=high\|medium\|low` | `high` unless you have chosen another, and `low` on a phone or a tablet |
| `?resolution=1080p\|1440p\|full` | The most pixels drawn a frame, apart from the quality |
| `?edges=auto\|off\|light\|fine` | How the steps along edges are smoothed: `light` in the finished picture, `fine` by drawing the scene in four samples a pixel, and `auto` is `light` at low quality, but by samples at the others and on a phone on WebGPU |
| `?lampShadows=auto\|on\|off` | Whether the strongest lamps throw soft shadows across their room: `auto` is two lamps at high and medium quality, and none at low or on a phone |
| `?blur=on\|off` | Whether what is out of focus, and the edges of the view, go soft: `on` unless you have chosen otherwise |
| `?lens=on\|off` | Whether the middle of the view is a little nearer and its sides curve away: `on` unless you have chosen otherwise |
| `?drawing=webgpu\|webgl\|plain` | On WebGPU, on WebGL 2, or on WebGL 2 with everything as small as it goes |

A computer starts on `webgpu`, and a phone or a tablet by the memory its browser says it has: `webgpu` from 8 GB, `webgl`
from 4 GB, and `plain` below that or where it does not say, as on an iPhone. *Engine* in the graphics menu chooses another on
a phone or a tablet: light is `plain`, steady `webgl` and fast `webgpu`. One whose browser closes a dream in front of the
player draws the next a step lighter, for a month, and the card says so. A computer that loses its graphics card goes back to
the card, which says so too, and draws the next as before.

### Looking at one place

| Parameter | What it does |
| --- | --- |
| `?view=x,z,yawDegrees,pitchDegrees[,height]` | Pins the camera and skips the title screen, for screenshots. `height` stands it on a floor above or below the ground, such as a bridge or the bottom of a shaft |
| `?zone=<id>`, `?archetype=<id>` | Builds every chunk as that zone or room recipe. `wolfTunnel` is the hole the swamp ends in: you begin a few steps outside it, facing it. Walk up to it |
| `?oddity=<id>` | Puts that oddity in every chunk where it fits |
| `?stars=1` to `?stars=5` | Every hotel done out as one of so many stars, from a motel gone to ruin to marble and gilt, such as `?zone=hotel&stars=5` |
| `?turned=away\|towards` | Fills every sculpture hall and stone hall with statues that have their backs, or their faces, to the way in |
| `?light=flat` | Leaves out the light the lamps spread through the rooms, for comparison |
| `?textures=plain` | Keeps every texture as it was painted rather than packed for the graphics card, for comparison |

### Mood, weather and the sea

| Parameter | What it does |
| --- | --- |
| `?mood=<mood>` | Gives every chunk that mood, which shapes its rooms, lamps, oddities, music and uneasy moments: `serene`, `dreamy`, `curious`, `hopeful`, `solitary`, `lonely`, `melancholy`, `eerie`, `creepy` or `menacing`. With a `?dream=` it colours that dream |
| `?hold=0..1` | Has every chunk's mood take hold of it so firmly, as where the world frays most: its light, haze, wind and lamps, how high it stands, and what has left its place in it. Try it with a `?mood=`, such as `?zone=cave&mood=dreamy&hold=1` |
| `?overgrowth=0..1` | Turns nature that far in every chunk, each step adding to the last: trees and plants bloom, mottle, wring, swell, double, turn to crystal or grow round a body, and roots, mould, boughs and bodies grow into the walls and the floor |
| `?weather=<weather>` | Holds that weather over the open air always: `clear`, `overcast`, `mist`, `fog`, `gale`, `drizzle`, `rain`, `dustStorm` (seen only over the desert), `distantStorm`, `thunderhead`, `storm`, or, seen only in the snow, `snowfall`, `blizzard` and `northernLights` |
| `?hour=<hour>` | Holds the dream's clock, in the open places that keep one, at `day`, `gold`, `sunset`, `dusk`, `twilight`, `night`, `dawn` or `morning` |
| `?highWater=low\|over\|wet` | The line the sea has left on the walls of every room under a roof, as in the first rooms past a walk's last shore: at the knee with seedlings along it, overhead, or near the ceiling and still wet. Try it with a `?zone=` |
| `?drowned`, `?drowned=0..0.92` | The sea standing so many metres over the floor of every room it would get into, as past the last shore of a creepy dream: slime along the water, things afloat, a current in some rooms, and the sea falling through any doorway that leads lower. Try `?zone=hotel&stars=1&mood=creepy&drowned=0.7` |
| `?drained=0..0.9` | That sea let out by so many metres already. Try it with `?drowned=0.88`, and answer a door that knocks to let out more |

### The great wave and the abyss

| Parameter | What it does |
| --- | --- |
| `?wave=0..1` | Holds the great wave off the shore as near as it comes over a walk: `0` is only the sea, `0.2` a line on the horizon, `1` hanging over the beach. Try it with `?zone=sea`, and with a `?mood=`, which decides what it is like |
| `?falls=0..1` | Holds it so far along its way in over the shore: `0` hanging, `1` over the beach. Try it with `?zone=sea&mood=menacing&wave=1` |
| `?wonder=stops\|swims` | Has it do that impossible thing off every shore: stand still while you stare at it, or have something swim in it. Try it with `?zone=sea&wave=1` |
| `?washed=lip\|descent\|bell\|slope\|bed\|door\|lion\|inland\|beach\|<shore>` | Has the great wave leave you there as the walk begins, on the bed of the sea: by the edge of the abyss, among the stone people going down, by the diving `bell`, halfway up the `slope`, in your own `bed`, before a `door`, under the `lion`, or in what a shore such as `graves`, `resort`, `city`, `pier` or `wood` has lying off it. Try it with `?zone=sea&mood=creepy` or `mood=menacing`, each of which has a climb of its own. `beach` begins on the beach it came in over, strewn with what it had with it. `inland` shows a flooded room past the last shore of a whole dream, such as `?dream=hotel,street,hotel,hotel,metro` |
| `?abyss` | With `?zone=sea`, begins the walk far down on the bed of the sea, just short of where it ends. Walk on out to its edge and stay a while, or keep walking |

### What happens on the way

| Parameter | What it does |
| --- | --- |
| `?unease=<kind>` | Plays that uneasy moment a few seconds after entering and every half minute after, wherever you are (below) |
| `?dreamer=fleeing\|facing\|wandering\|lingering` | Starts the walk as a dreamer who has already walked that way a while, to try how the dream answers them. With `?zone=sea&wave=1`, `facing` and `fleeing` show the two waves of a walk's last shore. It fades as you walk on, as any walk does |
| `?sense=<sign>` | Has only that sign show the way on to someone who sits down, or crouches and keeps still for a few seconds: `wind`, `lamp`, `call`, `knock`, `shutBehind` or `lampsBehind`, where the place has what it takes. In a whole world rather than a `?zone=` preview |
| `?sleep=carried\|called` | Has every sleep in the dream come to that: carried on to another bed much further along, or woken by a knock that is nearer each time you go back to sleep. Lie down in any bed. In a whole world of rooms that have one, such as `?dream=guestRooms,throughFlat,stateBedroom,mattressHall,dormitory`. Nothing is saved |
| `?statue=<where>` | Has the statue that follows you come within seconds, whenever you are not looking, and again soon after each time you leave it (below). Nothing is saved |
| `?playthrough`, `?playthrough=3` | Has the dream walk itself from the bed to the front door, stopping for a photograph of every room, or of one in so many. It is for `pnpm playthrough` ([Playthroughs](#playthroughs)), and waits at each stop until the script has taken its picture. It begins afresh and saves nothing |

**The uneasy moments** are `follower`, `brownout`, `hush`, `breath`, `whisper`, `runner`, `knock`, `doorShut`, `swell`, `glimpse`,
`dark`, `flood`, `wolf`, `goat` and `wreck`. Four of them want the right place:

- `flood`: have the sea in the rooms, such as `?zone=hotel&stars=1&drowned=0.5&unease=flood`.
- `wolf`: walk past a stone wolf in the forest or the winter. Every one of them wakes. Add `?mood=solitary`, `eerie` or
  `menacing` for each of the three.
- `goat`: be in hell. It sets out within seconds, from a few rooms away, and again soon after it has caught you.
- `wreck`: walk past a machine lying on its face in the works or the burning yards. Every one that is whole gets up.

**Where the statue comes** is one of these, or the name of a pose, such as `beckoning`, `looming` or `sitting`, which always
brings that one. Those marked † want a whole world rather than a `?zone=` preview.

| `?statue=` | What it does |
| --- | --- |
| `behind` | Answers what you do, as in the game |
| `ahead` † | Points the way on |
| `beside` | Sits at one end of a bench with the other end free, wherever there is a bench for two near. Sit down there and stay a while |
| `warning` | The dark comes after you, and the statue stands where you are going, its palm raised |
| `taken` | The dark takes the statue before your eyes in the first long lit hall you look down, and comes on after you: run, stand still or walk into it |
| `looking` | Stands before whatever is worth a look in a room on your way, seen so that you see what it looks at |
| `stood` | Stands, or sits, where you last lingered for a while, once you have walked on |
| `door` † | Every dead end's door knocks, and the statue is at one you walk away from, its hand on the handle |
| `hand` | Holds out its hand: look at it from close by and press E to take it |
| `piece` | Leaves a piece of the broken statue on a lit floor instead: stay by it a while, then look away. `piece:1` is a hand, `piece:010` a head and `piece:002` its waist |
| `parting` † | Meets you as it does near the end of the walk, on the way on and without its coat |

After a colon comes what has become of it: `:1`, `:2` or `:3` for how many steps it has come apart under someone who ran
from it, as in `behind:2` or `looming:3`, and `:0` as it is first met. Two more figures, `0` to `2`, say how far its head has
opened, for being stared at, and how much of its waist is missing, for being passed by, as in `behind:312`. `:kind` shows it
met kindly.

## Playthroughs

`pnpm playthrough` plays a whole dream with nobody at the keys, and writes a report of it to `playthroughs/`: photographs
of the rooms, every uneasy moment and meeting with the statue, a timeline and a map of the way it went, and notes on
what looks wrong. It needs a dev server and Google Chrome.

```sh
pnpm playthrough --world "seed=7&preset=lastTrain" --every 2
pnpm playthrough --report playthroughs/<name>   # again, with the notes written into its notes.json
```

| Option | What it does |
| --- | --- |
| `--world` | The query of a URL that names a world |
| `--every` | Photographs one room in so many |
| `--minutes` | Stops after that long in the dream |
| `--quality`, `--size` (`960x540`), `--server` | The picture, and where the game is |
| `--from playthroughs/<name>/dream.json` | Walks on from where another left off |
| `--leg 10` | Does so by itself in a new browser every ten minutes, for a machine that runs out of memory on a long walk. Each start puts off uneasy moments and the statue for some minutes, so judge how often they come from a walk without legs |
| `--share` | Also writes `share.html`, the whole report in one file, to send to someone |

- **On Linux**, set `CHROME_PATH`. `CHROME_FLAGS` adds flags for Chrome. Without a graphics card it needs
  `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist` and `--quality low`, and goes about as fast
  as a player walks.
- **Notes** go in `notes.json` beside the report: a list of `{ "moment": 12, "kind": "problem", "text": "…" }`, where
  `moment` is an `index` in `playthrough.json`, left out for the whole walk, and `kind` is `problem`, `idea`, `good` or
  `about`, for a word on the walk itself. What `scripts/playthrough/findings.ts` finds by rule is added by itself.
- **From a phone**, or without tying up a computer: *Actions → Playthrough → Run workflow* on GitHub walks a world on one
  of its Macs (`.github/workflows/playthrough.yml`), and leaves the report on the run's page, with what happened and what
  the rules found written out under it.
- **`dream.json`** is the world as it was walked, for *Load a copy* on the title card.
- **The walker** takes the shortest way on, runs from nothing, answers no knock and strays down no dead end. One that is
  stuck may be at fault itself: open the spot from the report before calling it a bug.

## As a program

The game also comes as a program for Windows, Mac and Linux, which needs no connection and keeps each dream in a file of
its own. F11 or Alt+Enter gives it the whole screen, or takes it back. [`desktop/AGENTS.md`](desktop/AGENTS.md) says how
to make it.

## How it is made

The world is a grid of 16 m chunks, each built on demand from seeded rules, and every place you have visited is kept in the
save so it never changes. The notes on how each part works live beside its code:

| About | Read |
| --- | --- |
| How the world stays stable, the journey to the exit, how places meet, levels, doors, oddities, moods, the bedroom and the house | [`src/design/AGENTS.md`](src/design/AGENTS.md) |
| The room recipes of every place, burrows, rooms that climb and descend | [`src/design/archetypes/AGENTS.md`](src/design/archetypes/AGENTS.md) |
| Saves, uneasy moments, the beasts that hunt, the statue that follows, and how the dream answers the way it is walked | [`src/world/AGENTS.md`](src/world/AGENTS.md) |
| Shells, floor plans, natural forms, layered physics and the triangle budget, with the building pieces and the props | [`src/construction/AGENTS.md`](src/construction/AGENTS.md) |
| Materials, procedural textures and the shader patches | [`src/materials/AGENTS.md`](src/materials/AGENTS.md) |
| Light, air, the light field and spots, with the sea and the weather | [`src/rendering/AGENTS.md`](src/rendering/AGENTS.md) |
| Procedural sound and the music director | [`src/audio/AGENTS.md`](src/audio/AGENTS.md) |
| The player's body, and the cards and controls | [`src/player/AGENTS.md`](src/player/AGENTS.md), [`src/ui/AGENTS.md`](src/ui/AGENTS.md) |
| Hosting, the music store and deploys | [`infra/AGENTS.md`](infra/AGENTS.md) |

[`AGENTS.md`](AGENTS.md) is the way in for anyone changing the code, person or agent, and
[`CODING_GUIDELINES.md`](CODING_GUIDELINES.md) holds the rules every change keeps.

## Music

Over the procedural ambience, now and then, comes a stretch of Daniel Fornies's recorded music, chosen for the place.
The recordings are not in the repository. Make the clips from a folder of AIFF files (on a Mac, as it encodes with
`afconvert`), then upload them for the deploys:

```sh
node scripts/music/import.ts ~/Documents      # analyse, write the library, cut and encode to public/music/
node scripts/music/import.ts --no-encode      # only re-analyse
node scripts/music/import.ts --all            # keep every passage, not only the still ones
infra/upload-music.sh                         # mirror public/music/ to the private music container
```

Without the files the game is silent of music and says so once in the console. How the import picks its passages and how
the game plays them is in [`src/audio/AGENTS.md`](src/audio/AGENTS.md).

The whispers, crowds, old songs, the things that hum and splash in rooms and the sounds far off are a different matter: they
are public domain or CC0 recordings committed in `public/sounds/`, and `src/design/sampleLibrary.ts` lists where each came
from.

## Hosting

The game is a static build on an Azure Static Web App (Free plan, $0). Anyone with the link can play it, with no sign-in,
but it is kept out of search engines.

A push to `main` deploys it: once the tests have passed on GitHub, which runs them on every push, it builds a clean copy of
the newest commit, uploads it and checks it is live. `pnpm ship` does the same from the laptop. What each deploy changed is
in [`CHANGELOG.md`](CHANGELOG.md).

```sh
az group create -n liminal-rg -l eastus2                      # once
az deployment group create -g liminal-rg -f infra/main.bicep  # once, and after editing it
pnpm ship                                                     # once GitHub's tests pass, build and publish origin/main
```

The music store, its key, deploying by hand and the limits of the Free plan are in [`infra/AGENTS.md`](infra/AGENTS.md).

## Licence

Copyright © 2026-2027 Daniel Fornies. All rights reserved. You may play the game where it is officially available, but
may not copy, change or redistribute any of it without written permission. The full terms are in [`LICENSE`](LICENSE).

The sounds, scans, textures, fonts and software made by others stay under their own licences, listed in
[`public/THIRD_PARTY_LICENSES.md`](public/THIRD_PARTY_LICENSES.md), which ships with the game. `pnpm licences` writes it, and
stops if anything is not free to use.
