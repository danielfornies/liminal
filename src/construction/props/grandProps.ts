import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { band, rivet } from '../elements/fixings';
import { addGlow } from '../elements/lighting';
import { drawCushion, drawDrape } from '../elements/soft';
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

/** The finer parts of a chandelier, drawn only where detail allows. */
const drawChandelierDetails = (
    context: ChunkContext,
    x: number,
    z: number,
    bottom: number,
    hub: number,
    rings: Vec2[],
): void => {
    const { mesh } = context;
    // A gilt hoop joining each ring's arms, crystal pendants hung round it, rosettes where the arms leave the stem,
    // and a long strand of beads falling from the foot of the stem to a final drop.
    for (const [ring, height] of rings) {
        band(mesh, 'gold', [x, height - 0.1, z], ring * 0.82, 0.01 * 2);
        const pendants = Math.max(6, Math.round(ring * 6));
        for (let pendant = 0; pendant < pendants; pendant++) {
            const angle = ((pendant + 0.5) / pendants) * Math.PI * 2;
            addCrystal(
                mesh,
                [x + Math.cos(angle) * ring * 0.82, height - 0.1 - 0.02, z + Math.sin(angle) * ring * 0.82],
                pendant % 2 ? 0.8 : 1.1,
            );
        }
    }
    band(mesh, 'gold', [x, hub + 0.12, z], 0.09, 0.012 * 2);
    band(mesh, 'gold', [x, hub - 0.08, z], 0.11, 0.012 * 2);
    for (let bead = 0; bead < 5; bead++)
        mesh.sphere('glass', [x, bottom - 0.12 - bead * 0.045, z], 0.02 - bead * 0.002, 5);
    addCrystal(mesh, [x, bottom - 0.3, z], 2);
};

/**
 * A gilded chandelier hanging from the ceiling at `center`: a turned stem, S-curved arms ending in candle
 * cups and bulbs, crystal drops and swags, its lowest point at `bottom`. A `radius` over 0.7 adds an upper ring, and
 * one out of doors hangs from whatever is at `top`.
 */
export const addChandelier = (
    context: ChunkContext,
    [x, z]: Vec2,
    bottom: number,
    radius = 0.8,
    top = context.headroom,
): void => {
    const { mesh } = context;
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
    context.withDetail('chandelierTrim', () => drawChandelierDetails(context, x, z, bottom, hub, rings), true);
};

/** What a sitter left in an armchair: a throw over an arm, a cushion slid to the floor, a book on the seat. */
const leaveInArmchair = (context: ChunkContext, cover: MaterialKey, armed: boolean): void => {
    const { mesh } = context;
    const { random } = context;
    const extra = random.next();
    if (extra < 0.1 && armed)
        mesh.orientedBox('fabricDark', [0.36, 0.64, 0.05], [0.16, 0.05, 0.5], [0.1, 0.05, 0.25], 0.02);
    else if (extra >= 0.1 && extra < 0.2)
        mesh.orientedBox(cover, [0.15, 0.04, 0.68], [0.36, 0.08, 0.34], [0, random.range(-1, 1), 0], 0.03);
    else if (extra < 0.24)
        mesh.orientedBox('cardboard', [0.05, 0.495, 0.1], [0.2, 0.03, 0.14], [0, random.range(-0.8, 0.8), 0]);
};

/** What an armchair or a bench is covered in: velvet mostly, damask, wool, a faded linen. */
const upholsteries = [
    'velvet',
    'velvet',
    'damask',
    'fabricDark',
    'fabric',
    'linen',
    'grandVelvetGreen',
    'grandVelvetBlue',
    'grandLeather',
    'grandSilkRose',
] as const;

/** The wood or metal of a piece's legs and trim: gilt mostly, brass, dark wood. */
const trims = [
    'gold',
    'gold',
    'brass',
    'woodPanel',
    'teak',
    'bronze',
    'grandEbony',
    'grandLacquer',
    'grandOak',
] as const;

/** The armchair's frames: a wing chair, a low club chair, a tub that wraps round the sitter. */
const armchairStyles = { wing: 3, club: 1.6, tub: 1.2 };

/** The back and arms of a wing armchair: buttoned back, rolled arms. */
const drawWingChair = ({ mesh }: ChunkContext, cover: MaterialKey): void => {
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
};

/** A low square club chair: a slab back, blocky padded arms, a loose cushion. */
const drawClubChair = ({ mesh, random }: ChunkContext, cover: MaterialKey): void => {
    mesh.roundedBox(cover, [-0.31, 0.37, -0.22], [0.31, 0.48, 0.38], 0.05, 2);
    const lean = random.range(0.0, 0.08);
    mesh.roundedBox(cover, [-0.4, 0.38, -0.42], [0.4, 0.9 + lean, -0.2], 0.05, 1);
    for (const side of [-1, 1]) {
        const x = side * 0.34;
        mesh.roundedBox(cover, [x - 0.07, 0.38, -0.4], [x + 0.07, 0.64, 0.4], 0.04, 1);
    }
    if (random.chance(0.4)) mesh.roundedBox(cover, [-0.2, 0.55, -0.2], [0.2, 0.8, -0.16], 0.07, 1);
};

/** A tub chair: a back that curves round the sitter, built from upright staves, and a deep cushion. */
const drawTubChair = ({ mesh }: ChunkContext, cover: MaterialKey): void => {
    mesh.roundedBox(cover, [-0.31, 0.37, -0.28], [0.31, 0.48, 0.36], 0.05, 2);
    for (let stave = 0; stave < 7; stave++) {
        const angle = -1.1 + stave * (2.2 / 6);
        const reach = 0.37;
        const rim = 0.62 + 0.18 * Math.cos(angle * 1.4);
        mesh.orientedBox(
            cover,
            [Math.sin(angle) * reach, 0.38 + rim / 2 - 0.19, -0.02 - Math.cos(angle) * reach],
            [0.17, rim - 0.19, 0.07],
            [0, -angle, 0],
            0.025,
        );
    }
    mesh.tube(cover, [-0.37, 0.88, -0.22], [0.37, 0.88, -0.22], 0.03, 6);
};

/** The finer parts of an armchair, drawn only where detail allows. */
const drawArmchairDetails = (
    context: ChunkContext,
    upholstery: MaterialKey,
    trim: 'brass' | 'bronze' | 'gold' | 'grandEbony' | 'grandLacquer' | 'grandOak' | 'teak' | 'woodPanel',
    style: 'club' | 'tub' | 'wing',
    legHeight: number,
): void => {
    const { mesh } = context;
    // A skirt and gilt gimp under the seat, a welt along its front edge, nailheads on the arms, stretchers
    // between the legs, brass cups on the feet and buttons in the back.
    mesh.box(upholstery, [-0.4, legHeight - 0.05, 0.38], [0.4, legHeight + 0.01, 0.405], ['top']);
    mesh.box(trim, [-0.4, legHeight - 0.005, 0.4], [0.4, legHeight + 0.012, 0.41]);
    mesh.tube(trim, [-0.38, 0.375, 0.4], [0.38, 0.375, 0.4], 0.012, 6);
    for (const x of [-0.33, 0.33]) {
        mesh.tube(trim, [x, 0.07, -0.33], [x, 0.07, 0.33], 0.01, 5);
        for (const z of [-0.33, 0.33]) mesh.cylinder('brass', [x, z], 0.026, [0, 0.025], { segments: 6 });
    }
    mesh.tube(trim, [-0.33, 0.07, 0], [0.33, 0.07, 0], 0.01, 5);
    if (style !== 'tub')
        for (const side of [-1, 1])
            for (let nail = 0; nail < 7; nail++)
                rivet(mesh, 'brass', [side * 0.4, 0.42 + (style === 'club' ? 0.02 : 0.08), -0.25 + nail * 0.09], 0.009);
    if (style === 'club')
        for (let button = 0; button < 6; button++)
            rivet(mesh, upholstery, [-0.25 + (button % 3) * 0.25, 0.55 + Math.floor(button / 3) * 0.18, -0.195], 0.016);
    if (style === 'tub')
        for (let button = 0; button < 5; button++)
            rivet(mesh, upholstery, [-0.25 + button * 0.125, 0.62, -0.36], 0.017);
};

