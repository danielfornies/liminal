import type { ChunkContext } from '../../construction/ChunkContext';
import { addPool } from '../../construction/elements/pool';
import { addBoulder } from '../../construction/props/forestProps';
import { addGrassTuft } from '../../construction/props/groundCover';
import {
    addDamnedFigure,
    addIronBrazier,
    addIronDoor,
    addLavaCracks,
    addLittleFire,
} from '../../construction/props/hellProps';
import {
    addGoal,
    addHurdle,
    addLoneDoorframe,
    addLostBall,
    addScoreboard,
    addWallFragment,
    type GoalKind,
} from '../../construction/props/outdoorProps';
import { addGymBench } from '../../construction/props/schoolProps';
import { addChangingCabin } from '../../construction/props/serviceProps';
import { addPoolToy } from '../../construction/props/spaProps';
import type { Quad } from '../../construction/quads';
import { type MaterialKey, repeatMetersOf } from '../../materials/materialCatalog';
import { clamp } from '../../shared/math';
import { expandRect, rectAround, rectsOverlap } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';
import { undergrowth } from './forest';
import { bloom, drawPaths, layPaths } from './heavenFields';
import { plantAt } from './openLand';
import { type AxisFrame, anyWay, askew, frameTowards, layTrails } from './recipes';

/**
 * Open land that is turning into the place next to it: a playing field on the edge of a school, a flowering hill
 * scorched towards a red door, white tile breaking up through a forest floor. Each runs towards the place it leads
 * into (`frameTowards`), and comes up most beside it (`design/meetings.ts`).
 */

/** White lines on a pitch, painted a stretch at a time, as many of them left as `kept` says. */
const lineMarker = (context: ChunkContext, frame: AxisFrame, paint: MaterialKey, kept: number) => {
    const { mesh, random } = context;
    const [half, stretch] = [0.045, 0.7];
    return (from: Vec2, to: Vec2): void => {
        const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
        const pieces = Math.max(1, Math.round(length / stretch));
        for (let piece = 0; piece < pieces; piece++) {
            if (!random.chance(kept)) continue;

            const at = (t: number): Vec2 => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
            const [a, b] = [at(piece / pieces), at((piece + 1) / pieces)];
            const [across, along]: [Vec2, Vec2] = [
                [Math.min(a[1], b[1]) - half, Math.max(a[1], b[1]) + half],
                [Math.min(a[0], b[0]) - half, Math.max(a[0], b[0]) + half],
            ];
            const strip = frame.rect(along, across);
            mesh.level(paint, strip, 0.014);
            // Mown short where it is painted, so no tussock hides it.
            context.placement.reserve(expandRect(strip, 0.22));
        }
    };
};

/** A hard court over `rect`, and the weeds kept to the few places where it has cracked. */
const layCourt = (context: ChunkContext, surface: MaterialKey, rect: Rect): void => {
    context.mesh.level(surface, rect, 0.008);
    for (let x = rect.x0; x < rect.x1; x++)
        for (let z = rect.z0; z < rect.z1; z++)
            if (context.random.chance(0.88)) context.placement.reserve({ x0: x, z0: z, x1: x + 1, z1: z + 1 });
};

