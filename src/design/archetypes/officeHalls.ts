import type { ChunkContext } from '../../construction/ChunkContext';
import { addBacklitCeiling, letDaylightIn } from '../../construction/elements/backlit';
import { addTroffer } from '../../construction/elements/lighting';
import { addColumn } from '../../construction/elements/structure';
import { addWallPanel } from '../../construction/elements/wallDecor';
import { addCardCatalogue, addShelving, addStorageCage } from '../../construction/props/basementProps';
import { addCoatStand } from '../../construction/props/homeProps';
import {
    addBoxStack,
    addCableTray,
    addCallBay,
    addConferenceTable,
    addDesk,
    addFilingCabinet,
    addGlassScreen,
    addKitchenette,
    addLockerBank,
    addMailTrolley,
    addMovingBoxes,
    addOfficeChair,
    addOfficeTree,
    addPaperSpill,
    addPhotocopier,
    addPigeonholes,
    addPlanter,
    addReceptionCounter,
    addRoundTable,
    addServerRack,
    addStackedChairs,
    addTypingDesk,
    addVendingMachine,
    addWaitingBench,
    addWasteBin,
    addWaterCooler,
    addWhiteboardStand,
} from '../../construction/props/officeProps';
import { addPlant } from '../../construction/props/spaProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import { buildInteriorWall } from '../../construction/walls';
import type { SeededRandom } from '../../shared/random';
import { rectAround, rectOf } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { addArtwork } from '../artworks';
import type { Archetype } from './archetype';
import {
    type AxisFrame,
    axisFrame,
    ceilingLightGrid,
    claimAgainstRoomWall,
    fixtureState,
    gridCenters,
    meetsEdgeDoor,
    nudged,
    preferredAxis,
    randomTurns,
    solidSides,
} from './recipes';

/** The whole chunk as a room, for props that stand against its walls. */
const wholeRoom = (context: ChunkContext): Rect => rectOf(0, 0, context.size, context.size);

/** A prop `size` (width, depth) standing against the edge wall at `side`, its origin `depth` off the wall. */
const hug = (context: ChunkContext, side: Side, size: Vec2, depth: number, offset = 0): PropPlacement | null =>
    claimAgainstRoomWall(context, wholeRoom(context), side, size, depth, offset);

const troffersOf = (context: ChunkContext, odds = { flickering: 0.06, dead: 0.08 }) =>
    ({
        kind: 'troffer',
        spacing: 4,
        axis: context.random.chance(0.5) ? 'x' : 'z',
        odds,
    }) as const;

const dayGlasses = ['backlitPanes', 'backlitMilk', 'backlitReeded', 'backlitPanesWarm', 'backlitGlassBlock'] as const;

/** Lets the day in on `odds`, through ribbon, tall or clerestory windows: the lamps put up after it mostly stay off. */
const maybeDaylight = (
    context: ChunkContext,
    odds: number,
    layout?: 'ribbon' | 'tall' | 'clerestory' | 'wall' | 'squares',
    walls?: number,
): boolean => {
    const { random } = context;
    if (!random.chance(odds)) return false;

    return (
        letDaylightIn(context, random, {
            glass: random.pick(dayGlasses),
            layout,
            walls: walls ?? random.integer(1, 2),
        }) > 0
    );
};

/** Where a seated person's chair stands, `distance` in front of a desk, turned back to face it. */
const seatAt = (frame: AxisFrame, along: number, across: number, sign: 1 | -1, distance: number): PropPlacement => ({
    position: frame.point(along, across + sign * distance),
    turns: frame.facingAcross(sign > 0 ? -1 : 1),
});

/** A few things left about, wherever they fit clear of the walls. */
const strew = (
    context: ChunkContext,
    wanted: number,
    kinds: readonly ((c: ChunkContext, p: PropPlacement) => void)[],
): void => {
    const { random, size } = context;
    let placed = 0;
    for (let attempt = 0; attempt < wanted * 4 && placed < wanted; attempt++) {
        const position: Vec2 = [random.range(1.4, size - 1.4), random.range(1.4, size - 1.4)];
        if (!context.isClear(rectAround(position, 1.1)) || !context.placement.claim(rectAround(position, 0.5)))
            continue;

        random.pick(kinds)(context, { position, turns: randomTurns(random), pose: { yaw: random.range(-0.7, 0.7) } });
        placed++;
    }
};