/** An armchair on turned legs, facing +z: wing, club or tub, in velvet, damask or wool, on gilt or dark wood. */
export const addArmchair = (context: ChunkContext, placement: PropPlacement, cover?: MaterialKey): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const upholstery = cover ?? random.pick(upholsteries);
        const trim = random.pick(trims);
        const style = random.weighted<keyof typeof armchairStyles>(armchairStyles);
        const legHeight = style === 'club' ? 0.12 : 0.18;
        for (const leg of [
            [-0.33, -0.33],
            [0.33, -0.33],
            [-0.33, 0.33],
            [0.33, 0.33],
        ] as Vec2[])
            if (style === 'club')
                mesh.box(trim, [leg[0] - 0.03, 0, leg[1] - 0.03], [leg[0] + 0.03, 0.14, leg[1] + 0.03]);
            else addTurnedLeg(mesh, trim, leg, legHeight, 0.028);
        mesh.roundedBox(upholstery, [-0.4, legHeight, -0.4], [0.4, 0.38, 0.4], 0.04);
        if (style === 'wing') mesh.box(trim, [-0.41, 0.18, 0.395], [0.41, 0.21, 0.41], ['n']);
        if (style === 'wing') drawWingChair(context, upholstery);
        else if (style === 'club') drawClubChair(context, upholstery);
        else drawTubChair(context, upholstery);
        context.withDetail(
            'armchairTrim',
            () => drawArmchairDetails(context, upholstery, trim, style, legHeight),
            true,
        );
        leaveInArmchair(context, upholstery, style !== 'tub');
        context.addBoxCollider({ x0: -0.45, z0: -0.42, x1: 0.45, z1: 0.42 });
        context.addSeat([0, 0.48, 0.05]);
        context.addSurface({ x0: -0.25, z0: -0.12, x1: 0.25, z1: 0.32 }, 0.48, 'seat');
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

/** The wood or stone of a side table. */
const tableTops = [
    'teak',
    'teak',
    'woodPanel',
    'marbleBlack',
    'marbleWhite',
    'gold',
    'grandRoseMarble',
    'grandGreenMarble',
    'grandEbony',
] as const;

/** The table under a lamp: a turned pedestal, a square stand on four legs with a drawer, or a drum. */
const drawLampTableBase = ({ mesh, random }: ChunkContext, style: 'pedestal' | 'square' | 'drum'): void => {
    const wood = random.pick(tableTops);
    if (style === 'pedestal') {
        mesh.lathe(wood === 'gold' ? 'gold' : 'teak', [0, 0, 0], lampTableProfiles.table, 20);
        return;
    }
    if (style === 'square') {
        for (const x of [-0.24, 0.24])
            for (const z of [-0.24, 0.24]) addTurnedLeg(mesh, 'woodPanel', [x, z], 0.58, 0.022);
        mesh.roundedBox(wood, [-0.29, 0.58, -0.29], [0.29, 0.645, 0.29], 0.012, 1);
        mesh.box('woodPanel', [-0.26, 0.5, -0.26], [0.26, 0.58, 0.26]);
        if (random.chance(0.4)) mesh.box('brass', [-0.05, 0.53, 0.26], [0.05, 0.545, 0.275]);
        return;
    }
    mesh.cylinder('woodPanel', [0, 0], 0.22, [0, 0.6], { segments: 14 });
    mesh.cylinder('gold', [0, 0], 0.225, [0.3, 0.315], { segments: 14, capped: false });
    mesh.cylinder(wood, [0, 0], 0.29, [0.6, 0.645], { segments: 14 });
};

/** The lamp table trim of a lamp table, drawn only where detail allows. */
const drawLampTableLampTableTrimDetails = (context: ChunkContext, tableStyle: 'drum' | 'pedestal' | 'square'): void => {
    const { mesh } = context;
    // A gilt gallery round a pedestal top, a pull and keyhole plate on the square stand's drawer, gilt rings on the drum's foot.
    if (tableStyle === 'pedestal') {
        band(mesh, 'gold', [0, 0.65, 0], 0.32, 0.007 * 2);
        for (const turn of [0, 2.1, 4.2])
            mesh.tube(
                'gold',
                [Math.cos(turn) * 0.06, 0.1, Math.sin(turn) * 0.06],
                [Math.cos(turn) * 0.22, 0.01, Math.sin(turn) * 0.22],
                0.012,
                5,
            );
        band(mesh, 'gold', [0, 0.3, 0], 0.062, 0.008 * 2);
    } else if (tableStyle === 'square') {
        for (const side of [-1, 1])
            mesh.box('gold', [side * 0.24 - 0.012, 0.48, -0.25], [side * 0.24 + 0.012, 0.5, 0.25]);
        mesh.box('woodPanel', [-0.22, 0.52, 0.26], [0.22, 0.575, 0.27]);
        rivet(mesh, 'brass', [0, 0.545, 0.275], 0.012);
        for (const z of [-0.24, 0.24]) mesh.tube('woodPanel', [-0.24, 0.12, z], [0.24, 0.12, z], 0.008, 5);
    } else {
        band(mesh, 'gold', [0, 0.6, 0], 0.22, 0.008 * 2);
        band(mesh, 'gold', [0, 0.02, 0], 0.225, 0.01 * 2);
        band(mesh, 'gold', [0, 0.45, 0], 0.222, 0.006 * 2);
    }
};

/** The lamp trim of a lamp table, drawn only where detail allows. */
const drawLampTableLampTrimDetails = (
    context: ChunkContext,
    base: 'brass' | 'bronze' | 'celadon' | 'porcelain',
): void => {
    const { mesh } = context;
    // Braided trim round the shade's rim and neck, a brass harp over the bulb, the socket and a cord.
    band(mesh, 'brass', [0, 0.935, 0], 0.2, 0.004 * 2);
    band(mesh, 'brass', [0, 1.205, 0], 0.13, 0.004 * 2);
    for (const x of [-0.05, 0.05]) mesh.tube('brass', [x, 0.9, 0], [0, 1.2, 0], 0.003, 4);
    mesh.cylinder('brass', [0, 0], 0.025, [0.95, 0.985], { segments: 8 });
    mesh.tube('rubber', [0.06, 0.66, 0], [0.3, 0.645, 0.1], 0.004, 4);
    band(mesh, base, [0, 0.77, 0], 0.07, 0.01 * 2);
    mesh.lathe(
        base,
        [0, 1.05, 0],
        [
            [0, 0],
            [0.03, 0.01],
            [0.012, 0.06],
            [0, 0.07],
        ],
        6,
    );
};

/**
 * A small side table, with a shaded lamp on it when `lamp` is set, glowing unless not `lit`. It comes as a
 * turned pedestal, a square stand or a drum; one with no lamp offers its top to what is left on it.
 */
export const addLampTable = (context: ChunkContext, placement: PropPlacement, lamp = true, lit = true): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const tableStyle = random.weighted({ pedestal: 3, square: 2, drum: 1.4 });
        drawLampTableBase(context, tableStyle);
        context.withDetail('lampTableTrim', () => drawLampTableLampTableTrimDetails(context, tableStyle));
        if (lamp) {
            // The lamp stands a little off the middle, not always the same way round.
            const [dx, dz] = [random.range(-0.07, 0.07), random.range(-0.05, 0.05)];
            const base = random.pick(['brass', 'brass', 'porcelain', 'celadon', 'bronze'] as const);
            const shade = random.pick(['plasticBeige', 'plasticBeige', 'plasticWhite', 'linen'] as const);
            context.withFrame({ position: [dx, dz], turns: 0 }, () => {
                mesh.lathe(base, [0, 0.645, 0], lampTableProfiles.lampBase, 12);
                const bulb = (slot: SlotInput) => mesh.sphere(slot, [0, 1.02, 0], 0.045, 8);
                if (lit)
                    addGlow(
                        context,
                        'bulbWarm',
                        { behavior: steadyLight, lightPosition: [0, 1.05, 0], candela: 3 },
                        bulb,
                    );
                else bulb('plasticWhite');
                mesh.lathe(shade, [0, 0.93, 0], lampTableProfiles.shadeOutside, 16);
                mesh.lathe(shade, [0, 0.93, 0], lampTableProfiles.shadeInside, 16);
                mesh.sphere('brass', [0, 1.23, 0], 0.015, 6);
                context.withDetail('lampTrim', () => drawLampTableLampTrimDetails(context, base));
            });
            // Left on the top: a book, a glass, an ashtray, a folded paper, or nothing.
            const top = random.next();
            const spot: Vec3 = [
                random.range(0.1, 0.18) * (random.chance(0.5) ? 1 : -1),
                0.645,
                random.range(-0.16, 0.16),
            ];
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
            else if (top < 0.58)
                mesh.orientedBox(
                    'plasticWhite',
                    [spot[0], 0.65, spot[2]],
                    [0.2, 0.008, 0.14],
                    [0, random.range(-1, 1), 0],
                );
        } else context.addSurface({ x0: -0.2, z0: -0.2, x1: 0.2, z1: 0.2 }, 0.645, 'table');
        context.addCircleCollider([0, 0], 0.34);
    });

/** The wood a reception desk is panelled in. */
const deskWoods = ['woodPanel', 'woodPanel', 'teak', 'woodPanel', 'grandOak', 'grandEbony', 'grandLacquer'] as const;

