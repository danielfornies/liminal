import { seaLockConfig } from '../design/seaLock';
import { clamp, lerp, smoothstep } from '../shared/math';
import type { Vec2 } from '../types/geometry';

const { half, height, drain, inlets } = seaLockConfig;

/**
 * How the water in a lock moves: shallow water on a grid of square cells `cell` metres wide, stepped at most `step`
 * seconds at a time. Rates are a second; the rest is in metres.
 */
const basinConfig = {
    cell: 0.07,
    step: 0.006,
    gravity: 9.81,
    /** The pump takes this much at the root of the water's depth, as any hole does: fast at first, and then never quite done. */
    pump: 3.3,
    /** What stands thinner than `under` also runs off between the plates of the floor, at `runs`. */
    film: { under: 0.34, runs: 0.034 },
    /** The least depth the floor's hold is reckoned over. */
    thinnest: 0.008,
    /** How hard the floor holds what runs over it. */
    drag: 0.012,
    /**
     * The water turns as it goes down, as it always does: how much, in square metres a second at `whole` deep, how soon it
     * is brought to it, and how near the drain it turns fastest.
     */
    swirl: { turns: 0.62, whole: 1.6, brings: 1.1, core: 0.16 },
    /** Seconds the pipes take to fill the chamber, how fast they throw the water in, and how wide it lands. */
    fill: { seconds: 14, thrown: 1.5, lands: 0.24, across: 0.62 },
    /** How foam comes of water that is torn, and how soon it is gone. */
    foam: { torn: 0.22, most: 0.9, fades: 0.5 },
    /** How a body moves the water it walks through. */
    body: { radius: 0.27, pulls: 7 },
} as const;

/** A field between four cells, the first of them `at`: `s` of the way along x, `t` along z. */
const between = (field: Float32Array, at: number, columns: number, s: number, t: number): number =>
    lerp(lerp(field[at], field[at + 1], s), lerp(field[at + columns], field[at + columns + 1], s), t);

/** What moves in the chamber with the water: where it is, in the chamber's own frame, and how fast it goes. */
export type Stirred = { at: Vec2; velocity: Vec2 };

/** What the water is doing: let out through the drain, let in through the pipes, or left to itself. */
export type BasinFlow = 'draining' | 'filling' | 'still';

/**
 * The water in a lock as it drains and fills: how deep it stands over each part of the floor, which way it runs there
 * and what foam lies on it, in the chamber's own frame. The whole of it is only ever a chamber full, and is worked out on the
 * CPU, since the player wades in it.
 */
export class LockBasin {
    readonly columns = Math.round((half[0] * 2) / basinConfig.cell);
    readonly rows = Math.round((half[1] * 2) / basinConfig.cell);
    /** The depth, the way it runs along x and along z, and the foam, cell by cell from the corner at -x and -z. */
    readonly depth: Float32Array;
    readonly alongX: Float32Array;
    readonly alongZ: Float32Array;
    readonly foam: Float32Array;
    private readonly spare: [Float32Array, Float32Array, Float32Array];
    private readonly size: Vec2 = [(half[0] * 2) / this.columns, (half[1] * 2) / this.rows];
    /** How far each cell lies from the drain, and how much of the drain's pull it feels. */
    private readonly fromDrain: Float32Array;
    private readonly drawn: Float32Array;
    /** The pull of the whole drain, in cells. */
    private readonly drainCells: number;
    private mean: number = height;

    constructor() {
        const count = this.columns * this.rows;
        const field = () => new Float32Array(count);
        [this.depth, this.alongX, this.alongZ, this.foam] = [field(), field(), field(), field()];
        this.spare = [field(), field(), field()];
        this.fromDrain = field();
        this.drawn = field();
        for (let cell = 0; cell < count; cell++) {
            const [x, z] = this.middleOf(cell);
            this.fromDrain[cell] = Math.hypot(x - drain.at[0], z - drain.at[1]);
            this.drawn[cell] = smoothstep(drain.radius * 1.15, drain.radius * 0.6, this.fromDrain[cell]);
        }
        this.drainCells = this.drawn.reduce((sum, share) => sum + share, 0);
        this.fill(height);
    }

    /** How deep the water stands on the whole, in metres. */
    get level(): number {
        return this.mean;
    }

    /** Stands the water still, `depth` metres deep. */
    fill(depth: number): void {
        this.depth.fill(depth);
        for (const field of [this.alongX, this.alongZ, this.foam]) field.fill(0);
        this.mean = depth;
    }

    /** How deep the water stands at a point of the chamber. */
    depthAt(point: Vec2): number {
        return this.read(this.depth, point);
    }

