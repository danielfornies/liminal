import { lerp } from '../shared/math';
import { swellCreases } from '../shared/swell';
import type { Swell } from '../types/world';
import type { Soup } from './sculpt/propDecay';

/** A corner's place, normal and texture coordinates in one row. */
type Corner = readonly number[];

/**
 * Faces shorter than this bend too little across one crease for it to show, in metres: what lies flat, which may lie a hair over
 * the ground, and what stands.
 */
const leastMeters = { lying: 0.5, standing: 1 } as const;
/** A corner this near a crease lies on it, in squares of the swell. */
const onCrease = 1e-6;

const between = (a: Corner, b: Corner, share: number): Corner => a.map((value, index) => lerp(value, b[index], share));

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

/** Whether a triangle crosses no crease, so that it need not be cut: most of what a room holds is far smaller than a square. */
const liesFlush = (
    { corner: [left, top], cell }: Swell,
    [ax, az, bx, bz, cx, cz]: readonly [number, number, number, number, number, number],
): boolean => {
    const [across, down] = [
        [(ax - left) / cell, (bx - left) / cell, (cx - left) / cell],
        [(az - top) / cell, (bz - top) / cell, (cz - top) / cell],
    ];
    const isWithin = (a: number, b: number, c: number) =>
        Math.max(a, b, c) <= Math.floor(Math.min(a, b, c) + onCrease) + 1 + onCrease;
    return (
        isWithin(across[0], across[1], across[2]) &&
        isWithin(down[0], down[1], down[2]) &&
        isWithin(across[0] + down[0], across[1] + down[1], across[2] + down[2])
    );
};

/** Triangles cut along the creases of a swell, so a long face bends with it where its corners alone would cut straight across. */
export const cutAlongCreases = ({ positions, normals, uvs }: Soup, swell: Swell): Soup => {
    const cut: Soup = { positions: [], normals: [], uvs: [] };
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
        const at = first * 3;
        const [ax, az, bx, bz] = [positions[at], positions[at + 2], positions[at + 3], positions[at + 5]];
        const [cx, cz] = [positions[at + 6], positions[at + 8]];
        const spanX = Math.max(ax, bx, cx) - Math.min(ax, bx, cx);
        const spanZ = Math.max(az, bz, cz) - Math.min(az, bz, cz);
        const least = Math.abs(normals[at + 1]) < 0.5 ? leastMeters.standing : leastMeters.lying;
        if (Math.hypot(spanX, spanZ) < least || liesFlush(swell, [ax, az, bx, bz, cx, cz])) {
            for (let value = 0; value < 9; value++) {
                cut.positions.push(positions[at + value]);
                cut.normals.push(normals[at + value]);
            }
            for (let value = 0; value < 6; value++) cut.uvs.push(uvs[first * 2 + value]);
            continue;
        }
        const face = [cornerAt(first), cornerAt(first + 1), cornerAt(first + 2)];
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
