import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFaceNormal } from '../../construction/edgeFrame';
import { polar } from '../../construction/elements/organic';
import { type Keepout, rectKeepout } from '../../construction/elements/rock';
import { ellipsoid, roundBox, roundCone, type Solid, smoothUnion, subtract } from '../../construction/sculpt/sdf';
import type { QuarterTurns, Vec2, Vec3 } from '../../types/geometry';
import { sides } from '../../types/world';
import type { Archetype } from './archetype';
import { chamberWithPassages, clearings, hollow, hubOf, lightTheWay, mossOn } from './cave';
import { layTrails, type Trail, turnsToward } from './recipes';

/** The creature's spine in its own frame, along x: where it lies, how far apart its ribs are and how high they arch. */
const beast = { half: 5.2, ribs: 9, span: 2.9, arch: 5.6 };

/** How far the ribs reach at `t` along the spine, from the tail at -1 to the neck at 1. */
const girthAt = (t: number): number => 0.52 + 0.48 * Math.cos((t - 0.15) * 1.35);

const ribSegments = 9;

/** Where a rib is after `step` of its {@link ribSegments} stretches, from the spine down to the sand. */
const ribAt = (x: number, girth: number, side: 1 | -1, step: number): Vec3 => {
    const angle = (step / ribSegments) * 2.15;
    return [
        x - Math.sin(angle) * 0.5,
        -0.35 + (beast.arch * girth * (1 + Math.cos(angle * 1.46))) / 2,
        side * Math.sin(Math.min(angle * 1.05, 2.3)) * beast.span * girth,
    ];
};

/** Where a rib stands on the sand, in chunk coordinates. */
const footOf = (context: ChunkContext, x: number, girth: number, side: 1 | -1): Vec2 => {
    const [footX, , footZ] = context.mesh.toChunk(ribAt(x, girth, side, ribSegments - 1));
    return [footX, footZ];
};

const onATrail = ([x, z]: Vec2, trails: readonly Trail[]): boolean =>
    trails.some((trail) => trail.points.some((point) => Math.hypot(point[0] - x, point[1] - z) < 1));

/** One rib: out from the spine, down in one long curve, and in again at its foot, bedded in the sand. */
const rib = (context: ChunkContext, x: number, girth: number, side: 1 | -1, broken: boolean): void => {
    const thick = (step: number) => (0.2 - 0.012 * step) * (0.6 + girth * 0.5);
    const last = broken ? 4 : ribSegments;
    for (let step = 0; step < last; step++) {
        const [from, to] = [ribAt(x, girth, side, step), ribAt(x, girth, side, step + 1)];
        context.mesh.taperedTube('bone', from, to, [thick(step), thick(step + 1)], 8);
    }
    if (broken) return;

    const [footX, , footZ] = ribAt(x, girth, side, ribSegments - 1);
    context.addCircleCollider([footX, footZ], 0.24);
};

/** The skull in its own frame, its nose toward +x: a low brow, a long flat snout, deep eyes and a hollow at the nose. */
const skullOf = (): Solid => {
    const eye = (side: 1 | -1) => ellipsoid([0.72, 1.3, side * 0.82], [0.46, 0.34, 0.5], [0.3, 1, side * 0.35]);
    const cheek = (side: 1 | -1) => roundCone([-0.2, 0.95, side * 0.82], [1.7, 0.72, side * 0.62], 0.2, 0.13);
    const bone = smoothUnion(
        0.3,
        ellipsoid([-0.1, 1.2, 0], [0.95, 0.62, 0.82]),
        roundBox([1.7, 0.98, 0], [1.25, 0.12, 0.34], 0.16, [0, 0, -0.16]),
        roundCone([2.4, 0.86, 0.2], [3.7, 0.55, 0.1], 0.24, 0.12),
        roundCone([2.4, 0.86, -0.2], [3.7, 0.55, -0.1], 0.24, 0.12),
        roundCone([0.3, 1.62, 0.5], [1.15, 1.52, 0.66], 0.16, 0.1),
        roundCone([0.3, 1.62, -0.5], [1.15, 1.52, -0.66], 0.16, 0.1),
        cheek(1),
        cheek(-1),
    );
    const hollows = smoothUnion(0, eye(1), eye(-1), ellipsoid([2.7, 1.12, 0], [0.5, 0.24, 0.13]));
    return subtract(bone, hollows, 0.08);
};

