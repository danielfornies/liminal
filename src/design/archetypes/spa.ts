import type { ChunkContext } from '../../construction/ChunkContext';
import { addPendant, fixtureLights } from '../../construction/elements/lighting';
import { addSunShaft } from '../../construction/elements/lightVolumes';
import { polar } from '../../construction/elements/organic';
import { addPool, addRoundPool } from '../../construction/elements/pool';
import { addDome, addRoundRoom, openCeilingOverCircle, type RoundRoomGap } from '../../construction/elements/rotunda';
import { addColumn, addFountain, addSkylight } from '../../construction/elements/structure';
import { addBench, addLounger, addPoolsideTable, addSpaStool, addTowelStand } from '../../construction/props/spaProps';
import { expandRect, rectAround } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { sides } from '../../types/world';
import { facingAlong } from '../seating';
import type { Archetype } from './archetype';
import { decorateWalls, furnishWalls, loungerRow, maybeDaylight } from './bathRecipes';
import {
    axisFrame,
    columnGrid,
    gridCenters,
    nudged,
    preferredAxis,
    randomTurns,
    turnsToward,
    yawToward,
} from './recipes';
import { spaPlaceArchetypes } from './spaPlaces';

const grandPool: Archetype = {
    zone: 'spa',
    label: 'Grand pool',
    weight: 2.5,
    build: (context) => {
        const { size, random } = context;
        maybeDaylight(context, 0.45, { layout: 'tall' });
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
        // A metre of walk along the edge, then the loungers, their feet to it.
        loungerRow(context, frame, middle - width / 2 - 2.1, 1, [2.4, size - 2.4]);
        if (random.chance(0.85)) loungerRow(context, frame, middle + width / 2 + 2.1, -1, [2.4, size - 2.4]);
        // By the steps: a towel stand, and a stool for whoever sat to dry their feet.
        const steps = frame.point(middle - length / 2 - 0.9, middle + random.pick([-1, 1]) * (width / 2 + 0.1));
        if (random.chance(0.6) && context.placement.claim(rectAround(steps, 0.5)))
            addTowelStand(context, { position: steps, turns: frame.facingAcross(1) });
        decorateWalls(context);
        furnishWalls(context);
        context.setSpawn(frame.point(middle - length / 2 - 1.6, middle), yawToward(frame.point(1, 0)));
    },
};

const colonnade: Archetype = {
    zone: 'spa',
    label: 'Colonnade with lap pool',
    weight: 2.5,
    build: (context) => {
        const { size, random } = context;
        maybeDaylight(context, 0.35, { layout: 'clerestory' });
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
        for (const side of random.shuffle([-1, 1]).slice(0, random.integer(0, 2)))
            loungerRow(context, frame, middle + side * 5.6, side > 0 ? -1 : 1, [2.6, size - 2.6]);
        decorateWalls(context);
        furnishWalls(context);
    },
};

const plungeBaths: Archetype = {
    zone: 'spa',
    label: 'Plunge baths',
    weight: 2,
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
                shape: 'varied',
            });
            addSkylight(context, expandRect(rect, 0.2));
        }
        // A stool or a little table at the edge of some of the pools.
        for (const pool of pools) {
            if (!random.chance(0.6)) continue;

            const edge: Vec2 = [random.chance(0.5) ? pool.x0 - 0.55 : pool.x1 + 0.55, random.range(pool.z0, pool.z1)];
            if (!context.placement.claim(rectAround(edge, 0.35))) continue;

            if (random.chance(0.6)) addSpaStool(context, { position: edge, turns: randomTurns(random) });
            else addPoolsideTable(context, { position: edge, turns: randomTurns(random) });
        }
        columnGrid(context, { spacing: 16 / 3, style: 'square', radius: 0.32, avoid: pools, clearance: 1 });
        decorateWalls(context);
        furnishWalls(context);
    },
};

