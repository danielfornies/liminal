import type { MaterialKey } from '../../materials/materialCatalog';
import type { SeededRandom } from '../../shared/random';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { raisedFrame } from '../elements/fixings';
import { addGlow } from '../elements/lighting';
import type { MeshBatcher } from '../MeshBatcher';

/** A candle's flame is the only light a gallery of the dead is given, and most have burned out. */
const flame = { kind: 'fire' } as const;

/** How far a candle's light reaches before the rock stops it: dim, so a lit niche lights only itself. */
const candleCandela = 2.4;

/**
 * A candle at `at` in the current frame: a stub of wax, and if it is lit a flame and the light that goes
 * with it. A dead one keeps its blackened wick.
 */
export const drawCandle = (context: ChunkContext, [x, y, z]: Vec3, lit: boolean, height = 0.12): void => {
    const { mesh } = context;
    mesh.cylinder('candleWax', [x, z], 0.015, [y, y + height], { segments: 5 });
    if (!lit) {
        mesh.tube('inkBlack', [x, y + height, z], [x + 0.002, y + height + 0.018, z], 0.002, 3);
        return;
    }
    addGlow(
        context,
        'candleFlame',
        { behavior: flame, lightPosition: [x, y + height + 0.12, z], candela: candleCandela },
        (slot) => mesh.ellipsoid(slot, [x, y + height + 0.025, z], [0.008, 0.024, 0.008], [0, 1, 0], 0, 4),
    );
};

/**
 * A stone bracket jutting from the wall at the height of a hand, a candle or three burning on it, and the
 * wax run down its face. Faces +z with the wall behind it.
 */
export const addCandleLedge = (context: ChunkContext, placement: PropPlacement, lit: boolean, height = 1.4): void =>
    context.withFrame(placement, () => {
        const { random } = context;
        context.withDetail('corbel', () => drawCorbel(context, height));
        const count = random.integer(1, 3);
        const feet: Vec3[] = [];
        // Only one of a ledge's candles lights the place, since the rest stand in its glow.
        for (let candle = 0; candle < count; candle++) {
            const foot: Vec3 = [(candle - (count - 1) / 2) * 0.1, height, 0.1 + random.range(-0.03, 0.03)];
            drawCandle(context, foot, lit && candle === 0, random.range(0.04, 0.2));
            feet.push(foot);
        }
        context.withDetail('wax', () => drawRunWax(context, feet, height));
    });

/** The stone of a candle ledge: a slab with a rounded lip, carried on corbel courses stepping back into the wall. */
const drawCorbel = ({ mesh }: ChunkContext, height: number): void => {
    mesh.roundedBox('cryptStone', [-0.18, height - 0.06, 0], [0.18, height, 0.2], 0.012, 1);
    mesh.tube('cryptStone', [-0.16, height - 0.07, 0.165], [0.16, height - 0.07, 0.165], 0.022, 8, true);
    for (const [half, top, bottom, depth] of [
        [0.13, 0.07, 0.11, 0.15],
        [0.1, 0.11, 0.16, 0.1],
        [0.07, 0.16, 0.22, 0.06],
    ] as const)
        mesh.roundedBox('cryptStone', [-half, height - bottom, 0], [half, height - top, depth], 0.01, 1);
};

/** Wax pooled round the feet of candles burnt down on a ledge, and run over its edge in tears that set as they fell. */
const drawRunWax = (context: ChunkContext, feet: readonly Vec3[], height: number): void => {
    const { mesh, random } = context;
    for (const [x, y, z] of feet) {
        mesh.ellipsoid('candleWax', [x, y, z], [0.04, 0.006, 0.035], [0, 1, 0], random.range(0, 3), 8);
        const drips = random.integer(0, 2);
        for (let drip = 0; drip < drips; drip++) {
            const length = random.range(0.03, 0.12);
            const along = x + random.range(-0.04, 0.04);
            mesh.ellipsoid(
                'candleWax',
                [along, height - length / 2, 0.203],
                [0.008, length / 2, 0.005],
                [0, 1, 0],
                0,
                5,
            );
        }
    }
};

