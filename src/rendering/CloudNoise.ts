import { Data3DTexture, LinearFilter, RepeatWrapping, RGFormat } from 'three';
import { texture3D } from 'three/tsl';
import { hash, SeededRandom } from '../shared/random';

/** Texels a side of the clouds' noise, which repeats every side. */
export const cloudNoiseSize = 48;

/** Cells to a side of each octave of the billows, and of the lumps they are heaped into and frayed by. */
const octaves = [4, 8, 16] as const;
const lumps = { broad: 4, fluff: 8 } as const;

/** How long a frame may spend on the noise, in milliseconds, while nothing near needs it yet, and once something does. */
const bakeBudget = { ahead: 1, needed: 3 } as const;

/** Where each texel along a side falls among `period` cells: the cell, the one after it, and how far between, eased. */
const cellsAlong = (period: number) =>
    Array.from({ length: cloudNoiseSize }, (_, texel) => {
        const at = ((texel + 0.5) / cloudNoiseSize) * period;
        const cell = Math.floor(at);
        const fraction = at - cell;
        return { at, cell, next: (cell + 1) % period, eased: fraction * fraction * (3 - 2 * fraction) };
    });

type Cells = ReturnType<typeof cellsAlong>;

/** The lattice points a scattered lump lies in, laid out as offsets round a cell. */
const around = [-1, 0, 1] as const;

const mixed = (from: number, to: number, t: number) => from + (to - from) * t;

/** Smooth noise at the texel `x`, `y`, `z`, from a lattice of values `period` cells a side. */
const smoothAt = (values: Float32Array, period: number, cells: Cells, x: number, y: number, z: number): number => {
    const [a, b, c] = [cells[x], cells[y], cells[z]];
    const row = (j: number, k: number) => {
        const start = j * period + k * period * period;
        return mixed(values[start + a.cell], values[start + a.next], a.eased);
    };
    return mixed(
        mixed(row(b.cell, c.cell), row(b.next, c.cell), b.eased),
        mixed(row(b.cell, c.next), row(b.next, c.next), b.eased),
        c.eased,
    );
};

/** Rounded lumps at that texel: 1 at the nearest of the scattered `points`, falling away from it. */
const lumpAt = (points: Float32Array, period: number, cells: Cells, x: number, y: number, z: number): number => {
    const [a, b, c] = [cells[x], cells[y], cells[z]];
    let nearest = Number.POSITIVE_INFINITY;
    for (const k of around) {
        const plane = ((c.cell + k + period) % period) * period * period;
        for (const j of around) {
            const line = plane + ((b.cell + j + period) % period) * period;
            for (const i of around) {
                const index = (line + ((a.cell + i + period) % period)) * 3;
                const dx = a.cell + i + points[index] - a.at;
                const dy = b.cell + j + points[index + 1] - b.at;
                const dz = c.cell + k + points[index + 2] - c.at;
                nearest = Math.min(nearest, dx * dx + dy * dy + dz * dz);
            }
        }
    }
    return Math.max(0, 1 - Math.sqrt(nearest));
};

const volumeOf = (data: Uint8Array<ArrayBuffer>, size: number): Data3DTexture => {
    const volume = new Data3DTexture(data, size, size, size);
    Object.assign(volume, {
        format: RGFormat,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        wrapS: RepeatWrapping,
        wrapT: RepeatWrapping,
        wrapR: RepeatWrapping,
        unpackAlignment: 1,
        needsUpdate: true,
    });
    return volume;
};

/**
 * The noise every cloud marched through is made of, the sea of cloud and the thunderheads alike, repeating on every
 * side: in red, broad billows (smooth noise heaped into rounded lumps); in green, finer lumps that fray their edges
 * into fluff. It is baked a few rows a frame from the first frame on, so no frame waits for it, and is empty till then.
 */
export class CloudNoise {
    /** One texel of no cloud until the noise is baked. */
    readonly volume = texture3D(volumeOf(new Uint8Array([0, 0]), 1));
    /** What it holds, a pair of bytes a texel. */
    readonly data = new Uint8Array(cloudNoiseSize ** 3 * 2);
    private readonly cells = new Map<number, Cells>(
        [...octaves, ...Object.values(lumps)].map((period) => [period, cellsAlong(period)]),
    );
    private readonly lattices: { period: number; values: Float32Array }[];
    private readonly broad: Float32Array;
    private readonly fluff: Float32Array;
    /** Rows baked so far. */
    private row = 0;

    constructor() {
        const random = new SeededRandom(hash(5113, 'cloud sea'));
        const draws = (count: number) => Float32Array.from({ length: count }, () => random.next());
        this.lattices = octaves.map((period) => ({ period, values: draws(period ** 3) }));
        this.broad = draws(lumps.broad ** 3 * 3);
        this.fluff = draws(lumps.fluff ** 3 * 3);
    }

    get isBaked(): boolean {
        return this.row === cloudNoiseSize ** 2;
    }

    /** Bakes a little more of the noise: all of it `atOnce`, or as much as a frame can spare, more where it is `needed`. */
    bake(needed: boolean, atOnce = false): void {
        if (this.isBaked) return;

        const budget = needed ? bakeBudget.needed : bakeBudget.ahead;
        const deadline = atOnce ? Number.POSITIVE_INFINITY : performance.now() + budget;
        while (!this.isBaked && performance.now() < deadline) this.bakeRow(this.row++);
        if (this.isBaked) this.volume.value = volumeOf(this.data, cloudNoiseSize);
    }

    private cellsOf(period: number): Cells {
        return this.cells.get(period) ?? cellsAlong(period);
    }

    private bakeRow(row: number): void {
        const [y, z] = [row % cloudNoiseSize, Math.floor(row / cloudNoiseSize)];
        const smooth = this.lattices.map((lattice) => ({ ...lattice, cells: this.cellsOf(lattice.period) }));
        const [broadCells, fluffCells] = [this.cellsOf(lumps.broad), this.cellsOf(lumps.fluff)];
        for (let x = 0; x < cloudNoiseSize; x++) {
            let sum = 0;
            smooth.forEach(({ period, values, cells }, octave) => {
                sum += smoothAt(values, period, cells, x, y, z) * 0.5 ** octave;
            });
            const heaped = (sum / 1.75) * 0.45 + lumpAt(this.broad, lumps.broad, broadCells, x, y, z) * 0.8 - 0.2;
            const index = (x + row * cloudNoiseSize) * 2;
            this.data[index] = Math.round(Math.min(1, Math.max(0, heaped)) * 255);
            this.data[index + 1] = Math.round(lumpAt(this.fluff, lumps.fluff, fluffCells, x, y, z) * 255);
        }
    }
}
