import type {
    AtmosphereSound,
    BackbeatSound,
    ChordSound,
    KickSound,
    LeadSound,
    LowSound,
    PercussionSound,
} from '../design/technoStyles';
import { typedEntries } from '../shared/objects';
import { hash, SeededRandom } from '../shared/random';
import {
    type Note,
    type Pattern,
    stepsPerBeat,
    type TechnoTrack,
    type TrackPart,
    type TrackParts,
} from './technoTrack';

/**
 * Plays a composed track (`technoTrack.ts`) into loops of samples, one for each of its parts. Every loop is a
 * whole number of sixteenths, all of the same whole number of samples, so loops of different lengths started
 * together never drift apart. What rings on past a loop's end comes round at its start, so none has a seam.
 */

/** The parts of a track as loops, and how many samples a bar of them takes. */
export type RenderedTrack = {
    barSamples: number;
    loops: { part: TrackPart; samples: Float32Array<ArrayBuffer> }[];
};

/** The loop being drawn: its samples, how many a second and a sixteenth take, and where each note falls. */
type Desk = {
    loop: Float32Array<ArrayBuffer>;
    rate: number;
    stepSamples: number;
    swing: number;
    root: number;
    random: SeededRandom;
    /** How dark, long or hard the part's sound is, from 0 to 1. */
    character: number;
};

const turn = 2 * Math.PI;

/** The sample a note starts at, every other sixteenth a little late. */
const startOf = ({ stepSamples, swing }: Desk, step: number): number =>
    Math.round((step + (step % 2 === 1 ? swing : 0)) * stepSamples);

/** Adds `seconds` of `voice` to the loop from sample `start`, coming round at its end. */
const strike = ({ loop, rate }: Desk, start: number, seconds: number, voice: (seconds: number) => number): void => {
    const length = Math.floor(seconds * rate);
    for (let i = 0; i < length; i++) loop[(start + i) % loop.length] += voice(i / rate);
};

const strikeAll = (
    desk: Desk,
    notes: readonly Note[],
    seconds: number,
    voiceOf: (each: Note) => (t: number) => number,
) => {
    for (const each of notes) {
        const voice = voiceOf(each);
        // The last few milliseconds fade, so a voice cut short never clicks.
        strike(
            desk,
            startOf(desk, each.step),
            seconds,
            (t) => voice(t) * each.level * Math.min(1, (seconds - t) / 0.004),
        );
    }
};

const hertzOf = (root: number, pitch: number): number => root * 2 ** (pitch / 12);

/** A resonant filter's state, swept as it goes: `low` and `band` are what it lets through. */
const sweptFilter = (rate: number) => {
    let [first, second, g, damping] = [0, 0, 0, 1];
    const out = { low: 0, band: 0, high: 0 };
    return {
        /** Sets the cutoff in hertz, and the resonance from 0 (none) to 1 (about to whistle). */
        tune: (hertz: number, resonance: number): void => {
            g = Math.tan((Math.PI * Math.min(hertz, rate * 0.45)) / rate);
            damping = 2 - 1.92 * resonance;
        },
        pass: (sample: number): typeof out => {
            out.high = (sample - (damping + g) * first - second) / (1 + g * (g + damping));
            out.band = g * out.high + first;
            first = g * out.high + out.band;
            out.low = g * out.band + second;
            second = g * out.band + out.low;
            return out;
        },
    };
};

/** Rounds off the jump of a saw at `phase`, moving `step` a sample, so it does not whistle. */
const smoothedJump = (phase: number, step: number): number => {
    if (phase < step) return 2 * (phase / step) - (phase / step) ** 2 - 1;
    if (phase > 1 - step) return ((phase - 1) / step) ** 2 + 2 * ((phase - 1) / step) + 1;
    return 0;
};

/** A saw or a square at whatever pitch it is asked for, sample by sample. */
const oscillator = (rate: number, wave: 'saw' | 'square', from = 0) => {
    let phase = from;
    return (hertz: number): number => {
        const step = hertz / rate;
        phase = (phase + step) % 1;
        const saw = 2 * phase - 1 - smoothedJump(phase, step);
        if (wave === 'saw') return saw;
        const later = (phase + 0.5) % 1;
        return saw - (2 * later - 1 - smoothedJump(later, step));
    };
};

