import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/**
 * A stand of corn taller than a head: a few layers of cards of stalks along each face it shows, a dark heart
 * inside so no light comes through, and tassels ragged over the top. A card is two triangles, so a whole
 * field of it costs less than one tree.
 */

/** How tall the corn stands, and how wide one card of its stalks is, in metres. */
const corn = { height: [2.35, 3] as Vec2, width: 1.25, step: 0.85 } as const;

/** One card of stalks standing from the ground at `from` to `to`, `height` tall. */
export const addCornCard = (context: ChunkContext, from: Vec2, to: Vec2, height: number): void => {
    const { mesh, random } = context;
    const [a, b] = [context.groundHeight(from) - 0.05, context.groundHeight(to) - 0.05];
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(dx, dz) || 1;
    const normal: Vec3 = [(-dz / length) * 0.5, 0.8, (dx / length) * 0.5];
    const [u0, u1] = random.chance(0.5) ? [0, 1] : [1, 0];
    mesh.quad(
        'cornStalk',
        [
            [from[0], a, from[1]],
            [to[0], b, to[1]],
            [to[0], b + height, to[1]],
            [from[0], a + height, from[1]],
        ],
        normal,
        [
            [u0, 0],
            [u1, 0],
            [u1, 1],
            [u0, 1],
        ],
    );
};

/**
 * Cards along a face of a stand from `from` to `to`, whose open side lies toward `outward`: two ranks, the
 * front one `depth` metres out from that line, set a little askew of one another.
 */
export const addCornCards = (context: ChunkContext, from: Vec2, to: Vec2, outward: Vec2, depth = 0): void => {
    const { random } = context;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (length < 0.2) return;

    const along: Vec2 = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
    const count = Math.max(1, Math.round(length / corn.step));
    const at = (metres: number, out: number): Vec2 => [
        from[0] + along[0] * metres + outward[0] * out,
        from[1] + along[1] * metres + outward[1] * out,
    ];
    for (const [rank, offset] of [
        [0, -0.04],
        [1, -0.45],
    ]) {
        for (let index = 0; index < count; index++) {
            const middle = ((index + 0.5 + rank * 0.4) * length) / count;
            const half = Math.min(corn.width, length + 0.2) / 2;
            const out = depth + offset + random.range(-0.07, 0.03);
            const skew = random.range(-0.1, 0.1);
            addCornCard(
                context,
                at(Math.max(0, middle - half), out - skew),
                at(Math.min(length, middle + half), out + skew),
                random.range(...corn.height) - rank * 0.1,
            );
        }
    }
};

/** The dark heart of a stand over `rect`, set in from its edges, and tassels standing ragged over it. */
export const addCornCore = (context: ChunkContext, rect: Rect): void => {
    const { mesh, random } = context;
    const inset = 0.45;
    const inner = { x0: rect.x0 + inset, z0: rect.z0 + inset, x1: rect.x1 - inset, z1: rect.z1 - inset };
    if (inner.x1 > inner.x0 && inner.z1 > inner.z0) {
        const foot = Math.min(context.groundHeight([inner.x0, inner.z0]), context.groundHeight([inner.x1, inner.z1]));
        mesh.box('cornShade', [inner.x0, foot - 0.2, inner.z0], [inner.x1, foot + 1.75, inner.z1], ['bottom']);
    }
    const spacing = 1.3;
    for (let x = rect.x0 + 0.5; x < rect.x1 - 0.3; x += spacing) {
        for (let z = rect.z0 + 0.5; z < rect.z1 - 0.3; z += spacing) {
            const angle = random.range(0, Math.PI);
            const [dx, dz] = [Math.cos(angle) * 0.65, Math.sin(angle) * 0.65];
            const at: Vec2 = [x + random.range(-0.3, 0.3), z + random.range(-0.3, 0.3)];
            const clamped = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
            addCornCard(
                context,
                [clamped(at[0] - dx, rect.x0, rect.x1), clamped(at[1] - dz, rect.z0, rect.z1)],
                [clamped(at[0] + dx, rect.x0, rect.x1), clamped(at[1] + dz, rect.z0, rect.z1)],
                random.range(...corn.height),
            );
        }
    }
};
