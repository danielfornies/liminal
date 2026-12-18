import { paintingMaterials } from '../../materials/catalog/artMaterials';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { PaintingSubject } from '../../materials/textures/paintingTexture';
import { paintingAspect } from '../../materials/textures/paintingTexture';
import type { SeededRandom } from '../../shared/random';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { MeshBatcher } from '../MeshBatcher';
import { type Decay, decayKinds, drawDecayed } from '../sculpt/degenerate';
import {
    capsule,
    displace,
    ellipsoid,
    intersect,
    roundBox,
    roundCone,
    type Solid,
    shell,
    smoothUnion,
    subtract,
    valueNoise,
    warp,
} from '../sculpt/sdf';
import { drawFigure, type FigurePose, type FigureStyle } from './figures';

/**
 * Sculpture and painting: statues on plinths, busts, heads and hands at a giant's scale, abstract forms,
 * and the plain things of a life cast in plaster. Each faces +z in its frame.
 */

/** A moulded square plinth `half` wide each way and `height` tall. Returns its top. */
export const drawPlinth = (mesh: MeshBatcher, material: MaterialKey, half: number, height: number): number => {
    mesh.roundedBox(material, [-half - 0.05, 0, -half - 0.05], [half + 0.05, 0.12, half + 0.05], 0.02, 1);
    mesh.box(material, [-half, 0.12, -half], [half, height - 0.1, half], ['bottom', 'top']);
    mesh.roundedBox(material, [-half - 0.04, height - 0.1, -half - 0.04], [half + 0.04, height, half + 0.04], 0.02, 1);
    return height;
};

/** A plinth with a statue of a person on it, `scale` times life size. */
export const addStatue = (
    context: ChunkContext,
    placement: PropPlacement,
    options: {
        pose: FigurePose;
        material: MaterialKey;
        style?: FigureStyle;
        decay?: Decay;
        plinth?: MaterialKey;
        plinthHeight?: number;
        scale?: number;
    },
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const scale = options.scale ?? 1;
        const half = 0.38 * scale;
        const top = options.plinth ? drawPlinth(mesh, options.plinth, half, options.plinthHeight ?? 0.9) : 0;
        mesh.withFrame(
            { position: [0, 0], turns: 0, pose: { scale } },
            () => drawFigure(mesh, options.pose, options.material, options.style, options.decay),
            top,
        );
        context.addBoxCollider({ x0: -half - 0.05, z0: -half - 0.05, x1: half + 0.05, z1: half + 0.05 });
    });

/**
 * A head 1.07 tall from the base of its neck to its crown, facing +z: a calm face with its eyes closed,
 * brow and cheekbones, lips shut, hair worn into soft curls, and a broken stump of neck.
 */
