import { smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { TexelCanvas } from './TexelCanvas';

type Options = { seed: number; color: Rgb; size?: number };

const gap: Rgb = [0.07, 0.05, 0.035];

/** What a point of a stacked wall shows: how far it stands out, and how much light it takes, 0 in a socket or a gap. */
type Relief = { height: number; lit: number; id: number };

const nothing: Relief = { height: 0, lit: 0, id: 0 };

/**
 * A skull facing out at `[x, y]` from its middle, in halves of its breadth, y up: a dome, sockets under a brow, a nose and a
 * row of teeth. One in seven is turned to the wall and shows only the back of its head.
 */
const skullRelief = (x: number, y: number, id: number, isTurned: boolean): Relief => {
    const dome = Math.hypot(x * 0.98, (y - 0.16) * 1.02);
    const jawHalf = 0.5 + (y + 0.95) * 0.16;
    const onJaw = y < -0.2 && y > -0.95 && Math.abs(x) < jawHalf;
    if (dome > 0.86 && !(onJaw && !isTurned)) return nothing;

    const bulge = Math.sqrt(Math.max(0, 1 - Math.min(1, dome) ** 2));
    const height = Math.max(bulge * 0.85, onJaw ? 0.42 - Math.abs(x) * 0.3 : 0) + 0.12;
    if (isTurned) return { height, lit: 0.42 + bulge * 0.55, id };

    const across = Math.abs(x);
    // Sockets droop outwards, and the brow over them throws them into the dark.
    const socket = Math.hypot((across - 0.36) / 0.235, (y + 0.1 + (across - 0.36) * 0.35) / 0.225);
    const nose = y < -0.24 && y > -0.52 && across < 0.02 + (-0.24 - y) * 0.34;
    if (socket < 0.86 || nose) return { height: 0.03, lit: 0, id };

    const rim = smoothstep(0.86, 1.25, socket);
    const tooth = y < -0.62 && y > -0.88 && across < 0.4;
    const between = tooth && (Math.abs(((across * 9) % 1) - 0.5) > 0.36 || Math.abs(y + 0.75) < 0.025);
    return {
        height: height * (0.75 + rim * 0.25),
        lit: between ? 0.12 : (0.42 + bulge * 0.58) * (0.62 + rim * 0.38),
        id,
    };
};

/** The knuckled end of a long bone, two knobs side by side with a cleft between, at `[x, y]` from its middle. */
const knuckleRelief = (x: number, y: number, id: number): Relief => {
    const knob = Math.hypot((Math.abs(x) - 0.4) / 0.52, y / 0.78);
    if (knob > 1) return nothing;

    const bulge = Math.sqrt(1 - knob * knob);
    return { height: bulge * 0.6 + 0.05, lit: 0.34 + bulge * 0.6, id };
};

/**
 * Bones stacked as an ossuary stacks them: a course of skulls shoulder to shoulder, and between it and the next two courses of
 * long bones laid with their knuckled ends out. No two are of a size, a shade or quite upright, and some look away.
 */
export const boneStackTexture = ({ seed, color, size = 512 }: Options) => {
    const noise = new PeriodicNoise(seed);
    const [courses, skulls, knuckles] = [4, 8, 14];
    const skullShare = 0.56;
    const stain: Rgb = [0.42, 0.29, 0.16];
    const wrap = (index: number, count: number) => ((index % count) + count) % count;
    const skullsAt = (cell: number, course: number, up: number): Relief => {
        let best = nothing;
        for (let column = Math.floor(cell) - 1; column <= Math.floor(cell) + 1; column++) {
            const own = (salt: number) => hashUnit(seed, wrap(column, skulls), course, salt);
            const scale = 0.94 + own(1) * 0.2;
            const [x, y] = [
                ((cell - column - 0.5 - (own(2) - 0.5) * 0.16) * 2) / scale,
                (up * 2 - 1 - (own(3) - 0.5) * 0.14) / scale,
            ];
            const tilt = (own(4) - 0.5) * 0.5;
            const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
            const found = skullRelief(x * cos + y * sin, y * cos - x * sin, own(5), own(6) < 0.14);
            if (found.height > best.height) best = found;
        }
        return best;
    };
    const knucklesAt = (cell: number, course: number, up: number): Relief => {
        const row = up < 0.5 ? 0 : 1;
        const shifted = cell + row * 0.5;
        const column = Math.floor(shifted);
        const own = (salt: number) => hashUnit(seed, wrap(column, knuckles), course * 2 + row, salt + 20);
        if (own(1) < 0.05) return nothing;

        const scale = 0.84 + own(2) * 0.22;
        const [x, y] = [((shifted - column) * 2 - 1) / scale, (((up * 2) % 1) * 2 - 1 - (own(3) - 0.5) * 0.2) / scale];
        const tilt = (own(4) - 0.5) * 1.4;
        return knuckleRelief(x * Math.cos(tilt) + y * Math.sin(tilt), y * Math.cos(tilt) - x * Math.sin(tilt), own(5));
    };
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const course = Math.floor(v * courses);
            const up = v * courses - course;
            const { height, lit, id } =
                up < skullShare
                    ? skullsAt(u * skulls, course, up / skullShare)
                    : knucklesAt(u * knuckles, course, (up - skullShare) / (1 - skullShare));
            const age = id * 0.6 + noise.fractal(u, v, 6, 3) * 0.35;
            const grain = 0.9 + (hashUnit(seed, Math.floor(u * size), Math.floor(v * size)) - 0.5) * 0.08;
            writeRgb(texel.color, mixRgb(gap, mixRgb(color, stain, age), lit), grain);
            texel.relief = height * 0.9 + noise.sample(u, v, 64) * 0.06;
            texel.roughness = lit > 0 ? 0.7 : 0.95;
        })
        .toTextureSet(3);
};

