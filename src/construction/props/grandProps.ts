import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';
import type { MeshBatcher, SlotInput } from '../MeshBatcher';

/** A turned leg `height` tall standing at `[x, z]`, as `[radius, height]` fractions of the leg. */
const addTurnedLeg = (mesh: MeshBatcher, material: MaterialKey, [x, z]: Vec2, height: number, thickness = 0.03) =>
    mesh.lathe(
        material,
        [x, 0, z],
        [
            [0, 0],
            [thickness * 0.8, 0],
            [thickness * 1.1, height * 0.06],
            [thickness * 0.7, height * 0.15],
            [thickness * 0.9, height * 0.55],
            [thickness * 1.3, height * 0.7],
            [thickness * 0.9, height * 0.85],
            [thickness * 1.2, height * 0.95],
            [thickness * 1.2, height],
            [0, height],
        ],
        8,
    );

/** A small glass drop hanging under `point`. */
const addCrystal = (mesh: MeshBatcher, [x, y, z]: Vec3, size = 1) =>
    mesh.lathe(
        'glass',
        [x, y - 0.075 * size, z],
        [
            [0, 0],
            [0.022 * size, 0.035 * size],
            [0.012 * size, 0.07 * size],
            [0, 0.075 * size],
        ],
        5,
    );

/** The upturned end of a chandelier arm: a quarter curl rising from `elbow` out along `angle`. */
const addArmCurl = (mesh: MeshBatcher, elbow: Vec3, angle: number, curl: number): void => {
    const steps = 2;
    let previous = elbow;
    for (let step = 1; step <= steps; step++) {
        const t = (step / steps) * (Math.PI / 2);
        const point: Vec3 = [
            elbow[0] + Math.cos(angle) * Math.sin(t) * curl,
            elbow[1] + (1 - Math.cos(t)) * curl,
            elbow[2] + Math.sin(angle) * Math.sin(t) * curl,
        ];
        mesh.tube('gold', previous, point, 0.011, 5);
        previous = point;
    }
};

/** A swag of crystal beads sagging between two points. */
const addSwag = (mesh: MeshBatcher, from: Vec3, to: Vec3, sag: number): void => {
    const beads = 4;
    for (let bead = 1; bead < beads; bead++) {
        const t = bead / beads;
        const point: Vec3 = [
            from[0] + (to[0] - from[0]) * t,
            from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t),
            from[2] + (to[2] - from[2]) * t,
        ];
        mesh.sphere('glass', point, 0.012, 4);
    }
};

/** `[radius, height]` profiles of a chandelier's turned parts, bottom to top. */
const chandelierProfiles = {
    canopy: [
        [0, 0],
        [0.05, 0.01],
        [0.16, 0.08],
        [0.18, 0.12],
        [0, 0.12],
    ],
    stem: [
        [0, 0],
        [0.02, 0.01],
        [0.035, 0.06],
        [0.09, 0.18],
        [0.13, 0.3],
        [0.12, 0.38],
        [0.06, 0.42],
        [0.05, 0.5],
        [0.08, 0.62],
        [0.05, 0.75],
        [0.025, 0.82],
        [0.04, 0.86],
        [0, 0.88],
    ],
    cup: [
        [0, 0],
        [0.015, 0],
        [0.05, 0.03],
        [0.055, 0.04],
        [0.022, 0.04],
        [0.022, 0.05],
        [0, 0.05],
    ],
    bulb: [
        [0, 0],
        [0.022, 0.02],
        [0.025, 0.045],
        [0.012, 0.075],
        [0, 0.09],
    ],
} satisfies Record<string, Vec2[]>;

/**
 * One chandelier arm out from the stem at `[x, z]` towards `angle`: a gilt S-curve ending in a candle cup,
 * a sleeve and a glowing bulb in `slot`, with a crystal under it. Returns where its swags hang from.
 */
const addChandelierArm = (
    mesh: MeshBatcher,
    [x, z]: Vec2,
    [ringRadius, height]: Vec2,
    angle: number,
    slot: SlotInput,
): Vec3 => {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const curl = 0.1;
    const reach = ringRadius - curl;
    const elbow: Vec3 = [x + cos * reach, height - 0.08, z + sin * reach];
    mesh.tube('gold', [x + cos * 0.08, height + 0.02, z + sin * 0.08], elbow, 0.011, 5);
    addArmCurl(mesh, elbow, angle, curl);
    const tip: Vec3 = [x + cos * ringRadius, height + 0.02, z + sin * ringRadius];
    mesh.lathe('gold', tip, chandelierProfiles.cup, 8);
    mesh.cylinder('plasticWhite', [tip[0], tip[2]], 0.016, [tip[1] + 0.05, tip[1] + 0.13], { segments: 6 });
    mesh.lathe(slot, [tip[0], tip[1] + 0.13, tip[2]], chandelierProfiles.bulb, 6);
    addCrystal(mesh, [tip[0], tip[1] - 0.005, tip[2]]);
    return [tip[0], tip[1] + 0.03, tip[2]];
};

