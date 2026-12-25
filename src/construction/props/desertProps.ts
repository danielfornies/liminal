import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addBacklitPanel, type BacklitGlass } from '../elements/backlit';
import { addLimb, trunkFoot, wanderingPath } from '../elements/nature';
import { addPaintedDoor, doorwayOnFace } from '../elements/paintedDoors';
import { wayAlong } from '../elements/wayOn';

/**
 * What lies in the desert: palms at a spring, a water tower rusting on its legs, a motel with its sign,
 * pillars of eroded rock, cacti, the ribs of something large, and salt.
 */

/** A point `t` of the way along a path, by its points. */
const alongPath = (path: readonly Vec3[], t: number): Vec3 => {
    const scaled = t * (path.length - 1);
    const index = Math.min(path.length - 2, Math.floor(scaled));
    const [a, b] = [path[index], path[index + 1]];
    const f = scaled - index;
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
};

/** The stubs of fallen fronds in a collar under a palm's crown, dead fronds hanging and a few dates. */
const drawPalmCrownDetails = (context: ChunkContext, top: Vec3): void => {
    const { mesh } = context;
    for (let base = 0; base < 10; base++) {
        const angle = (base / 10) * Math.PI * 2 + context.random.range(-0.15, 0.15);
        const [c, s] = [Math.cos(angle), Math.sin(angle)];
        mesh.taperedTube(
            'deadwood',
            [top[0] + c * 0.08, top[1] - 0.35, top[2] + s * 0.08],
            [top[0] + c * 0.3, top[1] - 0.1, top[2] + s * 0.3],
            [0.03, 0.045],
            4,
        );
    }
    for (let hanging = context.random.integer(2, 4); hanging > 0; hanging--) {
        const angle = context.random.range(0, Math.PI * 2);
        const [c, s] = [Math.cos(angle), Math.sin(angle)];
        const from: Vec3 = [top[0] + c * 0.2, top[1] - 0.25, top[2] + s * 0.2];
        const to: Vec3 = [top[0] + c * 0.5, top[1] - context.random.range(1, 1.7), top[2] + s * 0.5];
        mesh.taperedTube('deadwood', from, to, [0.025, 0.01], 4);
        mesh.ellipsoid(
            'deadwood',
            [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2],
            [0.08, Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) / 2, 0.006],
            [to[0] - from[0], to[1] - from[1], to[2] - from[2]],
            0,
            5,
        );
    }
    for (let date = 0; date < 5; date++) {
        const angle = context.random.range(0, Math.PI * 2);
        mesh.ellipsoid(
            'pumpkin',
            [top[0] + Math.cos(angle) * 0.2, top[1] - 0.45, top[2] + Math.sin(angle) * 0.2],
            [0.03, 0.05, 0.03],
            [0, 1, 0],
            0,
            4,
        );
    }
};

/**
 * What a palm's trunk and crown show close to: a ring of scars where each old frond fell, the stubs of
 * frond bases in a collar under the crown, and dead fronds hanging down the trunk.
 */
const addPalmFittings = (context: ChunkContext, trunk: readonly Vec3[], top: Vec3): void => {
    const { mesh } = context;
    for (let ring = 1; ring < 12; ring++) {
        const t = ring / 12.5;
        const [x, y, z] = alongPath(trunk, t);
        const radius = (0.22 - 0.09 * t) * (1 + 0.5 * Math.exp(-t * 12));
        mesh.lathe(
            'bark',
            [x, y, z],
            [
                [radius, -0.02],
                [radius * 1.07, 0],
                [radius, 0.02],
            ],
            8,
        );
    }
    context.withDetail('crown', () => drawPalmCrownDetails(context, top), true);
};

/** How many pairs of leaflets hang from a palm's frond. */
const leafletPairs = 18;

/**
 * One frond of a palm: a rib that rises out of the crown and arches over, with narrow leaflets hanging from both sides
 * of it, longest along its middle.
 */
const drawPalmFrond = (
    context: ChunkContext,
    top: Vec3,
    { angle, length, droop, dead }: { angle: number; length: number; droop: number; dead: boolean },
): void => {
    const { mesh } = context;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const along = (t: number): Vec3 => {
        const out = length * t * (1 - 0.12 * droop * t);
        const rise = length * (0.95 * t - (1.15 + droop * 0.45) * t * t);
        return [top[0] + c * out, top[1] + rise, top[2] + s * out];
    };
    const ribs = 5;
    for (let rib = 0; rib < ribs; rib++)
        mesh.taperedTube(
            'deadwood',
            along(rib / ribs),
            along((rib + 1) / ribs),
            [0.028 - rib * 0.005, 0.023 - rib * 0.005],
            4,
        );
    const leaf: MaterialKey = dead ? 'palmFrondDry' : 'palmFrond';
    for (let pair = 0; pair < leafletPairs; pair++) {
        const t = 0.1 + (0.9 * pair) / leafletPairs;
        const from = along(t);
        const to = along(Math.min(1, t + 0.05));
        const reach = length * 0.27 * Math.sin(Math.PI * (0.16 + 0.76 * t));
        const hang = reach * (dead ? 0.95 : 0.45 + 0.2 * t);
        for (const side of [-1, 1]) {
            const tip: Vec3 = [
                from[0] - s * side * reach + c * reach * 0.45,
                from[1] - hang,
                from[2] + c * side * reach + s * reach * 0.45,
            ];
            mesh.triangle(leaf, [from, to, tip], [-s * side * 0.45, 0.89, c * side * 0.45]);
        }
    }
};

