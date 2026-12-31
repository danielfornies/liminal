import type { MaterialKey } from '../../materials/materialCatalog';
import type { SeededRandom } from '../../shared/random';
import { cross, distance3, dot, lerp3, minus, plus, unit } from '../../shared/vectors';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { MeshBatcher, SlotInput } from '../MeshBatcher';
import type { Soup } from '../sculpt/propDecay';

/** Patterns that take no notice of what they are on: thrown over everything by a projector, or come out on it as spots. */

/** A projector: where its lens is, the level way it points, and how wide one repeat of its slide is a metre from the lens. */
export type Projector = { lens: Vec3; along: Vec3; repeat: number };

/** The nearest anything can be to the lens and still catch the picture, in metres ahead of it. */
const nearest = 0.55;

const triangleAt = (values: readonly number[], corner: number): [Vec3, Vec3, Vec3] =>
    [0, 1, 2].map((offset): Vec3 => {
        const at = (corner + offset) * 3;
        return [values[at], values[at + 1], values[at + 2]];
    }) as [Vec3, Vec3, Vec3];

/** `triangle` cut across its longest side until none is longer than a share of its distance from the lens. */
const cutFine = (triangle: [Vec3, Vec3, Vec3], lens: Vec3, left = 9): [Vec3, Vec3, Vec3][] => {
    const [a, b, c] = triangle;
    const sides = [distance3(a, b), distance3(b, c), distance3(c, a)];
    const longest = Math.max(...sides);
    const away = Math.min(...triangle.map((corner) => distance3(corner, lens)));
    if (!left || longest < Math.max(0.25, away * 0.16)) return [triangle];

    const index = sides.indexOf(longest);
    const [from, to, other] = [triangle[index], triangle[(index + 1) % 3], triangle[(index + 2) % 3]];
    const middle = lerp3(from, to, 0.5);
    return [...cutFine([from, middle, other], lens, left - 1), ...cutFine([middle, to, other], lens, left - 1)];
};

/** What of `triangle` lies past the plane where `ahead` is {@link nearest}, cut clean along it. */
const cutAhead = (triangle: readonly Vec3[], ahead: (point: Vec3) => number): [Vec3, Vec3, Vec3][] => {
    const kept = triangle.flatMap((corner, index) => {
        const next = triangle[(index + 1) % 3];
        const [here, there] = [ahead(corner) - nearest, ahead(next) - nearest];
        const crossing = here * there < 0 ? [lerp3(corner, next, here / (here - there))] : [];
        return here >= 0 ? [corner, ...crossing] : crossing;
    });
    return kept.slice(2).map((corner, index) => [kept[0], kept[index + 1], corner]);
};

/**
 * Draws `draw` with nothing of its own left on it but the picture `slide` that `projector` throws, bent over every fold as
 * thrown light is. Seen from the lens the picture lies flat, and whatever it falls on cannot be told from the wall behind. The
 * sides turned away from the lens are `unlit`. All in the current frame.
 */
export const drawProjected = (
    mesh: MeshBatcher,
    slide: MaterialKey,
    unlit: MaterialKey,
    { lens, along, repeat }: Projector,
    draw: () => void,
): void =>
    mesh.rework(draw, (drawn) => {
        const lit: Soup = { positions: [], normals: [], uvs: [] };
        const dark: Soup = { positions: [], normals: [], uvs: [] };
        const across = unit(cross(along, [0, 1, 0]));
        const place = (soup: Soup, corners: readonly Vec3[], normal: Vec3, uvs: readonly Vec2[]) => {
            for (const corner of corners) {
                soup.positions.push(...corner);
                soup.normals.push(...normal);
            }
            for (const at of uvs) soup.uvs.push(...at);
        };
        const onSlide = (point: Vec3): Vec2 => {
            const offset = minus(point, lens);
            const ahead = dot(offset, along) * repeat;
            return [dot(offset, across) / ahead, offset[1] / ahead];
        };
        for (const { soup } of drawn)
            for (let corner = 0; corner < soup.positions.length / 3; corner += 3) {
                const triangle = triangleAt(soup.positions, corner);
                const normal = unit(cross(minus(triangle[1], triangle[0]), minus(triangle[2], triangle[0])));
                if (dot(normal, minus(lens, triangle[0])) <= 0) {
                    place(dark, triangle, normal, [
                        [0, 0],
                        [0, 0],
                        [0, 0],
                    ]);
                    continue;
                }
                const ahead = (point: Vec3) => dot(minus(point, lens), along);
                for (const part of cutAhead(triangle, ahead))
                    for (const piece of cutFine(part, lens)) place(lit, piece, normal, piece.map(onSlide));
            }
        return [
            { slot: { material: slide }, soup: lit },
            { slot: { material: unlit }, soup: dark },
        ].filter(({ soup }) => soup.positions.length);
    });

/** Spots of light on a thing: how many to a square metre at the most, the least and most they measure, and what they glow in. */
export type Spotting = { slots: readonly SlotInput[]; radii: Vec2; perSquareMetre: number };

/** A spot of `radius` lying at `at` on a surface that faces `normal`, a hair proud of it. */
const drawSpot = (mesh: MeshBatcher, slot: SlotInput, at: Vec3, normal: Vec3, radius: number): void => {
    const side = unit(cross(normal, Math.abs(normal[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const up = cross(normal, side);
    const sides = 8;
    const rim = Array.from({ length: sides }, (_, step): Vec3 => {
        const angle = (step / sides) * Math.PI * 2;
        // Its rim is laid back a little, as the skin under it curves away.
        const out = plus(plus(at, side, Math.cos(angle) * radius), up, Math.sin(angle) * radius);
        return plus(out, normal, 0.006 - radius * 0.05);
    });
    const crown = plus(at, normal, 0.008 + radius * 0.06);
    rim.forEach((corner, step) => mesh.triangle(slot, [crown, corner, rim[(step + 1) % sides]], normal));
};

/**
 * Draws `draw` and has it come out in spots of light all over, wherever its skin shows over the floor and big and small ones
 * fit side by side without touching.
 */
export const drawSpotted = (
    mesh: MeshBatcher,
    random: SeededRandom,
    { slots, radii, perSquareMetre }: Spotting,
    draw: () => void,
): void => {
    const spots: { at: Vec3; normal: Vec3; radius: number }[] = [];
    mesh.rework(draw, (drawn) => {
        for (const { soup } of drawn)
            for (let corner = 0; corner < soup.positions.length / 3; corner += 3) {
                const [a, b, c] = triangleAt(soup.positions, corner);
                const area = Math.hypot(...cross(minus(b, a), minus(c, a))) / 2;
                if (!random.chance(area * perSquareMetre)) continue;

                const at = lerp3(lerp3(a, b, random.next()), c, random.next() * 0.6);
                const radius = radii[0] + (radii[1] - radii[0]) * random.next() ** 2;
                if (at[1] < radius || spots.some((other) => distance3(other.at, at) < (other.radius + radius) * 1.25))
                    continue;

                spots.push({ at, normal: unit(triangleAt(soup.normals, corner)[0]), radius });
            }
        return undefined;
    });
    for (const { at, normal, radius } of spots) drawSpot(mesh, random.pick(slots), at, normal, radius);
};
