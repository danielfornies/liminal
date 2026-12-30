import { flowerAt } from '../../design/flowerFields';
import { bankBetween } from '../../design/groundBanks';
import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { cornStandSize, cornStandSolid } from '../../materials/textures/cornTextures';
import { smoothstep } from '../../shared/math';
import { hash, SeededRandom, valueNoise } from '../../shared/random';
import { cross, minus, times, unit } from '../../shared/vectors';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { LandBorder } from '../../types/zones';
import { borderOf } from '../borderOf';
import type { ChunkContext } from '../ChunkContext';
import { openSpanOf, wallFaceNormal, wallFacePoint } from '../edgeFrame';
import type { MeshBatcher } from '../MeshBatcher';
import { addGrassTuft } from '../props/groundCover';
import { type EdgeOwner, wallSegments } from '../walls';
import { addCornBack, addCornFace, cornStream } from './corn';
import { cornLine } from './cornOutline';
import { addLimb } from './nature';

const { wallHalfThickness } = worldConfig;

/** How thick a border is at its foot, from the chunk's edge, and how high its collider keeps a body in. */
const reach = {
    hedgebank: 0.9,
    corn: 1.1,
    flowerbank: 0.9,
    railings: 0.42,
    cliff: 0.12,
    mire: 1.1,
    slagbank: 1.1,
    terraceRail: 0.3,
} as const satisfies Record<LandBorder, number>;

/** The stretches of the edge at `side` that stand, round its opening. */
const stretches = (context: Pick<ChunkContext, 'info' | 'size'>, side: Side): Vec2[] => {
    const span = openSpanOf(context.info.edges[side].shape);
    const openings = span ? [{ start: span[0], end: span[1], height: 10 }] : [];
    return wallSegments([0, context.size], openings, 10)
        .filter((segment) => !segment.isHeader)
        .map((segment) => [segment.start, segment.end]);
};

/**
 * A grassy bank from `from` to `to` along `side`, a drystone wall along its crest and a clipped hedge grown
 * up behind it, low enough to look over into the next field.
 */
const drawHedgeBank = (context: ChunkContext, side: Side, [from, to]: Vec2): void => {
    const { mesh } = context;
    const point = (along: number, inset: number, up: number) => {
        const [x, , z] = wallFacePoint(side, along, 0, inset - wallHalfThickness);
        return [x, context.groundHeight([x, z]) + up, z] as const;
    };
    const [nx, , nz] = wallFacePoint(side, 0, 0, 1);
    const [ox, , oz] = wallFacePoint(side, 0, 0, 0);
    const inward: [number, number] = [nx - ox, nz - oz];
    const step = 1;
    for (let along = from; along < to - 0.05; along += step) {
        const end = Math.min(to, along + step);
        const profile: [number, number][] = [
            [0.9, -0.05],
            [0.55, 0.45],
            [0.3, 0.6],
            [-0.15, 0.6],
        ];
        for (let part = 0; part + 1 < profile.length; part++) {
            const [[a, ah], [b, bh]] = [profile[part], profile[part + 1]];
            mesh.quad(
                context.info.zone.materials.floor,
                [point(along, a, ah), point(end, a, ah), point(end, b, bh), point(along, b, bh)].map((p) => [
                    ...p,
                ]) as never,
                [inward[0] * 0.6, 0.8, inward[1] * 0.6],
            );
        }
        const [wx0, wy0, wz0] = point(along + 0.02, 0.3, 0.55);
        const [wx1, , wz1] = point(end - 0.02, 0.02, 0.55);
        const rise = 0.34 + 0.1 * Math.sin(along * 2.3 + side.charCodeAt(0));
        mesh.box(
            'mossStone',
            [Math.min(wx0, wx1), wy0 - 0.1, Math.min(wz0, wz1)],
            [Math.max(wx0, wx1), wy0 + rise, Math.max(wz0, wz1)],
            ['bottom'],
        );
        const [hx0, hy0, hz0] = point(along, 0.05, 0.6);
        const [hx1, , hz1] = point(end, -0.14, 0.6);
        const height = 0.55 + 0.2 * Math.sin(along * 1.7 + 2);
        mesh.box(
            'clippedHedge',
            [Math.min(hx0, hx1), hy0, Math.min(hz0, hz1)],
            [Math.max(hx0, hx1), hy0 + height, Math.max(hz0, hz1)],
            ['bottom'],
        );
    }
};

