import type { Frame, Note, WalkRecord } from './record.ts';

/** When the rules find something worth saying about a walk. */
const findingConfig = {
    /** Mean brightness, from 0 to 1, below which a photograph is all but black, and above which it is washed out. */
    dark: 0.02,
    washedOut: 0.85,
    /** The spread of brightness over its mean below which a photograph shows no shapes. */
    shapeless: 0.12,
    /** How many times the walk's usual triangles make a view heavy, and how many of the heaviest are named. */
    heavy: 2,
    heaviest: 5,
    /** How many times over the graphics memory may grow along the walk. */
    memoryGrows: 1.5,
    /** Seconds in one kind of place, and with nothing happening, that make a long stretch. */
    samePlace: 360,
    /** How many times running the same room is worth a word. */
    sameRoom: 3,
    quiet: 480,
} as const;

const minutes = (seconds: number): string => `${Math.round(seconds / 60)} minutes`;

const median = (values: number[]): number => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

const troubles = (frames: Frame[]): Note[] =>
    frames.flatMap((frame): Note[] => {
        if (frame.kind === 'stuck')
            return [{ moment: frame.index, kind: 'problem', text: 'Stood stuck, and looked for the way again.' }];
        if (frame.kind === 'carried')
            return [{ moment: frame.index, kind: 'problem', text: 'Found no way on by foot, and was carried on.' }];
        return [];
    });

const looks = (frames: Frame[]): Note[] =>
    frames.flatMap(({ index, measure }): Note[] => {
        if (!measure) return [];
        const { brightness, contrast } = measure;
        if (brightness < findingConfig.dark) return [{ moment: index, kind: 'idea', text: 'All but black.' }];
        if (brightness > findingConfig.washedOut) return [{ moment: index, kind: 'idea', text: 'Washed out.' }];
        if (contrast < findingConfig.shapeless)
            return [{ moment: index, kind: 'idea', text: 'Shows hardly any shapes.' }];
        return [];
    });

const heavyViews = (frames: Frame[]): Note[] => {
    const costly = frames.flatMap(({ index, cost }) => (cost ? [{ index, ...cost }] : []));
    const usual = median(costly.map(({ triangles }) => triangles));
    return costly
        .filter(({ triangles }) => triangles > usual * findingConfig.heavy)
        .sort((a, b) => b.triangles - a.triangles)
        .slice(0, findingConfig.heaviest)
        .map(({ index, triangles, drawCalls }) => ({
            moment: index,
            kind: 'idea',
            text: `Heavy to draw: ${(triangles / 1e6).toFixed(1)} million triangles in ${drawCalls} draw calls, ${(triangles / usual).toFixed(1)} times the usual.`,
        }));
};

/** The most the graphics card came to hold in one tab, where that is a good deal more than at the start. */
const memoryGrowth = (frames: Frame[]): Note[] => {
    const held = frames.flatMap(({ index, cost }) => (cost ? [{ index, memory: cost.memory }] : []));
    const most = held.reduce((best, each) => (each.memory > best.memory ? each : best), held[0]);
    if (!most || most.memory < held[0].memory * findingConfig.memoryGrows) return [];

    const gigabytes = (bytes: number) => (bytes / 1e9).toFixed(1);
    const text = `Graphics memory has grown from ${gigabytes(held[0].memory)} to ${gigabytes(most.memory)} GB by here.`;
    return [{ moment: most.index, kind: 'problem', text }];
};

/** Stretches at least `least` seconds long between two moments that `breaks` the walk up, the end of it included. */
const stretches = (frames: Frame[], breaks: (frame: Frame, before: Frame) => boolean, least: number) => {
    const found: { from: Frame; seconds: number }[] = [];
    let from = frames[0];
    for (const [i, frame] of frames.entries()) {
        const isLast = i === frames.length - 1;
        if (i === 0 || !(isLast || breaks(frame, frames[i - 1]))) continue;

        if (frame.seconds - from.seconds >= least) found.push({ from, seconds: frame.seconds - from.seconds });
        from = frame;
    }
    return found;
};

const pacing = (frames: Frame[]): Note[] => [
    ...stretches(frames, (frame, before) => frame.zone !== before.zone, findingConfig.samePlace).map(
        ({ from, seconds }): Note => ({
            moment: from.index,
            kind: 'idea',
            text: `${minutes(seconds)} on end in one kind of place, ${from.zone}.`,
        }),
    ),
    ...stretches(frames, ({ kind }) => kind !== 'room', findingConfig.quiet).map(
        ({ from, seconds }): Note => ({
            moment: from.index,
            kind: 'idea',
            text: `Nothing happens for the ${minutes(seconds)} after this: no uneasy moment, and no statue.`,
        }),
    ),
];

/** Rooms that came up several times running. */
const repeats = (frames: Frame[]): Note[] => {
    const rooms = frames.filter(({ kind }) => kind === 'room');
    return rooms.flatMap(({ index, archetype }, i): Note[] => {
        if (rooms[i - 1]?.archetype === archetype) return [];

        const next = rooms.findIndex((room, j) => j > i && room.archetype !== archetype);
        const times = (next < 0 ? rooms.length : next) - i;
        return times < findingConfig.sameRoom
            ? []
            : [{ moment: index, kind: 'idea', text: `The same room ${times} times running.` }];
    });
};

/** What the rules make of a walk, in the order it was walked. */
export const findingsOf = ({ frames, complaints, outcome, hangs }: WalkRecord): Note[] => [
    ...(outcome === 'hung' ? [{ kind: 'problem', text: 'The game stopped answering.' } satisfies Note] : []),
    ...hangs.map((moment): Note => ({ moment, kind: 'problem', text: 'The game stopped answering after this.' })),
    ...complaints.map((complaint): Note => ({ kind: 'problem', text: `The console says: ${complaint}` })),
    ...[
        ...troubles(frames),
        ...looks(frames),
        ...heavyViews(frames),
        ...memoryGrowth(frames),
        ...pacing(frames),
        ...repeats(frames),
    ].sort((a, b) => (a.moment ?? 0) - (b.moment ?? 0)),
];
