import type { ChunkContext } from '../../construction/ChunkContext';
import { raiseCrags } from '../../construction/elements/crags';
import { addInterlacedArcade, arcadePitch } from '../../construction/elements/interlacedArcade';
import { addPool } from '../../construction/elements/pool';
import { addLeafMass } from '../../construction/elements/vines';
import {
    addClayPot,
    addLemonTable,
    addOilJar,
    addPoleRail,
    addPottedOlive,
    addRopeChair,
    addTeakSofa,
    addTeakTable,
    addTerraceBench,
    addWattleBed,
    addWaysideChapel,
    chapelSize,
} from '../../construction/props/conventProps';
import { addLemonTree } from '../../construction/props/estateProps';
import { addFallenDrum, addRubbleHeap } from '../../construction/props/sacredProps';
import { addLounger } from '../../construction/props/spaProps';
import { repeatMetersOf } from '../../materials/materialCatalog';
import { clamp, lerp, smoothstep } from '../../shared/math';
import { hash, valueNoise } from '../../shared/random';
import { expandRect, rectAround, rectCenter } from '../../shared/rect';
import type { Axis, Rect, Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import {
    addPergola,
    edgePath,
    flowersAt,
    layTerracePath,
    layTerraceWays,
    plantScrub,
    plantTerrace,
    railBetween,
    raisePair,
    roofColonnade,
    terraceGround,
    wayInAt,
} from './cliffKit';
import {
    type AxisFrame,
    askew,
    axisFrame,
    axisFrameTowards,
    claimAcrossWays,
    layEarth,
    nearMiddle,
    yawToward,
} from './recipes';

/**
 * The terraces of the convent on the cliff. Everything is on a ledge: a colonnade under leaves that goes on from ledge to
 * ledge, a crag with a path wound up it, lemons, a ruin somebody has put armchairs in, a chapel no bigger than a room.
 * Between them the ways wind and the ledges end in a railing, with the sea or the next ledge under it.
 */

/** The colonnade, in metres: how far either side of its middle its columns stand, and how far apart along it. */
const walk = { half: 1.95, pitch: 16 / 6, floor: 2.6 } as const;

/** Which way every colonnade of a world runs, so that one runs on into the next. */
const colonnadeAxis = (seed: number): Axis => (hash(seed, 'colonnade') % 2 ? 'x' : 'z');

/** Points `step` or so apart along the straight legs through `corners`. */
const alongLegs = (corners: readonly Vec2[], step = 0.4): Vec2[] =>
    corners.slice(1).reduce<Vec2[]>(
        (points, to, leg) => {
            const from = corners[leg];
            const steps = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / step));
            for (let index = 1; index <= steps; index++)
                points.push([lerp(from[0], to[0], index / steps), lerp(from[1], to[1], index / steps)]);
            return points;
        },
        [corners[0]],
    );

/**
 * The long colonnade: fat white columns in two rows, logs over them and a roof of dark leaves on the logs, which goes on
 * from terrace to terrace as far as the hill does. Benches stand between the columns, all of them turned to the view.
 */
