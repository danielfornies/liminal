import { addBacklitCeiling, letDaylightIn } from '../../construction/elements/backlit';
import { addBulb, addTroffer, addTubeLight } from '../../construction/elements/lighting';
import { addPlatform, stairsFootprint } from '../../construction/elements/platforms';
import { addColumn } from '../../construction/elements/structure';
import { addStorageCage } from '../../construction/props/basementProps';
import { addTree } from '../../construction/props/forestProps';
import { addGrassTuft } from '../../construction/props/groundCover';
import { addClawBath } from '../../construction/props/homeFurniture';
import {
    addCubicle,
    addDeskTower,
    addDrawerBlock,
    addGlassBooth,
    addOpenDrawer,
    addPostTubes,
    addVendingTwin,
    drawerFace,
    plainDeskHigh,
    vendingPitch,
} from '../../construction/props/officeHallProps';
import { addDesk, addOfficeChair, addTypingDesk } from '../../construction/props/officeProps';
import { addProjectionScreen } from '../../construction/props/schoolProps';
import type { SeededRandom } from '../../shared/random';
import { rectAround, rectOf } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';
import { axisFrame, axisFrameTowards, footprintOf, gridCenters, preferredAxis, solidSides, twinsIn } from './recipes';

/** The floors of the offices that are each made of one thing, and each done out and lit in a way of its own. */

/** Where the blocks of drawers stand along either wall of the records hall, and how wide each is: a lane between any two. */
const blocks = { from: [1.24, 5, 8.72, 12.48], wide: 5 * drawerFace[0] } as const;

/** The blocks of one quarter of the records hall, two of them run into one now and then, which shuts a lane. */
const quarterBlocks = (random: SeededRandom, [x, z]: readonly [number, number]): Rect[] => {
    const { from, wide } = blocks;
    const [x0, x1, z0, z1] = [from[x], from[x + 1], from[z], from[z + 1]];
    const joined = random.pick(['x', 'z', 'neither'] as const);
    if (joined === 'x') return [z0, z1].map((at) => rectOf(x0, at, x1 + wide, at + wide));
    if (joined === 'z') return [x0, x1].map((at) => rectOf(at, z0, at + wide, z1 + wide));

    return [x0, x1].flatMap((left) => [z0, z1].map((at) => rectOf(left, at, left + wide, at + wide)));
};

/**
 * The records: a town of filing drawers, blocks of them three and four storeys high with lanes between as wide as your
 * arms, some of the lanes shut. One drawer has been drawn right out, across a lane, over your head.
 */
const recordsHall: Archetype = {
    zone: 'office',
    label: 'Records hall',
    takesStairs: false,
    weight: 1.6,
    build: (context) => {
        context.standAlone();
        context.finishIn({ floor: 'officeLino', wallLower: 'officeSkirtGrey', wallUpper: 'officeBlockGreen' });
        context.raiseCeiling(9);
        const { random, size, placement } = context;
        for (const x of [0, 2])
            for (const z of [0, 2])
                for (const block of quarterBlocks(random, [x, z]))
                    if (
                        context.clearOfStairs(block) &&
                        placement.claim(block, { ignoreCorners: true, borderMargin: 0.1 })
                    )
                        addDrawerBlock(context, block, random.integer(14, 26));
        const middle = size / 2;
        const lane = blocks.from[2] - blocks.from[1] - blocks.wide;
        const drawer = { position: [blocks.from[1] + blocks.wide, 6.2] as Vec2, turns: 1 } as const;
        if (!placement.isFree(rectAround([6, 6.2], 0.2))) addOpenDrawer(context, drawer, 6, lane - 0.12);
        for (const at of [
            [middle, middle],
            [middle, 1.9],
            [middle, size - 1.9],
            [1.9, middle],
            [size - 1.9, middle],
            [4.3, 4.3],
            [size - 4.3, 4.3],
            [4.3, size - 4.3],
            [size - 4.3, size - 4.3],
        ] as const)
            addBulb(context, [at[0], 3.6, at[1]], { cableTop: context.ceilingHeight });
    },
};

/**
 * The post room: brass tubes out of the ceiling all round, running in like the rays of a star to turn down together over
 * one table, where one canister has come.
 */
