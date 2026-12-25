import type { ChunkContext } from '../../construction/ChunkContext';
import { addDescendingShaft } from '../../construction/elements/descent';
import { addPathGuard } from '../../construction/elements/organic';
import { addPool } from '../../construction/elements/pool';
import { addWellStair, wellStairEntry } from '../../construction/elements/stairs';
import { addCeilingBeams, addCrossVaults } from '../../construction/elements/vaults';
import { addVaultLamp } from '../../construction/props/buriedProps';
import {
    addBoneAltar,
    addBoneArch,
    addBoneChandelier,
    addBoneStack,
    addCandleLedge,
    addCryptPier,
    addSarcophagus,
    addSkullShelf,
} from '../../construction/props/catacombProps';
import { reposes } from '../../construction/props/recumbent';
import { addFloatingCandle } from '../../construction/props/sacredProps';
import { rectAround } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { wingRandom } from '../moods';
import { stairLookFor, stairOf } from '../stairLooks';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { edgeWallPoints, hangLedges, type WallPoint } from './catacombKit';
import { askew, axisFrame, footprintOf, forwardOf, layTrails, preferredAxis, randomTurns, spotsApart } from './recipes';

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
        const [span, band, spring] = [5, 0.4, 2.3];
        const middle = size / 2;
        const bays = random.integer(4, 5);
        // The arches are wide enough that the nave under them is the way through, so no trail is kept clear of their piers.
        for (let bay = 0; bay < bays; bay++) {
            const along = ((bay + 0.5) * size) / bays;
            const piers = [-1, 1].map((side) =>
                rectAround(frame.point(along, middle + side * (span / 2 + band / 2)), 0.3),
            );
            if (!piers.every((rect) => context.placement.isFree(rect, { ignoreCorners: true }))) continue;

            for (const rect of piers) context.placement.claim(rect, { ignoreCorners: true });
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
        // Where a doorway stands at both ends, the altar is in the middle and the ways go round it.
        [end, -end, 0].some((stand) => {
            const turns = frame.facingAlong(stand === 1 ? -1 : 1);
            const altar = frame.point(middle + stand * (middle - 1.8), middle);
            if (!context.placement.claim(footprintOf({ position: altar, turns }, [2.2, 1.2]), { borderMargin: 0.05 }))
                return false;

            addBoneAltar(context, { position: altar, turns }, true);
            return true;
        });
        addBoneChandelier(context, hub, {
            top: context.ceilingHeight,
            drop: 1.7,
            lit: true,
            candela: 16,
        });
        const points = edgeWallPoints(context, 3.4);
        const banked = random.range(1.5, 2.4);
        stackBones(context, points, 0.8, [banked, banked]);
        hangLedges(context, points, 2.5, 0.6);
    },
};

/**
 * A hall of tombs under groin vaults on squat piers: stone coffins all alike in ranks between the piers, everybody carved
 * lying on their own lid in the one way that stretch buried people: praying, hands crossed, or under a sheet. One lid has been pushed aside, and there is a light on in it.
 */
const effigyHall: Archetype = {
    zone: 'catacombs',
    label: 'Hall of effigies',
    weight: 1.6,
    build: (context) => {
        const { random, size, placement } = context;
        context.raiseCeiling(5.3);
        const spring = 2.4;
        const { piers } = addCrossVaults(context, { spring, material: 'catacombRock', rib: 'cryptStone' });
        for (const position of piers)
            if (placement.claim(rectAround(position, 0.6))) addCryptPier(context, position, spring, 'cryptStone', 0.34);
        // In ranks on the lines of the piers, two to a bay, all alike, the length of each across the aisles.
        const frame = axisFrame(preferredAxis(context));
        const ranks = [size / 6, size / 2, (size * 5) / 6].flatMap((across) =>
            [4.45, 6.25, 9.75, 11.55].map((along) => frame.point(along, across)),
        );
        const turns = frame.facingAcross(1);
        const tombs = ranks.filter((position) => {
            const footprint = footprintOf({ position, turns }, [1.2, 2.7]);
            return context.clearOfStairs(footprint) && placement.claim(footprint, { borderMargin: 0 });
        });
        const opened = random.integer(0, Math.max(0, tombs.length - 1));
        const repose = wingRandom(context.info, 'repose').pick(reposes);
        for (const [index, position] of tombs.entries())
            addSarcophagus(context, { position, turns }, index === opened ? 'ajar' : repose);
        const open = tombs[opened];
        if (open)
            context.addLight([open[0], 1.3, open[1]], { color: 0xffc98a, candela: 7, behavior: { kind: 'fire' } });
        addVaultLamp(context, [size / 3, size / 3], 2.6, 10);
        addVaultLamp(context, [(size * 2) / 3, (size * 2) / 3], 2.6, 10);
    },
};