/**
 * A gilded chandelier hanging from the ceiling at `center`: a turned stem, S-curved arms ending in candle
 * cups and bulbs, crystal drops and swags, its lowest point at `bottom`. A `radius` over 0.7 adds an upper ring.
 */
export const addChandelier = (context: ChunkContext, [x, z]: Vec2, bottom: number, radius = 0.8): void => {
    const { mesh } = context;
    const top = context.ceilingHeight;
    const hub = bottom + 0.35;
    mesh.lathe('gold', [x, top - 0.12, z], chandelierProfiles.canopy, 14);
    mesh.tube('gold', [x, hub + 0.5, z], [x, top - 0.1, z], 0.015, 6);
    for (let link = 0; link < 3; link++)
        mesh.torus('gold', [x, top - 0.18 - link * 0.07, z], 0.03, 0.007, { axis: link % 2 ? 'x' : 'z' });
    mesh.lathe('gold', [x, bottom, z], chandelierProfiles.stem, 14);
    addCrystal(mesh, [x, bottom, z], 1.6);

    const rings: Vec2[] =
        radius > 0.7
            ? [
                  [radius, hub],
                  [radius * 0.55, hub + 0.42],
              ]
            : [[radius, hub]];
    const light = { behavior: steadyLight, lightPosition: [x, hub - 0.1, z] as Vec3, candela: 10 + radius * 14 };
    addGlow(context, 'bulbWarm', light, (slot) => {
        for (const ring of rings) {
            const arms = Math.max(6, Math.round(ring[0] * 10));
            const tips = Array.from({ length: arms }, (_, arm) =>
                addChandelierArm(mesh, [x, z], ring, (arm / arms) * Math.PI * 2, slot),
            );
            for (let arm = 0; arm < tips.length; arm++) addSwag(mesh, tips[arm], tips[(arm + 1) % tips.length], 0.12);
        }
    });
};

/** What a sitter left in an armchair: a throw over an arm, a cushion slid to the floor, a book on the seat. */
const leaveInArmchair = (context: ChunkContext, cover: MaterialKey): void => {
    const { mesh } = context;
    const { random } = context;
    const extra = random.next();
    if (extra < 0.1) mesh.orientedBox('fabricDark', [0.36, 0.64, 0.05], [0.16, 0.05, 0.5], [0.1, 0.05, 0.25], 0.02);
    else if (extra < 0.2)
        mesh.orientedBox(cover, [0.15, 0.04, 0.68], [0.36, 0.08, 0.34], [0, random.range(-1, 1), 0], 0.03);
    else if (extra < 0.28)
        mesh.orientedBox('cardboard', [0.05, 0.495, 0.1], [0.2, 0.03, 0.14], [0, random.range(-0.8, 0.8), 0]);
};

/** A velvet wing armchair on turned gilt legs, facing +z: buttoned back, rolled arms, a plump cushion. */
export const addArmchair = (context: ChunkContext, placement: PropPlacement, cover: MaterialKey = 'velvet'): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        for (const leg of [
            [-0.33, -0.33],
            [0.33, -0.33],
            [-0.33, 0.33],
            [0.33, 0.33],
        ] as Vec2[])
            addTurnedLeg(mesh, 'gold', leg, 0.18, 0.028);
        mesh.roundedBox(cover, [-0.4, 0.18, -0.4], [0.4, 0.38, 0.4], 0.04);
        mesh.box('gold', [-0.41, 0.18, 0.395], [0.41, 0.21, 0.41], ['n']);
        mesh.roundedBox(cover, [-0.31, 0.37, -0.25], [0.31, 0.48, 0.39], 0.05, 2);
        mesh.extrudeSide(
            cover,
            [
                [-0.4, 0.38],
                [-0.24, 0.38],
                [-0.22, 0.7],
                [-0.26, 0.95],
                [-0.32, 1.05],
                [-0.4, 1.05],
            ],
            [-0.36, 0.36],
            0.04,
        );
        for (let button = 0; button < 6; button++) {
            const bx = -0.18 + (button % 3) * 0.18;
            const by = 0.65 + Math.floor(button / 3) * 0.18;
            mesh.sphere(cover, [bx, by, -0.225 - (by - 0.6) * 0.15], 0.018, 5);
        }
        for (const side of [-1, 1]) {
            const x = side * 0.35;
            mesh.roundedBox(cover, [x - 0.06, 0.38, -0.3], [x + 0.06, 0.6, 0.38], 0.04);
            mesh.tube(cover, [x - 0.075, 0.6, 0.38], [x + 0.075, 0.6, 0.38], 0.05, 10, true);
            mesh.extrudeSide(
                cover,
                [
                    [-0.4, 0.6],
                    [-0.24, 0.6],
                    [-0.26, 0.85],
                    [-0.35, 0.95],
                    [-0.4, 0.95],
                ],
                side > 0 ? [0.3, 0.4] : [-0.4, -0.3],
                0.02,
            );
        }
        leaveInArmchair(context, cover);
        context.addBoxCollider({ x0: -0.45, z0: -0.42, x1: 0.45, z1: 0.42 });
        context.addSeat([0, 0.48, 0.05]);
    });

