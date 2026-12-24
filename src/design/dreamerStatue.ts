import type { DreamerPiece } from '../construction/props/dreamer/pieces';
import type { DreamerPose } from '../construction/props/dreamer/poses';
import { type DreamerState, goneSteps, splitSteps } from '../construction/props/dreamer/slips';
import { clamp } from '../shared/math';
import type { StatueAnswer, StatueMemory } from '../types/statue';

/**
 * The statue of the dreamer: someone cut from slate, in a coat a size too big, found standing where nobody stood.
 * It comes, goes and changes only while nobody could see it, and makes no sound. Behind the dreamer it is what
 * they turn from, nearer the more they run from it; once they have walked up to it, it stands ahead and points
 * along the way on. Once in a world it stands ahead of someone the dark comes after, its palm raised, and stopping
 * sends the dark off. Once, to someone who has met it, it comes sitting at one end of a bench, the other end free:
 * whoever sits down there and stays finds the room warming round them. Once each it is found where they had lingered,
 * turned as they were, at a door they left knocking, about to go in, and holding out a hand they may take. Played out by `world/DreamerStatue.ts`.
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
    /**
     * Come in behind them and not yet found, it lets out a sigh, heard from where it stands: `after` it came, in seconds,
     * and once more after `again`, while they are within `within` metres of it.
     */
    sigh: { after: [1.5, 3.5] as [number, number], again: [20, 32] as [number, number], times: 2, within: 16 },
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
     * A chance to stand somewhere that means something to them, where they lingered or at a door they left knocking,
     * may take the place of a coming up to `early` seconds before it is due.
     */
    occasions: { early: 120 },
    /**
     * Where they stood. Someone who stays within `still` metres for `least` seconds has lingered there, and it keeps the
     * last `kept` such places in mind, turned as they were turned longest, a turn within `sameWay` radians being the
     * same way. It stands there while they are `within` two distances of it, or up to a step back where that spot is tight.
     */
    stood: {
        still: 0.4,
        least: 8,
        kept: 6,
        sameWay: 0.5,
        within: [4, 12] as [number, number],
        back: [0, 0.3, 0.6, 0.9],
    },
    /**
     * At a door that knocks. They have walked past one once they were within `near` metres of it and are `past` metres
     * further off again. It stands there while they are `within` two distances.
     */
    door: { near: 10, past: 3, within: [4, 24] as [number, number] },
    /**
     * Holding out its hand, once met `met` times: how far behind them it stands. Whoever holds it for `holds` seconds
     * has taken it. The sound of the place falls to `quiet` of itself over `quietens` seconds while they do, and comes
     * back over `returns` once they let go.
     */
    hand: { met: 2, distances: [3.2, 6] as [number, number], holds: 2, quiet: 0.04, quietens: 3.5, returns: 14 },
    /**
     * Someone who made peace with it (see {@link hasMadePeace}) finds it a last time, without its coat, within
     * `rooms` rooms of the exit on foot: ahead of them, `soonest` metres on at least and never nearer than
     * `fromDreamer`. It comes but once, so it counts as found only once seen for `seen` seconds within `sight` metres.
     * Out of doors, a sun or moon at least as strong as `daylight` lights it as well as a lamp.
     */
    parting: { met: 2, rooms: 10, soonest: 5, fromDreamer: 4.5, seen: 1, sight: 10, daylight: 0.4 },
    /**
     * A piece of it they come upon. It lies on the way on `after` so many seconds without the statue, in at least `lit` of
     * light (as `eyes` measures it), once for each time the statue was met. Someone who stays within `near` metres of
     * it for `still` seconds has gathered it, and it goes once out of view for `leaves` seconds. One left `lost`
     * metres behind goes too, further than the far side of the next room, where it may be laid. One nobody saw is laid
     * again further on.
     */
    pieces: { after: [50, 110] as [number, number], lit: 0.8, near: 1.5, still: 4, leaves: 0.5, lost: 48 },
    /**
     * In the dark, before someone going another way than on: once they have seen it look at them for `seen` seconds, it is
     * found looking at the opening the way on leaves by instead, where that lies `aside` of them, two angles in radians: further
     * round, they would see only its back.
     */
    looksOn: { seen: 0.8, hidden: 0.3, aside: [0.35, 1.1] as [number, number] },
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
    /**
     * Two points of light where its eyes would be, only where it stands in the dark. `dark` and `lit` are the light on
     * it at which they are open and gone, as lamps, sky and the place's exposure make it. They take `opens` seconds to
     * come and `closes` to go. Each is `radius` metres, and never less than `least` of its distance from the eye. Their
     * `glow` is weakest in the black, as the eye opens up to it.
     */
    eyes: {
        dark: 0.3,
        lit: 0.75,
        opens: 2.5,
        closes: 0.35,
        radius: 0.004,
        least: 0.0012,
        color: 0xe4ece6,
        glow: { black: 1.3, dim: 3.1 },
    },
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
    gathered: [{ pose: 'holdingItself', within: 8 }, { pose: 'listening' }],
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
    held: [{ pose: 'embracing' }],
    rescued: [{ pose: 'embracing' }],
    left: [
        { pose: 'grieving' },
        { pose: 'crouching' },
        { pose: 'holdingItself', within: 8 },
        { pose: 'bowed', within: 8 },
    ],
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