/** A skull at `at`, turned by `yaw` and tipped `tilt` forwards: cranium, jaw, and two dark sockets. */
export const drawSkull = (mesh: MeshBatcher, [x, y, z]: Vec3, yaw: number, scale = 1, tilt = 0): void => {
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    const at = (dx: number, dy: number, dz: number): Vec3 => [
        x + (dx * cos + dz * sin) * scale,
        y + dy * scale,
        z + (-dx * sin + dz * cos) * scale,
    ];
    const lean: Vec3 = [Math.sin(yaw) * Math.sin(tilt), Math.cos(tilt), Math.cos(yaw) * Math.sin(tilt)];
    mesh.ellipsoid('bone', at(0, 0.1, 0), [0.075 * scale, 0.085 * scale, 0.09 * scale], lean, yaw, 6);
    mesh.ellipsoid('bone', at(0, 0.035, 0.04), [0.05 * scale, 0.035 * scale, 0.05 * scale], [0, 1, 0], yaw, 5);
    for (const side of [-1, 1])
        mesh.ellipsoid(
            'inkBlack',
            at(side * 0.035, 0.105, 0.075),
            [0.018 * scale, 0.02 * scale, 0.012 * scale],
            [0, 1, 0],
            yaw,
            4,
        );

    if (!mesh.showsFineParts) return;

    mesh.withoutHolding(() => {
        mesh.orientedBox('inkBlack', at(0, 0.072, 0.087), [0.014 * scale, 0.022 * scale, 0.012 * scale], [0, yaw, 0]);
        mesh.orientedBox('inkBlack', at(0, 0.032, 0.0885), [0.05 * scale, 0.004 * scale, 0.006 * scale], [0, yaw, 0]);
        for (const tooth of [-0.018, -0.006, 0.006, 0.018])
            mesh.orientedBox(
                'bone',
                at(tooth, 0.036, 0.0885),
                [0.009 * scale, 0.018 * scale, 0.008 * scale],
                [0, yaw, 0],
            );
    });
};

/** A long bone from `from` to `to`, knuckled at both ends. */
export const drawLongBone = (mesh: MeshBatcher, from: Vec3, to: Vec3, radius = 0.014): void => {
    mesh.tube('bone', from, to, radius, 4, true);
    for (const end of [from, to]) mesh.sphere('bone', end, radius * 1.7, 4);
};

/** `count` long bones lying across one another round `centre`, in a spill `radius` wide on the floor. */
const scatterBones = (
    context: ChunkContext,
    centre: Vec2,
    radius: number,
    count: number,
    [low, high]: Vec2 = [0.2, 0.42],
): void => {
    const { mesh, random } = context;
    for (let bone = 0; bone < count; bone++) {
        const angle = random.range(0, Math.PI * 2);
        const reach = random.range(0, radius);
        const [x, z] = [centre[0] + Math.cos(angle) * reach, centre[1] + Math.sin(angle) * reach];
        const heading = random.range(0, Math.PI);
        const length = random.range(low, high) / 2;
        const y = 0.02 + random.range(0, 0.06) * (1 - reach / radius);
        drawLongBone(
            mesh,
            [x - Math.cos(heading) * length, y, z - Math.sin(heading) * length],
            [x + Math.cos(heading) * length, y + random.range(0, 0.05), z + Math.sin(heading) * length],
        );
    }
};

/** Bones and skulls fallen in a heap on the floor, `radius` wide, which one steps round. */
export const addBoneHeap = (context: ChunkContext, placement: PropPlacement, radius = 0.5): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.ellipsoid('bone', [0, 0, 0], [radius * 0.9, radius * 0.22, radius * 0.9], [0, 1, 0], 0, 6);
        scatterBones(context, [0, 0], radius * 0.85, Math.round(5 + radius * 8));
        for (let skull = random.integer(1, 3); skull > 0; skull--) {
            const angle = random.range(0, Math.PI * 2);
            const reach = random.range(0, radius * 0.6);
            drawSkull(
                mesh,
                [Math.cos(angle) * reach, radius * 0.1, Math.sin(angle) * reach],
                random.range(0, Math.PI * 2),
                random.range(0.85, 1.05),
                random.range(-0.5, 0.2),
            );
        }
        context.addCircleCollider([0, 0], radius * 0.7);
    });

