import { addNatural } from '../../design/overgrowth';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';
import {
    addBoughSprays,
    addLeafClump,
    addLimb,
    addLump,
    addSkirt,
    type Foliage,
    trunkFoot,
    wanderingPath,
} from '../elements/nature';

/**
 * What grows in the woods: a broad old tree, a dark spruce, a pale birch, or a dead trunk still standing; a
 * willow trailing its strands, a huge hollow oak, a broad tree gone to autumn, an aspen with yellow leaves.
 */
export type TreeKind = 'broadleaf' | 'conifer' | 'dead' | 'birch' | 'willow' | 'ancient' | 'autumn' | 'aspen';

/**
 * `bare`: died back or dormant, its limbs bare against the sky, for a tree of any kind. `brashed`: how many metres up its
 * trunk a planted conifer has had its boughs taken off.
 */
export type TreeOptions = { kind: TreeKind; height: number; girth: number; bare?: boolean; brashed?: number };

/** A point `distance` out from the trunk at `angle`, at `y`. */
const around = (angle: number, distance: number, y: number): Vec3 => [
    Math.cos(angle) * distance,
    y,
    Math.sin(angle) * distance,
];

/** Roots flaring out of the ground round a trunk of `girth`, arching over and dipping back into the earth. */
const addRoots = (context: ChunkContext, girth: number, material: MaterialKey): void => {
    const { random } = context;
    const count = random.integer(3, 5);
    const start = random.range(0, Math.PI * 2);
    for (let root = 0; root < count; root++) {
        const angle = start + (root / count) * Math.PI * 2 + random.range(-0.35, 0.35);
        const reach = girth * random.range(2, 3.2);
        const bend = angle + random.range(-0.3, 0.3);
        const [knee, tip] = [around(angle, girth * 1.05, girth * random.range(0.35, 0.55)), around(bend, reach, -0.15)];
        // Over uneven ground each root climbs or drops with it, so its tip always goes into the earth.
        for (const point of [knee, tip]) point[1] += context.groundInFrame([point[0], point[2]]);
        addLimb(context, material, [around(angle, girth * 0.25, girth * 1.1), knee, tip], {
            radii: [girth * 0.5, girth * 0.08],
            sides: 5,
            rings: 4,
            gnarl: 0.15,
        });
    }
};

/** Where a trunk laid along `path` stands at height `y`, so things stuck on it follow its bends. */
const trunkAt = (path: readonly Vec3[], y: number): Vec3 => {
    for (let index = 1; index < path.length; index++) {
        const [a, b] = [path[index - 1], path[index]];
        if (y > b[1] && index < path.length - 1) continue;

        const t = Math.min(1, Math.max(0, (y - a[1]) / (b[1] - a[1] || 1)));
        return [a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t];
    }
    return [0, y, 0];
};

/** Shelves of bracket fungus stepped up `trunk`, of `girth`, from `y`, on the side at `angle`. */
const addBrackets = (context: ChunkContext, trunk: readonly Vec3[], girth: number, y: number, angle: number): void => {
    const { mesh, random } = context;
    for (let shelf = random.integer(2, 4); shelf > 0; shelf--) {
        const size = random.range(0.06, 0.14);
        const height = y + shelf * random.range(0.15, 0.3);
        const [x, , z] = trunkAt(trunk, height);
        const out = around(angle + random.range(-0.2, 0.2), girth * 0.95, height);
        mesh.ellipsoid(
            'toadstool',
            [x + out[0], height, z + out[2]],
            [size, size * 0.3, size * 0.8],
            [0, 1, 0],
            -angle,
            6,
        );
    }
};

/** A rope hung from a limb at `from`, its end tied round a plank or left frayed. */
const addRopeSwing = (context: ChunkContext, from: Vec3): void => {
    const { mesh, random } = context;
    const drop = random.range(1.8, 2.6);
    const sway = random.range(-0.15, 0.15);
    for (const dx of random.chance(0.5) ? [-0.12, 0.12] : [0]) {
        mesh.tube('rubber', [from[0] + dx, from[1], from[2]], [from[0] + dx + sway, from[1] - drop, from[2]], 0.01, 4);
    }
    if (random.chance(0.6))
        mesh.box(
            'teak',
            [from[0] + sway - 0.2, from[1] - drop - 0.03, from[2] - 0.08],
            [from[0] + sway + 0.2, from[1] - drop, from[2] + 0.08],
        );
    context.withDetail(
        'swing',
        () => {
            mesh.tube('rope', [from[0] - 0.05, from[1], from[2]], [from[0] + 0.05, from[1], from[2]], 0.03, 6, true);
            mesh.sphere('rope', [from[0], from[1] - 0.04, from[2]], 0.025, 4);
            mesh.tube(
                'rope',
                [from[0] + sway, from[1] - drop, from[2]],
                [from[0] + sway + 0.05, from[1] - drop - 0.12, from[2]],
                0.014,
                3,
            );
        },
        true,
    );
};

/**
 * Twigs reaching up and away from the trunk out of `from`, `size` long, where a bare tree's leaves would
 * be, each forking once near its end.
 */
const addTwigs = (context: ChunkContext, bark: MaterialKey, from: Vec3, size: number): void => {
    const { random } = context;
    const away = Math.atan2(from[2], from[0]);
    for (let twig = random.integer(2, 4); twig > 0; twig--) {
        const angle = away + random.range(-1, 1);
        const reach = size * random.range(0.6, 1.1);
        const to: Vec3 = [
            from[0] + Math.cos(angle) * reach * 0.7,
            from[1] + reach * random.range(0.5, 1),
            from[2] + Math.sin(angle) * reach * 0.7,
        ];
        const path = wanderingPath(context, from, to, { steps: 3, wander: 0.18 });
        addLimb(context, bark, path, { radii: [0.03, 0.005], sides: 3, rings: 3 });
        const fork = path[path.length - 2];
        const side = angle + random.pick([-1, 1]) * random.range(0.5, 1);
        const spur: Vec3 = [
            fork[0] + Math.cos(side) * reach * 0.35,
            fork[1] + reach * random.range(0.15, 0.4),
            fork[2] + Math.sin(side) * reach * 0.35,
        ];
        addLimb(context, bark, [fork, spur], { radii: [0.012, 0.004], sides: 3, rings: 2 });
    }
};

/** What a crown grows: its bark, and its leaves unless it stands bare. */
type Leafage = { bark: MaterialKey; leaves?: Foliage };

/**
 * A mass of leaves round `tip`: a few clumps bunched together, heaviest at the bottom, never a ball, each a
 * dark core under sprays of leaves. On a bare tree, twigs fan out where each clump would hang.
 */
const addLeafMass = (
    context: ChunkContext,
    { bark, leaves }: Leafage,
    tip: Vec3,
    size: number,
    { flat = 0.62, clumps = context.random.integer(2, 3) } = {},
): void => {
    const { random } = context;
    for (let clump = clumps; clump > 0; clump--) {
        const scale = size * random.range(0.6, 0.95);
        const at: Vec3 = [
            tip[0] + random.range(-0.5, 0.5) * size,
            tip[1] + random.range(-0.15, 0.3) * size,
            tip[2] + random.range(-0.5, 0.5) * size,
        ];
        if (!leaves) {
            addTwigs(context, bark, at, scale);
            continue;
        }
        addLeafClump(
            context,
            leaves,
            at,
            {
                radii: [scale, scale * flat * random.range(0.85, 1.15), scale * random.range(0.8, 1)],
                roughness: 0.32,
                sag: 0.35,
                spin: random.range(0, Math.PI),
            },
            tip,
        );
    }
};

/** A limb leaving `from` for `tip`: out first, sagging under its own weight, then up to the light. */
const limbPath = (context: ChunkContext, from: Vec3, tip: Vec3): Vec3[] => {
    const { random } = context;
    const out = random.range(0.45, 0.6);
    const elbow: Vec3 = [
        from[0] + (tip[0] - from[0]) * out * 1.25,
        from[1] + (tip[1] - from[1]) * out * random.range(0.35, 0.65),
        from[2] + (tip[2] - from[2]) * out * 1.25,
    ];
    return [from, elbow, tip];
};

type Crown = Leafage & { fork: Vec3; height: number; girth: number };

/** One of a broad tree's limbs, out from the fork towards `angle`, maybe with a lesser branch off its elbow. */
const addCrownLimb = (context: ChunkContext, crown: Crown, angle: number): void => {
    const { fork, height, girth, bark } = crown;
    const { random } = context;
    const reach = height * random.range(0.18, 0.3);
    const from: Vec3 = [fork[0], fork[1] - girth * 0.4, fork[2]];
    const tip: Vec3 = [
        fork[0] + Math.cos(angle) * reach,
        height * random.range(0.72, 0.9),
        fork[2] + Math.sin(angle) * reach,
    ];
    const path = limbPath(context, from, tip);
    addLimb(context, bark, path, { radii: [girth * 0.5, girth * 0.14], sides: 5, rings: 8, gnarl: 0.1 });
    addLeafMass(context, crown, tip, height * random.range(0.14, 0.2));
    if (!random.chance(0.5)) return;

    const side = angle + random.pick([-1, 1]) * random.range(0.6, 1.1);
    const twig: Vec3 = [
        path[1][0] + Math.cos(side) * reach * 0.5,
        path[1][1] + reach * random.range(0.2, 0.5),
        path[1][2] + Math.sin(side) * reach * 0.5,
    ];
    addLimb(context, bark, limbPath(context, path[1], twig), { radii: [girth * 0.22, 0.02], sides: 4, rings: 5 });
    addLeafMass(context, crown, twig, height * random.range(0.08, 0.12), { clumps: 1 });
};

