import { furnitureOf } from '../../design/furnitureLooks';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { SeededRandom } from '../../shared/random';
import type { PropPlacement, PropPose, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { raisedFrame } from '../elements/fixings';
import { addLeafClump, type Foliage } from '../elements/nature';
import { addSmallThing, type SmallThing } from './smallThings';

/** A pose turned up to `yaw` radians either way. */
const turned = (random: SeededRandom, yaw: number): PropPose => ({ yaw: random.range(-yaw, yaw) });

/** Something small and flat left lying on a desk top: a sheet of paper, turned any way. */
const sheet = (context: ChunkContext, [x, z]: Vec2, top: number, yaw: number, material: MaterialKey = 'plasticWhite') =>
    context.mesh.orientedBox(material, [x, top + 0.002, z], [0.21, 0.003, 0.297], [0, yaw, 0]);

/** What a desk top is made of: mostly laminate, now and then veneer, panelling, white plastic or painted steel. */
const deskTops = { laminate: 4, teak: 2, woodPanel: 1.2, plasticWhite: 1, metalPaint: 1 } as const;

/** A desk's top: teak on a teacher's desk, cast panel on a console, otherwise the `drawn` one. */
const deskTopOf = (style: DeskStyle, drawn: MaterialKey): MaterialKey =>
    style === 'teacher' ? 'teak' : style === 'console' ? 'megaPanel' : drawn;

/** Small things a person leaves lying about on a desk, for the desks that have no screen on them. */
const deskThings: readonly SmallThing[] = [
    'mug',
    'papers',
    'folder',
    'stapler',
    'calculator',
    'penCup',
    'notebook',
    'phone',
    'clock',
    'radio',
    'clipboard',
    'tapeRoll',
    'lunchbox',
];

/** One thing a person left on a desk: papers, a mug, a lamp, a telephone, binders, a pot plant, a note pad. */
const deskClutter = (context: ChunkContext, [x, z]: Vec2, top: number): void => {
    const { mesh, random } = context;
    switch (random.integer(0, 8)) {
        case 0:
            for (let index = 0; index < random.integer(1, 3); index++)
                sheet(
                    context,
                    [x + random.range(-0.05, 0.05), z + random.range(-0.05, 0.05)],
                    top + index * 0.004,
                    random.range(-1, 1),
                    random.pick(['plasticWhite', 'plasticWhite', 'plasticBeige', 'plasticYellow'] as const),
                );
            break;
        case 1:
            mesh.cylinder(
                random.pick(['plasticWhite', 'plasticRed', 'plasticBeige', 'metalPaint'] as const),
                [x, z],
                0.04,
                [top, top + 0.09],
                {
                    segments: 8,
                },
            );
            break;
        case 2:
            mesh.cylinder('metalDark', [x, z], 0.07, [top, top + 0.02], { segments: 8 });
            mesh.tube('metalDark', [x, top + 0.02, z], [x + 0.08, top + 0.34, z - 0.04], 0.008, 4);
            mesh.orientedBox(
                random.pick(['metalPaint', 'plasticBeige', 'plasticRed'] as const),
                [x + 0.14, top + 0.35, z - 0.05],
                [0.16, 0.07, 0.1],
                [0, 0.2, 0.3],
            );
            break;
        case 3:
            mesh.roundedBox('plasticBeige', [x - 0.1, top, z - 0.1], [x + 0.1, top + 0.07, z + 0.1], 0.015, 1);
            mesh.orientedBox('plasticBeige', [x, top + 0.085, z], [0.2, 0.03, 0.06], [0, random.range(-0.5, 0.5), 0]);
            break;
        case 4:
            for (let index = 0; index < random.integer(2, 3); index++)
                mesh.orientedBox(
                    random.pick(['fabricDark', 'plasticRed', 'plasticBeige', 'metalPaint'] as const),
                    [x, top + 0.04 + index * 0.08, z],
                    [0.3, 0.08, 0.24],
                    [0, random.range(-0.25, 0.25), 0],
                );
            break;
        case 5:
            mesh.cylinder('terracotta', [x, z], 0.07, [top, top + 0.11], { segments: 7 });
            mesh.sphere('leaf', [x, top + 0.2, z], 0.11, 6);
            break;
        case 6:
            // An in-tray and an out-tray, one on the other, one of them heaped.
            for (let tray = 0; tray < 2; tray++) {
                const y = top + tray * 0.07;
                mesh.box('plasticBeige', [x - 0.16, y, z - 0.12], [x + 0.16, y + 0.012, z + 0.12]);
                mesh.box('plasticBeige', [x - 0.16, y, z + 0.11], [x + 0.16, y + 0.05, z + 0.12]);
                if (random.chance(0.6)) sheet(context, [x, z], y + 0.012, random.range(-0.3, 0.3));
            }
            break;
        case 7:
            addSmallThing(
                context,
                { position: [x, z], turns: 0, elevation: top, pose: turned(random, 3) },
                random.pick(deskThings),
                random,
            );
            break;
        default:
            mesh.box('plasticYellow', [x - 0.04, top, z - 0.04], [x + 0.04, top + 0.03, z + 0.04]);
            sheet(context, [x + 0.3, z], top, random.range(-1.5, 1.5));
    }
};

/** Up to two things left on a desk top between `from` and `to` across it, set down apart from each other. */
const leaveClutter = (context: ChunkContext, [from, to]: number[], hd: number): void => {
    const { random } = context;
    const set: Vec2[] = [];
    for (let item = 0; item < random.integer(0, 2); item++) {
        if (to <= from) continue;
        const at: Vec2 = [random.range(from, to), random.range(-hd + 0.14, hd - 0.14)];
        // Two things set down side by side, not one inside the other.
        if (set.some(([x, z]) => Math.hypot(x - at[0], z - at[1]) < 0.4)) continue;
        set.push(at);
        deskClutter(context, at, 0.755);
    }
};

/** The finer parts of a drawer front, drawn only where detail allows. */
const drawDrawerFrontDetails = (
    context: ChunkContext,
    x1: number,
    bottom: number,
    top: number,
    face: number,
    locked: boolean,
    middle: number,
): void => {
    const { mesh } = context;
    mesh.box('chrome', [middle - 0.05, bottom + 0.035, face], [middle + 0.05, bottom + 0.07, face + 0.003]);
    mesh.box(
        'plasticWhite',
        [middle - 0.044, bottom + 0.04, face + 0.003],
        [middle + 0.044, bottom + 0.065, face + 0.0035],
    );
    if (locked) {
        mesh.tube('brass', [x1 - 0.05, top - 0.04, face], [x1 - 0.05, top - 0.04, face + 0.006], 0.01, 7, true);
        mesh.box('darkPaint', [x1 - 0.053, top - 0.047, face + 0.006], [x1 - 0.047, top - 0.033, face + 0.0065]);
    }
};

/** The label holder, recessed grip and, on the top drawer, the cam lock of a desk drawer whose face is at `face`. */
const drawerFront = (
    context: ChunkContext,
    [x0, x1]: Vec2,
    [bottom, top]: Vec2,
    face: number,
    locked: boolean,
): void => {
    const { mesh } = context;
    const middle = (x0 + x1) / 2;
    mesh.box('darkPaint', [middle - 0.09, top - 0.062, face - 0.0005], [middle + 0.09, top - 0.02, face + 0.0005]);
    context.withDetail(
        'drawer-front',
        () => drawDrawerFrontDetails(context, x1, bottom, top, face, locked, middle),
        true,
    );
};

/** A pedestal of three drawers from `x0` to `x1` under a desk top, one of them now and then left pulled out. */
const drawerPedestal = (context: ChunkContext, [x0, x1]: Vec2, hd: number, open: number, body: MaterialKey): void => {
    const { mesh, random } = context;
    mesh.box(body, [x0, 0.06, -hd + 0.06], [x1, 0.705, hd - 0.08], ['top']);
    for (const { drawer, out, index } of [
        [0.08, 0.36],
        [0.38, 0.53],
        [0.55, 0.69],
    ].map((drawer, index) => ({ drawer, index, out: index === open ? random.range(0.18, 0.34) : 0 }))) {
        const [bottom, top] = drawer;
        mesh.roundedBox(body, [x0 + 0.01, bottom, hd - 0.085 + out], [x1 - 0.01, top, hd - 0.06 + out], 0.006, 1);
        const middle = (x0 + x1) / 2;
        mesh.box('chrome', [middle - 0.07, top - 0.045, hd - 0.06 + out], [middle + 0.07, top - 0.03, hd - 0.04 + out]);
        drawerFront(context, [x0, x1], [bottom, top], hd - 0.06 + out, index === 2);
        if (out > 0) {
            // The drawer's floor and sides run out to the back of its front.
            const front = hd - 0.085 + out;
            mesh.box('metalDark', [x0 + 0.03, bottom + 0.02, hd - 0.06], [x1 - 0.03, bottom + 0.04, front]);
            for (const x of [x0 + 0.03, x1 - 0.04])
                mesh.box('metalDark', [x, bottom + 0.04, hd - 0.06], [x + 0.01, top - 0.04, front]);
            sheet(context, [middle, hd - 0.06 + out / 2], bottom + 0.04, random.range(-0.3, 0.3));
        }
    }
};

/** What a desk has besides its top and legs: banded edges, a cable grommet, a modesty panel, caps and collars. */
const deskDetail = (context: ChunkContext, style: DeskStyle, [hw, hd]: Vec2): void => {
    const { mesh } = context;
    for (const x of [-hw, hw]) mesh.box('rubber', [x - 0.002, 0.728, -hd + 0.01], [x + 0.002, 0.747, hd - 0.01]);
    mesh.box('rubber', [-hw + 0.01, 0.728, -hd - 0.002], [hw - 0.01, 0.747, -hd + 0.002]);
    if (style === 'pedestal' || style === 'twin' || style === 'tube') {
        const x = context.random.chance(0.5) ? hw - 0.14 : -hw + 0.14;
        mesh.cylinder('metalDark', [x, -hd + 0.1], 0.03, [0.755, 0.7575], { segments: 8 });
        mesh.cylinder('darkPaint', [x, -hd + 0.1], 0.021, [0.7575, 0.758], { segments: 8 });
        mesh.box('metalDark', [x - 0.012, 0.2, -hd + 0.035], [x + 0.012, 0.7, -hd + 0.05]);
    }
    if (style === 'pedestal' || style === 'twin') {
        for (const x of [-hw + 0.035, hw - 0.035])
            mesh.cylinder('rubber', [x, hd - 0.03], 0.02, [0, 0.012], { segments: 6 });
        mesh.box('metalDark', [-hw + 0.05, 0.62, hd - 0.1], [hw - 0.05, 0.66, hd - 0.085], ['bottom']);
    } else if (style === 'panel') {
        for (const x of [-hw + 0.04, hw - 0.04]) {
            mesh.box('rubber', [x - 0.03, 0, -hd + 0.05], [x + 0.03, 0.018, hd - 0.05]);
            mesh.box('metalDark', [x - 0.035, 0.66, -hd + 0.08], [x + 0.035, 0.72, -hd + 0.14], ['top']);
        }
    } else if (style === 'tube') {
        mesh.box('metalPaint', [-hw + 0.08, 0.32, -hd + 0.06], [hw - 0.08, 0.7, -hd + 0.075], ['top']);
        for (const z of [-hd + 0.06, hd - 0.06]) {
            mesh.box('metalDark', [-hw + 0.06, 0.675, z - 0.02], [hw - 0.06, 0.72, z + 0.02], ['top']);
            for (const x of [-hw + 0.06, hw - 0.06]) mesh.sphere('rubber', [x, 0.014, z], 0.022, 6);
        }
    } else if (style === 'teacher') {
        for (const x of [-hw + 0.08, hw - 0.08])
            for (const z of [-hd + 0.08, hd - 0.08]) {
                mesh.box('brass', [x - 0.036, 0.38, z - 0.036], [x + 0.036, 0.42, z + 0.036]);
                mesh.box('brass', [x - 0.034, 0, z - 0.034], [x + 0.034, 0.012, z + 0.034]);
            }
    } else {
        for (const slit of [0.1, 0.18, 0.26, 0.34])
            mesh.box('darkPaint', [-hw + 0.04 + slit, 0.1, hd - 0.0605], [-hw + 0.052 + slit, 0.62, hd - 0.0595]);
        mesh.box('darkPaint', [-hw + 0.04, 0, hd - 0.0605], [-hw + 0.5, 0.05, hd - 0.0595]);
    }
};

/**
 * How a desk is built: with a pedestal or two, on panel ends, on turned legs, on tubular legs, or as a cast
 * console lit along its front. Which a zone uses is in `design/furnitureLooks.ts`.
 */
export type DeskStyle = 'pedestal' | 'twin' | 'panel' | 'teacher' | 'tube' | 'console';

/** What a desk stands with beside it: whether a screen sits on its top, which sets how much of the top is free. */
export type DeskOptions = { screen?: boolean };

/** What a desk stands on, as its style has it: drawer pedestals, panel ends, turned legs with a shallow drawer, a concrete console or steel tube. */
const drawDeskBase = (
    context: ChunkContext,
    style: DeskStyle,
    [hw, hd]: Vec2,
    side: number,
    open: number,
    body: MaterialKey,
): void => {
    const { mesh, random } = context;
    if (style === 'pedestal' || style === 'twin') {
        for (const x of [-hw + 0.02, hw - 0.05]) {
            mesh.box('metalDark', [x, 0.04, -hd + 0.05], [x + 0.03, 0.705, hd - 0.05], ['bottom', 'top']);
            mesh.roundedBox('metalDark', [x - 0.01, 0, -hd + 0.03], [x + 0.04, 0.04, hd - 0.03], 0.012, 1);
        }
        mesh.box('laminate', [-hw + 0.05, 0.3, -hd + 0.03], [hw - 0.05, 0.705, -hd + 0.05], ['top']);
        const bays: Vec2[] = [];
        if (style === 'twin' || side > 0) bays.push([hw - 0.48, hw - 0.06]);
        if (style === 'twin' || side < 0) bays.push([-hw + 0.06, -hw + 0.48]);
        bays.forEach((bay, index) => drawerPedestal(context, bay, hd, index === 0 ? open : -1, body));
    } else if (style === 'panel') {
        for (const x of [-hw + 0.04, hw - 0.04])
            mesh.box('laminate', [x - 0.015, 0, -hd + 0.04], [x + 0.015, 0.72, hd - 0.04]);
        mesh.box('laminate', [-hw + 0.05, 0.3, -hd + 0.04], [hw - 0.05, 0.72, -hd + 0.06]);
        // A cable tray slung under the top.
        if (random.chance(0.5)) mesh.box('metalDark', [-0.4, 0.66, -hd + 0.08], [0.4, 0.69, -hd + 0.26]);
        if (random.chance(0.4)) drawerPedestal(context, [-hw + 0.07, -hw + 0.45], hd, open, body);
    } else if (style === 'teacher') {
        for (const x of [-hw + 0.08, hw - 0.08])
            for (const z of [-hd + 0.08, hd - 0.08]) {
                mesh.box('teak', [x - 0.03, 0, z - 0.03], [x + 0.03, 0.4, z + 0.03]);
                mesh.box('teak', [x - 0.022, 0.4, z - 0.022], [x + 0.022, 0.72, z + 0.022], ['bottom']);
            }
        mesh.box('teak', [-hw + 0.08, 0.64, -hd + 0.06], [hw - 0.08, 0.72, -hd + 0.09]);
        const slide = random.chance(0.2) ? random.range(0.1, 0.25) : 0;
        mesh.roundedBox('teak', [-0.3, 0.62, hd - 0.1 + slide], [0.3, 0.72, hd - 0.07 + slide], 0.004, 1);
        mesh.sphere('brass', [0, 0.67, hd - 0.05 + slide], 0.016, 6);
        if (slide > 0) {
            mesh.box('metalDark', [-0.28, 0.63, hd - 0.14], [0.28, 0.635, hd - 0.1 + slide]);
            mesh.box('metalDark', [-0.28, 0.635, hd - 0.14], [-0.27, 0.71, hd - 0.1 + slide]);
            mesh.box('metalDark', [0.27, 0.635, hd - 0.14], [0.28, 0.71, hd - 0.1 + slide]);
        }
    } else if (style === 'console') {
        mesh.box('megaConcrete', [-hw + 0.04, 0, -hd + 0.06], [-hw + 0.5, 0.72, hd - 0.06]);
        mesh.box('megaConcrete', [hw - 0.1, 0, -hd + 0.06], [hw - 0.04, 0.72, hd - 0.06]);
        mesh.box('lightSeam', [-hw + 0.02, 0.706, hd - 0.03], [hw - 0.02, 0.72, hd - 0.015]);
    } else {
        for (const x of [-hw + 0.06, hw - 0.06])
            for (const z of [-hd + 0.06, hd - 0.06]) mesh.tube('chrome', [x, 0, z], [x, 0.72, z], 0.019, 6);
        for (const z of [-hd + 0.06, hd - 0.06])
            mesh.tube('chrome', [-hw + 0.06, 0.2, z], [hw - 0.06, 0.2, z], 0.012, 6);
    }
};

/**
 * A desk, its user's side at +z, of one of several makes: laminate on a drawer pedestal (at the right, now
 * and then the left, now and then both), on panel ends, on turned legs with a shallow drawer, on tubular
 * legs. Cables hang off the back of some; a drawer is left pulled out in others. With `screen` a monitor and
 * keyboard are expected on the middle of the top and only the end is left free for things.
 */
export const addDesk = (
    context: ChunkContext,
    placement: PropPlacement,
    width = 1.5,
    depth = 0.75,
    { screen = false }: DeskOptions = {},
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [hw, hd] = [width / 2, depth / 2];
        const style = random.weighted(furnitureOf(context.info.record.zone).desk);
        // The drawers stand at the right or, now and then, the left; one is sometimes left pulled out.
        const side = random.chance(0.8) ? 1 : -1;
        const open = random.chance(0.3) ? random.integer(0, 2) : -1;
        const body = random.pick(['metalPaint', 'metalPaint', 'metalDark', 'plasticBeige'] as const);
        const topMaterial = random.weighted(deskTops);
        mesh.roundedBox(deskTopOf(style, topMaterial), [-hw, 0.72, -hd], [hw, 0.755, hd], 0.012, 1);
        if (random.chance(0.35))
            mesh.box('chrome', [-hw, 0.72, hd - 0.004], [hw, 0.754, hd + 0.002], ['n', 'top', 'bottom']);

        drawDeskBase(context, style, [hw, hd], side, open, body);
        context.withDetail('desk', () => deskDetail(context, style, [hw, hd]));
        // Cables off the back of the top down to the floor, or a leg propped on a folded sheet of card.
        if (random.chance(0.35)) {
            const x = random.range(-hw + 0.3, hw - 0.3);
            mesh.tube('rubber', [x, 0.72, -hd + 0.1], [x + random.range(-0.05, 0.05), 0.03, -hd + 0.14], 0.007, 4);
        }
        if (random.chance(0.1)) mesh.box('cardboard', [hw - 0.12, 0, hd - 0.12], [hw - 0.02, 0.012, hd - 0.02]);

        // Whatever the last person left on the top, off to the side of where a screen would stand. A desk with
        // a screen on it offers only its end beyond the monitor; one without offers the half the clutter leaves.
        const clutterLeft = random.chance(0.5);
        if (screen) context.addSurface({ x0: -hw + 0.03, z0: -hd + 0.03, x1: -0.45, z1: hd - 0.03 }, 0.755, 'desk');
        else {
            const clutterX = clutterLeft ? [-hw + 0.14, -0.4] : [0.4, hw - 0.14];
            leaveClutter(context, clutterX, hd);
            context.addSurface(
                clutterLeft
                    ? { x0: -0.3, z0: -hd + 0.03, x1: hw - 0.03, z1: hd - 0.03 }
                    : { x0: -hw + 0.03, z0: -hd + 0.03, x1: 0.3, z1: hd - 0.03 },
                0.755,
                'desk',
            );
        }
        context.addBoxCollider({ x0: -hw, z0: -hd, x1: hw, z1: hd });
    });