/** A flower bank's slope, as steps in from the chunk's edge and the turf's height over the ground there. */
const flowerSlope: Vec2[] = [
    [0.9, -0.05],
    [0.68, 0.42],
    [0.36, 0.86],
    [0, 1.02],
];

/** How far a flower bank swells and sinks along its length, as a share of its height. */
const swell = (along: number, side: Side): number => 0.86 + 0.14 * Math.sin(along * 0.9 + side.charCodeAt(0));

/** A long round bank of turf from `from` to `to` along `side`, its own field's flower thick all over it. */
const drawFlowerBank = (context: ChunkContext, side: Side, [from, to]: Vec2): void => {
    const { mesh } = context;
    const [nx, , nz] = wallFacePoint(side, 0, 0, 1);
    const [ox, , oz] = wallFacePoint(side, 0, 0, 0);
    const point = (along: number, [inset, up]: Vec2): Vec3 => {
        const [x, , z] = wallFacePoint(side, along, 0, inset - wallHalfThickness);
        return [x, context.groundHeight([x, z]) + up * swell(along, side), z];
    };
    for (let along = from; along < to - 0.05; along += 1) {
        const end = Math.min(to, along + 1);
        for (let part = 0; part + 1 < flowerSlope.length; part++) {
            const [low, high] = [flowerSlope[part], flowerSlope[part + 1]];
            const lean = (high[1] - low[1]) / (low[0] - high[0]);
            mesh.quad(
                context.info.zone.materials.floor,
                [point(along, low), point(end, low), point(end, high), point(along, high)],
                [(nx - ox) * lean, 1, (nz - oz) * lean],
            );
        }
    }
    const { worldSeed, coordinates } = context.info;
    const random = new SeededRandom(hash(worldSeed, 'flower bank', coordinates.x, coordinates.z, side, from));
    for (let tuft = 0; tuft < (to - from) * 9; tuft++) {
        const part = random.integer(0, flowerSlope.length - 2);
        const [low, high] = [flowerSlope[part], flowerSlope[part + 1]];
        const share = random.next();
        const on: Vec2 = [low[0] + (high[0] - low[0]) * share, low[1] + (high[1] - low[1]) * share];
        const along = random.range(from + 0.1, to - 0.1);
        const [x, y, z] = point(along, on);
        const raised = y - context.groundHeight([x, z]);
        const spread = { cards: 2, raised };
        addGrassTuft(context, random, [x, z], random.range(0.3, 0.55), flowerAt(context, [x, z]), spread);
    }
};

/** How the wall under a cemetery's railings is built: its height, and the height of the bars over it. */
const railing = { wall: 0.62, bars: 1.35, bay: 2.6 } as const;

/**
 * A low wall of worn stone from `from` to `to` along `side` under a coping, a pier at each end and every few metres,
 * and iron bars let into it, spear-tipped, through which the next graves show in the mist.
 */
const drawRailings = (context: ChunkContext, side: Side, [from, to]: Vec2): void => {
    const { mesh } = context;
    const lowest = (start: number, end: number): number =>
        Math.min(...[start, (start + end) / 2, end].map((along) => groundUnder(along)));
    const groundUnder = (along: number): number => {
        const [x, , z] = wallFacePoint(side, along, 0, 0);
        return context.groundHeight([x, z]);
    };
    const block = (material: MaterialKey, [start, end]: Vec2, [low, high]: Vec2, depth: number): void => {
        const [ax, , az] = wallFacePoint(side, start, 0, -wallHalfThickness);
        const [bx, , bz] = wallFacePoint(side, end, 0, depth - wallHalfThickness);
        mesh.box(
            material,
            [Math.min(ax, bx), low, Math.min(az, bz)],
            [Math.max(ax, bx), high, Math.max(az, bz)],
            ['bottom'],
        );
    };
    const bays = Math.max(1, Math.round((to - from) / railing.bay));
    const width = (to - from) / bays;
    for (let bay = 0; bay < bays; bay++) {
        const [start, end] = [from + bay * width, from + (bay + 1) * width];
        const base = lowest(start, end);
        // Stepped with the ground, so that every coping lies level.
        const top = Math.max(groundUnder(start), groundUnder(end), groundUnder((start + end) / 2)) + railing.wall;
        block('graveStone', [start, end], [base - 0.3, top], 0.3);
        block('abbeyStone', [start, end], [top, top + 0.09], 0.36);
        for (const post of bay + 1 === bays ? [start, end - 0.44] : [start]) {
            block('graveStone', [post, post + 0.44], [base - 0.3, top + 1.05], 0.38);
            block('abbeyStone', [post - 0.04, post + 0.48], [top + 1.05, top + 1.17], 0.42);
        }
        const [first, last] = [start + 0.5, end - (bay + 1 === bays ? 0.5 : 0.06)];
        const at = (along: number, up: number): Vec3 => wallFacePoint(side, along, up, 0);
        const bars = Math.max(2, Math.round((last - first) / 0.19));
        for (let bar = 0; bar <= bars; bar++) {
            const along = first + ((last - first) * bar) / bars;
            const head = top + railing.bars + (bar % 4 ? 0 : 0.12);
            mesh.tube('metalDark', at(along, top), at(along, head), bar % 4 ? 0.012 : 0.02, 3);
            mesh.taperedTube('metalDark', at(along, head), at(along, head + 0.14), [0.024, 0], 3);
        }
        for (const rail of [0.2, railing.bars - 0.14])
            mesh.tube('metalDark', at(first, top + rail), at(last, top + rail), 0.018, 4);
    }
};