/** A second trunk grown up beside the first from the same root. */
const addTwinTrunk = (context: ChunkContext, crown: Crown): void => {
    const { height, girth, bark } = crown;
    const { random } = context;
    const angle = random.range(0, Math.PI * 2);
    const tip = around(angle, girth * 2.2 + 0.4, height * random.range(0.5, 0.75));
    const path = wanderingPath(context, around(angle, girth * 0.5, -0.2), tip, { steps: 2, wander: 0.08 });
    addLimb(context, bark, path, { radii: [girth * 0.6, girth * 0.25], gnarl: 0.1, sides: 6, rings: 5 });
    addLeafMass(context, crown, tip, height * random.range(0.1, 0.14));
};

/** A limb snapped off above the fork and left hanging, bare. */
const addSnappedLimb = (context: ChunkContext, { fork, height, girth, bark }: Crown): void => {
    const angle = context.random.range(0, Math.PI * 2);
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const from: Vec3 = [fork[0], fork[1] + height * 0.1, fork[2]];
    const elbow: Vec3 = [from[0] + c * 0.7, from[1] - 0.15, from[2] + s * 0.7];
    const to: Vec3 = [from[0] + c * 1.2, from[1] - 0.9, from[2] + s * 1.2];
    addLimb(context, 'deadwood', [from, elbow, to], { radii: [girth * 0.22, 0.02], sides: 4, rings: 3 });
    context.withDetail('splinters', () => {
        const { mesh, random } = context;
        for (let splinter = random.integer(2, 3); splinter > 0; splinter--)
            mesh.taperedTube(
                'fairCream',
                [from[0] + random.range(-0.03, 0.03), from[1], from[2] + random.range(-0.03, 0.03)],
                [from[0] + c * 0.1 + random.range(-0.08, 0.08), from[1] + random.range(0.15, 0.35), from[2] + s * 0.1],
                [0.025, 0.004],
                4,
            );
    });
};

/**
 * A broad tree: a leaning trunk that bends as it climbs, forking into a few crooked limbs, each ending in
 * dark bunched leaves, the crowns meeting overhead to shut the sky out.
 */
const drawBroadleaf = (context: ChunkContext, { height, girth, bare }: TreeOptions, autumn = false): void => {
    const { random } = context;
    const fork: Vec3 = [random.range(-0.35, 0.35), height * random.range(0.45, 0.6), random.range(-0.35, 0.35)];
    const bark: MaterialKey = random.chance(0.85) ? 'bark' : 'deadwood';
    const trunk = wanderingPath(context, trunkFoot(context, girth * 1.4), fork, { steps: 3, wander: 0.07 });
    addLimb(context, bark, trunk, {
        radii: [girth, girth * 0.62],
        flare: 0.4,
        gnarl: 0.12,
        sides: 8,
        rings: 7,
    });
    addRoots(context, girth, bark);
    const leaves: Foliage = autumn ? 'autumnLeaf' : random.chance(0.6) ? 'foliageDark' : 'foliageOlive';
    const crown: Crown = { fork, height, girth, bark, ...(bare ? {} : { leaves }) };
    if (random.chance(0.25)) addBrackets(context, trunk, girth, random.range(0.4, 1.4), random.range(0, Math.PI * 2));
    if (random.chance(0.12)) addRopeSwing(context, [fork[0] + 0.4, fork[1] * 0.9, fork[2]]);
    const limbs = random.integer(3, 4);
    const start = random.range(0, Math.PI * 2);
    for (let limb = 0; limb < limbs; limb++)
        addCrownLimb(context, crown, start + (limb / limbs) * Math.PI * 2 + random.range(-0.4, 0.4));
    if (random.chance(0.25)) addTwinTrunk(context, crown);
    if (random.chance(0.3)) addSnappedLimb(context, crown);
    const top: Vec3 = [fork[0], height * random.range(0.86, 0.94), fork[2]];
    addLeafMass(context, crown, top, height * random.range(0.17, 0.22), { flat: 0.55 });
};

/** A dead spruce's tier: grey boughs drooping out from `apex`, `radius` long, bare of needles. */
const addBareWhorl = (context: ChunkContext, apex: Vec3, radius: number, drop: number): void => {
    const { random } = context;
    const start = random.range(0, Math.PI * 2);
    const boughs = random.integer(4, 6);
    for (let bough = 0; bough < boughs; bough++) {
        const angle = start + ((bough + random.range(-0.3, 0.3)) / boughs) * Math.PI * 2;
        const reach = radius * random.range(0.5, 0.95);
        const elbow = around(angle, reach * 0.55, apex[1] - drop * 0.15);
        const end = around(angle + random.range(-0.2, 0.2), reach, apex[1] - drop * random.range(0.4, 0.8));
        addLimb(
            context,
            'deadwood',
            [
                [apex[0], apex[1], apex[2]],
                [apex[0] + elbow[0], elbow[1], apex[2] + elbow[2]],
                [apex[0] + end[0], end[1], apex[2] + end[2]],
            ],
            { radii: [0.035, 0.005], sides: 3, rings: 3 },
        );
    }
};

/** The needles a spruce's tiers are made of, and the sprays that feather their rims. */
const needleSprays = { foliageDark: 'needleDark', foliageOlive: 'needleOlive' } as const satisfies Partial<
    Record<MaterialKey, MaterialKey>
>;

/**
 * A spruce: a dark trunk, nearly straight but never quite, kinked at its foot where it righted itself as a
 * sapling, under tiers of drooping, ragged boughs narrowing to a spike.
 */
const drawConifer = (context: ChunkContext, { height, girth, bare, brashed = 0 }: TreeOptions): void => {
    const { random } = context;
    const wood: MaterialKey = bare ? 'deadwood' : 'bark';
    const kink: Vec3 = [random.range(-0.12, 0.12), height * 0.12, random.range(-0.12, 0.12)];
    const top: Vec3 = [random.range(-0.25, 0.25), height, random.range(-0.25, 0.25)];
    addLimb(
        context,
        wood,
        [
            trunkFoot(context, girth * 1.3),
            kink,
            ...wanderingPath(context, kink, top, { steps: 3, wander: 0.015 }).slice(1),
        ],
        {
            radii: [girth, 0.025],
            flare: 0.3,
            gnarl: 0.06,
            sides: 6,
            rings: 7,
        },
    );
    addRoots(context, girth * 0.8, wood);
    const tiers = brashed ? 4 : random.integer(5, 8);
    const base = Math.max(brashed, height * random.range(0.15, 0.4));
    const step = (height - base) / tiers;
    const spread = height * random.range(0.14, 0.23);
    const shedLow = !brashed && random.chance(0.3);
    const needles = random.chance(0.8) ? 'foliageDark' : 'foliageOlive';
    // Dead lower boughs left as bare grey stubs up the trunk.
    if (shedLow)
        for (let stub = 0; stub < 5; stub++) {
            const angle = random.range(0, Math.PI * 2);
            const y = random.range(0.8, base + step);
            const t = y / height;
            const [x, z] = [top[0] * t + kink[0] * (1 - t), top[2] * t + kink[2] * (1 - t)];
            const [from, to] = [around(angle, girth * 0.4, y), around(angle, girth + random.range(0.2, 0.5), y - 0.1)];
            context.mesh.tube('deadwood', [from[0] + x, from[1], from[2] + z], [to[0] + x, to[1], to[2] + z], 0.012, 4);
        }
    for (let tier = 0; tier < tiers; tier++) {
        if (shedLow && tier < 2) continue;

        const t = (base + (tier + 1.2) * step) / height;
        const apex: Vec3 = [top[0] * t + kink[0] * (1 - t), base + (tier + 1.2) * step, top[2] * t + kink[2] * (1 - t)];
        const radius = spread * (1 - tier / (tiers + 0.6)) * random.range(0.8, 1.15);
        const drop = step * random.range(1.3, 1.8);
        if (bare) {
            addBareWhorl(context, apex, radius, drop);
            continue;
        }
        addSkirt(context, needles, { apex, radius: radius * 0.68, drop: drop * 0.8, ragged: 0.3 });
        addBoughSprays(context, needleSprays[needles], { apex, radius, drop });
    }
};

/**
 * A dead trunk, bark grey and peeling, crooked where it grew round something long gone, snapped off at
 * the top, a couple of bare limbs still reaching out.
 */