/** The pitches a school marks out, on a stretch of levelled ground `along` by `across`. */
const pitches = {
    football: (context: ChunkContext, frame: AxisFrame, [a0, a1]: Vec2, [c0, c1]: Vec2, kept: number) => {
        const line = lineMarker(context, frame, 'roadPaint', kept);
        const middle = (a0 + a1) / 2;
        boxLines(line, [a0, a1], [c0, c1]);
        line([middle, c0], [middle, c1]);
        for (const [end, sign] of [
            [a0, 1],
            [a1, -1],
        ])
            boxLines(line, [Math.min(end, end + sign * 1.8), Math.max(end, end + sign * 1.8)], [5.6, 10.4]);
        const [x, z] = frame.point(middle, 8);
        context.mesh.disc('roadPaint', [x, z], [1.25, 1.34], 0.014);
        goalsAt(context, frame, [a0, a1], 'football');
    },
    rugby: (context: ChunkContext, frame: AxisFrame, [a0, a1]: Vec2, [c0, c1]: Vec2, kept: number) => {
        const line = lineMarker(context, frame, 'roadPaint', kept);
        boxLines(line, [a0, a1], [c0, c1]);
        for (const t of [0.2, 0.5, 0.8]) line([a0 + (a1 - a0) * t, c0], [a0 + (a1 - a0) * t, c1]);
        goalsAt(context, frame, [a0, a1], 'rugby');
    },
    netball: (context: ChunkContext, frame: AxisFrame, [a0, a1]: Vec2, [c0, c1]: Vec2, kept: number) => {
        layCourt(
            context,
            context.random.pick(['rubberFloor', 'concrete'] as const),
            frame.rect([a0 - 0.6, a1 + 0.6], [c0 - 0.5, c1 + 0.5]),
        );
        const line = lineMarker(context, frame, context.random.pick(['roadPaint', 'paintYellow'] as const), kept);
        boxLines(line, [a0, a1], [c0, c1]);
        for (const t of [1 / 3, 2 / 3]) line([a0 + (a1 - a0) * t, c0], [a0 + (a1 - a0) * t, c1]);
        goalsAt(context, frame, [a0, a1], 'netball');
    },
    track: (context: ChunkContext, frame: AxisFrame, [a0, a1]: Vec2, [c0, c1]: Vec2, kept: number) => {
        const { random } = context;
        if (random.chance(0.5)) layCourt(context, 'rubberFloor', frame.rect([a0 - 0.4, a1 + 0.4], [c0, c1]));
        const line = lineMarker(context, frame, 'roadPaint', kept);
        const lanes = 6;
        const wide = (c1 - c0) / lanes;
        for (let lane = 0; lane <= lanes; lane++) line([a0, c0 + lane * wide], [a1, c0 + lane * wide]);
        line([a0, c0], [a0, c1]);
        for (let lane = 0; lane < lanes; lane++)
            for (const t of [0.3, 0.6, 0.9]) {
                const position = frame.point(a0 + (a1 - a0) * t, c0 + (lane + 0.5) * wide);
                if (!random.chance(0.6) || !context.placement.claim(rectAround(position, 0.5))) continue;

                const fallen = random.chance(0.3);
                addHurdle(
                    context,
                    { position, turns: frame.facingAlong(-1), pose: askew(random, fallen ? 0.7 : 0.08) },
                    fallen,
                );
            }
    },
} satisfies Record<string, (context: ChunkContext, frame: AxisFrame, along: Vec2, across: Vec2, kept: number) => void>;

/** Four lines round a stretch of ground. */
const boxLines = (line: (from: Vec2, to: Vec2) => void, [a0, a1]: Vec2, [c0, c1]: Vec2): void => {
    line([a0, c0], [a1, c0]);
    line([a0, c1], [a1, c1]);
    line([a0, c0], [a0, c1]);
    line([a1, c0], [a1, c1]);
};

/** A goal at either end, facing up the pitch; now and then one has been carried off. */
const goalsAt = (context: ChunkContext, frame: AxisFrame, [a0, a1]: Vec2, kind: GoalKind): void => {
    const { random } = context;
    const gone = random.chance(0.25) ? random.pick([0, 1]) : -1;
    for (const [index, along] of [a0, a1].entries()) {
        if (index === gone) continue;

        const position = frame.point(along, 8);
        context.placement.reserve(rectAround(position, 1.2));
        addGoal(context, { position, turns: frame.facingAlong(index === 0 ? 1 : -1), pose: askew(random, 0.05) }, kind);
    }
};

/**
 * A school's playing field: a pitch marked out on levelled grass, the lines half washed away, its goals still standing,
 * changing cabins and a scoreboard on the side the school lies, and a ball nobody came back for.
 */