/** A stack of bones laid ends out, `length` long and `height` high against the wall behind it, topped with loose ones. */
export const addBoneStack = (
    context: ChunkContext,
    placement: PropPlacement,
    length: number,
    height = 1.3,
    depth = 0.5,
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        mesh.box('boneStack', [-half, 0, 0], [half, height, depth], ['n']);
        // A slump at one end, where the stack has begun to come down.
        const end = random.pick([-1, 1] as const);
        scatterBones(context, [end * (half + 0.15), depth / 2 + 0.1], 0.35, 6);
        for (let skull = random.integer(1, 3); skull > 0; skull--)
            drawSkull(
                mesh,
                [random.range(-half + 0.12, half - 0.12), height, random.range(0.12, depth - 0.1)],
                random.range(-0.6, 0.6) + Math.PI,
                random.range(0.9, 1.05),
                random.range(-0.4, 0.1),
            );
        context.addBoxCollider({ x0: -half, z0: 0, x1: half, z1: depth });
    });

/** A stone shelf along the wall with a row of skulls on it, all gazing out. */
export const addSkullShelf = (context: ChunkContext, placement: PropPlacement, length: number, height = 1.2): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        mesh.box('cryptStone', [-half, height - 0.06, 0], [half, height, 0.26]);
        for (const x of [-half + 0.06, half - 0.06])
            mesh.box('cryptStone', [x - 0.04, 0, 0], [x + 0.04, height - 0.06, 0.2]);
        const count = Math.max(2, Math.floor(length / 0.2));
        for (let skull = 0; skull < count; skull++) {
            if (random.chance(0.12)) continue;

            drawSkull(
                mesh,
                [-half + 0.12 + ((skull + 0.5) / count) * (length - 0.24), height, 0.13],
                Math.PI + random.range(-0.3, 0.3),
                0.95 + random.range(0, 0.1),
            );
        }
        context.addBoxCollider({ x0: -half, z0: 0, x1: half, z1: 0.26 });
    });

/** A sealed slab, fallen from its niche and leaning against the wall it came from, and the dark it left behind. */
export const addFallenSlab = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [width, height] = [random.range(0.6, 0.8), random.range(0.4, 0.55)];
        const lean = random.range(0.25, 0.4);
        mesh.orientedBox(
            'cryptStone',
            [0, (height / 2) * Math.cos(lean) + 0.02, 0.1 + (height / 2) * Math.sin(lean)],
            [width, height, 0.07],
            [-lean, 0, 0],
        );
        scatterBones(context, [0, 0.45], 0.25, 3);
        context.addBoxCollider({ x0: -width / 2, z0: 0, x1: width / 2, z1: 0.3 });
    });

type EffigyOptions = { effigy: boolean; ajar: boolean };

/**
 * A recumbent figure in stone on a tomb's lid, head on a pillow at the −z end, its hands crossed on its chest,
 * a hound or a pair of folded robes at its feet.
 */
const drawEffigy = (mesh: MeshBatcher, top: number, random: SeededRandom): void => {
    const robe: MaterialKey = 'cryptStone';
    mesh.roundedBox(robe, [-0.2, top, -0.9], [0.2, top + 0.07, -0.55], 0.02, 1);
    mesh.ellipsoid(robe, [0, top + 0.13, -0.68], [0.1, 0.1, 0.12], [0, 1, 0], 0, 6);
    mesh.ellipsoid(robe, [0, top + 0.16, -0.38], [0.2, 0.12, 0.3], [0, 0, 1], 0, 6);
    mesh.ellipsoid(robe, [0, top + 0.09, 0.28], [0.17, 0.09, 0.62], [0, 0, 1], 0, 6);
    for (const side of [-1, 1]) {
        mesh.tube(robe, [side * 0.2, top + 0.14, -0.5], [side * 0.08, top + 0.22, -0.2], 0.04, 5);
        mesh.ellipsoid(robe, [side * 0.1, top + 0.08, 0.9], [0.07, 0.05, 0.14], [0, 1, 0], 0, 5);
    }
    mesh.tube(robe, [-0.08, top + 0.26, -0.22], [0.08, top + 0.26, -0.18], 0.035, 5);
    if (random.chance(0.5)) mesh.ellipsoid(robe, [0.02, top + 0.12, 1.08], [0.1, 0.1, 0.18], [0, 1, 0], 0, 5);
};