const drawDead = (context: ChunkContext, { height, girth }: TreeOptions): void => {
    const { random } = context;
    const top = height * random.range(0.45, 0.8);
    const lean: Vec2 = [random.range(-0.5, 0.5), random.range(-0.5, 0.5)];
    const trunk = wanderingPath(context, trunkFoot(context, girth * 1.35), [lean[0], top, lean[1]], {
        steps: 3,
        wander: 0.09,
    });
    addLimb(context, 'deadwood', trunk, {
        radii: [girth, girth * 0.5],
        flare: 0.35,
        gnarl: 0.18,
        sides: 7,
        rings: 7,
        caps: { end: true },
    });
    addRoots(context, girth, 'deadwood');
    for (let limb = random.integer(1, 3); limb > 0; limb--) {
        const from = trunkAt(trunk, top * random.range(0.5, 0.92));
        const angle = random.range(0, Math.PI * 2);
        const reach = random.range(0.9, 2.2);
        const to: Vec3 = [
            from[0] + Math.cos(angle) * reach,
            from[1] + reach * random.range(0.2, 0.8),
            from[2] + Math.sin(angle) * reach,
        ];
        addLimb(context, 'deadwood', wanderingPath(context, from, to, { steps: 3, wander: 0.15, rise: -0.15 }), {
            radii: [girth * 0.35, 0.02],
            sides: 4,
            rings: 5,
            gnarl: 0.12,
        });
    }
    if (random.chance(0.25)) addBrackets(context, trunk, girth, random.range(0.3, 1.2), random.range(0, Math.PI * 2));
    if (random.chance(0.2)) {
        // Struck and split: a second spike where the trunk opened, as crooked as the rest of it.
        const from = trunkAt(trunk, top * 0.7);
        const to: Vec3 = [from[0] + 0.5, from[1] + random.range(0.8, 1.6), from[2] + 0.2];
        addLimb(context, 'deadwood', wanderingPath(context, from, to, { steps: 2, wander: 0.1 }), {
            radii: [girth * 0.4, 0.015],
            sides: 5,
            rings: 4,
            gnarl: 0.15,
        });
    }
    // The splinters where it broke.
    for (let splinter = random.integer(2, 4); splinter > 0; splinter--) {
        const angle = random.range(0, Math.PI * 2);
        const from = around(angle, girth * 0.3, top - 0.08);
        context.mesh.taperedTube(
            'deadwood',
            [from[0] + lean[0], from[1], from[2] + lean[1]],
            [
                from[0] + lean[0] + random.range(-0.1, 0.1),
                top + random.range(0.15, 0.7),
                from[2] + lean[1] + random.range(-0.1, 0.1),
            ],
            [girth * random.range(0.12, 0.25), 0.01],
            4,
        );
    }
};

/**
 * A birch: a slim white trunk that bows a little as it climbs, dark marks across its bark, and a light,
 * loose crown of small leaf clumps on thin crooked boughs.
 */
const drawBirch = (context: ChunkContext, { height, girth, bare }: TreeOptions, yellow = false): void => {
    const { mesh, random } = context;
    const lean: Vec2 = [random.range(-0.3, 0.3), random.range(-0.3, 0.3)];
    const top = height * random.range(0.8, 0.95);
    const trunk = wanderingPath(context, trunkFoot(context, girth * 0.85), [lean[0], top, lean[1]], {
        steps: 3,
        wander: 0.025,
    });
    addLimb(context, 'birchWall', trunk, {
        radii: [girth * 0.7, girth * 0.2],
        flare: 0.2,
        gnarl: 0.05,
        sides: 6,
        rings: 6,
    });
    for (let mark = random.integer(4, 9); mark > 0; mark--) {
        const [y, angle] = [random.range(0.3, top * 0.8), random.range(0, Math.PI * 2)];
        // On the bark wherever the trunk has bowed to, closer in as it narrows.
        const [x, , z] = trunkAt(trunk, y);
        const radius = girth * 0.7 * (1 - (0.7 * (y + 0.3)) / (top + 0.3));
        const at: Vec3 = [x + Math.cos(angle) * radius, y, z + Math.sin(angle) * radius];
        mesh.orientedBox('darkPaint', at, [girth * 0.7, 0.04, 0.01], [0, Math.PI / 2 - angle, 0]);
    }
    const leaves: Foliage = yellow ? 'birchLeaf' : random.chance(0.7) ? 'foliageOlive' : 'foliageDark';
    const leafage: Leafage = { bark: 'fairCream', ...(bare ? {} : { leaves }) };
    for (let bough = random.integer(4, 7); bough > 0; bough--) {
        const angle = random.range(0, Math.PI * 2);
        const [y, reach] = [top * random.range(0.45, 0.9), random.range(0.5, 1.6)];
        const from = trunkAt(trunk, y);
        const tip: Vec3 = [from[0] + Math.cos(angle) * reach, y + reach * 0.6, from[2] + Math.sin(angle) * reach];
        addLimb(context, 'fairCream', limbPath(context, from, tip), {
            radii: [girth * 0.2, 0.015],
            sides: 4,
            rings: 3,
        });
        addLeafMass(context, leafage, tip, random.range(0.4, 0.8), { flat: 0.55, clumps: random.integer(1, 2) });
    }
    addLeafMass(context, leafage, [lean[0], top, lean[1]], 0.75, { flat: 1.1, clumps: 2 });
};

/**
 * A willow's limb, out from `fork` towards `angle`: rising steeply out of the fork, arching outward, and
 * bowing over at its tip under the weight of its strands.
 */
const willowLimbPath = (context: ChunkContext, fork: Vec3, angle: number, reach: number, rise: number): Vec3[] => {
    const { random } = context;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    return [
        [0.12, 0.45],
        [0.45, 0.9],
        [0.78, 1],
        [1, random.range(0.75, 0.9)],
    ].reduce<Vec3[]>(
        (path, [out, up]) => {
            const wander = random.range(-0.12, 0.12) * out;
            const [x, z] = [c * out - s * wander, s * out + c * wander];
            path.push([fork[0] + x * reach, fork[1] + up * rise, fork[2] + z * reach]);
            return path;
        },
        [fork],
    );
};

/** A point `t` of the way along a path, by its points, not its length. */
const along = (path: readonly Vec3[], t: number): Vec3 => {
    const scaled = t * (path.length - 1);
    const index = Math.min(path.length - 2, Math.floor(scaled));
    const [a, b] = [path[index], path[index + 1]];
    const f = scaled - index;
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
};

/**
 * A curtain of strands hung from `from` to `length` below it: two cards of hanging leaves crossed, so it
 * has body from any side, its top tucked into the limb it hangs from.
 */
const addStrandCurtain = (context: ChunkContext, from: Vec3, length: number): void => {
    const { mesh, random } = context;
    const width = random.range(0.6, 1);
    const start = random.range(0, Math.PI);
    for (const turn of [0, Math.PI / 2 + random.range(-0.3, 0.3)]) {
        const [c, s] = [(Math.cos(start + turn) * width) / 2, (Math.sin(start + turn) * width) / 2];
        const top = from[1] + 0.1;
        const foot = top - length;
        // Hanging a little out of true, as a strand drifts in the air.
        const [dx, dz] = [random.range(-0.1, 0.1), random.range(-0.1, 0.1)];
        mesh.quad(
            'willowStrands',
            [
                [from[0] - c + dx, foot, from[2] - s + dz],
                [from[0] + c + dx, foot, from[2] + s + dz],
                [from[0] + c, top, from[2] + s],
                [from[0] - c, top, from[2] - s],
            ],
            [s, 0.6, -c],
            [
                [0, 0],
                [1, 0],
                [1, 1],
                [0, 1],
            ],
        );
    }
};

/**
 * A willow: a short leaning trunk forking low into a few limbs that arch out and bow over, a light crown
 * along their backs, and long curtains of strands falling from them all round it nearly to the ground.
 */
const drawWillow = (context: ChunkContext, { height, girth, bare }: TreeOptions): void => {
    const { random } = context;
    const fork: Vec3 = [random.range(-0.3, 0.3), height * 0.32, random.range(-0.3, 0.3)];
    addLimb(
        context,
        'bark',
        wanderingPath(context, trunkFoot(context, girth * 1.65), fork, { steps: 2, wander: 0.1 }),
        {
            radii: [girth * 1.1, girth * 0.8],
            flare: 0.5,
            gnarl: 0.16,
            sides: 8,
            rings: 6,
        },
    );
    addRoots(context, girth * 1.1, 'bark');
    const leafage: Leafage = { bark: 'bark', ...(bare ? {} : { leaves: 'foliageOlive' as const }) };
    const limbs = random.integer(4, 6);
    const start = random.range(0, Math.PI * 2);
    for (let limb = 0; limb < limbs; limb++) {
        const angle = start + (limb / limbs) * Math.PI * 2 + random.range(-0.3, 0.3);
        const reach = height * random.range(0.28, 0.42);
        const rise = height * random.range(0.36, 0.52);
        const path = willowLimbPath(context, fork, angle, reach, rise);
        addLimb(context, 'bark', path, { radii: [girth * 0.5, girth * 0.08], sides: 5, rings: 9, gnarl: 0.1 });
        const boughs = [path];
        if (random.chance(0.6)) {
            const side = angle + random.pick([-1, 1]) * random.range(0.5, 0.9);
            const bough = willowLimbPath(context, path[1], side, reach * 0.55, rise * 0.45);
            addLimb(context, 'bark', bough, { radii: [girth * 0.22, 0.02], sides: 4, rings: 6, gnarl: 0.1 });
            boughs.push(bough);
        }
        if (bare) {
            for (const bough of boughs) addTwigs(context, 'bark', bough[bough.length - 1], reach * 0.4);
            continue;
        }
        addLeafMass(context, leafage, along(path, 0.75), reach * 0.3, { flat: 0.5, clumps: 2 });
        for (const bough of boughs) {
            for (let curtain = random.integer(4, 7); curtain > 0; curtain--) {
                const at = along(bough, random.range(0.4, 1));
                addStrandCurtain(context, at, Math.min(at[1] - 0.2, random.range(2, 4.5)));
            }
        }
    }
};

