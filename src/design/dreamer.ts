import { lerp } from '../shared/math';
import { typedEntries } from '../shared/objects';
import type { DreamEcho, Dreamer, Tone } from '../types/dreamer';
import type { Effort } from '../types/gait';
import { type Mood, type MoodOdds, type MoodTint, moods } from '../types/moods';
import { insistenceOf } from './knocking';

/**
 * The dream leans towards how it is walked. Each sign of it, a door opened or passed, running, standing
 * still, holding something in view, leans the wings not yet built towards some moods, and through their
 * moods towards the rooms, lamps, oddities, music and unease that suit them. Signs fade as the walk goes
 * on, so the dream follows how the dreamer walks now. It reads what the dreamer did, never a guess at what
 * they feel, so the same world walked the same way is the same dream.
 */
export const dreamerConfig = {
    /**
     * How many seconds of rushing each second counts for. A sprint is over soon, and is always flight. A jog is only a way
     * to get along, but in a place of one of the `dark` moods it is half a flight.
     */
    haste: { sprinting: 2, jogging: 0, joggingInDark: 0.5, dark: ['eerie', 'creepy', 'menacing'] as readonly Mood[] },
    /** Slower than this, or sitting, they linger. */
    lingeringSpeed: 0.3,
    /**
     * What holds the eye: a sight with a tone between `nearest` and `furthest` metres off (and its own
     * radius more), within its radius and `slack` metres of the middle of the view, the eyes no more than
     * `steepest` radians above or below the horizon, held `settleSeconds` before it counts.
     */
    gaze: { nearest: 0.6, furthest: 9, slack: 0.3, steepest: 0.7, settleSeconds: 1.5 },
    /**
     * How a dreamer who flees is answered: each step of fleeing makes a door shutting behind them `doorShut`
     * times likelier again, and from `locksFrom` steps on, the door shut stays shut.
     */
    fleeing: { doorShut: 1.5, locksFrom: 3 },
    /**
     * How the dreamer chooses the way ahead (`dreamtJourney.ts`). Each stretch of the band after the first
     * takes its family when the dreamer comes within `ahead` chunks of it, far enough off that none of the
     * places it may change is built or glimpsed yet (`WorldLayout.layAhead`), or, for a stretch that begins
     * within `from` chunks more of the bedroom, as the rules laid it. The way on is then found again as far
     * as `reach` chunks past where the stretch begins. A family's odds are its fit to the
     * leaning over the others', to the power of the leaning's strength times `sharpness`, and never below
     * `least`. A theme's within the family is reckoned likewise, but kept between `themes[0]` and `themes[1]`
     * times its own odds, so the walk still meets most of every family's places, only more of some. A room's
     * within its zone, by the moods it suits, is kept between `rooms[0]` and `rooms[1]` times its own. By a cove the
     * dreamer chooses `byCove` chunks ahead instead, so that the way out of it along the bed has somewhere to lead.
     */
    choosing: {
        ahead: 22,
        byCove: 46,
        from: 6,
        reach: 24,
        sharpness: 3,
        least: 0.05,
        themes: [0.4, 3],
        rooms: [0.4, 3],
    },
    /**
     * What the dream leaves in the house woken to: the tones held in view at least `least` seconds over the
     * whole walk, at most `tones` of them, and the thing held in view longest lately, once held `kept` seconds.
     */
    echo: { least: 20, tones: 3, kept: 8 },
    /**
     * How strange the dream grows as it is walked (`strangeningOf`). Each sign loosens it (above 0) or keeps it
     * plausible (below), and all of them together, at full strength, make a room's odds of an oddity
     * `odds[1]` times its own, or `odds[0]` times. The tone looked at longest, once held `held.least` seconds,
     * brings its own oddities `held.more` times as often.
     */
    strangening: {
        signs: {
            opened: -0.6,
            passed: 0.8,
            strayed: 0.5,
            kept: -0.2,
            lingering: 0.3,
            rushing: 0,
            nostalgic: -0.5,
            tender: -0.7,
            wondrous: 1,
            sombre: 0,
            dreadful: 0.8,
        },
        odds: [0.6, 1.8],
        held: { least: 15, more: 2.5 },
    },
    /**
     * How far, at most, the dream colours a place not yet built towards the mood it leans to most, whatever
     * the place's own mood: its lamps, weather, music and unease (`tintOf`).
     */
    tint: 0.5,
    /** Seconds held in view below which a thing stared at is forgotten as the walk goes on. */
    forgotten: 0.5,
    /** Seconds over which time spent running, standing still or looking fades to a third. */
    fadeSeconds: 480,
    /** How much a knock answered counts, by how many answers ago: the latest first. */
    knockRecency: [1, 0.6, 0.35, 0.2],
    /** How much a dead end strayed down or walked past counts, likewise. */
    wayRecency: [0.6, 0.45, 0.3, 0.2, 0.1],
    /** Seconds of each that count as much as one knock answered. */
    perSign: { rushing: 90, lingering: 75, looking: 15 },
    /** How much each sleep that carried them on counts, as looking at a wonder does, and how much having slept through every knock does, as knocks walked past do. */
    slept: { carried: 0.8, dreads: 2.5 },
    /** How much the signs, all told, take to lean the dream as far as it goes. */
    full: 4,
    /** The odds, at most, that a wing takes a mood of the dreamer's rather than its own. */
    most: 0.65,
    /** What each sign leans towards, mood by mood. */
    leans: {
        opened: { serene: 1, hopeful: 1, curious: 0.6 },
        passed: { eerie: 1, creepy: 0.8, menacing: 0.5 },
        strayed: { curious: 1, dreamy: 0.5, solitary: 0.3 },
        kept: { lonely: 0.7, solitary: 0.7, melancholy: 0.3 },
        lingering: { serene: 0.8, dreamy: 0.8, solitary: 0.5 },
        rushing: { lonely: 0.8, solitary: 0.5, eerie: 0.5 },
        nostalgic: { melancholy: 1, dreamy: 0.6, serene: 0.3 },
        tender: { hopeful: 1, serene: 0.7 },
        wondrous: { dreamy: 1, curious: 0.8 },
        sombre: { melancholy: 0.9, lonely: 0.8 },
        dreadful: { creepy: 1, eerie: 0.8, menacing: 0.4 },
    } satisfies Record<Sign, MoodOdds>,
} as const;