const mailroom: Archetype = {
    zone: 'office',
    label: 'Mailroom',
    takesStairs: false,
    weight: 1.3,
    build: (context) => {
        context.standAlone();
        context.finishIn({ floor: 'officeParquet', wallLower: 'officePanelling', wallUpper: 'officePanelling' });
        context.raiseCeiling(4.6);
        const middle = context.size / 2;
        context.placement.reserve(rectAround([middle, middle], 1.3));
        addPostTubes(context, [middle, middle], 36, 6.6);
        addBulb(context, [middle, 2.5, middle], { cableTop: context.ceilingHeight });
        for (const x of [3, context.size - 3])
            for (const z of [3, context.size - 3])
                context.addLight([x, 2.6, z], { color: 0xffd9a0, candela: 4, behavior: steadyLight, fill: true });
    },
};

/** The lane between the vending machines: half its width, and how many machines stand down each side. */
const vending = { half: 1.7, count: 12 } as const;

/**
 * A break room that is nothing but machines: two ranks of them face to face down a dark floor, twelve a side and all the
 * same one, and no other light. From behind them you see only where it comes out at the ends.
 */
const breakRoom: Archetype = {
    zone: 'office',
    label: 'Break room',
    takesStairs: false,
    weight: 1.3,
    build: (context) => {
        context.standAlone();
        context.finishIn({ floor: 'officeLinoBlue', wallLower: 'serverBlack', wallUpper: 'officeFabricPanel' });
        const { size, placement } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        for (const sign of [-1, 1] as const)
            for (let machine = 0; machine < vending.count; machine++) {
                const along = middle + (machine - (vending.count - 1) / 2) * vendingPitch;
                const spot = {
                    position: frame.point(along, middle + sign * (vending.half + 0.42)),
                    turns: frame.facingAcross(sign > 0 ? -1 : 1),
                };
                const footprint = footprintOf(spot, [vendingPitch, 0.84]);
                if (context.clearOfStairs(footprint) && placement.claim(footprint)) addVendingTwin(context, spot);
            }
        for (const along of [3.4, 6.5, 9.5, 12.6]) {
            const [x, z] = frame.point(along, middle);
            context.addEmitter('vendingMachine', [x, 1, z]);
            context.addLight([x, 1.5, z], { color: 0xd8e6f2, candela: 3.2, behavior: steadyLight });
        }
    },
};

/**
 * Five meeting rooms of glass on a dark floor, each no bigger than a lift, each lit from its own ceiling, and one chair in
 * each, all of them facing the same way.
 */
const meetingPods: Archetype = {
    zone: 'office',
    label: 'Glass meeting pods',
    takesStairs: false,
    weight: 1.3,
    build: (context) => {
        context.standAlone();
        context.finishIn({ floor: 'officeGreyCarpet', wallLower: 'serverBlack', wallUpper: 'officeFabricPanel' });
        const { size } = context;
        const alike = twinsIn(context);
        const turns = axisFrame(preferredAxis(context)).facingAlong(1);
        const [step, wide] = [4.6, 2.6];
        for (const [x, z] of [
            [0, 0],
            [-step, -step],
            [step, -step],
            [-step, step],
            [step, step],
        ]) {
            const centre: Vec2 = [size / 2 + x, size / 2 + z];
            if (!context.placement.claim(rectAround(centre, wide / 2 + 0.05))) continue;

            addGlassBooth(context, { position: centre, turns }, wide);
            alike(() => addOfficeChair(context, { position: centre, turns }, 'executive'));
        }
    },
};

/** Where a desk stood on the floor that has been cleared: the rows, and the places along a row. */
const cleared = { rows: [2, 4.4, 11.6, 14], places: [2.4, 4.6, 6.8, 9.2, 11.4, 13.6] } as const;

/**
 * A floor cleared for a move. The carpet still shows where every desk stood, and in the middle, under a skylight, are the
 * desks, stood one on another as high as the roof, each storey turned a little further than the one under it.
 */
const moveOut: Archetype = {
    zone: 'office',
    label: 'Move-out floor',
    takesStairs: false,
    weight: 1.4,
    build: (context) => {
        context.standAlone();
        context.finishIn({
            floor: 'officeGreyCarpet',
            wallLower: 'officeSkirtGrey',
            wallUpper: 'officePlasterCeiling',
        });
        context.raiseCeiling(9.4);
        const { size, random, mesh } = context;
        const middle: Vec2 = [size / 2, size / 2];
        const frame = axisFrame(preferredAxis(context));
        for (const across of cleared.rows)
            for (const along of cleared.places)
                mesh.level(
                    'officeCarpetTiles',
                    frame.rect([along - 0.75, along + 0.75], [across - 0.375, across + 0.375]),
                    0.005,
                );
        context.placement.reserve(rectAround(middle, 1.9));
        const storeys = 11;
        addDeskTower(context, middle, storeys, random.pick([-1, 1]) * 0.13);
        addOfficeChair(
            context,
            { position: [middle[0], middle[1] + 0.75], turns: 0, elevation: storeys * plainDeskHigh, decay: 'whole' },
            'wooden',
        );
        addBacklitCeiling(context, rectAround(middle, 2.6), context.ceilingHeight, { strength: 4 });
    },
};

