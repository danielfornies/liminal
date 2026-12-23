import type { ChunkContext } from '../../construction/ChunkContext';
import { letDaylightIn } from '../../construction/elements/backlit';
import { addBasement, type Basement } from '../../construction/elements/basement';
import { addDescendingShaft } from '../../construction/elements/descent';
import { hangRoomDoor, leftDoor } from '../../construction/elements/doors';
import { addBulb, addTroffer, addTubeLight, tubeReach } from '../../construction/elements/lighting';
import { addPathGuard } from '../../construction/elements/organic';
import { addWellStair, wellStairEntry } from '../../construction/elements/stairs';
import { addColumn, addSkylight } from '../../construction/elements/structure';
import {
    buildFloorPlan,
    hangPlanDoors,
    layFloorPlan,
    openRooms,
    type PlanRoom,
    type PlanStyle,
    roomCentre,
} from '../../construction/floorPlan';
import { addCeilingPipe, addShelving } from '../../construction/props/basementProps';
import {
    addCoatStand,
    addDressForm,
    addFloorLamp,
    addMannequin,
    addSuitcases,
    addTelephoneTable,
    addTelevision,
} from '../../construction/props/homeProps';
import {
    addBoxStack,
    addConferenceTable,
    addDesk,
    addFilingCabinet,
    addMailTrolley,
    addOfficeChair,
    addPaperSpill,
    addPhotocopier,
    addRoundTable,
    addWaitingBench,
    addWasteBin,
    addWaterCooler,
    addWorkstation,
} from '../../construction/props/officeProps';
import { addPlant } from '../../construction/props/spaProps';
import { buildInteriorWall, type WallOpening } from '../../construction/walls';
import type { SeededRandom } from '../../shared/random';
import { expandRect, rectAround, rectCenter, rectOf, rectsOverlap, unionRect } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import { oppositeSide, type Side } from '../../types/world';
import { addArtwork } from '../artworks';
import { furnishAgainstWall } from '../furnishings';
import { stairLookFor, stairOf } from '../stairLooks';
import type { Archetype } from './archetype';
import { officeHallArchetypes } from './officeHalls';
import {
    addGlassRoom,
    furnishOffice,
    furnishSideRoom,
    lightOfficePlan,
    officeDoor,
    sideRoomPlan,
    strayThings,
    swivelled,
} from './officeKit';
import { dressCore, freeInRoom, lightPlan, lowerCorridors, placeHall } from './planRecipes';
import {
    type AxisFrame,
    axisFrame,
    type CeilingLightOptions,
    ceilingLightGrid,
    cellularPlan,
    claimAgainstRoomWall,
    fixtureState,
    gridCenters,
    meetsEdgeDoor,
    preferredAxis,
    randomTurns,
    turnedAround,
} from './recipes';

/** Lets the day in through frosted glass on `odds`, before any lamp goes up, so the lamps near it stay off. */
const daylight = (context: ChunkContext, odds: number): void => {
    const { random } = context;
    if (random.chance(odds))
        letDaylightIn(context, random, {
            glass: random.pick(['backlitPanes', 'backlitMilk', 'backlitReeded', 'backlitGlassBlock'] as const),
            walls: random.integer(1, 2),
        });
};

const troffers = (context: ChunkContext, odds = { flickering: 0.06, dead: 0.08 }): CeilingLightOptions => ({
    kind: 'troffer',
    spacing: 4,
    axis: context.random.chance(0.5) ? 'x' : 'z',
    odds,
});

