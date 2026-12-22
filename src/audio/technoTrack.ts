import {
    type AtmosphereSound,
    type BackbeatSound,
    type ChordSound,
    type HatPattern,
    type KickSound,
    type LeadSound,
    type LowSound,
    type PercussionSound,
    type TechnoStyle,
    type TechnoStyleId,
    technoScales,
    technoStyles,
} from '../design/technoStyles';
import { typedKeys } from '../shared/objects';
import { hash, SeededRandom } from '../shared/random';

/**
 * Composes a techno track from a seed: its style, tempo and key, a pattern and a sound for each of its parts,
 * and the order in which the parts come and go. `technoSynth.ts` turns it into sound.
 */

/** Sixteenths in a beat and in a bar. */
export const stepsPerBeat = 4;
const stepsPerBar = 16;

/** A note of a pattern: when it starts and how long it lasts in sixteenths, its semitones over the root, its strength. */
export type Note = { step: number; length: number; pitch: number; level: number; slide?: boolean };

/** Notes over a loop of `steps` sixteenths. */
export type Pattern = { steps: number; notes: Note[] };

/** A part's loop of notes and the sound that plays it; `character` (0 to 1) is how dark, long or hard it is. */
type Part<Sound extends string> = { sound: Sound; pattern: Pattern; character: number };

export type TrackParts = {
    kick: Part<KickSound>;
    low: Part<LowSound>;
    hat: Part<HatPattern>;
    atmosphere: Part<AtmosphereSound>;
    backbeat?: Part<BackbeatSound>;
    percussion?: Part<PercussionSound>;
    lead?: Part<LeadSound>;
    chord?: Part<ChordSound>;
};

export type TrackPart = keyof TrackParts;

/** A stretch of the track: how loud each part heard in it plays, and how far its filters open, from and to. */
export type Section = { bars: number; levels: Partial<Record<TrackPart, number>>; open: readonly [number, number] };

export type TechnoTrack = {
    seed: number;
    style: TechnoStyleId;
    beatsPerMinute: number;
    /** How late every other sixteenth falls, as a share of a sixteenth. */
    swing: number;
    /** The root's frequency in its lowest octave, in hertz. */
    root: number;
    parts: TrackParts;
    sections: Section[];
};

/** Semitones over the root of the `degree`th note of `scale`, running on into the octaves above and below. */
const degreeOf = (scale: readonly number[], degree: number): number =>
    scale[((degree % scale.length) + scale.length) % scale.length] + 12 * Math.floor(degree / scale.length);

const note = (step: number, level = 1, pitch = 0, length = 1): Note => ({ step, level, pitch, length });

/** The steps of `length` that `hits` hits fall on when spread as evenly as they will go, turned by `turn`. */
const euclidean = (hits: number, length: number, turn = 0): number[] =>
    Array.from({ length }, (_, step) => step).filter((step) => (((step + turn) * hits) % length) + hits > length - 1);

const kickPattern = (random: SeededRandom, beat: TechnoStyle['beat']): Pattern => {
    const steps = stepsPerBar * 4;
    if (beat === 'broken') {
        const bar = random.pick([
            [0, 6, 10],
            [0, 3, 10],
            [0, 7, 10, 13],
            [0, 5, 8, 11],
        ]);
        const answer = random.pick([[0, 6], [0, 10, 14], bar]);
        return {
            steps,
            notes: [bar, answer, bar, answer].flatMap((hits, index) => hits.map((hit) => note(index * 16 + hit))),
        };
    }
    const notes = Array.from({ length: steps / 4 }, (_, index) => note(index * 4));
    const fill = random.pick(['none', 'none', 'pickup', 'gap'] as const);
    if (fill === 'pickup') notes.push(note(steps - 2, 0.7));
    if (fill === 'gap') notes.pop();
    return { steps, notes };
};

