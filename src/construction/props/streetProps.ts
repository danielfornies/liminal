import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { wallFacePoint } from '../edgeFrame';
import { addGlow } from '../elements/lighting';
import { addPaintedDoor, doorwayOnWall } from '../elements/paintedDoors';
import type { Quad } from '../quads';

/**
 * A crowd barrier, `length` long along x: a steel frame on two feet with horizontal bars, a slatted face, or
 * a rail hung with a chain, in grey, yellow or rust.
 */
export const addPedestrianBarrier = (context: ChunkContext, placement: PropPlacement, length = 2): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const paint = random.pick(['metalPaint', 'metalPaint', 'paintYellow', 'metalRust', 'metalDark'] as const);
        const kind = random.weighted({ bars: 3, slats: 2, chain: 1.5 });
        const half = length / 2;
        for (const x of [-half, half]) {
            mesh.box('metalDark', [x - 0.04, 0, -0.28], [x + 0.04, 0.04, 0.28]);
            mesh.tube(paint, [x, 0.04, 0], [x, 1.1, 0], 0.025, 6);
        }
        if (kind === 'bars') {
            for (const y of [0.35, 0.65, 0.95]) mesh.tube(paint, [-half, y, 0], [half, y, 0], 0.02, 6);
        } else if (kind === 'slats') {
            mesh.box(paint, [-half, 0.2, -0.015], [half, 1.0, 0.015]);
            mesh.tube(paint, [-half, 1.05, 0], [half, 1.05, 0], 0.025, 6);
        } else {
            mesh.tube(paint, [-half, 1.05, 0], [half, 1.05, 0], 0.025, 6);
            for (let link = 0; link < 12; link++) {
                const x = -half + ((link + 0.5) / 12) * length;
                const sag = 0.18 * Math.sin(((link + 0.5) / 12) * Math.PI);
                mesh.sphere('chrome', [x, 1.0 - sag, 0], 0.025, 5);
            }
        }
        context.addBoxCollider({ x0: -half - 0.05, z0: -0.1, x1: half + 0.05, z1: 0.1 }, { top: 1.1 });
    });

/** A public telephone, facing +z: a glazed booth with a door, a hooded set on a post, or a pillar with a handset. */
export const addPayphone = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        context.addEmitter('telephone', [0, 1.4, 0]);
        const kind = random.weighted({ booth: 2.5, hood: 3, pillar: 1.5 });
        const body = random.pick(['plasticRed', 'paintYellow', 'metalPaint', 'paintGreen'] as const);
        if (kind === 'booth') {
            for (const [x, z] of [
                [-0.45, -0.45],
                [0.45, -0.45],
                [-0.45, 0.45],
                [0.45, 0.45],
            ])
                mesh.box(body, [x - 0.04, 0, z - 0.04], [x + 0.04, 2.3, z + 0.04]);
            mesh.box(body, [-0.5, 2.3, -0.5], [0.5, 2.45, 0.5]);
            mesh.box(body, [-0.5, 0, -0.5], [0.5, 0.08, 0.5]);
            for (const y of [0.4, 1.2, 2.0]) mesh.box(body, [-0.45, y - 0.02, 0.43], [0.45, y + 0.02, 0.47]);
            mesh.box('glass', [-0.44, 0.1, 0.449], [0.44, 2.3, 0.451]);
            mesh.box('glass', [-0.449, 0.1, -0.44], [-0.451, 2.3, 0.44]);
            mesh.box('glass', [0.449, 0.1, -0.44], [0.451, 2.3, 0.44]);
            mesh.box('metalDark', [-0.2, 1.1, -0.44], [0.2, 1.5, -0.38]);
            mesh.tube('chrome', [-0.12, 1.35, -0.36], [-0.12, 1.0, -0.3], 0.015, 5);
            addGlow(context, 'screenGlow', { lightPosition: [0, 2.2, 0], candela: 3 }, (slot) =>
                mesh.box(slot, [-0.3, 2.3, -0.3], [0.3, 2.32, 0.3]),
            );
            context.addBoxCollider({ x0: -0.5, z0: -0.5, x1: 0.5, z1: 0.5 });
            return;
        }
        mesh.tube('metalDark', [0, 0, 0], [0, 1.5, 0], 0.045, 8);
        mesh.box('metalDark', [-0.25, 0, -0.2], [0.25, 0.04, 0.2]);
        mesh.roundedBox(body, [-0.2, 1.1, -0.12], [0.2, 1.6, 0.14], 0.04);
        if (kind === 'hood') mesh.roundedBox(body, [-0.24, 1.4, -0.16], [0.24, 1.75, 0.28], 0.08);
        else mesh.box('metalDark', [-0.14, 1.52, 0.14], [0.14, 1.56, 0.16]);
        mesh.box('screen', [-0.12, 1.25, 0.14], [0.12, 1.4, 0.145], ['n']);
        mesh.tube('chrome', [0.1, 1.2, 0.14], [0.1, 1.0, 0.16], 0.01, 4);
        context.addCircleCollider([0, 0], 0.25);
    });

