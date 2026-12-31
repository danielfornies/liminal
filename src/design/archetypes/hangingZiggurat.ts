import type { ChunkContext } from '../../construction/ChunkContext';
import { lerp } from '../../shared/math';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';

const hall = { ceiling: 15.5, tip: 2.75, tiers: 9, widest: 6.9, narrowest: 0.42 };
const basin = { radius: 2.3, kerb: 0.42 };

/** The mass overhead: tier under tier of cast concrete, each smaller than the last, a line of light in every other step. */
const hangTiers = (context: ChunkContext, [x, z]: Vec2): void => {
    const { mesh } = context;
    const { ceiling, tip, tiers, widest, narrowest } = hall;
    const rise = (ceiling - tip) / tiers;
    for (let tier = 0; tier < tiers; tier++) {
        const top = ceiling - tier * rise;
        // Drawn in a little faster at the top, so it seems to hang by less than it should.
        const half = lerp(narrowest, widest, (1 - tier / (tiers - 1)) ** 1.15);
        mesh.box(
            tier % 2 ? 'hallBush' : 'hallRibbed',
            [x - half, top - rise, z - half],
            [x + half, top, z + half],
            ['top'],
        );
        if (tier % 2 || tier === tiers - 1) continue;

        const lit = half - 0.3;
        mesh.box('lightSeam', [x - lit, top - rise - 0.03, z - lit], [x + lit, top - rise, z + lit], ['top']);
        const dark = lit - 0.07;
        mesh.level('hallBushDark', rectAround([x, z], dark), top - rise - 0.034, 'down');
    }
};

/** Black water in a round kerb under the point, a drop falling into it now and then, and rings going out. */
const stillWater = (context: ChunkContext, centre: Vec2): void => {
    const { mesh, random } = context;
    const [x, z] = centre;
    const { radius, kerb } = basin;
    mesh.ring('hallBush', centre, radius + 0.42, [0, kerb], 'outward');
    mesh.ring('hallBushDark', centre, radius, [0.1, kerb], 'inward');
    mesh.disc('hallBush', centre, [radius, radius + 0.42], kerb);
    mesh.disc('basalt', centre, [0, radius], 0.02);
    mesh.disc('caveWater', centre, [0, radius], kerb - 0.12);
    mesh.driven({ kind: 'convey', travel: [0, kerb - hall.tip - 0.3, 0], rate: 0.55, phase: random.next() }, () =>
        mesh.ellipsoid('chrome', [x, hall.tip - 0.02, z], [0.022, 0.05, 0.022], [0, 1, 0], 0, 6),
    );
    context.addCircleCollider(centre, radius + 0.4);
};

/**
 * A square hall most of whose room is taken by a stepped mountain of concrete hanging upside down from the roof,
 * its point a hand's breadth over your head, above a basin of black water that shows all of it again.
 */
const hangingZiggurat: Archetype = {
    zone: 'brutalist',
    label: 'The mountain overhead',
    weight: 1.6,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, placement } = context;
        context.raiseCeiling(hall.ceiling);
        const centre: Vec2 = [size / 2, size / 2];
        placement.reserve(rectAround(centre, basin.radius + 0.6));
        hangTiers(context, centre);
        stillWater(context, centre);
        context.addLight([centre[0], 1, centre[1]], { color: 0xffd9a8, candela: 30, behavior: steadyLight });
        context.addLight([centre[0], 5.5, centre[1] + 7], {
            color: 0xcdd8e4,
            candela: 14,
            fill: true,
            behavior: steadyLight,
        });
        context.addSight(centre, 3, 'wondrous');
    },
};

export const hangingZigguratArchetypes = { hangingZiggurat } satisfies Record<string, Archetype>;