/** What an office chair is: a task chair, an executive's high back, a mesh back, a visitor's shell, a wooden one, a stool. */
export type ChairKind = 'task' | 'executive' | 'mesh' | 'visitor' | 'wooden' | 'stool';

/** The chairs of an office as they turn up: mostly task chairs, some of every other make. */
export const pickChair = (random: SeededRandom): ChairKind =>
    random.weighted<ChairKind>({ task: 5, executive: 1.2, mesh: 1.6, visitor: 2, wooden: 1.2, stool: 0.7 });

/** A five-star base with casters under a gas lift to `seat`, one caster now and then gone. */
const starBase = (context: ChunkContext, seat: number, material: MaterialKey = 'metalDark', reach = 0.29): void => {
    const { mesh, random } = context;
    mesh.cylinder('chrome', [0, 0], 0.022, [0.2, seat - 0.1], { segments: 10 });
    mesh.cylinder(material, [0, 0], 0.035, [0.08, 0.22], { segments: 10 });
    const missing = random.chance(0.06) ? random.integer(0, 4) : -1;
    for (let leg = 0; leg < 5; leg++) {
        const angle = (leg / 5) * Math.PI * 2 + 0.3;
        const tip: Vec2 = [Math.cos(angle) * reach, Math.sin(angle) * reach];
        mesh.orientedBox(material, [tip[0] / 2, 0.1, tip[1] / 2], [reach, 0.035, 0.045], [0, -angle, 0]);
        if (leg === missing) continue;
        mesh.sphere('rubber', [tip[0], 0.03, tip[1]], 0.03, 6);
        mesh.box(material, [tip[0] - 0.012, 0.05, tip[1] - 0.012], [tip[0] + 0.012, 0.09, tip[1] + 0.012]);
    }
    mesh.cylinder(material, [0, 0], 0.052, [0.075, 0.1], { topRadius: 0.036, segments: 10 });
};

/** The telescoping shroud over a gas lift, the mechanism under the seat, and the levers and knobs that work it. */
const chairMechanism = (context: ChunkContext, seat: number, material: MaterialKey = 'metalDark'): void => {
    const { mesh } = context;
    mesh.cylinder('rubber', [0, 0], 0.034, [0.2, 0.2 + (seat - 0.32) * 0.5], { segments: 6 });
    mesh.cylinder('rubber', [0, 0], 0.028, [0.2 + (seat - 0.32) * 0.5, seat - 0.12], { segments: 6 });
    mesh.box(material, [-0.1, seat - 0.16, -0.09], [0.1, seat - 0.12, 0.1], ['top']);
    context.withDetail(
        'mechanism',
        () => {
            mesh.tube('chrome', [0.1, seat - 0.14, 0.02], [0.21, seat - 0.15, 0.06], 0.004, 4);
            mesh.sphere('rubber', [0.215, seat - 0.15, 0.062], 0.014, 5);
            mesh.tube('chrome', [-0.1, seat - 0.14, -0.03], [-0.2, seat - 0.14, -0.03], 0.005, 4);
            mesh.sphere('rubber', [-0.205, seat - 0.14, -0.03], 0.02, 6);
        },
        true,
    );
};

/** Stitched seams across a seat's top, at `front` and `back`, as an upholsterer runs them. */
const seatSeams = (context: ChunkContext, seat: number, half: number, [front, back]: Vec2): void =>
    context.withDetail(
        'seat-seams',
        () => {
            for (const z of [front, back])
                context.mesh.box('darkPaint', [-half, seat, z], [half, seat + 0.003, z + 0.003]);
        },
        true,
    );

/** Seams down the front of a back tilted by `lean`, `local` metres off the face at its middle. */
const backSeams = (
    context: ChunkContext,
    [x, y, z]: Vec3,
    lean: number,
    [wide, tall, deep]: Vec3,
    columns: readonly number[],
): void =>
    context.withDetail(
        'back-seams',
        () => {
            const out = deep / 2 + 0.002;
            for (const column of columns)
                context.mesh.orientedBox(
                    'darkPaint',
                    [x + column * wide, y - out * Math.sin(lean), z + out * Math.cos(lean)],
                    [0.004, tall - 0.1, 0.003],
                    [lean, 0, 0],
                );
        },
        true,
    );

/** Arms on a swivel chair, a pad on a post each side. */
const chairArms = (context: ChunkContext, seat: number, reach: number, pad: MaterialKey = 'rubber'): void => {
    const { mesh } = context;
    for (const side of [-1, 1]) {
        mesh.tube(
            'metalDark',
            [side * (reach - 0.04), seat - 0.07, -0.12],
            [side * reach, seat + 0.14, -0.08],
            0.012,
            6,
        );
        mesh.roundedBox(
            pad,
            [side * reach - 0.035, seat + 0.14, -0.16],
            [side * reach + 0.035, seat + 0.17, 0.12],
            0.012,
            1,
        );
    }
};

/** A task chair, its back tilted and its seat wound to a height, with or without arms. */
const drawTaskChair = (context: ChunkContext, mesh: boolean): void => {
    const { mesh: batch, random } = context;
    const cover = random.pick(['fabricDark', 'fabricDark', 'fabric', 'plasticRed', 'plasticBeige', 'velvet'] as const);
    const seat = random.range(0.44, 0.56);
    const lean = random.range(-0.3, -0.06);
    batch.roundedBox(cover, [-0.24, seat - 0.09, -0.23], [0.24, seat, 0.25], 0.035);
    batch.box('metalDark', [-0.16, seat - 0.12, -0.16], [0.16, seat - 0.09, 0.16], ['top']);
    const tall = mesh ? 0.5 : 0.42;
    if (mesh) {
        // A frame with a net stretched in it, and a lumbar bar across.
        batch.orientedBox('metalDark', [0, seat + 0.3, -0.29], [0.44, tall, 0.025], [lean, 0, 0], 0.01);
        batch.orientedBox('fabricDark', [0, seat + 0.3, -0.285], [0.38, tall - 0.08, 0.01], [lean, 0, 0]);
        batch.orientedBox('metalDark', [0, seat + 0.16, -0.27], [0.4, 0.05, 0.05], [lean, 0, 0], 0.015);
    } else batch.orientedBox(cover, [0, seat + 0.28, -0.29], [0.42, tall, 0.07], [lean, 0, 0], 0.03);
    batch.orientedBox('metalDark', [0, seat + 0.04, -0.27], [0.06, 0.26, 0.025], [-0.25, 0, 0]);
    // Some have lost their arms to somebody who needed them more.
    if (random.chance(0.7)) chairArms(context, seat, 0.25);
    chairMechanism(context, seat);
    seatSeams(context, seat, 0.19, [0.17, -0.15]);
    if (!mesh) backSeams(context, [0, seat + 0.28, -0.29], lean, [0.42, tall, 0.07], [-0.12, 0.12]);
    starBase(context, seat);
    context.addCircleCollider([0, 0], 0.3);
    context.addSeat([0, seat, 0.02]);
    context.addSurface({ x0: -0.2, z0: -0.14, x1: 0.2, z1: 0.2 }, seat, 'seat');
};

/** The finer parts of an executive chair, drawn only where detail allows. */
const drawExecutiveChairDetails = (context: ChunkContext, seat: number, lean: number): void => {
    const { mesh } = context;
    for (const column of [-0.15, 0, 0.15])
        for (const row of [-0.14, 0.04, 0.2]) {
            const out = 0.052;
            mesh.sphere(
                'chrome',
                [
                    column,
                    seat + 0.36 + row * Math.cos(lean) - out * Math.sin(lean),
                    -0.3 + row * Math.sin(lean) + out * Math.cos(lean),
                ],
                0.011,
                5,
            );
        }
    for (const x of [-0.06, 0.06])
        mesh.tube('chrome', [x, seat + 0.58, -0.3 + lean * 0.3], [x, seat + 0.62, -0.29 + lean * 0.25], 0.007, 4);
};

/** A manager's chair: a high back with a headrest, wide padded arms, chrome. */
const drawExecutiveChair = (context: ChunkContext): void => {
    const { mesh, random } = context;
    const cover = random.pick(['velvet', 'fabricDark', 'plasticRed', 'fabric'] as const);
    const seat = random.range(0.48, 0.56);
    const lean = random.range(-0.32, -0.08);
    mesh.roundedBox(cover, [-0.27, seat - 0.11, -0.26], [0.27, seat, 0.27], 0.045);
    mesh.orientedBox(cover, [0, seat + 0.36, -0.3], [0.5, 0.56, 0.1], [lean, 0, 0], 0.045);
    mesh.orientedBox(cover, [0, seat + 0.7, -0.29 + lean * 0.25], [0.3, 0.16, 0.09], [lean, 0, 0], 0.04);
    mesh.box('chrome', [-0.2, seat - 0.14, -0.2], [0.2, seat - 0.11, 0.2], ['top']);
    mesh.orientedBox('chrome', [0, seat + 0.02, -0.28], [0.07, 0.24, 0.03], [-0.25, 0, 0]);
    for (const side of [-1, 1]) {
        mesh.roundedBox(
            cover,
            [side * 0.31 - 0.04, seat + 0.14, -0.2],
            [side * 0.31 + 0.04, seat + 0.2, 0.16],
            0.02,
            1,
        );
        mesh.tube('chrome', [side * 0.27, seat - 0.05, -0.05], [side * 0.31, seat + 0.14, -0.05], 0.014, 6);
    }
    chairMechanism(context, seat, 'chrome');
    seatSeams(context, seat, 0.23, [0.2, -0.2]);
    backSeams(context, [0, seat + 0.36, -0.3], lean, [0.5, 0.56, 0.1], [-0.2, -0.1, 0, 0.1, 0.2]);
    context.withDetail('tufting', () => drawExecutiveChairDetails(context, seat, lean), true);
    for (const side of [-1, 1])
        mesh.box('chrome', [side * 0.31 - 0.042, seat + 0.2, -0.205], [side * 0.31 + 0.042, seat + 0.208, -0.19]);
    starBase(context, seat, 'chrome', 0.32);
    context.addCircleCollider([0, 0], 0.33);
    context.addSeat([0, seat, 0.02]);
    context.addSurface({ x0: -0.22, z0: -0.12, x1: 0.22, z1: 0.22 }, seat, 'seat');
};

/** The finer parts of a visitor chair, drawn only where detail allows. */
const drawVisitorChairDetails = (context: ChunkContext, front: number, back: number): void => {
    const { mesh } = context;
    for (const x of [-0.19, 0.19]) {
        mesh.sphere('rubber', [x, 0.008, front], 0.016, 5);
        mesh.sphere('rubber', [x, 0.008, back], 0.016, 5);
        mesh.sphere('chrome', [x, 0.436, back + 0.01], 0.011, 5);
        mesh.sphere('chrome', [x, 0.466, front - 0.04], 0.009, 5);
    }
    for (const slot of [-0.1, 0, 0.1])
        mesh.orientedBox('darkPaint', [slot, 0.74 + 0.0019, -0.22 + 0.0158], [0.012, 0.1, 0.003], [-0.12, 0, 0]);
    mesh.box('plasticWhite', [-0.05, 0.4, 0.17], [0.05, 0.43, 0.173], ['n']);
};

/** A visitor's chair: a moulded shell on four tubular legs, stackable, in a colour from the supplier's range. */
const drawVisitorChair = (context: ChunkContext): void => {
    const { mesh, random } = context;
    const shell = random.pick(['plasticRed', 'plasticBeige', 'plasticYellow', 'plasticWhite', 'fabricDark'] as const);
    mesh.roundedBox(shell, [-0.22, 0.43, -0.2], [0.22, 0.465, 0.2], 0.02, 1);
    mesh.orientedBox(shell, [0, 0.72, -0.22], [0.42, 0.3, 0.03], [-0.12, 0, 0], 0.012);
    const [front, back] = [0.17, -0.17];
    for (const x of [-0.19, 0.19]) {
        mesh.tube('chrome', [x, 0, front], [x, 0.43, front], 0.012, 6);
        mesh.tube('chrome', [x, 0, back], [x, 0.43, back - 0.02], 0.012, 6);
        mesh.tube('chrome', [x, 0.43, back - 0.02], [x - 0.0, 0.62, back - 0.06], 0.011, 6);
    }
    for (const z of [front, back]) mesh.tube('chrome', [-0.19, 0.14, z], [0.19, 0.14, z], 0.009, 6);
    context.withDetail('visitor-shell', () => drawVisitorChairDetails(context, front, back), true);
    context.addCircleCollider([0, 0], 0.27);
    context.addSeat([0, 0.465, 0.0]);
    context.addSurface({ x0: -0.18, z0: -0.14, x1: 0.18, z1: 0.18 }, 0.465, 'seat');
};

/** A wooden office chair on four square legs with a slatted back, the sort the building came with. */
const drawWoodenChair = (context: ChunkContext): void => {
    const { mesh, random } = context;
    mesh.roundedBox('teak', [-0.22, 0.43, -0.21], [0.22, 0.465, 0.21], 0.01, 1);
    for (const x of [-0.19, 0.19]) {
        mesh.box('teak', [x - 0.02, 0, 0.15], [x + 0.02, 0.43, 0.19], ['top']);
        mesh.box('teak', [x - 0.02, 0, -0.19], [x + 0.02, 0.9, -0.15], ['bottom']);
    }
    const slats = random.integer(2, 4);
    for (let slat = 0; slat < slats; slat++) {
        const y = 0.58 + (slat * 0.28) / slats;
        mesh.box('teak', [-0.17, y, -0.185], [0.17, y + 0.06, -0.165]);
    }
    mesh.box('teak', [-0.2, 0.86, -0.19], [0.2, 0.9, -0.14]);
    for (const z of [0.17, -0.17]) mesh.box('teak', [-0.19, 0.12, z - 0.012], [0.19, 0.145, z + 0.012]);
    for (const z of [0.17, -0.17]) mesh.box('teak', [-0.17, 0.37, z - 0.012], [0.17, 0.43, z + 0.012], ['top']);
    for (const x of [-0.19, 0.19]) {
        mesh.box('teak', [x - 0.012, 0.37, -0.17], [x + 0.012, 0.43, 0.17], ['top']);
    }
    context.addCircleCollider([0, 0], 0.27);
    context.addSeat([0, 0.465, 0.0]);
    context.addSurface({ x0: -0.18, z0: -0.14, x1: 0.18, z1: 0.18 }, 0.465, 'seat');
};

/** A drafting stool, high, round and backless, with a ring for the feet. */
const drawStool = (context: ChunkContext): void => {
    const { mesh, random } = context;
    const seat = random.range(0.6, 0.7);
    mesh.cylinder(
        random.pick(['fabricDark', 'plasticRed', 'plasticBeige'] as const),
        [0, 0],
        0.18,
        [seat - 0.05, seat],
        {
            segments: 10,
        },
    );
    mesh.cylinder('chrome', [0, 0], 0.02, [0.1, seat - 0.05], { segments: 6 });
    mesh.torus('chrome', [0, 0.3, 0], 0.2, 0.008, { axis: 'y' });
    for (let leg = 0; leg < 4; leg++) {
        const angle = (leg / 4) * Math.PI * 2 + 0.4;
        mesh.tube('metalDark', [0, seat - 0.06, 0], [Math.cos(angle) * 0.26, 0.02, Math.sin(angle) * 0.26], 0.012, 5);
        mesh.sphere('rubber', [Math.cos(angle) * 0.26, 0.015, Math.sin(angle) * 0.26], 0.02, 5);
    }
    mesh.cylinder('chrome', [0, 0], 0.03, [seat - 0.2, seat - 0.15], { segments: 8 });
    mesh.cylinder('chrome', [0, 0], 0.185, [seat - 0.056, seat - 0.05], { segments: 10 });
    context.withDetail(
        'stool',
        () => {
            mesh.box('darkPaint', [-0.15, seat, -0.002], [0.15, seat + 0.003, 0.002]);
            mesh.box('darkPaint', [-0.002, seat, -0.15], [0.002, seat + 0.003, 0.15]);
        },
        true,
    );
    context.addCircleCollider([0, 0], 0.26);
    context.addSeat([0, seat, 0]);
    context.addSurface({ x0: -0.13, z0: -0.13, x1: 0.13, z1: 0.13 }, seat, 'seat');
};

/** An office chair, facing +z, of one of six makes, chosen at random unless `kind` says. */
export const addOfficeChair = (context: ChunkContext, placement: PropPlacement, kind?: ChairKind): void =>
    context.withFrame(placement, () => {
        const make = kind ?? pickChair(context.random);
        if (make === 'executive') drawExecutiveChair(context);
        else if (make === 'visitor') drawVisitorChair(context);
        else if (make === 'wooden') drawWoodenChair(context);
        else if (make === 'stool') drawStool(context);
        else drawTaskChair(context, make === 'mesh');
    });

/** The knobs and badges of a screen, and the key gaps, feet and buttons of the keyboard and mouse before it. */
const monitorDetail = (
    context: ChunkContext,
    kind: 'crt' | 'flat' | 'gone',
    casing: MaterialKey,
    top: number,
): void => {
    const { mesh } = context;
    if (kind === 'crt') {
        for (const x of [0.1, 0.135])
            mesh.tube('metalDark', [x, top + 0.075, 0.1], [x, top + 0.075, 0.12], 0.01, 6, true);
        mesh.box('chrome', [-0.03, top + 0.082, 0.112], [0.03, top + 0.088, 0.114]);
    } else if (kind === 'flat') {
        for (const x of [0.12, 0.15, 0.18, 0.21])
            mesh.box('chrome', [x - 0.008, top + 0.152, -0.009], [x + 0.008, top + 0.158, -0.006]);
        mesh.box('chrome', [-0.03, top + 0.152, -0.009], [0.03, top + 0.157, -0.006]);
        mesh.box('metalDark', [-0.04, top + 0.15, -0.075], [0.04, top + 0.2, -0.05]);
    }
    for (const x of [-0.21, 0.21]) mesh.box('rubber', [x - 0.012, top, 0.21], [x + 0.012, top + 0.006, 0.23]);
    mesh.box(casing, [0.3, top + 0.03, 0.285], [0.36, top + 0.0305, 0.287]);
    context.withDetail(
        'key-gaps',
        () => {
            for (let row = 0; row < 3; row++)
                for (let gap = 0; gap < 5; gap++) {
                    const x = -0.16 + gap * 0.08;
                    if (x > 0.2 - row * 0.02) continue;

                    mesh.box(
                        'darkPaint',
                        [x, top + 0.0385, 0.225 + row * 0.033],
                        [x + 0.003, top + 0.0405, 0.251 + row * 0.033],
                    );
                }
        },
        true,
    );
};