const colonnadeWalk: Archetype = {
    zone: 'cliffTerraces',
    label: 'The colonnade',
    weight: 3.2,
    relief: 'own',
    holdsOddities: false,
    build: (context) => {
        const { random, size, info } = context;
        const frame = axisFrame(colonnadeAxis(info.worldSeed));
        const middle = size / 2;
        const land = context.groundHeight.bind(context);
        const goesOn = (side: Side) =>
            info.edges[side].shape.kind === 'open' && info.edges[side].neighbor.archetype === info.record.archetype;
        // Level from one row of columns to the other, whatever the hill does along it.
        terraceGround(
            context,
            (point) => {
                const [along, across] = frame.axis === 'x' ? point : [point[1], point[0]];
                const off = Math.abs(across - middle);
                return (land(frame.point(along, middle)) - land(point)) * (1 - smoothstep(2.8, 5.6, off));
            },
            (side) => (side === frame.startSide || side === frame.endSide) && goesOn(side),
        );
        raiseCrags(context);

        // The ways in from its flanks come in between two columns.
        const entered = new Map<number, Set<number>>([
            [-1, new Set()],
            [1, new Set()],
        ]);
        frame.acrossSides.forEach((side, index) => {
            const entry = wayInAt(context, side);
            if (!entry) return;

            const way = index ? 1 : -1;
            const along = frame.axis === 'x' ? entry[0] : entry[1];
            const bay = clamp(Math.round(along / walk.pitch), 1, 5);
            entered.get(way)?.add(bay);
            const gate = frame.point(bay * walk.pitch, middle + way * (walk.half + 1.5));
            const points = alongLegs([entry, gate, frame.point(bay * walk.pitch, middle)]);
            for (const point of points) context.placement.reserveWay(rectAround(point, 0.95));
            layTerracePath(context, points.slice(0, -5));
        });

        const floor = alongLegs([frame.point(0, middle), frame.point(size, middle)], 0.5);
        for (const point of floor) context.placement.reserveWay(rectAround(point, 1.05));
        layEarth(context, 'conventPaving', floor, walk.floor);
        const ends = frame.axis === 'x' ? (['w', 'e'] as const) : (['n', 's'] as const);
        const first = goesOn(ends[0]) ? -1 : 0;
        const last = goesOn(ends[1]) ? 6 : 5;
        const pairAt = (index: number): readonly [Vec2, Vec2] => [
            frame.point((index + 0.5) * walk.pitch, middle - walk.half),
            frame.point((index + 0.5) * walk.pitch, middle + walk.half),
        ];
        for (let index = 0; index < 6; index++) raisePair(context, pairAt(index));
        // Each room draws the roof as far as the middle of the bay it shares with the next.
        roofColonnade(
            context,
            Array.from({ length: last - first + 1 }, (_, index) => {
                const at = first + index;
                const along = clamp((at + 0.5) * walk.pitch, 0, size);
                return [frame.point(along, middle - walk.half), frame.point(along, middle + walk.half)] as const;
            }),
            {
                leaves:
                    valueNoise(info.coordinates.x / 5, info.coordinates.z / 5, 77) > 0.25
                        ? 'bougainvillea'
                        : 'flowering',
            },
        );

        // The lower side of it has the view: benches face it, and the railing is on it.
        const downhill = land(frame.point(middle, middle + 6)) <= land(frame.point(middle, middle - 6)) ? 1 : -1;
        for (const way of [-1, 1] as const)
            for (let bay = 1; bay <= 5; bay++) {
                if (entered.get(way)?.has(bay)) continue;

                const [from, to] = [bay - 1, bay].map((index) => pairAt(index)[way > 0 ? 1 : 0]);
                const step = frame.point(0.36, 0);
                const [ax, az] = [from[0] + step[0], from[1] + step[1]];
                if (way === downhill) railBetween(context, [ax, az], [to[0] - step[0], to[1] - step[1]]);
                else if (random.chance(0.4)) {
                    const at: Vec2 = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
                    if (context.placement.claim(rectAround(at, 0.4)))
                        addClayPot(
                            context,
                            { position: at, turns: 0 },
                            { size: 0.3, tall: 0.7, leaves: flowersAt(context, at) },
                        );
                }
            }
        for (const bay of [1, 2, 3, 4, 5]) {
            const at = frame.point(bay * walk.pitch, middle + downhill * 0.9);
            if (entered.get(downhill)?.has(bay) || bay % 2 === 0) continue;

            addTerraceBench(context, { position: at, turns: frame.facingAcross(downhill), decay: 'whole' }, 1.6);
            context.placement.reserve(rectAround(at, 0.9));
        }
        if (!goesOn(ends[0]))
            for (const way of [-1, 1])
                addPottedOlive(context, { position: frame.point(0.75, middle + way * walk.half), turns: 0 });
        context.addSight(frame.point(middle, middle + downhill * 3), 2, 'wondrous');
        plantTerrace(context, 4, { lemon: 3, olive: 2, agave: 1.5, cypress: 1 });
        plantScrub(context, 26);
    },
};

/** The crag with the path up it, in metres: the ground it stands on, how far apart its turns lie and how high each one climbs. */
const crag = { half: 4.1, pitch: 1.85, rise: 1.15, legs: 4, shelf: 0.6, foot: 1.1 } as const;

/**
 * The winding path: a crag standing by itself on the terrace, and a path cut into the face of it, to one side and back and to
 * one side again, railed with poles all the way up. On top is a bench under two columns, and all of the coast.
 */