/**
 * An ancient oak: a trunk as thick as a room's pillar and hollow on one side, its few great limbs reaching
 * low and wide, propped on a crutch of timber where one has begun to sag.
 */
const drawAncient = (context: ChunkContext, { height, girth, bare }: TreeOptions): void => {
    const { mesh, random } = context;
    const fork: Vec3 = [random.range(-0.2, 0.2), height * 0.34, random.range(-0.2, 0.2)];
    addLimb(
        context,
        'bark',
        wanderingPath(context, trunkFoot(context, girth * 2.55), fork, { steps: 3, wander: 0.04 }),
        {
            radii: [girth * 1.5, girth * 1.1],
            flare: 0.7,
            gnarl: 0.2,
            sides: 10,
            rings: 6,
        },
    );
    addRoots(context, girth * 1.6, 'bark');
    // The hollow: a dark mouth in the trunk at the height of a doorway.
    const mouth = random.range(0, Math.PI * 2);
    mesh.ellipsoid(
        'darkPaint',
        [Math.cos(mouth) * girth * 1.35, 0.9, Math.sin(mouth) * girth * 1.35],
        [0.12, 0.8, 0.35],
        [Math.cos(mouth), 0, Math.sin(mouth)],
        0,
        8,
    );
    const crown: Crown = { fork, height, girth: girth * 1.4, bark: 'bark', ...(bare ? {} : { leaves: 'foliageDark' }) };
    const limbs = random.integer(3, 4);
    const start = random.range(0, Math.PI * 2);
    for (let limb = 0; limb < limbs; limb++) addCrownLimb(context, crown, start + (limb / limbs) * Math.PI * 2);
    addLeafMass(context, crown, [fork[0], height * 0.92, fork[2]], height * 0.22, { flat: 0.5 });
    if (random.chance(0.5)) {
        const angle = random.range(0, Math.PI * 2);
        const foot = around(angle, height * 0.2, 0);
        mesh.tube(
            'deadwood',
            foot,
            [fork[0] + Math.cos(angle) * height * 0.1, fork[1] * 0.9, fork[2] + Math.sin(angle) * height * 0.1],
            0.07,
            5,
        );
        // Its foot stops a body only inside the chunk; past the edge it is the neighbour's to keep clear.
        const [x, , z] = mesh.toChunk(foot);
        const inside = (value: number) => value > 0.2 && value < context.size - 0.2;
        if (inside(x) && inside(z)) context.addCircleCollider([foot[0], foot[2]], 0.1);
    }
};

/** How a kind's trunk stands: its girth at the foot against the tree's, how far it narrows, what its scars show. */
const trunkTraits = {
    broadleaf: { base: 1, taper: 0.3, scar: 'deadwood' },
    conifer: { base: 1, taper: 0.5, scar: 'deadwood' },
    dead: { base: 1, taper: 0.3, scar: 'fairCream' },
    birch: { base: 0.7, taper: 0.4, scar: 'darkPaint' },
    willow: { base: 1.1, taper: 0.2, scar: 'deadwood' },
    ancient: { base: 1.5, taper: 0.15, scar: 'deadwood' },
    autumn: { base: 1, taper: 0.3, scar: 'deadwood' },
    aspen: { base: 0.7, taper: 0.4, scar: 'darkPaint' },
} as const satisfies Record<TreeKind, { base: number; taper: number; scar: MaterialKey }>;

/** A few little toadstools standing in a clump at `at`, each a pale stalk under a cap with gills below it. */
const addToadstoolClump = (context: ChunkContext, at: Vec2, spread: number): void =>
    context.withDetail(
        'clump',
        () => {
            const { mesh, random } = context;
            for (let stool = random.integer(2, 4); stool > 0; stool--) {
                const [x, z] = [at[0] + random.range(-spread, spread), at[1] + random.range(-spread, spread)];
                const [height, width] = [random.range(0.04, 0.1), random.range(0.02, 0.04)];
                mesh.cylinder('plasticWhite', [x, z], 0.008, [-0.01, height], { segments: 5 });
                mesh.ellipsoid('toadstool', [x, height, z], [width, width * 0.55, width], [0, 1, 0], 0, 5);
            }
        },
        true,
    );

type TrunkRadius = (y: number) => number;
type TrunkPoint = (angle: number, y: number, inset?: number) => Vec3;

/** A trunk's scar, knot, broken limb stub and curling bark. */
const drawTrunkMarks = (
    context: ChunkContext,
    kind: TreeKind,
    scarAngle: number,
    scarAt: number,
    radiusAt: TrunkRadius,
    onTrunk: TrunkPoint,
): void => {
    const { mesh, random } = context;
    const traits = trunkTraits[kind];
    if (kind !== 'birch' && kind !== 'aspen' && random.chance(0.15))
        mesh.ellipsoid(
            traits.scar,
            onTrunk(scarAngle, scarAt),
            [0.045, random.range(0.2, 0.45), random.range(0.05, 0.1)],
            [0, 1, 0],
            -scarAngle,
            5,
        );
    if (random.chance(0.1)) {
        const [knotAngle, knotAt] = [random.range(0, Math.PI * 2), random.range(0.7, 1.6)];
        mesh.ellipsoid('darkPaint', onTrunk(knotAngle, knotAt, 0.99), [0.03, 0.06, 0.045], [0, 1, 0], -knotAngle, 5);
    }
    if (random.chance(0.15)) {
        const [angle, y] = [random.range(0, Math.PI * 2), random.range(0.9, 1.8)];
        const from = onTrunk(angle, y, 0.8);
        const to = around(angle, radiusAt(y) + 0.16, y + random.range(0.04, 0.12));
        mesh.taperedTube('deadwood', from, to, [0.035, 0.024], 5);
    }
    if (kind === 'birch' || kind === 'aspen' || kind === 'dead')
        for (let curl = random.integer(0, 1); curl > 0; curl--) {
            const [angle, y] = [random.range(0, Math.PI * 2), random.range(0.4, 1.8)];
            const to = around(angle, radiusAt(y) + 0.07, y + random.range(0.12, 0.3));
            mesh.taperedTube(
                kind === 'dead' ? 'fairCream' : 'plasticWhite',
                onTrunk(angle, y, 0.99),
                to,
                [0.016, 0.004],
                4,
            );
        }
};

/** A burl on an old trunk, a fern and toadstools at the foot of a thick one. */
const drawTrunkGrowths = (context: ChunkContext, kind: TreeKind, radiusAt: TrunkRadius, onTrunk: TrunkPoint): void => {
    const { mesh, random } = context;
    const slim = kind === 'birch' || kind === 'aspen';
    if ((kind === 'ancient' || kind === 'broadleaf' || kind === 'autumn') && random.chance(0.12)) {
        const angle = random.range(0, Math.PI * 2);
        mesh.ellipsoid('bark', onTrunk(angle, random.range(0.6, 1.3), 1), [0.07, 0.11, 0.09], [0, 1, 0], -angle, 6);
    }
    if (!slim && random.chance(0.1)) {
        const at = around(random.range(0, Math.PI * 2), radiusAt(0) * 1.2, 0.02);
        mesh.ellipsoid('fern', at, [0.16, 0.04, 0.1], [0, 1, 0], random.range(0, 3), 5);
    }
    if (!slim && random.chance(0.15)) {
        const [x, , z] = around(random.range(0, Math.PI * 2), radiusAt(0) * 1.6, 0);
        addToadstoolClump(context, [x, z], 0.12);
    }
};

/**
 * What a trunk shows close to: a long scar where bark has fallen, a knot, a broken stub of a limb, bark
 * curling in strips on the pale and the dead, a burl on the old, moss and toadstools at the foot.
 */
const addTrunkDetail = (context: ChunkContext, kind: TreeKind, { height, girth }: TreeOptions): void =>
    context.withDetail('trunk', () => {
        const { random } = context;
        const traits = trunkTraits[kind];
        const radiusAt = (y: number) => girth * traits.base * (1 - traits.taper * Math.min(1, y / height));
        const onTrunk = (angle: number, y: number, inset = 0.97): Vec3 => around(angle, radiusAt(y) * inset, y);
        const scarAngle = random.range(0, Math.PI * 2);
        const scarAt = random.range(0.5, 1.2);
        drawTrunkMarks(context, kind, scarAngle, scarAt, radiusAt, onTrunk);
        drawTrunkGrowths(context, kind, radiusAt, onTrunk);
    });

