import { addNatural } from '../../design/overgrowth';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addBacklitPanel, type BacklitGlass } from '../elements/backlit';
import { addGlow } from '../elements/lighting';
import { addLimb, addLump, wanderingPath } from '../elements/nature';
import { addPaintedDoor, doorwayOnFace } from '../elements/paintedDoors';
import type { MeshBatcher } from '../MeshBatcher';

/**
 * What stands and lies in the woods beyond the trees: a ranger's hut, boardwalks and stepping stones, rings of
 * toadstools, a fallen giant, woodpiles, a charcoal burner's mound, a tent, reeds and signposts.
 */

/** Where a point `along` a roof slope of `slope` radians sits, `lift` above its face, from the slope's middle `centre`. */
const onSlope = (centre: Vec3, slope: number, along: number, lift = 0): Vec3 => [
    centre[0],
    centre[1] - Math.sin(slope) * along + Math.cos(slope) * lift,
    centre[2] + Math.cos(slope) * along + Math.sin(slope) * lift,
];

/** The strap hinges, latch and boards of a hut's door, its face at `front`. */
const drawHutDoorFittings = (mesh: MeshBatcher, front: number): void => {
    for (const y of [0.35, 1.45]) mesh.box('metalDark', [-0.4, y, front], [0.2, y + 0.03, front + 0.015]);
    mesh.tube('metalDark', [0.3, 0.9, front + 0.02], [0.3, 1.05, front + 0.02], 0.012, 4, true);
    for (const x of [-0.2, 0, 0.2]) mesh.box('darkPaint', [x - 0.003, 0.02, front], [x + 0.003, 1.82, front + 0.002]);
};

/**
 * What a ranger's hut has at its door and roof: a frame round the door, a sill and
 * muntins to its window, battens down both slopes, a cap and a collar on the stovepipe.
 */
const addHutFittings = (
    context: ChunkContext,
    { half, deep, pane }: { half: number; deep: number; pane: Vec3 },
): void => {
    const { mesh } = context;
    const front = deep + 0.14;
    mesh.box('deadwood', [-0.46, 0, front - 0.02], [-0.4, 1.92, front + 0.03]);
    mesh.box('deadwood', [0.4, 0, front - 0.02], [0.46, 1.92, front + 0.03]);
    mesh.box('deadwood', [-0.46, 1.85, front - 0.02], [0.46, 1.92, front + 0.03]);
    mesh.box('deadwood', [pane[0] - 0.47, pane[1] - 0.42, deep + 0.1], [pane[0] + 0.47, pane[1] - 0.36, deep + 0.28]);
    mesh.box(
        'deadwood',
        [pane[0] - 0.012, pane[1] - 0.28, deep + 0.15],
        [pane[0] + 0.012, pane[1] + 0.28, deep + 0.17],
    );
    mesh.box(
        'deadwood',
        [pane[0] - 0.33, pane[1] - 0.012, deep + 0.15],
        [pane[0] + 0.33, pane[1] + 0.012, deep + 0.17],
    );
    for (const x of [-0.5, 0.5])
        mesh.box(
            'deadwood',
            [pane[0] + x - 0.04, pane[1] - 0.3, deep + 0.1],
            [pane[0] + x + 0.04, pane[1] + 0.3, deep + 0.14],
        );
    const slope = Math.atan2(0.6, deep + 0.4);
    const reach = Math.hypot(deep + 0.4, 0.6);
    for (const side of [-1, 1])
        for (let batten = -3; batten <= 3; batten++) {
            const at = onSlope([0, 2.95, side * deep * 0.5], side * slope, (batten / 3.4) * (reach / 2) * side, 0.045);
            mesh.orientedBox('deadwood', at, [half * 2 + 0.7, 0.025, 0.04], [side * slope, 0, 0]);
        }
    mesh.cylinder('metalDark', [-half * 0.6, -deep * 0.2], 0.095, [2.5, 2.54], { segments: 8 });
    mesh.cylinder('metalDark', [-half * 0.6, -deep * 0.2], 0.1, [4.2, 4.24], { segments: 8, topRadius: 0.13 });
    mesh.cylinder('metalDark', [-half * 0.6, -deep * 0.2], 0.12, [4.24, 4.3], { segments: 8, topRadius: 0.02 });
};

/**
 * A ranger's hut `width` across along x, built of logs: a plank door, a stovepipe and a window that is dark, lit
 * by a lamp behind it, or (given a glass) a pane of the day itself.
 */