/** How it holds out a hand for them to take. */
export const offering: DreamerPose = 'offering';

/** How it stands where they stood: as anyone stands. */
export const retracing: DreamerPose = 'waiting';

/** How it stands once it looks at the way on. */
export const lookingOn: DreamerPose = 'waiting';

/** How it stands the last time, its coat put off: palms open. */
export const parting: DreamerPose = 'unburdened';

export const freshStatue = (): StatueMemory => ({ behind: 0, ahead: 0, nearness: 0 });

/** Whether it may still hold up its palm in this world: once, to someone who has met it but not for the last time, while the dark `mayCome`. */
export const mayWarn = ({ behind, ahead, warned, unburdened }: StatueMemory, mayCome: boolean): boolean =>
    mayCome && !warned && !unburdened && behind + ahead > 0;

/** Whether it may still sit beside an empty place in this world: to someone who has met it, until they have joined it or met it for the last time. */
export const mayKeepPlace = ({ behind, ahead, answers, unburdened }: StatueMemory): boolean =>
    behind + ahead > 0 && !answers?.joined && !unburdened;

/** What stands for a moment that means something to them: a place where they `stood`, or a `door` they left knocking. */
export const occasionKinds = ['door', 'stood'] as const;
export type OccasionKind = (typeof occasionKinds)[number];

/** What it remembers once it was found so. */
export const occasionFound = { door: 'wentFirst', stood: 'retraced' } as const satisfies Record<
    OccasionKind,
    keyof StatueMemory
>;

/** The occasions it may still take in this world: each once, with someone who has met it but not for the last time. */
export const occasionsLeft = (memory: StatueMemory): OccasionKind[] =>
    memory.behind + memory.ahead > 0 && !memory.unburdened
        ? occasionKinds.filter((kind) => !memory[occasionFound[kind]])
        : [];

/**
 * Whether it is to hold out its hand the next time it comes: once, to someone who has met it a few times. Someone who
 * has just done what it asked of them is shown the way first.
 */
export const mayOffer = ({ behind, ahead, offered, last, answers }: StatueMemory): boolean =>
    behind + ahead >= statueConfig.hand.met && !offered && !answers?.held && last !== 'heeded' && last !== 'joined';

/** The answers it takes as being followed, so that it goes on ahead. */
const trusting: ReadonlySet<StatueAnswer | undefined> = new Set(['approached', 'heeded', 'joined', 'held', 'rescued']);

/** Where it comes next: ahead of someone who last walked up to it, stopped when it asked, sat down beside it, took its hand or fetched it out of the dark, else behind them, until it has been seen there enough, or for the last time. */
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
const kindAnswers: readonly StatueAnswer[] = [
    'approached',
    'heeded',
    'joined',
    'held',
    'rescued',
    'rested',
    'gathered',
];

const isKind = (answer: StatueAnswer | undefined): boolean => kindAnswers.some((kind) => kind === answer);

const kindnessOf = (answers: NonNullable<StatueMemory['answers']>): number =>
    kindAnswers.reduce((sum, answer) => sum + (answers[answer] ?? 0), 0);

/** How many times it is passed by before any of it is missing: anyone may walk past once. */
const passesForgiven = 1;

/** How many times it is run from before it is worn as far as it goes. */
const flightsToWear = 3;

