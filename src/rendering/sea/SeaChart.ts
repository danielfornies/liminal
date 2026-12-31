import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat } from 'three';
import type { SeaProfile } from '../../design/coastLand';
import type { WaveAshore } from '../../design/greatWave';
import type { ShoreShares } from '../../design/seaFloors';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { clamp } from '../../shared/math';
import type { Vec2 } from '../../types/geometry';

/** What the chart asks of the world. */
export type SeaWorld = {
    /** Which sea it is, by how its bed goes down. */
    profile: SeaProfile;
    /** The world height of the sea by a point; none where the world has none. */
    levelAt: (point: Vec2) => number | undefined;
    /** How deep a sea at `level` is at a point, below 0 where it is dry, and how far out from the waterline that lies. */
    seaAt: (point: Vec2, level: number) => { depth: number; out: number };
    /** The shores whose water it is at a point, and how much of it is each one's. */
    shoresAt: (point: Vec2) => ShoreShares;
    /** The way out to the open sea from every bay, a unit vector. */
    outToSea: Vec2;
    /** The great wave off the bay by a point. */
    waveAt: (point: Vec2) => WaveAshore;
    /** How near it had come when the world was last left. */
    waveNear: number;
};

/**
 * How the sea round the player is charted: `texels` a side, `meters` apart, drawn afresh once they are `moves` metres
 * from its middle, `rows` a frame. Depths past `deepest` all read the same.
 */
const chartConfig = { texels: 144, meters: 2, moves: 24, rows: 6, deepest: 500 } as const;

const span = chartConfig.texels * chartConfig.meters;

/** A chart as it lies in the world, and what it holds of each texel: see `u_seaChart`. */
type Sheet = { corner: Vec2; level: number; depths: Float32Array; outs: Float32Array; wet: boolean };

const blankSheet = (corner: Vec2, level: number): Sheet => ({
    corner,
    level,
    depths: new Float32Array(chartConfig.texels ** 2),
    outs: new Float32Array(chartConfig.texels ** 2),
    wet: false,
});

/**
 * A chart of the sea round the player, for the shaders: how deep it is, and how far out and which way out from the
 * waterline a point lies. The next is drawn up a few rows a frame while the last is used.
 */
export class SeaChart {
    private shown?: Sheet;
    private drawing?: Sheet & { row: number };
    private readonly data = new Uint16Array(chartConfig.texels ** 2 * 4);
    private readonly texture: DataTexture;

    constructor(
        private readonly shared: SharedUniforms,
        private readonly world: SeaWorld,
    ) {
        const { texels } = chartConfig;
        this.texture = new DataTexture(this.data, texels, texels, RGBAFormat, HalfFloatType);
        this.texture.minFilter = LinearFilter;
        this.texture.magFilter = LinearFilter;
        this.texture.needsUpdate = true;
        shared.u_seaChart.value = this.texture;
    }

    /** The level of the sea it shows; undefined while none of it is within the chart. */
    get level(): number | undefined {
        return this.shown?.wet ? this.shown.level : undefined;
    }

    /** Forgets the chart, for a world whose plan has changed. */
    invalidate(): void {
        this.drawing = undefined;
        this.shown = undefined;
    }

    /** Keeps the chart round `focus`, drawing `rows` of the next, or all of it at once. */
    update(focus: Vec2, whole = false): void {
        const { moves, meters, texels, rows } = chartConfig;
        const middle = this.shown && ([this.shown.corner[0] + span / 2, this.shown.corner[1] + span / 2] as const);
        const level = this.world.levelAt(focus);
        if (level === undefined) return;

        const away = middle
            ? Math.max(Math.abs(focus[0] - middle[0]), Math.abs(focus[1] - middle[1]))
            : Number.POSITIVE_INFINITY;
        if (!this.drawing && (away > moves || this.shown?.level !== level)) {
            const corner = focus.map((at) => (Math.round(at / meters) - texels / 2) * meters) as Vec2;
            this.drawing = { ...blankSheet(corner, level), row: 0 };
        }
        if (!this.drawing) return;

        const last = whole ? texels : Math.min(texels, this.drawing.row + rows);
        for (; this.drawing.row < last; this.drawing.row++) this.draw(this.drawing, this.drawing.row);
        if (this.drawing.row >= texels) this.show(this.drawing);
    }

    /** The sea at a point, as the shaders read it, and which way is out; undefined off the chart. */
    at([x, z]: Vec2): { depth: number; out: number; outward: Vec2 } | undefined {
        const { shown } = this;
        const { meters, texels } = chartConfig;
        if (!shown) return undefined;

        const [u, v] = [(x - shown.corner[0]) / meters - 0.5, (z - shown.corner[1]) / meters - 0.5];
        if (u < 0 || v < 0 || u >= texels - 1 || v >= texels - 1) return undefined;

        const at = Math.floor(v) * texels + Math.floor(u);
        const [s, t] = [u % 1, v % 1];
        const read = (values: Float32Array) =>
            (values[at] * (1 - s) + values[at + 1] * s) * (1 - t) +
            (values[at + texels] * (1 - s) + values[at + texels + 1] * s) * t;
        // Over a few metres, so a wrinkle in the shore does not turn it.
        const reach = 3;
        const slope = (step: number) => {
            const [before, after] = [shown.outs[at - step * reach], shown.outs[at + step * reach]];
            return (after ?? 0) - (before ?? 0);
        };
        const [along, across] = [slope(1), slope(texels)];
        const steep = Math.hypot(along, across) || 1;
        return { depth: read(shown.depths), out: read(shown.outs), outward: [along / steep, across / steep] };
    }

    private draw(sheet: Sheet, row: number): void {
        const { texels, meters, deepest } = chartConfig;
        for (let column = 0; column < texels; column++) {
            const point: Vec2 = [sheet.corner[0] + (column + 0.5) * meters, sheet.corner[1] + (row + 0.5) * meters];
            const { depth, out } = this.world.seaAt(point, sheet.level);
            const at = row * texels + column;
            sheet.depths[at] = Math.min(deepest, depth);
            sheet.outs[at] = clamp(out, -200, 600);
            if (depth > 0) sheet.wet = true;
        }
    }

    private show(sheet: Sheet): void {
        const { texels, meters } = chartConfig;
        const { depths, outs } = sheet;
        const { data } = this;
        for (let row = 0; row < texels; row++)
            for (let column = 0; column < texels; column++) {
                const at = row * texels + column;
                const [left, right] = [at - (column > 0 ? 1 : 0), at + (column < texels - 1 ? 1 : 0)];
                const [above, under] = [at - (row > 0 ? texels : 0), at + (row < texels - 1 ? texels : 0)];
                const [x, z] = [outs[right] - outs[left], outs[under] - outs[above]];
                const length = Math.hypot(x, z) || 1;
                const texel = [depths[at], outs[at], x / length, z / length];
                texel.forEach((value, channel) => {
                    data[at * 4 + channel] = DataUtils.toHalfFloat(value);
                });
            }
        this.texture.needsUpdate = true;
        this.shared.u_seaWindow.value.set(sheet.corner[0], sheet.corner[1], 1 / (texels * meters), 0);
        this.shown = sheet;
        this.drawing = undefined;
    }
}