/**
 * Rows of bays back to back under headsets and fabric panels, an aisle between each pair, a gap through
 * every row, light from a ribbon of frosted glass down one wall.
 */
const callCentre: Archetype = {
    zone: 'office',
    label: 'Call centre',
    weight: 2,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        maybeDaylight(context, 0.6, random.pick(['ribbon', 'clerestory'] as const));
        const panel = random.pick(['officeFabricPanel', 'officeFabricPanelRust', 'fabricDark'] as const);
        const centres = random.pick([[4.6], [3.9, 11.7], [11.4]]);
        for (const centre of centres) {
            const gap = random.range(5, 11);
            for (const sign of [-1, 1] as const) {
                const back = centre + sign * 0.56;
                for (let along = 2; along < size - 1.8; along += 1.35) {
                    if (Math.abs(along - gap) < 1.3) continue;

                    const reach = [back - 0.58 * 0 - (sign > 0 ? 0.6 : 1.1), back + (sign > 0 ? 1.1 : 0.6)];
                    const footprint = frame.rect(
                        [along - 0.68, along + 0.68],
                        [Math.min(...reach), Math.max(...reach)],
                    );
                    if (!context.placement.claim(footprint)) continue;

                    addCallBay(context, { position: frame.point(along, back), turns: frame.facingAcross(sign) }, panel);
                }
            }
        }
        ceilingLightGrid(context, troffersOf(context, { flickering: 0.1, dead: 0.12 }));
        strew(context, random.integer(1, 3), [addWaterCooler, addWasteBin, (c, p) => addPlant(c, p)]);
    },
};

/** A hall of typewriters in rows all facing one way, a supervisor's desk at the end facing them, tall windows. */
const typingPool: Archetype = {
    zone: 'office',
    label: 'Typing pool',
    weight: 1.6,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        maybeDaylight(context, 0.75, 'tall', 2);
        const sign = random.chance(0.5) ? 1 : -1;
        const rowAt = [2.3, 4.7, 7.1, 9.5, 11.9];
        const pitch = random.pick([2.2, 2.5]);
        for (const across of rowAt) {
            for (let along = 2.6; along < size - 1.6; along += pitch) {
                if (random.chance(0.08)) continue;

                const reach = sign > 0 ? [across - 0.4, across + 1.35] : [across - 1.35, across + 0.4];
                if (!context.placement.claim(frame.rect([along - 0.7, along + 0.7], reach as Vec2))) continue;

                const desk: PropPlacement = nudged(
                    random,
                    { position: frame.point(along, across), turns: frame.facingAcross(sign) },
                    0.03,
                );
                addTypingDesk(context, desk);
                if (random.chance(0.9))
                    addOfficeChair(context, nudged(random, seatAt(frame, along, across, sign, 0.8), 0.5), 'wooden');
            }
        }
        // The supervisor's desk at the end of the room looks back along the rows.
        const head = frame.point(size - 1.3, size / 2);
        if (context.placement.claim(rectAround(head, 1.2, 1.2)))
            addDesk(context, { position: head, turns: frame.facingAlong(-1) }, 1.8);
        ceilingLightGrid(context, troffersOf(context));
        strew(context, 1, [addFilingCabinet, addCoatStand]);
    },
};

