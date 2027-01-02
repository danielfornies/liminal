import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { lerp, smoothFraction } from '../../shared/math';
import { length3, minus } from '../../shared/vectors';
import type { Vec3 } from '../../types/geometry';

/**
 * Solids as signed distance fields: a function that says how far a point lies outside the surface (negative
 * inside), and a box it fits in. Parts blend into one another like clay with {@link smoothUnion}, so a body
 * modelled from limbs and a torso comes out as one carved surface with no seams at its joints.
 */

/** Distance to the surface from a point, negative inside. A bound rather than the exact distance is enough. */
export type Field = (x: number, y: number, z: number) => number;

/** The smallest and largest corner of an axis-aligned box. */
export type Bounds = [Vec3, Vec3];

export type Solid = {
    field: Field;
    bounds: Bounds;
    /** For a solid made of others, how to have its field faster for a while, near one point alone. */
    focus?: Focus;
};

/**
 * A crowd run together is a hundred shapes, and only a few of them lie near any one hand. Before the mesher asks for a great
 * many points close together it narrows the solid to what can be met there, and it widens it again once it is done.
 */
export type Focus = {
    /**
     * Until the next, `field` is only good `within` metres of a point, and there what it always was. Returns the field at the
     * point. `turn` is a number of its own for each narrowing.
     */
    narrow: (x: number, y: number, z: number, within: number, turn: number) => number;
    /** The field is good everywhere again. */
    widen: () => void;
};

const length2 = (x: number, y: number): number => Math.sqrt(x * x + y * y);

const around = ([x, y, z]: Vec3, r: number): Bounds => [
    [x - r, y - r, z - r],
    [x + r, y + r, z + r],
];

const merge = (boxes: readonly Bounds[]): Bounds => [
    [0, 1, 2].map((axis) => Math.min(...boxes.map(([min]) => min[axis]))) as Vec3,
    [0, 1, 2].map((axis) => Math.max(...boxes.map(([, max]) => max[axis]))) as Vec3,
];

const grow = ([min, max]: Bounds, by: number): Bounds => [
    [min[0] - by, min[1] - by, min[2] - by],
    [max[0] + by, max[1] + by, max[2] + by],
];

/** The inverse of a rotation, as the nine numbers that take a world offset into the solid's own axes. */
type Basis = [number, number, number, number, number, number, number, number, number];

/** The rotation that turns local +y to point along `up`, then spins `spin` radians about it. */
const basisOf = (up: Vec3, spin = 0): Basis => {
    const rotation = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(...up).normalize());
    if (spin) rotation.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), spin));
    return inverseBasis(new Matrix4().makeRotationFromQuaternion(rotation));
};

const inverseBasis = (rotation: Matrix4): Basis => {
    const e = rotation.elements;
    // A rotation's inverse is its transpose: rows of the inverse are the columns of the rotation.
    return [e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10]];
};

export const sphere = (center: Vec3, radius: number): Solid => {
    const [cx, cy, cz] = center;
    return {
        field: (x, y, z) => length3(x - cx, y - cy, z - cz) - radius,
        bounds: around(center, radius),
    };
};

/**
 * An ellipsoid with `radii` along its own axes, its y axis turned to `up` and spun `spin` about it. Its
 * field is a close bound, not exact, which is all meshing needs.
 */
export const ellipsoid = (center: Vec3, radii: Vec3, up: Vec3 = [0, 1, 0], spin = 0): Solid => {
    const [cx, cy, cz] = center;
    const [rx, ry, rz] = radii;
    const b = basisOf(up, spin);
    return {
        field: (x, y, z) => {
            const [dx, dy, dz] = [x - cx, y - cy, z - cz];
            const lx = b[0] * dx + b[1] * dy + b[2] * dz;
            const ly = b[3] * dx + b[4] * dy + b[5] * dz;
            const lz = b[6] * dx + b[7] * dy + b[8] * dz;
            const k0 = length3(lx / rx, ly / ry, lz / rz);
            const k1 = length3(lx / (rx * rx), ly / (ry * ry), lz / (rz * rz));
            return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
        },
        bounds: around(center, Math.max(...radii)),
    };
};

/**
 * A rod from `a` to `b` whose round ends have radii `ra` and `rb`, the cone between them tangent to both:
 * limbs, fingers, horns. Exact, after Inigo Quilez.
 */
