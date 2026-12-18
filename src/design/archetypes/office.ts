import type { ChunkContext } from '../../construction/ChunkContext';
import { addBareBulb, addTroffer } from '../../construction/elements/lighting';
import { addPathGuard, addShaft } from '../../construction/elements/organic';
import { addWellStair } from '../../construction/elements/stairs';
import { addSkylight } from '../../construction/elements/structure';
import { addColumn } from '../../construction/elements/structure';
import {
    addBoxStack,
    addConferenceTable,
    addDesk,
    addFilingCabinet,
    addOfficeChair,
    addWaterCooler,
    addWorkstation,
} from '../../construction/props/officeProps';
import { addPlant } from '../../construction/props/spaProps';
import { buildInteriorWall, type WallOpening } from '../../construction/walls';
import type { SeededRandom } from '../../shared/random';
import { expandRect, rectAround, rectCenter } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { oppositeSide } from '../../types/world';
import type { Archetype } from './archetype';
import {
    axisFrame,
    type CeilingLightOptions,
    ceilingLightGrid,
    cellularPlan,
    claimAgainstRoomWall,
    fixtureState,
    gridCenters,
    preferredAxis,
    randomTurns,
} from './recipes';

const troffers = (context: ChunkContext, odds = { flickering: 0.06, dead: 0.08 }): CeilingLightOptions => ({
    kind: 'troffer',
    spacing: 4,
    axis: context.random.chance(0.5) ? 'x' : 'z',
    odds,
});

/** A few things left behind wherever there is room: coolers, cabinets, boxes, plants, a lone chair. */
const scatterLeftovers = (context: ChunkContext, count: number): void => {
    const { random, size } = context;
    const leftovers = [addWaterCooler, addFilingCabinet, addBoxStack, addPlant, addOfficeChair] as const;
    let placed = 0;
    for (let attempt = 0; attempt < count * 4 && placed < count; attempt++) {
        const position: Vec2 = [random.range(1, size - 1), random.range(1, size - 1)];
        if (!context.placement.claim(rectAround(position, 0.45))) continue;

        random.pick(leftovers)(context, { position, turns: randomTurns(random) });
        placed++;
    }
};

const openPlan: Archetype = {
    zone: 'office',
    label: 'Open-plan cubicles',
    weight: 3,
    build: (context) => {
        const frame = axisFrame(preferredAxis(context));
        const cell = 2.4;
        const rows = gridCenters(context.size - 2, cell).map((center) => center + 1);
        rows.forEach((across, row) => {
            if (row % 3 === 2) return;

            const turns = frame.facingAcross(row % 3 === 0 ? -1 : 1);
            for (const along of rows) {
                const footprint = frame.rect(
                    [along - cell / 2, along + cell / 2],
                    [across - cell / 2, across + cell / 2],
                );
                if (context.placement.claim(footprint))
                    addWorkstation(context, { position: frame.point(along, across), turns }, cell);
            }
        });
        ceilingLightGrid(context, troffers(context));
        scatterLeftovers(context, 3);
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
        scatterLeftovers(context, random.integer(0, 2));
    },
};

const cellular: Archetype = {
    zone: 'office',
    label: 'Corridor and offices',
    weight: 2,
    build: (context) => {
        const { rooms } = cellularPlan(context, {
            corridorWidth: 2.2,
            roomLength: [3.2, 5.3],
            lights: { kind: 'troffer', odds: { flickering: 0.08, dead: 0.1 } },
        });
        for (const room of rooms) {
            const back = oppositeSide[room.doorSide];
            const desk =
                context.random.chance(0.75) && claimAgainstRoomWall(context, room.rect, back, [1.5, 0.75], 1.2);
            if (desk) {
                addDesk(context, desk);
                const chair = claimAgainstRoomWall(context, room.rect, back, [0.6, 0.6], 1.9);
                if (chair) addOfficeChair(context, chair);
            }
            const cabinet =
                context.random.chance(0.5) &&
                claimAgainstRoomWall(context, room.rect, room.doorSide, [0.46, 0.63], 0.4, 1.2);
            if (cabinet) addFilingCabinet(context, cabinet);
        }
    },
};

