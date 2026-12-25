import type { ChunkContext } from '../../construction/ChunkContext';
import { polar } from '../../construction/elements/organic';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { furnishWays, layWays } from './skyway';

/** How far up the ropes of the swings are drawn: nothing is up there. */
const ropes = 44;

/** A swing on two long ropes from nowhere: a plank `wide` across, `height` over the floor at the lowest of its swing. */
const swing = ({ mesh }: ChunkContext, wide: number, height: number): void => {
    const half = wide / 2;
    const thick = 0.03 + wide * 0.015;
    mesh.box('oakBeam', [-half - 0.08, height - thick, -wide * 0.16], [half + 0.08, height + thick, wide * 0.16]);
    for (const side of [-1, 1]) {
        mesh.tube('rope', [side * half, height, 0], [side * half * 0.86, height + ropes, 0], 0.012 + wide * 0.006, 5);
        mesh.sphere('rope', [side * half, height - thick - 0.03, 0], 0.03 + wide * 0.016, 8);
        mesh.torus('brass', [side * half, height + thick + 0.02, 0], 0.03 + wide * 0.014, 0.012 + wide * 0.003);
    }
};

/**
 * Swings over the clouds, hung on ropes that go up until they are gone: one hanging still in the middle of a terrace, for
 * you, and others wide enough for giants sweeping out over the drop with nobody on them.
 */
const skySwings: Archetype = {
    zone: 'skyway',
    label: 'Swings from nowhere',
    weight: 0.05,
    holdsOddities: false,
    build: (context) => {
        const { mesh, random } = context;
        const ways = layWays(context, { hub: 3.6 });
        const { hub } = ways;
        if (hub) {
            const facing = random.range(0, Math.PI);
            const near = polar(hub.center, facing, 0.4);
            ways.spots.push(rectAround(hub.center, 1.2));
            mesh.withFrame({ position: near, turns: 0, pose: { yaw: facing } }, () => swing(context, 0.62, 0.5));
            context.addSeat([near[0], 0.53, near[1]], { posture: 'upright' });
            for (let great = 0; great < 3; great++) {
                const heading = facing + (great / 3) * Math.PI + random.range(-0.2, 0.2);
                const position: Vec2 = polar(
                    hub.center,
                    heading + Math.PI / 2,
                    great === 0 ? 0 : 4.5 * (great - 1.5) * 2,
                );
                const height = 4.4 + great * 2.6;
                mesh.driven(
                    {
                        kind: 'rock',
                        pivot: [position[0], height + ropes, position[1]],
                        axis: [Math.cos(-heading), 0, Math.sin(-heading)],
                        angle: random.range(0.2, 0.27),
                        rate: 0.055 - great * 0.008,
                        phase: random.next(),
                    },
                    () =>
                        mesh.withFrame({ position, turns: 0, pose: { yaw: heading } }, () =>
                            swing(context, 2.6 + great * 0.7, height),
                        ),
                );
            }
            context.addSight(hub.center, 1.4, 'nostalgic');
        }
        furnishWays(context, ways);
    },
};

export const skySwingsArchetypes = { skySwings } satisfies Record<string, Archetype>;
