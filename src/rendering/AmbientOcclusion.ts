import {
    acos,
    clamp,
    cos,
    cross,
    dot,
    Fn,
    float,
    getNormalFromDepth,
    If,
    int,
    interleavedGradientNoise,
    ivec2,
    length,
    max,
    min,
    mix,
    normalize,
    pow,
    rand,
    rtt,
    screenCoordinate,
    select,
    sin,
    textureLoad,
    textureSize,
    uniform,
    uniformArray,
    uv,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import {
    FloatType,
    HalfFloatType,
    NearestFilter,
    type Node,
    type PerspectiveCamera,
    type PixelFormat,
    RedFormat,
    type TextureDataType,
    type TextureNode,
    Vector2,
} from 'three/webgpu';
import { fadeIntoHaze } from '../materials/nodes/air';
import { nodeOf } from '../materials/nodes/nodeOf';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { polarOffset } from '../shared/geometry';
import { lerp } from '../shared/math';
import { viewDistanceOf } from './LensBlur';

/**
 * How corners and the feet of things darken. `radius` is how far, in metres, a surface looks for what closes it in,
 * and `thickness` how deep, in metres, a thing seen in the view is taken to be. The view is cut through each point
 * along `slices` lines, looking `steps` times each way along them, further apart further out. `strength` deepens
 * the shade. It is evened out over `smoothTaps` neighbours up to `smoothTexels` away.
 */
const occlusionConfig = {
    radius: 0.7,
    thickness: 1.2,
    strength: 1.1,
    slices: 3,
    steps: 3,
    smoothTaps: 16,
    smoothTexels: 6,
} as const;

/** How many times smaller than the view, across and down, the occlusion is worked out. */
const reduction = 2;

/** Stands for the distance of the sky, past anything drawn, and still within what a half float holds. */
const skyDistance = 6e4;

/**
 * A magic square: any few neighbours hold numbers spread evenly from 1 to 25, so slices turned by them look every
 * way between them, and evening out neighbours evens out the slices.
 */
const magicSquare = [17, 24, 1, 8, 15, 23, 5, 7, 14, 16, 4, 6, 13, 20, 22, 10, 12, 19, 21, 3, 11, 18, 25, 2, 9];
const magicSide = Math.sqrt(magicSquare.length);

/** How many texels across and down a texture is. */
const sizeOf = (map: TextureNode): Node<'vec2'> =>
    vec2(nodeOf<'ivec2'>(textureSize(map, int(0)), 'The size of a texture'));

/** A pass at `resolutionScale` of the view's size that keeps what `node` gives, unfiltered, to be read texel by texel. */
export const kept = (
    node: Node<'vec4'>,
    format: { type: TextureDataType; format?: PixelFormat; resolutionScale?: number },
) =>
    rtt(node, null, null, {
        resolutionScale: 1 / reduction,
        minFilter: NearestFilter,
        magFilter: NearestFilter,
        ...format,
    });

/** The texel of the view that a texel of the occlusion stands for, which its distance and its normal are both read at. */
const viewTexel = () => ivec2(screenCoordinate.xy.floor().mul(reduction));

/** What the occlusion reads of the view: how far off each of its texels lies, and that with the way it faces. */
type Seen = {
    distances: TextureNode;
    /** The normal in the eye's space, and the distance again, less exactly, for one read to give both. */
    surfaces: TextureNode;
    /** How many times as wide, and as high, as it is far off a thing filling the view would be, halved. */
    focal: Node<'vec2'>;
};

const seenIn = (depth: TextureNode, camera: PerspectiveCamera): Seen => {
    const near = textureLoad(depth, viewTexel()).r.toVar();
    const distance = select(near.greaterThanEqual(1), float(skyDistance), viewDistanceOf(near, camera));
    const distances = kept(vec4(distance, 0, 0, 1), { type: FloatType, format: RedFormat });
    const at = vec2(viewTexel()).add(0.5).div(sizeOf(depth));
    const normal = getNormalFromDepth(at, depth, uniform(camera.projectionMatrixInverse));
    const surfaces = kept(vec4(normal, textureLoad(distances, ivec2(screenCoordinate.xy)).r), { type: HalfFloatType });
    return { distances, surfaces, focal: uniform(camera.projectionMatrix).mul(vec4(1, 1, 0, 0)).xy };
};

/** The way from the eye through `texel` of an occlusion `size` texels across and down, one metre deep. */
const rayThrough = ({ focal }: Seen, texel: Node<'vec2'>, size: Node<'vec2'>): Node<'vec3'> => {
    const at = texel.add(0.5 / reduction).div(size);
    return vec3(at.mul(2).sub(1).mul(vec2(1, -1)).div(focal), -1);
};

/** The point of the view being shaded, in the eye's space, on its `texel` of the occlusion's `size`. */
type Point = {
    texel: Node<'vec2'>;
    size: Node<'vec2'>;
    position: Node<'vec3'>;
    normal: Node<'vec3'>;
    toEye: Node<'vec3'>;
};

/** The horizon `horizon`, raised by what stands `offset` texels from `point`, less the further off it is. */
const raised = (
    seen: Seen,
    { texel, size, position, toEye }: Point,
    horizon: Node<'float'>,
    offset: Node<'vec2'>,
): Node<'float'> => {
    const { radius, thickness } = occlusionConfig;
    const there = texel.add(0.5).add(offset).floor().toVar();
    const distance = textureLoad(seen.distances, ivec2(there)).r;
    const away = rayThrough(seen, there, size).mul(distance).sub(position).toVar();
    const span = max(length(away), 1e-4).toVar();
    const falloff = min(span.div(radius), 1).toVar();
    const counts = there
        .equal(texel)
        .all()
        .not()
        .and(there.greaterThanEqual(vec2(0)).all())
        .and(there.lessThan(size).all())
        .and(away.z.abs().lessThan(thickness));
    const higher = mix(max(horizon, dot(toEye, away).div(span)), horizon, falloff.mul(falloff));
    return select(counts, higher, horizon);
};

/**
 * The light that comes in over the slice of the view through `point` along `along`, looking out as far as `reach`
 * texels, its steps moved on by `jitter`, from 0 to 2.
 */
const lightOver = (
    seen: Seen,
    point: Point,
    along: Node<'vec2'>,
    reach: Node<'vec2'>,
    jitter: Node<'float'>,
): Node<'float'> => {
    const { steps } = occlusionConfig;
    const { normal, toEye } = point;
    const across = normalize(cross(vec3(along, 0), toEye)).toVar();
    const inSlice = normal.sub(across.mul(dot(normal, across))).toVar();
    const share = length(inSlice).toVar();
    const leaning = inSlice.div(max(share, 1e-4)).toVar();
    const sine = dot(leaning, cross(across, toEye)).toVar();
    const cosine = clamp(dot(leaning, toEye), 0, 1).toVar();
    const lean = select(sine.greaterThanEqual(0), float(1), float(-1)).mul(acos(cosine)).toVar();
    // Neither horizon starts below the surface itself.
    const ahead = dot(toEye, cross(leaning, across)).toVar();
    const behind = ahead.negate().toVar();
    for (let step = 0; step < steps; step++) {
        const out = jitter
            .add(step + 1)
            .div(steps + 1)
            .toVar();
        // Past the radius nothing counts.
        If(out.lessThan(1), () => {
            const offset = reach.mul(out.mul(out)).toVar();
            ahead.assign(raised(seen, point, ahead, offset));
            behind.assign(raised(seen, point, behind, offset.negate()));
        });
    }
    const arc = (angle: Node<'float'>) => cos(angle.mul(2).sub(lean)).negate().add(cosine).add(angle.mul(2).mul(sine));
    return share.mul(arc(acos(behind)).add(arc(acos(ahead).negate()))).mul(0.25);
};

/** How much of the light around it reaches each point of the view, in a grain of too few looks to be smooth. */
const roughlyOpen = (seen: Seen): Node<'vec4'> => {
    const { radius, strength, slices } = occlusionConfig;
    const turns = uniformArray<'vec2'>(
        magicSquare.map((number) => {
            const angle = (2 * Math.PI * number) / magicSquare.length;
            return new Vector2(Math.cos(angle), Math.sin(angle));
        }),
        'vec2',
    );
    return Fn(() => {
        const at = ivec2(screenCoordinate.xy).toVar();
        const distance = textureLoad(seen.distances, at).r.toVar();
        const open = float(1).toVar();
        If(distance.lessThan(skyDistance), () => {
            const texel = vec2(at).toVar();
            const size = sizeOf(seen.distances).toVar();
            const position = rayThrough(seen, texel, size).mul(distance).toVar();
            const normal = normalize(textureLoad(seen.surfaces, at).xyz).toVar();
            const point = { texel, size, position, normal, toEye: normalize(position.negate()).toVar() };
            const turn = turns.element(at.x.mod(magicSide).add(at.y.mod(magicSide).mul(magicSide))).toVar();
            const jitter = interleavedGradientNoise(screenCoordinate.xy.add(1))
                .add(rand(uv().mul(2).sub(1)))
                .toVar();
            // As far across the view as the radius is at this distance, in texels.
            const reach = seen.focal.mul(vec2(0.5, -0.5)).mul(size).mul(radius).div(distance).toVar();
            const light = float(0).toVar();
            for (let slice = 0; slice < slices; slice++) {
                const along = turned(turn, (slice * Math.PI) / slices).toVar();
                light.addAssign(lightOver(seen, point, along, along.mul(reach).toVar(), jitter));
            }
            open.assign(pow(clamp(light.div(slices), 0, 1), strength));
        });
        return vec4(open, 0, 0, 1);
    })();
};

/** The unit vector `turn` turned further by `angle`, and made `long` times as long. */
const turned = (turn: Node<'vec2'>, angle: number, long = 1): Node<'vec2'> => {
    const [x, y] = polarOffset(angle, long);
    return vec2(turn.x.mul(x).sub(turn.y.mul(y)), turn.y.mul(x).add(turn.x.mul(y)));
};

/** `rough` evened out over each texel's neighbours on the same surface: those that face its way, at its depth. */
const evenedOut = (rough: TextureNode, seen: Seen): Node<'vec4'> => {
    const { smoothTaps, smoothTexels } = occlusionConfig;
    return Fn(() => {
        const at = ivec2(screenCoordinate.xy).toVar();
        const sum = textureLoad(rough, at).r.toVar();
        const surface = textureLoad(seen.surfaces, at).toVar();
        If(surface.w.lessThan(skyDistance), () => {
            const size = sizeOf(rough).toVar();
            const weights = float(1).toVar();
            const plane = dot(rayThrough(seen, vec2(at), size), surface.xyz)
                .mul(surface.w)
                .toVar();
            const angle = interleavedGradientNoise(screenCoordinate.xy).mul(2 * Math.PI);
            const turn = vec2(cos(angle), sin(angle)).toVar();
            for (let tap = 0; tap < smoothTaps; tap++) {
                // Twice round, further out all the way.
                const out = lerp(1, smoothTexels, tap / (smoothTaps - 1));
                const offset = turned(turn, (4 * Math.PI * tap) / smoothTaps, out);
                const there = clamp(screenCoordinate.xy.add(offset).floor(), vec2(0), size.sub(1)).toVar();
                const other = textureLoad(seen.surfaces, ivec2(there)).toVar();
                const facing = max(dot(surface.xyz, other.xyz), 0).toVar();
                const height = dot(rayThrough(seen, there, size), surface.xyz)
                    .mul(other.w)
                    .sub(plane)
                    .abs();
                const weight = facing
                    .mul(facing)
                    .mul(facing)
                    .mul(max(height.mul(0.5).oneMinus(), 0))
                    .toVar();
                sum.addAssign(textureLoad(rough, ivec2(there)).r.mul(weight));
                weights.addAssign(weight);
            }
            sum.divAssign(weights);
        });
        return vec4(sum, 0, 0, 1);
    })();
};

/**
 * How much of the light around it reaches each point of the view, from 0 to 1: ground-truth ambient occlusion
 * (Jimenez et al., "Practical Realtime Strategies for Accurate Indirect Occlusion", as three.js's `GTAONode` has
 * it), at half the view's size, from the `depth` the view of `camera` left.
 *
 * Its looks are read from a half-size copy of the distances rather than from the view's own depth, since they lie
 * far apart, and a small texture stays in the GPU's cache. What is lost in the haze is not darkened, since
 * the haze lies in front of its corners.
 */
export const ambientOcclusion = (
    depth: TextureNode,
    camera: PerspectiveCamera,
    shared: SharedUniforms,
): Node<'float'> => {
    const seen = seenIn(depth, camera);
    const rough = kept(roughlyOpen(seen), { type: HalfFloatType, format: RedFormat });
    const evened = rtt(evenedOut(rough, seen), null, null, { resolutionScale: 1 / reduction, format: RedFormat });
    return mix(1, evened.r, fadeIntoHaze(shared, viewDistanceOf(depth.r, camera)));
};
