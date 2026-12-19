import type { ChunkContext } from '../../construction/ChunkContext';
import { addBareBulb, addPendant } from '../../construction/elements/lighting';
import { addPool, type PoolFinish } from '../../construction/elements/pool';
import { addFlight } from '../../construction/elements/stairs';
import { addSkylight } from '../../construction/elements/structure';
import { addArcade, addBarrelVault, addDropCeiling } from '../../construction/elements/vaults';
import {
    addBench,
    addLounger,
    addPlant,
    addPoolsideTable,
    addSpaStool,
    addTowelStand,
} from '../../construction/props/spaProps';
import { rectAround, rectCenter } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { facingAlong } from '../seating';
import type { Archetype } from './archetype';
import { type AxisFrame, anyWay, axisFrame, gridCenters, nudged, preferredAxis, randomTurns } from './recipes';

const darkFinish: Partial<PoolFinish> = {
    coping: 'nightTile',
    tile: 'nightPoolTile',
    water: 'darkWater',
    light: 'poolLightDim',
};

/** Cold light breathing up out of the water, so the pool is the brightest thing in the hall. */
const glowFromBelow = (context: ChunkContext, pool: Rect, count: number): void => {
    const [x, z] = rectCenter(pool);
    const [halfX, halfZ] = [(pool.x1 - pool.x0) / 2, (pool.z1 - pool.z0) / 2];
    for (let light = 0; light < count; light++) {
        const t = (light + 0.5) / count - 0.5;
        const position = halfX > halfZ ? [x + t * halfX * 1.6, z] : [x, z + t * halfZ * 1.6];
        context.addLight([position[0], -0.4, position[1]], {
            color: 0x7fe8ff,
            candela: 9,
            behavior: { kind: 'pulse', periodSeconds: context.random.range(7, 11), minimum: 0.6 },
        });
    }
};

/** Loungers facing the water along one side of the pool, `gap` metres off it. */
const loungersAlong = (context: ChunkContext, frame: AxisFrame, across: number, facing: 1 | -1): void => {
    const turns = frame.facingAcross(facing);
    for (const along of gridCenters(context.size - 4, 1.6).map((value) => value + 2)) {
        if (!context.random.chance(0.45)) continue;

        const footprint = frame.rect([along - 0.4, along + 0.4], [across - 1, across + 1]);
        if (!context.placement.claim(footprint)) continue;

        addLounger(context, nudged(context.random, { position: frame.point(along, across), turns }, 0.1, 0.1));
        // Now and then a little table at its head, or a stool drawn up beside it.
        const roll = context.random.next();
        const beside = frame.point(along + 0.75, across + context.random.range(-0.3, 0.3));
        if (roll < 0.25 && context.placement.claim(rectAround(beside, 0.3)))
            addPoolsideTable(context, { position: beside, turns: randomTurns(context.random) });
        else if (roll < 0.4 && context.placement.claim(rectAround(beside, 0.3)))
            addSpaStool(context, { position: beside, turns: randomTurns(context.random) });
    }
};

/** A bench or a plant in a corner, left where the dark swallowed it. */
const cornerLitter = (context: ChunkContext): void => {
    const { random, size } = context;
    for (const [x, z] of [
        [1.2, 1.2],
        [size - 1.2, 1.2],
        [1.2, size - 1.2],
        [size - 1.2, size - 1.2],
    ] as Vec2[]) {
        if (!random.chance(0.45) || !context.placement.claim(rectAround([x, z], 1))) continue;

        const kind = random.weighted({ plant: 3, bench: 2.5, stool: 1, stand: 1.5, table: 1 });
        if (kind === 'plant') addPlant(context, { position: [x, z], turns: 0 }, random.range(0.8, 1.7));
        else if (kind === 'stool') addSpaStool(context, { position: [x, z], turns: randomTurns(random) });
        else if (kind === 'stand') addTowelStand(context, anyWay(random, [x, z]));
        else if (kind === 'table') addPoolsideTable(context, { position: [x, z], turns: randomTurns(random) });
        else {
            // Across the corner, looking out into the hall.
            const facing = facingAlong([size / 2 - x, size / 2 - z]);
            addBench(context, nudged(random, { position: [x, z], ...facing }, 0.15));
        }
    }
};

const nightLagoon: Archetype = {
    zone: 'nightPools',
    label: 'Night lagoon',
    weight: 3,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const [length, width] = [random.range(9, 10.6), random.range(6, 7.4)];
        const pool = frame.rect([middle - length / 2, middle + length / 2], [middle - width / 2, middle + width / 2]);
        addPool(context, pool, {
            depth: random.range(1.6, 2.2),
            copingWidth: 0.5,
            stepsFrom: frame.startSide,
            ladders: [{ side: frame.endSide, along: middle }],
            finish: darkFinish,
        });
        glowFromBelow(context, pool, 2);
        for (const along of [middle - length / 4, middle + length / 4]) {
            const opening = rectAround(frame.point(along, middle), 1.1);
            addSkylight(context, opening, { mullionSpacing: 0.75, beam: 'moonShaft' });
        }
        loungersAlong(context, frame, middle - width / 2 - 1.7, 1);
        loungersAlong(context, frame, middle + width / 2 + 1.7, -1);
        if (random.chance(0.5)) addPendant(context, frame.point(1.6, 1.6), 2.6);
        cornerLitter(context);
    },
};

