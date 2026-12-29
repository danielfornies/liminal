import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp } from '../../shared/math';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { wallFacePoint } from '../edgeFrame';
import { slung } from '../elements/cables';
import { raisedFrame, stud } from '../elements/fixings';
import { addGlow } from '../elements/lighting';
import { addLeafClump } from '../elements/nature';
import { addPaintedDoor, doorwayOnFace, doorwayOnWall } from '../elements/paintedDoors';
import { drawPlate } from '../elements/turnedParts';
import type { MeshBatcher } from '../MeshBatcher';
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

/** The front of a public telephone on the face at `z`: its keys, its coin slot and tray, and its receiver on the hook. */
const drawTelephone = (mesh: MeshBatcher, [x, z]: Vec2): void => {
    for (let key = 0; key < 12; key++) {
        const [kx, ky] = [x - 0.02 + (key % 3) * 0.036, 1.2 + Math.floor(key / 3) * 0.032];
        mesh.box('chrome', [kx, ky, z], [kx + 0.026, ky + 0.022, z + 0.008], ['n']);
    }
    mesh.box('chrome', [x + 0.11, 1.32, z], [x + 0.15, 1.38, z + 0.006], ['n']);
    mesh.box('darkPaint', [x + 0.127, 1.33, z + 0.006], [x + 0.133, 1.37, z + 0.0075], ['n']);
    mesh.box('chrome', [x + 0.03, 1.12, z], [x + 0.13, 1.17, z + 0.02], ['n']);
    mesh.box('rubber', [x - 0.145, 1.2, z + 0.02], [x - 0.105, 1.42, z + 0.045]);
    for (const y of [1.18, 1.39]) mesh.box('rubber', [x - 0.155, y, z + 0.005], [x - 0.095, y + 0.055, z + 0.045]);
    mesh.tube('chrome', [x - 0.125, 1.18, z + 0.03], [x - 0.09, 0.98, z + 0.07], 0.006, 4);
    mesh.tube('chrome', [x - 0.09, 0.98, z + 0.07], [x + 0.02, 1.13, z + 0.02], 0.006, 4);
};

/**
 * A public telephone, facing +z: a glazed booth with a door, a hooded set on a post, or a pillar with a handset. A
 * `hollow` booth, as they stand in rows, has lost its panes and its lettering, and its ceiling glows but lights nothing.
 */
export const addPayphone = (context: ChunkContext, placement: PropPlacement, options: { hollow?: true } = {}): void =>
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
            addPaintedDoor(context, doorwayOnFace([-0.44, 0.44], [0.1, 2.3], 0.45), { style: 'glass' }, () => {
                for (const y of [0.4, 1.2, 2.0]) mesh.box(body, [-0.45, y - 0.02, 0.43], [0.45, y + 0.02, 0.47]);
                if (!options.hollow) mesh.box('glass', [-0.44, 0.1, 0.449], [0.44, 2.3, 0.451]);
                mesh.box('chrome', [0.34, 1.05, 0.47], [0.37, 1.35, 0.5]);
            });
            if (!options.hollow)
                for (const x of [-0.45, 0.45]) mesh.box('glass', [x - 0.001, 0.1, -0.44], [x + 0.001, 2.3, 0.44]);
            mesh.box('metalDark', [-0.2, 1.1, -0.44], [0.2, 1.5, -0.38]);
            mesh.tube('chrome', [-0.12, 1.35, -0.36], [-0.12, 1.0, -0.3], 0.015, 5);
            addGlow(context, 'screenGlow', options.hollow ? {} : { lightPosition: [0, 2.2, 0], candela: 3 }, (slot) =>
                mesh.box(slot, [-0.3, 2.3, -0.3], [0.3, 2.32, 0.3]),
            );
            context.withDetail('booth', () => {
                for (const x of [-0.449, 0.449])
                    for (const y of [0.4, 1.2, 2.0])
                        mesh.box(body, [x - 0.02, y - 0.02, -0.44], [x + 0.02, y + 0.02, 0.44]);
                drawTelephone(mesh, [0, -0.38]);
                if (options.hollow) return;

                mesh.box('plasticWhite', [-0.4, 2.33, 0.5], [0.4, 2.42, 0.506], ['n']);
                for (let letter = 0; letter < 9; letter++)
                    mesh.box(
                        'darkPaint',
                        [-0.32 + letter * 0.073, 2.35, 0.506],
                        [-0.28 + letter * 0.073, 2.4, 0.508],
                        ['n'],
                    );
                mesh.box('metalDark', [-0.3, 0.98, -0.45], [0.3, 1.0, -0.2]);
                mesh.box('paintYellow', [0.06, 1.0, -0.4], [0.26, 1.05, -0.24]);
                mesh.box('metalDark', [-0.41, 0.08, 0.452], [0.41, 0.34, 0.462]);
                for (const y of [0.5, 1.1, 1.8]) mesh.box('chrome', [-0.455, y, 0.485], [-0.425, y + 0.09, 0.5]);
            });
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
        context.withDetail('payphone', () => drawTelephone(mesh, [0, 0.15]), true);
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

