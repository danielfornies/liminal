import { type BufferGeometry, Euler, Matrix4, Quaternion, SphereGeometry, Vector3 } from 'three';
import type { MaterialKey } from '../../materials/materialCatalog';
import { smoothstep, turnRound } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import { lerp3, minus, plus, times, unit } from '../../shared/vectors';
import type { Vec3 } from '../../types/geometry';
import type { MeshBatcher } from '../MeshBatcher';

/**
 * What the sick machines of the works are grown from: motors, bellows, hoses, valves and cut pipes, each a true part of
 * some other machine, joined where nobody would join them. Sizes are those of a machine as tall as a person.
 */

/** Draws `draw` in a frame at `at` whose y runs towards `out`. */
export const aimed = (mesh: MeshBatcher, at: Vec3, out: Vec3, draw: () => void): void => {
    const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(...unit(out)));
    const { x, y, z } = new Euler().setFromQuaternion(turn, 'YXZ');
    mesh.withFrame({ position: [at[0], at[2]], turns: 0, pose: { pitch: x, yaw: y, roll: z } }, draw, at[1]);
};

/** A point `share` of the way along a smooth curve through `points`. */
const curveAt = (points: readonly Vec3[], share: number): Vec3 => {
    const place = Math.min(share, 0.99999) * (points.length - 1);
    const from = Math.floor(place);
    const t = place - from;
    const [a, b, c, d] = [-1, 0, 1, 2].map((step) => points[Math.min(points.length - 1, Math.max(0, from + step))]);
    const along = (axis: 0 | 1 | 2) =>
        0.5 *
        (2 * b[axis] +
            (c[axis] - a[axis]) * t +
            (2 * a[axis] - 5 * b[axis] + 4 * c[axis] - d[axis]) * t * t +
            (3 * b[axis] - a[axis] - 3 * c[axis] + d[axis]) * t * t * t);
    return [along(0), along(1), along(2)];
};

/** A hose or a pipe `girth` thick, curving through `points`. */
export const drawHose = (
    mesh: MeshBatcher,
    points: readonly Vec3[],
    girth: number,
    stuff: MaterialKey = 'cable',
    pieces = (points.length - 1) * 2,
): void => {
    let last = curveAt(points, 0);
    for (let piece = 1; piece <= pieces; piece++) {
        const next = curveAt(points, piece / pieces);
        mesh.tube(stuff, last, next, girth, girth > 0.03 ? 6 : 3);
        last = next;
    }
};

/** Bellows through `points`, `radius` across at their folds, sagging out of line as they do once nothing holds them. */
export const drawBellows = (
    mesh: MeshBatcher,
    points: readonly Vec3[],
    radius: number,
    folds: number,
    stuff: MaterialKey = 'greasyIron',
): void => {
    for (let fold = 0; fold < folds * 2; fold++) {
        const [from, to] = [curveAt(points, fold / (folds * 2)), curveAt(points, (fold + 1) / (folds * 2))];
        const [thin, thick] = [radius * 0.74, radius * (0.94 + 0.12 * hashUnit(fold, folds, 3))];
        mesh.taperedTube(stuff, from, to, fold % 2 ? [thick, thin] : [thin, thick], 7);
    }
};

/** Two flanges bolted face to face at `at`, square to `along`. */
export const drawFlange = (
    mesh: MeshBatcher,
    metal: MaterialKey,
    at: Vec3,
    along: Vec3,
    radius: number,
    bolts = 0,
): void => {
    const half = times(unit(along), radius * 0.17);
    mesh.tube(metal, minus(at, half), plus(at, half), radius, 8, true);
    if (bolts)
        aimed(mesh, at, along, () => {
            for (let bolt = 0; bolt < bolts; bolt++) {
                const angle = (bolt / bolts) * turnRound;
                const [x, z] = [Math.cos(angle) * radius * 0.8, Math.sin(angle) * radius * 0.8];
                mesh.taperedTube('wornSteel', [x, -radius * 0.28, z], [x, radius * 0.32, z], [radius * 0.1, 0], 3);
            }
        });
};