export const addRangerHut = (
    context: ChunkContext,
    placement: PropPlacement,
    width = 3.4,
    window: boolean | BacklitGlass = false,
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [half, deep] = [width / 2, random.range(1.2, 1.6)];
        const log: MaterialKey = random.pick(['bark', 'deadwood', 'woodPanel'] as const);
        for (let course = 0; course < 9; course++) {
            const y = 0.14 + course * 0.27;
            for (const z of [-deep, deep]) mesh.tube(log, [-half - 0.15, y, z], [half + 0.15, y, z], 0.14, 7);
            for (const x of [-half, half])
                mesh.tube(log, [x, y + 0.13, -deep - 0.15], [x, y + 0.13, deep + 0.15], 0.14, 7);
        }
        const ridge = 3.5;
        for (const side of [-1, 1])
            mesh.orientedBox(
                'deadwood',
                [0, 2.95, side * deep * 0.5],
                [width + 0.7, 0.07, Math.hypot(deep + 0.4, 0.6)],
                [side * Math.atan2(0.6, deep + 0.4), 0, 0],
            );
        mesh.tube('deadwood', [-half - 0.35, ridge - 0.35, 0], [half + 0.35, ridge - 0.35, 0], 0.07, 6);
        addPaintedDoor(context, doorwayOnFace([-0.4, 0.4], [0, 1.85], deep + 0.1), { style: 'plank' }, () => {
            mesh.box('darkPaint', [-0.4, 0, deep + 0.1], [0.4, 1.85, deep + 0.14]);
            mesh.box('metalRust', [0.3, 0.9, deep + 0.15], [0.36, 1, deep + 0.18]);
            drawHutDoorFittings(mesh, deep + 0.14);
        });
        const pane: Vec3 = [half * 0.55, 1.3, deep + 0.14];
        mesh.box('deadwood', [pane[0] - 0.4, pane[1] - 0.35, deep + 0.1], [pane[0] + 0.4, pane[1] + 0.35, deep + 0.13]);
        if (typeof window === 'string')
            addBacklitPanel(
                context,
                [pane[0] + 0.33, deep + 0.14],
                [pane[0] - 0.33, deep + 0.14],
                [pane[1] - 0.28, pane[1] + 0.28],
                {
                    glass: window,
                    strength: 0.6,
                },
            );
        else if (window)
            addGlow(context, 'lanternGlow', { lightPosition: [pane[0], pane[1], deep + 0.7], candela: 5 }, (slot) =>
                mesh.box(
                    slot,
                    [pane[0] - 0.33, pane[1] - 0.28, deep + 0.13],
                    [pane[0] + 0.33, pane[1] + 0.28, deep + 0.15],
                ),
            );
        else
            mesh.box(
                'glass',
                [pane[0] - 0.33, pane[1] - 0.28, deep + 0.13],
                [pane[0] + 0.33, pane[1] + 0.28, deep + 0.15],
            );
        mesh.cylinder('metalDark', [-half * 0.6, -deep * 0.2], 0.07, [2.6, 4.2], { segments: 8 });
        mesh.box('deadwood', [half - 0.5, 0, deep + 0.2], [half + 0.2, 0.5, deep + 0.6]);
        addHutFittings(context, { half, deep, pane });
        context.addBoxCollider({ x0: -half - 0.15, z0: -deep - 0.15, x1: half + 0.15, z1: deep + 0.15 });
    });

/** Flat stones across a stream from `from` to `to`, each a step apart, a few wet and a few tipped. */
export const addSteppingStones = (context: ChunkContext, from: Vec2, to: Vec2): void => {
    const { random } = context;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const count = Math.max(3, Math.round(length / 0.7));
    const laid: { at: Vec2; size: number }[] = [];
    for (let stone = 0; stone <= count; stone++) {
        const t = stone / count;
        const at: Vec2 = [
            from[0] + (to[0] - from[0]) * t + random.range(-0.1, 0.1),
            from[1] + (to[1] - from[1]) * t + random.range(-0.1, 0.1),
        ];
        if (random.chance(0.06)) continue;

        const size = random.range(0.28, 0.42);
        addLump(context, random.pick(['mossStone', 'concrete', 'sandstone'] as const), [at[0], 0.02, at[1]], {
            radii: [size, 0.09, size * random.range(0.7, 1)],
            roughness: 0.1,
            facets: 2,
            spin: random.range(0, 3),
            detail: 1,
        });
        laid.push({ at, size });
    }
    context.withDetail(
        'stepMoss',
        () => {
            const { mesh } = context;
            for (const { at, size } of laid) {
                if (context.random.chance(0.6))
                    mesh.ellipsoid(
                        'fern',
                        [at[0] + context.random.range(-0.1, 0.1), 0.095, at[1]],
                        [size * 0.5, 0.012, size * 0.4],
                        [0, 1, 0],
                        context.random.range(0, 3),
                        5,
                    );
                if (context.random.chance(0.4))
                    mesh.ellipsoid('fairYellow', [at[0] - 0.1, 0.1, at[1] + 0.08], [0.05, 0.01, 0.04], [0, 1, 0], 0, 5);
            }
        },
        true,
    );
};

/**
 * A boardwalk of grey planks on posts from `from` to `to`, `width` wide, following the ground up and down and
 * leaning with it, a handrail along one side now and then.
 */