const treeDrawers = {
    broadleaf: drawBroadleaf,
    conifer: drawConifer,
    dead: drawDead,
    birch: drawBirch,
    willow: drawWillow,
    ancient: drawAncient,
    autumn: (context: ChunkContext, options: TreeOptions) => drawBroadleaf(context, options, true),
    aspen: (context: ChunkContext, options: TreeOptions) => drawBirch(context, options, true),
} as const;

/** The girth of a trunk for each metre of its height past which it is too stout to give to the wind freely. */
const slenderGirth = 0.035;

/**
 * The height a tree sways as: its own, or that of a taller tree where its trunk is stout, which leans less at the
 * same height above the ground and rocks more slowly.
 */
export const swayHeightOf = ({ height, girth }: Pick<TreeOptions, 'height' | 'girth'>): number =>
    height * Math.max(1, girth / height / slenderGirth);

/** A tree standing on the ground, its trunk the only thing in the way, giving to the wind. */
export const addTree = (context: ChunkContext, placement: PropPlacement, options: TreeOptions): void =>
    addNatural(
        context,
        placement,
        'tree',
        () => {
            context.mesh.rooted([0, 0, 0], swayHeightOf(options), () => {
                treeDrawers[options.kind](context, options);
                addTrunkDetail(context, options.kind, options);
            });
            context.addCircleCollider([0, 0], options.girth + 0.05);
        },
        options.girth,
    );

/** What a fallen trunk shows close to: the rings of its broken end, strips of bark lifting off, toadstools at its side. */
const addLogDetail = (
    context: ChunkContext,
    { half, girth, bow }: { half: number; girth: number; bow: number },
): void =>
    context.withDetail('logDetail', () => {
        const { mesh, random } = context;
        const end: Vec3 = [half + 0.004, girth * 0.55, bow * 0.3];
        const radius = girth * 0.62;
        mesh.ellipsoid('fairCream', end, [radius, 0.006, radius], [1, 0, 0], 0, 8);
        mesh.ellipsoid(
            'deadwood',
            [end[0] + 0.004, end[1], end[2]],
            [radius * 0.55, 0.006, radius * 0.55],
            [1, 0, 0],
            0,
            7,
        );
        mesh.box(
            'darkPaint',
            [end[0], end[1] - 0.004, end[2] - radius * 0.9],
            [end[0] + 0.008, end[1] + 0.004, end[2] + radius * 0.2],
        );
        for (let patch = random.integer(2, 4); patch > 0; patch--) {
            const x = random.range(-half, half) * 0.8;
            const t = (x / half + 1) / 2;
            const [middle, size] = [girth * (0.8 - 0.25 * t), girth * (1 - 0.3 * t)];
            const angle = random.range(-1.1, 1.1);
            const sideways = bow * (1 - Math.abs(x / half));
            mesh.ellipsoid(
                random.chance(0.6) ? 'fairCream' : 'deadwood',
                [x, middle + Math.cos(angle) * size * 0.93, sideways + Math.sin(angle) * size * 0.93],
                [random.range(0.1, 0.25), 0.02, size * 0.3],
                [0, Math.cos(angle), Math.sin(angle)],
                0,
                5,
            );
        }
        if (random.chance(0.4)) addToadstoolClump(context, [random.range(-half, half) * 0.7, girth * 1.3], 0.1);
    });

/** A fallen trunk hewn flat on top, with adze marks, to sit on. */
const drawLogSeat = (context: ChunkContext, material: MaterialKey, half: number, girth: number): void => {
    const { mesh, random } = context;
    // Hewn flat on top and left where it was cut, a seat for whoever comes.
    const [height, width] = [random.range(0.36, 0.5), Math.max(0.28, girth * 1.1)];
    mesh.taperedTube(material, [-half, height * 0.45, 0], [half, height * 0.45, 0], [width * 0.9, width * 0.8], 7);
    mesh.roundedBox(
        'deadwood',
        [-half * 0.95, height * 0.55, -width * 0.7],
        [half * 0.95, height, width * 0.7],
        0.015,
        1,
    );
    context.addSurface({ x0: -half * 0.9, z0: -width * 0.55, x1: half * 0.9, z1: width * 0.55 }, height, 'seat');
    context.withDetail(
        'adzeMarks',
        () => {
            for (let cut = 0; cut < 7; cut++) {
                const x = -half * 0.85 + (cut / 6) * half * 1.7;
                mesh.box('darkPaint', [x - 0.006, height, -width * 0.65], [x + 0.006, height + 0.004, width * 0.65]);
            }
        },
        true,
    );
    context.addSegmentCollider([-half, 0], [half, 0], width);
};

/** Stubs of broken limbs along a fallen log. */
const drawLogStubs = (context: ChunkContext, material: MaterialKey, half: number, girth: number, bow: number): void => {
    const { random } = context;
    for (let stub = random.integer(0, 3); stub > 0; stub--) {
        const [x, side] = [random.range(-half, half) * 0.8, random.pick([-1, 1])];
        const middle = bow * (1 - Math.abs(x / half));
        addLimb(
            context,
            material,
            wanderingPath(
                context,
                [x, girth * 0.9, middle + side * girth * 0.5],
                [
                    x + random.range(-0.2, 0.2),
                    girth * 0.9 + random.range(0.2, 0.5),
                    middle + side * girth * random.range(1.2, 2.2),
                ],
                { steps: 2, wander: 0.2 },
            ),
            { radii: [girth * 0.2, 0.015], sides: 4, rings: 3 },
        );
    }
};

/** A fallen log's sawn end, the hollow at its break, shelf fungus and a lump of fern or moss on top. */
const drawLogGrowths = (context: ChunkContext, half: number, girth: number, bow: number): void => {
    const { mesh, random } = context;
    if (random.chance(0.4)) mesh.disc('deadwood', [-half - 0.005, 0], [girth * 0.7, girth * 0.7], girth * 0.8);
    if (random.chance(0.3)) {
        // A hollow at the broken end, dark inside.
        mesh.ellipsoid(
            'darkPaint',
            [half - 0.02, girth * 0.58, bow * 0.3],
            [0.04, girth * 0.45, girth * 0.45],
            [1, 0, 0],
            0,
            6,
        );
    }
    if (random.chance(0.3)) {
        for (let shelf = random.integer(1, 3); shelf > 0; shelf--) {
            const [x, size] = [random.range(-half, half) * 0.7, random.range(0.05, 0.1)];
            const middle = bow * (1 - Math.abs(x / half));
            mesh.ellipsoid(
                'toadstool',
                [x, girth * 1.5, middle + random.range(-0.05, 0.05)],
                [size, size * 0.4, size],
                [0, 1, 0],
                0,
                6,
            );
        }
    }
    addLump(
        context,
        random.chance(0.8) ? 'fern' : 'foliageOlive',
        [random.range(-half, half) * 0.4, girth * 1.45, bow * 0.6],
        { radii: [half * 0.4, 0.06, girth * 0.8], roughness: 0.3, sag: 0.2, detail: 1 },
    );
};

/**
 * A fallen trunk lying along x, `length` long, sagging where it lies: mossed over, its broken end splintered
 * and now and then hollow, or squared off for a seat.
 */
export const addFallenLog = (context: ChunkContext, placement: PropPlacement, length: number, girth = 0.3): void =>
    addNatural(context, context.lyingOnGround(placement, length), 'lying', () => {
        const { mesh, random } = context;
        const half = length / 2;
        const material: MaterialKey = random.chance(0.5) ? 'bark' : 'deadwood';
        if (random.chance(0.18)) {
            drawLogSeat(context, material, half, girth);
            return;
        }
        const bow = random.range(-0.12, 0.12) * length;
        addLimb(
            context,
            material,
            [
                [-half, girth * 0.8, 0],
                [-half * 0.3, girth * random.range(0.55, 0.75), bow * 0.8],
                [half * 0.35, girth * random.range(0.5, 0.65), bow],
                [half, girth * 0.55, bow * 0.3],
            ],
            { radii: [girth, girth * 0.7], gnarl: 0.12, sides: 7, rings: 7, caps: { start: true, end: true } },
        );
        for (let splinter = 0; splinter < 3; splinter++) {
            const z = random.range(-girth, girth) * 0.6;
            mesh.taperedTube(
                material,
                [half - 0.05, girth * 0.55 + z * 0.3, bow * 0.3 + z],
                [half + random.range(0.15, 0.4), girth * 0.6 + z * 0.5, bow * 0.3 + z * 1.2],
                [girth * 0.25, 0.01],
                4,
            );
        }
        drawLogStubs(context, material, half, girth, bow);
        drawLogGrowths(context, half, girth, bow);
        addLogDetail(context, { half, girth, bow });
        context.addSegmentCollider([-half, 0], [half, 0], girth + Math.abs(bow) * 0.5);
    });

