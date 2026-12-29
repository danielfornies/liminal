import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addRosette } from '../elements/leaves';
import { addLeafClump, addLimb, addLump, type Foliage } from '../elements/nature';
import { polar } from '../elements/organic';
import type { Quad } from '../quads';

/**
 * What stands in a Japanese garden: maples spreading in flat clouds of red, pines pruned to pads, azaleas clipped round,
 * bamboo, lacquered bridges humped over the water, pavilions under tiled roofs that turn up at their corners, and herons.
 */

/**
 * A tree grown in layers: a leaning trunk that forks low, each limb reaching out to flat pads of leaves, one at each of the
 * `shares` of its length. `cover` is how thickly the leaves lie on a pad (see `addLeafClump`).
 */
type LayeredTree = {
    height: number;
    spread: number;
    foliage: Foliage;
    limbs: number;
    pad: Vec3;
    shares: readonly number[];
    cover: number;
};

const addLayeredTree = (context: ChunkContext, [x, z]: Vec2, options: LayeredTree): void => {
    const { random } = context;
    const { height, spread, foliage, limbs, pad, shares, cover } = options;
    const fork: Vec3 = [x + random.range(-0.3, 0.3), height * 0.26, z + random.range(-0.3, 0.3)];
    addLimb(context, 'bark', [[x, context.lowestGround(0.3, [x, z]) - 0.05, z], fork], {
        radii: [0.2, 0.15],
        sides: 8,
        flare: 0.7,
        gnarl: 0.12,
    });
    const heart: Vec3 = [x, height * 0.55, z];
    const start = random.range(0, Math.PI * 2);
    for (let limb = 0; limb < limbs; limb++) {
        const angle = start + (limb / limbs) * Math.PI * 2 + random.range(-0.25, 0.25);
        const tall = height * (0.62 + 0.34 * ((limb * 0.618) % 1));
        // The higher a limb goes the less far out it reaches, so the crown is a dome of shelves.
        const out = spread * (1.25 - (tall / height) * 0.65) * random.range(0.85, 1.05);
        const [ex, ez] = polar([x, z], angle, out);
        const elbow: Vec3 = [
            fork[0] + (ex - fork[0]) * 0.45,
            fork[1] + (tall - fork[1]) * 0.72,
            fork[2] + (ez - fork[2]) * 0.45,
        ];
        addLimb(context, 'bark', [fork, elbow, [ex, tall, ez]], { radii: [0.11, 0.025], sides: 5, gnarl: 0.15 });
        for (const share of shares) {
            const wide = pad[0] * (0.7 + share * 0.3) * random.range(0.85, 1.15);
            const at: Vec3 = [
                fork[0] + (ex - fork[0]) * share + random.range(-0.3, 0.3),
                fork[1] + (tall - fork[1]) * Math.min(1, share * 1.15) + pad[1] * 0.4,
                fork[2] + (ez - fork[2]) * share + random.range(-0.3, 0.3),
            ];
            addLeafClump(context, foliage, at, { radii: [wide, pad[1], wide], cover }, heart);
        }
    }
    context.addCircleCollider([x, z], 0.26, { top: height * 0.5 });
};

export type MapleColour = Extract<Foliage, 'mapleRed' | 'mapleGold'>;

/** A Japanese maple `height` tall, its leaves in flat layers one over the next with the sun between them. */
export const addMaple = (context: ChunkContext, at: Vec2, height: number, colour: MapleColour): void =>
    addLayeredTree(context, at, {
        height,
        spread: height * 0.52,
        foliage: colour,
        limbs: 8,
        pad: [1.25, 0.34, 1.25],
        shares: [0.45, 0.75, 1],
        cover: 0.6,
    });

/** A pine trained for a hundred years: bare bent limbs, each holding up a clipped pad of needles. */
export const addCloudPine = (context: ChunkContext, at: Vec2, height: number): void =>
    addLayeredTree(context, at, {
        height,
        spread: height * 0.55,
        foliage: 'foliageDark',
        limbs: 6,
        pad: [0.85, 0.3, 0.85],
        shares: [0.45, 0.75, 1],
        cover: 1,
    });

/** A cherry in full flower `height` tall, its boughs reaching out low and wide so they hang over whatever is beside it. */
export const addCherry = (context: ChunkContext, at: Vec2, height: number): void =>
    addLayeredTree(context, at, {
        height,
        spread: height * 0.66,
        foliage: 'cherry',
        limbs: 7,
        pad: [1.4, 0.52, 1.4],
        shares: [0.55, 1],
        cover: 0.5,
    });

