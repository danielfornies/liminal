import {
    abs,
    clamp,
    Fn,
    float,
    If,
    max,
    min,
    mix,
    normalize,
    select,
    sign,
    smoothstep,
    step,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import { worldConfig } from '../../design/worldConfig';
import { roomSlotsAcross, type SharedUniforms } from '../sharedUniforms';
import { namedLoop } from './namedLoop';

/** Copies of each capture in its strip of the atlas, each half the size of the one before and softer. */
export const roomLevels = 4;

/** Metres either side of the line between two chunks over which the sheen passes from one's room to the other's. */
const seamMeters = 0.75;

/** 1 or -1 along each axis, by which side of the middle `at` lies. */
const sidesOf = (at: Node<'vec2'>): Node<'vec2'> => step(0, at).mul(2).sub(1);

/** The square a direction falls on when the sphere is unfolded about its poles, from -1 to 1. */
const unfolded = (direction: Node<'vec3'>): Node<'vec2'> => {
    const flat = direction.div(abs(direction.x).add(abs(direction.y)).add(abs(direction.z))).toVar();
    const folded = flat.zx.abs().oneMinus().mul(sidesOf(flat.xz));
    return select(flat.y.greaterThanEqual(0), flat.xz, folded);
};

/** A point past an edge of that square, brought back over the edge it lies past. */
const wrapped = (at: Node<'vec2'>): Node<'vec2'> => {
    const acrossX = select(abs(at.x).greaterThan(1), vec2(sign(at.x).mul(2).sub(at.x), at.y.negate()), at).toVar();
    return select(
        abs(acrossX.y).greaterThan(1),
        vec2(acrossX.x.negate(), sign(acrossX.y).mul(2).sub(acrossX.y)),
        acrossX,
    );
};

/** The direction at a point of that square; past its edges it goes on round the sphere. */
export const foldedAt = (at: Node<'vec2'>): Node<'vec3'> => {
    const within = wrapped(at).toVar();
    const height = float(1).sub(abs(within.x)).sub(abs(within.y)).toVar();
    const lower = within.yx.abs().oneMinus().mul(sidesOf(within));
    const flat = select(height.greaterThanEqual(0), within, lower);
    return normalize(vec3(flat.x, height, flat.y));
};

/**
 * Whether rooms are captured for their sheen in this world at all, which `RoomSheens` settles before any shader is made. Where
 * they are not, as on a phone, a surface's shader leaves the whole of it out.
 */
export const hasRoomSheens = (shared: SharedUniforms): boolean => shared.u_roomTexels.value > 1;

/** Copy `level` of strip `slot`, looked up along `direction`. Strips are twice as wide as they are tall. */
const sampleCopy = (
    shared: SharedUniforms,
    slot: Node<'vec2'>,
    level: Node<'float'>,
    direction: Node<'vec2'>,
): Node<'vec3'> => {
    const texels = shared.u_roomTexels;
    const size = texels.mul(float(0.5).pow(level)).toVar();
    // The rim of each copy holds what lies over its edges, so it is read without a seam.
    const inCopy = direction.mul(0.5).add(0.5).mul(size.sub(2)).add(1);
    const left = float(1).sub(float(0.5).pow(level)).mul(2).mul(texels);
    const at = slot
        .mul(vec2(texels.mul(2), texels))
        .add(vec2(left, 0))
        .add(inCopy);
    return shared.u_roomAtlas.sample(at.div(vec2(texels.mul(2), texels).mul(roomSlotsAcross))).level(float(0)).rgb;
};

/** The sheen of the room of `chunk`, by its corner in chunks, in `rgb`, and how far it has come in, in `a`. */
const sheenOf = (
    shared: SharedUniforms,
    chunk: Node<'vec2'>,
    position: Node<'vec3'>,
    ray: Node<'vec3'>,
    roughness: Node<'float'>,
): Node<'vec4'> =>
    Fn(() => {
        const slot = chunk.sub(chunk.div(roomSlotsAcross).floor().mul(roomSlotsAcross)).toVar();
        const index = slot.x.add(slot.y.mul(roomSlotsAcross)).toInt().toVar();
        const probe = shared.u_roomProbes.element(index).toVar();
        const sheen = vec4(0).toVar();
        // Slots wrap: one may hold a room far off.
        const own = probe.xz.div(worldConfig.chunkSize).floor().sub(chunk).abs().toVar();
        If(probe.w.greaterThan(0).and(own.x.add(own.y).lessThan(0.5)), () => {
            const low = shared.u_roomBoxesMin.element(index).xyz.toVar();
            const high = shared.u_roomBoxesMax.element(index).xyz.toVar();
            const outside = max(low.sub(position), 0)
                .add(max(position.sub(high), 0))
                .length();
            const inside = smoothstep(1.3, 0.3, outside);
            const toFar = max(high.sub(position).div(ray), low.sub(position).div(ray)).toVar();
            const leaves = position.add(ray.mul(max(min(min(toFar.x, toFar.y), toFar.z), 0.01)));
            const seen = unfolded(normalize(mix(ray, normalize(leaves.sub(probe.xyz)), inside))).toVar();
            const level = clamp(roughness, 0, 1)
                .mul(roomLevels - 1)
                .toVar();
            const below = level
                .floor()
                .min(roomLevels - 2)
                .toVar();
            const colour = mix(
                sampleCopy(shared, slot, below, seen),
                sampleCopy(shared, slot, below.add(1), seen),
                level.sub(below),
            );
            sheen.assign(vec4(colour, probe.w));
        });
        return sheen;
    })();

/**
 * How the room a surface stands in looks along `ray`, against its average brightness, in `rgb`, and how far
 * that has come in, in `a` (see `RoomSheens`). It depends on where the surface is and never on where the eye
 * is, but for the angle it is seen at. `normal` points into the room the surface faces.
 */
export const roomSheenAt = (
    shared: SharedUniforms,
    position: Node<'vec3'>,
    normal: Node<'vec3'>,
    ray: Node<'vec3'>,
    roughness: Node<'float'>,
): Node<'vec4'> =>
    Fn(() => {
        const at = position.xz
            .add(normal.xz.mul(seamMeters + 0.05))
            .div(worldConfig.chunkSize)
            .toVar();
        const chunk = at.floor().toVar();
        const within = at.sub(chunk).toVar();
        const seam = seamMeters / worldConfig.chunkSize;
        // Which neighbour the seam is shared with along each axis, and how much of it shows here.
        const side = sidesOf(within.sub(0.5)).toVar();
        const gap = min(within, within.oneMinus()).toVar();
        const shareAlong = (each: Node<'float'>) => smoothstep(-seam, seam, each.negate());
        const share = vec2(shareAlong(gap.x), shareAlong(gap.y)).toVar();
        const total = vec4(0).toVar();
        // The surface's own room, then the one across each seam and the one across both.
        namedLoop('sheenRoom', { start: 0, end: 4 }, (index) => {
            const across = vec2(index.mod(2).toFloat(), index.div(2).toFloat()).toVar();
            const shares = mix(share.oneMinus(), share, across).toVar();
            const amount = shares.x.mul(shares.y).toVar();
            If(amount.greaterThan(0.001), () => {
                const sheen = sheenOf(shared, chunk.add(side.mul(across)), position, ray, roughness).toVar();
                total.addAssign(vec4(sheen.rgb.mul(sheen.a), sheen.a).mul(amount));
            });
        });
        return vec4(total.rgb.div(max(total.a, 0.0001)), total.a);
    })();