/**
 * Something the dreamer did that leans the dream: answered a knock, strayed down a dead end or kept past it,
 * ran, stood still, or looked at something.
 */
type Sign = 'opened' | 'passed' | 'strayed' | 'kept' | 'lingering' | 'rushing' | Tone;

/**
 * Where the dream leans: `moods`, how strongly towards each, and `strength`, the odds a wing not yet built
 * takes one of them rather than its own, from 0 to `dreamerConfig.most`.
 */
export type Leaning = { moods: MoodOdds; strength: number };

export const freshDreamer = (): Dreamer => ({
    knocks: [],
    ways: [],
    stared: [],
    looked: {},
    beheld: {},
    rushing: 0,
    lingering: 0,
});

/** `count` answers of `answer`, in a row. */
const answered = <A extends string>(answer: A, count: number) => Array.from({ length: count }, () => answer);

/**
 * Dreamers who have walked the dream one way for a while, to try out how it answers them (`?dreamer=`):
 * one who flees, one who faces what knocks, one who strays down every blind way, and one who lingers, each
 * with a thing they stared at, for it to come back.
 */
export const dreamerPresets = {
    fleeing: (): Dreamer => ({
        ...freshDreamer(),
        knocks: answered('passed' as const, 4).map((answer, index) => ({ door: `fleeing ${index}`, answer })),
        ways: answered('kept' as const, 4).map((answer, index) => ({ entrance: `fleeing ${index}`, answer })),
        looked: { dreadful: 60 },
        stared: [{ motif: { kind: 'thing', id: 'doll' }, seconds: 45 }],
        rushing: 300,
    }),
    facing: (): Dreamer => ({
        ...freshDreamer(),
        knocks: answered('opened' as const, 4).map((answer, index) => ({ door: `facing ${index}`, answer })),
        looked: { tender: 60, nostalgic: 30 },
        stared: [{ motif: { kind: 'furnishing', id: 'rockingHorse' }, seconds: 45 }],
        lingering: 150,
    }),
    wandering: (): Dreamer => ({
        ...freshDreamer(),
        ways: answered('strayed' as const, 5).map((answer, index) => ({ entrance: `wandering ${index}`, answer })),
        looked: { wondrous: 60 },
        stared: [{ motif: { kind: 'animal', species: 'horse' }, seconds: 45 }],
    }),
    lingering: (): Dreamer => ({
        ...freshDreamer(),
        looked: { nostalgic: 60, sombre: 30 },
        stared: [{ motif: { kind: 'painting', subject: 'house' }, seconds: 45 }],
        lingering: 300,
    }),
} satisfies Record<string, () => Dreamer>;