/** A palm: a curved ringed trunk and a crown of arching fronds, its dead ones hanging down. */
export const addPalm = (context: ChunkContext, placement: PropPlacement, height = 5.5): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const lean: Vec2 = [random.range(-0.9, 0.9), random.range(-0.9, 0.9)];
        const top: Vec3 = [lean[0], height, lean[1]];
        const trunk = wanderingPath(context, trunkFoot(context, 0.33, 0.2), top, { steps: 3, wander: 0.04 });
        addLimb(context, 'bark', trunk, { radii: [0.22, 0.13], flare: 0.5, gnarl: 0.05, sides: 8, rings: 8 });
        const fronds = random.integer(8, 12);
        for (let frond = 0; frond < fronds; frond++) {
            const angle = (frond / fronds) * Math.PI * 2 + random.range(-0.2, 0.2);
            const dead = random.chance(0.15);
            const droop = dead ? random.range(1.1, 1.5) : random.range(-0.2, 0.9);
            const length = random.range(2.3, 3.4);
            drawPalmFrond(context, top, { angle, length, droop, dead });
        }
        addPalmFittings(context, trunk, top);
        for (let date = random.integer(0, 5); date > 0; date--)
            mesh.sphere(
                'pumpkin',
                [top[0] + random.range(-0.2, 0.2), top[1] - 0.2, top[2] + random.range(-0.2, 0.2)],
                0.05,
                5,
            );
        context.addCircleCollider([0, 0], 0.25);
    });

/** The spines and fruit on a prickly pear's pads. */
const drawPricklyPearDetails = (context: ChunkContext): void => {
    const { mesh } = context;
    for (let spine = 0; spine < 14; spine++) {
        const [x, y, z] = [
            context.random.range(-0.3, 0.3),
            context.random.range(0.2, 1.2),
            context.random.range(-0.05, 0.05),
        ];
        mesh.tube('plasticWhite', [x, y, z + 0.035], [x, y + 0.03, z + 0.06], 0.004, 3);
    }
    for (let fruit = 0; fruit < 2; fruit++)
        mesh.ellipsoid(
            'fairRed',
            [context.random.range(-0.2, 0.2), context.random.range(0.5, 1.2), 0.03],
            [0.04, 0.06, 0.04],
            [0, 1, 0],
            0,
            5,
        );
};

/** A prickly pear: a chain of flat green pads climbing and leaning, spined and fruiting. */
const drawPricklyPear = (context: ChunkContext): void => {
    const { mesh, random } = context;
    for (let pad = 0, pads = random.integer(3, 7), at: Vec3 = [0, 0.2, 0]; pad < pads; pad++) {
        mesh.ellipsoid('cropGreen', [at[0], at[1], at[2]], [0.22, 0.28, 0.04], [0, 1, 0], random.range(0, 3), 7);
        at = [at[0] + random.range(-0.25, 0.25), at[1] + random.range(0.2, 0.35), at[2] + random.range(-0.05, 0.05)];
    }
    context.withDetail('pricklyPear', () => drawPricklyPearDetails(context), true);
};

/** The ribs of a saguaro, a few spines in rings and a yellow flower on its top. */
const drawSaguaroDetails = (context: ChunkContext, height: number): void => {
    const { mesh } = context;
    for (let rib = 0; rib < 8; rib++) {
        const angle = (rib / 8) * Math.PI * 2;
        const [c, s] = [Math.cos(angle), Math.sin(angle)];
        mesh.taperedTube('cropGreen', [c * 0.205, 0.05, s * 0.205], [c * 0.155, height, s * 0.155], [0.03, 0.025], 4);
    }
    for (let ring = 0; ring < 7; ring++) {
        const y = context.random.range(0.5, height - 0.1);
        const angle = context.random.range(0, Math.PI * 2);
        const radius = 0.22 - (0.05 * y) / height;
        for (let spine = 0; spine < 3; spine++)
            mesh.tube(
                'plasticWhite',
                [Math.cos(angle) * radius, y + spine * 0.02, Math.sin(angle) * radius],
                [Math.cos(angle) * (radius + 0.05), y + spine * 0.02 - 0.015, Math.sin(angle) * (radius + 0.05)],
                0.004,
                3,
            );
    }
    mesh.ellipsoid('fairYellow', [0.05, height + 0.15, 0], [0.07, 0.04, 0.07], [0, 1, 0], 0, 5);
};

