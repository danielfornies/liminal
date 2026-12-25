import type { ChunkContext } from '../../construction/ChunkContext';
import { polar } from '../../construction/elements/organic';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { furnishWays, layWays } from './skyway';

/** The ship riding over the terrace: how high her keel is, how long and wide she is, and how deep from keel to rail. */
const ship = { keel: 23, long: 15, wide: 4.6, deep: 3.4 } as const;

/** How far one link of her chain reaches, and how thick the iron of it is. */
const link = { long: 0.62, thick: 0.075 } as const;

/** Her hull `t` along her from stern to stem, `up` from keel to rail, on one `side`, about the middle of her keel. */
const hullAt = (t: number, up: number, side: number): Vec3 => {
    const stern = Math.min(1, 0.55 + t * 1.8);
    const stem = Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.5) / 0.5) ** 2.4));
    const beam =
        (ship.wide / 2) * Math.min(stern, stem) * Math.sin(Math.min(1, 0.08 + up * 1.05) * (Math.PI / 2)) ** 0.8;
    const sheer = 0.9 * (t - 0.42) ** 2 * 4;
    // Her stem rakes forward and her keel rises to it.
    const rise = 1.5 * Math.max(0, (t - 0.8) / 0.2) ** 2 * (1 - up);
    return [side * beam, up * (ship.deep + sheer) + rise, (t - 0.5) * ship.long + up * Math.max(0, t - 0.7) * 3.2];
};

/** The ship from below: her planking, her keel and rudder, the lit ports along her side, and masts with their sails set. */
const drawShip = ({ mesh }: ChunkContext): void => {
    const [stations, strakes] = [22, 7];
    for (const side of [-1, 1])
        for (let station = 0; station < stations; station++)
            for (let strake = 0; strake < strakes; strake++) {
                const [t0, t1] = [station / stations, (station + 1) / stations];
                const [u0, u1] = [strake / strakes, (strake + 1) / strakes];
                const corners: [Vec3, Vec3, Vec3, Vec3] = [
                    hullAt(t0, u0, side),
                    hullAt(t1, u0, side),
                    hullAt(t1, u1, side),
                    hullAt(t0, u1, side),
                ];
                const outward: Vec3 = [side * (0.25 + u0), -1 + u0 * 0.95, 0];
                const length = Math.hypot(...outward);
                const normal = outward.map((part) => part / length) as Vec3;
                mesh.quad(
                    strake === strakes - 2 ? 'fairCream' : strake % 2 ? 'oakBeam' : 'grandLeather',
                    corners,
                    normal,
                );
            }
    for (let part = 0; part < 14; part++) {
        const [a, b] = [hullAt(part / 14, 0, 1), hullAt((part + 1) / 14, 0, 1)];
        mesh.tube('oakBeam', [0, a[1] - 0.12, a[2]], [0, b[1] - 0.12, b[2]], 0.16, 5);
    }
    const heel = hullAt(0, 0, 1);
    mesh.box('oakBeam', [-0.07, heel[1] - 0.2, heel[2] - 1], [0.07, ship.deep * 0.8, heel[2]]);
    // Her stern, square and full of windows.
    mesh.quad('oakBeam', [hullAt(0, 0, -1), hullAt(0, 0, 1), hullAt(0, 1, 1), hullAt(0, 1, -1)], [0, 0, -1]);
    for (let window = -2; window <= 2; window++) {
        const [, y, z] = hullAt(0, 0.72, 1);
        mesh.box('lampWindow', [window * 0.42 - 0.14, y - 0.22, z - 0.04], [window * 0.42 + 0.14, y + 0.22, z]);
    }
    for (const side of [-1, 1])
        for (let port = 0; port < 7; port++) {
            const [x, y, z] = hullAt(0.16 + port * 0.1, 0.79, side);
            mesh.box('lampWindow', [x - 0.03, y - 0.14, z - 0.14], [x + 0.03, y + 0.14, z + 0.14]);
        }
    const deck = ship.deep * 0.95;
    for (const [z, tall] of [
        [-4.2, 8],
        [0.4, 10.5],
        [4.4, 8.6],
    ]) {
        mesh.taperedTube('oakBeam', [0, deck - 1, z], [0, deck + tall, z], [0.17, 0.07], 7);
        for (const [foot, head, half] of [
            [0.16, 0.5, 2.7],
            [0.54, 0.82, 2],
        ]) {
            const [low, high] = [deck + tall * foot, deck + tall * head];
            mesh.tube('oakBeam', [-half, high, z + 0.2], [half, high, z + 0.2], 0.06, 5);
            // A sail bellies out before its mast, its foot narrower than the ship is wide.
            const row = (step: number): [number, number] => [
                high - (high - low) * (step / 4),
                z + 0.22 + 0.85 * Math.sin((step / 4) * Math.PI * 0.8),
            ];
            for (let step = 0; step < 4; step++) {
                const [[ya, za], [yb, zb]] = [row(step), row(step + 1)];
                const sheet: [Vec3, Vec3, Vec3, Vec3] = [
                    [-half, ya, za],
                    [half, ya, za],
                    [half * 0.95, yb, zb],
                    [-half * 0.95, yb, zb],
                ];
                mesh.quad('clownWhite', sheet, [0, -0.3, 1]);
                mesh.quad('clownWhite', sheet, [0, 0.3, -1]);
            }
        }
    }
    const bow = hullAt(1, 1, 1);
    mesh.taperedTube('oakBeam', [0, bow[1] - 0.4, bow[2] - 0.8], [0, bow[1] + 1.4, bow[2] + 3.2], [0.14, 0.04], 6);
};

