import {
    abs,
    dFdx,
    dFdy,
    float,
    fract,
    inverseSqrt,
    max,
    mix,
    modelPosition,
    normalize,
    select,
    smoothstep,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../sharedUniforms';

/** Metres one repeat of the grain covers close to, and metres its mottling spans, sampled a second time. */
const fineMeters = 0.8;
const broadMeters = 4.7;
/** The value that means no change in each of the grain's and the wear's channels, as it lies in the texture. */
const grainCentre = 128 / 255;
/**
 * The two layers the wear is laid in: the metres one repeat covers, close to the size of the floor it was
 * scanned from, and its turn against the surface's axes in radians, so neither repeat lines up with tiles,
 * walls or the other.
 */
const wearLayers = [
    { meters: 3, turn: 0.43 },
    { meters: 2.3, turn: -1.17 },
] as const;
/** Metres the stretches span where one layer of the wear shows rather than the other. */
const wearLayerMeters = 6.1;

/**
 * The blotches of {@link Patches} are drawn from two layers of the grain's mottling, each this many times their
 * size, at sizes and turns that never line up, so their pattern never repeats.
 */
const patchLayers = [
    { across: 3, turn: 0.9, offset: 0 },
    { across: 2.2, turn: -0.5, offset: 0.37 },
] as const;
/** How far either side of its edge a blotch fades in, in the mottling's units. */
const patchSoftness = 0.1;

/** A point on the plane a surface faces most: `local` in its own frame, `origin` where that frame sits. */
type PlanePoint = { local: Node<'vec2'>; origin: Node<'vec2'> };

/** `point` turned by `turn` radians, on the plane it lies in. */
const turned = (point: Node<'vec2'>, turn: number): Node<'vec2'> => {
    if (!turn) return point;

    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    return vec2(point.x.mul(cos).sub(point.y.mul(sin)), point.x.mul(sin).add(point.y.mul(cos)));
};

/**
 * Where `point` falls in a texture repeating every `meters` along axes turned by `turn`, counted from the
 * world's origin, so the repeat runs on across the edges of chunks. Its frame's origin is wrapped into one repeat
 * first, to keep its precision far from the start.
 */
const repeatOf = (point: PlanePoint, meters: number | Node<'float'>, turn = 0): Node<'vec2'> =>
    turned(point.local, turn)
        .div(meters)
        .add(fract(turned(point.origin, turn).div(meters)));

/**
 * The wear's change to a surface at `point` in one layer: the slope of its relief in the surface's axes, then
 * its change in shade, as a fraction, and in roughness. Each channel holds 128 levels of change round its
 * centre, as much as a normal map's tilt.
 */
const wearLayer = (shared: SharedUniforms, point: PlanePoint, meters: number, turn: number): Node<'vec4'> => {
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const scuffs = shared.u_wear
        .sample(repeatOf(point, meters, turn))
        .sub(grainCentre)
        .mul(255 / 128)
        .toVar();
    return vec4(scuffs.x.mul(cos).add(scuffs.y.mul(sin)), scuffs.y.mul(cos).sub(scuffs.x.mul(sin)), scuffs.b, scuffs.a);
};

/**
 * Blotches over a surface, such as damp stains, scuffs or polish worn away, drawn from noise that never repeats:
 * `edge` is the mottling's value where a blotch begins, from {@link StandardSpec.patches}' cover, `meters` their
 * rough size and `roughness` what they add to the surface's.
 */
export type Patches = { edge: Node<'float'>; meters: Node<'float'>; roughness: Node<'float'> };

/** How far the blotches of a surface facing back along its axis lie from those of one facing forward, in repeats. */
const turnedAwayShift = 0.23;

/**
 * How far into a blotch of `patches` a surface at `point` lies, from 0 outside to 1 within. `shift` moves them
 * along, in repeats.
 */
const patchOf = (shared: SharedUniforms, point: PlanePoint, patches: Patches, shift: Node<'float'>): Node<'float'> => {
    const [first, second] = patchLayers.map(
        ({ across, turn, offset }) =>
            shared.u_grain.sample(repeatOf(point, patches.meters.mul(across), turn).add(shift.add(offset))).a,
    );
    const field = first.add(second).mul(0.5).sub(grainCentre);
    return smoothstep(patches.edge.sub(patchSoftness), patches.edge.add(patchSoftness), field);
};

/**
 * The surface's directions along the two axes of `plane`, in view space, as their change across the screen
 * shows them, applied to `slope` round `normal`: a tangent frame for a surface whose geometry carries none.
 */
const inGrainFrame = (
    position: Node<'vec3'>,
    normal: Node<'vec3'>,
    plane: Node<'vec2'>,
    slope: Node<'vec3'>,
): Node<'vec3'> => {
    const acrossX = normal.cross(dFdx(position)).toVar();
    const acrossY = dFdy(position).cross(normal).toVar();
    const planeX = dFdx(plane).toVar();
    const planeY = dFdy(plane).toVar();
    const tangent = acrossY.mul(planeX.x).add(acrossX.mul(planeY.x)).toVar();
    const bitangent = acrossY.mul(planeX.y).add(acrossX.mul(planeY.y)).toVar();
    const scale = inverseSqrt(max(max(tangent.dot(tangent), bitangent.dot(bitangent)), 1e-30));
    return tangent.mul(scale).mul(slope.x).add(bitangent.mul(scale).mul(slope.y)).add(normal.mul(slope.z));
};

/**
 * What the grain does to a surface: see {@link grainOn}. `filth` is noise from its mottling and its speckle together,
 * about 0 and spread by 0.2, that dirt gathers by.
 */
type Grain = {
    normal: Node<'vec3'>;
    tint: Node<'float'>;
    roughness: Node<'float'>;
    patch: Node<'float'> | null;
    filth: Node<'float'>;
};

/**
 * The grain every lit surface shares (see `grainTexture.ts`), laid over the surface in its own frame, across
 * the plane it faces most, so it keeps to a prop or a door as it moves. Rough surfaces take most of its relief
 * and speckle; polished ones mostly an unevenness in their gloss. Its smaller mipmaps hold no change, so far
 * off it fades away. `normal` is in view space, `viewPosition` the surface's; `objectPosition` and
 * `objectNormal` are in the surface's own frame. Reads derivatives, so it is called outside any branch.
 *
 * A surface with `wear` takes the scuffs and scratches of use too (see `wearTexture.ts`), in two layers of
 * different sizes and turns, one or the other showing in broad patches and stronger where the mottling is,
 * so the same mark does not show at every repeat. A surface with `patches` takes their blotches, and returns
 * how far into one each point lies, for its colour to be mixed by. The mottling, the wear and the blotches count
 * from the world's origin, so they run on unbroken from one chunk to the next.
 */
export const grainOn = (
    shared: SharedUniforms,
    viewPosition: Node<'vec3'>,
    normal: Node<'vec3'>,
    objectPosition: Node<'vec3'>,
    objectNormal: Node<'vec3'>,
    roughness: Node<'float'>,
    { wear, patches }: { wear: Node<'float'> | null; patches: Patches | null },
): Grain => {
    const facing = abs(objectNormal).toVar();
    const onPlane = (position: Node<'vec3'>): Node<'vec2'> =>
        select(
            facing.x.greaterThan(max(facing.y, facing.z)),
            position.zy,
            select(facing.y.greaterThan(facing.z), position.xz, position.xy),
        );
    const plane = onPlane(objectPosition).toVar();
    const point = { local: plane, origin: onPlane(modelPosition).toVar() };
    const fine = shared.u_grain
        .sample(plane.mul(1 / fineMeters))
        .sub(grainCentre)
        .toVar();
    const mottle = shared.u_grain.sample(repeatOf(point, broadMeters).add(0.41)).a.sub(grainCentre).toVar();
    const rough = smoothstep(0.15, 0.85, roughness).toVar();
    let slope: Node<'vec2'> = fine.xy.mul(mix(0.06, 0.6, rough));
    let tint: Node<'float'> = fine.b
        .mul(mix(0.06, 0.2, rough))
        .add(mottle.mul(0.2))
        .add(1);
    let grained: Node<'float'> = roughness.add(mottle.mul(0.16)).add(fine.b.mul(0.08));
    if (wear) {
        const layer = shared.u_grain.sample(repeatOf(point, wearLayerMeters).add(0.73)).a.sub(grainCentre);
        const [first, second] = wearLayers.map(({ meters, turn }) => wearLayer(shared, point, meters, turn));
        const scuffs = mix(first, second, smoothstep(-0.08, 0.08, layer)).toVar();
        const strength = wear.mul(smoothstep(-0.2, 0.15, mottle).mul(0.75).add(0.25)).toVar();
        slope = slope.add(scuffs.xy.mul(strength));
        tint = tint.mul(scuffs.z.mul(strength).add(1));
        grained = grained.add(scuffs.w.mul(strength));
    }
    // Two walls that face each other lie on one plane, and would mirror each other's stains down a hallway.
    const outward = select(
        facing.x.greaterThan(max(facing.y, facing.z)),
        objectNormal.x,
        select(facing.y.greaterThan(facing.z), objectNormal.y, objectNormal.z),
    );
    const shift = select(outward.lessThan(0), turnedAwayShift, 0);
    const patch = patches ? patchOf(shared, point, patches, shift).toVar() : null;
    if (patch && patches) grained = grained.add(patch.mul(patches.roughness));

    return {
        normal: normalize(inGrainFrame(viewPosition, normal, plane, vec3(slope, 1))),
        tint,
        roughness: grained.clamp(0.02, 1),
        patch,
        filth: mottle.mul(0.9).add(fine.a.mul(0.8)).add(fine.b.mul(0.35)),
    };
};

/** Old grease, and the rust at the edge of each patch of it, in linear colour. */
const grimeColors = { grease: [0.012, 0.0095, 0.0075], rust: [0.062, 0.031, 0.017] } as const;
/** How rough what is under the grime comes out: greasy, not dusty. */
const grimeRoughness = 0.7;

/**
 * `color` with rust and grease eaten into it as far as `grime` says, gathered where the grain's `filth` is, with how
 * much of each point they cover and its roughness there.
 */
export const grimeOn = (
    color: Node<'vec3'>,
    roughness: Node<'float'>,
    grime: Node<'float'>,
    filth: Node<'float'>,
): { color: Node<'vec3'>; roughness: Node<'float'>; cover: Node<'float'> } => {
    const depth = filth.sub(mix(float(0.34), -0.3, grime)).toVar();
    const cover = smoothstep(-0.07, 0.07, depth).mul(grime.mul(20).min(1)).toVar();
    const dirt = mix(vec3(...grimeColors.rust), vec3(...grimeColors.grease), smoothstep(0.02, 0.2, depth));
    return {
        color: mix(color, dirt, cover.mul(0.92)),
        roughness: mix(roughness, max(roughness, grimeRoughness), cover),
        cover,
    };
};
