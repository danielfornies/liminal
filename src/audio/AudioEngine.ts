import { finishedZone } from '../design/finishes';
import type { WaveManner } from '../design/greatWave';
import type { BeastCry } from '../design/huntingBeasts';
import { type BeatPlace, beatConfig, beatSpell } from '../design/nightlifeBeat';
import type { Call } from '../design/sensing';
import { waveFallConfig } from '../design/waveFall';
import { zones } from '../design/zones';
import { lerp, smoothstep } from '../shared/math';
import { typedEntries, typedKeys } from '../shared/objects';
import type { Beast } from '../types/chunk';
import type { Door, DoorDeed } from '../types/doors';
import type { Vec2 } from '../types/geometry';
import type { Mood, MoodTint } from '../types/moods';
import type { FootstepSurface, ZoneId } from '../types/world';
import { type SoundBed, soundBeds, type ZoneBed } from '../types/zones';
import { AbyssVoice } from './abyssVoice';
import { BeastVoice, type HeardBeast } from './beastVoice';
import { birdsong } from './birdsong';
import { Breathing } from './breathing';
import { ClubBeat } from './ClubBeat';
import { DeepVoices } from './deepVoices';
import { DoorSounds } from './doorSounds';
import { dragging } from './dragging';
import { draughtAt } from './draught';
import { breath, knockBeside, lampDying, ringing, runner, type SoundChange, sigh, slam, swell, whisper } from './dread';
import { playFootstep, type StepEcho } from './footsteps';
import { HomecomingMusic } from './HomecomingMusic';
import { type LockHeard, LockSound } from './lockSound';
import { MusicDirector } from './MusicDirector';
import { type PlayerSounds, playerRecordings } from './playerSounds';
import { type HeardEmitter, RecordedSounds } from './RecordedSounds';
import { RecordedTakes } from './recordedTakes';
import { bedVoices, filter, gain, type MadeBed, makeBed, type NoiseBank, noiseBuffer, stereoLoop } from './soundBeds';
import {
    aroundTheHead,
    bearingOf,
    crackle,
    distantEvents,
    type Heard,
    nextInterval,
    type Output,
    PassingSounds,
    type Placement,
    rainTick,
    Somewhere,
    type SoundPlace,
    soundPlaces,
    thump,
    turnAround,
    type Voice,
} from './soundEvents';
import { surfConfig, surfHeard } from './surfHeard';
import type { TitleMusic } from './TitleMusic';
import { type Peal, Thunder, thunderBelow } from './thunder';
import { thunderRecordings } from './thunderRecordings';
import { drip, FarWave, farWaveSound, lap, runoff, splash, WadingSound, type WadingState } from './water';
import { WaveUpon } from './waveUpon';

/** Accents that come with a bed, so many a second when the bed plays at full level. */
const bedAccents: readonly { bed: ZoneBed; voice: Voice; perSecond: number }[] = [
    { bed: 'water', voice: drip, perSecond: 0.3 },
    { bed: 'water', voice: lap, perSecond: 0.45 },
    { bed: 'rain', voice: rainTick, perSecond: 5 },
    { bed: 'fire', voice: crackle, perSecond: 7 },
    {
        bed: 'birds',
        voice: (context, output, _noise, places) => birdsong(context, output, places.outdoors),
        perSecond: 0.3,
    },
];

/**
 * The weather as heard: `gust` how hard the wind gusts where the player is and `windHere` how much of it
 * reaches them (both 0 to 1), `wind` how hard the weather blows (1 as usual), `rain` how hard it rains as a
 * share of a downpour, and `leaves` how thick leaves are in the air near them, which rustle as the wind gusts.
 */
export type HeardWeather = {
    gust: number;
    windHere: number;
    wind: number;
    rain: number;
    leaves: number;
    /** How much of their song the weather leaves the birds and insects, from 0 to 1. */
    birdsong: number;
    /** How far the player is out of it in a cabin, from 0 to 1. */
    sheltered: number;
};

/** The cutoff in hertz of a sound with nothing in its way. */
const openAir = 20_000;

/** How the weather moves the sound. */
const weatherVoice = {
    /** The wind bed's level, scaled between a lull and the height of a gust, then by how hard the weather blows. */
    windBed: [0.5, 1.5],
    /** How much of the weather the walls of a cabin keep out, with its door shut. */
    keptOut: 0.78,
    /**
     * Indoors the wind bed is a draught that comes and goes (`draughtAt`), whatever blows outside: at its height this much
     * of the bed's level, and dulled above so many hertz by the halls it has come through.
     */
    draught: { level: 0.6, hertz: 340 },
    /** The loudest the weather makes the wind, against its usual. */
    gale: 1.8,
    /** The rain bed's level in a downpour; it falls silent as the rain stops. */
    rainBed: 1.1,
    /** A gust rushing past: its loudest, and the band of noise it rises through as it builds. */
    rush: { level: 0.09, hertz: [240, 820] },
    /** Leaves rustling as a gust shakes them, at their thickest. */
    rustle: { level: 0.03, fullLeaves: 0.06 },
    /** Seconds the sound takes to follow the weather. */
    follow: 0.35,
} as const;