/** An electric motor from `from` to `to`: a finned casing between two dished ends, its terminal box askew. */
export const drawMotor = (
    mesh: MeshBatcher,
    metal: MaterialKey,
    iron: MaterialKey,
    from: Vec3,
    to: Vec3,
    radius: number,
): void => {
    const long = Math.hypot(...minus(to, from));
    aimed(mesh, from, minus(to, from), () => {
        mesh.tube(metal, [0, long * 0.14, 0], [0, long * 0.86, 0], radius * 0.88, 9);
        for (let fin = 0; fin < 8; fin++) {
            const angle = (fin / 8) * turnRound + 0.2;
            const [x, z] = [Math.sin(angle) * radius * 0.92, Math.cos(angle) * radius * 0.92];
            mesh.orientedBox(metal, [x, long * 0.5, z], [radius * 0.07, long * 0.66, radius * 0.24], [0, angle, 0]);
        }
        mesh.taperedTube(iron, [0, 0, 0], [0, long * 0.16, 0], [radius * 0.62, radius * 1.02], 8);
        mesh.taperedTube(iron, [0, long * 0.84, 0], [0, long, 0], [radius * 1.02, radius * 0.62], 8);
        mesh.orientedBox(
            iron,
            [radius * 0.95, long * 0.46, radius * 0.2],
            [radius * 0.6, long * 0.3, radius * 0.7],
            [0, 0.2, 0.1],
        );
    });
};

/** A pipe cut off short from `from` to `to`, a lip on its end and nothing but dark in it. */
export const drawStub = (mesh: MeshBatcher, metal: MaterialKey, from: Vec3, to: Vec3, radius: number): void => {
    const lip = lerp3(from, to, 0.8);
    mesh.tube(metal, from, lip, radius, 5);
    mesh.tube(metal, lip, to, radius * 1.26, 6, true);
    // The dark in it is a low cone, for the fewest triangles.
    mesh.taperedTube('oilSlick', to, plus(to, times(unit(minus(to, from)), radius * 0.06)), [radius * 0.92, 0], 5);
};

/**
 * A growth of cut pipes of every size out of `at`, crowding outward along `out` as barnacles do. The same `seed` always
 * grows the same one.
 */
export const drawPolyps = (
    mesh: MeshBatcher,
    metals: readonly MaterialKey[],
    at: Vec3,
    out: Vec3,
    { count, girth, spread, seed }: { count: number; girth: number; spread: number; seed: number },
): void =>
    aimed(mesh, at, out, () => {
        for (let polyp = 0; polyp < count; polyp++) {
            const draw = (which: number) => hashUnit(seed, polyp, which);
            const angle = polyp * 2.4 + draw(0);
            const off = spread * Math.sqrt((polyp + 0.3) / count);
            const radius = girth * (0.4 + 0.75 * draw(1) * (1 - 0.4 * (off / spread)));
            const foot: Vec3 = [Math.cos(angle) * off, -radius, Math.sin(angle) * off];
            const tip: Vec3 = [
                foot[0] * (1.25 + 0.5 * draw(2)),
                radius * (1.4 + 3.2 * draw(3)),
                foot[2] * (1.25 + 0.5 * draw(4)),
            ];
            drawStub(mesh, metals[polyp % metals.length], foot, tip, radius);
        }
    });

/** A hand wheel on its stem, standing `long` out of `at` along `out`: nobody is left to turn it. */
export const drawValve = (
    mesh: MeshBatcher,
    metal: MaterialKey,
    at: Vec3,
    out: Vec3,
    long: number,
    radius: number,
): void =>
    aimed(mesh, at, out, () => {
        mesh.tube('wornSteel', [0, 0, 0], [0, long, 0], radius * 0.13, 5);
        mesh.taperedTube(metal, [0, -radius * 0.2, 0], [0, long * 0.45, 0], [radius * 0.5, radius * 0.24], 7);
        const rim = 8;
        const on = (step: number): Vec3 => {
            const angle = (step / rim) * turnRound;
            return [Math.cos(angle) * radius, long, Math.sin(angle) * radius];
        };
        // A piece of its rim is gone.
        for (let step = 0; step < rim - 1; step++) mesh.tube(metal, on(step), on(step + 1), radius * 0.13, 3);
        for (const step of [0, 3, 5]) mesh.tube(metal, [0, long, 0], on(step), radius * 0.09, 3);
    });

/**
 * A main that has burst open along y from the frame's origin, from the inside: `radius` thick, `long` to the tips of the
 * steel peeled back round it, in strips of no two lengths, each to a point. What burns, `lit`, burns far down in it.
 */