/** A reception counter's marble top, or something humbler. */
const deskTops = [
    'marbleWhite',
    'marbleWhite',
    'marbleBlack',
    'marbleChecker',
    'teak',
    'grandGreenMarble',
    'grandRoseMarble',
    'grandLeatherBlack',
] as const;

/** The finer parts of a reception desk, drawn only where detail allows. */
const drawReceptionDeskDetails = (
    context: ChunkContext,
    half: number,
    wood: 'grandEbony' | 'grandLacquer' | 'grandOak' | 'teak' | 'woodPanel',
    inlay: 'brass' | 'bronze' | 'gold',
    flat: boolean,
    panels: number,
    panelWidth: number,
): void => {
    const { mesh } = context;
    // A fillet inside each raised panel, rosettes at their corners, capitals and bases on the pilasters, a cove under the top.
    for (let panel = 0; panel < panels; panel++) {
        const x0 = -half + panel * panelWidth;
        if (!flat) {
            mesh.box(inlay, [x0 + 0.12, 0.27, 0.36], [x0 + panelWidth - 0.12, 0.275, 0.364]);
            mesh.box(inlay, [x0 + 0.12, 0.87, 0.36], [x0 + panelWidth - 0.12, 0.875, 0.364]);
            for (const [x, y] of [
                [x0 + 0.12, 0.27],
                [x0 + panelWidth - 0.12, 0.27],
                [x0 + 0.12, 0.87],
                [x0 + panelWidth - 0.12, 0.87],
            ])
                rivet(mesh, inlay, [x, y, 0.364], 0.014);
        }
        mesh.box(inlay, [x0 - 0.03, 0.96, 0.33], [x0 + 0.03, 1.02, 0.375]);
        mesh.box(inlay, [x0 - 0.03, 0.12, 0.33], [x0 + 0.03, 0.17, 0.375]);
    }
    mesh.box(wood, [-half - 0.03, 1.0, -0.39], [half + 0.03, 1.04, 0.38]);
    mesh.box(inlay, [-half, 0.99, 0.37], [half, 0.996, 0.376]);
};

/** A panelled reception counter `length` long along x, its guests' side at +z, with a bell and a ledger. */
export const addReceptionDesk = (context: ChunkContext, placement: PropPlacement, length: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const wood = random.pick(deskWoods);
        const inlay = random.pick(['brass', 'brass', 'gold', 'bronze'] as const);
        const top = random.pick(deskTops);
        const flat = random.chance(0.25);
        mesh.box(wood, [-half, 0.1, -0.35], [half, 1.04, 0.33], ['bottom']);
        mesh.roundedBox(wood, [-half - 0.02, 0, -0.37], [half + 0.02, 0.12, 0.37], 0.02, 1);
        mesh.roundedBox(wood, [-half - 0.02, 1.02, -0.37], [half + 0.02, 1.08, 0.37], 0.015, 1);
        const panels = Math.max(1, Math.round(length / 0.8));
        const panelWidth = length / panels;
        for (let panel = 0; panel < panels; panel++) {
            const x0 = -half + panel * panelWidth;
            mesh.box(inlay, [x0 - 0.01, 0.12, 0.33], [x0 + 0.01, 1.02, 0.36]);
            // Plain boards on some, raised panels on most.
            if (!flat) mesh.roundedBox(wood, [x0 + 0.08, 0.22, 0.33], [x0 + panelWidth - 0.08, 0.92, 0.36], 0.02, 1);
            else mesh.box(wood, [x0 + 0.05, 0.3, 0.33], [x0 + panelWidth - 0.05, 0.34, 0.345]);
        }
        mesh.box(inlay, [half - 0.01, 0.12, 0.33], [half + 0.01, 1.02, 0.36]);
        context.withDetail('receptionMouldings', () =>
            drawReceptionDeskDetails(context, half, wood, inlay, flat, panels, panelWidth),
        );
        mesh.roundedBox(top, [-half - 0.05, 1.08, -0.41], [half + 0.05, 1.13, 0.41], 0.015, 1);
        mesh.box(inlay, [-half, 0.06, 0.37], [half, 0.1, 0.39]);
        const bellX = half * random.range(0.2, 0.7) * (random.chance(0.2) ? -1 : 1);
        const bellZ = random.range(0.0, 0.2);
        const bell = random.chance(0.85);
        if (bell) mesh.cylinder(wood, [bellX, bellZ], 0.06, [1.13, 1.15], { segments: 12 });
        if (bell)
            mesh.lathe(
                inlay,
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
        const bookX = bellX > 0 ? random.range(-half * 0.6, -half * 0.1) : random.range(half * 0.1, half * 0.6);
        const bookYaw = random.range(-0.25, 0.25);
        const ledger = random.chance(0.75);
        if (ledger) {
            mesh.orientedBox('velvet', [bookX, 1.15, 0.1], [0.4, 0.04, 0.3], [0, bookYaw, 0], 0.008);
            mesh.orientedBox('plasticWhite', [bookX, 1.1485, 0.1], [0.38, 0.03, 0.28], [0, bookYaw, 0]);
            mesh.tube('gold', [bookX + 0.25, 1.135, 0.1], [bookX + 0.38, 1.135, 0.18], 0.005, 5);
        } else mesh.orientedBox('plasticBeige', [bookX, 1.135, 0.1], [0.22, 0.01, 0.3], [0, bookYaw, 0]);
        // Behind the bell: a banker's lamp, a vase of something, a brass pen stand, or bare marble.
        const dressing = random.next();
        const dressingX = bellX > 0 ? half - 0.25 : -half + 0.25;
        if (dressing < 0.18) {
            mesh.cylinder('brass', [dressingX, -0.2], 0.07, [1.13, 1.15], { segments: 8 });
            mesh.tube('brass', [dressingX, 1.15, -0.2], [dressingX, 1.36, -0.2], 0.01, 5);
            mesh.box('celadon', [dressingX - 0.12, 1.34, -0.26], [dressingX + 0.12, 1.4, -0.14]);
        } else if (dressing < 0.36) {
            mesh.cylinder('porcelain', [dressingX, -0.15], 0.07, [1.13, 1.32], { segments: 8 });
            for (let stem = 0; stem < 3; stem++)
                mesh.tube(
                    'leaf',
                    [dressingX, 1.32, -0.15],
                    [dressingX + random.range(-0.12, 0.12), 1.55, -0.15 + random.range(-0.1, 0.1)],
                    0.005,
                    4,
                );
        } else if (dressing < 0.46) mesh.cylinder('brass', [dressingX, -0.1], 0.03, [1.13, 1.2], { segments: 6 });
        // Between the book and the bell the marble is bare: leave it to whatever is left there.
        const [lo, hi] = [Math.min(bellX, bookX), Math.max(bellX, bookX)];
        const gap: [number, number] = [lo + (lo === bookX ? 0.42 : 0.12), hi - (hi === bookX ? 0.3 : 0.12)];
        if (gap[1] - gap[0] >= 0.4) context.addSurface({ x0: gap[0], z0: -0.3, x1: gap[1], z1: 0.3 }, 1.13, 'counter');
        const outer: [number, number] = bellX > 0 ? [bellX + 0.12, dressingX - 0.2] : [dressingX + 0.2, bellX - 0.12];
        if (outer[1] - outer[0] >= 0.4)
            context.addSurface({ x0: outer[0], z0: 0.0, x1: outer[1], z1: 0.35 }, 1.13, 'counter');
        if (random.chance(0.5)) {
            const keyX = gap[1] - gap[0] >= 0.4 ? (gap[0] + gap[1]) / 2 : bellX;
            mesh.orientedBox(
                'brass',
                [keyX, 1.135, random.range(-0.1, 0.2)],
                [0.05, 0.01, 0.025],
                [0, random.range(-3, 3), 0],
            );
        }
        context.addBoxCollider({ x0: -half - 0.05, z0: -0.41, x1: half + 0.05, z1: 0.41 });
    });

