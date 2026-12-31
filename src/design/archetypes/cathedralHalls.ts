import type { ChunkContext } from '../../construction/ChunkContext';
import { offsetPath } from '../../construction/elements/organic';
import { addRockPool } from '../../construction/elements/rock';
import { addPointedArcade } from '../../construction/elements/sacred';
import { addFloatingCandle, addNavePew, addPaschalCandle } from '../../construction/props/sacredProps';
import { labyrinthWay } from '../../shared/labyrinth';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { fireLight } from '../../types/lights';
import { churchGlassOf } from '../churchGlass';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { type AxisFrame, axisFrame, preferredAxis } from './recipes';
import { smallGlassOf } from './sacredKit';

/** Two halls of the cathedral with one thing in each: water in the one, a pattern in the floor of the other. */

/** The flood in the drowned nave: how deep it lies, and the pavement left dry round it along the walls. */
const flood = { depth: 0.34, pavement: 0.75 } as const;

/** The pews of the drowned nave, still in their rows, standing on the floor under the water. */
const drownedPews = (context: ChunkContext, frame: AxisFrame, half: number, toward: 1 | -1): void => {
    const { size } = context;
    const length = half - 1.75;
    for (let along = 3.4; along < size - 3; along += 1.35)
        for (const side of [-1, 1]) {
            const across = size / 2 + side * (0.75 + length / 2);
            const footprint = frame.rect([along - 0.36, along + 0.46], [across - length / 2, across + length / 2]);
            if (!context.placement.claim(footprint, { borderMargin: 0 })) continue;

            addNavePew(
                context,
                {
                    position: frame.point(along, across),
                    turns: frame.facingAlong(toward),
                    elevation: -flood.depth,
                },
                length,
                { drowned: true },
            );
        }
};

/**
 * A drowned nave: the church as it always was, its pews in their rows, with black water lying still over the whole floor and
 * the windows upside down in it. Candles have drifted together down the aisle.
 */
const drownedNave: Archetype = {
    zone: 'cathedral',
    label: 'Drowned nave',
    weight: 1.6,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random, size, mesh } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const half = 4.2;
        const stone = context.info.zone.materials.wallLower;
        const { glass } = smallGlassOf[churchGlassOf(context.info).n];
        for (const side of [-1, 1]) {
            const line = middle + side * half;
            addPointedArcade(context, frame.point(2, line), frame.point(14, line), {
                bays: 3,
                springHeight: 6.2,
                wallTop: 12,
                pierHeight: 15,
                material: stone,
                glass,
            });
            for (const along of [2, 6, 10, 14])
                mesh.cylinder(stone, frame.point(along, line), 0.78, [-flood.depth, 0.02], {
                    segments: 12,
                    capped: false,
                });
        }
        drownedPews(context, frame, half, random.chance(0.5) ? 1 : -1);
        const [near, far] = [flood.pavement, size - flood.pavement];
        const outline: Vec2[] = [
            [near, near],
            [far, near],
            [far, far],
            [near, far],
        ];
        addRockPool(context, outline, {
            depth: flood.depth,
            rim: stone,
            water: 'stillBlackWater',
            bed: context.info.zone.materials.floor,
        });
        for (let candle = 0; candle < 11; candle++) {
            const at = frame.point(2.4 + candle * 1.12 + random.range(-0.3, 0.3), middle + random.range(-0.45, 0.45));
            addFloatingCandle(context, at, worldConfig.waterLevel);
            if (candle % 3 === 1)
                context.addLight([at[0], 0.45, at[1]], { color: 0xffb35c, candela: 5, behavior: fireLight });
        }
        context.addSight([middle, middle], 1.2, 'wondrous');
    },
};

/**
 * The labyrinth's measures: the way through it runs seven times round, `pitch` from one round to the next, in a stone `band`
 * across, from its mouth to a round at the heart.
 */
const labyrinth = { radius: 6.3, pitch: 0.73, band: 0.42, heart: 1.15 } as const;

/**
 * A labyrinth: the emptiest hall in the church. A single way in pale stone winds seven times round the dark floor to its heart,
 * where one candle burns; there is nothing to stop anyone walking straight across it.
 */
const labyrinthFloor: Archetype = {
    zone: 'cathedral',
    label: 'Labyrinth',
    weight: 1.5,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random, size, mesh } = context;
        context.raiseCeiling(26);
        const frame = axisFrame(preferredAxis(context));
        const centre: Vec2 = [size / 2, size / 2];
        const toward = random.pick([-1, 1] as const);
        const [dark, pale] = ['ledger', 'labyrinthStone'] as const;
        context.placement.reserve(rectAround(centre, labyrinth.radius));
        mesh.disc(dark, centre, [0, labyrinth.radius], 0.008);
        mesh.disc(pale, centre, [0, labyrinth.heart], 0.014);
        const way = labyrinthWay(labyrinth).map(([off, out]) => frame.point(size / 2 + out * toward, size / 2 + off));
        const edge = (side: number): Vec3[] =>
            offsetPath(way, (side * labyrinth.band) / 2).map(([x, z]) => [x, 0.014, z]);
        mesh.strip(pale, edge(1), edge(-1), [0, 1, 0]);
        addPaschalCandle(context, centre);
        context.addSight(centre, 1, 'wondrous');
    },
};

export const cathedralHallArchetypes = { drownedNave, labyrinthFloor } satisfies Record<string, Archetype>;