/**
 * How worn it is found, which is how far its pieces have slid apart, from 0 to 1 in thirds: a third more for each time
 * they ran from it or left it to the dark, a third less for each kindness. Flights past the last third count only until they do anything else, so that the first kindness shows.
 * The last time they find it whole, whatever it had been through, so only running from it even then wears it.
 */
export const wearOf = ({ last, answers = {}, unburdened }: StatueMemory): number => {
    if (unburdened) return last === 'fled' ? 1 / flightsToWear : 0;

    const { fled = 0, left = 0 } = answers;
    const hurts = fled + left;
    const flights = last === 'fled' || last === 'left' ? hurts : Math.min(hurts, flightsToWear);
    return clamp(flights - kindnessOf(answers), 0, flightsToWear) / flightsToWear;
};

/**
 * How it is found, which says how it was met. Running from it, or leaving it to the dark, takes its body apart (see {@link wearOf}), staring at it
 * opens its head, and walking past it time after time leaves part of it missing. A kindness mends a step of each, and
 * once nothing is left to mend, draws it together. The last time, its coat put off, it is whole whatever it had been
 * through.
 */
export const stateFound = (memory: StatueMemory): DreamerState => {
    const wear = wearOf(memory);
    if (memory.unburdened) return { wear };

    const { answers = {} } = memory;
    const kindness = kindnessOf(answers);
    const split = clamp((answers.stared ?? 0) - kindness, 0, splitSteps);
    const gone = clamp((answers.passed ?? 0) - passesForgiven - kindness, 0, goneSteps);
    const mended = kindness > (answers.fled ?? 0) && !wear && !split && !gone;
    return { wear, split, gone, mended };
};

/** The piece found of one so broken, by what is most plainly missing of it; none where it is not broken. */
export const pieceLost = ({ wear, split, gone }: DreamerState): DreamerPiece | undefined => {
    if (gone) return 'waist';
    if (split) return 'face';
    return wear ? 'hand' : undefined;
};

/** How many times it was met and answered, a piece of it not counted. */
export const timesAnswered = ({ answers = {} }: StatueMemory): number =>
    Object.entries(answers).reduce((sum, [answer, times]) => sum + (answer === 'gathered' ? 0 : times), 0);

/**
 * Whether the dreamer ran from it all the way: found it more than once, fled more often than they were kind to it,
 * and were not kind the last time. Then the house woken to has no coat in the hall, and it stands outside.
 */
export const isEstranged = ({ behind, ahead, last, answers = {} }: StatueMemory): boolean =>
    behind + ahead >= statueConfig.estranged.found && (answers.fled ?? 0) > kindnessOf(answers) && !isKind(last);

/**
 * Whether the dreamer made peace with it: met it more than once, its raised palm and the dark taking it counted, and were kind the last
 * time, or more often than they fled. Either alone rules out {@link isEstranged}, so nobody is ever both.
 */
export const hasMadePeace = ({ behind, ahead, warned, taken, last, answers = {} }: StatueMemory): boolean =>
    behind + ahead + (warned ? 1 : 0) + (taken ? 1 : 0) >= statueConfig.parting.met &&
    (isKind(last) || kindnessOf(answers) > (answers.fled ?? 0));

/** Whether it is to be met for the last time, by someone `nearExit`, in place of any other coming. */
export const isPartingDue = (memory: StatueMemory, nearExit: boolean): boolean =>
    nearExit && !memory.unburdened && hasMadePeace(memory);

/** What it remembers once the dreamer has answered it: nearer next time if they fled, back at the far end if they trusted it. */
export const afterAnswer = (memory: StatueMemory, answer: StatueAnswer, pose: DreamerPose): StatueMemory => {
    const steps: Record<StatueAnswer, number> = {
        fled: 1,
        approached: -nearest,
        heeded: -nearest,
        joined: -nearest,
        held: -nearest,
        rescued: -nearest,
        rested: -1,
        gathered: -1,
        stared: 0,
        passed: 0,
        left: 0,
    };
    return {
        ...memory,
        nearness: Math.max(0, Math.min(nearest, memory.nearness + steps[answer])),
        last: answer,
        answers: { ...memory.answers, [answer]: (memory.answers?.[answer] ?? 0) + 1 },
        pose,
    };
};

/** Has it remember how the dreamer answered it (see {@link afterAnswer}). */
export const rememberAnswer = (memory: StatueMemory, answer: StatueAnswer, pose: DreamerPose): void => {
    Object.assign(memory, afterAnswer(memory, answer, pose));
};