/** A beige CRT and keyboard on a desk top, screen facing +z, or now and then a flat panel in its place. */
export const addCrtMonitor = (context: ChunkContext, placement: PropPlacement, isOn: boolean): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const top = 0.755;
        const casing = random.pick(['plasticBeige', 'plasticBeige', 'plasticWhite', 'metalPaint'] as const);
        // Now and then the machine has gone and only its keyboard is left; sometimes notes are stuck on its frame.
        const kind = random.weighted({ crt: 7, flat: 2.4, gone: 1 });
        if (kind === 'crt') {
            mesh.roundedBox(casing, [-0.12, top, -0.12], [0.12, top + 0.03, 0.08], 0.01, 1);
            mesh.cylinder(casing, [0, -0.02], 0.05, [top + 0.03, top + 0.06], { segments: 10 });
            mesh.roundedBox(casing, [-0.2, top + 0.06, -0.02], [0.2, top + 0.4, 0.1], 0.025);
            mesh.roundedBox(casing, [-0.16, top + 0.09, -0.28], [0.16, top + 0.35, -0.01], 0.05);
            for (let vent = 0; vent < 5; vent++) {
                const z = -0.24 + vent * 0.04;
                mesh.box('metalDark', [-0.1, top + 0.351, z], [0.1, top + 0.354, z + 0.015], ['bottom']);
            }
            mesh.box('screen', [-0.17, top + 0.09, 0.1], [0.17, top + 0.37, 0.104], ['n']);
            mesh.roundedBox(
                isOn ? 'screenGlow' : 'screen',
                [-0.15, top + 0.105, 0.09],
                [0.15, top + 0.355, 0.112],
                0.02,
                1,
            );
            mesh.box('rubber', [0.14, top + 0.07, 0.1], [0.17, top + 0.08, 0.104], ['n']);
        } else if (kind === 'flat') {
            // A slab of a screen on a round foot, its bezel black, its cable run down the back.
            mesh.cylinder('metalDark', [0, -0.02], 0.1, [top, top + 0.015], { segments: 8 });
            mesh.box('metalDark', [-0.025, top + 0.015, -0.05], [0.025, top + 0.16, -0.01]);
            mesh.roundedBox('metalDark', [-0.27, top + 0.15, -0.05], [0.27, top + 0.46, -0.01], 0.012, 1);
            mesh.box(isOn ? 'screenGlow' : 'screen', [-0.25, top + 0.17, -0.012], [0.25, top + 0.44, -0.006]);
            mesh.tube('rubber', [0, top + 0.01, -0.06], [0.1, top + 0.01, -0.3], 0.005, 4);
        }
        if (kind !== 'gone')
            for (let note = 0; note < random.integer(0, 3); note++)
                mesh.orientedBox(
                    random.pick(['plasticYellow', 'plasticWhite', 'plasticRed'] as const),
                    kind === 'crt'
                        ? [random.range(-0.17, 0.17), top + random.range(0.12, 0.34), 0.108]
                        : [random.range(-0.25, 0.25), top + random.range(0.2, 0.42), -0.004],
                    [0.05, 0.05, 0.003],
                    [0, 0, random.range(-0.3, 0.3)],
                );

        mesh.roundedBox(casing, [-0.23, top, 0.2], [0.23, top + 0.028, 0.37], 0.008, 1);
        const keys = random.pick(['plasticWhite', 'plasticWhite', 'metalDark', 'plasticBeige'] as const);
        for (let row = 0; row < 4; row++) {
            const z = 0.225 + row * 0.033;
            const [x0, x1] = row === 3 ? [-0.1, 0.1] : [-0.2, 0.2 - row * 0.02];
            mesh.box(keys, [x0, top + 0.028, z], [x1, top + 0.04, z + 0.026], ['bottom']);
        }
        for (const x of [0.06, 0.13])
            mesh.box(casing, [x, top + 0.028, 0.22], [x + 0.006, top + 0.042, 0.32], ['bottom']);
        if (random.chance(0.5)) mesh.box('fabricDark', [0.26, top, 0.2], [0.42, top + 0.004, 0.36]);
        mesh.roundedBox(casing, [0.3, top, 0.24], [0.36, top + 0.03, 0.33], 0.014, 1);
        mesh.tube('rubber', [0.33, top + 0.012, 0.24], [0.2, top + 0.012, 0.0], 0.004, 4);
        context.withDetail('monitor', () => monitorDetail(context, kind, casing, top));
    });

/** A pinned thing on a partition: a note, a calendar, a photograph, a printed rota. */
const pinned = (context: ChunkContext, x: number, y: number, z: number): void => {
    const { mesh, random } = context;
    switch (random.integer(0, 3)) {
        case 0:
            mesh.box('plasticWhite', [x - 0.1, y, z], [x + 0.1, y + 0.28, z + 0.003], ['bottom', 'n']);
            break;
        case 1:
            // A wall calendar, its top bar red.
            mesh.box('plasticWhite', [x - 0.15, y, z], [x + 0.15, y + 0.4, z + 0.003], ['bottom', 'n']);
            mesh.box('plasticRed', [x - 0.15, y + 0.3, z + 0.003], [x + 0.15, y + 0.4, z + 0.005], ['bottom', 'n']);
            break;
        case 2:
            for (let note = 0; note < random.integer(2, 4); note++)
                mesh.orientedBox(
                    random.pick(['plasticYellow', 'plasticRed', 'plasticWhite'] as const),
                    [x + random.range(-0.12, 0.12), y + random.range(0, 0.2), z + 0.002],
                    [0.07, 0.07, 0.003],
                    [0, 0, random.range(-0.4, 0.4)],
                );
            break;
        default:
            mesh.box('metalDark', [x - 0.07, y, z], [x + 0.07, y + 0.1, z + 0.004], ['bottom', 'n']);
            mesh.box('fabric', [x - 0.06, y + 0.01, z + 0.004], [x + 0.06, y + 0.09, z + 0.0055], ['bottom', 'n']);
    }
};

/** The finer parts of a workstation, drawn only where detail allows. */
const drawWorkstationDetails = (
    context: ChunkContext,
    half: number,
    height: number,
    sidePanel: boolean,
    sideEnd: number,
): void => {
    const { mesh } = context;
    mesh.box('metalPaint', [-half + 0.2, 0.78, -half + 0.07], [half - 0.2, 0.84, -half + 0.082]);
    for (const x of [-0.35, 0.35]) {
        mesh.box('plasticWhite', [x - 0.045, 0.79, -half + 0.082], [x + 0.045, 0.83, -half + 0.085]);
        for (const dx of [-0.015, 0.015])
            mesh.box('darkPaint', [x + dx - 0.004, 0.803, -half + 0.085], [x + dx + 0.004, 0.817, -half + 0.0855]);
    }
    for (const x of [-half + 0.06, 0, half - 0.03]) {
        mesh.box('rubber', [x - 0.02, 0, -half + 0.055], [x + 0.02, 0.012, -half + 0.075]);
        for (const y of [height - 0.3, 1.0]) mesh.tube('chrome', [x, y, -half + 0.07], [x, y, -half + 0.095], 0.004, 4);
    }
    if (sidePanel) {
        mesh.box('metalDark', [-half - 0.005, 0.08, sideEnd - 0.03], [-half + 0.065, height, sideEnd]);
        mesh.box('rubber', [-half + 0.01, 0, sideEnd - 0.04], [-half + 0.05, 0.012, -half + 0.1]);
    }
};

/** A cubicle: partitions behind and to the left, a desk, a chair and a computer. Opens towards +z. */
export const addWorkstation = (context: ChunkContext, placement: PropPlacement, cellSize = 2.4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = cellSize / 2;
        const height = random.pick([1.25, 1.45, 1.45, 1.6]);
        const panel = random.pick(['fabric', 'fabric', 'fabricDark', 'plasticBeige', 'metalPaint'] as const);
        // The left panel is sometimes missing, taken for use elsewhere.
        const sidePanel = random.chance(0.88);
        const sideEnd = half - 0.4;
        mesh.box(panel, [-half, 0.08, -half], [half, height, -half + 0.06], ['bottom']);
        if (sidePanel) mesh.box(panel, [-half, 0.08, -half + 0.06], [-half + 0.06, height, sideEnd], ['bottom', 'n']);
        mesh.box('metalDark', [-half, 0, -half + 0.005], [half, 0.08, -half + 0.055], ['bottom']);
        if (sidePanel)
            mesh.box('metalDark', [-half + 0.005, 0, -half + 0.06], [-half + 0.055, 0.08, sideEnd], ['bottom']);
        mesh.roundedBox('metalDark', [-half, height, -half - 0.005], [half, height + 0.03, -half + 0.065], 0.012, 1);
        if (sidePanel)
            mesh.roundedBox(
                'metalDark',
                [-half - 0.005, height, -half + 0.06],
                [-half + 0.065, height + 0.03, sideEnd],
                0.012,
                1,
            );
        for (const x of [-half + 0.06, 0, half - 0.03])
            mesh.box(
                'metalDark',
                [x - 0.015, 0.08, -half + 0.06],
                [x + 0.015, height, -half + 0.07],
                ['bottom', 'top', 'n'],
            );
        if (sidePanel)
            mesh.box(
                'metalDark',
                [-half + 0.06, 0.08, half - 0.42],
                [-half + 0.07, height, sideEnd],
                ['bottom', 'top'],
            );
        for (let item = 0; item < random.integer(0, 3); item++)
            pinned(context, random.range(-half + 0.5, half - 0.5), random.range(1.0, height - 0.45), -half + 0.061);
        // A bin of shelves over the desk, in the taller cells.
        if (height > 1.5 && random.chance(0.3)) {
            const [x0, x1] = [random.range(-half + 0.5, -0.2), random.range(0.3, half - 0.3)];
            mesh.box('metalPaint', [x0, 1.18, -half + 0.07], [x1, 1.5, -half + 0.4], ['n']);
            mesh.box('metalDark', [x0 + 0.02, 1.2, -half + 0.4], [x1 - 0.02, 1.48, -half + 0.405]);
        }
        context.withDetail('cubicle', () => drawWorkstationDetails(context, half, height, sidePanel, sideEnd));
        if (sidePanel) context.addBoxCollider({ x0: -half, z0: -half, x1: -half + 0.06, z1: sideEnd });
        context.addBoxCollider({ x0: -half, z0: -half, x1: half, z1: -half + 0.06 });
        const depth = random.range(0.7, 0.8);
        const deskZ = -half + 0.07 + depth / 2;
        addDesk(context, { position: [0.05, deskZ], turns: 0 }, cellSize - 0.5, depth, { screen: true });
        addCrtMonitor(
            context,
            {
                position: [random.range(0.05, 0.25), deskZ - random.range(0, 0.06)],
                turns: 0,
                pose: turned(random, 0.18),
            },
            random.chance(0.06),
        );
        if (sidePanel && random.chance(0.3))
            addWasteBin(context, { position: [-half + 0.3, deskZ + depth / 2 + 0.25], turns: 0 });
        // The chair is wherever its last sitter shoved it, turned a little or a lot.
        if (random.chance(0.85))
            addOfficeChair(context, {
                position: [random.range(-0.3, 0.5), deskZ + depth / 2 + random.range(0.1, 0.65)],
                turns: 2,
                pose: turned(random, random.chance(0.3) ? 1.4 : 0.35),
            });
    });

/** A steel filing cabinet of two to four drawers facing +z, now and then one pulled out and left. */
const drawFilingCabinet = (context: ChunkContext): void => {
    const { mesh, random } = context;
    const drawers = random.integer(2, 4);
    const height = 0.02 + drawers * 0.315;
    const body = random.weighted({ metalPaint: 8, metalDark: 2, plasticBeige: 1, metalRust: 0.5 });
    // A drawer is left out only where the floor it sweeps is free.
    const sweep = mesh.toChunkRect({ x0: -0.23, z0: 0.3, x1: 0.23, z1: 0.75 });
    const open = random.chance(0.3) && context.placement.claim(sweep) ? random.integer(0, drawers - 1) : -1;
    mesh.box(body, [-0.23, 0.04, -0.3], [0.23, height, 0.29], ['bottom']);
    mesh.box('metalDark', [-0.22, 0, -0.29], [0.22, 0.04, 0.28], ['bottom']);
    mesh.roundedBox(body, [-0.235, height - 0.01, -0.305], [0.235, height + 0.01, 0.3], 0.008, 1);
    const grips = random.pick(['bar', 'bar', 'tab', 'none'] as const);
    let reach = 0.33;
    for (let drawer = 0; drawer < drawers; drawer++) {
        const y = 0.06 + drawer * 0.315;
        const out = drawer === open ? random.range(0.2, 0.4) : 0;
        if (out > 0) {
            reach += out;
            mesh.box('metalDark', [-0.2, y + 0.02, 0.28], [0.2, y + 0.04, 0.28 + out]);
            for (const x of [-0.2, 0.19]) mesh.box('metalDark', [x, y + 0.04, 0.28], [x + 0.01, y + 0.22, 0.28 + out]);
            mesh.orientedBox(
                random.pick(['plasticBeige', 'plasticYellow'] as const),
                [0, y + 0.2, 0.3 + out / 2],
                [0.015, 0.2, out - 0.04],
                [0.25, 0, 0],
            );
            mesh.orientedBox('plasticWhite', [0.05, y + 0.2, 0.3 + out / 2], [0.015, 0.2, out - 0.06], [-0.2, 0, 0]);
        }
        mesh.roundedBox(body, [-0.22, y, 0.28 + out], [0.22, y + 0.3, 0.305 + out], 0.008, 1);
        if (drawer < drawers - 1) mesh.box('darkPaint', [-0.225, y + 0.3, 0.2895], [0.225, y + 0.315, 0.2905]);
        if (grips === 'bar') mesh.box('darkPaint', [-0.095, y + 0.185, 0.3045 + out], [0.095, y + 0.22, 0.3055 + out]);
        if (drawer === drawers - 1)
            context.withDetail(
                `lock${drawer}`,
                () => {
                    mesh.tube('chrome', [0.15, y + 0.26, 0.305 + out], [0.15, y + 0.26, 0.312 + out], 0.01, 7, true);
                    mesh.box('darkPaint', [0.1475, y + 0.254, 0.312 + out], [0.1525, y + 0.266, 0.3125 + out]);
                },
                true,
            );
        if (grips === 'bar') {
            mesh.box('chrome', [-0.08, y + 0.2, 0.305 + out], [0.08, y + 0.215, 0.33 + out]);
            for (const x of [-0.08, 0.065])
                mesh.box('chrome', [x, y + 0.19, 0.305 + out], [x + 0.015, y + 0.215, 0.33 + out]);
        } else if (grips === 'tab') mesh.box('metalDark', [-0.1, y + 0.22, 0.305 + out], [0.1, y + 0.27, 0.315 + out]);
        mesh.box(
            'chrome',
            [-0.05, y + 0.235, 0.305 + out],
            [0.05, y + 0.275, 0.31 + out],
            grips === 'tab' ? ['n'] : [],
        );
        if (random.chance(0.8)) {
            mesh.box('plasticWhite', [-0.042, y + 0.242, 0.306 + out], [0.042, y + 0.268, 0.311 + out], ['n']);
            context.withDetail(
                `label${drawer}`,
                () => {
                    for (const [line, length] of [
                        [0.258, 0.07],
                        [0.248, 0.045],
                    ] as const)
                        mesh.box(
                            'darkPaint',
                            [-0.034, y + line, 0.311 + out],
                            [-0.034 + length, y + line + 0.004, 0.3115 + out],
                        );
                },
                true,
            );
        }
    }
    context.withDetail('cabinet-feet', () => {
        for (const x of [-0.19, 0.19])
            for (const z of [-0.26, 0.25]) mesh.box('rubber', [x - 0.02, 0, z - 0.02], [x + 0.02, 0.012, z + 0.02]);
        for (const x of [-0.2315, 0.2315])
            mesh.box('darkPaint', [x - 0.0005, 0.06, -0.28], [x + 0.0005, height - 0.02, -0.275]);
    });
    context.addSurface({ x0: -0.2, z0: -0.27, x1: 0.2, z1: 0.25 }, height + 0.01, 'table');
    context.addBoxCollider({ x0: -0.23, z0: -0.3, x1: 0.23, z1: reach });
};

/** The finer parts of a cupboard, drawn only where detail allows. */
const drawCupboardDetails = (
    context: ChunkContext,
    height: number,
    side: number,
    out: number,
    x0: number,
    x1: number,
): void => {
    const { mesh } = context;
    const hinge = side < 0 ? x0 + 0.004 : x1 - 0.004;
    for (const y of [0.12, height * 0.5, height - 0.1])
        mesh.tube('chrome', [hinge, y - 0.03, 0.285 + out], [hinge, y + 0.03, 0.285 + out], 0.007, 5);
    for (let louvre = 0; louvre < 4; louvre++)
        mesh.box(
            'darkPaint',
            [x0 + 0.05, 0.1 + louvre * 0.025, 0.285 + out],
            [x1 - 0.05, 0.11 + louvre * 0.025, 0.2865 + out],
        );
    if (side > 0) {
        mesh.tube('brass', [0.1, height * 0.5, 0.285 + out], [0.1, height * 0.5, 0.292 + out], 0.01, 7, true);
        mesh.box(
            'darkPaint',
            [0.0975, height * 0.5 - 0.006, 0.292 + out],
            [0.1025, height * 0.5 + 0.006, 0.2925 + out],
        );
    }
};

/** A tall steel cupboard with two doors, one of them hanging a little proud, stores and cleaning things inside. */
const drawCupboard = (context: ChunkContext): void => {
    const { mesh, random } = context;
    const height = random.pick([0.95, 1.2, 1.75]);
    const body = random.weighted({ metalPaint: 6, metalDark: 2, metalRust: 0.7, plasticBeige: 1 });
    mesh.box(body, [-0.23, 0.04, -0.3], [0.23, height, 0.26], ['bottom']);
    mesh.box('metalDark', [-0.22, 0, -0.29], [0.22, 0.04, 0.25], ['bottom']);
    mesh.roundedBox(body, [-0.235, height - 0.01, -0.305], [0.235, height + 0.01, 0.27], 0.008, 1);
    const proud = random.chance(0.4) ? random.range(0.02, 0.07) : 0;
    const proudSide = random.chance(0.5) ? 1 : -1;
    for (const side of [-1, 1]) {
        const out = side === proudSide ? proud : 0;
        const [x0, x1] = side < 0 ? [-0.225, -0.005] : [0.005, 0.225];
        mesh.roundedBox(body, [x0, 0.06, 0.26 + out], [x1, height - 0.04, 0.285 + out], 0.006, 1);
        mesh.box(
            'chrome',
            [side * 0.03 - 0.008, height * 0.5 - 0.1, 0.285 + out],
            [side * 0.03 + 0.008, height * 0.5 + 0.1, 0.3 + out],
        );
        context.withDetail(`door${side}`, () => drawCupboardDetails(context, height, side, out, x0, x1), true);
    }
    if (height < 1.4) context.addSurface({ x0: -0.2, z0: -0.27, x1: 0.2, z1: 0.23 }, height + 0.01, 'table');
    context.addBoxCollider({ x0: -0.23, z0: -0.3, x1: 0.23, z1: 0.3 });
};

/** A steel filing cabinet of two to four drawers, or a cupboard, facing +z. */
export const addFilingCabinet = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        if (context.random.chance(0.2)) drawCupboard(context);
        else drawFilingCabinet(context);
    });

