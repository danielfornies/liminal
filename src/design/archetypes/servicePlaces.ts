import { addBulb } from '../../construction/elements/lighting';
import { addAirHandler, addGreatDuct } from '../../construction/props/plantProps';
import type { Archetype } from './archetype';
import { alikeInWing } from './cityRecipes';
import { axisFrame, fixtureState, preferredAxis } from './recipes';

const lightOdds = { flickering: 0.14, dead: 0.14 };

/**
 * The air handling plant: one round duct wide enough to drive down, hung on straps the length of the hall from wall to wall, and
 * under either side of it a row of machines all alike breathing up into it. All the air in the building comes through here.
 */
const airPlant: Archetype = {
    zone: 'service',
    label: 'Air handling plant',
    weight: 1.4,
    takesStairs: false,
    build: (context) => {
        context.standAlone();
        const { size, random, placement } = context;
        context.raiseCeiling(7);
        context.fitsItsCeiling = true;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const duct = { radius: 1.35, axle: 4.9 };
        addGreatDuct(context, frame.point(0.12, middle), frame.point(size - 0.12, middle), duct);
        for (const side of [-1, 1] as const)
            for (const along of [2.6, 6.2, 9.8, 13.4]) {
                const across = middle + side * 4.4;
                if (!placement.claim(frame.rect([along - 1.3, along + 1.3], [across - 0.8, across + 0.8]))) continue;

                const outlet = 2.7;
                alikeInWing(context, 'airHandler', () =>
                    addAirHandler(
                        context,
                        { position: frame.point(along, across), turns: frame.facingAcross(side === 1 ? -1 : 1) },
                        2.4,
                        outlet,
                    ),
                );
                const reach = Math.sqrt(duct.radius ** 2 - 0.5 ** 2);
                for (const end of [-0.75, 0.75]) {
                    const [x, z] = frame.point(along + end, across);
                    const [dx, dz] = frame.point(along + end, middle + side * reach);
                    context.mesh.tube('metalPaint', [x, outlet - 0.05, z], [dx, duct.axle - 0.5, dz], 0.26, 9);
                }
            }
        for (const along of [3, 8, 13]) {
            const [x, z] = frame.point(along, middle);
            const drawn = fixtureState(random, lightOdds, context.blackoutAt([x, z]));
            addBulb(context, [x, 2.7, z], {
                cableTop: duct.axle - duct.radius,
                state: along === 8 ? 'lit' : drawn,
                candela: 20,
            });
        }
    },
};

export const servicePlaceArchetypes = {
    airPlant,
} satisfies Record<string, Archetype>;
