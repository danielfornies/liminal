import type { DreamerPose } from '../construction/props/dreamer/poses';
import { clamp } from '../shared/math';
import type { StatueAnswer, StatueMemory } from '../types/statue';

/**
 * The statue of the dreamer: someone in worn stone and a coat a size too big, found standing where nobody stood.
 * It comes, goes and changes only while nobody could see it, and makes no sound. Behind the dreamer it is what
 * they turn from, nearer the more they run from it; once they have walked up to it, it stands ahead and points
 * along the way on. Once in a world it stands ahead of someone the dark comes after, its palm raised, and stopping
 * sends the dark off. Once, to someone who has met it, it comes sitting at one end of a bench, the other end free:
 * whoever sits down there and stays finds the room warming round them. Played out by `world/DreamerStatue.ts`.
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
    /**
     * The empty place beside it. On a bench, at least `apart` metres lie between its hips and the dreamer's, and its
     * elbows reach `elbow` from its own middle; someone less than `near` metres from it sits beside it. It is looked for in the room the dreamer is in, `fromDreamer` metres
     * off at least, and in the next `rooms` on the way, and a coming that is due waits up to `patience` seconds for one.
     * Someone sat there waits `still` seconds in which nothing
     * happens; then the room warms over `warming` seconds, lamps within `lampsWithin` metres of the bench
     * brightening by `brighter`, and the light they fill it with by `fuller`. While the place is empty, one lamp within `lampWithin` is turned down to `dim` of its
     * light, over `dimming` seconds; it comes on as the room warms. It stays so until they are out of the
     * room and `leaves` metres off, and fades over `fading` seconds. `quiet` is what is left of the place's sound.
     */
    beside: {
        apart: 0.8,
        elbow: 0.43,
        near: 1.8,
        fromDreamer: 4,
        rooms: 3,
        patience: 60,
        still: 7,
        warming: 10,
        fading: 7,
        leaves: 7,
        lampWithin: 7,
        dim: 0.1,
        dimming: 1,
        lampsWithin: 9,
        brighter: 0.4,
        fuller: 0.5,
        quiet: 0.5,
    },
    /**
     * Someone who made peace with it (see {@link hasMadePeace}) finds it a last time, without its coat, within
     * `rooms` rooms of the exit on foot: ahead of them, `soonest` metres on at least and never nearer than
     * `fromDreamer`. It comes but once, so it counts as found only once seen for `seen` seconds within `sight` metres.
     * Out of doors, a sun or moon at least as strong as `daylight` lights it as well as a lamp.
     */
    parting: { met: 2, rooms: 10, soonest: 5, fromDreamer: 4.5, seen: 1, sight: 10, daylight: 0.4 },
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

/**
 * Someone in stone in a looking-glass and nowhere else (`world/InTheGlass.ts`). They are found once seen for `seen`
 * seconds, at least `margin` metres in from the edge of the glass, from within `sight` metres of it and no more than
 * `middle` radians off the middle of the view. Then they go, once the glass has been out of view for `leaves` seconds.
 */
export const inGlassConfig = {
    pose: 'waiting' as DreamerPose,
    seen: 0.5,
    margin: 0.12,
    sight: 4.2,
    middle: 0.6,
    leaves: 0.15,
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
    joined: [{ pose: 'embracing' }],
};

const nearest = statueConfig.distances.length - 1;

/** The poses that need a seat under them. */
const seated: ReadonlySet<DreamerPose> = new Set(['sitting', 'grieving']);

export const isSeated = (pose: DreamerPose): boolean => seated.has(pose);

/** How it stands ahead of the dreamer. */
export const guiding: DreamerPose = 'pointing';

/** How it stands before someone the dark comes after. */
export const warding: DreamerPose = 'stopping';

/** How it sits beside an empty place. */
export const keepingPlace: DreamerPose = 'sitting';

/** How it stands the last time, its coat put off: palms open. */
export const parting: DreamerPose = 'unburdened';

export const freshStatue = (): StatueMemory => ({ behind: 0, ahead: 0, nearness: 0 });