/** The finer parts of a water cooler, drawn only where detail allows. */
const drawWaterCoolerDetails = (context: ChunkContext): void => {
    const { mesh } = context;
    for (const x of [-0.12, 0.12])
        for (const z of [-0.12, 0.12]) mesh.cylinder('rubber', [x, z], 0.022, [0, 0.014], { segments: 6 });
    mesh.box('toyBlue', [0.035, 0.845, 0.15], [0.065, 0.86, 0.162]);
    mesh.box('plasticRed', [-0.065, 0.845, 0.15], [-0.035, 0.86, 0.162]);
    for (let slat = 0; slat < 4; slat++)
        mesh.box('darkPaint', [-0.085 + slat * 0.045, 0.665, 0.1405], [-0.065 + slat * 0.045, 0.675, 0.2195]);
    for (const x of [-0.1615, 0.1615])
        for (let slot = 0; slot < 4; slot++)
            mesh.box('darkPaint', [x - 0.0005, 0.2 + slot * 0.04, -0.08], [x + 0.0005, 0.215 + slot * 0.04, 0.08]);
    mesh.tube('rubber', [0.1, 0.1, -0.16], [0.18, 0.05, -0.3], 0.006, 4);
    mesh.box('plasticWhite', [-0.1, 0.02, 0.16], [0.1, 0.06, 0.164], ['n']);
};

/** What a water cooler carries on its front: a stack of paper cups, the drip tray, two taps and a label. */
const drawCoolerFittings = (context: ChunkContext): void => {
    const { mesh, random } = context;
    // A stack of paper cups beside it, or a spill of them on the floor.
    if (random.chance(0.5)) {
        const cups = random.integer(2, 5);
        mesh.cylinder('plasticWhite', [0.24, 0.1], 0.035, [0.8, 0.8 + cups * 0.025], { segments: 6 });
        mesh.box('metalDark', [0.2, 0.78, 0.04], [0.28, 0.8, 0.16]);
    }
    if (random.chance(0.12))
        for (let cup = 0; cup < random.integer(2, 4); cup++)
            mesh.cylinder('plasticWhite', [random.range(-0.3, 0.3), random.range(0.25, 0.5)], 0.03, [0, 0.07], {
                segments: 6,
            });
    mesh.box('metalDark', [-0.1, 0.68, 0.155], [0.1, 0.9, 0.162], ['n']);
    for (const [x, tap] of [
        [-0.05, 'plasticRed'],
        [0.05, 'plasticWhite'],
    ] as const)
        mesh.roundedBox(tap, [x - 0.02, 0.78, 0.15], [x + 0.02, 0.83, 0.2], 0.008, 1);
    mesh.roundedBox('metalDark', [-0.09, 0.66, 0.14], [0.09, 0.68, 0.22], 0.006, 1);
    // A label, or a sign saying it is out of order.
    if (random.chance(0.3))
        mesh.box(
            random.pick(['plasticYellow', 'plasticWhite', 'plasticRed'] as const),
            [-0.06, 0.4, 0.16],
            [0.06, 0.5, 0.163],
            ['n'],
        );
};

/** A bottled water cooler with taps and a drip tray at +z, a mains-fed one with a bowl, or a tall one on a stand. */
export const addWaterCooler = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const body = random.weighted({ plasticBeige: 4, plasticWhite: 3, metalPaint: 1.2, chrome: 0.6 });
        const mains = random.chance(0.25);
        const height = mains ? random.range(0.95, 1.1) : 1.0;
        mesh.roundedBox(body, [-0.16, 0, -0.16], [0.16, height, 0.16], 0.03);
        drawCoolerFittings(context);
        context.withDetail('cooler', () => drawWaterCoolerDetails(context));
        if (mains) {
            mesh.roundedBox(
                'chrome',
                [-0.1, Math.min(0.96, height - 0.03), -0.1],
                [0.1, height + 0.004, 0.1],
                0.015,
                1,
            );
            mesh.cylinder('chrome', [0, 0.04], 0.015, [height, height + 0.1], { segments: 6 });
            context.addBoxCollider({ x0: -0.18, z0: -0.18, x1: 0.18, z1: 0.18 });
            return;
        }
        mesh.cylinder('plasticWhite', [0, 0], 0.1, [1.0, 1.02], { segments: 16 });
        // Most still have their bottle; some stand empty, some have only a spare one at their foot.
        const state = random.weighted({ full: 5, none: 2, spare: 1, low: 1 });
        if (state === 'spare') {
            mesh.cylinder('bottle', [0, 0.3], 0.11, [0, 0.38], { segments: 10 });
            context.addCircleCollider([0, 0.3], 0.11);
        }
        if (state === 'full' || state === 'low')
            context.withDetail('bottle-label', () => {
                mesh.cylinder('plasticWhite', [0, 0], 0.1415, [1.25, 1.29], { segments: 14, capped: false });
                mesh.cylinder('toyBlue', [0, 0], 0.1417, [1.265, 1.275], { segments: 14, capped: false });
            });
        if (state === 'full' || state === 'low')
            mesh.lathe(
                'bottle',
                [0, 1.0, 0],
                [
                    [0.03, 0],
                    [0.035, 0.06],
                    [0.1, 0.1],
                    [0.135, 0.14],
                    [0.14, 0.2],
                    [0.132, 0.22],
                    [0.14, 0.24],
                    [0.14, 0.3],
                    [0.132, 0.32],
                    [0.14, 0.34],
                    [0.14, 0.38],
                    [0.1, 0.4],
                    [0, 0.405],
                ],
                20,
            );
        context.addBoxCollider({ x0: -0.18, z0: -0.18, x1: 0.18, z1: 0.18 });
    });

/** How a boardroom table is built: on two pedestals, on trestles, in boat shape, or as pushed-together tables. */
type TableStyle = 'pedestal' | 'trestle' | 'boat' | 'pushed';

/** The things set down along the middle of a table: a jug and tumblers, a folder, a speaker phone. */
const tableCentre = (context: ChunkContext, half: number, top: number): void => {
    const { mesh, random } = context;
    const slots = Math.floor((half * 2 - 0.8) / 1.3);
    for (let slot = 0; slot < slots; slot++) {
        if (!random.chance(0.45)) continue;
        const x = -half + 0.5 + ((slot + 0.5) * (half * 2 - 1)) / slots + random.range(-0.15, 0.15);
        const kind = random.weighted({ jug: 3, phone: 2, folder: 2, flowers: 1, tray: 1 });
        if (kind === 'jug') {
            mesh.cylinder('glass', [x, 0], 0.06, [top, top + 0.2], { segments: 8 });
            for (const dx of [-0.16, 0.14])
                mesh.cylinder('glass', [x + dx, random.range(-0.06, 0.06)], 0.03, [top, top + 0.09], { segments: 6 });
        } else if (kind === 'phone') {
            mesh.cylinder('metalDark', [x, 0], 0.1, [top, top + 0.025], { segments: 8 });
            mesh.cylinder('plasticWhite', [x, 0], 0.03, [top + 0.025, top + 0.03], { segments: 6 });
        } else if (kind === 'folder') {
            addSmallThing(
                context,
                { position: [x, random.range(-0.05, 0.05)], turns: 0, elevation: top, pose: turned(random, 1.5) },
                random.pick(['folder', 'papers', 'notebook', 'clipboard'] as const),
                random,
            );
        } else if (kind === 'flowers') {
            mesh.cylinder('terracotta', [x, 0], 0.07, [top, top + 0.1], { segments: 7 });
            mesh.sphere('leaf', [x, top + 0.19, 0], 0.1, 6);
        } else {
            mesh.box('metalPaint', [x - 0.18, top, -0.1], [x + 0.18, top + 0.02, 0.1]);
            for (const dx of [-0.08, 0.08])
                mesh.cylinder('plasticWhite', [x + dx, 0], 0.035, [top + 0.02, top + 0.1], { segments: 6 });
        }
    }
};

/** The finer parts of a conference table, drawn only where detail allows. */
const drawConferenceTableDetails = (
    context: ChunkContext,
    half: number,
    style: TableStyle,
    top: number,
    wide: number,
): void => {
    const { mesh } = context;
    const thick = style === 'trestle' ? 0.04 : 0.045;
    for (const sign of [-1, 1]) {
        mesh.box(
            'rubber',
            [sign * half - 0.002, top - thick + 0.006, -wide + 0.02],
            [sign * half + 0.002, top - 0.006, wide - 0.02],
        );
    }
    for (const x of [-half * 0.45, 0, half * 0.45]) {
        mesh.box('metalDark', [x - 0.07, top, -0.04], [x + 0.07, top + 0.005, 0.04]);
        mesh.box('chrome', [x - 0.07, top, -0.042], [x + 0.07, top + 0.007, -0.04]);
        for (const dx of [-0.03, 0, 0.03])
            mesh.box('darkPaint', [x + dx - 0.007, top + 0.005, -0.01], [x + dx + 0.007, top + 0.0056, 0.01]);
    }
    if (style === 'pedestal') {
        for (const x of [-half + 0.6, half - 0.6]) {
            mesh.box('chrome', [x - 0.21, top - 0.05, -0.26], [x + 0.21, top - 0.045, 0.26]);
        }
    } else if (style === 'boat') {
        for (const x of [-half + 0.7, half - 0.7]) {
            mesh.cylinder('chrome', [x, 0], 0.16, [top - 0.07, top - 0.045], { segments: 10 });
            mesh.cylinder('chrome', [x, 0], 0.15, [0.04, 0.07], { segments: 10 });
        }
    } else if (style === 'trestle') {
        for (const x of [-half + 0.5, half - 0.5])
            for (const z of [-wide + 0.1, wide - 0.1]) {
                mesh.box('metalDark', [x - 0.045, 0, z - 0.045], [x + 0.045, 0.02, z + 0.045]);
                mesh.box('brass', [x - 0.012, top - 0.08, z - 0.012], [x + 0.012, top - 0.04, z + 0.012]);
            }
    }
};

/** A boardroom table's top and what holds it up, as its make has it: drum ends, trestles, separate boards or pedestals. */
const drawConferenceTableBody = (
    context: ChunkContext,
    style: TableStyle,
    material: MaterialKey,
    length: number,
    top: number,
    wide: number,
): void => {
    const { mesh, random } = context;
    const half = length / 2;
    if (style === 'boat') {
        // Rounded at both ends, the top a box with a drum at each end.
        mesh.box(material, [-half + wide, top - 0.045, -wide], [half - wide, top, wide]);
        for (const sign of [-1, 1])
            mesh.cylinder(material, [sign * (half - wide), 0], wide, [top - 0.045, top], { segments: 14 });
        for (const x of [-half + 0.7, half - 0.7])
            mesh.cylinder('metalDark', [x, 0], 0.14, [0.05, top - 0.045], { segments: 8 });
        for (const x of [-half + 0.7, half - 0.7]) mesh.cylinder('metalDark', [x, 0], 0.3, [0, 0.05], { segments: 10 });
    } else if (style === 'trestle') {
        mesh.roundedBox(material, [-half, top - 0.04, -wide], [half, top, wide], 0.012, 1);
        for (const x of [-half + 0.5, half - 0.5]) {
            for (const z of [-wide + 0.1, wide - 0.1])
                mesh.orientedBox('teak', [x, 0.36, z], [0.07, 0.74, 0.07], [0, 0, 0]);
            mesh.box('teak', [x - 0.04, 0.58, -wide + 0.1], [x + 0.04, 0.64, wide - 0.1]);
        }
        mesh.box('teak', [-half + 0.5, 0.2, -0.03], [half - 0.5, 0.26, 0.03]);
    } else if (style === 'pushed') {
        // Several tables end to end, each its own board and the seams not quite shut.
        const parts = Math.max(2, Math.round(length / 1.7));
        const each = length / parts;
        for (let part = 0; part < parts; part++) {
            const x0 = -half + part * each + 0.01;
            const shift = random.range(-0.02, 0.02);
            mesh.roundedBox(material, [x0, top - 0.04, -wide + shift], [x0 + each - 0.02, top, wide + shift], 0.01, 1);
            const x = x0 + each / 2;
            for (const z of [-wide + 0.1, wide - 0.1]) {
                mesh.box('metalDark', [x - each / 2 + 0.12, 0, z - 0.02], [x - each / 2 + 0.16, top - 0.04, z + 0.02]);
                mesh.box('metalDark', [x + each / 2 - 0.16, 0, z - 0.02], [x + each / 2 - 0.12, top - 0.04, z + 0.02]);
            }
        }
    } else {
        mesh.roundedBox(material, [-half, top - 0.045, -wide], [half, top, wide], 0.02);
        for (const x of [-half + 0.6, half - 0.6]) {
            mesh.box('metalDark', [x - 0.2, 0.06, -0.25], [x + 0.2, top - 0.045, 0.25], ['bottom', 'top']);
            mesh.roundedBox('metalDark', [x - 0.28, 0, -0.45], [x + 0.28, 0.06, 0.45], 0.02, 1);
        }
        mesh.box('metalDark', [-half + 0.6, 0.4, -0.04], [half - 0.6, 0.46, 0.04]);
    }
};

/** The chairs down both sides of a boardroom table, pushed back, turned or taken away. */
const drawConferenceChairs = (
    context: ChunkContext,
    length: number,
    wide: number,
    seated: readonly (1 | -1)[],
): void => {
    const { random } = context;
    const half = length / 2;
    const make = random.chance(0.75) ? pickChair(random) : undefined;
    const seats = Math.floor(length / 0.9);
    for (let seat = 0; seat < seats; seat++) {
        const x = -half + 0.45 + seat * ((length - 0.9) / Math.max(1, seats - 1));
        for (const side of seated) {
            if (!random.chance(0.85)) continue;

            const away = random.chance(0.12);
            addOfficeChair(
                context,
                {
                    position: [x + random.range(-0.06, 0.06), side * (wide + random.range(0.3, 0.5))],
                    turns: side < 0 ? 0 : 2,
                    pose: { yaw: away ? random.range(1.2, 2.2) : random.range(-0.45, 0.45) },
                },
                make === 'stool' ? 'task' : (make ?? pickChair(random)),
            );
        }
    }
};

/**
 * A long boardroom table, in pedestal, trestle, boat or pushed-together makes, its length along x, with chairs down the
 * sides `seated`: at -z, facing +z, and at +z.
 */
export const addConferenceTable = (
    context: ChunkContext,
    placement: PropPlacement,
    length: number,
    seated: readonly (1 | -1)[] = [-1, 1],
): void =>
    context.withFrame(placement, () => {
        const { random } = context;
        const half = length / 2;
        const style = random.weighted<TableStyle>({ pedestal: 4, trestle: 2, boat: 1.6, pushed: 1.6 });
        const top = style === 'trestle' ? 0.74 : 0.76;
        const wide = random.range(0.58, 0.7);
        const material = random.weighted({ laminate: 4, teak: 3, woodPanel: 1.4, plasticWhite: 1, metalPaint: 0.5 });
        drawConferenceTableBody(context, style, material, length, top, wide);
        context.withDetail('table-fittings', () => drawConferenceTableDetails(context, half, style, top, wide));
        context.addBoxCollider({ x0: -half, z0: -wide, x1: half, z1: wide });
        // The middle of the table holds what a meeting needs; the strips either side stay free for what is left.
        tableCentre(context, half, top);
        for (const sign of [-1, 1])
            context.addSurface(
                sign < 0
                    ? { x0: -half + 0.15, z0: -wide + 0.05, x1: half - 0.15, z1: -0.2 }
                    : { x0: -half + 0.15, z0: 0.2, x1: half - 0.15, z1: wide - 0.05 },
                top,
                'table',
            );
        // Papers and a cup or two where people sat; the chairs are pushed back, turned, or have been taken away.
        drawConferenceChairs(context, length, wide, seated);
        // A chair at the head of it, now and then, where people sat round it.
        if (seated.length > 1 && random.chance(0.35))
            addOfficeChair(
                context,
                { position: [half + 0.5, 0], turns: 3, pose: turned(random, 0.5) },
                random.pick(['executive', 'task'] as const),
            );
    });

/** A small stack of lidded archive boxes with hand holes, each set down a little off the one below. */
export const addBoxStack = (context: ChunkContext, placement: PropPlacement, loose = true): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const levels = random.integer(1, 4);
        // Plain card, or a stack where one box is a different one: a plastic crate, a taped-up carton.
        const crate = random.chance(0.18) ? random.integer(0, levels - 1) : -1;
        const crateMaterial = random.pick(['plasticYellow', 'plasticRed', 'metalPaint', 'plasticBeige'] as const);
        for (let level = 0; level < levels; level++) {
            const top = level === levels - 1;
            const pose: PropPose = {
                yaw: random.range(-0.1, 0.1) * (top && random.chance(0.4) ? 3 : 1),
                ...(top && random.chance(0.2) ? { roll: random.range(-0.08, 0.08) } : {}),
            };
            const lid = random.chance(0.12) ? random.range(0.05, 0.12) : 0;
            context.withFrame({ position: [random.range(-0.05, 0.05), 0], turns: 0, pose }, () => {
                const y = level * 0.31;
                if (level === crate) {
                    mesh.box(crateMaterial, [-0.24, y, -0.19], [0.24, y + 0.26, 0.19], level ? [] : ['bottom']);
                    mesh.box('metalDark', [-0.2, y + 0.26, -0.15], [0.2, y + 0.262, 0.15]);
                    mesh.box('plasticWhite', [-0.1, y + 0.08, 0.19], [0.1, y + 0.2, 0.192], ['n']);
                    if (top) context.addSurface({ x0: -0.2, z0: -0.15, x1: 0.2, z1: 0.15 }, y + 0.262, 'table');
                    return;
                }
                const lidTop = y + 0.31 + lid;
                context.withDetail(
                    `archive${level}`,
                    () => {
                        mesh.box('darkPaint', [0.1, y + 0.18, 0.1905], [0.2, y + 0.2, 0.1915]);
                        mesh.box('darkPaint', [0.1, y + 0.145, 0.1905], [0.17, y + 0.16, 0.1915]);
                        mesh.box('plasticRed', [-0.2, y + 0.04, 0.19], [-0.12, y + 0.075, 0.1912]);
                        for (const x of [-0.24, 0.24])
                            mesh.box('darkPaint', [x - 0.0015, y + 0.13, -0.06], [x + 0.0015, y + 0.2, 0.06]);
                        mesh.box('darkPaint', [-0.25, y + 0.22 + lid, 0.1995], [0.25, y + 0.225 + lid, 0.2005]);
                    },
                    true,
                );
                mesh.box('cardboard', [-0.24, y, -0.19], [0.24, y + 0.26, 0.19], level ? [] : ['bottom']);
                mesh.roundedBox('cardboard', [-0.25, y + 0.22 + lid, -0.2], [0.25, lidTop, 0.2], 0.008, 1);
                for (const x of [-0.25, 0.25])
                    mesh.box('rubber', [x - 0.002, y + 0.15, -0.05], [x + 0.002, y + 0.19, 0.05], ['top', 'bottom']);
                if (random.chance(0.8))
                    mesh.box('plasticWhite', [-0.12, y + 0.1, 0.19], [0.06, y + 0.18, 0.192], ['n']);
                // A strip of tape across the lid, or a lid left leaning off with sheets showing.
                if (random.chance(0.25)) mesh.box('plasticYellow', [-0.02, lidTop, -0.2], [0.02, lidTop + 0.002, 0.2]);
                if (top && lid > 0) sheet(context, [random.range(-0.1, 0.1), 0], y + 0.26, random.range(-0.4, 0.4));
                if (top) context.addSurface({ x0: -0.22, z0: -0.17, x1: 0.22, z1: 0.17 }, lidTop, 'table');
            });
        }
        // One that has slid off and lies on the floor beside the rest.
        if (loose && levels > 1 && random.chance(0.2)) {
            const side = random.chance(0.5) ? 1 : -1;
            const yaw = random.range(0.3, 1.2) * side;
            mesh.orientedBox('cardboard', [side * 0.46, 0.13, 0.12], [0.48, 0.26, 0.38], [0, yaw, 0], 0.008);
            context.addBoxCollider({ x0: side * 0.46 - 0.25, z0: -0.05, x1: side * 0.46 + 0.25, z1: 0.3 });
        }
        context.addBoxCollider({ x0: -0.3, z0: -0.22, x1: 0.3, z1: 0.22 });
    });