export type DreamerPresetId = keyof typeof dreamerPresets;

/**
 * How hard the dreamer is fleeing, from 0 up to 4: one step for each knocking door walked past in a row
 * since the last opened, and one more while they have been running more than they have stood still.
 */
export const fleeingOf = (dreamer: Dreamer): number =>
    insistenceOf(dreamer) + (dreamer.rushing > Math.max(dreamerConfig.perSign.rushing, dreamer.lingering) ? 1 : 0);

/** Which of two answers most of `answered` were given, where one was given more. */
const mostOf = <A extends string>(answered: { answer: A }[], one: A, other: A): A | undefined => {
    const ones = answered.filter(({ answer }) => answer === one).length;
    const others = answered.length - ones;
    return ones > others ? one : others > ones ? other : undefined;
};

/** What the dream, walked as `dreamer` walked it, leaves in the house woken to. */
export const echoOf = (dreamer: Dreamer): DreamEcho => {
    const { echo, perSign } = dreamerConfig;
    const tones = typedEntries(dreamer.beheld)
        .filter(([, seconds = 0]) => seconds >= echo.least)
        .sort(([, a = 0], [, b = 0]) => b - a)
        .slice(0, echo.tones)
        .map(([tone]) => tone);
    const knocks = mostOf(dreamer.knocks, 'opened', 'passed');
    const ways = mostOf(dreamer.ways, 'strayed', 'kept');
    const [longest] = dreamer.stared;
    const kept = longest && longest.seconds >= echo.kept ? longest.motif : undefined;
    const pace =
        dreamer.rushing > Math.max(perSign.rushing, dreamer.lingering)
            ? 'rushing'
            : dreamer.lingering > Math.max(perSign.lingering, dreamer.rushing)
              ? 'lingering'
              : undefined;
    return {
        tones,
        ...(knocks ? { knocks } : {}),
        ...(ways ? { ways } : {}),
        ...(pace ? { pace } : {}),
        ...(kept ? { kept } : {}),
    };
};

/** How many seconds of rushing a second of going about with such `effort`, in a place of such a `mood`, counts for. */
export const hasteOf = (effort: Effort, mood: Mood): number => {
    const { sprinting, jogging, joggingInDark, dark } = dreamerConfig.haste;
    if (effort === 'sprinting') return sprinting;
    if (effort !== 'jogging') return 0;

    return dark.includes(mood) ? joggingInDark : jogging;
};

/** Lets time spent running, standing still and looking fade by `deltaSeconds` of walking. */
export const fade = (dreamer: Dreamer, deltaSeconds: number): void => {
    const kept = Math.exp(-deltaSeconds / dreamerConfig.fadeSeconds);
    dreamer.rushing *= kept;
    dreamer.lingering *= kept;
    for (const [tone, seconds = 0] of typedEntries(dreamer.looked)) dreamer.looked[tone] = seconds * kept;
    for (const stare of dreamer.stared) stare.seconds *= kept;
    dreamer.stared = dreamer.stared.filter((stare) => stare.seconds >= dreamerConfig.forgotten);
};

/** Each thing the dreamer did, and how much it counts, a knock answered counting 1 at most. */
const signsOf = (dreamer: Dreamer): [Sign, number][] => {
    const { perSign, knockRecency, wayRecency, slept } = dreamerConfig;
    return [
        ['rushing', dreamer.rushing / perSign.rushing],
        ['lingering', dreamer.lingering / perSign.lingering],
        ...(dreamer.slept?.carried
            ? [['wondrous', dreamer.slept.carried * slept.carried] satisfies [Sign, number]]
            : []),
        ...(dreamer.dreads ? [['passed', slept.dreads] satisfies [Sign, number]] : []),
        ...typedEntries(dreamer.looked).map(([tone, seconds = 0]): [Tone, number] => [tone, seconds / perSign.looking]),
        ...dreamer.knocks
            .slice(-knockRecency.length)
            .reverse()
            .map(({ answer }, index): [Sign, number] => [answer, knockRecency[index]]),
        ...dreamer.ways
            .slice(-wayRecency.length)
            .reverse()
            .map(({ answer }, index): [Sign, number] => [answer, wayRecency[index]]),
    ];
};

