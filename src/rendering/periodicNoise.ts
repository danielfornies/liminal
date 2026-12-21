/** Smooth noise from 0 to 1 that repeats every `period` lattice cells, sampled at `point` in cells. */
export const periodicNoise = (lattice: Float32Array, period: number, [x, y, z]: readonly number[]): number => {
    const cell = [Math.floor(x), Math.floor(y), Math.floor(z)];
    const fraction = [x - cell[0], y - cell[1], z - cell[2]].map((f) => f * f * (3 - 2 * f));
    const at = (i: number, j: number, k: number) =>
        lattice[
            ((((cell[0] + i) % period) + period) % period) +
                ((((cell[1] + j) % period) + period) % period) * period +
                ((((cell[2] + k) % period) + period) % period) * period * period
        ];
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
    const [u, v, w] = fraction;
    return lerp(
        lerp(lerp(at(0, 0, 0), at(1, 0, 0), u), lerp(at(0, 1, 0), at(1, 1, 0), u), v),
        lerp(lerp(at(0, 0, 1), at(1, 0, 1), u), lerp(at(0, 1, 1), at(1, 1, 1), u), v),
        w,
    );
};

/** Rounded lumps from 0 to 1 that repeat every `period` cells: 1 at a scattered point, falling away from it. */
export const periodicLumps = (points: Float32Array, period: number, [x, y, z]: readonly number[]): number => {
    const cell = [Math.floor(x), Math.floor(y), Math.floor(z)];
    let nearest = Number.POSITIVE_INFINITY;
    for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++)
            for (let k = -1; k <= 1; k++) {
                const [a, b, c] = [cell[0] + i, cell[1] + j, cell[2] + k];
                const index =
                    (((a % period) + period) % period) +
                    (((b % period) + period) % period) * period +
                    (((c % period) + period) % period) * period * period;
                const dx = a + points[index * 3] - x;
                const dy = b + points[index * 3 + 1] - y;
                const dz = c + points[index * 3 + 2] - z;
                nearest = Math.min(nearest, dx * dx + dy * dy + dz * dz);
            }
    return Math.max(0, 1 - Math.sqrt(nearest));
};
