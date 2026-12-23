import type { ChunkContext } from '../../construction/ChunkContext';
import { addBacklitCeiling, letDaylightIn } from '../../construction/elements/backlit';
import { addTroffer } from '../../construction/elements/lighting';
import { addColumn } from '../../construction/elements/structure';
import { roomCentre } from '../../construction/floorPlan';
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
} from '../../construction/props/officeProps';
import { addAirHandler } from '../../construction/props/plantProps';
import { addPlant } from '../../construction/props/spaProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import { buildInteriorWall } from '../../construction/walls';
import type { SeededRandom } from '../../shared/random';
import { rectAround, rectCenter, rectOf } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { addArtwork } from '../artworks';
import type { Archetype } from './archetype';
import { addGlassRoom, roomOnFloor } from './officeKit';
import { addRoomWallPanel, alongRoomWall, doorApproaches } from './planRecipes';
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
                const back = centre + sign * 0.62;
                for (let along = 2; along < size - 1.8; along += 1.35) {
                    if (Math.abs(along - gap) < 1.3) continue;

                    const reach = [back - (sign > 0 ? 0.6 : 1.1), back + (sign > 0 ? 1.1 : 0.6)];
                    const footprint = frame.rect(
                        [along - 0.67, along + 0.67],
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

/**
 * The boardroom behind the offices: panelled in oak, a long table under a luminous ceiling, a row of chairs
 * along the wall for those who only take the notes, a credenza, and a screen still down at the head.
 */
const boardroom: Archetype = {
    zone: 'office',
    label: 'Boardroom',
    weight: 1.4,
    build: (context) => {
        const { random } = context;
        context.wallIn('officePanelling');
        roomOnFloor(context, { wide: [6.5, 7.5], long: [8.5, 10] }, ({ frame, along, across, room }) => {
            maybeDaylight(context, 0.6, 'tall', 1);
            const middle = roomCentre(room);
            const length = Math.min(along[1] - along[0] - 3.6, 6);
            const half: Vec2 = frame.axis === 'x' ? [length / 2 + 0.7, 1.35] : [1.35, length / 2 + 0.7];
            const carpet = random.pick(['officeGreyCarpet', 'officeCarpetTilesRust', 'officeCarpetTiles'] as const);
            context.mesh.level(carpet, rectAround(middle, half[0] + 0.5, half[1] + 0.7), 0.006);
            if (context.placement.claim(rectAround(middle, half[0], half[1])))
                addConferenceTable(context, { position: middle, turns: frame.axis === 'x' ? 0 : 1 }, length);
            const glow = frame.axis === 'x' ? rectAround(middle, length / 2, 0.8) : rectAround(middle, 0.8, length / 2);
            addBacklitCeiling(context, glow, context.ceilingHeight, { frame: 'metalDark', strength: 1.1 });

            const [head, foot] = random.shuffle([frame.startSide, frame.endSide]);
            if (!addRoomWallPanel(context, room, head, 2.4, [0.95, 2.3], 'whiteboard', 'metalDark'))
                addRoomWallPanel(context, room, foot, 2.4, [0.95, 2.3], 'whiteboard', 'metalDark');
            const [credenzaWall, chairWall] = random.shuffle([...frame.acrossSides]);
            const credenza = claimAgainstRoomWall(context, room.rect, credenzaWall, [2.2, 0.6], 0.34);
            if (credenza) addDesk(context, credenza, 2, 0.55);
            alongRoomWall(context, room, chairWall, 0.8, [0.6, 0.6], (chair) =>
                addOfficeChair(context, nudged(random, chair, 0.12), 'visitor'),
            );
            const reach = (across[1] - across[0]) / 2 - 0.6;
            for (const offset of [-reach, reach]) {
                const tree = claimAgainstRoomWall(context, room.rect, foot, [0.8, 0.8], 0.4, offset);
                if (tree) addOfficeTree(context, tree, random.range(1.8, 2.3));
            }
        });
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

/** Packed boxes one stack wide, where a wider heap would not fit. */
const addSingleStack = (context: ChunkContext, placement: PropPlacement): void => addMovingBoxes(context, placement, 1);

/**
 * The post room, laid out as the post goes through it: sacks and trolleys in at one end, sorting benches down
 * the middle, pigeonholes floor to head along both walls, and the last of it never collected.
 */
const mailroom: Archetype = {
    zone: 'office',
    label: 'Mailroom',
    weight: 1.2,
    build: (context) => {
        const { random } = context;
        roomOnFloor(context, { wide: [7, 8], long: [9, 10] }, ({ frame, along, across, room }) => {
            maybeDaylight(context, 0.35, 'clerestory', 1);
            context.mesh.level(random.pick(['officeLino', 'officeLinoBlue'] as const), room.rect, 0.004);
            for (const side of frame.acrossSides)
                alongRoomWall(
                    context,
                    room,
                    side,
                    1.95,
                    [1.9, 0.4],
                    (bank) => addPigeonholes(context, bank, 6, random.integer(6, 8)),
                    0.18,
                );
            // Two runs of benches back to back, a passage left across the middle of them.
            const middle = (across[0] + across[1]) / 2;
            for (let at = along[0] + 2.1; at < along[1] - 1.9; at += 1.22) {
                if (Math.abs(at - (along[0] + along[1]) / 2) < 0.7) continue;
                if (!context.placement.claim(frame.rect([at - 0.6, at + 0.6], [middle - 0.8, middle + 0.8]))) continue;

                for (const sign of [-1, 1] as const)
                    addDesk(
                        context,
                        { position: frame.point(at, middle + sign * 0.38), turns: frame.facingAcross(sign) },
                        1.2,
                        0.7,
                    );
            }
            for (const side of [frame.startSide, frame.endSide])
                alongRoomWall(context, room, side, 1.1, [0.95, 0.75], (spot) =>
                    random.pick([addMailTrolley, addMailTrolley, addBoxStack, addSingleStack] as const)(
                        context,
                        nudged(random, spot, 0.12),
                    ),
                );
            ceilingLightGrid(context, { ...troffersOf(context), spacing: 4.4, axis: frame.axis }, room.rect);
        });
    },
};

/**
 * A machine room as one is really built: racks taller than a person in facing rows, the cold aisle between each
 * pair shut in under a glass roof, cable trays slung over them, coolers standing on the bare floor in the middle.
 */
const serverRoom: Archetype = {
    zone: 'office',
    label: 'Server room',
    takesStairs: false,
    weight: 1,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const [near, far] = [2.6, size - 2.6];
        for (const aisle of [4.2, size - 4.2]) {
            for (const sign of [-1, 1] as const)
                for (let along = near + 0.32; along < far; along += 0.65) {
                    if (Math.abs(along - size / 2) < 0.95) continue;

                    const at = aisle + sign * 1.25;
                    if (!context.placement.claim(frame.rect([along - 0.32, along + 0.32], [at - 0.52, at + 0.52])))
                        continue;

                    addServerRack(
                        context,
                        { position: frame.point(along, at), turns: frame.facingAcross(sign > 0 ? -1 : 1) },
                        random.integer(5, 8),
                    );
                }
            // The cold aisle: grated floor under the feet, a glazed roof on steel bars over the head.
            for (const span of [
                [near, size / 2 - 0.65],
                [size / 2 + 0.65, far],
            ] as const) {
                context.mesh.level('metalDark', frame.rect([...span], [aisle - 0.6, aisle + 0.6]), 0.006);
                const roof = frame.rect([...span], [aisle - 0.8, aisle + 0.8]);
                context.mesh.box('glass', [roof.x0, 2.1, roof.z0], [roof.x1, 2.115, roof.z1]);
                for (let bar = span[0]; bar <= span[1] + 0.01; bar += (span[1] - span[0]) / 4) {
                    const rail = frame.rect([bar - 0.02, bar + 0.02], [aisle - 0.8, aisle + 0.8]);
                    context.mesh.box('metalPaint', [rail.x0, 2.08, rail.z0], [rail.x1, 2.13, rail.z1]);
                }
            }
            addCableTray(context, frame.point(2, aisle), frame.point(size - 2, aisle), 0.35);
        }
        addCableTray(context, frame.point(size / 2, 1), frame.point(size / 2, size - 1), 0.3);
        // Coolers either side of the way between the aisles, and the desk somebody watched it all from.
        for (const along of [4.6, size - 4.6]) {
            const position = frame.point(along, size / 2);
            const footprint = frame.rect([along - 1.05, along + 1.05], [size / 2 - 0.5, size / 2 + 0.5]);
            if (context.placement.claim(footprint))
                addAirHandler(context, { position, turns: frame.axis === 'x' ? 0 : 1 }, 2.1);
        }
        const desk = solidSides(context)
            .map((side) => hug(context, side, [1.5, 0.75], 0.4))
            .find(Boolean);
        if (desk) addDesk(context, desk, 1.5, 0.75, { screen: true });
        // Cold light, mostly gone off: the room does not need anyone to see it.
        ceilingLightGrid(context, {
            kind: 'tube',
            spacing: 4,
            axis: frame.axis,
            odds: { flickering: 0.1, dead: 0.35 },
        });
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

/**
 * The lobby visitors were asked to wait in: a desk before a wall of panelling lit from behind, seats round a
 * low table on a rug, benches along the walls, trees in tubs by the glass.
 */
const receptionLobby: Archetype = {
    zone: 'office',
    label: 'Reception lobby',
    weight: 1.6,
    build: (context) => {
        const { random } = context;
        roomOnFloor(context, { wide: [8.5, 10], long: [9.5, 10] }, ({ frame, along, across, room }) => {
            maybeDaylight(context, 0.9, 'wall', 2);
            context.mesh.level(random.pick(['storeTerrazzo', 'officeParquet'] as const), room.rect, 0.004);
            // The desk stands before whichever end wall has room for the lit panel over it.
            for (const side of random.shuffle([frame.startSide, frame.endSide])) {
                const desk = claimAgainstRoomWall(context, room.rect, side, [3.6, 2.4], 1.6, 0, doorApproaches(room));
                if (!desk) continue;

                addReceptionCounter(context, desk, 3.2);
                addRoomWallPanel(context, room, side, 3.6, [0.4, 2.35], 'backlitMilk', 'officePanelling');
                break;
            }
            const centre = roomCentre(room);
            if (context.placement.claim(rectAround(centre, 1.7))) {
                context.mesh.level(
                    random.pick(['officeGreyCarpet', 'bedroomRug', 'officeCarpetTilesRust'] as const),
                    rectAround(centre, 1.9),
                    0.008,
                );
                addRoundTable(context, { position: centre, turns: 0 }, 0.55, 5);
            }
            for (const side of frame.acrossSides) {
                alongRoomWall(context, room, side, 3.4, [2.2, 0.5], (bench) => addWaitingBench(context, bench, 4), 0.3);
                const reach = (along[1] - along[0]) / 2 - 0.7;
                for (const offset of [-reach, reach]) {
                    const tree = claimAgainstRoomWall(context, room.rect, side, [0.8, 0.8], 0.45, offset);
                    if (tree) addOfficeTree(context, tree, random.range(1.9, 2.5));
                }
            }
            if (random.chance(0.4)) addArtwork(context, random, 'small');
            const glow = frame.rect([along[0] + 1.6, along[1] - 1.6], [across[0] + 1.6, across[1] - 1.6]);
            addBacklitCeiling(context, glow, context.ceilingHeight, { strength: 0.7 });
        });
    },
};

/**
 * The staff canteen: a counter with its sink and fridge along one wall, machines humming beside it, tables in
 * rows on easy-clean lino with chairs left pushed out, a board of notices nobody took down.
 */
const breakRoom: Archetype = {
    zone: 'office',
    label: 'Break room',
    weight: 1.3,
    build: (context) => {
        const { random } = context;
        roomOnFloor(context, { wide: [8, 9.5], long: [9, 10] }, ({ frame, along, across, room }) => {
            maybeDaylight(context, 0.7, 'ribbon', 2);
            context.mesh.level(random.pick(['officeLino', 'officeLinoBlue'] as const), room.rect, 0.004);
            const [counterWall, farWall] = random.shuffle([...frame.acrossSides]);
            const doors = doorApproaches(room);
            const against = (side: Side, size: Vec2, depth: number, offset: number) =>
                claimAgainstRoomWall(context, room.rect, side, size, depth, offset, doors);
            for (const offset of [0, -2.4, 2.4]) {
                const counter = against(counterWall, [3, 0.7], 0.36, offset);
                if (!counter) continue;

                addKitchenette(context, counter, 3);
                break;
            }
            alongRoomWall(context, room, counterWall, 1.05, [1, 0.9], (machine) => addVendingMachine(context, machine));
            const end = random.pick([frame.startSide, frame.endSide]);
            addRoomWallPanel(context, room, end, 1.6, [1.1, 1.95], 'corkBoard', 'metalPaint');
            const bin = against(farWall, [0.5, 0.5], 0.3, random.range(-2, 2));
            if (bin) addWasteBin(context, bin);
            // Two rows of tables with an aisle between them, and room to walk round them with their chairs pulled out.
            const middle = (across[0] + across[1]) / 2;
            for (const sign of [-1, 1] as const)
                for (let at = along[0] + 2.1; at < along[1] - 2; at += 0.3) {
                    const spot = frame.point(at, middle + sign * 1.9);
                    if (!context.placement.claim(rectAround(spot, 1.2))) continue;

                    addRoundTable(context, nudged(random, { position: spot, turns: 0 }, 0.3), 0.5, 4);
                    at += 2.9;
                }
            ceilingLightGrid(context, { ...troffersOf(context), spacing: 4.4 }, room.rect);
        });
    },
};

/**
 * Meeting rooms of glass in a rank down one side of the floor, each in a dark steel frame with a frosted band
 * at eye height, a table in each, and tables to stand and wait at in the open floor before them.
 */
const meetingPods: Archetype = {
    zone: 'office',
    label: 'Glass meeting pods',
    takesStairs: false,
    weight: 1.3,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        maybeDaylight(context, 0.45, 'tall', 1);
        const ranks = random.chance(0.5) ? ([-1, 1] as const) : [random.pick([-1, 1] as const)];
        for (const sign of ranks) {
            // The front of the rank faces the middle of the floor; its back stands off the edge wall.
            const [back, front] = [size / 2 + sign * 7.3, size / 2 + sign * 3.6];
            for (const start of [0.8, 5.7, 10.6]) {
                const pod = frame.rect([start, start + 4.6], [Math.min(back, front), Math.max(back, front)]);
                if (!context.placement.claim(pod)) continue;

                addGlassRoom(context, pod, frame.acrossSides[sign > 0 ? 0 : 1]);
                addConferenceTable(context, { position: rectCenter(pod), turns: frame.axis === 'x' ? 0 : 1 }, 2.4);
            }
        }
        for (const along of gridCenters(size, 4)) {
            const spot = frame.point(along, size / 2);
            if (context.placement.claim(rectAround(spot, 1.1)))
                random.chance(0.6)
                    ? addRoundTable(context, { position: spot, turns: 0 }, 0.45, 3)
                    : addWaitingBench(context, { position: spot, turns: frame.facingAcross(ranks[0]) }, 4);
        }
        for (const side of solidSides(context))
            for (const offset of [-5, 0, 5]) {
                const tree = random.chance(0.6) && hug(context, side, [0.8, 0.8], 0.45, offset);
                if (tree) addOfficeTree(context, tree, random.range(1.8, 2.4));
            }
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
        const frame = axisFrame(preferredAxis(context));
        const patch = random.pick(['officeCarpetTiles', 'officeCarpetTilesRust', 'officeGreyCarpet'] as const);
        for (const across of [3.2, 4.8, 8, 9.6, 12.8])
            for (let along = 2.4; along < size - 1.8; along += 1.7)
                if (random.chance(0.8))
                    context.mesh.level(
                        patch,
                        frame.rect([along - 0.75, along + 0.75], [across - 0.4, across + 0.4]),
                        0.005,
                    );
        // What is going is ranged along the walls to be fetched: stacks of chairs, boxes, desks stood on end to end.
        for (const side of solidSides(context))
            for (let offset = -6; offset <= 6; offset += 1.5) {
                const spot = random.chance(0.75) && hug(context, side, [1.2, 0.9], 0.5, offset);
                if (spot)
                    random.pick([
                        (c: ChunkContext, p: PropPlacement) => addStackedChairs(c, p, random.integer(3, 8)),
                        addMovingBoxes,
                        addMovingBoxes,
                        addFilingCabinet,
                    ] as const)(context, nudged(random, spot, 0.15));
            }
        strew(context, random.integer(4, 7), [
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
        const spots = [3.3, size / 2, size - 3.3];
        for (const along of spots)
            for (const across of spots) {
                if (random.chance(0.1)) continue;

                const centre = frame.point(along, across);
                if (!context.placement.claim(frame.rect([along - 1.4, along + 1.4], [across - 1.75, across + 1.75])))
                    continue;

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
                style: 'bare',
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