export const addBoardwalk = (context: ChunkContext, from: Vec2, to: Vec2, width = 1.1): void => {
    const { mesh, random } = context;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [ux, uz] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
    const [nx, nz] = [-uz, ux];
    const rail = random.chance(0.4) ? random.pick([-1, 1]) : 0;
    const across = width / 2 - 0.05;
    const edgeOf = ([x, z]: Vec2, side: number): Vec2 => [x + nx * side * across, z + nz * side * across];
    const steps = Math.round(length / 0.16);
    for (let step = 0; step < steps; step++) {
        if (random.chance(0.03)) continue;

        const t = (step + 0.5) / steps;
        const centre: Vec2 = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
        const [left, right] = [-1, 1].map((side) => context.groundHeight(edgeOf(centre, side)));
        mesh.orientedBox(
            'plankOld',
            [centre[0], (left + right) / 2 + 0.09, centre[1]],
            [width, 0.04, 0.14],
            [0, Math.atan2(-ux, -uz) + random.range(-0.03, 0.03), Math.atan2(right - left, across * 2)],
        );
    }
    for (let post = 0; post * 1.6 <= length; post++) {
        const centre: Vec2 = [from[0] + ux * post * 1.6, from[1] + uz * post * 1.6];
        for (const side of [-1, 1]) {
            const [x, z] = edgeOf(centre, side);
            const y = context.groundHeight([x, z]);
            const top = y + 0.09 + (rail === side ? 0.9 : 0);
            mesh.cylinder('deadwood', [x, z], 0.05, [y - 0.4, top], { segments: 5 });
            mesh.cylinder('deadwood', [x, z], 0.056, [top, top + (rail === side ? 0.03 : 0.01)], {
                segments: 5,
                topRadius: 0.035,
            });
            if (post === 0) continue;

            const [px, pz] = [x - ux * 1.6, z - uz * 1.6];
            const before = context.groundHeight([px, pz]);
            const heights = rail === side ? [0.9, 0.5, 0.04] : [0.04];
            for (const height of heights)
                mesh.tube(
                    'deadwood',
                    [px, before + height, pz],
                    [x, y + height, z],
                    height > 0.8 ? 0.025 : height > 0.1 ? 0.02 : 0.03,
                    height > 0.1 ? 4 : 5,
                );
        }
    }
};

/** One toadstool of a ring, upright or fallen on its side, a white fleck on the cap if it is red. */
const drawRingToadstool = (
    context: ChunkContext,
    stool: { at: Vec2; height: number; cap: number; fallen: boolean },
    red: boolean,
): void => {
    const { mesh } = context;
    const { at, height, cap, fallen } = stool;
    const [x, z] = at;
    mesh.withFrame({ position: [x, z], turns: 0, pose: fallen ? { roll: 1.3 } : {} }, () => {
        mesh.cylinder('plasticWhite', [0, 0], 0.014, [-0.02, height], { topRadius: 0.02, segments: 5 });
        mesh.ellipsoid(red ? 'mushroomRed' : 'toadstool', [0, height, 0], [cap, cap * 0.5, cap], [0, 1, 0], 0, 7);
        if (red)
            mesh.ellipsoid(
                'plasticWhite',
                [cap * 0.3, height + cap * 0.4, 0],
                [cap * 0.15, cap * 0.1, cap * 0.15],
                [0, 1, 0],
                0,
                4,
            );
    });
};

/** The pale gills under the standing toadstools of a ring, and a few buttons in the grass inside it. */
const drawRingGillsDetails = (
    context: ChunkContext,
    placed: { at: Vec2; height: number; cap: number }[],
    radius: number,
): void => {
    const { mesh } = context;
    for (const { at, height, cap } of placed) {
        mesh.cylinder('plasticWhite', at, cap * 0.9, [height - 0.012, height], { segments: 7 });
    }
    for (let button = context.random.integer(2, 4); button > 0; button--) {
        const [angle, reach] = [context.random.range(0, Math.PI * 2), context.random.range(0.3, 0.9) * radius];
        mesh.ellipsoid(
            'toadstool',
            [Math.cos(angle) * reach, 0.02, Math.sin(angle) * reach],
            [0.025, 0.02, 0.025],
            [0, 1, 0],
            0,
            5,
        );
    }
};

/** A ring of toadstools `radius` across, the caps pale and wide, a few of them red, some fallen over. */
export const addMushroomRing = (context: ChunkContext, placement: PropPlacement, radius = 1.6): void =>
    context.withFrame(placement, () => {
        const { random } = context;
        const count = random.integer(9, 16);
        const red = random.chance(0.4);
        const placed: { at: Vec2; height: number; cap: number }[] = [];
        for (let stool = 0; stool < count; stool++) {
            const angle = (stool / count) * Math.PI * 2 + random.range(-0.1, 0.1);
            const [x, z] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
            const height = random.range(0.1, 0.34);
            const cap = random.range(0.07, 0.16);
            const fallen = random.chance(0.1);
            if (!fallen) placed.push({ at: [x, z], height, cap });
            drawRingToadstool(context, { at: [x, z], height, cap, fallen }, red);
        }
        context.withDetail('ringGills', () => drawRingGillsDetails(context, placed, radius), true);
    });

type GiantSize = { half: number; girth: number; bow: number };

/** The broken end of the great trunk, ringed in paler and darker wood. */
const drawGiantEnd = (context: ChunkContext, { half, girth, bow }: GiantSize): void => {
    const { mesh } = context;
    const end: Vec3 = [half + 0.005, girth * 0.4, bow * 0.6];
    const radius = girth * 0.42;
    mesh.ellipsoid('fairCream', end, [radius, 0.008, radius], [1, 0, 0], 0, 10);
    for (const fraction of [0.72, 0.45, 0.2])
        mesh.ellipsoid(
            'deadwood',
            [end[0] + 0.004, end[1], end[2]],
            [radius * fraction, 0.008, radius * fraction],
            [1, 0, 0],
            0,
            9,
        );
};

