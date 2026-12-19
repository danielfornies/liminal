import type { ChunkContext } from '../../construction/ChunkContext';
import type { PoolFinish } from '../../construction/elements/pool';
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
import { type AxisFrame, anyWay, gridCenters, nudged, randomTurns } from './recipes';

/** What the night pools share: dark tile, light breathing up out of the water, loungers and litter left in the dark. */

export const darkFinish: Partial<PoolFinish> = {
    coping: 'nightTile',
    tile: 'nightPoolTile',
    water: 'darkWater',
    light: 'poolLightDim',
};

/** Cold light breathing up out of the water, so the pool is the brightest thing in the hall. */
export const glowFromBelow = (context: ChunkContext, pool: Rect, count: number): void => {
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
export const loungersAlong = (context: ChunkContext, frame: AxisFrame, across: number, facing: 1 | -1): void => {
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
export const cornerLitter = (context: ChunkContext): void => {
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

/**
 * Square tiled piers standing in the water, from the pool floor at `bottom` up into the dark, their edges
 * rounded as the zone's are.
 */
export const addPiers = (context: ChunkContext, centers: readonly Vec2[], bottom: number): void => {
    const top = context.ceilingHeight;
    for (const [x, z] of centers) {
        context.mesh.roundedPillar('nightTile', rectAround([x, z], 0.32), [bottom, top], context.edgeRadius, ['top']);
        context.mesh.roundedPillar('nightTile', rectAround([x, z], 0.4), [top - 0.5, top], context.edgeRadius, ['top']);
        context.addCircleCollider([x, z], 0.38, { bottom, top });
    }
};