const bicycleColors = ['carOxblood', 'carTeal', 'carCream', 'carBlack', 'carMustard', 'carPowderBlue'] as const;

/** A bicycle standing along x, front to +x, propped on its stand, with a basket or a rack, or a wheel gone. */
export const addBicycle = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const frame = random.pick(bicycleColors);
        const wheel = 0.34;
        const base = 0.36;
        const wheelAt = (x: number, whole: boolean) => {
            mesh.torus('rubber', [x, base, 0], wheel, 0.022, { axis: 'x' });
            if (!whole) return;
            mesh.torus('chrome', [x, base, 0], wheel - 0.03, 0.006, { axis: 'x' });
            mesh.tube('chrome', [x, base - wheel + 0.03, 0], [x, base + wheel - 0.03, 0], 0.004, 3);
        };
        const missing = random.chance(0.12) ? random.pick([-1, 1]) : 0;
        wheelAt(-0.55, missing !== -1);
        wheelAt(0.55, missing !== 1);
        mesh.tube(frame, [-0.55, base, 0], [-0.1, base + 0.38, 0], 0.014, 5);
        mesh.tube(frame, [-0.1, base + 0.38, 0], [0.38, base + 0.4, 0], 0.014, 5);
        mesh.tube(frame, [-0.55, base, 0], [-0.05, base, 0], 0.012, 5);
        mesh.tube(frame, [-0.05, base, 0], [0.45, base + 0.34, 0], 0.014, 5);
        mesh.tube(frame, [-0.1, base + 0.38, 0], [-0.05, base, 0], 0.014, 5);
        mesh.tube('chrome', [0.45, base + 0.34, 0], [0.55, base, 0], 0.01, 4);
        mesh.tube('chrome', [0.4, base + 0.4, 0], [0.42, base + 0.58, 0], 0.01, 4);
        mesh.tube('chrome', [0.42, base + 0.58, -0.28], [0.42, base + 0.58, 0.28], 0.01, 4);
        mesh.box('rubber', [-0.22, base + 0.44, -0.07], [0.0, base + 0.48, 0.07]);
        mesh.tube('chrome', [-0.1, base + 0.38, 0], [-0.12, base + 0.44, 0], 0.01, 4);
        mesh.torus('metalDark', [-0.05, base, 0], 0.07, 0.01, { axis: 'x' });
        const carry = random.weighted({ none: 3, basket: 2, rack: 1.5 });
        if (carry === 'basket') mesh.box('grating', [0.38, base + 0.58, -0.17], [0.62, base + 0.82, 0.17]);
        else if (carry === 'rack') mesh.box('metalDark', [-0.78, base + 0.3, -0.1], [-0.4, base + 0.32, 0.1]);
        mesh.tube('metalDark', [-0.4, 0.05, 0.02], [-0.55, base - wheel, 0.08], 0.008, 3);
        context.addBoxCollider({ x0: -0.95, z0: -0.2, x1: 0.95, z1: 0.2 }, { top: 1 });
    });