/** A saguaro or a prickly pear: ribbed green arms rising off a trunk, or a stack of flat pads. */
export const addCactus = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        if (random.chance(0.35)) {
            drawPricklyPear(context);
            context.addCircleCollider([0, 0], 0.3);
            return;
        }
        const height = random.range(2.2, 4.2);
        mesh.cylinder('cropGreen', [0, 0], 0.22, [0, height], { topRadius: 0.17, segments: 10 });
        mesh.sphere('cropGreen', [0, height, 0], 0.17, 8);
        for (let arm = random.integer(0, 3); arm > 0; arm--) {
            const [side, y] = [random.pick([-1, 1]), random.range(0.9, height * 0.65)];
            const rise = random.range(0.7, 1.4);
            mesh.tube('cropGreen', [0, y, 0], [side * 0.55, y + 0.1, 0], 0.11, 8);
            mesh.tube('cropGreen', [side * 0.55, y + 0.1, 0], [side * 0.55, y + rise, 0], 0.11, 8);
            mesh.sphere('cropGreen', [side * 0.55, y + 0.1, 0], 0.11, 6);
            mesh.sphere('cropGreen', [side * 0.55, y + rise, 0], 0.11, 6);
        }
        context.withDetail('ribs', () => drawSaguaroDetails(context, height), true);
        context.addCircleCollider([0, 0], 0.35);
    });

/** What a water tower has besides its tank and legs: a catwalk with its rail, riveted seams, a hatch and a vent on the roof, gussets and footings. */
const addTowerFittings = (
    context: ChunkContext,
    { steel, leg, height, radius }: { steel: MaterialKey; leg: number; height: number; radius: number },
): void => {
    const { mesh } = context;
    const walk = height + 0.05;
    mesh.disc('metalDark', [0, 0], [radius, radius + 0.4], walk);
    mesh.disc('metalDark', [0, 0], [radius, radius + 0.4], walk - 0.03, 'down');
    const posts = 12;
    for (let post = 0; post < posts; post++) {
        const [a, b] = [(post / posts) * Math.PI * 2, ((post + 1) / posts) * Math.PI * 2];
        const [from, to]: [Vec3, Vec3] = [
            [Math.cos(a) * (radius + 0.37), walk, Math.sin(a) * (radius + 0.37)],
            [Math.cos(b) * (radius + 0.37), walk, Math.sin(b) * (radius + 0.37)],
        ];
        mesh.tube(steel, from, [from[0], walk + 1, from[2]], 0.015, 4);
        mesh.tube(steel, [from[0], walk + 1, from[2]], [to[0], walk + 1, to[2]], 0.014, 4);
        mesh.tube(steel, [from[0], walk + 0.5, from[2]], [to[0], walk + 0.5, to[2]], 0.01, 3);
    }
    for (let seam = 0; seam < 10; seam++) {
        const angle = (seam / 10) * Math.PI * 2;
        mesh.orientedBox(
            'metalDark',
            [Math.cos(angle) * (radius + 0.015), height + 1.3, Math.sin(angle) * (radius + 0.015)],
            [0.04, 2.1, 0.02],
            [0, -angle - Math.PI / 2, 0],
        );
    }
    mesh.cylinder('metalDark', [0.5, 0.3], 0.3, [height + 2.2 + 0.6, height + 2.2 + 0.65], { segments: 10 });
    mesh.tube('metalDark', [-0.4, height + 2.2 + 0.55, 0], [-0.4, height + 2.2 + 0.9, 0], 0.07, 6, true);
    mesh.cylinder('metalDark', [-0.4, 0], 0.1, [height + 2.2 + 0.88, height + 2.2 + 0.94], {
        segments: 6,
        topRadius: 0.0,
    });
    for (const [sx, sz] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
    ]) {
        mesh.box(
            'metalDark',
            [sx * leg * 0.8 - 0.12, height - 0.05, sz * leg * 0.8 - 0.12],
            [sx * leg * 0.8 + 0.12, height, sz * leg * 0.8 + 0.12],
        );
        mesh.box('metalDark', [sx * leg - 0.14, 0.3, sz * leg - 0.14], [sx * leg + 0.14, 0.33, sz * leg + 0.14]);
    }
};

/** The tank of a water tower with its domed top, funnel bottom, down pipe and hoops. */
const drawTowerTank = (context: ChunkContext, height: number, radius: number): void => {
    const { mesh } = context;
    mesh.cylinder('rustedTank', [0, 0], radius, [height, height + 2.2], { segments: 18 });
    mesh.lathe(
        'rustedTank',
        [0, height + 2.2, 0],
        [
            [radius, 0],
            [radius * 0.7, 0.35],
            [0.25, 0.65],
            [0, 0.65],
        ],
        18,
    );
    mesh.lathe(
        'rustedTank',
        [0, height, 0],
        [
            [radius, 0],
            [radius * 0.6, -0.4],
            [0.2, -0.6],
            [0, -0.6],
        ],
        18,
    );
    mesh.tube('metalDark', [0, height - 0.5, 0], [0, 0.4, 0], 0.12, 8);
    for (const y of [height + 0.5, height + 1.3, height + 1.9])
        mesh.torus('metalDark', [0, y, 0], radius + 0.02, 0.025, { axis: 'y' });
};