/** Left about a bed: an open suitcase, a towel, a pillow on the floor, a tray. True if the bed's top is taken. */
const leaveOnBed = (context: ChunkContext, hw: number): boolean => {
    const { mesh, random } = context;
    const left = random.next();
    const span = hw / 0.8;
    if (left < 0.06) {
        const yaw = random.range(-0.3, 0.3);
        mesh.orientedBox('woodPanel', [0.1 * span, 0.62, 0.5], [0.6 * span, 0.1, 0.42], [0, yaw, 0], 0.03);
        mesh.orientedBox(
            'velvet',
            [0.1 * span + Math.sin(yaw) * 0.2, 0.8, 0.5 - 0.22],
            [0.58 * span, 0.4, 0.04],
            [-0.5, yaw, 0],
            0.02,
        );
        return true;
    }
    if (left < 0.12) {
        mesh.orientedBox(
            'plasticWhite',
            [random.range(-0.3, 0.3) * span, 0.585, 0.75],
            [0.4, 0.05, 0.3],
            [0, random.range(-0.5, 0.5), 0],
            0.02,
        );
        return true;
    }
    if (left < 0.2)
        mesh.orientedBox(
            'plasticWhite',
            [random.pick([-1, 1]) * (hw - 0.02), 0.09, random.range(-0.5, 0.2)],
            [0.62, 0.14, 0.4],
            [0.1, random.range(-1.2, 1.2), 0.1],
            0.06,
        );
    else if (left < 0.26) {
        mesh.orientedBox('chrome', [-0.2 * span, 0.575, 0.6], [0.4, 0.015, 0.28], [0, random.range(-0.3, 0.3), 0]);
        mesh.cylinder('glass', [-0.1 * span, 0.6], 0.03, [0.59, 0.67], { segments: 6, capped: false });
        return true;
    }
    return false;
};

/** The finer parts of a headboard, drawn only where detail allows. */
const drawHeadboardDetails = (
    context: ChunkContext,
    style: 'arched' | 'low' | 'panel' | 'rails',
    hw: number,
    upholstery:
        | 'damask'
        | 'fabric'
        | 'fabricDark'
        | 'grandLeather'
        | 'grandSilkRose'
        | 'grandVelvetBlue'
        | 'grandVelvetGreen'
        | 'linen'
        | 'velvet',
): void => {
    const { mesh } = context;
    // Finials on the posts and buttons or nailheads set into the board.
    const top = { arched: 1.4, panel: 1.3, rails: 1.1, low: 0.8 }[style];
    for (const x of [-(hw + 0.05), hw + 0.05]) {
        const z = style === 'arched' ? -1.085 : -1.08;
        mesh.sphere('gold', [x, top + 0.04, z], 0.03, 6);
        mesh.cylinder('gold', [x, z], 0.015, [top - 0.02, top + 0.02], { segments: 6 });
    }
    if (style === 'panel' || style === 'arched')
        for (let row = 0; row < 3; row++)
            for (let column = 0; column < Math.round(hw * 5); column++)
                rivet(
                    mesh,
                    upholstery,
                    [
                        -hw * 0.7 + column * ((hw * 1.4) / Math.max(1, Math.round(hw * 5) - 1)) + (row % 2) * 0.05,
                        0.75 + row * 0.12,
                        style === 'arched' ? -1.11 : -1.06,
                    ],
                    0.014,
                );
};

/** A bed's headboard at -z, `hw` the half width of the mattress: arched, panelled, railed or a low board. */
const drawHeadboard = (context: ChunkContext, style: 'arched' | 'panel' | 'rails' | 'low', hw: number): void => {
    const { mesh, random } = context;
    const [wood, upholstery] = [random.pick(['woodPanel', 'teak'] as const), random.pick(upholsteries)];
    if (style === 'arched') {
        const arch = Array.from({ length: 9 }, (_, step): Vec2 => {
            const t = step / 8;
            const xx = -(hw + 0.05) + t * (2 * hw + 0.1);
            return [xx, 1.15 + Math.sin(t * Math.PI) * 0.18];
        });
        mesh.withFrame({ position: [0, 0], turns: 1 }, () => {
            mesh.extrudeSide(wood, [[-(hw + 0.05), 0], [hw + 0.05, 0], ...arch.reverse()], [1.05, 1.12], 0.015);
            mesh.roundedBox(upholstery, [1.03, 0.6, -hw * 0.85], [1.055, 1.12, hw * 0.85], 0.02, 1);
        });
    } else if (style === 'panel') {
        mesh.roundedBox(wood, [-(hw + 0.05), 0.1, -1.12], [hw + 0.05, 1.3, -1.06], 0.02, 1);
        const quilted = random.chance(0.6);
        if (quilted) mesh.roundedBox(upholstery, [-hw * 0.9, 0.6, -1.06], [hw * 0.9, 1.15, -1.0], 0.025, 1);
    } else if (style === 'rails') {
        const bars = Math.round(hw * 9);
        for (let bar = 0; bar <= bars; bar++) {
            const x = -hw + (bar / bars) * hw * 2;
            mesh.tube('brass', [x, 0.3, -1.08], [x, 1.05 + (bar % 2) * 0.05, -1.08], 0.01, 5);
        }
        for (const y of [0.55, 1.05]) mesh.tube('brass', [-hw, y, -1.08], [hw, y, -1.08], 0.015, 6);
        for (const x of [-hw, hw]) mesh.sphere('brass', [x, 1.1, -1.08], 0.028, 6);
    } else mesh.roundedBox(wood, [-(hw + 0.03), 0.1, -1.1], [hw + 0.03, 0.8, -1.05], 0.02, 1);
    context.withDetail('headboardTrim', () => drawHeadboardDetails(context, style, hw, upholstery), true);
};

/** The finer parts of a bed, drawn only where detail allows. */
const drawBedDetails = (context: ChunkContext, spread: MaterialKey, hw: number, frame: 'teak' | 'woodPanel'): void => {
    const { mesh } = context;
    // A gilt moulding along the rail, brass cups on the feet, a footboard lip, a valance and a bolster roll at the head.
    mesh.box('gold', [-hw - 0.002, 0.2, -1.05], [-hw + 0.004, 0.22, 1.05]);
    mesh.box('gold', [hw - 0.004, 0.2, -1.05], [hw + 0.002, 0.22, 1.05]);
    mesh.box('gold', [-hw, 0.2, 1.05], [hw, 0.22, 1.056]);
    for (const [x, z] of [
        [-(hw - 0.06), -0.99],
        [hw - 0.06, -0.99],
        [-(hw - 0.06), 0.99],
        [hw - 0.06, 0.99],
    ])
        mesh.cylinder('brass', [x, z], 0.04, [0, 0.03], { segments: 8 });
    mesh.box(frame, [-hw, 0.3, 1.0], [hw, 0.62, 1.08]);
    mesh.tube('gold', [-hw + 0.04, 0.62, 1.04], [hw - 0.04, 0.62, 1.04], 0.014, 6);
    for (const x of [-hw + 0.04, hw - 0.04]) rivet(mesh, 'gold', [x, 0.64, 1.04], 0.025);
    mesh.box(spread, [-hw + 0.02, 0.1, 1.02], [hw - 0.02, 0.24, 1.035], ['n']);
};

/**
 * A bed, headboard at -z, double or single: an arched, panelled, railed or low headboard, a mattress, a
 * folded-back cover, pillows; made, or slept in. Its mattress offers its top to what is left on it.
 */
export const addBed = (context: ChunkContext, placement: PropPlacement, cover?: MaterialKey): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const spread = cover ?? random.pick(['damask', 'velvet', 'hotelCarpet', 'fabric', 'linen'] as const);
        const hw = random.pick([0.8, 0.8, 0.8, 0.66]);
        const frame = random.pick(['woodPanel', 'woodPanel', 'teak'] as const);
        mesh.roundedBox(frame, [-hw, 0.08, -1.05], [hw, 0.3, 1.05], 0.02, 1);
        for (const leg of [
            [-(hw - 0.06), -0.99],
            [hw - 0.06, -0.99],
            [-(hw - 0.06), 0.99],
            [hw - 0.06, 0.99],
        ] as Vec2[])
            addTurnedLeg(mesh, frame, leg, 0.1, 0.035);
        const unmade = random.chance(0.3);
        const turned = unmade ? 0.1 : -0.35;
        // Under the cover the mattress is drawn in, or its corners would come through where the cover rounds them.
        mesh.roundedBox('plasticWhite', [-(hw - 0.02), 0.3, -1.03], [hw - 0.02, 0.5, turned + 0.1], 0.05);
        mesh.box('plasticWhite', [-(hw - 0.1), 0.3, turned], [hw - 0.1, 0.45, 0.94], ['bottom', 'n']);
        drawDrape(mesh, spread, {
            top: { x0: -(hw - 0.02), z0: turned, x1: hw - 0.02, z1: 1.03 },
            height: 0.5,
            hang: { w: 0.26, e: 0.26, s: 0.26 },
            shoulder: 0.07,
            folds: 0.03,
            puff: 0.08,
        });
        drawCushion(mesh, spread, [0, 0.56, turned + 0.08], [hw * 2 + 0.1, 0.12, 0.22]);
        drawCushion(mesh, 'plasticWhite', [0, 0.52, -0.39], [hw * 2 - 0.02, 0.05, 0.17]);
        const pillows = hw > 0.7 ? [-0.38, 0.38] : [0];
        for (const x of pillows) {
            // Made, they lean on the headboard; turned back and slept in, they are squashed and slid.
            const pose = unmade
                ? { pitch: random.range(-0.2, 0.1), yaw: random.range(-0.3, 0.3), roll: random.range(-0.1, 0.1) }
                : { pitch: 0.14 };
            const [y, z] = unmade ? [0.57, -0.75] : [0.62, -0.78];
            mesh.withFrame(
                { position: [x, z], turns: 0, pose },
                () => drawCushion(mesh, 'plasticWhite', [0, 0, 0], [0.68, unmade ? 0.13 : 0.2, 0.42]),
                y,
            );
        }
        if (unmade) {
            const x = random.range(-0.3, 0.3);
            const yaw = random.range(-0.5, 0.5);
            mesh.withFrame(
                { position: [x, -0.1], turns: 0, pose: { yaw, roll: 0.08 } },
                () => drawCushion(mesh, 'plasticWhite', [0, 0, 0], [Math.min(0.9, hw * 1.1), 0.12, 0.5]),
                0.6,
            );
        }
        context.withDetail('bedDressing', () => drawBedDetails(context, spread, hw, frame));
        drawHeadboard(context, random.weighted({ arched: 3, panel: 2, rails: 1.4, low: 1 }), hw);
        if (!leaveOnBed(context, hw)) {
            context.addSurface({ x0: -(hw - 0.2), z0: unmade ? 0.3 : 0.1, x1: hw - 0.2, z1: 0.8 }, 0.56, 'bed');
            context.addSeat([0, 0.56, 0], { posture: 'lying', span: hw });
        }
        context.addBoxCollider({ x0: -(hw + 0.05), z0: -1.12, x1: hw + 0.05, z1: 1.07 });
    });

