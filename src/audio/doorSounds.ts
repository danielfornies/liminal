import { mannerOf } from '../shared/doorMath';
import { hashUnit } from '../shared/random';
import type { Door, DoorDeed, DoorManner } from '../types/doors';
import type { Vec2 } from '../types/geometry';
import { type DoorRecording, doorRecordings } from './doorRecordings';
import { RecordedTakes, type TakePlayback } from './recordedTakes';
import type { NoiseBank } from './soundBeds';
import { type Heard, type Output, thump } from './soundEvents';

/** One recorded part of a door's voice: how loud it is, how much deeper or higher, and how dull, in hertz. */
type Part = { id: DoorRecording; level: number; rate?: number; brightness?: number };

/**
 * How a kind of door sounds:
 *
 * - `latch`: what a hand works, or the bolts drawn back;
 * - `hinge`: its hinges, and how many doors of the kind have hinges that complain at all;
 * - `track`: its leaf running in the wall, where it slides;
 * - `air`: how much is heard of the air it moves;
 * - `shut`: its leaf meeting its frame, over a `body` too low for the recordings, felt through the floor;
 * - `rattle`: its leaf knocking against its lock at each tug.
 */
type DoorVoice = {
    latch: Part;
    hinge?: Part & { odds: number };
    track: Part;
    air: number;
    shut: Part;
    body: { frequency: number; level: number };
    rattle: Part;
};

const rollers: Part = { id: 'rollWood', level: 0.28 };

const metal: DoorVoice = {
    latch: { id: 'panicBar', level: 0.33 },
    hinge: { id: 'steelGroan', level: 0.12, odds: 0.3 },
    track: { id: 'rollTrack', level: 0.25 },
    air: 0.02,
    shut: { id: 'shutSteel', level: 0.8 },
    body: { frequency: 62, level: 0.2 },
    rattle: { id: 'shutSteel', level: 0.52, rate: 1.25 },
};

