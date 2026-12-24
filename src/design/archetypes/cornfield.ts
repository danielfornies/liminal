import { distanceToPath } from '../../construction/elements/caveHollow';
import { addTitheBarn, barnSize } from '../../construction/elements/farmBuildings';
import { addDoorToNowhere } from '../../construction/elements/surreal';
import { addCombine, addFarmHouse, addWindPump } from '../../construction/props/countryProps';
import { addHayBales, addScarecrow, addWheelbarrow } from '../../construction/props/farmProps';
import { addRockingChair } from '../../construction/props/homeProps';
import { addLoneDoorframe, addLotChair, addUtilityPole, addWires } from '../../construction/props/outdoorProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { beastAmong } from './cave';
import { along, around, plantCorn, waysTo } from './countryKit';
import { anyWay, askew, axisFrame, footprintOf, preferredAxis, randomTurns, turnsToward } from './recipes';

/**
 * The corn: fields grown taller than a head in an evening that never ends, narrow ways winding through them, and
 * round each bend a clearing with something in it.
 */

/** How far the ring's doors stand from its middle. */
const doorReach = 4.9;

/** A spot near the middle of the chunk for the ways to meet at. */
const middleOf = (size: number, random: { range: (low: number, high: number) => number }, shift: number): Vec2 => [
    size / 2 + random.range(-shift, shift),
    size / 2 + random.range(-shift, shift),
];

const cornWays: Archetype = {
    zone: 'cornfield',
    label: 'Ways through the corn',
    weight: 3,
    build: (context) => {
        const { size, random } = context;
        const hub = middleOf(size, random, 3);
        const ways = waysTo(context, hub, 4.5);
        // Blind turnings off the ways, each ending in a little trodden room with something left in it.
        const dens: Vec2[] = [0, 1, 2].map(() => [random.range(2.5, size - 2.5), random.range(2.5, size - 2.5)]);
        for (const den of dens) ways.push([hub, [(hub[0] + den[0]) / 2 + random.range(-2, 2), den[1]], den]);
        plantCorn(context, [along(ways, 0.9), around(hub, 1.7), ...dens.map((den) => around(den, 1.5))], 0.9);
        const leavings = [
            (at: Vec2) => addLotChair(context, anyWay(random, at)),
            (at: Vec2) => addScarecrow(context, anyWay(random, at)),
            (at: Vec2) => addWheelbarrow(context, anyWay(random, at)),
            (at: Vec2) => addLoneDoorframe(context, { position: at, turns: randomTurns(random) }),
        ];
        for (const den of dens)
            if (context.placement.claim(rectAround(den, 0.6), { borderMargin: 0.3 })) random.pick(leavings)(den);
        beastAmong(context, 0.12);
    },
};

/** A ring of scarecrows in a trodden round, every one of them turned in to where a chair stands. */
const scarecrowField: Archetype = {
    zone: 'cornfield',
    label: 'Gathering of scarecrows',
    weight: 1.6,
    build: (context) => {
        const { size, random } = context;
        const hub = middleOf(size, random, 0.8);
        plantCorn(context, [around(hub, 5.6), along(waysTo(context, hub), 1)]);
        context.placement.reserve(rectAround(hub, 1));
        addLotChair(context, anyWay(random, hub));
        const count = random.integer(11, 15);
        for (let each = 0; each < count; each++) {
            const angle = (each / count) * Math.PI * 2;
            const reach = 4.3 + random.range(-0.4, 0.5);
            const position: Vec2 = [hub[0] + Math.cos(angle) * reach, hub[1] + Math.sin(angle) * reach];
            if (!context.placement.claim(rectAround(position, 0.45), { borderMargin: 0.3 })) continue;

            addScarecrow(context, {
                position,
                turns: turnsToward([hub[0] - position[0], hub[1] - position[1]]),
                pose: askew(random, 0.15, 0.06),
            });
        }
        context.addSight(hub, 2, 'sombre');
    },
};