/** A terrace's railing between its posts: how high its kerb and its rails stand, how long a bay is, and how thick a post. */
const terraceRail = { kerb: 0.18, foot: 0.3, frieze: 0.92, top: 1.08, bay: 4, post: 0.26, high: 1.24 } as const;

/**
 * The end of a terrace from `from` to `to` along `side`: a railing of grey iron on a plastered kerb, a zigzag running along
 * under its top rail, between square white posts. Whoever leans on it sees the next terrace down, or the sea.
 */
const drawTerraceRail = (context: ChunkContext, side: Side, [from, to]: Vec2): void => {
    const { bay, post, high } = terraceRail;
    const bays = Math.max(1, Math.round((to - from) / bay));
    const width = (to - from) / bays;
    const at = (along: number, up: number): Vec3 => {
        const [x, , z] = wallFacePoint(side, along, 0, 0.06);
        return [x, context.groundHeight([x, z]) + up, z];
    };
    for (let index = 0; index < bays; index++) {
        const start = from + index * width;
        drawZigzagRail(context, at, [start + post / 2, start + width - post / 2]);
        for (const along of index + 1 === bays ? [start, to] : [start]) {
            const [x, y, z] = at(Math.min(to - post / 2, Math.max(from + post / 2, along)), 0);
            const half = post / 2;
            context.mesh.box('conventWhite', [x - half, y - 0.4, z - half], [x + half, y + high, z + half], ['bottom']);
        }
    }
};

/**
 * A stretch of the convent's railing between two posts, `at` giving a point so far along it and so high over the ground there:
 * a kerb, close upright bars, and between the two top rails a zigzag that comes down on every second bar.
 */
export const drawZigzagRail = (
    { mesh }: ChunkContext,
    at: (along: number, up: number) => Vec3,
    [from, to]: Vec2,
): void => {
    const { kerb, foot, frieze, top } = terraceRail;
    const bars = Math.max(2, Math.round((to - from) / 0.28) * 2);
    const along = (bar: number) => from + ((to - from) * bar) / bars;
    // The kerb, in two so that it keeps to the ground.
    const middle = (from + to) / 2;
    for (const [start, end] of [
        [from, middle],
        [middle, to],
    ])
        mesh.tube('conventPlaster', at(start, kerb - 0.12), at(end, kerb - 0.12), 0.13, 4);
    for (const height of [foot, frieze, top])
        mesh.tube('terraceIron', at(from, height), at(to, height), height === top ? 0.026 : 0.015, 5);
    for (let bar = 0; bar <= bars; bar++)
        mesh.tube('terraceIron', at(along(bar), foot), at(along(bar), frieze), 0.009, 3);
    for (let bar = 0; bar < bars; bar++) {
        const [start, end] = bar % 2 ? [frieze, top] : [top, frieze];
        mesh.tube('terraceIron', at(along(bar), start), at(along(bar + 1), end), 0.01, 3);
    }
};

/** How high a drawn bank of mud stands at a point of the world. */
const bankHeight = (context: Pick<ChunkContext, 'info' | 'size'>, [x, z]: Vec2): number => {
    const { coordinates } = context.info;
    const [worldX, worldZ] = [coordinates.x * context.size + x, coordinates.z * context.size + z];
    return 2.1 + 0.4 * valueNoise(worldX / 3.1, worldZ / 3.1, 6101) + 0.2 * valueNoise(worldX, worldZ, 6102);
};