/** The finer parts of a waste bin, drawn only where detail allows. */
const drawWasteBinDetails = (context: ChunkContext, kind: 'drum' | 'square' | 'wire', height: number): void => {
    const { mesh } = context;
    if (kind === 'wire') {
        mesh.torus('metalDark', [0, height, 0], 0.15, 0.004, { axis: 'y' });
        for (const angle of [0.4, 2.0, 3.6, 5.2])
            mesh.tube('metalDark', [0, 0.02, 0], [Math.cos(angle) * 0.13, 0.02, Math.sin(angle) * 0.13], 0.003, 3);
    } else if (kind === 'square') {
        for (const x of [-0.12, 0.12]) mesh.box('rubber', [x - 0.015, 0, -0.1], [x + 0.015, 0.012, 0.1]);
        mesh.box('darkPaint', [-0.09, height - 0.09, 0.12], [0.09, height - 0.06, 0.1215]);
        mesh.box('metalDark', [-0.14, height - 0.02, -0.12], [0.14, height, -0.1]);
    } else {
        mesh.cylinder('metalDark', [0, 0], 0.152, [0.01, 0.03], { segments: 10 });
        for (const rib of [0.35, 0.6])
            mesh.cylinder('darkPaint', [0, 0], 0.1515, [height * rib - 0.004, height * rib + 0.004], {
                segments: 10,
            });
        mesh.cylinder('plasticWhite', [0, 0], 0.139, [height - 0.02, height], { segments: 10, capped: false });
    }
};

/** A waste bin: a wire basket, a plastic drum, a square steel one or a pedal bin, full of crumpled sheets or tipped and spilling them. */
export const addWasteBin = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const kind = random.weighted({ wire: 3, drum: 2, square: 1.2, pedal: 1 });
        const height = random.range(0.28, 0.36);
        if (kind === 'wire') {
            for (let rod = 0; rod < 8; rod++) {
                const angle = (rod / 8) * Math.PI * 2;
                mesh.tube(
                    'metalDark',
                    [Math.cos(angle) * 0.13, 0.02, Math.sin(angle) * 0.13],
                    [Math.cos(angle) * 0.15, height, Math.sin(angle) * 0.15],
                    0.004,
                    4,
                );
            }
            mesh.cylinder('metalDark', [0, 0], 0.13, [0.01, 0.02], { segments: 8 });
            mesh.torus('metalDark', [0, 0.15, 0], 0.14, 0.004, { axis: 'y' });
        } else if (kind === 'square') {
            mesh.box(random.pick(['metalPaint', 'metalDark'] as const), [-0.14, 0.01, -0.12], [0.14, height, 0.12]);
            mesh.box('metalDark', [-0.13, height - 0.002, -0.11], [0.13, height, 0.11]);
        } else if (kind === 'pedal') {
            mesh.cylinder(random.pick(['chrome', 'metalPaint'] as const), [0, 0], 0.14, [0.01, height + 0.12], {
                segments: 10,
            });
            mesh.cylinder('plasticBeige', [0, 0], 0.145, [height + 0.12, height + 0.15], {
                segments: 10,
                topRadius: 0.12,
            });
            mesh.box('metalDark', [-0.04, 0, 0.14], [0.04, 0.03, 0.2]);
            context.withDetail('pedal-bin', () => {
                mesh.tube('metalDark', [0, 0.03, 0.15], [0, 0.4 * height + 0.03, 0.14], 0.004, 4);
                mesh.box('chrome', [-0.05, height + 0.1, 0.1], [0.05, height + 0.12, 0.155]);
                mesh.sphere('metalDark', [0, height + 0.16, 0], 0.016, 5);
                mesh.cylinder('metalDark', [0, 0], 0.15, [0, 0.012], { segments: 10 });
            });
            context.addCircleCollider([0, 0], 0.16);
            return;
        } else {
            mesh.cylinder(
                random.pick(['metalDark', 'plasticBeige', 'metalPaint'] as const),
                [0, 0],
                0.15,
                [0.01, height],
                {
                    segments: 10,
                },
            );
            mesh.torus('metalDark', [0, height, 0], 0.15, 0.008, { axis: 'y' });
        }
        context.withDetail('bin', () => drawWasteBinDetails(context, kind, height));
        for (let wad = 0; wad < random.integer(0, 3); wad++)
            mesh.sphere('plasticWhite', [random.range(-0.08, 0.08), height + 0.01, random.range(-0.08, 0.08)], 0.06, 5);
        for (let wad = 0; wad < random.integer(0, 4); wad++)
            mesh.sphere('plasticWhite', [random.range(-0.35, 0.35), 0.04, random.range(0.15, 0.4)], 0.05, 5);
        context.addCircleCollider([0, 0], 0.16);
    });

/** The finer parts of a paper spill, drawn only where detail allows. */
const drawPaperSpillDetails = (context: ChunkContext): void => {
    const { mesh } = context;
    const { random: own } = context;
    for (let index = 0; index < own.integer(3, 6); index++) {
        const [x, z] = [own.range(-0.45, 0.45), own.range(-0.45, 0.45)];
        const yaw = own.range(-Math.PI, Math.PI);
        const y = 0.004 + index * 0.0012;
        mesh.orientedBox('plasticWhite', [x, y, z], [0.21, 0.002, 0.297], [0, yaw, 0]);
        for (const along of [-0.1, -0.05, 0, 0.05, 0.1])
            mesh.orientedBox(
                'darkPaint',
                [x + Math.sin(yaw) * along, y + 0.0014, z + Math.cos(yaw) * along],
                [0.15, 0.0008, 0.006],
                [0, yaw, 0],
            );
    }
    mesh.cylinder('plasticWhite', [own.range(-0.3, 0.3), own.range(-0.3, 0.3)], 0.035, [0.001, 0.07], {
        segments: 7,
        capped: false,
    });
};

/** Sheets of paper strewn across the floor where a cabinet was emptied or a window was open, with no furniture at all. */
export const addPaperSpill = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { random, mesh } = context;
        const stock = random.pick(['plasticWhite', 'plasticWhite', 'plasticBeige', 'plasticYellow'] as const);
        for (let index = 0; index < random.integer(4, 10); index++)
            sheet(
                context,
                [random.range(-0.45, 0.45), random.range(-0.45, 0.45)],
                index * 0.0015,
                random.range(-Math.PI, Math.PI),
                random.chance(0.15) ? 'cardboard' : stock,
            );
        context.withDetail('spill', () => drawPaperSpillDetails(context), true);
        // An empty folder or two lying among them.
        for (let folder = 0; folder < random.integer(0, 2); folder++)
            mesh.orientedBox(
                random.pick(['plasticYellow', 'cardboard', 'plasticRed'] as const),
                [random.range(-0.4, 0.4), 0.014, random.range(-0.4, 0.4)],
                [0.24, 0.004, 0.32],
                [0, random.range(-Math.PI, Math.PI), 0],
            );
    });

/** The finer parts of a reception counter, drawn only where detail allows. */
const drawReceptionCounterDetails = (
    context: ChunkContext,
    length: number,
    half: number,
    ledge: number,
    bell: number,
): void => {
    const { mesh } = context;
    const panels = Math.max(2, Math.round(length / 0.65));
    for (let panel = 1; panel < panels; panel++) {
        const x = -half + (panel * length) / panels;
        mesh.box('darkPaint', [x - 0.004, 0.09, 0.5], [x + 0.004, ledge - 0.05, 0.502]);
    }
    mesh.tube('brass', [-half + 0.1, 0.12, 0.54], [half - 0.1, 0.12, 0.54], 0.02, 6);
    for (const x of [-half + 0.1, 0, half - 0.1]) mesh.tube('brass', [x, 0.12, 0.47], [x, 0.12, 0.54], 0.012, 5);
    mesh.box('brass', [-half - 0.031, ledge - 0.036, 0.1], [half + 0.031, ledge - 0.008, 0.101]);
    mesh.box('metalDark', [-half + 0.15, 0.62, -0.5], [half - 0.15, 0.65, 0.1], ['top']);
    if (bell)
        mesh.tube(
            'chrome',
            [bell * (half - 0.3), ledge + 0.025, 0.3],
            [bell * (half - 0.3), ledge + 0.04, 0.3],
            0.006,
            4,
        );
};

/**
 * A reception counter: a high transaction ledge on the visitors' side, +z, a lower desk behind it where
 * someone worked, a bell or a sign-in book on the ledge, a glass screen on some.
 */
export const addReceptionCounter = (context: ChunkContext, placement: PropPlacement, length = 2.6): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const front = random.weighted({ woodPanel: 3, laminate: 3, teak: 2, metalPaint: 1, plasticWhite: 1 });
        const ledge = random.range(1.02, 1.1);
        // The front panel, its plinth set back, the ledge on top overhanging it.
        mesh.box(front, [-half, 0.08, 0.12], [half, ledge - 0.04, 0.5], ['bottom']);
        mesh.box('metalDark', [-half + 0.03, 0, 0.15], [half - 0.03, 0.08, 0.47], ['bottom']);
        mesh.roundedBox(
            random.pick(['laminate', 'teak', 'plasticWhite'] as const),
            [-half - 0.03, ledge - 0.04, 0.08],
            [half + 0.03, ledge, 0.56],
            0.01,
            1,
        );
        // The staff's desk behind, lower, with a modesty panel to the front.
        mesh.roundedBox('laminate', [-half + 0.1, 0.72, -0.55], [half - 0.1, 0.755, 0.12], 0.01, 1);
        for (const x of [-half + 0.14, half - 0.14])
            mesh.box('metalDark', [x - 0.015, 0, -0.5], [x + 0.015, 0.72, 0.08]);
        mesh.box(front, [-half + 0.1, 0.25, 0.1], [half - 0.1, 0.72, 0.12]);
        // An end return, some of them: the counter turns a corner and the desk runs on.
        const wing = random.chance(0.3) ? random.pick([-1, 1] as const) : 0;
        if (wing)
            mesh.box(front, [wing * (half - 0.2), 0.08, -0.5], [wing * (half + 0.2), ledge - 0.04, 0.12], ['bottom']);
        const bell = random.chance(0.5) ? random.pick([-1, 1] as const) : 0;
        if (bell) {
            mesh.cylinder('chrome', [bell * (half - 0.3), 0.3], 0.04, [ledge, ledge + 0.025], { segments: 8 });
            mesh.sphere('chrome', [bell * (half - 0.3), ledge + 0.03, 0.3], 0.012, 5);
        }
        if (random.chance(0.3)) {
            // A screen of glass in a steel frame along the ledge, with a gap for passing things through.
            const x = random.range(-half * 0.5, half * 0.5);
            mesh.box('glass', [x - 0.5, ledge + 0.1, 0.27], [x + 0.5, ledge + 0.55, 0.275]);
            mesh.box('metalDark', [x - 0.5, ledge, 0.24], [x + 0.5, ledge + 0.1, 0.3]);
        }
        context.withDetail('reception panels', () => {
            const panels = Math.max(2, Math.round(length / 0.65));
            for (let panel = 0; panel < panels; panel++) {
                const [x0, x1] = [-half + (panel * length) / panels, -half + ((panel + 1) * length) / panels];
                raisedFrame(mesh, front, [x0 + 0.03, 0.17], [x1 - 0.03, ledge - 0.08], 0.5, { width: 0.055 });
            }
            for (const turns of [1, 3] as const)
                context.withFrame({ position: [0, 0], turns }, () => {
                    const [near, far] = turns === 1 ? [-0.5, -0.12] : [0.12, 0.5];
                    raisedFrame(mesh, front, [near + 0.02, 0.17], [far - 0.02, ledge - 0.08], half, { width: 0.055 });
                });
        });
        context.withDetail('reception', () => drawReceptionCounterDetails(context, length, half, ledge, bell));
        const free = bell
            ? [bell < 0 ? -half + 0.5 : -half + 0.1, bell < 0 ? half - 0.1 : half - 0.5]
            : [-half + 0.1, half - 0.1];
        context.addSurface({ x0: free[0], z0: 0.12, x1: free[1], z1: 0.52 }, ledge, 'counter');
        context.addSurface({ x0: -half + 0.15, z0: -0.5, x1: half - 0.15, z1: 0.05 }, 0.755, 'desk');
        context.addBoxCollider({ x0: -half - 0.03, z0: -0.55, x1: half + 0.03, z1: 0.56 });
    });

/** The finer parts of a photocopier, drawn only where detail allows. */
const drawPhotocopierDetails = (context: ChunkContext): void => {
    const { mesh } = context;
    for (const y of [0.15, 0.36, 0.57]) {
        mesh.box('chrome', [-0.08, y + 0.1, 0.31], [0.08, y + 0.115, 0.325]);
        mesh.box('darkPaint', [-0.12, y + 0.14, 0.3095], [0.12, y + 0.16, 0.3105]);
    }
    for (let key = 0; key < 8; key++)
        mesh.box(
            'plasticWhite',
            [0.12 + (key % 4) * 0.035, 0.915 + Math.floor(key / 4) * 0.035, 0.31],
            [0.145 + (key % 4) * 0.035, 0.935 + Math.floor(key / 4) * 0.035, 0.317],
        );
    mesh.box('plasticYellow', [0.255, 0.98, 0.31], [0.285, 0.99, 0.314]);
    for (let slot = 0; slot < 5; slot++)
        mesh.box('darkPaint', [0.351, 0.45 + slot * 0.05, -0.15], [0.352, 0.46 + slot * 0.05, 0.15]);
    for (const x of [-0.3, 0.3]) mesh.sphere('rubber', [x, 0.03, 0.22], 0.03, 6);
    for (const x of [-0.3, 0.3]) mesh.sphere('rubber', [x, 0.03, -0.22], 0.03, 6);
    mesh.tube('rubber', [0.2, 0.2, -0.3], [0.3, 0.05, -0.45], 0.007, 4);
    mesh.box('plasticWhite', [-0.34, 0.8, 0.0], [-0.348, 0.84, 0.2]);
};

/** A copier: a floor model with its lid and tray, or a printer on a little table, now and then jammed and left open. */
export const addPhotocopier = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const body = random.weighted({ plasticBeige: 4, plasticWhite: 3, metalPaint: 1 });
        const jammed = random.chance(0.3);
        if (random.chance(0.35)) {
            // A table with a printer on it, paper stacked beside.
            mesh.roundedBox('laminate', [-0.35, 0.72, -0.25], [0.35, 0.755, 0.25], 0.01, 1);
            for (const x of [-0.31, 0.31]) mesh.box('metalDark', [x - 0.015, 0, -0.22], [x + 0.015, 0.72, 0.22]);
            mesh.roundedBox(body, [-0.22, 0.755, -0.2], [0.14, 0.95, 0.2], 0.02, 1);
            mesh.box('metalDark', [-0.18, 0.86, 0.2], [0.1, 0.9, 0.205], ['n']);
            mesh.box('plasticWhite', [-0.17, 0.755, 0.2], [0.09, 0.762, 0.38 + (jammed ? 0.1 : 0)]);
            mesh.box('plasticWhite', [0.19, 0.755, -0.12], [0.31, 0.755 + random.range(0.05, 0.2), 0.1], ['bottom']);
            context.withDetail('printer', () => {
                for (let key = 0; key < 4; key++)
                    mesh.box('plasticWhite', [-0.15 + key * 0.04, 0.9, 0.2], [-0.125 + key * 0.04, 0.915, 0.206]);
                mesh.box('screen', [-0.17, 0.925, 0.2], [-0.05, 0.94, 0.205]);
                mesh.box('metalDark', [-0.2, 0.755, 0.2], [0.12, 0.775, 0.203]);
                mesh.tube('rubber', [-0.15, 0.78, -0.2], [-0.2, 0.3, -0.26], 0.006, 4);
                for (const x of [-0.31, 0.31]) mesh.box('rubber', [x - 0.02, 0, -0.24], [x + 0.02, 0.012, 0.24]);
            });
            context.addSurface({ x0: 0.16, z0: -0.2, x1: 0.32, z1: 0.2 }, 0.755, 'table');
            context.addBoxCollider({ x0: -0.36, z0: -0.26, x1: 0.36, z1: 0.26 });
            return;
        }
        mesh.roundedBox(body, [-0.35, 0, -0.3], [0.35, 0.86, 0.3], 0.02);
        mesh.box('metalDark', [-0.34, 0, 0.3], [0.34, 0.06, 0.305], ['top', 'bottom']);
        // The lid, glass under it, raised on its hinge when someone was in the middle of a copy.
        const raised = random.chance(0.2) ? random.range(0.4, 1.0) : 0;
        mesh.roundedBox('screen', [-0.3, 0.86, -0.25], [0.3, 0.868, 0.25], 0.002, 1);
        mesh.orientedBox(
            body,
            [0, 0.89 + Math.sin(raised) * 0.25, -0.25 - (1 - Math.cos(raised)) * 0.25 + 0.25],
            [0.64, 0.04, 0.52],
            [-raised, 0, 0],
            0.01,
        );
        // Control panel on a slant, tray drawers, a stack of paper out in the output.
        mesh.orientedBox('metalDark', [0.18, 0.9, 0.3], [0.2, 0.1, 0.08], [0.3, 0, 0], 0.005);
        mesh.box('screen', [0.1, 0.9, 0.325], [0.18, 0.93, 0.33], ['n']);
        for (const y of [0.15, 0.36, 0.57])
            mesh.box('metalDark', [-0.3, y, 0.3], [0.3, y + 0.17, 0.31], ['n', 'top', 'bottom']);
        if (jammed) {
            mesh.box('metalDark', [-0.28, 0.17, 0.31], [0.28, 0.19, 0.58]);
            sheet(context, [random.range(-0.1, 0.1), 0.45], 0.19, random.range(-0.3, 0.3));
            mesh.box('signalRed', [0.24, 0.8, 0.3], [0.28, 0.82, 0.305], ['n']);
        }
        context.withDetail('copier', () => drawPhotocopierDetails(context));
        context.addSurface(
            raised ? { x0: -0.3, z0: 0.0, x1: 0.3, z1: 0.26 } : { x0: -0.28, z0: -0.22, x1: 0.28, z1: 0.26 },
            raised ? 0.868 : 0.91,
            'table',
        );
        context.addBoxCollider({ x0: -0.36, z0: -0.31, x1: 0.36, z1: jammed ? 0.6 : 0.34 });
    });