/**
 * A stone coffin on a low plinth, its lid carved with the figure of the dead, or plain and a little ajar, with
 * the dark of its inside showing. Its length runs along z.
 */
export const addSarcophagus = (context: ChunkContext, placement: PropPlacement, options: EffigyOptions): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [half, length] = [0.45, 1.2];
        mesh.box('cryptStone', [-half - 0.08, 0, -length - 0.08], [half + 0.08, 0.12, length + 0.08]);
        mesh.roundedBox('cryptStone', [-half, 0.12, -length], [half, 0.72, length], 0.02, 1);
        const top = 0.72;
        if (options.ajar) {
            mesh.box('inkBlack', [-half + 0.06, top, -length + 0.06], [half - 0.06, top + 0.001, length - 0.06]);
            mesh.orientedBox(
                'cryptStone',
                [0.22, top + 0.07, 0.2],
                [half * 2 + 0.04, 0.12, length * 2 + 0.04],
                [0, 0.16, 0],
                0.01,
            );
        } else {
            mesh.roundedBox(
                'cryptStone',
                [-half - 0.03, top, -length - 0.03],
                [half + 0.03, top + 0.1, length + 0.03],
                0.02,
                1,
            );
            if (options.effigy) drawEffigy(mesh, top + 0.1, random);
            else context.addSurface({ x0: -half, z0: -length, x1: half, z1: length }, top + 0.1, 'table');
        }
        context.withDetail('sarcophagus', () => {
            for (const turns of [1, 3] as const)
                context.withFrame({ position: [0, 0], turns }, () => {
                    raisedFrame(mesh, 'cryptStone', [-length + 0.04, 0.16], [length - 0.04, 0.68], half, {
                        proud: 0.02,
                    });
                    // Strigils: the wavering flutes masons cut down the flanks, either side of a plain tablet.
                    for (let flute = 0; flute < 18; flute++) {
                        const x = -length + 0.14 + flute * ((length * 2 - 0.28) / 17);
                        if (Math.abs(x) < 0.27) continue;

                        const lean = Math.sign(x) * 0.22;
                        mesh.orientedBox('cryptStone', [x, 0.52, half + 0.004], [0.028, 0.2, 0.022], [0, 0, lean]);
                        mesh.orientedBox('cryptStone', [x, 0.33, half + 0.004], [0.028, 0.2, 0.022], [0, 0, -lean]);
                    }
                    raisedFrame(mesh, 'cryptStone', [-0.22, 0.27], [0.22, 0.58], half, { width: 0.03, proud: 0.026 });
                    for (let line = 0; line < 3; line++)
                        mesh.box(
                            'inkBlack',
                            [-0.15, 0.49 - line * 0.07, half],
                            [0.15 - line * 0.05, 0.505 - line * 0.07, half + 0.003],
                            ['n'],
                        );
                });
            for (const turns of [0, 2] as const)
                context.withFrame({ position: [0, 0], turns }, () =>
                    raisedFrame(mesh, 'cryptStone', [-half + 0.04, 0.16], [half - 0.04, 0.68], length, { proud: 0.02 }),
                );
        });
        context.addBoxCollider({ x0: -half - 0.08, z0: -length - 0.08, x1: half + 0.08, z1: length + 0.08 });
    });