const windingPath: Archetype = {
    zone: 'cliffTerraces',
    label: 'The winding path',
    weight: 1.5,
    relief: 'own',
    holdsOddities: false,
    build: (context) => {
        const { random, size, mesh } = context;
        const middle = size / 2;
        const open = sides.filter((side) => wayInAt(context, side));
        const frame = axisFrameTowards(random.pick(open.length ? open : [...sides]));
        const hand = random.pick([1, -1]);
        const seed = random.integer(1, 1e6);
        const { half, pitch, rise, legs, shelf, foot } = crag;
        // In the crag's own frame `u` runs along its turns and `v` up its face, from the foot.
        const deep = legs * pitch + 1.7;
        const front = middle + deep / 2;
        const placeOf = (u: number, v: number): Vec2 => frame.point(front - v, middle + u * hand);
        const inFrame = ([x, z]: Vec2): Vec2 => {
            const [ox, oz] = placeOf(0, 0);
            const [ux, uz] = placeOf(1, 0);
            const [vx, vz] = placeOf(0, 1);
            const [dx, dz] = [x - ox, z - oz];
            return [dx * (ux - ox) + dz * (uz - oz), dx * (vx - ox) + dz * (vz - oz)];
        };
        const top = legs * rise;
        const land = context.groundHeight.bind(context);
        const heightAt = (leg: number, u: number): number => {
            if (leg >= legs) return top;
            if (leg < 0) return 0;

            const past = clamp((leg % 2 ? half - 0.9 - u : u + half - 0.9) / (half * 2 - 1.8), 0, 1);
            return (leg + past) * rise;
        };
        const form = (point: Vec2): number => {
            const [u, v] = inFrame(point);
            const [beside, before, behind] = [Math.abs(u) - half, -v, v - deep];
            const outside = Math.max(beside, before, behind);
            if (outside > foot) return 0;

            const at = clamp(v, 0, deep - 0.01);
            const leg = Math.min(legs, Math.floor(at / pitch));
            const within = leg < legs ? at / pitch - leg : 0;
            const side = clamp(u, -half, half);
            const height = lerp(heightAt(leg, side), heightAt(leg + 1, side), smoothstep(shelf, 1, within));
            const worn = outside > -0.1 ? valueNoise(point[0] / 1.3, point[1] / 1.3, seed) * 0.35 * height : 0;
            return (height - Math.max(0, worn)) * (1 - smoothstep(0, foot, outside));
        };
        const base = land([middle, middle]);
        terraceGround(
            context,
            (point) => {
                const [u, v] = inFrame(point);
                const near = 1 - smoothstep(0, 2.2, Math.max(Math.abs(u) - half, -v, v - deep));
                return (base - land(point)) * near + form(point);
            },
            () => false,
            [0.1, 1.6],
        );
        raiseCrags(context);

        // Rock wherever the ground is too steep for anything to lie on it.
        const step = size / 32;
        const steep = ([x, z]: Vec2): number => {
            const rises = [
                context.groundHeight([x + 0.25, z]) - context.groundHeight([x - 0.25, z]),
                context.groundHeight([x, z + 0.25]) - context.groundHeight([x, z - 0.25]),
            ];
            return Math.hypot(...rises) / 0.5;
        };
        for (let cell = 0; cell < 32 * 32; cell++) {
            const [x, z] = [(cell % 32) * step, Math.floor(cell / 32) * step];
            const corners: Vec2[] = [
                [x, z],
                [x + step, z],
                [x + step, z + step],
                [x, z + step],
            ];
            const covers = corners.map((corner) => smoothstep(0.35, 0.75, steep(corner)));
            if (covers.every((cover) => cover <= 0.02)) continue;

            const lifted = corners.map(([cx, cz]): Vec3 => [cx, context.groundHeight([cx, cz]) + 0.02, cz]);
            const [a, b, , d] = lifted;
            const normal: Vec3 = [-(b[1] - a[1]) / step, 1, -(d[1] - a[1]) / step];
            const length = Math.hypot(...normal);
            const facing = normal.map((each) => each / length) as Vec3;
            // Laid flat against whichever way the face looks most, so that its beds never stretch down it.
            const [repeatU, repeatV] = repeatMetersOf('cragPale');
            const isAcross = Math.abs(facing[0]) > Math.abs(facing[2]);
            const uvs = lifted.map(([px, py, pz]): Vec2 => [(isAcross ? pz : px) / repeatU, py / repeatV]);
            mesh.laidQuad(
                'cragPale',
                lifted as [Vec3, Vec3, Vec3, Vec3],
                [facing, facing, facing, facing],
                covers,
                uvs as [Vec2, Vec2, Vec2, Vec2],
            );
        }

        const lane = shelf * pitch * 0.5;
        const turnsAt = (leg: number): Vec2 => [
            (leg % 2 ? -1 : 1) * (half - 0.75),
            (leg + 0.5) * pitch + lane - pitch * 0.2,
        ];
        const corners: Vec2[] = [[-(half + 1.9), lane - 0.4]];
        for (let leg = 0; leg < legs; leg++) {
            const from = leg % 2 ? half - 0.75 : -(half - 0.75);
            corners.push([from, leg * pitch + lane], [-from, leg * pitch + lane]);
            corners.push(turnsAt(leg));
        }
        corners.push([0, legs * pitch + 0.8]);
        const climbs = alongLegs(corners.map(([u, v]) => placeOf(u, v)));
        for (const point of climbs) context.placement.reserveWay(rectAround(point, 0.5));
        layEarth(context, 'conventPaving', climbs, 0.52);
        for (let leg = 1; leg <= legs; leg++) {
            // Along the outer edge of each turn but where the path comes round into it.
            const from = leg % 2 ? -half + 0.15 : -half + 1.75;
            const to = leg % 2 ? half - 1.75 : half - 0.15;
            const v = leg * pitch - 0.12;
            const posts = Math.round((to - from) / 1.3);
            addPoleRail(
                context,
                Array.from({ length: posts + 1 }, (_, post) => placeOf(lerp(from, to, post / posts), v)),
            );
        }
        const edge = deep - 0.12;
        addPoleRail(
            context,
            alongLegs(
                [
                    placeOf(half - 0.12, legs * pitch + 0.1),
                    placeOf(half - 0.12, edge),
                    placeOf(-half + 0.12, edge),
                    placeOf(-half + 0.12, legs * pitch + 0.1),
                ],
                1.4,
            ),
        );
        const seat = placeOf(0, deep - 0.75);
        const [bx, bz] = placeOf(0, deep);
        addTerraceBench(
            context,
            { position: seat, turns: 0, decay: 'whole', pose: { yaw: Math.atan2(bx - seat[0], bz - seat[1]) } },
            1.6,
        );
        context.addSight(seat, 1.5, 'wondrous');

        // The ways in go round its foot.
        const ring: Vec2[] = [
            [-half - 1.9, -1.5],
            [half + 1.9, -1.5],
            [half + 1.9, deep + 1.6],
            [-half - 1.9, deep + 1.6],
            [-half - 1.9, -1.5],
        ];
        const round = alongLegs(
            ring.map(([u, v]) => {
                const [x, z] = placeOf(u, v);
                return [clamp(x, 1.5, size - 1.5), clamp(z, 1.5, size - 1.5)] as Vec2;
            }),
        );
        for (const point of round) context.placement.reserveWay(rectAround(point, 0.75));
        layEarth(context, 'conventPaving', round, 0.6);
        const ways = [round];
        for (const side of open) {
            const entry = wayInAt(context, side);
            if (!entry) continue;

            const near = round.reduce((best, point) =>
                Math.hypot(point[0] - entry[0], point[1] - entry[1]) <
                Math.hypot(best[0] - entry[0], best[1] - entry[1])
                    ? point
                    : best,
            );
            const points = alongLegs([entry, near]);
            for (const point of points) context.placement.reserveWay(rectAround(point, 0.75));
            layEarth(context, 'conventPaving', points, 0.7);
            ways.push(points);
        }
        for (const [index, points] of ways.entries())
            edgePath(
                context,
                points,
                (at) =>
                    ways.some(
                        (other, own) =>
                            own !== index && other.some(([px, pz]) => Math.hypot(px - at[0], pz - at[1]) < 0.75),
                    ),
                index ? 0.7 : 0.6,
            );
        // What has got a hold in the face of it.
        for (let tuft = 0; tuft < 34; tuft++) {
            const at = placeOf(random.range(-half - 0.5, half + 0.5), random.range(0, deep + 0.5));
            if (steep(at) < 0.8 || !context.isClear(rectAround(at, 0.25))) continue;

            const wide = random.range(0.2, 0.42);
            addLeafMass(
                context,
                random.pick(['olive', 'vine', 'flowering'] as const),
                [at[0], context.groundHeight(at) + 0.08, at[1]],
                { radii: [wide, wide * 0.7, wide], sprays: 16 },
            );
        }
        plantTerrace(context, 3, { cypress: 2, agave: 2, pine: 1 });
        plantScrub(context, 16);
    },
};