/** What gets left behind on an office floor, how often, and how far each reaches from its middle (0.45 if unsaid). */
const leftovers = {
    waterCooler: [addWaterCooler, 3],
    filingCabinet: [addFilingCabinet, 3],
    boxes: [addBoxStack, 3],
    plant: [(context, placement) => addPlant(context, placement), 3],
    chair: [(context, placement) => addOfficeChair(context, placement), 3],
    coatStand: [addCoatStand, 1.2],
    telephone: [addTelephoneTable, 0.8],
    floorLamp: [(context, placement) => addFloorLamp(context, placement, false), 0.6],
    television: [(context, placement) => addTelevision(context, placement, context.random.chance(0.4)), 0.6],
    suitcases: [addSuitcases, 0.5],
    dressForm: [(context, placement) => addDressForm(context, placement), 0.25],
    mannequin: [(context, placement) => addMannequin(context, placement), 0.25],
    wasteBin: [addWasteBin, 1.5],
    paperSpill: [addPaperSpill, 1],
    photocopier: [addPhotocopier, 1.2, 0.65],
    mailTrolley: [addMailTrolley, 1.2, 0.55],
    waitingBench: [
        (context, placement) => addWaitingBench(context, placement, context.random.integer(2, 4)),
        0.8,
        1.15,
    ],
    roundTable: [
        (context, placement) => addRoundTable(context, placement, context.random.range(0.5, 0.65), 3),
        0.6,
        1.5,
    ],
    desk: [(context, placement) => addDesk(context, placement, context.random.range(1.2, 1.8)), 1.2, 1.1],
} satisfies Record<string, [(context: ChunkContext, placement: PropPlacement) => void, number, number?]>;

const heavyLeftovers = new Set<string>(['desk', 'photocopier', 'waitingBench', 'cabinet']);

/** A few things left behind wherever there is room: coolers, cabinets, boxes, plants, a lone chair, stranger things. */
const scatterLeftovers = (context: ChunkContext, count: number): void => {
    const { random, size } = context;
    const weights = Object.fromEntries(Object.entries(leftovers).map(([id, [, weight]]) => [id, weight]));
    let placed = 0;
    for (let attempt = 0; attempt < count * 4 && placed < count; attempt++) {
        const position: Vec2 = [random.range(1, size - 1), random.range(1, size - 1)];
        const kind = random.weighted(weights) as keyof typeof leftovers;
        const [place, , reach = 0.45] = leftovers[kind] as [
            (context: ChunkContext, placement: PropPlacement) => void,
            number,
            number?,
        ];
        // Well clear of walls, so nothing left behind plugs a doorway or a narrow passage.
        if (!context.isClear(rectAround(position, reach + 0.75))) continue;
        if (!context.placement.claim(rectAround(position, reach))) continue;

        // Left any way round: no one squared it to the room afterwards. What is heavy to shift, a desk, a
        // copier, a bench bolted to its beam, was only ever dragged, and still lies near square.
        const skew = heavyLeftovers.has(kind) ? 0.2 : Math.PI / 2;
        place(context, { position, turns: randomTurns(random), pose: { yaw: random.range(-skew, skew) } });
        placed++;
    }
};

/**
 * The structure of an open floor: a column in the aisle between every third pair of cubicle rows, `every`
 * cubicles from the next along it, so each run of workstations is keyed to the grid.
 */
const addAisleColumns = (
    context: ChunkContext,
    frame: AxisFrame,
    aisleAt: number,
    firstColumn: number,
    columns: number,
    cell: number,
    every: number,
): void => {
    for (let column = 0; column < columns; column += every) {
        const centre = frame.point(firstColumn + (column + 0.5) * cell, aisleAt);
        if (context.placement.claim(rectAround(centre, 0.4)))
            addColumn(context, centre, { style: 'square', radius: 0.3, material: 'wallpaper' });
    }
};

const openPlan: Archetype = {
    zone: 'office',
    label: 'Open-plan cubicles',
    weight: 1.5,
    build: (context) => {
        const frame = axisFrame(preferredAxis(context));
        const cell = 2.4;
        const rows = gridCenters(context.size - 2, cell).map((center) => center + 1);
        rows.forEach((across, row) => {
            if (row % 3 === 2) addAisleColumns(context, frame, across, rows[0], rows.length, cell, 3);
        });
        rows.forEach((across, row) => {
            if (row % 3 === 2) return;

            const turns = frame.facingAcross(row % 3 === 0 ? -1 : 1);
            for (const along of rows) {
                const footprint = frame.rect(
                    [along - cell / 2, along + cell / 2],
                    [across - cell / 2, across + cell / 2],
                );
                // Now and then a cubicle is gone, taken away with its partitions.
                if (!context.random.chance(0.06) && context.placement.claim(footprint))
                    addWorkstation(context, { position: frame.point(along, across), turns }, cell);
            }
        });
        daylight(context, 0.35);
        ceilingLightGrid(context, troffers(context));
        scatterLeftovers(context, context.random.integer(2, 5));
    },
};