/** `[radius, height]` profiles of a lamp table and its lamp, bottom to top. */
const lampTableProfiles = {
    table: [
        [0, 0],
        [0.22, 0],
        [0.22, 0.02],
        [0.12, 0.06],
        [0.05, 0.1],
        [0.035, 0.2],
        [0.06, 0.3],
        [0.035, 0.42],
        [0.04, 0.55],
        [0.08, 0.6],
        [0.3, 0.6],
        [0.33, 0.62],
        [0.32, 0.645],
        [0, 0.645],
    ],
    lampBase: [
        [0, 0],
        [0.08, 0],
        [0.08, 0.015],
        [0.06, 0.03],
        [0.08, 0.12],
        [0.06, 0.2],
        [0.02, 0.24],
        [0.015, 0.36],
        [0, 0.36],
    ],
    shadeOutside: [
        [0.2, 0],
        [0.205, 0.01],
        [0.135, 0.27],
        [0.13, 0.28],
    ],
    shadeInside: [
        [0.128, 0.28],
        [0.198, 0.01],
    ],
} satisfies Record<string, Vec2[]>;

/** A small round table on a turned pedestal, with a shaded lamp on it when `lamp` is set, glowing unless not `lit`. */
export const addLampTable = (context: ChunkContext, placement: PropPlacement, lamp = true, lit = true): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.lathe('teak', [0, 0, 0], lampTableProfiles.table, 20);
        if (lamp) {
            // The lamp stands a little off the middle, not always the same way round.
            const [dx, dz] = [random.range(-0.07, 0.07), random.range(-0.05, 0.05)];
            context.withFrame({ position: [dx, dz], turns: 0 }, () => {
                mesh.lathe('brass', [0, 0.645, 0], lampTableProfiles.lampBase, 12);
                const bulb = (slot: SlotInput) => mesh.sphere(slot, [0, 1.02, 0], 0.045, 8);
                if (lit)
                    addGlow(
                        context,
                        'bulbWarm',
                        { behavior: steadyLight, lightPosition: [0, 1.05, 0], candela: 3 },
                        bulb,
                    );
                else bulb('plasticWhite');
                mesh.lathe('plasticBeige', [0, 0.93, 0], lampTableProfiles.shadeOutside, 16);
                mesh.lathe('plasticBeige', [0, 0.93, 0], lampTableProfiles.shadeInside, 16);
                mesh.sphere('brass', [0, 1.23, 0], 0.015, 6);
            });
        }
        // Left on the top: a book, a glass, an ashtray, or nothing.
        const top = random.next();
        const spot: Vec3 = [random.range(0.1, 0.18) * (random.chance(0.5) ? 1 : -1), 0.645, random.range(-0.16, 0.16)];
        if (top < 0.25)
            mesh.orientedBox(
                random.pick(['velvet', 'cardboard', 'fabricDark'] as const),
                [spot[0], 0.665, spot[2]],
                [0.15, 0.04, 0.11],
                [0, random.range(-1, 1), 0],
            );
        else if (top < 0.4)
            mesh.cylinder('glass', [spot[0], spot[2]], 0.03, [0.645, 0.73], { segments: 7, capped: false });
        else if (top < 0.5) mesh.cylinder('brass', [spot[0], spot[2]], 0.05, [0.645, 0.665], { segments: 8 });
        context.addCircleCollider([0, 0], 0.34);
    });