/** Four squares of ground between the paths that cross a garden, clear of the paths by `clear`. */
const quartersOf = ([x, z]: Vec2, size: number, clear: number): Rect[] =>
    [
        { x0: 1.5, z0: 1.5, x1: x - clear, z1: z - clear },
        { x0: x + clear, z0: 1.5, x1: size - 1.5, z1: z - clear },
        { x0: 1.5, z0: z + clear, x1: x - clear, z1: size - 1.5 },
        { x0: x + clear, z0: z + clear, x1: size - 1.5, z1: size - 1.5 },
    ].filter(({ x0, z0, x1, z1 }) => x1 - x0 > 3 && z1 - z0 > 3);

/** Chestnut poles set up over lemon trees, to carry the nets in winter: posts, and lighter poles lashed across them. */
const raisePoles = (context: ChunkContext, { x0, z0, x1, z1 }: Rect): void => {
    const { mesh, random } = context;
    const over = (x: number, z: number, up: number): Vec3 => [x, context.groundHeight([x, z]) + up, z];
    const columns = [x0, (x0 + x1) / 2, x1];
    const rows = [z0, (z0 + z1) / 2, z1];
    const height = 2.9;
    for (const x of columns)
        for (const z of rows) {
            const lean: Vec2 = [random.range(-0.08, 0.08), random.range(-0.08, 0.08)];
            const top = over(x, z, height);
            mesh.taperedTube(
                'chestnutPole',
                over(x, z, -0.2),
                [top[0] + lean[0], top[1], top[2] + lean[1]],
                [0.055, 0.04],
                6,
            );
            context.addCircleCollider([x, z], 0.07);
        }
    context.outOfReach(() => {
        for (const x of columns)
            mesh.taperedTube('chestnutPole', over(x, z0 - 0.4, height), over(x, z1 + 0.4, height), [0.05, 0.035], 6);
        for (let z = z0; z <= z1 + 0.01; z += (z1 - z0) / 5)
            mesh.taperedTube(
                'chestnutPole',
                over(x0 - 0.4, z, height + 0.08),
                over(x1 + 0.4, z, height + 0.08),
                [0.035, 0.022],
                5,
            );
    });
};