/** A frosted dish flush with the ceiling, in a brass rim with a finial at its middle. At 0 candela it is off. */
export const addFlushLight = (context: ChunkContext, [x, z]: Vec2, candela = 7): void => {
    const y = context.headroom;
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
    context.withDetail('flushLightScrews', () => {
        band(mesh, 'brass', [x, y - 0.05, z], 0.265, 0.01 * 2);
        for (let screw = 0; screw < 4; screw++) {
            const angle = (screw / 4) * Math.PI * 2 + Math.PI / 4;
            rivet(mesh, 'brass', [x + Math.cos(angle) * 0.25, y - 0.06, z + Math.sin(angle) * 0.25], 0.012);
        }
        band(mesh, 'brass', [x, y - 0.07, z], 0.15, 0.005 * 2);
    });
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

/** The finer parts of a banquette, drawn only where detail allows. */
const drawBanquetteDetails = (
    context: ChunkContext,
    length: number,
    half: number,
    style: 'plain' | 'slatted' | 'tufted',
    trim: 'brass' | 'bronze' | 'gold' | 'grandEbony' | 'grandLacquer' | 'grandOak' | 'teak' | 'woodPanel',
): void => {
    const { mesh } = context;
    // Nailheads along the front, a gilt gimp under the seat, a stretcher between the legs and brass feet.
    if (style !== 'slatted') {
        for (let nail = 0; nail < Math.round(length / 0.08); nail++)
            rivet(
                mesh,
                'brass',
                [-half + 0.06 + nail * ((length - 0.12) / (Math.round(length / 0.08) - 1)), 0.26, 0.255],
                0.008,
            );
        mesh.tube(trim, [-half + 0.04, 0.435, 0.245], [half - 0.04, 0.435, 0.245], 0.01, 5);
    }
    mesh.tube(trim, [-half + 0.08, 0.08, 0], [half - 0.08, 0.08, 0], 0.011, 5);
    for (const x of [-half + 0.08, half - 0.08])
        for (const z of [-0.2, 0.2]) mesh.cylinder('brass', [x, z], 0.026, [0, 0.022], { segments: 6 });
};

/**
 * A long bench on turned legs, its length along x: tufted velvet, plain padded leather and wool, or a slatted
 * gilt-framed seat. Now and then a cushion or a folded rug is left on it; otherwise its seat takes small things.
 */
export const addBanquette = (context: ChunkContext, placement: PropPlacement, length = 2): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const style = random.weighted({ tufted: 3, plain: 1.6, slatted: 1.2 });
        const upholstery = random.pick(upholsteries);
        const trim = random.pick(trims);
        const legHeight = random.range(0.18, 0.22);
        for (const x of [-half + 0.08, half - 0.08])
            for (const z of [-0.2, 0.2]) addTurnedLeg(mesh, trim, [x, z], legHeight, 0.025);
        mesh.box(trim, [-half + 0.02, legHeight - 0.03, -0.235], [half - 0.02, legHeight + 0.01, 0.235]);
        if (style === 'slatted') {
            const slats = 6;
            for (let slat = 0; slat < slats; slat++) {
                const z = -0.225 + (slat / (slats - 1)) * 0.45;
                mesh.roundedBox(trim, [-half, 0.4, z - 0.035], [half, 0.44, z + 0.035], 0.008, 1);
            }
            for (const x of [-half + 0.03, half - 0.03])
                mesh.box(trim, [x - 0.025, 0.2, -0.25], [x + 0.025, 0.4, 0.25]);
        } else {
            mesh.roundedBox(upholstery, [-half, 0.2, -0.25], [half, 0.44, 0.25], 0.06, 2);
            if (style === 'tufted') {
                const tufts = Math.max(2, Math.round(length / 0.25));
                for (let tuft = 0; tuft < tufts; tuft++) {
                    const x = -half + 0.12 + tuft * ((length - 0.24) / (tufts - 1));
                    for (const z of [-0.1, 0.1]) mesh.sphere(upholstery, [x + (z > 0 ? 0.06 : 0), 0.437, z], 0.016, 5);
                }
            } else mesh.box('gold', [-half, 0.2, 0.25], [half, 0.215, 0.255]);
        }
        context.withDetail('banquetteTrim', () => drawBanquetteDetails(context, length, half, style, trim), true);
        const extra = random.next();
        if (extra < 0.18)
            mesh.orientedBox(
                upholstery,
                [random.range(-half + 0.3, half - 0.3), 0.5, 0],
                [0.3, 0.1, 0.22],
                [0.1, random.range(-0.7, 0.7), 0.15],
                0.04,
            );
        else if (extra < 0.26)
            mesh.orientedBox(
                'fabricDark',
                [random.range(-half + 0.4, half - 0.4), 0.46, 0],
                [0.5, 0.05, 0.38],
                [0, random.range(-0.5, 0.5), 0],
                0.02,
            );
        else context.addSurface({ x0: -half + 0.15, z0: -0.17, x1: half - 0.15, z1: 0.17 }, 0.44, 'seat');
        context.addBoxCollider({ x0: -half, z0: -0.27, x1: half, z1: 0.27 });
        context.addSeat([0, 0.44, 0], { span: Math.max(0, half - 0.3), backless: true });
    });

/** The finer parts of a luggage cart, drawn only where detail allows. */
const drawLuggageCartDetails = (context: ChunkContext, metal: 'brass' | 'bronze' | 'chrome' | 'gold'): void => {
    const { mesh } = context;
    // A gallery rail round the deck, an axle with hubcaps under it, a rubber grip on the handle, side braces,
    // a foot brake pedal and a plaque on the back bar.
    mesh.tube(metal, [-0.5, 0.3, -0.3], [0.5, 0.3, -0.3], 0.008, 5);
    mesh.tube(metal, [-0.5, 0.3, 0.3], [0.5, 0.3, 0.3], 0.008, 5);
    for (const x of [-0.5, 0.5]) mesh.tube(metal, [x, 0.22, -0.3], [x, 0.3, -0.3], 0.008, 5);
    for (const z of [-0.25, 0.25]) mesh.tube(metal, [-0.45, 0.06, z], [0.45, 0.06, z], 0.012, 6);
    for (const x of [-0.49, 0.49]) for (const z of [-0.25, 0.25]) rivet(mesh, metal, [x, 0.06, z], 0.026);
    mesh.tube('rubber', [-0.2, 1.9 - 0.02, 0], [0.2, 1.9 - 0.02, 0], 0.025, 6, true);
    for (const x of [-0.45, 0.45]) {
        mesh.tube(metal, [x, 0.25, 0], [x + (x > 0 ? 0.05 : -0.05), 0.5, 0], 0.01, 5);
        mesh.torus(metal, [x, 0.6, 0], 0.02, 0.005, { axis: 'z' });
    }
    mesh.box('metalDark', [-0.4, 0.1, -0.33], [-0.2, 0.12, -0.2]);
    mesh.box('brass', [-0.06, 1.2, -0.02], [0.06, 1.3, 0.0], ['n']);
    mesh.tube(metal, [-0.45, 1.0, 0], [0.45, 1.0, 0], 0.01, 5);
};