const playingField: Archetype = {
    zone: 'field',
    label: 'Playing field',
    weight: 1.4,
    holdsOddities: false,
    build: (context) => {
        const { random } = context;
        const frame = frameTowards(context, ['school']);
        const along: Vec2 = [random.range(2.6, 3.2), random.range(12, 12.8)];
        const across: Vec2 = [random.range(3.4, 4.2), random.range(11.8, 12.6)];
        context.flatten(expandRect(frame.rect(along, across), 0.9));
        const pitch = random.pick(['football', 'rugby', 'netball', 'track'] as const);
        pitches[pitch](context, frame, along, across, random.range(0.55, 0.97));
        for (const edge of [2.4, 13.6]) {
            const position = frame.point(random.range(5, 11), edge);
            if (random.chance(0.7) && context.placement.claim(rectAround(position, 1.2)))
                addGymBench(context, {
                    position,
                    turns: frame.facingAcross(edge < 8 ? 1 : -1),
                    pose: askew(random, 0.12),
                });
        }
        const cabins = random.integer(0, 4);
        const first = random.range(3, 8);
        for (let cabin = 0; cabin < cabins; cabin++) {
            const position = frame.point(14.3, first + cabin * 1.25);
            context.flatten(rectAround(position, 1));
            if (context.placement.claim(rectAround(position, 0.62)))
                addChangingCabin(context, { position, turns: frame.facingAlong(-1) });
        }
        const board = frame.point(random.range(3, 12), random.pick([1.6, 14.4]));
        if (random.chance(0.65) && context.placement.claim(rectAround(board, 1.2)))
            addScoreboard(context, {
                position: board,
                turns: frame.facingAcross(board[frame.axis === 'x' ? 1 : 0] < 8 ? 1 : -1),
                elevation: context.groundHeight(board),
            });
        for (let ball = random.integer(1, 3); ball > 0; ball--) {
            const position: Vec2 = [random.range(1.5, 14.5), random.range(1.5, 14.5)];
            if (context.placement.isFree(rectAround(position, 0.2)))
                addLostBall(context, { ...anyWay(random, position), elevation: context.groundHeight(position) });
        }
    },
};

/** What a burnt hill turns to, from where the grass first dries to where no more than ash shows. */
const ashLayers: readonly { ground: MaterialKey; reach: number; lift: number; shift: Vec2 }[] = [
    { ground: 'forestFloorFringe', reach: 8.8, lift: 0.012, shift: [0, 0] },
    { ground: 'forestFloorFringe', reach: 7.8, lift: 0.02, shift: [0.37, 0.61] },
    { ground: 'forestFloorFringe', reach: 6.9, lift: 0.028, shift: [0.71, 0.23] },
    { ground: 'hellAshFringe', reach: 6.3, lift: 0.036, shift: [0, 0] },
    { ground: 'hellAshFringe', reach: 5.3, lift: 0.044, shift: [0.37, 0.61] },
    { ground: 'hellAshFringe', reach: 4.3, lift: 0.052, shift: [0.71, 0.23] },
    { ground: 'hellAshFringe', reach: 3.4, lift: 0.06, shift: [0.17, 0.83] },
];

/**
 * Ash over rolling ground round `center`: torn patches of it lying one over another, so it thins out into the grass
 * the way a fire leaves it. Returns how burnt a point is, from 0 to 1.
 */
const layAsh = (context: ChunkContext, center: Vec2): ((point: Vec2) => number) => {
    const { mesh, random, size } = context;
    const waves = [2, 3, 5].map((count) => ({ count, depth: 0.5 / count, phase: random.range(0, Math.PI * 2) }));
    const away = ([x, z]: Vec2): number => {
        const angle = Math.atan2(z - center[1], x - center[0]);
        const swell = waves.reduce((sum, { count, depth, phase }) => sum + depth * Math.sin(count * angle + phase), 1);
        // The next chunk may be green, so the fire dies down before it gets there.
        const toEdge = Math.min(x, z, size - x, size - z);
        return Math.hypot(x - center[0], z - center[1]) / Math.max(0.4, swell) + Math.max(0, 3 - toEdge) * 2.4;
    };
    const step = 0.8;
    for (const { ground, reach, lift, shift } of ashLayers) {
        const repeat = repeatMetersOf(ground)[0] * 0.7;
        for (let x = 0; x < size; x += step)
            for (let z = 0; z < size; z += step) {
                if (away([x + step / 2, z + step / 2]) > reach) continue;

                const corners = (
                    [
                        [x, z],
                        [x + step, z],
                        [x + step, z + step],
                        [x, z + step],
                    ] satisfies Vec2[]
                ).map(([cx, cz]): Vec2 => [Math.min(cx, size), Math.min(cz, size)]);
                mesh.quad(
                    ground,
                    corners.map(([cx, cz]): Vec3 => [cx, context.groundHeight([cx, cz]) + lift, cz]) as Quad,
                    [0, 1, 0],
                    corners.map(([cx, cz]): Vec2 => [cx / repeat + shift[0], cz / repeat + shift[1]]) as [
                        Vec2,
                        Vec2,
                        Vec2,
                        Vec2,
                    ],
                );
            }
    }
    return (point) => clamp(1 - away(point) / ashLayers[0].reach, 0, 1);
};

