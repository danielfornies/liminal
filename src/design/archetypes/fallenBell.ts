import type { ChunkContext } from '../../construction/ChunkContext';
import { polar } from '../../construction/elements/organic';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { deadTrees, layRow, plantYews } from './cemeteryKit';
import { claimAcrossWays, layTrails } from './recipes';

/** The bell from its lip up: radius and height, as a founder draws it. */
const profile: readonly Vec2[] = [
    [3.35, -0.5],
    [3.3, 0],
    [3.02, 0.5],
    [2.74, 1.3],
    [2.52, 2.4],
    [2.36, 3.5],
    [2.12, 4.3],
    [1.5, 4.85],
    [0, 5.05],
];
const thickness = 0.2;

/** Half the angle the crack is open at the profile's point `row`: wide enough to walk in at its foot, shut at the shoulder. */
const crackAt = (row: number): number => [0.37, 0.36, 0.33, 0.34, 0.22, 0.17, 0.05, 0, 0][row];

/** One skin of the bell, inside or outside, from one lip of the crack round to the other. */
const skin = (context: ChunkContext, centre: Vec2, crack: number, inside: boolean): void => {
    const { mesh } = context;
    const segments = 36;
    const shrink = inside ? thickness : 0;
    const point = (row: number, segment: number): Vec3 => {
        const half = crackAt(row);
        const angle = crack + half + (segment / segments) * (Math.PI * 2 - 2 * half);
        const [radius, height] = profile[row];
        const [x, z] = polar(centre, angle, Math.max(0, radius - shrink));
        return [x, height - (row > 6 ? shrink : 0), z];
    };
    const normal = (row: number, segment: number): Vec3 => {
        const [below, above] = [profile[Math.max(0, row - 1)], profile[Math.min(profile.length - 1, row + 1)]];
        const [run, rise] = [above[0] - below[0], above[1] - below[1]];
        const length = Math.hypot(run, rise);
        const half = crackAt(row);
        const angle = crack + half + (segment / segments) * (Math.PI * 2 - 2 * half);
        const way = inside ? -1 : 1;
        return [
            (Math.cos(angle) * rise * way) / length,
            (-run * way) / length,
            (Math.sin(angle) * rise * way) / length,
        ];
    };
    for (let row = 0; row + 1 < profile.length; row++)
        for (let segment = 0; segment < segments; segment++) {
            const corners: [number, number][] = [
                [row, segment],
                [row, segment + 1],
                [row + 1, segment + 1],
                [row + 1, segment],
            ];
            const [a, b, c, d] = corners.map(([r, s]) => point(r, s));
            const [na, nb, nc, nd] = corners.map(([r, s]) => normal(r, s));
            mesh.smoothQuad(inside ? 'bronze' : 'verdigris', [a, b, c, d], [na, nb, nc, nd]);
        }
};

/** The broken edges of the crack, bright metal between the two skins. */
const brokenEdges = (context: ChunkContext, centre: Vec2, crack: number): void => {
    for (const side of [-1, 1])
        for (let row = 0; row < 6; row++) {
            const at = (level: number, shrink: number): Vec3 => {
                const [x, z] = polar(centre, crack + side * crackAt(level), profile[level][0] - shrink);
                return [x, profile[level][1], z];
            };
            context.mesh.quad(
                'bronzeBright',
                [at(row, 0), at(row, thickness), at(row + 1, thickness), at(row + 1, 0)],
                [Math.sin(crack) * side, 0, -Math.cos(crack) * side],
            );
        }
};

