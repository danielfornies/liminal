import { clamp } from '../../shared/math';

/** Texels along each side of a block, and in the whole of one. */
export const blockSide = 4;
export const blockTexels = blockSide ** 2;

/**
 * The places along a line between two colours that a format lets a texel take, as shares of the way from its low end to its
 * high one: `picks` tells the nearest of them to any share, in so many steps.
 */
export type LineScale = { shares: readonly number[]; picks: Uint8Array };

const pickSteps = 256;

export const lineScale = (shares: readonly number[]): LineScale => ({
    shares,
    picks: Uint8Array.from({ length: pickSteps + 1 }, (_, step) => {
        const away = shares.map((share) => Math.abs(share - step / pickSteps));
        return away.indexOf(Math.min(...away));
    }),
});

/**
 * The colours of a block laid on the one line that runs through them best: its two ends, `low` and `high`, a value for each
 * channel from 0 to 255, and which place of the scale each texel takes. One is filled in again for block after block.
 */
export type BlockLine = { low: Float32Array; high: Float32Array; picks: Uint8Array };

export const blockLine = (): BlockLine => ({
    low: new Float32Array(4),
    high: new Float32Array(4),
    picks: new Uint8Array(blockTexels),
});

/** The channels of a block's texels a line runs through, four to a texel: `count` of them from `from` on. */
type Channels = { from: number; count: number };

/** How a line is laid: along which channels, over which scale, and how its format rounds its ends, in place. */
export type LineFit = { channels: Channels; scale: LineScale; round: (line: BlockLine) => void };

/** Passes of the search for the direction a block's colours spread in the most. */
const spreadPasses = 4;

const mean = new Float32Array(4);
const along = new Float32Array(4);
const turned = new Float32Array(4);
const covariance = new Float32Array(16);

/** Puts the ends of `line` at the least and the most of a channel alone. */
const spreadOver = (texels: Float32Array, channel: number, { low, high }: BlockLine): void => {
    low[0] = 255;
    high[0] = 0;
    for (let at = channel; at < texels.length; at += 4) {
        low[0] = Math.min(low[0], texels[at]);
        high[0] = Math.max(high[0], texels[at]);
    }
};

/** How the colours of a block vary together about their `mean`, for each pair of channels, told once with the lower first. */
const gatherSpread = (texels: Float32Array, { from, count }: Channels): void => {
    mean.fill(0);
    covariance.fill(0);
    for (let texel = 0; texel < blockTexels; texel++)
        for (let c = 0; c < count; c++) mean[c] += texels[texel * 4 + from + c] / blockTexels;
    for (let texel = 0; texel < blockTexels; texel++)
        for (let a = 0; a < count; a++)
            for (let b = a; b < count; b++)
                covariance[a * 4 + b] +=
                    (texels[texel * 4 + from + a] - mean[a]) * (texels[texel * 4 + from + b] - mean[b]);
};

const covarianceOf = (a: number, b: number): number => covariance[Math.min(a, b) * 4 + Math.max(a, b)];

/** Turns `along` towards the direction the colours spread in the most, starting from the channel that varies the most. */
const findDirection = (count: number): void => {
    let widest = 0;
    for (let c = 1; c < count; c++) if (covarianceOf(c, c) > covarianceOf(widest, widest)) widest = c;
    for (let c = 0; c < count; c++) along[c] = covarianceOf(widest, c);
    for (let pass = 0; pass < spreadPasses; pass++) {
        let length = 0;
        for (let a = 0; a < count; a++) {
            turned[a] = 0;
            for (let b = 0; b < count; b++) turned[a] += covarianceOf(a, b) * along[b];
            length = Math.max(length, Math.abs(turned[a]));
        }
        if (length === 0) return;

        for (let c = 0; c < count; c++) along[c] = turned[c] / length;
    }
};

