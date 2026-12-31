import { type MaterialKey, repeatMetersOf } from '../../materials/materialCatalog';
import { polar } from '../../shared/geometry';
import { lerp } from '../../shared/math';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { type GuardOptions, guardFor, guardHeightOf, isMassive } from './organic';

/**
 * What runs along a spiral stair: guards and handrails drawn as one curve the whole way round, rather than
 * step by step. They only draw; the stair itself stops a body at its edges.
 */

/** The curve a spiral's edge follows, `radius` from its middle, climbing or falling from `from` to `to`. */
export type Helix = { center: Vec2; radius: number; startAngle: number; sweep: number; from: number; to: number };

/** The longest straight piece of a curve, in radians: short enough that it reads as round. */
const curveStep = 0.18;
/** How far apart the few posts of a light guard stand, along the edge. */
const postSpacing = 1.7;

/** How many pieces a helix is drawn in. */
const piecesOf = ({ sweep }: Helix): number => Math.max(2, Math.ceil(Math.abs(sweep) / curveStep));

/** The point `share` of the way along a helix, `lift` above it and `out` further from its middle. */
const alongHelix = (helix: Helix, share: number, lift: number, out = 0): Vec3 => {
    const [x, z] = polar(helix.center, helix.startAngle + helix.sweep * share, helix.radius + out);
    return [x, lerp(helix.from, helix.to, share) + lift, z];
};

/** A round bar bent along a helix, `lift` above it, its ends rounded off. */
const addBentBar = (
    context: ChunkContext,
    helix: Helix,
    { material, lift, radius, sides }: { material: MaterialKey; lift: number; radius: number; sides: number },
): void => {
    const pieces = piecesOf(helix);
    const at = (index: number) => alongHelix(helix, index / pieces, lift);
    for (let index = 0; index < pieces; index++)
        context.mesh.tube(material, at(index), at(index + 1), radius, sides, index === 0 || index === pieces - 1);
};

/**
 * One face of a band bent along a helix, `out` from it and between two heights over it, facing away from the
 * middle (`facing` 1) or towards it. Its texture runs on along the curve.
 */
const addBentFace = (
    context: ChunkContext,
    helix: Helix,
    material: MaterialKey,
    { out, lifts, facing }: { out: number; lifts: Vec2; facing: 1 | -1 },
): void => {
    const pieces = piecesOf(helix);
    const [repeatU, repeatV] = repeatMetersOf(material);
    const length = Math.abs(helix.sweep) * helix.radius;
    const normal = (share: number): Vec3 => {
        const angle = helix.startAngle + helix.sweep * share;
        return [Math.cos(angle) * facing, 0, Math.sin(angle) * facing];
    };
    for (let index = 0; index < pieces; index++) {
        const [a, b] = [index / pieces, (index + 1) / pieces];
        const corners: [Vec3, Vec3, Vec3, Vec3] = [
            alongHelix(helix, a, lifts[0], out),
            alongHelix(helix, b, lifts[0], out),
            alongHelix(helix, b, lifts[1], out),
            alongHelix(helix, a, lifts[1], out),
        ];
        const [u0, u1] = [(a * length) / repeatU, (b * length) / repeatU];
        const [na, nb] = [normal(a), normal(b)];
        context.mesh.smoothQuad(
            material,
            corners,
            [na, nb, nb, na],
            [
                [u0, corners[0][1] / repeatV],
                [u1, corners[1][1] / repeatV],
                [u1, corners[2][1] / repeatV],
                [u0, corners[3][1] / repeatV],
            ],
        );
    }
};

/** A solid band bent along a helix, from `lifts[0]` to `lifts[1]` over it and `outs` from it, closed all round. */
const addBentBand = (context: ChunkContext, helix: Helix, material: MaterialKey, outs: Vec2, lifts: Vec2): void => {
    const pieces = piecesOf(helix);
    addBentFace(context, helix, material, { out: outs[0], lifts, facing: -1 });
    addBentFace(context, helix, material, { out: outs[1], lifts, facing: 1 });
    const line = (out: number, lift: number) =>
        Array.from({ length: pieces + 1 }, (_, index) => alongHelix(helix, index / pieces, lift, out));
    context.mesh.strip(material, line(outs[0], lifts[1]), line(outs[1], lifts[1]), [0, 1, 0]);
    context.mesh.strip(material, line(outs[0], lifts[0]), line(outs[1], lifts[0]), [0, -1, 0]);
    for (const share of [0, 1]) {
        const angle = helix.startAngle + helix.sweep * share;
        const away = Math.sign(helix.sweep) * (share ? 1 : -1);
        context.mesh.quad(
            material,
            [
                alongHelix(helix, share, lifts[0], outs[0]),
                alongHelix(helix, share, lifts[0], outs[1]),
                alongHelix(helix, share, lifts[1], outs[1]),
                alongHelix(helix, share, lifts[1], outs[0]),
            ],
            [-Math.sin(angle) * away, 0, Math.cos(angle) * away],
        );
    }
};

