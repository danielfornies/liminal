import type { ChunkContext } from '../construction/ChunkContext';
import { addDrift } from '../construction/elements/puddles';
import { placementOn, wallFacesOf } from '../construction/elements/wallFace';
import { layStain, type StainMark, type StainRun, type WallSite } from '../construction/elements/wallWorks';
import { addStrandedChair } from '../construction/props/classroomProps';
import { addWallSeedlings } from '../construction/props/groundCover';
import type { MaterialKey } from '../materials/materialCatalog';
import { hash, SeededRandom } from '../shared/random';
import { rectAround } from '../shared/rect';
import type { SeaKeepsake } from '../types/dreamer';
import type { Vec2 } from '../types/geometry';
import type { HighWater } from '../types/highWater';
import type { ZoneId } from '../types/world';
import { waveStance } from './greatWave';
import { deepPlaces } from './seaLock';
import type { WaveAnswer } from './waveAnswer';
import { zones } from './zones';

/**
 * The line the sea has left on the walls of the first rooms past the last shore of a walk, as if the great wave had been there
 * before the dreamer. Nothing tells when. It stands equally high over the floor of every room.
 *
 * - `rooms` is over how many chunks of the walk it is found, from the first room under a roof on.
 * - `heights` is how high it stands, in metres: at the knee of someone who faced the dream, overhead of anyone else, and near the
 *   ceiling, and wet, for someone who fled.
 * - `sand` is how many drifts of it lie in the corners of a room, and `sandy` the odds of any: each is a draw in every room in
 *   sight. `chair` is the odds of a chair left where the water put it down, always in sand.
 */
export const highWaterConfig = {
    rooms: 7,
    heights: { low: 0.55, over: 2.05, wet: 2.4 },
    sand: [2, 4],
    sandy: 0.5,
    chair: 0.45,
} as const satisfies { rooms: number; heights: Record<HighWater, number>; sand: Vec2; sandy: number; chair: number };

/** How the water left its line for someone the last shore answered so. */
export const highWaterOf = (answer: WaveAnswer | undefined): HighWater =>
    answer === 'faced' ? 'low' : answer === 'fled' ? 'wet' : 'over';

/** What of the sea is found at home by someone the last shore answered so. */
export const keepsakeOf = (answer: WaveAnswer | undefined): SeaKeepsake => (answer === 'fled' ? 'sand' : 'shell');

/** The places that are the dreamer's own, where the dream leaves no trace of itself till morning. */
const homes: readonly ZoneId[] = ['bedroom', 'house', 'realBedroom'];

/** Whether the great wave was ever to be seen in a walk it has come so `near` in. */
export const sawTheWave = (near = 0): boolean => waveStance(near) !== undefined;

/** Whether the rooms of a zone have walls the water would have left a line on. */
export const takesHighWater = (zone: ZoneId): boolean =>
    zones[zone].enclosure !== 'outdoor' && !homes.includes(zone) && !deepPlaces.includes(zone);

/** A layer of the line, over its silt. */
type Layer = { material: MaterialKey; marks: readonly StainMark[] };

/** Silt thickest at the line and running down the wall from it, each point so far over the line and hiding so much of the wall. */
const silt: readonly StainMark[] = [
    [-0.22, 0.5],
    [-0.13, 0.58],
    [-0.05, 0.8],
    [-0.004, 0.96],
    [0.012, 0],
];

/** How far under the line its runs go, in steps, so that a rail or a desk in the way of one step leaves the others. */
const steps = [0.22, 0.45, 0.8, 1.2, 1.6] as const;

/** Silt run down the wall as far as `deep` metres under the line, thinning out from `cover`, fastest at first. */
const runsDown = (cover: number, deep: number): readonly (readonly StainMark[])[] =>
    steps.slice(1).flatMap((under, index) => {
        const above = steps[index];
        if (above >= deep) return [];

        const left = (at: number): number => cover * (1 - (at - steps[0]) / (deep - steps[0])) ** 2;
        return [
            [
                [-under, Math.max(0, left(under))],
                [-above, left(above)],
            ],
        ];
    });

/** Where the water stood longest, and where it rested again as it drew off. */
const salt: readonly StainMark[] = [
    [-0.008, 0],
    [0.004, 0.94],
    [0.014, 0.9],
    [0.024, 0],
];
const saltBelow: readonly StainMark[] = [
    [-0.2, 0],
    [-0.19, 0.62],
    [-0.182, 0],
];
const moss: readonly StainMark[] = [
    [-0.075, 0],
    [-0.02, 0.56],
    [0.02, 0.6],
    [0.045, 0],
];