/** A ladder up the +z legs of a water tower to the catwalk, its lowest rungs gone so no one can reach it. */
const drawTowerLadder = (
    context: ChunkContext,
    { leg, height, radius }: { leg: number; height: number; radius: number },
): void => {
    const { mesh } = context;
    const rungs = Math.round(height / 0.35);
    for (const x of [-0.25, 0.25])
        mesh.tube('metalDark', [x, 2, leg * 0.98], [x, height + 1.6, radius * 0.98], 0.015, 4);
    for (let rung = 6; rung < rungs; rung++) {
        const t = rung / rungs;
        mesh.tube(
            'metalDark',
            [-0.25, 2 + t * (height - 0.4), leg * 0.98 + t * 0.4],
            [0.25, 2 + t * (height - 0.4), leg * 0.98 + t * 0.4],
            0.01,
            4,
        );
    }
};

/** A water tower on four rusted legs, braced across, a ladder up one of them, its tank patched and streaked. */
export const addWaterTower = (context: ChunkContext, placement: PropPlacement, height = 9): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const leg = 1.5;
        const steel: MaterialKey = random.pick(['metalRust', 'metalRust', 'metalPaint'] as const);
        for (const [sx, sz] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
        ]) {
            mesh.tube(steel, [sx * leg, 0, sz * leg], [sx * leg * 0.8, height, sz * leg * 0.8], 0.07, 6);
            mesh.cylinder('concrete', [sx * leg, sz * leg], 0.25, [-0.1, 0.3], { segments: 8 });
            context.addCircleCollider([sx * leg, sz * leg], 0.15);
        }
        for (const y of [height * 0.3, height * 0.62]) {
            const half = leg * (1 - 0.2 * (y / height));
            for (const [x0, z0, x1, z1] of [
                [-1, -1, 1, -1],
                [1, -1, 1, 1],
                [1, 1, -1, 1],
                [-1, 1, -1, -1],
            ]) {
                mesh.tube(steel, [x0 * half, y, z0 * half], [x1 * half, y, z1 * half], 0.03, 4);
                if (random.chance(0.85))
                    mesh.tube(steel, [x0 * half, y - height * 0.3, z0 * half], [x1 * half, y, z1 * half], 0.012, 3);
            }
        }
        const radius = 1.9;
        drawTowerTank(context, height, radius);
        drawTowerLadder(context, { leg, height, radius });
        if (random.chance(0.5))
            mesh.tube('rustedTank', [radius * 0.8, height - 0.1, 0.4], [radius * 0.8, 0.1, 0.4], 0.05, 5);
        addTowerFittings(context, { steel, leg, height, radius });
        context.addCircleCollider([0, 0], 0.4);
    });

/** The edge of a motel sign: a trim round its board, marquee bulbs along it, chains to the small board, a base plate and braces. */
const addSignFittings = (context: ChunkContext, { height, board }: { height: number; board: MaterialKey }): void => {
    const { mesh } = context;
    mesh.box('chrome', [-1.0, height - 1.4, 0.1], [1.0, height - 1.37, 0.125]);
    mesh.box('chrome', [-1.0, height - 0.03, 0.1], [1.0, height, 0.125]);
    for (const x of [-1.0, 0.97]) mesh.box('chrome', [x, height - 1.4, 0.1], [x + 0.03, height, 0.125]);
    for (const x of [-0.5, 0.5]) mesh.tube('metalDark', [x, height - 1.45, 0.04], [x, height - 1.55, 0.04], 0.008, 4);
    mesh.box('metalDark', [-0.25, 0, -0.25], [0.25, 0.04, 0.25]);
    mesh.cylinder('metalDark', [0, 0], 0.13, [0.04, 0.3], { topRadius: 0.09, segments: 8 });
    for (const side of [-1, 1])
        mesh.tube('metalDark', [side * 0.08, height - 1.2, -0.05], [side * 0.9, height - 1.4, -0.1], 0.025, 4);
    mesh.tube('metalDark', [0, height - 0.4, -0.08], [0, height - 1.4, -0.12], 0.02, 4);
    context.withDetail(
        'bulbs',
        () => {
            for (let bulb = 0; bulb <= 8; bulb++) {
                const x = -0.92 + bulb * 0.23;
                for (const y of [height - 0.1, height - 1.32])
                    mesh.box('deadBulb', [x - 0.03, y - 0.03, 0.13], [x + 0.03, y + 0.03, 0.17]);
            }
            for (let bulb = 1; bulb < 5; bulb++)
                for (const x of [-0.92, 0.92])
                    mesh.box(
                        'deadBulb',
                        [x - 0.03, height - 0.1 - bulb * 0.24, 0.13],
                        [x + 0.03, height - 0.04 - bulb * 0.24, 0.17],
                    );
            mesh.box(board, [-0.98, height - 1.38, 0.09], [-0.9, height - 0.02, 0.1]);
        },
        true,
    );
};