/** Noise with its bottom taken off, the brighter the higher `hertz`. */
const brightNoise = ({ rate, random }: Desk, hertz: number): (() => number) => {
    const sieve = sweptFilter(rate);
    sieve.tune(hertz, 0.2);
    return () => sieve.pass(random.next() * 2 - 1).high;
};

/** Noise in a band round `hertz`. */
const bandNoise = ({ rate, random }: Desk, hertz: number, resonance: number): (() => number) => {
    const sieve = sweptFilter(rate);
    sieve.tune(hertz, resonance);
    return () => sieve.pass(random.next() * 2 - 1).band;
};

/** Drives a signal into a wall, `hardness` 1 hardly and 8 till it tears, at the same height either way. */
const driven = (sample: number, hardness: number): number => Math.tanh(sample * hardness) / Math.tanh(hardness);

/**
 * Fills the loop with `sampleAt`, going round it twice and keeping the second: the first settles whatever
 * rings on as the loop's end leaves it.
 */
const twiceRound = (loop: Float32Array, sampleAt: (i: number) => number): void => {
    for (let i = 0; i < loop.length; i++) sampleAt(i);
    for (let i = 0; i < loop.length; i++) loop[i] = sampleAt(i);
};

/** Repeats of the loop `steps` sixteenths apart, each `feedback` as loud as the last and duller. */
const addEcho = ({ loop, stepSamples }: Desk, steps: number, feedback: number, wet: number): void => {
    const delay = steps * stepSamples;
    const { length } = loop;
    const tail = new Float32Array(length);
    let dull = 0;
    // Round and round until what comes back from the end has settled.
    const passes = Math.max(2, Math.ceil((delay * 7) / length) + 1);
    for (let pass = 0; pass < passes; pass++)
        for (let i = 0; i < length; i++) {
            const from = (((i - delay) % length) + length) % length;
            dull += (loop[from] + tail[from] - dull) * 0.35;
            tail[i] = dull * feedback;
        }
    for (let i = 0; i < length; i++) loop[i] += tail[i] * wet;
};

/** Ducks the loop under a kick on every beat, by `depth`, so the low end breathes. */
const duck = ({ loop, stepSamples, rate }: Desk, depth: number, seconds: number): void => {
    const beat = stepSamples * stepsPerBeat;
    for (let i = 0; i < loop.length; i++) loop[i] *= 1 - depth * Math.exp(-(i % beat) / rate / seconds);
};

const kicks: Record<
    KickSound,
    { low: number; sweep: number; fall: number; decay: number; drive: number; click: number }
> = {
    round: { low: 48, sweep: 130, fall: 0.03, decay: 0.16, drive: 1.6, click: 0.25 },
    deep: { low: 43, sweep: 95, fall: 0.04, decay: 0.22, drive: 2.2, click: 0.12 },
    hard: { low: 47, sweep: 260, fall: 0.026, decay: 0.2, drive: 6, click: 0.4 },
    tight: { low: 53, sweep: 170, fall: 0.018, decay: 0.09, drive: 1.3, click: 0.5 },
};

const drawKick = (desk: Desk, sound: KickSound, notes: readonly Note[]): void => {
    const { low, sweep, fall, decay, drive, click } = kicks[sound];
    const longer = 0.85 + desk.character * 0.4;
    const noise = brightNoise(desk, 2500);
    strikeAll(desk, notes, 0.42, () => (t) => {
        const phase = low * t + sweep * fall * (1 - Math.exp(-t / fall));
        const body = Math.sin(turn * phase) * Math.exp(-t / (decay * longer));
        return driven(body, drive) * Math.min(1, t / 0.0008) + noise() * click * Math.exp(-t / 0.004);
    });
};