/** A brass (or chrome, or bronze) luggage trolley with an arched handle, left wherever its last guest let go, perhaps still loaded. */
export const addLuggageCart = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const metal = random.pick(['brass', 'brass', 'chrome', 'bronze', 'gold'] as const);
        const deck = random.pick(['velvet', 'velvet', 'fabricDark', 'woodPanel', 'hotelCarpet'] as const);
        mesh.roundedBox(deck, [-0.5, 0.16, -0.3], [0.5, 0.22, 0.3], 0.02, 1);
        mesh.roundedBox(metal, [-0.52, 0.14, -0.32], [0.52, 0.17, 0.32], 0.012, 1);
        for (const x of [-0.45, 0.45]) {
            mesh.tube(metal, [x, 0.22, 0], [x, 1.45, 0], 0.02, 8);
            for (const z of [-0.25, 0.25]) {
                mesh.box(metal, [x - 0.019, 0.09, z - 0.02], [x + 0.019, 0.14, z + 0.02]);
                mesh.tube('rubber', [x - 0.02, 0.06, z], [x + 0.02, 0.06, z], 0.06, 10, true);
            }
            mesh.sphere(metal, [x, 0.22, 0], 0.035, 8);
        }
        mesh.torus(metal, [0, 1.45, 0], 0.45, 0.02, { axis: 'z', arc: Math.PI });
        mesh.sphere(metal, [0, 1.9, 0], 0.04, 8);
        mesh.tube(metal, [-0.45, 1.25, 0], [0.45, 1.25, 0], 0.015, 8);
        // Some carts have lost a rail, or a wheel, or never had the second bar.
        if (random.chance(0.35)) mesh.tube(metal, [-0.45, 0.7, 0], [0.45, 0.7, 0], 0.012, 6);
        const load = random.next();
        const hangers = random.integer(0, 3);
        for (let hanger = 0; hanger < hangers; hanger++) {
            const hx = random.range(-0.35, 0.35);
            mesh.torus('chrome', [hx, 1.27, 0], 0.02, 0.003, { axis: 'z', arc: Math.PI });
            mesh.orientedBox('chrome', [hx, 1.18, 0], [0.36, 0.008, 0.008], [0, 0, 0]);
            if (load >= 0.5 && random.chance(0.4))
                mesh.orientedBox(
                    random.pick(['fabricDark', 'linen', 'damask'] as const),
                    [hx, 0.9, 0.012],
                    [0.34, 0.5, 0.02],
                    [0, 0, 0],
                    0.01,
                );
        }
        if (load < 0.5) {
            const cases = random.integer(1, 3);
            let y = 0.22;
            for (let suitcase = 0; suitcase < cases; suitcase++) {
                const [width, height] = [random.range(0.45, 0.75), random.range(0.18, 0.3)];
                const dx = random.range(-0.1, 0.1);
                const yaw = random.range(-0.12, 0.12);
                const leather = random.pick([
                    'woodPanel',
                    'velvet',
                    'fabricDark',
                    'cardboard',
                    'teak',
                    'plasticRed',
                ] as const);
                if (suitcase === cases - 1 && random.chance(0.3)) {
                    mesh.cylinder(leather, [dx, 0], 0.2, [y, y + 0.2], { segments: 10 });
                    mesh.cylinder(metal, [dx, 0], 0.205, [y + 0.1, y + 0.115], { segments: 10, capped: false });
                    break;
                }
                mesh.orientedBox(leather, [dx, y + height / 2, 0], [width, height, 0.4], [0, yaw, 0], 0.03);
                mesh.orientedBox(metal, [dx, y + height * 0.5, 0], [width + 0.006, height * 0.1, 0.406], [0, yaw, 0]);
                mesh.torus('rubber', [dx, y + height + 0.005, 0], 0.05, 0.01, { axis: 'z', arc: Math.PI });
                y += height;
            }
        } else if (load < 0.62) {
            // A steamer trunk on end, its lid strapped, and a hatbox on top.
            const yaw = random.range(-0.15, 0.15);
            mesh.orientedBox('woodPanel', [0, 0.52, 0], [0.7, 0.6, 0.42], [0, yaw, 0], 0.02);
            for (const x of [-0.2, 0.2]) mesh.orientedBox(metal, [x, 0.52, 0], [0.04, 0.62, 0.43], [0, yaw, 0]);
            mesh.cylinder('cardboard', [0.05, 0], 0.17, [0.82, 1.0], { segments: 8 });
        } else if (load < 0.74) {
            // A heap of parcels and boxes, tied.
            for (let box = 0; box < random.integer(2, 4); box++)
                mesh.orientedBox(
                    random.pick(['cardboard', 'cardboard', 'plasticBeige'] as const),
                    [random.range(-0.25, 0.25), 0.22 + 0.08 + box * 0.12, random.range(-0.08, 0.08)],
                    [random.range(0.25, 0.4), 0.14, random.range(0.2, 0.3)],
                    [0, random.range(-0.5, 0.5), 0],
                    0.01,
                );
        } else if (load < 0.8)
            mesh.orientedBox(
                'plasticRed',
                [random.range(-0.2, 0.2), 0.26, 0],
                [0.5, 0.08, 0.3],
                [0, random.range(-0.6, 0.6), 0],
                0.03,
            );
        // Bare, its deck is a shelf for whatever the last guest dropped.
        else context.addSurface({ x0: -0.4, z0: -0.22, x1: 0.4, z1: 0.22 }, 0.22, 'table');
        context.withDetail('luggageCartFittings', () => drawLuggageCartDetails(context, metal));
        context.addBoxCollider({ x0: -0.52, z0: -0.32, x1: 0.52, z1: 0.32 });
    });