/** Strips of bark curling off the flanks of the great trunk. */
const drawGiantBarkStrips = (context: ChunkContext, { half, girth, bow }: GiantSize): void => {
    const { mesh, random } = context;
    for (let strip = random.integer(5, 8); strip > 0; strip--) {
        const x = random.range(-half, half) * 0.85;
        const t = (x / half + 1) / 2;
        const [middle, size] = [girth * (0.95 - 0.55 * t), girth * (1 - 0.55 * t)];
        const angle = random.range(-1.2, 1.2);
        mesh.ellipsoid(
            random.chance(0.5) ? 'fairCream' : 'deadwood',
            [
                x,
                middle + Math.cos(angle) * size * 0.93,
                bow * (1 - Math.abs(x / half)) * 0.9 + Math.sin(angle) * size * 0.93,
            ],
            [random.range(0.2, 0.5), 0.025, size * 0.25],
            [0, Math.cos(angle), Math.sin(angle)],
            0,
            6,
        );
    }
};

/** Clods and stones caught in the upturned root plate of the great trunk. */
const drawGiantRootClods = (context: ChunkContext, { half, girth }: GiantSize): void => {
    const { mesh, random } = context;
    for (let clod = random.integer(4, 7); clod > 0; clod--) {
        const [y, z] = [random.range(0.2, girth * 3), random.range(-girth * 1.5, girth * 1.5)];
        mesh.ellipsoid(
            random.chance(0.5) ? 'rootBank' : 'concrete',
            [-half - 0.2 - random.range(0.05, 0.3), y, z],
            [0.1, 0.1, 0.12],
            [0, 1, 0],
            random.range(0, 3),
            5,
        );
    }
    for (let stone = 0; stone < 3; stone++)
        mesh.ellipsoid(
            'mossStone',
            [-half - random.range(0, 1.4), 0.08, random.range(-girth * 2, girth * 2)],
            [0.2, 0.1, 0.15],
            [0, 1, 0],
            random.range(0, 3),
            5,
        );
};

/** The great trunk close to: its broken end ringed, bark curling off its flanks, stones and clods in the root plate. */
const addGiantDetail = (context: ChunkContext, size: GiantSize): void =>
    context.withDetail('giant', () => {
        drawGiantEnd(context, size);
        drawGiantBarkStrips(context, size);
        drawGiantRootClods(context, size);
    });

/** Roots tangled out of the root plate of the great fallen trunk. */
const drawGiantRoots = (context: ChunkContext, { half, girth }: GiantSize): void => {
    const { random } = context;
    for (let root = random.integer(7, 12); root > 0; root--) {
        const [y, z] = [random.range(0.3, girth * 3.2), random.range(-girth * 1.6, girth * 1.6)];
        addLimb(
            context,
            'bark',
            wanderingPath(
                context,
                [-half - 0.2, y, z],
                [-half - random.range(0.7, 1.5), y + random.range(-0.3, 0.7), z * 1.3],
                { steps: 2, wander: 0.2 },
            ),
            {
                radii: [0.09, 0.015],
                sides: 4,
                rings: 3,
            },
        );
    }
};

/** Broken limbs standing up from the great fallen trunk. */
const drawGiantLimbs = (context: ChunkContext, { half, girth, bow }: GiantSize): void => {
    const { random } = context;
    for (let limb = random.integer(2, 4); limb > 0; limb--) {
        const x = random.range(-half * 0.2, half * 0.9);
        const side = random.pick([-1, 1]);
        addLimb(
            context,
            'bark',
            wanderingPath(
                context,
                [x, girth * 1.2, bow * 0.6],
                [
                    x + random.range(-0.4, 0.4),
                    girth + random.range(0.8, 1.8),
                    side * random.range(0.8, 1.6) + bow * 0.6,
                ],
                { steps: 2, wander: 0.1 },
            ),
            {
                radii: [girth * 0.25, 0.02],
                sides: 5,
                rings: 4,
            },
        );
    }
};

/** A great tree that came down whole: the trunk as thick as a body, an upturned root plate taller than a man. */
export const addFallenGiant = (context: ChunkContext, placement: PropPlacement, length = 9): void =>
    addNatural(context, placement, 'lying', () => {
        const { mesh, random } = context;
        const girth = random.range(0.8, 1.1);
        const half = length / 2;
        const bow = random.range(-0.4, 0.4);
        addLimb(
            context,
            'bark',
            [
                [-half, girth * 0.95, 0],
                [-half * 0.3, girth * 0.9, bow * 0.5],
                [half * 0.4, girth * 0.7, bow],
                [half, girth * 0.4, bow * 0.6],
            ],
            { radii: [girth, girth * 0.45], gnarl: 0.14, sides: 9, rings: 9, caps: { start: true, end: true } },
        );
        // The root plate: a wall of earth and tangled roots standing on edge at the foot.
        addLump(context, 'rootBank', [-half - 0.2, girth * 1.5, 0], {
            radii: [0.3, girth * 2, girth * 1.9],
            roughness: 0.25,
            sag: 0.1,
            detail: 2,
        });
        drawGiantRoots(context, { half, girth, bow });
        drawGiantLimbs(context, { half, girth, bow });
        for (let shelf = random.integer(2, 5); shelf > 0; shelf--)
            mesh.ellipsoid(
                'toadstool',
                [random.range(-half, half) * 0.7, girth * 1.7, random.range(-girth, girth) * 0.7],
                [0.13, 0.04, 0.1],
                [0, 1, 0],
                0,
                6,
            );
        addLump(context, 'fern', [random.range(-half * 0.4, half * 0.4), girth * 1.8, bow * 0.6], {
            radii: [half * 0.4, 0.07, girth * 0.9],
            roughness: 0.3,
            sag: 0.2,
            detail: 1,
        });
        addGiantDetail(context, { half, girth, bow });
        context.addSegmentCollider([-half, 0], [half, bow], girth * 0.95);
        context.addCircleCollider([-half - 0.2, 0], girth * 1.6);
    });

