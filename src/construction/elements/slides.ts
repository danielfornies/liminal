import type { MaterialKey } from '../../materials/materialCatalog';
import { clippedTo, distanceBetween, shareWithin } from '../../shared/geometry';
import { minus } from '../../shared/vectors';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { type MeshBatcher, signedArea } from '../MeshBatcher';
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
    /** The rect it is built within, where it runs on past it: whoever builds the next rect builds the next stretch. */
    within?: Rect;
};

/** How thick a slide's bed is, how thick its walls, and how high they stand over the bed. */
const slideBuild = { bed: 0.14, wall: 0.08, rim: 0.42 } as const;

/** How long each stretch of a slide's walls is that stops a body as one. */
const colliderStretch = 1;

const normalOf = (a: Vec3, b: Vec3, c: Vec3): Vec3 => {
    const [u, v] = [minus(b, a), minus(c, a)];
    const n: Vec3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const length = Math.hypot(...n) || 1;
    return [n[0] / length, n[1] / length, n[2] / length];
};

/**
 * Stops a body along a slide's wall, in short stretches each no taller than its own fall, so a way may cross
 * over or under a long slide.
 */
const addRimCollider = (
    context: ChunkContext,
    pointAt: (along: number) => Vec2,
    [start, end]: Vec2,
    heightAt: (along: number) => number,
): void => {
    const { bed, wall, rim } = slideBuild;
    const length = end - start;
    const stretches = Math.max(1, Math.ceil(length / colliderStretch));
    for (let index = 0; index < stretches; index++) {
        const [a, b] = [index, index + 1].map((step) => start + (length * step) / stretches);
        context.addSegmentCollider(pointAt(a), pointAt(b), wall / 2, {
            bottom: Math.min(heightAt(a), heightAt(b)) - bed,
            top: Math.max(heightAt(a), heightAt(b)) + rim,
        });
    }
};

/** The floor of a slide's bed, or what of it lies in the rect `within`, to the last centimetre, so that it runs on over a border without a gap. */
const addBedFloor = (context: ChunkContext, corners: readonly Vec3[], within: Rect | undefined): void => {
    if (!within) {
        context.addSlideFloor(corners);
        return;
    }
    const [a, b] = corners;
    const length = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const heightAt = ([x, z]: Vec2): number => {
        const along = ((x - a[0]) * (b[0] - a[0]) + (z - a[2]) * (b[2] - a[2])) / length;
        return a[1] + ((b[1] - a[1]) * along) / length;
    };
    const outline = clippedTo(
        corners.map(([x, , z]): Vec2 => [x, z]),
        within,
    ).filter((point, index, all) => distanceBetween(point, all[(index + 1) % all.length]) > 1e-6);
    if (outline.length > 2 && Math.abs(signedArea(outline)) > 1e-4)
        context.addSlideFloor(outline.map((point): Vec3 => [point[0], heightAt(point), point[1]]));
};

const scaled = ([x, y, z]: Vec3, by: number): Vec3 => [x * by, y * by, z * by];

/** Where the slide starts and ends inside its rect `within`, in metres from its top: all of it without one, undefined where none lies in it. */
const stretchWithin = ({ top, heading, length, within }: SlideOptions): Vec2 | undefined => {
    if (!within) return [0, length];
    const share = shareWithin(top, polar(top, heading, length), within);
    return share && [share[0] * length, share[1] * length];
};

/**
 * A straight slide running down from `top`: a smooth bed between low walls, open at both ends, on nothing.
 * Whoever steps onto its bed slides down it and off its foot, and cannot walk back up it
 * (`ChunkContext.addSlideFloor`). Its walls keep anyone on it from going over the side, and anyone beside it
 * from walking through.
 */
export const addSlide = (context: ChunkContext, options: SlideOptions): void => {
    const { top, heading, length, from, to, width } = options;
    const across = heading + Math.PI / 2;
    const { wall } = slideBuild;
    const half = width / 2;
    const heightAt = (along: number): number => from + ((to - from) * along) / length;
    const corner = (along: number, side: number): Vec3 => {
        const [x, z] = polar(polar(top, heading, along), across, side);
        return [x, heightAt(along), z];
    };
    addBedFloor(
        context,
        [corner(0, half), corner(length, half), corner(length, -half), corner(0, -half)],
        options.within,
    );
    drawSlide(context.mesh, options);
    const stretch = stretchWithin(options);
    if (!stretch) return;

    for (const sign of [1, -1])
        addRimCollider(
            context,
            (along) => polar(polar(top, heading, along), across, sign * (half + wall / 2)),
            stretch,
            heightAt,
        );
};

/** The bed, the walls and the underside of a slide, for looking at only. */
export const drawSlide = (mesh: MeshBatcher, options: SlideOptions): void => {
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
    /** A face through `corners`, turned to look the way `outward` roughly does. */
    const face = (key: MaterialKey, corners: [Vec3, Vec3, Vec3, Vec3], outward: Vec3) => {
        const normal = normalOf(corners[0], corners[1], corners[2]);
        const agrees = normal[0] * outward[0] + normal[1] * outward[1] + normal[2] * outward[2] >= 0;
        mesh.quad(key, corners, agrees ? normal : scaled(normal, -1));
    };
    const half = width / 2;
    const outer = half + wall;
    const stretch = stretchWithin(options);
    if (!stretch) return;

    const [start, end] = stretch;
    face(material, [at(start, half, 0), at(end, half, 0), at(end, -half, 0), at(start, -half, 0)], [0, 1, 0]);
    face(
        sides,
        [at(start, -outer, -bed), at(end, -outer, -bed), at(end, outer, -bed), at(start, outer, -bed)],
        [0, -1, 0],
    );
    for (const sign of [1, -1]) {
        const [inner, out] = [sign * half, sign * outer];
        face(
            sides,
            [at(start, inner, rim), at(end, inner, rim), at(end, inner, 0), at(start, inner, 0)],
            scaled(sideways, -sign),
        );
        face(
            sides,
            [at(start, out, -bed), at(end, out, -bed), at(end, out, rim), at(start, out, rim)],
            scaled(sideways, sign),
        );
        face(sides, [at(start, inner, rim), at(start, out, rim), at(end, out, rim), at(end, inner, rim)], [0, 1, 0]);
        for (const [along, facing] of [
            [0, -1],
            [length, 1],
        ] as const) {
            // Only at its two ends does it stop: a stretch of it runs on into the next.
            if (along < start - 1e-6 || along > end + 1e-6) continue;

            face(
                sides,
                [at(along, inner, -bed), at(along, out, -bed), at(along, out, rim), at(along, inner, rim)],
                scaled(ahead, facing),
            );
        }
    }
};