/** An amphora's `[radius, height]` profile, bottom to top, for a vessel 0.97 m tall. */
const amphoraProfile: Vec2[] = [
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

/** A round-bellied vase with a short neck, 0.97 m tall. */
const bellyVaseProfile: Vec2[] = [
    [0, 0],
    [0.14, 0],
    [0.14, 0.04],
    [0.2, 0.2],
    [0.3, 0.45],
    [0.26, 0.7],
    [0.14, 0.82],
    [0.12, 0.9],
    [0.18, 0.97],
    [0.15, 0.97],
    [0, 0.92],
];

/** A wide shallow urn on a stem, a campana, 0.97 m tall. */
const campanaProfile: Vec2[] = [
    [0, 0],
    [0.14, 0],
    [0.1, 0.1],
    [0.06, 0.2],
    [0.07, 0.35],
    [0.2, 0.5],
    [0.3, 0.75],
    [0.34, 0.97],
    [0.31, 0.97],
    [0, 0.85],
];

/** The stone or glaze a vessel is made of. */
const vesselMaterials = [
    'marbleWhite',
    'marbleWhite',
    'alabaster',
    'marbleBlack',
    'porcelain',
    'celadon',
    'verdigris',
] as const;

/** The finer parts of an urn, drawn only where detail allows. */
const drawUrnDetails = (
    context: ChunkContext,
    plinth: number,
    stone: 'alabaster' | 'celadon' | 'marbleBlack' | 'marbleWhite' | 'porcelain' | 'verdigris',
    shape: 'amphora' | 'belly' | 'campana',
    scale: number,
    band: (mesh: MeshBatcher, material: MaterialKey, [x, y, z]: Vec3, radius: number, height: number) => void,
): void => {
    const { mesh } = context;
    // A bead round the plinth's cornice and foot, a row of gadroons on the shoulder, a ring foot and, on the
    // handled urns, gilt scrolls.
    band(mesh, 'gold', [0, plinth - 0.1, 0], 0.338, 0.01 * 2);
    mesh.box('gold', [-0.363, 0.085, -0.363], [0.363, 0.1, 0.363]);
    mesh.cylinder(stone, [0, 0], 0.17 * scale, [plinth, plinth + 0.04 * scale], { segments: 14 });
    const [shoulder, reach] = shape === 'amphora' ? [0.4, 0.268] : shape === 'belly' ? [0.45, 0.3] : [0.75, 0.3];
    for (let bead = 0; bead < 16; bead++) {
        const angle = (bead / 16) * Math.PI * 2;
        rivet(
            mesh,
            'gold',
            [Math.cos(angle) * reach * scale * 0.97, plinth + shoulder * scale, Math.sin(angle) * reach * scale * 0.97],
            0.012,
        );
    }
    for (const side of [-1, 1]) {
        rivet(mesh, 'gold', [side * 0.36, plinth - 0.05, 0], 0.014);
        rivet(mesh, 'gold', [side * 0.36, 0.05, 0], 0.014);
    }
    if (shape !== 'amphora')
        for (const side of [-1, 1])
            mesh.torus(
                'gold',
                [side * (shape === 'belly' ? 0.2 : 0.28) * scale, plinth + (shape === 'belly' ? 0.6 : 0.8) * scale, 0],
                0.07 * scale,
                0.012,
                { axis: 'z', arc: Math.PI, turn: side > 0 ? -Math.PI / 2 : Math.PI / 2 },
            );
};

/** An urn or vase of marble, alabaster or glaze, handled in gilt or not, on a moulded square plinth. */
export const addUrn = (context: ChunkContext, placement: PropPlacement, height = 1.6): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const plinth = height * 0.55;
        const stone = random.pick(vesselMaterials);
        const shape = random.weighted({ amphora: 3, belly: 1.5, campana: 1.2 });
        const profile = { amphora: amphoraProfile, belly: bellyVaseProfile, campana: campanaProfile }[shape];
        mesh.roundedBox('marbleWhite', [-0.36, 0, -0.36], [0.36, 0.1, 0.36], 0.015, 1);
        mesh.box('marbleWhite', [-0.3, 0.1, -0.3], [0.3, plinth - 0.1, 0.3]);
        mesh.box('gold', [-0.305, plinth - 0.2, -0.305], [0.305, plinth - 0.18, 0.305]);
        mesh.roundedBox('marbleWhite', [-0.35, plinth - 0.1, -0.35], [0.35, plinth, 0.35], 0.015, 1);
        const scale = (height - plinth) / 0.97;
        mesh.lathe(
            stone,
            [0, plinth, 0],
            profile.map(([r, y]): Vec2 => [r * scale, y * scale]),
            22,
        );
        if (shape === 'amphora') {
            const band: Vec2 = [plinth + 0.42 * scale, plinth + 0.46 * scale];
            mesh.cylinder('gold', [0, 0], 0.272 * scale, band, { segments: 22, capped: false });
            if (random.chance(0.85))
                for (const side of [-1, 1]) {
                    const turn = side > 0 ? -Math.PI / 2 : Math.PI / 2;
                    const center: Vec3 = [side * 0.2 * scale, plinth + 0.66 * scale, 0];
                    mesh.torus('gold', center, 0.09 * scale, 0.014, { axis: 'z', arc: Math.PI, turn });
                }
        } else if (shape === 'belly') {
            mesh.cylinder('gold', [0, 0], 0.145 * scale, [plinth + 0.82 * scale, plinth + 0.85 * scale], {
                segments: 14,
                capped: false,
            });
        }
        context.withDetail('urnMouldings', () => drawUrnDetails(context, plinth, stone, shape, scale, band));
        // Cut flowers gone to straw, a few green stems, or nothing in it at all.
        const filling = random.next();
        if (filling < 0.45 && shape !== 'campana') {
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

/** The finer parts of a service trolley, drawn only where detail allows. */
const drawServiceTrolleyDetails = (context: ChunkContext, metal: 'brass' | 'chrome' | 'gold'): void => {
    const { mesh } = context;
    // A push handle at one end with its brackets, a raised gallery edge on the top tray, castor forks and hubcaps,
    // a napkin and a knife and fork laid on the cloth.
    mesh.tube(metal, [-0.46, 0.85, -0.22], [-0.46, 1.05, -0.22], 0.012, 5);
    mesh.tube(metal, [-0.46, 0.85, 0.22], [-0.46, 1.05, 0.22], 0.012, 5);
    mesh.tube(metal, [-0.46, 1.05, -0.22], [-0.46, 1.05, 0.22], 0.016, 6);
    mesh.tube('rubber', [-0.46, 1.05, -0.12], [-0.46, 1.05, 0.12], 0.02, 6, true);
    mesh.box(metal, [-0.46, 0.89, 0.28], [0.46, 0.92, 0.29]);
    mesh.box(metal, [-0.46, 0.89, -0.29], [0.46, 0.92, -0.28]);
    mesh.box(metal, [0.45, 0.89, -0.29], [0.46, 0.92, 0.29]);
    for (const x of [-0.4, 0.4])
        for (const z of [-0.22, 0.22]) {
            mesh.box('metalDark', [x - 0.025, 0.05, z - 0.015], [x + 0.025, 0.09, z + 0.015]);
            rivet(mesh, metal, [x, 0.05, z + (z > 0 ? 0.052 : -0.052)], 0.014);
        }
    mesh.box(metal, [-0.45, 0.2, 0.27], [0.45, 0.24, 0.285]);
    mesh.box(metal, [-0.45, 0.2, -0.285], [0.45, 0.24, -0.27]);
};

/** A two-tier room-service trolley under a cloth, left where it stopped: a dome, a bottle, glasses, a vase, or bare. */
export const addServiceTrolley = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const metal = random.pick(['chrome', 'chrome', 'brass', 'gold'] as const);
        const cloth = random.pick(['plasticWhite', 'plasticWhite', 'linen', 'damask', 'plasticBeige'] as const);
        for (const x of [-0.4, 0.4]) {
            for (const z of [-0.22, 0.22]) mesh.tube(metal, [x, 0.07, z], [x, 0.85, z], 0.015, 5);
            mesh.tube('rubber', [x - 0.02, 0.05, -0.22], [x + 0.02, 0.05, -0.22], 0.05, 8, true);
            mesh.tube('rubber', [x - 0.02, 0.05, 0.22], [x + 0.02, 0.05, 0.22], 0.05, 8, true);
        }
        mesh.roundedBox(metal, [-0.45, 0.2, -0.27], [0.45, 0.23, 0.27], 0.01, 1);
        mesh.roundedBox(cloth, [-0.46, 0.85, -0.28], [0.46, 0.89, 0.28], 0.01, 1);
        // Some have a cloth hanging to the shelf on one side, like a skirt.
        if (random.chance(0.25)) mesh.box(cloth, [-0.46, 0.5, 0.275], [0.46, 0.85, 0.285]);
        mesh.tube(metal, [-0.42, 0.89, -0.3], [0.42, 0.89, -0.3], 0.012, 5);
        // The left of the top, the right of it, and the shelf below: each holds something or is bare.
        const left = random.weighted({ dome: 3, plate: 1.2, vase: 1, bare: 2 });
        if (left === 'dome') {
            const at = random.range(-0.3, -0.2);
            mesh.cylinder('plasticWhite', [at, 0], 0.15, [0.89, 0.9], { segments: 10 });
            mesh.sphere(metal, [at, 0.9, 0], 0.13, 8);
        } else if (left === 'plate')
            mesh.orientedBox(
                'plasticWhite',
                [random.range(-0.3, -0.2), 0.9, 0],
                [0.26, 0.01, 0.26],
                [0, random.range(-1, 1), 0],
            );
        else if (left === 'vase') {
            mesh.cylinder('porcelain', [-0.25, 0], 0.04, [0.89, 1.05], { segments: 6 });
            for (let stem = 0; stem < 3; stem++)
                mesh.tube(
                    'leaf',
                    [-0.25, 1.05, 0],
                    [-0.25 + random.range(-0.08, 0.08), 1.25, random.range(-0.06, 0.06)],
                    0.004,
                    4,
                );
        }
        const right = random.weighted({ glasses: 3, bottle: 1.5, bare: 2.5 });
        if (right === 'glasses') {
            if (random.chance(0.6))
                mesh.cylinder('glass', [0.3, random.range(-0.1, 0.1)], 0.04, [0.89, 1.1], { segments: 6 });
            if (random.chance(0.6))
                mesh.cylinder('glass', [0.22, 0.12], 0.025, [0.89, 0.97], { segments: 6, capped: false });
        } else if (right === 'bottle') {
            // In a bucket of what was ice.
            mesh.cylinder('chrome', [0.28, 0], 0.07, [0.89, 1.0], { segments: 8, capped: false });
            mesh.cylinder('bottle', [0.28, 0], 0.03, [0.95, 1.18], { segments: 6 });
        }
        if (left === 'bare' || left === 'vase')
            context.addSurface({ x0: -0.4, z0: -0.2, x1: -0.1, z1: 0.2 }, 0.89, 'table');
        if (right === 'bare') context.addSurface({ x0: 0.1, z0: -0.2, x1: 0.4, z1: 0.2 }, 0.89, 'table');
        context.withDetail('trolleyFittings', () => drawServiceTrolleyDetails(context, metal));
        if (random.chance(0.5))
            mesh.orientedBox(metal, [-0.2, 0.235, 0.0], [0.34, 0.02, 0.24], [0, random.range(-0.4, 0.4), 0]);
        else context.addSurface({ x0: -0.4, z0: -0.2, x1: 0.4, z1: 0.2 }, 0.23, 'shelf');
        context.addBoxCollider({ x0: -0.48, z0: -0.3, x1: 0.48, z1: 0.3 });
    });