/** A swath cut straight through the field and the combine that cut it, stopped half way, its lamps still on. */
const combineSwath: Archetype = {
    zone: 'cornfield',
    label: 'Combine in the corn',
    weight: 1.6,
    build: (context) => {
        const { size, random, mesh } = context;
        const frame = axisFrame(preferredAxis(context));
        const across = random.range(6.2, size - 6.2);
        const stop = random.range(7, 10);
        const swath = frame.rect([0, stop + 3.5], [across - 3, across + 3]);
        plantCorn(context, [
            ([x, z]) => x > swath.x0 && x < swath.x1 && z > swath.z0 && z < swath.z1,
            along(waysTo(context, frame.point(stop, across)), 1.1),
        ]);
        context.placement.reserve(rectAround(frame.point(stop, across), 0.1));
        addCombine(context, { position: frame.point(stop, across), turns: frame.axis === 'x' ? 0 : 3, decay: 'whole' });
        // Stubble in rows where it has been, and the bales it dropped.
        for (let line = across - 2.7; line <= across + 2.7; line += 0.6)
            for (let at = 0.4; at < stop - 3.2; at += 0.42) {
                const [x, z] = frame.point(at + random.range(-0.1, 0.1), line + random.range(-0.08, 0.08));
                mesh.box('hay', [x - 0.03, 0, z - 0.03], [x + 0.03, random.range(0.08, 0.2), z + 0.03], ['bottom']);
            }
        const bales = frame.point(random.range(2, 3.5), across + random.pick([-1.6, 1.6]));
        if (context.placement.claim(rectAround(bales, 1.9), { borderMargin: 0.3 }))
            addHayBales(context, anyWay(random, bales));
    },
};

/** A farmhouse alone in a clearing of its own, the porch lamp lit and a chair rocked back beside the door. */
const porchLight: Archetype = {
    zone: 'cornfield',
    label: 'House in the corn',
    weight: 1.3,
    build: (context) => {
        const { size, random } = context;
        const turns = randomTurns(random);
        const facing: Vec2 = [Math.sin((turns * Math.PI) / 2), Math.cos((turns * Math.PI) / 2)];
        const centre: Vec2 = [size / 2 - facing[0] * 1.6, size / 2 - facing[1] * 1.6];
        const placement: PropPlacement = { position: centre, turns };
        const footprint = footprintOf(placement, [6, 4.6]);
        const yard: Vec2 = [centre[0] + facing[0] * 4.2, centre[1] + facing[1] * 4.2];
        // Round behind the house too, so no way ends at its back wall.
        const behind: Vec2[] = [-1, 1].map((side) => [
            centre[0] + facing[1] * side * 4.2,
            centre[1] - facing[0] * side * 4.2,
        ]);
        plantCorn(context, [
            around(centre, 4.8),
            around(yard, 3),
            ...behind.map((spot) => around(spot, 1.6)),
            along(waysTo(context, yard), 1),
        ]);
        context.placement.reserve(footprint);
        addFarmHouse(context, placement);
        const chair: Vec2 = [
            centre[0] + facing[0] * 1.3 + facing[1] * 1.8,
            centre[1] + facing[1] * 1.3 - facing[0] * 1.8,
        ];
        addRockingChair(context, { position: chair, turns, elevation: 0.18 });
        context.addSight(centre, 3.5, 'tender');
    },
};

/** What each door of the ring was taken from: its casing and leaf, how wide it is and how tall. */
const takenDoors: { material: MaterialKey; width: number; height: number }[] = [
    { material: 'doorFrame', width: 0.9, height: 2.1 },
    { material: 'teak', width: 1.1, height: 2.6 },
    { material: 'metalPaint', width: 0.9, height: 2 },
    { material: 'woodPanel', width: 0.8, height: 1.7 },
    { material: 'plasticWhite', width: 1, height: 2.1 },
    { material: 'metalDark', width: 1.2, height: 2.4 },
    { material: 'oakBeam', width: 0.8, height: 2 },
    { material: 'doorFrame', width: 0.6, height: 1.2 },
    { material: 'velvet', width: 1, height: 2.3 },
];

/**
 * A ring of doors standing in the corn, each off a different house and every one shut, facing in on a trodden round. They
 * all open. Behind most is corn. Behind one there is a room the corn has kept, and one is full of light.
 */
