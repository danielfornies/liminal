import type { ScanId } from '../../design/scans';
import { turnedFigures } from '../../design/turnedAway';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { SeededRandom } from '../../shared/random';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addLimb, trunkFoot } from '../elements/nature';
import type { MeshBatcher } from '../MeshBatcher';
import { scanSolid } from '../sculpt/scans';
import { above, ellipsoid, placed, type Solid, smoothUnion, valueNoise } from '../sculpt/sdf';
import { animalExtent, animalSolid } from './animals';
import { figureSolid } from './figures';

/**
 * What stands in the swamps: trees that drowned on their feet, wrung out like cloth, and people and animals of pale
 * stone on their way under, the mud already climbing them.
 */

export type TwistedTree = {
    height: number;
    /** The radius of the trunk above its roots. */
    girth: number;
    /** How many strands the trunk is wrung from, each going off as a bough of its own. */
    strands?: number;
    /** How far its roots reach, and how high they arch out of the mud before they go back in. */
    roots?: { reach: number; arch: number };
    /** Which way it was going when it stopped: how far its top stands from its foot. */
    lean?: Vec2;
};

const turnedOut = (angle: number, out: number, y: number): Vec3 => [Math.cos(angle) * out, y, Math.sin(angle) * out];

const sum = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** Twigs like fingers at the end of a bough, bent at every joint and hooked back down. */
const addClaw = (context: ChunkContext, from: Vec3, heading: number, reach: number, radius: number): void => {
    const { random } = context;
    for (let finger = random.integer(2, 3); finger > 0; finger--) {
        const angle = heading + random.range(-0.9, 0.9);
        const [first, second] = [reach * random.range(0.35, 0.55), reach * random.range(0.7, 1)];
        const knuckle = sum(from, turnedOut(angle, first, reach * random.range(0.05, 0.4)));
        const hook = angle + random.range(-0.6, 0.6);
        const tip = sum(from, turnedOut(hook, second, reach * random.range(-0.5, 0.15)));
        addLimb(context, 'mireBark', [from, knuckle, tip], { radii: [radius, 0.006], sides: 4, rings: 4, gnarl: 0.05 });
    }
};

/** A root that leaves the foot of the trunk, arches clear of the mud and goes back down into it. */
const addArchedRoot = (
    context: ChunkContext,
    angle: number,
    { girth, reach, arch }: { girth: number; reach: number; arch: number },
): void => {
    const { random } = context;
    const bend = random.range(-0.5, 0.5);
    const end = turnedOut(angle + bend, reach, 0);
    const down = context.groundHeight([end[0], end[2]]);
    const rises = arch * random.range(0.6, 1);
    addLimb(
        context,
        'mireBark',
        [
            turnedOut(angle, girth * 0.4, rises * 0.9 + girth * 1.4),
            turnedOut(angle + bend * 0.2, girth + reach * 0.22, rises + girth * 0.5),
            turnedOut(angle + bend * 0.6, reach * 0.62, Math.max(down, 0) + rises * 0.55),
            [end[0], down - 0.35, end[2]],
        ],
        { radii: [girth * 0.42, girth * 0.13], sides: girth > 0.6 ? 9 : 6, rings: girth > 0.6 ? 24 : 14, gnarl: 0.07 },
    );
};

/**
 * A dead tree wrung round on itself: strands wound about one another up a crooked trunk, each leaving it in the end
 * as a bough with claws for twigs, on roots that stand up out of the mud. Its foot is at the origin of its frame.
 */
