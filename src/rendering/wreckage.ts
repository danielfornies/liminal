import {
    BoxGeometry,
    type BufferGeometry,
    Color,
    CylinderGeometry,
    Euler,
    Float32BufferAttribute,
    Matrix4,
    PlaneGeometry,
    Quaternion,
    Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Vec3 } from '../types/geometry';

/** Part of a thing: its middle, its size and colour, and how it is turned. A `drum` is a cylinder, `size` across, high and across at the top. */
type Part = { at: Vec3; size: Vec3; colour: string; turned?: Vec3; drum?: true };

const built = (parts: readonly Part[]): BufferGeometry => {
    const geometries = parts.map(({ at, size, colour, turned = [0, 0, 0], drum }) => {
        const [width, height, depth] = size;
        const geometry = drum
            ? new CylinderGeometry(depth / 2, width / 2, height, 9)
            : new BoxGeometry(width, height, depth);
        geometry.applyMatrix4(
            new Matrix4().compose(
                new Vector3(...at),
                new Quaternion().setFromEuler(new Euler(...turned)),
                new Vector3(1, 1, 1),
            ),
        );
        const { r, g, b } = new Color(colour);
        const corners = geometry.getAttribute('position').count;
        geometry.setAttribute(
            'color',
            new Float32BufferAttribute(Array.from({ length: corners }, () => [r, g, b]).flat(), 3),
        );
        return geometry;
    });
    return mergeGeometries(geometries);
};

const [oak, pale, grey, dark] = ['#6b4a2e', '#a98f6b', '#77736a', '#2d2620'];

const chair: readonly Part[] = [
    { at: [0, 0, 0], size: [0.42, 0.035, 0.42], colour: oak },
    ...([-1, 1] as const).flatMap((x): Part[] => [
        { at: [x * 0.18, -0.23, 0.18], size: [0.035, 0.44, 0.035], colour: oak },
        { at: [x * 0.18, 0.02, -0.19], size: [0.035, 0.95, 0.035], colour: oak, turned: [-0.09, 0, 0] },
    ]),
    ...[0.18, 0.3, 0.42].map((y): Part => ({ at: [0, y, -0.215], size: [0.34, 0.055, 0.018], colour: oak })),
    { at: [0, -0.28, 0.18], size: [0.34, 0.025, 0.02], colour: oak },
];

const door: readonly Part[] = [
    { at: [0, 0, 0], size: [0.82, 2, 0.035], colour: '#8d8a7d' },
    ...[-0.2, 0.2].flatMap((x) =>
        [
            [0.52, 0.72],
            [-0.42, 0.9],
        ].flatMap(([y, high]): Part[] => [
            { at: [x, y, 0.02], size: [0.29, high, 0.012], colour: '#716e63' },
            { at: [x, y, -0.02], size: [0.29, high, 0.012], colour: '#716e63' },
        ]),
    ),
    { at: [0.34, -0.03, 0], size: [0.045, 0.045, 0.16], colour: '#b49a57' },
];

const table: readonly Part[] = [
    { at: [0, 0, 0], size: [1.2, 0.04, 0.72], colour: pale },
    ...[-0.53, 0.53].flatMap((x) =>
        [-0.29, 0.29].map((z): Part => ({ at: [x, -0.34, z], size: [0.06, 0.66, 0.06], colour: oak })),
    ),
    { at: [0, -0.07, 0.29], size: [1.02, 0.09, 0.02], colour: oak },
    { at: [0, -0.07, -0.29], size: [1.02, 0.09, 0.02], colour: oak },
];

const windowFrame: readonly Part[] = [
    ...[-0.44, 0, 0.44].map((x): Part => ({ at: [x, 0, 0], size: [0.06, 1.2, 0.05], colour: '#b9b5a6' })),
    ...[-0.57, 0.05, 0.57].map((y): Part => ({ at: [0, y, 0], size: [0.94, 0.06, 0.05], colour: '#b9b5a6' })),
    { at: [0.52, -0.1, 0], size: [0.02, 0.5, 0.05], colour: '#b9b5a6', turned: [0, 0, 0.4] },
];