/**
 * The lemon garden: four plots where two paths cross, lemons under chestnut poles in most of them, and in one the friars'
 * vegetables in beds of wattle with nobody to eat them.
 */
const lemonTerrace: Archetype = {
    zone: 'cliffTerraces',
    label: 'The lemon garden',
    weight: 1.7,
    relief: 0.25,
    build: (context) => {
        const { random, size } = context;
        const hub = nearMiddle(context, 0.8);
        layTerraceWays(context, hub);
        const plots = quartersOf(hub, size, 1.3);
        const kitchen = random.integer(0, Math.max(0, plots.length - 1));
        for (const [index, plot] of plots.entries()) {
            const inner = expandRect(plot, -0.35);
            const [cx, cz] = rectCenter(inner);
            const wide = inner.x1 - inner.x0;
            if (index === kitchen) {
                context.flatten(rectAround([cx, cz], 1.9));
                for (const off of [-0.95, 0.95]) {
                    const at: Vec2 = [cx, cz + off];
                    if (context.placement.claim(rectAround(at, Math.min(wide / 2, 1.6), 0.68)))
                        addWattleBed(context, { position: at, turns: 0, decay: 'whole' }, [Math.min(wide, 3.1), 1.25]);
                }
                continue;
            }
            const stand = { x0: cx - 1.5, z0: cz - 1.5, x1: cx + 1.5, z1: cz + 1.5 };
            if (!context.placement.claim(expandRect(stand, 0.1))) {
                const at: Vec2 = [cx, cz];
                if (context.placement.claim(rectAround(at, 0.9)))
                    addLemonTree(context, { position: at, turns: 0 }, random.range(2.3, 2.7));
                continue;
            }
            raisePoles(context, stand);
            for (const [dx, dz] of [
                [-0.72, -0.72],
                [0.78, -0.66],
                [-0.7, 0.76],
                [0.72, 0.72],
            ])
                addLemonTree(
                    context,
                    { position: [cx + dx, cz + dz], turns: 0, pose: askew(random, 1.5) },
                    random.range(2.1, 2.6),
                );
        }
        const jar: Vec2 = [hub[0] + 1.75, hub[1] + 1.75];
        if (context.placement.claim(rectAround(jar, 0.45), { ignoreCorners: true }))
            addOilJar(context, { position: jar, turns: 0 }, 1.05);
        plantTerrace(context, 2, { agave: 2, olive: 1 });
        plantScrub(context, 18);
    },
};