/** The mark on a motel sign board in dead tube glass: rings, bars, a zigzag or an arrow. */
const drawSignGlyph = (
    context: ChunkContext,
    mark: 'rings' | 'bars' | 'zigzag' | 'arrow',
    glyph: MaterialKey,
    cy: number,
): void => {
    const { mesh } = context;
    if (mark === 'rings') {
        for (const x of [-0.5, 0, 0.5]) mesh.torus(glyph, [x, cy, 0.14], 0.2, 0.025, { axis: 'z' });
    } else if (mark === 'bars') {
        for (let bar = -3; bar <= 3; bar++)
            mesh.box(
                glyph,
                [bar * 0.2 - 0.04, cy - 0.45, 0.12],
                [bar * 0.2 + 0.04, cy + 0.45 - Math.abs(bar) * 0.08, 0.16],
            );
    } else if (mark === 'zigzag') {
        for (let step = 0; step < 6; step++) {
            const [a, b] = [-0.75 + step * 0.3, -0.75 + (step + 1) * 0.3];
            mesh.tube(
                glyph,
                [a, cy + (step % 2 ? 0.3 : -0.3), 0.15],
                [b, cy + (step % 2 ? -0.3 : 0.3), 0.15],
                0.025,
                5,
            );
        }
    } else {
        // An arrow points the way on, and is a bare bar where it could not.
        const way = wayAlong(context, [0, 0, 0], [1, 0, 0]);
        mesh.tube(glyph, [-0.75, cy, 0.15], [0.75, cy, 0.15], 0.03, 5);
        if (!way) return;

        for (const rise of [0.35, -0.35])
            mesh.tube(glyph, [way * 0.75, cy, 0.15], [way * 0.45, cy + rise, 0.15], 0.03, 5);
    }
};

/**
 * A motel sign: a tall post with a board that spells nothing, rings and bars of dead tube glass in its
 * frame, and a smaller board hung under it, VACANCY in no language.
 */
export const addMotelSign = (context: ChunkContext, placement: PropPlacement, lit = false): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const height = random.range(5, 7.5);
        const board: MaterialKey = random.pick(['fairRed', 'signEnamel', 'fairCream', 'fairTeal'] as const);
        mesh.cylinder('metalDark', [0, 0], 0.09, [0, height], { topRadius: 0.07, segments: 8 });
        mesh.roundedBox('metalDark', [-1.05, height - 1.45, -0.1], [1.05, height + 0.05, 0.1], 0.03, 1);
        mesh.box(board, [-0.98, height - 1.38, 0.1], [0.98, height - 0.02, 0.12]);
        const glyph: MaterialKey = lit ? random.pick(['neonAmber', 'neonRed', 'neonCyan'] as const) : 'deadBulb';
        const mark = random.weighted({ rings: 2, bars: 2, zigzag: 1.2, arrow: 1 });
        const [cx, cy] = [0, height - 0.7];
        drawSignGlyph(context, mark, glyph, cy);
        addSignFittings(context, { height, board });
        mesh.box('metalDark', [cx - 0.55, height - 2.1, 0.02], [cx + 0.55, height - 1.55, 0.06]);
        mesh.box(
            random.pick(['fairRed', 'neonGreen', 'fairCream'] as const),
            [cx - 0.5, height - 2.05, 0.06],
            [cx + 0.5, height - 1.6, 0.08],
        );
        context.addCircleCollider([0, 0], 0.15);
    });