export const drawBurst = (
    mesh: MeshBatcher,
    metal: MaterialKey,
    lit: MaterialKey,
    { radius, long, strips, seed }: { radius: number; long: number; strips: number; seed: number },
): void => {
    const whole = long * 0.36;
    mesh.tube(metal, [0, 0, 0], [0, whole, 0], radius, strips);
    mesh.lathe(
        'oilSlick',
        [0, 0, 0],
        [
            [radius * 0.93, whole],
            [radius * 0.86, whole * 0.2],
            [0, whole * 0.15],
        ],
        strips,
    );
    mesh.tube(lit, [0, whole * 0.18, 0], [0, whole * 0.3, 0], radius * 0.5, 6, true);
    let from = 0;
    for (let strip = 0; strip < strips; strip++) {
        const draw = (which: number) => hashUnit(seed, strip, which);
        const to = strip === strips - 1 ? 1 : (strip + 0.65 + 0.7 * draw(0)) / strips;
        const reach = (long - whole) * (0.3 + 0.7 * draw(1));
        const peel = radius * (0.25 + 1.5 * draw(2) ** 1.5);
        const at = (share: number, off: number, up: number): Vec3 => {
            const angle = (from + (to - from) * share) * turnRound;
            return [Math.cos(angle) * off, up, Math.sin(angle) * off];
        };
        const lean = 0.2 + 0.6 * draw(3);
        const rows: Vec3[][] = [
            [at(0, radius, whole * 0.92), at(1, radius, whole * 0.92)],
            [at(0.08, radius + peel * 0.3, whole + reach * 0.45), at(0.9, radius + peel * 0.3, whole + reach * 0.5)],
            [at(lean - 0.05, radius + peel, whole + reach), at(lean + 0.05, radius + peel, whole + reach * 0.97)],
        ];
        // Its two faces: the paint it wore outside, and the soot of what came through it.
        const thick = (point: Vec3): Vec3 => [point[0] * 0.93, point[1], point[2] * 0.93];
        for (let row = 0; row < 2; row++) {
            const [[a, b], [c, d]] = [rows[row], rows[row + 1]];
            const out = at(0.5, 1, peel > radius ? -0.6 : 0.1);
            mesh.quad(metal, [a, b, d, c], out);
            mesh.quad('sootyIron', [thick(a), thick(b), thick(d), thick(c)], times(out, -1));
        }
        from = to;
    }
};

/** How many vessels have ever swollen, each beaten about its own way. */
const vesselKinds = 5;

/** A boiler of radius 1 swollen until its plates gave: stove in here and there as with a hammer, and blown out on one side. */
const beatenVessel = (kind: number, around: number): BufferGeometry => {
    const shape = new SphereGeometry(1, around, Math.round(around * 0.7));
    const blows = Array.from({ length: 8 }, (_, blow) => {
        const [turn, height] = [hashUnit(kind, blow, 1) * turnRound, hashUnit(kind, blow, 2) * 1.8 - 0.9];
        const flat = Math.sqrt(1 - height * height);
        return {
            at: new Vector3(Math.cos(turn) * flat, height, Math.sin(turn) * flat),
            // The first is what burst from inside, and the rest came from outside.
            deep: blow ? -0.16 - 0.2 * hashUnit(kind, blow, 3) : 0.34,
            wide: blow ? 0.8 + 0.12 * hashUnit(kind, blow, 4) : 0.45,
        };
    });
    const points = shape.getAttribute('position');
    const point = new Vector3();
    for (let index = 0; index < points.count; index++) {
        point.fromBufferAttribute(points, index);
        const out = blows.reduce((sum, { at, deep, wide }) => sum + deep * smoothstep(wide, 1, at.dot(point)), 1);
        point.multiplyScalar(out);
        points.setXYZ(index, point.x, point.y, point.z);
    }
    shape.computeVertexNormals();
    return shape;
};

/** A vessel swollen out of shape at `at`, strapped where it has begun to split and patched, `up` the way it is longest. */
export const drawTumour = (
    mesh: MeshBatcher,
    metal: MaterialKey,
    at: Vec3,
    radii: Vec3,
    up: Vec3,
    seam: MaterialKey = 'rustDeep',
): void => {
    const kind = Math.floor(hashUnit(...at) * vesselKinds);
    // One no bigger than a head shows its dents in fewer planes.
    const around = mesh.segments(Math.max(...radii) < 0.45 ? 10 : 15, 8);
    aimed(mesh, at, up, () => {
        mesh.prepared(
            metal,
            `beatenVessel:${kind}:${around}`,
            () => beatenVessel(kind, around),
            new Matrix4().makeScale(...radii),
        );
        const [wide, high, deep] = radii;
        mesh.orientedBox(
            seam,
            [-wide * 0.1, high * 0.36, deep * 0.86],
            [wide * 0.72, high * 0.5, deep * 0.1],
            [-0.4, -0.1, 0.24],
        );
        const pieces = 9;
        const on = (step: number): Vec3 => {
            const angle = (step / pieces) * turnRound;
            return [
                Math.cos(angle) * wide * 1.01,
                high * (0.12 * Math.sin(angle) - 0.1),
                Math.sin(angle) * deep * 1.01,
            ];
        };
        for (let step = 0; step < pieces; step++)
            mesh.tube(seam, on(step), on(step + 1), Math.max(...radii) * 0.035, 3);
    });
};