/** A long table under a window wall, chairs all round it, a whiteboard that still holds the last meeting's plan. */
const boardroom: Archetype = {
    zone: 'office',
    label: 'Boardroom',
    weight: 1.4,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        if (!maybeDaylight(context, 0.8, random.pick(['wall', 'tall'] as const), 2))
            maybeDaylight(context, 1, 'ribbon', 1);
        const length = random.pick([5.2, 6, 6.8]);
        const middle: Vec2 = [size / 2, size / 2];
        const reach =
            frame.axis === 'x' ? rectAround(middle, length / 2 + 0.8, 1.4) : rectAround(middle, 1.4, length / 2 + 0.8);
        if (context.placement.claim(reach))
            addConferenceTable(context, { position: middle, turns: frame.axis === 'x' ? 0 : 1 }, length);
        for (const side of random.shuffle(solidSides(context))) {
            const board = hug(context, side, [1.4, 0.6], 0.35, random.range(-3, 3));
            if (board) {
                addWhiteboardStand(context, board);
                break;
            }
        }
        for (const side of solidSides(context).slice(0, 2)) {
            const credenza = hug(context, side, [2.2, 0.6], 0.34, random.range(-3, 3));
            if (credenza) addDesk(context, credenza, 2.0, 0.55);
        }
        const walls = solidSides(context);
        const tree = walls.length > 0 && hug(context, random.pick(walls), [0.8, 0.8], 0.4, random.range(-5, 5));
        if (tree) addOfficeTree(context, tree, random.range(1.8, 2.4));
        ceilingLightGrid(context, troffersOf(context, { flickering: 0.05, dead: 0.1 }));
    },
};

/** Cell-index pairs of a grid's inner walls, as in the backrooms maze. */
type CellWall = { from: Vec2; to: Vec2; cells: [number, number] };

const cellWalls = (count: number, cell: number): CellWall[] => {
    const walls: CellWall[] = [];
    for (let i = 0; i < count; i++)
        for (let j = 0; j < count; j++) {
            const index = i * count + j;
            if (i < count - 1)
                walls.push({
                    from: [(i + 1) * cell, j * cell],
                    to: [(i + 1) * cell, (j + 1) * cell],
                    cells: [index, index + count],
                });
            if (j < count - 1)
                walls.push({
                    from: [i * cell, (j + 1) * cell],
                    to: [(i + 1) * cell, (j + 1) * cell],
                    cells: [index, index + 1],
                });
        }
    return walls;
};

/** Which of the cell walls a random tree of paths leaves standing between rooms: every cell stays reachable. */
const treeOf = (random: SeededRandom, count: number, walls: CellWall[]): Set<CellWall> => {
    const parent = Array.from({ length: count * count }, (_, index) => index);
    const root = (cell: number): number => (parent[cell] === cell ? cell : (parent[cell] = root(parent[cell])));
    const tree = new Set<CellWall>();
    for (const wall of random.shuffle([...walls])) {
        const [a, b] = wall.cells.map(root);
        if (a === b) continue;

        parent[a] = b;
        tree.add(wall);
    }
    return tree;
};

/** Chest-high fabric partitions in a lattice of cells, a desk and a chair in most, gaps in the walls between. */
const cubicleMaze: Archetype = {
    zone: 'office',
    label: 'Cubicle maze',
    takesStairs: false,
    weight: 2,
    build: (context) => {
        const { random, size } = context;
        const count = 3;
        const cell = size / count;
        const finish = {
            lower: random.pick(['officeFabricPanel', 'officeFabricPanelRust'] as const),
            upper: 'officeFabricPanel',
            wainscotHeight: 0,
        } as const;
        const walls = cellWalls(count, cell);
        const tree = treeOf(random, count, walls);
        for (const wall of walls) {
            const open = tree.has(wall) || random.chance(0.4);
            const openings = [];
            if (open) {
                const along = wall.from[0] === wall.to[0] ? wall.from[1] : wall.from[0];
                const start = along + random.range(0.5, cell - 2.4);
                openings.push({ start, end: start + random.range(1.5, 2.2), height: 1.7 });
            }
            if (meetsEdgeDoor(context, wall.from, wall.to, 0.1)) continue;

            buildInteriorWall(context, wall.from, wall.to, { openings, thickness: 0.07, height: 1.65, finish });
        }
        for (const x of gridCenters(size, cell))
            for (const z of gridCenters(size, cell)) {
                if (random.chance(0.15)) continue;

                const desk: PropPlacement = { position: [x, z], turns: randomTurns(random) };
                if (!context.placement.claim(rectAround([x, z], 1.0, 1.0))) continue;

                const heading = desk.turns;
                addDesk(context, desk, 1.5, 0.75, { screen: true });
                const away = [
                    [0, 0.8],
                    [-0.8, 0],
                    [0, -0.8],
                    [0.8, 0],
                ][heading] as Vec2;
                addOfficeChair(
                    context,
                    { position: [x + away[0], z + away[1]], turns: ((heading + 2) % 4) as 0 | 1 | 2 | 3 },
                    'task',
                );
            }
        for (const x of gridCenters(size, cell))
            for (const z of gridCenters(size, cell))
                addTroffer(
                    context,
                    [x, z],
                    'x',
                    context.lampsOffAt([x, z])
                        ? 'dead'
                        : fixtureState(random, { flickering: 0.12, dead: 0.2 }, context.blackoutAt([x, z])),
                );
    },
};

