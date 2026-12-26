import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { clamp, lerp } from '../../shared/math';
import { lerp3 } from '../../shared/vectors';
import type { Vec2, Vec3 } from '../../types/geometry';

/**
 * What the shapes of all that swims in the sea are put together from, a metre long and nose to +z. Each is a body drawn smoothly through a few rounds,
 * and fins as thick as fins are, with a rounded front edge and a thin back one. Every part is closed and faces outwards.
 *
 * Besides its position and normal, a point carries its `skin`: how pale it is there, from 0 to 1, and how far out along
 * a paddle it lies, for the paddle to beat. Below 0 that says how far out along a jaw it lies, for the jaw to open.
 */

/** A round of a body: how far along it lies, its half width, how far it goes over and under its middle, and its lift. */
type Round = readonly [along: number, wide: number, over: number, under: number, lift?: number];

/** A cut across a fin, from its front edge to its back one, and half its thickness there. */
type Cut = readonly [front: Vec3, back: Vec3, thick: number];

/** A point round a body: how far along it, and how far up its side, from -1 under the belly to 1 along the back. */
export type SkinAt = (along: number, up: number) => number;

/** How pale a point is that shines of itself, as the eyes of the great thing do. */
export const eyeshine = 2;

export type Part = { points: Vec3[]; triangles: number[]; skins: Vec2[] };

/** The smooth curve through `values` at `places`, which never swings past the values either side of it. */
export const curveThrough = (places: readonly number[], values: readonly number[]): ((place: number) => number) => {
    const rises = places.slice(1).map((place, index) => (values[index + 1] - values[index]) / (place - places[index]));
    const slopes = places.map((_, index) => {
        const [before, after] = [rises[index - 1] ?? rises[index], rises[index] ?? rises[index - 1]];
        return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
    });
    const isRising = places[places.length - 1] > places[0];
    return (place) => {
        const beyond = places.findIndex((other) => (isRising ? other >= place : other <= place));
        const index = beyond < 0 ? places.length - 2 : clamp(beyond - 1, 0, places.length - 2);
        const reach = places[index + 1] - places[index];
        const t = clamp((place - places[index]) / reach, 0, 1);
        const eased = t * t * (3 - 2 * t);
        return (
            lerp(values[index], values[index + 1], eased) +
            reach * t * (1 - t) * ((1 - t) * slopes[index] - t * slopes[index + 1])
        );
    };
};

const crossOf = ([a, b, c]: Vec3, [x, y, z]: Vec3): Vec3 => [b * z - c * y, c * x - a * z, a * y - b * x];
const less = ([a, b, c]: Vec3, [x, y, z]: Vec3): Vec3 => [a - x, b - y, c - z];

/** Joins rings of points one to the next, turned to face outwards whichever way round they were drawn. */
const skinOver = (rings: readonly Vec3[][], skins: Vec2[]): Part => {
    const around = rings[0].length;
    const points = rings.flat();
    const triangles = rings.slice(1).flatMap((_, ring) =>
        Array.from({ length: around }, (_, step) => {
            const next = (step + 1) % around;
            const [a, b] = [ring * around + step, ring * around + next];
            return [a, b, b + around, a, b + around, a + around];
        }).flat(),
    );
    const middle = points[Math.floor(points.length / 2)];
    let volume = 0;
    for (let index = 0; index < triangles.length; index += 3) {
        const [a, b, c] = [0, 1, 2].map((corner) => less(points[triangles[index + corner]], middle));
        const [x, y, z] = crossOf(a, b);
        volume += x * c[0] + y * c[1] + z * c[2];
    }
    return { points, triangles: volume < 0 ? triangles.reverse() : triangles, skins };
};

type BodyLook = {
    sides: number;
    /** How many rings are drawn from one round to the next. */
    steps: number;
    pale: SkinAt;
    /** How far the skin stands out at a point, as a share of its round. */
    swells?: SkinAt;
};

export const bodyThrough = (rounds: readonly Round[], { sides, steps, pale, swells = () => 0 }: BodyLook): Part => {
    const places = rounds.map(([along]) => along);
    const [wide, over, under, lift] = ([1, 2, 3, 4] as const).map((column) =>
        curveThrough(
            places,
            rounds.map((round) => round[column] ?? 0),
        ),
    );
    const alongs = [
        ...places
            .slice(1)
            .flatMap((to, index) => Array.from({ length: steps }, (_, step) => lerp(places[index], to, step / steps))),
        places[places.length - 1],
    ];
    const turns = Array.from({ length: sides }, (_, step) => (step / sides) * Math.PI * 2);
    const rings = alongs.map((along) =>
        turns.map((turn): Vec3 => {
            const up = Math.sin(turn);
            const out = 1 + swells(along, up);
            const high = up > 0 ? over(along) : under(along);
            return [Math.cos(turn) * wide(along) * out, up * high * out + lift(along), along];
        }),
    );
    return skinOver(
        rings,
        alongs.flatMap((along) => turns.map((turn): Vec2 => [pale(along, Math.sin(turn)), 0])),
    );
};

type FinLook = {
    pale: number;
    beats?: boolean;
    spans?: number;
    chords?: number;
    /** How many knobs stand along its front edge. */
    knobs?: number;
};

const pointOf = ([x, y, z]: readonly ((at: number) => number)[], at: number): Vec3 => [x(at), y(at), z(at)];