/** A bush clipped to a dome: an azalea in flower from its crown to the ground, or plain green box. */
export const addClippedBush = (
    context: ChunkContext,
    [x, z]: Vec2,
    radius: number,
    colour: Extract<Foliage, 'azalea' | 'azaleaPale' | 'leaf' | 'foliageOlive'>,
): void => {
    addLeafClump(context, colour, [x, radius * 0.34, z], {
        radii: [radius, radius * 0.62, radius],
        roughness: 0.12,
        cover: 1.5,
    });
    context.addCircleCollider([x, z], radius * 0.7, { top: radius });
};

/** Three or four culms of bamboo out of one root, `height` to the tallest, their leaves hanging from the upper joints. */
export const addBamboo = (context: ChunkContext, placement: PropPlacement, height: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        // Each length weighs in the room what a closed one as fine as the detail does.
        const weight = (4 * mesh.segments(5, 4)) / mesh.detail;
        for (let culm = random.integer(2, 4); culm > 0; culm--) {
            const [x, z] = [random.range(-0.22, 0.22), random.range(-0.22, 0.22)];
            const tall = height * random.range(0.75, 1);
            const lean: Vec2 = [random.range(-0.09, 0.09), random.range(-0.09, 0.09)];
            const thick = random.range(0.03, 0.05);
            const joints = 6;
            const at = (share: number): Vec3 => [
                x + lean[0] * tall * share ** 1.8,
                tall * share,
                z + lean[1] * tall * share ** 1.8,
            ];
            for (let joint = 0; joint < joints; joint++) {
                const [low, high] = [joint / joints, (joint + 1) / joints];
                const narrow = thick * (1 - low * 0.55);
                // Each length a little waisted from the last, so the joints ring it.
                mesh.weighing(weight, () =>
                    mesh.withoutRefinement(() =>
                        mesh.taperedTube('bambooCulm', at(low), at(high), [narrow, narrow * 0.86], 5, true),
                    ),
                );
                if (joint < 2) continue;

                addRosette(context, 'bambooLeaf', at(high), {
                    leaves: 3,
                    length: [0.8, 1.3],
                    width: 0.55,
                    rise: [0.5, 0.1],
                    droop: [0.6, 1.2],
                    segments: 2,
                });
            }
            context.addCircleCollider([x, z], 0.08);
        }
    });

/** What the frames of the gardens' bridges and pavilions are finished in: red lacquer, or plain cedar. */
export type GardenWood = 'bridgeRed' | 'cedar';

/** How wide a hump bridge's deck is, how high its rails stand and how far apart their posts are. */
const span = { width: 1.7, rail: 0.86, posts: 1.15 } as const;

/** A hump bridge as its parts are drawn: half its length, how high its deck stands at `x`, and its wood. */
type Hump = { half: number; deck: (x: number) => number; wood: GardenWood };

/** One stretch of a hump bridge from `a` to `b`: the floor walked on, and its beam, rails and what stops you falling off. */
const humpStretch = (context: ChunkContext, { deck, wood }: Hump, a: number, b: number): void => {
    const { mesh } = context;
    const side = span.width / 2;
    context.addFloorPolygon([
        [a, deck(a), -side],
        [b, deck(b), -side],
        [b, deck(b), side],
        [a, deck(a), side],
    ]);
    for (const edge of [-side, side]) {
        for (const [lift, thick, sides] of [
            [-0.12, 0.1, 4],
            [span.rail, 0.05, 6],
            [span.rail * 0.5, 0.032, 6],
        ])
            mesh.tube(wood, [a, deck(a) + lift, edge], [b, deck(b) + lift, edge], thick, sides);
        context.addSegmentCollider([a, edge], [b, edge], 0.07, {
            bottom: Math.min(deck(a), deck(b)) - 0.2,
            top: Math.max(deck(a), deck(b)) + 1.1,
        });
    }
};