/** What the bottom end plays: on the offbeats, rolling between the kicks, or a figure of its own. */
const lowPattern = (random: SeededRandom, sound: LowSound, scale: readonly number[]): Pattern => {
    const steps = stepsPerBar * 2;
    const all = Array.from({ length: steps }, (_, step) => step);
    const turnTo = random.chance(0.5) ? degreeOf(scale, random.pick([1, 2, -1, 4])) : 0;
    const pitchAt = (step: number) => (step >= steps - 6 ? turnTo : 0);
    if (sound === 'rumble')
        return {
            steps,
            notes: all.filter((step) => step % 4 !== 0).map((step) => note(step, 0.5 + (step % 4) * 0.17)),
        };
    if (sound === 'offbeat')
        return { steps, notes: all.filter((step) => step % 4 === 2).map((step) => note(step, 1, pitchAt(step), 1.6)) };
    if (sound === 'rolling')
        return {
            steps,
            notes: all
                .filter((step) => step % 4)
                .map((step) => note(step, step % 4 === 2 ? 1 : 0.75, pitchAt(step), 0.8)),
        };
    if (sound === 'sub') {
        const hits = random.pick([
            [2, 10],
            [3, 6, 11],
            [6, 14],
            [2, 7, 10],
        ]);
        return {
            steps,
            notes: [0, 16].flatMap((bar) => hits.map((hit) => note(bar + hit, 1, pitchAt(bar + hit), 2.4))),
        };
    }
    const hits = euclidean(random.pick([5, 6, 7]), stepsPerBar, random.integer(0, 5));
    const figure = hits.map((step) =>
        note(step, random.range(0.7, 1), random.chance(0.6) ? 0 : degreeOf(scale, random.pick([-2, -1, 1, 2, 7])), 1.3),
    );
    const answer = figure.map((each) => (each.step > 9 ? { ...each, pitch: turnTo } : each));
    return { steps, notes: [...figure, ...answer.map((each) => ({ ...each, step: each.step + 16 }))] };
};

/** Hats: `length` tells an open one (2) from a closed one (1). */
const hatPattern = (random: SeededRandom, sound: HatPattern): Pattern => {
    const steps = stepsPerBar * 2;
    const all = Array.from({ length: steps }, (_, step) => step);
    const open = all.filter((step) => step % 4 === 2).map((step) => note(step, 1, 0, 2));
    if (sound === 'offbeat') return { steps, notes: open };
    if (sound === 'ride')
        return {
            steps,
            notes: all.filter((step) => step % 2 === 0).map((step) => note(step, step % 4 ? 1 : 0.6, 0, 3)),
        };
    if (sound === 'sparse') {
        const hits = euclidean(random.pick([3, 5, 7]), stepsPerBar, random.integer(1, 7));
        return { steps, notes: [0, 16].flatMap((bar) => hits.map((hit) => note(bar + hit, random.range(0.5, 1)))) };
    }
    const closed = all
        .filter((step) => step % 4 !== 2 && (sound === 'sixteenths' || random.chance(0.6)))
        .map((step) => note(step, step % 2 ? random.range(0.35, 0.6) : 0.7));
    return { steps, notes: [...closed, ...open] };
};

const backbeatPattern = (random: SeededRandom, sound: BackbeatSound): Pattern => {
    const steps = stepsPerBar * 2;
    if (sound === 'rim') {
        const hits = random.pick([
            [3, 6, 12],
            [4, 11],
            [6, 9, 14],
            [3, 10],
        ]);
        return { steps, notes: [0, 16].flatMap((bar) => hits.map((hit) => note(bar + hit, random.range(0.6, 1)))) };
    }
    const notes = [4, 12, 20, 28].map((step) => note(step));
    const ghosts = random.pick([[], [], [31], [23, 30], [15, 31]]);
    return { steps, notes: [...notes, ...ghosts.map((step) => note(step, 0.45))] };
};

/** Drums that turn against the beat, on a loop that need not be a bar long. */
const percussionPattern = (random: SeededRandom, sound: PercussionSound, square: boolean): Pattern => {
    if (sound === 'shaker')
        return {
            steps: 16,
            notes: Array.from({ length: 16 }, (_, step) => note(step, step % 4 === 2 ? 1 : random.range(0.3, 0.7))),
        };
    const steps = square ? 16 : random.pick([12, 16, 16, 20, 24]);
    const hits = euclidean(random.integer(3, Math.floor(steps / 2.4)), steps, random.integer(0, 7));
    const tones = random.shuffle([0, 0, 3, 5, 7, -5]);
    return { steps, notes: hits.map((step, index) => note(step, random.range(0.55, 1), tones[index % 4])) };
};