/** Pigeonholes and sorting tables: the post of a building that has stopped sending any, still in its slots. */
const mailroom: Archetype = {
    zone: 'office',
    label: 'Mailroom',
    weight: 1.2,
    build: (context) => {
        const { random, size } = context;
        maybeDaylight(context, 0.35, 'clerestory', 1);
        for (const side of solidSides(context).slice(0, 2)) {
            const bank = hug(context, side, [2.2, 0.36], 0.18, random.range(-4, 4));
            if (bank) addPigeonholes(context, bank, 6, random.integer(5, 7));
        }
        const frame = axisFrame(preferredAxis(context));
        for (const across of [5.4, 10.6]) {
            const centre = frame.point(size / 2 + random.range(-1, 1), across);
            const half: Vec2 = frame.axis === 'x' ? [2.1, 0.7] : [0.7, 2.1];
            if (!context.placement.claim(rectAround(centre, half[0], half[1]))) continue;

            for (const x of [-1.2, 0, 1.2])
                addDesk(
                    context,
                    {
                        position: frame.point(size / 2 + x + (centre[frame.axis === 'x' ? 0 : 1] - size / 2), across),
                        turns: frame.facingAcross(1),
                    },
                    1.2,
                    0.7,
                );
        }
        strew(context, random.integer(3, 6), [addMailTrolley, addBoxStack, addPaperSpill, addWasteBin, addMovingBoxes]);
        ceilingLightGrid(context, troffersOf(context));
    },
};

/** Rows of black cabinets between cold aisles, cable trays slung over them, green lights where nothing was switched off. */
const serverRoom: Archetype = {
    zone: 'office',
    label: 'Server room',
    takesStairs: false,
    weight: 1,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const sign = random.pick([1, -1] as const);
        for (const across of [4.4, 11.6]) {
            const start = random.range(2.4, 3.6);
            for (let row = 0; row < 2; row++) {
                const facing = row === 0 ? 1 : -1;
                const at = across + (row === 0 ? -0.62 : 0.62) * sign;
                for (let along = start; along < size - 2.2; along += 0.64) {
                    if (Math.abs(along - size / 2) < 0.9) continue;
                    if (!context.placement.claim(frame.rect([along - 0.32, along + 0.32], [at - 0.52, at + 0.52])))
                        continue;

                    addServerRack(
                        context,
                        { position: frame.point(along, at), turns: frame.facingAcross((facing * sign) as 1 | -1) },
                        random.integer(6, 10),
                    );
                }
            }
            addCableTray(context, frame.point(2, across), frame.point(size - 2, across), 0.45);
        }
        addCableTray(context, frame.point(size / 2, 1), frame.point(size / 2, size - 1), 0.4);
        // Cold light, mostly gone off: the room does not need anyone to see it.
        ceilingLightGrid(context, {
            kind: 'tube',
            spacing: 4,
            axis: frame.axis,
            odds: { flickering: 0.1, dead: 0.45 },
        });
        strew(context, 1, [addWasteBin]);
    },
};