/** The gusts rushing past, the band they rise through, and the leaves they shake. */
type GustVoice = { level: GainNode; band: BiquadFilterNode; rustle: GainNode };

/** The land and the walls between the surf and the ears, and how much of it comes from all round or `fromAfar`, at `panner`. */
type SurfWay = { dulls: BiquadFilterNode; allRound: GainNode; fromAfar: GainNode; panner: PannerNode };

/**
 * A sound of an uneasy moment (see `dread.ts`), placed by `pan`; `seconds` for those that last, `near` from
 * 0 to 1 for a slam, and `change` how this one differs from the usual.
 */
export type UneasySound =
    | { kind: 'breath' | 'whisper' | 'knock'; pan: number; change?: SoundChange }
    | { kind: 'runner'; pan: number }
    | { kind: 'slam'; pan: number; near: number }
    | { kind: 'swell' | 'ringing'; seconds: number };

/**
 * Where each placed sound of an uneasy moment is heard around the head: the chance it comes from behind
 * rather than in front, and how far above the ears, in radians. The swell and the ringing stay inside it.
 */
const uneasyBearings = {
    breath: { behind: 0.75, elevation: 0.15 },
    whisper: { behind: 0.6, elevation: 0.1 },
    knock: { behind: 0.35, elevation: 0 },
    runner: { behind: 0.5, elevation: 0 },
    slam: { behind: 0.5, elevation: 0.05 },
} as const satisfies Record<Extract<UneasySound, { pan: number }>['kind'], { behind: number; elevation: number }>;

/** The longest any of the sounds placed round the player lasts, in seconds, its delays included. */
const passingSeconds = 25;

/** The sounds of uneasy moments that are a voice, held back while a piece of music plays. */
const voicedUneasy: readonly UneasySound['kind'][] = ['breath', 'whisper'];

export type { StepEcho } from './footsteps';

/** A distant event, picked afresh each time. */
const anyDistantEvent: Voice = (context, output, noise, places) =>
    distantEvents[Math.floor(Math.random() * distantEvents.length)](context, output, noise, places);

/** Seconds between two sets of recorded steps and breaths loaded ahead: all at once, a phone runs out of memory as it enters. */
const stepSetsEvery = 2;

/**
 * A decaying noise tail, standing in for a large tiled hall's impulse response: different in each ear, and
 * swelling in over its first moments so the early reflections are heard before it.
 */
const impulseResponse = (context: AudioContext, seconds: number): AudioBuffer => {
    const buffer = context.createBuffer(2, Math.floor(context.sampleRate * seconds), context.sampleRate);
    const swell = context.sampleRate * 0.025;
    for (let channel = 0; channel < 2; channel++) {
        const samples = buffer.getChannelData(channel);
        for (let i = 0; i < samples.length; i++) {
            samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length) ** 3 * Math.min(1, i / swell);
        }
    }
    return buffer;
};

/**
 * The first echoes off the nearest walls and floor, arriving at each ear at different moments and a little
 * dulled: what makes a sound seem to stand in a room around the listener rather than inside the head.
 */
const earlyReflections = (context: AudioContext, input: AudioNode, output: AudioNode): void => {
    const dull = filter(context, 'lowpass', 5000);
    const merger = context.createChannelMerger(2);
    const taps = [
        { seconds: 0.011, level: 0.32, ear: 0 },
        { seconds: 0.017, level: 0.3, ear: 1 },
        { seconds: 0.023, level: 0.24, ear: 1 },
        { seconds: 0.029, level: 0.22, ear: 0 },
        { seconds: 0.041, level: 0.16, ear: 0 },
        { seconds: 0.053, level: 0.14, ear: 1 },
    ];
    for (const tap of taps) {
        const delay = context.createDelay(0.1);
        delay.delayTime.value = tap.seconds;
        input.connect(delay).connect(gain(context, tap.level)).connect(merger, 0, tap.ear);
    }
    merger.connect(dull).connect(output);
};

/**
 * Procedural sound. Each zone mixes its own soundscape from thirteen looping beds (water, hum, buzz,
 * rain, wind, steam, drone, city, fire, birds, clock, techno) with the accents that come with them (drips, rain ticks, crackles,
 * birdsong),
 * distant unexplained events, room tone and footsteps, all through one reverb whose wetness follows the zone.
 * Over it, now and then, a stretch of the recorded music suited to the place (`MusicDirector`), and the
 * recorded sounds the place's mood lets be heard: sets left playing, statues murmuring, things in the room
 * running on their own, whispers, and what the zone hears far off (`RecordedSounds`). The music gives way to
 * those heard close by.
 */
