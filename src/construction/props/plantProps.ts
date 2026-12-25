import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/**
 * An air handling unit on a concrete plinth: panelled sections end to end, each with an inspection door and
 * two latches, a filter gauge, flexible connectors and a duct up through the ceiling at each end. Faces +z.
 */
export const addAirHandler = (context: ChunkContext, placement: PropPlacement, length = 3.6): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        context.addEmitter('boiler', [0, 1, 0]);
        const half = length / 2;
        const casing = random.pick(['metalPaint', 'greyPaint', 'metalPaint'] as const);
        const top = 1.75;
        mesh.box('concrete', [-half - 0.05, 0, -0.65], [half + 0.05, 0.12, 0.65]);
        mesh.box(casing, [-half, 0.12, -0.6], [half, top, 0.6]);
        const sections = Math.max(2, Math.round(length / 1.2));
        const width = length / sections;
        for (let section = 0; section < sections; section++) {
            const x = -half + (section + 0.5) * width;
            mesh.box('metalDark', [x - width / 2 - 0.008, 0.12, -0.61], [x - width / 2 + 0.008, top, 0.61]);
            mesh.box('metalDark', [x - 0.38, 0.3, 0.6], [x + 0.38, 1.55, 0.612], ['n']);
            for (const latch of [-1, 1])
                mesh.box('chrome', [x + latch * 0.3 - 0.015, 0.85, 0.612], [x + latch * 0.3 + 0.015, 1.05, 0.64]);
            mesh.box('metalDark', [x - 0.34, 1.62, 0.6], [x + 0.34, 1.7, 0.606]);
        }
        const gauge = Math.floor(random.range(0, sections));
        const gaugeX = -half + (gauge + 0.5) * width;
        mesh.torus('chrome', [gaugeX, 1.4, 0.62], 0.05, 0.008, { axis: 'z' });
        mesh.box('plasticWhite', [gaugeX - 0.045, 1.355, 0.612], [gaugeX + 0.045, 1.445, 0.618], ['n']);
        const ducts: number[] = [-half + 0.45, half - 0.45];
        for (const x of ducts) {
            mesh.box('metalDark', [x - 0.3, top, -0.3], [x + 0.3, top + 0.2, 0.3]);
            mesh.box(casing, [x - 0.32, top + 0.2, -0.32], [x + 0.32, context.ceilingHeight, 0.32]);
            mesh.box('metalDark', [x - 0.34, top + 0.7, -0.34], [x + 0.34, top + 0.74, 0.34]);
        }
        mesh.tube('metalDark', [half + 0.02, 0.2, 0.3], [half + 0.12, 0.2, 0.3], 0.02, 6);
        mesh.tube('metalDark', [half + 0.12, 0.2, 0.3], [half + 0.12, 0.02, 0.3], 0.02, 6);
        mesh.box('metalDark', [half - 0.3, 0.7, 0.6], [half - 0.1, 0.9, 0.62]);
        mesh.box('ledGreen', [half - 0.26, 0.82, 0.62], [half - 0.22, 0.86, 0.625]);
        context.addBoxCollider({ x0: -half - 0.05, z0: -0.65, x1: half + 0.05, z1: 0.65 });
    });

/**
 * A rectangular galvanised duct along the ceiling from `from` to `to`, `width` across and `height` deep,
 * its flanged joints every 1.2 m and its hangers on rods. Runs along one axis.
 */
export const addDuctRun = (
    context: ChunkContext,
    from: Vec2,
    to: Vec2,
    { width, height, drop }: { width: number; height: number; drop: number },
): void => {
    const { mesh } = context;
    const top = context.ceilingHeight - drop;
    const [x0, x1] = [Math.min(from[0], to[0]), Math.max(from[0], to[0])];
    const [z0, z1] = [Math.min(from[1], to[1]), Math.max(from[1], to[1])];
    const alongX = x1 - x0 >= z1 - z0;
    const [halfX, halfZ] = alongX ? [0, width / 2] : [width / 2, 0];
    mesh.box('metalPaint', [x0 - halfX, top - height, z0 - halfZ], [x1 + halfX, top, z1 + halfZ]);
    const length = alongX ? x1 - x0 : z1 - z0;
    for (let joint = 0.6; joint < length; joint += 1.2) {
        const [x, z] = alongX ? [x0 + joint, z0] : [x0, z0 + joint];
        mesh.box(
            'metalDark',
            [x - halfX - (alongX ? 0.015 : 0.03), top - height - 0.03, z - halfZ - (alongX ? 0.03 : 0.015)],
            [x + halfX + (alongX ? 0.015 : 0.03), top + 0.03, z + halfZ + (alongX ? 0.03 : 0.015)],
        );
        for (const side of [-1, 1])
            mesh.tube(
                'metalDark',
                [x + (alongX ? 0 : (side * width) / 2), top, z + (alongX ? (side * width) / 2 : 0)],
                [x + (alongX ? 0 : (side * width) / 2), context.ceilingHeight, z + (alongX ? (side * width) / 2 : 0)],
                0.008,
                4,
            );
    }
};

