import type { ChunkContext } from '../../construction/ChunkContext';
import { addBacklitCeiling } from '../../construction/elements/backlit';
import { addGlow } from '../../construction/elements/lighting';
import { addPool } from '../../construction/elements/pool';
import { addPuddle } from '../../construction/elements/puddles';
import { addCar, carPaints, openDoorTip } from '../../construction/props/car';
import { addTree } from '../../construction/props/forestProps';
import { addCarWashGantry, addTicketBarrier } from '../../construction/props/parkingProps';
import { onAxis } from '../../shared/geometry';
import { middleOfSpan } from '../../shared/math';
import { rectAround, rectOf } from '../../shared/rect';
import type { PropPlacement, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { sides } from '../../types/world';
import type { Archetype } from './archetype';
import { type BayRow, bayWidth, laneArrow, paint, paintBays } from './parking';
import { axisFrame, axisFrameTowards, preferredAxis, twinsIn } from './recipes';

/** The decks of the car park that are each made of one thing: gates, brushes, trees, one car again and again. */

/**
 * The way in, or the way out: one lane down the deck through gate after gate, every arm of them raised and every
 * light green but one.
 */
const ticketHall: Archetype = {
    zone: 'parking',
    label: 'Ticket hall',
    weight: 2,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        context.standAlone();
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const gates = [2.4, 4.64, 6.88, 9.12, 11.36, 13.6];
        const shut = random.integer(0, gates.length - 1);
        const alike = twinsIn(context);
        for (const [gate, along] of gates.entries())
            for (const sign of [-1, 1] as const) {
                const across = middle + sign * 2;
                if (!context.placement.claim(frame.rect([along - 0.35, along + 0.35], [across - 0.35, across + 0.35])))
                    continue;

                alike(() =>
                    addTicketBarrier(
                        context,
                        { position: frame.point(along, across), turns: frame.facingAlong(sign) },
                        1.75,
                        gate === shut ? 'down' : 'raised',
                    ),
                );
            }
        for (const across of [middle - 1.5, middle + 1.5])
            paint(context, frame.rect([0, size], [across - 0.05, across + 0.05]));
        for (const along of [5.8, 10.2]) laneArrow(context, frame, along, middle);
    },
};

/**
 * A car wash with three gantries one after another, so its brushes make a tunnel of the lane. The floor is one long
 * sheet of water, and there is a car in the middle of it that the wash has not finished with.
 */
const carWash: Archetype = {
    zone: 'parking',
    label: 'Car wash',
    weight: 1.6,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        context.standAlone();
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        for (let along = 1.8; along < size - 1.6; along += 1.5)
            addPuddle(context, frame.point(along, middle), onAxis(frame.axis, 1.4, 1.9));
        const alike = twinsIn(context);
        for (const along of [4.2, middle, size - 4.2]) {
            if (!context.placement.claim(frame.rect([along - 0.45, along + 0.45], [middle - 2.3, middle + 2.3])))
                continue;

            alike(() =>
                addCarWashGantry(context, { position: frame.point(along, middle), turns: frame.facingAlong(1) }, 3.4),
            );
        }
        addCar(
            context,
            { position: frame.point(middle, middle), turns: frame.facingAlong(random.pick([-1, 1])) },
            random.pick(carPaints),
        );
    },
};

/**
 * The top deck, under a ceiling of glass as bright as the sky: bays painted down both sides of a lane, no car in any
 * of them, and in each bay a birch, parked with its trunk between the lines.
 */
const rooftopDeck: Archetype = {
    zone: 'parking',
    label: 'Rooftop deck',
    weight: 1.6,
    takesStairs: false,
    build: (context) => {
        const { size } = context;
        context.standAlone();
        context.raiseCeiling(5.6);
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        addBacklitCeiling(context, rectOf(1.5, 1.5, size - 1.5, size - 1.5), context.ceilingHeight, {
            glass: 'backlitLaylight',
            frame: 'metalDark',
            strength: 1.2,
        });
        const start = (size - bayWidth * 6) / 2;
        const rows: BayRow[] = [
            { across: [0.3, middle - 3], nose: -1 },
            { across: [middle + 3, size - 0.3], nose: 1 },
        ];
        for (const row of rows) {
            paintBays(context, frame, row, start);
            for (let bay = 0; bay < 6; bay++) {
                const position = frame.point(start + (bay + 0.5) * bayWidth, middleOfSpan(row.across));
                const soil = rectAround(position, 0.6);
                if (!context.placement.claim(soil, { ignoreCorners: true })) continue;

                context.mesh.level('plotSoil', soil, 0.02);
                addTree(context, { position, turns: 0 }, { kind: 'birch', height: 4.6, girth: 0.09 });
            }
        }
    },
};

