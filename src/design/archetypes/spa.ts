import type { ChunkContext } from '../../construction/ChunkContext';
import { otherAxis } from '../../construction/edgeFrame';
import { addPendant, fixtureLights } from '../../construction/elements/lighting';
import { addSunShaft } from '../../construction/elements/lightVolumes';
import { polar } from '../../construction/elements/organic';
import { addPool, addRoundPool } from '../../construction/elements/pool';
import {
    addDome,
    addDomeRibs,
    addRoundRoom,
    openCeilingOverCircle,
    type RoundRoomGap,
} from '../../construction/elements/rotunda';
import { addColumn, addFountain, addSkylight } from '../../construction/elements/structure';
import { addDropCeiling } from '../../construction/elements/vaults';
import { addBench, addLounger, addPoolsideTable, addSpaStool, addTowelStand } from '../../construction/props/spaProps';
import { expandRect, rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { oppositeSide, sides } from '../../types/world';
import { facingAlong } from '../seating';
import type { Archetype } from './archetype';
import {
    addPoolBays,
    addVaultOnArcades,
    decorateWalls,
    furnishWalls,
    loungerRow,
    maybeDaylight,
    poolsideSeat,
} from './bathRecipes';
import {
    type AxisFrame,
    axisFrame,
    columnGrid,
    gridCenters,
    nudged,
    poolSite,
    preferredAxis,
    solidSides,
    turnsToward,
    yawToward,
} from './recipes';
import { spaPlaceArchetypes } from './spaPlaces';

/** The aisles of a bath hall, down both sides of a nave `half` either side of the middle, lowered to `height`. */
const lowerAisles = (context: ChunkContext, frame: AxisFrame, half: number, height: number): void => {
    const { size } = context;
    const middle = size / 2;
    for (const aisle of [
        [0, middle - half - 0.25],
        [middle + half + 0.25, size],
    ] as const)
        addDropCeiling(context, frame.rect([0, size], [...aisle]), height, 'hammamPlaster');
};

/**
 * A great bath in a nave: a long pool under a barrel vault carried on marble arcades, and aisles either side
 * of them under a lowered ceiling, where loungers lie with their feet to the water. Where a stair stands in the
 * way of the vault the pool lies in a hall of round columns instead.
 */
const grandPool: Archetype = {
    zone: 'spa',
    label: 'Grand pool',
    weight: 2.5,
    build: (context) => {
        const { size, random } = context;
        const preferred = preferredAxis(context);
        const vaulted = [axisFrame(preferred), axisFrame(otherAxis(preferred))].find((candidate) =>
            addVaultOnArcades(context, candidate),
        );
        maybeDaylight(context, 0.45, { layout: vaulted ? 'ribbon' : 'tall' });
        const length = vaulted ? size - 5.2 : random.range(9, 11);
        const width = vaulted ? 4.4 : random.range(5, 6.4);
        // Under its vault the pool lies between the arcades; elsewhere, wherever the stairs leave it room.
        const site = poolSite(context, vaulted?.axis ?? preferred, [length, width], { slides: !vaulted });
        const { frame, across, rect: pool } = site;
        addPool(context, pool, {
            depth: random.range(1.3, 1.7),
            stepsFrom: frame.startSide,
            laneCount: Math.floor(width / 1.6),
            ladders: [
                { side: frame.endSide, along: across - width / 4 },
                { side: frame.endSide, along: across + width / 4 },
            ],
        });
        if (vaulted) lowerAisles(context, frame, 3.4, 4.4);
        else {
            addSkylight(context, expandRect(pool, 0.3), { mullionSpacing: 1.2 });
            columnGrid(context, { spacing: 4, style: 'round', avoid: [pool] });
        }
        // A metre of walk along the edge, then the loungers, their feet to it.
        const lounging = vaulted ? 5.4 : width / 2 + 2.1;
        loungerRow(context, frame, across - lounging, 1, [2.4, size - 2.4]);
        if (random.chance(0.85)) loungerRow(context, frame, across + lounging, -1, [2.4, size - 2.4]);
        // By the steps: a towel stand, and a stool for whoever sat to dry their feet.
        const steps = frame.point(site.along[0] - 0.9, across + random.pick([-1, 1]) * (width / 2 + 0.1));
        if (random.chance(0.6) && context.placement.claim(rectAround(steps, 0.5)))
            addTowelStand(context, { position: steps, turns: frame.facingAcross(1) });
        decorateWalls(context);
        furnishWalls(context);
        context.setSpawn(frame.point(site.along[0] - 1.6, across), yawToward(frame.point(1, 0)));
    },
};

/**
 * A basilica of baths: a lap pool in a high nave lit from above, a colonnade down each side of it carrying
 * the lowered ceilings of the aisles, with pendants and loungers in the aisles.
 */
const spaColonnade: Archetype = {
    zone: 'spa',
    label: 'Colonnade with lap pool',
    weight: 2.5,
    build: (context) => {
        const { size, random } = context;
        maybeDaylight(context, 0.35, { layout: 'clerestory' });
        const middle = size / 2;
        const preferred = preferredAxis(context);
        const lap: Vec2 = [size - 5.2, 4];
        const nave = poolSite(context, preferred, lap, { slides: false });
        // Where the stairs leave the nave too short to swim in, the pool lies wherever it is longest, under an open hall.
        const colonnaded = nave.along[1] - nave.along[0] > 6;
        const { frame, across: center, rect: pool } = colonnaded ? nave : poolSite(context, preferred, lap);
        addPool(context, pool, {
            depth: random.range(1.2, 1.5),
            stepsFrom: frame.startSide,
            laneCount: 2,
            ladders: [{ side: frame.endSide, along: center }],
        });
        if (colonnaded) lowerAisles(context, frame, 3.4, 4.6);
        for (const along of gridCenters(size, 4)) {
            addSkylight(context, frame.rect([along - 1.3, along + 1.3], [center - 1.6, center + 1.6]));
            for (const across of colonnaded ? [middle - 3.4, middle + 3.4] : [])
                addColumn(context, frame.point(along, across), { style: 'round', radius: 0.42 });
        }
        for (const along of gridCenters(size, 4)) {
            for (const across of [middle - 5.2, middle + 5.2]) {
                if (random.chance(0.6)) addPendant(context, frame.point(along, across), 3.2);
            }
        }
        for (const side of random.shuffle([-1, 1]).slice(0, random.integer(0, 2)))
            loungerRow(context, frame, middle + side * 5.6, side > 0 ? -1 : 1, [2.6, size - 2.6]);
        decorateWalls(context);
        furnishWalls(context);
    },
};

/**
 * Plunge baths: a row of pools of different depths, each in its own bay along a wall under a lowered ceiling,
 * piers of the wall between them, and now and then a second row facing the first across the walk they share.
 */
const plungeBaths: Archetype = {
    zone: 'spa',
    label: 'Plunge baths',
    weight: 2,
    build: (context) => {
        const { random } = context;
        const rows = random.chance(0.4) ? 2 : 1;
        const walls = random.shuffle([...(solidSides(context).length ? solidSides(context) : sides)]);
        for (const side of rows === 2 ? [walls[0], oppositeSide[walls[0]]] : [walls[0]])
            addPoolBays(context, side, {
                count: random.integer(2, 3),
                width: [2.6, 3.4],
                depth: [2.6, 3.4],
                soffit: 3.4,
                bay: (rect) => {
                    addPool(context, rect, {
                        depth: random.pick([1, 1.2, 1.5, 2.4]),
                        copingWidth: 0.3,
                        stepsFrom: oppositeSide[side],
                        shape: 'varied',
                    });
                    addSkylight(context, expandRect(rect, 0.2));
                    poolsideSeat(context, rect, side);
                },
            });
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

/** Whether `angle` falls within `margin` of a round room's gap, however the angles wrap. */
const inGap = (angle: number, gap: RoundRoomGap, margin: number): boolean => {
    const middle = (gap.from + gap.to) / 2;
    const offset = Math.atan2(Math.sin(angle - middle), Math.cos(angle - middle));
    return Math.abs(offset) <= (gap.to - gap.from) / 2 + margin;
};

const domedRotunda: Archetype = {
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
        addDomeRibs(context, center, inner, dome, { oculus, meridians: 16, hoops: 0, material: 'coping' });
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
    spaColonnade,
    plungeBaths,
    fountainHall,
    domedRotunda,
    ...spaPlaceArchetypes,
} satisfies Record<string, Archetype>;
