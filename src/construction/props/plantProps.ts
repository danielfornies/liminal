import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { MeshBatcher } from '../MeshBatcher';

/** A wheel valve on a vertical pipe at `[x, y, z]`: a body, a stem and a handwheel in red or green. */
const drawWheelValve = (
    mesh: MeshBatcher,
    [x, y, z]: Vec3,
    radius: number,
    wheel: 'signalRed' | 'signalGreen',
): void => {
    mesh.cylinder('metalDark', [x, z], radius * 1.5, [y - 0.07, y + 0.07], { segments: 8 });
    mesh.tube('chrome', [x, y + 0.07, z], [x, y + 0.2, z], 0.012, 5);
    mesh.torus(wheel, [x, y + 0.2, z], 0.07, 0.008, { axis: 'y' });
};

export type HeaderOptions = {
    /** Heights of the pipes, lowest first: a boiler's return under its flow, say. */
    heights: readonly number[];
    radius?: number;
    /** Where along the header vertical branches drop from its top pipe, each with a wheel valve. */
    drops?: readonly number[];
    /** How low a branch reaches. */
    dropTo?: number;
    /** Carried on brackets off the wall behind it, or hung from the ceiling on rods. */
    support: 'wall' | 'hung';
};

/**
 * A header: heating pipes `length` long on the x axis, flanged, banded red for flow and blue for return and
 * carried on brackets off the wall behind (-z) or on rods from the ceiling, with a branch and a wheel valve
 * wherever one is asked for.
 */
export const addPlantHeader = (
    context: ChunkContext,
    placement: PropPlacement,
    length: number,
    options: HeaderOptions,
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const { heights, drops = [], dropTo = 1.5, support } = options;
        const radius = options.radius ?? 0.1;
        const half = length / 2;
        const pipe = random.pick(['metalPaint', 'metalDark', 'metalRust'] as const);
        heights.forEach((height, index) => {
            mesh.tube(pipe, [-half, height, 0], [half, height, 0], radius, 10, true);
            for (let x = -half + 0.2; x < half; x += 1.8) {
                mesh.torus('metalDark', [x, height, 0], radius + 0.025, 0.012, { axis: 'x' });
                mesh.torus(index % 2 ? 'fairBlue' : 'signalRed', [x + 0.12, height, 0], radius + 0.008, 0.012, {
                    axis: 'x',
                });
            }
        });
        const top = heights[heights.length - 1];
        const bottom = heights[0];
        for (let x = -half + 0.5; x < half - 0.2; x += 1.5)
            if (support === 'wall') {
                mesh.box('metalDark', [x - 0.02, bottom - 0.12, -0.2], [x + 0.02, top + 0.12, -0.16]);
                for (const height of heights)
                    mesh.box('metalDark', [x - 0.02, height - 0.02, -0.18], [x + 0.02, height + 0.02, 0]);
            } else {
                mesh.tube('metalDark', [x, top, 0], [x, context.ceilingHeight, 0], 0.01, 4);
            }
        for (const drop of drops) {
            mesh.tube(pipe, [drop, dropTo, 0], [drop, top, 0], radius * 0.6, 8, true);
            drawWheelValve(
                mesh,
                [drop, (top + dropTo) / 2, 0],
                radius * 0.6,
                random.pick(['signalRed', 'signalGreen'] as const),
            );
        }
        mesh.box(
            'plasticWhite',
            [-half + 0.5, top - 0.03, radius + 0.003],
            [-half + 0.7, top + 0.03, radius + 0.006],
            ['n'],
        );
    });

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
            mesh.box('fabricDark', [x - 0.3, top, -0.3], [x + 0.3, top + 0.2, 0.3]);
            mesh.box(casing, [x - 0.32, top + 0.2, -0.32], [x + 0.32, context.ceilingHeight, 0.32]);
            mesh.box('metalDark', [x - 0.34, top + 0.7, -0.34], [x + 0.34, top + 0.74, 0.34]);
        }
        mesh.tube('metalDark', [half + 0.02, 0.2, 0.3], [half + 0.12, 0.2, 0.3], 0.02, 6);
        mesh.tube('metalDark', [half + 0.12, 0.2, 0.3], [half + 0.12, 0.02, 0.3], 0.02, 6);
        mesh.box('metalDark', [half - 0.3, 0.7, 0.6], [half - 0.1, 0.9, 0.62]);
        mesh.box('signalGreen', [half - 0.26, 0.82, 0.62], [half - 0.22, 0.86, 0.625]);
        context.addBoxCollider({ x0: -half - 0.05, z0: -0.65, x1: half + 0.05, z1: 0.65 });
    });

/**
 * A pool plant's chemical store: two carboys and a dosing pump in a yellow-edged steel bund that would hold
 * what spilled, with its back to a wall at -z. Faces +z.
 */
export const addChemicalBund = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [half, depth] = [0.8, 0.5];
        mesh.box('metalPaint', [-half, 0, -depth], [half, 0.3, depth]);
        mesh.box('paintYellow', [-half, 0.28, -depth], [half, 0.3, -depth + 0.04], ['bottom']);
        mesh.box('paintYellow', [-half, 0.28, depth - 0.04], [half, 0.3, depth], ['bottom']);
        mesh.box('darkPaint', [-half + 0.04, 0.29, -depth + 0.04], [half - 0.04, 0.3, depth - 0.04], ['bottom']);
        for (const [index, x] of [-0.45, 0.05].entries()) {
            const colour =
                index === 0 ? 'plasticWhite' : random.pick(['plasticYellow', 'plasticRed', 'fairBlue'] as const);
            mesh.cylinder(colour, [x, 0], 0.22, [0.3, 1.0], { segments: 12 });
            mesh.cylinder('metalDark', [x, 0], 0.06, [1.0, 1.06], { segments: 8 });
            mesh.box('plasticWhite', [x - 0.1, 0.55, 0.215], [x + 0.1, 0.75, 0.222], ['n']);
        }
        mesh.box('plasticWhite', [0.4, 0.3, -0.15], [0.7, 0.62, 0.15]);
        mesh.box('signalGreen', [0.5, 0.48, 0.15], [0.56, 0.52, 0.158]);
        mesh.tube('metalDark', [0.05, 1.0, 0], [0.55, 0.62, 0], 0.012, 5);
        context.addBoxCollider({ x0: -half, z0: -depth, x1: half, z1: depth }, { top: 1.1 });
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
