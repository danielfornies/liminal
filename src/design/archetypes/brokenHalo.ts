import type { ChunkContext } from '../../construction/ChunkContext';
import { polar } from '../../shared/geometry';
import { hashUnit } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import { onCircle } from '../../shared/vectors';
import type { Vec2 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { furnishWays, layWays } from './skyway';

/** The halo: how far its band runs from its middle, how thick it is, and how many steps it is worked in. */
const halo = { inner: 6.3, outer: 6.95, thick: 0.13, steps: 60 } as const;

/** Where it broke, as steps of the round, the first and the last missing of each break. */
const breaks: Vec2[] = [
    [7, 9],
    [21, 27],
    [40, 41],
    [52, 53],
];

/** A stretch of the halo from step `from` to `to`, lying flat about the origin: its band and its rays. */
const drawStretch = ({ mesh }: ChunkContext, from: number, to: number): void => {
    const angleOf = (step: number) => (step / halo.steps) * Math.PI * 2;
    for (let step = from; step <= to; step++) {
        const [a, b] = [angleOf(step), angleOf(step + 1)];
        // Torn at its ends, not cut.
        const [start, end] = [
            step === from ? (b - a) * 0.6 * hashUnit('halo', step) : 0,
            step === to ? (b - a) * 0.6 * hashUnit('halo', step, 1) : 0,
        ];
        const band: Vec2[] = [
            polar([0, 0], a + start, halo.inner),
            polar([0, 0], a, halo.outer),
            polar([0, 0], b, halo.outer),
            polar([0, 0], b - end, halo.inner),
        ];
        mesh.prism('spireGoldDeep', band, [-halo.thick, halo.thick]);
        const middle = (a + b) / 2;
        const long = step % 4 === 0 ? 2.3 : step % 2 === 0 ? 1.25 : 0.7;
        const snapped = hashUnit('ray', step) < 0.18 ? 0.45 : 1;
        const [root, tip] = [
            polar([0, 0], middle, halo.outer - 0.05),
            polar([0, 0], middle, halo.outer + long * snapped),
        ];
        const point: Vec2 = [0.15, snapped < 1 ? 0.075 : 0.006];
        mesh.taperedTube('spireGoldDeep', [root[0], 0, root[1]], [tip[0], 0, tip[1]], point, 4);
    }
};

/**
 * A halo wide enough for a house, broken in four and still turning, tilted over a terrace of the fallen sky with the red
 * light on its rays. Whatever wore it is not here. One piece of it has come down, and stands on its broken end at the edge.
 */
const brokenHalo: Archetype = {
    zone: 'fallenSky',
    label: 'Broken halo',
    weight: 0,
    isRetired: true,
    holdsOddities: false,
    build: (context) => {
        const { random, mesh } = context;
        const ways = layWays(context, { hub: 3.7 });
        const { hub } = ways;
        if (hub) {
            // It dips lowest over a corner, where no way leaves the terrace.
            const low = Math.PI / 4 + random.integer(0, 3) * (Math.PI / 2);
            const tilt = 0.42;
            const up = 5.9;
            const axis = onCircle(low, Math.sin(tilt), Math.cos(tilt));
            mesh.driven(
                { kind: 'turn', pivot: [hub.center[0], up, hub.center[1]], axis, rate: 0.006, phase: random.next() },
                () =>
                    mesh.withFrame(
                        { position: hub.center, turns: 0, pose: { yaw: -low, roll: -tilt } },
                        () => {
                            for (const [index, [, end]] of breaks.entries()) {
                                const next = breaks[(index + 1) % breaks.length][0];
                                drawStretch(context, end + 1, (next > end ? next : next + halo.steps) - 1);
                            }
                        },
                        up,
                    ),
            );
            const fallen = polar(hub.center, low + Math.PI, hub.radius + 0.55);
            mesh.withFrame(
                { position: fallen, turns: 0, pose: { yaw: -low, pitch: Math.PI / 2, roll: 0.25 } },
                () => mesh.withFrame({ position: [-halo.inner, 0], turns: 0 }, () => drawStretch(context, -3, 5)),
                1.2,
            );
            ways.spots.push(rectAround(hub.center, 0.9));
            context.addSight(hub.center, 2.6, 'dreadful');
        }
        furnishWays(context, ways);
    },
};

export const brokenHaloArchetypes = { brokenHalo } satisfies Record<string, Archetype>;