/** A roof of split cane on four dark posts over a deck, the light coming through it in stripes. */
export const raiseCaneRoof = (context: ChunkContext, { x0, z0, x1, z1 }: Rect, floor: number): void => {
    const { mesh, random } = context;
    const top = floor + 2.5;
    for (const x of [x0, x1])
        for (const z of [z0, z1]) {
            mesh.box('charredWood', [x - 0.07, floor - 0.4, z - 0.07], [x + 0.07, top, z + 0.07]);
            context.addCircleCollider([x, z], 0.1);
        }
    context.outOfReach(() => {
        for (const z of [z0, z1])
            mesh.box('charredWood', [x0 - 0.35, top, z - 0.06], [x1 + 0.35, top + 0.16, z + 0.06]);
        for (const x of [x0, (x0 + x1) / 2, x1])
            mesh.box('charredWood', [x - 0.05, top + 0.16, z0 - 0.35], [x + 0.05, top + 0.28, z1 + 0.35]);
        for (let z = z0 - 0.32; z < z1 + 0.32; z += 0.062) {
            const sag = random.range(-0.012, 0.012);
            mesh.tube('splitCane', [x0 - 0.42, top + 0.31 + sag, z], [x1 + 0.42, top + 0.31 - sag, z], 0.02, 4);
        }
    });
};

/**
 * The deck: boards over the drop under a roof of cane, one round table painted with lemons and two chairs of rope. One of the
 * chairs has been turned to the sea, and a book or a cup is still where somebody left it.
 */
const caneDeck: Archetype = {
    zone: 'cliffTerraces',
    label: 'The deck under the cane',
    weight: 1.5,
    relief: 0.25,
    build: (context) => {
        const { random, size, mesh } = context;
        const land = context.groundHeight.bind(context);
        // It looks out over whichever side of the terrace lies lowest.
        const out: Vec2 = [land([2, 8]) - land([14, 8]), land([8, 2]) - land([8, 14])];
        const length = Math.hypot(...out) || 1;
        const facing: Vec2 = length > 0.05 ? [out[0] / length, out[1] / length] : [0, 1];
        const at: Vec2 = [size / 2 + facing[0] * 2.2, size / 2 + facing[1] * 2.2];
        const hub: Vec2 = [size / 2 - facing[0] * 2.4, size / 2 - facing[1] * 2.4];
        const deck = rectAround(at, 2);
        context.flatten(expandRect(deck, 0.8));
        layTerraceWays(context, hub, { paved: deck });
        if (!claimAcrossWays(context, deck, { round: 0.9 })) return;

        const floor = land(at) + 0.16;
        for (let x = deck.x0; x < deck.x1 - 0.01; x += 0.16)
            mesh.box('hotelDoorMahogany', [x + 0.012, floor - 0.12, deck.z0], [x + 0.148, floor, deck.z1], ['bottom']);
        context.addFloorRegion(deck, floor);
        context.standOn(
            [
                [deck.x0, deck.z0],
                [deck.x1, deck.z0],
                [deck.x1, deck.z1],
                [deck.x0, deck.z1],
            ],
            floor,
        );
        raiseCaneRoof(context, expandRect(deck, -0.12), floor);
        const table: Vec2 = [at[0] + facing[0] * 0.55, at[1] + facing[1] * 0.55];
        addLemonTable(context, { position: table, turns: 0 }, 0.5);
        const aside: Vec2 = [-facing[1], facing[0]];
        for (const [index, way] of [-1, 1].entries()) {
            const position: Vec2 = [
                at[0] - facing[0] * 0.72 + aside[0] * way * 0.78,
                at[1] - facing[1] * 0.72 + aside[1] * way * 0.78,
            ];
            const toward: Vec2 = index ? facing : [facing[0] - aside[0] * way * 0.6, facing[1] - aside[1] * way * 0.6];
            addRopeChair(context, {
                position,
                turns: 0,
                decay: 'whole',
                pose: { yaw: yawToward([-toward[0], -toward[1]]) + random.range(-0.12, 0.12) },
            });
        }
        context.addSight([at[0] + facing[0] * 3.5, at[1] + facing[1] * 3.5], 2, 'wondrous');
        plantTerrace(context, 6, { dragon: 1.6, cypress: 2, agave: 2, lemon: 1.5, pine: 0.8 });
        plantScrub(context, 34);
    },
};