const headSolid = (): Solid => {
    const features = smoothUnion(
        0.1,
        ellipsoid([0, 0.6, -0.03], [0.37, 0.47, 0.43]),
        ellipsoid([0, 0.42, 0.1], [0.29, 0.36, 0.32]),
        ellipsoid([0, 0.27, 0.12], [0.23, 0.17, 0.27]),
        ellipsoid([0, 0.2, 0.29], [0.11, 0.085, 0.09]),
        roundCone([0, -0.1, -0.02], [0, 0.32, -0.04], 0.21, 0.19),
        ...[-1, 1].flatMap((side) => [
            ellipsoid([side * 0.19, 0.44, 0.27], [0.11, 0.075, 0.09]),
            ellipsoid([side * 0.37, 0.5, 0.0], [0.04, 0.12, 0.075], [0, 1, -0.15]),
        ]),
    );
    const brow = smoothUnion(0.06, features, capsule([-0.19, 0.625, 0.36], [0.19, 0.625, 0.36], 0.045));
    const sockets = [-1, 1].reduce(
        (solid, side) => subtract(solid, ellipsoid([side * 0.135, 0.55, 0.43], [0.085, 0.05, 0.07]), 0.05),
        brow,
    );
    const face = smoothUnion(
        0.025,
        sockets,
        ...[-1, 1].map((side) => ellipsoid([side * 0.135, 0.548, 0.375], [0.072, 0.038, 0.05], [0, 1, 0], 0)),
        roundCone([0, 0.6, 0.42], [0, 0.43, 0.5], 0.032, 0.048),
        ellipsoid([0, 0.405, 0.455], [0.068, 0.038, 0.05]),
        ellipsoid([0, 0.322, 0.425], [0.1, 0.024, 0.05]),
        ellipsoid([0, 0.287, 0.415], [0.084, 0.027, 0.048]),
    );
    const lips = subtract(face, capsule([-0.085, 0.305, 0.47], [0.085, 0.305, 0.47], 0.007), 0.01);
    // Hair over the crown and the back of the head, worn into soft curls.
    const haired = displace(
        lips,
        (x, y, z) => {
            const cover = Math.min(1, Math.max(0, (y - 0.62) * 6 + Math.max(0, -z) * 4));
            return cover * (0.012 + 0.014 * valueNoise(x * 16, y * 16, z * 16));
        },
        0.03,
    );
    return subtract(haired, roundBox([0, -0.56, 0], [1, 0.5, 1]));
};

/** What became of a colossal head: whole, cut in two and parted, a hollow mask, or a face on either side. */
export type HeadForm = 'whole' | 'split' | 'mask' | 'janus';

/** A head in `form`, from {@link headSolid}. */
const formedHead = (form: HeadForm): Solid => {
    const head = headSolid();
    switch (form) {
        case 'whole':
            return head;
        case 'split': {
            // Sliced down the middle and the halves drawn apart, the cut faces flat as glass.
            const gap = 0.09;
            return {
                field: (x, y, z) =>
                    Math.min(
                        Math.max(head.field(x + gap, y, z), x + gap),
                        Math.max(head.field(x - gap, y, z), gap - x),
                    ),
                bounds: [
                    [head.bounds[0][0] - gap, head.bounds[0][1], head.bounds[0][2]],
                    [head.bounds[1][0] + gap, head.bounds[1][1], head.bounds[1][2]],
                ],
            };
        }
        case 'mask':
            // Only the front of the face, a hand's breadth thick, hollow behind.
            return intersect(shell(head, 0.07), roundBox([0, 0.5, 0.55], [0.6, 0.7, 0.55]));
        case 'janus':
            // The same face looking both ways.
            return { field: (x, y, z) => head.field(x, y, Math.abs(z) + 0.02), bounds: head.bounds };
    }
};

const drawHead = (mesh: MeshBatcher, material: MaterialKey, form: HeadForm = 'whole', decay?: Decay): void =>
    drawDecayed(mesh, material, `head:${form}`, mesh.frameScale > 3 ? 0.034 : 0.044, () => formedHead(form), decay);

/** A decay for a colossal head: up from the cheekbones, or across from one side, drawn from `random`. */
export const headDecay = (random: SeededRandom): Decay => {
    const kind = random.pick(decayKinds);
    const seed = random.integer(0, 3);
    return random.chance(0.5)
        ? { kind, seed, from: 0.4, to: 1.05, axis: [0, 1, 0] }
        : { kind, seed, from: -0.15, to: 0.42, axis: [random.chance(0.5) ? 1 : -1, 0, 0] };
};

/** How a colossal head lies where it was left. */
export type HeadAttitude = 'upright' | 'onSide' | 'faceUp' | 'sunken';

/**
 * A head `height` metres tall from a statue too large for any room, upright on its broken neck, fallen on
 * its side, lying face up, or sunk to the lips in the floor.
 */