/** Where the dream leans, from what the dreamer has done. */
export const leaningOf = (dreamer: Dreamer): Leaning => {
    const { leans, full, most } = dreamerConfig;
    const toward: MoodOdds = {};
    let total = 0;
    for (const [sign, amount] of signsOf(dreamer)) {
        total += amount;
        const lean: MoodOdds = leans[sign];
        for (const [mood, weight = 0] of typedEntries(lean)) toward[mood] = (toward[mood] ?? 0) + weight * amount;
    }
    return { moods: toward, strength: Math.min(1, total / full) * most };
};

/**
 * How the dream, walked as `dreamer` walked it, turns the strangeness of a room not yet built: `odds`, how
 * many times its own odds of an oddity it has, and `held`, the tone whose oddities come up more there.
 */
export type Strangening = { odds: number; held?: Tone };

/**
 * How much stranger, or more plausible, the dream grows ahead. Lingering over wondrous or dreadful things
 * and walking past knocking doors loosen it; tender and nostalgic things, and doors opened, hold it together.
 */
export const strangeningOf = (dreamer: Dreamer): Strangening => {
    const { strangening, full } = dreamerConfig;
    const signs = signsOf(dreamer);
    const total = signs.reduce((sum, [, amount]) => sum + amount, 0);
    const loosening =
        total > 0 ? signs.reduce((sum, [sign, amount]) => sum + strangening.signs[sign] * amount, 0) / total : 0;
    const lean = loosening * Math.min(1, total / full);
    const [fewest, most] = strangening.odds;
    // Kept to two places, as the save holds it, so a room reads the same before and after it is saved.
    const odds = Math.round(100 * (lean > 0 ? lerp(1, most, lean) : lerp(1, fewest, -lean))) / 100;
    const [held, seconds = 0] = typedEntries(dreamer.looked).sort(([, a = 0], [, b = 0]) => b - a)[0] ?? [];
    return { odds, ...(held && seconds >= strangening.held.least ? { held } : {}) };
};

/**
 * How much likelier each of `fits` makes its own: by how far it lies above or below their mean, the more as
 * the dream leans the harder (see `dreamerConfig.choosing`), and kept between `bounds`.
 */
export const favour = <K extends string>(
    fits: [K, number][],
    leaning: Leaning,
    [lowest, highest]: readonly [number, number] = [0, Number.POSITIVE_INFINITY],
): Partial<Record<K, number>> => {
    const mean = fits.reduce((sum, [, fit]) => sum + fit, 0) / (fits.length || 1);
    const power = leaning.strength * dreamerConfig.choosing.sharpness;
    const { least } = dreamerConfig.choosing;
    const favoured: Partial<Record<K, number>> = {};
    for (const [key, fit] of fits) {
        const leaned = mean > 0 ? Math.max(least, fit / mean) ** power : 1;
        favoured[key] = Math.min(highest, Math.max(lowest, leaned));
    }
    return favoured;
};

/**
 * How the dream, leaning as `leaning`, colours a place not yet built: towards the mood it leans to most, as
 * far as it leans, up to `dreamerConfig.tint`. Kept to two places, as the save holds it. None where it leans nowhere.
 */
export const tintOf = (leaning: Leaning): MoodTint | undefined => {
    const [mood, weight = 0] = typedEntries(leaning.moods).sort(([, a = 0], [, b = 0]) => b - a)[0] ?? [];
    const share = Math.round((100 * leaning.strength * dreamerConfig.tint) / dreamerConfig.most) / 100;
    return mood && weight > 0 && share > 0 ? { mood, share } : undefined;
};

/** The odds of each mood, `odds`, turned towards `leaning`: only moods both allow stay. */
export const leanedOdds = (odds: MoodOdds, leaning: Leaning): MoodOdds =>
    Object.fromEntries(moods.map((mood) => [mood, (odds[mood] ?? 0) * (leaning.moods[mood] ?? 0)]));
