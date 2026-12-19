# src/audio: sound and music

All sound but the music is procedural, made with the Web Audio API at runtime. Each zone's `soundscape`
(`types/zones.ts`) says what its place sounds like. The music's mood per zone and its timing are tuned in
`design/music.ts`.

| File | What it plays |
| --- | --- |
| `AudioEngine.ts` | The mix: beds crossfading between zones, reverb, footsteps, weather |
| `thunder.ts` | Thunder after lightning, from recordings in `public/sounds/thunder/` |
| `footsteps.ts` | Each surface's step, varied every time, and how a wet foot or a puddle changes it |
| `soundBeds.ts`, `water.ts`, `birdsong.ts` | The looping beds and their accents |
| `soundEvents.ts` | Distant unexplained thuds, creaks, knocks and clanks |
| `doorSounds.ts` | Each kind of door's latch, hinges, rollers and thud |
| `dread.ts` | The sounds of the uneasy moments (`design/AGENTS.md` § Unease) |
| `breathless.ts` | The gasp after running too long |
| `MusicDirector.ts`, `musicChoice.ts` | When to play recorded music, and which passage |

## Sound

Each zone's `soundscape` mixes eleven looping beds at its own levels, and crossfades as you walk between
zones. The beds are `water`, `hum`, `buzz`, `rain`, `wind`, `steam`, `drone`, `city`, `fire`, `birds` and
`clock` (`soundBeds.ts`). Beds bring their accents with them:

- drips come with water, ticks with rain and crackles with fire;
- with birds come songs of a few kinds (`birdsong.ts`), heard from the window as you turn;
- the clock ticks from its nightstand the same way.

Distant unexplained thuds, creaks, knocks and clanks (`soundEvents.ts`) come at the zone's
`eventsPerMinute`. Everything passes through a reverb as wet as the zone's `reverb`. Outdoors the wind and
rain beds follow the weather (`weather` in `AudioEngine.ts`):

- they swell as each gust front passes, and louder as hard as the weather blows;
- the rain is heard only as hard as the weather rains: a zone's `rain` bed is its level in a downpour;
- a gust rushes past as a sweep of filtered noise;
- where leaves blow, it rustles them.

Thunder follows each strike of lightning as long after the flash as sound takes to come that far
(`thunder.ts`). A near strike cracks and rolls, a far one only rumbles, duller and quieter the further it
fell, and muffled under a roof. The peals are recordings, CC0 from Freesound, credited in
`public/sounds/thunder/CREDITS.md`. Until they have loaded, or if they cannot, a rumble of filtered noise
stands in.

## Music

Over the procedural ambience, now and then, comes a stretch of recorded music chosen for the place. Only the
drones and atmosphere of the recordings play, never their busier stretches. The recordings are not in the
repository: `scripts/music/import.ts` cuts them into `public/music/`, and the deploy fetches them from a
private store (`infra/AGENTS.md`).

The import measures every second of every track: level, brightness, low end, noisiness, pulse and change. It
then cuts the recordings down in three steps:

1. **Passages.** It splits each track into passages where its character shifts.
2. **The stillest.** It keeps only the stillest half of the passages by pulse and change (`stillest` in the
   script), and at most eight minutes of any one recording (`longestPerRecording`).
3. **Clips.** It cuts each unbroken run of kept passages out of its recording as a clip.

It ranks every kept passage on five mood axes against the rest: `brightness`, `depth`, `motion`,
`intensity` and `texture` (`types/music.ts`). It writes them to `design/musicLibrary.ts`, encodes the clips
and removes encodings no longer used. It leaves out recordings heard elsewhere in the folder. Of two
versions of one recording it keeps the higher sample rate, and it drops a long track that only strings
others together. **Never edit `design/musicLibrary.ts` by hand**: the import writes it.

`MusicDirector.ts` plays them:

- **A piece.** After a silence it picks the passage that best suits the place and fades it in. It plays a
  piece of a minute or two, carrying on into the clip's next passage while that still suits.
- **A rest.** It then fades out and rests for several minutes, so most of the time there is only the
  ambience.
- **A change of place.** Settle somewhere the piece does not suit and it crossfades to one that does.
  Recordings heard lately are passed over for a while.
- **The session.** A session starts quieter and opens out over its first minutes.
- **Strange wings.** Where the world is strange (`design/strangeness.ts`, the same noise the oddities
  follow), the rests shorten, the dreamier recordings are favoured and the tape runs slightly slow.
- **Moods.** Each recording carries the moods it suits (`trackHints`, the same words as places in
  `types/moods.ts`). A place's mood (`design/AGENTS.md` § Moods) favours the recordings that carry it and
  shifts what the place calls for: darker where it is creepy, brighter where it is hopeful. It also says how
  readily a piece comes at all (the mood's `music` trait): when a piece's time comes in a creepy place, most
  often none does, and the silence is asked again a minute later.

Everything to tune is in `design/music.ts`: what each zone calls for (`zoneMusic`), each recording's zones and
moods, and the timing. What each mood does to the music is in `design/moods.ts`.