    /** Lets the water go on for `deltaSeconds`. */
    update(deltaSeconds: number, flow: BasinFlow, stirred?: Stirred): void {
        const steps = Math.max(1, Math.ceil(deltaSeconds / basinConfig.step));
        const seconds = deltaSeconds / steps;
        for (let step = 0; step < steps; step++) {
            this.carry(seconds);
            this.push(seconds);
            if (flow === 'draining') this.letOut(seconds);
            if (flow === 'filling') this.letIn(seconds);
            if (stirred) this.stir(seconds, stirred);
            this.spread(seconds);
        }
        this.mean = this.depth.reduce((sum, depth) => sum + depth, 0) / this.depth.length;
    }

    private middleOf(cell: number): Vec2 {
        const [column, row] = [cell % this.columns, Math.floor(cell / this.columns)];
        return [(column + 0.5) * this.size[0] - half[0], (row + 0.5) * this.size[1] - half[1]];
    }

    private read(field: Float32Array, [x, z]: Vec2): number {
        const u = clamp((x + half[0]) / this.size[0] - 0.5, 0, this.columns - 1.001);
        const v = clamp((z + half[1]) / this.size[1] - 0.5, 0, this.rows - 1.001);
        const [column, row] = [Math.floor(u), Math.floor(v)];
        return between(field, row * this.columns + column, this.columns, u - column, v - row);
    }

    /** Carries the water's own motion, and the foam on it, along with it. */
    private carry(seconds: number): void {
        const { alongX, alongZ, foam, spare } = this;
        const { columns, rows, size } = this;
        for (let row = 0; row < rows; row++)
            for (let column = 0; column < columns; column++) {
                const cell = row * columns + column;
                const u = clamp(column - (alongX[cell] * seconds) / size[0], 0, columns - 1.001);
                const v = clamp(row - (alongZ[cell] * seconds) / size[1], 0, rows - 1.001);
                const [west, north] = [Math.floor(u), Math.floor(v)];
                const at = north * columns + west;
                spare[0][cell] = between(alongX, at, columns, u - west, v - north);
                spare[1][cell] = between(alongZ, at, columns, u - west, v - north);
                spare[2][cell] = between(foam, at, columns, u - west, v - north);
            }
        alongX.set(spare[0]);
        alongZ.set(spare[1]);
        const fades = Math.exp(-basinConfig.foam.fades * seconds);
        for (let cell = 0; cell < foam.length; cell++) foam[cell] = spare[2][cell] * fades;
    }

    /** Runs the water downhill off its own slopes, held back by the floor where it is shallow. */
    private push(seconds: number): void {
        const { columns, rows, depth, alongX, alongZ, size } = this;
        const { gravity, drag, thinnest } = basinConfig;
        for (let row = 0; row < rows; row++)
            for (let column = 0; column < columns; column++) {
                const cell = row * columns + column;
                const [west, east] = [column > 0 ? cell - 1 : cell, column < columns - 1 ? cell + 1 : cell];
                const [north, south] = [row > 0 ? cell - columns : cell, row < rows - 1 ? cell + columns : cell];
                const slopeX = (depth[east] - depth[west]) / (size[0] * 2);
                const slopeZ = (depth[south] - depth[north]) / (size[1] * 2);
                const speed = Math.hypot(alongX[cell], alongZ[cell]);
                const held = 1 / (1 + (drag * speed * seconds) / Math.max(depth[cell], thinnest));
                alongX[cell] = (alongX[cell] - gravity * slopeX * seconds) * held;
                alongZ[cell] = (alongZ[cell] - gravity * slopeZ * seconds) * held;
            }
    }

    /** Moves the water itself: what leaves one cell comes into the next, none of it through a wall, and tears it white. */
    private spread(seconds: number): void {
        const { columns, rows, depth, alongX, alongZ, foam, size, spare } = this;
        const [moved] = spare;
        moved.set(depth);
        const cross = (from: number, to: number, along: Float32Array, across: number) => {
            const speed = (along[from] + along[to]) / 2;
            const giving = speed > 0 ? depth[from] : depth[to];
            // No cell gives more than a share of what it has, so none is ever left owing.
            const most = giving * 0.22;
            const passed = clamp((speed * giving * seconds) / across, -most, most);
            moved[from] -= passed;
            moved[to] += passed;
        };
        for (let row = 0; row < rows; row++)
            for (let column = 0; column < columns; column++) {
                const cell = row * columns + column;
                if (column < columns - 1) cross(cell, cell + 1, alongX, size[0]);
                if (row < rows - 1) cross(cell, cell + columns, alongZ, size[1]);
            }
        const { torn, most } = basinConfig.foam;
        for (let cell = 0; cell < depth.length; cell++) {
            const [column, row] = [cell % columns, Math.floor(cell / columns)];
            if ((column === 0 && alongX[cell] < 0) || (column === columns - 1 && alongX[cell] > 0))
                alongX[cell] *= -0.3;
            if ((row === 0 && alongZ[cell] < 0) || (row === rows - 1 && alongZ[cell] > 0)) alongZ[cell] *= -0.3;
            const heaved = Math.abs(moved[cell] - depth[cell]) / seconds;
            const speed = Math.hypot(alongX[cell], alongZ[cell]);
            const tearing = smoothstep(0.9, 3.2, heaved) + smoothstep(1.3, 3.4, speed) * 0.55;
            foam[cell] = Math.min(most, foam[cell] + tearing * torn * seconds * 6);
            depth[cell] = clamp(moved[cell], 0, height);
        }
    }