/** A panelled reception counter `length` long along x, its guests' side at +z, with a bell and a ledger. */
export const addReceptionDesk = (context: ChunkContext, placement: PropPlacement, length: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        mesh.box('woodPanel', [-half, 0.1, -0.35], [half, 1.04, 0.33], ['bottom']);
        mesh.roundedBox('woodPanel', [-half - 0.02, 0, -0.37], [half + 0.02, 0.12, 0.37], 0.02, 1);
        mesh.roundedBox('woodPanel', [-half - 0.02, 1.02, -0.37], [half + 0.02, 1.08, 0.37], 0.015, 1);
        const panels = Math.max(1, Math.round(length / 0.8));
        const panelWidth = length / panels;
        for (let panel = 0; panel < panels; panel++) {
            const x0 = -half + panel * panelWidth;
            mesh.box('brass', [x0 - 0.01, 0.12, 0.33], [x0 + 0.01, 1.02, 0.36]);
            mesh.roundedBox('woodPanel', [x0 + 0.08, 0.22, 0.33], [x0 + panelWidth - 0.08, 0.92, 0.36], 0.02, 1);
        }
        mesh.box('brass', [half - 0.01, 0.12, 0.33], [half + 0.01, 1.02, 0.36]);
        mesh.roundedBox('marbleWhite', [-half - 0.05, 1.08, -0.41], [half + 0.05, 1.13, 0.41], 0.015, 1);
        mesh.box('brass', [-half, 0.06, 0.37], [half, 0.1, 0.39]);
        const bellX = half * random.range(0.2, 0.7);
        const bellZ = random.range(0.0, 0.2);
        const bell = random.chance(0.85);
        if (bell) mesh.cylinder('woodPanel', [bellX, bellZ], 0.06, [1.13, 1.15], { segments: 12 });
        if (bell)
            mesh.lathe(
                'brass',
                [bellX, 1.15, bellZ],
                [
                    [0.05, 0],
                    [0.05, 0.01],
                    [0.04, 0.035],
                    [0.022, 0.055],
                    [0.008, 0.06],
                    [0.008, 0.075],
                    [0.014, 0.08],
                    [0, 0.085],
                ],
                12,
            );
        const bookX = random.range(-half * 0.6, -half * 0.1);
        const bookYaw = random.range(-0.25, 0.25);
        if (random.chance(0.75)) {
            mesh.orientedBox('velvet', [bookX, 1.15, 0.1], [0.4, 0.04, 0.3], [0, bookYaw, 0], 0.008);
            mesh.orientedBox('plasticWhite', [bookX, 1.1485, 0.1], [0.38, 0.03, 0.28], [0, bookYaw, 0]);
            mesh.tube('gold', [bookX + 0.25, 1.135, 0.1], [bookX + 0.38, 1.135, 0.18], 0.005, 5);
        } else mesh.orientedBox('plasticBeige', [bookX, 1.135, 0.1], [0.22, 0.01, 0.3], [0, bookYaw, 0]);
        if (random.chance(0.5)) {
            const keyX = random.range(0.05, half * 0.8);
            mesh.orientedBox(
                'brass',
                [keyX, 1.135, random.range(-0.1, 0.2)],
                [0.05, 0.01, 0.025],
                [0, random.range(-3, 3), 0],
            );
        }
        context.addBoxCollider({ x0: -half - 0.05, z0: -0.41, x1: half + 0.05, z1: 0.41 });
    });

/** Left about a bed: an open suitcase, a towel, a pillow on the floor, a tray. */
const leaveOnBed = (context: ChunkContext): void => {
    const { mesh, random } = context;
    const left = random.next();
    if (left < 0.1) {
        const yaw = random.range(-0.3, 0.3);
        mesh.orientedBox('woodPanel', [0.1, 0.62, 0.5], [0.6, 0.1, 0.42], [0, yaw, 0], 0.03);
        mesh.orientedBox(
            'velvet',
            [0.1 + Math.sin(yaw) * 0.2, 0.8, 0.5 - 0.22],
            [0.58, 0.4, 0.04],
            [-0.5, yaw, 0],
            0.02,
        );
    } else if (left < 0.2)
        mesh.orientedBox(
            'plasticWhite',
            [random.range(-0.3, 0.3), 0.585, 0.75],
            [0.4, 0.05, 0.3],
            [0, random.range(-0.5, 0.5), 0],
            0.02,
        );
    else if (left < 0.3)
        mesh.orientedBox(
            'plasticWhite',
            [random.pick([-1, 1]) * 0.78, 0.09, random.range(-0.5, 0.2)],
            [0.62, 0.14, 0.4],
            [0.1, random.range(-1.2, 1.2), 0.1],
            0.06,
        );
    else if (left < 0.37) {
        mesh.orientedBox('chrome', [-0.2, 0.575, 0.6], [0.4, 0.015, 0.28], [0, random.range(-0.3, 0.3), 0]);
        mesh.cylinder('glass', [-0.1, 0.6], 0.03, [0.59, 0.67], { segments: 6, capped: false });
    }
};