/** Part of a roof, its rafters still on it. */
const roof: readonly Part[] = [
    ...[-1.2, -0.75, -0.3, 0.15, 0.6, 1.05].map(
        (z, index): Part => ({
            at: [index % 2 ? 0.16 : -0.1, 0, z],
            size: [3.1 - (index % 3) * 0.5, 0.03, 0.42],
            colour: index % 2 ? grey : '#5f5a50',
        }),
    ),
    ...[-1.1, -0.1, 0.95].map((x): Part => ({ at: [x, -0.1, 0], size: [0.09, 0.16, 2.9], colour: oak })),
];

const plank: readonly Part[] = [
    { at: [0, 0, 0], size: [1.5, 0.024, 0.15], colour: grey },
    { at: [0.8, 0, 0.03], size: [0.2, 0.02, 0.06], colour: pale, turned: [0, 0.16, 0] },
    { at: [-0.79, 0, -0.04], size: [0.16, 0.02, 0.05], colour: pale, turned: [0, -0.2, 0] },
];

const beam: readonly Part[] = [
    { at: [0, 0, 0], size: [2.7, 0.15, 0.11], colour: oak },
    { at: [0.5, 0.12, 0], size: [0.09, 0.4, 0.06], colour: pale, turned: [0, 0, 0.5] },
    { at: [1.4, 0.02, 0.02], size: [0.3, 0.06, 0.05], colour: pale, turned: [0, 0.1, 0.12] },
];

const bottle: readonly Part[] = [
    { at: [0, 0, 0], size: [0.075, 0.18, 0.07], colour: '#3f5a45', drum: true },
    { at: [0, 0.14, 0], size: [0.05, 0.1, 0.025], colour: '#3f5a45', drum: true },
];

const suitcase: readonly Part[] = [
    { at: [0, 0, 0], size: [0.62, 0.42, 0.17], colour: '#5a3826' },
    { at: [-0.17, 0, 0], size: [0.035, 0.43, 0.18], colour: dark },
    { at: [0.17, 0, 0], size: [0.035, 0.43, 0.18], colour: dark },
    { at: [0, 0.24, 0], size: [0.15, 0.03, 0.03], colour: dark },
];

const lampshade: readonly Part[] = [
    { at: [0, 0.2, 0], size: [0.36, 0.26, 0.2], colour: '#a89874', drum: true },
    { at: [0, -0.12, 0], size: [0.05, 0.42, 0.05], colour: '#7d6a45', drum: true },
    { at: [0, -0.34, 0], size: [0.2, 0.03, 0.18], colour: '#7d6a45', drum: true },
];

const splinter: readonly Part[] = [
    { at: [0, 0, 0], size: [0.24, 0.012, 0.03], colour: pale },
    { at: [0.05, 0.006, 0.02], size: [0.14, 0.01, 0.02], colour: oak, turned: [0, 0.2, 0.1] },
];

/** A page, not quite flat. */
const page = (): BufferGeometry => {
    const geometry = new PlaneGeometry(0.21, 0.3, 4, 6);
    const position = geometry.getAttribute('position');
    for (let corner = 0; corner < position.count; corner++)
        position.setZ(corner, Math.sin(position.getX(corner) * 17 + position.getY(corner) * 9) * 0.03);
    geometry.computeVertexNormals();
    const flat = geometry.toNonIndexed();
    flat.deleteAttribute('uv');
    const corners = flat.getAttribute('position').count;
    flat.setAttribute('color', new Float32BufferAttribute(new Array<number>(corners * 3).fill(0.72), 3));
    return flat;
};

/** What the great wave took with it: each kind of thing, how many of it there are, and how near to the eye it may pass, in metres. */
export const wreckage = (): { geometry: BufferGeometry; count: number; clears: number }[] => [
    { geometry: built(roof), count: 2, clears: 2.1 },
    { geometry: built(beam), count: 16, clears: 0.95 },
    { geometry: built(plank), count: 62, clears: 0.6 },
    { geometry: built(door), count: 7, clears: 1.1 },
    { geometry: built(table), count: 5, clears: 1 },
    { geometry: built(chair), count: 15, clears: 0.7 },
    { geometry: built(windowFrame), count: 9, clears: 0.8 },
    { geometry: built(suitcase), count: 7, clears: 0.6 },
    { geometry: built(lampshade), count: 6, clears: 0.5 },
    { geometry: built(bottle), count: 26, clears: 0.3 },
    { geometry: page(), count: 70, clears: 0.3 },
    { geometry: built(splinter), count: 320, clears: 0.22 },
];