export const addColossalHead = (
    context: ChunkContext,
    placement: PropPlacement,
    options: { height: number; material: MaterialKey; attitude: HeadAttitude; form?: HeadForm; decay?: Decay },
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const s = options.height;
        const draw = () => drawHead(mesh, options.material, options.form, options.decay);
        switch (options.attitude) {
            case 'upright':
                mesh.withFrame({ position: [0, 0], turns: 0, pose: { scale: s } }, draw, 0.05 * s);
                break;
            case 'sunken':
                mesh.withFrame({ position: [0, 0], turns: 0, pose: { scale: s } }, draw, -0.3 * s);
                break;
            case 'onSide':
                mesh.withFrame(
                    { position: [0.56 * s, 0], turns: 0, pose: { scale: s, roll: Math.PI / 2 } },
                    draw,
                    0.37 * s,
                );
                break;
            case 'faceUp':
                mesh.withFrame(
                    { position: [0, 0.6 * s], turns: 0, pose: { scale: s, pitch: -Math.PI / 2 } },
                    draw,
                    0.4 * s,
                );
                break;
        }
        context.addCircleCollider([0, 0], 0.5 * s);
    });

/** What a giant hand does. */
export type HandGesture = 'reaching' | 'grasping' | 'offering' | 'pointing';

/**
 * A finger from its knuckle at `base` along its three joints, leaning `spread` radians out from straight up
 * and curling towards the palm (+z) by `curl` at each joint, tapering to its tip.
 */
const fingerSolid = (
    base: Vec3,
    lengths: Vec3,
    { curl, spread, thickness }: { curl: number; spread: number; thickness: number },
): Solid => {
    const segments: Solid[] = [];
    let point = base;
    let angle = 0;
    lengths.forEach((length, joint) => {
        angle += curl * (joint === 0 ? 0.55 : 1);
        const up = Math.cos(angle) * length;
        const next: Vec3 = [
            point[0] + Math.sin(spread) * up,
            point[1] + Math.cos(spread) * up,
            point[2] + Math.sin(angle) * length,
        ];
        const radius = thickness * (1 - joint * 0.1);
        segments.push(roundCone(point, next, radius, radius * (joint === 2 ? 0.8 : 0.9)));
        point = next;
    });
    return smoothUnion(0.012, ...segments);
};

/** How far each gesture curls the fingers at each joint. */
const fingerCurls: Record<HandGesture, number> = { reaching: 0.12, grasping: 0.95, offering: 0.25, pointing: 1.05 };

/** A hand from the wrist at its origin, fingers up along +y, palm facing +z, about 0.8 long. */
const handSolid = (gesture: HandGesture): Solid => {
    // Little finger to index finger; the thumb is on the +x side.
    const fingers = (
        [
            [-0.115, 0.78],
            [-0.038, 0.96],
            [0.04, 1],
            [0.118, 0.92],
        ] as Vec2[]
    ).map(([x, length], index) =>
        fingerSolid([x, 0.36, 0.0], [0.17 * length, 0.12 * length, 0.09 * length], {
            curl: gesture === 'pointing' && index === 3 ? 0.04 : fingerCurls[gesture] * (1 + (index % 2) * 0.12),
            spread: (index - 1.5) * 0.07,
            thickness: 0.036,
        }),
    );
    const thumbCurl = gesture === 'grasping' || gesture === 'pointing' ? 0.85 : 0.25;
    return smoothUnion(
        0.03,
        roundCone([0, -0.1, -0.005], [0, 0.04, 0], 0.12, 0.11),
        roundBox([0, 0.21, 0], [0.155, 0.17, 0.05], 0.045),
        ellipsoid([0.1, 0.12, 0.035], [0.07, 0.13, 0.055], [0.3, 1, 0.2]),
        ...fingers,
        fingerSolid([0.15, 0.12, 0.03], [0.13, 0.1, 0.08], { curl: thumbCurl, spread: 0.75, thickness: 0.042 }),
    );
};

/** How high the wrist of a giant hand stands above the floor, in the hand's own size. */
const wristHeight = 0.42;