/** A voice of one or more oscillators through a filter that opens on each note and closes again. */
type Line = {
    wave: 'saw' | 'square';
    /** Copies of the oscillator, spread `detune` semitones apart. */
    voices: number;
    detune: number;
    /** The filter shut, how many octaves a note opens it, how fast it closes, and its resonance. */
    cutoff: number;
    octaves: number;
    closing: number;
    resonance: number;
    /** Seconds the note takes to die once let go. */
    release: number;
    drive: number;
    /** The pitch each note falls from, in semitones, over a tenth of a second. */
    dive?: number;
    /** Lets the cutoff climb and sink this many octaves over the loop. */
    drift?: number;
};

/** The voice of `line`: its pitch, level and filter follow the note it is on, and hand on to the next. */
const lineVoice = ({ rate, stepSamples, random, loop }: Desk, root: number, line: Line, first: Note) => {
    const oscillators = Array.from({ length: line.voices }, (_, index) => ({
        play: oscillator(rate, line.wave, random.next()),
        apart: 2 ** (((index - (line.voices - 1) / 2) * line.detune) / 12),
    }));
    const sieve = sweptFilter(rate);
    let hertz = hertzOf(root, first.pitch);
    let level = 0;
    /** The sample at `i` of the loop, `since` samples into `each`. */
    return (each: Note, since: number, i: number): number => {
        const seconds = since / rate;
        const held = since < each.length * stepSamples || each.slide;
        const target = hertzOf(root, each.pitch + (line.dive ?? 0) * Math.exp(-seconds / 0.04));
        hertz += (target - hertz) * (each.slide || line.dive ? 0.0012 : 0.02);
        level += ((held ? each.level : 0) - level) * (held ? 0.012 : 1 / (line.release * rate));
        if (i % 16 === 0) {
            const drift = (line.drift ?? 0) * Math.sin((turn * i) / loop.length);
            const opened = line.octaves * each.level * Math.exp(-seconds / line.closing) + drift;
            sieve.tune(line.cutoff * 2 ** opened, line.resonance);
        }
        let raw = 0;
        for (const { play, apart } of oscillators) raw += play(hertz * apart);
        return driven(sieve.pass(raw / line.voices).low * level, line.drive);
    };
};

/** Plays `notes` one at a time through one voice, sliding between those that ask for it. */
const playLine = (desk: Desk, notes: readonly Note[], root: number, line: Line): void => {
    if (!notes.length) return;

    const { loop } = desk;
    const starts = notes.map((each) => startOf(desk, each.step));
    const voice = lineVoice(desk, root, line, notes[0]);
    let index = notes.length - 1;
    let since = loop.length - starts[index];
    twiceRound(loop, (i) => {
        const next = (index + 1) % notes.length;
        if (i === starts[next]) {
            index = next;
            since = 0;
        }
        return voice(notes[index], since++, i);
    });
};

const drawLow = (desk: Desk, sound: LowSound, notes: readonly Note[]): void => {
    const { character, root, rate } = desk;
    if (sound === 'rumble') {
        // The kick's own tail, blurred and driven, swelling up to the next one.
        const murk = sweptFilter(rate);
        murk.tune(110 + character * 60, 0.35);
        strikeAll(desk, notes, 0.2, () => (t) => {
            const tone = Math.sin(turn * root * t) + 0.5 * (desk.random.next() * 2 - 1);
            return murk.pass(driven(tone * Math.exp(-t / 0.09), 3)).low * Math.min(1, t / 0.004);
        });
        duck(desk, 0.95, 0.07);
        return;
    }
    if (sound === 'sub') {
        const steps = desk.stepSamples / rate;
        for (const each of notes) {
            const hertz = hertzOf(root, each.pitch);
            strike(desk, startOf(desk, each.step), each.length * steps, (t) => {
                const envelope = Math.min(1, t / 0.006) * Math.min(1, (each.length * steps - t) / 0.03);
                return driven(Math.sin(turn * hertz * t) + 0.25 * Math.sin(turn * hertz * 2 * t), 1.5) * envelope;
            });
        }
        duck(desk, 0.9, 0.09);
        return;
    }
    playLine(desk, notes, root, {
        wave: character > 0.5 ? 'saw' : 'square',
        voices: sound === 'offbeat' ? 2 : 1,
        detune: 0.12,
        cutoff: 110 + character * 160,
        octaves: sound === 'rolling' ? 1.4 : 2.4,
        closing: 0.05 + character * 0.08,
        resonance: 0.3 + character * 0.3,
        release: 0.03,
        drive: 1.5 + character * 2,
    });
    duck(desk, 0.85, 0.06);
};