/** Sticks and chips of split wood lying in front of a woodpile. */
const drawWoodpileKindling = (context: ChunkContext, half: number): void => {
    const { mesh } = context;
    for (let stick = context.random.integer(5, 9); stick > 0; stick--) {
        const [x, z, angle] = [
            context.random.range(-half, half),
            context.random.range(0.3, 0.38),
            context.random.range(0, Math.PI),
        ];
        const reach = context.random.range(0.1, 0.2);
        mesh.tube(
            'deadwood',
            [x - Math.cos(angle) * reach, 0.012, z - Math.sin(angle) * reach * 0.3],
            [x + Math.cos(angle) * reach, 0.016, z + Math.sin(angle) * reach * 0.3],
            0.012,
            4,
        );
    }
    for (let chip = context.random.integer(3, 6); chip > 0; chip--)
        mesh.ellipsoid(
            'fairCream',
            [context.random.range(-half, half), 0.01, context.random.range(0.31, 0.38)],
            [0.04, 0.008, 0.02],
            [0, 1, 0],
            context.random.range(0, 3),
            5,
        );
};

/** The rows of split logs of a woodpile, seen end-on. */
const drawWoodpileLogs = (context: ChunkContext, length: number, rows: number): void => {
    const { mesh, random } = context;
    const half = length / 2;
    for (let row = 0; row < rows; row++) {
        const count = Math.floor((length - row * 0.2) / 0.22);
        for (let log = 0; log < count; log++) {
            if (random.chance(0.05)) continue;

            const x = -half + row * 0.1 + 0.11 + log * 0.22;
            mesh.tube(
                random.chance(0.2) ? 'deadwood' : 'bark',
                [x, 0.1 + row * 0.19, -0.3],
                [x + random.range(-0.01, 0.01), 0.1 + row * 0.19, 0.3],
                0.1,
                6,
                true,
            );
        }
    }
};

/** A stack of split logs end-on, a lean-to of boards over it now and then, the bottom rows green with moss. */
export const addWoodpile = (context: ChunkContext, placement: PropPlacement, length = 2.4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const rows = random.integer(3, 5);
        const roofed = random.chance(0.45);
        drawWoodpileLogs(context, length, rows);
        for (const x of [-half - 0.05, half + 0.05])
            mesh.box('deadwood', [x - 0.04, 0, -0.34], [x + 0.04, rows * 0.19 + 0.15, -0.28]);
        if (roofed) {
            mesh.orientedBox('corrugatedRust', [0, rows * 0.19 + 0.55, 0], [length + 0.4, 0.03, 1.1], [0.3, 0, 0]);
            for (const x of [-half, half]) mesh.tube('deadwood', [x, 0, 0.55], [x, rows * 0.19 + 0.6, 0.55], 0.04, 5);
        }
        context.withDetail('kindling', () => drawWoodpileKindling(context, half), true);
        for (const x of [-half - 0.05, half + 0.05])
            mesh.cylinder('deadwood', [x, -0.31], 0.045, [rows * 0.19 + 0.15, rows * 0.19 + 0.18], { segments: 5 });
        for (let wrap = 0; wrap < 2; wrap++)
            mesh.tube(
                'rope',
                [-half - 0.05, 0.1 + wrap * rows * 0.1, -0.325],
                [half + 0.05, 0.1 + wrap * rows * 0.1 + 0.02, -0.325],
                0.006,
                3,
            );
        if (roofed)
            for (let rib = 0; rib < Math.floor(length / 0.25); rib++)
                mesh.orientedBox(
                    'metalRust',
                    [-half + 0.1 + rib * 0.25, rows * 0.19 + 0.58, 0],
                    [0.04, 0.012, 1.1],
                    [0.3, 0, 0],
                );
        context.addBoxCollider({ x0: -half - 0.1, z0: -0.4, x1: half + 0.1, z1: roofed ? 0.6 : 0.4 });
    });