export const addTwistedTree = (context: ChunkContext, placement: PropPlacement, tree: TwistedTree): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { random } = context;
        const { height, girth, strands = random.integer(3, 4) } = tree;
        const roots = tree.roots ?? { reach: girth * random.range(4, 6), arch: girth * random.range(0.4, 1.6) };
        const lean = tree.lean ?? [random.range(-0.16, 0.16) * height, random.range(-0.16, 0.16) * height];
        const [, foot] = trunkFoot(context, girth * 1.4);
        const spin = random.pick([-1, 1]) * random.range(5, 8.5);
        const [swayX, swayZ] = [random.range(-1, 1), random.range(-1, 1)].map((sway) => sway * height * 0.09);
        /** The middle of the trunk at a height, from 0 at its foot to 1 at its top. */
        const middle = (t: number): Vec3 => [
            lean[0] * t ** 1.4 + swayX * Math.sin(t * 5),
            foot + (height - foot) * t,
            lean[1] * t ** 1.4 + swayZ * Math.sin(t * 5 + 1),
        ];
        const first = random.range(0, Math.PI * 2);
        for (let strand = 0; strand < strands; strand++) {
            const start = first + (strand / strands) * Math.PI * 2;
            const parts = strand === 0 ? random.range(0.66, 0.8) : random.range(0.38, 0.72);
            const points: Vec3[] = [];
            const steps = 10;
            for (let step = 0; step <= steps; step++) {
                const t = (step / steps) * parts;
                points.push(sum(middle(t), turnedOut(start + spin * t, girth * (0.72 - 0.34 * t), 0)));
            }
            const heading = start + spin * parts + random.range(-0.4, 0.4);
            const reach = height * random.range(0.2, 0.36);
            const from = points[points.length - 1];
            const elbow = sum(from, turnedOut(heading, reach * 0.5, reach * random.range(0.15, 0.55)));
            const wrist = sum(
                elbow,
                turnedOut(heading + random.range(-0.9, 0.9), reach * 0.55, reach * random.range(-0.15, 0.6)),
            );
            points.push(elbow, wrist);
            const thick = girth * (strand === 0 ? 0.6 : random.range(0.36, 0.52));
            const thin = Math.max(0.02, girth * 0.12);
            addLimb(context, 'mireBark', points, {
                radii: [thick, thin],
                sides: girth > 0.6 ? 10 : 6,
                rings: girth > 0.6 ? 36 : 24,
                gnarl: 0.3,
                flare: 0.5,
            });
            addClaw(context, wrist, heading, reach * 0.7, thin);
            addClaw(context, elbow, heading + random.pick([-1, 1]) * random.range(0.8, 1.5), reach * 0.55, thin * 0.9);
        }
        for (let root = random.integer(4, 6), turn = first; root > 0; root--, turn += 1.25)
            addArchedRoot(context, turn + random.range(-0.3, 0.3), {
                girth,
                reach: roots.reach * random.range(0.7, 1),
                arch: roots.arch,
            });
        context.addCircleCollider([0, 0], girth + 0.05);
    });

/** How far up a body the mud has climbed from where it stands in it, and how thick it lies. */
const climbs = { least: 0.05, most: 0.3, thick: 0.013 } as const;

/**
 * The mud on `body`, where it goes into the ground at height `at`: a coat that has run down it in tongues, `share` of
 * as high as it climbs on what stands tall.
 */
const mudOn = (body: Solid, at: number, share = 1): Solid => {
    const [min, max] = body.bounds;
    return {
        field: (x, y, z) => {
            const runs = valueNoise(x * 15 + 5, 0, z * 15 + 9) * 0.5 + 0.5;
            const top = at + (climbs.least + (climbs.most - climbs.least) * runs) * share;
            return Math.max(body.field(x, y, z) - climbs.thick, y - top, at - 0.12 - y);
        },
        bounds: [
            [min[0] - 0.05, at - 0.12, min[2] - 0.05],
            [max[0] + 0.05, at + climbs.most + 0.02, max[2] + 0.05],
        ],
    };
};

/** A body of stone sunk `depth` metres in the mud, what stands clear of it and the mud on it, each one sculpture. */
const drawSinking = (
    mesh: MeshBatcher,
    material: MaterialKey,
    {
        name,
        body,
        depth,
        cell,
        share,
    }: { name: string; body: () => Solid; depth: number; cell: number; share?: number },
): void => {
    const key = `sinking:${name}:${depth.toFixed(2)}`;
    mesh.sculpture(material, key, cell, () => above(body(), depth - 0.12));
    mesh.sculpture('swampMud', `${key}:mud`, cell * 1.25, () => mudOn(body(), depth, share));
};

