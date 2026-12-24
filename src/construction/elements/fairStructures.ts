/**
 * The big built pieces of a fair: a big top's roof of striped canvas, a glasshouse's roof of iron and open sky,
 * trusses hung with bulbs, walls of canvas, and the track of a scenic railway on its timber bents.
 */
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { bulbFringe, type FairLights } from '../props/fairProps';

/** The two cloths a tent is striped in. */
export type Canvas = readonly [MaterialKey, MaterialKey];

export const canvases = [
    ['fairCanvasRed', 'fairCanvas'],
    ['fairCanvasBlue', 'fairCanvas'],
    ['fairCanvas', 'fairCanvasRed'],
    ['fairCanvasBlue', 'fairCanvasRed'],
] as const satisfies readonly Canvas[];

const along = ([ax, ay, az]: Vec3, [bx, by, bz]: Vec3, t: number): Vec3 => [
    ax + (bx - ax) * t,
    ay + (by - ay) * t,
    az + (bz - az) * t,
];

/** A triangle seen from both its faces, as a sheet of canvas is. */
const sheet = (context: ChunkContext, material: MaterialKey, [a, b, c]: readonly [Vec3, Vec3, Vec3]): void => {
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cross: Vec3 = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const length = Math.hypot(...cross) || 1;
    const normal: Vec3 = [cross[0] / length, cross[1] / length, cross[2] / length];
    context.mesh.triangle(material, [a, b, c], normal);
    context.mesh.triangle(material, [a, c, b], [-normal[0], -normal[1], -normal[2]]);
};

export type CanvasRoofOptions = {
    canvas: Canvas;
    /** How high the eaves and the peak stand, in metres. */
    heights: Vec2;
    /** The corners of the eaves, in order round. */
    eaves: readonly Vec2[];
    peak: Vec2;
};

/** How wide each stripe of a big top's roof is at its eaves, in metres. */
const stripeWidth = 1.5;

/** A roof of striped canvas rising from its eaves to a peak, a scalloped valance hanging round its eaves. */
export const addCanvasRoof = (context: ChunkContext, { canvas, heights, eaves, peak }: CanvasRoofOptions): void => {
    const [low, high] = heights;
    const top: Vec3 = [peak[0], high, peak[1]];
    let stripe = 0;
    eaves.forEach((corner, index) => {
        const next = eaves[(index + 1) % eaves.length];
        const [from, to]: [Vec3, Vec3] = [
            [corner[0], low, corner[1]],
            [next[0], low, next[1]],
        ];
        const count = Math.max(1, Math.round(Math.hypot(next[0] - corner[0], next[1] - corner[1]) / stripeWidth));
        for (let piece = 0; piece < count; piece++, stripe++) {
            const [a, b] = [along(from, to, piece / count), along(from, to, (piece + 1) / count)];
            const cloth = canvas[stripe % 2];
            sheet(context, cloth, [a, b, top]);
            const drop = along(a, b, 0.5);
            sheet(context, canvas[(stripe + 1) % 2], [a, b, [drop[0], low - 0.42, drop[2]]]);
        }
        context.mesh.tube('oakBeam', from, to, 0.05, 4);
    });
};

/**
 * A truss from `from` to `to`, two chords laced together, bulbs strung along its lower one.
 */
export const addBulbTruss = (
    context: ChunkContext,
    from: Vec3,
    to: Vec3,
    lights: FairLights,
    paint: MaterialKey = 'metalDark',
): void => {
    const { mesh } = context;
    const drop = (point: Vec3): Vec3 => [point[0], point[1] - 0.4, point[2]];
    const span = Math.hypot(to[0] - from[0], to[2] - from[2]);
    mesh.tube(paint, from, to, 0.045, 4);
    mesh.tube(paint, drop(from), drop(to), 0.045, 4);
    const bays = Math.max(2, Math.round(span / 0.8));
    for (let bay = 0; bay < bays; bay++) {
        const [a, b] = [along(from, to, bay / bays), along(from, to, (bay + 1) / bays)];
        mesh.tube(paint, a, drop(b), 0.018, 3);
        mesh.tube(paint, a, drop(a), 0.018, 3);
    }
    const bulbs = Math.max(3, Math.round(span / 0.6));
    const points = Array.from({ length: bulbs }, (_, index): Vec3 => {
        const [x, y, z] = along(from, to, (index + 0.5) / bulbs);
        return [x, y - 0.48, z];
    });
    const [x, y, z] = along(from, to, 0.5);
    bulbFringe(context, points, 0.045, lights, [x, y - 1, z], 7);
};