/** Dark vents on the flank of a charcoal mound and tufts of turf growing over it. */
const drawMoundDetails = (context: ChunkContext, radius: number): void => {
    const { mesh } = context;
    for (let vent = 0; vent < 3; vent++) {
        const angle = context.random.range(0, Math.PI * 2);
        const d = radius * 0.88;
        const y = radius * 0.1 + radius * 0.75 * Math.sqrt(1 - 0.88 * 0.88) * 0.95;
        mesh.ellipsoid(
            'darkPaint',
            [Math.cos(angle) * d, y, Math.sin(angle) * d],
            [0.08, 0.03, 0.06],
            [Math.cos(angle), 0.6, Math.sin(angle)],
            0,
            5,
        );
    }
    for (let sod = 0; sod < 14; sod++) {
        const [angle, reach] = [context.random.range(0, Math.PI * 2), context.random.range(0.2, 0.95)];
        const y = radius * 0.1 + radius * 0.75 * Math.sqrt(1 - reach * reach);
        const [x, z] = [Math.cos(angle) * radius * reach, Math.sin(angle) * radius * reach];
        mesh.tube(
            'cropGreen',
            [x, y - 0.02, z],
            [x + context.random.range(-0.04, 0.04), y + 0.12, z + context.random.range(-0.04, 0.04)],
            0.008,
            3,
        );
    }
};

/** A charcoal burner's mound: a dome of turf and earth, a chimney of stones on top, a blackened ring round its foot. */
export const addCharcoalMound = (context: ChunkContext, placement: PropPlacement, radius = 1.8): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.disc('darkPaint', [0, 0], [radius * 0.8, radius * 1.6], 0.012);
        addLump(context, 'peat', [0, radius * 0.1, 0], {
            radii: [radius, radius * 0.75, radius],
            roughness: 0.1,
            detail: 2,
        });
        for (let stone = 0; stone < 6; stone++) {
            const angle = (stone / 6) * Math.PI * 2;
            mesh.sphere('mossStone', [Math.cos(angle) * 0.18, radius * 0.8, Math.sin(angle) * 0.18], 0.1, 5);
        }
        for (let pole = random.integer(3, 6); pole > 0; pole--) {
            const angle = random.range(0, Math.PI * 2);
            mesh.tube(
                'deadwood',
                [Math.cos(angle) * radius * 1.15, 0, Math.sin(angle) * radius * 1.15],
                [Math.cos(angle) * radius * 0.5, radius * 0.7, Math.sin(angle) * radius * 0.5],
                0.04,
                5,
            );
        }
        context.withDetail('mound', () => drawMoundDetails(context, radius), true);
        for (let stone = 0; stone < 8; stone++) {
            const angle = (stone / 8) * Math.PI * 2;
            mesh.ellipsoid(
                'mossStone',
                [Math.cos(angle) * radius * 1.08, 0.05, Math.sin(angle) * radius * 1.08],
                [0.16, 0.08, 0.12],
                [0, 1, 0],
                angle,
                5,
            );
        }
        context.addCircleCollider([0, 0], radius * 0.9);
    });

type TentSize = { length: number; half: number; height: number };

/** Guy ropes, pegs and tent-peg hooks around a ridge tent. */
const drawTentPegs = (context: ChunkContext, { length, half, height }: TentSize): void => {
    const { mesh } = context;
    for (const end of [-1, 1]) {
        const peg: Vec3 = [end * (length / 2 + 1), 0, 0];
        mesh.tube('rope', [end * (length / 2 + 0.02), height, 0], [peg[0], 0.12, 0], 0.007, 3);
        mesh.taperedTube('deadwood', [peg[0], 0.2, 0], [peg[0] - end * 0.06, -0.04, 0], [0.014, 0.008], 4);
        mesh.cylinder('metalDark', [end * (length / 2 + 0.7), 0], 0.012, [0.07, 0.1], {
            segments: 5,
            topRadius: 0.02,
        });
    }
    for (const side of [-1, 1])
        for (let peg = 0; peg <= 4; peg++) {
            const x = -length / 2 + 0.15 + (peg / 4) * (length - 0.3);
            const foot = half + 0.02;
            mesh.taperedTube('deadwood', [x, 0.1, side * foot], [x, -0.03, side * (foot + 0.06)], [0.012, 0.007], 4);
            mesh.box('rope', [x - 0.012, 0.01, side * (foot - 0.1)], [x + 0.012, 0.025, side * foot]);
        }
};

/** Seams stitched along the canvas of a ridge tent and a patch on one side now and then. */
const drawTentSeams = (context: ChunkContext, { length, half, height }: TentSize): void => {
    const { mesh } = context;
    const slope = Math.atan2(height, half);
    for (const side of [-1, 1]) {
        const centre: Vec3 = [0, height / 2, side * half * 0.5];
        const reach = Math.hypot(half, height);
        for (let panel = 1; panel < 4; panel++)
            mesh.orientedBox(
                'darkPaint',
                [-length / 2 + (panel / 4) * length, centre[1] + 0.008, centre[2]],
                [0.012, 0.004, reach],
                [side * slope, 0, 0],
            );
        if (context.random.chance(0.6))
            mesh.orientedBox(
                context.random.pick(['fairCanvasRed', 'fairCanvasBlue'] as const),
                [context.random.range(-0.6, 0.6), centre[1] + 0.012, centre[2]],
                [0.4, 0.006, 0.3],
                [side * slope, 0, 0],
            );
    }
};