export class AudioEngine {
    private context?: AudioContext;
    private master?: GainNode;
    private wading?: WadingSound;
    private inLock?: LockSound;
    private upon?: WaveUpon;
    private deep?: DeepVoices;
    private abyss?: AbyssVoice;
    private wave?: FarWave;
    /** The player's own steps and breathing, recorded. */
    private playerSounds?: PlayerSounds;
    private breathing?: Breathing;
    private music?: MusicDirector;
    private titleMusic?: TitleMusic;
    private homecoming?: HomecomingMusic;
    private recorded?: RecordedSounds;
    private beasts?: Record<Beast, BeastVoice>;
    private musicOn = true;
    private reverbSend?: GainNode;
    private beds?: Map<SoundBed, GainNode>;
    /** What has a bed that takes working out begin, before it is first heard. */
    private readonly begins = new Map<SoundBed, () => void>();
    /** What drains out when the place falls silent: every bed, the room tone and the music. */
    private readonly hushes: GainNode[] = [];
    /** Whether the place keeps its distant noises to itself for now: whatever slams, drips or falls far off. */
    spared = false;
    /** Each bed's level as the weather moves it, after the zone's own level. */
    private readonly bedScales = new Map<SoundBed, GainNode>();
    /** The halls a draught passes through before it reaches the ears, and nothing at all outdoors. */
    private windWalls?: BiquadFilterNode;
    private surfWay?: SurfWay;
    /** The walls the club's beat passes through before it reaches the ears. */
    private beatWalls?: BiquadFilterNode;
    /** The clubs' DJ, with a new track for every spell of the beat. */
    private clubBeat?: ClubBeat;
    /** Which spells of the beat this session has: its schedule starts at a random point. */
    private readonly beatSeed = Math.floor(Math.random() * 2 ** 31);
    private readonly beatOffset = Math.random() * 400;
    /** The gusts rushing past, and the leaves they shake. */
    private gustVoice?: GustVoice;
    private thunder?: Thunder;
    private rain = 0;
    private birdsong = 1;
    private lastWeather = Number.NEGATIVE_INFINITY;
    private noise?: NoiseBank;
    private zone?: ZoneId;
    private mixedZone?: ZoneId;
    /** The finish of the place the player is in, and of the one whose sounds are mixed: under it a zone may be another place. */
    private finish = 0;
    private mixedFinish = 0;
    /** Which foot lands next, -1 the left and 1 the right. */
    private foot: -1 | 1 = 1;
    private readonly nextAccent = new Map<string, number>();
    private readonly places = Object.fromEntries(soundPlaces.map((place) => [place, { pan: 0, level: 1 }])) as Record<
        SoundPlace,
        Placement
    >;
    /** The pan and the fall-off with distance of the beds heard from each place. */
    private readonly placedBeds: { place: SoundPlace; panner: StereoPannerNode; near: GainNode }[] = [];
    /** The beds heard from somewhere in the world, and when they were last turned to the player's heading. */
    private readonly somewheres: Somewhere[] = [];
    private lastTurn?: number;
    /** What sounds once from somewhere in the world, turned as the player turns while it lasts. */
    private passing?: PassingSounds;
    private doors?: DoorSounds;

    /** Lets the quiet passage under the title card play on until `start`, following the music toggle. */
    playTitleMusic(music: TitleMusic): void {
        this.titleMusic = music;
        music.enabled = this.musicOn;
    }

    /** Falls silent for good, for a world left behind. */
    dispose(): void {
        this.music?.silence();
        this.homecoming?.silence();
        this.clubBeat?.dispose();
        void this.context?.close();
    }

    /** Falls silent until {@link start} is next called, as when the game is left for another app. */
    suspend(): void {
        void this.context?.suspend();
    }

    /** Starts audio; browsers only allow it inside a user gesture. */
    start(): void {
        this.titleMusic?.end();
        if (this.context) {
            void this.context.resume();
            return;
        }
        const context = new AudioContext();
        this.context = context;
        this.master = context.createGain();
        this.master.gain.value = 0.8;
        // Everything heard through the air passes this; it closes down to a murmur with the head under water.
        const muffle = context.createBiquadFilter();
        muffle.type = 'lowpass';
        muffle.frequency.value = 20000;
        this.master.connect(muffle).connect(context.destination);
        const reverb = context.createConvolver();
        reverb.buffer = impulseResponse(context, 3.5);
        this.reverbSend = context.createGain();
        this.reverbSend.gain.value = 0;
        this.reverbSend.connect(reverb).connect(this.master);
        earlyReflections(context, this.reverbSend, this.master);
        const noise = { white: noiseBuffer(context, 2, 'white'), brown: noiseBuffer(context, 6, 'brown') };
        this.noise = noise;
        this.passing = new PassingSounds(context);
        this.beds = new Map(
            soundBeds.map((bed) => [
                bed,
                bed === 'techno' ? this.makeBeat(context) : this.makeBed(context, noise, bed),
            ]),
        );
        this.roomTone(context, noise);
        this.gustVoice = this.makeGusts(context, noise);
        this.thunder = new Thunder(context, this.output, noise);
        const throughWater: Output = (node, _reverb, pan) => {
            const panner = context.createStereoPanner();
            panner.pan.value = pan ?? 0;
            node.connect(panner).connect(context.destination);
        };
        this.wading = new WadingSound(context, noise, this.output, muffle, throughWater);
        this.deep = new DeepVoices(context, noise, throughWater);
        this.wave = new FarWave(context, noise, this.output);
        const playerSounds = new RecordedTakes(context, 'player', playerRecordings);
        this.playerSounds = playerSounds;
        // Any floor may be a step away, and the first step on one asks for it at once.
        playerSounds.readyInTurn(stepSetsEvery);
        this.doors = new DoorSounds(context, noise, (bearing) => this.around(false, 0, bearing));
        this.breathing = new Breathing(context, this.output, this.playerSounds);
        const musicHush = gain(context, 1);
        musicHush.connect(this.master);
        this.hushes.push(musicHush);
        this.music = new MusicDirector(context, musicHush, this.musicOn);
        this.homecoming = new HomecomingMusic(context, this.output);
        const recorded = new RecordedSounds(context, noise, this.output, this.passing);
        this.recorded = recorded;
        this.inLock = new LockSound(context, this.output, (id) => recorded.buffer(id));
        const beast = (kind: Beast) => new BeastVoice(kind, context, noise, this.output, (id) => recorded.buffer(id));
        this.beasts = { wolf: beast('wolf'), goat: beast('goat'), wreck: beast('wreck') };
        const deepEcho = () => {
            const echo = context.createConvolver();
            echo.buffer = impulseResponse(context, 6.5);
            echo.connect(filter(context, 'lowpass', 700)).connect(context.destination);
            return echo;
        };
        this.abyss = new AbyssVoice(context, throughWater, deepEcho, this.passing, (id) => recorded.buffer(id));
        this.hushes.push(...this.recorded.buses);
        if (this.zone) this.mix(this.zone, this.finish);
    }