/** The hand tipped back by `pitch` at the wrist, on a forearm rising straight out of the floor. */
const giantHandSolid = (gesture: HandGesture, pitch: number): Solid => {
    const hand = handSolid(gesture);
    const [c, s] = [Math.cos(pitch), Math.sin(pitch)];
    const corners = hand.bounds.flatMap(([x0, y0, z0], index, [, [x1, y1, z1]]) =>
        index ? [] : [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [z0, z1].map((z): Vec3 => [x, y, z]))),
    );
    const turned = corners.map(([x, y, z]): Vec3 => [x, y * c - z * s + wristHeight, y * s + z * c]);
    const tipped = warp(
        hand,
        ([x, y, z]) => {
            const dy = y - wristHeight;
            return [x, dy * c + z * s, -dy * s + z * c];
        },
        [
            [0, 1, 2].map((axis) => Math.min(...turned.map((point) => point[axis]))) as Vec3,
            [0, 1, 2].map((axis) => Math.max(...turned.map((point) => point[axis]))) as Vec3,
        ],
    );
    const arm = roundCone([0, -0.2, -0.01], [0, wristHeight, 0], 0.16, 0.122);
    return subtract(smoothUnion(0.05, arm, tipped), roundBox([0, -0.55, 0], [1, 0.5, 1]));
};

/**
 * A hand `height` metres tall rising out of the floor at the wrist: reaching up, clutching at nothing,
 * pointing, or held out palm up with something small left on it.
 */
export const addGiantHand = (
    context: ChunkContext,
    placement: PropPlacement,
    options: { height: number; material: MaterialKey; gesture: HandGesture; holding?: 'chair' | 'sphere' | 'house' },
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const s = options.height / 1.3;
        const pitch = options.gesture === 'offering' ? -1.2 : 0;
        mesh.withFrame({ position: [0, 0], turns: 0, pose: { scale: s } }, () => {
            mesh.sculpture(options.material, `hand:${options.gesture}`, s > 2.5 ? 0.026 : 0.032, () =>
                giantHandSolid(options.gesture, pitch),
            );
            if (options.gesture !== 'offering' || !options.holding) return;
            const holding = options.holding;
            mesh.withFrame(
                { position: [0, 0], turns: 0, pose: { pitch } },
                () =>
                    mesh.withFrame(
                        { position: [0, 0.07], turns: 0, pose: { pitch: -pitch } },
                        () => drawHeld(context, holding, 1 / s),
                        0.26,
                    ),
                wristHeight,
            );
        });
        context.addCircleCollider([0, 0], 0.2 * s);
    });

/** What an offered hand holds: an ordinary chair, a ball, a little house, at their own size whatever the hand's. */
const drawHeld = (context: ChunkContext, thing: 'chair' | 'sphere' | 'house', scale: number): void => {
    const { mesh } = context;
    if (thing === 'sphere') {
        mesh.sphere('chrome', [0, 0.25 * scale, 0], 0.25 * scale, 16);
        return;
    }
    if (thing === 'chair') {
        mesh.withFrame({ position: [0, 0], turns: 0, pose: { scale } }, () => drawChairShape(mesh, 'teak'), 0);
        return;
    }
    mesh.withFrame(
        { position: [0, 0], turns: 0, pose: { scale: scale * 0.3 } },
        () => drawHouseShape(mesh, 'plasterCast', 'litWindow'),
        0,
    );
};

/** The look of a plain chair, without a collider, for scenes where it cannot be bumped into. */
const drawChairShape = (mesh: MeshBatcher, material: MaterialKey): void => {
    for (const [x, z] of [
        [-0.19, -0.19],
        [0.19, -0.19],
        [-0.19, 0.19],
        [0.19, 0.19],
    ])
        mesh.box(material, [x - 0.02, 0, z - 0.02], [x + 0.02, 0.44, z + 0.02]);
    mesh.roundedBox(material, [-0.23, 0.43, -0.23], [0.23, 0.47, 0.23], 0.012, 1);
    for (const x of [-0.19, 0.19]) mesh.box(material, [x - 0.02, 0.47, -0.23], [x + 0.02, 0.95, -0.19]);
    mesh.roundedBox(material, [-0.22, 0.78, -0.235], [0.22, 0.94, -0.195], 0.012, 1);
};