/** A scooter, nose to +x: a moped with a little windscreen, or a kick scooter lent against a wall. */
export const addScooter = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const paint = random.pick(['carCream', 'carPowderBlue', 'carOxblood', 'paintYellow', 'carTeal'] as const);
        if (random.chance(0.3)) {
            mesh.box('metalPaint', [-0.35, 0.07, -0.05], [0.4, 0.11, 0.05]);
            for (const x of [-0.4, 0.45]) mesh.torus('rubber', [x, 0.1, 0], 0.1, 0.02, { axis: 'x' });
            mesh.tube('metalPaint', [0.42, 0.1, 0], [0.38, 0.95, 0], 0.014, 5);
            mesh.tube('metalPaint', [0.38, 0.95, -0.2], [0.38, 0.95, 0.2], 0.014, 5);
            context.addBoxCollider({ x0: -0.5, z0: -0.2, x1: 0.55, z1: 0.2 }, { top: 1 });
            return;
        }
        for (const x of [-0.5, 0.52]) mesh.torus('rubber', [x, 0.2, 0], 0.2, 0.05, { axis: 'x' });
        for (const x of [-0.5, 0.52]) mesh.tube('chrome', [x, 0.2, 0.06], [x, 0.2, -0.06], 0.03, 6);
        mesh.roundedBox(paint, [-0.6, 0.18, -0.2], [0.05, 0.62, 0.2], 0.08);
        mesh.roundedBox(paint, [0.05, 0.1, -0.16], [0.4, 0.36, 0.16], 0.05);
        mesh.roundedBox(paint, [0.3, 0.3, -0.12], [0.46, 0.95, 0.12], 0.05);
        mesh.tube('chrome', [0.4, 0.95, -0.3], [0.4, 0.95, 0.3], 0.014, 5);
        mesh.roundedBox('rubber', [-0.5, 0.62, -0.17], [-0.02, 0.72, 0.17], 0.04);
        mesh.box('glass', [0.42, 0.95, -0.17], [0.44, 1.25, 0.17]);
        addGlow(context, 'bulbWarm', {}, (slot) => mesh.sphere(slot, [0.52, 0.8, 0], 0.06, 6));
        context.addBoxCollider({ x0: -0.7, z0: -0.35, x1: 0.65, z1: 0.35 }, { top: 1.1 });
    });

/**
 * A kiosk on the pavement, hatch to +z: a newsstand, a flower stall or a ticket booth, its shutter down or
 * raised on an empty counter under an awning, in a coat of tired paint.
 */
export const addKiosk = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const paint = random.pick(['paintGreen', 'paintBlue', 'paintRed', 'paintTeal', 'paintCream'] as const);
        const awning = random.pick(['awningRed', 'awningGreen', 'awningCream'] as const);
        const [hw, hd] = [random.range(0.8, 1.2), random.range(0.6, 0.9)];
        mesh.box('metalDark', [-hw, 0, -hd], [hw, 0.12, hd]);
        mesh.box(paint, [-hw, 0.12, -hd], [hw, 2.3, hd], ['bottom']);
        mesh.box('metalDark', [-hw - 0.08, 2.3, -hd - 0.08], [hw + 0.08, 2.42, hd + 0.08]);
        const open = random.chance(0.4);
        if (open) {
            mesh.box('screen', [-hw + 0.15, 1.0, hd - 0.01], [hw - 0.15, 2.05, hd + 0.01]);
            mesh.box('teak', [-hw - 0.04, 1.0, hd], [hw + 0.04, 1.06, hd + 0.3]);
        } else
            for (let slat = 0; slat < 11; slat++)
                mesh.box('shutterSteel', [-hw + 0.1, 1.0 + slat * 0.1, hd], [hw - 0.1, 1.09 + slat * 0.1, hd + 0.02]);
        const shade: Quad = [
            [-hw - 0.2, 2.2, hd + 0.6],
            [hw + 0.2, 2.2, hd + 0.6],
            [hw + 0.2, 2.5, hd - 0.05],
            [-hw - 0.2, 2.5, hd - 0.05],
        ];
        mesh.quad(awning, shade, [0, 0.6, 0.8]);
        mesh.quad(awning, [shade[3], shade[2], shade[1], shade[0]], [0, -0.6, -0.8]);
        for (const x of [-0.5, 0.5])
            mesh.box('plasticWhite', [x - 0.2, 1.4 + (x > 0 ? 0.2 : 0), hd + 0.001], [x + 0.2, 1.8, hd + 0.01], ['s']);
        context.addBoxCollider({ x0: -hw - 0.1, z0: -hd - 0.1, x1: hw + 0.1, z1: hd + 0.3 });
    });

/**
 * A market stall, front to +z: trestles under a striped awning on poles, bare, shuttered with a tarpaulin
 * lashed down or piled with crates of what no one came to buy.
 */