/** The scalloped hem of an awning from `x0` to `x1` at `height`, hanging at `z`: one rounded tongue of cloth after another. */
const drawValance = (mesh: MeshBatcher, cloth: MaterialKey, [x0, x1]: Vec2, height: number, z: number): void => {
    const tongues = Math.max(4, Math.round((x1 - x0) / 0.24));
    const step = (x1 - x0) / tongues;
    for (let tongue = 0; tongue < tongues; tongue++) {
        const x = x0 + tongue * step;
        const hem: Quad = [
            [x, height, z],
            [x + step, height, z],
            [x + step * 0.78, height - 0.16, z],
            [x + step * 0.22, height - 0.16, z],
        ];
        mesh.quad(cloth, hem, [0, 0, 1]);
        mesh.quad(cloth, [hem[3], hem[2], hem[1], hem[0]], [0, 0, -1]);
    }
};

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
        context.withDetail('kiosk', () => {
            drawValance(mesh, awning, [-hw - 0.2, hw + 0.2], 2.21, hd + 0.6);
            for (const x of [-hw, hw])
                for (const z of [-hd, hd])
                    mesh.box('metalDark', [x - 0.025, 0.12, z - 0.025], [x + 0.025, 2.3, z + 0.025]);
            for (const x of [-hw - 0.1, hw + 0.1])
                mesh.tube('metalDark', [x, 1.85, hd], [x, 2.21, hd + 0.58], 0.012, 5);
            const panels = Math.round(hw / 0.35);
            for (let panel = 0; panel < panels; panel++)
                raisedFrame(
                    mesh,
                    paint,
                    [-hw + 0.04 + (panel * (hw * 2 - 0.08)) / panels, 0.18],
                    [-hw + 0.04 + ((panel + 1) * (hw * 2 - 0.08)) / panels, 0.93],
                    hd,
                );
            for (const turns of [1, 3] as const)
                context.withFrame({ position: [0, 0], turns }, () => {
                    raisedFrame(mesh, paint, [-hd + 0.04, 0.18], [hd - 0.04, 0.93], hw);
                    raisedFrame(mesh, paint, [-hd + 0.04, 0.98], [hd - 0.04, 2.22], hw);
                    mesh.box('plasticWhite', [-hd + 0.14, 1.2, hw], [-0.02, 1.72, hw + 0.006], ['n']);
                    mesh.box('paintYellow', [0.04, 1.35, hw], [hd - 0.14, 1.85, hw + 0.006], ['n']);
                });
            if (open)
                for (let pile = 0; pile < 5; pile++) {
                    const x = -hw + 0.2 + (pile * (hw * 2 - 0.4)) / 5;
                    const paper = context.random.pick([
                        'plasticWhite',
                        'paintYellow',
                        'paintRed',
                        'paintBlue',
                    ] as const);
                    mesh.box(paper, [x, 1.06, hd + 0.05], [x + 0.2, 1.06 + context.random.range(0.02, 0.1), hd + 0.27]);
                }
            else stud(mesh, 'brass', [0, 1.02, hd + 0.035], 0.05);
        });
    });

