import type { ChunkContext } from '../../construction/ChunkContext';
import { drawZigzagRail } from '../../construction/elements/landBorders';
import { addTerraceBench, addWhiteColumn } from '../../construction/props/conventProps';
import { addParkBench } from '../../construction/props/outdoorProps';
import { soilAt } from '../../construction/terrain';
import { type MaterialKey, repeatMetersOf } from '../../materials/materialCatalog';
import { clamp, lerp, smoothstep } from '../../shared/math';
import { valueNoise } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { type BrinkGuard, type Clifftop, clifftops } from '../clifftops';
import { alongShore, bankWhole, cliffFoot, coastConfig, guardOut } from '../coastLand';
import type { Archetype } from './archetype';
import { colonnade, plantScrub, plantTerrace, roofColonnade } from './cliffKit';
import { layEarth } from './recipes';
import { shoreOfRoom } from './seaGround';
import { headingOut, middleOfRun, middleRun, type Run, shoreLine } from './shoreLines';

/** The guard at the brink: how high it is, and how wide a wall of it. */
const guard = { height: 1.08, wall: 0.36 } as const;

/** Metres between two posts, along whichever axis the brink mostly runs. */
const apart = 2;

export const upright = (context: ChunkContext, [x, z]: Vec2, up: number): Vec3 => [
    x,
    context.groundHeight([x, z]) + up,
    z,
];

/** How far a point of the line is from the post before it to the next, from 0 to 1. */
const pastPost = (context: ChunkContext, at: Vec2): number => {
    const heading = headingOut(context, at);
    const along = Math.abs(Math.cos(heading)) > Math.abs(Math.sin(heading)) ? at[0] : at[1];
    const past = along / apart - Math.floor(along / apart + 1e-6);
    return Math.max(0, past);
};

export const hasPost = (context: ChunkContext, at: Vec2): boolean => pastPost(context, at) < 1e-4;

/** One metre or so of the guard, from one end of a run of its line to the other. */
export const drawGuard: Record<BrinkGuard, (context: ChunkContext, run: Run) => void> = {
    ropes: (context, { from, to }) => {
        const { mesh } = context;
        for (const at of [from, to])
            if (hasPost(context, at))
                mesh.taperedTube(
                    'deadwood',
                    upright(context, at, -0.2),
                    upright(context, at, guard.height),
                    [0.075, 0.06],
                    7,
                );
        const hung = (at: Vec2, height: number): Vec3 => {
            const past = pastPost(context, at);
            return upright(context, at, height - 0.32 * past * (1 - past));
        };
        for (const height of [guard.height - 0.1, guard.height * 0.5])
            mesh.tube('rope', hung(from, height), hung(to, height), 0.018, 5);
    },
    railing: (context, { from, to }) => {
        const { mesh } = context;
        for (const at of [from, to])
            if (hasPost(context, at))
                mesh.tube('seaRust', upright(context, at, -0.1), upright(context, at, guard.height), 0.04, 6);
        for (const share of [1, 0.75, 0.5, 0.25])
            mesh.tube(
                'seaRust',
                upright(context, from, guard.height * share),
                upright(context, to, guard.height * share),
                share === 1 ? 0.032 : 0.018,
                6,
            );
    },
    parapet: (context, run) => raiseWall(context, run, { material: 'seaConcrete', height: guard.height }),
};

/** A wall along a run of the line, from the ground up to `height`, its ends closed. */
const raiseWall = (
    context: ChunkContext,
    { from, to }: Run,
    { material, height }: { material: MaterialKey; height: number },
): void => {
    const { mesh } = context;
    const half = guard.wall / 2;
    const corner = (at: Vec2, side: number, up: number): Vec3 => {
        const heading = headingOut(context, at);
        return [
            at[0] + Math.sin(heading) * half * side,
            context.groundHeight(at) + up,
            at[1] + Math.cos(heading) * half * side,
        ];
    };
    const heading = headingOut(context, middleOfRun({ from, to }));
    const [outX, outZ] = [Math.sin(heading), Math.cos(heading)];
    for (const side of [-1, 1])
        mesh.quad(
            material,
            [corner(from, side, -0.6), corner(to, side, -0.6), corner(to, side, height), corner(from, side, height)],
            [outX * side, 0, outZ * side],
        );
    mesh.quad(
        material,
        [corner(from, -1, height), corner(to, -1, height), corner(to, 1, height), corner(from, 1, height)],
        [0, 1, 0],
    );
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    for (const [at, way] of [
        [from, -1],
        [to, 1],
    ] as const)
        mesh.quad(
            material,
            [corner(at, -1, -0.6), corner(at, 1, -0.6), corner(at, 1, height), corner(at, -1, height)],
            [((to[0] - from[0]) / length) * way, 0, ((to[1] - from[1]) / length) * way],
        );
};