/** The bell where it fell: its two skins, raised bands round it, and the stubs of the loops it once hung by. */
const greatBell = (context: ChunkContext, centre: Vec2, crack: number): void => {
    const { mesh } = context;
    const [x, z] = centre;
    skin(context, centre, crack, false);
    skin(context, centre, crack, true);
    brokenEdges(context, centre, crack);
    // Bands stand proud of the metal, broken where it is.
    for (const row of [2, 5]) {
        const [radius, height] = profile[row];
        const half = crackAt(row) + 0.02;
        const parts = 30;
        for (let part = 0; part < parts; part++) {
            const [from, to] = [part, part + 1].map((step): Vec3 => {
                const [a, b] = polar(centre, crack + half + (step / parts) * (Math.PI * 2 - 2 * half), radius + 0.03);
                return [a, height, b];
            });
            mesh.tube('verdigris', from, to, 0.07, 5);
        }
    }
    for (let loop = 0; loop < 3; loop++)
        mesh.torus('verdigris', [x, 5.15, z], 0.42, 0.13, {
            axis: loop % 2 ? 'x' : 'z',
            arc: Math.PI,
        });
    const wall = 22;
    const half = crackAt(1);
    for (let part = 0; part < wall; part++) {
        const [from, to] = [part, part + 1].map((step) =>
            polar(centre, crack + half + 0.03 + (step / wall) * (Math.PI * 2 - 2 * half - 0.06), 3.05),
        );
        context.addSegmentCollider(from, to, 0.2);
    }
};

/** The clapper it dropped, half sunk in the grass, and a ring of candles somebody still lights under the bell. */
const underTheBell = (context: ChunkContext, centre: Vec2, crack: number): void => {
    const { mesh, random } = context;
    for (let candle = 0; candle < 11; candle++) {
        const [x, z] = polar(centre, crack + 0.95 + (candle / 10) * (Math.PI * 2 - 1.9), random.range(2.25, 2.5));
        const tall = random.range(0.1, 0.32);
        mesh.cylinder('candleWax', [x, z], 0.045, [-0.05, tall], { segments: 7 });
        mesh.flame('candleFlame', [x, tall + 0.01, z], 0.11, 8);
    }
    const [x, z] = centre;
    context.addLight([x, 1.1, z], {
        color: 0xffab58,
        candela: 11,
        behavior: { kind: 'pulse', periodSeconds: 5.3, minimum: 0.8 },
    });
};

/**
 * A great bell that fell out of a tower no longer there, bedded in the grass among the graves and split from its lip
 * nearly to its shoulder. You can walk in at the crack, to a room of old bronze with candles burning round its wall.
 */
const fallenBell: Archetype = {
    zone: 'cemetery',
    label: 'The fallen bell',
    weight: 1.5,
    build: (context) => {
        const { random, size, placement, mesh } = context;
        const centre: Vec2 = [size / 2 + random.range(-1, 1), size / 2 + random.range(-1, 1)];
        const crack = random.range(0, Math.PI * 2);
        context.flatten(rectAround(centre, 4));
        const hub = polar(centre, crack, 4.9);
        placement.reserve(rectAround(centre, 3.6));
        placement.reserve(rectAround(hub, 1.1));
        layTrails(context, hub, 0.95);
        greatBell(context, centre, crack);
        underTheBell(context, centre, crack);
        const clapper = polar(centre, crack + 0.75, 5.3);
        if (claimAcrossWays(context, rectAround(clapper, 0.62), { round: 0.6 })) {
            const end = polar(clapper, crack + 1.9, 1.5);
            mesh.sphere('rustDeep', [clapper[0], 0.3, clapper[1]], 0.62, 18);
            mesh.taperedTube('rustDeep', [clapper[0], 0.35, clapper[1]], [end[0], 0.12, end[1]], [0.2, 0.12], 10);
            context.addCircleCollider(clapper, 0.62);
        }
        for (const z of [1.6, size - 1.6])
            layRow(context, {
                from: [1.1, z],
                to: [size - 1.1, z],
                gap: 1.6,
                turns: z < size / 2 ? 0 : 2,
                era: 'old',
                ruin: 0.3,
                kerb: 0.1,
            });
        plantYews(context, random.integer(1, 3), { cone: 0.5, stacked: 0.5, ancient: 2 });
        deadTrees(context, random.integer(0, 2));
    },
};

export const fallenBellArchetypes = { fallenBell } satisfies Record<string, Archetype>;