/**
 * A chandelier of bone: a hoop of thigh bones on a chain, skulls set round it with a candle in each crown,
 * long bones hanging from its rim like a fringe. One of the candles gives the light.
 */
export const addBoneChandelier = (
    context: ChunkContext,
    [x, z]: Vec2,
    options: { top: number; drop: number; lit: boolean },
): void => {
    const { mesh, random } = context;
    const y = options.top - options.drop;
    const radius = 0.5;
    mesh.tube('metalDark', [x, y, z], [x, options.top, z], 0.01, 4);
    mesh.torus('bone', [x, y, z], radius, 0.03, { axis: 'y' });
    mesh.cylinder('bone', [x, z], 0.05, [y - 0.1, y + 0.1], { segments: 6, topRadius: 0.03 });
    const sockets = 6;
    for (let socket = 0; socket < sockets; socket++) {
        const angle = (socket / sockets) * Math.PI * 2 + 0.3;
        const [px, pz] = [x + Math.cos(angle) * radius, z + Math.sin(angle) * radius];
        drawSkull(mesh, [px, y + 0.03, pz], -angle + Math.PI / 2, 0.7, 0.4);
        drawCandle(context, [px, y + 0.17, pz], options.lit && socket === 0, random.range(0.06, 0.14));
        const fall = random.range(0.2, 0.45);
        drawLongBone(
            mesh,
            [px + Math.cos(angle) * 0.04, y - 0.04, pz + Math.sin(angle) * 0.04],
            [px + Math.cos(angle) * 0.12, y - 0.04 - fall, pz + Math.sin(angle) * 0.12],
            0.012,
        );
    }
    if (options.lit) context.addLight([x, y + 0.5, z], { color: 0xffbb70, candela: 5, behavior: flame });
};

/** A pier on a stone foot and under a stone capital, its shaft faced with bones or plain cut stone. */
export const addCryptPier = (
    context: ChunkContext,
    centre: Vec2,
    height: number,
    shaft: 'boneStack' | 'cryptStone' = 'boneStack',
    radius = 0.36,
): void => {
    const { mesh } = context;
    const [x, z] = centre;
    mesh.cylinder('cryptStone', [x, z], radius + 0.1, [0, 0.18], { segments: 10 });
    mesh.cylinder(shaft, [x, z], radius, [0.18, height - 0.16], { segments: 12 });
    mesh.cylinder('cryptStone', [x, z], radius + 0.09, [height - 0.16, height], { segments: 10 });
    context.addCircleCollider(centre, radius + 0.08);
    context.withDetail(`pier ${x.toFixed(2)} ${z.toFixed(2)}`, () => {
        mesh.cylinder('cryptStone', [x, z], radius + 0.14, [0, 0.09], { segments: 16 });
        mesh.cylinder('cryptStone', [x, z], radius + 0.1, [0.18, 0.25], { segments: 16, topRadius: radius + 0.005 });
        mesh.cylinder('cryptStone', [x, z], radius + 0.005, [height - 0.27, height - 0.16], {
            segments: 16,
            topRadius: radius + 0.09,
        });
        mesh.cylinder('cryptStone', [x, z], radius + 0.03, [height - 0.33, height - 0.28], { segments: 16 });
    });
};

/**
 * An arch of bones across z, thick along x: a band of stacked skulls and thigh bones curving over from the two
 * piers it springs from. The opening between the piers is `span` wide and the arch springs `spring` up.
 */
