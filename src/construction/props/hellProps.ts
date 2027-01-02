import type { MaterialKey } from '../../materials/materialCatalog';
import { distanceBetween, lerp2, polarOffset, unit2 } from '../../shared/geometry';
import { clamp } from '../../shared/math';
import { rectEncloses } from '../../shared/rect';
import { onCircle, toPlan } from '../../shared/vectors';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { fireLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import type { RockSpot } from '../elements/caveHollow';
import { addGlow } from '../elements/lighting';
import { addPaintedDoor } from '../elements/paintedDoors';
import type { Quad } from '../quads';
import { drawBlock } from './cubistFigures';
import { addFigure, drawMoltenFigure, drawSunkFigure, type FigurePose } from './figures';

/**
 * What hell is furnished with: fires that no one tends, little fires set in rows along the way, chains and
 * hooks, cages with something left in them, racks of spikes, bones, thorns of basalt, cracks and threads of
 * lava in the floor, the damned cut in black stone or swallowed half into the rock, and a great iron door.
 */

/**
 * A fire at `base`, about `height` tall: three flames set round one another, with a flickering light a little
 * above them if `candela` gives one.
 */
const addFlame = (context: ChunkContext, base: Vec3, height: number, candela: number): void => {
    const [x, y, z] = base;
    addGlow(context, 'fireFlame', { behavior: fireLight, lightPosition: [x, y + height * 0.6, z], candela }, (slot) => {
        const { mesh, random } = context;
        for (let tongue = 0; tongue < 3; tongue++) {
            const beside = (tongue - 1) * height * 0.13;
            const reach = height * (tongue === 1 ? 1.2 : random.range(0.6, 0.8));
            const behind = (random.range(-0.03, 0.03) / 0.03) * height * 0.1;
            mesh.flame(slot, [x + beside, y, z + behind], reach, 20);
        }
    });
};

/** A bed of coals under a fire, glowing in the gaps between them. */
const addCoals = (context: ChunkContext, [x, z]: Vec2, radius: number, height: number): void =>
    addGlow(context, 'ember', { behavior: fireLight }, (slot) => context.mesh.disc(slot, [x, z], [0, radius], height));

/** Stones set in a ring `radius` out from `[x, z]`, for a fire to burn in. */
const addStoneRing = (context: ChunkContext, [x, z]: Vec2, radius: number): void => {
    const { mesh, random } = context;
    const stones = Math.round(radius * 11);
    for (let stone = 0; stone < stones; stone++) {
        const angle = (stone / stones) * Math.PI * 2 + random.range(-0.1, 0.1);
        mesh.ellipsoid(
            'hellBasalt',
            [x + Math.cos(angle) * radius, 0.1, z + Math.sin(angle) * radius],
            [random.range(0.12, 0.2), random.range(0.1, 0.18), random.range(0.12, 0.2)],
            [0, 1, 0],
            angle,
            6,
        );
    }
};

/**
 * A fire burning in a ring of blackened stones on the floor, its coals glowing; `lit`, it throws its light round it,
 * else only glows.
 */
export const addFirePit = (context: ChunkContext, placement: PropPlacement, radius = 0.7, lit = true): void =>
    context.withFrame(placement, () => {
        addStoneRing(context, [0, 0], radius);
        addCoals(context, [0, 0], radius * 0.85, 0.1);
        addFlame(context, [0, 0.1, 0], radius * 1.5, lit ? 16 + radius * 8 : 0);
        context.addCircleCollider([0, 0], radius + 0.1);
    });

/**
 * A little fire burning on a stone at `[x, z]`, as if set there for whoever comes; `lit`, it throws its light
 * round it, else only glows.
 */
export const addLittleFire = (context: ChunkContext, [x, z]: Vec2, lit: boolean): void => {
    const { mesh, random } = context;
    const stone = random.range(0.07, 0.13);
    const ground = context.groundHeight([x, z]);
    mesh.ellipsoid(
        'hellBasalt',
        [x, ground + stone * 0.4, z],
        [stone * 1.3, stone * 0.7, stone],
        [0, 1, 0],
        random.range(0, 3),
        6,
    );
    addFlame(context, [x, ground + stone * 0.85, z], random.range(0.14, 0.24), lit ? 5 : 0);
};

/** An iron bowl of fire on three legs, its rim crusted with old soot. */
export const addIronBrazier = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        for (let leg = 0; leg < 3; leg++) {
            const angle = (leg / 3) * Math.PI * 2 + 0.4;
            mesh.tube('hellIron', onCircle(angle, 0.32, 0), onCircle(angle, 0.1, 0.78), 0.025, 5);
        }
        mesh.lathe(
            'hellIron',
            [0, 0.72, 0],
            [
                [0.02, 0],
                [0.2, 0.04],
                [0.38, 0.2],
                [0.34, 0.2],
                [0.17, 0.07],
                [0.02, 0.05],
            ],
            10,
        );
        addCoals(context, [0, 0], 0.3, 0.88);
        addFlame(context, [0, 0.88, 0], 0.7, 15);
        context.addCircleCollider([0, 0], 0.36);
    });

