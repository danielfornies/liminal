import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFaceNormal } from '../../construction/edgeFrame';
import { addCarving, mirrored, splinter } from '../../construction/elements/carving';
import { polar } from '../../construction/elements/organic';
import { type Keepout, rectKeepout } from '../../construction/elements/rock';
import { rectAround, rectsOverlap } from '../../shared/rect';
import type { QuarterTurns, Rect, Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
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

/** One rib: a blade broad along the spine and thin across it, bent in hard angles, and sharpened to a point in the sand. */
const rib = (context: ChunkContext, index: number, x: number, girth: number, side: 1 | -1, broken: boolean): void => {
    const joints = broken ? [0, 2, 4] : [0, 2, 4, 6, ribSegments];
    const stones = () =>
        joints.slice(1).map((step, joint): Vec3[] => {
            const ends = [joints[joint], step].map((at) => ({
                at: ribAt(x, girth, side, at),
                broad: (0.3 - 0.026 * at) * (0.6 + girth * 0.5),
                last: at === joints[joints.length - 1],
            }));
            return ends.flatMap(({ at: [ax, ay, az], broad, last }) =>
                last
                    ? [[ax, ay, az] satisfies Vec3]
                    : [
                          [ax - broad, ay + 0.06, az],
                          [ax + broad * 0.7, ay - 0.04, az],
                          [ax, ay + 0.07, az + side * 0.12],
                          [ax, ay - 0.07, az - side * 0.1],
                      ],
            );
        });
    addCarving(context.mesh, 'bone', `leviathan:rib:${index}:${side}:${broken}`, stones);
    if (broken) return;

    const [footX, , footZ] = ribAt(x, girth, side, ribSegments - 1);
    context.addCircleCollider([footX, footZ], 0.24);
};

/** A joint of its back: a wedge of bone, a spine like a sail's spar raked back from it and a spur to each side. */
const vertebra = (context: ChunkContext, index: number, [x, y]: Vec3, girth: number): void =>
    addCarving(context.mesh, 'bone', `leviathan:vertebra:${index}`, () => [
        [
            [x - 0.42, y + 0.12, -0.16],
            [x - 0.42, y + 0.12, 0.16],
            [x + 0.42, y + 0.2, 0],
            [x - 0.3, y - 0.22, 0],
            [x + 0.36, y - 0.16, -0.14],
            [x + 0.36, y - 0.16, 0.14],
            [x, y + 0.34, 0],
        ],
        [
            [x - 0.24, y + 0.2, 0],
            [x + 0.3, y + 0.2, 0],
            [x, y + 0.2, 0.09],
            [x, y + 0.2, -0.09],
            [x - 0.75, y + 0.45 + 1.5 * girth, 0],
        ],
        ...mirrored([splinter([x, y + 0.05, 0.1], [x - 0.35, y + 0.18, 0.75 * girth], 0.12)], 'z'),
    ]);

/** Its upper bones tipped back from the hinge of its jaw, so its mouth stands open. */
const agape = (stones: readonly (readonly Vec3[])[]): Vec3[][] =>
    stones.map((stone) => stone.map(([x, y, z]): Vec3 => [x, y + Math.max(0, x + 0.4) * 0.27, z]));

/** Half of the skull in its own frame, its nose toward +x: every bone a wedge, the brow a blade over the eye. */
const halfOfSkull = (): Vec3[][] => [
    [
        [-0.25, 1.1, 0.72],
        [0.15, 0.55, 1.05],
        [1.75, 0.6, 0.5],
        [1.6, 0.92, 0.5],
        [-0.55, 0.5, 1.15],
    ],
    [
        [-0.2, 1.85, 0.35],
        [0.1, 1.55, 1.12],
        [1.75, 1.12, 0.5],
        [1.5, 1.45, 0.25],
        [-0.95, 1.95, 1.4],
    ],
    splinter([-0.6, 1.2, 0.6], [-1.75, 1.75, 1.25], 0.24),
    splinter([-0.6, 0.8, 0.8], [-1.6, 0.75, 1.5], 0.2),
];

/** Half of its lower jaw, flat on the sand. */
const halfOfJaw = (): Vec3[][] => [
    [
        [-0.45, 0.55, 1.1],
        [-0.35, 0.12, 1.12],
        [0.7, -0.05, 0.92],
        [0.6, 0.3, 0.84],
        [3.5, 0, 0.12],
        [3.75, 0.2, 0.05],
    ],
];

/** Down its middle: the wedge of its brain-pan, the long blade of its snout and the spikes of its crest. */
const middleOfSkull = (): Vec3[][] => [
    [
        [-0.95, 0.5, -0.65],
        [-0.95, 0.5, 0.65],
        [-1.05, 1.45, 0],
        [0.1, 2.05, 0],
        [0.7, 1.55, -0.55],
        [0.7, 1.55, 0.55],
        [0.8, 0.75, -0.78],
        [0.8, 0.75, 0.78],
    ],
    [
        [0.6, 1.9, 0],
        [0.7, 0.75, -0.7],
        [0.7, 0.75, 0.7],
        [2.3, 1.32, 0],
        [3.35, 1.12, 0],
        [3.45, 0.62, -0.2],
        [3.45, 0.62, 0.2],
        [4, 0.5, 0],
    ],
    splinter([0, 1.85, 0], [-1.35, 2.95, 0], 0.24),
    splinter([-0.6, 1.5, 0], [-1.9, 2.2, 0], 0.2),
    splinter([3.1, 1.05, 0], [2.75, 1.75, 0], 0.13),
];

/** Its teeth, long and short by turns, raked back in both jaws. */
const teethOfSkull = (): Vec3[][] => {
    const along = Array.from({ length: 10 }, (_, tooth) => ({
        x: 1.15 + tooth * 0.26,
        z: 0.6 - tooth * 0.043,
        long: [0.62, 0.34, 0.52, 0.28, 0.44][tooth % 5],
    }));
    return [
        ...agape(
            mirrored(
                along.map(({ x, z, long }) => splinter([x, 0.8, z], [x - 0.16, 0.74 - long, z * 1.12], 0.095)),
                'z',
            ),
        ),
        ...mirrored(
            along.map(({ x, z, long }) => splinter([x + 0.13, 0.1, z * 0.95], [x, 0.16 + long * 0.85, z * 1.02], 0.08)),
            'z',
        ),
    ];
};

/** The skull with its chin on the sand, black where its eyes were. */
const skull = (context: ChunkContext, x: number): void => {
    const { mesh } = context;
    mesh.withFrame({ position: [x, 0], turns: 0 }, () => {
        addCarving(mesh, 'bone', 'leviathan:skull', () => [
            ...agape([...mirrored(halfOfSkull(), 'z'), ...middleOfSkull()]),
            ...mirrored(halfOfJaw(), 'z'),
        ]);
        addCarving(mesh, 'bone', 'leviathan:teeth', teethOfSkull);
        addCarving(mesh, 'inkBlack', 'leviathan:eyes', () =>
            agape(
                mirrored(
                    [
                        [
                            [0.2, 1.42, 1.0],
                            [0.3, 1.02, 0.98],
                            [1.5, 1.05, 0.6],
                            [0.3, 1.4, 0.5],
                            [1.4, 1.0, 0.4],
                        ],
                    ],
                    'z',
                ),
            ),
        );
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

/** The turns that point the creature's nose at the wall on `side`. */
const noseTo = (side: Side): QuarterTurns => {
    const [x, , z] = wallFaceNormal(side);
    // Its nose points along its own +x, a quarter turn from the front a prop has.
    return ((turnsToward([-x, -z]) + 3) % 4) as QuarterTurns;
};

/** Where the creature lies, turned so: across the middle of the room, by the hub of its ways. */
const lyingAt = ({ size }: ChunkContext, hub: Vec2, turns: QuarterTurns): Vec2 =>
    turns % 2 === 0 ? [size / 2, hub[1]] : [hub[0], size / 2];

/** Whether `rect`, in the creature's frame, keeps off the stairs up to the room's raised doorways and their feet. */
const offStairs = (context: ChunkContext, rect: Rect): boolean => {
    const taken = context.mesh.toChunkRect(rect);
    return context.clearOfStairs(taken) && !context.keptClear.some((kept) => rectsOverlap(kept, taken));
};

/** The ground its skull takes, in its own frame. */
const skullGround: Rect = { x0: beast.half - 3.7, z0: -1.4, x1: beast.half + 1.6, z1: 1.4 };

/**
 * The turns that lay the creature with its nose to a side nobody comes in by, where there is one, or to another
 * where a stair stands in the way of its skull.
 */
const lookingAtAWall = (context: ChunkContext, hub: Vec2): QuarterTurns => {
    const walls = sides.filter((side) => context.info.edges[side].shape.kind === 'wall');
    const wanted = context.random.pick(walls.length > 0 ? walls : sides);
    const lies = (side: Side) => {
        const turns = noseTo(side);
        let isClear = false;
        context.withFrame({ position: lyingAt(context, hub, turns), turns, elevation: 0, decay: 'whole' }, () => {
            isClear = offStairs(context, skullGround);
        });
        return isClear;
    };
    return noseTo([wanted, ...sides].find(lies) ?? wanted);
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
        const { random, mesh, placement } = context;
        context.raiseCeiling(9.6);
        const hub = hubOf(context, 0.8);
        const trails = layTrails(context, hub, 0.9);
        const turns = lookingAtAWall(context, hub);
        const alongX = turns % 2 === 0;
        const middle = lyingAt(context, hub, turns);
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
                vertebra(context, index, spine, girth);
                if (before) mesh.tube('bone', before, spine, 0.1, 4);
                before = spine;
                for (const side of [-1, 1] as const) {
                    // Broken off over the ways through, and at the neck, where the way goes round the skull.
                    const [ribX, , ribZ] = ribAt(x, girth, side, ribSegments - 1);
                    const inTheWay =
                        t > 0.6 ||
                        onATrail(footOf(context, x, girth, side), trails) ||
                        !offStairs(context, rectAround([ribX, ribZ], 0.9));
                    rib(context, index, x, girth, side, random.chance(0.12) || inTheWay);
                }
            }
            if (offStairs(context, skullGround)) skull(context, beast.half - 2.4);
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