/** How long the pieces of a drawn bank of mud are, and how far from a way through it is down to the ground. */
const mireBank = { every: 0.8, slumps: 1.6 } as const;

/**
 * The slope of a drawn bank of mud, as how far in from the wall's face it stands and how much of its height it has. It runs
 * out flat over the ground at its foot, and starts under it by as many metres as its share is below 0.
 */
const mireProfile: readonly Vec2[] = [
    [1.75, -0.08],
    [1.4, 0.035],
    [1.12, 0.13],
    [0.88, 0.32],
    [0.66, 0.58],
    [0.38, 0.86],
    [0, 1],
    [-wallHalfThickness, 0.94],
];

/** Where a bank's slope lies, so many metres along its side and by how far up the bank from 0 to 1. */
type Slope = (along: number, share: number) => Vec3;

/**
 * A bank of mud from `from` to `to` along `side`, before land that is no swamp, where the ground cannot rise into one
 * bank from both sides (`design/groundBanks.ts`). It slumps to nothing at a way through.
 */
const drawMireBank = (context: ChunkContext, side: Side, [from, to]: Vec2): Slope => {
    const { mesh, size } = context;
    const [nx, , nz] = wallFaceNormal(side);
    const steps = Math.max(1, Math.round((to - from) / mireBank.every));
    const lieOf = (along: number, [inset, share]: Vec2): Vec3 => {
        const [x, , z] = wallFacePoint(side, along, 0, inset);
        const toWay = Math.min(from > 0.1 ? along - from : size, to < size - 0.1 ? to - along : size);
        const height = bankHeight(context, [x, z]) * smoothstep(0, mireBank.slumps, toWay);
        return [x, context.groundHeight([x, z]) + (share > 0 ? height * share : share), z];
    };
    /** Which way the slope looks at a point of the profile: at its foot as the ground does, so the light runs on from one to the other. */
    const normalAt = (along: number, part: number): Vec3 => {
        const at = mireProfile[part];
        const [low, high]: [Vec2, Vec2] =
            part === 0
                ? [
                      [at[0] + 0.2, 0],
                      [at[0] - 0.2, 0],
                  ]
                : [mireProfile[part - 1], mireProfile[part + 1] ?? at];
        const across = minus(lieOf(along + 0.2, at), lieOf(along - 0.2, at));
        const normal = unit(cross(across, minus(lieOf(along, high), lieOf(along, low))));
        return normal[1] < 0 ? times(normal, -1) : normal;
    };
    /** The section `step` pieces along, and the mud's texture unrolled over it from where the ground's leaves off at its foot. */
    const sectionAt = (step: number): { at: Vec3; normal: Vec3; uv: Vec2 }[] => {
        const along = from + ((to - from) * step) / steps;
        const section = mireProfile.map((at) => lieOf(along, at));
        const [[footX, , footZ]] = section;
        let up = 0;
        return section.map((at, part) => {
            if (part) up += Math.hypot(...minus(at, section[part - 1]));
            const uv = mesh.planarUvOf('swampMud', [footX - nx * up, 0, footZ - nz * up], [0, 1, 0]);
            return { at, normal: normalAt(along, part), uv };
        });
    };
    const sections = Array.from({ length: steps + 1 }, (_, step) => sectionAt(step));
    for (let step = 0; step < steps; step++) {
        const [here, next] = [sections[step], sections[step + 1]];
        for (let part = 0; part + 1 < mireProfile.length; part++) {
            const [a, b, c, d] = [here[part], next[part], next[part + 1], here[part + 1]];
            mesh.smoothQuad(
                'swampMud',
                [a.at, b.at, c.at, d.at],
                [a.normal, b.normal, c.normal, d.normal],
                [a.uv, b.uv, c.uv, d.uv],
            );
        }
        // Down behind its crest, for whoever sees it from the other side.
        const [top, nextTop] = [here[here.length - 1].at, next[next.length - 1].at];
        const down = ([x, , z]: Vec3): Vec3 => [x, context.groundHeight([x, z]) - 0.12, z];
        mesh.quad('swampMud', [top, nextTop, down(nextTop), down(top)], [-nx, 0, -nz]);
    }
    return (along, share) => lieOf(along, [0.5, share]);
};