const doorRing: Archetype = {
    zone: 'cornfield',
    label: 'Ring of doors',
    weight: 1.6,
    build: (context) => {
        const { size, random } = context;
        const hub = middleOf(size, random, 0.8);
        const ways = waysTo(context, hub);
        const start = random.range(0, Math.PI * 2);
        // Only where no way comes in, and then as evenly round as that leaves them.
        const free = Array.from({ length: 72 }, (_, step): Vec2 => {
            const angle = start + (step / 72) * Math.PI * 2;
            return [Math.cos(angle), Math.sin(angle)];
        }).filter((out) => {
            const [x, z] = [hub[0] + out[0] * doorReach, hub[1] + out[1] * doorReach];
            return ways.every((way) => distanceToPath(way, x, z) > 1.45);
        });
        const count = Math.min(takenDoors.length, Math.floor(free.length / 5));
        const doors = random
            .shuffle([...takenDoors])
            .slice(0, count)
            .map((door, index) => ({ ...door, out: free[Math.floor(((index + 0.5) * free.length) / count)] }));
        const beyond = (out: Vec2, reach: number): Vec2 => [hub[0] + out[0] * reach, hub[1] + out[1] * reach];
        const [kept, lit] = doors;
        const room = kept && beyond(kept.out, doorReach + 2.2);
        plantCorn(context, [
            around(hub, doorReach + 0.95),
            along(ways, 0.95),
            ...(room ? [around(room, 1.25), along([[beyond(kept.out, doorReach), room]], 0.65)] : []),
        ]);
        for (const door of doors) {
            const yaw = Math.atan2(-door.out[0], -door.out[1]);
            addDoorToNowhere(
                context,
                { position: beyond(door.out, doorReach), turns: 0, pose: { yaw } },
                { ...door, fill: door === lit ? 'light' : 'empty', stands: door === lit ? 0.5 : 0 },
            );
        }
        if (room) {
            addLotChair(context, { position: room, turns: turnsToward([-kept.out[0], -kept.out[1]]) });
            context.addLight([room[0], 1.6, room[1]], { color: 0xffc98a, candela: 5, behavior: { kind: 'flicker' } });
        }
        context.placement.reserve(rectAround(hub, 1));
        context.addSight(hub, 2.6, 'wondrous');
    },
};

/** A windpump standing over the field, to be seen from three fields away, and its tank full of black water. */
const windPumpClearing: Archetype = {
    zone: 'cornfield',
    label: 'Windpump in the corn',
    weight: 1,
    build: (context) => {
        const { size, random } = context;
        const centre = middleOf(size, random, 1);
        const turns = randomTurns(random);
        plantCorn(context, [around(centre, 5), along(waysTo(context, centre), 1)]);
        context.placement.reserve(rectAround(centre, 1.8));
        addWindPump(context, { position: centre, turns }, random.range(10.5, 13));
        const poles = [-1, 1].map((side): Vec2 => [centre[0] + side * 4.4, centre[1] - 3]);
        if (poles.every((position) => context.placement.claim(rectAround(position, 0.3), { borderMargin: 0.3 }))) {
            const [a, b] = poles.map((position) => addUtilityPole(context, { position, turns: 1 }, 6));
            addWires(context, a, b, 0.6);
        }
    },
};

/** A tithe barn among the corn with its great doors open both ends, the way running straight over its floor. */
const titheBarn: Archetype = {
    zone: 'cornfield',
    label: 'Tithe barn',
    weight: 1,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const placement: PropPlacement = { position: [middle, middle], turns: frame.axis === 'x' ? 1 : 0 };
        const footprint = footprintOf(placement, barnSize);
        const ends = [2.4, size - 2.4].map((at) => frame.point(at, middle));
        plantCorn(context, [
            ([x, z]) =>
                x > footprint.x0 - 1.4 && x < footprint.x1 + 1.4 && z > footprint.z0 - 1.4 && z < footprint.z1 + 1.4,
            along([[ends[0], ends[1]]], 1.2),
            ...ends.map((end) => along(waysTo(context, end, 1), 1.1)),
        ]);
        context.placement.reserve(footprint);
        addTitheBarn(context, placement, random.chance(0.6));
        beastAmong(context, 0.12);
    },
};

export const cornfieldArchetypes = {
    cornWays,
    scarecrowField,
    combineSwath,
    porchLight,
    windPumpClearing,
    titheBarn,
    doorRing,
} satisfies Record<string, Archetype>;