/**
 * Someone was giving a talk. Rows of chairs, all the same chair, face a white screen in the dark, and the projector is
 * still on.
 */
const conference: Archetype = {
    zone: 'office',
    label: 'Presentation',
    takesStairs: false,
    weight: 1,
    build: (context) => {
        context.standAlone();
        context.finishIn({ floor: 'officeGreyCarpet', wallLower: 'officePanelling', wallUpper: 'officePanelling' });
        context.raiseCeiling(3.6);
        const { size, placement } = context;
        const frame = axisFrameTowards(solidSides(context)[0] ?? axisFrame(preferredAxis(context)).endSide);
        const middle = size / 2;
        const alike = twinsIn(context);
        const screen = {
            position: frame.point(size - 2.2, middle),
            turns: frame.facingAlong(-1),
            decay: 'whole',
        } as const;
        if (placement.claim(footprintOf(screen, [4.6, 0.5]))) {
            addProjectionScreen(context, screen, 4.4, 'backlitMilk');
            const [x, z] = frame.point(size - 3.6, middle);
            context.addLight([x, 2, z], { color: 0xf2f5ff, candela: 9, behavior: steadyLight });
        }
        for (const along of [2.4, 3.7, 5, 6.3, 7.6, 8.9])
            for (const across of [4.3, 5, 5.7, 6.4, 9.6, 10.3, 11, 11.7]) {
                const chair = { position: frame.point(along, across), turns: frame.facingAlong(1) };
                if (placement.claim(footprintOf(chair, [0.46, 0.46])))
                    alike(() => addOfficeChair(context, chair, 'visitor'));
            }
    },
};

/**
 * The lobby the building was built round: one great tree, its crown up against a roof of frosted glass, in a square of
 * earth let into the marble, with a kerb to sit on.
 */
const atrium: Archetype = {
    zone: 'office',
    label: 'Office atrium',
    takesStairs: false,
    weight: 1.3,
    build: (context) => {
        context.standAlone();
        context.finishIn({
            floor: 'storeTerrazzo',
            wallLower: 'officePlasterCeiling',
            wallUpper: 'officePlasterCeiling',
        });
        context.raiseCeiling(11);
        const { size, random, mesh } = context;
        const middle: Vec2 = [size / 2, size / 2];
        letDaylightIn(context, random, {
            walls: 2,
            layout: 'wall',
            glass: 'backlitMilk',
            frame: 'metalDark',
            top: context.ceilingHeight - 0.5,
            strength: 1.2,
        });
        addBacklitCeiling(context, rectAround(middle, 5), context.ceilingHeight, { frame: 'metalDark', strength: 1.5 });
        const bed = rectAround(middle, 2.3);
        context.placement.reserve(rectAround(middle, 2.7));
        mesh.level('forestFloor', bed, 0.34);
        for (const [x0, z0, x1, z1] of [
            [-2.7, -2.7, 2.7, -2.3],
            [-2.7, 2.3, 2.7, 2.7],
            [-2.7, -2.3, -2.3, 2.3],
            [2.3, -2.3, 2.7, 2.3],
        ])
            mesh.box(
                'storeTerrazzo',
                [middle[0] + x0, 0, middle[1] + z0],
                [middle[0] + x1, 0.45, middle[1] + z1],
                ['bottom'],
            );
        context.addBoxCollider(rectAround(middle, 2.7), { top: 0.45 });
        for (const [x, z] of [
            [0, -2.5],
            [0, 2.5],
            [-2.5, 0],
            [2.5, 0],
        ])
            context.addSeat([middle[0] + x, 0.45, middle[1] + z], { span: 0 });
        addTree(
            context,
            { position: middle, turns: 0, elevation: 0.3, decay: 'whole' },
            { kind: 'broadleaf', height: 9.4, girth: 0.42 },
        );
    },
};