/** The slope of a bank of mud along `side` that is the ground itself. */
const heapedSlope =
    (context: ChunkContext, side: Side): Slope =>
    (along, share) => {
        const [x, , z] = wallFacePoint(side, along, 0, 0.3 + (1 - share) * 1.6);
        return [x, context.groundHeight([x, z]), z];
    };

/** The roots of what stood on a bank of mud from `from` to `to` along `side`, hanging out of its `slope`. */
const hangRoots = (context: ChunkContext, side: Side, [from, to]: Vec2, slope: Slope): void => {
    const { random } = context;
    const [nx, , nz] = wallFaceNormal(side);
    for (let root = Math.round((to - from) / 1.6); root > 0; root--) {
        const [sx, sy, sz] = slope(random.range(from + 0.16, to - 0.16), random.range(0.6, 0.95));
        const out = random.range(0.3, 0.75);
        const slide = random.range(-0.9, 0.9);
        const [ex, ez] = [sx + nx * out + Math.abs(nz) * slide, sz + nz * out + Math.abs(nx) * slide];
        addLimb(
            context,
            'mireBark',
            [
                [sx - nx * 0.25, sy - 0.25, sz - nz * 0.25],
                [(sx + ex) / 2, sy + random.range(-0.05, 0.25), (sz + ez) / 2],
                [ex, Math.max(sy - random.range(0.3, 1), context.groundHeight([ex, ez]) - 0.1), ez],
            ],
            { radii: [random.range(0.04, 0.09), 0.012], sides: 4, rings: 5, gnarl: 0.15 },
        );
    }
};

/** The bank of mud from `from` to `to` along `side`: the ground itself between two swamps, and one set down elsewhere. */
const buildMireBank = (context: ChunkContext, side: Side, stretch: Vec2): void => {
    const isHeaped = !!bankBetween(context.info.record, context.info.edges[side].neighbor);
    hangRoots(context, side, stretch, isHeaped ? heapedSlope(context, side) : drawMireBank(context, side, stretch));
};

/**
 * What stands on `side` in place of its wall (`ZoneForm.border`), round its opening, stopping a body as the
 * wall would, but for a bank of mud between two swamps that is not sheer: that is walked over as any ground is.
 */
export const buildLandBorder = (context: ChunkContext, side: Side): void => {
    const border = borderOf(context, side);
    if (!border) return;

    const { neighbor, isSheer } = context.info.edges[side];
    const isWalkedOver = bankBetween(context.info.record, neighbor) === 'mire' && !isSheer;
    for (const [from, to] of stretches(context, side)) {
        const depth = reach[border];
        const [ax, , az] = wallFacePoint(side, from, 0, -wallHalfThickness);
        const [bx, , bz] = wallFacePoint(side, to, 0, depth - wallHalfThickness);
        const rect = { x0: Math.min(ax, bx), z0: Math.min(az, bz), x1: Math.max(ax, bx), z1: Math.max(az, bz) };
        if (!isWalkedOver) context.addWallCollider(rect, true);
        // The rock of a canyon and the slag of the works are part of the ground itself, as mud is between two swamps.
        if (border === 'cliff' || border === 'slagbank') continue;

        context.mesh.withoutHolding(() => {
            if (border === 'hedgebank') drawHedgeBank(context, side, [from, to]);
            else if (border === 'flowerbank') drawFlowerBank(context, side, [from, to]);
            else if (border === 'railings') drawRailings(context, side, [from, to]);
            else if (border === 'terraceRail') drawTerraceRail(context, side, [from, to]);
            else if (border === 'mire') buildMireBank(context, side, [from, to]);
            else {
                const isLengthwise = side === 'n' || side === 's';
                addCornBack(context, [ax, az], isLengthwise ? [bx, az] : [ax, bz]);
                // A field draws the stand along its edges with the rest of its corn.
                if (context.builtOver.has(side)) return;

                const [inX, , inZ] = wallFacePoint(side, from, 0, depth - wallHalfThickness);
                const face: [Vec2, Vec2] = [[inX, inZ], isLengthwise ? [bx, inZ] : [inX, bz]];
                // Walked with the stand on the right hand, so that its plants face the room.
                if (side === 'n' || side === 'e') face.reverse();
                addCornFace(context, cornStream(context, `border ${side} ${from}`), cornLine(face));
            }
        });
    }
};