/** Aisles of shelving and filing cabinets, a card catalogue, a reading table under one lamp: where the paper went. */
const recordsHall: Archetype = {
    zone: 'office',
    label: 'Records hall',
    weight: 1.4,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        maybeDaylight(context, 0.45, 'clerestory', 1);
        for (const across of [2.1, 4.4, 6.7, 9.0, 11.3, 13.6]) {
            if (random.chance(0.12)) continue;
            const half = random.range(3.2, 5.5);
            const centre = size / 2 + random.range(-1.8, 1.8);
            const length = half * 2;
            const spot: PropPlacement = { position: frame.point(centre, across), turns: frame.axis === 'x' ? 0 : 1 };
            const reach: Vec2 = frame.axis === 'x' ? [half, 0.3] : [0.3, half];
            if (context.placement.claim(rectAround(spot.position, reach[0], reach[1])))
                addShelving(context, spot, length, 2.3);
        }
        for (const side of solidSides(context).slice(0, 2)) {
            const catalogue = hug(context, side, [1.2, 0.42], 0.22, random.range(-3, 3));
            if (catalogue) addCardCatalogue(context, catalogue, random.integer(5, 8), random.integer(6, 10));
        }
        strew(context, random.integer(2, 4), [addFilingCabinet, addBoxStack, addPaperSpill, addMailTrolley]);
        ceilingLightGrid(context, troffersOf(context, { flickering: 0.1, dead: 0.18 }));
    },
};

/** A frosted wall of light, a desk with a plant on it and nobody behind: where visitors were asked to wait. */
const receptionLobby: Archetype = {
    zone: 'office',
    label: 'Reception lobby',
    weight: 1.6,
    build: (context) => {
        const { random, size } = context;
        if (
            !letDaylightIn(context, random, {
                walls: 2,
                layout: 'wall',
                glass: random.pick(['backlitMilk', 'backlitPanes', 'backlitPanesWarm']),
            })
        )
            addBacklitCeiling(context, rectOf(4, 4, size - 4, size - 4), context.ceilingHeight, { strength: 0.9 });
        const desk = random
            .shuffle(solidSides(context))
            .map((side) => hug(context, side, [3.2, 1.1], 0.62, random.range(-2.5, 2.5)))
            .find(Boolean);
        if (desk) addReceptionCounter(context, desk, 3.2);
        // Waiting chairs ring a low table in the middle of the floor.
        const centre: Vec2 = [size / 2 + random.range(-1.5, 1.5), size / 2 + random.range(-1.5, 1.5)];
        if (context.placement.claim(rectAround(centre, 2.1))) {
            context.mesh.level(
                random.pick(['officeGreyCarpet', 'bedroomRug', 'officeCarpetTilesRust'] as const),
                rectAround(centre, 2.1, 1.7),
                0.006,
            );
            addRoundTable(context, { position: centre, turns: 0 }, 0.55, 5);
        }
        for (const side of solidSides(context)) {
            const bench = hug(context, side, [1.7, 0.5], 0.3, random.range(-4, 4));
            if (bench && random.chance(0.7)) addWaitingBench(context, bench, random.integer(3, 4));
        }
        for (let tree = random.integer(1, 3); tree > 0; tree--) {
            const spot: Vec2 = [random.pick([1.4, size - 1.4]), random.pick([1.4, size - 1.4, size / 2])];
            if (context.placement.claim(rectAround(spot, 0.55)))
                addOfficeTree(context, { position: spot, turns: 0 }, random.range(1.9, 2.6));
        }
        if (random.chance(0.4)) addArtwork(context, random, 'small');
        ceilingLightGrid(context, troffersOf(context, { flickering: 0.05, dead: 0.15 }));
    },
};