/** A made double bed, headboard at -z: an arched headboard, mattress, a folded-back cover, pillows. */
export const addBed = (context: ChunkContext, placement: PropPlacement, cover: MaterialKey = 'damask'): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.roundedBox('woodPanel', [-0.8, 0.08, -1.05], [0.8, 0.3, 1.05], 0.02, 1);
        for (const leg of [
            [-0.74, -0.99],
            [0.74, -0.99],
            [-0.74, 0.99],
            [0.74, 0.99],
        ] as Vec2[])
            addTurnedLeg(mesh, 'woodPanel', leg, 0.1, 0.035);
        mesh.roundedBox('plasticWhite', [-0.78, 0.3, -1.03], [0.78, 0.5, 1.03], 0.05);
        const unmade = random.chance(0.3);
        mesh.roundedBox(cover, [-0.81, 0.36, unmade ? 0.1 : -0.35], [0.81, 0.56, 1.07], 0.04);
        mesh.roundedBox('plasticWhite', [-0.8, 0.5, -0.47], [0.8, 0.575, -0.3], 0.035);
        for (const x of [-0.38, 0.38]) {
            if (unmade) {
                // Turned back and slept in: pillows squashed and slid, the sheet in a heap.
                mesh.orientedBox(
                    'plasticWhite',
                    [x, 0.56, -0.75],
                    [0.66, 0.14, 0.4],
                    [random.range(-0.2, 0.1), random.range(-0.3, 0.3), random.range(-0.1, 0.1)],
                    0.06,
                );
            } else mesh.roundedBox('plasticWhite', [x - 0.33, 0.5, -0.98], [x + 0.33, 0.66, -0.6], 0.07, 2);
        }
        if (unmade)
            mesh.orientedBox(
                'plasticWhite',
                [random.range(-0.3, 0.3), 0.6, -0.1],
                [0.9, 0.12, 0.5],
                [0.05, random.range(-0.5, 0.5), 0.08],
                0.05,
            );
        mesh.roundedBox(cover, [-0.79, 0.3, 1.0], [0.79, 0.45, 1.075], 0.03);
        const arch = Array.from({ length: 9 }, (_, step): Vec2 => {
            const t = step / 8;
            const xx = -0.85 + t * 1.7;
            return [xx, 1.15 + Math.sin(t * Math.PI) * 0.18];
        });
        mesh.withFrame({ position: [0, 0], turns: 1 }, () => {
            mesh.extrudeSide('woodPanel', [[-0.85, 0], [0.85, 0], ...arch.reverse()], [1.05, 1.12], 0.015);
            mesh.roundedBox('velvet', [1.03, 0.6, -0.68], [1.055, 1.12, 0.68], 0.02, 1);
        });
        leaveOnBed(context);
        context.addBoxCollider({ x0: -0.85, z0: -1.12, x1: 0.85, z1: 1.07 });
    });

/** A frosted dish flush with the ceiling, in a brass rim with a finial at its middle. At 0 candela it is off. */
export const addFlushLight = (context: ChunkContext, [x, z]: Vec2, candela = 7): void => {
    const y = context.ceilingHeight;
    const { mesh } = context;
    mesh.lathe(
        'brass',
        [x, y - 0.05, z],
        [
            [0.24, 0],
            [0.275, 0.005],
            [0.285, 0.03],
            [0.27, 0.05],
            [0, 0.05],
        ],
        20,
    );
    const dish = (slot: SlotInput) =>
        mesh.lathe(
            slot,
            [x, y - 0.12, z],
            [
                [0, 0],
                [0.08, 0.008],
                [0.17, 0.035],
                [0.23, 0.065],
                [0.245, 0.075],
            ],
            20,
        );
    if (candela > 0)
        addGlow(context, 'globe', { behavior: steadyLight, lightPosition: [x, y - 0.35, z], candela }, dish);
    else dish('plasticWhite');
    mesh.lathe(
        'brass',
        [x, y - 0.16, z],
        [
            [0, 0],
            [0.012, 0.01],
            [0.02, 0.03],
            [0.008, 0.045],
            [0, 0.045],
        ],
        8,
    );
};