/** How far something has gone under: from the first of the mud on it to the last seen of it. */
export type Gone = 0 | 1 | 2;

/** A sculpture scanned in a museum on its way under, what it stands on out of sight in the mud. */
type Sinking = {
    scan: ScanId;
    /** How many times its listed size. */
    scale: number;
    /** What turns its front to +z, in radians. */
    front: number;
    /** How far back it is thrown, in radians. */
    thrown: number;
    /** How deep it stands in the mud as it goes under, in metres. */
    depths: readonly [number, number, number];
    /** How far behind a head its back breaks the mud, in metres. */
    back?: number;
};

/** The people the mud takes: to the knees, to the waist, to the chest. */
const sinkingPeople = {
    /** All bone and rags, holding one arm up out of it. */
    starved: { scan: 'transi', scale: 1.04, front: 0, thrown: 0.05, depths: [0.6, 0.95, 1.22] },
    /** A woman in a veil and a long cloak, looking down at it. */
    veiled: { ...turnedFigures.zenobia, thrown: 0, depths: [0.6, 1, 1.32] },
    /** Someone holding out a hand to whoever is there. */
    asking: { ...turnedFigures.youth, thrown: 0.06, depths: [0.62, 0.9, 1.16] },
    /** Someone in a hat and a short cloak, still trying to walk. */
    walking: { ...turnedFigures.shepherd, thrown: -0.08, depths: [0.55, 0.85, 1.12] },
} as const satisfies Record<string, Sinking>;

export type SinkingPerson = keyof typeof sinkingPeople;

/** The beasts the mud takes, their heads thrown up. */
const sinkingBeasts = {
    /** A horse up on its hind legs, fighting its way out. */
    rearingHorse: { scan: 'rearingHorse', scale: 1.4, front: 0, thrown: 0.12, depths: [0.5, 0.95, 1.3] },
    /** The same horse later on: its neck and its head. */
    horseHead: { scan: 'maneHorse', scale: 2.3, front: 0, thrown: 0.5, depths: [0.62, 0.8, 1.02], back: 1.15 },
    bullHead: { scan: 'hornedBull', scale: 2.1, front: 0, thrown: 0.42, depths: [0.42, 0.6, 0.8], back: 1.2 },
} as const satisfies Record<string, Sinking>;

export type SinkingBeast = keyof typeof sinkingBeasts;

/** How far the back behind a head goes down with it, in metres. */
const backSinks = [0, 0.1, 0.2] as const;

/** A beast's back, broken out of the mud `behind` its head: the withers, and a rump lower than they are. */
const sunkenBack = (behind: number): Solid =>
    smoothUnion(
        0.3,
        ellipsoid([0, -0.2, -behind + 0.05], [0.27, 0.52, 0.42]),
        ellipsoid([0.01, -0.24, -behind - 0.35], [0.34, 0.48, 0.55]),
        ellipsoid([0.02, -0.3, -behind - 0.85], [0.33, 0.52, 0.4]),
    );

/**
 * Draws one of them `gone` as far under as it says, facing +z of the current frame, with the mud that has climbed it.
 * One among others is carved more coarsely.
 */
const drawSunk = (mesh: MeshBatcher, sinking: Sinking, gone: Gone, crowded: boolean): void => {
    const { scan, scale, front, thrown, depths, back } = sinking;
    const depth = depths[gone];
    mesh.withFrame(
        { position: [0, 0], turns: 0, pose: { scale, yaw: front, pitch: front ? thrown : -thrown } },
        () => mesh.scan('mireStone', scan, crowded),
        -depth,
    );
    mesh.withFrame(
        { position: [0, 0], turns: 0 },
        () =>
            mesh.sculpture('swampMud', `sinking:${scan}:${depth}:mud`, 0.045, () =>
                mudOn(
                    placed(scanSolid(scan), { at: [0, 0, 0], turn: [front ? thrown : -thrown, front, 0], scale }),
                    depth,
                ),
            ),
        -depth,
    );
    if (back === undefined) return;

    const sunk = backSinks[gone];
    mesh.withFrame(
        { position: [0, 0], turns: 0 },
        () =>
            drawSinking(mesh, 'mireStone', {
                name: `back:${back}`,
                body: () => sunkenBack(back),
                depth: sunk,
                cell: 0.05,
                share: 0.5,
            }),
        -sunk,
    );
};