export const addBoneArch = (
    context: ChunkContext,
    placement: PropPlacement,
    options: { span: number; spring: number; thickness?: number; band?: number },
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const [thickness, band] = [options.thickness ?? 0.5, options.band ?? 0.4];
        const [inner, outer] = [options.span / 2, options.span / 2 + band];
        const steps = 10;
        const outline: Vec2[] = [];
        for (let step = 0; step <= steps; step++) {
            const angle = Math.PI - (step / steps) * Math.PI;
            outline.push([Math.cos(angle) * outer, options.spring + Math.sin(angle) * outer * 0.9]);
        }
        for (let step = steps; step >= 0; step--) {
            const angle = Math.PI - (step / steps) * Math.PI;
            outline.push([Math.cos(angle) * inner, options.spring + Math.sin(angle) * inner * 0.9]);
        }
        mesh.extrudeSide('boneStack', outline, [-thickness / 2, thickness / 2]);
        for (const side of [-1, 1]) {
            const centre = side * (inner + band / 2);
            mesh.box(
                'boneStack',
                [-thickness / 2, 0, centre - band / 2],
                [thickness / 2, options.spring, centre + band / 2],
            );
            context.addBoxCollider({
                x0: -thickness / 2,
                z0: centre - band / 2,
                x1: thickness / 2,
                z1: centre + band / 2,
            });
        }
    });

/** A table of stone laid as an altar, a pyramid of skulls on it between candlesticks. */
export const addBoneAltar = (context: ChunkContext, placement: PropPlacement, lit: boolean): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.roundedBox('cryptStone', [-0.9, 0, -0.45], [0.9, 0.95, 0.45], 0.02, 1);
        mesh.box('cryptStone', [-1, 0.95, -0.52], [1, 1.04, 0.52]);
        const rows = [4, 3, 2];
        rows.forEach((count, row) => {
            for (let skull = 0; skull < count; skull++)
                drawSkull(
                    context.mesh,
                    [(skull - (count - 1) / 2) * 0.2, 1.04 + row * 0.15, 0.02],
                    random.range(-0.2, 0.2),
                    1,
                    0.1,
                );
        });
        for (const side of [-1, 1]) {
            mesh.cylinder('brass', [side * 0.75, 0], 0.05, [1.04, 1.06], { segments: 8 });
            mesh.cylinder('brass', [side * 0.75, 0], 0.014, [1.06, 1.4], { segments: 5 });
            drawCandle(context, [side * 0.75, 1.4, 0], lit && side > 0, 0.15);
        }
        context.addBoxCollider({ x0: -1, z0: -0.52, x1: 1, z1: 0.52 });
        context.withDetail('bone altar', () => {
            for (const x of [-0.6, 0, 0.6]) {
                raisedFrame(mesh, 'cryptStone', [x - 0.28, 0.08], [x + 0.28, 0.9], 0.45, { proud: 0.05 });
                mesh.box('inkBlack', [x - 0.23, 0.13, 0.45], [x + 0.23, 0.85, 0.453], ['n']);
                drawSkull(mesh, [x, 0.52, 0.5], 0, 1.1);
                for (const lean of [-1, 1]) {
                    const [from, to]: Vec3[] = [
                        [x - 0.17 * lean, 0.2, 0.475],
                        [x + 0.17 * lean, 0.48, 0.475],
                    ];
                    mesh.tube('bone', from, to, 0.016, 5);
                    for (const end of [from, to]) mesh.ellipsoid('bone', end, [0.032, 0.026, 0.02], [0, 1, 0], 0, 5);
                }
            }
        });
    });

/** A sealed niche pulled open: its slab on the floor before it, the bones within spilt out in a fan. */
export const addSpilledNiche = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.orientedBox('cryptStone', [0.15, 0.04, 0.4], [0.7, 0.07, 0.45], [0, random.range(-0.4, 0.4), 0]);
        scatterBones(context, [-0.1, 0.3], 0.4, 8);
        drawSkull(
            mesh,
            [random.range(-0.3, 0.1), 0.02, random.range(0.4, 0.7)],
            random.range(0, 6),
            1,
            random.range(-0.3, 0.3),
        );
        context.addCircleCollider([-0.1, 0.35], 0.35);
    });