/** A room for lunch: a kitchenette along one wall, a vending machine or two, tables with chairs left pushed out. */
const breakRoom: Archetype = {
    zone: 'office',
    label: 'Break room',
    weight: 1.3,
    build: (context) => {
        const { random, size } = context;
        maybeDaylight(context, 0.7, 'ribbon', 2);
        const sides = solidSides(context);
        const kitchen = sides.map((side) => hug(context, side, [3, 0.7], 0.36, random.range(-3, 3))).find(Boolean);
        if (kitchen) addKitchenette(context, kitchen, 3);
        for (const side of random.shuffle(sides).slice(0, 2)) {
            const machine = hug(context, side, [1, 0.9], 0.45, random.range(-5, 5));
            if (machine) addVendingMachine(context, machine);
        }
        for (const side of sides) {
            const board =
                random.chance(0.5) &&
                addWallPanel(
                    context,
                    side,
                    [3, 4.2],
                    [1.2, 1.9],
                    random.pick(['corkBoard', 'whiteboard'] as const),
                    'metalPaint',
                );
            if (board) break;
        }
        const spots = gridCenters(size, 4.4);
        for (const x of spots)
            for (const z of spots) {
                if (random.chance(0.3) || !context.placement.claim(rectAround([x, z], 1.4))) continue;
                addRoundTable(
                    context,
                    nudged(random, { position: [x, z], turns: 0 }, 0.3),
                    random.range(0.5, 0.62),
                    random.integer(2, 4),
                );
            }
        strew(context, 2, [addWasteBin, addWaterCooler, (c, p) => addPlant(c, p)]);
        ceilingLightGrid(context, troffersOf(context, { flickering: 0.08, dead: 0.14 }));
    },
};

/** Four glass-walled meeting rooms round a crossing of aisles, a table in each, the whole floor visible through them. */
const meetingPods: Archetype = {
    zone: 'office',
    label: 'Glass meeting pods',
    takesStairs: false,
    weight: 1.3,
    build: (context) => {
        const { random, size } = context;
        maybeDaylight(context, 0.45, 'tall', 1);
        const glass = { lower: 'glass', upper: 'glass', wainscotHeight: 0 } as const;
        const frame = axisFrame(preferredAxis(context));
        const pods: [number, number][] = [
            [4.3, 4.3],
            [size - 4.3, 4.3],
            [4.3, size - 4.3],
            [size - 4.3, size - 4.3],
        ];
        for (const [along, across] of pods) {
            if (random.chance(0.15)) continue;

            const room = frame.rect([along - 3, along + 3], [across - 2.2, across + 2.2]);
            if (!context.placement.claim(room)) continue;

            const corners: Vec2[] = [
                [room.x0, room.z0],
                [room.x1, room.z0],
                [room.x1, room.z1],
                [room.x0, room.z1],
            ];
            const doorWall = random.integer(0, 3);
            corners.forEach((corner, index) => {
                const next = corners[(index + 1) % 4];
                const span = corner[0] === next[0] ? [corner[1], next[1]] : [corner[0], next[0]];
                const start = Math.min(...span) + 0.8;
                buildInteriorWall(context, corner, next, {
                    openings: index === doorWall ? [{ start, end: start + 1, height: 2.2 }] : [],
                    thickness: 0.05,
                    height: 2.4,
                    finish: glass,
                });
            });
            addConferenceTable(
                context,
                { position: [(room.x0 + room.x1) / 2, (room.z0 + room.z1) / 2], turns: frame.axis === 'x' ? 0 : 1 },
                3.4,
            );
        }
        strew(context, 2, [(c, p) => addPlant(c, p), addWaterCooler]);
        ceilingLightGrid(context, troffersOf(context));
    },
};