/** A cup of fire on a bracket bolted to the rock at `spot`; `lit`, it throws its light round it, else only glows. */
export const addWallFire = (context: ChunkContext, { position, normal }: RockSpot, lit = true): void => {
    const { mesh } = context;
    const [ux, uz] = unit2(toPlan(normal));
    const [x, y, z] = position;
    const cup: Vec3 = [x + ux * 0.32, y, z + uz * 0.32];
    mesh.tube('hellIron', [x - ux * 0.05, y - 0.05, z - uz * 0.05], [cup[0], y - 0.12, cup[2]], 0.02, 5);
    mesh.taperedTube('hellIron', [cup[0], y - 0.16, cup[2]], [cup[0], y + 0.02, cup[2]], [0.03, 0.12], 7);
    addFlame(context, [cup[0], y + 0.02, cup[2]], 0.5, lit ? 11 : 0);
};

/** A hanging chain from `top` down `length`: a thin bar with a link set across it every few hand-widths. */
export const addChain = (context: ChunkContext, [x, top, z]: Vec3, length: number): void => {
    const { mesh, random } = context;
    mesh.tube('hellIron', [x, top, z], [x, top - length, z], 0.009, 4);
    const turn = random.range(0, Math.PI);
    for (let link = 0; link * 0.13 < length - 0.1; link++) {
        const flat = link % 2 === 0;
        mesh.orientedBox(
            'hellIron',
            [x, top - 0.08 - link * 0.13, z],
            flat ? [0.075, 0.13, 0.02] : [0.02, 0.13, 0.075],
            [0, turn, 0],
        );
    }
};

/** A chain hung from `top` with a hook at its end, a body's length above the floor or less. */
export const addHookChain = (context: ChunkContext, [x, top, z]: Vec3, length: number): void => {
    const { mesh, random } = context;
    addChain(context, [x, top, z], length);
    const turn = random.range(0, Math.PI);
    mesh.torus('hellIron', [x, top - length - 0.1, z], 0.09, 0.016, {
        axis: 'z',
        arc: Math.PI * 1.35,
        turn,
    });
};

/** A scatter of bones lying on the floor: a skull, ribs and long bones, none piled high enough to walk round. */
export const addBonePile = (context: ChunkContext, placement: PropPlacement, radius = 0.6): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (let bone = 0; bone < Math.round(radius * 14); bone++) {
            const angle = random.range(0, Math.PI * 2);
            const reach = random.range(0.05, radius);
            const [x, z] = polarOffset(angle, reach);
            const heading = random.range(0, Math.PI * 2);
            const half = random.range(0.1, 0.24);
            mesh.tube(
                'hellBone',
                [x - Math.cos(heading) * half, 0.03, z - Math.sin(heading) * half],
                [x + Math.cos(heading) * half, 0.04, z + Math.sin(heading) * half],
                0.014,
                4,
                true,
            );
        }
        const turn = random.range(0, Math.PI * 2);
        for (const offset of [-0.07, 0, 0.07])
            mesh.torus('hellBone', [offset, 0.05, 0.15], 0.11, 0.009, { axis: 'z', arc: Math.PI, turn });
        mesh.ellipsoid('hellBone', [0, 0.08, 0], [0.085, 0.08, 0.1], [0, 1, 0], turn, 7);
        mesh.ellipsoid('hellBone', [0, 0.06, 0.08], [0.05, 0.04, 0.05], [0, 1, 0], turn, 6);
    });

