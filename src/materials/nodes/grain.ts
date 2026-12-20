import { abs, dFdx, dFdy, inverseSqrt, max, mix, normalize, select, smoothstep, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../sharedUniforms';

/** Metres one repeat of the grain covers close to, and metres its mottling spans, sampled a second time. */
const fineMeters = 0.8;
const broadMeters = 4.7;
/** The value that means no change in each of the grain's channels, as it lies in the texture. */
const grainCentre = 128 / 255;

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

/** What the grain does to a surface: see {@link grainOn}. */
type Grain = { normal: Node<'vec3'>; tint: Node<'float'>; roughness: Node<'float'> };

/**
 * The grain every lit surface shares (see `grainTexture.ts`), laid over the surface in its own frame, across
 * the plane it faces most, so it keeps to a prop or a door as it moves. Rough surfaces take most of its relief
 * and speckle; polished ones mostly an unevenness in their gloss. Its smaller mipmaps hold no change, so far
 * off it fades away. `normal` is in view space, `viewPosition` the surface's; `objectPosition` and
 * `objectNormal` are in the surface's own frame. Reads derivatives, so it is called outside any branch.
 */
export const grainOn = (
    shared: SharedUniforms,
    viewPosition: Node<'vec3'>,
    normal: Node<'vec3'>,
    objectPosition: Node<'vec3'>,
    objectNormal: Node<'vec3'>,
    roughness: Node<'float'>,
): Grain => {
    const facing = abs(objectNormal).toVar();
    const plane = select(
        facing.x.greaterThan(max(facing.y, facing.z)),
        objectPosition.zy,
        select(facing.y.greaterThan(facing.z), objectPosition.xz, objectPosition.xy),
    ).toVar();
    const fine = shared.u_grain
        .sample(plane.mul(1 / fineMeters))
        .sub(grainCentre)
        .toVar();
    const mottle = shared.u_grain
        .sample(plane.mul(1 / broadMeters).add(0.41))
        .a.sub(grainCentre)
        .toVar();
    const rough = smoothstep(0.15, 0.85, roughness).toVar();
    const slope = vec3(fine.xy.mul(mix(0.06, 0.6, rough)), 1);
    return {
        normal: normalize(inGrainFrame(viewPosition, normal, plane, slope)),
        tint: fine.b
            .mul(mix(0.06, 0.2, rough))
            .add(mottle.mul(0.2))
            .add(1),
        roughness: roughness.add(mottle.mul(0.16)).add(fine.b.mul(0.08)).clamp(0.02, 1),
    };
};