/** Lets nobody past a run of the line, and nothing be set down on it. */
export const stopAt = (context: ChunkContext, { from, to }: Run, radius: number): void => {
    context.addSegmentCollider(from, to, radius);
    for (const at of [0.25, 0.75])
        context.placement.reserve(rectAround([lerp(from[0], to[0], at), lerp(from[1], to[1], at)], 0.4));
};

/** The guard along the brink, from wall to wall: whole everywhere, since it alone keeps anyone from the drop. */
const raiseGuard = (context: ChunkContext, kind: BrinkGuard, line: readonly Run[]): void => {
    for (const run of line) {
        drawGuard[kind](context, run);
        stopAt(context, run, kind === 'parapet' ? guard.wall / 2 : 0.08);
    }
};

/** How high a wall between the land and the sea stands. */
const wallHeight = 2.9;

/** How whole what hides the sea is at a run of its line, from 0 in a gap to 1. */
const wholeAt = ({ origin, info }: ChunkContext, run: Run): number => {
    const [x, z] = middleOfRun(run);
    return bankWhole([x + origin[0], z + origin[1]], info.ground?.coast?.outward ?? [0, 1]);
};

/** What hides the sea: a wall, or the bank the ground makes by itself, and a guard across each gap in it. */
const raiseScreen = (context: ChunkContext, { guard: kind, wall }: Clifftop, line: readonly Run[]): void => {
    for (const run of line) {
        const isGap = wholeAt(context, run) < 0.5;
        if (isGap) drawGuard[kind](context, run);
        else if (wall) raiseWall(context, run, { material: wall, height: wallHeight });
        stopAt(context, run, wall || kind === 'parapet' ? guard.wall / 2 : 0.08);
    }
};

/**
 * The face of a cliff: the rows of rock it is drawn in from its foot to its brink, and how far its ledges stand out over the
 * ground behind it, by how `broad` they are and how `fine`, and `clear` of it at the least.
 */
const face = { rows: 12, broad: 1.5, fine: 0.55, clear: 0.3 } as const;

/** The rocks a face may be of, the undermost first. */
const rocks: readonly MaterialKey[] = [...new Set(Object.values(clifftops).map(({ rock }) => rock))].sort();

/** How far along a face one shore's rock takes to run into the next's, in metres. */
const contact = [-2.4, -1.2, 0, 1.2, 2.4] as const;

/** How much of a face is each of the `rocks` at a point of it, `share` of the way up: one runs into the next as grounds do. */
const rockShares = (context: ChunkContext, at: Vec2, share: number): Partial<Record<MaterialKey, number>> => {
    const heading = headingOut(context, at);
    const [wx, wz] = [at[0] + context.origin[0], at[1] + context.origin[1]];
    const sway = valueNoise(share * 5, (wx + wz) / 6, 6123) * 2.5;
    const shares: Partial<Record<MaterialKey, number>> = {};
    for (const step of contact) {
        const along = step + sway;
        const soil = soilAt(context.terrain, [at[0] + Math.cos(heading) * along, at[1] - Math.sin(heading) * along]);
        if (soil && rocks.includes(soil)) shares[soil] = (shares[soil] ?? 0) + 1 / contact.length;
    }
    return shares;
};

/** How far out from the waterline the middle of a face runs. */
const faceMiddle = -coastConfig.beach - coastConfig.cliff.face / 2;