/** A small gabled house a metre wide, its door at +z, a window lit in `window`. */
const drawHouseShape = (mesh: MeshBatcher, material: MaterialKey, window: MaterialKey): void => {
    mesh.box(material, [-0.5, 0, -0.4], [0.5, 0.65, 0.4], ['bottom']);
    mesh.extrudeSide(
        material,
        [
            [-0.47, 0.63],
            [0.47, 0.63],
            [0, 1.05],
        ],
        [-0.55, 0.55],
        0.01,
    );
    mesh.box('metalDark', [-0.08, 0, 0.4], [0.08, 0.3, 0.405], ['n']);
    mesh.box(window, [0.18, 0.32, 0.4], [0.36, 0.5, 0.405], ['n']);
    mesh.box('metalDark', [-0.36, 0.32, 0.4], [-0.18, 0.5, 0.405], ['n']);
    mesh.box(material, [0.22, 0.85, -0.1], [0.34, 1.12, 0.02]);
};

/** A slab of black stone, proportioned one by four by nine, standing on end. */
export const addMonolith = (
    context: ChunkContext,
    placement: PropPlacement,
    height: number,
    material: MaterialKey = 'obsidian',
): void =>
    context.withFrame(placement, () => {
        const [width, depth] = [height * (4 / 9), height / 9];
        context.mesh.box(material, [-width / 2, 0, -depth / 2], [width / 2, height, depth / 2], ['bottom']);
        context.addBoxCollider({ x0: -width / 2, z0: -depth / 2, x1: width / 2, z1: depth / 2 });
    });

/** A ring standing on its edge, `diameter` across, big enough to walk through, on two low blocks. */
export const addStandingRing = (
    context: ChunkContext,
    placement: PropPlacement,
    diameter: number,
    material: MaterialKey = 'bronze',
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const radius = diameter / 2;
        const tube = Math.max(0.08, diameter * 0.05);
        mesh.torus(material, [0, radius + 0.05, 0], radius, tube, { axis: 'z' });
        for (const side of [-1, 1]) {
            const x = side * radius * 0.42;
            mesh.roundedBox('basalt', [x - 0.25, 0, -0.25], [x + 0.25, 0.22, 0.25], 0.03, 1);
            context.addCircleCollider([x, 0], 0.32);
        }
    });

/** An egg the size of a person or larger, on a low ring of stone. */
export const addGiantEgg = (
    context: ChunkContext,
    placement: PropPlacement,
    height: number,
    material: MaterialKey = 'marbleStatuary',
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const radius = height * 0.36;
        mesh.cylinder('basalt', [0, 0], radius * 0.7, [0, 0.12], { segments: 20 });
        mesh.ellipsoid(material, [0, height * 0.5 + 0.08, 0], [radius, height * 0.5, radius], [0, 1, 0], 0, 20);
        context.addCircleCollider([0, 0], radius);
    });

/** Flat stones balanced one on another, each a little smaller and askew, as high as `height`. */
export const addCairn = (
    context: ChunkContext,
    placement: PropPlacement,
    height: number,
    material: MaterialKey = 'basalt',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        let y = 0;
        let radius = Math.max(0.25, height / 6);
        for (let stone = 0; stone < 14 && y < height; stone++) {
            const thick = radius * random.range(0.45, 0.7);
            mesh.ellipsoid(
                material,
                [random.range(-0.04, 0.04) * radius, y + thick / 2, random.range(-0.04, 0.04) * radius],
                [radius, thick / 2, radius * random.range(0.75, 1)],
                [random.range(-0.08, 0.08), 1, random.range(-0.08, 0.08)],
                random.range(0, Math.PI),
                12,
            );
            y += thick * 0.9;
            radius *= random.range(0.9, 0.96);
        }
        context.addCircleCollider([0, 0], Math.max(0.25, height / 6));
    });

