import type { ChunkContext } from '../../construction/ChunkContext';
import { addPendant, addTroffer, addTubeLight } from '../../construction/elements/lighting';
import { addPool } from '../../construction/elements/pool';
import { addCurtain } from '../../construction/elements/surreal';
import { addCar, carPaints } from '../../construction/props/car';
import { addCastBench } from '../../construction/props/castProps';
import { addArcadeCabinet, neonColors } from '../../construction/props/cityProps';
import { addPupilDesk } from '../../construction/props/classroomProps';
import { addDancer } from '../../construction/props/clubProps';
import { addGalleryBench, addGallerySpot, addStanchionRope } from '../../construction/props/galleryProps';
import { addArmchair, addBed, addChandelier, addGiltChair } from '../../construction/props/grandProps';
import { addFloorLamp } from '../../construction/props/homeProps';
import { addConferenceTable } from '../../construction/props/officeProps';
import { addCandleCrown, addNavePew } from '../../construction/props/sacredProps';
import { addThrone } from '../../construction/props/salonProps';
import { addLounger } from '../../construction/props/spaProps';
import { addPriceTag, addShowroomPendant } from '../../construction/props/storeProps';
import { polar } from '../../shared/geometry';
import { middleOfSpan } from '../../shared/math';
import { SeededRandom } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { dreamFinishOf } from './dreamRecipes';
import { dressFloor } from './galleryKit';
import { alongHeading, footprintOf, nudged } from './recipes';
import { type Seafront, seafrontRoom } from './seafrontKit';

/**
 * The rooms with their front on the sea, one for each kind of indoor place a beach runs up to. Each does one thing, and
 * does it facing the water.
 */

/** Rows of one thing facing the sea: how far the first stands back from the glass, and the next behind it. */
type Rows = {
    back: number;
    rows: number;
    apart: number;
    /** Where the things of a row stand across the room, from its middle. */
    across: readonly number[];
    /** The floor each takes, across the way it faces and along it. */
    footprint: Vec2;
};

/** Sets out rows facing the sea wherever the floor is free, each thing by its row and its place in it. */
const setOutRows = (
    context: ChunkContext,
    { frame, front }: Seafront,
    { back, rows, apart, across, footprint }: Rows,
    place: (placement: PropPlacement, row: number, index: number) => void,
): number => {
    let placed = 0;
    for (let row = 0; row < rows; row++)
        for (const [index, offset] of across.entries()) {
            const position = frame.point(front - back - row * apart, context.size / 2 + offset);
            const placement: PropPlacement = { position, turns: frame.facingAlong(1) };
            if (!context.placement.claim(footprintOf(placement, footprint))) continue;

            place(placement, row, index);
            placed++;
        }
    return placed;
};

/** Draws each of a set of things alike: from the same stream, begun again for every one. */
const alike = (context: ChunkContext): ((draw: () => void) => void) => {
    const seed = context.random.integer(0, 1e9);
    return (draw) => context.withRandom(new SeededRandom(seed), draw);
};

/**
 * The ballroom of a hotel, its long windows on the sea. The gilt chairs have been taken from the walls and set out in
 * rows to face it, the chandeliers are lit, and one chair has been turned round to watch whoever comes in.
 */
const hotelSeaBallroom = seafrontRoom('hotel', {
    label: 'Ballroom on the sea',
    front: {
        wall: 'marbleWhite',
        bays: [1, 1, 1, 1, 1],
        wayOut: 2,
        pier: 0.55,
        heights: [0, 5.3],
        glazing: { frame: 'grandOak', panes: [3, 5], bar: 0.04 },
        door: { style: 'glass', left: 0.7 },
    },
    furnish: (context, seafront) => {
        const { random, size } = context;
        const { frame, front, bays } = seafront;
        dressFloor(context, 'grandParquet');
        const rows = random.integer(3, 4);
        const across = [-3.4, -2.7, -2, -1.3, 1.3, 2, 2.7, 3.4];
        const [turnedRow, turnedSeat] = [random.integer(0, rows - 1), random.integer(0, across.length - 1)];
        const matching = alike(context);
        setOutRows(
            context,
            seafront,
            { back: 4.2, rows, apart: 1.15, across, footprint: [0.6, 0.6] },
            (at, row, seat) => {
                const turned = row === turnedRow && seat === turnedSeat;
                const placement = nudged(random, turned ? { ...at, turns: frame.facingAlong(-1) } : at, 0.04, 0.02);
                matching(() => addGiltChair(context, placement));
            },
        );
        for (const offset of [-4, 4])
            addChandelier(context, frame.point(front - 7.4, size / 2 + offset), context.ceilingHeight - 2, 0.95);
        if (!seafront.isOnSea) return;

        for (const [from, to] of bays)
            for (const [start, end] of [
                [from - 0.12, from + 0.34],
                [to - 0.34, to + 0.12],
            ])
                addCurtain(context, frame.point(front - 0.22, start), frame.point(front - 0.22, end), [0.03, 5.5]);
    },
});