/** Whether it may still hold up its palm in this world: once, to someone who has met it but not for the last time, while the dark `mayCome`. */
export const mayWarn = ({ behind, ahead, warned, unburdened }: StatueMemory, mayCome: boolean): boolean =>
    mayCome && !warned && !unburdened && behind + ahead > 0;

/** Whether it may still sit beside an empty place in this world: to someone who has met it, until they have joined it or met it for the last time. */
export const mayKeepPlace = ({ behind, ahead, answers, unburdened }: StatueMemory): boolean =>
    behind + ahead > 0 && !answers?.joined && !unburdened;

/** The answers it takes as being followed, so that it goes on ahead. */
const trusting: ReadonlySet<StatueAnswer | undefined> = new Set(['approached', 'heeded', 'joined']);

/** Where it comes next: ahead of someone who last walked up to it, stopped when it asked or sat down beside it, else behind them, until it has been seen there enough, or for the last time. */
export const comesNext = ({ last, ahead, behind, unburdened }: StatueMemory): 'ahead' | 'behind' | undefined => {
    if (unburdened) return undefined;
    if (trusting.has(last) && ahead < statueConfig.times.ahead) return 'ahead';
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
const kindAnswers: readonly StatueAnswer[] = ['approached', 'heeded', 'joined', 'rested'];

const isKind = (answer: StatueAnswer | undefined): boolean => kindAnswers.some((kind) => kind === answer);

const kindnessOf = (answers: NonNullable<StatueMemory['answers']>): number =>
    kindAnswers.reduce((sum, answer) => sum + (answers[answer] ?? 0), 0);

/** How many times it is run from before it is worn as far as it goes. */
const flightsToWear = 3;

/**
 * How worn it is found, from 0 to 1 in thirds: a third more for each time they ran from it, a third less for each
 * kindness. Flights past the last third count only until they do anything else, so that the first kindness shows.
 * The last time they find it whole, whatever it had been through, so only running from it even then wears it.
 */
export const wearOf = ({ last, answers = {}, unburdened }: StatueMemory): number => {
    if (unburdened) return last === 'fled' ? 1 / flightsToWear : 0;

    const { fled = 0 } = answers;
    const flights = last === 'fled' ? fled : Math.min(fled, flightsToWear);
    return clamp(flights - kindnessOf(answers), 0, flightsToWear) / flightsToWear;
};

/**
 * Whether the dreamer ran from it all the way: found it more than once, fled more often than they were kind to it,
 * and were not kind the last time. Then the house woken to has no coat in the hall, and it stands outside.
 */
export const isEstranged = ({ behind, ahead, last, answers = {} }: StatueMemory): boolean =>
    behind + ahead >= statueConfig.estranged.found && (answers.fled ?? 0) > kindnessOf(answers) && !isKind(last);

/**
 * Whether the dreamer made peace with it: met it more than once, its raised palm counted, and were kind the last
 * time, or more often than they fled. Either alone rules out {@link isEstranged}, so nobody is ever both.
 */
export const hasMadePeace = ({ behind, ahead, warned, last, answers = {} }: StatueMemory): boolean =>
    behind + ahead + (warned ? 1 : 0) >= statueConfig.parting.met &&
    (isKind(last) || kindnessOf(answers) > (answers.fled ?? 0));

/** Whether it is to be met for the last time, by someone `nearExit`, in place of any other coming. */
export const isPartingDue = (memory: StatueMemory, nearExit: boolean): boolean =>
    nearExit && !memory.unburdened && hasMadePeace(memory);

/** Remembers how the dreamer answered it: nearer next time if they fled, back at the far end if they trusted it. */
export const rememberAnswer = (memory: StatueMemory, answer: StatueAnswer, pose: DreamerPose): void => {
    const steps: Record<StatueAnswer, number> = {
        fled: 1,
        approached: -nearest,
        heeded: -nearest,
        joined: -nearest,
        rested: -1,
        stared: 0,
        passed: 0,
    };
    memory.nearness = Math.max(0, Math.min(nearest, memory.nearness + steps[answer]));
    memory.last = answer;
    memory.answers = { ...memory.answers, [answer]: (memory.answers?.[answer] ?? 0) + 1 };
    memory.pose = pose;
};
