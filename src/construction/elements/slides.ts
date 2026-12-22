import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { polar } from './organic';

export type SlideOptions = {
    /** The middle of the slide's top edge, where it is stepped onto. */
    top: Vec2;
    /** The way it runs down, in radians on the floor plane (0 along +x, π/2 along +z). */
    heading: number;
    length: number;
    /** Its bed's height at the top and at the foot. */
    from: number;
    to: number;
    /** How wide its bed is between its walls. */
    width: number;
    material: MaterialKey;
    /** Its walls and underside, where they differ from its bed. */
    sideMaterial?: MaterialKey;
};

/** How thick a slide's bed is, how thick its walls, and how high they stand over the bed. */
const slideBuild = { bed: 0.14, wall: 0.08, rim: 0.42 } as const;

const subtract = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

const normalOf = (a: Vec3, b: Vec3, c: Vec3): Vec3 => {
    const [u, v] = [subtract(b, a), subtract(c, a)];
    const n: Vec3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const length = Math.hypot(...n) || 1;
    return [n[0] / length, n[1] / length, n[2] / length];
};

/**
 * A straight slide running down from `top`: a smooth bed between low walls, open at both ends, on nothing.
 * Whoever steps onto its bed slides down it and off its foot, and cannot walk back up it
 * (`ChunkContext.addSlideFloor`). Its walls keep anyone on it from going over the side, and anyone beside it
 * from walking through.
 */
export const addSlide = (context: ChunkContext, options: SlideOptions): void => {
    const { top, heading, length, from, to, width, material } = options;
    const sides = options.sideMaterial ?? material;
    const { bed, wall, rim } = slideBuild;
    const across = heading + Math.PI / 2;
    /** A point `along` the slide from its top and `side` across from its middle, `lift` over its bed. */
    const at = (along: number, side: number, lift: number): Vec3 => {
        const [x, z] = polar(polar(top, heading, along), across, side);
        return [x, from + ((to - from) * along) / length + lift, z];
    };
    const sideways: Vec3 = [Math.cos(across), 0, Math.sin(across)];
    const ahead: Vec3 = [Math.cos(heading), 0, Math.sin(heading)];
    const scaled = ([x, y, z]: Vec3, by: number): Vec3 => [x * by, y * by, z * by];
    /** A face through `corners`, turned to look the way `outward` roughly does. */
    const face = (key: MaterialKey, corners: [Vec3, Vec3, Vec3, Vec3], outward: Vec3) => {
        const normal = normalOf(corners[0], corners[1], corners[2]);
        const agrees = normal[0] * outward[0] + normal[1] * outward[1] + normal[2] * outward[2] >= 0;
        context.mesh.quad(key, corners, agrees ? normal : scaled(normal, -1));
    };
    const half = width / 2;
    const outer = half + wall;
    face(material, [at(0, half, 0), at(length, half, 0), at(length, -half, 0), at(0, -half, 0)], [0, 1, 0]);
    face(
        sides,
        [at(0, -outer, -bed), at(length, -outer, -bed), at(length, outer, -bed), at(0, outer, -bed)],
        [0, -1, 0],
    );
    for (const sign of [1, -1]) {
        const [inner, out] = [sign * half, sign * outer];
        face(
            sides,
            [at(0, inner, rim), at(length, inner, rim), at(length, inner, 0), at(0, inner, 0)],
            scaled(sideways, -sign),
        );
        face(
            sides,
            [at(0, out, -bed), at(length, out, -bed), at(length, out, rim), at(0, out, rim)],
            scaled(sideways, sign),
        );
        face(sides, [at(0, inner, rim), at(0, out, rim), at(length, out, rim), at(length, inner, rim)], [0, 1, 0]);
        for (const [along, facing] of [
            [0, -1],
            [length, 1],
        ] as const)
            face(
                sides,
                [at(along, inner, -bed), at(along, out, -bed), at(along, out, rim), at(along, inner, rim)],
                scaled(ahead, facing),
            );
        const line = (along: number) => polar(polar(top, heading, along), across, sign * (half + wall / 2));
        context.addSegmentCollider(line(0), line(length), wall / 2, {
            bottom: Math.min(from, to) - 1,
            top: Math.max(from, to) + rim,
        });
    }
    context.addSlideFloor([at(0, half, 0), at(length, half, 0), at(length, -half, 0), at(0, -half, 0)]);
};

export type CorkscrewOptions = Omit<SlideOptions, 'top' | 'heading' | 'length' | 'from' | 'to'> & {
    /** The middle the slide winds round, and how far out its bed's middle runs. */
    center: Vec2;
    radius: number;
    /** Where round the middle its top lies, as an angle on the floor plane, and how far round it winds to its foot. */
    start: number;
    sweep: number;
    /** Its bed's height `around` radians round from its top, falling all the way. */
    heightAt: (around: number) => number;
};

/** The angle a corkscrew slide turns through from one straight length of its bed to the next. */
const corkscrewStep = Math.PI / 12;

/**
 * A slide winding down round `center`, as far round as `sweep`, made of short straight slides end to end
 * (see {@link addSlide}), so whoever steps on at its top is carried round and round and down to its foot.
 * A positive `sweep` winds the way the angle grows. Returns where its foot is, and the way it runs off there.
 */
export const addCorkscrewSlide = (
    context: ChunkContext,
    options: CorkscrewOptions,
): { foot: Vec2; heading: number } => {
    const { center, radius, start, sweep, heightAt, ...slide } = options;
    const pieces = Math.max(1, Math.ceil(Math.abs(sweep) / corkscrewStep));
    const pointAt = (index: number): Vec2 => polar(center, start + (sweep * index) / pieces, radius);
    let heading = 0;
    for (let index = 0; index < pieces; index++) {
        const [from, to] = [pointAt(index), pointAt(index + 1)];
        heading = Math.atan2(to[1] - from[1], to[0] - from[0]);
        addSlide(context, {
            ...slide,
            top: from,
            heading,
            length: Math.hypot(to[0] - from[0], to[1] - from[1]),
            from: heightAt((sweep * index) / pieces),
            to: heightAt((sweep * (index + 1)) / pieces),
        });
    }
    return { foot: pointAt(pieces), heading };
};