/** Her chain from `from` up to `to`, hanging in a slack curve, every other link turned on its side. */
const chain = ({ mesh }: ChunkContext, from: Vec3, to: Vec3): void => {
    const at = (share: number): Vec3 => {
        const slack = Math.sin(share * Math.PI) * 1.5;
        return [
            from[0] + (to[0] - from[0]) * share ** 1.5 + slack * 0.3,
            from[1] + (to[1] - from[1]) * share,
            from[2] + (to[2] - from[2]) * share ** 1.5 + slack * 0.2,
        ];
    };
    const links = Math.round((to[1] - from[1]) / (link.long * 0.8));
    for (let each = 0; each < links; each++) {
        const [a, b] = [at(each / links), at((each + 1.16) / links)];
        const aside: Vec3 = each % 2 ? [0.13, 0, 0] : [0, 0, 0.13];
        const beside = (point: Vec3, side: number, inward: number): Vec3 => [
            point[0] + aside[0] * side * inward,
            point[1],
            point[2] + aside[2] * side * inward,
        ];
        const middle = (share: number): Vec3 => [
            a[0] + (b[0] - a[0]) * share,
            a[1] + (b[1] - a[1]) * share,
            a[2] + (b[2] - a[2]) * share,
        ];
        const loop = [
            beside(middle(0), 1, 0.35),
            beside(middle(0.22), 1, 1),
            beside(middle(0.78), 1, 1),
            beside(middle(1), 1, 0.35),
            beside(middle(1), -1, 0.35),
            beside(middle(0.78), -1, 1),
            beside(middle(0.22), -1, 1),
            beside(middle(0), -1, 0.35),
        ];
        for (const [corner, point] of loop.entries())
            mesh.tube('sootyIron', point, loop[(corner + 1) % loop.length], link.thick / 2, 4);
    }
};