    /** Whether pieces of the recorded music play now and then over the ambience. */
    get musicEnabled(): boolean {
        return this.musicOn;
    }

    set musicEnabled(on: boolean) {
        this.musicOn = on;
        if (this.music) this.music.enabled = on;
        if (this.titleMusic) this.titleMusic.enabled = on;
    }

    /**
     * Lets the wind rise and fall with the gusts the player sees in the trees and as hard as the weather
     * blows, and the rain with the showers. Called every frame; the sound follows a few times a second.
     */
    weather({ gust, windHere, wind, rain, leaves, birdsong, sheltered }: HeardWeather): void {
        const { context, gustVoice } = this;
        this.rain = rain;
        // The birds outside a window sing whatever the weather last was.
        const indoors = this.zone !== undefined && zones[this.zone].enclosure === 'indoor';
        this.birdsong = indoors ? 1 : birdsong;
        if (!context || !gustVoice) return;
        const now = context.currentTime;
        if (now - this.lastWeather < 0.1) return;

        this.lastWeather = now;
        const throughWalls = 1 - sheltered * weatherVoice.keptOut;
        const { windBed, draught, gale, rainBed, rush, rustle, follow } = weatherVoice;
        const blowing = Math.min(gale, Math.sqrt(wind));
        const outside = lerp(windBed[0], windBed[1], gust) * blowing * throughWalls;
        const windLevel = indoors ? draught.level * draughtAt(now) : outside;
        this.windWalls?.frequency.setTargetAtTime(indoors ? draught.hertz : openAir, now, follow * 3);
        this.bedScales.get('wind')?.gain.setTargetAtTime(windLevel, now, follow);
        this.bedScales.get('rain')?.gain.setTargetAtTime(rainBed * rain * throughWalls, now, follow * 3);
        gustVoice.level.gain.setTargetAtTime(rush.level * windHere * gust * gust * blowing * throughWalls, now, follow);
        gustVoice.band.frequency.setTargetAtTime(lerp(rush.hertz[0], rush.hertz[1], gust), now, follow);
        const leafy = Math.min(1, leaves / rustle.fullLeaves);
        gustVoice.rustle.gain.setTargetAtTime(
            rustle.level * leafy * windHere * gust * gust * gust * throughWalls,
            now,
            follow,
        );
    }

    /**
     * The thunder of a strike of lightning, coming as long after the flash as the sound takes: from under the
     * ears where the storm lies below.
     */
    peal(peal: Peal): void {
        this.thunder?.peal(peal, peal.below ? this.around(false, thunderBelow) : undefined);
    }

    /** Fades the beds and the reverb towards the soundscape of `zone` done out in `finish`. */
    setZone(zone: ZoneId, finish = 0): void {
        this.zone = zone;
        this.finish = finish;
        this.mix(zone, finish);
    }

    /**
     * Turns what is heard from somewhere in the world (the beds, what is heard far off) to where a player
     * facing `yaw` hears it. Called every frame.
     */
    face(yaw: number): void {
        const { context } = this;
        if (!context) return;

        const now = context.currentTime;
        const seconds = now - (this.lastTurn ?? now);
        this.lastTurn = now;
        for (const somewhere of this.somewheres) somewhere.turn(yaw, seconds);
        this.passing?.face(yaw);
        this.recorded?.face(yaw, seconds);
    }

