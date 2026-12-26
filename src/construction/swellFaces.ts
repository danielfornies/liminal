import { swellCreases } from '../shared/swell';
import type { Swell } from '../types/world';

/** The corners of loose triangles, one after another. */
type Corners = { positions: number[]; normals: number[]; uvs: number[] };

/** A corner's place, normal and texture coordinates in one row. */
type Corner = readonly number[];

/** Faces shorter than this bend too little across one crease for it to show, in metres. */
const leastMeters = 0.5;
/** A corner this near a crease lies on it, in squares of the swell. */
const onCrease = 1e-6;

const between = (a: Corner, b: Corner, share: number): Corner =>
    a.map((value, index) => value + (b[index] - value) * share);

/** A flat convex face cut along the lines where `along` is a whole number. */
const cutAlong = (face: readonly Corner[], along: (corner: Corner) => number): Corner[][] => {
    const measured = face.map(along);
    const [least, most] = [Math.min(...measured), Math.max(...measured)];
    const parts: Corner[][] = [];
    let left = [...face];
    for (let line = Math.floor(least + onCrease) + 1; line < most - onCrease; line++) {
        const before: Corner[] = [];
        const after: Corner[] = [];
        left.forEach((corner, index) => {
            const next = left[(index + 1) % left.length];
            const [here, there] = [along(corner) - line, along(next) - line];
            if (here <= onCrease) before.push(corner);
            if (here >= -onCrease) after.push(corner);
            if ((here < -onCrease && there > onCrease) || (here > onCrease && there < -onCrease)) {
                const crossing = between(corner, next, here / (here - there));
                before.push(crossing);
                after.push(crossing);
            }
        });
        if (before.length > 2) parts.push(before);
        left = after;
    }
    if (left.length > 2) parts.push(left);
    return parts;
};

/** Triangles cut along the creases of a swell, so a long face bends with it where its corners alone would cut straight across. */
export const cutAlongCreases = ({ positions, normals, uvs }: Corners, swell: Swell): Corners => {
    const cut: Corners = { positions: [], normals: [], uvs: [] };
    const put = ([x, y, z, nx, ny, nz, u, v]: Corner) => {
        cut.positions.push(x, y, z);
        cut.normals.push(nx, ny, nz);
        cut.uvs.push(u, v);
    };
    const cornerAt = (index: number): Corner => [
        ...positions.slice(index * 3, index * 3 + 3),
        ...normals.slice(index * 3, index * 3 + 3),
        ...uvs.slice(index * 2, index * 2 + 2),
    ];
    for (let first = 0; first < positions.length / 3; first += 3) {
        const face = [cornerAt(first), cornerAt(first + 1), cornerAt(first + 2)];
        const span = (axis: 0 | 2) => {
            const values = face.map((corner) => corner[axis]);
            return Math.max(...values) - Math.min(...values);
        };
        if (Math.hypot(span(0), span(2)) < leastMeters) {
            face.forEach(put);
            continue;
        }
        const parts = ([0, 1, 2] as const).reduce<Corner[][]>(
            (faces, crease) =>
                faces.flatMap((each) => cutAlong(each, ([x, , z]) => swellCreases(swell, [x, z])[crease])),
            [face],
        );
        for (const part of parts)
            for (let index = 1; index + 1 < part.length; index++) [part[0], part[index], part[index + 1]].forEach(put);
    }
    return cut;
};