/** One desk under one lamp, in the middle of a floor where every other light has been put out. */
const dreamOffice: Archetype = {
    zone: 'office',
    label: 'Office of one desk',
    takesStairs: false,
    weight: 1,
    build: (context) => {
        context.standAlone();
        const { size } = context;
        const middle: Vec2 = [size / 2, size / 2];
        context.placement.reserve(rectAround(middle, 1.6));
        addTypingDesk(context, { position: middle, turns: 0, decay: 'whole' });
        addOfficeChair(context, { position: [middle[0], middle[1] + 0.85], turns: 2, decay: 'whole' }, 'wooden');
        addBulb(context, [middle[0], 1.75, middle[1]], { cableTop: context.ceilingHeight });
        for (const x of gridCenters(size, 4))
            for (const z of gridCenters(size, 4)) addTroffer(context, [x, z], 'x', 'dead');
    },
};

/**
 * A floor that has gone back to grass. The lights are on, the ceiling is as it was, and the desks stand in their rows, up to
 * their drawers in a meadow.
 */
const gardenFloor: Archetype = {
    zone: 'office',
    label: 'Garden floor',
    weight: 2,
    build: (context) => {
        context.standAlone();
        context.finishIn({ floor: 'grass' });
        const { random, size, placement } = context;
        letDaylightIn(context, random, { walls: 2, layout: 'tall', glass: 'backlitMilk' });
        const frame = axisFrame(preferredAxis(context));
        const alike = twinsIn(context);
        for (const across of [2.8, 5.6, 10.4, 13.2])
            for (const along of [3, 5.4, 10.6, 13]) {
                const desk = {
                    position: frame.point(along, across),
                    turns: frame.facingAcross(1),
                    decay: 'whole',
                } as const;
                if (placement.claim(footprintOf(desk, [1.5, 0.75])))
                    alike(() => addDesk(context, desk, 1.5, 0.75, { screen: true }));
            }
        for (let tuft = 0; tuft < 700; tuft++) {
            const at: Vec2 = [random.range(0.4, size - 0.4), random.range(0.4, size - 0.4)];
            // Trodden down along the ways through, long everywhere else.
            const way = Math.min(Math.abs(at[0] - size / 2), Math.abs(at[1] - size / 2));
            if (way > 0.7) addGrassTuft(context, random, at, random.range(0.4, 0.75), 'grassTuft');
        }
        for (const x of [4, size - 4])
            for (const z of [4, size - 4])
                addTroffer(context, [x, z], 'x', context.lampsOffAt([x, z]) ? 'dead' : 'lit');
    },
};

/** An empty floor held up by far more columns than it needs, papered as the walls are, a lamp only here and there. */
const voidOffice: Archetype = {
    zone: 'office',
    label: 'Floor of columns',
    takesStairs: false,
    weight: 1,
    build: (context) => {
        context.standAlone();
        const spots = gridCenters(context.size, context.size / 6);
        for (const x of spots)
            for (const z of spots) addColumn(context, [x, z], { style: 'bare', radius: 0.46, material: 'wallpaper' });
        for (const [x, z] of [
            [2.67, 5.33],
            [13.33, 2.67],
            [8, 8],
            [5.33, 13.33],
            [13.33, 10.67],
        ])
            addTroffer(context, [x, z], 'x', 'lit');
    },
};

/** Where the cages of a rank stand along the lane, each against the next. */
const cagePitch = 2.5;
const cages = [-2, -1, 0, 1, 2].map((place) => 8 + place * cagePitch);

/** What is kept in the basement of the building: a lane between wire cages, one chair locked in each, facing the lane. */
const cageStore: Archetype = {
    zone: 'office',
    label: 'Storage cages',
    takesStairs: false,
    weight: 1,
    build: (context) => {
        context.standAlone();
        context.finishIn({ floor: 'concrete', wallLower: 'officeBlockCream', wallUpper: 'officeBlockCream' });
        const { size, placement } = context;
        const frame = axisFrame(preferredAxis(context));
        const alike = twinsIn(context);
        for (const sign of [-1, 1] as const)
            for (const along of cages) {
                const cage = {
                    position: frame.point(along, size / 2 + sign * 2.7),
                    turns: frame.facingAcross(sign > 0 ? -1 : 1),
                    decay: 'whole',
                } as const;
                if (!placement.claim(footprintOf(cage, [cagePitch, 2.1]))) continue;

                addStorageCage(context, cage, [cagePitch, 2.1]);
                context.withoutSeats(() => alike(() => addOfficeChair(context, cage, 'wooden')));
            }
        for (const along of [2.9, 8, 13.1]) addTubeLight(context, frame.point(along, size / 2), frame.axis);
    },
};

