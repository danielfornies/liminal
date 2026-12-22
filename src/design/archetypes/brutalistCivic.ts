import { addBacklitCeiling } from '../../construction/elements/backlit';
import { addBulb } from '../../construction/elements/lighting';
import { addColumn } from '../../construction/elements/structure';
import { addWallPanel } from '../../construction/elements/wallDecor';
import { addCastBench } from '../../construction/props/castProps';
import { addNoticeBoard } from '../../construction/props/hallProps';
import { addReceptionCounter } from '../../construction/props/officeProps';
import { rectAround, rectOf } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { addArtwork } from '../artworks';
import type { Archetype } from './archetype';
import { leftBehind } from './brutalist';
import { dressFloor } from './galleryKit';
import { alongSolidWalls, scatter } from './grandKit';
import { fixtureState } from './recipes';

/**
 * The concourse of a city hall: a brick-paved floor running in from the plaza, bush-hammered piers on an
 * 8 m grid, and over the middle an inverted ziggurat of soffits, each step deeper and narrower than the one
 * above, its lowest a luminous panel. Service counters stand against the walls, each under a sign, with cast
 * benches, a noticeboard and an island information desk on the brick.
 */
const civicConcourse: Archetype = {
    zone: 'brutalist',
    label: 'Civic concourse',
    weight: 1.4,
    build: (context) => {
        const { random, size, ceilingHeight } = context;
        dressFloor(context, random.pick(['brickRed', 'brickRed', 'brickDark'] as const));
        for (const [inset, drop] of [
            [2, 1],
            [4, 2],
            [6, 3],
        ])
            context.mesh.box(
                'boardConcrete',
                [inset, ceilingHeight - drop, inset],
                [size - inset, ceilingHeight, size - inset],
                ['top'],
            );
        addBacklitCeiling(context, rectOf(6.4, 6.4, size - 6.4, size - 6.4), ceilingHeight - 3, {
            glass: random.pick(['backlitMilk', 'backlitLaylight'] as const),
            frame: 'concrete',
            strength: 1.1,
        });
        for (const x of [4, 12])
            for (const z of [4, 12]) addColumn(context, [x, z], { style: 'bare', radius: 0.5, material: 'hallBush' });

        let counters = 0;
        alongSolidWalls(
            context,
            5.2,
            [3.6, 1.3],
            ([x, z], turns, side) => {
                if (counters >= 3 || !random.chance(0.7)) return;

                counters++;
                addReceptionCounter(context, { position: [x, z], turns }, 3.4);
                const along = side === 'n' || side === 's' ? x : z;
                addWallPanel(context, side, [along - 1.6, along + 1.6], [2.4, 3.2], 'metalPaint', 'darkPaint');
            },
            undefined,
            0.65,
        );
        scatter(context, 1, [1.8, 0.8], (placement) => addReceptionCounter(context, placement, 3), 1);
        scatter(context, random.integer(2, 4), [1.1, 0.3], (placement) => addCastBench(context, placement, 2.2), 0.8);
        scatter(context, random.integer(0, 2), [0.9, 0.1], (placement) => addNoticeBoard(context, placement));
        for (const [x, z] of [
            [2.6, 8],
            [13.4, 8],
        ] satisfies Vec2[])
            if (context.placement.claim(rectAround([x, z], 0.5)))
                addBulb(context, [x, ceilingHeight - 2.2, z], {
                    material: 'sodium',
                    candela: 6,
                    cableTop: ceilingHeight,
                    state: fixtureState(random, { flickering: 0.15, dead: 0.2 }, context.blackoutAt([x, z])),
                });
        if (random.chance(0.25)) addArtwork(context, random, 'large', { clearance: 1.2 });
        leftBehind(context, random.integer(0, 2));
    },
};

export const brutalistCivicArchetypes = { civicConcourse } satisfies Record<string, Archetype>;