/**
 * A crypt under water: the floor lies a foot or two under black water, only a deck along the walls dry, two rows of piers and a
 * half-sunk tomb standing in it. Its candles have floated off and come together in the middle.
 */
const floodedCrypt: Archetype = {
    zone: 'catacombs',
    label: 'Flooded crypt',
    weight: 1.3,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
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
        const stands = spotsApart();
        for (const x of [4.4, size - 4.4])
            for (const z of [4.4, size / 2, size - 4.4]) {
                stands(rectAround([x, z], 0.8));
                sunk([x, z], (at) =>
                    addCryptPier(context, at, context.ceilingHeight - 0.15 + depth, 'cryptStone', 0.32),
                );
            }
        // Candles that have come together on the water, as things afloat do.
        const drift: Vec2 = [size / 2 + random.range(-1.2, 1.2), size / 2 + random.range(-1.2, 1.2)];
        for (let candle = 0; candle < 13; candle++) {
            const [angle, out] = [candle * 2.4, 0.42 * Math.sqrt(candle) + random.range(0, 0.25)];
            addFloatingCandle(
                context,
                [drift[0] + Math.cos(angle) * out, drift[1] + Math.sin(angle) * out],
                worldConfig.waterLevel,
            );
        }
        context.addLight([drift[0], 0.7, drift[1]], { color: 0xffb35c, candela: 20, behavior: { kind: 'fire' } });
        for (let tomb = 1; tomb > 0; tomb--) {
            const turns = randomTurns(random);
            const position: Vec2 = [random.range(deck + 2, size - deck - 2), random.range(deck + 2, size - deck - 2)];
            if (!stands(footprintOf({ position, turns }, [1.5, 3]))) continue;

            context.withFrame({ position, turns, elevation: -depth * 0.8, pose: askew(random, 0.06, 0.04) }, () =>
                addSarcophagus(context, { position: [0, 0], turns: 0 }, 'ajar'),
            );
        }
        const points = edgeWallPoints(context, 3.2);
        hangLedges(context, points, 1.4, 0.65);
        stackBones(context, points, 0.25, [0.8, 1.4]);
    },
};

/** Ledges of candles go down the well's wall every few metres as far as it goes, and every third one still burns. */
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
            addCandleLedge(context, { position: [0, 0], turns: 0 }, level % 2 === 0, 0.3),
        );
    }
};

/**
 * A well of bones: the floor opens on a square shaft whose walls are courses of skulls and thigh bones, a stair
 * winding down them past candles set in ledges, away into the dark to the galleries below. A chandelier of bones is
 * let down over its mouth on a long chain, and lights the skulls as far as it can reach.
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
        addBoneChandelier(context, [size / 2, size / 2], {
            top: context.ceilingHeight,
            drop: context.ceilingHeight - 1.5,
            lit: true,
            candela: 17,
        });
        stackBones(context, edgeWallPoints(context, 3.5), 0.4, [1, 1.8]);
    },
};

export const catacombHallArchetypes = { ossuaryChapel, effigyHall, floodedCrypt, boneWell } satisfies Record<
    string,
    Archetype
>;