    /** Draws the water down the drain, turning as it goes. */
    private letOut(seconds: number): void {
        const { depth, alongX, alongZ, fromDrain, foam } = this;
        const { pump, film, swirl } = basinConfig;
        const wanted = (pump * Math.sqrt(this.mean) * seconds) / (this.size[0] * this.size[1] * this.drainCells);
        const turning = swirl.turns * Math.min(1, this.mean / swirl.whole) ** 0.7;
        const brought = 1 - Math.exp(-swirl.brings * seconds);
        for (let cell = 0; cell < depth.length; cell++) {
            const [x, z] = this.middleOf(cell);
            const [dx, dz] = [x - drain.at[0], z - drain.at[1]];
            const away = fromDrain[cell];
            const pulled = this.drawn[cell];
            if (pulled > 0) {
                depth[cell] -= Math.min(depth[cell] * 0.6, wanted * pulled);
                foam[cell] = Math.min(basinConfig.foam.most, foam[cell] + pulled * seconds);
            }
            const near = smoothstep(1.5, 0.35, away);
            const round = (turning * away) / (away * away + swirl.core * swirl.core);
            const [wantX, wantZ] = [(-dz / Math.max(away, 0.01)) * round, (dx / Math.max(away, 0.01)) * round];
            alongX[cell] += (wantX - alongX[cell]) * brought * near;
            alongZ[cell] += (wantZ - alongZ[cell]) * brought * near;
            if (depth[cell] < film.under) depth[cell] = Math.max(0, depth[cell] - film.runs * seconds);
        }
    }

    /** Pours the water in where the pipes throw it, and drives it out from there. */
    private letIn(seconds: number): void {
        const { depth, alongX, alongZ, foam } = this;
        const { seconds: takes, thrown, lands } = basinConfig.fill;
        const each = (half[0] * half[1] * 4 * height * seconds) / takes / inlets.length;
        const spread = lands * lands * Math.PI;
        for (const [pipe, , z] of inlets) {
            const x = landsAt(pipe);
            for (let cell = 0; cell < depth.length; cell++) {
                const [cx, cz] = this.middleOf(cell);
                const [dx, dz] = [cx - x, cz - z];
                const away = Math.hypot(dx, dz);
                const under = Math.exp(-((away / lands) ** 2));
                if (under < 0.01) continue;

                depth[cell] = Math.min(height, depth[cell] + (each / spread) * under);
                const driven = (thrown * under * seconds * 6 * height) / (height + this.mean * 3);
                alongX[cell] += (dx / Math.max(away, 0.05)) * driven - Math.sign(pipe) * driven * 0.6;
                alongZ[cell] += (dz / Math.max(away, 0.05)) * driven;
                foam[cell] = Math.min(basinConfig.foam.most, foam[cell] + under * seconds * 2.2);
            }
        }
    }

    /** Has whoever wades there drag the water along with them. */
    private stir(seconds: number, { at, velocity }: Stirred): void {
        const { depth, alongX, alongZ } = this;
        const { radius, pulls } = basinConfig.body;
        if (Math.hypot(...velocity) < 0.05) return;

        for (let cell = 0; cell < depth.length; cell++) {
            const [x, z] = this.middleOf(cell);
            const near = Math.exp(-(((x - at[0]) ** 2 + (z - at[1]) ** 2) / (radius * radius)));
            if (near < 0.02) continue;

            const pulled = near * (1 - Math.exp(-pulls * seconds));
            alongX[cell] += (velocity[0] - alongX[cell]) * pulled;
            alongZ[cell] += (velocity[1] - alongZ[cell]) * pulled;
        }
    }
}

/** How far across the chamber what a pipe at `x` throws comes down. */
export const landsAt = (x: number): number => Math.sign(x) * basinConfig.fill.across;