/** What the line is drawn in: the silt of the line itself and what runs down from it, then what lies over them. */
const layers: Record<
    HighWater,
    { silt: MaterialKey; runs: readonly (readonly StainMark[])[]; over: readonly Layer[] }
> = {
    low: {
        silt: 'seaStain',
        runs: runsDown(0.5, 0.6),
        over: [
            { material: 'seaSalt', marks: salt },
            { material: 'seepMoss', marks: moss },
        ],
    },
    over: {
        silt: 'seaStain',
        runs: runsDown(0.5, 1.6),
        over: [
            { material: 'seaSalt', marks: salt },
            { material: 'seaSalt', marks: saltBelow },
        ],
    },
    wet: { silt: 'seaStainWet', runs: runsDown(0.5, 1.6), over: [] },
};

/** Less wall than this, in metres, shows no line: a scrap of it would look like dirt. */
const leastLine = 5;

/** Half the floor a fallen chair takes, and how far from the wall its middle lies. */
const chairReach = 0.5;
const chairOut = 0.75;

/** How far from either edge of the chunk the middle of a drift in its corner lies. */
const cornerAt = 0.8;

/** The middles of the corners of the room with nothing built in them. */
const bareCorners = (context: ChunkContext): Vec2[] => {
    const [near, far] = [cornerAt, context.size - cornerAt];
    const corners: Vec2[] = [
        [near, near],
        [far, near],
        [near, far],
        [far, far],
    ];
    return corners.filter((at) => context.isClear(rectAround(at, chairReach)));
};

/** Sand lying at `at`, and the floor still dark and shining with water round it where it `isWet`. No water stands there: its shader costs too much. */
const layDrift = (context: ChunkContext, at: Vec2, isWet: boolean, random: SeededRandom): void => {
    const radii: Vec2 = [random.range(1, 1.5), random.range(0.8, 1.3)];
    if (isWet) addDrift(context, at, [radii[0] + 0.6, radii[1] + 0.6], 'seaStainWet', 0.006);
    addDrift(context, at, radii, 'beachSand', 0.012);
};

/** A chair on its back by one of the walls the line runs along, if there is floor for it, and sand round it. */
const strandChair = (context: ChunkContext, runs: readonly StainRun[], isWet: boolean, random: SeededRandom): void => {
    for (let attempt = 0; attempt < 24; attempt++) {
        const { face, along } = random.pick(runs);
        const { position } = placementOn(face, random.range(...along));
        const at: Vec2 = [position[0] + face.normal[0] * chairOut, position[1] + face.normal[1] * chairOut];
        const floor = rectAround(at, chairReach);
        if (!context.isClear(floor) || !context.placement.claim(floor)) continue;

        layDrift(context, at, isWet, random);
        addStrandedChair(context, { position: at, turns: random.pick([0, 1, 2, 3] as const) }, random.range(-0.5, 0.5));
        return;
    }
};

/**
 * Draws the line the sea has left in a finished room, if its record says it has been there, and what it put down. It comes
 * before anything is worked on the walls, and from a stream of its own, so nothing else in the room moves for it.
 */
export const leaveHighWater = (context: ChunkContext): void => {
    const { coordinates, worldSeed, record } = context.info;
    const { highWater } = record;
    if (!highWater) return;

    const stream = (name: string) =>
        new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, 'high water', name));
    const site: WallSite = {
        context,
        walls: wallFacesOf(context, stream('faces')),
        random: stream('walls'),
    };
    const level = highWaterConfig.heights[highWater];
    context.mesh.withoutHolding(() => {
        const { silt: material, runs, over } = layers[highWater];
        const run = layStain(site, material, silt, level, leastLine);
        if (!run.length) return;

        for (const marks of runs) layStain(site, material, marks, level);
        for (const layer of over) layStain(site, layer.material, layer.marks, level);
        if (highWater === 'low') addWallSeedlings(context, site.random, run, level);
        if (context.info.ground) return;

        const isWet = highWater === 'wet';
        const floor = stream('floor');
        const drifts = floor.chance(highWaterConfig.sandy) ? floor.integer(...highWaterConfig.sand) : 0;
        for (const at of floor.shuffle(bareCorners(context)).slice(0, drifts)) layDrift(context, at, isWet, floor);
        const chair = stream('chair');
        if (chair.chance(highWaterConfig.chair)) strandChair(context, run, isWet, chair);
    });
};
