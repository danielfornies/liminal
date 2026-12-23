import { clamp, lerp, smoothstep } from '../../shared/math';
import type { Vec3 } from '../../types/geometry';
import { padded, type Solid, valueNoise } from './sdf';
import { sampleGrid } from './surfaceNets';

/** One pass of a soft blur along the axis whose neighbours lie `stride` apart in `values`, `count` to a line. */
const blurAlong = (values: Float32Array, stride: number, count: number): void => {
    for (let i = 0; i < values.length; i++) {
        if (Math.floor(i / stride) % count !== 0) continue;

        let before = values[i];
        for (let step = 0; step < count; step++) {
            const at = i + step * stride;
            const here = values[at];
            const after = step + 1 < count ? values[at + stride] : here;
            values[at] = 0.25 * before + 0.5 * here + 0.25 * after;
            before = here;
        }
    }
};

/**
 * A solid whose detail finer than about `spread` metres has run together, as wind and rain leave stone: edges round
 * off, folds grow shallow and narrow gaps close. It is sampled once, `cell` apart, so meshing it afterwards is cheap.
 */
export const softened = (solid: Solid, cell: number, spread: number): Solid => {
    const bounds = padded(solid, cell * 2 + spread * 2);
    const [origin, far] = bounds;
    const [nx, ny, nz] = origin.map((from, axis) => Math.ceil((far[axis] - from) / cell) + 2);
    const values = sampleGrid(solid.field, origin, [nx, ny, nz], cell);
    // Each pass spreads a sample by a variance of half a cell squared along each axis.
    const passes = Math.max(1, Math.round(2 * (spread / cell) ** 2));
    for (let pass = 0; pass < passes; pass++) {
        blurAlong(values, 1, nx);
        blurAlong(values, nx, ny);
        blurAlong(values, nx * ny, nz);
    }
    return {
        field: (x, y, z) => {
            const gx = clamp((x - origin[0]) / cell, 0, nx - 1);
            const gy = clamp((y - origin[1]) / cell, 0, ny - 1);
            const gz = clamp((z - origin[2]) / cell, 0, nz - 1);
            const i = Math.min(Math.floor(gx), nx - 2);
            const j = Math.min(Math.floor(gy), ny - 2);
            const k = Math.min(Math.floor(gz), nz - 2);
            const [tx, ty, tz] = [gx - i, gy - j, gz - k];
            const at = i + nx * (j + ny * k);
            const row = (start: number) => lerp(values[start], values[start + 1], tx);
            const sheet = (start: number) => lerp(row(start), row(start + nx), ty);
            // Beyond the samples the solid is at least as far off as they are.
            const beyond = Math.hypot(x - origin[0] - gx * cell, y - origin[1] - gy * cell, z - origin[2] - gz * cell);
            return lerp(sheet(at), sheet(at + nx * ny), tz) + beyond;
        },
        bounds,
    };
};

/**
 * How far a point of a stone's face has worn back, in metres, for one `depth` deep in its worst hollows: wide shallow
 * hollows, and patches gone rough with a grain about `grain` metres across, with smooth stone between.
 */
export const wornBack = ([x, y, z]: Vec3, depth: number, grain: number): number => {
    const hollow = valueNoise(x * 6 + 2, y * 5, z * 6 + 7);
    const rough = smoothstep(-0.15, 0.6, valueNoise(x * 5 + y * 3 + 0.4, y * 4 + 9, z * 5 - y * 2 + 3));
    return depth * (0.45 * Math.max(hollow, 0) + rough * (0.12 + 0.2 * valueNoise(x / grain, y / grain, z / grain)));
};
