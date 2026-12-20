import { addSunkenFloor } from '../../construction/elements/platforms';
import {
    addCrossMonument,
    addGraveAngel,
    addGraveUrn,
    addIronFence,
    addLedgerSlab,
    addLychGate,
    addMausoleum,
    addObelisk,
    addSpadeAndSpoil,
    addYew,
} from '../../construction/props/graveProps';
import { expandRect, rectAround, rectCenter } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { abbeyArchetypes } from './abbey';
import type { Archetype } from './archetype';
import { deadTrees, lanternBeside, layRow, plantYews, setMonument, stoneEras, yewAvenue } from './cemeteryKit';
import { askew, axisFrame, footprintOf, forwardOf, layTrails, randomTurns, turnsToward } from './recipes';

/**
 * Rows of graves on the rolling ground, the stones leaning every way and the mounds before them gone green,
 * paths of trodden grass between, yews along the old walls, here and there an angel with her face in her hands
 * and a lantern left burning on a post.
 */
const graveRows: Archetype = {
    zone: 'cemetery',
    label: 'Rows of graves',
    weight: 3,
    build: (context) => {
        const { random, size, placement } = context;
        const hub: Vec2 = [size / 2 + random.range(-2.5, 2.5), size / 2 + random.range(-2.5, 2.5)];
        const trails = layTrails(context, hub, 0.95);
        placement.reserve(rectAround(hub, 1.2));
        const era = random.weighted({ old: 2, victorian: 3, plain: 1 } satisfies Record<
            keyof typeof stoneEras,
            number
        >);
        const frame = axisFrame(random.chance(0.5) ? 'x' : 'z');
        const turns = frame.facingAcross(random.chance(0.5) ? 1 : -1);
        const rowGap = random.range(2.8, 3.3);
        for (let across = 1.5 + random.range(0, 1); across < size - 1.4; across += rowGap)
            layRow(context, {
                from: frame.point(1.1, across),
                to: frame.point(size - 1.1, across),
                gap: random.range(1.35, 1.75),
                turns,
                era,
                ruin: random.range(0.05, 0.2),
            });
        plantYews(context, random.integer(2, 4), { cone: 2, stacked: 1, ancient: 0.8 });
        if (random.chance(0.6)) setMonument(context, 'angel');
        if (random.chance(0.4)) setMonument(context, 'urn');
        if (random.chance(0.55)) lanternBeside(context, trails, random.chance(0.6));
        deadTrees(context, random.integer(0, 2));
    },
};

/** Where a railed plot's gate stands: the side of `rect` that looks towards `hub`, as a unit step out of it. */
const gateSide = (rect: Rect, hub: Vec2): 0 | 1 | 2 | 3 => {
    const [cx, cz] = rectCenter(rect);
    const [dx, dz] = [hub[0] - cx, hub[1] - cz];
    return Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : dz > 0 ? 0 : 2;
};

/** Iron railings round `rect`, spear-tipped, with a gate a metre wide in the side that faces `gate`. */
const fenceRound = (context: Parameters<typeof addIronFence>[0], rect: Rect, gate: 0 | 1 | 2 | 3): void => {
    const corners: Vec2[] = [
        [rect.x0, rect.z0],
        [rect.x1, rect.z0],
        [rect.x1, rect.z1],
        [rect.x0, rect.z1],
    ];
    // Sides in the order of the turns that face them: south, east, north, west.
    const sides: [Vec2, Vec2][] = [
        [corners[3], corners[2]],
        [corners[2], corners[1]],
        [corners[1], corners[0]],
        [corners[0], corners[3]],
    ];
    sides.forEach(([from, to], side) => {
        if (side !== gate) {
            addIronFence(context, from, to);
            return;
        }
        const middle: Vec2 = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
        const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
        const [ux, uz] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
        addIronFence(context, from, [middle[0] - ux * 0.55, middle[1] - uz * 0.55]);
        addIronFence(context, [middle[0] + ux * 0.55, middle[1] + uz * 0.55], to);
    });
};

/**
 * Family plots behind iron railings, each with a gate, and a great cross, an obelisk, an angel or an urn at its
 * heart, a ledger slab or two at its foot and yews clipped at its corners, all of them furred with moss.
 */