/** A crate of fruit about `x` on a stall, heaped over its rim, with the slats of the crate and a price on a stick. */
const heapFruit = ({ mesh, random }: ChunkContext, fruit: MaterialKey, x: number): void => {
    for (let row = 0; row < 3; row++)
        for (let column = 0; column < 3; column++) {
            const size = random.range(0.055, 0.068);
            mesh.ellipsoid(
                fruit,
                [x - 0.125 + column * 0.125, 1.075 + (row === 1 && column === 1 ? 0.12 : 0.02), -0.27 + row * 0.145],
                [size, size * 0.92, size],
                [random.range(-0.3, 0.3), 1, 0],
                0,
                6,
            );
        }
    for (const y of [0.88, 0.95, 1.02]) mesh.box('deadwood', [x - 0.205, y, 0.1], [x + 0.205, y + 0.045, 0.11], ['n']);
    mesh.box('deadwood', [x - 0.003, 1.05, 0.08], [x + 0.003, 1.26, 0.086]);
    mesh.box('plasticWhite', [x - 0.06, 1.24, 0.086], [x + 0.06, 1.33, 0.09]);
    mesh.box('darkPaint', [x - 0.035, 1.27, 0.09], [x + 0.03, 1.3, 0.092], ['n']);
};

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
                const fruit = random.pick(['leaf', 'terracotta', 'plasticRed'] as const);
                mesh.sphere(fruit, [x, 1.12, -0.12], 0.14, 6);
                context.withDetail(`crate ${crate}`, () => heapFruit(context, fruit, x));
            }
        }
        context.addBoxCollider({ x0: -half - 0.05, z0: -0.55, x1: half + 0.05, z1: 0.55 });
        context.withDetail('stall', () => {
            drawValance(mesh, awning, [-half - 0.2, half + 0.2], 2.11, 0.85);
            mesh.tube('metalDark', [-half, 2.1, 0.7], [half, 2.1, 0.7], 0.02, 5);
            mesh.tube('metalDark', [-half, 2.4, -0.7], [half, 2.4, -0.7], 0.02, 5);
            for (const x of [-half, half]) {
                mesh.tube('metalDark', [x, 2.1, 0.7], [x, 2.4, -0.7], 0.018, 5);
                for (const z of [-0.7, 0.7])
                    mesh.box('metalDark', [x - 0.06, 0, z - 0.06], [x + 0.06, 0.012, z + 0.06]);
            }
            for (const z of [-0.25, 0, 0.25])
                mesh.box('darkPaint', [-half, 0.8602, z - 0.004], [half, 0.8612, z + 0.004]);
            const folds = Math.round(half * 9);
            for (let fold = 0; fold < folds; fold++) {
                const x = -half + ((fold + 0.5) * half * 2) / folds;
                mesh.box(
                    awning,
                    [x - half / folds, 0.42, 0.5],
                    [x + half / folds, 0.82, fold % 2 ? 0.512 : 0.528],
                    ['n'],
                );
            }
        });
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
        context.withDetail('pump', () => {
            for (const z of [0, Math.PI])
                mesh.withFrame({ position: [0, 0], turns: 0, pose: { yaw: z } }, () => {
                    raisedFrame(mesh, 'chrome', [-0.21, 1.02], [0.21, 1.58], 0.2, { width: 0.015, proud: 0.012 });
                    raisedFrame(mesh, livery, [-0.24, 0.22], [0.24, 0.96], 0.2, { width: 0.03 });
                });
            for (let row = 0; row < 2; row++)
                for (let digit = 0; digit < 5; digit++)
                    mesh.box(
                        'plasticWhite',
                        [-0.14 + digit * 0.057, 1.38 + row * 0.08, 0.205],
                        [-0.1 + digit * 0.057, 1.43 + row * 0.08, 0.207],
                        ['n'],
                    );
            for (const y of [1.1, 1.15, 1.2]) mesh.box('darkPaint', [-0.16, y, 0.203], [0.1, y + 0.015, 0.205], ['n']);
            mesh.box('plasticWhite', [-0.24, 1.73, 0.22], [0.24, 1.82, 0.226], ['n']);
            mesh.box(livery, [-0.16, 1.755, 0.226], [0.16, 1.795, 0.229], ['n']);
            mesh.box('metalDark', [0.28, 1.0, -0.06], [0.33, 1.2, 0.12]);
            mesh.box('metalDark', [0.33, 1.05, 0.02], [0.36, 1.18, 0.06]);
            mesh.tube('chrome', [0.35, 1.06, 0.05], [0.37, 0.94, 0.12], 0.012, 5);
            for (const x of [-0.42, 0.42]) stud(mesh, 'metalDark', [x, 0.155, 0.32], 0.03);
        });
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
            context.withDetail(`bough ${branch}`, () => {
                const spread = context.random.range(0.42, 0.62);
                const twig: Vec3 = [
                    to[0] + Math.cos(angle + 0.8) * 0.4,
                    to[1] + 0.25,
                    to[2] + Math.sin(angle + 0.8) * 0.4,
                ];
                const middle: Vec3 = [(from[0] + to[0] * 2) / 3, (from[1] + to[1] * 2) / 3, (from[2] + to[2] * 2) / 3];
                mesh.taperedTube('bark', middle, twig, [0.025, 0.01], 4);
                const crown: Vec3 = [lean, 2.7, 0];
                addLeafClump(context, 'leaf', to, { radii: [spread, spread * 0.75, spread] }, crown);
                if (branch % 2)
                    addLeafClump(context, 'leaf', twig, { radii: [spread * 0.8, spread * 0.6, spread * 0.8] }, crown);
            });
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
        context.withDetail(
            'sign',
            () => {
                for (const y of [height - 0.12, height + 0.12]) {
                    mesh.box('metalDark', [-0.045, y - 0.012, -0.035], [0.045, y + 0.012, 0.03]);
                    stud(mesh, 'chrome', [0, y, 0.053], 0.018);
                }
                if (shape === 'square')
                    raisedFrame(mesh, mark, [-0.235, height - 0.235], [0.235, height + 0.235], 0.05, {
                        width: 0.014,
                        proud: 0.003,
                    });
                mesh.cylinder('metalPaint', [0, 0], 0.045, [0, 0.12], { segments: 8 });
                mesh.cylinder('metalDark', [0, 0], 0.034, [height + 0.01, height + 0.03], { segments: 6 });
            },
            true,
        );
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

