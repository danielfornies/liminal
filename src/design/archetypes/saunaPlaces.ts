import { addPool, bathPoolFinishes } from '../../construction/elements/pool';
import { addFlushLight } from '../../construction/props/grandProps';
import {
    addBucket,
    addHourglass,
    addLogStack,
    addSaltLamp,
    addSaltWall,
    addSaunaStove,
    addSaunaThermometer,
    addStoneKiln,
    addTieredBenches,
    addVihta,
    addWoodenTub,
} from '../../construction/props/saunaProps';
import { addBench, addLounger, addPlant, addSpaStool, addTowelStand } from '../../construction/props/spaProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { oppositeSide, type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { againstWall, maybeDaylight } from './bathRecipes';
import { anyWay, claimFreeSpot, gridCenters, nudged, randomTurns } from './recipes';

/** Benches in two tiers down the back wall and a stove against a side wall, as every sauna in this zone has them. */
const fitBenches = (context: Parameters<Archetype['build']>[0], back: (typeof sides)[number], length: number) => {
    const { random } = context;
    againstWall(context, back, [length, 1.22], (placement) => addTieredBenches(context, placement, length), {
        stand: 0.62,
    });
    const stoveSide = random.pick(sides.filter((side) => side !== back && side !== oppositeSide[back]));
    againstWall(
        context,
        stoveSide,
        [1.3, 1.3],
        (placement) => addSaunaStove(context, nudged(random, placement, 0.06)),
        {
            stand: 0.75,
            offset: random.range(-1.5, 1.5),
        },
    );
};

/**
 * A Russian banya: a big steam room with benches stacked up to the ceiling, a heap of hot stones, birch
 * switches hung to soften on the wall, a wooden tub of cold water to climb into and a stack of logs outside.
 */
const banya: Archetype = {
    zone: 'sauna',
    label: 'Banya',
    takesStairs: false,
    weight: 2,
    build: (context) => {
        const { random, size } = context;
        const back = random.pick(sides);
        fitBenches(context, back, random.range(6.5, 9));
        for (const side of random.shuffle([...sides]).slice(0, 3))
            againstWall(context, side, [0.5, 0.2], (placement) => addVihta(context, placement), {
                stand: 0.1,
                offset: random.range(-4, 4),
            });
        againstWall(context, random.pick(sides), [0.4, 0.3], (placement) => addHourglass(context, placement, 1.3), {
            stand: 0.1,
            offset: random.range(-3, 3),
        });
        againstWall(context, random.pick(sides), [0.3, 0.2], (placement) => addSaunaThermometer(context, placement), {
            stand: 0.05,
            offset: random.range(-3, 3),
        });
        const tub = claimFreeSpot(context, random, [1, 1.3], { clearance: 0.8 });
        if (tub)
            addWoodenTub(
                context,
                { ...anyWay(random, tub), decay: random.chance(0.2) ? randomPropDecay(random, 2.4) : undefined },
                random.range(0.7, 0.9),
            );
        for (let bucket = 0; bucket < random.integer(1, 3); bucket++) {
            const at = claimFreeSpot(context, random, [0.25, 0.25], { clearance: 0.5 });
            if (at) addBucket(context, anyWay(random, at));
        }
        againstWall(context, random.pick(sides), [1.4, 0.5], (placement) => addLogStack(context, placement, 1.2), {
            stand: 0.25,
            offset: random.range(-3, 3),
        });
        for (const x of gridCenters(size, 8))
            for (const z of gridCenters(size, 8)) if (random.chance(0.7)) addFlushLight(context, [x, z], 4);
    },
};

/**
 * A salt sauna: walls of rose salt bricks glowing from behind, lamps of rock salt on the floor, loungers laid
 * out in the pink warmth, no flame but the stove's.
 */
const saltSauna: Archetype = {
    zone: 'sauna',
    label: 'Salt sauna',
    takesStairs: false,
    weight: 1.6,
    build: (context) => {
        const { random, size } = context;
        for (const side of random.shuffle([...sides]).slice(0, 2))
            againstWall(context, side, [3.6, 0.3], (placement) => addSaltWall(context, placement, 3.6), {
                stand: 0.1,
                offset: random.range(-3, 3),
            });
        fitBenches(context, random.pick(sides), 5);
        for (let lounger = 0; lounger < random.integer(2, 4); lounger++) {
            const spot = claimFreeSpot(context, random, [0.4, 1], { clearance: 0.7 });
            if (spot) addLounger(context, anyWay(random, spot));
        }
        for (let lamp = 0; lamp < 6; lamp++) {
            const at = claimFreeSpot(context, random, [0.2, 0.2], { clearance: 0.4, margin: 0.5 });
            if (at) addSaltLamp(context, { position: at, turns: 0 });
        }
        if (random.chance(0.5)) addFlushLight(context, [size / 2, size / 2], 3);
    },
};

/**
 * A smoke sauna: black timber, a kiln of stones that has burned all day, benches round it and a single hole in
 * the roof of paper-pale light where the smoke went out.
 */