type MazeEdge = { from: Vec2; to: Vec2; cells: [number, number] };

/** Interior walls between the cells of an `count` × `count` grid, as cell-index pairs. */
const mazeEdges = (count: number, cellSize: number): MazeEdge[] => {
    const edges: MazeEdge[] = [];
    for (let i = 0; i < count; i++) {
        for (let j = 0; j < count; j++) {
            const cell = i * count + j;
            if (i < count - 1)
                edges.push({
                    from: [(i + 1) * cellSize, j * cellSize],
                    to: [(i + 1) * cellSize, (j + 1) * cellSize],
                    cells: [cell, cell + count],
                });
            if (j < count - 1)
                edges.push({
                    from: [i * cellSize, (j + 1) * cellSize],
                    to: [(i + 1) * cellSize, (j + 1) * cellSize],
                    cells: [cell, cell + 1],
                });
        }
    }
    return edges;
};

/** Edges of a random spanning tree over the maze cells (Kruskal), so every cell is reachable. */
const spanningTree = (random: SeededRandom, count: number, edges: MazeEdge[]): Set<MazeEdge> => {
    const parent = Array.from({ length: count * count }, (_, index) => index);
    const root = (cell: number): number => (parent[cell] === cell ? cell : (parent[cell] = root(parent[cell])));
    const tree = new Set<MazeEdge>();
    for (const edge of random.shuffle([...edges])) {
        const [a, b] = edge.cells.map(root);
        if (a === b) continue;

        parent[a] = b;
        tree.add(edge);
    }
    return tree;
};

const backrooms: Archetype = {
    zone: 'office',
    label: 'Backrooms maze',
    takesStairs: false,
    weight: 3,
    build: (context) => {
        const { random, size } = context;
        const count = 4;
        const cellSize = size / count;
        const edges = mazeEdges(count, cellSize);
        const tree = spanningTree(random, count, edges);
        for (const edge of edges) {
            const passable = tree.has(edge) || random.chance(0.3);
            if (passable && random.chance(0.45)) continue;

            const openings: WallOpening[] = [];
            if (passable) {
                const along = edge.from[0] === edge.to[0] ? edge.from[1] : edge.from[0];
                const start = along + random.range(0.4, cellSize - 1.8);
                openings.push({ start, end: start + random.range(1, 1.4), height: 2.2 });
            }
            // A wall that would run into a door in the edge wall is left out: the maze only opens up.
            if (meetsEdgeDoor(context, edge.from, edge.to, 0.1)) continue;
            buildInteriorWall(context, edge.from, edge.to, { openings, thickness: 0.2 });
        }
        for (const x of gridCenters(size, cellSize)) {
            for (const z of gridCenters(size, cellSize)) {
                addTroffer(
                    context,
                    [x, z],
                    random.chance(0.5) ? 'x' : 'z',
                    fixtureState(random, { flickering: 0.15, dead: 0.2 }, context.blackoutAt([x, z])),
                );
            }
        }
        scatterLeftovers(context, random.integer(0, 3));
    },
};

type Extra = [Vec2, number, (context: ChunkContext, placement: PropPlacement) => void];

/** One thing more in an office cell, against its back wall or the wall facing it: a copier, a trolley, a bench, a bin. */
const cellExtra = (context: ChunkContext, room: Rect, back: Side): void => {
    const { random } = context;
    const extras: Record<string, Extra> = {
        copier: [[0.9, 0.9], 0.45, addPhotocopier],
        trolley: [[0.8, 0.55], 0.3, addMailTrolley],
        bench: [[1.6, 0.45], 0.3, (inner, spot) => addWaitingBench(inner, spot, 3)],
        bin: [[0.35, 0.35], 0.2, addWasteBin],
        cooler: [[0.45, 0.45], 0.25, addWaterCooler],
    };
    const kind = random.weighted({ none: 4, copier: 1, trolley: 1, bench: 0.8, bin: 1, cooler: 0.7 });
    if (kind === 'none') return;

    const [size, depth, draw] = extras[kind];
    const spot = claimAgainstRoomWall(
        context,
        room,
        random.pick([back, oppositeSide[back]]),
        size,
        depth,
        random.range(-1, 1),
    );
    if (spot) draw(context, spot);
};

