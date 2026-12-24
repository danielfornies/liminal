import type { ChunkContext } from '../../construction/ChunkContext';
import { addBrazier, addGranaryJar } from '../../construction/props/amberProps';
import { addLadder } from '../../construction/props/rockProps';
import { addBucket } from '../../construction/props/saunaProps';
import { above, ellipsoid, roundCone, type Solid, smoothUnion } from '../../construction/sculpt/sdf';
import { rectAround, rectOf } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';
import { randomTurns } from './recipes';
import { claimClear } from './schoolKit';

/** How far apart the middles of the two feet stand, and how far one stands before the other. */
const stance = { apart: 5, stride: 1.8 };

/** The toes, from the great one out: how far to the side, how far forward, and how thick. */
const toes: readonly { aside: number; forward: number; thick: number }[] = [
    { aside: -0.82, forward: 4.15, thick: 0.62 },
    { aside: -0.1, forward: 4.3, thick: 0.44 },
    { aside: 0.42, forward: 4.05, thick: 0.4 },
    { aside: 0.86, forward: 3.7, thick: 0.36 },
    { aside: 1.24, forward: 3.25, thick: 0.34 },
];

/**
 * A bare right foot nine paces long with the shin over it, its heel behind the origin and its toes toward +z, cut
 * off flat where it stands on the floor.
 */
const footOf = (height: number): Solid =>
    above(
        smoothUnion(
            0.55,
            // The heel and the ankle over it, the calf swelling as it goes up out of the room.
            ellipsoid([0, 0.55, -0.75], [0.95, 0.95, 1.05]),
            roundCone([0, 1.2, -0.35], [0, 4.2, -0.35], 1, 0.98),
            roundCone([0, 4.2, -0.35], [0, height, -0.75], 0.98, 1.85),
            // The arch: high at the instep, falling to the ball of the foot.
            roundCone([-0.1, 1.55, 0.25], [-0.2, 0.62, 2.7], 0.95, 0.72),
            roundCone([0.35, 0.8, 0.2], [0.75, 0.42, 2.55], 0.75, 0.52),
            ellipsoid([-0.6, 0.45, 2.85], [0.85, 0.62, 0.85]),
            ellipsoid([-1, 1.75, -0.4], [0.4, 0.5, 0.5]),
            ellipsoid([1, 1.55, -0.55], [0.38, 0.48, 0.48]),
            smoothUnion(
                0.12,
                ...toes.flatMap(({ aside, forward, thick }): Solid[] => {
                    const knuckle: Vec3 = [aside, thick * 1.25, forward - 0.75];
                    return [
                        roundCone([aside * 0.92, 0.6, 2.6], knuckle, thick * 0.95, thick * 0.92),
                        roundCone(knuckle, [aside * 1.02, thick * 0.82, forward], thick * 0.92, thick),
                    ];
                }),
            ),
        ),
        0,
    );

/** One foot set down, `mirrored` for the left, with its nails and what keeps a walker out of it. */
const standingFoot = (context: ChunkContext, position: Vec2, mirrored: boolean): void => {
    const { mesh, ceilingHeight } = context;
    const height = ceilingHeight + 0.4;
    const hand = mirrored ? -1 : 1;
    context.withFrame({ position, turns: 0 }, () => {
        mesh.sculpture('amberStone', `colossus:foot:${mirrored}:${height.toFixed(1)}`, 0.17, () => {
            const solid = footOf(height);
            const [[x0, y0, z0], [x1, y1, z1]] = solid.bounds;
            return mirrored
                ? {
                      field: (x, y, z) => solid.field(-x, y, z),
                      bounds: [
                          [-x1, y0, z0],
                          [-x0, y1, z1],
                      ],
                  }
                : solid;
        });
        for (const { aside, forward, thick } of toes)
            mesh.ellipsoid(
                'amberClayPale',
                [hand * aside * 1.02, thick * 1.42, forward + thick * 0.42],
                [thick * 0.62, thick * 0.3, thick * 0.55],
                [0, 0.8, 0.6],
                0,
                10,
            );
        context.addPolygonCollider(
            [
                [-1.35, -1.75],
                [1.35, -1.75],
                [1.45, 1],
                [1.7, 3.5],
                [0.8, 4.85],
                [-1.5, 4.85],
                [-1.5, 1],
            ].map(([x, z]): Vec2 => [hand * x, z]),
        );
    });
};

/**
 * What somebody washing the feet left when they stopped: a ladder against an ankle, a bucket, and jars and cold
 * braziers set round the toes. Drawn in the frame the feet stand in.
 */
const washersThings = (context: ChunkContext, ankle: Vec2, hands: readonly Vec2[]): void => {
    const { random, mesh } = context;
    const free = (position: Vec2, reach: number) =>
        claimClear(context, mesh.toChunkRect(rectAround(position, reach)), 0.2);
    const foot: Vec2 = [ankle[0] + 1.75, ankle[1] - 0.35];
    if (free(foot, 0.45)) {
        addLadder(context, { position: foot, turns: 0, pose: { yaw: Math.PI / 2 } }, 4.8);
        const bucket: Vec2 = [foot[0] + 0.5, foot[1] + 0.8];
        if (free(bucket, 0.25)) addBucket(context, { position: bucket, turns: 0 });
    }
    for (const [x, z] of hands) if (free([x, z], 0.5)) addBrazier(context, { position: [x, z], turns: 0 });
    for (let jar = random.integer(4, 7); jar > 0; jar--) {
        const position: Vec2 = [random.range(-6.6, 6.6), random.range(-6.6, 6.6)];
        if (free(position, 0.5)) addGranaryJar(context, { position, turns: 0 }, random.range(0.7, 1.2));
    }
};

/**
 * The feet of somebody too tall for the hall: bare stone toes as high as a person, ankles like towers, and shins that
 * go up through the ceiling and do not come back. A ladder leans on one ankle, where they were being washed.
 */
const colossusFeet: Archetype = {
    zone: 'amberHalls',
    label: 'Feet of the colossus',
    weight: 1.5,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, random, mesh } = context;
        context.fitsItsCeiling = true;
        const centre: Vec2 = [size / 2, size / 2];
        const stride = random.chance(0.5) ? stance.stride : -stance.stride;
        const [left, right] = [-1, 1].map((hand): Vec2 => [(hand * stance.apart) / 2, -1.6 + (hand * stride) / 2]);
        context.withFrame({ position: centre, turns: randomTurns(random) }, () => {
            for (const [x, z] of [left, right])
                context.placement.reserve(mesh.toChunkRect(rectOf(x - 1.75, z - 1.8, x + 1.75, z + 4.9)));
            standingFoot(context, left, true);
            standingFoot(context, right, false);
            washersThings(context, right, [
                [0, 5.9],
                [-5.2, 4],
                [5.2, 4],
            ]);
        });
        context.addDownlight([size / 2, context.ceilingHeight - 0.2, size / 2], 7, 0, {
            color: 0xffc77a,
            candela: 60,
            behavior: steadyLight,
        });
    },
};

export const colossusFeetArchetypes = { colossusFeet } satisfies Record<string, Archetype>;
