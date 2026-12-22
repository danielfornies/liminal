import type { ChunkContext } from '../../construction/ChunkContext';
import { buildSweep } from '../../construction/elements/sweep';
import {
    addBeam,
    addLedDots,
    addSmokeBank,
    addStrobe,
    addVelvetRope,
    addWatcher,
    clubBlink,
} from '../../construction/props/clubProps';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';
import { innerRect, lowerCeiling } from './cityRecipes';
import { headingTo, hysteriaOf, perhapsFused, pressIn } from './clubCrowd';
import { preferredAxis, type Trail } from './recipes';
import { add, bays, curve, discField, keptIn, mouthsOf, tubeField, unionOf } from './sweeps';

/**
 * The club's rooms packed with people: ways cut through black mass, low and winding, with a crowd down both
 * sides of each and what is left between them a body wide. The crush, the circle the crowd leaves you to cross
 * alone, and the queue that looks you over on the way in.
 */

/** How often one of these rooms' ceilings comes down to a hand or two over the head. */
const crushingOdds = 0.5;

/** Somewhere near the middle of the room, for its ways to meet. */
const hubOf = ({ random, size }: ChunkContext, wander: number): Vec2 => [
    size / 2 + random.range(-wander, wander),
    size / 2 + random.range(-wander, wander),
];

/**
 * Fills the room with black mass but for a winding way from each opening to `hub`, `half` metres either side of
 * its middle, and a round hall `hall` metres in radius where they meet, up to `ceiling`: only as much floor as
 * the crowd fills, so nobody can step out of it. Two such rooms side by side meet at one mouth.
 */
const cutWays = (
    context: ChunkContext,
    hub: Vec2,
    { half, hall, ceiling }: { half: number; hall: number; ceiling: number },
): Trail[] => {
    const { random } = context;
    const mouths = mouthsOf(context);
    const trails = mouths.map(({ side, entry, inward }): Trail => {
        const reach = add(entry, inward, 3.4);
        const wander = random.range(-2.4, 2.4);
        const middle: Vec2 = [
            (reach[0] + hub[0]) / 2 + inward[1] * wander,
            (reach[1] + hub[1]) / 2 + inward[0] * wander,
        ];
        return { side, points: curve(add(entry, inward, -0.4), keptIn(reach, half), keptIn(middle, half), hub, 0.4) };
    });
    const ways = trails.map(({ points }) =>
        tubeField(
            points,
            points.map(() => half),
        ),
    );
    const finish = { lower: 'clubBlack', upper: 'clubBlack', wainscot: 0 } as const;
    buildSweep(context, unionOf([discField(hub, hall), ...ways, ...bays(mouths)], 1), finish, ceiling);
    // Whatever goes in before the crowd keeps out of the ways.
    for (const { points } of trails) for (const point of points) context.placement.reserve(rectAround(point, 0.3));
    return trails;
};

/** Strobes on a ceiling at `height` that chase one another in along every way, as many as `most`. */
const chaseStrobes = (context: ChunkContext, trails: readonly Trail[], height: number, most: number): void => {
    let strobes = 0;
    for (const { points } of trails)
        for (let index = 3; index < points.length && strobes < most; index += 4) {
            const [x, z] = points[index];
            addStrobe(context, [x, height, z], clubBlink(strobes, 8, 0.9, 0.08), { lit: strobes % 3 === 0 });
            strobes++;
        }
};

/**
 * The crush: a low black room under a ceiling of LED dots, people from wall to wall. All that is left is a way
 * a body wide from each door to the middle, and nearly everyone along it has turned to look at whoever is
 * pushing past. Strobes chase overhead down every way, and a red lamp beats at the middle.
 */
const crush: Archetype = {
    zone: 'club',
    label: 'The crush',
    weight: 2.3,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const ceiling = lowerCeiling(context, 2.6, crushingOdds);
        const hub = hubOf(context, 2);
        const trails = cutWays(context, hub, { half: 1.45, hall: 2.1, ceiling });
        const fused = perhapsFused(context, rectAround(hub, 5), hub);
        pressIn(
            context,
            innerRect(context, 0.45),
            { trails },
            { most: 74 - fused * 8, front: 22, watching: 0.7, strange: hysteriaOf(context) * 0.35 },
        );
        chaseStrobes(context, trails, ceiling - 0.05, 10);
        addLedDots(context, innerRect(context, 0.6), ceiling - 0.02, preferredAxis(context), [0.6, 0.24]);
        context.addLight([hub[0], ceiling - 0.4, hub[1]], {
            color: 0xff1a50,
            candela: 8,
            behavior: { kind: 'pulse', periodSeconds: 0.47, minimum: 0.2 },
        });
        addSmokeBank(context, innerRect(context, 0.4), [1.2, 2.1]);
    },
};

/**
 * The circle: the crowd has drawn back and left a ring of bare floor under one hard white light, and everyone
 * round it faces in. Every way through the room crosses the middle of it. No one in it is dancing.
 */
