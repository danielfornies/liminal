import type { ChunkContext } from '../../construction/ChunkContext';
import { addBacklitCeiling, letDaylightIn } from '../../construction/elements/backlit';
import { addTroffer } from '../../construction/elements/lighting';
import { roomCentre } from '../../construction/floorPlan';
import {
    addCableTray,
    addCallBay,
    addConferenceTable,
    addDesk,
    addOfficeChair,
    addOfficeTree,
    addReceptionCounter,
    addRoundTable,
    addServerRack,
    addWaitingBench,
} from '../../construction/props/officeProps';
import { addAirHandler } from '../../construction/props/plantProps';
import { buildInteriorWall } from '../../construction/walls';
import type { SeededRandom } from '../../shared/random';
import { rectAround, rectOf } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { addArtwork } from '../artworks';
import type { Archetype } from './archetype';
import { leftInOffice, roomOnFloor } from './officeKit';
import { addRoomWallPanel, alongRoomWall, doorApproaches } from './planRecipes';
import {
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
        leftInOffice(context);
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

export const officeHallArchetypes = {
    callCentre,
    boardroom,
    cubicleMaze,
    serverRoom,
    receptionLobby,
} satisfies Record<string, Archetype>;