/** The overseer's floor over the typing pool: how high, how long and how deep. */
const overseer = { high: 1.7, long: 3.4, deep: 2.4 } as const;

/**
 * A hall of typewriters, the same desk in every place and every chair pushed out alike, all facing a platform as high as
 * your head, with one desk up there looking back at them.
 */
const typingPool: Archetype = {
    zone: 'office',
    label: 'Typing pool',
    takesStairs: false,
    weight: 1.6,
    build: (context) => {
        context.standAlone();
        context.finishIn({ floor: 'officeParquet', wallLower: 'officeBlockGreen', wallUpper: 'officePlasterCeiling' });
        context.raiseCeiling(5.5);
        const { random, size, placement } = context;
        letDaylightIn(context, random, { walls: 2, layout: 'tall', glass: 'backlitMilk', top: 5 });
        const frame = axisFrameTowards(solidSides(context)[0] ?? axisFrame(preferredAxis(context)).endSide);
        const middle = size / 2;
        const stand = frame.rect(
            [size - 1.4 - overseer.deep, size - 1.4],
            [middle - overseer.long / 2, middle + overseer.long / 2],
        );
        const flight = { side: frame.acrossSides[random.integer(0, 1)], width: 1.3 };
        placement.reserve(stairsFootprint(stand, overseer.high, flight));
        addPlatform(context, stand, { height: overseer.high, material: 'officeParquet', stairs: [flight] });
        const seat = frame.point(size - 1.4 - overseer.deep + 0.9, middle);
        addDesk(
            context,
            { position: seat, turns: frame.facingAlong(1), elevation: overseer.high, decay: 'whole' },
            1.8,
        );
        const alike = twinsIn(context);
        for (const along of [2.4, 4.5, 6.6, 8.7])
            for (const across of [2.2, 4.1, 6, 10, 11.9, 13.8]) {
                const desk = {
                    position: frame.point(along, across),
                    turns: frame.facingAlong(-1),
                    decay: 'whole',
                } as const;
                if (!placement.claim(frame.rect([along - 1, along + 0.4], [across - 0.62, across + 0.62]))) continue;

                alike(() => addTypingDesk(context, desk));
                alike(() =>
                    addOfficeChair(
                        context,
                        { position: frame.point(along - 0.72, across), turns: frame.facingAlong(1), decay: 'whole' },
                        'wooden',
                    ),
                );
            }
        for (const along of [4, 10])
            for (const across of [4, 12]) addTroffer(context, frame.point(along, across), frame.axis);
    },
};

/** Cubicles in rows as on any floor of the building, and in every one of them, where the desk should be, a bath drawn full. */
const bathCubicles: Archetype = {
    zone: 'office',
    label: 'Cubicles with a bath in each',
    weight: 0.9,
    build: (context) => {
        context.standAlone();
        context.finishIn({ floor: 'officeCarpetTiles', wallLower: 'officeSkirtGrey', wallUpper: 'officeFabricPanel' });
        const { size, placement } = context;
        const frame = axisFrame(preferredAxis(context));
        const alike = twinsIn(context);
        const cubicle: Vec2 = [2.1, 2.5];
        for (const [row, across] of [2.4, 4.9, 11.1, 13.6].entries())
            for (const along of [2.4, 4.5, 6.6, 9.4, 11.5, 13.6]) {
                const place = { position: frame.point(along, across), turns: frame.facingAcross(row % 2 ? 1 : -1) };
                if (!placement.claim(footprintOf(place, cubicle))) continue;

                addCubicle(context, place, cubicle);
                alike(() => addClawBath(context, { ...place, decay: 'whole' }));
            }
        for (const x of gridCenters(size, 5.33))
            for (const z of gridCenters(size, 5.33)) addTroffer(context, [x, z], frame.axis);
    },
};

export const officeFloorArchetypes = {
    recordsHall,
    mailroom,
    breakRoom,
    meetingPods,
    moveOut,
    conference,
    atrium,
    dreamOffice,
    gardenFloor,
    voidOffice,
    cageStore,
    typingPool,
    fusedRoom: bathCubicles,
} satisfies Record<string, Archetype>;