const circle: Archetype = {
    zone: 'club',
    label: 'The circle',
    weight: 1.8,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random } = context;
        const ceiling = lowerCeiling(context, 3);
        const hub = hubOf(context, 0.8);
        const radius = random.range(1.9, 2.5);
        const trails = cutWays(context, hub, { half: 1.35, hall: radius + 2.2, ceiling });
        context.placement.reserve(rectAround(hub, radius * 0.7));
        pressIn(
            context,
            innerRect(context, 0.45),
            { trails, clearing: { centre: hub, radius } },
            { most: 76, front: 24, watching: 1, focus: hub },
        );
        context.mesh.cylinder('clubTruss', hub, 0.14, [ceiling - 0.22, ceiling], { segments: 10 });
        addBeam(context, [hub[0], ceiling - 0.2, hub[1]], [hub[0], 0, hub[1]], [0.12, radius * 0.8], 'beamWhite', {
            sides: 14,
            fade: 0.35,
        });
        context.addLight([hub[0], ceiling - 0.35, hub[1]], { color: 0xf4f0ff, candela: 26, behavior: steadyLight });
        addSmokeBank(context, innerRect(context, 0.4), [2.2]);
    },
};

/** How far to each side of the queue's way its ropes run. */
const ropeOffset = 0.78;

/** Velvet ropes either side of every way, broken where another way crosses. */
const ropeTheWays = (context: ChunkContext, trails: readonly Trail[]): void => {
    const points = trails.flatMap((trail) => trail.points);
    const clear = ([x, z]: Vec2) => points.every((point) => Math.hypot(point[0] - x, point[1] - z) > ropeOffset - 0.08);
    const stride = 4;
    for (const trail of trails)
        for (let index = 3; index + stride < trail.points.length; index += stride)
            for (const side of [-1, 1]) {
                const beside = (at: number): Vec2 => {
                    const [previous, next] = [
                        trail.points[at - 1],
                        trail.points[Math.min(at + 1, trail.points.length - 1)],
                    ];
                    const [dx, dz] = [next[0] - previous[0], next[1] - previous[1]];
                    const length = Math.hypot(dx, dz) || 1;
                    const [x, z] = trail.points[at];
                    return [x - (dz / length) * side * ropeOffset, z + (dx / length) * side * ropeOffset];
                };
                const [from, to] = [beside(index), beside(index + stride)];
                const middle: Vec2 = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
                if ([from, to, middle].every(clear)) addVelvetRope(context, from, to);
            }
};

/**
 * The queue: a roped way from every door under a hard strip of light, and behind the ropes everyone who is
 * already in, looking whoever comes along it up and down. Where the ways meet, the two on the door stand a
 * head taller than anyone, arms folded, pointing you out.
 */
const queue: Archetype = {
    zone: 'club',
    label: 'The queue',
    weight: 1.6,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random } = context;
        const ceiling = lowerCeiling(context, 3, crushingOdds);
        const hub = hubOf(context, 1.2);
        const trails = cutWays(context, hub, { half: 1.9, hall: 2.8, ceiling });
        ropeTheWays(context, trails);
        // The two on the door stand at the first of the middle's corners no way runs through.
        const corners = random.shuffle([-1, 1].flatMap((dx) => [-1, 1].map((dz): Vec2 => [dx, dz])));
        const berth = (at: Vec2) =>
            Math.min(...trails.flatMap(({ points }) => points.map(([x, z]) => Math.hypot(x - at[0], z - at[1]))));
        const corner = corners.sort((a, b) => berth(add(hub, b, 1.4)) - berth(add(hub, a, 1.4)))[0];
        for (const [along, pose] of [
            [-0.4, 'armsCrossed'],
            [0.4, 'pointing'],
        ] as const) {
            const position = add(add(hub, corner, 1.4), [corner[1], -corner[0]], along);
            if (berth(position) < 0.9 || !context.placement.claim(rectAround(position, 0.25))) continue;

            const yaw = headingTo(position, hub);
            addWatcher(context, { position, turns: 0, pose: { yaw, scale: 1.14 } }, pose, 'loose');
        }
        pressIn(context, innerRect(context, 0.45), { trails }, { most: 56, front: 20, watching: 0.95, berth: 0.32 });
        for (const { points } of trails) {
            const [x, z] = points[Math.floor(points.length / 2)];
            context.mesh.box('tube', [x - 0.6, ceiling - 0.05, z - 0.03], [x + 0.6, ceiling - 0.02, z + 0.03]);
            context.addLight([x, ceiling - 0.4, z], { color: 0xe8f0ff, candela: 9, behavior: { kind: 'buzz' } });
        }
    },
};

export const clubCrushArchetypes = {
    clubCrush: crush,
    clubCircle: circle,
    clubQueue: queue,
} satisfies Record<string, Archetype>;
