import type { ChunkContext } from '../../construction/ChunkContext';
import { addDescendingShaft } from '../../construction/elements/descent';
import { addPathGuard } from '../../construction/elements/organic';
import { addPool } from '../../construction/elements/pool';
import { addWellStair, wellStairEntry } from '../../construction/elements/stairs';
import { addCeilingBeams } from '../../construction/elements/vaults';
import {
    addBoneAltar,
    addBoneArch,
    addBoneChandelier,
    addBoneHeap,
    addBoneStack,
    addCandelabra,
    addCandleLedge,
    addCryptPier,
    addSarcophagus,
    addSkullShelf,
} from '../../construction/props/catacombProps';
import { addStatue } from '../../construction/props/sculptureProps';
import { expandRect, rectAround } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { stairLookFor, stairOf } from '../stairLooks';
import type { Archetype } from './archetype';
import { candleBurns, edgeWallPoints, hangLedges, strewRubble, type WallPoint } from './catacombKit';
import { askew, axisFrame, footprintOf, forwardOf, layTrails, preferredAxis, randomTurns } from './recipes';

/** Where bones are stacked against the wall at each of `points`, now and then, the stack's `height` anywhere up to a man's reach. */
const stackBones = (
    context: ChunkContext,
    points: readonly WallPoint[],
    odds: number,
    height: [number, number],
): void => {
    const { random, placement } = context;
    for (const { position, turns } of points) {
        if (!random.chance(odds)) continue;

        const length = random.range(1.6, 2.6);
        const [dx, dz] = forwardOf(turns);
        const centre: Vec2 = [position[0] + dx * 0.25, position[1] + dz * 0.25];
        if (!placement.claim(footprintOf({ position: centre, turns }, [length, 0.5]), { borderMargin: 0.05 })) continue;

        if (random.chance(0.35)) addSkullShelf(context, { position, turns }, length - 0.3, random.range(1, 1.3));
        else addBoneStack(context, { position, turns }, length, random.range(...height), 0.5);
    }
};

/**
 * An ossuary chapel: a nave of bone arches on piers of skulls, aisles banked with stacked bones, a chandelier
 * of thigh bones and skulls over the middle, and at the far end an altar with a pyramid of skulls on it.
 */
const ossuaryChapel: Archetype = {
    zone: 'catacombs',
    label: 'Ossuary chapel',
    weight: 1.6,
    build: (context) => {
        const { random, size } = context;
        const axis = preferredAxis(context);
        const frame = axisFrame(axis);
        context.raiseCeiling(5.7);
        const hub: Vec2 = [size / 2, size / 2];
        layTrails(context, hub, 1);
        const [span, band, spring] = [5, 0.4, 2.3];
        const middle = size / 2;
        const bays = random.integer(3, 4);
        for (let bay = 0; bay < bays; bay++) {
            const along = ((bay + 0.5) * size) / bays;
            const piers = [-1, 1].map((side) =>
                frame.rect(
                    [along - 0.3, along + 0.3],
                    [middle + side * (span / 2 + band / 2) - 0.2, middle + side * (span / 2 + band / 2) + 0.2],
                ),
            );
            if (!piers.every((rect) => context.placement.isFree(rect, { borderMargin: 0.2 }))) continue;
            for (const rect of piers) context.placement.claim(rect, { borderMargin: 0.2 });
            addBoneArch(
                context,
                { position: frame.point(along, middle), turns: frame.facingAcross(1) },
                { span, spring, thickness: 0.6, band },
            );
        }
        addCeilingBeams(context, { x0: 0, z0: 0, x1: size, z1: size }, [axis === 'x' ? 'z' : 'x'], {
            spacing: size / bays,
            width: 0.5,
            depth: 0.5,
            material: 'cryptStone',
        });
        const end = random.chance(0.5) ? 1 : -1;
        const altar = frame.point(end === 1 ? size - 1.8 : 1.8, middle);
        if (
            context.placement.claim(
                footprintOf({ position: altar, turns: frame.facingAlong(-end as 1 | -1) }, [2.2, 1.2]),
                { borderMargin: 0.05 },
            )
        )
            addBoneAltar(
                context,
                { position: altar, turns: frame.facingAlong(-end as 1 | -1) },
                candleBurns(context, altar, 0.8),
            );
        if (context.placement.claim(rectAround(hub, 0.7)))
            addBoneChandelier(context, hub, {
                top: context.ceilingHeight,
                drop: 1.7,
                lit: candleBurns(context, hub, 0.8),
            });
        const points = edgeWallPoints(context, 3.4);
        stackBones(context, points, 0.7, [1.2, 2.5]);
        hangLedges(context, points, 2.5, 0.6);
        strewRubble(context, points, 0.25);
    },
};