const familyPlots: Archetype = {
    zone: 'cemetery',
    label: 'Railed family plots',
    weight: 2,
    build: (context) => {
        const { random, size, placement } = context;
        const hub: Vec2 = [size / 2 + random.range(-2, 2), size / 2 + random.range(-2, 2)];
        const trails = layTrails(context, hub, 0.95);
        placement.reserve(rectAround(hub, 1.2));
        const wanted = random.integer(2, 4);
        let built = 0;
        for (let attempt = 0; attempt < 40 && built < wanted; attempt++) {
            const [width, depth] = [random.range(3.4, 4.6), random.range(3.8, 5.2)];
            const middle: Vec2 = [
                random.range(width / 2 + 1.2, size - width / 2 - 1.2),
                random.range(depth / 2 + 1.2, size - depth / 2 - 1.2),
            ];
            const plot = rectAround(middle, width / 2, depth / 2);
            if (!placement.claim(expandRect(plot, 0.6), { borderMargin: 0.3 })) continue;

            const gate = gateSide(plot, hub);
            fenceRound(context, plot, gate);
            const turns = gate;
            const [fx, fz] = forwardOf(turns);
            const back: Vec2 = [
                middle[0] - fx * (turns % 2 ? width : depth) * 0.25,
                middle[1] - fz * (turns % 2 ? width : depth) * 0.25,
            ];
            const kind = random.weighted({ cross: 3, obelisk: 2, angel: 2.4, urn: 1.4 });
            const pose = { position: back, turns, pose: askew(random, 0.05) };
            if (kind === 'cross') addCrossMonument(context, pose, random.range(2.3, 3));
            else if (kind === 'obelisk') addObelisk(context, pose, random.range(2.6, 3.4));
            else if (kind === 'angel') addGraveAngel(context, pose, random.range(1.2, 1.45));
            else addGraveUrn(context, pose, random.range(1.3, 1.7));
            const slabSpot: Vec2 = [middle[0] + fx * 0.9, middle[1] + fz * 0.9];
            const slabTurns = (turns % 2 ? 1 : 0) as 0 | 1;
            if (random.chance(0.8))
                addLedgerSlab(context, { position: slabSpot, turns: slabTurns, pose: askew(random, 0.1) });
            for (const [cx, cz] of [
                [plot.x0, plot.z0],
                [plot.x1, plot.z0],
                [plot.x1, plot.z1],
                [plot.x0, plot.z1],
            ] as const) {
                const position: Vec2 = [cx + Math.sign(cx - middle[0]) * 0.8, cz + Math.sign(cz - middle[1]) * 0.8];
                if (random.chance(0.5) && placement.claim(rectAround(position, 0.5), { borderMargin: 0.2 }))
                    addYew(
                        context,
                        { position, turns: 0 },
                        { height: random.range(2.2, 3), kind: random.chance(0.5) ? 'cone' : 'stacked' },
                    );
            }
            built++;
        }
        plantYews(context, random.integer(1, 3), { cone: 1, stacked: 1, ancient: 1 });
        layRow(context, { from: [1, 1.2], to: [size - 1, 1.2], gap: 1.6, turns: 0, era: 'victorian', skip: 0.3 });
        if (random.chance(0.5)) lanternBeside(context, trails, random.chance(0.6));
    },
};

/**
 * Mausoleums standing on the rise, small houses of stone with a pitched roof and two pillars at the door, the
 * grille of one hanging open on a bench of flags, a tomb and a candle, the other shut on what it keeps. Yews
 * stand clipped either side.
 */
const mausoleumRow: Archetype = {
    zone: 'cemetery',
    label: 'Mausoleums',
    weight: 1.8,
    build: (context) => {
        const { random, size, placement } = context;
        const hub: Vec2 = [size / 2 + random.range(-2, 2), size / 2 + random.range(-2, 2)];
        const trails = layTrails(context, hub, 0.95);
        placement.reserve(rectAround(hub, 1.2));
        const wanted = random.integer(1, 3);
        let built = 0;
        for (let attempt = 0; attempt < 40 && built < wanted; attempt++) {
            const [width, depth] = [random.range(3, 3.8), random.range(3.6, 4.6)];
            const position: Vec2 = [random.range(3.5, size - 3.5), random.range(3.5, size - 3.5)];
            const turns = turnsToward([hub[0] - position[0], hub[1] - position[1]]);
            const [fx, fz] = forwardOf(turns);
            const centre: Vec2 = [position[0] + fx * 0.8, position[1] + fz * 0.8];
            const footprint = expandRect(footprintOf({ position: centre, turns }, [width + 0.8, depth + 1.8]), 0.3);
            if (!placement.claim(footprint, { borderMargin: 0.3 })) continue;

            context.flatten(footprint);
            addMausoleum(
                context,
                { position, turns },
                { width, depth, enterable: random.chance(0.65), lit: random.chance(0.5) },
            );
            const side: Vec2 = [-fz, fx];
            for (const sign of [-1, 1]) {
                const spot: Vec2 = [
                    position[0] + fx * (depth / 2 + 1.2) + side[0] * sign * (width / 2 + 0.2),
                    position[1] + fz * (depth / 2 + 1.2) + side[1] * sign * (width / 2 + 0.2),
                ];
                if (placement.claim(rectAround(spot, 0.6), { borderMargin: 0.2 }))
                    addYew(context, { position: spot, turns: 0 }, { height: random.range(2.4, 3.1), kind: 'cone' });
            }
            built++;
        }
        const [first] = trails;
        if (first && random.chance(0.6)) yewAvenue(context, first, 3.2, 1.7);
        for (let urn = random.integer(0, 2); urn > 0; urn--) setMonument(context, 'urn');
        layRow(context, {
            from: [1, size - 1.4],
            to: [size - 1, size - 1.4],
            gap: 1.5,
            turns: 2,
            era: 'victorian',
            skip: 0.35,
        });
        if (random.chance(0.5)) lanternBeside(context, trails, true);
    },
};