/** Three storeys of frosted glass wall and a laylight over a floor of planters and benches: the lobby the building was built round. */
const atrium: Archetype = {
    zone: 'office',
    label: 'Office atrium',
    weight: 1.1,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick([8.5, 10]));
        letDaylightIn(context, random, {
            walls: 3,
            layout: random.pick(['tall', 'wall'] as const),
            glass: random.pick(['backlitMilk', 'backlitPanes', 'backlitReeded']),
            frame: 'metalDark',
            top: context.ceilingHeight - 0.5,
            strength: 1.4,
        });
        addBacklitCeiling(context, rectOf(3.5, 3.5, size - 3.5, size - 3.5), context.ceilingHeight, {
            frame: 'metalDark',
            strength: 1.2,
        });
        const frame = axisFrame(preferredAxis(context));
        // A long planter down each side of a walk, a tree in each corner, benches between.
        for (const across of [4.4, 11.6]) {
            const planter = frame.point(size / 2, across);
            if (
                context.placement.claim(
                    frame.axis === 'x' ? rectAround(planter, 2.6, 0.4) : rectAround(planter, 0.4, 2.6),
                )
            )
                addPlanter(context, { position: planter, turns: frame.axis === 'x' ? 0 : 1 }, 4.8);
        }
        for (const x of [2.2, size - 2.2])
            for (const z of [2.2, size - 2.2])
                if (context.placement.claim(rectAround([x, z], 0.6)))
                    addOfficeTree(context, { position: [x, z], turns: 0 }, random.range(3, 4.4));
        for (const along of [5.4, 10.6]) {
            const spot = frame.point(along, size / 2);
            if (context.placement.claim(rectAround(spot, 1.1, 0.4)))
                addWaitingBench(context, { position: spot, turns: frame.facingAcross(random.chance(0.5) ? 1 : -1) }, 4);
        }
        if (random.chance(0.5)) addArtwork(context, random, 'large');
        ceilingLightGrid(context, { kind: 'troffer', spacing: 8, axis: 'x', odds: { flickering: 0.1, dead: 0.2 } });
    },
};

/** A floor emptied for a move: pale rectangles on the carpet where desks stood, chairs stacked, boxes taped and marked, one desk left. */
const moveOut: Archetype = {
    zone: 'office',
    label: 'Move-out floor',
    weight: 1.2,
    build: (context) => {
        const { random, size } = context;
        maybeDaylight(context, 0.85, random.pick(['ribbon', 'wall', 'tall'] as const), 2);
        // Where desks stood, the carpet is the colour it was; elsewhere a patch of another batch, laid in a hurry.
        for (let mark = random.integer(4, 9); mark > 0; mark--) {
            const spot: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
            context.mesh.level(
                random.pick(['officeCarpetTiles', 'officeCarpetTilesRust', 'officeGreyCarpet'] as const),
                rectOf(spot[0] - 0.75, spot[1] - 0.4, spot[0] + 0.75, spot[1] + 0.4),
                0.005,
            );
        }
        strew(context, random.integer(3, 6), [
            (c, p) => addStackedChairs(c, p, random.integer(3, 8)),
            addMovingBoxes,
            addMovingBoxes,
            addBoxStack,
            addWasteBin,
            addPaperSpill,
        ]);
        for (const side of solidSides(context).slice(0, 2)) {
            const lockers = hug(context, side, [1.6, 0.5], 0.26, random.range(-4, 4));
            if (lockers && random.chance(0.6)) addLockerBank(context, lockers, 4);
        }
        const desk = hug(context, random.pick(['n', 's', 'e', 'w'] as const), [1.5, 0.75], 0.4, random.range(-3, 3));
        if (desk) addDesk(context, nudged(random, desk, 0.2), 1.5);
        ceilingLightGrid(context, troffersOf(context, { flickering: 0.2, dead: 0.35 }));
    },
};

/** A floor of desks and chairs that was one desk and one chair, over and over, each coming apart in its own way. */
const dreamOffice: Archetype = {
    zone: 'office',
    label: 'Office of one desk',
    weight: 0.8,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const decay = () => randomPropDecay(random);
        for (const across of [3.4, 8.2]) {
            for (let along = 2.8; along < size - 1.6; along += 3) {
                if (
                    random.chance(0.15) ||
                    !context.placement.claim(frame.rect([along - 0.9, along + 0.9], [across - 0.5, across + 1.5]))
                )
                    continue;

                addDesk(
                    context,
                    { position: frame.point(along, across), turns: frame.facingAcross(1), decay: decay() },
                    1.5,
                    0.75,
                    { screen: true },
                );
                addOfficeChair(
                    context,
                    { ...seatAt(frame, along, across, 1, 0.9), decay: random.chance(0.6) ? decay() : undefined },
                    'task',
                );
            }
        }
        for (let spot = 0; spot < 3; spot++) {
            const position: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
            if (context.placement.claim(rectAround(position, 0.6)))
                addWaterCooler(context, { position, turns: randomTurns(random), decay: decay() });
        }
        ceilingLightGrid(context, troffersOf(context, { flickering: 0.3, dead: 0.2 }));
    },
};

