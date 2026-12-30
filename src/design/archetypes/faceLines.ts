import type { ChunkContext } from '../../construction/ChunkContext';
import { type CliffFace, lookOf } from '../../construction/elements/carvedCliff';
import { lerp } from '../../shared/math';
import type { Vec2, Vec3 } from '../../types/geometry';
import { postsAlong } from './seaCliff';
import { type Run, shoreLine } from './shoreLines';

/** Lines and places on the face of a cliff with a way down it, by how far along the shore they lie and how far past the brink. */

/** Metres from one step of a stair to the next. */
const tread = 0.4;

/** The line that lies so far `across` the face from its brink, all along the shore. */
export const lineAcross = (context: ChunkContext, face: CliffFace, across: number): Run[] =>
    shoreLine(context, across, (at) => face.onFace(at).across);

/** The point that lies so far out to sea from `at`, and so far along the shore. */
export const offTo = (face: CliffFace, at: Vec2, out: number, along = 0): Vec2 => {
    const [ox, oz] = lookOf(face, at);
    return [at[0] + ox * out - oz * along, at[1] + oz * out + ox * along];
};

/** The point of the room, or of a room beside it, that lies `along` the shore and `across` the face. */
export const pointOnFace = (context: ChunkContext, face: CliffFace, along: number, across: number): Vec2 => {
    let at: Vec2 = [context.size / 2, context.size / 2];
    for (let step = 0; step < 7; step++) {
        const is = face.onFace(at);
        at = offTo(face, at, across - is.across, along - is.along);
    }
    return at;
};

export const yawAt = (face: CliffFace, at: Vec2): number => Math.atan2(...lookOf(face, at));

export const isWithin = ({ size }: ChunkContext, [x, z]: Vec2, by: number): boolean =>
    x > by && z > by && x < size - by && z < size - by;

/** Cuts steps in the ground along a line `middle` across the face, `half` as wide either way, wherever it climbs as `heightAt` has it. */
export const cutSteps = (
    context: ChunkContext,
    face: CliffFace,
    { middle, half, heightAt }: { middle: number; half: number; heightAt: (along: number) => number },
): void => {
    const { mesh, random } = context;
    for (const { at, isPost } of postsAlong(context, lineAcross(context, face, middle), tread)) {
        if (!isPost) continue;

        const { along } = face.onFace(at);
        const [before, after] = [-tread / 2, tread / 2].map((by) => heightAt(along + by));
        const climbs = Math.abs(after - before);
        // Where a flight begins at the end of its landing it is a wall, and no step.
        if (climbs < 0.02 || climbs > tread * 1.5) continue;

        const falls = after < before ? 1 : -1;
        const [ox, oz] = lookOf(face, at);
        // As high as the ground is where the step begins, so that none of the ground stands out of it.
        const top = Math.max(before, after) + 0.015;
        const [low, high] = [-half, half];
        const point = (across: number, by: number, up: number): Vec3 => [
            at[0] + ox * across - oz * by * falls,
            up,
            at[1] + oz * across + ox * by * falls,
        ];
        const ends = [low, lerp(low, high, 0.3), lerp(low, high, 0.68), high];
        const nose = ends.map((_, index) => tread / 2 + 0.03 + random.range(-0.035, 0.03) - (index % 3 ? 0.02 : 0));
        const worn = ends.map((_, index) => (index % 3 ? -0.018 : 0) + random.range(-0.008, 0.008));
        for (let part = 0; part < 3; part++) {
            const [a, b] = [part, part + 1];
            mesh.quad(
                'carvedStone',
                [
                    point(ends[a], -tread / 2 - 0.05, top + worn[a]),
                    point(ends[b], -tread / 2 - 0.05, top + worn[b]),
                    point(ends[b], nose[b], top + worn[b]),
                    point(ends[a], nose[a], top + worn[a]),
                ],
                [0, 1, 0],
            );
            // What the rain leaves lying in the angle of every step.
            mesh.quad(
                'stepShade',
                [
                    point(ends[a], -tread / 2 - 0.05, top + worn[a] + 0.006),
                    point(ends[b], -tread / 2 - 0.05, top + worn[b] + 0.006),
                    point(ends[b], -tread / 2 + 0.055 + worn[b], top + worn[b] + 0.004),
                    point(ends[a], -tread / 2 + 0.055 + worn[a], top + worn[a] + 0.004),
                ],
                [0, 1, 0],
            );
            mesh.quad(
                'stepRiser',
                [
                    point(ends[a], nose[a], top + worn[a]),
                    point(ends[b], nose[b], top + worn[b]),
                    point(ends[b], nose[b] - 0.03, top - 0.4),
                    point(ends[a], nose[a] - 0.03, top - 0.4),
                ],
                [-oz * falls, 0.1, ox * falls],
            );
        }
    }
};