/** The finer parts of a room tray, drawn only where detail allows. */
const drawRoomTrayDetails = (context: ChunkContext, plate: number): void => {
    const { mesh } = context;
    // A raised lip round the tray, handles at each end, a rim on the plate, a saucer and a knife and fork.
    mesh.box('chrome', [-0.25, 0.025, -0.17], [0.25, 0.04, -0.162]);
    mesh.box('chrome', [-0.25, 0.025, 0.162], [0.25, 0.04, 0.17]);
    for (const x of [-0.25, 0.25]) {
        mesh.box('chrome', [x - 0.004, 0.025, -0.17], [x + 0.004, 0.04, 0.17]);
        mesh.tube('chrome', [x, 0.03, -0.06], [x + (x > 0 ? 0.04 : -0.04), 0.03, -0.06], 0.006, 4);
        mesh.tube(
            'chrome',
            [x + (x > 0 ? 0.04 : -0.04), 0.03, -0.06],
            [x + (x > 0 ? 0.04 : -0.04), 0.03, 0.06],
            0.006,
            4,
        );
        mesh.tube('chrome', [x, 0.03, 0.06], [x + (x > 0 ? 0.04 : -0.04), 0.03, 0.06], 0.006, 4);
    }
    band(mesh, 'plasticWhite', [plate, 0.035, 0], 0.095, 0.004 * 2);
    mesh.cylinder('porcelain', [-0.1, -0.1], 0.05, [0.025, 0.03], { segments: 8 });
    mesh.box('chrome', [0.04, 0.026, 0.0], [0.05, 0.03, 0.12]);
    mesh.box('chrome', [0.07, 0.026, 0.0], [0.08, 0.03, 0.11]);
    for (const x of [0.04, 0.07]) mesh.box('chrome', [x, 0.026, -0.01], [x + 0.01, 0.03, 0.0]);
};

/** A tray of an eaten supper left on the floor by a door: a plate or cloche, a glass, a pot, a folded napkin. */
export const addRoomTray = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.roundedBox(
            random.pick(['chrome', 'chrome', 'brass', 'woodPanel'] as const),
            [-0.25, 0, -0.17],
            [0.25, 0.025, 0.17],
            0.008,
            1,
        );
        const plate = random.range(-0.08, 0.08);
        const food = random.weighted({ plate: 2, cloche: 2, crumbs: 1.2, bowl: 1 });
        if (food === 'bowl') mesh.cylinder('porcelain', [plate, 0], 0.08, [0.025, 0.06], { segments: 8 });
        else mesh.cylinder('plasticWhite', [plate, 0], 0.1, [0.025, 0.035], { segments: 10 });
        if (food === 'cloche') mesh.sphere('chrome', [plate, 0.035, 0], 0.09, 7);
        else if (food === 'crumbs')
            mesh.orientedBox('cardboard', [plate + 0.02, 0.04, 0.01], [0.06, 0.012, 0.05], [0, random.range(-1, 1), 0]);
        if (random.chance(0.8))
            mesh.cylinder('glass', [0.17, -0.08], 0.03, [0.025, 0.1], { segments: 6, capped: false });
        if (random.chance(0.35)) {
            // A pot of tea gone cold, its cup beside it.
            mesh.cylinder('porcelain', [-0.17, -0.07], 0.045, [0.025, 0.1], { segments: 7 });
            mesh.cylinder('porcelain', [-0.1, -0.1], 0.03, [0.025, 0.055], { segments: 6, capped: false });
        } else if (random.chance(0.6))
            mesh.orientedBox('plasticWhite', [-0.17, 0.035, 0.07], [0.1, 0.02, 0.08], [0, random.range(-1, 1), 0]);
        if (random.chance(0.25)) mesh.tube('chrome', [0.04, 0.03, 0.12], [0.2, 0.03, 0.1], 0.006, 4);
        context.withDetail('trayFittings', () => drawRoomTrayDetails(context, plate));
        context.addBoxCollider({ x0: -0.27, z0: -0.19, x1: 0.27, z1: 0.19 });
    });

/** A ballroom chair's back: a padded panel, an oval medallion, a ladder of rails or a lyre of slim bars. */
const drawChairBack = (
    { mesh, random }: ChunkContext,
    style: 'panel' | 'medallion' | 'ladder' | 'lyre',
    trim: MaterialKey,
    cover: MaterialKey,
): void => {
    for (const x of [-0.2, 0.2]) mesh.box(trim, [x - 0.015, 0.48, -0.235], [x + 0.015, 0.95, -0.205]);
    if (style === 'panel') {
        mesh.roundedBox(trim, [-0.22, 0.88, -0.24], [0.22, 0.97, -0.2], 0.015, 1);
        mesh.roundedBox(cover, [-0.17, 0.58, -0.225], [0.17, 0.84, -0.2], 0.02, 1);
    } else if (style === 'medallion') {
        mesh.roundedBox(trim, [-0.22, 0.9, -0.24], [0.22, 0.97, -0.2], 0.015, 1);
        mesh.torus(trim, [0, 0.72, -0.22], 0.15, 0.015, { axis: 'z' });
        mesh.cylinder(cover, [0, -0.22], 0.14, [0.71, 0.73], { segments: 10 });
    } else if (style === 'ladder') {
        for (const y of [0.6, 0.72, 0.84]) mesh.box(trim, [-0.2, y, -0.235], [0.2, y + 0.04, -0.205]);
        mesh.roundedBox(trim, [-0.22, 0.92, -0.24], [0.22, 0.97, -0.2], 0.015, 1);
    } else {
        for (let bar = 0; bar < 5; bar++) {
            const x = -0.14 + bar * 0.07;
            mesh.box(trim, [x - 0.006, 0.52, -0.228], [x + 0.006, 0.9 - (bar % 2) * 0.05, -0.212]);
        }
        mesh.roundedBox(trim, [-0.22, 0.9, -0.24], [0.22, 0.97, -0.2], 0.015, 1);
        if (random.chance(0.5)) mesh.sphere(trim, [0, 0.98, -0.22], 0.025, 6);
    }
};

/**
 * A ballroom chair with a padded seat, facing +z: its back a panel, a medallion, a ladder or a lyre, its
 * frame gilt, brass or dark wood, its seat velvet or damask. `fallen` it lies on its side, offering no seat.
 */
export const addGiltChair = (
    context: ChunkContext,
    placement: PropPlacement,
    fallen = false,
    frame?: MaterialKey,
): void => {
    const { random } = context;
    const trim = frame ?? random.pick(trims);
    const cover = random.pick(upholsteries);
    const back = random.weighted({ panel: 3, medallion: 1.5, ladder: 1.2, lyre: 1 });
    const draw = () => {
        const { mesh } = context;
        for (const [x, z] of [
            [-0.2, -0.2],
            [0.2, -0.2],
            [-0.2, 0.2],
            [0.2, 0.2],
        ] as Vec2[])
            addTurnedLeg(mesh, trim, [x, z], 0.42, 0.02);
        mesh.roundedBox(cover, [-0.23, 0.42, -0.23], [0.23, 0.48, 0.23], 0.02, 1);
        mesh.box(trim, [-0.23, 0.4, -0.23], [0.23, 0.42, 0.23]);
        drawChairBack(context, back, trim, cover);
        context.withDetail(
            'giltChairTrim',
            () => {
                // Nailheads along the seat's front edge, rails between the legs, rosettes on the knees and finials on the back posts.
                for (const z of [-0.2, 0.2]) mesh.tube(trim, [-0.2, 0.15, z], [0.2, 0.15, z], 0.008, 5);
                for (const x of [-0.2, 0.2]) mesh.tube(trim, [x, 0.15, -0.2], [x, 0.15, 0.2], 0.008, 5);
                for (const [x, z] of [
                    [-0.2, 0.2],
                    [0.2, 0.2],
                ])
                    rivet(mesh, 'gold', [x, 0.38, z + 0.012], 0.016);
                for (const x of [-0.2, 0.2]) rivet(mesh, trim, [x, 0.97, -0.22], 0.02);
                for (const x of [-0.2, 0.2]) mesh.cylinder('brass', [x, 0.2], 0.014, [0, 0.015], { segments: 5 });
                mesh.tube(trim, [-0.23, 0.455, 0.235], [0.23, 0.455, 0.235], 0.006, 4);
            },
            true,
        );
    };
    if (!fallen) {
        context.withFrame(placement, () => {
            draw();
            context.addBoxCollider({ x0: -0.25, z0: -0.25, x1: 0.25, z1: 0.25 });
            context.addSeat([0, 0.48, 0.02]);
            context.addSurface({ x0: -0.17, z0: -0.15, x1: 0.17, z1: 0.18 }, 0.48, 'seat');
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