/** The door of a boiler's fire at `front`, its grate glowing round the edges, and the ash pan under it. */
const drawFireDoor = (context: ChunkContext, front: number): void => {
    const { mesh } = context;
    mesh.box('metalDark', [-0.56, 0.45, front - 0.4], [0.56, 1.5, front + 0.08]);
    mesh.box('fireGlow', [-0.42, 0.72, front + 0.08], [0.42, 1.38, front + 0.09], ['n']);
    mesh.box('metalRust', [-0.36, 0.78, front + 0.09], [0.36, 1.32, front + 0.15], ['n']);
    mesh.box('fireGlow', [-0.4, 0.52, front + 0.08], [0.4, 0.62, front + 0.09], ['n']);
    for (let bar = 0; bar < 7; bar++)
        mesh.box('metalDark', [-0.38 + bar * 0.12, 0.5, front + 0.09], [-0.34 + bar * 0.12, 0.64, front + 0.12], ['n']);
    for (const y of [0.92, 1.18]) mesh.box('metalDark', [-0.46, y - 0.03, front + 0.15], [0.3, y + 0.03, front + 0.18]);
    mesh.tube('chrome', [0.3, 0.95, front + 0.2], [0.3, 1.15, front + 0.2], 0.02, 6, true);
};

/**
 * A boiler as tall as a house, its fire door to +z: a drum `radius` wide and `height` high in riveted bands on a kerb,
 * domed over, with its gauge, its ladder and a flue into the dark.
 */
export const addGreatBoiler = (
    context: ChunkContext,
    placement: PropPlacement,
    { radius, height, jacket }: { radius: number; height: number; jacket: MaterialKey },
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        context.addEmitter('boiler', [0, 1, 0]);
        mesh.cylinder('concrete', [0, 0], radius + 0.14, [0, 0.25], { segments: 28 });
        mesh.cylinder(jacket, [0, 0], radius, [0.25, height], { segments: 28, capped: false });
        mesh.ellipsoid(jacket, [0, height, 0], [radius, radius * 0.45, radius], [0, 1, 0], 0, 20);
        for (let y = 0.4; y <= height + 0.01; y += (height - 0.4) / 4)
            mesh.cylinder('metalDark', [0, 0], radius + 0.03, [y - 0.06, y + 0.06], { segments: 28 });
        drawFireDoor(context, radius);
        mesh.tube('metalDark', [0, 2.1, radius - 0.05], [0, 2.1, radius + 0.1], 0.2, 14, true);
        mesh.tube('porcelain', [0, 2.1, radius + 0.1], [0, 2.1, radius + 0.105], 0.17, 14, true);
        mesh.orientedBox('inkBlack', [0.03, 2.14, radius + 0.11], [0.015, 0.13, 0.004], [0, 0, -0.7]);
        mesh.cylinder('metalDark', [0, 0], radius * 0.24, [height, context.ceilingHeight], { segments: 14 });
        context.withDetail('greatBoilerLadder', () => {
            const out = radius + 0.16;
            for (const z of [-0.2, 0.2]) mesh.tube('metalRust', [out, 0.3, z], [out, height, z], 0.018, 5);
            for (let y = 0.6; y < height; y += 0.32) mesh.tube('metalRust', [out, y, -0.2], [out, y, 0.2], 0.012, 4);
        });
        context.addCircleCollider([0, 0], radius + 0.2);
    });

/**
 * A pressure vessel lying along x on three cradles, `length` long and `radius` round, its ends dished: a hatch bolted to
 * the end at +x, a gauge beside it, and a stub on top with a pipe up to `pipesAt`.
 */
export const addLyingVessel = (
    context: ChunkContext,
    placement: PropPlacement,
    { radius, length, paint, pipesAt }: { radius: number; length: number; paint: MaterialKey; pipesAt: number },
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const half = length / 2;
        const axle = radius + 0.4;
        mesh.tube(paint, [-half, axle, 0], [half, axle, 0], radius, 30);
        for (const end of [-1, 1])
            mesh.ellipsoid(paint, [end * half, axle, 0], [radius * 0.4, radius, radius], [0, 1, 0], 0, 20);
        for (const x of [-half, -half / 3, half / 3, half])
            mesh.tube('metalDark', [x - 0.05, axle, 0], [x + 0.05, axle, 0], radius + 0.03, 30, true);
        for (const x of [-half * 0.7, 0, half * 0.7])
            mesh.box(
                'concrete',
                [x - 0.22, 0, -radius * 0.75],
                [x + 0.22, axle - radius * 0.6, radius * 0.75],
                ['bottom'],
            );
        const tip = half + radius * 0.4;
        mesh.tube('metalDark', [tip - 0.14, axle, 0], [tip + 0.06, axle, 0], 0.42, 16, true);
        mesh.torus('metalRust', [tip + 0.2, axle, 0], 0.24, 0.022, { axis: 'x' });
        for (const spoke of [0, Math.PI / 2]) {
            const [y, z] = [Math.sin(spoke) * 0.24, Math.cos(spoke) * 0.24];
            mesh.tube('metalRust', [tip + 0.2, axle - y, -z], [tip + 0.2, axle + y, z], 0.014, 5);
        }
        mesh.tube('metalRust', [tip, axle, 0], [tip + 0.2, axle, 0], 0.03, 6);
        for (const x of [-half * 0.55, half * 0.55]) {
            mesh.cylinder('metalDark', [x, 0], 0.2, [axle + radius - 0.05, axle + radius + 0.1], { segments: 12 });
            mesh.cylinder('metalDark', [x, 0], 0.11, [axle + radius, pipesAt], { segments: 10 });
        }
        context.addBoxCollider({ x0: -tip - 0.05, z0: -radius, x1: tip + 0.25, z1: radius });
    });