/** A hump bridge's posts, the ones at its feet stouter and capped, and the piles it stands on in the water. */
const humpPosts = ({ mesh }: ChunkContext, { half, deck, wood }: Hump): void => {
    const side = span.width / 2;
    const posts = Math.round((half * 2) / span.posts);
    for (let post = 0; post <= posts; post++) {
        const x = -half + (half * 2 * post) / posts;
        const isEnd = post % posts === 0;
        for (const z of [-side, side]) {
            const tall = deck(x) + span.rail + (isEnd ? 0.22 : 0.06);
            mesh.tube(wood, [x, isEnd ? -0.1 : deck(x) - 0.2, z], [x, tall, z], isEnd ? 0.085 : 0.05, 8);
            if (isEnd) mesh.ellipsoid('bridgeCap', [x, tall + 0.08, z], [0.09, 0.12, 0.09], [0, 1, 0], 0, 8);
        }
    }
    for (const x of [-half * 0.36, half * 0.36])
        for (const z of [-side + 0.1, side - 0.1])
            mesh.tube('pavilionTimber', [x, -0.7, z], [x, deck(x) - 0.1, z], 0.1, 7);
};

/**
 * A bridge humped over water, `length` along x and `rise` at its crown, in red lacquer or cedar with dark caps on its
 * posts. It is walked up one side and down the other. Its middle is the origin of the frame.
 */
export const addHumpBridge = (
    context: ChunkContext,
    placement: PropPlacement,
    { length, rise, wood = 'bridgeRed' }: { length: number; rise: number; wood?: GardenWood },
): void =>
    context.withFrame(placement, () => {
        const half = length / 2;
        const hump: Hump = { half, deck: (x) => rise * (1 - (x / half) ** 2), wood };
        const steps = Math.max(8, Math.round(length / 0.9));
        for (let step = 0; step < steps; step++)
            humpStretch(context, hump, -half + (length * step) / steps, -half + (length * (step + 1)) / steps);
        const boards = Math.round(length / 0.26);
        for (let board = 0; board < boards; board++) {
            const x = -half + ((board + 0.5) * length) / boards;
            context.mesh.orientedBox(
                'plankOld',
                [x, hump.deck(x) - 0.03, 0],
                [0.235, 0.06, span.width - 0.1],
                [0, 0, Math.atan((-2 * rise * x) / half ** 2)],
            );
        }
        humpPosts(context, hump);
        const side = span.width / 2;
        context.placement.reserveWay({ x0: -half - 1, z0: -side, x1: half + 1, z1: side });
    });

/** A roof's shape: half its size at the eaves, the heights of its eaves and ridge, half its ridge, how far its corners turn up. */
export type UpsweptRoof = {
    half: Vec2;
    eaves: number;
    ridge: number;
    ridgeHalf: number;
    sweep: number;
    wood?: GardenWood;
};

/** A point of a roof's slope over side `turn` (in quarter turns from +z), `s` along it from -1 to 1 and `t` up it. */
type RoofPoint = (turn: number, s: number, t: number, drop?: number) => Vec3;

/** How many flat pieces each side of an upswept roof is laid in, along it and up it. */
const pieces = { along: 10, up: 5 } as const;

/** One side of an upswept roof: its tiles, the boards under them, and the edge of the eaves. */
const roofSlope = ({ mesh }: ChunkContext, at: RoofPoint, turn: number, wood: GardenWood): void => {
    const { along, up } = pieces;
    const outward = (
        [
            [0, 1, 0.6],
            [0.6, 1, 0],
            [0, 1, -0.6],
            [-0.6, 1, 0],
        ] as const
    )[turn];
    for (let column = 0; column < along; column++) {
        const [a, b] = [(column / along) * 2 - 1, ((column + 1) / along) * 2 - 1];
        for (let row = 0; row < up; row++) {
            const [low, high] = [row / up, (row + 1) / up];
            const piece = (drop: number): Quad => [
                at(turn, a, low, drop),
                at(turn, b, low, drop),
                at(turn, b, high, drop),
                at(turn, a, high, drop),
            ];
            mesh.quad('pavilionTile', piece(0), [...outward]);
            mesh.quad(row > 1 ? 'pavilionTimber' : wood, piece(0.1), [-outward[0], -1, -outward[2]]);
        }
        mesh.tube('pavilionTimber', at(turn, a, 0, 0.06), at(turn, b, 0, 0.06), 0.06, 4);
    }
};