/** A state room of the palace with nothing in it but a throne, and a red carpet that runs from its foot out to the sea. */
const palaceSeaThrone = seafrontRoom('palace', {
    label: 'Throne before the sea',
    front: {
        wall: 'marbleWhite',
        bays: [1, 1, 1.15, 1, 1],
        wayOut: 2,
        pier: 0.7,
        heights: [0, 7.2],
        glazing: { frame: 'gold', panes: [3, 6], bar: 0.045 },
    },
    furnish: (context, { frame, front }) => {
        const { size, random } = context;
        const middle = size / 2;
        const position = frame.point(front - 8.6, middle);
        if (context.placement.claim(rectAround(position, 1))) {
            addThrone(context, { position, turns: frame.facingAlong(1) });
            context.mesh.level('velvet', frame.rect([front - 7.8, size], [middle - 0.8, middle + 0.8]), 0.014);
            context.placement.reserve(frame.rect([front - 7.8, size], [middle - 0.8, middle + 0.8]));
        }
        const radius = random.range(1, 1.25);
        for (const offset of [-4.4, 4.4])
            addChandelier(context, frame.point(front - 6, middle + offset), context.ceilingHeight - 3.2, radius);
    },
});

/** A boardroom behind a wall of glass: one long table, every chair on the one side of it, facing the sea. */
const officeSeaBoardroom = seafrontRoom('office', {
    label: 'Boardroom on the sea',
    front: {
        wall: 'metalPaint',
        bays: [1, 1, 1, 1, 1],
        wayOut: 0,
        pier: 0.14,
        heights: [0, 2.7],
        glazing: { frame: 'metalDark', panes: [2, 1], bar: 0.04 },
        door: { style: 'glass', left: 0 },
    },
    furnish: (context, { frame, front }) => {
        const { size } = context;
        const middle = size / 2 + 0.6;
        const [length, table] = [7.6, front - 4.4];
        if (context.placement.claim(frame.rect([table - 1.7, table + 0.8], [middle - length / 2, middle + length / 2])))
            addConferenceTable(
                context,
                { position: frame.point(table, middle), turns: frame.facingAlong(1) },
                length,
                [-1],
            );
        for (const back of [3.4, 7, 10.6])
            for (const offset of [-4.8, 0, 4.8])
                addTroffer(
                    context,
                    frame.point(front - back, size / 2 + offset),
                    frame.axis,
                    back > 9 ? 'dead' : 'lit',
                );
    },
});

/** A white room of the gallery whose only work is the sea: a great gilt frame round it, a rope before it, and a bench. */
const gallerySeaView = seafrontRoom('gallery', {
    label: 'The sea, framed',
    front: {
        wall: 'galleryWhite',
        bays: [0.24, 1],
        wayOut: 0,
        pier: 1.1,
        heights: [0.75, 4.9],
        glazing: { frame: 'gold', panes: [1, 1], bar: 0.16 },
    },
    furnish: (context, { frame, front, bays, isOnSea }) => {
        const [, [from, to]] = bays;
        const middle = (from + to) / 2;
        const bench = frame.point(front - 6.2, middle);
        if (context.placement.claim(footprintOf({ position: bench, turns: frame.facingAlong(1) }, [2.6, 0.8])))
            addGalleryBench(context, { position: bench, turns: frame.facingAlong(1) }, 2.4);
        if (isOnSea) {
            addStanchionRope(context, frame.point(front - 1.7, from + 0.6), frame.point(front - 1.7, to - 0.6));
            const label = frame.rect([front - 0.015, front], [from - 0.62, from - 0.36]);
            context.mesh.box('plasticWhite', [label.x0, 1.3, label.z0], [label.x1, 1.48, label.z1]);
        }
        for (const offset of [-3, 0, 3])
            addGallerySpot(context, frame.point(front - 3.2, middle + offset), context.ceilingHeight, 7);
    },
});

