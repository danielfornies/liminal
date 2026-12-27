import type { ChunkContext } from '../../construction/ChunkContext';
import { addFoam, addWaterSheet } from '../../construction/elements/fallingWater';
import { addRockMass, addRockPool, discKeepout, ragged } from '../../construction/elements/rock';
import { addHangingLantern } from '../../construction/props/forestProps';
import type { Vec2, Vec3 } from '../../types/geometry';
import { strataOf } from '../canyonBeds';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { type CourtFront, courtPoints, frontCourt, sunInto } from './canyon';
import { type AxisFrame, pointsOf } from './recipes';

/** The one place in the canyon where the river still comes over the cliff. */

/** The hollow behind the fall, in metres: how wide and deep it is, and how high its roof hangs. */
const hollow = { width: 3.6, depth: 2.8, roof: 2.7 } as const;

/** The fall's measures, in metres: how far before the hollow it comes down, and the lip it comes over. */
const fall = { before: 1.75, lip: 13.2, half: 1.35 } as const;

/** The pool it has worn: how far before the hollow its middle lies, how far it reaches to and from the cliff and along it, and its depth. */
const pool = { before: 2, reach: 2.4, breadth: 3.1, depth: 0.5 } as const;

/** Falling water in `sheets`, each set out from the last and narrower, from the lip of the cliff at `front` to the pool. */
const pourOver = (context: ChunkContext, frame: AxisFrame, front: number, across: number): void => {
    const at = (along: number, over: number, y: number): Vec3 => {
        const [x, z] = frame.point(along, over);
        return [x, y, z];
    };
    const [nx, nz] = [frame.point(0, 0)[0] - frame.point(1, 0)[0], frame.point(0, 0)[1] - frame.point(1, 0)[1]];
    const sheets: readonly { out: number; half: number; aside: number }[] = [
        { out: 0, half: fall.half, aside: 0 },
        { out: 0.28, half: fall.half * 0.55, aside: -0.3 },
    ];
    for (const { out, half, aside } of sheets) {
        const foot = front - fall.before - out;
        const [left, right] = [across + aside - half, across + aside + half];
        const crest = foot + 0.35;
        addWaterSheet(
            context,
            [
                at(foot, left, -0.1),
                at(foot, right, -0.1),
                at(crest, right - 0.2, fall.lip),
                at(crest, left + 0.2, fall.lip),
            ],
            [nx, 0, nz],
            'riverFall',
        );
    }
    // Crossed by sheets from front to back, so the water has a body from the side as well.
    for (const aside of [-0.8, -0.1, 0.7]) {
        const foot = front - fall.before - 0.1;
        const over = across + aside;
        addWaterSheet(
            context,
            [
                at(foot - 0.6, over, -0.1),
                at(foot + 0.5, over, -0.1),
                at(foot + 0.75, over, fall.lip),
                at(foot + 0.1, over, fall.lip),
            ],
            [nz, 0, nx],
            'riverFall',
        );
    }
    const landing = frame.point(front - fall.before - 0.15, across);
    const churned: Vec2 = frame.axis === 'x' ? [1.1, fall.half + 0.6] : [fall.half + 0.6, 1.1];
    addFoam(context, landing, churned, worldConfig.waterLevel + 0.02, 'riverFall');
    // Over the lip it runs in from the back of the cliff.
    addWaterSheet(
        context,
        [
            at(front - fall.before + 0.35, across - fall.half + 0.2, fall.lip),
            at(front - fall.before + 0.35, across + fall.half - 0.2, fall.lip),
            at(front + 1.2, across + fall.half - 0.4, fall.lip + 0.5),
            at(front + 1.2, across - fall.half + 0.4, fall.lip + 0.5),
        ],
        [0, 1, 0],
        'riverFall',
    );
};

/** The cliff the water comes over, hanging out over the hollow, with a shoulder of rock higher up on either side of the lip. */
const hangCliff = (context: ChunkContext, frame: AxisFrame, front: number, across: number): void => {
    const strata = strataOf(context);
    addRockMass(context, {
        center: frame.point(front + 1.5, across),
        radius: 3,
        base: hollow.roof,
        tiers: [
            { top: 6.8, sheer: true, back: 0 },
            { top: 11.2, scale: 0.97, back: 0, sheer: true },
            { top: fall.lip - 0.05, scale: 0.95, back: 0, sheer: true },
        ],
        keepouts: [],
        materials: strata,
        roughness: 0.06,
        showBottom: true,
        solid: false,
        reserve: false,
        sides: 22,
    });
    for (const side of [-1, 1])
        addRockMass(context, {
            center: frame.point(front + 1.2, across + side * 2.9),
            radius: 1.6,
            base: 10.4,
            tiers: [{ top: 15.4 }, { top: 20.4, scale: 0.85 }],
            keepouts: [],
            materials: strata,
            showBottom: true,
            solid: false,
            reserve: false,
        });
};

/**
 * A blue fall: the river comes over the cliff in one long drop into a jade pool, in a court with nothing else in it. Through the water a
 * small warm light shows. There is a dry hollow behind the fall, and someone has hung a lantern in it.
 */
const blueFall: Archetype = {
    zone: 'canyon',
    label: 'Blue fall',
    weight: 1.6,
    takesStairs: false,
    build: (context) => {
        const poolAt = ({ frame, front, across }: CourtFront): Vec2 => frame.point(front - pool.before, across);
        const court = frontCourt(context, hollow, (place) => [discKeepout(poolAt(place), pool.breadth + 0.5)]);
        const { hub, radius, trails, frame, front, across, feet } = court;
        const middle = poolAt(court);
        const radii: Vec2 = frame.axis === 'x' ? [pool.reach, pool.breadth] : [pool.breadth, pool.reach];
        addRockPool(context, ragged(context, middle, radii, { rough: 0.08, corners: 22 }), {
            depth: pool.depth,
            rim: strataOf(context).at(-1) ?? 'canyonRockPale',
            water: 'canyonWater',
            bed: 'canyonSand',
        });
        hangCliff(context, frame, front, across);
        pourOver(context, frame, front, across);
        const [x, z] = frame.point(front + 1.5, across + 0.5);
        addHangingLantern(context, [x, hollow.roof + 0.05, z], true);
        context.addEmitter('fountain', [middle[0], 0.4, middle[1]]);
        context.addSight(middle, pool.breadth, 'wondrous');
        sunInto(
            context,
            feet,
            [...courtPoints(hub, radius), ...courtPoints(middle, pool.breadth), ...pointsOf(trails)],
            3,
        );
    },
};

export const canyonFallArchetypes = { blueFall } satisfies Record<string, Archetype>;