const voices = {
    panel: {
        latch: { id: 'knob', level: 0.15 },
        hinge: { id: 'softCreak', level: 0.14, odds: 0.6 },
        track: rollers,
        air: 0.025,
        shut: { id: 'shutWood', level: 0.4 },
        body: { frequency: 80, level: 0.14 },
        rattle: { id: 'rattleWood', level: 0.75 },
    },
    grand: {
        latch: { id: 'lever', level: 0.18, rate: 0.92 },
        hinge: { id: 'softCreak', level: 0.16, rate: 0.85, odds: 0.6 },
        track: { ...rollers, level: 0.3, rate: 0.9 },
        air: 0.035,
        shut: { id: 'shutWood', level: 0.48, rate: 0.85 },
        body: { frequency: 65, level: 0.2 },
        rattle: { id: 'rattleWood', level: 0.78, rate: 0.85 },
    },
    flush: {
        latch: { id: 'lever', level: 0.17, rate: 1.05 },
        track: rollers,
        air: 0.03,
        shut: { id: 'shutLight', level: 0.35 },
        body: { frequency: 105, level: 0.09 },
        rattle: { id: 'rattleWood', level: 0.68, rate: 1.12 },
    },
    glass: {
        latch: { id: 'lever', level: 0.1, rate: 1.2 },
        track: { id: 'rollGlass', level: 0.14 },
        air: 0.04,
        shut: { id: 'shutGlass', level: 0.36 },
        body: { frequency: 120, level: 0.06 },
        rattle: { id: 'shutGlass', level: 0.32, rate: 1.1 },
    },
    metal,
    sauna: {
        latch: { id: 'hasp', level: 0.11, rate: 1.1 },
        hinge: { id: 'saunaCreak', level: 0.08, odds: 0.75 },
        track: rollers,
        air: 0.03,
        shut: { id: 'shutSauna', level: 0.48 },
        body: { frequency: 110, level: 0.08 },
        rattle: { id: 'rattleWood', level: 0.61, rate: 1.15 },
    },
    gate: {
        latch: { id: 'gateLatch', level: 0.15 },
        hinge: { id: 'ironSqueal', level: 0.14, odds: 0.9 },
        track: { id: 'rollTrack', level: 0.25 },
        air: 0,
        shut: { id: 'shutGate', level: 0.26 },
        body: { frequency: 90, level: 0.05 },
        rattle: { id: 'rattleGate', level: 0.4 },
    },
    dream: {
        latch: { id: 'knob', level: 0.11, rate: 0.75, brightness: 2400 },
        track: { ...rollers, level: 0.2, rate: 0.75, brightness: 1200 },
        air: 0.05,
        shut: { id: 'shutWood', level: 0.29, rate: 0.7, brightness: 1100 },
        body: { frequency: 50, level: 0.14 },
        rattle: { id: 'rattleWood', level: 0.48, rate: 0.75, brightness: 1500 },
    },
    blast: {
        latch: { id: 'bolts', level: 0.31, rate: 0.85 },
        hinge: { id: 'steelGroan', level: 0.25, rate: 0.85, odds: 0.8 },
        track: { id: 'motor', level: 0.25 },
        air: 0.01,
        shut: { id: 'shutBlast', level: 0.56 },
        body: { frequency: 42, level: 0.3 },
        rattle: { id: 'shutSteel', level: 0.44, rate: 0.8 },
    },
    boarded: {
        latch: { id: 'knob', level: 0.14, rate: 0.9 },
        hinge: { id: 'softCreak', level: 0.2, rate: 0.85, odds: 0.85 },
        track: { ...rollers, level: 0.3, rate: 0.9 },
        air: 0.03,
        shut: { id: 'shutWood', level: 0.45, rate: 0.9 },
        body: { frequency: 65, level: 0.18 },
        rattle: { id: 'rattleWood', level: 0.79, rate: 0.9 },
    },
    bronze: {
        latch: { id: 'ironLatch', level: 0.2, rate: 0.85 },
        hinge: { id: 'steelGroan', level: 0.22, rate: 0.85, odds: 0.75 },
        track: { id: 'rollTrack', level: 0.3, rate: 0.85 },
        air: 0.03,
        shut: { id: 'shutHeavy', level: 0.74, rate: 0.9 },
        body: { frequency: 50, level: 0.26 },
        rattle: { id: 'shutSteel', level: 0.49, rate: 0.75, brightness: 2500 },
    },
    plank: {
        latch: { id: 'hasp', level: 0.21 },
        hinge: { id: 'oldCreak', level: 0.22, odds: 0.9 },
        track: { ...rollers, level: 0.38, rate: 0.85 },
        air: 0.02,
        shut: { id: 'shutHeavy', level: 0.52, rate: 1.15 },
        body: { frequency: 85, level: 0.13 },
        rattle: { id: 'rattleWood', level: 0.86, rate: 0.95 },
    },
    paling: {
        latch: { id: 'gateLatch', level: 0.12, rate: 1.1 },
        hinge: { id: 'oldCreak', level: 0.15, rate: 1.15, odds: 0.75 },
        track: rollers,
        air: 0,
        shut: { id: 'shutPaling', level: 0.62 },
        body: { frequency: 110, level: 0.05 },
        rattle: { id: 'rattleGate', level: 0.29, rate: 1.1 },
    },
    security: {
        ...metal,
        latch: { id: 'bolts', level: 0.24, rate: 1.15 },
        hinge: undefined,
        shut: { id: 'shutSteel', level: 0.82, rate: 0.9 },
        rattle: { id: 'shutSteel', level: 0.5, rate: 1.1 },
    },
    oak: {
        latch: { id: 'ironLatch', level: 0.23 },
        hinge: { id: 'oldCreak', level: 0.3, rate: 0.85, odds: 0.95 },
        track: { ...rollers, level: 0.37, rate: 0.8 },
        air: 0.03,
        shut: { id: 'shutHeavy', level: 0.72 },
        body: { frequency: 48, level: 0.28 },
        rattle: { id: 'rattleWood', level: 1, rate: 0.75 },
    },
    padded: {
        latch: { id: 'lever', level: 0.1, rate: 0.9, brightness: 2500 },
        track: { ...rollers, level: 0.19, brightness: 1500 },
        air: 0.04,
        shut: { id: 'shutSprung', level: 0.32, rate: 0.85, brightness: 1400 },
        body: { frequency: 55, level: 0.16 },
        rattle: { id: 'rattleWood', level: 0.58, rate: 0.85, brightness: 1400 },
    },
    porthole: {
        latch: { id: 'lever', level: 0.07, rate: 1.1, brightness: 4000 },
        track: rollers,
        air: 0.04,
        shut: { id: 'shutSprung', level: 0.24 },
        body: { frequency: 95, level: 0.09 },
        rattle: { id: 'rattleWood', level: 0.61, rate: 1.05 },
    },
    stall: {
        latch: { id: 'hasp', level: 0.18, rate: 1.2 },
        track: rollers,
        air: 0.015,
        shut: { id: 'shutLight', level: 0.34, rate: 1.15 },
        body: { frequency: 130, level: 0.04 },
        rattle: { id: 'rattleWood', level: 0.62, rate: 1.25 },
    },
    shutter: { ...metal, rattle: { id: 'rattleShutter', level: 0.35 } },
    lift: { ...metal, rattle: { id: 'shutSteel', level: 0.48, rate: 0.95, brightness: 3000 } },
} as const satisfies Record<DoorManner, DoorVoice>;