export const addMarketStall = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const awning = random.pick(['awningRed', 'awningGreen', 'awningCream', 'stallAwning'] as const);
        const half = random.range(0.9, 1.4);
        const state = random.weighted({ bare: 2, tarp: 2.5, laden: 2 });
        for (const x of [-half, half]) {
            mesh.tube('metalDark', [x, 0, -0.7], [x, 2.4, -0.7], 0.025, 6);
            mesh.tube('metalDark', [x, 0, 0.7], [x, 2.1, 0.7], 0.025, 6);
        }
        const roof: Quad = [
            [-half - 0.2, 2.1, 0.85],
            [half + 0.2, 2.1, 0.85],
            [half + 0.2, 2.45, -0.8],
            [-half - 0.2, 2.45, -0.8],
        ];
        mesh.quad(awning, roof, [0, 0.9, 0.3]);
        mesh.quad(awning, [roof[3], roof[2], roof[1], roof[0]], [0, -0.9, -0.3]);
        mesh.box('teak', [-half, 0.8, -0.5], [half, 0.86, 0.5]);
        for (const x of [-half + 0.1, half - 0.1]) {
            mesh.tube('metalPaint', [x, 0, -0.45], [x, 0.8, 0.0], 0.02, 5);
            mesh.tube('metalPaint', [x, 0, 0.45], [x, 0.8, 0.0], 0.02, 5);
        }
        if (state === 'tarp')
            mesh.orientedBox(
                'fabricDark',
                [0, 0.93, 0],
                [half * 2 + 0.1, 0.14, 1.1],
                [0, 0, random.range(-0.03, 0.03)],
            );
        else if (state === 'laden') {
            for (let crate = 0; crate < Math.round(half * 2); crate++) {
                const x = -half + 0.35 + crate * 0.5;
                mesh.box('cardboard', [x - 0.2, 0.86, -0.35], [x + 0.2, 1.06, 0.1]);
                mesh.sphere(random.pick(['leaf', 'terracotta', 'plasticRed'] as const), [x, 1.12, -0.12], 0.14, 6);
            }
        }
        context.addBoxCollider({ x0: -half - 0.05, z0: -0.55, x1: half + 0.05, z1: 0.55 });
    });

/**
 * A fountain in a round basin, its water long gone or gone green with leaves, in two or three tiers of
 * bowls on a stem, ending in a spout, a finial or a plinth that waits for a figure.
 */
export const addDryFountain = (context: ChunkContext, placement: PropPlacement, radius = 2.4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const stone = random.pick(['concrete', 'sandstone', 'marbleWhite', 'basalt'] as const);
        const tiers = random.integer(1, 3);
        const filled = random.chance(0.35);
        mesh.ring(stone, [0, 0], radius, [0, 0.55], 'outward');
        mesh.ring(stone, [0, 0], radius - 0.3, [0, 0.55], 'inward');
        mesh.disc(stone, [0, 0], [radius - 0.3, radius], 0.55);
        mesh.disc(filled ? 'fountainWater' : 'grimeConcrete', [0, 0], [0, radius - 0.3], filled ? 0.38 : 0.12);
        let height = 0.12;
        for (let tier = 0; tier < tiers; tier++) {
            const bowl = radius * (0.5 - tier * 0.17);
            mesh.cylinder(stone, [0, 0], 0.16 + (tiers - tier) * 0.02, [height, height + 0.6], { segments: 10 });
            height += 0.6;
            mesh.lathe(
                stone,
                [0, height, 0],
                [
                    [0, 0],
                    [bowl * 0.5, 0.02],
                    [bowl, 0.18],
                    [bowl, 0.24],
                    [bowl - 0.08, 0.24],
                    [bowl - 0.12, 0.14],
                    [0, 0.1],
                ],
                18,
            );
            height += 0.2;
        }
        mesh.cylinder(stone, [0, 0], 0.1, [height, height + 0.5], { topRadius: 0.05, segments: 8 });
        mesh.sphere(stone, [0, height + 0.55, 0], 0.09, 8);
        for (let leaf = 0; leaf < 6; leaf++) {
            const angle = random.range(0, Math.PI * 2);
            const reach = random.range(0.3, radius - 0.5);
            mesh.orientedBox(
                random.pick(['leaf', 'bark', 'mossStone'] as const),
                [Math.cos(angle) * reach, filled ? 0.385 : 0.125, Math.sin(angle) * reach],
                [0.12, 0.004, 0.08],
                [0, random.range(0, 3), 0],
            );
        }
        context.addCircleCollider([0, 0], radius, { top: 0.55 });
        context.addCircleCollider([0, 0], 0.3);
    });