/** The top of a cut stump: pale sapwood, rings of darker wood, a crack, bark lifting off its side, toadstools at its foot. */
const addStumpDetail = (context: ChunkContext, girth: number, height: number, kind: string): void =>
    context.withDetail('stumpDetail', () => {
        const { mesh, random } = context;
        if (kind === 'sawn' || kind === 'block' || kind === 'hollow') {
            mesh.disc('fairCream', [0, 0], [kind === 'hollow' ? girth * 0.45 : 0, girth * 0.8], height + 0.007);
            mesh.disc('deadwood', [0, 0], [girth * 0.62, girth * 0.66], height + 0.012);
            if (kind !== 'hollow') mesh.disc('deadwood', [0, 0], [girth * 0.3, girth * 0.34], height + 0.012);
            mesh.orientedBox(
                'darkPaint',
                [0, height + 0.014, 0],
                [girth * 1.5, 0.004, 0.01],
                [0, random.range(0, Math.PI), 0],
            );
        }
        for (let patch = random.integer(1, 3); patch > 0; patch--) {
            const angle = random.range(0, Math.PI * 2);
            mesh.ellipsoid(
                'fairCream',
                [Math.cos(angle) * girth * 0.97, height * random.range(0.3, 0.7), Math.sin(angle) * girth * 0.97],
                [0.02, height * 0.2, 0.07],
                [0, 1, 0],
                -angle,
                5,
            );
        }
        if (random.chance(0.4)) addToadstoolClump(context, [girth * 1.3, girth * 0.5], 0.1);
    });

/** The top of a stump: ragged splinters, or a flat face with moss, a hollow, an axe or a toadstool. */
const drawStumpTop = (context: ChunkContext, kind: string, girth: number, height: number, top: Vec3): void => {
    const { mesh, random } = context;
    const snapped = kind === 'snapped';
    if (snapped)
        for (let splinter = 0; splinter < 3; splinter++) {
            const angle = random.range(0, Math.PI * 2);
            const from = around(angle, girth * 0.5, height - 0.05);
            mesh.taperedTube(
                'deadwood',
                [from[0] + top[0], from[1], from[2] + top[2]],
                [from[0] + top[0] + random.range(-0.05, 0.05), height + random.range(0.1, 0.4), from[2] + top[2]],
                [girth * 0.2, 0.01],
                4,
            );
        }
    else {
        const flat = kind === 'sawn' || kind === 'block';
        if (kind === 'mossy') mesh.ellipsoid('fern', [0, height, 0], [girth * 0.9, 0.05, girth * 0.9], [0, 1, 0], 0, 7);
        else mesh.disc('deadwood', [0, 0], [girth * 0.82, girth * 0.82], height + 0.01);
        if (kind === 'hollow')
            mesh.cylinder('darkPaint', [0.02, 0], girth * 0.45, [height + 0.006, height + 0.014], { segments: 8 });
        if (kind === 'block') {
            // An axe buried in the top, its haft leaning out.
            mesh.tube('deadwood', [girth * 0.3, height + 0.02, 0], [girth * 0.3 + 0.45, height + 0.45, 0.05], 0.018, 4);
            mesh.box(
                'metalDark',
                [girth * 0.3 - 0.07, height + 0.01, -0.02],
                [girth * 0.3 + 0.03, height + 0.12, 0.02],
            );
        }
        if (flat && random.chance(0.35))
            mesh.ellipsoid(
                'toadstool',
                [girth * 0.95, height * 0.5, 0],
                [0.1, 0.03, 0.08],
                [1, 0, 0],
                random.range(0, 1),
                6,
            );
        if (kind === 'sawn')
            context.addSurface(
                { x0: -girth * 0.55, z0: -girth * 0.55, x1: girth * 0.55, z1: girth * 0.55 },
                height + 0.01,
                height < 0.5 ? 'seat' : 'table',
            );
        else if (kind === 'block') {
            // The axe takes the right of the top; the left stays clear.
            context.addSurface(
                { x0: -girth * 0.6, z0: -girth * 0.5, x1: -girth * 0.1, z1: girth * 0.5 },
                height + 0.01,
                'table',
            );
        }
    }
};

/**
 * A stump swelling into its roots: sawn level and grey with age, a chopping block with an axe left in it,
 * hollow, mossed over, or snapped off ragged. A flat one is a stool to leave things on.
 */
export const addStump = (context: ChunkContext, placement: PropPlacement, girth = 0.32): void =>
    addNatural(context, placement, 'plant', () => {
        const { random } = context;
        const kind = random.weighted({ sawn: 3, snapped: 1.2, block: 1.2, hollow: 1, mossy: 1 });
        const snapped = kind === 'snapped';
        const height = snapped
            ? random.range(0.8, 1.5)
            : kind === 'block'
              ? random.range(0.4, 0.55)
              : random.range(0.25, 0.6);
        // Only a snapped one leans: a saw cuts level, and its rings would sink into a tilted top.
        const top: Vec3 = snapped ? [random.range(-0.08, 0.08), height, random.range(-0.08, 0.08)] : [0, height, 0];
        addLimb(
            context,
            'bark',
            [trunkFoot(context, girth * 1.3, 0.2), [top[0] * 0.4, height * 0.5, top[2] * 0.4], top],
            {
                radii: [girth, girth * 0.92],
                flare: 0.3,
                gnarl: 0.05,
                sides: 8,
                rings: 4,
                caps: { end: true },
            },
        );
        drawStumpTop(context, kind, girth, height, top);
        addRoots(context, girth, 'bark');
        addStumpDetail(context, girth, height, kind);
        context.addCircleCollider([0, 0], girth);
    });

/** A clump of ferns, fronds arching out from the middle, or a patch of low bracken. Nothing to stop anyone walking through. */
export const addFern = (context: ChunkContext, placement: PropPlacement, size = 0.6): void =>
    addNatural(context, placement, 'plant', () => {
        const { mesh, random } = context;
        const bracken = random.chance(0.25);
        const fronds = bracken ? random.integer(8, 12) : random.integer(3, 8);
        const start = random.range(0, Math.PI * 2);
        const leaf: MaterialKey = random.chance(0.15) ? 'foliageOlive' : 'fern';
        for (let frond = 0; frond < fronds; frond++) {
            const angle = start + (frond / fronds) * Math.PI * 2 + random.range(-0.3, 0.3);
            const length = size * random.range(0.7, 1.1) * (bracken ? 0.7 : 1);
            const droop = bracken ? random.range(0.7, 1.3) : random.range(0.3, 0.9);
            const up: Vec3 = [Math.cos(angle) * 0.85, droop, Math.sin(angle) * 0.85];
            mesh.ellipsoid(
                leaf,
                [up[0] * length * 0.5, up[1] * length * 0.5, up[2] * length * 0.5],
                [length * (bracken ? 0.1 : 0.16), length * 0.5, 0.01],
                up,
                Math.PI / 2,
                5,
            );
        }
        context.withDetail(
            'fiddleheads',
            () => {
                for (let head = context.random.integer(0, 1); head > 0; head--) {
                    const [x, z, lean] = [
                        context.random.range(-0.06, 0.06),
                        context.random.range(-0.06, 0.06),
                        context.random.range(0, Math.PI * 2),
                    ];
                    const [dx, dz] = [Math.cos(lean) * 0.05, Math.sin(lean) * 0.05];
                    mesh.taperedTube('fern', [x, 0, z], [x + dx, size * 0.22, z + dz], [0.008, 0.005], 3);
                    mesh.taperedTube(
                        'fern',
                        [x + dx, size * 0.22, z + dz],
                        [x + dx * 2.2, size * 0.2, z + dz * 2.2],
                        [0.005, 0.002],
                        3,
                    );
                }
            },
            true,
        );
    });

/**
 * One toadstool at `at`: a stem swelling at its foot into the litter, and a cap `width` in radius domed over
 * gills that run in to the stem, its rim curled under.
 */
const drawToadstool = (context: ChunkContext, [x, z]: Vec2, height: number, width: number, cap: MaterialKey) => {
    const { mesh } = context;
    const segments = mesh.segments(10, 6);
    const stem = Math.max(0.008, width * 0.16);
    const underside = height - width * 0.14;
    mesh.lathe(
        'plasticWhite',
        [x, -0.02, z],
        [
            [stem * 1.6, 0],
            [stem * 1.45, 0.02 + height * 0.08],
            [stem * 1.05, 0.02 + height * 0.4],
            [stem * 0.9, 0.02 + underside],
        ],
        segments,
    );
    mesh.lathe(
        'plasticWhite',
        [x, height, z],
        [
            [stem * 0.9, -width * 0.14],
            [width * 0.7, -width * 0.1],
            [width * 0.97, -width * 0.04],
        ],
        segments,
    );
    mesh.lathe(
        cap,
        [x, height, z],
        [
            [width * 0.97, -width * 0.04],
            [width, width * 0.04],
            [width * 0.92, width * 0.2],
            [width * 0.7, width * 0.38],
            [width * 0.38, width * 0.5],
            [0, width * 0.54],
        ],
        segments,
    );
};