/** Kitchen chairs stacked one on another, each turned and tipped, up to `height`. */
export const addChairTower = (
    context: ChunkContext,
    placement: PropPlacement,
    height: number,
    material: MaterialKey = 'teak',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        let y = 0;
        let level = 0;
        for (let chair = 0; chair < 16 && y + 0.95 < height; chair++) {
            const pose = {
                yaw: random.range(-Math.PI, Math.PI),
                pitch: level ? random.range(-0.35, 0.35) : 0,
                roll: level ? random.range(-0.5, 0.5) + (level % 3 === 2 ? Math.PI : 0) : 0,
            };
            const lift = pose.roll > 2 ? 0.95 : 0;
            mesh.withFrame(
                { position: [random.range(-0.08, 0.08), random.range(-0.08, 0.08)], turns: 0, pose },
                () => drawChairShape(mesh, material),
                y + lift,
            );
            y += random.range(0.42, 0.62);
            level++;
        }
        context.addCircleCollider([0, 0], 0.45);
    });

/**
 * A body lying propped on one elbow, worn down to its masses the way water wears a stone: the swell of the
 * legs drawn up, the torso, a small head, and a hole through the middle where the light comes through.
 * 2.4 long, its head towards -x.
 */
const recliningSolid = (): Solid =>
    subtract(
        smoothUnion(
            0.16,
            roundCone([0.15, 0.36, 0], [0.75, 0.68, 0.02], 0.3, 0.24),
            roundCone([0.75, 0.68, 0.02], [1.12, 0.26, 0.05], 0.24, 0.17),
            roundCone([-0.05, 0.4, 0], [-0.62, 0.82, -0.02], 0.36, 0.28),
            roundCone([-0.62, 0.85, 0.18], [-0.86, 0.26, 0.24], 0.11, 0.14),
            ellipsoid([-0.9, 1.22, 0.02], [0.14, 0.18, 0.15], [0.35, 1, 0]),
        ),
        capsule([-0.3, 0.62, -0.6], [-0.26, 0.58, 0.6], 0.14),
        0.09,
    );

/** Something reclining, worn smooth: a body lying propped on its elbow with a hole through it, on a low base. */
export const addRecliningForm = (
    context: ChunkContext,
    placement: PropPlacement,
    length: number,
    material: MaterialKey = 'bronze',
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const s = length / 2.4;
        mesh.roundedBox('basalt', [-1.3 * s, 0, -0.5 * s], [1.3 * s, 0.15 * s, 0.5 * s], 0.03, 1);
        mesh.withFrame(
            { position: [0, 0], turns: 0, pose: { scale: s } },
            () =>
                mesh.sculpture(material, 'reclining', 0.05, () =>
                    subtract(recliningSolid(), roundBox([0, -0.4, 0], [2, 0.5, 2])),
                ),
            0.05 * s,
        );
        context.addBoxCollider({ x0: -1.3 * s, z0: -0.5 * s, x1: 1.3 * s, z1: 0.5 * s });
    });