/** What the hill is burning towards. */
const scorchedEnds = {
    /** A door of black iron in a heap of rock, red light under it. */
    door: (context: ChunkContext, frame: AxisFrame, at: Vec2) => {
        const ground = context.groundHeight(at);
        const [tx, tz] = frame.point(0, 0);
        const [ux, uz] = frame.point(1, 0);
        const normal: Vec3 = [tx - ux, 0, tz - uz];
        const width = context.random.range(1.5, 2);
        context.flatten(rectAround(at, 1.8));
        context.placement.reserve(rectAround(at, 1.9));
        addIronDoor(context, { position: [at[0], ground, at[1]], normal }, [width, 2.3]);
        const across: Vec2 = [Math.abs(normal[2]), Math.abs(normal[0])];
        context.addBoxCollider(
            rectAround(at, 0.35 + across[0] * (width / 2 + 0.2), 0.35 + across[1] * (width / 2 + 0.2)),
        );
        for (const side of [-1, 1])
            addBoulder(
                context,
                [at[0] + across[0] * side * 1.5 - normal[0] * 0.5, at[1] + across[1] * side * 1.5 - normal[2] * 0.5],
                0.8,
            );
        addBoulder(context, [at[0] - normal[0] * 0.9, at[1] - normal[2] * 0.9], 1);
    },
    /** Someone cut in black stone, screaming among braziers. */
    damned: (context: ChunkContext, frame: AxisFrame, at: Vec2) => {
        const { random } = context;
        context.flatten(rectAround(at, 1.8));
        context.placement.reserve(rectAround(at, 1.7));
        addDamnedFigure(
            context,
            { position: at, turns: frame.facingAlong(-1), pose: { scale: random.range(1.1, 1.5) } },
            random.pick(['writhing', 'screaming', 'clawingUp'] as const),
        );
        for (const side of [-1.2, 1.2])
            addIronBrazier(context, { position: [at[0] + side, at[1] + random.range(-0.9, 0.9)], turns: 0 });
    },
    /** A door frame left standing where a house burnt, the hill the same on both sides of it. */
    frame: (context: ChunkContext, frame: AxisFrame, at: Vec2) => {
        context.flatten(rectAround(at, 1.4));
        context.placement.reserve(rectAround(at, 1.2));
        addLoneDoorframe(context, { position: at, turns: frame.facingAlong(-1) });
        context.addLight([at[0], 0.5, at[1]], { color: 0xff3c18, candela: 9, behavior: { kind: 'fire' } });
    },
} satisfies Record<string, (context: ChunkContext, frame: AxisFrame, at: Vec2) => void>;

/**
 * A hillside of flowers burning out: in bloom where it is come to, then dry grass, then ash and blackened trunks, small
 * fires still alight on it, and at the end of the path something red.
 */