/** Where the rock of a cliff lies. */
const rockAt = (context: ChunkContext): RockFace => {
    const { origin, info } = context;
    const { cliff } = coastConfig;
    return (at, share) => {
        const heading = headingOut(context, at);
        const [ox, oz] = [Math.sin(heading), Math.cos(heading)];
        const under = (out: number) => context.groundHeight([at[0] + ox * out, at[1] + oz * out]);
        const [x, z] = [at[0] + origin[0], at[1] + origin[1]];
        const reach = cliff.face / 2 + cliff.wanders;
        const y = lerp(under(reach) - 0.6, under(-reach) + 0.02, share);
        const up = y + info.elevation;
        // Where the ground behind it is as high, as `coastLand` runs it down.
        const down = 0.5 - Math.sin(Math.asin(clamp(1 - 2 * (1 - share), -1, 1)) / 3);
        const ground = cliffFoot([x, z]) - cliff.face * (1 - down) - faceMiddle;
        const ledges =
            face.broad * (0.5 + 0.5 * valueNoise(x / 4.2 + up / 9, z / 4.2 + up / 3.1, 6121)) +
            face.fine * (0.5 + 0.5 * valueNoise(x / 1.3 + up, z / 1.3 - up / 1.7, 6122));
        const out = ground + lerp(-0.5, face.clear + ledges, smoothstep(1, 0.88, share));
        return [at[0] + ox * out, y, at[1] + oz * out];
    };
};

/** A face of rock as a point of it `share` of the way up over a point `at` of its line, and the way it faces there. */
export type RockFace = (at: Vec2, share: number) => Vec3;

/** Which way a face of rock faces at a point of it. */
const facingOf = (context: ChunkContext, point: RockFace, at: Vec2, share: number): Vec3 => {
    const heading = headingOut(context, at);
    const along: Vec2 = [Math.cos(heading) * 0.4, -Math.sin(heading) * 0.4];
    const [a, b] = [-1, 1].map((way) => point([at[0] + along[0] * way, at[1] + along[1] * way], share));
    const [low, high] = [clamp(share - 0.05, 0, 1), clamp(share + 0.05, 0, 1)].map((each) => point(at, each));
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [vx, vy, vz] = [high[0] - low[0], high[1] - low[1], high[2] - low[2]];
    const normal: Vec3 = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const outward = normal[0] * Math.sin(heading) + normal[2] * Math.cos(heading) < 0 ? -1 : 1;
    const length = (Math.hypot(...normal) || 1) * outward;
    return [normal[0] / length, normal[1] / length, normal[2] / length];
};

/**
 * Rock in ledges and hollows over steep ground, along `line` and in so many `rows` from its foot to its top: of the shores'
 * own rocks as they run into one another, or of `own` where none of them lies there.
 */
export const drawRock = (
    context: ChunkContext,
    line: readonly Run[],
    { point, rows, own }: { point: RockFace; rows: number; own: MaterialKey },
): void => {
    const { mesh, origin, info } = context;
    const laidOn = (rock: MaterialKey, [x, y, z]: Vec3, way: number): Vec2 => {
        const [repeatU, repeatV] = repeatMetersOf(rock);
        const [wx, wz, up] = [x + origin[0], z + origin[1], y + info.elevation];
        const bent = valueNoise((wx + wz) / 5, up / 4, 6124) * 1.4;
        return [(wx * Math.cos(way) - wz * Math.sin(way) + bent) / repeatU, (up + bent * 0.8) / repeatV];
    };
    for (const { from, to } of line) {
        // Laid flat along the face, by whichever of eight ways it runs there.
        const way = (Math.round(headingOut(context, middleOfRun({ from, to })) / (Math.PI / 4)) * Math.PI) / 4;
        for (let row = 0; row < rows; row++) {
            const [low, high] = [row / rows, (row + 1) / rows];
            const stands: [Vec2, number][] = [
                [from, low],
                [to, low],
                [to, high],
                [from, high],
            ];
            const [a, b, c, d] = stands.map(([at, share]) => point(at, share));
            const [na, nb, nc, nd] = stands.map(([at, share]) => facingOf(context, point, at, share));
            const shares = stands.map(([at, share]) => rockShares(context, at, share));
            const present = rocks.filter((rock) => shares.some((share) => share[rock]));
            for (const [index, rock] of (present.length ? present : [own]).entries()) {
                const [ua, ub, uc, ud] = [a, b, c, d].map((corner) => laidOn(rock, corner, way));
                if (index === 0) mesh.smoothQuad(rock, [a, b, c, d], [na, nb, nc, nd], [ua, ub, uc, ud]);
                else
                    mesh.laidQuad(
                        rock,
                        [a, b, c, d],
                        [na, nb, nc, nd],
                        shares.map((share) => share[rock] ?? 0),
                        [ua, ub, uc, ud],
                    );
            }
        }
    }
};