/** A petrol pump, front to +z: a boxy column with a dim display, a hose looped on its hook, in a faded livery. */
export const addPetrolPump = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const livery = random.pick(['paintRed', 'paintYellow', 'paintBlue', 'plasticWhite'] as const);
        mesh.box('concrete', [-0.5, 0, -0.4], [0.5, 0.15, 0.4]);
        mesh.roundedBox(livery, [-0.28, 0.15, -0.2], [0.28, 1.7, 0.2], 0.04);
        mesh.box('metalDark', [-0.3, 1.7, -0.22], [0.3, 1.85, 0.22]);
        mesh.box('screen', [-0.18, 1.35, 0.2], [0.18, 1.55, 0.205], ['n']);
        mesh.box('plasticWhite', [-0.2, 1.05, 0.2], [0.2, 1.25, 0.203], ['n']);
        mesh.torus('rubber', [0.3, 0.9, 0.0], 0.2, 0.025, { axis: 'x' });
        mesh.tube('metalDark', [0.3, 1.1, 0], [0.38, 1.1, 0.08], 0.03, 6);
        mesh.tube('rubber', [0.3, 0.7, 0], [0.28, 0.4, 0.2], 0.022, 5);
        mesh.sphere('metalDark', [0.28, 0.35, 0.22], 0.05, 6);
        context.addBoxCollider({ x0: -0.5, z0: -0.4, x1: 0.5, z1: 0.4 });
    });

/** A bare street tree in an iron grating, or a scrap of dead lawn: a trunk, forked limbs, and a few last leaves. */
export const addStreetTree = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.box('metalDark', [-0.55, 0, -0.55], [0.55, 0.04, 0.55]);
        mesh.box('grating', [-0.5, 0.04, -0.5], [0.5, 0.06, 0.5]);
        const lean = random.range(-0.2, 0.2);
        mesh.tube('bark', [0, 0.05, 0], [lean, 2.4, 0], 0.11, 8);
        const branches = random.integer(4, 7);
        for (let branch = 0; branch < branches; branch++) {
            const angle = (branch / branches) * Math.PI * 2 + random.range(-0.4, 0.4);
            const start = random.range(1.5, 2.4);
            const reach = random.range(0.7, 1.4);
            const rise = random.range(0.5, 1.2);
            const from: Vec3 = [lean, start, 0];
            const to: Vec3 = [lean + Math.cos(angle) * reach, start + rise, Math.sin(angle) * reach];
            mesh.taperedTube('bark', from, to, [0.06, 0.02], 6);
            if (random.chance(0.5)) mesh.sphere('leaf', to, random.range(0.15, 0.3), 6);
        }
        context.addCircleCollider([0, 0], 0.14);
    });

/** A sign on a pole, its plate bearing a glyph and never a word: a stop, a rank, a warning. */
export const addGlyphSign = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const height = random.range(2.2, 2.8);
        mesh.tube('metalPaint', [0, 0, 0], [0, height, 0], 0.03, 6);
        const plate = random.pick(['plasticYellow', 'plasticRed', 'paintBlue', 'plasticWhite'] as const);
        const shape = random.weighted({ round: 3, square: 3, diamond: 1.5 });
        const mark = plate === 'plasticWhite' ? 'plasticRed' : 'plasticWhite';
        if (shape === 'round') {
            mesh.orientedBox(plate, [0, height, 0.04], [0.5, 0.5, 0.02], [0, 0, Math.PI / 4]);
            mesh.cylinder('metalDark', [0, 0.05], 0.01, [0, 0.01], { segments: 3 });
        } else if (shape === 'square') mesh.box(plate, [-0.25, height - 0.25, 0.03], [0.25, height + 0.25, 0.05]);
        else mesh.orientedBox(plate, [0, height, 0.04], [0.45, 0.45, 0.02], [0, 0, Math.PI / 4]);
        mesh.box(mark, [-0.12, height - 0.03, 0.05], [0.12, height + 0.03, 0.055]);
        mesh.box(mark, [-0.03, height - 0.15, 0.05], [0.03, height + 0.15, 0.055]);
        context.addCircleCollider([0, 0], 0.06);
    });