/** A classroom whose desks have all been turned from the board to the window, and left in their rows. */
const schoolSeaClassroom = seafrontRoom('school', {
    label: 'Classroom facing the sea',
    front: {
        wall: 'schoolBlockCream',
        bays: [1, 1, 0.7, 1, 1],
        wayOut: 2,
        pier: 0.35,
        heights: [0.8, 3],
        glazing: { frame: 'plasticWhite', panes: [3, 2], bar: 0.05 },
        door: { style: 'glass', left: 0.5 },
    },
    furnish: (context, seafront) => {
        const { random, size } = context;
        const { frame, front } = seafront;
        const matching = alike(context);
        const kind = random.pick(['iron', 'single'] as const);
        const across = [-4.8, -3.1, -1.4, 1.4, 3.1, 4.8];
        setOutRows(context, seafront, { back: 3, rows: 4, apart: 1.75, across, footprint: [1.3, 1.6] }, (at) =>
            matching(() => addPupilDesk(context, nudged(random, at, 0.03, 0.02), kind)),
        );
        for (const back of [3, 7, 11])
            for (const offset of [-4, 4])
                addTubeLight(context, frame.point(front - back, size / 2 + offset), frame.axis);
    },
});

/** A deck of a car park open to the wind over a low wall, the cars nosed up to it to look at the sea, one door left open. */
const parkingSeaDeck = seafrontRoom('parking', {
    label: 'Parked before the sea',
    front: {
        wall: 'garageConcrete',
        bays: [1, 1, 0.55, 1, 1],
        wayOut: 2,
        pier: 0.45,
        heights: [0.95, 2.5],
    },
    furnish: (context, seafront) => {
        const { random, size } = context;
        const { frame, front } = seafront;
        const across = [-6, -3.3, 3.3, 6];
        const left = random.integer(0, across.length - 1);
        const paints = random.shuffle([...carPaints]);
        setOutRows(
            context,
            seafront,
            { back: 3.8, rows: 1, apart: 0, across, footprint: [2.1, 4.8] },
            (at, _row, bay) =>
                addCar(context, nudged(random, at, 0.03, 0.05), paints[bay], {
                    worn: true,
                    ...(bay === left ? { open: { side: 1, doors: ['front'], angle: 1 } } : {}),
                }),
        );
        for (const back of [4, 10])
            for (const offset of [-5, 0, 5])
                addTubeLight(
                    context,
                    frame.point(front - back, size / 2 + offset),
                    frame.axis,
                    random.weighted({ lit: 4, flickering: 1, dead: 2 }),
                );
    },
});

/** A concrete hall shut to everything but the horizon: one long slot at the height of the eye, and one bench before it. */
const brutalistSeaSlot = seafrontRoom('brutalist', {
    label: 'Slot on the horizon',
    front: {
        wall: 'boardConcrete',
        bays: [0.16, 1],
        wayOut: 0,
        pier: 0.8,
        heights: [1.15, 2.4],
        glazing: { frame: 'metalDark', panes: [1, 1], bar: 0.03 },
    },
    furnish: (context, { frame, front, bays }) => {
        const middle = middleOfSpan(bays[1]);
        const placement: PropPlacement = { position: frame.point(front - 5, middle), turns: frame.facingAlong(1) };
        if (context.placement.claim(footprintOf(placement, [5, 0.9]))) addCastBench(context, placement, 4.8);
        const over = frame.point(front - 5, middle);
        addPendant(context, over, 3.6);
    },
});