const cellular: Archetype = {
    zone: 'office',
    label: 'Corridor and offices',
    takesStairs: false,
    weight: 2,
    build: (context) => {
        const { rooms, frame } = cellularPlan(context, {
            corridorWidth: 2.2,
            roomLength: [3.2, 5.3],
            corridorAt: 5.6,
            lights: { kind: 'troffer', odds: { flickering: 0.08, dead: 0.1 } },
        });
        for (const room of rooms) {
            const back = oppositeSide[room.doorSide];
            const desk =
                context.random.chance(0.75) && claimAgainstRoomWall(context, room.rect, back, [1.5, 0.75], 1.2);
            if (desk) {
                addDesk(context, desk, context.random.pick([1.3, 1.5, 1.5, 1.7]));
                const chair = claimAgainstRoomWall(context, room.rect, back, [0.6, 0.6], 1.9);
                if (chair) addOfficeChair(context, swivelled(context.random, turnedAround(chair)));
            }
            const cabinet =
                context.random.chance(0.5) &&
                claimAgainstRoomWall(context, room.rect, room.doorSide, [0.46, 0.63], 0.4, 1.2);
            if (cabinet) addFilingCabinet(context, cabinet);
            cellExtra(context, room.rect, back);
            const deep = (frame.axis === 'x' ? room.rect.z1 - room.rect.z0 : room.rect.x1 - room.rect.x0) > 6;
            if (context.random.chance(deep ? 0.9 : 0.35)) {
                const sideWall = context.random.pick(
                    back === 'n' || back === 's' ? (['w', 'e'] as const) : (['n', 's'] as const),
                );
                furnishAgainstWall(
                    context,
                    context.random,
                    room.rect,
                    sideWall,
                    'office',
                    context.random.range(-0.5, 0.5),
                );
            }
        }
        for (const { doorway } of rooms) if (doorway) hangRoomDoor(context, doorway, officeDoor(context.random));
    },
};

const voidOffice: Archetype = {
    zone: 'office',
    label: 'Empty floor',
    weight: 0.7,
    build: (context) => {
        for (const x of gridCenters(context.size, 8)) {
            for (const z of gridCenters(context.size, 8))
                addColumn(context, [x, z], { style: 'bare', radius: 0.35, material: 'wallpaper' });
        }
        daylight(context, 0.5);
        ceilingLightGrid(context, troffers(context, { flickering: 0.12, dead: 0.25 }));
        // A floor emptied of everything but the piece the lobby was once proud of.
        if (context.random.chance(0.35))
            addArtwork(context, context.random, context.random.chance(0.3) ? 'large' : 'small');
        scatterLeftovers(context, context.random.integer(1, 5));
    },
};

const conference: Archetype = {
    zone: 'office',
    label: 'Glass meeting room',
    takesStairs: false,
    weight: 1,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const room = frame.rect([size / 2 - 4.5, size / 2 + 4.5], [size / 2 - 2.6, size / 2 + 2.6]);
        addGlassRoom(context, room, 'n');
        context.placement.reserve(room);
        // The way up to the door, on the north wall, kept free of the workstations round the room.
        const door = rectCenter(room)[0];
        context.placement.reserve(rectOf(door - 1.2, room.z0 - 1.6, door + 1.2, room.z0));
        addConferenceTable(context, { position: rectCenter(room), turns: frame.axis === 'x' ? 0 : 1 }, 5.4);
        daylight(context, 0.4);
        ceilingLightGrid(context, troffers(context));
        // Workstations round the meeting room in rows on a grid with aisles between, all facing one way.
        const facing = randomTurns(random);
        const spots = gridCenters(size, 3.8).flatMap((x) => gridCenters(size, 3.8).map((z): Vec2 => [x, z]));
        let workstations = random.integer(5, 12);
        for (const position of random.shuffle(spots)) {
            if (workstations <= 0) break;
            if (!context.placement.claim(rectAround(position, 1.3))) continue;
            addWorkstation(context, { position, turns: facing, pose: { yaw: random.range(-0.04, 0.04) } });
            workstations--;
        }
        scatterLeftovers(context, random.integer(1, 4));
    },
};

