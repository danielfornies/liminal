import { directionTo, distanceBetween } from '../../shared/geometry';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/** How far off the floor a hung sheet ends, and how many pegs hold it. */
const hem = 0.13;
const pegs = 5;

/** A wet sheet pegged along a rail at `top` from `from` to `to`, almost to the floor, stirring a little by itself. */
export const addHungSheet = (context: ChunkContext, from: Vec2, to: Vec2, top: number): void => {
    const { mesh, random } = context;
    const length = distanceBetween(from, to);
    const [ux, uz] = directionTo(from, to);
    const [folds, start] = [length * random.range(1.3, 1.9), random.range(0, Math.PI * 2)];
    // `down` runs from 0 at the rail to 1 at the hem, and the folds deepen with it.
    const cloth = (t: number, down: number): Vec3 => {
        const wave = Math.sin(start + t * folds * Math.PI * 2) + Math.sin(start * 3 + t * folds * 2.7) * 0.5;
        const out = wave * (0.015 + down * 0.085);
        const sag = Math.abs(Math.sin(t * pegs * Math.PI)) * 0.07 * (1 - down);
        const height = top - sag - down * (top - hem + Math.sin(start * 2 + t * 9) * 0.035);
        return [from[0] + ux * length * t - uz * out, height, from[1] + uz * length * t + ux * out];
    };
    const facing = (t: number, down: number, side: 1 | -1): Vec3 => {
        const [before, after] = [cloth(t - 0.01, down), cloth(t + 0.01, down)];
        const [dx, dz] = [after[0] - before[0], after[2] - before[2]];
        const across = Math.hypot(dx, dz);
        return [(-dz / across) * side, 0, (dx / across) * side];
    };
    const steps = Math.ceil(length * 7);
    const middle: Vec3 = [(from[0] + to[0]) / 2, top, (from[1] + to[1]) / 2];
    mesh.driven(
        {
            kind: 'rock',
            pivot: middle,
            axis: [ux, 0, uz],
            angle: 0.014,
            rate: random.range(0.09, 0.14),
            phase: random.next(),
        },
        () => {
            for (let step = 0; step < steps; step++)
                for (const [upper, lower] of [
                    [0, 0.45],
                    [0.45, 1],
                ]) {
                    const [a, b] = [step / steps, (step + 1) / steps];
                    for (const side of [1, -1] as const)
                        mesh.smoothQuad(
                            'wetSheet',
                            [cloth(a, lower), cloth(b, lower), cloth(b, upper), cloth(a, upper)],
                            [
                                facing(a, lower, side),
                                facing(b, lower, side),
                                facing(b, upper, side),
                                facing(a, upper, side),
                            ],
                        );
                }
        },
    );
    context.addSegmentCollider(from, to, 0.1, { bottom: 0, top });
};

/**
 * A rack of linen `length` along x and `height` high, open to both sides, its shelves packed with folded sheets to the
 * very top.
 */
export const addLinenRack = (context: ChunkContext, placement: PropPlacement, length: number, height: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [half, deep] = [length / 2, 0.5];
        for (const x of [-half, half])
            for (const z of [-deep, deep])
                mesh.box('metalPaint', [x - 0.025, 0, z - 0.025], [x + 0.025, height, z + 0.025]);
        const pitch = 0.46;
        const levels = Math.floor((height - 0.1) / pitch);
        for (let level = 0; level < levels; level++) {
            const y = 0.12 + level * pitch;
            mesh.box('metalPaint', [-half, y - 0.03, -deep], [half, y, deep]);
            const count = level > 0 && level < 5 ? 6 : 4;
            const wide = (length - 0.1) / count;
            for (const side of [-1, 1])
                for (let pile = 0; pile < count; pile++) {
                    if (random.chance(0.06)) continue;

                    const x = -half + 0.05 + (pile + 0.5) * wide + random.range(-0.02, 0.02);
                    const [near, far] = [0.03, deep - random.range(0.02, 0.1)];
                    mesh.box(
                        'foldedLinen',
                        [x - wide / 2 + 0.03, y, side === 1 ? near : -far],
                        [x + wide / 2 - 0.03, y + random.range(0.2, 0.39), side === 1 ? far : -near],
                        ['bottom'],
                    );
                }
        }
        context.addBoxCollider({ x0: -half - 0.03, z0: -deep - 0.03, x1: half + 0.03, z1: deep + 0.03 });
    });
