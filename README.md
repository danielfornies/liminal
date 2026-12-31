# Wake Up

A walking simulator through endless empty places: thermal baths and saunas, offices, a grand hotel and a mirror palace, night streets and the old flats between them, rain-soaked megablocks under neon, back alleys, the sewers beneath them, a metro of iron tunnels and stations nobody waits in, an arcade, a car park, concrete halls, amber halls of stone and still water, an endless megastructure and the machines that ran it, mazes of racks, tape and screens still computing for nobody, works where presses, engines and robots were never told to stop and the yards of chimneys, flares and ruined reactors that burn outside them, a furniture store after closing, empty lots, green downs under a sky too blue, corn fields taller than you, abandoned back gardens and the empty houses between them, a hillside estate of shuttered villas in the sun with nobody in its streets, a convent made into a hotel on the terraces of a cliff over the sea, with its colonnades, cloisters, baths and church, dark forest paths, a barren winter of dead woods, frozen rivers and cabins under the northern lights, swamps of thick mud where people and horses of stone are going under in the fog, narrow canyons, caves that go down and down and hell below them, a gothic cathedral fallen to ruin at one end and a basilica of gold and painted vaults at the other, with its catacombs and an old cemetery round a ruined abbey, spires of white stone and gold, hills in flower under a pink sky with stairs climbing out of them onto white ways above the clouds, those ways gone dark under a blood-red aurora over a storm, a nightclub that never closes, a school after the last bell, from the infants' classrooms to the lecture theatres and a quad under the sky, courtyards in the middle of the great buildings with all their windows looking down on them, an art gallery of white rooms, old masters hung to the ceiling, halls of statues and contemporary work too big for any door, a fair grown over with birches, an abandoned fairground at dusk, a night fair of neon and carnival bulbs, with big tops and halls under striped canvas standing in the fairs, botanical gardens where the sun is always about to set, glasshouses of iron and brick full of palms and Japanese gardens of red bridges, maples and raked gravel, a desert, a white-tiled dream of pools and the sea, which comes up to the edge of nearly all of them and can be walked down into as far as the dark, each leaking into the next. Every game starts with you waking up in your bedroom at night to a knock at the front door; cross your house, open it, and you are out in the world, and far off, at the other end of it, there is a way out. The exit leads home to your real bedroom: go to sleep there, and wake up for real, free to walk about your house until you go out of its front door. Built with three.js and TypeScript.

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
| WASD / Shift | walk / run, until you tire: walk or stand still to get your strength back |
| C | crouch, and stand again; under a ceiling too low to stand, you stay down until there is room |
| E | open or close the door you look at; sit on the chair, bench or lounger you look at, or lie down in the bed; lean on the railing in front of you; take a hand held out to you; get up again (so does walking); at home, go to sleep in the bed |
| M | map |
| G | graphics: the quality, the resolution, blur on or off and the field of view, none of which changes until you press *apply* |
| N | music on / off |
| Esc | pause |

On a phone or a tablet, thumbs do it instead, whichever way round it is held:

| Touch | Action |
| --- | --- |
| Drag on the left | walk from wherever the thumb comes down; drawn further, past the ring, run |
| Drag on the right | look round |
| Tap on the right, or on the prompt | what the prompt says: open or close a door, sit, lean, get up, crouch |
| The buttons | crouch and stand, the map, pause |

With a gamepad, the sticks and buttons do it, from the first one pressed until the mouse or a key is touched again:

| Gamepad | Action |
| --- | --- |
| Left stick | walk, faster the further it is drawn; on a card, move the choice, as the arrows do |
| Any trigger or shoulder button, or a press of the left stick | run |
| Right stick | look round; in a gallery, scroll |
| A or X (✕ or □) | what the prompt says; on a card, take what is chosen |
| B (○) | crouch, and stand again; on a card, go back |
| Y or View (△ or Create) | map |
| Menu (Options) | pause, and go on |

The paused card lists what the hands can do, for whichever of these you hold; the card you start from does not. Music is on the paused card, and graphics are on the card whenever no dream is loading. A phone or a tablet starts at low graphics. Leaving the game for another app
pauses it and keeps the dream.

**Full screen** is on the card too, before you enter and whenever you pause, on a computer and on Android. In Chrome and
Edge, Esc then still only pauses, and leaves full screen when held down; in other browsers it does both at once.