/** The bars of a cage `radius` round and `height` tall from `base` upwards, drawn as eight bars between rings. */
const addCageBars = (context: ChunkContext, [x, y, z]: Vec3, radius: number, height: number): void => {
    const { mesh } = context;
    const around = (index: number, rim = radius): Vec3 => {
        const angle = (index / 8) * Math.PI * 2;
        return [x + Math.cos(angle) * rim, y, z + Math.sin(angle) * rim];
    };
    for (let bar = 0; bar < 8; bar++) {
        const [bx, by, bz] = around(bar);
        mesh.tube('hellIron', [bx, by, bz], [bx, by + height, bz], 0.014, 4);
    }
    for (const lift of [0, height * 0.5, height]) {
        for (let side = 0; side < 8; side++) {
            const [ax, ay, az] = around(side);
            const [bx, , bz] = around(side + 1);
            mesh.tube('hellIron', [ax, ay + lift, az], [bx, ay + lift, bz], 0.016, 4);
        }
    }
    mesh.taperedTube('hellIron', [x, y + height, z], [x, y + height + 0.22, z], [radius * 0.9, 0.03], 8);
};

/** What a cage holds, at `base`: a crouched figure of bone with a skull, or only a heap of bones. */
const addCageContents = (context: ChunkContext, [x, y, z]: Vec3, radius: number): void => {
    const { mesh, random } = context;
    if (random.chance(0.35)) return;

    mesh.ellipsoid('hellBone', [x, y + 0.12, z], [radius * 0.55, 0.1, radius * 0.45], [0, 1, 0], random.range(0, 3), 7);
    mesh.ellipsoid('hellBone', [x + radius * 0.3, y + 0.2, z], [0.075, 0.08, 0.09], [0, 1, 0], 0, 6);
    if (random.chance(0.6)) mesh.tube('hellBone', [x - 0.1, y + 0.1, z], [x - 0.1, y + 0.6, z + 0.2], 0.018, 4, true);
};

/** A cage hanging on a chain from `top`, its floor `bottom` above the ground, `height` tall. */
export const addHangingCage = (
    context: ChunkContext,
    [x, z]: Vec2,
    { top, bottom, height = 1.4, radius = 0.4 }: { top: number; bottom: number; height?: number; radius?: number },
): void => {
    const { mesh } = context;
    addCageBars(context, [x, bottom, z], radius, height);
    mesh.disc('hellIron', [x, z], [0, radius], bottom);
    addCageContents(context, [x, bottom, z], radius);
    const apex = bottom + height + 0.22;
    addChain(context, [x, top, z], top - apex);
};

/** A damned soul cut in black stone, starved and clawed and screaming, in `pose`; a placement's scale makes a colossus of it. */
export const addDamnedFigure = (context: ChunkContext, placement: PropPlacement, pose: FigurePose): void =>
    addFigure(context, placement, { pose, material: 'hellStatue', style: 'tormented', outfit: {}, build: 'slight' });

/** The poses the damned are frozen in. */
export const damnedPoses = [
    'writhing',
    'screaming',
    'clawingUp',
    'reaching',
    'coveringEyes',
    'huddled',
] as const satisfies readonly FigurePose[];

/** How high the hips of a figure are off its feet. */
const hipHeight = 0.9;

/**
 * A damned soul half swallowed by the rock at `spot`: its legs and hips lost in the stone, its body
 * straining out of it into the room, clawing or screaming, in black stone or, one of many,
 * `molten`. It stands in the rock, so it stops no one.
 */