/** A round meeting table on one stem, chairs pulled round it, some pushed out and turned. */
export const addRoundTable = (context: ChunkContext, placement: PropPlacement, radius = 0.7, chairs = 4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const material = random.weighted({ laminate: 3, teak: 2, woodPanel: 1.2, plasticWhite: 1.2, metalPaint: 0.5 });
        mesh.cylinder(material, [0, 0], radius, [0.715, 0.755], { segments: 16 });
        mesh.cylinder('metalDark', [0, 0], 0.06, [0.06, 0.715], { segments: 8 });
        mesh.cylinder('metalDark', [0, 0], 0.3, [0, 0.06], { segments: 10 });
        mesh.cylinder('chrome', [0, 0], 0.08, [0.06, 0.09], { segments: 10 });
        mesh.cylinder('chrome', [0, 0], 0.075, [0.66, 0.715], { segments: 10 });
        context.withDetail('round-table', () => {
            mesh.cylinder('rubber', [0, 0], radius + 0.003, [0.725, 0.75], { segments: 18, capped: false });
            for (let foot = 0; foot < 3; foot++) {
                const angle = (foot / 3) * Math.PI * 2 + 0.5;
                mesh.sphere('rubber', [Math.cos(angle) * 0.27, 0.012, Math.sin(angle) * 0.27], 0.016, 5);
                mesh.tube('metalDark', [0, 0.69, 0], [Math.cos(angle) * 0.3, 0.7, Math.sin(angle) * 0.3], 0.01, 4);
            }
        });
        const reach = radius * 0.62;
        context.addSurface({ x0: -reach, z0: -reach, x1: reach, z1: reach }, 0.755, 'table');
        context.addCircleCollider([0, 0], radius);
        const make = random.chance(0.7) ? pickChair(random) : undefined;
        const turn = random.range(0, Math.PI * 2);
        for (let seat = 0; seat < chairs; seat++) {
            if (!random.chance(0.85)) continue;
            const angle = turn + (seat / chairs) * Math.PI * 2;
            const at = radius + random.range(0.3, 0.5);
            addOfficeChair(
                context,
                {
                    position: [Math.sin(angle) * at, Math.cos(angle) * at],
                    turns: 0,
                    pose: { yaw: angle + Math.PI + random.range(-0.4, 0.4) },
                },
                make === 'stool' ? 'task' : (make ?? 'visitor'),
            );
        }
    });

/** A row of three or four moulded seats on a steel beam, with a low table between them now and then: the waiting bench. */
export const addWaitingBench = (context: ChunkContext, placement: PropPlacement, seats = 3): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const shell = random.pick(['plasticRed', 'plasticBeige', 'plasticYellow', 'fabricDark', 'fabric'] as const);
        const pitch = 0.52;
        const half = (seats * pitch) / 2;
        mesh.box('metalDark', [-half, 0.28, -0.12], [half, 0.34, 0.12]);
        for (const x of [-half + 0.08, half - 0.08]) {
            mesh.box('metalDark', [x - 0.02, 0, -0.1], [x + 0.02, 0.28, 0.1]);
            mesh.box('metalDark', [x - 0.04, 0, -0.14], [x + 0.04, 0.025, 0.14]);
        }
        const table = random.chance(0.35) ? random.integer(1, seats - 1) : -1;
        for (let seat = 0; seat < seats; seat++) {
            const x = -half + pitch * (seat + 0.5);
            if (seat === table) {
                // The gap between two seats holds a little table, level with the seats' fronts.
                mesh.roundedBox('laminate', [x - 0.22, 0.4, -0.16], [x + 0.22, 0.43, 0.16], 0.008, 1);
                context.addSurface({ x0: x - 0.2, z0: -0.14, x1: x + 0.2, z1: 0.14 }, 0.43, 'table');
                continue;
            }
            const colour = random.chance(0.15) ? 'plasticBeige' : shell;
            mesh.roundedBox(colour, [x - 0.23, 0.34, -0.2], [x + 0.23, 0.38, 0.2], 0.015, 1);
            mesh.orientedBox(colour, [x, 0.6, -0.21], [0.44, 0.3, 0.03], [-0.12, 0, 0], 0.012);
            context.addSeat([x, 0.38, 0.0], { span: 0.2 });
            context.addSurface({ x0: x - 0.18, z0: -0.14, x1: x + 0.18, z1: 0.18 }, 0.38, 'seat');
        }
        context.withDetail(
            'bench',
            () => {
                for (let post = 0; post <= seats; post++) {
                    const x = -half + post * pitch;
                    mesh.tube('chrome', [x, 0.38, 0.0], [x, 0.5, 0.0], 0.012, 5);
                    mesh.box('chrome', [x - 0.025, 0.5, -0.12], [x + 0.025, 0.525, 0.15]);
                }
                for (const x of [-half + 0.08, half - 0.08]) {
                    mesh.cylinder('rubber', [x, -0.12], 0.02, [0, 0.01], { segments: 6 });
                    mesh.cylinder('rubber', [x, 0.12], 0.02, [0, 0.01], { segments: 6 });
                }
                for (let bolt = 0; bolt < seats * 2; bolt++)
                    mesh.sphere('chrome', [-half + 0.1 + bolt * (pitch / 2), 0.34, 0.121], 0.008, 4);
            },
            true,
        );
        context.addBoxCollider({ x0: -half, z0: -0.2, x1: half, z1: 0.2 });
    });

/** A two-tier steel trolley on casters, with a handle: the mail, the tea, a lost errand. */
export const addMailTrolley = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const shelf = random.pick(['metalPaint', 'plasticBeige', 'metalDark', 'laminate'] as const);
        const [hw, hd] = [0.36, 0.23];
        for (const x of [-hw + 0.02, hw - 0.02])
            for (const z of [-hd + 0.02, hd - 0.02]) mesh.tube('chrome', [x, 0.05, z], [x, 0.9, z], 0.012, 6);
        for (const y of [0.18, 0.78]) {
            mesh.roundedBox(shelf, [-hw, y, -hd], [hw, y + 0.025, hd], 0.008, 1);
            mesh.box(shelf, [-hw, y + 0.025, hd - 0.012], [hw, y + 0.07, hd]);
            mesh.box(shelf, [-hw, y + 0.025, -hd], [hw, y + 0.07, -hd + 0.012]);
        }
        mesh.tube('chrome', [-hw + 0.02, 0.9, hd - 0.02], [hw - 0.02, 0.9, hd - 0.02], 0.012, 6);
        mesh.tube('chrome', [-hw + 0.02, 0.9, -hd + 0.02], [-hw + 0.02, 0.9, hd - 0.02], 0.012, 6);
        mesh.tube('chrome', [hw - 0.02, 0.9, -hd + 0.02], [hw - 0.02, 0.9, hd - 0.02], 0.012, 6);
        for (const x of [-hw + 0.02, hw - 0.02])
            for (const z of [-hd + 0.02, hd - 0.02]) mesh.sphere('rubber', [x, 0.04, z], 0.04, 6);
        context.withDetail('mail-trolley', () => {
            for (const x of [-hw + 0.02, hw - 0.02])
                for (const z of [-hd + 0.02, hd - 0.02]) {
                    mesh.box('metalDark', [x - 0.02, 0.04, z - 0.02], [x + 0.02, 0.05, z + 0.02]);
                    mesh.tube('chrome', [x, 0.02, z], [x, 0.05, z], 0.006, 4);
                }
            mesh.tube('rubber', [-0.2, 0.9, hd - 0.02], [0.2, 0.9, hd - 0.02], 0.016, 5);
            mesh.box('plasticWhite', [-0.1, 0.835, hd], [0.1, 0.86, hd + 0.002]);
            mesh.box('darkPaint', [-0.08, 0.842, hd + 0.002], [0.06, 0.848, hd + 0.0025]);
            for (const y of [0.18, 0.78])
                mesh.box('metalDark', [-hw + 0.02, y - 0.01, -hd + 0.02], [hw - 0.02, y, hd - 0.02], ['top']);
        });
        context.addSurface({ x0: -hw + 0.04, z0: -hd + 0.04, x1: hw - 0.04, z1: hd - 0.04 }, 0.805, 'shelf');
        context.addSurface({ x0: -hw + 0.04, z0: -hd + 0.04, x1: hw - 0.04, z1: hd - 0.04 }, 0.205, 'shelf');
        context.addBoxCollider({ x0: -hw - 0.03, z0: -hd - 0.03, x1: hw + 0.03, z1: hd + 0.03 });
    });

/** The finer parts of a planter, drawn only where detail allows. */
const drawPlanterDetails = (context: ChunkContext, length: number, half: number, high: number): void => {
    const { mesh } = context;
    const { random: own } = context;
    mesh.box('metalDark', [-half - 0.01, high - 0.03, -0.27], [half + 0.01, high, 0.27], ['top']);
    for (const x of [-half + 0.1, half - 0.1]) mesh.box('metalDark', [x - 0.05, 0, -0.2], [x + 0.05, 0.03, 0.2]);
    for (let stone = 0; stone < length * 5; stone++)
        mesh.sphere(
            'concrete',
            [own.range(-half + 0.08, half - 0.08), high + 0.01, own.range(-0.2, 0.2)],
            own.range(0.012, 0.025),
            4,
        );
    for (let sprig = 0; sprig < length * 4; sprig++) {
        const x = own.range(-half + 0.15, half - 0.15);
        mesh.tube(
            'leaf',
            [x, high, own.range(-0.1, 0.1)],
            [x + own.range(-0.25, 0.25), high + own.range(0.1, 0.4), own.range(-0.18, 0.18)],
            0.008,
            3,
        );
    }
    mesh.box('plasticYellow', [half - 0.2, high - 0.18, 0.26], [half - 0.12, high - 0.1, 0.263]);
};

/** A long planter of soil and greenery, as open floors use to fence one team off from the next. */
export const addPlanter = (context: ChunkContext, placement: PropPlacement, length = 2.4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const tub = random.pick(['plantPotWhite', 'metalPaint', 'woodPanel', 'concrete', 'terracotta'] as const);
        const high = random.range(0.45, 0.8);
        mesh.roundedBox(tub, [-half, 0, -0.26], [half, high, 0.26], 0.02, 1);
        mesh.box('forestFloor', [-half + 0.04, high - 0.01, -0.22], [half - 0.04, high + 0.015, 0.22]);
        const clumps = Math.round(length / 0.4);
        for (let clump = 0; clump < clumps; clump++) {
            const x = -half + 0.25 + (clump / Math.max(1, clumps - 1)) * (length - 0.5);
            const tall = random.range(0.25, 0.85);
            if (random.chance(0.5)) {
                // A draw kept from an earlier choice of green, so what stands after it never moves.
                random.next();
                const z = random.range(-0.08, 0.08);
                mesh.ellipsoid('clippedHedge', [x, high + tall * 0.55, z], [0.2, tall * 0.55, 0.2]);
                context.withDetail(`shrub ${clump}`, () => {
                    // Tufts up the shrub's whole height, so its outline is leaves and not an egg.
                    const tufts = Math.max(2, Math.round(tall / 0.22));
                    for (let tuft = 0; tuft < tufts; tuft++) {
                        const y = high + 0.1 + ((tuft + 0.4) / tufts) * tall;
                        addLeafClump(context, 'clippedHedge', [x, y, z], { radii: [0.21, 0.17, 0.2] });
                    }
                });
            } else
                for (let blade = 0; blade < 4; blade++)
                    mesh.tube(
                        'leaf',
                        [x, high, 0],
                        [x + random.range(-0.18, 0.18), high + tall, random.range(-0.14, 0.14)],
                        0.012,
                        3,
                    );
        }
        context.withDetail('planter', () => drawPlanterDetails(context, length, half, high));
        // On top of its soil a planter makes a shelf for a mug or a folder, if the team still sits behind it.
        context.addSurface({ x0: -half + 0.1, z0: -0.2, x1: half - 0.1, z1: 0.2 }, high, 'shelf');
        context.addBoxCollider({ x0: -half, z0: -0.27, x1: half, z1: 0.27 });
    });

/** A free-standing screen of frosted glass in a slim frame on two feet, as a meeting area is closed off without a wall. */
export const addGlassScreen = (context: ChunkContext, placement: PropPlacement, length = 2): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const high = random.pick([1.5, 1.8, 2.0]);
        const frame = random.pick(['metalPaint', 'metalDark', 'chrome', 'woodPanel'] as const);
        const pane = random.chance(0.75) ? 'frostedGlass' : 'glass';
        mesh.box(pane, [-half + 0.03, 0.12, -0.01], [half - 0.03, high, 0.01]);
        mesh.box(frame, [-half, high, -0.025], [half, high + 0.03, 0.025]);
        for (const x of [-half, half - 0.03]) mesh.box(frame, [x, 0.12, -0.02], [x + 0.03, high, 0.02]);
        mesh.box(frame, [-half, 0.09, -0.02], [half, 0.12, 0.02]);
        for (const x of [-half + 0.1, half - 0.1]) mesh.box(frame, [x - 0.03, 0, -0.22], [x + 0.03, 0.09, 0.22]);
        context.withDetail(
            'glass-screen',
            () => {
                for (const x of [-half + 0.05, half - 0.05]) {
                    mesh.box('chrome', [x - 0.025, 0.12, -0.03], [x + 0.025, 0.2, 0.03]);
                    mesh.cylinder('rubber', [x, -0.2], 0.02, [0, 0.01], { segments: 6 });
                    mesh.cylinder('rubber', [x, 0.2], 0.02, [0, 0.01], { segments: 6 });
                }
                for (const x of [-half + 0.3, 0, half - 0.3])
                    for (const y of [0.4, high - 0.3])
                        mesh.box('chrome', [x - 0.02, y - 0.02, -0.018], [x + 0.02, y + 0.02, 0.018]);
                for (const x of [-half + 0.03, half - 0.03]) mesh.sphere(frame, [x, high + 0.03, 0], 0.025, 6);
            },
            true,
        );
        // A vinyl stripe at eye height, so that no one walks into it.
        mesh.box('plasticWhite', [-half + 0.03, 1.1, 0.011], [half - 0.03, 1.16, 0.013], ['n']);
        context.addBoxCollider({ x0: -half, z0: -0.22, x1: half, z1: 0.22 });
    });

/** What a vending machine has besides its window: product spirals, shelf labels, buttons, coin slot, returns cup, vents. */
const vendingDetail = (context: ChunkContext, rows: number): void => {
    const { mesh, random } = context;
    for (const [from, to] of [
        [
            [-0.4, 0.48],
            [0.16, 0.5],
        ],
        [
            [-0.4, 1.7],
            [0.16, 1.72],
        ],
    ] as const)
        mesh.box('metalDark', [from[0], from[1], 0.394], [to[0], to[1], 0.41]);
    for (const x of [-0.4, 0.14]) mesh.box('metalDark', [x, 0.5, 0.394], [x + 0.02, 1.7, 0.41]);
    mesh.box('plasticRed', [-0.34, 1.77, 0.405], [0.1, 1.8, 0.4065]);
    mesh.box('metalDark', [-0.43, 0, 0.38], [0.43, 0.07, 0.405]);
    mesh.box('chrome', [-0.3, 0.4, 0.41], [0.1, 0.415, 0.4125]);
    mesh.box('darkPaint', [-0.2, 0.2, 0.41], [-0.1, 0.3, 0.4115]);
    mesh.tube('chrome', [0.41, 1.45, 0.41], [0.41, 1.7, 0.41], 0.011, 5);
    mesh.box('chrome', [0.23, 0.9, 0.41], [0.35, 0.97, 0.4125]);
    mesh.box('darkPaint', [0.26, 0.935, 0.4125], [0.32, 0.945, 0.413]);
    mesh.box('darkPaint', [0.23, 0.55, 0.405], [0.35, 0.66, 0.4065]);
    mesh.box('chrome', [0.23, 0.66, 0.405], [0.35, 0.675, 0.41]);
    mesh.box('screen', [0.22, 1.27, 0.41], [0.36, 1.3, 0.4125]);
    for (let slat = 0; slat < 6; slat++)
        mesh.box('darkPaint', [-0.35, 0.09 + slat * 0.015, 0.4005], [0.35, 0.098 + slat * 0.015, 0.4015]);
    for (const x of [-0.4505, 0.4505])
        for (let slot = 0; slot < 6; slot++)
            mesh.box('darkPaint', [x - 0.0005, 0.25 + slot * 0.1, -0.2], [x + 0.0005, 0.27 + slot * 0.1, 0.2]);
    for (let row = 0; row < rows; row++) {
        const y = 0.58 + row * 0.22;
        mesh.box('plasticWhite', [-0.37, y - 0.022, 0.39], [0.13, y - 0.002, 0.392]);
        for (let slot = 0; slot < 4; slot++) {
            const x = -0.295 + slot * 0.12;
            if (random.chance(0.45)) {
                const can = random.pick(['plasticRed', 'plasticYellow', 'plasticWhite', 'toyBlue'] as const);
                mesh.cylinder(can, [x, 0.1], 0.036, [y + 0.01, y + 0.15], { segments: 8 });
                mesh.cylinder('chrome', [x, 0.1], 0.03, [y + 0.15, y + 0.158], { segments: 8 });
            }
            context.withDetail(
                `coil${row}.${slot}`,
                () => {
                    mesh.box('darkPaint', [x - 0.012, y - 0.02, 0.3905], [x + 0.012, y - 0.01, 0.3915]);
                    mesh.tube('metalDark', [x, y + 0.012, 0.18], [x, y + 0.012, 0.38], 0.004, 4);
                    for (const [z, turn] of [
                        [0.22, 0.5],
                        [0.3, -0.5],
                    ] as const)
                        mesh.orientedBox('metalDark', [x, y + 0.012, z], [0.07, 0.006, 0.006], [0, 0, turn]);
                },
                true,
            );
        }
    }
    for (let key = 0; key < 12; key++)
        mesh.box(
            'plasticWhite',
            [0.215 + (key % 3) * 0.055, 1.02 + Math.floor(key / 3) * 0.06, 0.41],
            [0.245 + (key % 3) * 0.055, 1.05 + Math.floor(key / 3) * 0.06, 0.4135],
        );
};

/** A vending machine for drinks or snacks, its window lit a little, most of its slots still full, one jammed. */
export const addVendingMachine = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        context.addEmitter('vendingMachine', [0, 1, 0]);
        const body = random.pick(['vendingBlue', 'vendingRed', 'metalPaint', 'vendingBlue'] as const);
        mesh.roundedBox(body, [-0.45, 0, -0.4], [0.45, 1.85, 0.4], 0.02, 1);
        mesh.box('glass', [-0.38, 0.5, 0.395], [0.14, 1.7, 0.405]);
        const rows = 5;
        for (let row = 0; row < rows; row++) {
            const y = 0.58 + row * 0.22;
            mesh.box('metalDark', [-0.37, y, 0.36], [0.13, y + 0.01, 0.39]);
            for (let slot = 0; slot < 4; slot++) {
                if (random.chance(0.15)) continue;
                const colour = random.pick([
                    'signalRed',
                    'plasticYellow',
                    'signalGreen',
                    'plasticWhite',
                    'toyBlue',
                ] as const);
                mesh.box(colour, [-0.34 + slot * 0.12, y + 0.01, 0.2], [-0.25 + slot * 0.12, y + 0.17, 0.32]);
            }
        }
        // The keypad, the coin slot, the flap at the bottom, a light that blinks now and then.
        mesh.box('metalDark', [0.2, 1.0, 0.395], [0.38, 1.4, 0.41]);
        mesh.box(random.chance(0.5) ? 'ledGreen' : 'ledAmber', [0.24, 1.32, 0.41], [0.34, 1.36, 0.415]);
        mesh.box('metalDark', [-0.3, 0.1, 0.395], [0.1, 0.4, 0.41]);
        mesh.box('plasticWhite', [-0.38, 1.75, 0.395], [0.14, 1.82, 0.405]);
        if (random.chance(0.25)) mesh.box('plasticYellow', [0.2, 0.7, 0.4], [0.38, 0.85, 0.403], ['n']);
        context.withDetail('vending', () => vendingDetail(context, rows));
        context.addBoxCollider({ x0: -0.46, z0: -0.41, x1: 0.46, z1: 0.42 });
    });