/** Stone let down into its slot, whatever the leaf is made of, and what a sliding leaf meets at either end. */
const sinking: Part = { id: 'grind', level: 0.47 };
const trackEnd: Part = { id: 'slideStop', level: 0.3 };

/** Seconds after a leaf meets its frame at which its bolts are thrown again. */
const boltsThrownAfter = 0.45;

/** Seconds after someone begins to try a door at which its leaf knocks against its lock, and how hard. */
const tugs = [
    [0.12, 0.8],
    [0.48, 1],
    [0.8, 0.7],
] as const;

/** How far a recording of a leaf moving may be slowed or hurried to last as long as its door does. */
const stretch = [0.85, 1.2] as const;

/** Seconds over which a leaf that stops falls silent. */
const fallsSilent = 0.06;

const brightest = 20000;

/** How near a door has what it sounds like loaded, in metres: a few strides before a hand is on it. */
const readyWithin = 10;

/** Air moving with a leaf that swings for `seconds`. */
const airMoved = (context: AudioContext, output: Output, noise: NoiseBank, level: number, seconds: number) => {
    const now = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = noise.brown;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(level * 6, now + seconds * 0.4);
    envelope.gain.linearRampToValueAtTime(0, now + seconds);
    source.connect(filter).connect(envelope);
    output(envelope, 0.6);
    source.start(now, Math.random() * (noise.brown.duration - seconds - 0.1), seconds + 0.05);
};

/**
 * Doors as they are heard: a hand on the latch, the leaf on its hinges or in its track for as long as it moves, and
 * what it meets at the end. A door keeps its own hinges and its own pitch, so it is known again by its sound.
 */
export class DoorSounds {
    private readonly takes: RecordedTakes<DoorRecording>;
    /** What is heard of each leaf now moving, by its door's key. */
    private readonly moving = new Map<string, GainNode>();

    /** @param from Where a sound heard from a bearing goes. */
    constructor(
        private readonly context: AudioContext,
        private readonly noise: NoiseBank,
        private readonly from: (bearing: number) => Output,
    ) {
        this.takes = new RecordedTakes(context, 'doors', doorRecordings);
    }

    /** Has whatever the doors near `position` may sound like loaded. */
    ready(doors: readonly Door[], [x, z]: Vec2): void {
        for (const door of doors) {
            if (Math.hypot(door.center[0] - x, door.center[1] - z) > readyWithin) continue;

            const voice: DoorVoice = voices[mannerOf(door)];
            const meets = door.motion === 'swing' ? voice.shut : trackEnd;
            for (const part of [voice.latch, this.runningOf(door, voice), meets, voice.rattle])
                if (part) this.takes.ready(part.id);
        }
    }