/** A cymbal's clang: six squares at pitches that share nothing. */
const clang = (t: number, pitch: number): number =>
    [205.3, 304.4, 369.6, 522.7, 540, 800].reduce((sum, hertz) => sum + ((hertz * pitch * t) % 1 < 0.5 ? 1 : -1), 0) /
    6;

const drawHats = (desk: Desk, notes: readonly Note[]): void => {
    const pitch = 7 + desk.character * 6;
    const metallic = 0.25 + desk.character * 0.5;
    const noise = brightNoise(desk, 7000);
    const sieve = sweptFilter(desk.rate);
    sieve.tune(6500, 0.2);
    for (const each of notes) {
        const decay = [0, 0.018, 0.075, 0.16][Math.min(3, Math.round(each.length))];
        strikeAll(desk, [each], decay * 5, () => (t) => {
            const struck = noise() * (1 - metallic) + sieve.pass(clang(t, pitch)).high * metallic;
            return struck * Math.exp(-t / decay);
        });
    }
};

const drawBackbeat = (desk: Desk, sound: BackbeatSound, notes: readonly Note[]): void => {
    const { character } = desk;
    if (sound === 'rim') {
        const pitch = 1500 + character * 900;
        strikeAll(
            desk,
            notes,
            0.06,
            () => (t) => (Math.sin(turn * pitch * t) + 0.6 * Math.sin(turn * pitch * 0.47 * t)) * Math.exp(-t / 0.009),
        );
        addEcho(desk, 3, 0.45, 0.4);
        return;
    }
    const noise = bandNoise(desk, sound === 'clap' ? 1100 + character * 900 : 2200, sound === 'clap' ? 0.55 : 0.2);
    const tail = 0.06 + character * 0.12;
    strikeAll(desk, notes, tail * 5, () => (t) => {
        if (sound === 'snare') {
            const drum = Math.sin(turn * (185 * t + 3 * (1 - Math.exp(-t / 0.02)))) * Math.exp(-t / 0.06);
            return noise() * Math.exp(-t / tail) + drum * 0.7;
        }
        // Several hands, none quite together, then the room.
        const hands = t < 0.03 ? Math.exp(-(t % 0.01) / 0.003) : Math.exp(-(t - 0.03) / tail);
        return noise() * hands;
    });
};

const drawPercussion = (desk: Desk, sound: PercussionSound, notes: readonly Note[]): void => {
    const { character } = desk;
    if (sound === 'shaker') {
        const noise = bandNoise(desk, 5200 + character * 2500, 0.3);
        strikeAll(desk, notes, 0.09, () => (t) => noise() * Math.min(1, t / 0.012) * Math.exp(-t / 0.022));
        return;
    }
    const { base, decay, sweep } = {
        toms: { base: 85 + character * 50, decay: 0.13, sweep: 0.6 },
        congas: { base: 190 + character * 140, decay: 0.07, sweep: 0.15 },
        metal: { base: 320 + character * 500, decay: 0.05 + character * 0.12, sweep: 0 },
        clave: { base: 900 + character * 1300, decay: 0.02, sweep: 0 },
    }[sound];
    strikeAll(desk, notes, decay * 5, (each) => {
        const hertz = hertzOf(base, each.pitch);
        return (t) => {
            const phase = turn * hertz * (t + sweep * 0.03 * (1 - Math.exp(-t / 0.03)));
            const ring = sound === 'metal' ? 2.6 * Math.sin(phase * 1.414) * Math.exp(-t / (decay * 0.7)) : 0;
            return Math.sin(phase + ring) * Math.exp(-t / decay);
        };
    });
    if (sound !== 'toms') addEcho(desk, 3, 0.35 + character * 0.2, 0.35);
};

