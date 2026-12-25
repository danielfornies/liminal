import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';
import { clamp, lerp, smoothstep } from '../../shared/math';
import type { Vec2, Vec3 } from '../../types/geometry';

/**
 * The shapes of what swims in the sea, a metre long and nose to +z. Each is a body drawn smoothly through a few rounds,
 * and fins as thick as fins are, with a rounded front edge and a thin back one. Every part is closed and faces outwards.
 *
 * Besides its position and normal, a point carries its `skin`: how pale it is there, from 0 to 1, and how far out along
 * a paddle it lies, for the paddle to beat.
 */

/** A round of a body: how far along it lies, its half width, how far it goes over and under its middle, and its lift. */
type Round = readonly [along: number, wide: number, over: number, under: number, lift?: number];

/** A cut across a fin, from its front edge to its back one, and half its thickness there. */
type Cut = readonly [front: Vec3, back: Vec3, thick: number];

/** A point round a body: how far along it, and how far up its side, from -1 under the belly to 1 along the back. */
type SkinAt = (along: number, up: number) => number;

type Part = { points: Vec3[]; triangles: number[]; skins: Vec2[] };

/** The smooth curve through `values` at `places`, which never swings past the values either side of it. */
const curveThrough = (places: readonly number[], values: readonly number[]): ((place: number) => number) => {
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
const mixed = (from: Vec3, to: Vec3, t: number): Vec3 => [
    lerp(from[0], to[0], t),
    lerp(from[1], to[1], t),
    lerp(from[2], to[2], t),
];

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

const bodyThrough = (rounds: readonly Round[], { sides, steps, pale, swells = () => 0 }: BodyLook): Part => {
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

type FinLook = { pale: number; beats?: boolean; spans?: number; chords?: number };

const pointOf = ([x, y, z]: readonly ((at: number) => number)[], at: number): Vec3 => [x(at), y(at), z(at)];

const finThrough = (cuts: readonly Cut[], { pale, beats = false, spans = 10, chords = 6 }: FinLook): Part => {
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
    const middleOf = (at: number): Vec3 => mixed(pointOf(front, at), pointOf(back, at), 0.5);
    const [[rootFront, rootBack]] = cuts;
    const flat = crossOf(less(rootBack, rootFront), less(middleOf(cuts.length - 1), middleOf(0)));
    const flatness = Math.hypot(...flat);
    // Round the cut from its front edge to its back one over the top, and home again beneath.
    const loop = Array.from({ length: chords * 2 }, (_, step): Vec2 => {
        const along = step <= chords ? step / chords : 2 - step / chords;
        return [along ** 1.5, step <= chords ? 1 : -1];
    });
    const stations = Array.from({ length: spans + 1 }, (_, step) => (step / spans) * (cuts.length - 1));
    const cutsAcross = stations.map((at) =>
        loop.map(([along, side]): Vec3 => {
            const [x, y, z] = mixed(pointOf(front, at), pointOf(back, at), along);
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
const finsThrough = (cuts: readonly Cut[], look: FinLook): Part[] => {
    const across = ([x, y, z]: Vec3): Vec3 => [-x, y, z];
    return [
        finThrough(cuts, look),
        finThrough(
            cuts.map(([front, back, thick]) => [across(front), across(back), thick] as const),
            look,
        ),
    ];
};

/** A tooth, or a spine: a cone of four sides from `foot` to `point`. */
const spike = (foot: Vec3, point: Vec3, thick: number, pale: number): Part => {
    const ring = (at: Vec3, reach: number) =>
        [0, 1, 2, 3].map((step): Vec3 => {
            const turn = (step / 4) * Math.PI * 2;
            return [at[0] + Math.cos(turn) * reach, at[1], at[2] + Math.sin(turn) * reach];
        });
    return skinOver([ring(foot, thick), ring(point, 0)], Array(8).fill([pale, 0]));
};

/** An eye, black and bulging, on either side of a head. */
const eyes = ([x, y, z]: Vec3, radius: number): Part[] =>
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

const geometryOf = (parts: readonly Part[]): BufferGeometry => {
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

/** A shark: a blunt nose, a high fin and a tail like a sickle, dark over a white belly. */
export const sharkGeometry = (): BufferGeometry => {
    const back = 0.5;
    const gills = [0.268, 0.256, 0.244, 0.232, 0.221];
    const body = bodyThrough(
        [
            [0.5, 0, 0, 0, 0.008],
            [0.496, 0.01, 0.008, 0.007, 0.008],
            [0.478, 0.025, 0.021, 0.015, 0.007],
            [0.44, 0.043, 0.037, 0.028, 0.004],
            [0.38, 0.06, 0.053, 0.048],
            [0.3, 0.072, 0.069, 0.067],
            // Closer together along the gills, for each slit to be told from the next.
            [0.276, 0.0747, 0.0717, 0.0705],
            [0.263, 0.0758, 0.0732, 0.0726],
            [0.25, 0.0768, 0.0745, 0.0744],
            [0.237, 0.0777, 0.0757, 0.0759],
            [0.224, 0.0784, 0.0766, 0.0771],
            [0.211, 0.0789, 0.0774, 0.0782],
            [0.1, 0.079, 0.08, 0.081],
            [-0.02, 0.071, 0.073, 0.072],
            [-0.14, 0.053, 0.055, 0.053],
            [-0.26, 0.032, 0.034, 0.031, 0.002],
            [-0.36, 0.018, 0.017, 0.016, 0.004],
            [-0.41, 0.019, 0.011, 0.011, 0.005],
            [-0.45, 0.007, 0.009, 0.008, 0.005],
            [-0.465, 0, 0, 0, 0.005],
        ],
        {
            sides: 36,
            steps: 8,
            pale: (along, up) => {
                const slit = gills.some((gill) => Math.abs(along - gill + up * 0.012) < 0.0021);
                if (slit && up > -0.5 && up < 0.42) return 0.05;

                const mouth = -0.42 - smoothstep(0.385, 0.45, along) * 0.42;
                if (along > 0.385 && along < 0.452 && Math.abs(up - mouth) < 0.1) return 0.04;

                const line = -0.2 + Math.sin(along * 23) * 0.06 + Math.sin(along * 61) * 0.03;
                return lerp(1, back, smoothstep(line - 0.09, line + 0.09, up));
            },
        },
    );
    const fin = { pale: back * 0.9 };
    return geometryOf([
        body,
        ...eyes([0.05, 0.014, 0.418], 0.0075),
        finThrough(
            [
                [[0, 0.055, 0.15], [0, 0.06, 0], 0.009],
                [[0, 0.105, 0.1], [0, 0.098, 0.006], 0.007],
                [[0, 0.155, 0.045], [0, 0.146, 0], 0.004],
                [[0, 0.188, -0.008], [0, 0.183, -0.018], 0.001],
            ],
            fin,
        ),
        finThrough(
            [
                [[0, 0.022, -0.25], [0, 0.022, -0.292], 0.003],
                [[0, 0.054, -0.287], [0, 0.052, -0.297], 0.001],
            ],
            { ...fin, spans: 4 },
        ),
        finThrough(
            [
                [[0, -0.02, -0.262], [0, -0.02, -0.3], 0.003],
                [[0, -0.05, -0.297], [0, -0.048, -0.306], 0.001],
            ],
            { ...fin, spans: 4 },
        ),
        ...finsThrough(
            [
                [[0.05, -0.034, 0.215], [0.045, -0.042, 0.1], 0.01],
                [[0.12, -0.062, 0.168], [0.11, -0.063, 0.075], 0.007],
                [[0.185, -0.088, 0.1], [0.175, -0.087, 0.045], 0.004],
                [[0.232, -0.107, 0.022], [0.226, -0.106, 0.012], 0.001],
            ],
            { ...fin, beats: true },
        ),
        ...finsThrough(
            [
                [[0.028, -0.038, -0.13], [0.022, -0.04, -0.19], 0.004],
                [[0.075, -0.062, -0.18], [0.068, -0.061, -0.208], 0.001],
            ],
            { ...fin, spans: 4 },
        ),
        finThrough(
            [
                [[0, 0.004, -0.385], [0, 0.002, -0.468], 0.008],
                [[0, 0.055, -0.432], [0, 0.046, -0.487], 0.006],
                [[0, 0.11, -0.475], [0, 0.102, -0.511], 0.004],
                [[0, 0.16, -0.525], [0, 0.157, -0.538], 0.001],
            ],
            fin,
        ),
        finThrough(
            [
                [[0, 0.006, -0.385], [0, 0.008, -0.468], 0.008],
                [[0, -0.05, -0.436], [0, -0.04, -0.482], 0.005],
                [[0, -0.115, -0.492], [0, -0.112, -0.504], 0.001],
            ],
            fin,
        ),
    ]);
};

/** A small fish: a deep body, dark along the back and silver under it, and a fork of a tail. */
export const fishGeometry = (): BufferGeometry =>
    geometryOf([
        bodyThrough(
            [
                [0.5, 0, 0, 0],
                [0.44, 0.028, 0.045, 0.045],
                [0.3, 0.056, 0.105, 0.11],
                [0.12, 0.064, 0.14, 0.145],
                [-0.08, 0.046, 0.11, 0.105],
                [-0.24, 0.02, 0.045, 0.045],
                [-0.36, 0, 0.026, 0.026],
            ],
            { sides: 8, steps: 1, pale: (_, up) => (up > 0.4 ? 0.35 : 1) },
        ),
        ...[1, -1].map((side) =>
            finThrough(
                [
                    [[0, 0.02 * side, -0.29], [0, 0, -0.38], 0.008],
                    [[0, 0.15 * side, -0.47], [0, 0.145 * side, -0.5], 0.002],
                ],
                { pale: 0.5, spans: 1, chords: 2 },
            ),
        ),
        finThrough(
            [
                [[0, 0.1, 0.2], [0, 0.07, -0.12], 0.006],
                [[0, 0.185, 0.02], [0, 0.15, -0.1], 0.002],
            ],
            { pale: 0.4, spans: 1, chords: 2 },
        ),
    ]);

/** How a point of the great creature's jaws runs from their hinge to their tip: its half width, and its height. */
const jaws = { hinge: 0.385, tip: 0.482, wide: [0.026, 0.0105], upper: [-0.003, 0.0015], lower: [-0.0045, -0.0185] };

const teeth = (): Part[] =>
    ([-1, 1] as const).flatMap((side) =>
        (['upper', 'lower'] as const).flatMap((jaw) =>
            Array.from({ length: 16 }, (_, index) => {
                const t = (index + (jaw === 'upper' ? 0.2 : 0.7)) / 16;
                const own = Math.sin(index * 12.9 + side * 4.1 + (jaw === 'upper' ? 0 : 7.7)) * 0.5 + 0.5;
                const long = (0.0035 + 0.0045 * own) * (jaw === 'upper' ? -1 : 1);
                const foot: Vec3 = [
                    side * lerp(jaws.wide[0], jaws.wide[1], t) * 0.86,
                    lerp(jaws[jaw][0], jaws[jaw][1], t) - long * 0.25,
                    lerp(jaws.hinge, jaws.tip, t),
                ];
                return spike(foot, [foot[0] * 1.06, foot[1] + long * 1.25, foot[2] - 0.002], 0.0013, 0.9);
            }),
        ),
    );

/**
 * What passes in the abyss: a long head with its jaws a little open, a ridge down its back, four paddles, and a tail
 * that goes on after the rest of it has gone by.
 */
export const leviathanGeometry = (): BufferGeometry => {
    const pale: SkinAt = (_, up) => lerp(0.85, 0.45, smoothstep(-0.6, 0.05, up));
    const look = { sides: 44, steps: 8, pale };
    const fin = { pale: 0.42, spans: 14, chords: 8 };
    return geometryOf([
        bodyThrough(
            [
                [0.5, 0, 0, 0, 0.004],
                [0.497, 0.006, 0.004, 0.002, 0.004],
                [0.485, 0.0115, 0.0075, 0.003, 0.0045],
                [0.46, 0.0165, 0.0105, 0.004, 0.005],
                [0.425, 0.0215, 0.0145, 0.006, 0.005],
                [0.39, 0.028, 0.022, 0.0095, 0.004],
                [0.36, 0.034, 0.0285, 0.022, 0.003],
                [0.335, 0.0335, 0.0285, 0.028, 0.001],
                [0.3, 0.032, 0.029, 0.031],
                [0.25, 0.041, 0.041, 0.044],
                [0.17, 0.06, 0.06, 0.064],
                [0.08, 0.067, 0.067, 0.072],
                [-0.02, 0.06, 0.061, 0.063],
                [-0.13, 0.04, 0.044, 0.043],
                [-0.25, 0.022, 0.03, 0.026],
                [-0.37, 0.0125, 0.0215, 0.018],
                [-0.45, 0.006, 0.013, 0.012],
                [-0.5, 0, 0, 0],
            ],
            {
                ...look,
                swells: (along, up) =>
                    up > 0.995
                        ? Math.abs(Math.sin(along * 71)) *
                          0.17 *
                          smoothstep(-0.46, -0.3, along) *
                          (1 - smoothstep(0.22, 0.33, along))
                        : 0,
            },
        ),
        bodyThrough(
            [
                [0.488, 0, 0, 0, -0.0225],
                [0.484, 0.006, 0.0025, 0.003, -0.0222],
                [0.465, 0.0115, 0.0035, 0.005, -0.02],
                [0.43, 0.017, 0.005, 0.0075, -0.0165],
                [0.395, 0.024, 0.008, 0.011, -0.012],
                [0.36, 0.027, 0.012, 0.014, -0.008],
                [0.32, 0, 0, 0, -0.006],
            ],
            { ...look, sides: 28 },
        ),
        ...teeth(),
        ...eyes([0.029, 0.015, 0.374], 0.0042),
        ...finsThrough(
            [
                [[0.04, -0.03, 0.225], [0.04, -0.035, 0.115], 0.012],
                [[0.115, -0.055, 0.182], [0.105, -0.055, 0.083], 0.01],
                [[0.18, -0.075, 0.112], [0.165, -0.074, 0.044], 0.006],
                [[0.226, -0.088, 0.042], [0.215, -0.087, 0.024], 0.001],
            ],
            { ...fin, beats: true },
        ),
        ...finsThrough(
            [
                [[0.03, -0.022, -0.03], [0.025, -0.025, -0.115], 0.009],
                [[0.09, -0.045, -0.07], [0.08, -0.045, -0.142], 0.006],
                [[0.145, -0.06, -0.142], [0.138, -0.06, -0.16], 0.001],
            ],
            { ...fin, beats: true },
        ),
        finThrough(
            [
                [[0, 0.012, -0.33], [0, 0.004, -0.5], 0.005],
                [[0, 0.046, -0.405], [0, 0.04, -0.494], 0.004],
                [[0, 0.09, -0.49], [0, 0.087, -0.508], 0.001],
            ],
            fin,
        ),
        finThrough(
            [
                [[0, -0.01, -0.34], [0, -0.002, -0.51], 0.005],
                [[0, -0.05, -0.43], [0, -0.043, -0.512], 0.004],
                [[0, -0.112, -0.53], [0, -0.109, -0.546], 0.001],
            ],
            fin,
        ),
    ]);
};
