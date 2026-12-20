import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../edgeFrame';
import { addGlow } from './lighting';

export type RailingOptions = { height?: number; material?: MaterialKey; postSpacing?: number; collides?: boolean };

/** Posts and rails between two floor points at `base` height. Collides unless told otherwise. */
export const addRailing = (
    context: ChunkContext,
    from: Vec2,
    to: Vec2,
    base: number,
    options: RailingOptions = {},
): void => {
    const height = options.height ?? 1;
    const material = options.material ?? 'metalDark';
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const posts = Math.max(1, Math.round(length / (options.postSpacing ?? 1.2)));
    const at = (t: number, y: number): Vec3 => [from[0] + (to[0] - from[0]) * t, y, from[1] + (to[1] - from[1]) * t];
    for (let post = 0; post <= posts; post++) {
        const [x, , z] = at(post / posts, base);
        context.mesh.tube(material, [x, base, z], [x, base + height, z], 0.022, 8);
        context.mesh.cylinder(material, [x, z], 0.045, [base, base + 0.015], { segments: 10 });
        if (post === 0 || post === posts) context.mesh.sphere(material, [x, base + height + 0.01, z], 0.035, 10);
        context.mesh.cylinder(material, [x, z], 0.03, [base + 0.015, base + 0.06], { segments: 8, topRadius: 0.024 });
        context.mesh.cylinder(material, [x, z], 0.03, [base + height * 0.5 - 0.02, base + height * 0.5 + 0.02], {
            segments: 8,
        });
    }
    for (const rail of [height, height * 0.5])
        context.mesh.tube(material, at(0, base + rail), at(1, base + rail), rail === height ? 0.028 : 0.015, 8);
    context.withDetail(
        'balusters',
        () => {
            const spindles = Math.max(1, Math.round(length / 0.16));
            for (let spindle = 1; spindle < spindles; spindle++) {
                const [x, , z] = at(spindle / spindles, base);
                context.mesh.tube(
                    material,
                    [x, base + height * 0.5 + 0.015, z],
                    [x, base + height - 0.028, z],
                    0.007,
                    4,
                );
            }
            const [a, b] = [at(0, base + 0.04), at(1, base + 0.04)];
            context.mesh.tube(material, a, b, 0.012, 5);
        },
        true,
    );
    context.addRail(from, to, base, height);
    if (options.collides ?? true) {
        const steps = Math.max(1, Math.ceil(length / 0.4));
        for (let step = 0; step <= steps; step++) {
            const [x, , z] = at(step / steps, 0);
            context.addCircleCollider([x, z], 0.08);
        }
    }
};

export type NeonOptions = {
    material: MaterialKey;
    radius?: number;
    behavior?: LightBehavior;
    /** Strength of the light the tube casts; none when left out. */
    candela?: number;
    closed?: boolean;
};

/**
 * A bent neon tube through `points`, glowing and, optionally, lighting its surroundings in its own colour.
 * The light sits at the middle of the tube, nudged off it by `lightOffset`.
 */
export const addNeonTube = (
    context: ChunkContext,
    points: readonly Vec3[],
    options: NeonOptions,
    lightOffset: Vec3 = [0, 0, 0],
): void => {
    if (points.length < 2) return;

    const radius = options.radius ?? 0.022;
    const path = options.closed ? [...points, points[0]] : points;
    const center = points.reduce<Vec3>(
        (sum, p) => [sum[0] + p[0] / points.length, sum[1] + p[1] / points.length, sum[2] + p[2] / points.length],
        [0, 0, 0],
    );
    const lightPosition: Vec3 = [center[0] + lightOffset[0], center[1] + lightOffset[1], center[2] + lightOffset[2]];
    addGlow(
        context,
        options.material,
        { behavior: options.behavior, lightPosition, candela: options.candela },
        (slot) => {
            for (let i = 0; i < path.length - 1; i++) context.mesh.tube(slot, path[i], path[i + 1], radius, 6);
            for (const point of path) context.mesh.sphere(slot, point, radius, 6);
        },
    );
    context.withDetail(
        'neonClips',
        () => {
            for (let i = 0; i < path.length - 1; i++) {
                const [from, to] = [path[i], path[i + 1]];
                for (const t of [0.12, 0.88]) {
                    const at = (u: number): Vec3 => [
                        from[0] + (to[0] - from[0]) * u,
                        from[1] + (to[1] - from[1]) * u,
                        from[2] + (to[2] - from[2]) * u,
                    ];
                    context.mesh.tube('metalDark', at(t - 0.02), at(t + 0.02), radius * 1.45, 6, true);
                }
            }
        },
        true,
    );
};

export type CurtainOptions = {
    material?: MaterialKey;
    rail?: MaterialKey;
    drawn?: number;
    /** The window they hang round is already on the wall, so the wall is not claimed again. */
    atWindow?: boolean;
};

/**
 * A pair of curtains hung from a rail either side of a window or a pane on the edge wall at `side`, drawn back
 * to `drawn` (0 closed, 1 wide open) of the way. None where the wall is already hung there, unless they hang
 * round a window already put up. Returns whether they went up.
 */