    /** What `door` does, heard `at` where it stands. */
    hear(door: Door, deed: DoorDeed, at: Heard): void {
        const voice: DoorVoice = voices[mannerOf(door)];
        switch (deed.kind) {
            case 'unlatch':
                this.play(door, voice.latch, at, { reverb: 1.2 });
                break;
            case 'opening':
            case 'closing':
                this.move(door, voice, deed, at);
                break;
            case 'held':
                this.still(door);
                break;
            case 'opened':
                this.still(door);
                if (door.motion === 'swing') this.thud(door, voice, at, 0.25);
                else this.play(door, { ...trackEnd, level: trackEnd.level * 0.6 }, at, { reverb: 1.4 });
                break;
            case 'shut':
                this.still(door);
                this.shut(door, voice, at);
                break;
            case 'rattle':
                this.play(door, voice.latch, at, { reverb: 1.2 });
                for (const [delay, share] of tugs) this.play(door, voice.rattle, at, { reverb: 1.6, share, delay });
                break;
        }
    }

    private move(door: Door, voice: DoorVoice, { kind, seconds }: DoorDeed & { seconds: number }, at: Heard): void {
        this.still(door);
        const { context, noise } = this;
        if (door.motion === 'swing' && voice.air)
            airMoved(context, this.from(at.bearing), noise, voice.air * at.level, seconds);
        const part = this.runningOf(door, voice);
        const take = part && this.takes.takeOf(part.id, `${door.key} ${kind}`);
        if (!take) return;

        const own = this.pitchOf(door) * (part.rate ?? 1);
        const rate = Math.min(stretch[1], Math.max(stretch[0], take.duration / seconds)) * own;
        const gain = this.takes.play(take, this.from(at.bearing), {
            rate,
            level: part.level * at.level,
            brightness: part.brightness ?? brightest,
            pan: at.pan,
            reverb: 1.4,
        });
        this.moving.set(door.key, gain);
    }

    /** What is heard of a leaf as it moves: its track or its slot, or its hinges, if its own complain. */
    private runningOf(door: Door, { hinge, track }: DoorVoice): Part | undefined {
        if (door.motion === 'slide') return track;
        if (door.motion === 'sink') return sinking;
        return hinge && hashUnit(door.key, 'hinges') < hinge.odds ? hinge : undefined;
    }

    /** Lets what was heard of a moving leaf fall silent, as it does the moment it stops. */
    private still(door: Door): void {
        this.moving.get(door.key)?.gain.setTargetAtTime(0, this.context.currentTime, fallsSilent);
        this.moving.delete(door.key);
    }

    private shut(door: Door, voice: DoorVoice, at: Heard): void {
        const isBolted = voice.latch.id === 'bolts';
        if (door.motion === 'swing' || isBolted) this.play(door, voice.shut, at, { reverb: 2 });
        else this.play(door, trackEnd, at, { reverb: 1.6 });
        this.thud(door, voice, at, door.motion === 'swing' ? 1 : 0.6);
        if (isBolted) this.play(door, voice.latch, at, { reverb: 1.4, share: 0.8, delay: boltsThrownAfter });
    }

    /** The weight of a leaf coming to rest, felt more than heard. */
    private thud(door: Door, { body }: DoorVoice, at: Heard, share: number): void {
        thump(this.context, this.from(at.bearing), {
            frequency: body.frequency * this.pitchOf(door),
            seconds: 0.3,
            level: body.level * share * at.level,
            reverb: 2,
        });
    }

    private play(
        door: Door,
        { id, level, rate = 1, brightness = brightest }: Part,
        at: Heard,
        { reverb, share = 1, delay }: Pick<TakePlayback, 'reverb' | 'delay'> & { share?: number },
    ): void {
        const take = this.takes.pick(id);
        if (!take) return;

        this.takes.play(take, this.from(at.bearing), {
            rate: rate * this.pitchOf(door) * (0.985 + Math.random() * 0.03),
            level: level * share * at.level,
            brightness,
            pan: at.pan,
            reverb,
            delay,
        });
    }

    /** How much higher or deeper than its kind this one door sounds. */
    private pitchOf({ key }: Door): number {
        return 0.94 + hashUnit(key, 'pitch') * 0.12;
    }
}