    /**
     * Where `place` is heard from, as the player stands and turns: the outdoors from a window, where the
     * birds sing, or the clock from its nightstand.
     */
    hearFrom(place: SoundPlace, at: Placement): void {
        this.places[place] = at;
        if (!this.context) return;
        const now = this.context.currentTime;
        for (const placed of this.placedBeds) {
            if (placed.place !== place) continue;
            placed.panner.pan.setTargetAtTime(at.pan, now, 0.05);
            placed.near.gain.setTargetAtTime(at.level, now, 0.05);
        }
    }

    /**
     * The club's beat as it reaches the player standing at `place`: it comes and goes over minutes
     * (`beatSpell`), loud in a hall and a dull thud through the walls of a room, and between its spells
     * the bass of another room far off. Every spell brings a track of its own.
     */
    hearBeat(place: BeatPlace): void {
        const { context, beatWalls, clubBeat, mixedZone } = this;
        const scale = this.bedScales.get('techno');
        if (!context || !beatWalls || !scale || !clubBeat) return;

        const now = context.currentTime;
        const { level, cutoffHertz } = beatConfig.places[place];
        const { far } = beatConfig;
        const { index, presence } = beatSpell(now + this.beatOffset, this.beatSeed);
        if (mixedZone && 'techno' in zones[mixedZone].soundscape.beds) clubBeat.play(index);
        const cutoff = Math.min(cutoffHertz, far.cutoffHertz);
        scale.gain.setTargetAtTime(level * lerp(far.share, 1, presence), now, 0.8);
        beatWalls.frequency.setTargetAtTime(cutoff * (cutoffHertz / cutoff) ** presence, now, 0.6);
    }

    /**
     * The surf as it reaches the player `meters` from the waterline, in whatever place, the sea at `bearing` round the
     * head; none where no sea is near. Called every frame.
     */
    hearSurf(meters: number | undefined, bearing: number): void {
        const { context, surfWay, zone } = this;
        if (!context || !surfWay) return;

        const indoors = zone !== undefined && zones[zone].enclosure === 'indoor';
        const { level, hertz, afar } = surfHeard(meters ?? Number.POSITIVE_INFINITY, indoors);
        if (level > 0) this.begins.get('surf')?.();
        const now = context.currentTime;
        surfWay.allRound.gain.setTargetAtTime(level * Math.sqrt(1 - afar), now, 0.8);
        surfWay.fromAfar.gain.setTargetAtTime(level * Math.sqrt(afar), now, 0.8);
        surfWay.dulls.frequency.setTargetAtTime(hertz, now, 0.8);
        turnAround(surfWay.panner, bearing);
    }

    /** Plays the things sounding within earshot (see `RecordedSounds`), their machines `seconds` into their turning. */
    emitters(heard: readonly HeardEmitter[], seconds: number): void {
        this.recorded?.hear(heard, seconds);
    }

    /**
     * A step on `surface`, by a foot `wetness` wet (0 dry, 1 just out of the water); in water, `waterDepth` is how
     * deep, 0 for a puddle on the floor. With `echo`, it is someone else's step on the same floor, heard after the
     * player's, further off.
     */
    footstep(
        surface: FootstepSurface,
        intensity: number,
        { waterDepth = 0, wetness = 0, echo }: { waterDepth?: number; wetness?: number; echo?: StepEcho } = {},
    ): void {
        const { context, noise, playerSounds } = this;
        if (!context || !noise || !playerSounds) return;
        if (!echo) this.foot = this.foot === 1 ? -1 : 1;
        const step = { surface, intensity, waterDepth, wetness, foot: this.foot, echo };
        playFootstep(context, this.output, noise, playerSounds, step);
    }

    /** The feet breaking the water's surface: a splash going in, water running off coming out. */
    waterCrossing(entering: boolean, strength: number, depth: number): void {
        const { context, noise } = this;
        if (!context || !noise) return;

        if (entering) splash(context, this.output, noise, strength);
        else runoff(context, this.output, noise, 0.3 + depth);
    }

    /** Follows the player through the water each frame: legs swishing, water stirring, the head going under. */
    wade(state: WadingState): void {
        this.wading?.update(state);
        this.deep?.update(state.underwater ? state.depth : 0);
    }

    /** The great wave off the shore, by how near it seems to be to coming, 0 where there is none, to 1, and what it sounds like. */
    farWave(dread: number, sound: WaveManner['sound']): void {
        const { context, wave } = this;
        if (!context || !wave?.update(dread, sound)) return;

        const { seconds } = farWaveSound;
        const surf = lerp(1, sound.surf, smoothstep(0, 0.6, dread));
        this.bedScales.get('surf')?.gain.setTargetAtTime(surf, context.currentTime, seconds / 3);
    }

    /** The lock the player is in, as it goes about its work; none anywhere else. */
    lock(heard?: LockHeard): void {
        this.inLock?.update(heard);
    }

