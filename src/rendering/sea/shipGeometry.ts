import { BufferAttribute, BufferGeometry } from 'three';
import { clamp, lerp } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import type { Vec2, Vec3 } from '../../types/geometry';

/** How far the ship is drawn, in metres: from its stern to its bow along z, and its keel, which lies under the water. */
const shipShape = { stern: -29, bow: 31, beam: 5.1, keel: -2.4 } as const;

/** What its parts are painted: linear red, green and blue, and how much it shines of itself. */
type Paint = readonly [number, number, number, number];
const paints = {
    hull: [0.035, 0.04, 0.05, 0],
    belly: [0.13, 0.03, 0.022, 0],
    rail: [0.3, 0.29, 0.26, 0],
    deck: [0.12, 0.085, 0.06, 0],
    house: [0.44, 0.41, 0.35, 0],
    roof: [0.17, 0.16, 0.14, 0],
    mast: [0.2, 0.13, 0.07, 0],
    funnel: [0.17, 0.05, 0.035, 0],
    soot: [0.02, 0.02, 0.022, 0],
    hatch: [0.09, 0.1, 0.09, 0],
    window: [1, 0.55, 0.2, 3],
    lamp: [1, 0.72, 0.42, 4],
} as const satisfies Record<string, Paint>;

/** Triangles gathered flat, each with the way it faces, its paint and which of the lights it is, if any. */
class Shipyard {
    readonly positions: number[] = [];
    readonly normals: number[] = [];
    readonly paint: number[] = [];
    readonly lights: number[] = [];
    /** The light being built, counted from 1; 0 for all that is none. */
    private light = 0;
    lit = 0;

    triangle(a: Vec3, b: Vec3, c: Vec3, paint: Paint): void {
        const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const normal: Vec3 = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
        const length = Math.hypot(...normal);
        if (length < 1e-6) return;

        this.positions.push(...a, ...b, ...c);
        for (let corner = 0; corner < 3; corner++) {
            this.normals.push(...normal.map((value) => value / length));
            this.paint.push(...paint);
            this.lights.push(this.light);
        }
    }

    /** Builds one light of the ship, which goes out by itself. */
    lamp(build: () => void): void {
        this.light = ++this.lit;
        build();
        this.light = 0;
    }

    quad([a, b, c, d]: readonly [Vec3, Vec3, Vec3, Vec3], paint: Paint): void {
        this.triangle(a, b, c, paint);
        this.triangle(a, c, d, paint);
    }

    /** A box between two corners, its top `rakes` metres back along the ship. */
    box([x0, y0, z0]: Vec3, [x1, y1, z1]: Vec3, paint: Paint, rakes = 0): void {
        const foot: Vec3[] = [
            [x0, y0, z0],
            [x1, y0, z0],
            [x1, y0, z1],
            [x0, y0, z1],
        ];
        this.prism(
            foot,
            foot.map(([x, , z]) => [x, y1, z - rakes]),
            paint,
        );
    }

    /** What stands between two outlines of as many corners, the lower one going round from +z to +x seen from below. */
    prism(foot: readonly Vec3[], head: readonly Vec3[], paint: Paint): void {
        for (let index = 0; index < foot.length; index++) {
            const next = (index + 1) % foot.length;
            this.quad([foot[next], foot[index], head[index], head[next]], paint);
        }
        for (let index = 1; index + 1 < head.length; index++)
            this.triangle(head[0], head[index + 1], head[index], paint);
    }

    /** A spar from one point to another, `thick` across. */
    spar(from: Vec3, to: Vec3, thick: number, paint: Paint): void {
        const half = thick / 2;
        const isUpright = Math.abs(to[1] - from[1]) > Math.abs(to[2] - from[2]);
        const round = ([x, y, z]: Vec3): Vec3[] =>
            isUpright
                ? [
                      [x - half, y, z - half],
                      [x + half, y, z - half],
                      [x + half, y, z + half],
                      [x - half, y, z + half],
                  ]
                : [
                      [x - half, y + half, z],
                      [x + half, y + half, z],
                      [x + half, y - half, z],
                      [x - half, y - half, z],
                  ];
        this.prism(round(from), round(to), paint);
    }
}

/** How high its side stands over the water `t` of the way from the stern to the bow, with its raised ends. */
const sheerAt = (t: number): number => {
    const curve = 2.7 + 2.3 * clamp((t - 0.45) / 0.55, 0, 1) ** 2 + 0.9 * clamp((0.35 - t) / 0.35, 0, 1) ** 2;
    return curve + (t > 0.83 ? 1.9 : 0) + (t < 0.3 ? 1.5 : 0);
};