/** A hoop rack for bicycles, `hoops` loops of steel tube in a row along x, bolted down. */
export const addBikeRack = (context: ChunkContext, placement: PropPlacement, hoops = 4): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        for (let hoop = 0; hoop < hoops; hoop++) {
            const x = (hoop - (hoops - 1) / 2) * 0.55;
            mesh.torus('chrome', [x, 0.4, 0], 0.4, 0.02, { axis: 'z', arc: Math.PI });
            mesh.cylinder('metalDark', [x, 0], 0.05, [0, 0.01], { segments: 6 });
        }
        context.addBoxCollider({ x0: -(hoops * 0.28), z0: -0.05, x1: hoops * 0.28, z1: 0.05 }, { top: 0.8 });
    });

/** An oil drum on its side or standing: rusted, painted or blue, ringed with ribs, sometimes with a lid off. */
export const addDrum = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const paint = random.pick(['metalRust', 'paintBlue', 'metalPaint', 'paintGreen', 'paintRed'] as const);
        mesh.cylinder(paint, [0, 0], 0.29, [0, 0.88], { segments: 14 });
        for (const y of [0.15, 0.44, 0.73]) mesh.cylinder('metalDark', [0, 0], 0.3, [y, y + 0.03], { segments: 14 });
        if (random.chance(0.3)) mesh.cylinder('darkPaint', [0, 0], 0.25, [0.87, 0.89], { segments: 14 });
        context.addCircleCollider([0, 0], 0.3, { top: 0.88 });
    });

/** A washing line from `from` to `to` at `height`, hung with sheets, shirts and the odd single sock. */
export const addWashingLine = (context: ChunkContext, from: Vec2, to: Vec2, height: number): void => {
    const { mesh, random } = context;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const segments = Math.max(2, Math.round(length / 0.5));
    const sag = random.range(0.15, 0.35);
    const pointAt = (t: number): Vec3 => [
        from[0] + (to[0] - from[0]) * t,
        height - sag * Math.sin(t * Math.PI),
        from[1] + (to[1] - from[1]) * t,
    ];
    for (let step = 0; step < segments; step++)
        mesh.tube('rope', pointAt(step / segments), pointAt((step + 1) / segments), 0.006, 3);
    const heading = Math.atan2(to[1] - from[1], to[0] - from[0]);
    let t = 0.1;
    while (t < 0.9) {
        const width = random.range(0.25, 0.7);
        const drop = random.range(0.3, 0.9);
        const [x, y, z] = pointAt(t + width / length / 2);
        const cloth: MaterialKey = random.pick([
            'linen',
            'plasticWhite',
            'fabric',
            'chintzBlue',
            'tickingRed',
        ] as const);
        mesh.orientedBox(cloth, [x, y - drop / 2, z], [width, drop, 0.012], [0, -heading, random.range(-0.05, 0.05)]);
        t += width / length + random.range(0.02, 0.08);
    }
};

/** A roller shutter garage door on the wall at `side`, `width` wide and `height` tall, with a low handle. */
export const addRollerDoor = (context: ChunkContext, side: Side, along: number, width: number, height = 2.4): void => {
    const { mesh, random } = context;
    const paint = random.pick(['shutterSteel', 'corrugatedRust', 'corrugatedGreen', 'corrugatedGrey'] as const);
    const at = (offset: number, y: number, depth: number) => wallFacePoint(side, along + offset, y, depth);
    const doorway = doorwayOnWall(side, [along - width / 2, along + width / 2], [0, height], 0.02);
    addPaintedDoor(context, doorway, { style: 'metal', motion: 'sink' }, () => {
        mesh.box(paint, at(-width / 2, 0, 0.02), at(width / 2, height, 0.1), [side]);
        mesh.box('metalDark', at(-0.15, 0.1, 0.1), at(0.15, 0.16, 0.14));
    });
    mesh.box('concrete', at(-width / 2 - 0.12, 0, 0.02), at(-width / 2, height + 0.2, 0.2));
    mesh.box('concrete', at(width / 2, 0, 0.02), at(width / 2 + 0.12, height + 0.2, 0.2));
    mesh.box('concrete', at(-width / 2 - 0.12, height, 0.02), at(width / 2 + 0.12, height + 0.25, 0.3));
    if (random.chance(0.4)) mesh.box('signOrange', at(width / 2 - 0.5, 1.4, 0.1), at(width / 2 - 0.1, 1.8, 0.103));
};
