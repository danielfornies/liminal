import type { DreamerPose } from '../construction/props/dreamer/poses';
import { clamp } from '../shared/math';
import type { StatueAnswer, StatueMemory } from '../types/statue';

/**
 * The statue of the dreamer: someone in worn stone and a coat a size too big, found standing where nobody stood.
 * It comes, goes and changes only while nobody could see it, and makes no sound. Behind the dreamer it is what
 * they turn from, nearer the more they run from it; once they have walked up to it, it stands ahead and points
 * along the way on. Once in a world it stands ahead of someone the dark comes after, its palm raised, and stopping
 * sends the dark off. Played out by `world/DreamerStatue.ts`.
 */
export const statueConfig = {
    /** Seconds of a world's play before it first comes, and the least of any visit. */
    settleSeconds: 300,
    arrivingSeconds: 45,
    /** Seconds until it comes again: after it was seen, and after it stood unseen. */
    rest: { seen: [200, 420], unseen: [40, 100] } as Record<'seen' | 'unseen', [number, number]>,
    /** How many times in a world it is seen behind the dreamer, and ahead of them. */
    times: { behind: 4, ahead: 3 },
    /** How far behind it stands, in metres, for each step nearer it has come. The first takes the far end of the room. */
    distances: [
        [6, 11],
        [5, 8],
        [4, 6],
        [3.2, 4.5],
    ] as [number, number][],
    /** Ahead, how far it stands from the opening it points to, and at least how far from the dreamer. */
    ahead: { fromOpening: [2.6, 7] as [number, number], fromDreamer: 4.5 },
    /**
     * Before the dark that follows (`followingDark.ts`), it holds up its palm where the dreamer comes on it round a
     * corner or through a door, from `seenFrom` metres off: near enough to read, far enough to stop. Walking at
     * `pace` metres a second, or faster if they are, they cover at least `share` of the way they have before the
     * dark can be noticed, and at most `within` metres more. `lit` is the least light a lamp must throw on the side
     * of it they see, in candela over square metres. The search takes `searchMilliseconds` of a frame.
     */
    warning: {
        seenFrom: [4.8, 10] as [number, number],
        pace: 1.55,
        share: 0.9,
        within: 16,
        lit: 0.35,
        searchMilliseconds: 1.5,
    },
    /** Seconds between looks for somewhere to stand, and looks for a seat before it stands instead. */
    searchSeconds: 0.4,
    seatSearches: 12,
    /** Seconds it looks for a way on to point along before it comes from behind after all. */
    waySeconds: 180,
    /**
     * It goes once the dreamer, having seen it, is `beyond` metres off and has had their back to it for `turned`
     * seconds; or, never seen, after `unseen` seconds; or once they are `lost` metres off.
     */
    leaves: { beyond: 7, turned: 3, unseen: 60, lost: 30 },
    /**
     * What answers it. Seen for `seen` seconds, within `sight` metres, it is found. Coming within `approach` is
     * walking up to it; breaking into a run within `flight` seconds of the last sight of it is fleeing; sitting
     * for `rest` seconds is resting by it, and holding it within `middle` radians of the middle of the view for
     * `stare` seconds is staring.
     */
    answers: { seen: 0.25, sight: 13, approach: 2.4, flight: 6, rest: 6, middle: 0.3, stare: 5 },
    /** At least how many times it was found by someone it stays outside from at the end (see {@link isEstranged}). */
    estranged: { found: 2 },
    /** For trying it out: seconds before it first comes, and between its comings. */
    trial: { settle: 5, rest: [6, 9] as [number, number] },
} as const;

/** A way the statue may be found, and within how many metres it reads, for a gesture lost from further off. */
type Posture = { pose: DreamerPose; within?: number };

/** What the statue answers with: as it was first found, by what the dreamer last did, or, fled from again and again, looming. */
const postures: Record<StatueAnswer | 'first' | 'hounded', readonly Posture[]> = {
    first: [{ pose: 'waiting' }],
    fled: [
        { pose: 'stopping' },
        { pose: 'embracing' },
        { pose: 'beckoning', within: 8 },
        { pose: 'offering', within: 6 },
    ],
    hounded: [{ pose: 'looming' }, { pose: 'accusing', within: 5 }],
    stared: [{ pose: 'coveringFace' }, { pose: 'hushing', within: 5 }],
    rested: [{ pose: 'sitting' }, { pose: 'listening' }],
    passed: [
        { pose: 'grieving' },
        { pose: 'crouching' },
        { pose: 'holdingItself', within: 8 },
        { pose: 'bowed', within: 8 },
    ],
    approached: [{ pose: 'embracing' }],
    heeded: [{ pose: 'embracing' }],
};

const nearest = statueConfig.distances.length - 1;

/** The poses that need a seat under them. */
const seated: ReadonlySet<DreamerPose> = new Set(['sitting', 'grieving']);

