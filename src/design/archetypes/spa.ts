import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../../construction/edgeFrame';
import { addPendant } from '../../construction/elements/lighting';
import { addPool } from '../../construction/elements/pool';
import { addColumn, addFountain, addSkylight } from '../../construction/elements/structure';
import { addWallPanel, addWindowRow } from '../../construction/elements/wallDecor';
import { addBench, addLounger, addPlant } from '../../construction/props/spaProps';
import { muralMaterials } from '../../materials/materialCatalog';
import { expandRect, rectAround } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { sides } from '../../types/world';
import type { Archetype } from './archetype';
import {
    type AxisFrame,
    axisFrame,
    columnGrid,
    gridCenters,
    preferredAxis,
    solidSides,
    turnsToward,
    yawToward,
} from './recipes';

/** Windows along solid walls, and now and then a mosaic mural in their place. */
const decorateWalls = (context: ChunkContext): void => {
    const { size, random, ceilingHeight } = context;
    let hasMural = false;
    for (const side of solidSides(context)) {
        if (!hasMural && random.chance(0.4)) {
            hasMural = true;
            const half = random.range(2.8, 4);
            const heights: Vec2 = [2.6, Math.min(ceilingHeight - 0.6, 2.6 + half)];
            addWallPanel(
                context,
                side,
                [size / 2 - half, size / 2 + half],
                heights,
                random.pick(muralMaterials),
                'coping',
            );
        } else {
            addWindowRow(context, side);
        }
    }
};

/** Props against the walls: benches under the windows, plants in the corners. */
const furnishWalls = (context: ChunkContext): void => {
    const { random, size } = context;
    for (const side of sides) {
        const [nx, , nz] = wallFaceNormal(side);
        for (const along of gridCenters(size, 4)) {
            if (!random.chance(0.35)) continue;

            const [x, , z] = wallFacePoint(side, along, 0, 0.45);
            const footprint = rectAround([x, z], nx ? 0.3 : 1, nz ? 0.3 : 1);
            if (context.placement.claim(footprint)) {
                addBench(context, { position: [x, z], turns: turnsToward([nx, nz]) });
            }
        }
        const [x, , z] = wallFacePoint(side, 1.1, 0, 0.6);
        if (random.chance(0.3) && context.placement.claim(rectAround([x, z], 0.35)))
            addPlant(context, { position: [x, z], turns: 0 });
    }
};

/** Loungers in a row parallel to the frame's axis, at one across position. */
const loungerRow = (context: ChunkContext, frame: AxisFrame, across: number, alongRange: Vec2): void => {
    const turns = frame.facingAlong(1);
    for (let along = alongRange[0]; along <= alongRange[1]; along += 2.3) {
        const [x, z] = frame.point(along, across);
        const footprint = frame.rect([along - 1, along + 1], [across - 0.4, across + 0.4]);
        if (context.random.chance(0.7) && context.placement.claim(footprint))
            addLounger(context, { position: [x, z], turns });
    }
};

const grandPool: Archetype = {
    zone: 'spa',
    label: 'Grand pool',
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const length = random.range(9, 11);
        const width = random.range(5, 6.4);
        const middle = size / 2;
        const pool = frame.rect([middle - length / 2, middle + length / 2], [middle - width / 2, middle + width / 2]);
        addPool(context, pool, {
            depth: random.range(1.3, 1.7),
            stepsFrom: frame.startSide,
            laneCount: Math.floor(width / 1.6),
            ladders: [
                { side: frame.endSide, along: middle - width / 4 },
                { side: frame.endSide, along: middle + width / 4 },
            ],
        });
        addSkylight(context, expandRect(pool, 0.3), { mullionSpacing: 1.2 });
        columnGrid(context, { spacing: 4, style: 'round', avoid: [pool] });
        loungerRow(context, frame, middle - width / 2 - 1.4, [3, size - 3]);
        loungerRow(context, frame, middle + width / 2 + 1.4, [3, size - 3]);
        decorateWalls(context);
        furnishWalls(context);
        context.setSpawn(frame.point(middle - length / 2 - 1.6, middle), yawToward(frame.point(1, 0)));
    },
};

const colonnade: Archetype = {
    zone: 'spa',
    label: 'Colonnade with lap pool',
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const pool = frame.rect([2.6, size - 2.6], [middle - 2, middle + 2]);
        addPool(context, pool, {
            depth: random.range(1.2, 1.5),
            stepsFrom: frame.startSide,
            laneCount: 2,
            ladders: [{ side: frame.endSide, along: middle }],
        });
        for (const along of gridCenters(size, 4)) {
            addSkylight(context, frame.rect([along - 1.3, along + 1.3], [middle - 1.6, middle + 1.6]));
            for (const across of [middle - 3.4, middle + 3.4])
                addColumn(context, frame.point(along, across), { style: 'round', radius: 0.42 });
        }
        for (const along of gridCenters(size, 4)) {
            for (const across of [middle - 5.2, middle + 5.2]) {
                if (random.chance(0.6)) addPendant(context, frame.point(along, across), context.ceilingHeight - 2.2);
            }
        }
        decorateWalls(context);
        furnishWalls(context);
    },
};

const plungeBaths: Archetype = {
    zone: 'spa',
    label: 'Plunge baths',
    build: (context) => {
        const { size, random } = context;
        const pools: Rect[] = [];
        for (let attempt = 0; attempt < 24 && pools.length < 4; attempt++) {
            const [width, depth] = [random.range(2.4, 4), random.range(2.4, 4)];
            const x = random.range(1.6, size - 1.6 - width);
            const z = random.range(1.6, size - 1.6 - depth);
            const rect = { x0: x, z0: z, x1: x + width, z1: z + depth };
            if (!context.placement.isFree(expandRect(rect, 1.1))) continue;

            pools.push(rect);
            addPool(context, rect, {
                depth: random.pick([1, 1.2, 1.5, 2.4]),
                copingWidth: 0.3,
                stepsFrom: random.pick(sides),
            });
            addSkylight(context, expandRect(rect, 0.2));
        }
        columnGrid(context, { spacing: 16 / 3, style: 'square', radius: 0.32, avoid: pools, clearance: 1 });
        decorateWalls(context);
        furnishWalls(context);
    },
};

const fountainHall: Archetype = {
    zone: 'spa',
    label: 'Fountain hall',
    build: (context) => {
        const { size, random } = context;
        const center: Vec2 = [size / 2 + random.range(-0.5, 0.5), size / 2 + random.range(-0.5, 0.5)];
        const radius = random.range(2, 2.6);
        addFountain(context, center, radius);
        addSkylight(context, rectAround(center, radius + 0.8), { mullionSpacing: 1.1 });
        columnGrid(context, { spacing: 4, style: 'round', avoid: [rectAround(center, radius + 1)] });
        for (const [dx, dz] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
        ]) {
            const position: Vec2 = [center[0] + dx * (radius + 1.8), center[1] + dz * (radius + 1.8)];
            if (context.placement.claim(rectAround(position, 1, 1))) {
                addBench(context, { position, turns: turnsToward([-dx, -dz]) });
            }
        }
        for (const [dx, dz] of [
            [1, 1],
            [-1, 1],
            [1, -1],
            [-1, -1],
        ]) {
            addPendant(context, [center[0] + dx * 4, center[1] + dz * 4], context.ceilingHeight - 2.4);
        }
        decorateWalls(context);
        furnishWalls(context);
    },
};

export const spaArchetypes = { grandPool, colonnade, plungeBaths, fountainHall } satisfies Record<string, Archetype>;