/** Open plan done with some thought: pods of desks behind frosted screens and planters, trees, light from tall windows. */
const gardenFloor: Archetype = {
    zone: 'office',
    label: 'Garden floor',
    weight: 2,
    build: (context) => {
        const { random, size } = context;
        maybeDaylight(context, 0.85, 'tall', 2);
        const frame = axisFrame(preferredAxis(context));
        const spots = gridCenters(size, 5.3);
        for (const along of spots)
            for (const across of spots) {
                if (random.chance(0.1)) continue;

                const centre = frame.point(along, across);
                if (!context.placement.claim(rectAround(centre, 2.0))) continue;

                // Four desks round a frosted cross, or a pair either side of a planter.
                if (random.chance(0.55)) {
                    addGlassScreen(
                        context,
                        { position: frame.point(along, across), turns: frame.facingAcross(1) },
                        2.4,
                    );
                    for (const sign of [-1, 1] as const)
                        for (const shift of [-0.6, 0.6]) {
                            addDesk(
                                context,
                                {
                                    position: frame.point(along + shift, across + sign * 0.35),
                                    turns: frame.facingAcross(sign),
                                },
                                1.2,
                                0.7,
                                { screen: true },
                            );
                            addOfficeChair(
                                context,
                                nudged(random, seatAt(frame, along + shift, across + sign * 0.35, sign, 0.85), 0.5),
                                'task',
                            );
                        }
                } else {
                    addPlanter(context, { position: frame.point(along, across), turns: frame.facingAcross(1) }, 2.6);
                    for (const sign of [-1, 1] as const)
                        for (const shift of [-0.75, 0.75]) {
                            addDesk(
                                context,
                                {
                                    position: frame.point(along + shift, across + sign * 0.55),
                                    turns: frame.facingAcross(sign),
                                },
                                1.3,
                                0.7,
                                { screen: true },
                            );
                            addOfficeChair(
                                context,
                                nudged(random, seatAt(frame, along + shift, across + sign * 0.55, sign, 0.85), 0.5),
                                'mesh',
                            );
                        }
                }
            }
        strew(context, random.integer(1, 3), [(c, p) => addOfficeTree(c, p, 2.2), addWaterCooler, addPhotocopier]);
        ceilingLightGrid(context, troffersOf(context));
    },
};

/** The records a building keeps behind a locked cage: boxes wired in and one chair no one asked for. */
const cageStore: Archetype = {
    zone: 'office',
    label: 'Storage cages',
    weight: 0.9,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        for (const across of [3.2, 8, 12.8])
            for (const along of [3.4, 8, 12.6]) {
                if (random.chance(0.25)) continue;

                const position = frame.point(along, across);
                const footprint = rectAround(position, 1.15, 0.95);
                if (context.placement.claim(footprint))
                    addStorageCage(context, { position, turns: random.pick([0, 2] as const) }, [2, 1.6]);
            }
        for (let col = 0; col < 2; col++)
            addColumn(context, [size / 2 + (col ? 3 : -3), size / 2], {
                style: 'square',
                radius: 0.25,
                material: 'concrete',
            });
        strew(context, 2, [addMovingBoxes, addMailTrolley]);
        ceilingLightGrid(context, {
            kind: 'tube',
            spacing: 4,
            axis: frame.axis,
            odds: { flickering: 0.15, dead: 0.3 },
        });
    },
};

export const officeHallArchetypes = {
    callCentre,
    typingPool,
    boardroom,
    cubicleMaze,
    mailroom,
    serverRoom,
    recordsHall,
    receptionLobby,
    breakRoom,
    meetingPods,
    atrium,
    moveOut,
    dreamOffice,
    gardenFloor,
    cageStore,
} satisfies Record<string, Archetype>;