/** Her anchor, twice as tall as you, fast in the terrace by one fluke and leaning to the pull: its ring's middle is returned. */
const anchor = (context: ChunkContext, foot: Vec2, yaw: number): Vec3 => {
    const { mesh } = context;
    const [lean, tall] = [0.3, 4.1];
    mesh.withFrame(
        { position: foot, turns: 0, pose: { yaw, roll: lean } },
        () => {
            mesh.taperedTube('sootyIron', [0, 0, 0], [0, tall, 0], [0.2, 0.13], 8);
            mesh.torus('sootyIron', [0, tall + 0.22, 0], 0.3, 0.06, { axis: 'z' });
            // The stock, crosswise to the arms.
            mesh.taperedTube('oakBeam', [0, tall - 0.55, 0], [0, tall - 0.55, 1.5], [0.17, 0.1], 7);
            mesh.taperedTube('oakBeam', [0, tall - 0.55, 0], [0, tall - 0.55, -1.5], [0.17, 0.1], 7);
            for (const side of [-1, 1]) {
                const arm: Vec3[] = [
                    [0, -0.05, 0],
                    [side * 0.75, 0.14, 0],
                    [side * 1.3, 0.62, 0],
                    [side * 1.62, 1.25, 0],
                ];
                for (let part = 0; part < 3; part++)
                    mesh.taperedTube(
                        'sootyIron',
                        arm[part],
                        arm[part + 1],
                        [0.2 - part * 0.035, 0.165 - part * 0.035],
                        7,
                    );
                // The fluke: a barbed plate honed to a point.
                const plate: Vec2[] = [
                    [1.78, 1.62],
                    [1.62, 0.95],
                    [1.02, 0.72],
                ];
                for (const wide of [-1, 1])
                    for (const facing of [-1, 1])
                        mesh.triangle(
                            'sootyIron',
                            [
                                [side * plate[0][0], plate[0][1], 0],
                                [side * plate[1][0], plate[1][1], wide * 0.44],
                                [side * plate[2][0], plate[2][1], 0],
                            ],
                            [side * facing * 0.6, facing * -0.8, 0],
                        );
            }
        },
        -0.75,
    );
    for (const reach of [0, 0.7]) context.addCircleCollider(polar(foot, -yaw + Math.PI, reach), 0.32, { top: 3 });
    // As the roll leans it: over towards -x of its frame.
    const [rx, rz] = polar(foot, -yaw + Math.PI, Math.sin(lean) * (tall + 0.4));
    return [rx, -0.75 + Math.cos(lean) * (tall + 0.4), rz];
};

/**
 * A terrace above the clouds with an anchor through its floor. The chain goes up. At the end of it, where there ought to be
 * only more sky, a ship is riding with her sails set and her lamps lit, as if you were on the bed of the sea.
 */
const skyAnchor: Archetype = {
    zone: 'skyway',
    label: 'The ship at anchor',
    weight: 0.05,
    holdsOddities: false,
    build: (context) => {
        const { random, mesh, size } = context;
        const ways = layWays(context, { hub: 3.8 });
        const { hub } = ways;
        if (hub) {
            // By a corner of the terrace, where no way leaves it, its chain drawing away over the middle.
            const corner = Math.PI / 4 + random.integer(0, 3) * (Math.PI / 2);
            const foot = polar(hub.center, corner, 2.5);
            ways.spots.push(rectAround(foot, 1.2), rectAround(hub.center, 0.8));
            const over: Vec2 = [size / 2, size / 2];
            const heading = random.range(0, Math.PI * 2);
            mesh.withoutRefinement(() => {
                // Turned so that its arms, not its stock, face the middle of the terrace.
                const ring = anchor(context, foot, -corner + Math.PI / 2);
                const [bx, bz] = [over[0] + Math.sin(heading) * 6.6, over[1] + Math.cos(heading) * 6.6];
                chain(context, ring, [bx, ship.keel + 2.6, bz]);
                mesh.driven(
                    {
                        kind: 'rock',
                        pivot: [over[0], ship.keel + 2, over[1]],
                        axis: [Math.sin(heading), 0, Math.cos(heading)],
                        angle: 0.045,
                        rate: 0.07,
                        phase: random.next(),
                    },
                    () =>
                        mesh.withFrame(
                            { position: over, turns: 0, pose: { yaw: heading } },
                            () => drawShip(context),
                            ship.keel,
                        ),
                );
            });
            context.addSight(hub.center, 2.6, 'wondrous');
        }
        furnishWays(context, ways);
    },
};

export const skyAnchorArchetypes = { skyAnchor } satisfies Record<string, Archetype>;
