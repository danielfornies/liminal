import { boundsOf, type Mesh } from './meshes.ts';

/**
 * Turns the head of Thorvaldsen's lion, which he carved looking over its right shoulder, to look ahead along its forepaws.
 * The neck twists little by little from the withers to the ears, so the locks of the mane bend with it. The beard hangs free
 * of the forelegs it was carved against and turns with the head in one piece.
 *
 * Every measure here is in metres on the lion standing `measuredHeight` tall, facing +z on y 0.
 */

type Vec3 = [number, number, number];

const measuredHeight = 1.26;

const neck = {
    /** What the head turns about, across and along, and by how much. */
    axis: [0.03, 0.56],
    turn: (62 * Math.PI) / 180,
    /** How far the head is then moved: in over the forelegs, and down until the beard lies on them. */
    moved: [0.1, -0.055, 0.05],
} as const;

/** The middle of each foreleg from the elbow to the paw. Nothing nearer to it than `legReach` turns with the head. */
const forelegs: readonly (readonly Vec3[])[] = [
    [
        [-0.42, 0.28, 0.25],
        [-0.4, 0.3, 0.33],
        [-0.25, 0.3, 0.86],
        [-0.28, 0.18, 1.1],
    ],
    [
        [0.47, 0.28, 0.52],
        [0.31, 0.3, 0.78],
        [0.05, 0.28, 0.97],
        [-0.02, 0.15, 1.15],
    ],
];
const legReach = [0.12, 0.135] as const;
/** Below this the beard was carved against the forelegs and the chest, and comes away from them. */
const beardTop = 0.62;
/** How many times as long as it was an edge may grow before the stone is taken to have come apart there. */
const mostStretch = 2.5;
/** The chest that the beard hid, which closes the gap behind it: its middle and its half sizes. */
const chest = { middle: [0.05, 0.41, 0.54], half: [0.35, 0.18, 0.35] } as const;

const eased = (from: number, to: number, value: number): number => {
    const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return share * share * (3 - 2 * share);
};

const distance = (a: ArrayLike<number>, b: ArrayLike<number>): number =>
    Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const distanceToRod = (point: Vec3, from: Vec3, to: Vec3): number => {
    const along = to.map((value, axis) => value - from[axis]);
    const offset = point.map((value, axis) => value - from[axis]);
    const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const share = Math.min(1, Math.max(0, dot(along, offset) / dot(along, along)));
    return distance(
        offset,
        along.map((value) => value * share),
    );
};

const distanceToForelegs = (point: Vec3): number =>
    Math.min(...forelegs.flatMap((leg) => leg.slice(1).map((joint, index) => distanceToRod(point, leg[index], joint))));

/** How far a point turns with the head: 0 on the trunk and the forelegs, 1 from the ears to the end of the beard. */
const shareOfHead = (point: Vec3): number => {
    const [x, y, z] = point;
    if (y < 0.29 || z < -0.2) return 0;

    const upTheNeck = Math.max(y - beardTop, 0) * 0.75 + (z - 0.45) * 0.65 - x * 0.25;
    const downTheBeard = Math.max(beardTop - y, 0) * Math.max(z - 0.5, 0) * 2;
    const share = eased(-0.25, 0.18, upTheNeck + downTheBeard) * eased(0.29, 0.33, y);
    return share && y < 0.8 ? share * eased(...legReach, distanceToForelegs(point)) : share;
};

const turned = (point: Vec3): Vec3 => {
    const share = shareOfHead(point);
    const [cosine, sine] = [Math.cos(neck.turn * share), Math.sin(neck.turn * share)];
    const [across, along] = [point[0] - neck.axis[0], point[2] - neck.axis[1]];
    return [
        neck.axis[0] + across * cosine + along * sine + neck.moved[0] * share,
        point[1] + neck.moved[1] * share,
        neck.axis[1] - across * sine + along * cosine + neck.moved[2] * share,
    ];
};

/** An egg of stone as `chest` has it, its vertices numbered from `first`. */
const chestMesh = (first: number): { positions: number[]; indices: number[] } => {
    const [rings, sectors] = [24, 32];
    const positions: number[] = [];
    const indices: number[] = [];
    for (let ring = 0; ring <= rings; ring++)
        for (let sector = 0; sector < sectors; sector++) {
            const [down, round] = [(ring / rings) * Math.PI, (sector / sectors) * 2 * Math.PI];
            const out = [Math.sin(down) * Math.cos(round), Math.cos(down), -Math.sin(down) * Math.sin(round)];
            positions.push(...out.map((value, axis) => chest.middle[axis] + chest.half[axis] * value));
            if (ring === rings) continue;

            const [here, beside] = [ring * sectors + sector, ring * sectors + ((sector + 1) % sectors)].map(
                (index) => first + index,
            );
            indices.push(here, here + sectors, beside, beside, here + sectors, beside + sectors);
        }
    return { positions, indices };
};

/** The lion of `mesh`, stood upright facing +z, with its head turned to look ahead. */
export const lookingAhead = ({ positions, indices }: Mesh): Mesh => {
    const [min, max] = boundsOf(positions);
    const scale = measuredHeight / (max[1] - min[1]);
    const before = positions.map((value) => value * scale);
    const after = new Float32Array(before.length);
    for (let i = 0; i < before.length; i += 3) after.set(turned([before[i], before[i + 1], before[i + 2]]), i);

    const at = (points: Float32Array, vertex: number) => points.subarray(vertex * 3, vertex * 3 + 3);
    const stretch = (a: number, b: number) =>
        distance(at(after, a), at(after, b)) / distance(at(before, a), at(before, b));
    const kept: number[] = [];
    for (let i = 0; i < indices.length; i += 3) {
        const [a, b, c] = indices.subarray(i, i + 3);
        const cameApart = Math.max(stretch(a, b), stretch(b, c), stretch(c, a)) > mostStretch;
        if (!cameApart || at(before, a)[1] >= beardTop) kept.push(a, b, c);
    }
    const filled = chestMesh(after.length / 3);
    return {
        positions: Float32Array.from([...after, ...filled.positions]).map((value) => value / scale),
        indices: Uint32Array.from([...kept, ...filled.indices]),
    };
};