/** An iron stand with three arms, a candle on each, taller than a man's hip. */
export const addCandelabra = (context: ChunkContext, placement: PropPlacement, lit: boolean): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const height = random.range(1.25, 1.6);
        mesh.cylinder('metalDark', [0, 0], 0.15, [0, 0.03], { segments: 8 });
        mesh.cylinder('metalDark', [0, 0], 0.018, [0.03, height], { segments: 5 });
        for (const [index, x] of [-0.14, 0, 0.14].entries()) {
            const top = height + (index === 1 ? 0.08 : 0);
            if (x) mesh.tube('metalDark', [0, height - 0.08, 0], [x, top - 0.02, 0], 0.01, 4);
            mesh.cylinder('metalDark', [x, 0], 0.03, [top - 0.03, top], { segments: 6 });
            drawCandle(context, [x, top, 0], lit && index === 1, random.range(0.05, 0.2));
        }
        context.addCircleCollider([0, 0], 0.16);
    });

/** The rows of a loculi bank, each a hand's breadth taller than a body is deep. */
const loculusTier = 0.42;

/**
 * A bank of loculi in relief on the wall behind it: tiers of long shelf-niches one over another, each framed
 * by lips of stone, some sealed with a slab and some open on a skull and bones. Faces +z, `length` along x.
 */
export const addLoculiBank = (
    context: ChunkContext,
    placement: PropPlacement,
    length: number,
    options: { tiers: number; sealed: number },
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        const lip = 0.06;
        const proud = 0.06;
        for (let tier = 0; tier < options.tiers; tier++) {
            const floor = 0.2 + tier * (loculusTier + lip);
            mesh.box('cryptStone', [-half, floor - lip, 0], [half, floor, proud]);
            const sealed = random.chance(options.sealed);
            if (sealed) {
                mesh.roundedBox(
                    'cryptStone',
                    [-half + 0.06, floor, 0.01],
                    [half - 0.06, floor + loculusTier, 0.045],
                    0.01,
                    1,
                );
                continue;
            }
            mesh.box('inkBlack', [-half + 0.06, floor, 0], [half - 0.06, floor + loculusTier, 0.012]);
            if (!random.chance(0.6)) continue;

            const at = random.range(-half + 0.35, half - 0.35);
            drawSkull(mesh, [at, floor, 0.045], random.range(-0.5, 0.5) + Math.PI, 0.9, random.range(-0.3, 0));
            drawLongBone(mesh, [at - 0.5, floor + 0.015, 0.035], [at - 0.15, floor + 0.015, 0.05]);
        }
        const top = 0.2 + options.tiers * (loculusTier + lip);
        mesh.box('cryptStone', [-half, top - lip, 0], [half, top, proud]);
        for (const side of [-1, 1])
            mesh.box('cryptStone', [side * half - 0.03, 0.2 - lip, 0], [side * half + 0.03, top, proud]);
    });

/**
 * An arcosolium in relief: a tomb trough set against the wall under a round arch, the dark of its lunette
 * above the lid. Faces +z, `width` along x between its pilasters.
 */
export const addArcosolium = (context: ChunkContext, placement: PropPlacement, width: number): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const half = width / 2;
        const [trough, spring] = [0.85, 1.5];
        mesh.roundedBox('cryptStone', [-half, 0, 0], [half, trough, 0.62], 0.02, 1);
        mesh.roundedBox('cryptStone', [-half - 0.04, trough, 0], [half + 0.04, trough + 0.08, 0.66], 0.02, 1);
        mesh.box('inkBlack', [-half, trough + 0.08, 0], [half, spring, 0.014]);
        mesh.ellipsoid('inkBlack', [0, spring, 0.007], [half, half * 0.9, 0.007], [0, 0, 1], 0, 10);
        for (const [from, to] of [
            [-half - 0.07, -half],
            [half, half + 0.07],
        ])
            mesh.box('cryptStone', [from, 0, 0], [to, spring, 0.12]);
        const steps = 10;
        for (let step = 0; step < steps; step++) {
            const [from, to] = [step, step + 1].map((at): Vec3 => {
                const angle = Math.PI - (at / steps) * Math.PI;
                return [Math.cos(angle) * (half + 0.035), spring + Math.sin(angle) * half * 0.9, 0.06];
            });
            mesh.tube('cryptStone', from, to, 0.05, 5);
        }
        context.addBoxCollider({ x0: -half - 0.04, z0: 0, x1: half + 0.04, z1: 0.66 });
    });