/** A voice singing one vowel it can never finish: a saw through the throat's own hollows. */
const drawChant = (desk: Desk, notes: readonly Note[]): void => {
    const { character, rate, root, stepSamples } = desk;
    const hollows = character > 0.5 ? [620, 1080, 2500] : [360, 760, 2300];
    for (const each of notes) {
        const seconds = (each.length * stepSamples) / rate;
        const voice = oscillator(rate, 'saw');
        const throat = hollows.map((hertz) => {
            const sieve = sweptFilter(rate);
            sieve.tune(hertz, 0.86);
            return sieve;
        });
        strike(desk, startOf(desk, each.step), seconds, (t) => {
            const raw = voice(hertzOf(root * 2, each.pitch) * (1 + 0.012 * Math.sin(turn * 5.2 * t)));
            const sung = throat.reduce((sum, sieve, index) => sum + sieve.pass(raw).band / (index + 1), 0);
            return sung * each.level * Math.min(1, t / 0.03) * Math.min(1, (seconds - t) / 0.06);
        });
    }
    addEcho(desk, 3, 0.55, 0.5);
};

const leadLines = {
    acid: {
        wave: 'saw',
        voices: 1,
        detune: 0,
        cutoff: 260,
        octaves: 2.6,
        closing: 0.09,
        resonance: 0.9,
        release: 0.012,
        drive: 3,
        drift: 1.1,
    },
    hoover: {
        wave: 'saw',
        voices: 5,
        detune: 0.17,
        cutoff: 1700,
        octaves: 1,
        closing: 0.3,
        resonance: 0.25,
        release: 0.09,
        drive: 2.4,
        dive: -9,
    },
    pluck: {
        wave: 'square',
        voices: 2,
        detune: 0.1,
        cutoff: 420,
        octaves: 3,
        closing: 0.045,
        resonance: 0.45,
        release: 0.05,
        drive: 1.3,
        drift: 0.6,
    },
} as const satisfies Partial<Record<LeadSound, Line>>;

const drawLead = (desk: Desk, sound: LeadSound, notes: readonly Note[]): void => {
    const { character, root } = desk;
    if (sound === 'chant') drawChant(desk, notes);
    else if (sound === 'bleep' || sound === 'bell') {
        const [ratio, depth, decay] = sound === 'bell' ? [3.51, 2.2, 0.38] : [character > 0.5 ? 2 : 1, 1.1, 0.055];
        strikeAll(desk, notes, decay * 5, (each) => {
            const phase = turn * hertzOf(root * 8, each.pitch);
            return (t) =>
                Math.sin(phase * t + depth * Math.sin(phase * ratio * t) * Math.exp(-t / decay)) * Math.exp(-t / decay);
        });
        addEcho(desk, 3, 0.5, 0.55);
    } else {
        const line: Line = leadLines[sound];
        const cutoff = line.cutoff * (0.8 + character * 0.7);
        playLine(desk, notes, root * (sound === 'hoover' ? 4 : sound === 'acid' ? 2 : 4), {
            ...line,
            cutoff,
            wave: sound === 'acid' && character > 0.6 ? 'square' : line.wave,
        });
        if (sound !== 'acid' || character > 0.4) addEcho(desk, 3, 0.4, 0.35);
    }
    duck(desk, 0.35, 0.08);
};

/** The notes of each kind of chord, in semitones over its lowest. */
const chordTones: Record<ChordSound, readonly number[]> = {
    dub: [0, 3, 7, 10],
    detroit: [0, 7, 10, 14, 15],
    rave: [0, 7, 12, 15],
};