const voidOffice: Archetype = {
    zone: 'office',
    label: 'Empty floor',
    weight: 1,
    build: (context) => {
        for (const x of gridCenters(context.size, context.size / 3)) {
            for (const z of gridCenters(context.size, context.size / 3))
                addColumn(context, [x, z], { style: 'square', radius: 0.3, material: 'wallpaper' });
        }
        ceilingLightGrid(context, troffers(context, { flickering: 0.12, dead: 0.25 }));
        scatterLeftovers(context, context.random.integer(0, 3));
    },
};

const conference: Archetype = {
    zone: 'office',
    label: 'Glass meeting room',
    weight: 1,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const room = frame.rect([size / 2 - 4.5, size / 2 + 4.5], [size / 2 - 2.6, size / 2 + 2.6]);
        const glass = { lower: 'glass', upper: 'glass', wainscotHeight: 0 } as const;
        const corners: Vec2[] = [
            [room.x0, room.z0],
            [room.x1, room.z0],
            [room.x1, room.z1],
            [room.x0, room.z1],
        ];
        corners.forEach((corner, index) => {
            const next = corners[(index + 1) % 4];
            const along = corner[0] === next[0] ? [corner[1], next[1]] : [corner[0], next[0]];
            const start = Math.min(along[0], along[1]) + 0.6;
            const openings = index === 0 ? [{ start, end: start + 1, height: 2.2 }] : [];
            buildInteriorWall(context, corner, next, { openings, thickness: 0.05, height: 2.4, finish: glass });
        });
        context.placement.reserve(room);
        addConferenceTable(context, { position: rectCenter(room), turns: frame.axis === 'x' ? 0 : 1 }, 5.4);
        ceilingLightGrid(context, troffers(context));
        for (let attempt = 0; attempt < 10; attempt++) {
            const position: Vec2 = [random.range(1.5, size - 1.5), random.range(1.5, size - 1.5)];
            if (context.placement.claim(rectAround(position, 1.3)))
                addWorkstation(context, { position, turns: randomTurns(random) });
        }
        scatterLeftovers(context, 2);
    },
};

/**
 * A square hole in the carpet: a stairwell of the same wallpaper winding down three or four storeys that
 * are not there, under a shaft rising just as far into a glow.
 */
const stairwellVoid: Archetype = {
    zone: 'office',
    label: 'Stairwell void',
    weight: 1,
    build: (context) => {
        const { size, random } = context;
        const half = random.pick([3, 3.4]);
        const well = rectAround([size / 2, size / 2], half);
        const depth = random.pick([8.64, 11.52]);
        const width = 1.3;
        addShaft(context, well, { depth, wall: 'wallpaper', floor: 'carpet' });
        const railing = { style: 'railing', material: 'metalPaint' } as const;
        addWellStair(context, well, {
            width,
            from: 0,
            to: -depth,
            material: 'carpet',
            sideMaterial: 'plaster',
            guard: railing,
        });
        const perimeter = half * 8;
        const rim: Vec2[] = [
            [well.x0, well.z0],
            [well.x1, well.z0],
            [well.x1, well.z1],
            [well.x0, well.z1],
        ];
        addPathGuard(context, rim, 0, { ...railing, closed: true, gaps: [[perimeter - width, perimeter]] });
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
            addBareBulb(context, position, {
                state: random.chance(0.3) ? 'flickering' : 'lit',
                cableTop: context.ceilingHeight + shaftHeight,
            });
        }
        scatterLeftovers(context, 3);
    },
};

export const officeArchetypes = {
    openPlan,
    backrooms,
    cellular,
    voidOffice,
    conference,
    stairwellVoid,
} satisfies Record<string, Archetype>;