/** How much of the wall of the ruin still stands at a point along it, falling away to one end in steps like a broken tooth. */
export const raggedEdge =
    (seed: number, high: number, low: number, long: number) =>
    (along: number): number => {
        const t = clamp(along / long, 0, 1);
        return (
            lerp(high, low, smoothstep(0.3, 0.95, t)) +
            0.55 * valueNoise(along / 0.7, 0.5, seed) +
            0.3 * valueNoise(along / 0.27, 3.5, seed)
        );
    };

/** What the arches of the convent's first cloister are now: a wall to sit against. */
const ruinedCloister: Archetype = {
    zone: 'cliffTerraces',
    label: 'The ruined cloister',
    weight: 2,
    relief: 0.25,
    holdsOddities: false,
    build: (context) => {
        const { random, size, mesh } = context;
        const frame: AxisFrame = axisFrame(random.pick(['x', 'z'] as const));
        const bays = 8;
        const long = bays * arcadePitch;
        const start = (size - long) / 2;
        const across = random.pick([5.2, size - 5.2]);
        const toward = across < size / 2 ? 1 : -1;
        const court = frame.rect([2, size - 2], [size / 2 - 3.6 + toward * 1.2, size / 2 + 3.6 + toward * 1.2]);
        context.flatten(expandRect(court, 0.6));
        const middle = frame.point(size / 2, size / 2 + toward * 0.8);
        layTerraceWays(context, middle, { paved: court });
        mesh.level('conventPaving', court, context.groundHeight(middle) + 0.02);
        context.keptClear.push(court);

        const door = random.integer(3, 4);
        const [x, z] = frame.point(start, across);
        // Its own x runs along the wall, whichever way the wall lies.
        addInterlacedArcade(
            context,
            { position: [x, z], turns: frame.axis === 'x' ? 0 : 3, elevation: context.groundHeight([x, z]) },
            {
                bays,
                ways: [door, door + 1],
                top: 8.4,
                left: raggedEdge(random.integer(1, 1e6), 7.6, 2.4, long),
                strung: 1,
            },
        );
        context.placement.reserve(frame.rect([start - 0.4, start + long + 0.4], [across - 0.5, across + 0.5]));

        const sitting = frame.point(size / 2 + random.pick([-2.4, 2.4]), size / 2 + toward * 2.3);
        if (claimAcrossWays(context, rectAround(sitting, 1.75), { round: 0.6 })) {
            addPergola(context, sitting, [2.35, 2.2], 'flowering');
            addTeakTable(context, { position: sitting, turns: 0 }, 0.55);
            const chairs: [Vec2, 1 | 2 | 3][] = [
                [[0, -1.3], 3],
                [[1.35, 0], 1],
                [[-1.35, 0], 1],
            ];
            for (const [[dx, dz], seats] of chairs) {
                const turned = frame.point(dx, dz * toward);
                addTeakSofa(
                    context,
                    {
                        position: [sitting[0] + turned[0], sitting[1] + turned[1]],
                        turns: 0,
                        decay: 'whole',
                        pose: { yaw: Math.atan2(-turned[0], -turned[1]) + random.range(-0.08, 0.08) },
                    },
                    seats,
                );
            }
        }
        for (const [along, off] of [
            [start + long - 0.6, 1.4],
            [start + long + 0.4, -1.1],
        ]) {
            const at = frame.point(clamp(along, 1.4, size - 1.4), across + off * toward);
            if (context.placement.claim(rectAround(at, 0.7))) {
                if (random.chance(0.5)) addRubbleHeap(context, at, 0.7);
                else addFallenDrum(context, { position: at, turns: random.pick([0, 1]) }, 1.1);
            }
        }
        context.addSight(frame.point(size / 2, across), 3, 'wondrous');
        plantTerrace(context, 3, { cypress: 2, olive: 1, agave: 1.4 });
        plantScrub(context, 22);
    },
};

/**
 * The hot pool: one long basin of steaming water at the very end of the terrace, what is left of an arcade standing along
 * the far side of it, and a row of loungers all alike with a towel to each.
 */
