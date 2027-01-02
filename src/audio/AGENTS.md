# src/audio: sound and music

Most sound is procedural, made with the Web Audio API at runtime. Each zone's `soundscape` (`types/zones.ts`)
says what its place sounds like. Three kinds are recorded. The music's mood per zone and its timing are tuned
in `design/music.ts`. The recorded sounds, such as whispers, old songs, fountains and machines in rooms, and
what each zone hears far off, are tuned in `design/samples.ts`. The player's own steps and breathing are
recorded too (§ The player's body), and so are the doors (§ Doors).

| File | What it plays |
| --- | --- |
| `AudioEngine.ts` | The mix: beds crossfading between zones, footsteps, weather |
| `roomAcoustics.ts`, `roomEcho.ts` | How each room answers a sound, from its size and what it is made of, and the echo that plays it (§ Echoes) |
| `thunder.ts`, `thunderRecordings.ts` | Thunder after lightning, from recordings in `public/sounds/thunder/` |
| `footsteps.ts` | Each surface's recorded step, varied every time, how a wet foot or a puddle changes it, and wading |
| `recordedTakes.ts` | Plays sets of recorded takes: loads each file, splits it into its takes and picks among them |
| `unpacking.ts` | Unpacks sound files one at a time, and on a phone at nearly half the rate, as it is short of memory |
| `rounds.ts`, `roundWorker.ts`, `roundBed.ts` | The beds worked out sample by sample, the surf and the machines, and the worker that does it once one is first heard |
| `playerSounds.ts` | The sets of recorded steps and breaths |
| `surfHeard.ts` | How the surf carries inland |
| `soundBeds.ts`, `water.ts`, `waveUpon.ts`, `lockSound.ts`, `deepVoices.ts`, `abyssVoice.ts`, `birdsong.ts` | The looping beds and their accents, the clubs' beat among them |
| `ClubBeat.ts`, `technoTrack.ts`, `technoSynth.ts`, `technoWorker.ts` | The clubs' DJ, the tracks it writes and how they are played into sound |
| `soundEvents.ts` | Distant unexplained thuds, creaks, knocks and clanks |
| `doorSounds.ts`, `doorRecordings.ts` | Each kind of door's latch, hinges, rollers and slam, and its rattle when it is locked (§ Doors), and the sets they are recorded in |
| `dread.ts` | The sounds of the uneasy moments (`world/AGENTS.md` § Unease) |
| `beastVoice.ts` | The beasts that hunt: the wolf's growl and the grind of it stopping, the goat's breath, mutters, hooves and far-off scream, the wreck's engine, screech, roar, stamp and drag, and what they leap with |
| `dragging.ts` | The player dragged off in the dark by a beast that caught them |
| `breathing.ts` | The player's breathing as a run begins to tell, gasping when winded |
| `MusicDirector.ts`, `musicMoments.ts`, `musicChoice.ts` | When to play recorded music, and which passage |
| `TitleMusic.ts` | The quiet passage under the title card |
| `HomecomingMusic.ts` | The ominous stretch of music that breaks in on walking through the exit |
| `RecordedSounds.ts` | Sets left playing, statues murmuring, things running on their own, whispers close by, what is heard far off |

## Sound

Each zone's `soundscape` mixes thirteen looping beds at its own levels, and crossfades as you walk between
zones. A finish that makes another place of its zone brings its own (`place.soundscape`), as the sea's shores and a ruined church do. **Nothing between 500 and 2000 Hz may hold on
without a break**: steady noise there is a hairdryer, however quiet. The beds are `water`, `hum`, `buzz`, `rain`, `wind`, `steam`, `drone`, `city`, `fire`, `birds`,
`clock`, `techno` and `machines`, the presses and engines of the works (`soundBeds.ts`). The great wave is felt as a slow weight in the air, and its crest is heard falling as it comes near (`FarWave` in `water.ts`). How it sounds is its bay's mood's (`waveManners` in `design/greatWave.ts`): a lonely one hums a low note, and an eerie one takes the surf's sound away as well as its own. **A sound that comes from something is heard from somewhere**, never
evenly in both ears (`heard` in `bedVoices`):

- the hum, the buzz, lapping water, steam, a fire and the city far off each come from one bearing in the
  world (`Somewhere` in `soundEvents.ts`), which holds still as the player turns and wanders slowly round;
- what sounds once from somewhere (a telephone far off, a thud, a whisper, a breath, a knock) keeps its place in the
  world while it lasts, so turning the head towards it brings it in front (`PassingSounds`);
- what shows the way on to someone keeping still (`design/sensing.ts`) is heard from that side through whatever hush there is,
  on a bus of its own (`RecordedSounds.sign`, `knockOnce`), and nothing else calls from far off meanwhile (`spared`);
- only what fills the air everywhere, the rain, the wind, the building's low drone and the clubs' beat, is
  spread around the head.

**The surf is heard before the sea is seen** (`surfHeard.ts`). It is a bed no zone mixes: `Ocean.surfOff` says how far off the
water is, in any place, and that sets how much of it carries (`hearSurf`):

- on the beach it is all round. Further in it comes from where the sea lies, so an ear can find the way;
- a bay is faint from the middle of the walk, its waves about as loud as the place itself in the open, and there is nothing
  between one bay and the next. It loses its hiss sooner than its weight;
- through walls it is a dull weight, below the pitch of a hairdryer;
- at home and over the clouds there is none.

Under water the world above is dulled, the more the deeper (`deepWater` in `water.ts`), until at the lip of the abyss there
is only the press of the water, a bubble now and then, and what lives down there.

**The great thing of the abyss** (`abyssVoice.ts`) is heard from far up the slope to the lip. All of it is recorded, a
shriek, a pig's squeal, a roar, clicks, cracking bones and a rush of water, slowed until they belong to something that size:

- **nothing in it glides or sings.** A long clean note falling or rising makes a whale of it, so its recordings are rough;
- each breaks out and dies away (`dies`), with a slow ticking in the quiet after it. Held level, it is only a noise;
- far off there is only the shriek, dull and mostly echo. By the lip there are screams in it, and the water takes less;
- its call comes some 14 dB louder at the lip than where it is first heard, and its roar as it strikes a little louder still.
  All of it goes through one press (`held`), so that nothing breaks up;
- it never passes the muffling of the world above, since it is in the water with the player. Far off it keeps enough above
  250 Hz for small speakers: duller than `hertz` has it, and a laptop plays nothing.

The great wave, coming down on somebody, is the loudest thing in the game (`waveUpon.ts`): the ground going, a weight below
hearing, the air tearing before it, and everything that can rattle. As its crest falls it is thunder on thunder, recordings of
storms slowed until they belong to something larger (`fall`), under the roar of the water landing all round. Half way
through it lands, a blow that is felt (`land`), and further off for whoever got away. **It is all but
silent for a breath before it strikes.** Then all of it lands at once and goes on landing for seconds, closing down to the
lowest as the water shuts over their ears, and there is only the water rolling them, which dies away as it stops
and comes on again as it draws back (`currentUnder`), what runs into them, their heart
(`heartbeatsUnder`) and a ringing. The world above is not heard again. All of it goes through one press, so that nothing breaks up.

In a lock at the bottom of the sea a buzzer sounds and the bolts go home, a pump labours, and the water pours in or runs out,
until the drain sucks at the last of it and the pipes blow steam (`lockSound.ts`). All of it is recorded: small things, a door's lock and a bath's tap and plughole, slowed
until they are as big as an iron drum. The bath's gurgle starts `gurglesUnder` metres from the bottom and lasts as long as the
water does, so change it if the draining changes (`LockBasin.ts`).
In the deep, iron settles somewhere and something clicks, faster and faster, and stops (`deepVoices.ts`). At the lip down
there the sound itself gives out (`leftOfSound`).

Beds bring their accents with them:

- drips come with water, ticks with rain and crackles with fire;
- with birds come songs of a few kinds (`birdsong.ts`), heard from the window as you turn;
- the clock ticks from its nightstand the same way.

The `techno` bed is the clubs' beat, played by a DJ of its own (`ClubBeat.ts`). It comes and goes over minutes
(`beatSpell` in `design/nightlifeBeat.ts`, seeded once a session):

- a spell of two or three minutes with the beat on, then a shorter one with only the bass of another room
  far off, so the clubs never fall quite silent;
- **every spell plays a track never heard before.** `composeTrack` (`technoTrack.ts`) writes one from the
  session's seed and the spell's number, in one of the styles of `design/technoStyles.ts`: warehouse, acid,
  dub, hypnotic and so on, each with its own tempo, swing, scales and odds of each sound. Every style comes up
  before any returns, and none plays twice running;
- a worker plays the track into loops, one for each part (`technoSynth.ts`, `technoWorker.ts`), every track as
  loud as the last. The DJ brings the parts in and out as the track builds, drops and strips down, and
  fades one track into the next;
- where the player stands sets how much gets through (`hearBeat`, `beatPlaceOf`): all of it in a hall, a dull
  thud through the walls of a club's small rooms, and a faint one in the arcades and back alleys beside it.

The levels, spells and cutoffs are in `beatConfig`. A new style is an entry in `technoStyles.ts`.

Distant unexplained thuds, creaks, knocks and clanks (`soundEvents.ts`) come at the zone's
`eventsPerMinute`. Everything is answered by the room it is heard in (§ Echoes). Indoors a wind bed is
a dull draught that rises now and then and mostly rests (`draughtAt` in `draught.ts`), whatever blows outside. Outdoors the wind and rain beds follow the weather
(`weather` in `AudioEngine.ts`), muffled in a refuge:

- they swell as each gust front passes, and louder as hard as the weather blows;
- the rain is heard only as hard as the weather rains: a zone's `rain` bed is its level in a downpour;
- a gust rushes past as a sweep of filtered noise;
- where leaves blow, it rustles them;
- the birds and insects fall silent in the rain, and in the hush before a storm (`birdsong` in `world/WeatherSpells.ts`).

The sounds of uneasy moments (`dread.ts`) are heard around the head as the ears themselves hear it
(`aroundTheHead` in `soundEvents.ts`, an HRTF panner), so on headphones a breath or a whisper seems to come
from just beside or behind you. How often each comes from behind is `uneasyBearings` in `AudioEngine.ts`.
A lamp the dark takes is heard to die from where it hangs (`lampDies`), and the statue sighs from where it stands (`sigh`).

A beast that hunts (`beastVoice.ts`, its `voices`) is heard from where it stands all the while it comes, so a player
can tell without looking how near it is. The dark that follows its leap cuts all of it off, and then there is only the
dragging (`dragging.ts`).

- **The wolf** growls, a dog slowed, and its paws make no sound. The growl sinks as it slows, into stone grinding to a
  stop, which tells that staring works. The one in the tunnel dies on a bough that breaks (`falls`), heard in the dark.
- **The goat** screams only from rooms away, a scream slowed until it is nobody's, with the halls round it. Close by it never
  does: there is its breath, a muttering under it and a pressure in the ears. Each hoof lands with a low thump, told by the
  gait (`hoovesFallen` in `rendering/goatGait.ts`), or by the metres walked while it is still far off (`world/Stalker.ts`).
  All of it is heard only by a player in hell: a step out of there, and even a scream still sounding dies away.
  With distance its sounds grow quieter, duller and more echoing (`away` in `beastVoice.ts`), the scream least dull of all.
- **A wreck** is a worn engine that labours and catches, with something under it that has a throat, and breath drawn
  through a machine once it is close. Everything in it is a recording slowed until it is nobody's (`voices` in `beastVoice.ts`):
  - far off it screeches, iron on iron, every so often, with the halls round it (`screams.every`);
  - it cries out at each turn of its hunt (`cries`): its motor turning over and failing as it gets up, a roar once it stands,
    another as it is thrown forward, a clang as it misses a stair, iron falling as it breaks down;
  - one foot stamps on plate and the other drags iron after it (`feetFallen` in `rendering/machineGait.ts`). Of several, only
    the first is heard to run, and all of them to walk.

Thunder follows each strike of lightning as long after the flash as sound takes to come that far
(`thunder.ts`). Over a sea of cloud the storm lies below, and its thunder comes from under the ears (`thunderBelow`).

- **A near strike cracks at once**, sharp and wide, and a far peal rolls on under it (`roll`). In the open the halls add
  next to nothing (`echo`), since the recording brings echoes of its own.
- **A far one only rumbles**, duller and quieter the further it fell. Any is muffled under a roof.
- None of the half of the recordings heard most lately plays again.

The peals are recordings, CC0 from Freesound (`thunderRecordings.ts`), credited in `public/sounds/thunder/CREDITS.md`.
`scripts/sounds/thunder.ts` cuts the near ones, from recordings of strikes close to the microphone. It
keeps them in stereo with their lows, highs and peaks whole: a mono, dulled or squashed crack sounds cheap. They load at
the first strike that wants them, while its sound is on the way. If they have not come by then, or cannot, a rumble of
filtered noise stands in.

**Entering a dream asks for as little sound as it can, one file at a time** (`unpacking.ts`). A phone holds the most just
then, and closes the page if every recording is unpacked at once. Unpack a new recording through `unpacked`, and only
once something near could make it heard. A sound worked out here is a `Round`, begun at the first place that sounds so and
worked out by a worker (`roundBed.ts`): the surf's took a phone seconds, and stopped the picture as the dreamer woke.

## Echoes

**Every room has the echo it would have** (`acousticsOf` in `roomAcoustics.ts`). A step in the nave goes on for over four seconds,
in the baths for two or three, and in a flat for less than one:

- it is worked out as Sabine did, from the room's volume and how much sound each thing in it keeps. The faces are those the worker
  sums for the light to bounce off (`SurfaceSums`), so a room that is changed sounds changed;
- a material keeps sound as the steps on it say (`footstepOf`): carpet swallows the high notes, boards the low. A wall counts
  as hard. So **give cloth a footstep** even where nobody stands on it, or a room hung with it rings like a bath;
- what reaches the open sky never comes back, so an alley answers and a meadow does not;
- the larger the room, the later its first echoes come off the walls;
- out on the megastructure (`overTheDrop`) a step comes back once more on its own, over a second later, off the far side (`late`).

`RoomEcho` holds a few tails of noise and plays the two a room's echo lies between. Each is made the first time a room needs it.
A zone's `reverb` says how loud the echo is, not how long: raise it for a place that should feel emptier than it is.

## The player's body

Each step is a recorded step on that kind of floor (`footsteps.ts`), none of the half of its takes heard most
lately:

- a harder step is louder, brighter, heavier and a little quicker (`stepTouch`). A walking foot rolls from heel
  to toe, a running one lands in one thump (`landing`), and a creeping one is set down soft and dull;
- **one walker walks each floor.** A set's takes all come from one recording and sound alike, their heels at
  the same moment, or the walk stumbles and seems to change its shoes;
- the feet follow the body (`PlayerController`): a wall stops them, a foot in the air is set down when the
  player stops, and a step lands harder going down than climbing;
- a puddle splashes with a wading foot's recorded splash, small and quick (`puddleSplash`);
- the floors' sets load one every few seconds from the start, and the one underfoot at the first step on it
  (`readyInTurn`): all at once as the dream is entered, a phone runs out of memory;
- each foot is heard a little to its own side, the left to the left (`side`);
- a wet foot dulls it, and adds its slaps, squelches and drips (`wetStep` in `water.ts`);
- someone else's echoing step plays lower and further off, more of it heard through the hall;
- in water, a recorded foot splashes through the shallows and a recorded leg shoves through deeper water,
  crossfading by depth (`wadingVoice`), over the made bubbles, spray and water pouring off (`wadeStep`).

The breathing follows how out of breath the body is (`breathlessness` in `player/Stamina.ts`). It builds
over a run, is full the moment the body is spent and eases once it stops running. **It is all that tells the
player how tired they are**, with their pace and a stoop when spent: nothing on screen does.

- it is heard only once a run begins to tell, as slow deep breaths;
- it quickens into panting as the run goes on, gasping when spent;
- a jog breathes deep but never gasps, and a hill is heard in it sooner;
- it is held with the head under water.

**Whoever runs hears less.** Their own steps and breath cover what is heard far off, and a knock less so (`covered` in
`sampleConfig`), so a hint that a walk would catch can be missed at a jog.

How loud each floor is and how much reaches the hall is in `footstepVoices`, and the breathing's levels,
pace and brightness in `breathingVoice`. **The step levels are set by ear**, and were turned down once for
being too loud: change them only after someone has listened. A set cut from another recording is given the
level that keeps its floor as loud to the ear (A-weighted) as before. The recordings are CC0 from Freesound, credited in
`public/sounds/player/CREDITS.md`. `scripts/sounds/import.ts` cuts them:

1. It downloads each source once and finds each step or breath in the stretch used.
2. Of the clear steps it keeps those most like one another in loudness, brightness, weight and shape
   (`standsOut`), each cut `lead` seconds before its heel lands and before the next one does.
3. It lays each set's takes `slotSeconds` apart (`playerRecordings`) in one AAC file per set.

`node scripts/sounds/import.ts wading` cuts only the sets it names. The game splits each file back into its
takes, each from just before it sounds to where it dies away.
Until a set has loaded, its steps or breaths are silent. A new set needs its entry in `playerRecordings`, its
sources in the script and the file the script makes, or `audio/tests/playerSounds.test.ts` fails.

## Doors

Doors are recordings, CC0 from Freesound, credited in `public/sounds/doors/CREDITS.md`. `DoorSounds` follows what the
door does (`DoorDeed`), so nothing is heard before it is seen:

- a hand works the latch: a knob, a lever, a panic bar, a hasp, an iron latch, or bolts drawn back;
- the hinges creak, the rollers run or the stone grinds only while the leaf moves, and stop when it does;
- it meets its frame, with a low thud under the recording for its weight, and a bolted door throws its bolts again;
- tried when locked, its leaf knocks at each tug its handle makes.

What each kind sounds like is in `voices`, and loads once a door of the kind is a few strides off (`ready`). **A door is known by its sound**: whether its hinges complain, which creak is
its own and how deep it sounds all come from its key, so it sounds alike each time. It is heard from where it stands.

The levels are set against a walking step, by the ear's own weighting (A-weighted): a latch about as loud as the step,
hinges a little under it, and a door shutting 5 to 10 dB over it. `scripts/sounds/doors.ts` cuts the sets from stretches
chosen by hand, and brings the takes of a set to one loudness for the ear. `node scripts/sounds/doors.ts gateLatch` cuts
only the sets it names. A set needs its entry in `doorRecordings`, its cuts in the script and its file, or
`audio/tests/doorRecordings.test.ts` fails.

## Recorded sounds

Where the mood lets them, places hold sounds that were recorded rather than made:

- **Sets left playing.** A gramophone, a radio or a television that is on may be playing an old song from
  a worn 78, or a crowd as if from a broadcast. A gramophone's needle crackles in the groove and a radio
  hisses with static. When the song ends, the record runs on in silence a moment and starts again.
- **Statues murmuring.** Statues standing together murmur like a crowd far off, dulled and echoing.
- **Things that run on their own.** A fountain splashes, a spout trickles into its basin, a stove crackles,
  a drinks machine and a boiler hum, servers whir, a washer churns, a tank bubbles, a longcase clock whose
  pendulum swings ticks, bees hum at their hives, frogs call from the reeds and bats chitter at their roost.
  A food stall sizzles. An arcade cabinet that is lit plays its tune or hums with its own electricity, and
  is all the buzz the arcade has.
- **The machines of the works.** Engines, belts, robot arms, welding, rams, transformers, fans, hoists and steam traps run where they
  stand. A press is silent but for its blows, each heard as its ram is seen to land (`context.addStriker`, `Blows`),
  with a low tone under it that is felt more than heard (`weight`). More presses are heard at once than other things
  (`strikingOfAKind`), so a hall of presses pounds from all sides.
- **No telephone in a room rings**, in a booth, on a table or in the street, since nobody can pick it up. One is only ever heard far
  off, on another floor or a long way along the way on (`faint` in `design/sensing.ts`).
- **Organs.** A carousel's organ takes up one tune at a time, never the same twice running, and rests for a
  long while after. More often than not it plays faintly and dulled, and then the music does not give way to
  it (`repertoire`).
- **Whispers.** In eerie and creepy places, voices whisper for a few seconds from somewhere close by,
  anywhere around the head, behind as often as in front (`PassingSounds`).
- **Far off.** Each zone hears beds far off: traffic over the streets, crickets over the fields, a factory
  through the megastructure, a factory running and a slow pounding under the works and its yards, the office beyond the
  partitions, the fair beyond the dark rides, birds in the open and never indoors. Each comes from
  somewhere, as a zone's hum does. The fair's bed swells and sinks away over tens of seconds
  (`distant.swells`), and the plant of a building
  runs for a while and stops. Now and then a call comes from somewhere around: a siren, a dog, a train's horn, a
  lift arriving, a telephone ringing on another floor, a fairground organ, a band organ or a calliope
  somewhere across the fair, one at a time, iron groaning, screeching, struck, falling or craned about over the works, a clock
  striking in the palace, an owl, a hawk, a bell tolling over the cathedral and its graves, rock falling in
  the catacombs and hell. Crows take over from the songbirds where the mood darkens.

The darker the mood, the more of a set, a statue group or a carousel is worn: it plays slowed and
wavering, and may whisper instead of playing. A thing that runs on its own sounds true in any mood. No more
than two things of one kind are heard at once (`ofAKind`), the nearest.

Everything to tune is in `design/samples.ts`:

- **Each mood** (`sampleConfig.moods`): whispers a minute, how often a set plays and a statue group
  murmurs, how often what sounds whispers instead (`haunted`), how loud the birds are, and how worn it all
  sounds (`warp`).
- **Each thing that sounds** (`emitters`): the chance it sounds, what it plays, how loud, how far it is
  heard, its band, its hiss, and how far the music gives way to it (`presence`, as does `whisper`).
- **Each zone far off** (`distant.zones`): its beds and their levels, its calls, their odds and how many
  come a minute. How dull each bed is heard and how a call fades with distance are beside them.

Whether a thing sounds, and what, is settled by a hash of where it stands, so it is the same when the
player comes back. A recording that carries moods in `design/sampleLibrary.ts` plays only in those moods, and
the rest play anywhere.

A recording is unpacked the first time it is wanted and let go two minutes after nothing wants it (`recordingKeeping` in
`RecordedSounds.ts`), its file kept to unpack again: all of them unpacked would take 600 MB. Those of one street alone take
70 MB, and a phone unpacks them to little more than half of it (`handheldRate` in `unpacking.ts`). What must sound the
moment it is asked for, such as a knock or a beast, asks through `buffer`, which keeps it for good.

The recordings are at the top of `public/sounds/`, committed with the game, 139 files and about 13 MB. Each is
in the public domain or under CC0, and `sampleLibrary.ts` says where each came from. The songs, crowds,
whispers and birds were cut by hand. `scripts/sounds/samples.ts` cuts the rest from Freesound:

1. It downloads each source once, cuts the stretch named in its `cuts`, and takes out the rumble.
2. It evens a loop by its average level and a call by its loudest moment.
3. It crossfades a loop's ends so it comes round without a seam, and repeats them over the encoder's
   priming (`loopPadding`). A ticking clock's loop is a whole number of tick-tocks.
4. It keeps each at the lowest rate that holds all the game lets through of it, and encodes it to
   variable-rate AAC: 11 kHz for a dull far bed, 16 kHz for a call or a dull thing, 22 kHz for the rest.

A new recording needs its entry in the library and the file, or `design/tests/samples.test.ts` fails. To
find one on Freesound without an API key:

- Search the site itself, filtered to Creative Commons 0 and sorted by downloads. Each result's player
  carries the sound's id, its uploader's number, its length and its downloads.
- A cut's `uploader` is that number, not the name: the preview is
  `https://cdn.freesound.org/previews/<id / 1000>/<id>_<uploader>-hq.mp3`.
- Search one query at a time, a few seconds apart, since searches in parallel are refused. Give each
  download a time limit and retries, since one can stall for ever.
- Prefer a recording whose title promises one clean thing, and check its level second by second before
  cutting it.

## Music

Over the procedural ambience, now and then, comes a stretch of recorded music chosen for the place. Only the
drones and atmosphere of the recordings play, never their busier stretches, save for a recording cut by hand
(`partedByHand` below). The recordings are not in the repository: `scripts/music/import.ts` cuts them into `public/music/`, and the deploy fetches them from a
private store (`infra/AGENTS.md`).

The import measures every second of every track: level, brightness, low end, noisiness, pulse and change. It
then cuts the recordings down in three steps:

1. **Passages.** It splits each track into passages where its character shifts. A passage longer than three
   minutes, where a recording drifts on with no clear seam, is judged in equal parts (`longestPassage`).
2. **The stillest.** It keeps only the stillest half of the passages by pulse and change (`stillest` in the
   script), and at most twelve minutes of any one recording (`longestPerRecording`). A recording with less than
   six minutes in that half (`leastOfEach`) gives its next stillest passages too, as far as they rank among
   the stillest seven tenths (`stillestOfEach`).
3. **Clips.** It cuts each unbroken run of kept passages out of its recording as a clip.

It ranks every kept passage on five mood axes against the rest: `brightness`, `depth`, `motion`,
`intensity` and `texture` (`types/music.ts`). It writes them to `design/musicLibrary.ts`, encodes the clips
and removes encodings no longer used. It leaves out recordings heard elsewhere in the folder. Of two
versions of one recording it keeps the higher sample rate, and it drops a long track that only strings
others together. **Never edit `design/musicLibrary.ts` by hand**: the import writes it.

To add recordings, decode each to 16-bit AIFF in the import's folder (`afconvert -f AIFF -d BEI16`), named
after the track alone. After the import, give each its `trackHints`, and check its line in the import's
list: one marked "(nothing still enough)" adds nothing to the game.

To play a recording's grander stretches too, name its parts and their seams in `partedByHand` in the import.
Each part is a recording of its own to the game, `<id>-<part>`, and needs its own `trackHints`. "She Saw" is cut
this way from its tenth minute, from the most intense to the lowest drone:

| Part | What it is | Where it belongs |
| --- | --- | --- |
| `crest` | Loud, full and open | Heaven, the cathedral, the palace, the canyon, the megastructure |
| `swell` | Deep and warm, rising once more | The amber halls, the night pools, the megablocks, the winter |
| `ebb` | The crest falling away | Streets, the cemetery, the abandoned park, the hotel |
| `afterglow` | Sparse, with no low end | The poolrooms, the gallery, the school, the desert |
| `deep` | A drone almost all bass | Caves, catacombs, sewers, hell, the works |

"A New Day" is cut the same way from its first nine and a half minutes, from its stillest drone to its suspense:

| Part | What it is | Where it belongs |
| --- | --- | --- |
| `drone` | One low note held, then a few sparse ones, the last sliding down | The night pools, caves, the sauna, the cathedral |
| `undertow` | A deep bass drops in under the drone, and the notes fall again | The sea, streets, car parks, the forest, the swamps |
| `falling` | A sudden step up, then notes that slide down and hang there | Catacombs, sewers, alleys, hell, the works |
| `turning` | The bass itself drops away and moves from chord to chord | The megastructure, the megablocks, the canyon |

"Ascent" and "Staring At The World" give only their stillest stretches, warm and open where "A New Day" is dark:

| Part | What it is | Where it belongs |
| --- | --- | --- |
| `ascent-climb` | A low note held while the air above it slowly opens | The clouds, the canyon, the winter, the fields |
| `ascent-plateau` | One deep chord, hardly moving | The clouds, heaven, the amber halls |
| `ascent-descent` | A few small notes, one long slide down, then the drone alone | The winter, the swamps, the sea, the abandoned park |
| `staring-at-the-world-haze` | A warm drone coming up under a thin high one | The spa, the bedroom, the night pools |
| `staring-at-the-world-rocking` | The bass rocks slowly between two notes, always as loud | Heaven, the meadows, the hills |
| `staring-at-the-world-thinning` | The last chord, thinning out | The poolrooms, the sea, the botanical gardens |

A sudden moment needs room on both sides, or it is lost under a fade: the note on `partedByHand` says how much.

To take a recording out of the game, add its id to `leftOut` in the import, remove its `trackHints` and run
the import again.

`MusicDirector.ts` plays them:

- **A moment.** Music comes only when something asks for it (`musicMoments.ts`), and only by chance:
  - sitting, lying back, leaning on a rail or standing still for ten seconds;
  - reaching a zone not reached before this session, even a minute and a half into a rest;
  - a zone turning to a mood whose music is clearly different;
  - wandering one zone for four minutes with no music.
- **A piece.** At such a moment it picks a passage that suits the place and fades it in (`choosePassage`):
  - it weighs the recordings within `choiceSpread` of the best, and at least six (`fewestSuited`), never one
    whose moods clash with the place's;
  - it passes over the half heard most lately and draws one of the rest, the better suited the likelier;
  - the recording gives a passage it has not played lately, for a minute and a half to three, carrying on into
    the clip's next passage while that still suits.
- **A rest.** It then fades to silence, never into another track. No moment but a new zone brings music
  for the next three to seven minutes, so most of the time there is only the ambience.
- **A change of place.** Settle somewhere the piece does not suit and it fades out early.
- **What was heard.** The last sixty passages (`remembered`) are kept in the browser from one session and one
  world to the next, so a new walk does not open on the last one's music. The title card's counts as heard.
- **The session.** No music comes in the first minute and a half. A session starts quieter and opens out over its
  first ten.
- **Strange wings.** Where the world is strange (`design/strangeness.ts`, the same noise the oddities
  follow), the rests shorten, the dreamier recordings are favoured and the tape runs slightly slow.
- **Moods.** Each recording carries the moods it suits (`trackHints`, the same words as places in
  `types/moods.ts`). The place's mood (`design/AGENTS.md` § Moods) comes before anything else:
  - a recording carrying the place's mood is favoured, and one carrying a kindred mood (`kindredMoods`) a
    little;
  - one that clashes is passed over, and a piece that clashes with a new place's mood fades away;
  - the mood shifts what the place calls for: darker where it is creepy, brighter where it is hopeful;
  - it says how readily a piece comes at all (the mood's `music` trait): at a moment in a creepy place,
    most often none does.
- **No voice breaks in.** While a piece plays, or fades, nothing with a voice or a tune of its own is
  heard (`heldUnderMusic` in `design/samples.ts`):
  - no whisper comes, and an uneasy moment brings no breath or whisper (`voicedUneasy`);
  - a set, a statue group or a cabinet playing its tune falls silent until the piece is over;
  - far laughter is not heard.

  A cabinet's hum, a fountain and the like go on.
- **Giving way.** While a whisper or a set plays nearby no moment brings a piece. Anything else close by
  that asks it to, the music sinks under, and fades out if that goes on long. How far each sound counts
  is its `presence` in `design/samples.ts`.

**The title card.** The opening of *Equilibrium 1.1*, its stillest stretch, plays under the title card:
deep, dark and slow, as if from inside the sleep (`titleMusic` in `design/music.ts`).

- It comes round again and again, dipping at the seam, and follows the music toggle.
- It comes back as the dream ends, under the credits and the last card.
- A browser that will not play sound before the page is touched starts it at the first click or key.
- It plays on unbroken from the card's first choice through the loading of the world chosen, since a new
  world opens in the same page (`Game.ts`). Leaving a world for another brings it back as the next loads.
- It fades out as the player enters, just before a knock at the front door of the house. The eyes open a moment after
  (`wakingUp` in `player/sleep.ts`).
- The knock is a recording, CC0 from Freesound (`knock-bedroom-door`): three knuckles on a wooden door,
  heard from the door's side (`RecordedSounds.knock`). It loads when the sound starts, and a knock whose
  recording is more than a second late is left out rather than played late.

**At home.** The house falls quieter as the player grows drowsy in it (`App.growDrowsy`), and by day the birds are heard
from the nearest window, or from the front door once it stands open.

**Through the exit.** A low, sour stretch of *The Void* breaks in as the player walks through the exit, and dies
away in the dark of the house (`homecomingMusic` in `design/music.ts`):

- it loads as the player enters the exit's room, so it sounds the moment they step in;
- any piece playing fades out under it, and no other comes in that session;
- it is part of the ending, so it plays with the music switched off too;
- where its clip cannot play, the drone of an uneasy moment swells instead (`swell` in `dread.ts`).

Everything to tune is in `design/music.ts`: what each zone calls for (`zoneMusic`), each recording's zones
and moods, how much they count (`hintWeights`), the timing (`musicConfig`), the giving way (`giveWay`), and
the moments and their odds (`musicMoments`). What each mood does to the music is in `design/moods.ts`. A new zone
needs at least one recording that names it, or `audio/tests/musicChoice.test.ts` fails.
