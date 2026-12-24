import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three';
import { clamp, smoothstep } from '../../shared/math';
import { hash, SeededRandom } from '../../shared/random';

/** Texels along each side of the pattern. */
const size = 256;
/** Fine ripples that cross every way: how many, and how many of the longest and the shortest fit across the pattern. */
const ripples = { count: 34, longest: 3, shortest: 26 } as const;
/** Rounds of the scattered bubbles the foam's lace is drawn round, by how many fit across the pattern. */
const bubbles = [7, 15, 33] as const;
/** Rows worked out at a go, so that no frame waits for it. */
const rowsAtOnce = 4;

/**
 * The pattern the sea is drawn with, repeating on every side: in red the lace that foam leaves between its bubbles, in
 * green a smooth unevenness, in blue and alpha the slope of fine ripples along `x` and `z`, a half being level. It is
 * worked out a few rows a call, and drawn once it is whole.
 */
export class SeaPattern {
    private readonly data = new Uint8Array(size * size * 4);
    private readonly waves: { x: number; y: number; phase: number; steepness: number }[];
    private readonly cells: { across: number; points: Float32Array }[];
    private row = 0;

    constructor() {
        const random = new SeededRandom(hash(7741, 'sea pattern'));
        this.waves = Array.from({ length: ripples.count }, () => {
            const number = ripples.longest * (ripples.shortest / ripples.longest) ** random.next();
            const angle = random.next() * Math.PI * 2;
            const [x, y] = [Math.round(Math.cos(angle) * number), Math.round(Math.sin(angle) * number)];
            return { x, y, phase: random.next() * Math.PI * 2, steepness: 1 / Math.max(1, Math.hypot(x, y)) ** 0.35 };
        });
        this.cells = bubbles.map((across) => ({
            across,
            points: Float32Array.from({ length: across * across * 2 }, () => random.next()),
        }));
    }

    /** Works on it for one frame; the finished texture on the call that finishes it. */
    advance(): DataTexture | undefined {
        if (this.row >= size) return undefined;

        const last = Math.min(size, this.row + rowsAtOnce);
        for (; this.row < last; this.row++) for (let x = 0; x < size; x++) this.paint(x, this.row);
        if (this.row < size) return undefined;

        const pattern = new DataTexture(this.data, size, size, RGBAFormat);
        Object.assign(pattern, {
            wrapS: RepeatWrapping,
            wrapT: RepeatWrapping,
            minFilter: LinearMipmapLinearFilter,
            magFilter: LinearFilter,
            generateMipmaps: true,
            anisotropy: 4,
            needsUpdate: true,
        });
        return pattern;
    }

    private paint(x: number, y: number): void {
        const [u, v] = [(x + 0.5) / size, (y + 0.5) / size];
        let [slopeX, slopeY, level] = [0, 0, 0];
        for (const wave of this.waves) {
            const phase = (wave.x * u + wave.y * v) * Math.PI * 2 + wave.phase;
            const slope = Math.cos(phase) * wave.steepness;
            const length = Math.max(1, Math.hypot(wave.x, wave.y));
            slopeX += (slope * wave.x) / length;
            slopeY += (slope * wave.y) / length;
            level += Math.sin(phase) / length;
        }
        const lace = this.cells.map((cell) => this.lace(cell, u, v));
        const foam = Math.max(lace[0], lace[1] * 0.85, lace[2] * 0.6) * 0.7 + lace[1] * lace[2] * 0.5;
        const at = (y * size + x) * 4;
        this.data[at] = clamp(foam, 0, 1) * 255;
        this.data[at + 1] = clamp(0.5 + level * 0.55, 0, 1) * 255;
        this.data[at + 2] = clamp(0.5 + slopeX * 0.13, 0, 1) * 255;
        this.data[at + 3] = clamp(0.5 + slopeY * 0.13, 0, 1) * 255;
    }

    /** The walls between bubbles: 1 midway between the two nearest points, falling away towards each. */
    private lace({ across, points }: { across: number; points: Float32Array }, u: number, v: number): number {
        const [x, y] = [u * across, v * across];
        const [column, row] = [Math.floor(x), Math.floor(y)];
        let [nearest, second] = [9, 9];
        for (let j = -1; j <= 1; j++)
            for (let i = -1; i <= 1; i++) {
                const cell =
                    ((((row + j) % across) + across) % across) * across + ((((column + i) % across) + across) % across);
                const distance = Math.hypot(column + i + points[cell * 2] - x, row + j + points[cell * 2 + 1] - y);
                if (distance < nearest) [nearest, second] = [distance, nearest];
                else if (distance < second) second = distance;
            }
        return 1 - smoothstep(0, 0.42, second - nearest);
    }
}