/** Chords struck and left to close: each its own voices through a filter of its own. */
const drawChords = (desk: Desk, sound: ChordSound, notes: readonly Note[]): void => {
    const { character, rate, root } = desk;
    const cutoff = { dub: 380 + character * 300, detroit: 900 + character * 700, rave: 2200 + character * 1800 }[sound];
    const decay = { dub: 0.16, detroit: 0.12, rave: 0.1 }[sound];
    for (const each of notes) {
        const voices = chordTones[sound].flatMap((tone) =>
            [-0.06, 0.06].map((apart) => ({
                hertz: hertzOf(root * 4, each.pitch + tone + apart),
                saw: oscillator(rate, 'saw', desk.random.next()),
            })),
        );
        const sieve = sweptFilter(rate);
        let sample = 0;
        strike(desk, startOf(desk, each.step), decay * 5, (t) => {
            if (sample++ % 16 === 0) sieve.tune(cutoff * 2 ** (1.6 * Math.exp(-t / 0.05)), 0.4);
            const raw = voices.reduce((sum, voice) => sum + voice.saw(voice.hertz), 0) / voices.length;
            return sieve.pass(raw).low * each.level * Math.min(1, t / 0.002) * Math.exp(-t / decay);
        });
    }
    if (sound === 'dub') addEcho(desk, 3, 0.72, 0.8);
    else addEcho(desk, 6, 0.4, 0.3);
    duck(desk, 0.5, 0.1);
};

/** Air moving through a great room: noise whose band rises and sinks. */
const drawWash = ({ loop, rate, character, random }: Desk): void => {
    const sieve = sweptFilter(rate);
    twiceRound(loop, (i) => {
        const round = turn * (i / loop.length);
        if (i % 32 === 0) sieve.tune((900 + character * 1500) * 2 ** Math.sin(round * 2), 0.5);
        return sieve.pass(random.next() * 2 - 1).band * (0.6 + 0.4 * Math.sin(round));
    });
};

/** A siren winding up from far off, half an octave and more, and never arriving. */
const drawSiren = (desk: Desk, [wail]: readonly Note[]): void => {
    const { rate, root, character, stepSamples } = desk;
    const low = hertzOf(root * 8, wail.pitch);
    const seconds = (wail.length * stepSamples) / rate;
    let phase = 0;
    strike(desk, startOf(desk, wail.step), seconds, (t) => {
        const climb = 1 + 0.5 * (t / seconds) ** 2;
        phase += (low * climb * (1 + 0.05 * Math.sin(turn * (3 + character * 3) * t))) / rate;
        return Math.sin(turn * phase + Math.sin(turn * phase)) * Math.sin(Math.PI * (t / seconds)) ** 1.5;
    });
    addEcho(desk, 6, 0.5, 0.5);
};

/** Saws held through a dull filter: strings that change chord and swell into one another, or one long drone. */
const drawHeld = (desk: Desk, sound: 'drone' | 'strings', notes: readonly Note[]): void => {
    const { loop, rate, root, character, stepSamples, random } = desk;
    const strings = sound === 'strings';
    const seconds = loop.length / rate;
    const tones = strings ? [12, 12.1, 15, 19, 22, 24.07] : [0, 0.08, 7, 12.05];
    for (const each of notes) {
        const held = strings ? ((each.length * stepSamples) / rate) * 1.15 : seconds;
        for (const tone of tones) {
            // Tuned to a whole number of turns round the loop, so a held note meets itself.
            const hertz = Math.round(hertzOf(root * 2, each.pitch + tone) * seconds) / seconds;
            const saw = oscillator(rate, 'saw', random.next());
            const swells = random.integer(1, 3);
            strike(desk, startOf(desk, each.step), held, (t) => {
                const edge = strings ? Math.min(1, t / (held * 0.13), (held - t) / (held * 0.13)) : 1;
                return saw(hertz) * edge * (0.7 + 0.3 * Math.sin((turn * swells * t) / seconds));
            });
        }
    }
    const sieve = sweptFilter(rate);
    sieve.tune(strings ? 1000 + character * 900 : 220 + character * 300, 0.3);
    const raw = loop.slice();
    twiceRound(loop, (i) => sieve.pass(raw[i]).low);
};