/** Someone of pale stone going down into the mud, facing +z of their frame. */
export const addSinkingPerson = (
    context: ChunkContext,
    placement: PropPlacement,
    { person, gone, crowded = false }: { person: SinkingPerson; gone: Gone; crowded?: boolean },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        drawSunk(context.mesh, sinkingPeople[person], gone, crowded);
        context.addCircleCollider([0, 0], 0.3);
    });

/** A beast of pale stone going down into the mud, facing +z of its frame. */
export const addSinkingBeast = (
    context: ChunkContext,
    placement: PropPlacement,
    { beast, gone, crowded = false }: { beast: SinkingBeast; gone: Gone; crowded?: boolean },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const sinking: Sinking = sinkingBeasts[beast];
        drawSunk(context.mesh, sinking, gone, crowded);
        context.addSegmentCollider([0, sinking.back ? -sinking.back - 0.6 : -0.45], [0, 0.35], 0.42);
    });

/** Where a rope is tied under the jaw of a horse gone as far as `gone`, over the mud in its frame. */
export const halterOf = (gone: Gone): Vec3 => {
    const { scale, thrown, depths } = sinkingBeasts.horseHead;
    const [y, z] = [0.48 * scale, 0.1 * scale];
    return [0, y * Math.cos(thrown) + z * Math.sin(thrown) - depths[gone], z * Math.cos(thrown) - y * Math.sin(thrown)];
};

/** Someone of pale stone in the mud to their shins, leaning all their weight back on a rope. They face +z. */
export const addHauler = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const depth = 0.22;
        context.mesh.withFrame(
            { position: [0, 0], turns: 0 },
            () =>
                drawSinking(context.mesh, 'mireStone', {
                    name: 'hauling',
                    body: () => figureSolid('hauling', 'tormented', 'slight'),
                    depth,
                    cell: 0.02,
                }),
            -depth,
        );
        context.addCircleCollider([0, -0.1], 0.32);
    });

/** Where the hands of {@link addHauler} close on the rope, in their frame. */
export const haulingHands: Vec3 = [0, 0.94, 0.12];

/** A rope from `from` to `to` in the current frame, sagging `sag` metres between them. */
export const addHeavyRope = (context: ChunkContext, from: Vec3, to: Vec3, sag: number): void => {
    const steps = 8;
    const at = (t: number): Vec3 => [
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t),
        from[2] + (to[2] - from[2]) * t,
    ];
    for (let step = 0; step < steps; step++)
        context.mesh.tube('bleachedWood', at(step / steps), at((step + 1) / steps), 0.016, 5);
};

/**
 * A tortoise as old as the swamp, sunk in it to the rim of its shell, which stands out of the mud like a hill with
 * moss on it, and its head laid out along the mud. `scale` times life size; it faces +z.
 */
export const addAncientTortoise = (context: ChunkContext, placement: PropPlacement, scale: number): void => {
    const { half, zRange, height } = animalExtent('tortoise', 'standing');
    const depth = height * 0.3;
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        context.mesh.withFrame(
            { position: [0, 0], turns: 0, pose: { scale } },
            () =>
                drawSinking(context.mesh, 'mossStone', {
                    name: 'tortoise',
                    body: () => animalSolid('tortoise', 'standing'),
                    depth,
                    cell: height / 34,
                }),
            -depth * scale,
        );
        const [back, front] = [zRange[0] * scale, zRange[1] * scale];
        context.addSegmentCollider([0, back * 0.45], [0, front * 0.35], half[0] * 0.82 * scale);
        context.addSegmentCollider([0, front * 0.4], [0, front * 0.94], half[0] * 0.24 * scale);
    });
};

/** Someone for the mud to take, the starved the most often. */
export const sinkingPersonFrom = (random: SeededRandom): SinkingPerson =>
    random.weighted({ starved: 1.6, veiled: 1, asking: 1, walking: 0.8 });