/** A hall of the megastructure thirty metres high, glass from the floor to its roof, and in it one armchair and a lamp. */
const megastructureSeaChair = seafrontRoom('megastructure', {
    label: 'One chair before the ocean',
    front: {
        wall: 'megaConcrete',
        bays: [1, 1, 1, 1, 1],
        wayOut: 0,
        pier: 0.9,
        heights: [0, 26],
        glazing: { frame: 'metalDark', panes: [1, 7], bar: 0.09 },
    },
    furnish: (context, { frame, front }) => {
        const middle = context.size / 2;
        const position = frame.point(front - 7, middle);
        if (!context.placement.claim(frame.rect([front - 7.6, front - 6.4], [middle - 0.6, middle + 1.4]))) return;

        addArmchair(context, { position, turns: frame.facingAlong(1) }, 'grandLeather');
        addFloorLamp(context, { position: frame.point(front - 7.2, middle + 1), turns: frame.facingAlong(1) });
    },
});

/** An arcade by the sea at closing time: the cabinets have been turned round, and all of them play to the window. */
const arcadeSeaCabinets = seafrontRoom('arcade', {
    label: 'Arcade facing the sea',
    front: {
        wall: 'darkPaint',
        bays: [1, 1, 0.8, 1, 1],
        wayOut: 2,
        pier: 0.3,
        heights: [0, 3.4],
        glazing: { frame: 'chrome', panes: [2, 2], bar: 0.05 },
        door: { style: 'glass', left: 0.9 },
    },
    furnish: (context, seafront) => {
        const { random } = context;
        const marquee = random.pick(neonColors);
        const across = [-5.6, -4.6, -3.6, -2.6, 2.6, 3.6, 4.6, 5.6];
        setOutRows(
            context,
            seafront,
            { back: 3.6, rows: 2, apart: 3.4, across, footprint: [0.9, 1.1] },
            (at, row, index) => addArcadeCabinet(context, at, marquee, { castsLight: row === 0 && index % 2 === 0 }),
        );
    },
});

/** A club whose crowd has stopped dancing and turned to the glass, every one of them looking out to sea. */
const clubSeaCrowd = seafrontRoom('club', {
    label: 'Crowd facing the sea',
    front: {
        wall: 'clubBlack',
        bays: [1, 1, 1],
        wayOut: 0,
        pier: 0.4,
        heights: [0, 5.4],
        glazing: { frame: 'metalDark', panes: [3, 3], bar: 0.06 },
    },
    furnish: (context, seafront) => {
        const { random } = context;
        const across = [-4.8, -3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6, 4.8];
        setOutRows(context, seafront, { back: 3.4, rows: 4, apart: 1.5, across, footprint: [0.7, 0.7] }, (at) => {
            // They stand as a crowd does, not in ranks, and there is a way between them.
            if (random.chance(0.45)) return;

            const pose = random.weighted({ standing: 5, armsCrossed: 1, pointing: 0.25 });
            addDancer(context, nudged(random, at, 0.12, 0.18), pose, { crowd: 'packed' });
        });
    },
});

/** A chapel whose pews face no altar: where it would stand the wall is clear glass, and the sea. */
const cathedralSeaChapel = seafrontRoom('cathedral', {
    label: 'Pews before the sea',
    front: {
        wall: 'gothicStone',
        bays: [1, 1, 1, 1, 1],
        wayOut: 2,
        pier: 0.9,
        heights: [0, 15],
        glazing: { frame: 'gothicStone', panes: [2, 7], bar: 0.09 },
    },
    furnish: (context, seafront) => {
        const { frame, front } = seafront;
        setOutRows(
            context,
            seafront,
            { back: 4.4, rows: 4, apart: 1.7, across: [-3.2, 3.2], footprint: [4, 0.95] },
            (at) => addNavePew(context, at, 3.8),
        );
        for (const offset of [-3.2, 3.2])
            addCandleCrown(context, frame.point(front - 7.5, context.size / 2 + offset), 5.4, 0.9);
    },
});

