import { addBareBulb } from '../../construction/elements/lighting';
import { polar } from '../../construction/elements/organic';
import { addPool, addRoundPool } from '../../construction/elements/pool';
import { addSkylight } from '../../construction/elements/structure';
import { addChangingCabin, addLockerBank } from '../../construction/props/serviceProps';
import {
    addBench,
    addLaneRope,
    addLifeguardChair,
    addPlant,
    addSpaStool,
    addStartingBlock,
    addStoneLantern,
    addTowelStand,
} from '../../construction/props/spaProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import { rectAround, rectOf } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { facingAlong } from '../seating';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { placeAnimal } from './bathRecipes';
import { addPiers, cornerLitter, darkFinish, glowFromBelow, loungersAlong } from './nightRecipes';
import { axisFrame, gridCenters, nudged, preferredAxis, randomTurns } from './recipes';

/** A hall flooded to the shin from wall to wall, piers standing in it in rows, moonlight in long slants. */
const pierHall: Archetype = {
    zone: 'nightPools',
    label: 'Pier hall',
    takesStairs: false,
    weight: 1.8,
    build: (context) => {
        const { size, random } = context;
        const inset = random.pick([2.2, 2.6]);
        const depth = random.range(0.55, 0.9);
        addPool(context, rectOf(inset, inset, size - inset, size - inset), {
            depth,
            copingWidth: 0.3,
            finish: darkFinish,
        });
        const spacing = random.pick([3.2, 3.8]);
        const lines = [size / 2 - spacing, size / 2, size / 2 + spacing];
        addPiers(
            context,
            lines.flatMap((x) => lines.map((z): Vec2 => [x, z])).filter(() => random.chance(0.8)),
            -depth,
        );
        for (const [x, z] of [
            [size / 2 - spacing / 2, size / 2 - spacing / 2],
            [size / 2 + spacing / 2, size / 2 + spacing / 2],
        ])
            addSkylight(context, rectAround([x, z], 0.8), { mullionSpacing: 0.7, beam: 'moonShaft' });
        glowFromBelow(context, rectOf(inset, inset, size - inset, size - inset), 3);
        cornerLitter(context);
    },
};

/** A round cistern gone to a pool: five steps down to deep black water, a ring of piers and one wide shaft of moon. */
const moonCistern: Archetype = {
    zone: 'nightPools',
    label: 'Moon cistern',
    takesStairs: false,
    weight: 1.5,
    build: (context) => {
        const { size, random } = context;
        const center: Vec2 = [size / 2, size / 2];
        const radius = random.range(4.4, 5);
        addRoundPool(context, center, radius, { depth: random.range(2.2, 3), steps: 5, finish: darkFinish });
        addSkylight(context, rectAround(center, 1.6), { mullionSpacing: 0.9, beam: 'moonShaft' });
        glowFromBelow(context, rectAround(center, 1.8), 1);
        for (let pier = 0; pier < 8; pier++) {
            const at = polar(center, ((pier + 0.5) / 8) * Math.PI * 2, radius + 1.4);
            if (context.isClear(rectAround(at, 0.7)) && context.placement.claim(rectAround(at, 0.6)))
                addPiers(context, [at], 0);
        }
        placeAnimal(context, [size - 2, 2]);
        for (const [x, z] of [
            [1.6, 1.6],
            [size - 1.6, size - 1.6],
        ] as Vec2[])
            if (random.chance(0.5) && context.placement.claim(rectAround([x, z], 0.8)))
                addBench(
                    context,
                    nudged(random, { position: [x, z], ...facingAlong([center[0] - x, center[1] - z]) }, 0.1),
                    1.6,
                );
    },
};

/** A pool at night with lanterns afloat on it, stone ones along its edge and a small flame in each. */
const lanternBath: Archetype = {
    zone: 'nightPools',
    label: 'Lantern bath',
    weight: 1.6,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const [length, width] = [random.range(8, 9.6), random.range(5, 6.4)];
        const pool = frame.rect([middle - length / 2, middle + length / 2], [middle - width / 2, middle + width / 2]);
        addPool(context, pool, {
            depth: random.range(1, 1.4),
            copingWidth: 0.4,
            stepsFrom: frame.startSide,
            finish: darkFinish,
            underwaterLights: false,
        });
        for (let lantern = 0; lantern < 6; lantern++) {
            const at = frame.point(
                middle + random.range(-length / 2 + 0.6, length / 2 - 0.6),
                middle + random.range(-width / 2 + 0.6, width / 2 - 0.6),
            );
            context.mesh.cylinder('lanternGlow', at, 0.12, [worldConfig.waterLevel, worldConfig.waterLevel + 0.18], {
                segments: 8,
            });
            context.mesh.disc('metalDark', at, [0, 0.16], worldConfig.waterLevel + 0.005);
            if (lantern < 4)
                context.addLight([at[0], 0.4, at[1]], { color: 0xffc47a, candela: 2.6, behavior: { kind: 'flicker' } });
        }
        for (const sign of [-1, 1] as const)
            for (const along of gridCenters(size, 5.3)) {
                const at = frame.point(along, middle + sign * (width / 2 + 1.1));
                if (
                    random.chance(0.7) &&
                    context.isClear(rectAround(at, 0.5)) &&
                    context.placement.claim(rectAround(at, 0.5))
                )
                    addStoneLantern(context, { position: at, turns: 0 });
            }
        loungersAlong(context, frame, middle - width / 2 - 2.3, 1);
        cornerLitter(context);
    },
};