/** A long tufted velvet bench on turned gilt legs, its length along x. */
export const addBanquette = (context: ChunkContext, placement: PropPlacement, length = 2): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const half = length / 2;
        for (const x of [-half + 0.08, half - 0.08])
            for (const z of [-0.2, 0.2]) addTurnedLeg(mesh, 'gold', [x, z], 0.2, 0.025);
        mesh.box('gold', [-half + 0.02, 0.17, -0.235], [half - 0.02, 0.21, 0.235]);
        mesh.roundedBox('velvet', [-half, 0.2, -0.25], [half, 0.44, 0.25], 0.06, 2);
        const tufts = Math.max(2, Math.round(length / 0.25));
        for (let tuft = 0; tuft < tufts; tuft++) {
            const x = -half + 0.12 + tuft * ((length - 0.24) / (tufts - 1));
            for (const z of [-0.1, 0.1]) mesh.sphere('velvet', [x + (z > 0 ? 0.06 : 0), 0.437, z], 0.016, 5);
        }
        const { random } = context;
        if (random.chance(0.25))
            mesh.orientedBox(
                'velvet',
                [random.range(-half + 0.3, half - 0.3), 0.5, 0],
                [0.3, 0.1, 0.22],
                [0.1, random.range(-0.7, 0.7), 0.15],
                0.04,
            );
        else if (random.chance(0.12))
            mesh.orientedBox(
                'fabricDark',
                [random.range(-half + 0.4, half - 0.4), 0.46, 0],
                [0.5, 0.05, 0.38],
                [0, random.range(-0.5, 0.5), 0],
                0.02,
            );
        context.addBoxCollider({ x0: -half, z0: -0.27, x1: half, z1: 0.27 });
        context.addSeat([0, 0.44, 0], { span: Math.max(0, half - 0.3), backless: true });
    });

/** A brass luggage trolley with an arched handle, left wherever its last guest let go, perhaps still loaded. */
export const addLuggageCart = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.roundedBox('velvet', [-0.5, 0.16, -0.3], [0.5, 0.22, 0.3], 0.02, 1);
        mesh.roundedBox('brass', [-0.52, 0.14, -0.32], [0.52, 0.17, 0.32], 0.012, 1);
        for (const x of [-0.45, 0.45]) {
            mesh.tube('brass', [x, 0.22, 0], [x, 1.45, 0], 0.02, 8);
            for (const z of [-0.25, 0.25]) {
                mesh.box('brass', [x - 0.019, 0.09, z - 0.02], [x + 0.019, 0.14, z + 0.02]);
                mesh.tube('rubber', [x - 0.02, 0.06, z], [x + 0.02, 0.06, z], 0.06, 10, true);
            }
            mesh.sphere('brass', [x, 0.22, 0], 0.035, 8);
        }
        mesh.torus('brass', [0, 1.45, 0], 0.45, 0.02, { axis: 'z', arc: Math.PI });
        mesh.sphere('brass', [0, 1.9, 0], 0.04, 8);
        mesh.tube('brass', [-0.45, 1.25, 0], [0.45, 1.25, 0], 0.015, 8);
        const hangers = random.integer(0, 3);
        for (let hanger = 0; hanger < hangers; hanger++) {
            const hx = random.range(-0.35, 0.35);
            mesh.torus('chrome', [hx, 1.27, 0], 0.02, 0.003, { axis: 'z', arc: Math.PI });
            mesh.orientedBox('chrome', [hx, 1.18, 0], [0.36, 0.008, 0.008], [0, 0, 0]);
        }
        if (random.chance(0.6)) {
            const cases = random.integer(1, 3);
            let y = 0.22;
            for (let suitcase = 0; suitcase < cases; suitcase++) {
                const [width, height] = [random.range(0.45, 0.75), random.range(0.18, 0.3)];
                const dx = random.range(-0.1, 0.1);
                const yaw = random.range(-0.12, 0.12);
                const leather = random.pick(['woodPanel', 'velvet', 'fabricDark', 'cardboard'] as const);
                if (suitcase === cases - 1 && random.chance(0.3)) {
                    mesh.cylinder(leather, [dx, 0], 0.2, [y, y + 0.2], { segments: 10 });
                    mesh.cylinder('brass', [dx, 0], 0.205, [y + 0.1, y + 0.115], { segments: 10, capped: false });
                    break;
                }
                mesh.orientedBox(leather, [dx, y + height / 2, 0], [width, height, 0.4], [0, yaw, 0], 0.03);
                mesh.orientedBox('brass', [dx, y + height * 0.5, 0], [width + 0.006, height * 0.1, 0.406], [0, yaw, 0]);
                mesh.torus('rubber', [dx, y + height + 0.005, 0], 0.05, 0.01, { axis: 'z', arc: Math.PI });
                y += height;
            }
        } else if (random.chance(0.25))
            mesh.orientedBox(
                'plasticRed',
                [random.range(-0.2, 0.2), 0.26, 0],
                [0.5, 0.08, 0.3],
                [0, random.range(-0.6, 0.6), 0],
                0.03,
            );
        context.addBoxCollider({ x0: -0.52, z0: -0.32, x1: 0.52, z1: 0.32 });
    });