    /** The great wave as it comes in over the player, and down on them: see `WaveUpon.follow`. */
    waveUpon(...[come, heard]: Parameters<WaveUpon['follow']>): void {
        const { context, noise } = this;
        if (!context || !noise || (come <= 0 && !this.upon)) return;

        if (!this.upon) for (const distance of typedKeys(thunderRecordings)) void this.thunder?.ready(distance);
        this.upon ??= new WaveUpon(context, noise, (distance) => this.thunder?.any(distance));
        this.upon.follow(come, heard);
    }

    /** Its crest is coming down on them. */
    waveBreaks(): void {
        this.upon?.fall();
    }

    /** It lands short of them, out of their reach. */
    waveLands(): void {
        const { spent, at } = waveFallConfig.throws;
        this.upon?.land(spent * at, 0.7);
    }

    /** It strikes them. The world they were in is not heard again. */
    waveStrikes(): void {
        const { context, master, upon } = this;
        if (!context) return;

        master?.gain.setTargetAtTime(0, context.currentTime, 0.03);
        upon?.strike();
    }

    /** What lives in the abyss, as `audio/abyssVoice.ts` has it; none before there is any sound. */
    get fromTheAbyss(): AbyssVoice | undefined {
        return this.abyss;
    }

    /** Has the sounds of the doors near `position` ready before a hand is on one. Called every frame. */
    readyDoors(doors: readonly Door[], position: Vec2): void {
        this.doors?.ready(doors, position);
    }

    /** What a door does, heard `at` where it stands. */
    door(door: Door, deed: DoorDeed, at: Heard): void {
        this.doors?.hear(door, deed, at);
    }

    /**
     * Drains the place's sound towards `level` (1 as it is, 0 silent) over about `seconds`: every bed, the
     * room's own tone and the music, leaving steps and whatever comes next alone in the quiet.
     */
    hush(level: number, seconds: number): void {
        const { context } = this;
        if (!context) return;
        for (const node of this.hushes) node.gain.setTargetAtTime(level, context.currentTime, seconds / 3);
    }

    /**
     * The player's breathing, following how out of breath they are from 0 to 1 (`Stamina`): heard only once a
     * run begins to tell. Called every frame.
     */
    breathe(breathlessness: number): void {
        this.breathing?.update(breathlessness);
    }

    /** Plays a sound of an uneasy moment; false where it is held back, and nothing is heard. */
    uneasy(sound: UneasySound): boolean {
        const { context, noise } = this;
        if (!context || !noise) return false;

        if (this.music?.playing && voicedUneasy.includes(sound.kind)) return false;

        if (sound.kind === 'swell' || sound.kind === 'ringing') {
            const inside = sound.kind === 'swell' ? swell : ringing;
            inside(context, this.output, sound.seconds);
            return true;
        }

        const { behind, elevation } = uneasyBearings[sound.kind];
        const out = this.around(Math.random() < behind, elevation);
        switch (sound.kind) {
            case 'breath':
                breath(context, out, noise, sound.pan, sound.change);
                break;
            case 'whisper':
                whisper(context, out, noise, sound.pan, sound.change);
                break;
            case 'knock':
                knockBeside(context, out, noise, sound.pan, sound.change);
                break;
            case 'runner':
                runner(context, out, noise, sound.pan);
                break;
            case 'slam':
                slam(context, out, noise, sound.pan, sound.near);
        }
        return true;
    }

    /** A lamp dying, heard from where it hangs, `at`. */
    lampDies({ behind, ...at }: Placement & { behind: boolean }): void {
        const { context, noise } = this;
        if (context && noise) lampDying(context, this.around(behind, 0.3), noise, at);
    }

    /** The statue's sigh, heard from where it stands, `at`: a hint that someone is there. */
    sigh({ bearing, level }: Heard): void {
        const { context, noise } = this;
        if (context && noise) sigh(context, this.around(false, 0.05, bearing), noise, level);
    }

    /** Has the recordings of a beast of `kind` loaded, for one that may be heard any moment. */
    readyBeast(kind: Beast): void {
        this.beasts?.[kind].ready();
    }

    /** The beast that hunts, sounding as `heard` has it, or silent. Called every frame while it does. */
    growl(heard: (HeardBeast & { kind: Beast }) | undefined): void {
        for (const [kind, voice] of typedEntries<Beast, BeastVoice>(this.beasts ?? {}))
            voice?.follow(heard?.kind === kind ? heard : undefined);
    }

    /** A foot of a beast that hunts coming down at `at`, `far` off from 0 near by to 1 rooms away. */
    tread(kind: Beast, at: Heard, weight: number, far: number): void {
        this.beasts?.[kind].tread(at, weight, far);
    }

    /** What a beast that hunts drags after it, scraping over the ground at `at`, `far` off as in `tread`. */
    scrape(kind: Beast, at: Heard, far: number): void {
        this.beasts?.[kind].scrape(at, far);
    }

    /** What a beast cries at a turn of its hunt, at `at`, `far` off as in `tread`. */
    cry(kind: Beast, cry: BeastCry, at: Heard, far: number): void {
        this.beasts?.[kind].cry(cry, at, far);
    }

    /** The goat screaming, `far` off. */
    scream(at: Heard, far: number): void {
        this.beasts?.goat.scream(at, far);
    }

