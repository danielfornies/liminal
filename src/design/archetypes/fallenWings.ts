import type { ChunkContext } from '../../construction/ChunkContext';
import { addCarving } from '../../construction/elements/carving';
import { polar } from '../../shared/geometry';
import { lerp } from '../../shared/math';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { furnishWays, layWays } from './skyway';

/** A row of a wing's feathers: how far each leans along the wing from upright, and how long it is. */
type FeatherRow = { count: number; from: number; to: number; long: (share: number) => number; ahead: number };

/** The long feathers, and the shorter ones that cover their roots, a little ahead of them. */
const rows: FeatherRow[] = [
    { count: 9, from: -0.12, to: 0.74, long: (share) => 12.4 - 5.2 * share ** 1.4, ahead: 0 },
    { count: 7, from: -0.2, to: 0.66, long: (share) => 6.6 - 2.4 * share, ahead: 0.4 },
];

/**
 * A feather `long`, standing on its point at the origin and leaning over towards +z: two blades either side of a quill,
 * broken into steps along their edges, the last of it a splinter.
 */
const featherStones = (long: number, lean: number): Vec3[][] => {
    const at = (share: number): Vec3 => [
        0,
        long * share * Math.cos(lean * share),
        long * share * Math.sin(lean * share * 1.6),
    ];
    const wide = (share: number): number => long * 0.05 * Math.sin((share * 0.8 + 0.1) * Math.PI) ** 0.7;
    const lengths = 5;
    return Array.from({ length: lengths }, (_, index) => {
        const [low, high] = [index / lengths, (index + 1) / lengths];
        const [a, b] = [at(low), at(high)];
        const [near, far] = [wide(low + 0.03), wide(high - 0.03)];
        const tip = index === lengths - 1;
        // Each length overhangs the one under it, as torn vanes do.
        return [
            [-near * 1.16, a[1] - 0.12 * long * 0.1, a[2] + 0.02],
            [near * 1.16, a[1] - 0.2 * long * 0.1, a[2] + 0.02],
            [0, a[1], a[2] - 0.1 - near * 0.2],
            [0, a[1], a[2] + 0.12],
            ...(tip
                ? ([[0.06, b[1], b[2]]] satisfies Vec3[])
                : ([
                      [-far, b[1], b[2]],
                      [far, b[1] - 0.08, b[2]],
                      [0, b[1], b[2] - 0.08 - far * 0.2],
                      [0, b[1], b[2] + 0.08],
                  ] satisfies Vec3[])),
        ] satisfies Vec3[];
    });
};

/**
 * A wing standing on its shoulder on the side of `centre` that `facing` points to, its feathers fanned out along the
 * terrace's edge the way `sweep` says and cupped a little over it.
 */
const wing = (context: ChunkContext, centre: Vec2, radius: number, facing: number, sweep: -1 | 1): void => {
    const { mesh } = context;
    const shoulder = polar(centre, facing, radius + 0.95);
    mesh.withFrame(
        { position: shoulder, turns: 0, pose: { yaw: -facing - Math.PI / 2 } },
        () => {
            for (const [row, { count, from, to, long, ahead }] of rows.entries())
                for (let index = 0; index < count; index++) {
                    const share = index / (count - 1);
                    const roll = -sweep * lerp(from, to, share);
                    mesh.withFrame(
                        { position: [sweep * share * 1.7, ahead + (index % 2) * 0.12], turns: 0, pose: { roll } },
                        () =>
                            addCarving(mesh, 'hellBone', `fallenWing:${row}:${index}`, () =>
                                featherStones(long(share), 0.2 + row * 0.08),
                            ),
                    );
                }
        },
        -2.2,
    );
};

/**
 * A terrace over the storm between two wings taller than houses, standing on their shoulders at its edge with the red sky
 * between their feathers. From far off they are the ribs of a ruin. From the middle of the terrace you know what lies under
 * it, and that you are standing on its back.
 */
const fallenWings: Archetype = {
    zone: 'fallenSky',
    label: 'What fell here',
    weight: 0,
    holdsOddities: false,
    build: (context) => {
        const { random } = context;
        const ways = layWays(context, { hub: 3.7 });
        const { hub } = ways;
        if (hub) {
            // Off the corners, where no way leaves the terrace.
            const facing = Math.PI / 4 + random.integer(0, 3) * (Math.PI / 2);
            wing(context, hub.center, hub.radius, facing, 1);
            wing(context, hub.center, hub.radius, facing + Math.PI, -1);
            ways.spots.push(rectAround(hub.center, 0.9));
            context.addLight([hub.center[0], 1.4, hub.center[1]], {
                color: 0xff6a3a,
                candela: 30,
                behavior: { kind: 'pulse', periodSeconds: 7, minimum: 0.55 },
            });
            context.addSight(hub.center, 2.4, 'dreadful');
        }
        furnishWays(context, ways);
    },
};

export const fallenWingsArchetypes = { fallenWings } satisfies Record<string, Archetype>;