/**
 * How the top of a bank or a hedge runs seen from afar: a piece of it every so many metres, how far its top rises and
 * sinks as a share of its height, over how many metres, and how far it runs down to its ends.
 */
const farBank = { every: 2.7, uneven: 0.55, long: 5.5, ends: 2.5 } as const;

/** A bank or a hedge of `material` as high as `high` or so, seen from afar along a stretch of the edge on `side`. */
const drawFarBank = (
    owner: EdgeOwner,
    mesh: MeshBatcher,
    side: Side,
    [from, to]: Vec2,
    material: MaterialKey,
    high: number,
): void => {
    const { info, size } = owner;
    const { every, uneven, long, ends } = farBank;
    const seed = hash(info.worldSeed, 'far bank');
    // Only an end within the edge runs down: at the edge's own the bank goes on past the chunk.
    const isEnd = (at: number) => at > 0.1 && at < size - 0.1;
    const edgeAt = (along: number): readonly [foot: Vec3, top: Vec3] => {
        const [x, , z] = wallFacePoint(side, along, 0, 0.4);
        const ground = owner.groundHeight([x, z]);
        const [wx, wz] = [info.coordinates.x * size + x, info.coordinates.z * size + z];
        const away = Math.min(
            isEnd(from) ? along - from : Number.POSITIVE_INFINITY,
            isEnd(to) ? to - along : Number.POSITIVE_INFINITY,
        );
        const swell = 1 + uneven * valueNoise(wx / long, wz / long, seed);
        return [
            [x, ground - 0.3, z],
            [x, ground + high * swell * smoothstep(-0.5, ends, away), z],
        ];
    };
    const [nx, , nz] = wallFaceNormal(side);
    const pieces = Math.max(2, Math.round((to - from) / every));
    const edges = Array.from({ length: pieces + 1 }, (_, at) => edgeAt(from + ((to - from) * at) / pieces));
    for (let piece = 0; piece < pieces; piece++) {
        const [[startFoot, startTop], [endFoot, endTop]] = [edges[piece], edges[piece + 1]];
        mesh.quad(material, [startFoot, endFoot, endTop, startTop], [nx, 0, nz]);
    }
};

/** A border seen from afar: low along the closed stretches, in the colour of what grows there. */
export const drawBorderOutline = (owner: EdgeOwner, mesh: MeshBatcher, side: Side): void => {
    const border = borderOf(owner, side);
    if (border === 'cliff' || bankBetween(owner.info.record, owner.info.edges[side].neighbor)) return;

    const corn = border === 'corn';
    // The rest of a corn field, seen over its edge: a level top of tassels.
    if (corn && side === 'n') mesh.level('cornFar', { x0: 0, z0: 0, x1: owner.size, z1: owner.size }, 2.2);
    for (const [from, to] of stretches(owner, side)) {
        const corner = (along: number, up: number) => wallFacePoint(side, along, up, 0.4);
        const [nx, , nz] = wallFacePoint(side, 0, 0, 1);
        const [ox, , oz] = wallFacePoint(side, 0, 0, 0);
        const ground = (along: number) => {
            const [x, , z] = corner(along, 0);
            return owner.groundHeight([x, z]);
        };
        const band = (material: MaterialKey, low: number, high: number) =>
            mesh.quad(
                material,
                [
                    corner(from, ground(from) + low),
                    corner(to, ground(to) + low),
                    corner(to, ground(to) + high),
                    corner(from, ground(from) + high),
                ],
                [nx - ox, 0, nz - oz],
                corn
                    ? [
                          [from / cornStandSize[0], low / cornStandSize[1]],
                          [to / cornStandSize[0], low / cornStandSize[1]],
                          [to / cornStandSize[0], high / cornStandSize[1]],
                          [from / cornStandSize[0], high / cornStandSize[1]],
                      ]
                    : undefined,
            );
        const bank = (material: MaterialKey, high: number) =>
            drawFarBank(owner, mesh, side, [from, to], material, high);
        if (corn) {
            band('cornThicket', 0, cornStandSolid);
            band('cornStand', cornStandSolid, cornStandSize[1] - 0.01);
        } else if (border === 'flowerbank') bank('heavenLawn', 1);
        else if (border === 'railings') band('graveStone', -0.3, railing.wall);
        else if (border === 'terraceRail') band('conventWhite', -0.3, 0.2);
        else if (border === 'mire') bank('swampMud', 1.5);
        else bank('clippedHedge', 1.2);
    }
};