/** A little ridge tent of faded canvas, its front flap tied back, a blanket roll and a kettle by the door. */
export const addForestTent = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const canvas: MaterialKey = random.pick(['fairCanvas', 'fairCanvasRed', 'fairCanvasBlue', 'linen'] as const);
        const [length, half, height] = [random.range(2, 2.6), 0.95, random.range(1.1, 1.4)];
        for (const side of [-1, 1]) {
            const angle = Math.atan2(height, half);
            mesh.orientedBox(
                canvas,
                [0, height / 2, side * half * 0.5],
                [length, 0.012, Math.hypot(half, height)],
                [side * angle, 0, 0],
            );
        }
        mesh.tube('deadwood', [0, 0, -length / 2 - 0.02], [0, height, -length / 2 - 0.02], 0.02, 4);
        mesh.tube('deadwood', [-length / 2, height, 0], [length / 2, height, 0], 0.02, 4);
        mesh.box('darkPaint', [-length / 2 - 0.01, 0, -0.55], [-length / 2 + 0.01, height - 0.1, 0.55]);
        mesh.tube('rope', [0.1, 0.05, half + 0.25], [length / 2, 0.05, half + 0.3], 0.01, 3);
        mesh.tube('linen', [length / 2 + 0.3, 0.12, -0.5], [length / 2 + 0.3, 0.12, 0.2], 0.12, 7, true);
        mesh.cylinder('metalDark', [length / 2 + 0.55, 0.5], 0.09, [0, 0.16], { topRadius: 0.07, segments: 7 });
        drawTentPegs(context, { length, half, height });
        context.withDetail('tentSeams', () => drawTentSeams(context, { length, half, height }));
        context.addBoxCollider({ x0: -length / 2, z0: -half, x1: length / 2, z1: half });
    });

/** A clump of reeds or cotton-grass: stiff stems with brown heads or white tufts, standing in a bog or on a bank. */
export const addReeds = (context: ChunkContext, placement: PropPlacement): void =>
    addNatural(context, placement, 'plant', () => {
        const { mesh, random } = context;
        context.addEmitter('reeds', [0, 0.3, 0]);
        const cotton = random.chance(0.3);
        for (let stem = random.integer(8, 16); stem > 0; stem--) {
            const [x, z] = [random.range(-0.3, 0.3), random.range(-0.3, 0.3)];
            const top = random.range(0.7, 1.5);
            const lean: Vec2 = [random.range(-0.2, 0.2), random.range(-0.2, 0.2)];
            mesh.tube('cropGreen', [x, 0, z], [x + lean[0], top, z + lean[1]], 0.007, 3);
            if (cotton) mesh.sphere('plasticWhite', [x + lean[0], top, z + lean[1]], 0.035, 4);
            else if (random.chance(0.6))
                mesh.tube(
                    'peat',
                    [x + lean[0], top - 0.1, z + lean[1]],
                    [x + lean[0], top + 0.08, z + lean[1]],
                    0.02,
                    4,
                );
        }
        context.withDetail(
            'blades',
            () => {
                for (let blade = context.random.integer(5, 9); blade > 0; blade--) {
                    const [angle, length] = [context.random.range(0, Math.PI * 2), context.random.range(0.5, 1.1)];
                    const [x, z] = [context.random.range(-0.2, 0.2), context.random.range(-0.2, 0.2)];
                    mesh.taperedTube(
                        'cropGreen',
                        [x, 0, z],
                        [x + Math.cos(angle) * length * 0.35, length, z + Math.sin(angle) * length * 0.35],
                        [0.012, 0.002],
                        3,
                    );
                }
            },
            true,
        );
    });

/** One arm of a forest signpost at height `y`, bolted on and marked with a ring, bars or a triangle. */
const drawSignpostArm = (context: ChunkContext, y: number): void => {
    const { mesh, random } = context;
    mesh.roundedBox('woodPanel', [0.05, y - 0.1, -0.015], [0.95, y + 0.1, 0.015], 0.01, 1);
    mesh.tube('woodPanel', [0.95, y, 0], [1.1, y, 0], 0.09, 3);
    context.withDetail(
        'armBolts',
        () => {
            for (const dy of [-0.05, 0.05])
                mesh.tube('metalDark', [0.09, y + dy, 0.01], [0.09, y + dy, 0.03], 0.008, 4, true);
            mesh.box('deadwood', [0.05, y - 0.11, -0.02], [0.95, y - 0.1, 0.02]);
        },
        true,
    );
    const mark = random.weighted({ ring: 2, bars: 2, triangle: 1 });
    if (mark === 'ring') mesh.torus('plasticWhite', [0.5, y, 0.02], 0.06, 0.012, { axis: 'z' });
    else if (mark === 'bars')
        for (const x of [0.35, 0.5, 0.65])
            mesh.box('plasticWhite', [x - 0.015, y - 0.07, 0.016], [x + 0.015, y + 0.07, 0.02]);
    else
        mesh.extrudeSide(
            'plasticWhite',
            [
                [-0.06, y - 0.06],
                [0.06, y - 0.06],
                [0, y + 0.07],
            ],
            [0.49, 0.51],
        );
};

/** Mossy stones round the foot of a forest signpost. */
const drawSignFootStones = (context: ChunkContext): void => {
    const { mesh } = context;
    for (let stone = 0; stone < 4; stone++) {
        const angle = (stone / 4) * Math.PI * 2 + context.random.range(0, 1);
        mesh.ellipsoid(
            'mossStone',
            [Math.cos(angle) * 0.14, 0.03, Math.sin(angle) * 0.14],
            [0.08, 0.05, 0.07],
            [0, 1, 0],
            angle,
            5,
        );
    }
};