/** An amphora's `[radius, height]` profile, bottom to top, for a vessel 0.97 m tall. */
const urnProfile: Vec2[] = [
    [0, 0],
    [0.16, 0],
    [0.16, 0.03],
    [0.1, 0.06],
    [0.08, 0.12],
    [0.18, 0.25],
    [0.27, 0.4],
    [0.26, 0.52],
    [0.2, 0.62],
    [0.14, 0.7],
    [0.13, 0.8],
    [0.2, 0.92],
    [0.22, 0.96],
    [0.19, 0.97],
    [0.17, 0.95],
    [0, 0.93],
];

/** A marble urn with gilt handles on a moulded square plinth. */
export const addUrn = (context: ChunkContext, placement: PropPlacement, height = 1.6): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const plinth = height * 0.55;
        mesh.roundedBox('marbleWhite', [-0.36, 0, -0.36], [0.36, 0.1, 0.36], 0.015, 1);
        mesh.box('marbleWhite', [-0.3, 0.1, -0.3], [0.3, plinth - 0.1, 0.3]);
        mesh.box('gold', [-0.305, plinth - 0.2, -0.305], [0.305, plinth - 0.18, 0.305]);
        mesh.roundedBox('marbleWhite', [-0.35, plinth - 0.1, -0.35], [0.35, plinth, 0.35], 0.015, 1);
        const scale = (height - plinth) / 0.97;
        mesh.lathe(
            'marbleWhite',
            [0, plinth, 0],
            urnProfile.map(([r, y]): Vec2 => [r * scale, y * scale]),
            22,
        );
        const band: Vec2 = [plinth + 0.42 * scale, plinth + 0.46 * scale];
        mesh.cylinder('gold', [0, 0], 0.272 * scale, band, { segments: 22, capped: false });
        for (const side of [-1, 1]) {
            const turn = side > 0 ? -Math.PI / 2 : Math.PI / 2;
            const center: Vec3 = [side * 0.2 * scale, plinth + 0.66 * scale, 0];
            mesh.torus('gold', center, 0.09 * scale, 0.014, { axis: 'z', arc: Math.PI, turn });
        }
        // Cut flowers gone to straw, a few green stems, or nothing in it at all.
        const { random } = context;
        const filling = random.next();
        if (filling < 0.45) {
            const dry = filling < 0.22;
            const mouth = plinth + 0.94 * scale;
            for (let stem = 0; stem < random.integer(3, 5); stem++) {
                const angle = random.range(0, Math.PI * 2);
                const reach = random.range(0.1, 0.32) * scale;
                const rise = random.range(0.35, 0.7) * scale;
                const tip: Vec3 = [Math.cos(angle) * reach, mouth + rise, Math.sin(angle) * reach];
                mesh.tube(dry ? 'woodPanel' : 'leaf', [0, mouth, 0], tip, 0.006, 4);
                if (!dry || stem % 2) mesh.sphere(dry ? 'cardboard' : 'plasticRed', tip, 0.04, 5);
            }
        }
        context.addBoxCollider({ x0: -0.36, z0: -0.36, x1: 0.36, z1: 0.36 });
    });