/** The rolls of round tile down one side of an upswept roof `width` to its middle, a rafter under each, and its curled hip. */
const roofRolls = ({ mesh }: ChunkContext, at: RoofPoint, turn: number, width: number, wood: GardenWood): void => {
    const { up } = pieces;
    const rolls = Math.round((width * 2) / 0.36);
    for (let roll = 0; roll <= rolls; roll++) {
        const s = (roll / rolls) * 2 - 1;
        const isHip = roll === 0 || roll === rolls;
        for (let row = 0; row < up; row++) {
            const [low, high] = [at(turn, s, row / up, -0.03), at(turn, s, (row + 1) / up, -0.03)];
            mesh.tube('pavilionTile', low, high, isHip ? 0.09 : 0.05, 4);
        }
        if (!isHip) mesh.tube(wood, at(turn, s, 0.03, 0.14), at(turn, s, 0.36, 0.14), 0.035, 4);
    }
    // The hip runs on past the corner and curls up.
    const [tip, inner] = [at(turn, 1, 0), at(turn, 1, 0.12)];
    const curl: Vec3 = [tip[0] + (tip[0] - inner[0]) * 0.7, tip[1] + 0.3, tip[2] + (tip[2] - inner[2]) * 0.7];
    mesh.taperedTube('pavilionTile', tip, curl, [0.09, 0.03], 6);
};

/**
 * A hipped roof of round tiles, hollow in its slope and turned up at its corners, its rafters showing under its eaves.
 * Centred on the origin of the frame, its ridge along x.
 */
export const addUpsweptRoof = (context: ChunkContext, roof: UpsweptRoof): void => {
    const { mesh } = context;
    const { half, eaves, ridge, ridgeHalf, sweep, wood = 'bridgeRed' } = roof;
    const at: RoofPoint = (turn, s, t, drop = 0) => {
        const [ex, ez] = [half[0] + (ridgeHalf - half[0]) * t, half[1] * (1 - t)];
        const corner = Math.abs(s) ** 3 * (1 - t) ** 2;
        const flung = 1 + 0.07 * corner;
        const y = eaves + (ridge - eaves) * t ** 1.55 + sweep * corner - drop;
        const [x, z] = turn % 2 ? [ex, s * ez] : [s * ex, ez];
        return turn < 2 ? [x * flung, y, z * flung] : [-x * flung, y, -z * flung];
    };
    for (let turn = 0; turn < 4; turn++) {
        roofSlope(context, at, turn, wood);
        roofRolls(context, at, turn, turn % 2 ? half[1] : half[0], wood);
    }
    const crest = Math.max(ridgeHalf, 0.12);
    mesh.box('pavilionTile', [-crest, ridge - 0.12, -0.12], [crest, ridge + 0.2, 0.12]);
    for (const end of [-1, 1])
        mesh.taperedTube(
            'pavilionTile',
            [end * (crest - 0.05), ridge + 0.15, 0],
            [end * (crest + 0.16), ridge + 0.62, 0],
            [0.12, 0.03],
            6,
        );
};

export type PavilionOptions = {
    /** Half the floor it stands on, along x and z. */
    half: Vec2;
    /** How high its eaves are over its floor. */
    eaves?: number;
    /** What fills it between its posts: nothing but a rail, or panels of green lattice, both leaving the ways through. */
    sides?: 'rail' | 'lattice';
    wood?: GardenWood;
};

/** How high a pavilion's stone step stands, and how far its roof reaches past its posts. */
const pavilion = { step: 0.17, reach: 0.95, bay: 1.5 } as const;

/** What fills one bay of a pavilion between two posts: a rail with a fretted panel under it, and lattice over that. */
const fretBay = (
    context: ChunkContext,
    from: Vec2,
    to: Vec2,
    { floor, top, isFull, wood }: { floor: number; top: number; isFull: boolean; wood: GardenWood },
): void => {
    const { mesh } = context;
    const at = (share: number, y: number): Vec3 => [
        from[0] + (to[0] - from[0]) * share,
        floor + y,
        from[1] + (to[1] - from[1]) * share,
    ];
    const fret: MaterialKey = isFull && wood === 'bridgeRed' ? 'latticeGreen' : wood;
    const reach = isFull ? top - 0.5 : 0.62;
    for (const y of [0.08, 0.62]) mesh.tube(wood, at(0, y), at(1, y), 0.035, 4);
    const bars = 7;
    for (let bar = 1; bar < bars; bar++) mesh.tube(fret, at(bar / bars, 0.08), at(bar / bars, reach), 0.014, 4);
    for (let y = isFull ? 0.9 : 0.35; y < reach; y += 0.3) mesh.tube(fret, at(0, y), at(1, y), 0.014, 4);
    context.addSegmentCollider(from, to, 0.08, { bottom: floor - 0.2, top: floor + (isFull ? top : 0.8) });
};