/** A few toadstools in the leaf litter: pale, or, now and then, red-capped, or grown in a ring. */
export const addToadstools = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const lone = random.chance(0.25);
        const ring = !lone && random.chance(0.15);
        const cap: MaterialKey = random.weighted<MaterialKey>({
            toadstool: 5,
            fairRed: 0.6,
            fairYellow: 0.6,
            fairCream: 1,
        });
        const count = lone ? 1 : ring ? 8 : random.integer(2, 6);
        const gilled: { at: Vec2; height: number; width: number }[] = [];
        for (let stool = count; stool > 0; stool--) {
            const angle = (stool / count) * Math.PI * 2;
            const [x, z] = ring
                ? [Math.cos(angle) * 0.35, Math.sin(angle) * 0.35]
                : [random.range(-0.25, 0.25), random.range(-0.25, 0.25)];
            const height = lone ? random.range(0.15, 0.25) : random.range(0.04, 0.14);
            const width = lone ? random.range(0.07, 0.1) : random.range(0.025, 0.06);
            context.withDetail(`toadstool ${stool}`, () => drawToadstool(context, [x, z], height, width, cap));
            if (lone) gilled.push({ at: [x, z], height, width });
        }
        context.withDetail(
            'gills',
            () => {
                for (const { at, height } of gilled) {
                    mesh.cylinder('plasticWhite', at, 0.018, [height * 0.45, height * 0.5], {
                        segments: 5,
                        topRadius: 0.012,
                    });
                }
            },
            true,
        );
    });

/** Pale lichen and yellow specks on a boulder's top. */
const drawBoulderLichen = (context: ChunkContext, position: Vec2, radii: Vec3, top: number): void => {
    context.withDetail(
        'lichen',
        () => {
            const { mesh } = context;
            if (context.random.chance(0.7))
                mesh.ellipsoid(
                    'fern',
                    [position[0], top - radii[1] * 0.12, position[1]],
                    [radii[0] * 0.5, 0.025, radii[2] * 0.45],
                    [0, 1, 0],
                    context.random.range(0, 3),
                    6,
                );
            for (let speck = context.random.integer(1, 3); speck > 0; speck--) {
                const angle = context.random.range(0, Math.PI * 2);
                const reach = context.random.range(0.3, 0.7);
                mesh.ellipsoid(
                    'fairYellow',
                    [
                        position[0] + Math.cos(angle) * radii[0] * reach,
                        top - radii[1] * 0.2 * reach * 2,
                        position[1] + Math.sin(angle) * radii[2] * reach,
                    ],
                    [0.05, 0.012, 0.04],
                    [0, 1, 0],
                    angle,
                    5,
                );
            }
        },
        true,
    );
};

/**
 * A boulder half sunk into the ground, green with moss, split into broad faces, a few stones round it.
 */
export const addBoulder = (context: ChunkContext, position: Vec2, radius: number): void => {
    const ground = context.groundHeight(position);
    const { random } = context;
    // The rock of the crags round it, where the place has any.
    const { form, materials } = context.info.zone;
    const stone: MaterialKey = form?.crags ? materials.wallUpper : 'cragRock';
    const lift = radius * random.range(0.05, 0.3);
    const radii: Vec3 = [
        radius * random.range(1, 1.25),
        radius * random.range(0.6, 0.85),
        radius * random.range(0.85, 1.05),
    ];
    addLump(context, stone, [position[0], ground + lift, position[1]], {
        radii,
        roughness: 0.2,
        facets: random.integer(7, 11),
        cut: 0.34,
        sag: 0.4,
        spin: random.range(0, Math.PI),
        up: [random.range(-0.15, 0.15), 1, random.range(-0.15, 0.15)],
    });
    drawBoulderLichen(context, position, radii, ground + lift + radii[1]);
    for (let pebble = random.integer(0, 4); pebble > 0; pebble--) {
        const [angle, reach, small] = [
            random.range(0, Math.PI * 2),
            radius * random.range(1, 1.5),
            radius * random.range(0.12, 0.3),
        ];
        const at: Vec2 = [position[0] + Math.cos(angle) * reach, position[1] + Math.sin(angle) * reach];
        addLump(context, stone, [at[0], context.groundHeight(at) + small * 0.15, at[1]], {
            radii: [small * 1.2, small * 0.7, small],
            facets: 2,
            detail: 1,
            spin: random.range(0, Math.PI),
        });
    }
    context.addCircleCollider(position, radius * 0.9);
};

/** What marks a waymarker: a band or two of paint, an arrow board nailed on, or a numbered plate. */
const markWaymarker = (context: ChunkContext, width: number, height: number, band: MaterialKey): void => {
    const { mesh, random } = context;
    const style = random.weighted({ band: 5, arrow: 1.5, plate: 1.2, cross: 0.8 });
    const w = width + 0.005;
    if (style === 'band' || style === 'cross') {
        mesh.box(band, [-w, height - 0.24, -w], [w, height - 0.12, w]);
        if (random.chance(0.2)) mesh.box(band, [-w, height - 0.4, -w], [w, height - 0.34, w]);
        if (style === 'cross') mesh.box(band, [-w * 3, height - 0.08, -0.01], [w * 3, height - 0.02, 0.01]);
    } else if (style === 'arrow') {
        mesh.orientedBox(band, [width * 3, height - 0.2, 0], [0.34, 0.1, 0.02], [0, 0, random.range(-0.3, 0.3)], 0.005);
    } else {
        mesh.box('plasticWhite', [-w, height - 0.2, w - 0.005], [w, height - 0.08, w + 0.01]);
        mesh.box(band, [-w * 0.5, height - 0.17, w + 0.005], [w * 0.5, height - 0.11, w + 0.012]);
    }
};

/** A waymarker post with a painted band or sign near its top, the way a path is marked through the woods. */
export const addWaymarker = (context: ChunkContext, placement: PropPlacement, band: MaterialKey): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const height = random.range(0.7, 1.5);
        const lean = random.range(-0.1, 0.1);
        const width = random.range(0.05, 0.075);
        mesh.withFrame({ position: [0, 0], turns: 0, pose: { roll: lean, pitch: random.range(-0.08, 0.08) } }, () => {
            if (random.chance(0.25))
                mesh.cylinder('deadwood', [0, 0], width, [-0.2, height], { topRadius: width * 0.85, segments: 6 });
            else
                mesh.box(
                    random.pick(['deadwood', 'deadwood', 'bark', 'metalRust'] as const),
                    [-width, -0.2, -width],
                    [width, height, width],
                );
            if (random.chance(0.88)) markWaymarker(context, width, height, band);
            if (random.chance(0.1))
                mesh.box(
                    'metalDark',
                    [-width - 0.01, height - 0.03, -width - 0.01],
                    [width + 0.01, height + 0.01, width + 0.01],
                );
            mesh.box(
                'deadwood',
                [-width * 1.3, height + 0.004, -width * 1.3],
                [width * 1.3, height + 0.034, width * 1.3],
            );
            mesh.box('darkPaint', [-0.003, 0.1, width], [0.003, height * 0.6, width + 0.003]);
            context.withDetail(
                'waymarkerFoot',
                () => {
                    for (let stone = 0; stone < 3; stone++) {
                        const angle = context.random.range(0, Math.PI * 2);
                        mesh.ellipsoid(
                            'mossStone',
                            [Math.cos(angle) * 0.1, 0.01, Math.sin(angle) * 0.1],
                            [0.06, 0.04, 0.05],
                            [0, 1, 0],
                            angle,
                            5,
                        );
                    }
                },
                true,
            );
        });
        context.addCircleCollider([0, 0], 0.09);
    });

/**
 * A storm lantern hanging from a hook at `hook`, lit by someone who did not stay. Its light is small and
 * warm; it shows the trunks around it and nothing beyond.
 */
export const addHangingLantern = (context: ChunkContext, hook: Vec3, lit: boolean): void => {
    const { mesh, random } = context;
    const [x, y, z] = hook;
    const body = y - random.range(0.34, 0.5);
    context.hanging({ pivot: hook, length: y - body }, () => {
        const frame: MaterialKey = random.pick(['metalRust', 'metalRust', 'metalDark', 'brass'] as const);
        mesh.tube('metalDark', [x, y, z], [x, body + 0.2, z], 0.004, 4);
        mesh.cylinder(frame, [x, z], 0.09, [body - 0.14, body - 0.11], { segments: 8 });
        mesh.cylinder(frame, [x, z], 0.07, [body + 0.11, body + 0.17], { segments: 8, topRadius: 0.02 });
        for (const angle of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
            const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
            mesh.tube(
                frame,
                [x + dx * 0.075, body - 0.11, z + dz * 0.075],
                [x + dx * 0.07, body + 0.11, z + dz * 0.07],
                0.005,
                3,
            );
        }
        mesh.cylinder(frame, [x, z], 0.1, [body - 0.115, body - 0.105], { segments: 8 });
        mesh.cylinder(frame, [x, z], 0.026, [body + 0.17, body + 0.2], { segments: 6 });
        mesh.cylinder(frame, [x, z], 0.078, [body - 0.005, body + 0.007], { segments: 8 });
        mesh.tube('metalDark', [x + 0.09, body - 0.125, z], [x + 0.13, body - 0.125, z], 0.012, 5, true);
        for (const dy of [0.21, 0.24])
            mesh.tube('metalDark', [x - 0.012, y - dy * 0.3, z], [x + 0.012, y - dy * 0.3, z], 0.005, 4);
        if (!lit) {
            mesh.cylinder('glass', [x, z], 0.06, [body - 0.11, body + 0.11], { segments: 8 });
            return;
        }
        addGlow(
            context,
            'bulbWarm',
            { behavior: { kind: 'flicker' }, lightPosition: [x, body - 0.1, z], candela: 3 },
            (slot) => mesh.cylinder(slot, [x, z], 0.045, [body - 0.08, body + 0.06], { segments: 8 }),
        );
    });
};