/** A wall of canvas from `from` to `to`, `height` high, in stripes, stopping whoever walks into it. */
export const addCanvasWall = (context: ChunkContext, from: Vec2, to: Vec2, height: number, canvas: Canvas): void => {
    const { mesh } = context;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const yaw = -Math.atan2(to[1] - from[1], to[0] - from[0]);
    const count = Math.max(1, Math.round(length / 0.9));
    for (let piece = 0; piece < count; piece++) {
        const t = (piece + 0.5) / count;
        const [x, z] = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
        mesh.orientedBox(canvas[piece % 2], [x, height / 2, z], [(length / count) * 1.01, height, 0.07], [0, yaw, 0]);
    }
    for (const [x, z] of [from, to]) {
        mesh.tube('oakBeam', [x, 0, z], [x, height + 0.2, z], 0.07, 5);
        mesh.sphere('gold', [x, height + 0.26, z], 0.09, 6);
    }
    context.addSegmentCollider(from, to, 0.09);
};

/** A painted flat's timber bracing, seen from behind, along a line at `from` to `to` facing the room. */
export const addFlatBracing = (context: ChunkContext, from: Vec2, to: Vec2, height: number): void => {
    const { mesh } = context;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const bays = Math.max(1, Math.round(length / 2.2));
    const at = (t: number, y: number): Vec3 => [from[0] + (to[0] - from[0]) * t, y, from[1] + (to[1] - from[1]) * t];
    mesh.tube('oakBeam', at(0, height), at(1, height), 0.06, 4);
    mesh.tube('oakBeam', at(0, 0.3), at(1, 0.3), 0.05, 4);
    for (let bay = 0; bay <= bays; bay++) mesh.tube('oakBeam', at(bay / bays, 0), at(bay / bays, height), 0.05, 4);
    for (let bay = 0; bay < bays; bay++)
        mesh.tube('plankOld', at(bay / bays, 0.3), at((bay + 1) / bays, height), 0.035, 4);
};

/** The pitch of a glasshouse's arched ribs, and how far they rise over the eaves, in metres. */
const glasshouse = { rib: 3.1, rise: 2.4, paint: 'fairGreen' } as const;

/**
 * A glasshouse's roof over the whole room: the ceiling opened to the sky, ribs of painted iron arching over
 * it and purlins along them, so the weather and the light come through.
 */
export const addGlazedRoof = (context: ChunkContext, rise: number = glasshouse.rise): void => {
    const { mesh, size, ceilingHeight } = context;
    const rect = { x0: 0.35, z0: 0.35, x1: size - 0.35, z1: size - 0.35 };
    context.ceilingHoles.push(rect);
    context.glazed = true;
    // The sky's light over the whole floor from four places, rather than a lamp to every pane.
    context.addNaturalLight(rect, 3 + size * 1.2);
    for (const x of [size / 4, (size * 3) / 4])
        for (const z of [size / 4, (size * 3) / 4])
            context.addLight([x, ceilingHeight - 0.5, z], {
                color: 0xffe2c0,
                candela: 30,
                behavior: { kind: 'steady' },
            });
    const height = (x: number) => ceilingHeight + rise * Math.sin((Math.PI * (x - rect.x0)) / (rect.x1 - rect.x0));
    const segments = 10;
    const xs = Array.from({ length: segments + 1 }, (_, index) => rect.x0 + ((rect.x1 - rect.x0) * index) / segments);
    const ribs = Math.round((rect.z1 - rect.z0) / glasshouse.rib);
    const zs = Array.from({ length: ribs + 1 }, (_, index) => rect.z0 + ((rect.z1 - rect.z0) * index) / ribs);
    for (const z of zs) {
        for (let index = 0; index < segments; index++)
            mesh.tube(
                glasshouse.paint,
                [xs[index], height(xs[index]), z],
                [xs[index + 1], height(xs[index + 1]), z],
                0.08,
                4,
            );
        mesh.tube(glasshouse.paint, [rect.x0, ceilingHeight, z], [rect.x1, ceilingHeight, z], 0.035, 3);
        for (let index = 2; index < segments; index += 2)
            mesh.tube(glasshouse.paint, [xs[index], ceilingHeight, z], [xs[index], height(xs[index]), z], 0.025, 3);
    }
    for (let index = 0; index <= segments; index++)
        mesh.tube(
            glasshouse.paint,
            [xs[index], height(xs[index]), rect.z0],
            [xs[index], height(xs[index]), rect.z1],
            0.04,
            3,
        );
    // The glazing bars, fine between the ribs.
    for (let bar = 0; bar < ribs * 4; bar++) {
        const z = rect.z0 + ((rect.z1 - rect.z0) * (bar + 0.5)) / (ribs * 4);
        for (let index = 0; index < segments; index += 1)
            mesh.tube('frame', [xs[index], height(xs[index]), z], [xs[index + 1], height(xs[index + 1]), z], 0.016, 3);
    }
};