/** A two-tier room-service trolley under a white cloth, a silver dome, a bottle and glasses, left where it stopped. */
export const addServiceTrolley = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (const x of [-0.4, 0.4]) {
            for (const z of [-0.22, 0.22]) mesh.tube('chrome', [x, 0.07, z], [x, 0.85, z], 0.015, 5);
            mesh.tube('rubber', [x - 0.02, 0.05, -0.22], [x + 0.02, 0.05, -0.22], 0.05, 8, true);
            mesh.tube('rubber', [x - 0.02, 0.05, 0.22], [x + 0.02, 0.05, 0.22], 0.05, 8, true);
        }
        mesh.roundedBox('chrome', [-0.45, 0.2, -0.27], [0.45, 0.23, 0.27], 0.01, 1);
        mesh.roundedBox('plasticWhite', [-0.46, 0.85, -0.28], [0.46, 0.89, 0.28], 0.01, 1);
        mesh.tube('chrome', [-0.42, 0.89, -0.3], [0.42, 0.89, -0.3], 0.012, 5);
        const dome = random.chance(0.6);
        if (dome) {
            const at = random.range(-0.2, 0.15);
            mesh.cylinder('plasticWhite', [at, 0], 0.15, [0.89, 0.9], { segments: 10 });
            mesh.sphere('chrome', [at, 0.9, 0], 0.13, 8);
        } else
            mesh.orientedBox(
                'plasticWhite',
                [random.range(-0.2, 0.2), 0.9, 0],
                [0.26, 0.01, 0.26],
                [0, random.range(-1, 1), 0],
            );
        if (random.chance(0.6))
            mesh.cylinder('glass', [0.3, random.range(-0.1, 0.1)], 0.04, [0.89, 1.1], { segments: 6 });
        if (random.chance(0.5))
            mesh.cylinder('glass', [0.22, 0.12], 0.025, [0.89, 0.97], { segments: 6, capped: false });
        if (random.chance(0.5))
            mesh.orientedBox('chrome', [-0.2, 0.235, 0.0], [0.34, 0.02, 0.24], [0, random.range(-0.4, 0.4), 0]);
        context.addBoxCollider({ x0: -0.48, z0: -0.3, x1: 0.48, z1: 0.3 });
    });

/** A tray of an eaten supper left on the floor by a door: plate, cloche, a glass, a folded napkin. */
export const addRoomTray = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.roundedBox('chrome', [-0.25, 0, -0.17], [0.25, 0.025, 0.17], 0.008, 1);
        const plate = random.range(-0.08, 0.08);
        mesh.cylinder('plasticWhite', [plate, 0], 0.1, [0.025, 0.035], { segments: 10 });
        if (random.chance(0.5)) mesh.sphere('chrome', [plate, 0.035, 0], 0.09, 7);
        mesh.cylinder('glass', [0.17, -0.08], 0.03, [0.025, 0.1], { segments: 6, capped: false });
        if (random.chance(0.6))
            mesh.orientedBox('plasticWhite', [-0.17, 0.035, 0.07], [0.1, 0.02, 0.08], [0, random.range(-1, 1), 0]);
        context.addBoxCollider({ x0: -0.27, z0: -0.19, x1: 0.27, z1: 0.19 });
    });

/** A gilt ballroom chair with a velvet seat, facing +z; `fallen` it lies on its side, offering no seat. */
export const addGiltChair = (context: ChunkContext, placement: PropPlacement, fallen = false): void => {
    const draw = () => {
        const { mesh } = context;
        for (const [x, z] of [
            [-0.2, -0.2],
            [0.2, -0.2],
            [-0.2, 0.2],
            [0.2, 0.2],
        ] as Vec2[])
            addTurnedLeg(mesh, 'gold', [x, z], 0.42, 0.02);
        mesh.roundedBox('velvet', [-0.23, 0.42, -0.23], [0.23, 0.48, 0.23], 0.02, 1);
        mesh.box('gold', [-0.23, 0.4, -0.23], [0.23, 0.42, 0.23]);
        for (const x of [-0.2, 0.2]) mesh.box('gold', [x - 0.015, 0.48, -0.235], [x + 0.015, 0.95, -0.205]);
        mesh.roundedBox('gold', [-0.22, 0.88, -0.24], [0.22, 0.97, -0.2], 0.015, 1);
        mesh.roundedBox('velvet', [-0.17, 0.58, -0.225], [0.17, 0.84, -0.2], 0.02, 1);
    };
    if (!fallen) {
        context.withFrame(placement, () => {
            draw();
            context.addBoxCollider({ x0: -0.25, z0: -0.25, x1: 0.25, z1: 0.25 });
            context.addSeat([0, 0.48, 0.02]);
        });
        return;
    }
    // On its side the footprint is long: the collider is drawn upright, the mesh in a rolled frame.
    context.withFrame(placement, () => {
        context.withoutSeats(() =>
            context.withFrame({ position: [0, 0], turns: 0, elevation: 0.25, pose: { roll: Math.PI / 2 } }, draw),
        );
        context.addBoxCollider({ x0: -1.0, z0: -0.25, x1: 0.02, z1: 0.25 });
    });
};