/** One motel room's door at `x`, painted, numbered and framed, and its window with curtains or a glow behind frosted glass. */
const drawMotelRoom = (context: ChunkContext, x: number, glass?: BacklitGlass): void => {
    const { mesh, random } = context;
    const paint: MaterialKey = random.pick(['fairRed', 'fairTeal', 'fairBlue', 'darkPaint', 'fairYellow'] as const);
    const handle = {
        at: [x + 0.39, 1, -0.16] as Vec3,
        turn: 0.6,
        draw: () => mesh.tube('chrome', [x + 0.3, 1.0, -0.16], [x + 0.4, 1.0, -0.16], 0.008, 4, true),
    };
    addPaintedDoor(context, doorwayOnFace([x - 0.5, x + 0.5], [0, 2.1], -0.2), { style: 'panel', handle }, () => {
        mesh.box(paint, [x - 0.5, 0, -0.22], [x + 0.5, 2.1, -0.18]);
        mesh.box('brass', [x + 0.35, 1, -0.17], [x + 0.42, 1.05, -0.15]);
        mesh.box('darkPaint', [x - 0.015, 1.5, -0.2], [x + 0.015, 1.53, -0.195]);
    });
    for (const dx of [-0.54, 0.51]) mesh.box('metalPaint', [x + dx, 0, -0.24], [x + dx + 0.03, 2.13, -0.18]);
    mesh.box('metalPaint', [x - 0.54, 2.1, -0.24], [x + 0.54, 2.13, -0.18]);
    mesh.box('plasticWhite', [x - 0.12, 2.25, -0.2], [x + 0.12, 2.45, -0.18]);
    mesh.box('darkPaint', [x - 0.04, 2.3, -0.18], [x + 0.04, 2.4, -0.17]);
    for (const [x0, x1] of [
        [x + 0.62, x + 0.66],
        [x + 1.38, x + 1.42],
    ])
        mesh.box('metalPaint', [x0, 0.88, -0.22], [x1, 1.92, -0.18]);
    mesh.box('metalPaint', [x + 0.62, 0.86, -0.28], [x + 1.42, 0.9, -0.17]);
    mesh.box('metalPaint', [x + 0.62, 1.9, -0.22], [x + 1.42, 1.94, -0.18]);
    mesh.box('metalPaint', [x + 1.0 - 0.012, 0.9, -0.21], [x + 1.0 + 0.012, 1.9, -0.185]);
    if (glass && random.chance(0.5))
        addBacklitPanel(context, [x + 1.4, -0.22], [x + 0.65, -0.22], [0.9, 1.9], {
            glass,
            frame: 'metalPaint',
            strength: 0.7,
        });
    else {
        mesh.box('glass', [x + 0.65, 0.9, -0.2], [x + 1.4, 1.9, -0.19]);
        mesh.tube('metalDark', [x + 0.6, 1.82, -0.17], [x + 1.45, 1.82, -0.17], 0.008, 4);
        mesh.box(
            random.pick(['fairRed', 'chintz', 'ticking', 'fabricDark'] as const),
            [x + 0.65, 1.2, -0.19],
            [x + 1.4, 1.9, -0.185],
        );
    }
};

/**
 * A single-storey motel block of `rooms` doors under a flat roof and a veranda, each door numbered with a
 * glyph, curtains drawn. Now and then one window glows with the sun behind its frosted glass.
 */
export const addMotelBlock = (
    context: ChunkContext,
    placement: PropPlacement,
    rooms: number,
    glass?: BacklitGlass,
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const width = 3.3;
        const half = (rooms * width) / 2;
        const wall: MaterialKey = random.pick(['adobeWhite', 'whitewash', 'fairCream', 'adobe'] as const);
        mesh.box(wall, [-half, 0, -3], [half, 2.7, -0.2], ['bottom']);
        mesh.box('concrete', [-half - 0.1, 2.7, -3.1], [half + 0.1, 2.85, 1.2]);
        for (let post = 0; post <= rooms; post++) {
            const x = -half + post * width;
            mesh.box('metalPaint', [x - 0.05, 0, 1.05], [x + 0.05, 2.7, 1.15]);
            context.addCircleCollider([x, 1.1], 0.07);
        }
        for (let room = 0; room < rooms; room++) drawMotelRoom(context, -half + (room + 0.5) * width, glass);
        mesh.box('concrete', [-half - 0.1, 2.85, -3.1], [half + 0.1, 2.9, -3.05]);
        mesh.box('metalDark', [-half - 0.1, 2.68, 1.15], [half + 0.1, 2.72, 1.2]);
        mesh.tube('metalDark', [half + 0.05, 2.7, 1.1], [half + 0.05, 0.1, 1.1], 0.03, 5);
        context.addBoxCollider({ x0: -half, z0: -3, x1: half, z1: -0.15 });
    });

/** The rest of the beast's bones: vertebrae along the spine with their spines, and a skull with sockets, a muzzle and teeth. */
const addBoneFittings = (context: ChunkContext, { ribs, spacing }: { ribs: number; spacing: number }): void => {
    const { mesh } = context;
    for (let bone = 0; bone <= ribs; bone++) {
        const x = (bone - ribs / 2) * spacing;
        mesh.cylinder('bleachedWood', [x, 0], 0.095, [0.04, 0.17], { topRadius: 0.075, segments: 7 });
        mesh.taperedTube('bleachedWood', [x, 0.16, 0], [x, 0.32, 0], [0.03, 0.01], 4);
    }
    const skull = ribs * spacing * 0.5 + 0.6;
    for (const z of [-0.12, 0.12])
        mesh.ellipsoid('darkPaint', [skull + 0.3, 0.33, z], [0.07, 0.08, 0.05], [0, 1, 0], 0, 6);
    mesh.ellipsoid('bleachedWood', [skull + 0.55, 0.2, 0], [0.25, 0.1, 0.12], [0, 1, 0], 0, 6);
    context.withDetail(
        'teeth',
        () => {
            for (let tooth = 0; tooth < 6; tooth++)
                for (const z of [-0.07, 0.07])
                    mesh.taperedTube(
                        'bleachedWood',
                        [skull + 0.4 + tooth * 0.05, 0.13, z],
                        [skull + 0.4 + tooth * 0.05, 0.07, z],
                        [0.012, 0.004],
                        3,
                    );
            for (const rib of [0.3, 0.6])
                mesh.ellipsoid(
                    'bleachedWood',
                    [(rib - 0.5) * ribs * spacing, 0.04, context.random.range(-0.8, 0.8)],
                    [0.05, 0.02, 0.07],
                    [0, 1, 0],
                    0,
                    5,
                );
        },
        true,
    );
};