const vaultedBaths: Archetype = {
    zone: 'nightPools',
    label: 'Vaulted baths',
    weight: 2,
    build: (context) => {
        const { size, random, ceilingHeight } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const half = 3;
        addBarrelVault(context, frame.rect([0, size], [middle - half, middle + half]), frame.axis, {
            springHeight: ceilingHeight - half,
            material: 'nightTile',
        });
        for (const across of [middle - half, middle + half]) {
            addArcade(context, frame.point(0, across), frame.point(size, across), {
                bays: 4,
                springHeight: 2.4,
                top: ceilingHeight,
                material: 'darkPlaster',
            });
        }
        const aisles: Vec2[] = [
            [0, middle - half - 0.25],
            [middle + half + 0.25, size],
        ];
        for (const aisle of aisles) {
            addDropCeiling(context, frame.rect([0, size], aisle), 4.2, 'darkPlaster');
            const across = (aisle[0] + aisle[1]) / 2;
            for (const along of gridCenters(size, 4)) {
                if (random.chance(0.7)) addPendant(context, frame.point(along, across), 2.9);
            }
        }
        const pool = frame.rect([2.4, size - 2.4], [middle - 1.5, middle + 1.5]);
        addPool(context, pool, {
            depth: random.range(1.3, 1.6),
            copingWidth: 0.3,
            laneCount: 2,
            stepsFrom: frame.endSide,
            finish: darkFinish,
        });
        glowFromBelow(context, pool, 2);
        // Benches in the aisles between the arches, facing the water, and a stool or a stand left by one.
        for (const [index, aisle] of aisles.entries()) {
            const across = (aisle[0] + aisle[1]) / 2;
            const turns = frame.facingAcross(index === 0 ? 1 : -1);
            for (const along of gridCenters(size, 4)) {
                if (!random.chance(0.4)) continue;

                const at = along + random.range(-0.5, 0.5);
                const position = frame.point(at, across);
                if (!context.placement.claim(frame.rect([at - 1, at + 1], [across - 0.5, across + 0.5]))) continue;

                if (random.chance(0.75))
                    addBench(context, nudged(random, { position, turns }, 0.1), random.range(1.4, 2));
                else if (random.chance(0.5)) addTowelStand(context, { position, turns });
                else addSpaStool(context, { position, turns });
            }
        }
    },
};

/** Square tiled piers standing in the water, from the pool floor at `bottom` up into the dark. */
const addPiers = (context: ChunkContext, centers: readonly Vec2[], bottom: number): void => {
    const top = context.ceilingHeight;
    for (const [x, z] of centers) {
        context.mesh.box('nightTile', [x - 0.32, bottom, z - 0.32], [x + 0.32, top, z + 0.32], ['top']);
        context.mesh.box('nightTile', [x - 0.4, top - 0.5, z - 0.4], [x + 0.4, top, z + 0.4], ['top']);
        context.addCircleCollider([x, z], 0.38, { bottom, top });
    }
};

/**
 * A tall dark hall where a stair as wide as a road walks straight down into deep water, between piers
 * standing in the pool, and goes on below the surface.
 */
const drownedStair: Archetype = {
    zone: 'nightPools',
    label: 'Drowned stair',
    weight: 1.5,
    build: (context) => {
        const { size, random } = context;
        context.raiseCeiling(random.pick([10.5, 12]));
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const depth = random.pick([3.24, 3.6]);
        const [along0, along1] = [3, 13];
        const half = 3.6;
        const pool = frame.rect([along0, along1], [middle - half, middle + half]);
        addPool(context, pool, { depth, copingWidth: 0.5, finish: darkFinish, underwaterLights: false });
        const [ax, az] = frame.point(0, 0);
        const [bx, bz] = frame.point(1, 0);
        addFlight(context, {
            start: frame.point(along0, middle),
            heading: Math.atan2(bz - az, bx - ax),
            width: 4.4,
            from: 0,
            to: -depth + 0.18,
            material: 'nightPoolTile',
            sideMaterial: 'nightTile',
            support: { kind: 'solid', base: -depth },
            left: false,
            right: false,
            wet: true,
        });
        addPiers(
            context,
            [5.4, 8.4, 11.4].flatMap((along) => [frame.point(along, middle - 2.9), frame.point(along, middle + 2.9)]),
            -depth,
        );
        glowFromBelow(context, rectAround(frame.point(10.5, middle), 1.6), 1);
        for (const along of [5.4, 11.4]) {
            const [x, z] = frame.point(along, middle + random.pick([-1.4, 1.4]));
            addBareBulb(context, [x, random.range(3.2, 4.6), z], {
                material: 'poolLightDim',
                candela: 5,
                cableTop: context.ceilingHeight,
            });
        }
        loungersAlong(context, frame, middle - half - 1.7, 1);
        loungersAlong(context, frame, middle + half + 1.7, -1);
    },
};

export const nightPoolArchetypes = { nightLagoon, vaultedBaths, drownedStair } satisfies Record<string, Archetype>;