/** A signpost whose arms point three ways and carry only marks: rings, bars, a triangle, a hand. */
export const addForestSignpost = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const height = random.range(2, 2.6);
        mesh.box('deadwood', [-0.07, -0.3, -0.07], [0.07, height, 0.07]);
        const arms = random.integer(2, 4);
        for (let arm = 0; arm < arms; arm++) {
            const yaw = random.range(0, Math.PI * 2);
            const y = height - 0.25 - arm * 0.3;
            mesh.withFrame({ position: [0, 0], turns: 0, pose: { yaw } }, () => drawSignpostArm(context, y));
        }
        mesh.cylinder('deadwood', [0, 0], 0.1, [height, height + 0.1], { segments: 4, topRadius: 0.0 });
        mesh.box('metalDark', [-0.075, height - 0.02, -0.075], [0.075, height, 0.075]);
        context.withDetail('signFoot', () => drawSignFootStones(context), true);
        context.addCircleCollider([0, 0], 0.1);
    });

/** The slit frame, board seams, corner posts and leg braces of a hunter's hide. */
const drawHideBoarding = (context: ChunkContext, half: number, deep: number): void => {
    const { mesh } = context;
    for (const [x0, x1] of [
        [-half * 0.6, -half * 0.6 + 0.04],
        [half * 0.6 - 0.04, half * 0.6],
    ])
        mesh.box('deadwood', [x0, 1.18, deep], [x1, 1.32, deep + 0.03]);
    mesh.box('deadwood', [-half * 0.6, 1.3, deep], [half * 0.6, 1.33, deep + 0.03]);
    mesh.box('deadwood', [-half * 0.6, 1.17, deep], [half * 0.6, 1.2, deep + 0.03]);
    for (let board = 1; board < 7; board++) {
        const x = -half + (board / 7) * half * 2;
        mesh.box('darkPaint', [x - 0.004, 0.5, deep], [x + 0.004, 1.7, deep + 0.006]);
        mesh.box('darkPaint', [x - 0.004, 0.5, -deep - 0.006], [x + 0.004, 1.7, -deep]);
    }
    for (const side of [-1, 1]) {
        mesh.box('deadwood', [side * half - 0.03, 0.5, -deep], [side * half + 0.03, 1.7, -deep + 0.06]);
        mesh.box('deadwood', [side * half - 0.03, 0.5, deep - 0.06], [side * half + 0.03, 1.7, deep]);
    }
    for (const x of [-half, half])
        for (const z of [-deep, deep])
            mesh.tube('deadwood', [x, 0.5, z], [x * 0.6, 0.15, z * 0.6 + (z > 0 ? 0.1 : -0.1)], 0.02, 4);
};

/** Ivy hanging down the boards of a hunter's hide. */
const drawHideIvy = (context: ChunkContext, half: number, deep: number): void => {
    const { mesh } = context;
    for (let strand = context.random.integer(5, 9); strand > 0; strand--) {
        const [x, reach] = [context.random.range(-half, half), context.random.range(0.4, 1.1)];
        const z = context.random.chance(0.5) ? deep + 0.015 : -deep - 0.015;
        mesh.tube('foliageOlive', [x, 1.7, z], [x + context.random.range(-0.1, 0.1), 1.7 - reach, z], 0.01, 3);
        mesh.ellipsoid(
            'foliageOlive',
            [x, 1.7 - reach * 0.6, z],
            [0.06, 0.04, 0.012],
            [0, 1, 0],
            context.random.range(0, 3),
            5,
        );
    }
};

/** A hunter's hide: a low box of boards on short legs with a slit to look through, grown over with ivy. */
export const addHunterHide = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [half, deep] = [random.range(0.8, 1.1), 0.7];
        for (const x of [-half, half])
            for (const z of [-deep, deep]) mesh.box('deadwood', [x - 0.05, 0, z - 0.05], [x + 0.05, 0.5, z + 0.05]);
        mesh.box('woodPanel', [-half, 0.5, -deep], [half, 1.7, deep], ['bottom', 'top']);
        mesh.box('darkPaint', [-half * 0.6, 1.2, deep], [half * 0.6, 1.3, deep + 0.02]);
        mesh.orientedBox(
            'deadwood',
            [0, 1.8, 0],
            [half * 2 + 0.3, 0.06, deep * 2 + 0.3],
            [0, 0, random.range(-0.05, 0.05)],
        );
        mesh.box('deadwood', [-0.3, 0, deep + 0.1], [0.3, 0.5, deep + 0.4]);
        addLump(context, 'fern', [random.range(-half, half) * 0.5, 1.75, 0], {
            radii: [half * 0.8, 0.15, deep * 0.9],
            roughness: 0.3,
            sag: 0.2,
            detail: 1,
        });
        drawHideBoarding(context, half, deep);
        context.withDetail('ivy', () => drawHideIvy(context, half, deep), true);
        context.addBoxCollider({ x0: -half, z0: -deep, x1: half, z1: deep + 0.4 });
    });
