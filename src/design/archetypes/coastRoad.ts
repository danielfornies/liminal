import type { ChunkContext } from '../../construction/ChunkContext';
import { addCar } from '../../construction/props/car';
import { addStreetLamp } from '../../construction/props/cityProps';
import { addUtilityPole } from '../../construction/props/outdoorProps';
import { soilAt } from '../../construction/terrain';
import { distanceBetween, distanceToSegment } from '../../shared/geometry';
import { hash, SeededRandom } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { coastRoadConfig } from '../coastRoads';
import { shoreOfRoom } from './seaGround';
import { headingOut, middleOfRun, middleRun, type Run, shoreLine } from './shoreLines';

/** What stands along the coast road (`design/coastRoads.ts`): its lines, its railing, its lamps, and what was left on it. */

/** The line `aside` metres from the middle of the road, towards the sea. */
const lineOf = (context: ChunkContext, aside: number): Run[] => shoreLine(context, coastRoadConfig.out + aside);

/** The way a run of the road goes, as a heading about the vertical. */
const headingOf = ({ from, to }: Run): number => Math.atan2(to[0] - from[0], to[1] - from[1]);

const isPaved = (context: ChunkContext, at: Vec2): boolean => soilAt(context.terrain, at) === 'coastAsphalt';

/** How far along the road a run lies, in metres, near enough the same from room to room. */
const alongRoad = ({ origin }: ChunkContext, run: Run): number => {
    const [x, z] = middleOfRun(run);
    // Told by whichever way the road mostly goes.
    return Math.abs(run.to[0] - run.from[0]) > Math.abs(run.to[1] - run.from[1]) ? x + origin[0] : z + origin[1];
};

const inCycle = (along: number, every: number): number => along - Math.floor(along / every) * every;

/** A stripe `half` wide to either side of a run of the road, painted on it. */
const paint = (context: ChunkContext, { from, to }: Run, half: number): void => {
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(dx, dz) || 1;
    const [x, z] = [(-dz / length) * half, (dx / length) * half];
    const corners: Vec2[] = [
        [from[0] - x, from[1] - z],
        [from[0] + x, from[1] + z],
        [to[0] + x, to[1] + z],
        [to[0] - x, to[1] - z],
    ];
    if (corners.some((at) => !isPaved(context, at))) return;

    const [a, b, c, d] = corners.map(([cx, cz]): Vec3 => [cx, context.groundHeight([cx, cz]) + 0.025, cz]);
    context.mesh.quad('roadPaint', [a, b, c, d], [0, 1, 0]);
};

/** The railing between the road and the beach: rusted, bent, and gone for a few metres in every room and where lamps lead through it. */
const addSeaRail = (context: ChunkContext, runs: readonly Run[]): void => {
    const { info, mesh, random } = context;
    const { lampsOut } = info;
    const whole = runs.filter((run) => isPaved(context, middleOfRun(run)));
    if (whole.length < 3) return;

    const gap = middleOfRun(random.pick(whole));
    const height = 1.05;
    const foot = ([x, z]: Vec2): Vec3 => [x, context.groundHeight([x, z]), z];
    for (const run of whole) {
        const middle = middleOfRun(run);
        if (distanceBetween(middle, gap) < 2.1) continue;
        if (lampsOut && distanceToSegment(middle, lampsOut.from, lampsOut.to) < 2.1) continue;

        const [a, b] = [foot(run.from), foot(run.to)];
        mesh.tube('seaRust', [a[0], a[1] - 0.1, a[2]], [a[0], a[1] + height, a[2]], 0.035, 6);
        for (const rail of [height, height * 0.62, height * 0.28])
            mesh.tube(
                'seaRust',
                [a[0], a[1] + rail, a[2]],
                [b[0], b[1] + rail, b[2]],
                rail === height ? 0.032 : 0.02,
                6,
            );
        context.addSegmentCollider(run.from, run.to, 0.06);
    }
};

/** A car left on its own side of the road, its bonnet the way it was going. */
const leaveCar = (context: ChunkContext): void => {
    const { random, size } = context;
    const side = random.pick([-1, 1]);
    const lane = lineOf(context, side * 1.5).filter((run) => middleOfRun(run).every((at) => at > 3 && at < size - 3));
    if (!lane.length) return;

    const run = random.pick(lane);
    const position = middleOfRun(run);
    if (!isPaved(context, position) || !context.placement.claim(rectAround(position, 2.2))) return;

    addCar(
        context,
        {
            position,
            turns: 0,
            elevation: context.groundHeight(position),
            pose: { yaw: headingOf(run) + (side > 0 ? 0 : Math.PI) + random.range(-0.12, 0.12) },
        },
        random.pick(['carTeal', 'carCream', 'carOxblood', 'carSilver', 'carBrown'] as const),
        {
            model: random.pick(['saloon', 'estate'] as const),
            worn: true,
            ...(random.chance(0.4) ? { open: { doors: ['front'], side: 1, angle: 1 } } : {}),
        },
    );
};

/** What stands on the road, by the sea and by the land, and its lines. */
const furnishRoad = (context: ChunkContext, shore: 'city' | 'ice'): void => {
    const { random } = context;
    const { half } = coastRoadConfig;
    for (const run of lineOf(context, 0)) if (inCycle(alongRoad(context, run), 6) < 3) paint(context, run, 0.07);
    for (const edge of [0.45 - half, half - 0.6])
        for (const run of lineOf(context, edge)) if (!random.chance(0.12)) paint(context, run, 0.05);
    if (shore === 'city') addSeaRail(context, lineOf(context, half - 0.25));

    const post = middleRun(context, lineOf(context, 0.9 - half));
    if (post && isPaved(context, middleOfRun(post)) && random.chance(shore === 'city' ? 0.6 : 1)) {
        const position = middleOfRun(post);
        const yaw = headingOut(context, position);
        const placement: PropPlacement = { position, turns: 0, elevation: context.groundHeight(position) - 0.05 };
        if (context.placement.claim(rectAround(position, 0.3))) {
            if (shore === 'city')
                addStreetLamp(
                    context,
                    { ...placement, pose: { yaw } },
                    { state: random.weighted({ lit: 2, flickering: 1, dead: 5 }), height: random.range(5.2, 6) },
                );
            else addUtilityPole(context, { ...placement, pose: { yaw, pitch: random.range(-0.06, 0.06) } });
        }
    }
    if (random.chance(0.22)) leaveCar(context);
};

/**
 * Lays what goes with the coast road where one runs through a room of the beach, and says whether one does. Call it before
 * anything else there.
 */
export const layCoastRoad = (context: ChunkContext): boolean => {
    const shore = shoreOfRoom(context);
    if (shore !== 'city' && shore !== 'ice') return false;
    if (!lineOf(context, 0).some((run) => isPaved(context, middleOfRun(run)))) return false;

    const { seed, origin } = context.terrain;
    context.withRandom(new SeededRandom(hash(seed, origin[0], origin[1], 'coast road')), () =>
        furnishRoad(context, shore),
    );
    return true;
};