/** The finer parts of a whiteboard stand, drawn only where detail allows. */
const drawWhiteboardStandDetails = (context: ChunkContext, half: number, bottom: number, top: number): void => {
    const { mesh } = context;
    for (const [x, colour] of [
        [-0.3, 'plasticRed'],
        [-0.22, 'toyBlue'],
        [-0.14, 'darkPaint'],
    ] as const) {
        mesh.tube(colour, [x, bottom + 0.012, 0.04], [x + 0.02, bottom + 0.012, 0.075], 0.007, 5);
        mesh.tube('plasticWhite', [x - 0.002, bottom + 0.012, 0.035], [x, bottom + 0.012, 0.045], 0.0075, 5);
    }
    mesh.roundedBox('fabricDark', [0.2, bottom, 0.02], [0.3, bottom + 0.03, 0.07], 0.006, 1);
    for (const x of [-half + 0.05, half - 0.05])
        for (const z of [-0.26, 0.26]) {
            mesh.box('metalDark', [x - 0.015, 0.03, z - 0.02], [x + 0.015, 0.09, z + 0.02]);
            mesh.box('chrome', [x - 0.003, 0.0, z - 0.03], [x + 0.003, 0.06, z + 0.03]);
        }
    for (const x of [-half - 0.02, half])
        mesh.box('chrome', [x - 0.002, bottom - 0.02, 0.0], [x + 0.022, bottom + 0.02, 0.1]);
    mesh.tube('metalDark', [-0.2, top + 0.02, 0.0], [0.2, top + 0.06, 0.0], 0.008, 4);
    mesh.box('metalDark', [-half + 0.1, bottom + 0.4, 0.02], [-half + 0.14, bottom + 0.44, 0.03]);
};

/** A whiteboard on a wheeled stand, facing +z, ghosts of old plans on it and a marker in the tray. */
export const addWhiteboardStand = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [half, bottom, top] = [0.6, 0.85, 1.85];
        mesh.box('whiteboard', [-half, bottom, -0.02], [half, top, 0.02]);
        mesh.box('metalPaint', [-half - 0.02, bottom - 0.02, -0.03], [half + 0.02, bottom, 0.1], ['top']);
        for (const x of [-half - 0.02, half]) mesh.box('metalPaint', [x, bottom, -0.03], [x + 0.02, top + 0.02, 0.03]);
        mesh.box('metalPaint', [-half - 0.02, top, -0.03], [half + 0.02, top + 0.02, 0.03]);
        for (const x of [-half + 0.05, half - 0.05]) {
            mesh.box('metalDark', [x - 0.02, 0.06, -0.03], [x + 0.02, bottom, 0.03]);
            mesh.box('metalDark', [x - 0.03, 0.04, -0.28], [x + 0.03, 0.08, 0.28]);
            for (const z of [-0.26, 0.26]) mesh.sphere('rubber', [x, 0.04, z], 0.04, 6);
        }
        mesh.box(
            random.pick(['plasticRed', 'toyBlue', 'plasticYellow'] as const),
            [-0.1, bottom, 0.02],
            [0.1, bottom + 0.015, 0.06],
        );
        context.withDetail('whiteboard', () => drawWhiteboardStandDetails(context, half, bottom, top));
        context.addBoxCollider({ x0: -half - 0.05, z0: -0.3, x1: half + 0.05, z1: 0.3 });
    });

/** The finer parts of a locker bank, drawn only where detail allows. */
const drawLockerBankDetails = (
    context: ChunkContext,
    count: number,
    width: number,
    half: number,
    open: boolean[],
): void => {
    const { mesh } = context;
    mesh.box('metalDark', [-half, 0, 0.24], [half, 0.08, 0.256]);
    for (let door = 0; door < count; door++) {
        const x = -half + door * width + width / 2;
        const hinge = x - width / 2 + 0.025;
        if (open[door]) {
            for (const y of [0.3, 0.95, 1.6])
                mesh.tube('chrome', [hinge, y - 0.04, 0.252], [hinge, y + 0.04, 0.252], 0.006, 5);
            continue;
        }
        mesh.box('locker', [x - width / 2 + 0.012, 0.09, 0.25], [x + width / 2 - 0.012, 1.89, 0.257]);
        mesh.box('darkPaint', [x + width / 2 - 0.002, 0.09, 0.2495], [x + width / 2 + 0.002, 1.89, 0.2525]);
        for (const y of [0.3, 0.95, 1.6]) {
            mesh.tube('chrome', [hinge, y - 0.04, 0.26], [hinge, y + 0.04, 0.26], 0.007, 5);
            mesh.box('chrome', [hinge - 0.012, y - 0.04, 0.2565], [hinge + 0.012, y + 0.04, 0.259]);
        }
        for (const [from, slots] of [
            [1.62, 4],
            [0.14, 3],
        ] as const)
            for (let slot = 0; slot < slots; slot++)
                mesh.box(
                    'darkPaint',
                    [x - 0.1, from + slot * 0.03, 0.2565],
                    [x + 0.1, from + slot * 0.03 + 0.012, 0.2575],
                );
        mesh.box('chrome', [x + 0.1, 0.92, 0.2565], [x + 0.14, 1.12, 0.264]);
        mesh.box('metalDark', [x + 0.1, 1.1, 0.264], [x + 0.14, 1.12, 0.285]);
        mesh.box('brass', [x - 0.04, 1.5, 0.2565], [x + 0.04, 1.56, 0.258]);
        mesh.box('darkPaint', [x - 0.02, 1.52, 0.258], [x + 0.02, 1.54, 0.2585]);
    }
};

/** A bank of lockers `count` wide, doors in a locker's grey-green, a few hanging open on empty shelves. */
export const addLockerBank = (context: ChunkContext, placement: PropPlacement, count = 4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const width = 0.4;
        const half = (count * width) / 2;
        mesh.box('locker', [-half, 0, -0.25], [half, 1.9, 0.25], ['bottom']);
        mesh.box('metalDark', [-half, 1.9, -0.25], [half, 1.93, 0.25]);
        const open: boolean[] = [];
        for (let door = 0; door < count; door++) {
            open.push(random.chance(0.12));
            if (!open[door]) continue;
            const x = -half + door * width;
            mesh.box('darkPaint', [x + 0.02, 0.1, 0.249], [x + width - 0.02, 1.8, 0.252]);
            mesh.orientedBox('locker', [x + width / 2 + 0.2, 0.95, 0.42], [0.02, 1.7, width - 0.04], [0, 0.9, 0]);
        }
        context.withDetail('lockers', () => drawLockerBankDetails(context, count, width, half, open));
        context.addBoxCollider({ x0: -half, z0: -0.26, x1: half, z1: 0.3 });
    });

/**
 * A rack of servers, taller than a person: a black cabinet filled with `units` machines from foot to head, green
 * lights, a loom of cable out of its top.
 */
export const addServerRack = (context: ChunkContext, placement: PropPlacement, units = 10): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const high = 2.05;
        const pitch = (high - 0.2) / units;
        context.addEmitter('serverRack', [0, high / 2, 0]);
        mesh.box('serverBlack', [-0.3, 0, -0.5], [0.3, high, 0.5], ['n']);
        mesh.box('metalDark', [-0.3, high, -0.5], [0.3, high + 0.03, 0.5]);
        const present: boolean[] = [];
        for (let unit = 0; unit < units; unit++) {
            const y = 0.12 + unit * pitch;
            present.push(!random.chance(0.12));
            if (!present[unit]) continue;
            mesh.box('metalPaint', [-0.26, y, 0.5], [0.26, y + pitch - 0.012, 0.515]);
            mesh.box('metalDark', [-0.2, y + 0.012, 0.515], [0.1, y + pitch - 0.03, 0.52]);
            for (let led = 0; led < 3; led++)
                if (random.chance(0.7))
                    mesh.box(
                        random.chance(0.85) ? 'ledGreen' : 'ledAmber',
                        [0.14 + led * 0.035, y + 0.015, 0.515],
                        [0.162 + led * 0.035, y + 0.025, 0.52],
                    );
        }
        if (random.chance(0.6))
            for (let cable = 0; cable < 3; cable++)
                mesh.tube(
                    random.pick(['signalRed', 'plasticYellow', 'toyBlue', 'metalDark'] as const),
                    [-0.2 + cable * 0.2, high, -0.3],
                    [-0.2 + cable * 0.2 + random.range(-0.1, 0.1), high + 0.4, -0.3],
                    0.012,
                    4,
                );
        context.withDetail(
            'rack',
            () => {
                for (const x of [-0.285, 0.285])
                    mesh.box('metalPaint', [x - 0.015, 0.08, 0.5], [x + 0.015, high - 0.02, 0.52]);
                mesh.box('metalDark', [-0.3, 0.05, 0.5], [0.3, 0.12, 0.52]);
                mesh.cylinder('metalDark', [0, 0.02], 0.12, [high + 0.03, high + 0.045], { segments: 10 });
                mesh.cylinder('darkPaint', [0, 0.02], 0.1, [high + 0.045, high + 0.047], { segments: 10 });
                for (const x of [-0.27, 0.27]) mesh.box('rubber', [x - 0.03, 0, -0.47], [x + 0.03, 0.05, -0.43]);
                for (let unit = 0; unit < units; unit++) {
                    if (!present[unit]) continue;
                    const y = 0.12 + unit * pitch;
                    mesh.box('chrome', [0.25, y + 0.012, 0.52], [0.29, y + 0.028, 0.535]);
                    mesh.box('metalPaint', [-0.17, y + 0.014, 0.52], [-0.05, y + 0.028, 0.5215]);
                }
            },
            true,
        );
        context.addBoxCollider({ x0: -0.32, z0: -0.52, x1: 0.32, z1: 0.54 });
    });

/** The finer parts of a cable tray, drawn only where detail allows. */
const drawCableTrayDetails = (
    context: ChunkContext,
    from: Vec2,
    ceilingHeight: number,
    y: number,
    dx: number,
    dz: number,
    length: number,
    yaw: number,
    middle: Vec2,
): void => {
    const { mesh } = context;
    for (const side of [-1, 1]) {
        const [ox, oz] = [Math.cos(yaw) * (0.15 - 0.02) * side, -Math.sin(yaw) * (0.15 - 0.02) * side];
        mesh.orientedBox('metalPaint', [middle[0] + ox, y + 0.03, middle[1] + oz], [0.04, 0.012, length], [0, yaw, 0]);
    }
    for (let tie = 0.4; tie < length; tie += 0.9) {
        const t = tie / length;
        mesh.orientedBox(
            'plasticWhite',
            [from[0] + dx * t, y + 0.012, from[1] + dz * t],
            [0.3, 0.012, 0.008],
            [0, yaw, 0],
        );
    }
    for (const end of [0.15, length - 0.15]) {
        const t = end / length;
        mesh.cylinder('chrome', [from[0] + dx * t, from[1] + dz * t], 0.02, [ceilingHeight - 0.008, ceilingHeight], {
            segments: 6,
        });
        mesh.cylinder('chrome', [from[0] + dx * t, from[1] + dz * t], 0.014, [y - 0.035, y - 0.02], {
            segments: 6,
        });
    }
    for (const joint of [length * 0.5]) {
        const t = joint / length;
        mesh.orientedBox('chrome', [from[0] + dx * t, y, from[1] + dz * t], [0.34, 0.07, 0.1], [0, yaw, 0]);
    }
};

/** A ladder cable tray slung from the ceiling between two points, cables heaped along it. A fitting, not a prop. */
export const addCableTray = (context: ChunkContext, from: Vec2, to: Vec2, drop = 0.4): void => {
    const { mesh, random, ceilingHeight } = context;
    const y = ceilingHeight - drop;
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(dx, dz);
    if (length < 0.5) return;

    const yaw = Math.atan2(dx, dz);
    const middle: Vec2 = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    for (const side of [-1, 1]) {
        const [ox, oz] = [Math.cos(yaw) * 0.15 * side, -Math.sin(yaw) * 0.15 * side];
        mesh.orientedBox('metalPaint', [middle[0] + ox, y, middle[1] + oz], [0.03, 0.06, length], [0, yaw, 0]);
    }
    for (let rung = 0.3; rung < length; rung += 0.5) {
        const t = rung / length;
        mesh.orientedBox(
            'metalPaint',
            [from[0] + dx * t, y - 0.025, from[1] + dz * t],
            [0.34, 0.015, 0.025],
            [0, yaw, 0],
        );
    }
    for (let cable = 0; cable < 3; cable++) {
        const shift = (cable - 1) * 0.07;
        const [ox, oz] = [Math.cos(yaw) * shift, -Math.sin(yaw) * shift];
        mesh.tube(
            random.pick(['metalDark', 'signalRed', 'toyBlue', 'plasticYellow'] as const),
            [from[0] + ox, y - 0.005, from[1] + oz],
            [to[0] + ox, y - 0.005, to[1] + oz],
            0.014,
            4,
        );
    }
    context.withDetail(
        'tray',
        () => drawCableTrayDetails(context, from, ceilingHeight, y, dx, dz, length, yaw, middle),
        true,
    );
    for (const end of [0.15, length - 0.15]) {
        const t = end / length;
        mesh.tube(
            'metalDark',
            [from[0] + dx * t, y, from[1] + dz * t],
            [from[0] + dx * t, ceilingHeight, from[1] + dz * t],
            0.006,
            3,
        );
    }
};

/** Chairs stacked seat on seat in a tower, as the cleaners leave them or as a move-out finds them. */
export const addStackedChairs = (context: ChunkContext, placement: PropPlacement, count = 5): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const shell = random.pick([
            'chairTeal',
            'chairMustard',
            'chairOrange',
            'plasticRed',
            'plasticBeige',
            'fabricDark',
        ] as const);
        const frame = random.pick(['chrome', 'metalDark', 'metalPaint'] as const);
        const lean = random.range(-0.05, 0.05);
        for (let chair = 0; chair < count; chair++) {
            const y = 0.44 + chair * 0.1;
            const slip = random.range(-0.02, 0.02) + lean * chair;
            mesh.roundedBox(shell, [-0.21 + slip, y, -0.21], [0.21 + slip, y + 0.04, 0.21], 0.012, 1);
            mesh.orientedBox(shell, [slip, y + 0.28, -0.22], [0.4, 0.3, 0.025], [-0.12, 0, 0], 0.01);
        }
        for (const x of [-0.19, 0.19])
            for (const z of [-0.19, 0.19])
                mesh.tube(frame, [x + lean * count, 0.44 + (count - 1) * 0.1, z], [x, 0, z], 0.012, 4);
        context.withDetail('stacked-chairs', () => {
            for (const x of [-0.19, 0.19]) for (const z of [-0.19, 0.19]) mesh.sphere('rubber', [x, 0.01, z], 0.016, 5);
            for (const z of [-0.19, 0.19])
                mesh.tube(frame, [-0.19 + lean * 2, 0.22, z], [0.19 + lean * 2, 0.22, z], 0.008, 4);
            for (let chair = 0; chair < count; chair++) {
                const y = 0.44 + chair * 0.1;
                const slip = lean * chair;
                for (const x of [-0.14, 0.14]) mesh.sphere('rubber', [x + slip, y + 0.045, 0.19], 0.012, 4);
            }
        });
        context.addCircleCollider([0, 0], 0.26);
    });

/** The finer parts of a moving boxes, drawn only where detail allows. */
const drawMovingBoxesDetails = (
    context: ChunkContext,
    x: number,
    wide: number,
    tall: number,
    deep: number,
    y: number,
    turn: number,
): void => {
    const { mesh } = context;
    const at = (local: number, up: number, out: number): Vec3 => [
        x + local * Math.cos(turn) + out * Math.sin(turn),
        y + up,
        -local * Math.sin(turn) + out * Math.cos(turn),
    ];
    for (const side of [-1, 1])
        mesh.orientedBox(
            'darkPaint',
            at(side * wide * 0.3, tall * 0.15, deep / 2 + 0.003),
            [0.09, 0.025, 0.003],
            [0, turn, 0],
        );
    for (const [line, length] of [
        [0.12, 0.3],
        [0.04, 0.22],
    ] as const)
        mesh.orientedBox('darkPaint', at(-wide * 0.2, line, deep / 2 + 0.003), [length, 0.012, 0.002], [0, turn, 0]);
    mesh.orientedBox('plasticRed', at(wide * 0.3, -tall * 0.2, deep / 2 + 0.003), [0.07, 0.04, 0.002], [0, turn, 0]);
    mesh.orientedBox('darkPaint', at(0, tall / 2 + 0.002, 0), [wide - 0.02, 0.002, 0.004], [0, turn, 0]);
};

/** A heap of packed boxes taped shut, sides marked in thick pen, one burst open with the last of its contents in sight. */
export const addMovingBoxes = (
    context: ChunkContext,
    placement: PropPlacement,
    columns = context.random.integer(1, 3),
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (let column = 0; column < columns; column++) {
            const x = (column - (columns - 1) / 2) * 0.58;
            const stack = random.integer(1, 3);
            for (let level = 0; level < stack; level++) {
                const [wide, tall, deep] = [random.range(0.45, 0.58), random.range(0.3, 0.42), random.range(0.4, 0.5)];
                const y = level * 0.4 + tall / 2;
                const turn = random.range(-0.18, 0.18);
                mesh.orientedBox('cardboard', [x, y, 0], [wide, tall, deep], [0, turn, 0], 0.008);
                mesh.orientedBox('plasticBeige', [x, y + tall / 2, 0], [0.06, 0.004, deep + 0.002], [0, turn, 0]);
                mesh.orientedBox('metalDark', [x, y, deep / 2 + 0.002], [wide * 0.5, 0.035, 0.004], [0, turn, 0]);
                context.withDetail(
                    `moving${column}.${level}`,
                    () => drawMovingBoxesDetails(context, x, wide, tall, deep, y, turn),
                    true,
                );
                if (random.chance(0.12))
                    mesh.orientedBox(
                        'cardboard',
                        [x, y + tall / 2 + 0.1, -deep / 2],
                        [wide, 0.01, 0.2],
                        [0.9, turn, 0],
                    );
            }
        }
        if (random.chance(0.4)) mesh.tube('fabricDark', [-0.3, 0.12, 0.4], [0.3, 0.12, 0.45], 0.1, 8, true);
        context.addBoxCollider({
            x0: (-columns * 0.58) / 2 - 0.04,
            z0: -0.3,
            x1: (columns * 0.58) / 2 + 0.04,
            z1: 0.3,
        });
    });