export const addSunkFigure = (
    context: ChunkContext,
    { position, normal }: RockSpot,
    { molten = false }: { molten?: boolean } = {},
): void => {
    const { random } = context;
    const out = Math.hypot(normal[0], normal[2]) || 1;
    const [ux, uz] = [normal[0] / out, normal[2] / out];
    // It leans further out than the rock overhangs, so the rock cuts it at the hips and its head and arms are clear.
    const lean = clamp(Math.atan2(-normal[1], out) + random.range(0.4, 0.6), 0.25, 1.1);
    const scale = random.range(1.1, 1.35);
    const sink = Math.sin(lean) * hipHeight * scale + 0.12;
    const pose = random.pick(['writhing', 'screaming', 'reaching'] as const);
    context.mesh.withFrame(
        {
            position: [position[0] - ux * sink, position[2] - uz * sink],
            turns: 0,
            pose: { yaw: Math.atan2(ux, uz), pitch: lean, scale },
        },
        () => drawSunkFigure(context.mesh, pose, molten ? 'hellMolten' : 'hellStatue', molten),
        position[1] - Math.cos(lean) * hipHeight * scale,
    );
};

/** The poses the molten rise from lava in: hands out to whoever goes by, or up to where the air is. */
const moltenPoses = ['reaching', 'clawingUp', 'screaming', 'armsOpen', 'coveringEyes', 'writhing'] as const;

/**
 * Somebody melting where they stand in lava at `at`, turned `yaw`, up to the thighs in it or to the chest, their
 * wrists and their face running down into it. The bank it lies behind stops whoever walks there, so this does not.
 */
export const addMoltenFigure = (context: ChunkContext, at: Vec2, yaw: number): void => {
    const { random, mesh } = context;
    const pose = random.pick(moltenPoses);
    mesh.withFrame(
        { position: at, turns: 0, pose: { yaw, pitch: random.range(-0.08, 0.22), scale: random.range(0.95, 1.2) } },
        () => drawMoltenFigure(mesh, pose, 'hellMolten'),
        -random.range(0.12, 0.5),
    );
};

/** Thorns of basalt jutting from the rock at `spot`, raking out and down towards whoever passes under them. */
export const addThorns = (context: ChunkContext, { position, normal }: RockSpot, count = 3): void => {
    const { mesh, random } = context;
    const [ux, uz] = unit2(toPlan(normal));
    const [tx, tz] = [-uz, ux];
    const [x, y, z] = position;
    for (let thorn = 0; thorn < count; thorn++) {
        const along = random.range(-0.6, 0.6);
        const up = random.range(-0.4, 0.4);
        const length = random.range(0.6, 1.7);
        const radius = random.range(0.07, 0.16);
        const base: Vec3 = [x + tx * along - ux * 0.25, y + up, z + tz * along - uz * 0.25];
        const droop = random.range(-0.5, 0.15);
        const spread = random.range(-0.35, 0.35);
        const tip: Vec3 = [
            base[0] + (ux + tx * spread) * length,
            base[1] + droop * length,
            base[2] + (uz + tz * spread) * length,
        ];
        mesh.taperedTube('hellBasalt', base, tip, [radius, 0.008], 6);
    }
};

/** Whether `[x, z]` lies on the floor's crust: in from the edges and clear of every hole cut in it. */
const onCrust = (context: ChunkContext, [x, z]: Vec2): boolean =>
    x > 0.6 &&
    z > 0.6 &&
    x < context.size - 0.6 &&
    z < context.size - 0.6 &&
    !context.floorHoles.some((hole) => rectEncloses(hole, [x, z], 0.3));

/** How far over the floor a thread of lava lies, and how long the pieces it is laid over uneven rock in are, in metres. */
const [threadLift, threadPiece] = [0.02, 0.22];