const fountainHall: Archetype = {
    zone: 'spa',
    label: 'Fountain hall',
    takesStairs: false,
    weight: 2,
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
            if (!context.placement.claim(rectAround(position, 1, 1))) continue;

            const turns = turnsToward([-dx, -dz]);
            const roll = random.next();
            if (roll < 0.6) addBench(context, nudged(random, { position, turns }, 0.12, 0.1), random.range(1.4, 2));
            else if (roll < 0.8) addLounger(context, nudged(random, { position, turns }, 0.2, 0.1));
            else {
                addSpaStool(context, nudged(random, { position, turns }, 0.5));
                addPoolsideTable(
                    context,
                    nudged(random, { position: [position[0] + dz * 0.6, position[1] + dx * 0.6], turns }, 0.4),
                );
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

/** A globe on a bracket against a round wall, at `angle` round `center`, facing in. */
const addSconce = (context: ChunkContext, center: Vec2, radius: number, angle: number, height: number): void => {
    const [bx, bz] = polar(center, angle, radius - 0.05);
    const [gx, gz] = polar(center, angle, radius - 0.42);
    context.mesh.tube('metalDark', [bx, height - 0.15, bz], [gx, height - 0.15, gz], 0.02, 6);
    context.mesh.cylinder('metalDark', [gx, gz], 0.07, [height - 0.22, height - 0.12], { segments: 12 });
    context.mesh.sphere('globe', [gx, height, gz], 0.16, 16);
    context.addLight([gx, height - 0.1, gz], { ...fixtureLights.pendant, candela: 6, behavior: { kind: 'steady' } });
};

/** A ring of columns under a round beam, standing in the walk between a round pool and the wall. */
const addTholos = (context: ChunkContext, center: Vec2, radius: number, count: number): void => {
    const top = context.ceilingHeight;
    for (let i = 0; i < count; i++) {
        const angle = ((i + 0.5) / count) * Math.PI * 2;
        addColumn(context, polar(center, angle, radius), { style: 'round', radius: 0.32, material: 'marbleWhite' });
    }
    const band: Vec2 = [radius - 0.45, radius + 0.45];
    context.mesh.disc('marbleWhite', center, band, top - 0.7, 'down');
    context.mesh.ring('marbleWhite', center, band[0], [top - 0.7, top], 'inward');
    context.mesh.ring('marbleWhite', center, band[1], [top - 0.7, top], 'outward');
    context.mesh.ring('coping', center, band[0] - 0.04, [top - 0.78, top - 0.7], 'inward');
};

/** The meridian ribs of a dome, from its springing up to the oculus. */
const addDomeRibs = (context: ChunkContext, center: Vec2, radius: number, [spring, rise]: Vec2, oculus: number) => {
    const top = Math.acos(oculus / radius);
    for (let rib = 0; rib < 16; rib++) {
        const theta = (rib / 16) * Math.PI * 2;
        let previous: [number, number, number] | null = null;
        for (let step = 0; step <= 8; step++) {
            const phi = (step / 8) * top;
            const r = radius * Math.cos(phi) - 0.05;
            const point: [number, number, number] = [
                center[0] + Math.cos(theta) * r,
                spring + rise * Math.sin(phi) - 0.05,
                center[1] + Math.sin(theta) * r,
            ];
            if (previous) context.mesh.tube('coping', previous, point, 0.07, 5);
            previous = point;
        }
    }
};

/** Whether `angle` falls within `margin` of a round room's gap, however the angles wrap. */
const inGap = (angle: number, gap: RoundRoomGap, margin: number): boolean => {
    const middle = (gap.from + gap.to) / 2;
    const offset = Math.atan2(Math.sin(angle - middle), Math.cos(angle - middle));
    return Math.abs(offset) <= (gap.to - gap.from) / 2 + margin;
};

const rotunda: Archetype = {
    zone: 'spa',
    label: 'Domed rotunda',
    takesStairs: false,
    weight: 2,
    build: (context) => {
        const { size, random, ceilingHeight } = context;
        const center: Vec2 = [size / 2, size / 2];
        const radius = 7.6;
        const gaps = addRoundRoom(context, {
            radius,
            height: ceilingHeight,
            inner: 'plasterWall',
            wainscot: { material: 'spaWall', height: 2.2 },
        });
        const dome: Vec2 = [ceilingHeight, random.range(4, 5.2)];
        const inner = radius - 0.2;
        const oculus = random.range(1.3, 1.8);
        const collarTop = ceilingHeight + dome[1] + 1.4;
        openCeilingOverCircle(context, radius + 0.2, ceilingHeight);
        addDome(context, center, inner, dome, { oculus, collarTop, rings: 10 });
        addDomeRibs(context, center, inner, dome, oculus);
        context.mesh.disc('sky', center, [0, oculus], collarTop, 'down');
        addSunShaft(context, rectAround(center, oculus * 0.7), collarTop);
        context.addDaylight(rectAround(center, oculus), collarTop - 1);
        addRoundPool(context, center, random.range(2.6, 3.2), { depth: random.range(1.2, 1.6) });
        addTholos(context, center, 5.2, 8);
        const clear = (angle: number, margin: number) => !gaps.some((gap) => inGap(angle, gap, margin));
        for (let i = 0; i < 8; i++) {
            const angle = ((i + 0.5) / 8) * Math.PI * 2;
            if (clear(angle, 0.15)) addSconce(context, center, inner, angle, 3.1);
        }
        for (let i = 0; i < 4; i++) {
            const angle = ((i + 0.5) / 4) * Math.PI * 2;
            const position = polar(center, angle, 6.6);
            if (!clear(angle, 0.35) || !random.chance(0.75) || !context.placement.claim(rectAround(position, 1)))
                continue;

            // Squarely at the pool from where they stand on the diagonals, not a quarter turn's rounding off it.
            const facing = { position, ...facingAlong([-Math.cos(angle), -Math.sin(angle)]) };
            if (random.chance(0.7)) addBench(context, nudged(random, facing, 0.05), random.range(1.4, 2));
            else addLounger(context, nudged(random, facing, 0.08, 0.1));
        }
    },
};

export const spaArchetypes = {
    grandPool,
    colonnade,
    plungeBaths,
    fountainHall,
    rotunda,
    ...spaPlaceArchetypes,
} satisfies Record<string, Archetype>;