/**
 * A hall of tombs under a ribbed roof: stone coffins in rows, some with their dead carved lying on the lid with
 * hands crossed, one lid pushed ajar, mourners in stone standing at the walls and iron stands of candles.
 */
const effigyHall: Archetype = {
    zone: 'catacombs',
    label: 'Hall of effigies',
    weight: 1.6,
    build: (context) => {
        const { random, size, placement } = context;
        context.raiseCeiling(4.6);
        const hub: Vec2 = [size / 2 + random.range(-1.5, 1.5), size / 2 + random.range(-1.5, 1.5)];
        layTrails(context, hub, 1.1);
        addCeilingBeams(context, { x0: 0, z0: 0, x1: size, z1: size }, ['x', 'z'], {
            spacing: 4,
            width: 0.4,
            depth: 0.5,
            material: 'cryptStone',
        });
        const turns = randomTurns(random);
        let count = 0;
        for (let attempt = 0; attempt < 40 && count < 8; attempt++) {
            const position: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
            const footprint = expandRect(footprintOf({ position, turns }, [1.1, 2.6]), 0.55);
            if (
                !context.isClear(footprint) ||
                !context.clearOfStairs(footprint) ||
                !placement.claim(footprint, { borderMargin: 0.4 })
            )
                continue;

            addSarcophagus(
                context,
                { position, turns, pose: askew(random, 0.05) },
                { effigy: random.chance(0.7), ajar: random.chance(0.2) },
            );
            count++;
        }
        for (let pier = 0; pier < 6; pier++) {
            const position: Vec2 = [random.range(1.5, size - 1.5), random.range(1.5, size - 1.5)];
            const footprint = rectAround(position, 0.5);
            if (
                !context.isClear(footprint) ||
                !context.clearOfStairs(footprint) ||
                !placement.claim(footprint, { borderMargin: 0.4 })
            )
                continue;

            addCryptPier(context, position, context.ceilingHeight - 0.2, 'cryptStone', 0.3);
        }
        const points = edgeWallPoints(context, 4);
        for (const point of random.shuffle([...points]).slice(0, 3)) {
            const [dx, dz] = forwardOf(point.turns);
            const position: Vec2 = [point.position[0] + dx * 0.55, point.position[1] + dz * 0.55];
            if (!placement.claim(rectAround(position, 0.5), { borderMargin: 0.1 })) continue;

            addStatue(
                context,
                { position, turns: point.turns },
                {
                    pose: random.pick(['mourning', 'coveringEyes', 'praying'] as const),
                    material: 'cryptStone',
                    plinth: 'cryptStone',
                    plinthHeight: 0.6,
                    scale: 1.15,
                },
            );
        }
        for (let stand = 0; stand < 3; stand++) {
            const position: Vec2 = [random.range(1.5, size - 1.5), random.range(1.5, size - 1.5)];
            if (!placement.claim(rectAround(position, 0.3), { borderMargin: 0.3 })) continue;

            addCandelabra(context, { position, turns: 0 }, candleBurns(context, position, 0.7));
        }
        hangLedges(context, points, 2, 0.6);
    },
};

/**
 * A crypt under water: the floor lies a foot or two under black water, only a deck along the walls dry, stone
 * piers and half-sunk tombs standing in it. The few candles lit are doubled in it.
 */
