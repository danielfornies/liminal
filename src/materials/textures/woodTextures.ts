import { smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import type { Rgb } from './colors';
import type { WoodPhoto } from './photoCatalog';
import {
    fittedTo,
    type PhotoTexel,
    paintPhoto,
    photo,
    photoTexel,
    type SurfacePhoto,
    texelMetersOf,
} from './surfacePhotos';
import { TexelCanvas, type TextureSet } from './TexelCanvas';

/**
 * Wood in every form it is laid: solid, in boards, in parquet and in panelling. Its grain comes from a
 * photograph of real wood (`oak` unless told otherwise) toned to `color`, each board cut from a stretch of
 * its own, so only the layout is drawn here.
 */
type WoodOptions = {
    seed: number;
    color: Rgb;
    /** The metres the texture covers along `u` and `v`, as its material's `repeatMeters`. */
    meters: Vec2;
    /** How strongly the grain and the boards' tones show, about 0.2 for the photograph's own. */
    contrast?: number;
    wood?: WoodPhoto;
    size?: number;
};

/** The grain's strength for a {@link WoodOptions.contrast}. */
const grainOf = (contrast: number) => Math.min(1.6, Math.max(0.6, contrast * 5));

/** A board's tone, from `1 - contrast / 2` to `1 + contrast / 2`. */
const toneOf = (contrast: number, ...board: number[]) => 1 - contrast / 2 + contrast * hashUnit(...board);

/**
 * Turns a sample's tilt from a board's axes into the texture's, the board's running `turn` radians from `u`
 * and its across a quarter turn on from that.
 */
const turnTilt = ({ tilt }: PhotoTexel, turn: number) => {
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    [tilt[0], tilt[1]] = [tilt[0] * cos - tilt[1] * sin, tilt[0] * sin + tilt[1] * cos];
};

/** Reads `wood` `along` and `across` a board, its grain running along it, from where `seed` and `board` cut it. */
const sampleBoard = (
    wood: SurfacePhoto,
    sample: PhotoTexel,
    along: number,
    across: number,
    ...board: number[]
): PhotoTexel =>
    wood.sample(
        along + hashUnit(...board, 1) * wood.meters,
        across + hashUnit(...board, 2) * wood.meters,
        sample,
        Math.PI / 2,
    );

/** Fades what `sample` holds `amount` of the way into `other`, in place. */
const blendPhoto = (sample: PhotoTexel, other: PhotoTexel, amount: number): void => {
    const towards = (from: number, to: number) => from + (to - from) * amount;
    for (const channel of [0, 1, 2] as const) {
        sample.color[channel] = towards(sample.color[channel], other.color[channel]);
    }
    for (const axis of [0, 1] as const) sample.tilt[axis] = towards(sample.tilt[axis], other.tilt[axis]);
    sample.roughness = towards(sample.roughness, other.roughness);
    sample.occlusion = towards(sample.occlusion, other.occlusion);
};

/** Solid wood, a tabletop or a cabinet's side, its grain running along `u`, or up `v` where it stands `upright`, as a door's does. */
export const woodTexture = ({
    seed,
    color,
    meters,
    contrast = 0.18,
    wood = 'oak',
    upright = false,
    size = 512,
}: WoodOptions & { upright?: boolean }) => {
    const canvas = new TexelCanvas(size);
    const grain = photo(wood, texelMetersOf(canvas, meters));
    const sample = photoTexel();
    const [fitU, fitV] = meters.map((length) => fittedTo(length, grain));
    return canvas
        .paint((texel, { u, v }) => {
            const [x, y] = [u * meters[0] * fitU, v * meters[1] * fitV];
            sampleBoard(grain, sample, upright ? y : x, upright ? x : y, seed);
            if (upright) turnTilt(sample, Math.PI / 2);
            paintPhoto(texel, grain, sample, { color, roughness: 0.55, contrast: grainOf(contrast) });
            texel.relief = 0.5;
        })
        .toTextureSet(1);
};

/**
 * Boards side by side along `u`, with gaps, each cut from its own stretch of the wood: floors, benches,
 * panelling. Boards with a `length` in metres are butted end to end, their joints staggered.
 */
export const plankTexture = ({
    seed,
    color,
    meters,
    boards = 6,
    gap = 0.04,
    contrast = 0.2,
    wood = 'oak',
    length,
    size = 512,
}: WoodOptions & {
    boards?: number;
    /** Gap as a fraction of a board's width. */
    gap?: number;
    length?: number;
}): TextureSet => {
    const canvas = new TexelCanvas(size);
    const grain = photo(wood, texelMetersOf(canvas, meters));
    const sample = photoTexel();
    const [lengthMeters, widthMeters] = meters;
    const fit = fittedTo(lengthMeters, grain);
    const pieces = length ? Math.max(1, Math.round(lengthMeters / length)) : 1;
    const pieceMeters = lengthMeters / pieces;
    // A photograph much shorter than the board would show the same knot over and over along it.
    const stretches = grain.meters < pieceMeters * 0.75 ? Math.round(pieceMeters / (grain.meters * 0.8)) : 1;
    const next = photoTexel();
    return canvas
        .paint((texel, { u, v }) => {
            const board = Math.floor(v * boards);
            const local = (v * boards) % 1;
            const run = u * pieces - hashUnit(seed, board);
            const piece = (Math.floor(run) + pieces) % pieces;
            const isGap = local < gap / 2 || local > 1 - gap / 2;
            const isJoint = length !== undefined && (run - Math.floor(run)) * pieceMeters < 0.004;
            const [along, across] = [u * lengthMeters * fit, (local * widthMeters) / boards];
            const way = (run - Math.floor(run)) * stretches;
            const stretch = Math.floor(way);
            const cutAt = (index: number, into: PhotoTexel) =>
                sampleBoard(grain, into, along, across, seed, board, piece + (index % stretches) * pieces);
            cutAt(stretch, sample);
            const over = stretches > 1 ? smoothstep(0.6, 1, way - stretch) : 0;
            if (over > 0) blendPhoto(sample, cutAt(stretch + 1, next), over);
            paintPhoto(texel, grain, sample, {
                color,
                roughness: 0.62,
                shade: isGap ? 0.25 : isJoint ? 0.5 : toneOf(contrast, seed, board, piece),
                contrast: grainOf(contrast),
            });
            texel.relief = isGap ? 0 : isJoint ? 0.5 : 0.7;
            if (isGap) texel.roughness = 1;
        })
        .toTextureSet(1.5);
};

/**
 * Parquet of short blocks, waxed, each its own tone: `chevron` boards running diagonally in columns, one
 * column leaning one way and the next the other, `pairs` columns across; or `herringbone` blocks in pairs,
 * each pair turned against its neighbours, in `pairs` cells across.
 */
export const parquetTexture = ({
    seed,
    color,
    meters,
    laid,
    pairs = laid === 'chevron' ? 6 : 8,
    contrast = 0.2,
    wood = 'oak',
    size = 512,
}: WoodOptions & { laid: 'chevron' | 'herringbone'; pairs?: number }): TextureSet => {
    const canvas = new TexelCanvas(size);
    const grain = photo(wood, texelMetersOf(canvas, meters));
    const sample = photoTexel();
    const [cellU, cellV] = [meters[0] / pairs, meters[1] / pairs];
    return canvas
        .paint((texel, { u, v }) => {
            const [column, row] = [Math.floor(u * pairs), Math.floor(v * pairs)];
            const [localU, localV] = [(u * pairs) % 1, (v * pairs) % 1];
            let block: number;
            let seam: boolean;
            if (laid === 'chevron') {
                const lean = column % 2 ? 1 : -1;
                const stripe = v * pairs * 2 + lean * localU * 2 + column;
                block = ((Math.floor(stripe) % (pairs * 2)) + pairs * 2) % (pairs * 2);
                const across = stripe - Math.floor(stripe);
                seam = Math.min(localU, 1 - localU) < 0.03 || Math.min(across, 1 - across) < 0.03;
                const turn = Math.atan2(-lean * cellV, cellU);
                sampleBoard(
                    grain,
                    sample,
                    (localU * cellU) / Math.cos(turn),
                    (across * cellV) / 2,
                    seed,
                    column,
                    block,
                );
                turnTilt(sample, turn);
            } else {
                const flip = (column + row) % 2;
                const [split, along] = flip ? [localV, localU] : [localU, localV];
                block = split < 0.5 ? 0 : 1;
                seam = Math.min(Math.abs(split - 0.5), split, 1 - split) < 0.018 || along < 0.02 || along > 0.98;
                const [length, width] = flip ? [cellU, cellV] : [cellV, -cellU];
                sampleBoard(grain, sample, along * length, (split % 0.5) * width, seed, column, row, block);
                turnTilt(sample, flip ? 0 : Math.PI / 2);
            }
            paintPhoto(texel, grain, sample, {
                color,
                roughness: 0.4,
                shade: seam ? 0.35 : toneOf(contrast * 1.4, seed, column, row, block),
                contrast: grainOf(contrast),
            });
            texel.relief = seam ? 0 : 0.7;
            if (seam) texel.roughness = 0.9;
        })
        .toTextureSet(1.4);
};

/** Panelling: tongue-and-groove boards standing along `v`, a dado rail and a picture rail across them. */
export const panellingTexture = ({
    seed,
    color,
    meters,
    contrast = 0.2,
    wood = 'oak',
    size = 512,
}: WoodOptions): TextureSet => {
    const canvas = new TexelCanvas(size);
    const grain = photo(wood, texelMetersOf(canvas, meters));
    const sample = photoTexel();
    const boards = 6;
    const fit = fittedTo(meters[1], grain);
    return canvas
        .paint((texel, { u, v }) => {
            const board = Math.floor(u * boards);
            const local = (u * boards) % 1;
            const groove = local < 0.04 || local > 0.96;
            const rail = Math.abs(v - 0.33) < 0.03 || Math.abs(v - 0.9) < 0.02;
            sampleBoard(grain, sample, v * meters[1] * fit, (-local * meters[0]) / boards, seed, board);
            turnTilt(sample, Math.PI / 2);
            paintPhoto(texel, grain, sample, {
                color,
                roughness: 0.5,
                shade: groove ? 0.35 : rail ? 0.8 : toneOf(contrast, seed, board),
                contrast: grainOf(contrast),
            });
            texel.relief = groove ? 0 : rail ? 1 : 0.55;
        })
        .toTextureSet(2);
};

/** How wide the stiles and rails round a raised panel are, and its bevel, in metres. */
const raisedPanel = { stile: 0.085, bead: 0.012, bevel: 0.055 } as const;

/**
 * Joinery: a panel to a repeat, held between stiles and rails, its grain upright, with a dark bead round it and a wide
 * bevel up to its raised field. Every panel's rails meet the next one's, so a dado of them runs on along a wall.
 */
export const raisedPanelTexture = ({
    seed,
    color,
    meters,
    contrast = 0.22,
    wood = 'oak',
    size = 512,
}: WoodOptions): TextureSet => {
    const canvas = new TexelCanvas(size);
    const grain = photo(wood, texelMetersOf(canvas, meters));
    const sample = photoTexel();
    const [wide, tall] = meters;
    const { stile, bead, bevel } = raisedPanel;
    return canvas
        .paint((texel, { u, v }) => {
            const [x, y] = [u * wide, v * tall];
            const [fromSide, fromEnd] = [Math.min(x, wide - x), Math.min(y, tall - y)];
            const into = Math.min(fromSide, fromEnd) - stile;
            const isRail = into < 0 && fromSide > stile;
            const [along, across] = isRail ? [x, y] : [y, x];
            const board = into >= 0 ? 0 : isRail ? 1 : 2;
            sampleBoard(grain, sample, along * fittedTo(isRail ? wide : tall, grain), across, seed, board);
            if (!isRail) turnTilt(sample, Math.PI / 2);
            const groove = into >= 0 && into < bead;
            const rise = smoothstep(bead, bead + bevel, into);
            // The bevel under the rail faces the floor and the one over the foot of the panel the lamps.
            const isBevel = into >= bead && into < bead + bevel && fromEnd < fromSide;
            const lit = isBevel ? (v > 0.5 ? 1.14 : 0.8) : 1;
            paintPhoto(texel, grain, sample, {
                color,
                roughness: 0.42,
                shade: groove ? 0.35 : lit * toneOf(contrast * 0.6, seed, board, 3),
                contrast: grainOf(contrast),
            });
            texel.relief = into < 0 ? 1 : groove ? 0.2 : 0.3 + rise * 0.7;
        })
        .toTextureSet(2.6);
};