/** The rock of a cliff, that every room draws its own stretch of. */
const drawFace = (context: ChunkContext, own: MaterialKey): void =>
    drawRock(context, shoreLine(context, faceMiddle), { point: rockAt(context), rows: face.rows, own });

/** A bench at the brink, its back to the land. */
const seatAtBrink = (context: ChunkContext, run: Run): void => {
    const { random } = context;
    const heading = headingOut(context, middleOfRun(run));
    const [x, z] = middleOfRun(run);
    const position: Vec2 = [x - Math.sin(heading) * 1.7, z - Math.cos(heading) * 1.7];
    const rect = rectAround(position, 1.1);
    if (!context.placement.claim(rect)) return;

    context.flatten(rect);
    addParkBench(
        context,
        { position, turns: 0, elevation: context.groundHeight(position), pose: { yaw: heading } },
        random.range(1.6, 2),
    );
};

/** The top of a cliff, with the beach and the surf far under it, and no way down. */
const seaCliff: Archetype = {
    zone: 'sea',
    label: 'The clifftop',
    weight: 1,
    relief: 0.2,
    offshore: { deep: [-1e6, 2] },
    landsEnd: 'cliff',
    build: (context) => {
        const { rock, guard: kind }: Clifftop = clifftops[shoreOfRoom(context)];
        const line = shoreLine(context, guardOut('cliff'));
        drawFace(context, rock);
        raiseGuard(context, kind, line);
        const middle = middleRun(context, line);
        if (!middle) return;

        const heading = headingOut(context, middleOfRun(middle));
        const [x, z] = middleOfRun(middle);
        context.addSight([x + Math.sin(heading) * 2, z + Math.cos(heading) * 2], 3, 'wondrous');
        if (context.random.chance(0.3)) seatAtBrink(context, middle);
    },
};

/**
 * Behind a bank or a wall as high as a room, with the sound of the surf over it. Here and there is a gap, and in the gap a
 * strip of far water.
 */
const seaBank: Archetype = {
    zone: 'sea',
    label: 'Behind the sea bank',
    weight: 1,
    relief: 0.2,
    offshore: { deep: [-1e6, 2] },
    landsEnd: 'bank',
    build: (context) => {
        const clifftop: Clifftop = clifftops[shoreOfRoom(context)];
        const line = shoreLine(context, guardOut('bank'));
        drawFace(context, clifftop.rock);
        raiseScreen(context, clifftop, line);
        const gap = middleRun(
            context,
            line.filter((run) => wholeAt(context, run) < 0.2),
        );
        if (gap) context.addSight(middleOfRun(gap), 1.6, 'wondrous');
    },
};

/** The colonnade at the brink, in metres: from one of its columns to the next along the shore, and how deep it is. */
const brinkWalk = { pitch: 2.7, deep: 3.3 } as const;

/** How far along the shore a point of the room lies, as the whole coast is measured. */
export const alongOf = ({ origin, info }: ChunkContext, [x, z]: Vec2): number =>
    alongShore([x + origin[0], z + origin[1]], info.ground?.coast?.outward ?? [0, 1]);

/** Where a line along the shore passes each multiple of `pitch`, and where it crosses the room's own border. */
export const postsAlong = (
    context: ChunkContext,
    line: readonly Run[],
    pitch: number,
): { at: Vec2; isPost: boolean }[] => {
    const { size } = context;
    const along = (at: Vec2) => alongOf(context, at);
    const isAtBorder = ([x, z]: Vec2) => Math.min(x, z, size - x, size - z) < 1e-6;
    const found = line.flatMap(({ from, to }) => {
        const [a, b] = [along(from), along(to)];
        const [low, high] = [Math.min(a, b), Math.max(a, b)];
        const posts: { at: Vec2; isPost: boolean }[] = [from, to]
            .filter(isAtBorder)
            .map((at) => ({ at, isPost: false }));
        for (let post = Math.ceil(low / pitch); post * pitch < high; post++) {
            const t = (post * pitch - a) / (b - a || 1);
            posts.push({ at: [lerp(from[0], to[0], t), lerp(from[1], to[1], t)], isPost: true });
        }
        return posts;
    });
    return found.sort((a, b) => along(a.at) - along(b.at));
};