/**
 * One thing pegged on a washing line, `size` across and down from the origin of the frame, where the line runs along x: a
 * shirt hung by its hem with its sleeves trailing, trousers by the waist, or a towel, all in soft folds.
 */
const hangWashing = (context: ChunkContext, cloth: MaterialKey, [width, drop]: Vec2): void =>
    context.withDetail('washing', () => {
        const { mesh, random } = context;
        const [half, start, folds] = [width / 2, random.range(0, 6), random.range(2, 3.4)];
        // A piece of the cloth: how far across its top and its foot run, and how far down it hangs.
        const piece = (top: Vec2, foot: Vec2, [from, to]: Vec2, columns: number) =>
            drawPlate(
                mesh,
                cloth,
                [0, 0.5, 1].map((down) =>
                    Array.from({ length: columns + 1 }, (_, column): Vec3 => {
                        const across = lerp(
                            lerp(top[0], top[1], column / columns),
                            lerp(foot[0], foot[1], column / columns),
                            down,
                        );
                        const fall = lerp(from, to, down) * drop;
                        const fold = Math.sin(start + (across / width) * folds * Math.PI * 2);
                        return [across, -fall + fold * 0.012 * down, fold * (0.012 + 0.035 * fall)];
                    }),
                ),
            );
        if (width > 0.4 && drop > 0.5 && random.chance(0.5)) {
            const body = half * 0.66;
            piece([-body, body], [-body * 1.08, body * 1.08], [0, 0.86], 3);
            for (const side of [-1, 1])
                piece([side * body, side * half * 0.92], [side * body * 0.94, side * half], [0.52, 1], 1);
        } else if (drop > 0.6 && random.chance(0.5)) {
            const waist = Math.min(half, 0.24);
            for (const side of [-1, 1]) piece([0, side * waist], [side * waist * 0.34, side * waist * 1.02], [0, 1], 2);
        } else piece([-half, half], [-half, half], [0, 1], 4);
        if (mesh.showsFineParts)
            for (const side of [-0.55, 0.55])
                mesh.box('rope', [side * half - 0.007, -0.045, -0.012], [side * half + 0.007, 0.025, 0.012]);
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
    const along = (draw: () => void) => slung(mesh, pointAt(0), pointAt(1), sag, draw);
    along(() => {
        for (let step = 0; step < segments; step++)
            mesh.tube('rope', pointAt(step / segments), pointAt((step + 1) / segments), 0.006, 3);
    });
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
        const lean = random.range(-0.05, 0.05);
        along(() =>
            mesh.withFrame(
                { position: [x, z], turns: 0, pose: { yaw: -heading, roll: lean } },
                () => mesh.weighing(12, () => hangWashing(context, cloth, [width, drop])),
                y,
            ),
        );
        t += width / length + random.range(0.02, 0.08);
    }
};

/** A roller shutter garage door on the wall at `side`, `width` wide and `height` tall, with a low handle. */
export const addRollerDoor = (context: ChunkContext, side: Side, along: number, width: number, height = 2.4): void => {
    const { mesh, random } = context;
    const paint = random.pick(['shutterSteel', 'corrugatedRust', 'corrugatedGreen', 'corrugatedGrey'] as const);
    const at = (offset: number, y: number, depth: number) => wallFacePoint(side, along + offset, y, depth);
    const doorway = doorwayOnWall(side, [along - width / 2, along + width / 2], [0, height], 0.02);
    addPaintedDoor(context, doorway, { style: 'metal', manner: 'shutter', motion: 'sink' }, () => {
        mesh.box(paint, at(-width / 2, 0, 0.02), at(width / 2, height, 0.1), [side]);
        mesh.box('metalDark', at(-0.15, 0.1, 0.1), at(0.15, 0.16, 0.14));
    });
    mesh.box('concrete', at(-width / 2 - 0.12, 0, 0.02), at(-width / 2, height + 0.2, 0.2));
    mesh.box('concrete', at(width / 2, 0, 0.02), at(width / 2 + 0.12, height + 0.2, 0.2));
    mesh.box('concrete', at(-width / 2 - 0.12, height, 0.02), at(width / 2 + 0.12, height + 0.25, 0.3));
    if (random.chance(0.4)) mesh.box('signOrange', at(width / 2 - 0.5, 1.4, 0.1), at(width / 2 - 0.1, 1.8, 0.103));
};