export type CoasterOptions = {
    /** The points the track runs through, `[x, height, z]`, in order. */
    path: readonly Vec3[];
    paint: MaterialKey;
    timber: MaterialKey;
    /** Every how many points a bent stands under the track. */
    bent?: number;
};

/** Half the gauge of a scenic railway's track, in metres. */
const gauge = 0.45;

/**
 * A scenic railway's track along `path`: two rails on sleepers, and under it bents of timber braced crosswise,
 * standing only where the ground is free and the track is high enough to walk under.
 */
export const addCoasterTrack = (context: ChunkContext, { path, paint, timber, bent = 3 }: CoasterOptions): void => {
    const { mesh } = context;
    const side = (index: number): Vec2 => {
        const [a, b] = [path[Math.max(0, index - 1)], path[Math.min(path.length - 1, index + 1)]];
        const [x, z] = [b[0] - a[0], b[2] - a[2]];
        const length = Math.hypot(x, z) || 1;
        return [(-z / length) * gauge, (x / length) * gauge];
    };
    const rail = (index: number, sign: number, drop = 0): Vec3 => {
        const [x, y, z] = path[index];
        const [sx, sz] = side(index);
        return [x + sx * sign, y - drop, z + sz * sign];
    };
    for (let index = 0; index + 1 < path.length; index++) {
        for (const sign of [-1, 1]) {
            mesh.tube(paint, rail(index, sign), rail(index + 1, sign), 0.055, 5);
            mesh.tube(timber, rail(index, sign * 1.25, 0.25), rail(index + 1, sign * 1.25, 0.25), 0.07, 4);
        }
        for (const t of [0.25, 0.75])
            mesh.tube(
                timber,
                along(rail(index, -1.3, 0.1), rail(index + 1, -1.3, 0.1), t),
                along(rail(index, 1.3, 0.1), rail(index + 1, 1.3, 0.1), t),
                0.06,
                4,
            );
    }
    for (let index = 1; index < path.length - 1; index += bent) {
        const [left, right] = [rail(index, -1.5, 0.25), rail(index, 1.5, 0.25)];
        if (left[1] < 2.6) continue;

        const feet = [left, right].map(([x, , z]): Vec2 => [x, z]);
        if (!feet.every((foot) => context.placement.claim(rectAround(foot, 0.16), { borderMargin: 0.15 }))) continue;

        const grounds = feet.map((foot) => context.groundHeight(foot) - 0.2);
        for (const [each, [x, z]] of feet.entries()) {
            mesh.tube(timber, [x, grounds[each], z], [x, left[1], z], 0.085, 5);
            context.addCircleCollider([x, z], 0.12);
        }
        mesh.tube(timber, left, right, 0.07, 4);
        for (let low = 2.4; low + 1.8 < left[1]; low += 2.2) {
            mesh.tube(timber, [feet[0][0], low, feet[0][1]], [feet[1][0], low + 1.8, feet[1][1]], 0.035, 3);
            mesh.tube(timber, [feet[1][0], low, feet[1][1]], [feet[0][0], low + 1.8, feet[0][1]], 0.035, 3);
            mesh.tube(timber, [feet[0][0], low + 1.8, feet[0][1]], [feet[1][0], low + 1.8, feet[1][1]], 0.035, 3);
        }
    }
};