export const finThrough = (
    cuts: readonly Cut[],
    { pale, beats = false, spans = 10, chords = 6, knobs = 0 }: FinLook,
): Part => {
    const places = cuts.map((_, index) => index);
    const edge = (side: 0 | 1) =>
        ([0, 1, 2] as const).map((axis) =>
            curveThrough(
                places,
                cuts.map((cut) => cut[side][axis]),
            ),
        );
    const [front, back] = [edge(0), edge(1)];
    const thickness = curveThrough(
        places,
        cuts.map(([, , thick]) => thick),
    );
    const middleOf = (at: number): Vec3 => lerp3(pointOf(front, at), pointOf(back, at), 0.5);
    const [[rootFront, rootBack]] = cuts;
    const flat = crossOf(less(rootBack, rootFront), less(middleOf(cuts.length - 1), middleOf(0)));
    const flatness = Math.hypot(...flat);
    // Round the cut from its front edge to its back one over the top, and home again beneath.
    const loop = Array.from({ length: chords * 2 }, (_, step): Vec2 => {
        const along = step <= chords ? step / chords : 2 - step / chords;
        return [along ** 1.5, step <= chords ? 1 : -1];
    });
    const knobAt = (at: number) => 0.09 * Math.abs(Math.sin((at / (cuts.length - 1)) * knobs * Math.PI));
    const stations = Array.from({ length: spans + 1 }, (_, step) => (step / spans) * (cuts.length - 1));
    const cutsAcross = stations.map((at) =>
        loop.map(([along, side]): Vec3 => {
            const [x, y, z] = lerp3(pointOf(front, at), pointOf(back, at), along - knobAt(at) * (1 - along));
            const out = (side * thickness(at) * 2.6 * Math.sqrt(along) * (1 - along)) / flatness;
            return [x + flat[0] * out, y + flat[1] * out, z + flat[2] * out];
        }),
    );
    // Drawn to a point at either end, so there is no seeing into it.
    const closedAt = (at: number): Vec3[] => loop.map(() => middleOf(at));
    const [first, last] = [0, cuts.length - 1];
    const rings = [closedAt(first), ...cutsAcross, closedAt(last)];
    const skins = [first, ...stations, last].flatMap((at) =>
        loop.map((): Vec2 => [pale, beats ? Math.hypot(...less(middleOf(at), middleOf(0))) : 0]),
    );
    return skinOver(rings, skins);
};

/** The same fin on either side. */
export const finsThrough = (cuts: readonly Cut[], look: FinLook): Part[] => {
    const across = ([x, y, z]: Vec3): Vec3 => [-x, y, z];
    return [
        finThrough(cuts, look),
        finThrough(
            cuts.map(([front, back, thick]) => [across(front), across(back), thick] as const),
            look,
        ),
    ];
};

/** The same part with every one of its sides flat, and sharp where it meets the next. */
export const faceted = ({ points, triangles, skins }: Part): Part => ({
    points: triangles.map((index) => points[index]),
    triangles: triangles.map((_, corner) => corner),
    skins: triangles.map((index) => skins[index]),
});

/** A piece of bone or blade: the block that `corners` enclose, flat on every side and sharp at every edge. */
export const shard = (corners: readonly Vec3[], pale: number): Part => {
    // Worked out large, as corners nearer to each other than a little are taken for one.
    const large = 1000;
    const hull = new ConvexGeometry(corners.map((corner) => new Vector3(...corner).multiplyScalar(large)));
    const { position } = hull.attributes;
    const points = Array.from({ length: position.count }, (_, index): Vec3 => {
        const { x, y, z } = new Vector3().fromBufferAttribute(position, index).divideScalar(large);
        return [x, y, z];
    });
    hull.dispose();
    return { points, triangles: points.map((_, index) => index), skins: points.map((): Vec2 => [pale, 0]) };
};

/** An eye, black and bulging, on either side of a head. */
export const eyes = ([x, y, z]: Vec3, radius: number): Part[] =>
    [-1, 1].map((side) => {
        const turns = [0, 1, 2, 3, 4, 5].map((step) => Math.cos((step / 5) * Math.PI));
        const ball = bodyThrough(
            turns.map((turn): Round => {
                const round = Math.sqrt(1 - turn * turn) * radius;
                return [turn * radius, round, round, round];
            }),
            { sides: 10, steps: 1, pale: () => 0 },
        );
        return { ...ball, points: ball.points.map(([a, b, c]): Vec3 => [a + x * side, b + y, c + z]) };
    });

export const geometryOf = (parts: readonly Part[]): BufferGeometry => {
    const geometry = new BufferGeometry();
    const starts = parts.map((_, index) => parts.slice(0, index).reduce((sum, { points }) => sum + points.length, 0));
    geometry.setAttribute(
        'position',
        new BufferAttribute(new Float32Array(parts.flatMap(({ points }) => points.flat())), 3),
    );
    geometry.setAttribute('skin', new BufferAttribute(new Float32Array(parts.flatMap(({ skins }) => skins.flat())), 2));
    geometry.setIndex(parts.flatMap(({ triangles }, part) => triangles.map((index) => index + starts[part])));
    geometry.computeVertexNormals();
    // Room enough for its tail to swing.
    geometry.boundingSphere = new Sphere(new Vector3(), 0.75);
    return geometry;
};