    /** The goat's scream dying away, where one still sounds. */
    hushScream(): void {
        this.beasts?.goat.hushScream();
    }

    /** The player dragged off over the floor for `seconds`, by a beast of `kind`. */
    drag(kind: Beast, seconds: number): void {
        const { context, noise } = this;
        if (context && noise) dragging(context, this.output, noise, { seconds, hooves: kind === 'goat' });
    }

    /** The beast leaping at the player from `at`, its cry cut off dead after `seconds`. */
    maul(kind: Beast, at: Heard, seconds: number): void {
        this.beasts?.[kind].maul(at, seconds);
    }

    /** Someone knocking at a door, heard from where it stands, `at`. */
    knockAtDoor(at: Heard): void {
        this.recorded?.knock(at);
    }

    /** Someone at the door of whoever sleeps, heard from `at`: dulled over `muffled` hertz, or with the side of a `fist`. */
    knockOnSleeper(at: Heard, muffled: number, fist: boolean): void {
        this.recorded?.knockOnSleeper(at, muffled, fist);
    }

    /** The bang that ends it: a door thrown open at `at`, as loud as anything here ever is, and no louder. */
    bang(at: Heard): void {
        const { context, noise } = this;
        if (!context || !noise) return;

        const output = this.around(false, 0, at.bearing);
        slam(context, output, noise, 0, 2.6);
        thump(context, output, { frequency: 38, seconds: 0.9, level: 0.42, reverb: 2 });
        this.recorded?.knockOnSleeper({ ...at, level: 1.6 }, 12_000, true);
    }

    /** One knuckle on the door ahead, heard from `at`. */
    knockOnce(at: Heard): void {
        this.recorded?.knockOnce(at);
    }

    /** Something heard far off on the side of the way on, at `bearing`, whatever hush the place has fallen into. */
    call(call: Call, bearing: number): void {
        const { context } = this;
        if (!context) return;
        if (call === 'bird') birdsong(context, this.around(false, 0.25, bearing), { pan: 0, level: 1.6 });
        else this.recorded?.sign(call, bearing);
    }

    /**
     * Like `output`, but heard around the head (`aroundTheHead`): each sound's pan turns it through the front
     * or, `behind`, through the back, `elevation` radians above the ears, unless `bearing` says where it is. It keeps
     * its place as the player turns (`PassingSounds`). The hall's echo stays all around.
     */
    private around(behind: boolean, elevation: number, bearing?: number): Output {
        return (node, reverbFactor, pan = 0) => {
            if (!this.master || !this.reverbSend || !this.context || !this.passing) return;

            const from = bearing ?? bearingOf(pan, behind);
            node.connect(this.passing.place(from, elevation, passingSeconds)).connect(this.master);
            node.connect(gain(this.context, reverbFactor)).connect(this.reverbSend);
        };
    }

    /** The player is in the room of the exit: gets ready what is heard on walking through it. */
    approachExit(): void {
        this.homecoming?.prepare();
    }

    /** Through the exit: whatever music played gives way to a low, ominous stretch of its own. */
    exitReached(): void {
        this.music?.stop();
        this.homecoming?.play();
    }

    /**
     * Plays the accents of the zone's beds and its distant events as their time comes, and lets the music
     * follow the place; `strangeness` (0 to 1) is how much the world frays here, `mood` how it feels, `tint`
     * how the dream coloured it, and `resting` whether the player keeps still: sitting, lying back, leaning on
     * a rail or standing. The zone is done out in `finish`.
     */
    update(zone: ZoneId, strangeness: number, mood: Mood, resting: boolean, tint?: MoodTint, finish = 0): void {
        const { context, noise } = this;
        if (!context || !noise) return;

        if (this.recorded) this.recorded.spared = this.spared;
        this.recorded?.update(zone, mood, this.music?.playing ?? false, this.birdsong, finish);
        this.music?.update({ zone, strangeness, mood, tint }, this.recorded?.presence ?? 0, resting);
        if (zone !== this.mixedZone || finish !== this.mixedFinish) this.setZone(zone, finish);
        const { beds, eventsPerMinute } = finishedZone(zones[zone], finish).soundscape;
        const streams = [
            { key: 'event', voice: anyDistantEvent, perSecond: this.spared ? 0 : eventsPerMinute / 60 },
            ...bedAccents.map(({ bed, voice, perSecond }) => ({
                key: bed,
                voice,
                perSecond:
                    perSecond * (beds[bed] ?? 0) * (bed === 'rain' ? this.rain : bed === 'birds' ? this.birdsong : 1),
            })),
        ];
        const now = context.currentTime;
        for (const { key, voice, perSecond } of streams) {
            const next = this.nextAccent.get(key);
            if (perSecond <= 0) {
                this.nextAccent.delete(key);
            } else if (next === undefined) {
                this.nextAccent.set(key, now + nextInterval(perSecond));
            } else if (now >= next) {
                // A noise far off comes from somewhere, in front or behind.
                const output = key === 'event' ? this.around(Math.random() < 0.5, 0) : this.output;
                voice(context, output, noise, this.places);
                this.nextAccent.set(key, now + nextInterval(perSecond));
            }
        }
    }