/**
 * The guard along the open edge of a spiral of `steps` steps, sweeping round it in one curve, in the manner of
 * the guard asked for:
 * - a massive one is a solid band that hides the ends of the steps, a seam of light along it where it has one;
 * - glass is one bent sheet clamped to the steps, with a handrail along its top and no posts;
 * - any other is a handrail over slim bent bars, on a few posts far apart, fixed to the steps' ends.
 *
 * `helix` runs along the steps' very edge, at the height of their nosings.
 */
export const addSpiralGuard = (context: ChunkContext, helix: Helix, steps: number, asked: GuardOptions): void => {
    const guard = guardFor(context, asked);
    const style = guard.style ?? 'railing';
    if (style === 'none') return;

    const height = guard.height ?? guardHeightOf(style);
    const { mesh } = context;
    if (isMassive(style)) {
        const outs: Vec2 = [-0.1, 0.015];
        addBentBand(context, helix, guard.material ?? 'concrete', outs, [-0.36, height]);
        if (style !== 'seamed') return;

        const lifts: Vec2 = [height * 0.78, height * 0.78 + 0.025];
        addBentFace(context, helix, 'lightSeam', { out: outs[0] - 0.004, lifts, facing: -1 });
        addBentFace(context, helix, 'lightSeam', { out: outs[1] + 0.004, lifts, facing: 1 });
        return;
    }
    const material = guard.material ?? 'metalDark';
    const thick = style === 'tube' || style === 'timber';
    addBentBar(context, helix, { material, lift: height, radius: thick ? 0.034 : 0.026, sides: 8 });
    if (style === 'glass') {
        for (const facing of [1, -1] as const)
            addBentFace(context, helix, 'glass', { out: 0, lifts: [-0.2, height], facing });
        return;
    }
    // The bars under the handrail run from the first post to the last, each half a step in from its end.
    const [turn, rise] = [helix.sweep / steps, (helix.to - helix.from) / steps];
    const between: Helix = {
        ...helix,
        startAngle: helix.startAngle + turn / 2,
        sweep: helix.sweep - turn,
        from: helix.from + rise / 2,
        to: helix.to - rise / 2,
    };
    for (const share of style === 'tube' ? [0.5] : [0.3, 0.62])
        addBentBar(context, between, { material, lift: height * share, radius: thick ? 0.016 : 0.011, sides: 5 });

    const length = Math.abs(helix.sweep) * helix.radius;
    const posts = Math.max(1, Math.round(length / postSpacing));
    for (let index = 0; index <= posts; index++) {
        // In the middle of a step, so it lies against the end of that one.
        const share = (Math.min(steps - 1, Math.round((index / posts) * (steps - 1))) + 0.5) / steps;
        const [x, y, z] = alongHelix(helix, share, 0);
        mesh.tube(material, [x, y - 0.13, z], [x, y + height, z], thick ? 0.022 : 0.015, 6, true);
    }
};

/** A slim handrail following a round wall up a spiral, on brackets, each end turned back into the wall. */
export const addWallHandrail = (context: ChunkContext, wall: Helix, material: MaterialKey): void => {
    const [lift, standoff] = [0.92, 0.075];
    const length = Math.abs(wall.sweep) * wall.radius;
    // It stops a little short of the stair at both ends, clear of the doorway at the foot and the landing at the head.
    const margin = Math.min(0.2, 0.3 / length);
    const climb = wall.to - wall.from;
    const helix: Helix = {
        ...wall,
        startAngle: wall.startAngle + wall.sweep * margin,
        sweep: wall.sweep * (1 - margin * 2),
        from: wall.from + climb * margin,
        to: wall.to - climb * margin,
    };
    const at = (share: number, off: number, drop = 0): Vec3 => alongHelix(helix, share, lift - drop, -off);
    const brackets = Math.max(2, Math.round(length / 1.3));
    const { mesh } = context;
    context.withDetail('wall-handrail', () => {
        addBentBar(context, { ...helix, radius: helix.radius - standoff }, { material, lift, radius: 0.021, sides: 8 });
        for (const end of [0, 1]) {
            mesh.sphere(material, at(end, standoff), 0.021, 8);
            mesh.tube(material, at(end, standoff), at(end, -0.02), 0.021, 8);
        }
        for (let index = 0; index < brackets; index++) {
            const share = (index + 0.5) / brackets;
            mesh.tube(material, at(share, -0.02, 0.07), at(share, standoff, 0.07), 0.008, 5);
            mesh.tube(material, at(share, standoff, 0.075), at(share, standoff, 0.01), 0.008, 5);
            mesh.tube(material, at(share, -0.02, 0.07), at(share, 0.008, 0.07), 0.028, 10, true);
        }
    });
};