/** Lays a stretch of lava over the rock from `a` to `b`, each given by its two banks, following every rise and dip. */
const layLava = (context: ChunkContext, [a0, a1]: readonly [Vec2, Vec2], [b0, b1]: readonly [Vec2, Vec2]): void => {
    const pieces = context.isUneven ? Math.max(1, Math.ceil(distanceBetween(a0, b0) / threadPiece)) : 1;
    const at = (from: Vec2, to: Vec2, piece: number): Vec2 => lerp2(from, to, piece / pieces);
    for (let piece = 0; piece < pieces; piece++) {
        const round = [at(a0, b0, piece), at(a1, b1, piece), at(a1, b1, piece + 1), at(a0, b0, piece + 1)];
        context.mesh.quad(
            'lava',
            round.map(([x, z]): Vec3 => [x, context.groundHeight([x, z]) + threadLift, z]) as Quad,
            [0, 1, 0],
        );
    }
};

/**
 * A thread of lava running over the floor along `path`, about `half` either side of it and swelling and
 * narrowing as it goes: the crust split open along it. Flush with the floor, so it is stepped over; it
 * stops short of any hole, and lights the rock round its middle.
 */
export const addLavaRill = (context: ChunkContext, path: readonly Vec2[], half: number): void => {
    const { random } = context;
    const stop = path.findIndex((point) => !onCrust(context, point));
    const kept = stop === -1 ? path : path.slice(0, stop);
    if (kept.length < 3) return;

    const widths = kept.map((_, index) =>
        index === 0 || index === kept.length - 1 ? 0.02 : half * random.range(0.6, 1.4),
    );
    const edge = (index: number, sign: number): Vec2 => {
        const [a, b] = [kept[Math.max(0, index - 1)], kept[Math.min(kept.length - 1, index + 1)]];
        const length = distanceBetween(a, b) || 1;
        const [nx, nz] = [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
        return [kept[index][0] + nx * widths[index] * sign, kept[index][1] + nz * widths[index] * sign];
    };
    for (let index = 0; index + 1 < kept.length; index++)
        layLava(context, [edge(index, -1), edge(index, 1)], [edge(index + 1, -1), edge(index + 1, 1)]);
    const [x, z] = kept[Math.floor(kept.length / 2)];
    context.addLight([x, 0.5, z], { color: 0xff5a14, candela: 12, behavior: fireLight });
};

/**
 * Cracks of lava wandering over the floor from `from`, forking as they go: the crust split open and the
 * fire under it showing. Flush with the floor, so they are walked over; none runs over a hole.
 */
export const addLavaCracks = (context: ChunkContext, from: Vec2, reach: number, forks = 2): void => {
    const { random } = context;
    const onFloor = (point: Vec2) => onCrust(context, point);
    const crack = (start: Vec2, heading: number, length: number, width: number, depth: number): void => {
        let at = start;
        let angle = heading;
        const steps = Math.max(2, Math.round(length / 0.45));
        for (let step = 0; step < steps; step++) {
            angle += random.range(-0.6, 0.6);
            const next: Vec2 = [at[0] + Math.sin(angle) * 0.45, at[1] + Math.cos(angle) * 0.45];
            if (!onFloor(next)) return;

            const [w0, w1] = [width * (1 - step / steps), width * (1 - (step + 1) / steps) + 0.012];
            const [nx, nz] = [Math.cos(angle), -Math.sin(angle)];
            layLava(
                context,
                [
                    [at[0] - nx * w0, at[1] - nz * w0],
                    [at[0] + nx * w0, at[1] + nz * w0],
                ],
                [
                    [next[0] - nx * w1, next[1] - nz * w1],
                    [next[0] + nx * w1, next[1] + nz * w1],
                ],
            );
            if (depth > 0 && random.chance(0.3))
                crack(next, angle + random.pick([-1, 1]) * random.range(0.6, 1.2), length * 0.5, w1 * 1.4, depth - 1);
            at = next;
        }
    };
    if (!onFloor(from)) return;

    for (let fork = 0; fork <= forks; fork++)
        crack(from, random.range(0, Math.PI * 2), reach * random.range(0.6, 1), random.range(0.07, 0.16), 2);
    context.addLight([from[0], 0.5, from[1]], { color: 0xff5a14, candela: 10, behavior: fireLight });
};

/** A few sets of long scratches clawed into the rock at `spot`, four to a set. */
export const addScratches = (context: ChunkContext, { position, normal }: RockSpot): void => {
    const { mesh, random } = context;
    const [ux, uz] = unit2(toPlan(normal));
    const [tx, tz] = [-uz, ux];
    const [x, y, z] = position;
    const length = random.range(0.4, 0.8);
    const slant = random.range(-0.25, 0.25);
    for (let mark = 0; mark < 4; mark++) {
        const along = (mark - 1.5) * 0.07;
        const [sx, sz] = [x + tx * along + ux * 0.03, z + tz * along + uz * 0.03];
        mesh.tube('hellBone', [sx, y, sz], [sx + tx * slant * length, y - length, sz + tz * slant * length], 0.006, 3);
    }
};

/** A crack of glowing rock at `spot`, wandering down the wall, its heat lighting the stone round it. */
export const addLavaSeam = (context: ChunkContext, { position, normal }: RockSpot, length = 1.2): void => {
    const { random } = context;
    const [ux, uz] = unit2(toPlan(normal));
    const [tx, tz] = [-uz, ux];
    const [x, y, z] = position;
    const steps = 5;
    const point = (step: number, wobble: number): Vec3 => [
        x + tx * wobble + ux * 0.05,
        y - (step / steps) * length,
        z + tz * wobble + uz * 0.05,
    ];
    addGlow(
        context,
        'lavaSeam',
        { behavior: fireLight, lightPosition: [x + ux * 0.4, y - length * 0.4, z + uz * 0.4], candela: 8 },
        (slot) => {
            let before = point(0, 0);
            for (let step = 1; step <= steps; step++) {
                const next = point(step, random.range(-0.14, 0.14));
                context.mesh.tube(slot, before, next, 0.028 * (1 - step / (steps * 1.4)), 4);
                before = next;
            }
        },
    );
};

/**
 * A great door of black iron in the rock at `spot`, `[width, height]` across, between posts of stone and
 * under a lintel, bound in bands and studded, with a crack of red light between its leaves.
 */
export const addIronDoor = (context: ChunkContext, { position, normal }: RockSpot, [width, height]: Vec2): void => {
    const { mesh } = context;
    const [ux, uz] = unit2(toPlan(normal));
    const [tx, tz] = [-uz, ux];
    const [x, , z] = position;
    const turn = -Math.atan2(tz, tx);
    const at = (along: number, up: number, away: number): Vec3 => [
        x + tx * along + ux * away,
        up,
        z + tz * along + uz * away,
    ];
    const slab = (
        along: number,
        up: number,
        away: number,
        size: Vec3,
        material: 'hellIron' | 'hellBasaltRed' | 'lavaSeam',
    ) => mesh.orientedBox(material, at(along, up, away), size, [0, turn, 0]);
    for (const side of [-1, 1]) {
        slab(side * (width / 2 + 0.3), height / 2, 0.25, [0.6, height + 0.4, 0.6], 'hellBasaltRed');
        const doorway = {
            from: at(side * (width / 2), 0, 0.12),
            to: at(side * 0.02, 0, 0.12),
            height,
            out: [ux, 0, uz] as Vec3,
        };
        addPaintedDoor(context, doorway, { style: 'oak' }, () => {
            slab(side * (width / 4 + 0.02), height / 2, 0.12, [width / 2 - 0.04, height, 0.14], 'hellIron');
            for (let band = 1; band <= 5; band++)
                slab(side * (width / 4), (band / 6) * height, 0.2, [width / 2 - 0.02, 0.2, 0.06], 'hellIron');
            mesh.torus('hellIron', at(side * 0.55, height * 0.45, 0.24), 0.2, 0.025, { axis: 'z', turn: -turn });
        });
    }
    slab(0, height + 0.3, 0.25, [width + 1.5, 0.7, 0.7], 'hellBasaltRed');
    addGlow(context, 'lavaSeam', { behavior: fireLight, lightPosition: at(0, 1.4, 1.2), candela: 24 }, (slot) =>
        mesh.orientedBox(slot, at(0, height / 2, 0.19), [0.05, height - 0.1, 0.02], [0, turn, 0]),
    );
};

/** A slice across a body: how high it is and how far forward, half how wide, and half how thick. */
type Slice = readonly [y: number, z: number, wide: number, thick: number];

/** Somebody up to the neck, from where the rock has begun to let go of their legs. */
const banked = [
    [-1.9, -0.13, 0.04, 0.08],
    [-1.05, 0.02, 0.14, 0.1],
    [-0.4, 0.06, 0.2, 0.13],
    [0.22, 0.12, 0.25, 0.11],
    [0.38, 0.17, 0.075, 0.07],
] as const satisfies readonly Slice[];

/** A head bowed to look down, and one lifted: the jaw hanging, the cheeks, the brow and the crown. */
const heads = {
    bowed: [
        [0.4, 0.27, 0.05, 0.07],
        [0.52, 0.29, 0.085, 0.1],
        [0.64, 0.3, 0.095, 0.12],
        [0.76, 0.24, 0.05, 0.08],
    ],
    lifted: [
        [0.44, 0.2, 0.05, 0.08],
        [0.55, 0.2, 0.085, 0.1],
        [0.69, 0.18, 0.095, 0.11],
        [0.82, 0.14, 0.05, 0.08],
    ],
} as const satisfies Record<string, readonly Slice[]>;

/** The corners of each slice: an arris down the middle of the front, and narrower at the back. */
const cutAcross = (slices: readonly Slice[], leaning: number): Vec3[][] =>
    slices.map(([y, z, wide, thick]) => {
        const x = Math.max(0, y + 0.4) * leaning;
        return [
            [x - wide, y, z + thick * 0.5],
            [x, y, z + thick * 1.15],
            [x + wide, y, z + thick * 0.5],
            [x + wide * 0.75, y, z - thick],
            [x - wide * 0.75, y, z - thick],
        ];
    });

/** Where the arms of somebody banked in rock go: let hang down it, or up, the hands held to the head. */
const drawBankedArms = ({ mesh, random }: ChunkContext, material: MaterialKey, leaning: number): void => {
    const isHolding = random.chance(0.22);
    for (const side of [-1, 1]) {
        const shoulder: Vec3 = [side * 0.24 + leaning * 0.6, 0.18, 0.12];
        const [elbow, hand]: Vec3[] = isHolding
            ? [
                  [side * random.range(0.34, 0.4), random.range(0.3, 0.42), 0.32],
                  [side * 0.1 + leaning, 0.58, 0.36],
              ]
            : [
                  [side * random.range(0.26, 0.34), random.range(-0.28, -0.1), 0.24],
                  [side * random.range(0.05, 0.28), random.range(-0.75, -0.35), 0.2],
              ];
        mesh.taperedTube(material, shoulder, elbow, [0.065, 0.045], 4);
        mesh.taperedTube(material, elbow, hand, [0.045, 0.025], 4);
    }
};

/**
 * Somebody turned to rock where they stood in a bank, in a few flat planes, out of it from the waist up: facing +z, the bank
 * behind them, their head and shoulders standing over the ground at its top like a wall. They look down with their mouth open,
 * or up where `isLifted`.
 */
export const drawBanked = (context: ChunkContext, material: MaterialKey, isLifted = false): void => {
    const { mesh, random } = context;
    const leaning = random.range(-0.14, 0.14);
    const head = isLifted ? heads.lifted : heads.bowed;
    drawBlock(mesh, material, cutAcross([...banked, ...head], leaning));
    drawBankedArms(context, material, leaning);
    const [[, , , chin], [cheek, cheekZ, , cheekOut], [brow, browZ, , browOut]] = head;
    const x = (cheek + 0.4) * leaning;
    mesh.orientedBox('inkBlack', [x, cheek - 0.045, cheekZ + cheekOut], [0.055, 0.1, chin], [0, 0, 0]);
    for (const side of [-1, 1])
        mesh.orientedBox(
            'inkBlack',
            [x + side * 0.045, brow - 0.03, browZ + browOut * 0.78],
            [0.04, 0.045, 0.06],
            [0, 0, 0],
        );
};
