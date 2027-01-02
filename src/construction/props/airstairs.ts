import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';
import { addSlab } from '../elements/organic';
import { addFlight, stepCount } from '../elements/stairs';

/** How wide the steps for a plane are, how deep each of them, how long the landing at their head, and how far they reach from the door in all. */
export const airstairs = { wide: 1.5, tread: 0.25, landing: 0.9, reach: 5.7 } as const;

type Steps = {
    head: Vec2;
    rise: number;
    /** How deep each step is, where there is less room for them than they would take. */
    tread?: number;
};

/**
 * Steps on wheels, as they are rolled up to the door of a plane, climbing towards +x to a landing at `head`, `rise` metres up, with a rail
 * all round. They can be climbed. There is no door at the top.
 */
export const addAirstairs = (context: ChunkContext, { head, rise, tread = airstairs.tread }: Steps): void => {
    const { mesh } = context;
    const { wide, landing } = airstairs;
    const run = stepCount(rise) * tread;
    const [end, middle] = head;
    const [top, foot] = [end - landing, end - landing - run];
    const half = wide / 2;
    addFlight(context, {
        start: [foot, middle],
        heading: 0,
        width: wide,
        from: 0,
        to: rise,
        tread,
        material: 'metalPaint',
        sideMaterial: 'metalPaint',
        support: { kind: 'floating' },
        left: { style: 'railing', material: 'metalPaint', height: 1 },
        right: { style: 'railing', material: 'metalPaint', height: 1 },
    });
    addSlab(
        context,
        [
            [top, middle - half],
            [end, middle - half],
            [end, middle + half],
            [top, middle + half],
        ],
        rise,
        {
            thickness: 0.14,
            material: 'metalPaint',
            openEdges: [3],
            guard: { style: 'railing', material: 'metalPaint', height: 1 },
        },
    );
    // The girders under the steps, the legs that carry them, and the truck's bed they stand on.
    const slope = rise / run;
    for (const side of [-half + 0.07, half - 0.07]) {
        const z = middle + side;
        mesh.tube('airframeWhite', [foot + 0.5, 0.5 * slope - 0.28, z], [top + 0.1, rise - 0.3, z], 0.07, 8);
        mesh.tube('metalDark', [foot + 0.7, 0.36, z], [end - 0.25, 0.36, z], 0.055, 8);
        for (const x of [foot + run * 0.55, top + 0.15, end - 0.3]) {
            const under = Math.min(rise - 0.15, (x - foot) * slope - 0.3);
            mesh.tube('airframeWhite', [x, 0.36, z], [x, under, z], 0.04, 8);
        }
        mesh.tube('metalPaint', [foot + run * 0.55, 0.4, z], [top + 0.15, rise - 0.5, z], 0.025, 6);
        for (const x of [foot + 1.3, end - 0.75]) {
            const wheel: Vec3 = [x, 0.27, z + Math.sign(side) * 0.1];
            mesh.tube('rubber', wheel, [x, 0.27, z + Math.sign(side) * -0.08], 0.27, 18, true);
            mesh.tube('metalPaint', [x, 0.27, z + Math.sign(side) * 0.11], [x, 0.27, z], 0.14, 12, true);
        }
        // Each side of the landing ends in a rubber edge, where it meets the plane.
        mesh.box('rubber', [end - 0.03, rise - 0.16, z - 0.07], [end + 0.05, rise + 0.02, z + 0.07]);
    }
    const lamp: Vec3 = [top + 0.1, rise + 1.05, middle - half + 0.05];
    addGlow(context, 'signalAmber', { lightPosition: [lamp[0], lamp[1] + 0.25, middle], candela: 2.2 }, (slot) =>
        mesh.sphere(slot, lamp, 0.06, 8),
    );
};