/**
 * A changing room that is flooded: cabins, locker banks and benches stand in knee-deep water as they always did,
 * some of them already coming apart.
 */
const sunkenCabins: Archetype = {
    zone: 'nightPools',
    label: 'Sunken cabins',
    takesStairs: false,
    weight: 1.3,
    build: (context) => {
        const { size, random, ceilingHeight } = context;
        const inset = 2.4;
        const depth = 0.6;
        const rect = rectOf(inset, inset, size - inset, size - inset);
        addPool(context, rect, { depth, copingWidth: 0.25, finish: darkFinish, underwaterLights: false });
        glowFromBelow(context, rect, 2);
        const row = (z: number, turns: 0 | 2) => {
            for (let at = inset + 1.2; at < size - inset - 0.6; at += 1.3) {
                if (random.chance(0.15)) continue;

                const decay = random.chance(0.3) ? randomPropDecay(random, ceilingHeight) : undefined;
                context.withoutSeats(() =>
                    addChangingCabin(context, { position: [at, z], turns, elevation: -depth, decay }, 1.1, 1.2),
                );
            }
        };
        row(inset + 0.4, 0);
        row(size - inset - 0.4, 2);
        for (const z of [size / 2 - 1.1, size / 2 + 1.1])
            if (random.chance(0.8))
                addLockerBank(
                    context,
                    {
                        position: [size / 2, z],
                        turns: z < size / 2 ? 2 : 0,
                        elevation: -depth,
                        decay: random.chance(0.35) ? randomPropDecay(random, ceilingHeight) : undefined,
                    },
                    3,
                );
        context.withoutSeats(() =>
            addSpaStool(context, { position: [size / 2 + 3, size / 2], turns: randomTurns(random), elevation: -depth }),
        );
        addBareBulb(context, [size / 2, ceilingHeight - 2.6, size / 2], {
            material: 'poolLightDim',
            candela: 5,
            cableTop: ceilingHeight,
        });
        if (random.chance(0.5)) addPlant(context, { position: [1.2, 1.2], turns: 0 }, 1.5);
        if (random.chance(0.5)) addTowelStand(context, { position: [size - 1.2, 1.2], turns: 2 });
    },
};

/** Lap lanes by night: four dark lanes ruled with ropes, starting blocks at one end, the lights below the water on. */
const nightLanes: Archetype = {
    zone: 'nightPools',
    label: 'Lap lanes',
    weight: 1.6,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const lanes = 4;
        const [length, width] = [random.range(11, 12.4), lanes * 1.3];
        const pool = frame.rect([middle - length / 2, middle + length / 2], [middle - width / 2, middle + width / 2]);
        addPool(context, pool, {
            depth: random.range(1.5, 2),
            copingWidth: 0.5,
            laneCount: lanes,
            stepsFrom: frame.endSide,
            finish: darkFinish,
        });
        glowFromBelow(context, pool, 3);
        for (let rope = 1; rope < lanes; rope++)
            addLaneRope(
                context,
                {
                    position: frame.point(middle, middle - width / 2 + (rope * width) / lanes),
                    turns: frame.axis === 'x' ? 0 : 1,
                    elevation: worldConfig.waterLevel,
                },
                length - 1.4,
            );
        for (let lane = 0; lane < lanes; lane++) {
            const at = frame.point(middle - length / 2 - 1.1, middle - width / 2 + ((lane + 0.5) * width) / lanes);
            if (random.chance(0.85) && context.placement.claim(rectAround(at, 0.45)))
                addStartingBlock(context, { position: at, turns: frame.facingAlong(1) });
        }
        const chair = frame.point(middle, middle + width / 2 + 1.5);
        if (context.placement.claim(rectAround(chair, 0.8)))
            addLifeguardChair(context, { position: chair, turns: frame.facingAcross(-1) });
        loungersAlong(context, frame, middle - width / 2 - 1.8, 1);
        cornerLitter(context);
    },
};

export const nightPlaceArchetypes = { pierHall, moonCistern, lanternBath, sunkenCabins, nightLanes } satisfies Record<
    string,
    Archetype
>;