/** A figure that repeats: short and turning over itself, or a longer one that slides about. */
const leadPattern = (random: SeededRandom, sound: LeadSound, scale: readonly number[], square: boolean): Pattern => {
    const steps = square ? random.pick([16, 32]) : random.pick([12, 16, 16, 20, 28, 32]);
    if (sound === 'hoover' || sound === 'chant') {
        const hits = euclidean(random.integer(2, 4), steps, random.integer(0, 6));
        return {
            steps,
            notes: hits.map((step) =>
                note(step, 1, degreeOf(scale, random.pick([0, 0, 1, 2, 4])), random.range(1.5, 3.5)),
            ),
        };
    }
    const density = { acid: 0.75, bleep: 0.45, pluck: 0.5, bell: 0.25 }[sound];
    // A handful of notes to choose among, so the figure has a shape rather than wandering over the scale.
    const tones = Array.from({ length: random.integer(2, 5) }, () => degreeOf(scale, random.integer(0, 7)));
    const notes = Array.from({ length: steps }, (_, step) => step)
        .filter(() => random.chance(density))
        .map(
            (step): Note => ({
                step,
                level: random.chance(0.3) ? 1 : 0.65,
                pitch: (random.chance(0.35) ? 0 : random.pick(tones)) + (random.chance(0.15) ? 12 : 0),
                length: sound === 'bell' ? 4 : random.pick([0.6, 0.6, 1]),
                slide: sound === 'acid' && random.chance(0.28),
            }),
        );
    return { steps, notes: notes.length ? notes : [note(3)] };
};

/** Where the chords fall; `pitch` moves the whole chord. */
const chordPattern = (random: SeededRandom, sound: ChordSound, scale: readonly number[]): Pattern => {
    const steps = stepsPerBar * 4;
    const hits = {
        dub: [[3, 10], [6], [3], [2, 11]],
        detroit: [
            [0, 3, 10],
            [0, 6, 11],
            [2, 5, 8, 14],
        ],
        rave: [
            [0, 3, 6, 11],
            [2, 6, 10, 14],
            [0, 3, 6, 9, 12],
        ],
    }[sound];
    const bar = random.pick(hits);
    const moves = random.pick([
        [0, 0, 0, 0],
        [0, 0, 5, 5],
        [0, 5, 0, 3],
        [0, 0, 0, 1],
    ]);
    return {
        steps,
        notes: moves.flatMap((move, index) =>
            bar.map((hit) =>
                note(index * 16 + hit, random.range(0.8, 1), degreeOf(scale, move), sound === 'dub' ? 1.6 : 1.1),
            ),
        ),
    };
};

/** Long notes under everything: one held right round the loop, or chords that move every other bar. */
const atmospherePattern = (random: SeededRandom, sound: AtmosphereSound, scale: readonly number[]): Pattern => {
    const steps = stepsPerBar * 4;
    if (sound === 'wash' || sound === 'drone') return { steps, notes: [note(0, 1, 0, steps)] };
    if (sound === 'siren') return { steps, notes: [note(random.pick([0, 32]), 1, degreeOf(scale, 4), 28)] };
    const second = degreeOf(scale, random.pick([3, 4, 5, 1]));
    return { steps, notes: [note(0, 1, 0, 32), note(32, 1, second, 32)] };
};

/** What each kind of stretch lets be heard. */
const stretches = {
    groove: { levels: { kick: 1, low: 1, hat: 0.6 }, open: [0.2, 0.3] },
    drive: { levels: { kick: 1, low: 1, hat: 1, backbeat: 0.8, percussion: 1, atmosphere: 0.4 }, open: [0.3, 0.45] },
    tease: { levels: { kick: 1, low: 0.9, hat: 0.8, percussion: 0.8, lead: 0.6, chord: 0.5 }, open: [0.1, 0.6] },
    peak: {
        levels: { kick: 1, low: 1, hat: 1, backbeat: 1, percussion: 0.9, lead: 1, chord: 0.9, atmosphere: 0.6 },
        open: [0.6, 1],
    },
    strip: { levels: { kick: 1, percussion: 1, atmosphere: 0.7, lead: 0.4 }, open: [0.5, 0.2] },
    fall: { levels: { low: 0.4, lead: 0.7, chord: 1, atmosphere: 1, hat: 0.3 }, open: [0.05, 0.9] },
} as const satisfies Record<string, Omit<Section, 'bars'>>;