/** Puts the ends of `line` where the colours spread the furthest along the direction they spread in the most. */
const spreadThrough = (texels: Float32Array, channels: Channels, { low, high }: BlockLine): void => {
    const { from, count } = channels;
    gatherSpread(texels, channels);
    findDirection(count);
    let square = 0;
    for (let c = 0; c < count; c++) square += along[c] ** 2;
    let [least, most] = [0, 0];
    for (let texel = 0; square > 0 && texel < blockTexels; texel++) {
        let reach = 0;
        for (let c = 0; c < count; c++) reach += (texels[texel * 4 + from + c] - mean[c]) * along[c];
        least = Math.min(least, reach / square);
        most = Math.max(most, reach / square);
    }
    for (let c = 0; c < count; c++) {
        low[c] = clamp(mean[c] + along[c] * least, 0, 255);
        high[c] = clamp(mean[c] + along[c] * most, 0, 255);
    }
};

/** Gives each texel the nearest place on the line, and says how far off they all are, squared and summed. */
const pickPlaces = (texels: Float32Array, { channels, scale }: LineFit, { low, high, picks }: BlockLine): number => {
    const { from, count } = channels;
    let square = 0;
    for (let c = 0; c < count; c++) square += (high[c] - low[c]) ** 2;
    let error = 0;
    for (let texel = 0; texel < blockTexels; texel++) {
        let reach = 0;
        for (let c = 0; c < count; c++) reach += (texels[texel * 4 + from + c] - low[c]) * (high[c] - low[c]);
        const pick = square > 0 ? scale.picks[Math.round(clamp(reach / square, 0, 1) * pickSteps)] : 0;
        picks[texel] = pick;
        const share = scale.shares[pick];
        for (let c = 0; c < count; c++)
            error += (texels[texel * 4 + from + c] - low[c] - (high[c] - low[c]) * share) ** 2;
    }
    return error;
};

/** Moves the ends of `line` to where they fit the colours best with every texel in the place it has, if they can be told. */
const refit = (texels: Float32Array, { channels, scale }: LineFit, { low, high, picks }: BlockLine): boolean => {
    const { from, count } = channels;
    let [lows, highs, both] = [0, 0, 0];
    for (const pick of picks) {
        const share = scale.shares[pick];
        lows += (1 - share) ** 2;
        highs += share ** 2;
        both += share * (1 - share);
    }
    const determinant = lows * highs - both ** 2;
    if (Math.abs(determinant) < 1e-4) return false;

    for (let c = 0; c < count; c++) {
        let [towardsLow, towardsHigh] = [0, 0];
        for (let texel = 0; texel < blockTexels; texel++) {
            const value = texels[texel * 4 + from + c];
            towardsLow += value * (1 - scale.shares[picks[texel]]);
            towardsHigh += value * scale.shares[picks[texel]];
        }
        low[c] = clamp((towardsLow * highs - towardsHigh * both) / determinant, 0, 255);
        high[c] = clamp((towardsHigh * lows - towardsLow * both) / determinant, 0, 255);
    }
    return true;
};

const trial = blockLine();

/**
 * Lays the best line it can through a block's `texels`, four values from 0 to 255 to each, and leaves it in `line` as its
 * format will hold it.
 */
export const fitLine = (texels: Float32Array, fit: LineFit, line: BlockLine): void => {
    if (fit.channels.count === 1) spreadOver(texels, fit.channels.from, line);
    else spreadThrough(texels, fit.channels, line);
    trial.low.set(line.low);
    trial.high.set(line.high);
    fit.round(line);
    const error = pickPlaces(texels, fit, line);
    // A channel alone already has its ends where they belong, at its least and its most.
    if (error === 0 || fit.channels.count === 1) return;

    trial.picks.set(line.picks);
    if (!refit(texels, fit, trial)) return;

    fit.round(trial);
    if (pickPlaces(texels, fit, trial) >= error) return;

    line.low.set(trial.low);
    line.high.set(trial.high);
    line.picks.set(trial.picks);
};

/** Turns a line round, its low end for its high one. Its scale reads the same from either end. */
export const turnRoundLine = ({ low, high, picks }: BlockLine, places: number): void => {
    for (let c = 0; c < low.length; c++) [low[c], high[c]] = [high[c], low[c]];
    for (let texel = 0; texel < blockTexels; texel++) picks[texel] = places - 1 - picks[texel];
};

/** Rounds a line's ends to whole bytes. */
export const roundToBytes = ({ low, high }: BlockLine): void => {
    for (let c = 0; c < low.length; c++) {
        low[c] = Math.round(low[c]);
        high[c] = Math.round(high[c]);
    }
};