/** A rocking horse on curved rockers, its head at +z. */
export const addRockingHorse = (
    context: ChunkContext,
    placement: PropPlacement,
    material: MaterialKey = 'woodPanel',
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        for (const x of [-0.17, 0.17])
            mesh.torus(material, [x, 1.15, 0], 1.12, 0.022, { axis: 'x', arc: 0.85, turn: -Math.PI / 2 - 0.425 });
        for (const z of [-0.3, 0.3]) mesh.box(material, [-0.18, 0.05, z - 0.02], [0.18, 0.08, z + 0.02]);
        for (const [x, z] of [
            [-0.1, -0.28],
            [0.1, -0.28],
            [-0.1, 0.28],
            [0.1, 0.28],
        ] as Vec2[])
            mesh.taperedTube(material, [x, 0.08, z], [x * 0.8, 0.48, z * 0.75], [0.025, 0.035], 6);
        mesh.ellipsoid(material, [0, 0.56, 0], [0.13, 0.12, 0.34], [0, 1, 0], 0, 12);
        mesh.taperedTube(material, [0, 0.6, 0.26], [0, 0.85, 0.36], [0.07, 0.055], 8);
        mesh.ellipsoid(material, [0, 0.88, 0.44], [0.055, 0.06, 0.13], [0, 1, 0], 0, 8);
        for (const x of [-0.03, 0.03])
            mesh.ellipsoid(material, [x, 0.97, 0.36], [0.012, 0.04, 0.02], [0, 1, -0.2], 0, 5);
        mesh.box('rubber', [-0.012, 0.66, 0.2], [0.012, 0.94, 0.34]);
        mesh.taperedTube('rubber', [0, 0.58, -0.32], [0, 0.35, -0.42], [0.04, 0.015], 6);
        mesh.roundedBox('velvet', [-0.13, 0.66, -0.12], [0.13, 0.7, 0.1], 0.015, 1);
        context.addBoxCollider({ x0: -0.22, z0: -0.55, x1: 0.22, z1: 0.6 });
    });

/** A high old perambulator on four spoked wheels, its hood up at -z and its handle at +z. */
export const addPram = (context: ChunkContext, placement: PropPlacement, material: MaterialKey = 'fabricDark'): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const metal = material === 'plasterCast' ? material : 'chrome';
        for (const x of [-0.24, 0.24])
            for (const z of [-0.3, 0.3]) {
                mesh.torus(metal, [x, 0.2, z], 0.18, 0.012, { axis: 'x' });
                mesh.cylinder(metal, [x, z], 0.015, [0.19, 0.21], { segments: 6 });
                for (let spoke = 0; spoke < 4; spoke++) {
                    const angle = (spoke / 4) * Math.PI;
                    mesh.tube(
                        metal,
                        [x, 0.2 - Math.sin(angle) * 0.17, z - Math.cos(angle) * 0.17],
                        [x, 0.2 + Math.sin(angle) * 0.17, z + Math.cos(angle) * 0.17],
                        0.005,
                        4,
                    );
                }
            }
        for (const x of [-0.24, 0.24]) mesh.tube(metal, [x, 0.2, -0.3], [x, 0.2, 0.3], 0.01, 5);
        for (const z of [-0.3, 0.3]) mesh.tube(metal, [-0.24, 0.2, z], [0.24, 0.2, z], 0.01, 5);
        mesh.shapedLathe(
            material,
            [0, 0.42, 0],
            [
                [0, 0],
                [0.2, 0.02],
                [0.3, 0.12],
                [0.33, 0.3],
                [0.3, 0.32],
                [0, 0.3],
            ],
            { scale: [0.75, 1, 1.35], segments: 16 },
        );
        mesh.ellipsoid(material, [0, 0.72, -0.24], [0.24, 0.24, 0.2], [0, 1, -0.4], 0, 10);
        mesh.tube(metal, [-0.18, 0.55, 0.3], [-0.2, 1.0, 0.6], 0.012, 5);
        mesh.tube(metal, [0.18, 0.55, 0.3], [0.2, 1.0, 0.6], 0.012, 5);
        mesh.tube(material === 'plasterCast' ? material : 'rubber', [-0.22, 1.0, 0.6], [0.22, 1.0, 0.6], 0.02, 6, true);
        context.addBoxCollider({ x0: -0.3, z0: -0.5, x1: 0.3, z1: 0.62 });
    });

