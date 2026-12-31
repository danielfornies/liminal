import { addPool, addRoundPool } from '../../construction/elements/pool';
import { addSkylight } from '../../construction/elements/structure';
import { addShutCabins } from '../../construction/props/serviceProps';
import { addBench, addKickboardRack, addLifeguardChair, addStoneLantern } from '../../construction/props/spaProps';
import { polar } from '../../shared/geometry';
import { middleOfSpan } from '../../shared/math';
import { rectAround, rectOf } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { flickeringLight } from '../../types/lights';
import { facingAlong } from '../seating';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { addPaceClockOn, addRaceFittings, furnishPoolside, placeAnimal } from './bathRecipes';
import { addPiers, darkFinish, glowFromBelow, loungersAlong } from './nightRecipes';
import { axisFrame, gridCenters, nudged, poolSite, preferredAxis } from './recipes';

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
        furnishPoolside(context);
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
            if (random.chance(0.5) && context.placement.claim(rectAround([x, z], 0.8), { ignoreCorners: true }))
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
        const [length, width] = [random.range(8, 9.6), random.range(5, 6.4)];
        const { frame, along: ends, across, rect: pool } = poolSite(context, preferredAxis(context), [length, width]);
        addPool(context, pool, {
            depth: random.range(1, 1.4),
            copingWidth: 0.4,
            stepsFrom: frame.startSide,
            finish: darkFinish,
            underwaterLights: false,
        });
        for (let lantern = 0; lantern < 6; lantern++) {
            const at = frame.point(
                random.range(ends[0] + 0.6, ends[1] - 0.6),
                across + random.range(-width / 2 + 0.6, width / 2 - 0.6),
            );
            context.mesh.cylinder('lanternGlow', at, 0.12, [worldConfig.waterLevel, worldConfig.waterLevel + 0.18], {
                segments: 8,
            });
            context.mesh.disc('metalDark', at, [0, 0.16], worldConfig.waterLevel + 0.005);
            if (lantern < 4)
                context.addLight([at[0], 0.4, at[1]], { color: 0xffc47a, candela: 2.6, behavior: flickeringLight });
        }
        for (const sign of [-1, 1] as const)
            for (const along of gridCenters(size, 5.3)) {
                const at = frame.point(along, across + sign * (width / 2 + 1.3));
                if (
                    random.chance(0.7) &&
                    context.isClear(rectAround(at, 0.5)) &&
                    context.placement.claim(rectAround(at, 0.5))
                )
                    addStoneLantern(context, { position: at, turns: 0 });
            }
        loungersAlong(context, frame, across - width / 2 - 2.3, 1);
        furnishPoolside(context);
    },
};

/**
 * A changing hall under water: two straight rows of cabins face one another across a flooded floor, every louvred door shut, and
 * behind one of them there is a light on.
 */
const sunkenCabins: Archetype = {
    zone: 'nightPools',
    label: 'Sunken cabins',
    takesStairs: false,
    weight: 1.3,
    build: (context) => {
        context.standAlone();
        const { size, random } = context;
        const [inset, depth] = [2.2, 0.55];
        const flooded = rectOf(inset, inset, size - inset, size - inset);
        addPool(context, flooded, { depth, copingWidth: 0.25, finish: darkFinish, underwaterLights: false });
        const frame = axisFrame(preferredAxis(context));
        const count = 7;
        const lit = { row: random.pick([-1, 1] as const), cabin: random.integer(1, count - 2) };
        for (const row of [-1, 1] as const)
            addShutCabins(
                context,
                {
                    position: frame.point(size / 2, size / 2 + row * 3.4),
                    turns: frame.facingAcross(row === 1 ? -1 : 1),
                    elevation: -depth,
                },
                { count, wood: 'teak', lit: row === lit.row ? lit.cabin : undefined },
            );
        glowFromBelow(context, frame.rect([inset, size - inset], [size / 2 - 1, size / 2 + 1]), 2);
        context.addSight([size / 2, size / 2], 3, 'dreadful');
    },
};

/**
 * Lap lanes by night, as a training pool keeps them: four dark lanes of 1.8 m ruled with ropes, a block on the coping
 * at the start of each, backstroke flags across the water near either end, a pace clock on the end wall and a rack of
 * kickboards, the lights below the water on.
 */
const nightLanes: Archetype = {
    zone: 'nightPools',
    label: 'Lap lanes',
    weight: 1.6,
    build: (context) => {
        const { size, random } = context;
        const lanes = 4;
        const [length, width] = [random.range(11, 12.4), lanes * 1.8];
        const { frame, along, across, rect: pool } = poolSite(context, preferredAxis(context), [length, width]);
        addPool(context, pool, {
            depth: random.range(1.5, 2),
            copingWidth: 0.5,
            laneCount: lanes,
            stepsFrom: frame.endSide,
            ladders: [{ side: frame.endSide, along: across - width / 2 + 0.6 }],
            finish: darkFinish,
        });
        glowFromBelow(context, pool, 3);
        addRaceFittings(context, frame, { along, across, width, lanes, flags: true });
        addPaceClockOn(context, frame.endSide, across);
        const chair = frame.point(middleOfSpan(along), across + width / 2 + 1.5);
        if (context.placement.claim(rectAround(chair, 0.6)))
            addLifeguardChair(context, { position: chair, turns: frame.facingAcross(-1) });
        const rack = frame.point(size - 2.2, 0.5);
        if (context.placement.claim(rectAround(rack, 0.8, 0.4), { borderMargin: 0.05 }))
            addKickboardRack(context, { position: rack, turns: frame.facingAcross(1) });
        loungersAlong(context, frame, across - width / 2 - 1.8, 1);
        furnishPoolside(context);
    },
};

export const nightPlaceArchetypes = { pierHall, moonCistern, lanternBath, sunkenCabins, nightLanes } satisfies Record<
    string,
    Archetype
>;