const scorchedHillside: Archetype = {
    zone: 'meadow',
    label: 'Scorched hillside',
    weight: 0.3,
    holdsOddities: false,
    build: (context) => {
        const { random } = context;
        const frame = frameTowards(context, ['hell', 'fallenSky', 'catacombs']);
        const hub = frame.point(random.range(5, 7.5), random.range(6, 10));
        const trails = layPaths(context, hub);
        const end = frame.point(random.range(11.6, 12.6), random.range(4.5, 11.5));
        if (context.placement.isFree(rectAround(end, 1.3)))
            scorchedEnds[random.weighted({ door: 3, damned: 1.4, frame: 1.4 })](context, frame, end);
        const burntAt = layAsh(context, frame.point(random.range(11.5, 13), random.range(6, 10)));
        for (let tree = random.integer(3, 7); tree > 0; tree--)
            plantAt(
                context,
                frame.point(random.range(7, 15), random.range(1, 15)),
                'dead',
                random.range(2.6, 5.5),
                0.5,
            );
        let burning = 0;
        for (let fire = random.integer(2, 5); fire > 0; fire--) {
            const position = frame.point(random.range(8, 15), random.range(1.2, 14.8));
            if (context.groundHeight(position) < 0.25 && context.placement.claim(rectAround(position, 0.35)))
                addLittleFire(context, position, burning++ < 3);
        }
        if (random.chance(0.5)) {
            const from = frame.point(12.5, random.range(3, 13));
            if (context.placement.isFree(rectAround(from, 1.6))) {
                context.flatten(rectAround(from, 1.6));
                addLavaCracks(context, from, 1.3);
            }
        }
        for (let tuft = 0; tuft < 90; tuft++) {
            const point = frame.point(random.range(5, 13), random.range(0.4, 15.6));
            if (burntAt(point) < 0.4 && context.placement.isFree(rectAround(point, 0.12)))
                addGrassTuft(context, random, point, random.range(0.2, 0.42), 'dryTuft');
        }
        // Nothing grows on ash, now or when the ground is covered.
        for (let x = 0; x < 16; x++)
            for (let z = 0; z < 16; z++)
                if (burntAt([x + 0.5, z + 0.5]) > 0.35)
                    context.placement.reserve({ x0: x, z0: z, x1: x + 1, z1: z + 1 });
        for (let bed = 0; bed < 9; bed++) {
            const along = random.range(0.8, 9.5);
            bloom(context, frame.point(along, random.range(1, 15)), random.range(1.1, 2.4), 4.4 * (1 - along / 11));
        }
        drawPaths(context, trails, hub);
    },
};

/** The tiles the forest floor breaks up into, a wing's worth of one kind. */
const buriedTiles = [
    { floor: 'dreamFloor', wall: 'dreamWall', pool: 'dreamPoolTile' },
    { floor: 'dreamButterFloor', wall: 'dreamButterWall', pool: 'dreamButterPool' },
    { floor: 'dreamMintFloor', wall: 'dreamMintWall', pool: 'dreamMintPool' },
] as const satisfies readonly Record<string, MaterialKey>[];

type BuriedTile = (typeof buriedTiles)[number];

/** What the buried tiles turn into where most of them have come up. */
const unearthed = {
    /** A square pool, its water clear and lit, leaves on the coping. */
    pool: (context: ChunkContext, frame: AxisFrame, tile: BuriedTile) => {
        const half = context.random.range(1.3, 2);
        const pool = frame.rect([10.2, 13.2], [8 - half, 8 + half]);
        addPool(context, pool, {
            depth: context.random.range(1, 1.5),
            stepsFrom: frame.startSide,
            finish: { coping: tile.floor, tile: tile.pool, water: 'dreamWater' },
            surround: tile.floor,
        });
        if (context.random.chance(0.5)) {
            const [x, z] = frame.point(11.7, 8);
            addPoolToy(
                context,
                { position: [x, z], turns: 0, elevation: -0.1 },
                context.random.pick(['ring', 'ball'] as const),
            );
        }
    },
    /** The corner of a room, its walls broken off at the height of a child. */
    corner: (context: ChunkContext, frame: AxisFrame, tile: BuriedTile) => {
        const { random } = context;
        const side = random.pick([4.2, 11.8]);
        const height = random.range(1.6, 3);
        addWallFragment(context, frame.point(13.6, 4.2), frame.point(13.6, 7), { height, material: tile.wall });
        addWallFragment(context, frame.point(13.6, 9), frame.point(13.6, 11.8), {
            height: height * 0.8,
            material: tile.wall,
        });
        addWallFragment(context, frame.point(10.4, side), frame.point(13.6, side), {
            height: height * 0.7,
            material: tile.wall,
        });
        context.placement.reserve(frame.rect([13.3, 13.9], [4.2, 11.8]));
        context.placement.reserve(frame.rect([10.4, 13.6], [side - 0.4, side + 0.4]));
    },
    /** Tiled pillars among the trunks, as many as the trees. */
    pillars: (context: ChunkContext, frame: AxisFrame, tile: BuriedTile) => {
        const { random, mesh } = context;
        for (const along of [8.6, 11, 13.4])
            for (const across of [4.4, 6.8, 9.2, 11.6]) {
                const [x, z] = frame.point(along, across);
                if (!random.chance(0.7) || !context.placement.claim(rectAround([x, z], 0.4))) continue;

                const height = random.range(0.5, 4.2);
                mesh.box(tile.wall, [x - 0.3, -0.4, z - 0.3], [x + 0.3, height, z + 0.3], ['bottom']);
                context.addBoxCollider(rectAround([x, z], 0.3), { top: height });
            }
    },
    /** A doorway with no room behind it, and a lamp left on. */
    doorway: (context: ChunkContext, frame: AxisFrame, tile: BuriedTile) => {
        const at = context.random.range(6, 10);
        for (const [from, to] of [
            [at - 2.4, at - 0.6],
            [at + 0.6, at + 2.4],
        ])
            addWallFragment(context, frame.point(12.4, from), frame.point(12.4, to), {
                height: context.random.range(2.1, 2.7),
                material: tile.wall,
            });
        context.placement.reserve(frame.rect([12, 12.8], [at - 2.4, at + 2.4]));
    },
} satisfies Record<string, (context: ChunkContext, frame: AxisFrame, tile: BuriedTile) => void>;