/** Half its breadth `t` of the way along and `up` its side: fine at the water, and flaring out over it at the bow. */
const breadthAt = (t: number, up: number): number => {
    const bow = 1 - clamp((t - 0.6) / 0.4, 0, 1) ** lerp(1.6, 3.4, up);
    const stern = Math.sqrt(1 - clamp((0.16 - t) / 0.16, 0, 1) ** 2 * lerp(1, 0.75, up));
    return shipShape.beam * bow * stern * lerp(0.86, 1, up);
};

const buildHull = (yard: Shipyard): void => {
    const { stern, bow, keel } = shipShape;
    const stations = [
        0, 0.02, 0.05, 0.1, 0.16, 0.299, 0.301, 0.42, 0.55, 0.66, 0.75, 0.829, 0.831, 0.89, 0.94, 0.975, 1,
    ];
    const rows = [0, 0.3, 0.52, 0.8, 1];
    const pointAt = (t: number, up: number, side: number): Vec3 => [
        side * breadthAt(t, up),
        lerp(keel, sheerAt(t), up),
        // The bow leans out over the water, and the stern a little.
        lerp(stern, bow, t) + 3.4 * up * clamp((t - 0.7) / 0.3, 0, 1) ** 2 - 2 * up * clamp((0.1 - t) / 0.1, 0, 1),
    ];
    for (let index = 1; index < stations.length; index++) {
        const [from, to] = [stations[index - 1], stations[index]];
        for (const side of [-1, 1]) {
            for (let row = 1; row < rows.length; row++) {
                const [low, high] = [rows[row - 1], rows[row]];
                const corners: [Vec3, Vec3, Vec3, Vec3] = [
                    pointAt(from, low, side),
                    pointAt(to, low, side),
                    pointAt(to, high, side),
                    pointAt(from, high, side),
                ];
                const paint = row === 1 ? paints.belly : row === rows.length - 1 ? paints.rail : paints.hull;
                yard.quad(side < 0 ? corners : (corners.toReversed() as typeof corners), paint);
            }
        }
        // The deck lies a rail's height down inside its sides.
        const across = (t: number, side: number): Vec3 => {
            const [x, y, z] = pointAt(t, 1, side);
            return [x * 0.97, y - 0.9, z];
        };
        yard.quad(
            [across(from, -1), across(from, 1), across(to, 1), across(to, -1)].toReversed() as never,
            paints.deck,
        );
    }
    const transom = rows
        .slice(1)
        .map((high, row): [Vec3, Vec3, Vec3, Vec3] => [
            pointAt(0, rows[row], 1),
            pointAt(0, rows[row], -1),
            pointAt(0, high, -1),
            pointAt(0, high, 1),
        ]);
    for (const quad of transom) yard.quad(quad, paints.hull);
};

/** A row of windows across or along the ship, few and large, or the eye would run them together from the shore. */
const windowsAlong = (
    yard: Shipyard,
    { x, z, y, count }: { x: Vec2; z: Vec2; y: number; count: number },
    isLit: (index: number) => boolean,
): void => {
    for (let index = 0; index < count; index++) {
        const t = (index + 0.5) / count;
        const [cx, cz] = [lerp(...x, t), lerp(...z, t)];
        const [halfX, halfZ] = x[0] === x[1] ? [0.3, 0.62] : [0.62, 0.3];
        const pane = (paint: Paint) =>
            yard.box([cx - halfX, y - 0.48, cz - halfZ], [cx + halfX, y + 0.48, cz + halfZ], paint);
        if (isLit(index)) yard.lamp(() => pane(paints.window));
        else pane(paints.soot);
    }
};