/** A pool of the white rooms that runs to the foot of the glass, so that its water seems to go on into the sea's. */
const poolroomsSeaPool = seafrontRoom('poolrooms', {
    label: 'Pool running out to sea',
    front: {
        wall: 'dreamWall',
        bays: [0.2, 1, 0.2],
        wayOut: 0,
        pier: 0.7,
        heights: [0, 4.1],
        glazing: { frame: 'dreamWall', panes: [1, 1], bar: 0.06 },
    },
    furnish: (context, { frame, front, bays }) => {
        const [from, to] = [bays[1][0] + 0.6, bays[1][1] - 0.6];
        // Shorter where a stair stands at the back of the room.
        const start = [5, 6.5, 8, 9.5].find((along) =>
            context.clearOfStairs(frame.rect([along - 1.4, front], [from - 0.4, to + 0.4])),
        );
        if (start === undefined) return;

        addPool(context, frame.rect([start, front - 1.5], [from, to]), {
            depth: 1.2,
            stepsFrom: frame.startSide,
            finish: dreamFinishOf(context),
        });
    },
});

/** A rest hall of the baths: a row of loungers before the glass, laid back to look at the sea and nobody in them. */
const spaSeaLoungers = seafrontRoom('spa', {
    label: 'Loungers before the sea',
    front: {
        wall: 'plasterWall',
        bays: [1, 1, 1, 1, 1],
        wayOut: 2,
        pier: 0.6,
        heights: [0, 4.6],
        glazing: { frame: 'teak', panes: [2, 3], bar: 0.05 },
        door: { style: 'sauna', left: 0 },
    },
    furnish: (context, seafront) => {
        const { frame, front } = seafront;
        const matching = alike(context);
        const across = [-5.4, -3.8, -2.2, 2.2, 3.8, 5.4];
        setOutRows(context, seafront, { back: 3.4, rows: 1, apart: 0, across, footprint: [0.9, 2.1] }, (at) =>
            matching(() => addLounger(context, at)),
        );
        for (const offset of [-3.8, 3.8]) addPendant(context, frame.point(front - 7.5, context.size / 2 + offset), 3.4);
    },
});

/** The bed department of the store: every bed made up, priced and set to wake to the same view. */
const furnitureStoreSeaBeds = seafrontRoom('furnitureStore', {
    label: 'Beds facing the sea',
    front: {
        wall: 'showroomWall',
        bays: [1, 1, 0.7, 1, 1],
        wayOut: 2,
        pier: 0.25,
        heights: [0, 3.9],
        glazing: { frame: 'metalDark', panes: [2, 1], bar: 0.05 },
        door: { style: 'glass', left: 0 },
    },
    furnish: (context, seafront) => {
        const { random, size } = context;
        const { frame, front } = seafront;
        const matching = alike(context);
        const across = [-5.4, -2.8, 2.8, 5.4];
        setOutRows(context, seafront, { back: 3.5, rows: 2, apart: 3.7, across, footprint: [2, 2.7] }, (at) => {
            matching(() => addBed(context, at, 'linen'));
            const [x, z] = at.position;
            const heading = alongHeading(frame);
            const foot = polar([x, z], heading, 1.5);
            if (random.chance(0.7)) addPriceTag(context, { position: foot, turns: at.turns });
        });
        for (const back of [3.5, 7.2])
            for (const offset of [-4.1, 4.1])
                addShowroomPendant(context, frame.point(front - back, size / 2 + offset), 2.6, {
                    shade: 'linen',
                    lit: true,
                    castsLight: true,
                });
    },
});

/** An amber hall with nothing between it and the dunes: its front is bare piers, and the beach has begun to come in. */
const amberSeaPiers = seafrontRoom('amberHalls', {
    label: 'Piers open to the sea',
    front: { wall: 'amberStone', bays: [1, 1, 1, 1], wayOut: 1, pier: 1.3, heights: [0, 9.5] },
    furnish: () => {},
});

export const seafrontArchetypes = {
    hotelSeaBallroom,
    palaceSeaThrone,
    officeSeaBoardroom,
    gallerySeaView,
    schoolSeaClassroom,
    parkingSeaDeck,
    brutalistSeaSlot,
    megastructureSeaChair,
    arcadeSeaCabinets,
    clubSeaCrowd,
    cathedralSeaChapel,
    poolroomsSeaPool,
    spaSeaLoungers,
    furnitureStoreSeaBeds,
    amberSeaPiers,
} satisfies Record<string, Archetype>;