const floodedCrypt: Archetype = {
    zone: 'catacombs',
    label: 'Flooded crypt',
    weight: 1.3,
    takesStairs: false,
    build: (context) => {
        const { random, size, placement } = context;
        context.raiseCeiling(4.2);
        const deck = 1.6;
        const pool: Rect = { x0: deck, z0: deck, x1: size - deck, z1: size - deck };
        const depth = random.range(0.5, 0.75);
        addPool(context, pool, {
            depth,
            copingWidth: 0.2,
            stepsFrom: random.pick(['n', 's', 'w', 'e'] as const),
            underwaterLights: false,
            finish: {
                coping: 'cryptStone',
                tile: 'cryptFlags',
                lane: 'cryptFlags',
                water: 'caveWater',
                light: 'poolLightDim',
            },
        });
        const sunk = (position: Vec2, draw: (at: Vec2) => void) =>
            context.withFrame({ position, turns: 0, elevation: -depth }, () => draw([0, 0]));
        for (let pier = 0; pier < 9; pier++) {
            const position: Vec2 = [
                random.range(deck + 1.4, size - deck - 1.4),
                random.range(deck + 1.4, size - deck - 1.4),
            ];
            const footprint = rectAround(position, 0.8);
            if (!placement.claim(footprint, { borderMargin: 0.1 })) continue;

            sunk(position, (at) => addCryptPier(context, at, context.ceilingHeight - 0.15 + depth, 'cryptStone', 0.32));
        }
        for (let tomb = random.integer(1, 2); tomb > 0; tomb--) {
            const turns = randomTurns(random);
            const position: Vec2 = [random.range(deck + 2, size - deck - 2), random.range(deck + 2, size - deck - 2)];
            if (!placement.claim(footprintOf({ position, turns }, [1.5, 3]), { borderMargin: 0.1 })) continue;

            context.withFrame({ position, turns, elevation: -depth * 0.8, pose: askew(random, 0.06, 0.04) }, () =>
                addSarcophagus(context, { position: [0, 0], turns: 0 }, { effigy: random.chance(0.4), ajar: true }),
            );
        }
        const points = edgeWallPoints(context, 3.2);
        hangLedges(context, points, 1.4, 0.65);
        stackBones(context, points, 0.25, [0.8, 1.4]);
        for (const point of random.shuffle([...points]).slice(0, 3)) {
            const position: Vec2 = [point.position[0], point.position[1]];
            const placement2 = { position, turns: point.turns };
            if (context.placement.claim(rectAround(position, 0.6), { borderMargin: 0.1 }))
                addBoneHeap(context, placement2, 0.4);
        }
    },
};

/** Candles are set down the well's wall every few metres, on a stone ledge, the nearest ones lit. */
const shaftLedges = (context: ChunkContext, pit: Rect, depth: number): void => {
    const corners: { at: Vec2; turns: 0 | 1 | 2 | 3 }[] = [
        { at: [pit.x1 - 0.7, pit.z0], turns: 0 },
        { at: [pit.x1, pit.z1 - 0.7], turns: 3 },
        { at: [pit.x0 + 0.7, pit.z1], turns: 2 },
        { at: [pit.x0, pit.z0 + 0.7], turns: 1 },
    ];
    for (let level = 1; level * 3.4 < depth; level++) {
        const { at, turns } = corners[(level - 1) % 4];
        context.withFrame({ position: at, turns, elevation: -level * 3.4 + 1.1 }, () =>
            addCandleLedge(
                context,
                { position: [0, 0], turns: 0 },
                candleBurns(context, at, level < 3 ? 0.9 : 0.5),
                0.3,
            ),
        );
    }
};

/**
 * A well of bones: the floor opens on a square shaft whose walls are courses of skulls and thigh bones, a stair
 * winding down them past candles set in ledges, away into the dark to the galleries below. Bones are heaped
 * round its rim.
 */
const boneWell: Archetype = {
    zone: 'catacombs',
    label: 'Well of bones',
    weight: 1.5,
    takesStairs: false,
    descender: { weight: 3, drops: [4.5, 27] },
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(4.6);
        const inset = random.range(4, 4.6);
        const pit: Rect = { x0: inset, z0: inset, x1: size - inset, z1: size - inset };
        layTrails(context, [size / 2, size - inset + 0.8], 0.9);
        const stairWidth = 1.3;
        const stair = {
            width: stairWidth,
            ...stairOf(stairLookFor(context)),
            guard: { style: 'railing', material: 'metalDark', height: 0.95 },
        } as const;
        const { depth, firstWall } = addDescendingShaft(context, pit, {
            fallback: random.pick([9, 13.5]),
            wall: 'boneStack',
            floor: 'catacombFloor',
            stair,
        });
        addWellStair(context, pit, { ...stair, from: 0, to: -depth, firstWall });
        addPathGuard(
            context,
            [
                [pit.x0, pit.z0],
                [pit.x1, pit.z0],
                [pit.x1, pit.z1],
                [pit.x0, pit.z1],
            ],
            0,
            {
                closed: true,
                style: 'railing',
                material: 'metalDark',
                height: 0.95,
                gaps: [wellStairEntry(pit, firstWall, stairWidth)],
            },
        );
        shaftLedges(context, pit, depth);
        const points = edgeWallPoints(context, 3.5);
        hangLedges(context, points, 2, 0.7);
        stackBones(context, points, 0.4, [1, 1.8]);
        strewRubble(context, points, 0.3);
    },
};

export const catacombHallArchetypes = { ossuaryChapel, effigyHall, floodedCrypt, boneWell } satisfies Record<
    string,
    Archetype
>;