type Stretch = keyof typeof stretches;

/** How long a track is composed for, in seconds: past the longest spell of the beat and the rest before it. */
const trackSeconds = 420;

/** The track from its first kick: it finds its groove, builds, falls away to nothing much, and comes back. */
const arrange = (random: SeededRandom, beatsPerMinute: number): Section[] => {
    const order: Stretch[] = ['groove', 'drive'];
    const barSeconds = (60 / beatsPerMinute) * 4;
    const barsOf = (stretch: Stretch) => (stretch === 'peak' ? 16 : stretch === 'fall' ? random.pick([4, 8]) : 8);
    const sections: Section[] = [];
    let seconds = 0;
    while (seconds < trackSeconds) {
        const stretch =
            order.shift() ??
            (() => {
                order.push(
                    ...random.pick<Stretch[]>([
                        ['peak', 'fall', 'peak', 'strip'],
                        ['strip', 'tease', 'fall', 'peak'],
                        ['peak', 'drive', 'fall', 'peak'],
                        ['drive', 'peak', 'strip', 'fall', 'peak'],
                    ]),
                );
                return 'tease' as const;
            })();
        const bars = barsOf(stretch);
        sections.push({ bars, ...stretches[stretch] });
        seconds += bars * barSeconds;
    }
    return sections;
};

/**
 * The style of the `index`th track of a session of `seed`: every style comes up once before any comes back,
 * and none plays twice running.
 */
export const technoStyleOf = (seed: number, index: number): TechnoStyleId => {
    const all = typedKeys(technoStyles);
    const round = (which: number) => new SeededRandom(hash(seed, 'styles', which)).shuffle([...all]);
    const which = Math.floor(index / all.length);
    const order = round(which);
    if (which > 0 && round(which - 1).at(-1) === order[0]) order.push(order.shift() as TechnoStyleId);
    return order[index % all.length];
};

/** The track of `seed` in `style`: the same seed, the same track. */
export const composeTrack = (seed: number, style: TechnoStyleId): TechnoTrack => {
    const random = new SeededRandom(seed);
    const odds: TechnoStyle = technoStyles[style];
    const scale = technoScales[random.weighted(odds.scales)];
    const beatsPerMinute = random.range(...odds.tempo);
    const square = odds.beat === 'broken';
    const part = <Sound extends string>(sound: Sound, pattern: Pattern): Part<Sound> => ({
        sound,
        pattern,
        character: random.next(),
    });
    const optional = <Sound extends string>(
        sounds: Partial<Record<Sound | 'none', number>>,
        patternOf: (sound: Sound) => Pattern,
    ): Part<Sound> | undefined => {
        const sound = random.weighted<Sound | 'none'>(sounds);
        return sound === 'none' ? undefined : part(sound as Sound, patternOf(sound as Sound));
    };
    const low = random.weighted(odds.low);
    const hat = random.weighted(odds.hat);
    const atmosphere = random.weighted(odds.atmosphere);
    return {
        seed,
        style,
        beatsPerMinute,
        swing: random.range(...odds.swing),
        root: 41.2 * 2 ** (random.integer(0, 7) / 12),
        parts: {
            kick: part(random.weighted(odds.kick), kickPattern(random, odds.beat)),
            low: part(low, lowPattern(random, low, scale)),
            hat: part(hat, hatPattern(random, hat)),
            atmosphere: part(atmosphere, atmospherePattern(random, atmosphere, scale)),
            backbeat: optional<BackbeatSound>(odds.backbeat, (sound) => backbeatPattern(random, sound)),
            percussion: optional<PercussionSound>(odds.percussion, (sound) => percussionPattern(random, sound, square)),
            lead: optional<LeadSound>(odds.lead, (sound) => leadPattern(random, sound, scale, square)),
            chord: optional<ChordSound>(odds.chord, (sound) => chordPattern(random, sound, scale)),
        },
        sections: arrange(random, beatsPerMinute),
    };
};