/**
 * The lych-gate over the way in: a timber roof of slate on four posts with a bench in it where the coffin
 * rested, an avenue of clipped yews leading on between the graves, and a lantern still alight on its post.
 */
const lychGate: Archetype = {
    zone: 'cemetery',
    label: 'Lych-gate and yew avenue',
    weight: 1.3,
    build: (context) => {
        const { random, size, placement } = context;
        const hub: Vec2 = [size / 2 + random.range(-1.5, 1.5), size / 2 + random.range(-1.5, 1.5)];
        const trails = layTrails(context, hub, 1.0);
        placement.reserve(rectAround(hub, 1.2));
        const trail = random.pick(trails.length ? trails : [{ side: 'n' as const, points: [hub, hub] }]);
        const index = Math.min(trail.points.length - 2, Math.round(trail.points.length * 0.3));
        const [at, next] = [trail.points[index], trail.points[index + 1]];
        const turns = turnsToward([next[0] - at[0], next[1] - at[1]]);
        placement.reserve(rectAround(at, 2.2));
        addLychGate(context, { position: at, turns });
        for (const trailed of trails) yewAvenue(context, trailed, 2.8, 1.7);
        layRow(context, { from: [1.1, 1.4], to: [size - 1.1, 1.4], gap: 1.5, turns: 0, era: 'old', skip: 0.25 });
        layRow(context, {
            from: [1.1, size - 1.5],
            to: [size - 1.1, size - 1.5],
            gap: 1.5,
            turns: 2,
            era: 'old',
            skip: 0.25,
        });
        lanternBeside(context, trails, true);
        deadTrees(context, random.integer(0, 1));
    },
};

/**
 * A grave dug and waiting: a pit a man deep with a few boards over its mouth, the clay heaped beside it with
 * a spade standing in it, and old stones all round, with a lantern on a post to see by.
 */
const openGrave: Archetype = {
    zone: 'cemetery',
    label: 'Open grave',
    weight: 1,
    build: (context) => {
        const { random, size, placement } = context;
        const hub: Vec2 = [size / 2 + random.range(-2.5, 2.5), size / 2 + random.range(-2.5, 2.5)];
        const trails = layTrails(context, hub, 0.95);
        placement.reserve(rectAround(hub, 1.2));
        const turns = randomTurns(random);
        for (let attempt = 0; attempt < 30; attempt++) {
            const middle: Vec2 = [random.range(4, size - 4), random.range(4, size - 4)];
            if (!placement.claim(rectAround(middle, 3), { borderMargin: 0.3 })) continue;

            const pit = turns % 2 ? rectAround(middle, 1.1, 0.55) : rectAround(middle, 0.55, 1.1);
            addSunkenFloor(context, pit, { depth: 1.5, floor: 'plotSoil', wall: 'plotSoil' });
            context.addBoxCollider(expandRect(pit, 0.02));
            const alongX = turns % 2 === 1;
            const spoil: Vec2 = alongX ? [middle[0], middle[1] + 1.5] : [middle[0] + 1.5, middle[1]];
            addSpadeAndSpoil(context, { position: spoil, turns: alongX ? 0 : 1 }, 2.4);
            break;
        }
        const era = random.weighted({ old: 3, victorian: 2 } satisfies Partial<Record<keyof typeof stoneEras, number>>);
        for (const across of [1.6, 5, 8.3, 11.5, 14.4])
            layRow(context, {
                from: [1, across],
                to: [size - 1, across],
                gap: random.range(1.4, 1.8),
                turns: 0,
                era,
                ruin: 0.16,
            });
        plantYews(context, random.integer(1, 3), { cone: 1, stacked: 1, ancient: 1.4 });
        lanternBeside(context, trails, true);
    },
};

export const cemeteryArchetypes = {
    graveRows,
    familyPlots,
    mausoleumRow,
    lychGate,
    openGrave,
    ...abbeyArchetypes,
} satisfies Record<string, Archetype>;