/** White tile through the leaves: a square here and there, then more tile than earth, some of it heaved up or sunk. */
const breakThrough = (
    context: ChunkContext,
    frame: AxisFrame,
    tile: BuriedTile,
    area: { along: Vec2; across: Vec2 },
) => {
    const { random, mesh } = context;
    const cell = 0.4;
    const { along, across } = area;
    for (let a = along[0]; a + cell <= along[1]; a += cell)
        for (let c = across[0]; c + cell <= across[1]; c += cell) {
            const edge = Math.min(c - across[0], across[1] - c - cell) / 2.2;
            const shows = clamp((a - along[0]) / 5.5, 0.03, 1) * clamp(0.25 + edge, 0, 1);
            if (!random.chance(shows)) continue;

            const square: Rect = frame.rect([a + 0.004, a + cell - 0.004], [c + 0.004, c + cell - 0.004]);
            if (context.floorHoles.some((hole) => rectsOverlap(hole, square))) continue;

            if (random.chance(0.12 * (1.3 - shows))) {
                const middle: Vec3 = [(square.x0 + square.x1) / 2, 0.02, (square.z0 + square.z1) / 2];
                mesh.orientedBox(
                    tile.floor,
                    middle,
                    [cell, 0.03, cell],
                    [random.range(-0.22, 0.22), 0, random.range(-0.22, 0.22)],
                );
            } else mesh.level(tile.floor, square, 0.018);
        }
};

/**
 * A wood with a tiled room under it: one white square in the leaf litter, then a few, then more tile than earth, and
 * where the trees stop, whatever of the room has come up whole.
 */
const tilesInLeaves: Archetype = {
    zone: 'forest',
    label: 'Tiles in the leaves',
    weight: 1.2,
    holdsOddities: false,
    build: (context) => {
        const { random } = context;
        const frame = frameTowards(context, ['poolrooms', 'spa']);
        const tile = random.weighted({ 0: 3, 1: 1, 2: 1 });
        const kind = buriedTiles[Number(tile)];
        const area = { along: [random.range(3, 5), 14.4] as Vec2, across: [1.8, 14.2] as Vec2 };
        context.flatten(frame.rect([area.along[0] - 0.4, 14.8], [1.4, 14.6]));
        unearthed[random.pick(['pool', 'corner', 'pillars', 'doorway'] as const)](context, frame, kind);
        layTrails(context, frame.point(random.range(7.2, 8.4), random.range(6.5, 9.5)), 0.85);
        breakThrough(context, frame, kind, area);
        for (let tree = 0; tree < 80; tree++) {
            const along = 16 * random.next() ** 1.5;
            plantAt(
                context,
                frame.point(clamp(along, 0.6, 15.4), random.range(0.6, 15.4)),
                random.weighted({ broadleaf: 2, birch: 2.4, conifer: 1, dead: 0.5 }),
                random.range(6, 11),
                0.5 + (along / 16) * 1.2,
            );
        }
        undergrowth(context, { ferns: random.integer(8, 18), deadwood: 1 });
        // The tiles catch a light that comes from no lamp.
        const [x, z] = frame.point(12, 8);
        context.addLight([x, 2.6, z], {
            color: 0xe6fbff,
            candela: random.range(5, 9),
            fill: true,
            behavior: steadyLight,
        });
    },
};

export const betweenLandArchetypes = {
    playingField,
    scorchedHillside,
    tilesInLeaves,
} satisfies Record<string, Archetype>;