const steamingTerrace: Archetype = {
    zone: 'cliffTerraces',
    label: 'The hot pool',
    weight: 1.6,
    relief: 0.25,
    holdsOddities: false,
    build: (context) => {
        const { random, size, mesh } = context;
        const frame = axisFrame(random.pick(['x', 'z'] as const));
        const toward = random.pick([1, -1] as const);
        const middle = size / 2;
        const deck = frame.rect([1.8, size - 1.8], [2.4, size - 2.4]);
        context.flatten(expandRect(deck, 0.4));
        const hub = frame.point(middle, middle - toward * 1.4);
        const paving = frame.rect([2.2, size - 2.2], [middle - 5, middle + 5]);
        layTerraceWays(context, hub, { paved: paving });
        const level = context.groundHeight([middle, middle]);
        const near = middle + toward * 0.6;
        const far = middle + toward * 3.6;
        const pool = frame.rect([3, size - 3], [Math.min(near, far), Math.max(near, far)]);
        const rim = expandRect(pool, 0.4);
        for (const strip of [
            { ...paving, z1: rim.z0 },
            { ...paving, z0: rim.z1 },
            { ...paving, z0: rim.z0, z1: rim.z1, x1: rim.x0 },
            { ...paving, z0: rim.z0, z1: rim.z1, x0: rim.x1 },
        ])
            mesh.level('conventPaving', strip, level + 0.075);
        context.keptClear.push(paving);
        addPool(context, pool, {
            depth: 1.15,
            stepsFrom: toward > 0 ? frame.acrossSides[0] : frame.acrossSides[1],
            finish: { water: 'hotSpringWater', tile: 'pebblePool', coping: 'limestone' },
        });
        const bays = 7;
        const long = bays * arcadePitch;
        const [x, z] = frame.point((size - long) / 2, far + toward * 1);
        addInterlacedArcade(
            context,
            { position: [x, z], turns: frame.axis === 'x' ? 0 : 3, elevation: level },
            { bays, left: raggedEdge(random.integer(1, 1e6), 6.8, 1.6, long), strung: 1 },
        );
        context.placement.reserve(
            frame.rect(
                [(size - long) / 2 - 0.3, (size + long) / 2 + 0.3],
                [far + toward * 1 - 0.4, far + toward * 1 + 0.4],
            ),
        );
        for (let seat = 0; seat < 4; seat++) {
            const at = frame.point(3.6 + seat * 2.9, middle - toward * 0.95);
            if (Math.abs(3.6 + seat * 2.9 - middle) < 1.3 || !context.placement.claim(rectAround(at, 0.95))) continue;

            addLounger(context, { position: at, turns: frame.facingAcross(toward), decay: 'whole' });
        }
        context.addSight(frame.point(middle, far), 2.5, 'wondrous');
        plantTerrace(context, 3, { agave: 2, cypress: 1.4, lemon: 1 });
        plantScrub(context, 20);
    },
};

/** The chapel by the path: white, no bigger than a room, a bell over its door and the door open on candles. */
const waysideChapel: Archetype = {
    zone: 'cliffTerraces',
    label: 'The chapel by the path',
    weight: 1.4,
    relief: 0.25,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrameTowards(random.pick(sides));
        const middle = size / 2;
        const at = frame.point(middle - 1.7, middle);
        const chapel = frame.rect(
            [middle - 1.7 - chapelSize.deep / 2, middle - 1.7 + chapelSize.deep / 2],
            [middle - chapelSize.wide / 2, middle + chapelSize.wide / 2],
        );
        context.flatten(expandRect(chapel, 1));
        const hub = frame.point(middle + 3.2, middle);
        layTerraceWays(context, hub);
        if (!claimAcrossWays(context, chapel, { round: 0.8 })) return;

        context.keptClear.push(chapel);
        addWaysideChapel(context, { position: at, turns: frame.facingAlong(1), elevation: context.groundHeight(at) });
        for (const side of [-1, 1]) {
            const pot = frame.point(middle + 1.75, middle + side * 1.35);
            addClayPot(
                context,
                { position: pot, turns: 0 },
                { size: 0.24, tall: 0.42, leaves: flowersAt(context, pot) },
            );
        }
        const seat = frame.point(middle + 3.4, middle + 3);
        if (context.placement.claim(rectAround(seat, 0.9)))
            addTerraceBench(context, { position: seat, turns: frame.facingAcross(-1) }, 1.5);
        context.addSight(at, 2.4, 'wondrous');
        plantTerrace(context, 5, { cypress: 4, olive: 1.5, agave: 1 });
        plantScrub(context, 24);
    },
};

export const cliffTerraceArchetypes = {
    colonnadeWalk,
    windingPath,
    lemonTerrace,
    caneDeck,
    ruinedCloister,
    steamingTerrace,
    waysideChapel,
} satisfies Record<string, Archetype>;