/** A child's tricycle, its front wheel at +z. */
export const addTricycle = (
    context: ChunkContext,
    placement: PropPlacement,
    material: MaterialKey = 'plasticRed',
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const tyre = material === 'plasterCast' ? material : 'rubber';
        mesh.torus(tyre, [0, 0.22, 0.28], 0.2, 0.025, { axis: 'x' });
        for (const x of [-0.2, 0.2]) mesh.torus(tyre, [x, 0.13, -0.18], 0.12, 0.02, { axis: 'x' });
        mesh.tube(material, [-0.2, 0.13, -0.18], [0.2, 0.13, -0.18], 0.014, 6);
        mesh.tube(material, [0, 0.13, -0.18], [0, 0.42, 0.2], 0.02, 6);
        mesh.tube(material, [0, 0.22, 0.28], [0, 0.6, 0.2], 0.018, 6);
        mesh.tube(material, [-0.18, 0.6, 0.2], [0.18, 0.6, 0.2], 0.014, 6);
        mesh.roundedBox(
            material === 'plasterCast' ? material : 'rubber',
            [-0.09, 0.4, -0.08],
            [0.09, 0.44, 0.08],
            0.02,
            1,
        );
        context.addCircleCollider([0, 0.05], 0.32);
    });

/** A doll's house on a low table: two storeys of rooms behind a gabled front, one window lit. */
export const addDollhouse = (
    context: ChunkContext,
    placement: PropPlacement,
    material: MaterialKey = 'plasterWall',
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.roundedBox('teak', [-0.55, 0.52, -0.4], [0.55, 0.56, 0.4], 0.01, 1);
        for (const [x, z] of [
            [-0.5, -0.35],
            [0.5, -0.35],
            [-0.5, 0.35],
            [0.5, 0.35],
        ])
            mesh.box('teak', [x - 0.025, 0, z - 0.025], [x + 0.025, 0.52, z + 0.025]);
        mesh.withFrame(
            { position: [0, 0], turns: 0, pose: { scale: 0.85 } },
            () => drawHouseShape(mesh, material, 'bulbWarm'),
            0.56,
        );
        context.addBoxCollider({ x0: -0.56, z0: -0.41, x1: 0.56, z1: 0.41 });
    });

/** A canvas `width` wide showing `subject` in a frame, hanging with its bottom at `bottom`, facing +z. */
export const drawPainting = (
    mesh: MeshBatcher,
    subject: PaintingSubject,
    width: number,
    bottom: number,
    frame: MaterialKey = 'gold',
): number => {
    const height = width / paintingAspect[subject];
    const half = width / 2;
    const top = bottom + height;
    mesh.quad(
        paintingMaterials[subject],
        [
            [-half, bottom, 0.035],
            [half, bottom, 0.035],
            [half, top, 0.035],
            [-half, top, 0.035],
        ],
        [0, 0, 1],
        [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
        ],
    );
    const trim = Math.max(0.05, width * 0.06);
    mesh.box('metalDark', [-half, bottom, 0], [half, top, 0.03], ['s']);
    mesh.roundedBox(frame, [-half - trim, bottom - trim, 0], [-half, top + trim, 0.06], 0.01, 1);
    mesh.roundedBox(frame, [half, bottom - trim, 0], [half + trim, top + trim, 0.06], 0.01, 1);
    mesh.roundedBox(frame, [-half, top, 0], [half, top + trim, 0.06], 0.01, 1);
    mesh.roundedBox(frame, [-half, bottom - trim, 0], [half, bottom, 0.06], 0.01, 1);
    return height;
};

/** A framed painting standing on a painter's easel, facing +z. */
export const addEasel = (context: ChunkContext, placement: PropPlacement, subject: PaintingSubject): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        for (const x of [-0.32, 0.32]) mesh.tube('teak', [x, 0, 0.12], [x * 0.25, 1.85, -0.02], 0.022, 6);
        mesh.tube('teak', [0, 0, -0.6], [0, 1.75, -0.04], 0.02, 6);
        mesh.box('teak', [-0.42, 0.78, 0.04], [0.42, 0.82, 0.14]);
        mesh.withFrame(
            { position: [0, 0.05], turns: 0, pose: { pitch: -0.12 } },
            () => drawPainting(mesh, subject, 0.8, 0, 'teak'),
            0.82,
        );
        context.addCircleCollider([0, -0.1], 0.45);
    });