/**
 * A wall of burial niches cut into soft stone, in courses: most dark and shelved, some with the ends of
 * bones showing, some bricked up behind a slab of lime plaster scratched with a name or a cross.
 */
export const loculiWallTexture = ({ seed, color, size = 512 }: Options) => {
    const noise = new PeriodicNoise(seed);
    const columns = 4;
    const rows = 4;
    const bone: Rgb = [0.72, 0.65, 0.5];
    const plaster: Rgb = [0.74, 0.68, 0.56];
    const soot: Rgb = [0.38, 0.3, 0.22];
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const [cellX, cellY] = [u * columns, v * rows];
            const [column, row] = [Math.floor(cellX), Math.floor(cellY)];
            const [localX, localY] = [(cellX - column) * 2 - 1, (cellY - row) * 2 - 1];
            const id = hashUnit(seed, column, row);
            const inside = Math.abs(localX) < 0.82 && Math.abs(localY) < 0.62;
            const rock = mixRgb(color, soot, noise.fractal(u, v, 5, 4) * 0.5);
            let tone = rock;
            let brightness = 0.82 + noise.fractal(u, v, 14, 3) * 0.35;
            texel.relief = 0.6 + noise.fractal(u, v, 24, 3) * 0.2;
            texel.roughness = 0.9;
            if (inside) {
                const edge = Math.min(0.82 - Math.abs(localX), 0.62 - Math.abs(localY));
                if (id < 0.32) {
                    // A sealed niche: a slab of plaster standing a little proud of the rock.
                    tone = mixRgb(plaster, soot, noise.fractal(u, v, 9, 3) * 0.4);
                    brightness = 0.95 - (1 - smoothstep(0, 0.1, edge)) * 0.2;
                    texel.relief = 0.78;
                    const scratch = Math.abs(localX) < 0.04 && Math.abs(localY + 0.1) < 0.36;
                    const bar = Math.abs(localY + 0.02) < 0.04 && Math.abs(localX) < 0.22;
                    if (scratch || bar) {
                        brightness *= 0.55;
                        texel.relief = 0.6;
                    }
                } else {
                    brightness = 0.1 + smoothstep(0, 0.16, edge) * 0.05;
                    texel.relief = 0.15;
                    if (id < 0.7 && localY > 0.15) {
                        const ends = Math.floor((localX + 1) * 3.5);
                        const knob = Math.hypot((((localX + 1) * 3.5) % 1) - 0.5, (localY - 0.38) * 2.2);
                        if (knob < 0.45 && ends % 2 === 0) {
                            tone = bone;
                            brightness = 0.7 - knob * 0.5;
                            texel.relief = 0.4;
                        }
                    }
                }
            }
            writeRgb(texel.color, tone, brightness);
        })
        .toTextureSet(2.4);
};