/**
 * A square hole in the carpet: a stairwell of the same wallpaper winding down three or four storeys that
 * are not there, under a shaft rising just as far into a glow.
 */
const stairwellVoid: Archetype = {
    zone: 'office',
    label: 'Stairwell void',
    takesStairs: false,
    weight: 0,
    descender: { weight: 1, drops: [9, 13.5] },
    build: (context) => {
        const { size, random } = context;
        const half = random.pick([3, 3.4]);
        const well = rectAround([size / 2, size / 2], half);
        const width = 1.3;
        const railing = { style: 'railing', material: 'metalPaint' } as const;
        const stair = { width, ...stairOf(stairLookFor(context)), guard: railing } as const;
        const { depth, firstWall } = addDescendingShaft(context, well, {
            fallback: random.pick([8.64, 11.52]),
            wall: 'wallpaper',
            floor: 'carpet',
            stair,
        });
        addWellStair(context, well, { ...stair, from: 0, to: -depth, firstWall });
        const rim: Vec2[] = [
            [well.x0, well.z0],
            [well.x1, well.z0],
            [well.x1, well.z1],
            [well.x0, well.z1],
        ];
        addPathGuard(context, rim, 0, { ...railing, closed: true, gaps: [wellStairEntry(well, firstWall, width)] });
        const shaftHeight = random.range(8, 14);
        addSkylight(context, well, { shaftHeight, mullionSpacing: 99, sunbeam: false });
        const clear = expandRect(well, 0.8);
        for (const x of gridCenters(size, 4)) {
            for (const z of gridCenters(size, 4)) {
                const inside = x > clear.x0 && x < clear.x1 && z > clear.z0 && z < clear.z1;
                if (!inside) addTroffer(context, [x, z], 'x', random.chance(0.15) ? 'flickering' : 'lit');
            }
        }
        const [cx, cz] = rectCenter(well);
        for (let bulb = 0; bulb < 3; bulb++) {
            const angle = bulb * 2.1 + random.range(0, 0.5);
            const position: [number, number, number] = [
                cx + Math.cos(angle) * 0.7,
                -random.range(0.15, 0.85) * depth,
                cz + Math.sin(angle) * 0.7,
            ];
            addBulb(context, position, {
                state: random.chance(0.3) ? 'flickering' : 'lit',
                cableTop: context.ceilingHeight + shaftHeight,
            });
        }
        scatterLeftovers(context, random.integer(2, 5));
    },
};

/** How office floors are planned: corridors of offices, a lift core or a court of light, and fire doors. */
const officePlan: PlanStyle = {
    layouts: { spine: 3, ring: 2, warren: 1 },
    corridorWidth: [1.8, 2.4],
    roomWidth: [3, 5],
    roomDepth: 5.5,
    hall: 0.15,
    door: { width: 0.95, height: 2.1 },
    locked: 0.1,
    connecting: 0.12,
    core: { sealed: 2, lightwell: 1, rooms: 1 },
};

/**
 * A floor of an office building as its architect drew it: corridors joining the doorways round a lift core,
 * a court of light or down a spine, offices off them behind doors, some of them shut, fire doors across
 * the long runs. The same plan in every wing, as though the drawing had been copied too many times.
 */
const officeWing: Archetype = {
    zone: 'office',
    label: 'Office wing',
    weight: 3,
    build: (context) => {
        const plan = layFloorPlan(context, officePlan);
        buildFloorPlan(context, plan, { leaf: 'flush', casing: 'doorFrame', leafOpen: 0, fireDoors: 9 });
        const courtLights = dressCore(context, plan);
        lowerCorridors(context, plan);
        lightOfficePlan(context, plan, 20 - courtLights, 'troffer');
        for (const room of openRooms(plan)) furnishOffice(context, room);
        hangPlanDoors(context, plan, () => officeDoor(context.random, 0.1));
    },
};