/** The bays between a pavilion's posts, `half` its floor: open in the middle of its front and its back, along z. */
const pavilionBays = ([hx, hz]: Vec2): { from: Vec2; to: Vec2; isWay: boolean }[] => {
    const [nx, nz] = [hx, hz].map((reach) => Math.max(1, Math.round((reach * 2) / pavilion.bay)));
    const post = (index: number, count: number, reach: number): number => -reach + (reach * 2 * index) / count;
    const bays = (count: number): number[] => Array.from({ length: count }, (_, bay) => bay);
    return [
        ...[-hz, hz].flatMap((z) =>
            bays(nx).map((bay) => ({
                from: [post(bay, nx, hx), z] as Vec2,
                to: [post(bay + 1, nx, hx), z] as Vec2,
                isWay: Math.abs(bay + 0.5 - nx / 2) < (nx % 2 ? 0.5 : 0.6),
            })),
        ),
        ...[-hx, hx].flatMap((x) =>
            bays(nz).map((bay) => ({
                from: [x, post(bay, nz, hz)] as Vec2,
                to: [x, post(bay + 1, nz, hz)] as Vec2,
                isWay: false,
            })),
        ),
    ];
};

/** The bench down one side of a pavilion, facing in. */
const pavilionBench = (context: ChunkContext, [hx, hz]: Vec2, side: number): void => {
    const { mesh } = context;
    const floor = pavilion.step;
    mesh.box(
        'pavilionTimber',
        [side * (hx - 0.5), floor + 0.4, -hz + 0.15],
        [side * (hx - 0.1), floor + 0.46, hz - 0.15],
    );
    for (const z of [-hz + 0.3, hz - 0.3])
        mesh.box('pavilionTimber', [side * (hx - 0.45), floor, z - 0.04], [side * (hx - 0.15), floor + 0.4, z + 0.04]);
    context.withFrame({ position: [side * (hx - 0.3), 0], turns: side > 0 ? 3 : 1 }, () =>
        context.addSeat([0, floor + 0.46, 0], { posture: 'upright' }),
    );
};

/**
 * A pavilion to sit out the evening in: a stone step, posts of lacquer or cedar, fretwork between them and under the eaves, and
 * a tiled roof turned up at the corners. Open in the middle of its front and its back, along z.
 */
export const addGardenPavilion = (
    context: ChunkContext,
    placement: PropPlacement,
    { half, eaves = 2.7, sides = 'rail', wood = 'bridgeRed' }: PavilionOptions,
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const floor = pavilion.step;
        const [hx, hz] = half;
        mesh.box('stonePath', [-hx - 0.35, -0.1, -hz - 0.35], [hx + 0.35, floor, hz + 0.35], ['bottom']);
        context.addFloorRegion({ x0: -hx - 0.35, z0: -hz - 0.35, x1: hx + 0.35, z1: hz + 0.35 }, floor);
        const top = floor + eaves;
        const fretwork: MaterialKey = wood === 'bridgeRed' ? 'latticeGreen' : wood;
        const post = ([x, z]: Vec2): void => {
            mesh.tube(wood, [x, floor, z], [x, top, z], 0.09, 9);
            mesh.cylinder('stonePath', [x, z], 0.15, [floor, floor + 0.07], { segments: 9 });
            context.addCircleCollider([x, z], 0.1);
        };
        for (const { from, to, isWay } of pavilionBays(half)) {
            post(from);
            for (const y of [top - 0.05, top - 0.42])
                mesh.tube(wood, [from[0], y, from[1]], [to[0], y, to[1]], 0.05, 4);
            for (let bar = 1; bar < 8; bar++) {
                const [x, z] = [0, 1].map((axis) => from[axis] + ((to[axis] - from[axis]) * bar) / 8);
                mesh.tube(fretwork, [x, top - 0.42, z], [x, top - 0.05, z], 0.014, 4);
            }
            if (!isWay) fretBay(context, from, to, { floor, top: eaves, isFull: sides === 'lattice', wood });
        }
        // The far corner, which no bay begins at.
        post([hx, hz]);
        addUpsweptRoof(context, {
            half: [hx + pavilion.reach, hz + pavilion.reach],
            eaves: top - 0.02,
            ridge: top + Math.max(hx, hz) * 0.95 + 0.6,
            ridgeHalf: Math.max(0, hx - hz) + hx * 0.28,
            sweep: 0.55,
            wood,
        });
        for (const side of [-1, 1]) pavilionBench(context, half, side);
        context.placement.reserve({ x0: -hx - 0.4, z0: -hz - 0.4, x1: hx + 0.4, z1: hz + 0.4 });
    });