export const isSeated = (pose: DreamerPose): boolean => seated.has(pose);

/** How it stands ahead of the dreamer. */
export const guiding: DreamerPose = 'pointing';

/** How it stands before someone the dark comes after. */
export const warding: DreamerPose = 'stopping';

export const freshStatue = (): StatueMemory => ({ behind: 0, ahead: 0, nearness: 0 });

/** Whether it may still hold up its palm in this world: once, to someone who has met it, while the dark `mayCome`. */
export const mayWarn = ({ behind, ahead, warned }: StatueMemory, mayCome: boolean): boolean =>
    mayCome && !warned && behind + ahead > 0;

/** Where it comes next: ahead of someone who last walked up to it or stopped when it asked, else behind them, until it has been seen there enough. */
export const comesNext = ({ last, ahead, behind }: StatueMemory): 'ahead' | 'behind' | undefined => {
    if ((last === 'approached' || last === 'heeded') && ahead < statueConfig.times.ahead) return 'ahead';
    return behind < statueConfig.times.behind ? 'behind' : undefined;
};

/** How far behind the dreamer it stands, in metres, from the nearest to the furthest. */
export const distanceBehind = ({ nearness }: StatueMemory): [number, number] =>
    statueConfig.distances[Math.min(nearness, nearest)];

/**
 * How it is found behind the dreamer, by what they last did: never as it stood last where it has another way, and
 * with no gesture too slight for how far off it may stand. `seats` is whether it may look for a seat.
 */
export const poseBehind = (memory: StatueMemory, seats: boolean, random = Math.random): DreamerPose => {
    const { last, nearness, pose: before } = memory;
    const [, furthest] = distanceBehind(memory);
    const answer = last === 'fled' && nearness >= nearest ? 'hounded' : (last ?? 'first');
    const fit = postures[answer].filter(
        (posture) => (posture.within ?? Number.POSITIVE_INFINITY) >= furthest && (seats || !isSeated(posture.pose)),
    );
    const others = fit.filter(({ pose }) => pose !== before);
    const from = others.length ? others : fit;
    // Someone who sat down is answered by its sitting too, wherever there is a seat for it.
    return (answer === 'rested' ? from[0] : from[Math.floor(random() * from.length)]).pose;
};

/** The two ways the dream may end with it, as `?home=` names them, and what it remembers of someone who comes to each. */
export const homecomings = {
    trusted: { behind: 1, ahead: 1, nearness: 0, last: 'approached', answers: { approached: 2 } },
    estranged: { behind: 3, ahead: 0, nearness: 3, last: 'fled', answers: { fled: 3 } },
} as const satisfies Record<string, StatueMemory>;
export type Homecoming = keyof typeof homecomings;

/** The answers that make peace with it. */
const kindAnswers: readonly StatueAnswer[] = ['approached', 'heeded', 'rested'];

const kindnessOf = (answers: NonNullable<StatueMemory['answers']>): number =>
    kindAnswers.reduce((sum, answer) => sum + (answers[answer] ?? 0), 0);

/** How many times it is run from before it is worn as far as it goes. */
const flightsToWear = 3;

/**
 * How worn it is found, from 0 to 1 in thirds: a third more for each time they ran from it, a third less for each
 * kindness. Flights past the last third count only until they do anything else, so that the first kindness shows.
 */
export const wearOf = ({ last, answers = {} }: StatueMemory): number => {
    const { fled = 0 } = answers;
    const flights = last === 'fled' ? fled : Math.min(fled, flightsToWear);
    return clamp(flights - kindnessOf(answers), 0, flightsToWear) / flightsToWear;
};

/**
 * Whether the dreamer ran from it all the way: found it more than once, fled more often than they were kind to it,
 * and were not kind the last time. Then the house woken to has no coat in the hall, and it stands outside.
 */
export const isEstranged = ({ behind, ahead, last, answers = {} }: StatueMemory): boolean =>
    behind + ahead >= statueConfig.estranged.found &&
    (answers.fled ?? 0) > kindnessOf(answers) &&
    !kindAnswers.some((answer) => answer === last);

/** Remembers how the dreamer answered it: nearer next time if they fled, back at the far end if they trusted it. */
export const rememberAnswer = (memory: StatueMemory, answer: StatueAnswer, pose: DreamerPose): void => {
    const steps: Record<StatueAnswer, number> = {
        fled: 1,
        approached: -nearest,
        heeded: -nearest,
        rested: -1,
        stared: 0,
        passed: 0,
    };
    memory.nearness = Math.max(0, Math.min(nearest, memory.nearness + steps[answer]));
    memory.last = answer;
    memory.answers = { ...memory.answers, [answer]: (memory.answers?.[answer] ?? 0) + 1 };
    memory.pose = pose;
};