/** The flooded deck's measures: where the water lies, how deep, and where across it the cars stand. */
const flood = { reach: rectOf(2.9, 2.9, 13.1, 13.1), depth: 1.25, cars: [4.9, 8, 11.1], standing: 7 } as const;

/** Lit headlamps on the front of a car at `placement`, and the light they throw ahead of it. */
export const lightHeadlamps = (context: ChunkContext, placement: PropPlacement, candela: number): void =>
    context.withFrame(placement, () => {
        const lamps = { behavior: steadyLight, lightPosition: [0, 0.7, 2.6] as Vec3, candela };
        addGlow(context, 'bulbWarm', lamps, (slot) => {
            for (const x of [-0.62, 0.62]) context.mesh.box(slot, [x - 0.09, 0.56, 2.27], [x + 0.09, 0.7, 2.285]);
        });
    });

/**
 * The bottom deck, which has flooded. Three cars stand side by side under the water, the same car each time, and their
 * headlamps are still on. There is no other light.
 */
const floodedDeck: Archetype = {
    zone: 'parking',
    label: 'Flooded deck',
    weight: 1.8,
    takesStairs: false,
    build: (context) => {
        context.standAlone();
        context.raiseCeiling(3.4);
        const { random } = context;
        const frame = axisFrameTowards(random.pick(sides));
        addPool(context, flood.reach, {
            depth: flood.depth,
            copingWidth: 0.3,
            stepsFrom: frame.endSide,
            oneOfMany: true,
            finish: {
                coping: 'curb',
                tile: 'garageConcrete',
                lane: 'garageConcrete',
                water: 'floodWater',
                light: 'garageConcrete',
            },
        });
        const coat = random.pick(carPaints);
        const alike = twinsIn(context, 1);
        for (const across of flood.cars) {
            const car = {
                position: frame.point(flood.standing, across),
                turns: frame.facingAlong(1),
                elevation: -flood.depth,
            };
            alike(() => addCar(context, car, coat));
            lightHeadlamps(context, car, 7);
        }
        for (const across of [flood.cars[0] - 1.55, 6.45, 9.55, flood.cars[2] + 1.55])
            context.mesh.withFrame(
                { position: [0, 0], turns: 0 },
                () => paint(context, frame.rect([4.4, 9.4], [across - 0.05, across + 0.05])),
                -flood.depth,
            );
        context.addSight(frame.point(flood.standing, 8), 5, 'sombre');
    },
};

/** How far one car of the queue stands from the next, nose to tail. */
const queuePitch = 5;

/** How far one file of the queue stands from the next, with room to walk between past an open door. */
const fileSpacing = 3.7;

/**
 * A queue: the same car six times over in three files, nose to tail, headlamps lit and the light on inside, and every
 * driver's door standing open. It stands in the middle of the deck, which no doorway ever takes.
 */
const valetLane: Archetype = {
    zone: 'parking',
    label: 'Valet lane',
    weight: 1.6,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        context.standAlone();
        const frame = axisFrame(preferredAxis(context));
        const heading = random.pick([-1, 1] as const);
        const turns = frame.facingAlong(heading);
        const coat = random.pick(carPaints);
        const alike = twinsIn(context, 1);
        for (const across of [size / 2 - fileSpacing, size / 2, size / 2 + fileSpacing])
            for (const step of [-0.5, 0.5]) {
                const position = frame.point(size / 2 + step * queuePitch, across);
                const along = size / 2 + step * queuePitch;
                if (!context.placement.claim(frame.rect([along - 2.35, along + 2.35], [across - 1, across + 1])))
                    continue;

                const open = { side: 1, doors: ['front'], angle: 1 } as const;
                alike(() => addCar(context, { position, turns }, coat, { open }));
                // The lamps of the cars behind shine straight into a boot, so they are dimmer.
                lightHeadlamps(context, { position, turns }, step * heading > 0 ? 9 : 1.5);
                context.withFrame({ position, turns }, () => {
                    const [[doorX], [, tipZ]] = openDoorTip('saloon', 'front', 1, 1);
                    context.addLight([doorX + 0.2, 1, tipZ + 0.3], {
                        color: 0xffd9a0,
                        candela: 3,
                        behavior: steadyLight,
                    });
                });
            }
    },
};

export const parkingSetArchetypes = {
    ticketHall,
    carWash,
    floodedDeck,
    rooftopDeck,
    valetLane,
} satisfies Record<string, Archetype>;