/** A grey heron standing on one leg, as tall as a child, looking along +z of its frame. */
export const addHeron = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const body: Vec3 = [0, 0.74, -0.06];
        mesh.tube('heronLeg', [0.02, -0.4, 0.02], [0.02, 0.4, 0], 0.011, 5);
        mesh.tube('heronLeg', [0.02, 0.4, 0], [0.015, 0.64, -0.03], 0.013, 5);
        mesh.tube('heronLeg', [-0.04, 0.66, 0], [-0.045, 0.52, 0.13], 0.011, 5);
        mesh.ellipsoid('heronGrey', body, [0.12, 0.13, 0.27], [0, 0.94, 0.34], 0, 12);
        mesh.taperedTube('heronGrey', [0, 0.7, -0.2], [0, 0.56, -0.46], [0.09, 0.015], 7);
        const neck: Vec3[] = [
            [0, 0.82, 0.14],
            [0, 0.94, 0.25],
            [0, 1.06, 0.2],
            [0, 1.17, 0.12],
            [0, 1.28, 0.15],
        ];
        for (let joint = 0; joint + 1 < neck.length; joint++)
            mesh.taperedTube(
                'heronWhite',
                neck[joint],
                neck[joint + 1],
                [0.05 - joint * 0.007, 0.043 - joint * 0.007],
                7,
            );
        mesh.ellipsoid('heronWhite', [0, 1.3, 0.19], [0.032, 0.034, 0.075], [0, 1, 0], 0, 8);
        mesh.taperedTube('fairYellow', [0, 1.3, 0.25], [0, 1.275, 0.45], [0.016, 0.003], 5);
        mesh.taperedTube('inkBlack', [0, 1.325, 0.17], [0, 1.27, -0.06], [0.014, 0.002], 4);
        for (const side of [-1, 1]) {
            mesh.sphere('inkBlack', [side * 0.028, 1.31, 0.215], 0.007, 5);
            mesh.ellipsoid('heronWing', [side * 0.1, 0.76, -0.09], [0.035, 0.1, 0.25], [0, 0.94, 0.34], 0, 9);
        }
        context.addCircleCollider([0, 0], 0.2, { top: 1.2 });
    });

/** A round paper lantern hanging by its cord from `at`, lit from inside. */
export const addPaperLantern = (context: ChunkContext, [x, y, z]: Vec3, radius = 0.17): void => {
    const { mesh } = context;
    const middle = y - 0.16 - radius;
    mesh.tube('pavilionTimber', [x, y, z], [x, middle + radius, z], 0.008, 3);
    mesh.ellipsoid('paperLantern', [x, middle, z], [radius, radius * 1.12, radius], [0, 1, 0], 0, 12);
    for (const end of [-1, 1])
        mesh.cylinder('pavilionTimber', [x, z], radius * 0.42, [
            middle + end * radius * 1.06 - 0.018,
            middle + end * radius * 1.06 + 0.018,
        ]);
    context.addLight([x, middle - radius - 0.1, z], { color: 0xff9a4a, candela: 3, behavior: { kind: 'flicker' } });
};

/** A low mound of moss, `radii` across and `height` high, soft underfoot to look at and never walked on. */
export const addMossMound = (context: ChunkContext, [x, z]: Vec2, radius: number, height: number): void =>
    addLump(context, 'moss', [x, 0, z], { radii: [radius, height, radius * 0.85], roughness: 0.16, detail: 2 });

/** A rock set in the garden as it was found, one end sunk, moss come up its foot. */
export const addSetStone = (context: ChunkContext, [x, z]: Vec2, size: Vec3): void => {
    const { random } = context;
    addLump(context, 'cragRock', [x, size[1] * 0.42, z], {
        radii: [size[0], size[1] * 0.72, size[2]],
        facets: 6,
        sag: 0.3,
        detail: Math.max(...size) < 0.6 ? 1 : 2,
        up: [random.range(-0.2, 0.2), 1, random.range(-0.2, 0.2)],
        spin: random.range(0, Math.PI),
    });
    context.addCircleCollider([x, z], Math.min(size[0], size[2]) * 0.95, { top: size[1] });
    context.placement.reserve(rectAround([x, z], Math.max(size[0], size[2])));
};