export const addCurtains = (
    context: ChunkContext,
    side: Side,
    along: Vec2,
    heights: Vec2,
    options: CurtainOptions = {},
): boolean => {
    const [start, end] = along;
    const [bottom, top] = heights;
    const hung = [top + 0.12, Math.max(0.05, bottom - 0.5)] as const;
    if (!options.atWindow && !context.mountOnWall(side, [start - 0.4, end + 0.4], [hung[1], hung[0]])) return false;

    const { mesh } = context;
    const cloth = options.material ?? 'velvet';
    const rail = options.rail ?? 'brass';
    const drawn = options.drawn ?? 0.75;
    const point = (position: number, height: number, depth: number) => wallFacePoint(side, position, height, depth);
    mesh.tube(rail, point(start - 0.3, top + 0.1, 0.1), point(end + 0.3, top + 0.1, 0.1), 0.012, 6);
    for (const position of [start - 0.3, end + 0.3]) {
        mesh.sphere(rail, point(position, top + 0.1, 0.1), 0.025, 6);
        mesh.tube(
            rail,
            point(position + (position < start ? 0.02 : -0.02), top + 0.1, 0.1),
            point(position + (position < start ? 0.05 : -0.05), top + 0.1, 0.1),
            0.02,
            8,
            true,
        );
    }
    for (const position of [start - 0.3, (start + end) / 2, end + 0.3]) {
        mesh.tube('metalDark', point(position, top + 0.1, 0), point(position, top + 0.1, 0.1), 0.007, 4);
        mesh.box('metalDark', point(position - 0.03, top + 0.07, 0), point(position + 0.03, top + 0.13, 0.006));
    }
    const length = end - start;
    const folds = Math.max(3, Math.round(length * 2.5));
    for (const [from, to] of [
        [start - 0.3, start - 0.3 + (length / 2 + 0.3) * (1 - drawn) + 0.25],
        [end + 0.3 - (length / 2 + 0.3) * (1 - drawn) - 0.25, end + 0.3],
    ] as Vec2[]) {
        const pleats = Math.max(2, Math.round(((to - from) / (length + 0.6)) * folds * 2));
        for (let pleat = 0; pleat < pleats; pleat++) {
            const a = from + ((to - from) * pleat) / pleats;
            const b = from + ((to - from) * (pleat + 1)) / pleats;
            const out = pleat % 2 ? 0.1 : 0.17;
            if (pleat % 2 === 0)
                mesh.tube(rail, point(a, top + 0.1, 0.1), point(a + 0.015, top + 0.1, 0.1), 0.02, 6, true);
            mesh.quad(
                cloth,
                [
                    point(a, bottom - 0.4, out),
                    point(b, bottom - 0.4, 0.13),
                    point(b, top + 0.08, 0.13),
                    point(a, top + 0.08, out),
                ],
                wallFaceNormal(side),
            );
        }
    }
    return true;
};

/** A horizontal run of pipes along the edge wall at `side`, held off it on brackets, from `from` to `to`. */
export const addPipeRun = (
    context: ChunkContext,
    side: Side,
    along: Vec2,
    height: number,
    options: { pipes?: number; material?: MaterialKey; radius?: number } = {},
): boolean => {
    const pipes = options.pipes ?? 2;
    const radius = options.radius ?? 0.04;
    const material = options.material ?? 'metalPaint';
    if (!context.mountOnWall(side, along, [height - 0.05, height + pipes * radius * 2.6])) return false;

    const point = (position: number, up: number) => wallFacePoint(side, position, up, radius + 0.02);
    for (let pipe = 0; pipe < pipes; pipe++) {
        const up = height + pipe * radius * 2.4;
        context.mesh.tube(material, point(along[0], up), point(along[1], up), radius, 7, true);
        for (let bracket = along[0] + 0.5; bracket < along[1]; bracket += 1.2) {
            context.mesh.tube('metalDark', wallFacePoint(side, bracket, up, 0), point(bracket, up), 0.008, 4);
            context.mesh.tube(
                'metalDark',
                point(bracket - 0.012, up),
                point(bracket + 0.012, up),
                radius * 1.18,
                8,
                true,
            );
            context.mesh.tube(
                'metalDark',
                wallFacePoint(side, bracket, up, 0),
                wallFacePoint(side, bracket, up, 0.008),
                0.03,
                6,
                true,
            );
        }
        for (const union of [along[0] + 0.25, (along[0] + along[1]) / 2, along[1] - 0.25])
            context.mesh.tube(material, point(union - 0.02, up), point(union + 0.02, up), radius * 1.35, 8, true);
        for (const end of [along[0], along[1]])
            context.mesh.tube(material, point(end - 0.01, up), point(end + 0.01, up), radius * 1.2, 8, true);
    }
    const valve = (along[0] + along[1]) / 2 + 0.3;
    if (valve < along[1] - 0.2) {
        const stem = height + (pipes - 1) * radius * 2.4 + radius;
        context.mesh.tube('brass', point(valve, stem), point(valve, stem + radius * 1.3), 0.008, 5, true);
        context.mesh.tube(
            'brass',
            point(valve, stem + radius * 1.3),
            point(valve, stem + radius * 1.3 + 0.01),
            0.035,
            8,
            true,
        );
    }
    return true;
};