**As an app**, installed on a phone or a tablet, the game opens from an icon of its own and always has the whole screen.
On Android, press *install as an app* on the card. On an iPhone or an iPad it is *Share → Add to Home Screen*, and there
the app keeps its own dreams, apart from the browser's: *Keep a copy* takes one across. It needs a connection, as the page does.

**Architect mode** is switched on and off with the key left of 1 (`§` on a Mac ISO keyboard, `` ` `` elsewhere), in development and in the deployed game alike. On purpose, no list of controls in the game mentions it. Its edits apply to the chunk you stand in or the edge you face. Changes are saved and the area rebuilds in place. Its HUD also shows what the dream makes of how you walk: the moods it leans to, how it colours the places ahead and the one you stand in, what it remembers, and which uneasy moments move you.

| Key | Edit |
| --- | --- |
| Z / Shift+Z | cycle zone |
| [ / ] | cycle archetype |
| R | reroll the variant |
| E / Shift+E | cycle the faced edge (wall, door, wide, open); doors don't open in this mode |
| Backspace | hand this chunk back to the seeded rules |
| X / I | export / import the world as JSON |
| P | in the curated world, save what you reshaped as a plan patch, `curated-patch.json`, for `pnpm curated:patch` to lay into its plan |

## Starting

The game opens on a choice: *Continue* the world you walked last, where you left it, or start a *New world*,
choosing its kind of dream and its seed. Only then does a world load, and *Enter* steps into it. Paused,
*New world* leaves the world you are in for another, without reloading the page. *Your dreams* holds every
world you have walked.

Behind the card is the view you had as you left the last world, far out of focus. With none to go back to, or for
a new world, it is one place of the dream after another: the great wave, the ceiling of the megastructure and others.

## URL parameters

A URL naming a world, or a way of looking at one, opens it at once, without the choice.

- `?world=curated`: the curated world, made by hand rather than drawn from a seed. Its first draft is a short walk from the bedroom through the house and a hotel and a palace to the exit.
- `?seed=anything`: the world seed. The same seed always gives the same world.
- `?preset=<id>`: the kind of dream a new world is (`drift`, `greyHours`, `farWeather`, `gildedSleep`, `lastTrain`, `stillWater`, `holyGround`, `afterHours`, `schoolTrip`, `fever`, `closingTime`, `longWinter`, `heavyGround`, `ironLung`, `goldenHour`, `vespers`; `design/presets.ts`). The same seed under another preset is another world.
- `?dream=spa,hotel,grandPool,desert`: a custom dream that walks through these places in this order, about twelve rooms' walk each, to the exit at the end of the last. A step names a zone, or an archetype to build every room of its stretch from. The title card sets the same thing: press *New world*, then *Custom* beside the dream dial, or step the dial to *Custom*, and pick the places from a gallery of photographs. The same seed with other places is another world.
- `?quality=high|medium|low`: `high` unless you have chosen another, and `low` on a phone or a tablet.
- `?blur=on|off`: whether what is out of focus, and the edges of the view, go soft: `on` unless you have chosen otherwise.
- `?drawing=webgpu|webgl|plain`: how the picture is drawn: on WebGPU, on WebGL 2, or on WebGL 2 with everything as small as it goes. A computer starts on `webgpu`, and a phone or a tablet by the memory its browser says it has: `webgpu` from 8 GB, `webgl` from 4 GB, and `plain` below that or where it does not say, as on an iPhone. A phone or a tablet whose browser closes a dream in front of the player draws the next a step lighter, for a month, and the card says so. A computer that loses its graphics card goes back to the card, which says so too, and draws the next as before.
- `?view=x,z,yawDegrees,pitchDegrees[,height]`: pins the camera and skips the title screen. Use it for screenshots; `height` stands the camera on a floor above or below the ground, such as a bridge or the bottom of a shaft.
- `?zone=<id>` / `?archetype=<id>`: builds every chunk as that zone or room recipe, for checking one in isolation. `wolfTunnel` is the hole the swamp ends in: you begin a few steps outside it, facing it. Walk up to it.
- `?oddity=<id>`: puts that oddity in every chunk where it fits, for checking one in isolation.
- `?stars=1` to `?stars=5`: every hotel done out as one of so many stars, from a motel gone to ruin to marble and gilt, such as `?zone=hotel&stars=5`.
- `?turned=away|towards`: fills every sculpture hall and stone hall with statues that have their backs, or their faces, to the way in.
- `?mood=<mood>`: gives every chunk that mood, which shapes its rooms, lamps, oddities, music and uneasy moments: `serene`, `dreamy`, `curious`, `hopeful`, `solitary`, `lonely`, `melancholy`, `eerie`, `creepy` or `menacing`.
- `?hold=0..1`: has every chunk's mood take hold of it so firmly, as where the world frays most: its light, haze, wind and lamps, how high it stands, and what has left its place in it. Try it with a `?mood=`, such as `?zone=cave&mood=dreamy&hold=1`.
- `?overgrowth=0..1`: turns nature that far in every chunk, as where the world frays most, each step adding to the last: trees and plants bloom, mottle, wring, swell, double, turn to crystal or grow round a body, and roots, mould, boughs and bodies grow into the walls and the floor.
- `?highWater=low|over|wet`: has the sea leave its line on the walls of every room under a roof, as in the first rooms past a walk's last shore: at the knee with seedlings along it, overhead, or near the ceiling and still wet. Try it with a `?zone=`.
- `?drowned` or `?drowned=0..0.92`: has the sea stand so many metres over the floor of every room it would get into, as past the last shore of a creepy dream: slime along the water, things afloat, a current in some rooms, and the sea falling through any doorway that leads lower. Try it with a `?zone=`, such as `?zone=hotel&stars=1&mood=creepy&drowned=0.7`.
- `?weather=<weather>`: holds that weather over the open air always: `clear`, `overcast`, `mist`, `fog`, `gale`, `drizzle`, `rain`, `dustStorm` (seen only over the desert), `distantStorm`, `thunderhead`, `storm`, or, seen only in the snow, `snowfall`, `blizzard` and `northernLights`.
- `?hour=day|gold|sunset|dusk|twilight|night|dawn|morning`: holds the dream's clock at that hour, in the open places that keep one.
- `?wave=0..1`: holds the great wave off the shore as near as it comes over a walk: `0` is only the sea, `0.2` a line on the horizon, `1` hanging over the beach. Try it with `?zone=sea`, and with a `?mood=`, which decides what it is like.
- `?drained=0..0.9`: has that sea let out by so many metres already. Try it with `?drowned=0.88`, and answer a door that knocks to let out more.
- `?falls=0..1`: holds the great wave so far along its way in over the shore: `0` hanging, `1` over the beach. Try it with `?zone=sea&mood=menacing&wave=1`.
- `?abyss`: with `?zone=sea`, begins the walk far down on the bed of the sea, just short of where it ends. Walk on out to its edge and stay a while, or keep walking.
- `?wonder=stops` or `?wonder=swims`: has the great wave do that impossible thing off every shore: stand still while you stare at it, or have something swim in it. Try it with `?zone=sea&wave=1`.
- `?dreamer=fleeing|facing|wandering|lingering`: starts the walk as a dreamer who has already walked that way a while, in place of what the save remembers, to try how the dream answers them. With `?zone=sea&wave=1`, `facing` and `fleeing` show the two waves of a walk's last shore. It fades as you walk on, as any walk does.
- `?unease=<kind>`: plays that uneasy moment a few seconds after entering and every half minute after, wherever you are, for trying one out: `follower`, `brownout`, `hush`, `breath`, `whisper`, `runner`, `knock`, `doorShut`, `swell`, `glimpse`, `dark`, `flood`, `wolf`, `goat` or `wreck`. For `flood`, have the sea in the rooms, such as `?zone=hotel&stars=1&drowned=0.5&unease=flood`. For `wolf`, walk past a stone wolf in the forest or the winter: every one of them wakes. For `goat`, be in hell: it sets out within seconds, from a few rooms away, and again soon after it has caught you. For `wreck`, walk past a machine lying on its face in the works or the burning yards: every one that is whole gets up.
- `?sense=<sign>`: has only that sign show the way on to someone who sits down, or crouches and keeps still for a few seconds: `wind`, `lamp`, `call`, `knock`, `shutBehind` or `lampsBehind`, where the place has what it takes. In a whole world rather than a `?zone=` preview.
- `?sleep=carried|called`: has every sleep in the dream come to that: carried on to another bed much further along, or woken by a knock that is nearer each time you go back to sleep. Lie down in any bed. In a whole world of rooms that have one, such as `?dream=guestRooms,throughFlat,stateBedroom,mattressHall,dormitory`. The save keeps none of it.
- `?statue=behind|ahead|beside|warning|taken|parting|looking|stood|door|hand|piece|<pose>`: has the statue that follows you come within seconds, whenever you are not looking, and again soon after each time you leave it. `behind` has it answer what you do, as in the game; `ahead` has it point the way on, in a whole world rather than a `?zone=` preview; `beside` has it sit at one end of a bench with the other end free, wherever there is a bench for two near: sit down there and stay a while; a pose, such as `beckoning`, `looming` or `sitting`, always brings that one. Add `:1`, `:2` or `:3` for how many steps it has come apart under someone who ran from it, as in `behind:2` or `looming:3`; `:0` keeps it as it is first met. Two more figures, `0` to `2`, say how far its head has opened, for being stared at, and how much of its waist is missing, for being passed by, as in `behind:312`; `:kind` shows it met kindly. `warning` has the dark come after you and the statue stand where you are going, its palm raised. `taken` has the dark take the statue before your eyes in the first long lit hall you look down, and come on after you: run, stand still or walk into it. `parting` has it meet you as it does near the end of the walk, on the way on and without its coat, in a whole world rather than a `?zone=` preview. `looking` has it stand before whatever is worth a look in a room on your way, seen so that you see what it looks at, as it does before a thing you stared at another of. `stood` has it stand, or sit, where you last lingered for a while, once you have walked on. `door` has every dead end's door knock, and the statue at one you walk away from, its hand on the handle, in a whole world rather than a `?zone=` preview. `hand` has it hold out its hand: look at it from close by and press E to take it. `piece` leaves a piece of the broken statue on a lit floor instead: stay by it a while, then look away. `piece:1` is a hand, `piece:010` a head and `piece:002` its waist. The save keeps none of it.
- `?playthrough` or `?playthrough=3`: has the dream walk itself from the bed to the front door, stopping for a photograph of every room, or of one in so many. It is for `pnpm playthrough` (below), and waits at each stop until the script has taken its picture. It begins afresh and saves nothing, so a dream of the same seed stays as you left it.
- `?home=night|trusted|estranged`: opens the world at its end: `night` as you come in through your own front door, or waking in your own bed the next morning, the house as someone finds it who went up to the statue, or who ran from it all the way. Nothing is saved.

## Playthroughs

`pnpm playthrough` plays a whole dream with nobody at the keys, and writes a report of it to `playthroughs/`: photographs
of the rooms, every uneasy moment and meeting with the statue, a timeline and a map of the way it went, and notes on
what looks wrong. It needs a dev server and Google Chrome.

```sh
pnpm playthrough --world "seed=7&preset=lastTrain" --every 2
pnpm playthrough --report playthroughs/<name>   # again, with the notes written into its notes.json
```

- `--world` is the query of a URL that names a world, `--every` photographs one room in so many, `--minutes` stops after
  that long in the dream, and `--quality`, `--size` (`960x540`) and `--server` set the picture and where the game is.
- `--from playthroughs/<name>/dream.json` walks on from where another left off. `--leg 10` does so by itself in a new
  browser every ten minutes, for a machine that runs out of memory on a long walk. Each start puts off uneasy moments and
  the statue for some minutes, so judge how often they come from a walk without legs.
- On Linux, set `CHROME_PATH`. `CHROME_FLAGS` adds flags for Chrome. Without a graphics card it needs
  `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist` and `--quality low`, and goes about as fast
  as a player walks.
- **Notes** go in `notes.json` beside the report: a list of `{ "moment": 12, "kind": "problem", "text": "…" }`, where
  `moment` is an `index` in `playthrough.json`, left out for the whole walk, and `kind` is `problem`, `idea`, `good` or `about`,
  for a word on the walk itself. What `scripts/playthrough/findings.ts` finds by rule is added by itself.
- **From a phone**, or without tying up a computer: *Actions → Playthrough → Run workflow* on GitHub walks a world on one of
  its Macs (`.github/workflows/playthrough.yml`), and leaves the report on the run's page, with what happened and what the
  rules found written out under it.
- `--share` also writes `share.html`, the whole report in one file, to send to someone.
- `dream.json` is the world as it was walked, for *Load a copy* on the title card.
- The walker takes the shortest way on, runs from nothing, answers no knock and strays down no dead end. One that is
  stuck may be at fault itself: open the spot from the report before calling it a bug.

## Your dreams

Every world you have walked is kept where you left it, on your own disk, in the browser's storage for the game: nothing asks for permission. *Your dreams* on the title card shows each as a picture of what you saw as you left. Choose one to go back to it, or forget it for good.

Clearing the site's data in the browser forgets them all. *Keep a copy* writes a dream to a file, and *load a copy* reads it back, in this browser or on another computer.

## As a program

The game also comes as a program for Windows, Mac and Linux, which needs no connection and keeps each dream in a file of
its own. F11 or Alt+Enter gives it the whole screen, or takes it back. [`desktop/AGENTS.md`](desktop/AGENTS.md) says how
to make it.

## How it is made

The world is a grid of 16 m chunks, each built on demand from seeded rules, and every place you have visited is kept in the save so it never changes. The notes on how each part works live beside its code:

| About | Read |
| --- | --- |
| How the world stays stable, the journey to the exit, how places meet, levels, doors, oddities, unease, the bedroom and the house | [`src/design/AGENTS.md`](src/design/AGENTS.md) |
| The room recipes of every place, burrows, rooms that climb and descend | [`src/design/archetypes/AGENTS.md`](src/design/archetypes/AGENTS.md) |
| Shells, stairs, galleries, floor plans, natural forms, layered physics and the triangle budget | [`src/construction/AGENTS.md`](src/construction/AGENTS.md) |
| Materials, procedural textures and the shader patches | [`src/materials/AGENTS.md`](src/materials/AGENTS.md) |
| Light, air, the light field, spots and weather | [`src/rendering/AGENTS.md`](src/rendering/AGENTS.md) |
| Procedural sound and the music director | [`src/audio/AGENTS.md`](src/audio/AGENTS.md) |
| Hosting, the music store and deploys | [`infra/AGENTS.md`](infra/AGENTS.md) |

[`AGENTS.md`](AGENTS.md) is the way in for anyone changing the code, person or agent, and [`CODING_GUIDELINES.md`](CODING_GUIDELINES.md) holds the rules every change keeps.

## Music

Over the procedural ambience, now and then, comes a stretch of recorded music chosen for the place. The recordings are not in the repository; make the clips from a folder of AIFF files (macOS, as it encodes with `afconvert`), then upload them for the deploys:

```sh
node scripts/music/import.ts ~/Documents      # analyse, write the library, cut and encode to public/music/
node scripts/music/import.ts --no-encode      # only re-analyse
node scripts/music/import.ts --all            # keep every passage, not only the still ones
infra/upload-music.sh                         # mirror public/music/ to the private music container
```

Without the files the game is silent of music and says so once in the console. The whispers, crowds, old songs, the things that hum and splash in rooms and the sounds far off are a different matter: they are public domain or CC0 recordings committed in `public/sounds/`, and `src/design/sampleLibrary.ts` lists where each came from. How the import picks its passages and how the game plays them is in [`src/audio/AGENTS.md`](src/audio/AGENTS.md).

## Hosting

The game is a static build on an Azure Static Web App (Free plan, $0). Anyone with the link can play it, with no sign-in, but it is kept out of search engines. A push to `main` deploys it: once the tests have passed on GitHub, which runs them on every push, it builds a clean copy of the newest commit, uploads it and checks it is live. `pnpm ship` does the same from the laptop. What each deploy changed is in [`CHANGELOG.md`](CHANGELOG.md).

```sh
az group create -n liminal-rg -l eastus2                      # once
az deployment group create -g liminal-rg -f infra/main.bicep  # once, and after editing it
pnpm ship                                                     # once GitHub's tests pass, build and publish origin/main
```

The music store, its key, deploying by hand and the limits of the Free plan are in [`infra/AGENTS.md`](infra/AGENTS.md).