export const roundCone = (a: Vec3, b: Vec3, ra: number, rb: number): Solid => {
    const [ax, ay, az] = a;
    const [bax, bay, baz] = minus(b, a);
    const l2 = bax * bax + bay * bay + baz * baz;
    const rr = ra - rb;
    const a2 = l2 - rr * rr;
    const bounds = merge([around(a, ra), around(b, rb)]);
    if (a2 <= 1e-9) {
        // One end swallows the other: the larger ball is the whole shape.
        return ra >= rb ? sphere(a, ra) : sphere(b, rb);
    }
    const il2 = 1 / l2;
    const k0 = Math.sign(rr) * rr * rr;
    return {
        field: (x, y, z) => {
            const [pax, pay, paz] = [x - ax, y - ay, z - az];
            const t = pax * bax + pay * bay + paz * baz;
            const u = t - l2;
            const qx = pax * l2 - bax * t;
            const qy = pay * l2 - bay * t;
            const qz = paz * l2 - baz * t;
            const x2 = qx * qx + qy * qy + qz * qz;
            const y2 = t * t * l2;
            const z2 = u * u * l2;
            const k = k0 * x2;
            if (Math.sign(u) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - rb;
            if (Math.sign(t) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - ra;
            return (Math.sqrt(x2 * a2 * il2) + t * rr) * il2 - ra;
        },
        bounds,
    };
};

/** A rod of one radius from `a` to `b`, with round ends. */
export const capsule = (a: Vec3, b: Vec3, radius: number): Solid => roundCone(a, b, radius, radius);

/** A box `half` its size each way around `center`, its edges rounded by `radius`, turned by `rotation` (XYZ). */
export const roundBox = (center: Vec3, half: Vec3, radius = 0, rotation: Vec3 = [0, 0, 0]): Solid => {
    const [cx, cy, cz] = center;
    const [hx, hy, hz] = half.map((value) => value - radius);
    const b = inverseBasis(new Matrix4().makeRotationFromEuler(new Euler(...rotation)));
    return {
        field: (x, y, z) => {
            const [dx, dy, dz] = [x - cx, y - cy, z - cz];
            const qx = Math.abs(b[0] * dx + b[1] * dy + b[2] * dz) - hx;
            const qy = Math.abs(b[3] * dx + b[4] * dy + b[5] * dz) - hy;
            const qz = Math.abs(b[6] * dx + b[7] * dy + b[8] * dz) - hz;
            const outside = length3(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0));
            return outside + Math.min(Math.max(qx, qy, qz), 0) - radius;
        },
        bounds: around(center, Math.hypot(...half)),
    };
};

/** A ring of tube `tube` thick, `radius` from `center`, lying in the plane square to `up`. */
export const torus = (center: Vec3, radius: number, tube: number, up: Vec3 = [0, 1, 0]): Solid => {
    const [cx, cy, cz] = center;
    const b = basisOf(up);
    return {
        field: (x, y, z) => {
            const [dx, dy, dz] = [x - cx, y - cy, z - cz];
            const lx = b[0] * dx + b[1] * dy + b[2] * dz;
            const ly = b[3] * dx + b[4] * dy + b[5] * dz;
            const lz = b[6] * dx + b[7] * dy + b[8] * dz;
            return length2(length2(lx, lz) - radius, ly) - tube;
        },
        bounds: around(center, radius + tube),
    };
};

/** A cylinder of `radius` around the axis from `a` to `b`, cut flat at both ends: bores and drill holes. */
export const cylinder = (a: Vec3, b: Vec3, radius: number): Solid => {
    const [ax, ay, az] = a;
    const [bax, bay, baz] = minus(b, a);
    const length = length3(bax, bay, baz);
    const [ux, uy, uz] = [bax / length, bay / length, baz / length];
    return {
        field: (x, y, z) => {
            const [px, py, pz] = [x - ax, y - ay, z - az];
            const along = px * ux + py * uy + pz * uz;
            const radial = length3(px - ux * along, py - uy * along, pz - uz * along) - radius;
            const axial = Math.abs(along - length / 2) - length / 2;
            return Math.min(Math.max(radial, axial), 0) + length2(Math.max(radial, 0), Math.max(axial, 0));
        },
        bounds: merge([around(a, radius), around(b, radius)]),
    };
};

/** Polynomial smooth minimum: the two surfaces meet in a fillet about `k` wide. */
export const smoothMin = (a: number, b: number, k: number): number => {
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.min(a, b) - h * h * k * 0.25;
};

/** The most a field changes over a metre: one, for a true distance, and a little more, since blended and squashed ones are only bounds. */
const steepest = 1.2;

/** How much further off than another thing may be, at a point, and still be met `within` metres of it. */
const slackOf = (within: number, blend: number): number => 2 * steepest * within + 1.25 * blend;

const narrowed = ({ field, focus }: Solid, x: number, y: number, z: number, within: number, turn: number): number =>
    focus ? focus.narrow(x, y, z, within, turn) : field(x, y, z);

/** Solids melted into one, their joins filleted about `k` wide; `k` 0 for a plain union. */
export const smoothUnion = (k: number, ...solids: readonly Solid[]): Solid => {
    const parts = solids.map(({ field }) => field);
    const boxes = solids.map(({ bounds }) => bounds);
    const count = parts.length;
    const flat = Float64Array.from(boxes.flatMap(([min, max]) => [...min, ...max]));
    /** The parts that are met, the first `met` of these, in the order they are melted together. */
    const inPlay = Int32Array.from(parts, (_, i) => i);
    let met = count;
    const field: Field =
        k > 0
            ? (x, y, z) => {
                  let distance = parts[inPlay[0]](x, y, z);
                  for (let n = 1; n < met; n++) {
                      const i = inPlay[n];
                      // A part whose box lies further off than the blend reaches cannot change the result.
                      const reach = distance + k;
                      if (reach > 0) {
                          const b = i * 6;
                          const dx = Math.max(flat[b] - x, 0, x - flat[b + 3]);
                          const dy = Math.max(flat[b + 1] - y, 0, y - flat[b + 4]);
                          const dz = Math.max(flat[b + 2] - z, 0, z - flat[b + 5]);
                          if (dx * dx + dy * dy + dz * dz > reach * reach) continue;
                      }
                      distance = smoothMin(distance, parts[i](x, y, z), k);
                  }
                  return distance;
              }
            : (x, y, z) => {
                  let distance = parts[inPlay[0]](x, y, z);
                  for (let n = 1; n < met; n++) distance = Math.min(distance, parts[inPlay[n]](x, y, z));
                  return distance;
              };
    return {
        field,
        bounds: merge(boxes),
        focus: unionFocus(k, solids, flat, inPlay, (parts) => {
            met = parts;
        }),
    };
};

/** Keeps in play only the parts of a union that can be met. `meets` hears how many that leaves. */
const unionFocus = (
    k: number,
    solids: readonly Solid[],
    flat: Float64Array,
    inPlay: Int32Array,
    meets: (count: number) => void,
): Focus => {
    const count = solids.length;
    const away = new Float64Array(count);
    let lastTurn = 0;
    const widen = () => {
        for (let i = 0; i < count; i++) inPlay[i] = i;
        meets(count);
    };
    return {
        narrow: (x, y, z, within, turn) => {
            const slack = slackOf(within, k);
            let distance = Number.POSITIVE_INFINITY;
            for (let i = 0; i < count; i++) {
                const b = i * 6;
                const outside = length3(
                    Math.max(flat[b] - x, 0, x - flat[b + 3]),
                    Math.max(flat[b + 1] - y, 0, y - flat[b + 4]),
                    Math.max(flat[b + 2] - z, 0, z - flat[b + 5]),
                );
                if (outside > distance + slack) {
                    away[i] = outside;
                    continue;
                }
                away[i] = narrowed(solids[i], x, y, z, within, turn);
                distance = k > 0 && i ? smoothMin(distance, away[i], k) : Math.min(distance, away[i]);
            }
            let met = 0;
            for (let i = 0; i < count; i++) if (away[i] <= distance + slack) inPlay[met++] = i;
            meets(met);
            // One solid standing in two places is narrowed to neither.
            if (turn === lastTurn) widen();
            lastTurn = turn;
            return distance;
        },
        widen: () => {
            widen();
            for (const { focus } of solids) focus?.widen();
        },
    };
};

/** Two solids as one that `meet` puts together, the second left out near where it is not met by `slack`. */
const pairFocus = (
    first: Solid,
    second: Solid,
    join: (a: number, b: number) => number,
    isMet: (a: number, b: number, within: number) => boolean,
    meets: (isMet: boolean) => void,
): Focus => {
    let lastTurn = 0;
    return {
        narrow: (x, y, z, within, turn) => {
            const a = narrowed(first, x, y, z, within, turn);
            const b = narrowed(second, x, y, z, within, turn);
            meets(turn === lastTurn || isMet(a, b, within));
            lastTurn = turn;
            return join(a, b);
        },
        widen: () => {
            meets(true);
            first.focus?.widen();
            second.focus?.widen();
        },
    };
};

/** `base` with `cut` carved out of it, the edge of the cut rounded about `k` wide. */
export const subtract = (base: Solid, cut: Solid, k = 0): Solid => {
    let isMet = true;
    const join = (a: number, c: number): number => (k > 0 ? -smoothMin(-a, c, k) : Math.max(a, -c));
    return {
        field: (x, y, z) => {
            const a = base.field(x, y, z);
            return isMet ? join(a, cut.field(x, y, z)) : a;
        },
        bounds: base.bounds,
        focus: pairFocus(
            base,
            cut,
            join,
            (a, c, within) => a + c <= slackOf(within, k),
            (met) => {
                isMet = met;
            },
        ),
    };
};

/** What two solids share. */
export const intersect = (a: Solid, b: Solid): Solid => {
    let isMet = true;
    return {
        field: (x, y, z) => (isMet ? Math.max(a.field(x, y, z), b.field(x, y, z)) : a.field(x, y, z)),
        bounds: a.bounds,
        focus: pairFocus(
            a,
            b,
            Math.max,
            (first, second, within) => first - second <= slackOf(within, 0),
            (met) => {
                isMet = met;
            },
        ),
    };
};

/** The part of a solid in front of the plane z = `front`, cut off flat behind it: as much of a thing as stands out of a wall. */
export const clipped = (solid: Solid, front: number): Solid => ({
    field: (x, y, z) => Math.max(solid.field(x, y, z), front - z),
    bounds: [[solid.bounds[0][0], solid.bounds[0][1], Math.max(solid.bounds[0][2], front)], solid.bounds[1]],
});

/** A solid's skin `thickness` thick, hollow inside: a mask, a shell. */
export const shell = (solid: Solid, thickness: number): Solid => ({
    field: (x, y, z) => Math.abs(solid.field(x, y, z)) - thickness / 2,
    bounds: grow(solid.bounds, thickness),
});

/**
 * A solid whose surface is pushed out by `offset(x, y, z)` (in by a negative one), up to `reach` either way:
 * lumps, drips, the sag of cloth. Keep the offset gentle, so the field stays a fair bound.
 */
export const displace = (solid: Solid, offset: Field, reach: number): Solid => ({
    field: (x, y, z) => solid.field(x, y, z) - offset(x, y, z),
    bounds: grow(solid.bounds, reach),
    focus: solid.focus && {
        narrow: (x, y, z, within, turn) => narrowed(solid, x, y, z, within, turn) - offset(x, y, z),
        widen: solid.focus.widen,
    },
});

/**
 * A solid seen through a change of space: `warp` takes each sample point to where it is read from the
 * original, and `stretch` is the most it stretches lengths, so distances stay a bound. Twists and bends.
 */
export const warp = (solid: Solid, map: (point: Vec3) => Vec3, bounds: Bounds, stretch = 1): Solid => ({
    field: (x, y, z) => {
        const [u, v, w] = map([x, y, z]);
        return solid.field(u, v, w) / stretch;
    },
    bounds,
});

/** Where a solid is set down: moved to `at`, turned by `turn` (radians about x, y, z, in that order) and scaled. */
export type SolidPlacement = { at: Vec3; turn?: Vec3; scale?: number };

/** A solid set down elsewhere, turned and scaled as `placement` says, its box turned with it. */
export const placed = (solid: Solid, { at, turn = [0, 0, 0], scale = 1 }: SolidPlacement): Solid => {
    const matrix = new Matrix4().compose(
        new Vector3(...at),
        new Quaternion().setFromEuler(new Euler(...turn, 'YXZ')),
        new Vector3(scale, scale, scale),
    );
    const inverse = matrix.clone().invert();
    const e = inverse.elements;
    const [min, max] = solid.bounds;
    const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((corner) => {
        const point = new Vector3(
            corner & 1 ? max[0] : min[0],
            corner & 2 ? max[1] : min[1],
            corner & 4 ? max[2] : min[2],
        ).applyMatrix4(matrix);
        return [point.x, point.y, point.z] as Vec3;
    });
    const stretch = 1 / scale;
    // As `warp` reads it, without a point to hand over: bodies are made of placed bodies, each asked for every sample.
    return {
        field: (x, y, z) =>
            solid.field(
                e[0] * x + e[4] * y + e[8] * z + e[12],
                e[1] * x + e[5] * y + e[9] * z + e[13],
                e[2] * x + e[6] * y + e[10] * z + e[14],
            ) / stretch,
        bounds: merge(corners.map((corner): Bounds => [corner, corner])),
        focus: solid.focus && {
            narrow: (x, y, z, within, turn) =>
                narrowed(
                    solid,
                    e[0] * x + e[4] * y + e[8] * z + e[12],
                    e[1] * x + e[5] * y + e[9] * z + e[13],
                    e[2] * x + e[6] * y + e[10] * z + e[14],
                    within * stretch,
                    turn,
                ) / stretch,
            widen: solid.focus.widen,
        },
    };
};

/** One solid `amount` of the way into another, from 0 (all `from`) to 1 (all `into`): a shape between both. */
export const morph = (from: Solid, into: Solid, amount: number): Solid => ({
    field: (x, y, z) => from.field(x, y, z) * (1 - amount) + into.field(x, y, z) * amount,
    bounds: merge([from.bounds, into.bounds]),
});

/** What of a solid lies below the level `y`, cut off flat there. */
export const below = (solid: Solid, y: number): Solid => ({
    field: (px, py, pz) => Math.max(solid.field(px, py, pz), py - y),
    bounds: [solid.bounds[0], [solid.bounds[1][0], Math.min(solid.bounds[1][1], y), solid.bounds[1][2]]],
});

/** What of a solid lies above the level `y`, cut off flat there. */
export const above = (solid: Solid, y: number): Solid => ({
    field: (px, py, pz) => Math.max(solid.field(px, py, pz), y - py),
    bounds: [[solid.bounds[0][0], Math.max(solid.bounds[0][1], y), solid.bounds[0][2]], solid.bounds[1]],
});

/** A box that contains a solid with `margin` to spare. */
export const padded = (solid: Solid, margin: number): Bounds => grow(solid.bounds, margin);

const latticeMultiplier = 1274126177;

/** A value from -1 to 1 for a corner of the noise's lattice, from its three whole numbers already folded into one. */
const latticeValue = (folded: number): number => {
    const mixed = Math.imul(folded ^ (folded >>> 13), latticeMultiplier);
    return ((mixed ^ (mixed >>> 16)) & 0xffff) / 0x8000 - 1;
};

/** Cheap smooth 3D value noise in about [-1, 1], for lumps and wobble in a surface. Rock asks for it millions of times a room. */
export const valueNoise = (x: number, y: number, z: number): number => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    const sx = smoothFraction(x - ix);
    const sy = smoothFraction(y - iy);
    const sz = smoothFraction(z - iz);
    // Each corner is added up in this order, unrounded, since some ask for noise so far out that the order tells.
    const i0 = ix * 374761393;
    const i1 = (ix + 1) * 374761393;
    const j0 = iy * 668265263;
    const j1 = (iy + 1) * 668265263;
    const k0 = iz * latticeMultiplier;
    const k1 = (iz + 1) * latticeMultiplier;
    const x00 = lerp(latticeValue((i0 + j0 + k0) | 0), latticeValue((i1 + j0 + k0) | 0), sx);
    const x10 = lerp(latticeValue((i0 + j1 + k0) | 0), latticeValue((i1 + j1 + k0) | 0), sx);
    const x01 = lerp(latticeValue((i0 + j0 + k1) | 0), latticeValue((i1 + j0 + k1) | 0), sx);
    const x11 = lerp(latticeValue((i0 + j1 + k1) | 0), latticeValue((i1 + j1 + k1) | 0), sx);
    return lerp(lerp(x00, x10, sy), lerp(x01, x11, sy), sz);
};