/** What hangs under everything, coming round without a seam however long it is held. */
const drawAtmosphere = (desk: Desk, sound: AtmosphereSound, notes: readonly Note[]): void => {
    if (sound === 'wash') drawWash(desk);
    else if (sound === 'siren') drawSiren(desk, notes);
    else drawHeld(desk, sound, notes);
    duck(desk, 0.45, 0.12);
};

/** How loud each part sits in the mix, at its loudest, against the kick. */
const mixLevels: Record<TrackPart, number> = {
    kick: 1,
    low: 0.5,
    hat: 0.13,
    backbeat: 0.24,
    percussion: 0.2,
    lead: 0.26,
    chord: 0.3,
    atmosphere: 0.1,
};

const draw = (desk: Desk, part: TrackPart, parts: TrackParts): void => {
    const notes = [...(parts[part]?.pattern.notes ?? [])].sort((a, b) => a.step - b.step);
    if (part === 'kick') drawKick(desk, parts.kick.sound, notes);
    else if (part === 'low') drawLow(desk, parts.low.sound, notes);
    else if (part === 'hat') drawHats(desk, notes);
    else if (part === 'atmosphere') drawAtmosphere(desk, parts.atmosphere.sound, notes);
    else if (part === 'backbeat' && parts.backbeat) drawBackbeat(desk, parts.backbeat.sound, notes);
    else if (part === 'percussion' && parts.percussion) drawPercussion(desk, parts.percussion.sound, notes);
    else if (part === 'lead' && parts.lead) drawLead(desk, parts.lead.sound, notes);
    else if (part === 'chord' && parts.chord) drawChords(desk, parts.chord.sound, notes);
};

/** How loud a loop is at its loudest, over a twentieth of a second, which is about as long as an ear takes. */
const loudnessOf = (samples: Float32Array, rate: number): number => {
    const span = Math.round(rate / 20);
    let loudest = 0;
    for (let from = 0; from + span <= samples.length; from += span) {
        let power = 0;
        for (let i = from; i < from + span; i++) power += samples[i] * samples[i];
        loudest = Math.max(loudest, power / span);
    }
    return Math.sqrt(loudest);
};

/** How loud a whole track is brought to, on average, and the most any moment of it may reach. */
const master = { average: 0.2, most: 0.92 };

/** Scales every loop alike, so tracks come out equally loud and none ever clips with all its parts in. */
const balance = (loops: RenderedTrack['loops']): void => {
    const longest = Math.max(...loops.map(({ samples }) => samples.length));
    let [power, most] = [0, 0];
    // Loops of odd lengths meet differently each time round: a few rounds find the loudest they come to.
    const count = longest * 3;
    for (let i = 0; i < count; i++) {
        let sum = 0;
        for (const { samples } of loops) sum += samples[i % samples.length];
        power += sum * sum;
        most = Math.max(most, Math.abs(sum));
    }
    const scale = Math.min(master.average / Math.sqrt(power / count), master.most / most);
    for (const { samples } of loops) for (let i = 0; i < samples.length; i++) samples[i] *= scale;
};

/** Plays each part of `track` into a loop, `rate` samples a second. */
export const renderTrack = (track: TechnoTrack, rate: number): RenderedTrack => {
    const { seed, swing, root, parts } = track;
    const stepSamples = Math.round((rate * 60) / track.beatsPerMinute / stepsPerBeat);
    const loops = typedEntries<TrackPart, { pattern: Pattern; character: number }>(parts).flatMap(([part, played]) => {
        if (!played) return [];

        const { pattern, character } = played;
        const samples = new Float32Array(stepSamples * pattern.steps);
        const random = new SeededRandom(hash(seed, part));
        draw({ loop: samples, rate, stepSamples, swing, root, random, character }, part, parts);
        const scale = mixLevels[part] / (loudnessOf(samples, rate) || 1);
        for (let i = 0; i < samples.length; i++) samples[i] *= scale;
        return [{ part, samples }];
    });
    balance(loops);
    return { barSamples: stepSamples * stepsPerBeat * 4, loops };
};