/** The skull with its chin on the sand, its teeth long and few, each half of its jaw fallen a little open. */
const skull = (context: ChunkContext, x: number): void => {
    const { mesh } = context;
    mesh.withFrame({ position: [x, 0], turns: 0 }, () => {
        mesh.sculpture('bone', 'leviathan:skull', 0.09, skullOf);
        mesh.ellipsoid('inkBlack', [0.35, 1.2, 0], [0.62, 0.3, 0.6], [0, 1, 0], 0, 10);
        for (const side of [-1, 1]) {
            mesh.taperedTube('bone', [-0.15, 0.55, side * 0.95], [1.5, 0.12, side * 0.72], [0.17, 0.14], 8);
            mesh.taperedTube('bone', [1.5, 0.12, side * 0.72], [3.5, 0.08, side * 0.14], [0.14, 0.08], 8);
            for (let tooth = 0; tooth < 9; tooth++) {
                const along = 1.25 + tooth * 0.27;
                const out = side * (0.46 - tooth * 0.035);
                const gum = 0.86 - tooth * 0.045;
                const long = 0.42 - (tooth % 3) * 0.08;
                mesh.taperedTube('bone', [along, gum, out], [along - 0.06, gum - long, out * 1.08], [0.06, 0.01], 5);
            }
        }
    });
    context.addPolygonCollider([
        [x - 1, -0.9],
        [x + 1.2, -1.1],
        [x + 3.7, -0.3],
        [x + 3.7, 0.3],
        [x + 1.2, 1.1],
        [x - 1, 0.9],
    ]);
};

/** The turns that lay the creature with its nose to a side nobody comes in by, where there is one. */
const lookingAtAWall = (context: ChunkContext): QuarterTurns => {
    const walls = sides.filter((side) => context.info.edges[side].shape.kind === 'wall');
    const [x, , z] = wallFaceNormal(context.random.pick(walls.length > 0 ? walls : sides));
    // Its nose points along its own +x, a quarter turn from the front a prop has.
    return ((turnsToward([-x, -z]) + 3) % 4) as QuarterTurns;
};

/**
 * What the cave grew round: the bones of something longer than a train, its ribs standing over the way through like
 * the vault of a church, its skull with its chin on the sand.
 */
const leviathan: Archetype = {
    zone: 'cave',
    label: 'Bones of the leviathan',
    weight: 1.7,
    build: (context) => {
        const { random, mesh, placement, size } = context;
        context.raiseCeiling(9.6);
        const hub = hubOf(context, 0.8);
        const trails = layTrails(context, hub, 0.9);
        const turns = lookingAtAWall(context);
        const alongX = turns % 2 === 0;
        const middle: Vec2 = alongX ? [size / 2, hub[1]] : [hub[0], size / 2];
        const reach: Vec2 = alongX ? [6.6, 3.4] : [3.4, 6.6];
        const room: Keepout = rectKeepout(
            {
                x0: middle[0] - reach[0],
                z0: middle[1] - reach[1],
                x1: middle[0] + reach[0],
                z1: middle[1] + reach[1],
            },
            0.2,
        );
        const cave = hollow(context, [
            ...chamberWithPassages(context, { hub, trails, roof: 8.4, inset: 1.6 }),
            ...clearings([room], 6.4),
        ]);
        context.withFrame({ position: middle, turns, elevation: 0, decay: 'whole' }, () => {
            placement.reserve(mesh.toChunkRect({ x0: -beast.half, z0: -3.1, x1: beast.half, z1: 3.1 }));
            let before: Vec3 | undefined;
            for (let index = 0; index < beast.ribs; index++) {
                const t = (index / (beast.ribs - 1)) * 2 - 1;
                const x = t * (beast.half - 1.2) - 2;
                const girth = girthAt(t);
                const spine: Vec3 = [x, beast.arch * girth - 0.3, 0];
                mesh.ellipsoid('bone', spine, [0.34, 0.3, 0.3], [0, 1, 0], 0, 10);
                mesh.taperedTube('bone', spine, [x - 0.25, spine[1] + 0.75 * girth, 0], [0.13, 0.05], 6);
                if (before) mesh.tube('bone', before, spine, 0.15, 7);
                before = spine;
                for (const side of [-1, 1] as const) {
                    // Broken off over the ways through, and at the neck, where the way goes round the skull.
                    const inTheWay = t > 0.6 || onATrail(footOf(context, x, girth, side), trails);
                    rib(context, x, girth, side, random.chance(0.12) || inTheWay);
                }
            }
            skull(context, beast.half - 2.4);
            context.addLight([-0.5, 1.7, 0], {
                color: 0x9fe8c8,
                candela: 9,
                behavior: { kind: 'pulse', periodSeconds: 12, minimum: 0.55 },
            });
        });
        mossOn(context, cave, random.integer(5, 8), [0.4, 2.6]);
        lightTheWay(context, cave, { trails, hub: polar(hub, random.range(0, 6), 0.5), floods: 1, stones: 9 });
    },
};

export const leviathanArchetypes = { leviathan } satisfies Record<string, Archetype>;