/** The convent's railing over the ground from one end of a run of a line to the other. */
export const railAlong = (context: ChunkContext, { from, to }: Run): void => {
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (long < 0.05) return;

    const at = (along: number): Vec2 => [lerp(from[0], to[0], along / long), lerp(from[1], to[1], along / long)];
    drawZigzagRail(context, (along, up) => upright(context, at(along), up), [0, long]);
};

/**
 * White columns along a brink and a second row behind them, a roof of leaves from one to the other, and benches between the
 * columns that look out, but for where there `isWay` through to what lies under it.
 */
export const raiseColonnade = (
    context: ChunkContext,
    line: readonly Run[],
    isWay: (at: Vec2) => boolean = () => false,
): void => {
    const { random, size } = context;
    const inland = ([x, z]: Vec2, by: number): Vec2 => {
        const heading = headingOut(context, [x, z]);
        return [x - Math.sin(heading) * by, z - Math.cos(heading) * by];
    };
    const isInside = ([x, z]: Vec2) => x > -0.3 && z > -0.3 && x < size + 0.3 && z < size + 0.3;
    const pairs = postsAlong(context, line, brinkWalk.pitch).map(({ at, isPost }) => {
        // The outer row stands just inside the railing, which runs on past it unbroken.
        return { pair: [inland(at, 0.36), inland(at, brinkWalk.deep)] as const, isPost };
    });
    const middles = pairs.map(({ pair: [at] }) => inland(at, brinkWalk.deep / 2));
    layEarth(context, 'conventPaving', middles, brinkWalk.deep / 2 + 0.3);
    for (const at of middles) context.keptClear.push(rectAround(at, 1.4));
    for (const { pair, isPost } of pairs)
        if (isPost)
            for (const at of pair) {
                if (!isInside(at)) continue;

                addWhiteColumn(context, at, colonnade.height);
                context.placement.reserve(rectAround(at, 0.4));
            }
    roofColonnade(
        context,
        pairs.map(({ pair }) => pair),
    );
    for (let bay = 0; bay + 1 < pairs.length; bay += 2) {
        const [a, b] = [pairs[bay].pair[0], pairs[bay + 1].pair[0]];
        if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 2) continue;

        const at = inland([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 1.15);
        if (isWay(at) || !context.placement.claim(rectAround(at, 0.8))) continue;

        const pose = { yaw: headingOut(context, at) };
        addTerraceBench(context, { position: at, turns: 0, decay: 'whole', pose }, random.pick([1.5, 1.7]));
    }
};

/** The colonnade of the convent where it comes out at the very edge, with a railing, and the sea a long way down. */
const cliffColonnade: Archetype = {
    zone: 'sea',
    label: 'The colonnade over the sea',
    weight: 2.4,
    relief: 0.2,
    offshore: { deep: [-1e6, 2] },
    shores: ['resort'],
    landsEnd: 'cliff',
    build: (context) => {
        const { rock }: Clifftop = clifftops[shoreOfRoom(context)];
        const line = shoreLine(context, guardOut('cliff'));
        drawFace(context, rock);
        for (const run of line) {
            railAlong(context, run);
            stopAt(context, run, 0.08);
        }
        raiseColonnade(context, line);
        const seen = middleRun(context, line);
        if (seen) {
            const heading = headingOut(context, middleOfRun(seen));
            const [x, z] = middleOfRun(seen);
            context.addSight([x + Math.sin(heading) * 2, z + Math.cos(heading) * 2], 3, 'wondrous');
        }
        plantTerrace(context, 3, { cypress: 1, agave: 2, lemon: 2 });
        plantScrub(context, 14);
    },
};

export const seaCliffArchetypes = { seaBank, seaCliff };
export const cliffColonnadeArchetypes = { cliffColonnade };
