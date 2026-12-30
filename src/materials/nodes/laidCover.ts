import {
    attribute,
    Discard,
    diffuseColor,
    Fn,
    float,
    floor,
    interleavedGradientNoise,
    max,
    positionWorld,
    screenCoordinate,
    smoothstep,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../sharedUniforms';

/** The attribute that says how much of what lies under it a ground hides at each corner. */
export const coverAttribute = 'a_cover';

/**
 * What breaks up the line between two grounds, from tongues a couple of metres across to single grains: how many metres
 * one repeat of the shared grain covers, which of its channels is read, and how far it moves the line. The value that
 * moves it nowhere is `grainCentre`.
 */
const raggedness = [
    { meters: 7.3, channel: 'a', strength: 1.15 },
    { meters: 1.7, channel: 'a', strength: 0.95 },
    { meters: 0.83, channel: 'b', strength: 0.75 },
] as const;
const grainCentre = 128 / 255;

/** How far either side of its line a ground gives way, as a share of its cover. */
const softness = 0.22;

/** The samples a pixel is drawn in: a laid ground takes so many of them, and what lies under it the rest. */
const samples = 4;

/** The samples of a pixel that `hides` of it takes. Which way one is rounded differs from it to the next, so a few come to every shade between. */
const samplesOf = (hides: Node<'float'>): Node<'float'> =>
    floor(hides.mul(samples).add(interleavedGradientNoise(screenCoordinate.xy))).toVar();

/**
 * How much of what lies under it a laid ground hides at a point: its corners' cover, broken into tongues, crumbs and
 * grains, none where that is 0 and all where it is 1. The grain counts from the world's origin, so it runs on from chunk
 * to chunk.
 */
export const laidCover = (shared: SharedUniforms): Node<'float'> =>
    Fn(() => {
        const cover = attribute<'float'>(coverAttribute, 'float').toVar();
        const ragged = raggedness.reduce<Node<'float'>>((sum, { meters, channel, strength }) => {
            const grain = shared.u_grain.sample(positionWorld.xz.div(meters))[channel];
            return sum.add(grain.sub(grainCentre).mul(strength));
        }, float(0));
        const free = cover.mul(cover.oneMinus()).mul(4);
        const hides = smoothstep(0.5 - softness, 0.5 + softness, cover.add(ragged.mul(free)));
        const taken = samplesOf(hides);
        // Dropped before it is lit, a pixel that shows none of it costs next to nothing.
        Discard(taken.lessThan(0.5));
        return taken.div(samples);
    })();

/**
 * What is left of a film's own alpha, already in the colour being worked out, for it to hide as much of what lies under it as
 * that says, however far off: so grains too fine to see still darken a wall.
 */
export const filmCover = (): Node<'float'> =>
    Fn(() => {
        const alpha = diffuseColor.a.toVar();
        const taken = samplesOf(alpha);
        Discard(taken.lessThan(0.5));
        return taken.div(samples).div(max(alpha, 0.001));
    })();