/** A typist's desk with a heavy typewriter on it, a drawer pulled, the carriage run out; her chair is a separate piece. */
export const addTypingDesk = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const top = random.pick(['metalPaint', 'deskOak', 'teak', 'laminate'] as const);
        mesh.roundedBox(top, [-0.6, 0.7, -0.35], [0.6, 0.74, 0.35], 0.01, 1);
        for (const x of [-0.56, 0.52]) mesh.box('metalDark', [x, 0, -0.32], [x + 0.04, 0.7, 0.32], ['bottom', 'top']);
        mesh.box('metalDark', [-0.52, 0.5, -0.32], [0.52, 0.7, -0.3]);
        mesh.roundedBox('metalDark', [-0.2, 0.74, -0.15], [0.2, 0.84, 0.12], 0.02, 1);
        mesh.box('plasticBeige', [-0.16, 0.78, 0.1], [0.16, 0.8, 0.2]);
        mesh.box('plasticWhite', [-0.12, 0.84, -0.1], [0.12, 0.845, -0.1 + 0.2]);
        mesh.tube('metalDark', [-0.28, 0.84, -0.12], [0.28 + random.range(0, 0.1), 0.84, -0.12], 0.012, 4);
        if (random.chance(0.4)) mesh.box('plasticWhite', [0.3, 0.74, -0.1], [0.5, 0.78, 0.15]);
        context.withDetail(
            'typing-desk',
            () => {
                const { random: own } = context;
                mesh.roundedBox(top, [-0.25, 0.62, 0.33], [0.25, 0.7, 0.355], 0.006, 1);
                mesh.sphere('brass', [0, 0.66, 0.36], 0.016, 6);
                for (const row of [0.115, 0.145, 0.175])
                    mesh.box('chrome', [-0.14, 0.8, row - 0.009], [0.14, 0.808, row + 0.009]);
                mesh.tube('chrome', [-0.28, 0.835, -0.12], [-0.3, 0.88, -0.1 + own.range(-0.02, 0.02)], 0.004, 3);
            },
            true,
        );
        context.addSurface({ x0: 0.25, z0: -0.3, x1: 0.55, z1: 0.3 }, 0.74, 'desk');
        context.addBoxCollider({ x0: -0.6, z0: -0.36, x1: 0.6, z1: 0.36 });
    });

/** The finer parts of a pigeonholes, drawn only where detail allows. */
const drawPigeonholesDetails = (
    context: ChunkContext,
    columns: number,
    rows: number,
    cell: number,
    high: number,
    tall: number,
    half: number,
    wood: 'metalPaint' | 'plasticBeige' | 'teak' | 'woodPanel',
): void => {
    const { mesh } = context;
    mesh.box(wood, [-half - 0.015, tall + 0.13, -0.175], [half + 0.015, tall + 0.16, 0.175]);
    mesh.box(wood, [-half - 0.015, 0.1, 0.16], [half + 0.015, 0.12, 0.175]);
    for (const x of [-half + 0.06, half - 0.06]) mesh.box('metalDark', [x - 0.03, 0, -0.14], [x + 0.03, 0.02, 0.14]);
    for (let column = 0; column < columns; column++) {
        const x = -half + (column + 0.5) * cell;
        mesh.box('brass', [x - 0.04, tall + 0.04, 0.16], [x + 0.04, tall + 0.08, 0.163]);
        mesh.box('plasticWhite', [x - 0.034, tall + 0.045, 0.163], [x + 0.034, tall + 0.075, 0.1635]);
        for (let row = 0; row < rows; row++)
            mesh.box(
                'plasticWhite',
                [x - 0.05, 0.1 + row * high - 0.004, 0.16],
                [x + 0.05, 0.1 + row * high + 0.016, 0.1625],
            );
    }
};

/** Pigeonholes up a wall: `columns` by `rows` cubbies, each with its heap of post, facing +z. */
export const addPigeonholes = (context: ChunkContext, placement: PropPlacement, columns = 5, rows = 6): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [cell, high] = [0.34, 0.3];
        const [width, tall] = [columns * cell, rows * high];
        const half = width / 2;
        const wood = random.pick(['woodPanel', 'teak', 'metalPaint', 'plasticBeige'] as const);
        mesh.box(wood, [-half, 0, -0.16], [half, tall + 0.1, -0.14]);
        for (let column = 0; column <= columns; column++)
            mesh.box(
                wood,
                [-half + column * cell - 0.012, 0.1, -0.14],
                [-half + column * cell + 0.012, tall + 0.1, 0.16],
            );
        mesh.box(wood, [-half, tall + 0.1, -0.16], [half, tall + 0.13, 0.16]);
        for (let row = 0; row <= rows; row++)
            mesh.box(wood, [-half, 0.1 + row * high - 0.012, -0.14], [half, 0.1 + row * high + 0.012, 0.16]);
        mesh.box('metalDark', [-half, 0, -0.16], [half, 0.1, 0.16]);
        for (let row = 0; row < rows; row++)
            for (let column = 0; column < columns; column++) {
                if (!random.chance(0.55)) continue;
                const post = random.integer(1, 4);
                for (let item = 0; item < post; item++)
                    mesh.orientedBox(
                        random.pick([
                            'plasticWhite',
                            'plasticWhite',
                            'plasticBeige',
                            'cardboard',
                            'plasticYellow',
                        ] as const),
                        [-half + (column + 0.5) * cell, 0.1 + row * high + 0.02 + item * 0.04, 0.02],
                        [0.28, 0.025, 0.22],
                        [0, random.range(-0.2, 0.2), 0],
                    );
            }
        context.withDetail(
            'pigeonholes',
            () => drawPigeonholesDetails(context, columns, rows, cell, high, tall, half, wood),
            true,
        );
        context.addBoxCollider({ x0: -half, z0: -0.17, x1: half, z1: 0.17 });
    });

/** The finer parts of a kitchenette, drawn only where detail allows. */
const drawKitchenetteDetails = (context: ChunkContext, half: number, fridge: boolean, start: number): void => {
    const { mesh } = context;
    mesh.box('darkPaint', [start + 0.01, 0, 0.29], [half - 0.01, 0.08, 0.302]);
    const doors = Math.floor((half - start) / 0.5);
    for (let door = 0; door <= doors; door++) {
        const x = start + door * 0.5;
        mesh.box('darkPaint', [x - 0.003, 0.09, 0.3], [x + 0.003, 0.855, 0.302]);
        if (door < doors) {
            mesh.tube('chrome', [x + 0.03, 0.2, 0.3], [x + 0.03, 0.3, 0.3], 0.005, 4);
            mesh.tube('chrome', [x + 0.03, 0.62, 0.3], [x + 0.03, 0.72, 0.3], 0.005, 4);
        }
    }
    mesh.box('darkPaint', [start + 0.31, 0.84, -0.17], [start + 0.89, 0.855, 0.17]);
    mesh.tube('chrome', [start + 0.6, 0.9, -0.25], [start + 0.64, 0.95, -0.25], 0.005, 4);
    mesh.box('darkPaint', [half - 0.62, 0.935, 0.0], [half - 0.45, 1.07, 0.002]);
    for (let key = 0; key < 3; key++)
        mesh.box('metalDark', [half - 0.41, 0.95 + key * 0.04, 0.0], [half - 0.33, 0.975 + key * 0.04, 0.004]);
    mesh.cylinder('plasticWhite', [half - 0.19, -0.125], 0.06, [0.92, 1.06], { topRadius: 0.045, segments: 8 });
    mesh.cylinder('chrome', [half - 0.19, -0.125], 0.046, [1.06, 1.07], { segments: 8 });
    mesh.tube('metalDark', [half - 0.13, 1.0, -0.125], [half - 0.12, 0.94, -0.125], 0.008, 4);
    mesh.tube('plasticWhite', [half - 0.25, 1.03, -0.125], [half - 0.28, 1.0, -0.125], 0.008, 4);
    if (fridge) {
        mesh.box('darkPaint', [-half, 0.58, 0.299], [-half + 0.58, 0.6, 0.301]);
        mesh.box('darkPaint', [-half + 0.57, 0.02, 0.299], [-half + 0.58, 0.88, 0.302]);
        for (const y of [0.1, 0.8])
            mesh.tube('chrome', [-half + 0.57, y - 0.04, 0.3], [-half + 0.57, y + 0.04, 0.3], 0.006, 4);
        mesh.box('chrome', [-half + 0.5, 0.65, 0.3], [-half + 0.53, 0.82, 0.33]);
        for (const x of [-half + 0.06, -half + 0.52]) mesh.box('rubber', [x - 0.03, 0, 0.2], [x + 0.03, 0.012, 0.3]);
    }
};

/** A kitchenette run: counter, sink, a kettle and a microwave, a cupboard over, a little fridge at one end. */
export const addKitchenette = (context: ChunkContext, placement: PropPlacement, length = 2.4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const front = random.pick(['plasticWhite', 'woodPanel', 'kitchenGreen', 'laminate'] as const);
        const fridge = random.chance(0.6);
        const start = fridge ? -half + 0.6 : -half;
        mesh.box(front, [start, 0, -0.3], [half, 0.86, 0.3], ['bottom']);
        mesh.box(
            random.pick(['metalPaint', 'woodPanel', 'laminate'] as const),
            [start, 0.86, -0.32],
            [half, 0.9, 0.32],
        );
        mesh.box('chrome', [start + 0.3, 0.855, -0.18], [start + 0.9, 0.87, 0.18]);
        mesh.tube('chrome', [start + 0.6, 0.9, -0.25], [start + 0.6, 1.1, -0.25], 0.012, 5);
        mesh.tube('chrome', [start + 0.6, 1.1, -0.25], [start + 0.6, 1.1, -0.1], 0.012, 5);
        mesh.roundedBox('plasticWhite', [half - 0.45, 0.9, -0.2], [half - 0.1, 0.92, -0.05], 0.01, 1);
        mesh.roundedBox('plasticWhite', [half - 0.65, 0.9, -0.28], [half - 0.3, 1.1, 0.0], 0.02, 1);
        if (random.chance(0.8)) {
            mesh.box(front, [start, 1.45, -0.3], [half, 2.05, -0.1]);
            context.withDetail('wall units', () => {
                const doors = Math.max(1, Math.round((half - start) / 0.5));
                for (let door = 0; door < doors; door++) {
                    const x0 = start + (door * (half - start)) / doors + 0.004;
                    const x1 = start + ((door + 1) * (half - start)) / doors - 0.004;
                    raisedFrame(mesh, front, [x0, 1.455], [x1, 2.045], -0.1, { width: 0.05, proud: 0.014 });
                    const pull = door % 2 ? x0 + 0.03 : x1 - 0.03;
                    mesh.box('chrome', [pull - 0.006, 1.48, -0.086], [pull + 0.006, 1.6, -0.068], ['n']);
                }
                mesh.box('metalPaint', [start + 0.02, 1.43, -0.28], [half - 0.02, 1.45, -0.12], ['top']);
                mesh.box('chrome', [start + 0.05, 1.24, -0.29], [half - 0.7, 1.25, -0.275]);
                for (let mug = 0; mug < 3; mug++) {
                    const x = start + 0.95 + mug * 0.11;
                    mesh.tube('chrome', [x, 1.245, -0.275], [x, 1.23, -0.25], 0.004, 4);
                    mesh.cylinder(
                        context.random.pick(['plasticWhite', 'plasticRed', 'plasticYellow'] as const),
                        [x, -0.24],
                        0.036,
                        [1.13, 1.22],
                        { segments: 9 },
                    );
                }
            });
        }
        for (let door = 0; door < Math.floor((half - start) / 0.5); door++)
            mesh.box('chrome', [start + 0.2 + door * 0.5, 0.45, 0.3], [start + 0.22 + door * 0.5, 0.7, 0.32]);
        if (fridge) {
            mesh.roundedBox(
                random.pick(['plasticWhite', 'plasticBeige', 'metalPaint'] as const),
                [-half, 0, -0.3],
                [-half + 0.58, 0.9, 0.3],
                0.02,
                1,
            );
            mesh.box('chrome', [-half + 0.5, 0.5, 0.3], [-half + 0.53, 0.75, 0.33]);
        }
        context.withDetail('base units', () => {
            const doors = Math.floor((half - start) / 0.5);
            for (let door = 0; door < doors; door++)
                raisedFrame(mesh, front, [start + door * 0.5 + 0.01, 0.1], [start + door * 0.5 + 0.49, 0.85], 0.3);
            mesh.box('metalPaint', [start, 0.9, -0.32], [half, 0.98, -0.305]);
        });
        context.withDetail('kitchenette', () => drawKitchenetteDetails(context, half, fridge, start));
        context.addSurface({ x0: start, z0: -0.3, x1: half, z1: 0.3 }, 0.9, 'counter');
        context.addBoxCollider({ x0: -half, z0: -0.32, x1: half, z1: 0.32 });
    });

/** The finer parts of an office tree, drawn only where detail allows. */
const drawOfficeTreeDetails = (context: ChunkContext, height: number, lean: number): void => {
    const { mesh } = context;
    const { random: own } = context;
    mesh.cylinder('plantPotWhite', [0, 0], 0.355, [0.43, 0.45], { segments: 12 });
    mesh.cylinder('metalDark', [0, 0], 0.31, [0, 0.015], { segments: 12 });
    for (let stone = 0; stone < 9; stone++) {
        const angle = own.range(0, Math.PI * 2);
        mesh.sphere(
            'concrete',
            [Math.cos(angle) * own.range(0.05, 0.25), 0.47, Math.sin(angle) * own.range(0.05, 0.25)],
            own.range(0.02, 0.035),
            4,
        );
    }
    for (let branch = 0; branch < 5; branch++) {
        const angle = own.range(0, Math.PI * 2);
        const rise = height * own.range(0.35, 0.6);
        const reach = own.range(0.15, 0.3);
        const tip: Vec3 = [
            lean * (rise / (height * 0.7)) + Math.cos(angle) * reach,
            rise + 0.3,
            Math.sin(angle) * reach,
        ];
        mesh.tube('bark', [lean * (rise / (height * 0.7)), rise, 0], tip, 0.014, 4);
        addLeafClump(context, 'foliageOlive', [tip[0], tip[1] + 0.05, tip[2]], {
            radii: [0.16, 0.12, 0.16],
            roughness: 0.3,
            detail: 1,
        });
    }
    for (let leaf = 0; leaf < 6; leaf++) {
        const angle = own.range(0, Math.PI * 2);
        mesh.ellipsoid(
            'leaf',
            [lean + Math.cos(angle) * 0.4, height * own.range(0.62, 0.75), Math.sin(angle) * 0.4],
            [0.1, 0.07, 0.1],
            [0, 1, 0],
            0,
            6,
        );
    }
};

/** A tall indoor tree in a big pot, the sort a lobby buys: one trunk, a head of leaves, now and then yellowed. */
export const addOfficeTree = (context: ChunkContext, placement: PropPlacement, height = 2.2): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.cylinder(random.pick(['plantPotWhite', 'metalDark', 'terracotta'] as const), [0, 0], 0.3, [0, 0.45], {
            topRadius: 0.34,
            segments: 12,
        });
        mesh.cylinder('forestFloor', [0, 0], 0.3, [0.45, 0.47], { segments: 10 });
        const lean = random.range(-0.15, 0.15);
        mesh.tube('bark', [0, 0.45, 0], [lean, height * 0.7, 0], 0.035, 5);
        const crown = random.chance(0.3) ? 'leafGold' : 'foliageOlive';
        const tufts = Array.from({ length: 5 }, (_, tuft): [Foliage, Vec3] => {
            const angle = tuft * 1.3;
            const leaves =
                tuft === 0 || crown === 'foliageOlive'
                    ? 'foliageOlive'
                    : random.pick(['foliageOlive', 'leafGold'] as const);
            const out = tuft > 0 ? 0.25 : 0;
            return [leaves, [lean + Math.cos(angle) * out, height * 0.75 + tuft * 0.06, Math.sin(angle) * out]];
        });
        const heart: Vec3 = [lean, height * 0.82, 0];
        context.withDetail('office-tree leaves', () => {
            for (const [leaves, at] of tufts)
                addLeafClump(context, leaves, at, { radii: [0.38, 0.3, 0.38], roughness: 0.3, detail: 1 }, heart);
        });
        context.withDetail('office-tree', () => drawOfficeTreeDetails(context, height, lean));
        context.addCircleCollider([0, 0], 0.34);
    });

/** The finer parts of a call bay, drawn only where detail allows. */
const drawCallBayDetails = (context: ChunkContext): void => {
    const { mesh } = context;
    for (const x of [0.28, 0.42]) mesh.sphere('rubber', [x, 0.97, -0.2], 0.03, 6);
    mesh.tube('metalDark', [0.42, 0.97, -0.2], [0.46, 0.9, -0.14], 0.004, 3);
    mesh.sphere('metalDark', [0.46, 0.9, -0.14], 0.008, 4);
    mesh.box('metalDark', [-0.2, 0.75, -0.26], [0.2, 0.78, -0.2], ['top']);
    mesh.roundedBox('plasticBeige', [-0.55, 0.755, -0.25], [-0.32, 0.79, -0.05], 0.012, 1);
    mesh.tube('plasticBeige', [-0.54, 0.8, -0.2], [-0.33, 0.8, -0.1], 0.012, 5);
    for (let key = 0; key < 6; key++)
        mesh.box(
            'plasticWhite',
            [-0.52 + (key % 3) * 0.06, 0.79, -0.22 + Math.floor(key / 3) * 0.05],
            [-0.48 + (key % 3) * 0.06, 0.795, -0.18 + Math.floor(key / 3) * 0.05],
        );
    for (const x of [-0.5, 0.5]) mesh.box('rubber', [x - 0.025, 0, -0.45], [x + 0.025, 0.012, 0.15]);
    for (const x of [-0.64, 0.64]) mesh.box('metalDark', [x - 0.012, 0.3, -0.55], [x + 0.012, 1.37, -0.5]);
    mesh.box('metalDark', [-0.55, 0.6, -0.45], [0.55, 0.63, -0.3], ['top']);
    for (const x of [-0.3, 0.2]) mesh.box('plasticYellow', [x, 1.0, -0.495], [x + 0.07, 1.07, -0.493]);
};

/** A call-centre bay: a desk with screen and headset between three fabric panels, a chair tucked in, facing +z. */
export const addCallBay = (
    context: ChunkContext,
    placement: PropPlacement,
    panel: MaterialKey = 'officeFabricPanel',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.roundedBox(
            random.pick(['laminate', 'deskOak', 'plasticWhite'] as const),
            [-0.6, 0.72, -0.5],
            [0.6, 0.75, 0.2],
            0.01,
            1,
        );
        for (const x of [-0.58, 0.55]) mesh.box('metalDark', [x, 0, -0.45], [x + 0.03, 0.72, 0.15]);
        mesh.box(panel, [-0.64, 0.3, -0.54], [0.64, 1.35, -0.5]);
        for (const x of [-0.65, 0.63]) mesh.box(panel, [x, 0.3, -0.54], [x + 0.02, 1.35, 0.35]);
        mesh.box('metalDark', [-0.66, 1.35, -0.55], [0.66, 1.37, -0.49]);
        mesh.roundedBox('metalDark', [-0.2, 0.75, -0.3], [0.2, 1.0, -0.26], 0.01, 1);
        mesh.box('screen', [-0.18, 0.78, -0.258], [0.18, 0.98, -0.254]);
        mesh.box('metalDark', [-0.04, 0.75, -0.3], [0.04, 0.82, -0.26]);
        mesh.box('plasticWhite', [-0.18, 0.75, -0.08], [0.18, 0.765, 0.02]);
        mesh.tube('metalDark', [0.35, 0.75, -0.2], [0.35, 0.95, -0.2], 0.01, 3);
        mesh.torus('metalDark', [0.35, 0.97, -0.2], 0.07, 0.008, { axis: 'z' });
        if (random.chance(0.35))
            mesh.box(random.pick(['plasticYellow', 'plasticRed'] as const), [-0.5, 1.2, -0.495], [-0.4, 1.3, -0.49]);
        context.withDetail('call-bay', () => drawCallBayDetails(context));
        context.addSurface({ x0: 0.1, z0: -0.4, x1: 0.55, z1: 0.15 }, 0.75, 'desk');
        context.addBoxCollider({ x0: -0.66, z0: -0.56, x1: 0.66, z1: 0.22 });
        addOfficeChair(
            context,
            { position: [random.range(-0.1, 0.1), 0.65], turns: 0, pose: { yaw: random.range(-0.5, 0.5) } },
            'task',
        );
    });