/** The rungs of a high seat's ladder, between `foot` and the floor, some gone. */
const addLadder = (context: ChunkContext, floor: number, half: number, foot: number): void => {
    const { mesh, random } = context;
    for (const x of [-0.25, 0.25]) {
        mesh.tube('deadwood', [x, 0, foot], [x, floor, half + 0.05], 0.035, 5);
        mesh.tube('deadwood', [x, floor, half + 0.05], [x, floor + 0.85, half + 0.05], 0.028, 5, true);
        mesh.cylinder('mossStone', [x, foot + 0.02], 0.06, [-0.02, 0.03], { segments: 5 });
    }
    for (let rung = 1; rung * 0.35 < floor; rung++) {
        if (random.chance(0.1)) continue;

        const t = (rung * 0.35) / floor;
        const z = foot + (half + 0.05 - foot) * t;
        mesh.tube('deadwood', [-0.25, rung * 0.35, z], [0.25, rung * 0.35, z], 0.022, 4);
    }
};

/** The braces between a high seat's legs, a bench inside it, and the posts that hold up its roof. */
const addHighSeatFrame = (
    context: ChunkContext,
    { floor, half, wood, roofed }: { floor: number; half: number; wood: MaterialKey; roofed: boolean },
): void => {
    const { mesh } = context;
    const legAt = (sign: number, y: number) => sign * half * (1.18 - (0.18 * (y + 0.2)) / (floor + 1.3));
    for (const [signX, signZ] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
    ] as Vec2[]) {
        const [nextX, nextZ] = signX === signZ ? [-signX, signZ] : [signX, -signZ];
        mesh.tube(
            'deadwood',
            [legAt(signX, floor * 0.2), floor * 0.2, legAt(signZ, floor * 0.2)],
            [legAt(nextX, floor * 0.7), floor * 0.7, legAt(nextZ, floor * 0.7)],
            0.018,
            4,
        );
        mesh.tube(
            'deadwood',
            [legAt(signX, floor * 0.45), floor * 0.45, legAt(signZ, floor * 0.45)],
            [legAt(nextX, floor * 0.45), floor * 0.45, legAt(nextZ, floor * 0.45)],
            0.022,
            4,
        );
    }
    mesh.box(wood, [-half + 0.05, floor + 0.38, -half + 0.05], [half - 0.05, floor + 0.43, -half + 0.4]);
    if (roofed)
        for (const [x, z] of [
            [-half - 0.2, -half - 0.2],
            [half + 0.2, -half - 0.2],
            [half + 0.2, half + 0.3],
            [-half - 0.2, half + 0.3],
        ] as Vec2[])
            mesh.tube('deadwood', [x * 0.9, floor + 0.06, z * 0.9], [x, floor + 1.62, z], 0.025, 4);
};

/**
 * A hunter's high seat: a timber box on four tall legs with a ladder up to it, looking out over a ride
 * no one hunts any more. Faces +z. Roofed, or open to the weather, or with its ladder gone.
 */
export const addHighSeat = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [floor, half] = [random.range(2.4, 3.4), random.range(0.5, 0.65)];
        const wood: MaterialKey = random.pick(['fairFence', 'fairFence', 'deadwood', 'woodPanel'] as const);
        for (const [x, z] of [
            [-half, -half],
            [half, -half],
            [-half, half],
            [half, half],
        ] as Vec2[]) {
            const splay = 1.18;
            mesh.taperedTube('deadwood', [x * splay, -0.2, z * splay], [x, floor + 1.1, z], [0.06, 0.05], 5);
        }
        mesh.box(wood, [-half - 0.05, floor, -half - 0.05], [half + 0.05, floor + 0.06, half + 0.05]);
        const rails = random.chance(0.75);
        const roofed = random.chance(0.75);
        for (const z of [-half, half])
            mesh.box(
                wood,
                [-half - 0.05, floor + 0.06, z - 0.02],
                [half + 0.05, floor + (rails ? 0.9 : 0.5), z + 0.02],
            );
        mesh.box(wood, [-half - 0.05, floor + 0.06, -half], [-half - 0.01, floor + (rails ? 0.9 : 0.5), half]);
        mesh.box(wood, [half + 0.01, floor + 0.06, -half], [half + 0.05, floor + (rails ? 0.9 : 0.5), half]);
        if (roofed)
            mesh.prism(
                wood,
                [
                    [-half - 0.25, -half - 0.25],
                    [half + 0.25, -half - 0.25],
                    [half + 0.25, half + 0.35],
                    [-half - 0.25, half + 0.35],
                ],
                [floor + 1.6, floor + 1.66],
            );
        addHighSeatFrame(context, { floor, half, wood, roofed });
        const foot = half + 1.2;
        if (random.chance(0.85)) addLadder(context, floor, half, foot);
        else mesh.tube('deadwood', [-0.25, 0, foot + 1.4], [0.25, 0.15, foot + 1.9], 0.03, 4);
        for (const [x, z] of [
            [-half * 1.18, -half * 1.18],
            [half * 1.18, -half * 1.18],
            [-half * 1.18, half * 1.18],
            [half * 1.18, half * 1.18],
        ] as Vec2[])
            context.addCircleCollider([x, z], 0.08);
    });

/** Stones lying loose on the forest floor, small and large, some sunk to their shoulders, now and then a flat one. */
export const addStones = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const stone: MaterialKey = random.chance(0.8) ? 'mossStone' : 'concrete';
        for (let each = random.integer(2, 6); each > 0; each--) {
            const size = random.range(0.05, 0.2);
            addLump(
                context,
                stone,
                [random.range(-0.4, 0.4), size * random.range(0.05, 0.3), random.range(-0.4, 0.4)],
                {
                    radii: [size * random.range(1, 1.6), size * random.range(0.5, 0.8), size],
                    facets: random.integer(1, 3),
                    detail: 1,
                    up: [random.range(-0.3, 0.3), 1, random.range(-0.3, 0.3)],
                    spin: random.range(0, Math.PI),
                },
            );
        }
        if (random.chance(0.2))
            mesh.orientedBox(stone, [0, 0.02, 0], [0.4, 0.05, 0.3], [0, random.range(0, 3), 0], 0.02);
        context.withDetail(
            'pebbles',
            () => {
                for (let pebble = context.random.integer(1, 3); pebble > 0; pebble--)
                    mesh.ellipsoid(
                        stone,
                        [context.random.range(-0.5, 0.5), 0.012, context.random.range(-0.5, 0.5)],
                        [0.03, 0.015, 0.025],
                        [0, 1, 0],
                        context.random.range(0, 3),
                        5,
                    );
                if (context.random.chance(0.5))
                    mesh.ellipsoid(
                        'fern',
                        [context.random.range(-0.3, 0.3), 0.01, context.random.range(-0.3, 0.3)],
                        [0.18, 0.02, 0.12],
                        [0, 1, 0],
                        0,
                        5,
                    );
            },
            true,
        );
    });

/** A scatter of fallen boughs, thin and grey, crossed over one another, with a drift of dead leaves. Nothing to stop anyone walking through. */
export const addBoughs = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const laid: { from: Vec3; to: Vec3 }[] = [];
        for (let bough = random.integer(2, 5); bough > 0; bough--) {
            const [x, z, angle, length] = [
                random.range(-0.3, 0.3),
                random.range(-0.3, 0.3),
                random.range(0, Math.PI),
                random.range(0.7, 1.8),
            ];
            const [dx, dz] = [Math.cos(angle) * length * 0.5, Math.sin(angle) * length * 0.5];
            const lift = random.range(0.03, 0.12);
            const from: Vec3 = [x - dx, lift, z - dz];
            const to: Vec3 = [x + dx, lift + random.range(0, 0.1), z + dz];
            mesh.taperedTube('deadwood', from, to, [0.03, 0.012], 4);
            laid.push({ from, to });
        }
        context.withDetail(
            'spurs',
            () => {
                for (const { from, to } of laid) {
                    const t = context.random.range(0.25, 0.7);
                    const at: Vec3 = [
                        from[0] + (to[0] - from[0]) * t,
                        from[1] + (to[1] - from[1]) * t,
                        from[2] + (to[2] - from[2]) * t,
                    ];
                    const side = context.random.pick([-1, 1]);
                    const reach = context.random.range(0.15, 0.3);
                    mesh.taperedTube(
                        'deadwood',
                        at,
                        [
                            at[0] - (to[2] - from[2]) * side * reach,
                            at[1] + 0.05,
                            at[2] + (to[0] - from[0]) * side * reach,
                        ],
                        [0.012, 0.004],
                        3,
                    );
                }
            },
            true,
        );
        if (random.chance(0.35))
            mesh.ellipsoid(
                random.pick(['leaf', 'foliageOlive'] as const),
                [0, 0.02, 0],
                [0.5, 0.025, 0.4],
                [0, 1, 0],
                random.range(0, 3),
                6,
            );
    });