    private mix(zone: ZoneId, finish: number): void {
        if (!this.context || !this.beds || !this.reverbSend) return;

        this.mixedZone = zone;
        this.mixedFinish = finish;
        const { beds, reverb } = finishedZone(zones[zone], finish).soundscape;
        const now = this.context.currentTime;
        // How far off the water is says how loud the surf is, in whatever place (`hearSurf`).
        for (const [bed, level] of this.beds) {
            const share = bed === 'surf' ? 1 : (beds[bed] ?? 0);
            if (bed !== 'surf' && share > 0) this.begins.get(bed)?.();
            level.gain.setTargetAtTime(share, now, 1.2);
        }
        this.reverbSend.gain.setTargetAtTime(reverb, now, 1.2);
    }

    /** The clubs' beat: its tracks, the walls between, and how far off it is, silent until `hearBeat` has said. */
    private makeBeat(context: AudioContext): GainNode {
        const [level, scale, hush] = [gain(context, 0), gain(context, 0), gain(context, 1)];
        this.bedScales.set('techno', scale);
        this.hushes.push(hush);
        this.clubBeat = new ClubBeat(context, this.beatSeed);
        this.beatWalls = filter(context, 'lowpass', beatConfig.places.room.cutoffHertz, 0.9);
        this.clubBeat.output.connect(this.beatWalls).connect(scale).connect(hush).connect(level);
        this.output(level, beatConfig.reverb);
        return level;
    }

    private makeBed(context: AudioContext, noise: NoiseBank, bed: MadeBed): GainNode {
        const { reverb, heard }: (typeof bedVoices)[MadeBed] = bedVoices[bed];
        const level = context.createGain();
        level.gain.value = 0;
        const scale = gain(context, 1);
        this.bedScales.set(bed, scale);
        const hush = gain(context, 1);
        this.hushes.push(hush);
        const { node: made, begin } = makeBed(context, noise, bed);
        this.begins.set(bed, begin);
        if (bed === 'wind') {
            this.windWalls = filter(context, 'lowpass', openAir);
            made.connect(this.windWalls).connect(scale);
        } else if (bed === 'surf') {
            const dulls = filter(context, 'lowpass', surfConfig.hertz.least);
            const [allRound, fromAfar] = [gain(context, 0), gain(context, 0)];
            const panner = aroundTheHead(context, 0);
            made.connect(dulls);
            dulls.connect(allRound).connect(scale);
            dulls.connect(fromAfar).connect(panner).connect(scale);
            this.surfWay = { dulls, allRound, fromAfar, panner };
        } else made.connect(scale);
        scale.connect(hush).connect(level);
        if (heard === 'somewhere') {
            const somewhere = new Somewhere(context);
            this.somewheres.push(somewhere);
            level.connect(somewhere.panner);
            this.output(somewhere.panner, reverb);
            return level;
        }
        if (!('from' in heard)) {
            this.output(level, reverb);
            return level;
        }
        const at = this.places[heard.from];
        const near = gain(context, at.level);
        const panner = context.createStereoPanner();
        panner.pan.value = at.pan;
        level.connect(near).connect(panner);
        this.placedBeds.push({ place: heard.from, panner, near });
        this.output(panner, reverb);
        return level;
    }

    /** Sends `node` dry to the master and `reverbFactor` times as loud into the reverb, panned by `pan`. */
    private readonly output: Output = (node, reverbFactor, pan) => {
        if (!this.master || !this.reverbSend || !this.context) return;

        let out = node;
        if (pan !== undefined) {
            const panner = this.context.createStereoPanner();
            panner.pan.value = pan;
            out = node.connect(panner);
        }
        out.connect(this.master);
        const send = this.context.createGain();
        send.gain.value = reverbFactor;
        out.connect(send).connect(this.reverbSend);
    };

    /**
     * The gusts as they rush past, a band of noise rising as each builds, and the leaves they shake: a
     * bright, papery hiss. Both silent until the weather says otherwise.
     */
    private makeGusts(context: AudioContext, noise: NoiseBank): GustVoice {
        const level = gain(context, 0);
        const band = filter(context, 'bandpass', weatherVoice.rush.hertz[0], 0.8);
        stereoLoop(context, noise.white).connect(band).connect(level);
        this.output(level, 0.35);
        const rustle = gain(context, 0);
        stereoLoop(context, noise.white)
            .connect(filter(context, 'highpass', 2600))
            .connect(filter(context, 'lowpass', 7800))
            .connect(rustle);
        this.output(rustle, 0.1);
        return { level, band, rustle };
    }

    /** The air of the place itself, different in each ear. */
    private roomTone(context: AudioContext, noise: NoiseBank): void {
        const level = gain(context, 0.05);
        const hush = gain(context, 1);
        this.hushes.push(hush);
        stereoLoop(context, noise.brown)
            .connect(filter(context, 'lowpass', 900))
            .connect(hush)
            .connect(level);
        this.output(level, 0.3);
    }
}