/**
 * Cubicles in back-to-back rows down an open floor `along` × `across` its frame, an aisle after every
 * pair, and a walk kept clear along its walls, past the doors of the rooms.
 */
const deskRows = (context: ChunkContext, frame: AxisFrame, along: Vec2, across: Vec2): void => {
    const cell = 2.4;
    const walk = 1.1;
    const rows = Math.floor((across[1] - across[0] - 2 * walk) / cell);
    const columns = Math.floor((along[1] - along[0] - 2 * walk) / cell);
    const firstRow = (across[0] + across[1]) / 2 - (rows * cell) / 2 + cell / 2;
    const firstColumn = (along[0] + along[1]) / 2 - (columns * cell) / 2 + cell / 2;
    for (let row = 2; row < rows; row += 3)
        addAisleColumns(context, frame, firstRow + row * cell, firstColumn, columns, cell, 6);
    for (let row = 0; row < rows; row++) {
        if (row % 3 === 2) continue;
        const at = firstRow + row * cell;
        const turns = frame.facingAcross(row % 3 === 0 ? -1 : 1);
        for (let column = 0; column < columns; column++) {
            const on = firstColumn + column * cell;
            const footprint = frame.rect([on - cell / 2, on + cell / 2], [at - cell / 2, at + cell / 2]);
            if (context.random.chance(0.9) && context.placement.claim(footprint))
                addWorkstation(context, { position: frame.point(on, at), turns }, cell);
        }
    }
};

/**
 * An open-plan floor of cubicles with a band of rooms down one side or both, and sometimes across one end:
 * meeting rooms, offices, a kitchenette, a room of files, behind doors onto the floor.
 */
const openOffice: Archetype = {
    zone: 'office',
    label: 'Open office with rooms',
    weight: 3.5,
    build: (context) => {
        const { frame, along, across, rect } = placeHall(context, [7.5, 11]);
        const plan = layFloorPlan(context, sideRoomPlan, { halls: [rect] });
        buildFloorPlan(context, plan, { leaf: 'flush', casing: 'doorFrame', leafOpen: 0 });
        deskRows(context, frame, along, across);
        daylight(context, 0.4);
        ceilingLightGrid(context, troffers(context), rect);
        lightOfficePlan(context, plan, 10, 'troffer');
        for (const room of openRooms(plan)) furnishSideRoom(context, room);
        hangPlanDoors(context, plan, () => officeDoor(context.random, 0.3));
        scatterLeftovers(context, context.random.integer(1, 4));
    },
};

/** How the storeys under an office are planned: narrow passages between rooms of shelving. */
const archivePlan: PlanStyle = {
    layouts: { warren: 2, spine: 2, ring: 1 },
    corridorWidth: [1.3, 1.8],
    roomWidth: [3.5, 6],
    roomDepth: 6,
    hall: 0.25,
    door: { width: 0.95, height: 2.05 },
    locked: 0.1,
    connecting: 0.2,
    core: { rooms: 2, sealed: 1 },
};

/** Rows of shelving across an archive room, aisles between them, a gangway kept by its doors. */
const shelveRoom = (context: ChunkContext, room: PlanRoom): void => {
    const { interior } = room;
    const alongX = interior.x1 - interior.x0 >= interior.z1 - interior.z0;
    const [a0, a1] = alongX ? [interior.x0, interior.x1] : [interior.z0, interior.z1];
    const [c0, c1] = alongX ? [interior.z0, interior.z1] : [interior.x0, interior.x1];
    const span = a1 - a0 - 2.2;
    if (span < 1) return;
    for (let across = c0 + 0.4; across < c1 - 0.3; across += 1.45) {
        // Each row runs a little short of the room, from one end or the other, or sits in its middle.
        const length = Math.max(1, span - (context.random.chance(0.5) ? context.random.range(0, 1.2) : 0));
        const along = a0 + 1.1 + length / 2 + context.random.range(0, span - length);
        const position: Vec2 = alongX ? [along, across] : [across, along];
        const half: Vec2 = alongX ? [length / 2, 0.28] : [0.28, length / 2];
        if (!freeInRoom(room, position, half)) continue;
        addShelving(context, { position, turns: alongX ? 0 : 1 }, length, Math.min(2.3, context.ceilingHeight - 0.5));
    }
};