/** A great ribcage half sunk in the sand: curved bones standing up from a spine that runs along x. */
export const addRibcage = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const ribs = random.integer(5, 9);
        const [size, spacing] = [random.range(0.9, 1.7), random.range(0.4, 0.6)];
        mesh.tube('bleachedWood', [-ribs * spacing * 0.5 - 0.3, 0.1, 0], [ribs * spacing * 0.5 + 0.3, 0.1, 0], 0.07, 6);
        for (let rib = 0; rib < ribs; rib++) {
            if (random.chance(0.12)) continue;

            const x = (rib - (ribs - 1) / 2) * spacing;
            const reach = size * (1 - Math.abs(rib - ribs / 2) / ribs);
            for (const side of [-1, 1]) {
                const points: Vec3[] = [0, 0.3, 0.6, 0.85, 1].map((t) => [
                    x,
                    0.1 + Math.sin(t * Math.PI * 0.55) * reach * 1.1,
                    side * (Math.sin(t * Math.PI * 0.5) * reach * 0.7),
                ]);
                for (let index = 0; index + 1 < points.length; index++)
                    mesh.taperedTube(
                        'bleachedWood',
                        points[index],
                        points[index + 1],
                        [0.04 - index * 0.007, 0.035 - index * 0.007],
                        5,
                    );
            }
        }
        mesh.ellipsoid('bleachedWood', [ribs * spacing * 0.5 + 0.6, 0.25, 0], [0.45, 0.25, 0.22], [0, 1, 0], 0, 8);
        addBoneFittings(context, { ribs, spacing });
        context.addCircleCollider([0, 0], 0.5);
    });

/** Shards of salt: a heap of white crystal plates, edge-up, pink at the foot, or a single crusted block. */
export const addSaltHeap = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (let shard = random.integer(6, 14); shard > 0; shard--) {
            const reach = random.range(0, 0.7);
            const angle = random.range(0, Math.PI * 2);
            const size = random.range(0.18, 0.5);
            mesh.orientedBox(
                'saltCrust',
                [Math.cos(angle) * reach, size * 0.45, Math.sin(angle) * reach],
                [size, size * random.range(0.8, 1.6), 0.05],
                [random.range(-0.5, 0.5), random.range(0, 3.1), random.range(-0.6, 0.6)],
                0.01,
            );
        }
        mesh.disc('saltCrust', [0, 0], [0.3, 0.85], 0.01);
        context.withDetail(
            'crystals',
            () => {
                for (let crystal = context.random.integer(8, 14); crystal > 0; crystal--) {
                    const [angle, reach] = [context.random.range(0, Math.PI * 2), context.random.range(0.1, 0.8)];
                    mesh.taperedTube(
                        'saltCrust',
                        [Math.cos(angle) * reach, 0.01, Math.sin(angle) * reach],
                        [
                            Math.cos(angle) * reach + context.random.range(-0.03, 0.03),
                            0.03 + context.random.range(0.03, 0.12),
                            Math.sin(angle) * reach,
                        ],
                        [0.02, 0.004],
                        4,
                    );
                }
            },
            true,
        );
        context.addCircleCollider([0, 0], 0.55);
    });