const smokeSauna: Archetype = {
    zone: 'sauna',
    label: 'Smoke sauna',
    takesStairs: false,
    weight: 1.4,
    build: (context) => {
        const { random, size } = context;
        maybeDaylight(context, 1, { glass: 'backlitPaper', layout: 'squares', walls: 1, strength: 0.6 });
        const kiln = claimFreeSpot(context, random, [0.8, 0.8], { clearance: 1.4, margin: 2 });
        if (kiln) addStoneKiln(context, { position: kiln, turns: randomTurns(random) });
        for (const side of random.shuffle([...sides]).slice(0, 2))
            againstWall(context, side, [6, 1.22], (placement) => addTieredBenches(context, placement, 6), {
                stand: 0.62,
            });
        for (let bucket = 0; bucket < 2; bucket++) {
            const at = claimFreeSpot(context, random, [0.25, 0.25], { clearance: 0.5 });
            if (at) addBucket(context, anyWay(random, at));
        }
        againstWall(
            context,
            random.pick(sides),
            [0.3, 0.3],
            (placement) => addSaunaThermometer(context, placement, 1.8),
            { stand: 0.05, offset: random.range(-3, 3) },
        );
        if (random.chance(0.3)) addFlushLight(context, [size / 2, size / 2], 2);
    },
};

/**
 * A lakeside sauna: one wall of frosted glass with the white of a lake behind it, tiered benches against the
 * wall across from it so that everyone sits facing the lake, a cold plunge pool let into the floor at the
 * window's foot, a stove to one side and warm lamps over the benches.
 */
const lakeSauna: Archetype = {
    zone: 'sauna',
    label: 'Lakeside sauna',
    takesStairs: false,
    weight: 1.6,
    build: (context) => {
        const { random, size } = context;
        const walled = sides.filter((side) => context.info.edges[side].shape.kind !== 'open');
        const lake: Side = random.pick(walled.length ? walled : sides);
        /** A point `along` the lake wall and `depth` in from it. */
        const fromLake = (along: number, depth: number): Vec2 => {
            const points: Record<Side, Vec2> = {
                n: [along, depth],
                s: [along, size - depth],
                w: [depth, along],
                e: [size - depth, along],
            };
            return points[lake];
        };
        const across = lake === 'n' || lake === 's';
        const panes = maybeDaylight(context, 1, {
            glass: random.pick(['backlitMilk', 'backlitDappled', 'backlitPanes'] as const),
            layout: 'wall',
            sides: [lake],
            walls: 1,
            top: 2.4,
        });
        fitBenches(context, oppositeSide[lake], 5.5);
        const centers: Vec2[] = [fromLake(size / 2, 2.8), [size / 2, size / 2]];
        const pools = centers.map((center) => (across ? rectAround(center, 2, 1) : rectAround(center, 1, 2)));
        const pool = pools.find(
            (rect) => context.placement.isFree(rect) && context.clearOfStairs(rect) && context.isClear(rect),
        );
        if (panes && pool)
            addPool(context, pool, {
                depth: 1.2,
                copingWidth: 0.3,
                stepsFrom: oppositeSide[lake],
                finish: bathPoolFinishes.cold,
                shape: 'varied',
            });
        const bench: Vec2 = [random.range(3, size - 3), random.range(3, size - 3)];
        if (context.placement.claim(rectAround(bench, 0.9, 0.4)))
            addBench(context, { position: bench, turns: randomTurns(random) }, 1.6);
        againstWall(context, random.pick(sides), [0.5, 0.5], (placement) => addTowelStand(context, placement), {
            stand: 0.3,
            offset: random.range(-3, 3),
        });
        for (const along of [size * 0.3, size * 0.7])
            if (random.chance(0.85)) addFlushLight(context, fromLake(along, size * 0.68), 4);
    },
};

/** A cooling terrace: loungers and wooden tubs beside a stack of logs, plants, a bucket by each tub, daylight in squares. */
const coolingTerrace: Archetype = {
    zone: 'sauna',
    label: 'Cooling terrace',
    weight: 1.4,
    build: (context) => {
        const { random } = context;
        maybeDaylight(context, 0.9, { glass: 'backlitPaper', layout: 'squares', walls: 2 });
        for (let tub = 0; tub < random.integer(1, 2); tub++) {
            const at = claimFreeSpot(context, random, [1.2, 1.6], { clearance: 0.9 });
            if (at) addWoodenTub(context, anyWay(random, at), random.range(0.7, 0.9));
        }
        for (let lounger = 0; lounger < random.integer(2, 4); lounger++) {
            const at = claimFreeSpot(context, random, [0.4, 1], { clearance: 0.7 });
            if (at) addLounger(context, anyWay(random, at));
        }
        for (const side of random.shuffle([...sides]).slice(0, 2))
            againstWall(context, side, [1.4, 0.5], (placement) => addLogStack(context, placement, 1.2), {
                stand: 0.25,
                offset: random.range(-3, 3),
            });
        for (let thing = 0; thing < 3; thing++) {
            const at = claimFreeSpot(context, random, [0.3, 0.3], { clearance: 0.5 });
            if (!at) continue;
            if (random.chance(0.5)) addPlant(context, { position: at, turns: 0 }, random.range(0.9, 1.5));
            else if (random.chance(0.5)) addSpaStool(context, anyWay(random, at));
            else addBucket(context, anyWay(random, at));
        }
        againstWall(context, random.pick(sides), [0.4, 0.3], (placement) => addHourglass(context, placement, 1.3), {
            stand: 0.1,
            offset: random.range(-3, 3),
        });
        for (const point of [
            [4, 4],
            [12, 12],
        ] as Vec2[])
            if (random.chance(0.7)) addFlushLight(context, point, 3);
    },
};

export const saunaPlaceArchetypes = { banya, saltSauna, smokeSauna, lakeSauna, coolingTerrace } satisfies Record<
    string,
    Archetype
>;