/** The archive below: its plan, lit by flickering tubes, pipes along the passages, shelving in the rooms. */
const fillArchive = (context: ChunkContext, basement: Basement): void => {
    const anchor = unionRect(basement.well, basement.foot);
    const plan = layFloorPlan(context, archivePlan, { entrances: false, anchors: [anchor] });
    buildFloorPlan(context, plan, {
        finish: { lower: 'concrete', upper: 'plaster', wainscotHeight: 1.1 },
        caps: true,
        leaf: 'metal',
        leafOpen: 0,
        fireDoors: 8,
    });
    dressCore(context, plan, 'metalPaint');
    lightPlan(context, plan, {
        spacing: 4,
        odds: { flickering: 0.25, dead: 0.25 },
        budget: 9,
        corridor: (point, axis, state) => addTubeLight(context, point, axis, state),
        reach: tubeReach,
        room: (room, state) => addTubeLight(context, roomCentre(room), 'x', state),
        roomOdds: 0.6,
    });
    for (const { rect, axis } of plan.corridors) {
        const length = axis === 'x' ? rect.x1 - rect.x0 : rect.z1 - rect.z0;
        if (length < 5 || rectsOverlap(rect, anchor) || !context.random.chance(0.6)) continue;
        const across = axis === 'x' ? rect.z0 + 0.35 : rect.x0 + 0.35;
        const ends: [Vec2, Vec2] =
            axis === 'x'
                ? [
                      [rect.x0, across],
                      [rect.x1, across],
                  ]
                : [
                      [across, rect.z0],
                      [across, rect.z1],
                  ];
        addCeilingPipe(context, ends[0], ends[1], { drop: 0.25, radius: 0.09, material: 'metalRust' });
    }
    for (const room of openRooms(plan)) {
        shelveRoom(context, room);
        if (context.random.chance(0.6)) strayThings(context, room);
    }
    // Steel doors on the rooms of shelving, kept shut more often than the offices' upstairs.
    hangPlanDoors(context, plan, () => leftDoor(context.random, 'metal', { shut: 5, ajar: 2, open: 3 }));
};

/**
 * An office floor with a stairwell railed off in the carpet, its flight going down a storey into the
 * archive beneath: passages under the whole floor, lined with doors, rooms of shelving behind them.
 */
const archiveBasement: Archetype = {
    zone: 'office',
    label: 'Archive basement',
    weight: 1.5,
    build: (context) => {
        const depth = context.ceilingHeight + 0.3;
        const basement = addBasement(context, {
            depth,
            wall: 'plaster',
            floor: 'concrete',
            ceiling: 'ceilingTile',
            stair: { width: 1.3, ...stairOf(stairLookFor(context)), guard: stairLookFor(context).guard },
        });
        if (!basement) {
            voidOffice.build(context);
            return;
        }
        const clear = expandRect(basement.well, 0.7);
        let lights = 0;
        for (const x of gridCenters(context.size, 4)) {
            for (const z of gridCenters(context.size, 4)) {
                if (rectsOverlap(clear, rectAround([x, z], 0.6))) continue;
                const state =
                    lights >= 10
                        ? 'dead'
                        : fixtureState(context.random, { flickering: 0.08, dead: 0.2 }, context.blackoutAt([x, z]));
                addTroffer(context, [x, z], 'x', state);
                if (state !== 'dead') lights++;
            }
        }
        scatterLeftovers(context, context.random.integer(2, 5));
        basement.below(() => fillArchive(context, basement));
    },
};

export const officeArchetypes = {
    ...officeHallArchetypes,
    openPlan,
    backrooms,
    cellular,
    voidOffice,
    conference,
    stairwellVoid,
    officeWing,
    openOffice,
    archiveBasement,
} satisfies Record<string, Archetype>;