const buildHouse = (yard: Shipyard): void => {
    const deck = 3.9;
    yard.box([-3.7, deck, -24], [3.7, deck + 2.7, -10.4], paints.house);
    yard.box([-4.3, deck + 2.7, -24.6], [4.3, deck + 2.95, -9.6], paints.roof);
    yard.box([-3.1, deck + 2.95, -17.6], [3.1, deck + 5.5, -10.9], paints.house);
    yard.box([-4.6, deck + 5.5, -18], [4.6, deck + 5.75, -10.2], paints.roof);
    yard.box([-2.3, deck + 5.75, -15.6], [2.3, deck + 8.1, -11.3], paints.house);
    yard.box([-2.7, deck + 8.1, -16], [2.7, deck + 8.35, -10.8], paints.roof);
    for (const x of [-1, 1]) {
        windowsAlong(yard, { x: [3.75 * x, 3.75 * x], z: [-23.4, -11], y: deck + 1.6, count: 5 }, (k) => k !== 1);
        windowsAlong(yard, { x: [3.15 * x, 3.15 * x], z: [-17.2, -11.3], y: deck + 4.4, count: 3 }, () => true);
        windowsAlong(yard, { x: [2.35 * x, 2.35 * x], z: [-15.3, -11.5], y: deck + 7.1, count: 2 }, () => true);
        // Boats in their davits, either side of the funnel.
        yard.box([x * 3.4 - 0.75, deck + 3.4, -23.4], [x * 3.4 + 0.75, deck + 4.4, -18.9], paints.rail);
    }
    windowsAlong(yard, { x: [-1.9, 1.9], z: [-11.25, -11.25], y: deck + 7.1, count: 3 }, () => true);
    windowsAlong(yard, { x: [-2.9, 2.9], z: [-24.05, -24.05], y: deck + 1.6, count: 3 }, (k) => k !== 1);
    const ring = (radius: number, y: number, z: number): Vec3[] =>
        Array.from({ length: 10 }, (_, k): Vec3 => {
            const turn = (-k / 10) * Math.PI * 2;
            return [Math.sin(turn) * radius * 0.8, y, z + Math.cos(turn) * radius];
        });
    yard.prism(ring(1.55, deck + 2.9, -20.4), ring(1.45, deck + 8.4, -21.2), paints.funnel);
    yard.prism(ring(1.5, deck + 8.4, -21.2), ring(1.45, deck + 9.9, -21.4), paints.soot);
};

/** The rigging, the lamp at the head of its foremast before any other light. */
const buildRigging = (yard: Shipyard): void => {
    const masts = [
        { z: 14.5, foot: 2.4, head: 21, booms: [6, -7] },
        { z: -8, foot: 2.4, head: 18.5, booms: [9] },
    ];
    for (const { z, foot, head, booms } of masts) {
        yard.spar([0, foot, z], [0, head, z - 0.8], 0.62, paints.mast);
        yard.spar([-2.6, head - 5.2, z - 0.6], [2.6, head - 5.2, z - 0.6], 0.34, paints.mast);
        for (const reach of booms)
            yard.spar([0, foot + 2, z], [reach > 0 ? 1.4 : -1.4, 11.5, z + reach], 0.42, paints.mast);
        yard.lamp(() => yard.box([-0.55, head - 0.5, z - 1.35], [0.55, head + 0.5, z - 0.25], paints.lamp));
    }
    for (const [from, to] of [
        [-5.5, 2],
        [4.5, 12],
        [16.5, 20],
    ])
        yard.box([-2.7, 1.8, from], [2.7, 3.5, to], paints.hatch);
    // The windlass and a deckhouse at the break of the forecastle.
    yard.box([-1.4, 5.6, 25], [1.4, 7.4, 27], paints.hatch);
    yard.spar([0, 6.8, 32.5], [0, 10, 32.3], 0.35, paints.mast);
};

/**
 * When each light goes out, from 1 for the first to go down to 0 for the lamp at the head of the foremast, which stays: the
 * windows in no order anyone could tell, then the lamp on the other mast. What is no light has 0 too.
 */
const lastsOf = (lit: number): number[] => {
    const others = Array.from({ length: lit - 2 }, (_, index) => index + 3);
    others.sort((a, b) => hashUnit('ship', a) - hashUnit('ship', b));
    const lasts = [0, 0];
    for (const [rank, light] of [2, ...others].entries()) lasts[light] = (rank + 1) / (lit - 1);
    return lasts;
};

/**
 * An old coaster, all it is seen by from the shore, its bow to +z and the water it floats in at 0. Each corner carries how
 * it is painted and how much it shines of itself, and `lasts`: the light it is on goes out once fewer are lit than that, as a
 * share of them all.
 */
export const shipGeometry = (): BufferGeometry => {
    const yard = new Shipyard();
    buildRigging(yard);
    buildHull(yard);
    buildHouse(yard);
    const lasts = lastsOf(yard.lit);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(yard.positions), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(yard.normals), 3));
    geometry.setAttribute('paint', new BufferAttribute(new Float32Array(yard.paint), 4));
    geometry.setAttribute('lasts', new BufferAttribute(new Float32Array(yard.lights.map((light) => lasts[light])), 1));
    return geometry;
};