/** An old petrol pump with a glass dial and its hose hanging to the ground, the sand banked against its foot. */
export const addPetrolPump = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const paint: MaterialKey = random.pick(['fairRed', 'plasticYellow', 'carTeal', 'carCream'] as const);
        mesh.roundedBox(paint, [-0.25, 0, -0.2], [0.25, 1.5, 0.2], 0.03, 1);
        mesh.roundedBox('chrome', [-0.28, 1.5, -0.23], [0.28, 1.6, 0.23], 0.02, 1);
        mesh.ellipsoid(random.chance(0.5) ? 'glass' : 'plasticWhite', [0, 1.9, 0], [0.25, 0.25, 0.2], [0, 1, 0], 0, 10);
        mesh.box('metalDark', [-0.2, 1.1, 0.2], [0.2, 1.4, 0.22]);
        mesh.tube('rubber', [0.25, 1, 0.1], [0.5, 0.6, 0.15], 0.02, 5);
        const hoseEnd = random.range(0.2, 0.5);
        mesh.tube('rubber', [0.5, 0.6, 0.15], [0.55, 0.03, hoseEnd], 0.02, 5);
        mesh.tube('chrome', [0.55, 0.03, hoseEnd], [0.55, 0.04, hoseEnd + 0.18], 0.018, 6, true);
        mesh.tube('metalDark', [0.55, 0.06, hoseEnd + 0.04], [0.55, 0.01, hoseEnd + 0.06], 0.008, 4);
        mesh.box('metalDark', [0.25, 0.95, 0.05], [0.3, 1.15, 0.18]);
        mesh.cylinder('chrome', [0, 0], 0.18, [1.6, 1.64], { segments: 10 });
        mesh.cylinder('chrome', [0, 0], 0.07, [2.1, 2.22], { segments: 8, topRadius: 0.0 });
        mesh.box('concrete', [-0.3, 0, -0.25], [0.3, 0.06, 0.25]);
        mesh.box('plasticWhite', [-0.12, 1.5, 0.2], [0.12, 1.58, 0.212]);
        for (let digit = 0; digit < 5; digit++)
            mesh.box('darkPaint', [-0.1 + digit * 0.042, 1.52, 0.212], [-0.07 + digit * 0.042, 1.56, 0.216]);
        mesh.box('chrome', [-0.2, 1.1, 0.219], [0.2, 1.115, 0.226]);
        mesh.box('chrome', [-0.2, 1.385, 0.219], [0.2, 1.4, 0.226]);
        for (const x of [-0.2, 0.2]) mesh.tube('chrome', [x, 1.1, 0.222], [x, 1.4, 0.222], 0.006, 4);
        for (const rib of [0.3, 0.5, 0.7]) mesh.box('darkPaint', [-0.2, rib, 0.2], [0.2, rib + 0.01, 0.204]);
        context.addBoxCollider({ x0: -0.3, z0: -0.25, x1: 0.3, z1: 0.25 });
    });

/** A stone obelisk, leaning, its sides carved with columns of marks that spell nothing, the tip broken off. */
export const addObelisk = (context: ChunkContext, placement: PropPlacement, height = 4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const stone: MaterialKey = random.pick(['sandstone', 'concrete', 'marbleWhite'] as const);
        mesh.box('concrete', [-0.6, 0, -0.6], [0.6, 0.35, 0.6]);
        mesh.cylinder(stone, [0, 0], 0.4, [0.35, height], { topRadius: 0.24, segments: 4 });
        const capped = random.chance(0.7);
        if (capped)
            mesh.cylinder(stone, [0, 0], 0.24, [height, height + 0.5], {
                topRadius: random.chance(0.5) ? 0.02 : 0.2,
                segments: 4,
            });
        context.withDetail('obeliskFittings', () => {
            for (const t of [0.15, 0.4, 0.7]) {
                const y = 0.35 + (height - 0.35) * t;
                mesh.cylinder(stone, [0, 0], 0.4 - (0.16 * (y - 0.35)) / (height - 0.35) + 0.02, [y, y + 0.05], {
                    segments: 4,
                });
            }
            if (capped)
                mesh.cylinder('brass', [0, 0], 0.03, [height + 0.4, height + 0.5], { segments: 4, topRadius: 0.0 });
            else
                for (let shard = 0; shard < 3; shard++) {
                    const x = -0.12 + shard * 0.12;
                    mesh.taperedTube(
                        stone,
                        [x, height - 0.02, 0.05 * shard],
                        [x + 0.02, height + context.random.range(0.08, 0.25), 0.05 * shard],
                        [0.07, 0.01],
                        4,
                    );
                }
        });
        for (let column = 0; column < 3; column++)
            for (let mark = 0; mark < Math.floor(height * 2); mark++)
                if (random.chance(0.6))
                    mesh.box(
                        'darkPaint',
                        [-0.12 + column * 0.12, 0.6 + mark * 0.4, 0.37 - mark * 0.02],
                        [-0.07 + column * 0.12, 0.7 + mark * 0.4, 0.38 - mark * 0.02],
                    );
        context.withDetail(
            'cracks',
            () => {
                let at: Vec2 = [context.random.range(-0.1, 0.1), 0.5];
                for (let crack = 0; crack < 4; crack++) {
                    const next: Vec2 = [
                        at[0] + context.random.range(-0.08, 0.08),
                        at[1] + context.random.range(0.15, 0.35),
                    ];
                    const faceAt = (point: Vec2) =>
                        0.4 - (0.16 * (point[1] - 0.35)) / (height - 0.35) - Math.abs(point[0]);
                    mesh.tube('darkPaint', [at[0], at[1], faceAt(at)], [next[0], next[1], faceAt(next)], 0.004, 3);
                    at = next;
                }
            },
            true,
        );
        context.addCircleCollider([0, 0], 0.55);
    });
