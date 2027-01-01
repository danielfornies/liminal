import {
    abs,
    atan,
    BRDF_GGX,
    Break,
    clamp,
    cos,
    countTrailingZeros,
    cross,
    dot,
    exp,
    Fn,
    float,
    floor,
    fract,
    If,
    int,
    inverseSqrt,
    ivec2,
    length,
    max,
    min,
    mix,
    normalize,
    roughness,
    select,
    sin,
    smoothstep,
    specularColorBlended,
    specularF90,
    sqrt,
    step,
    uint,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import { pointReachAcross, pointReachTile } from '../../rendering/PointReach';
import { type SharedUniforms, spotCount, spotGround } from '../sharedUniforms';
import { lightFieldLevel, sampleLightField } from './air';
import { causticPattern } from './caustics';
import { fanOpening } from './fan';
import { lavaSwell } from './lava';
import { namedLoop } from './namedLoop';
import { nodeOf } from './nodeOf';
import { cellHash } from './spaceNoise';
import { glassPanes, throughWindow, windowOpen } from './stainedLight';
import { wallsBetween } from './walls';
import { worldToView } from './wetness';

/** How far off a surface, along its normal, the walls round it are looked up from, in metres. */
const offSurface = 0.2;

/**
 * How far below the ceiling of the storey under `to` a light passing from `from` travels, from 1 on the floor's
 * storey to 0 a storey up: the walls stand on the floor under the surface, so light passing above them, on an
 * upper storey, is not stopped.
 */
const withinStorey = (level: Node<'float'>, from: Node<'vec3'>, to: Node<'vec3'>): Node<'float'> =>
    smoothstep(level.add(2.2), level.add(3.4), min(from.y, to.y)).oneMinus();

/**
 * The way a spot's light comes: where it left, `from`, and the point it is bound for, `to`. Each kind of spot writes its
 * own here, and gives its light as it would fall in the open. The walls are then looked up once for whichever kind it was:
 * a look for each would be written out eight times over in every surface's shader, which a phone has no memory for.
 */
type SpotWay = {
    from: Node<'vec3'>;
    to: Node<'vec3'>;
    /** Metres from `from` over which walls are not looked for, so a lamp against one still shines: 0.2 unless written. */
    margin: Node<'float'>;
};

/** How much of a spot's light gets past the walls on its `way` (see `wallsBetween`): 1 in the open, 0 behind a wall. */
const spotReach = (shared: SharedUniforms, way: SpotWay, normal: Node<'vec3'>): Node<'float'> =>
    Fn(() => {
        const { from, margin } = way;
        const to = way.to.add(normal.mul(offSurface)).toVar();
        const low = withinStorey(lightFieldLevel(shared, to.xz), from, to).toVar();
        const reach = float(1).toVar();
        If(low.greaterThan(0), () => {
            reach.assign(low.mul(wallsBetween(shared, from.xz, to.xz, margin, 40)).oneMinus());
        });
        return reach;
    })();

/** The height of the floor of the storey a surface at `position` facing `normal` stands on, for {@link pointReach}. */
export const storeyOf = (shared: SharedUniforms, position: Node<'vec3'>, normal: Node<'vec3'>): Node<'float'> =>
    lightFieldLevel(shared, position.xz.add(normal.xz.mul(offSurface)));

/**
 * `spotReach` for lamp `index` of `u_lamps`, looked up in that lamp's tile of `u_pointReach`, where the walls around
 * it were marched once a texel, instead of marched again for every pixel it lights. `lamp` is where it burns and how
 * far it shines, and `level` the surface's {@link storeyOf}.
 */
export const pointReach = (
    shared: SharedUniforms,
    index: Node<'int'>,
    lamp: Node<'vec4'>,
    position: Node<'vec3'>,
    normal: Node<'vec3'>,
    level: Node<'float'>,
): Node<'float'> => {
    const to = position.add(normal.mul(offSurface)).toVar();
    const reach = float(1).toVar();
    const low = withinStorey(level, lamp.xyz, to).toVar();
    If(low.greaterThan(0), () => {
        const inset = 0.5 / pointReachTile;
        const local = clamp(to.xz.sub(lamp.xz).div(lamp.w.mul(2)).add(0.5), inset, 1 - inset);
        const corner = vec2(float(index.mod(pointReachAcross)), float(index.div(pointReachAcross)));
        const shut = shared.u_pointReach.sample(corner.add(local).div(vec2(pointReachAcross, 2))).level(float(0)).r;
        reach.assign(low.mul(shut).oneMinus());
    });
    return reach;
};

/**
 * How much of the light around a fan's blades take away where they cross its beam: in a lit room the rest of
 * the light still turns with them, so their shadows read there too, not only in the dark.
 */
const fanShadow = 0.62;

/**
 * A lamp `axis.w` behind a fan of radius `center.w` at `center.xyz`, shining along `axis.xyz` for `extra.x`
 * metres through blades turned by `extra.y`, their shadows sharp near it and blurring further off. Returns the
 * light, and writes to `taken` what the blades take of the rest of the light.
 */
const spotFan = (
    shared: SharedUniforms,
    center: Node<'vec4'>,
    axis: Node<'vec4'>,
    extra: Node<'vec4'>,
    position: Node<'vec3'>,
    normal: Node<'vec3'>,
    way: SpotWay,
    taken: Node<'float'>,
): Node<'float'> =>
    Fn(() => {
        const lit = float(0).toVar();
        const offset = position.sub(center.xyz.sub(axis.xyz.mul(axis.w))).toVar();
        const along = dot(offset, axis.xyz).toVar();
        const rangeSquared = dot(offset, offset).toVar();
        const reach = extra.x.add(axis.w).toVar();
        If(along.greaterThan(axis.w.add(0.02)).and(rangeSquared.lessThanEqual(reach.mul(reach))), () => {
            // Where the ray from the lamp crossed the fan, from its middle.
            const crossing = offset.mul(axis.w.div(along)).sub(axis.xyz.mul(axis.w)).toVar();
            const radius = length(crossing).div(center.w).toVar();
            If(radius.lessThan(1), () => {
                const tangent = normalize(
                    select(
                        abs(axis.y).greaterThan(0.9),
                        cross(axis.xyz, vec3(1, 0, 0)),
                        cross(axis.xyz, vec3(0, 1, 0)),
                    ),
                ).toVar();
                const bitangent = cross(axis.xyz, tangent);
                const angle = atan(dot(crossing, bitangent), dot(crossing, tangent)).add(extra.y);
                const beyond = sqrt(rangeSquared).sub(axis.w);
                const open = mix(
                    fanOpening(shared, radius, angle),
                    0.45,
                    smoothstep(3, extra.x.mul(1.2), beyond).mul(0.35),
                ).toVar();
                const facing = max(dot(normal, offset.negate().mul(inverseSqrt(rangeSquared))), 0).toVar();
                const window = rangeSquared.div(reach.mul(reach)).oneMinus().toVar();
                const edge = smoothstep(0.86, 1, radius).oneMinus();
                way.from.assign(center.xyz.add(axis.xyz.mul(0.25)));
                way.margin.assign(0.1);
                taken.assign(
                    open
                        .oneMinus()
                        .mul(edge)
                        .mul(smoothstep(0, 0.2, facing))
                        .mul(window)
                        .mul(fanShadow),
                );
                lit.assign(open.mul(facing).mul(window).mul(window).div(rangeSquared.add(0.5)));
            });
        });
        return lit;
    })();

/**
 * Daylight through an opening `rect` (x0, z0, x1, z1) at height `heights.x`, falling to `heights.y` and sliding
 * by `heights.zw` for every metre it falls. `glazing` is the panes across and along, and the height of the bars
 * between them. The patch is sharp near the opening and blurs the further the light falls.
 */
const spotShaft = (
    shared: SharedUniforms,
    rect: Node<'vec4'>,
    heights: Node<'vec4'>,
    glazing: Node<'vec4'>,
    position: Node<'vec3'>,
    normal: Node<'vec3'>,
    way: SpotWay,
): Node<'float'> =>
    Fn(() => {
        const result = float(0).toVar();
        const top = heights.x.toVar();
        const shear = heights.zw.toVar();
        const facing = dot(normal, normalize(vec3(shear.x.negate(), 1, shear.y.negate()))).toVar();
        // It carries on below the floor into pools, though not as far as the storey beneath.
        const between = position.y.lessThanEqual(top.add(0.05)).and(position.y.greaterThanEqual(heights.y.sub(3)));
        If(between.and(facing.greaterThan(0)), () => {
            const fall = top.sub(position.y).toVar();
            const through = position.xz.sub(shear.mul(fall)).toVar();
            const blur = fall.mul(0.012).add(0.02).toVar();
            const inside = smoothstep(rect.xy.sub(blur), rect.xy.add(blur), through)
                .mul(smoothstep(rect.zw.sub(blur), rect.zw.add(blur), through).oneMinus())
                .toVar();
            const lit = inside.x.mul(inside.y).toVar();
            If(lit.greaterThan(0), () => {
                // The bars' shadows: distance in metres from the nearest bar, past the bars' height above this point.
                const pane = rect.zw.sub(rect.xy).div(glazing.xy).toVar();
                const barThrough = position.xz.sub(shear.mul(glazing.z.sub(position.y)));
                const offBar = abs(fract(barThrough.sub(rect.xy).div(pane).add(0.5)).sub(0.5)).mul(pane);
                const barBlur = max(glazing.z.sub(position.y), 0).mul(0.01).add(0.01).toVar();
                const clear = mix(
                    vec2(1),
                    smoothstep(vec2(barBlur.negate().add(0.035)), vec2(barBlur.add(0.035)), offBar),
                    step(vec2(1.5), glazing.xy),
                ).toVar();
                way.from.assign(vec3(through.x, top, through.y));
                way.margin.assign(0.35);
                result.assign(lit.mul(clear.x).mul(clear.y).mul(facing));
            });
        });
        return result;
    })();

/**
 * A hooded lamp at `apex.xyz` shining down to `apex.w`: full inside the cone whose slope is `shape.y`, soft out
 * to `shape.x`, and gone past `shape.z` metres.
 */
const spotCone = (
    shared: SharedUniforms,
    apex: Node<'vec4'>,
    shape: Node<'vec4'>,
    position: Node<'vec3'>,
    normal: Node<'vec3'>,
    way: SpotWay,
): Node<'float'> =>
    Fn(() => {
        const result = float(0).toVar();
        const offset = position.sub(apex.xyz).toVar();
        const down = offset.y.negate().toVar();
        const rangeSquared = dot(offset, offset).toVar();
        const reachSquared = shape.z.mul(shape.z).toVar();
        const below = down.greaterThanEqual(0.05).and(position.y.greaterThanEqual(apex.w.sub(0.3)));
        If(below.and(rangeSquared.lessThanEqual(reachSquared)), () => {
            const slope = length(offset.xz).div(down);
            const cone = smoothstep(shape.y, shape.x, slope).oneMinus();
            const facing = max(dot(normal, offset.negate().mul(inverseSqrt(rangeSquared))), 0);
            const window = rangeSquared.div(reachSquared).oneMinus().toVar();
            way.from.assign(apex.xyz);
            result.assign(cone.mul(facing).mul(window).mul(window).div(rangeSquared.add(0.3)));
        });
        return result;
    })();

/**
 * A work lamp at `apex.xyz` aimed along `axis.xyz` for `axis.w` metres: brightest at the heart of the beam,
 * full inside the cone whose slope is `shape.y`, soft out to `shape.x`, with a spill of `shape.z` round it. The walls
 * are read only up to a little short of the surface, back along the beam, so rock it is aimed at is lit where
 * the foot of that same rock stands out under it.
 */
const spotFlood = (
    shared: SharedUniforms,
    apex: Node<'vec4'>,
    axis: Node<'vec4'>,
    shape: Node<'vec4'>,
    position: Node<'vec3'>,
    normal: Node<'vec3'>,
    way: SpotWay,
): Node<'float'> =>
    Fn(() => {
        const result = float(0).toVar();
        const offset = position.sub(apex.xyz).toVar();
        const along = dot(offset, axis.xyz).toVar();
        const rangeSquared = dot(offset, offset).toVar();
        const reachSquared = axis.w.mul(axis.w).toVar();
        If(along.greaterThanEqual(0.05).and(rangeSquared.lessThanEqual(reachSquared)), () => {
            const slope = length(offset.sub(axis.xyz.mul(along)))
                .div(along)
                .toVar();
            const beam = smoothstep(shape.y, shape.x, slope).oneMinus();
            const heart = smoothstep(0, shape.y, slope).oneMinus().mul(0.5);
            const spill = smoothstep(0, 0.6, along.mul(inverseSqrt(rangeSquared))).mul(shape.z);
            const facing = max(dot(normal, offset.negate().mul(inverseSqrt(rangeSquared))), 0);
            const window = rangeSquared.div(reachSquared).oneMinus().toVar();
            way.from.assign(apex.xyz);
            way.to.assign(position.sub(axis.xyz.mul(min(0.8, along.mul(0.5)))));
            result.assign(beam.add(heart).add(spill).mul(facing).mul(window).mul(window).div(rangeSquared.add(0.3)));
        });
        return result;
    })();

/** How far out of its wall a window's light is followed, in metres: across its own room and no further. */
export const windowReach = 15.7;

/**
 * The day through a great window (see `throughWindow` and `packWindow` for what its vectors hold): its lancets
 * laid across the room in the colours of their glass, sharp by the wall and softer the further the light travels.
 */
const spotWindow = (
    shared: SharedUniforms,
    first: Node<'vec4'>,
    second: Node<'vec4'>,
    packed: Node<'vec4'>,
    position: Node<'vec3'>,
    normal: Node<'vec3'>,
    way: SpotWay,
): Node<'vec3'> =>
    Fn(() => {
        const result = vec3(0).toVar();
        const { at, out, toLight } = throughWindow(first, second, position);
        const facing = dot(normal, toLight).toVar();
        const inFront = out.greaterThan(0.3).and(out.lessThan(windowReach)).and(facing.greaterThan(0));
        If(inFront.and(at.y.greaterThan(-0.2)).and(at.y.lessThan(packed.x.add(0.2))), () => {
            const blur = out.mul(0.008).add(0.015).toVar();
            const open = windowOpen(at, first.w, packed, blur).toVar();
            If(open.greaterThan(0), () => {
                const start = first.xz
                    .add(vec2(second.y, second.x.negate()).mul(at.x.add(second.z.mul(0.5))))
                    .add(second.xy.mul(0.5));
                way.from.assign(vec3(start.x, first.y.add(at.y), start.y));
                way.margin.assign(0.35);
                result.assign(glassPanes(shared, packed, at, blur).mul(open.mul(facing)));
            });
        });
        return result;
    })();

/**
 * The lamps along one wall of a pool, one every 3 m from `start` along `along`, shining towards `inward`. Water
 * swallows red first, then green, so far light turns blue-green and fades.
 */
const poolWallLamps = Fn(
    ([start, along, wallLength, inward, position, normal]: [
        Node<'vec3'>,
        Node<'vec3'>,
        Node<'float'>,
        Node<'vec3'>,
        Node<'vec3'>,
        Node<'vec3'>,
    ]) => {
        const count = floor(wallLength.div(3)).toVar();
        const sum = vec3(0).toVar();
        namedLoop('poolLamp', { start: 1, end: 8, inclusive: true }, (i) => {
            If(float(i).greaterThan(count), () => {
                Break();
            });
            const lamp = start.add(along.mul(wallLength.mul(float(i)).div(count.add(1))));
            const offset = position.sub(lamp).toVar();
            const rangeSquared = dot(offset, offset).add(0.02).toVar();
            const range = sqrt(rangeSquared).toVar();
            const direction = offset.div(range).toVar();
            const beam = smoothstep(-0.2, 0.6, dot(direction, inward));
            const facing = max(dot(normal, direction.negate()), 0);
            const halo = exp(range.mul(-5)).mul(0.5);
            sum.addAssign(
                exp(range.negate().mul(vec3(0.4, 0.11, 0.07))).mul(beam.mul(facing).div(rangeSquared).add(halo)),
            );
        });
        return sum;
    },
    {
        start: 'vec3',
        along: 'vec3',
        wallLength: 'float',
        inward: 'vec3',
        position: 'vec3',
        normal: 'vec3',
        return: 'vec3',
    },
);

/** How far a pool's shimmer is thrown, in metres. */
export const poolThrow = 14;

/**
 * The least light worth throwing up from a pool. Looking up the walls between costs as much for the thousandth that the
 * bumps of level ground catch, or for the nothing a dark pond gives back at dusk, as for a wall that glows.
 */
const leastThrown = 0.003;

/**
 * A pool `rect` under water at `heights.x` with lamps at `heights.y`, faded to `heights.z` far off. Under the
 * water: the lamps' light on the basin. Above it: the light the water throws up onto ceilings and walls, the
 * lamps' and the room's, rippling as the surface moves, sharp close to the water and blurring further off.
 * `surfaceNormal` is the surface's own, without the bumps of its tiles, so the ripples lie smoothly across a
 * tiled wall.
 */
const spotPool = (
    shared: SharedUniforms,
    rect: Node<'vec4'>,
    heights: Node<'vec4'>,
    lamps: Node<'vec3'>,
    position: Node<'vec3'>,
    normal: Node<'vec3'>,
    surfaceNormal: Node<'vec3'>,
    way: SpotWay,
): Node<'vec3'> =>
    Fn(() => {
        const result = vec3(0).toVar();
        const water = heights.x.toVar();
        const size = rect.zw.sub(rect.xy).toVar();
        const nearest = clamp(position.xz, rect.xy, rect.zw).toVar();
        If(position.y.lessThan(water), () => {
            If(length(position.xz.sub(nearest)).lessThanEqual(0.05).and(dot(lamps, lamps).greaterThan(0)), () => {
                const height = heights.y;
                const east = vec3(1, 0, 0);
                const south = vec3(0, 0, 1);
                const sum = poolWallLamps(vec3(rect.x, height, rect.y), east, size.x, south, position, normal)
                    .add(poolWallLamps(vec3(rect.x, height, rect.w), east, size.x, south.negate(), position, normal))
                    .add(poolWallLamps(vec3(rect.x, height, rect.y), south, size.y, east, position, normal))
                    .add(poolWallLamps(vec3(rect.z, height, rect.y), south, size.y, east.negate(), position, normal));
                result.assign(lamps.mul(sum));
            });
        }).Else(() => {
            const surface = vec3(nearest.x, water, nearest.y).toVar();
            const toWater = surface.sub(position).toVar();
            const range = length(toWater).add(1e-3).toVar();
            // Flat water sends its light up, and none along its own level: walls beside it take it up by degrees.
            const facing = max(dot(normal, toWater.div(range)), 0)
                .mul(smoothstep(0, 0.6, position.y.sub(water).div(range)))
                .toVar();
            If(range.lessThanEqual(poolThrow).and(facing.greaterThan(0)), () => {
                // The water glows like a panel, its lamps' light and the room's spread over its area. A surface sees it
                // through its view factor, area / (area + pi range^2) for a disc, so a big pool lights the ceiling over
                // it no brighter than a small one does, and the light falls away with height.
                const lampCount = floor(size.x.div(3))
                    .add(floor(size.y.div(3)))
                    .mul(2);
                const area = size.x.mul(size.y).toVar();
                const view = area.div(area.add(range.mul(range).mul(3.1416)));
                const roomLight = sampleLightField(shared, vec3(nearest.x, water.add(0.5), nearest.y)).rgb;
                const incoming = lamps
                    .mul(lampCount.mul(8).div(area))
                    .add(roomLight.mul(heights.z.mul(0.3)))
                    .mul(view)
                    .toVar();
                If(max(incoming.r, max(incoming.g, incoming.b)).mul(facing).greaterThan(leastThrown), () => {
                    // The water throws its light only into its own room, never through a wall.
                    way.from.assign(surface);
                    // On a wall the network lies along the wall and up it, stretching with height as it does
                    // where light strikes at a slant. Overhead it lies on the floor plane.
                    const facingOut = surfaceNormal.xz.div(max(length(surfaceNormal.xz), 1e-4)).toVar();
                    const onWall = vec2(dot(position.xz, vec2(facingOut.y.negate(), facingOut.x)), position.y.mul(0.6));
                    const at = mix(onWall, position.xz, smoothstep(0.55, 0.8, abs(surfaceNormal.y)))
                        .mul(0.3)
                        .toVar();
                    // Two networks crossing, in a loop rather than one after the other (see `rendering/AGENTS.md`, Measuring).
                    const caustic = float(0).toVar();
                    namedLoop('network', { start: 0, end: 2 }, (i) => {
                        const layer = select(i.equal(0), vec4(1, 0, 0.35, 0), vec4(0.7, 0.31, 0.28, 2)).toVar();
                        const drifted = shared.u_time.mul(layer.z).add(layer.w);
                        caustic.addAssign(causticPattern(at.mul(layer.x).add(layer.y), drifted));
                    });
                    const sharpness = smoothstep(4, 18, range).oneMinus();
                    // The network carries on average as much light as the blur far off, its brightest threads twice that.
                    const shimmer = mix(0.7, caustic.mul(1.4).add(0.25), sharpness);
                    const fade = smoothstep(9, poolThrow, range).oneMinus();
                    result.assign(incoming.mul(shimmer).mul(facing).mul(fade));
                });
            });
        });
        return result;
    })();

/**
 * The light of a pool of lava `rect` standing at `surface`, on whatever hangs over it or stands round it. Each point is
 * lit most by the lava nearest below it, hotter and yellower where that wells up and a dull red where it has crusted
 * over, so slow patches of light drag themselves over the rock. High above the pool they run together.
 */
const spotLava = (
    shared: SharedUniforms,
    rect: Node<'vec4'>,
    surface: Node<'float'>,
    light: Node<'vec3'>,
    position: Node<'vec3'>,
    normal: Node<'vec3'>,
    way: SpotWay,
): Node<'vec3'> =>
    Fn(() => {
        const result = vec3(0).toVar();
        const lift = position.y.sub(surface).toVar();
        const nearest = clamp(position.xz, rect.xy, rect.zw).toVar();
        const from = vec3(nearest.x, surface, nearest.y).toVar();
        const toLava = from.sub(position).toVar();
        const range = length(toLava).add(1e-3).toVar();
        If(lift.greaterThan(0).and(range.lessThanEqual(poolThrow)), () => {
            const facing = dot(normal, toLava.div(range))
                .mul(0.85)
                .add(0.15)
                .max(0)
                .mul(smoothstep(0, 0.5, lift.div(range)));
            const size = rect.zw.sub(rect.xy);
            const area = size.x.mul(size.y).toVar();
            const view = area.div(area.add(range.mul(range).mul(3.1416)));
            const fade = smoothstep(8, poolThrow, range).oneMinus();
            const level = facing.mul(view).mul(fade).toVar();
            If(max(light.r, max(light.g, light.b)).mul(level).greaterThan(leastThrown), () => {
                way.from.assign(from);
                // The higher up a wall, the further out over the lava the light on it comes from.
                const away = nearest.sub(position.xz);
                const out = away.div(max(length(away), 0.3)).mul(lift.mul(0.55));
                const swell = lavaSwell(clamp(nearest.add(out), rect.xy, rect.zw), shared.u_time);
                const heat = mix(0.5, swell, smoothstep(4, 12, range).oneMinus()).toVar();
                const tint = mix(vec3(0.8, 0.45, 0.3), vec3(1.15, 1.5, 1.7), heat);
                result.assign(light.mul(tint).mul(level).mul(heat.mul(heat).mul(2.7).add(0.1)));
            });
        });
        return result;
    })();

/** How far past the walls of its room a candelabra's light is let, in metres, so that it lies on their faces and what hangs there. */
export const lustreMargin = 0.12;

/**
 * The star that the arms of a candelabra cut out of its lamps: rays running out between their shadows, crossed by bright
 * rings that bow outwards from ray to ray, so that they lie on a ceiling as the petals of a flower.
 */
const starFigure = (around: Node<'float'>, up: Node<'float'>, arms: Node<'float'>): Node<'vec3'> => {
    const petal = abs(cos(around.mul(arms).mul(0.5))).toVar();
    const rays = smoothstep(0.06, 0.4, petal);
    const rings = cos(up.add(petal.mul(0.2)).mul(19)).toVar();
    const bright = smoothstep(0.35, 0.95, rings).toVar();
    // The rim of each ring runs to gold, where the light has grazed the gilt.
    const rim = smoothstep(-0.2, 0.35, rings).sub(bright);
    return vec3(0.28)
        .add(vec3(2.6, 2.5, 2.3).mul(bright))
        .add(vec3(0.9, 0.55, 0.16).mul(rim))
        .mul(rays.mul(0.85).add(0.15));
};

/**
 * The small rainbows that cut glass breaks lamps into, scattered row over row, each drawn out along a slant of its own,
 * red at one end and violet at the other. The rows creep past one another and every fleck winks in its own time.
 */
const prismFigure = (
    around: Node<'float'>,
    up: Node<'float'>,
    arms: Node<'float'>,
    time: Node<'float'>,
): Node<'vec3'> => {
    const height = up.mul(22 / Math.PI).toVar();
    const row = floor(height).toVar();
    const count = max(4, floor(arms.mul(2).mul(cos(row.add(0.5).mul(Math.PI / 22))))).toVar();
    const creep = time.mul(cellHash(vec3(row, 7, 3)).x.sub(0.5)).mul(0.05);
    const along = around
        .div(Math.PI * 2)
        .add(1)
        .mul(count)
        .add(creep)
        .toVar();
    const chance = cellHash(vec3(row, floor(along).mod(count), 11)).toVar();
    const slant = chance.x.mul(Math.PI).toVar();
    const from = vec2(fract(along).sub(0.5), fract(height).sub(0.5)).sub(chance.yz.sub(0.5).mul(0.35)).toVar();
    const lengthways = from.x
        .mul(cos(slant))
        .add(from.y.mul(sin(slant)))
        .toVar();
    const sideways = from.y
        .mul(cos(slant))
        .sub(from.x.mul(sin(slant)))
        .mul(2.6);
    // Red, green and blue land a little apart.
    const apart = lengthways.sub(vec3(-0.13, 0, 0.13)).toVar();
    const flecks = smoothstep(vec3(0.05), vec3(0.2), sqrt(apart.mul(apart).add(sideways.mul(sideways)))).oneMinus();
    const wink = sin(time.mul(chance.y.add(0.35)).add(chance.z.mul(40)))
        .mul(0.5)
        .add(0.5);
    return vec3(0.35).add(flecks.mul(wink.mul(9).add(3)).mul(step(0.25, chance.z)));
};

/** Lamps inside a globe of pierced gilt: stars of eight points row over row, a round hole between each two. */
const laceFigure = (
    around: Node<'float'>,
    up: Node<'float'>,
    arms: Node<'float'>,
    range: Node<'float'>,
): Node<'vec3'> => {
    const height = up.mul(15 / Math.PI).toVar();
    const row = floor(height).toVar();
    const count = max(5, floor(arms.mul(cos(row.add(0.5).mul(Math.PI / 15))).add(0.5)));
    const along = around
        .div(Math.PI * 2)
        .mul(count)
        .add(row.mul(0.5));
    const from = vec2(fract(along).sub(0.5), fract(height).sub(0.5)).toVar();
    const blur = range.mul(0.004).add(0.02).toVar();
    const lobes = cos(atan(from.y, from.x).mul(8)).mul(0.075).add(0.26);
    const stars = smoothstep(blur.negate(), blur, length(from).sub(lobes)).oneMinus();
    const eye = smoothstep(blur.negate(), blur, length(from).sub(0.07));
    const between = smoothstep(blur.negate(), blur, length(vec2(abs(from.x).sub(0.5), from.y)).sub(0.1)).oneMinus();
    return vec3(0.1).add(max(stars.mul(eye), between).mul(3.4));
};

/** The arcs of light that ring upon ring of candles lay over one another, broad and soft, breathing as the flames do. */
const candleFigure = (
    around: Node<'float'>,
    up: Node<'float'>,
    arms: Node<'float'>,
    time: Node<'float'>,
): Node<'vec3'> => {
    const stir = sin(time.mul(1.3).add(around.mul(3))).mul(0.3);
    const petal = cos(around.mul(arms)).mul(0.5).add(0.5).toVar();
    const arcs = cos(up.mul(11).add(petal.mul(2.4)).add(stir))
        .mul(0.5)
        .add(0.5)
        .toVar();
    const lap = arcs.mul(petal.mul(0.7).add(0.3)).toVar();
    return vec3(0.4).add(vec3(2.1, 1.75, 1.35).mul(lap.mul(lap)));
};

/**
 * What a great candelabra throws on its room: its lamps burning at `apex.xyz`, out to `apex.w`, in the figure `figure.x`
 * (`lustreFigures`), which comes round `figure.y` times, turned by `figure.z`, between the walls `within` (x0, z0, x1, z1).
 */
const spotLustre = (
    shared: SharedUniforms,
    apex: Node<'vec4'>,
    figure: Node<'vec4'>,
    within: Node<'vec4'>,
    position: Node<'vec3'>,
    normal: Node<'vec3'>,
    way: SpotWay,
): Node<'vec3'> =>
    Fn(() => {
        const result = vec3(0).toVar();
        const offset = position.sub(apex.xyz).toVar();
        const rangeSquared = dot(offset, offset).toVar();
        const reachSquared = apex.w.mul(apex.w).toVar();
        const low = position.xz.sub(within.xy).add(lustreMargin).toVar();
        const high = within.zw.sub(position.xz).add(lustreMargin).toVar();
        const isWithin = min(min(low.x, low.y), min(high.x, high.y)).greaterThan(0);
        const facing = dot(normal, offset.negate())
            .mul(inverseSqrt(rangeSquared.add(1e-4)))
            .toVar();
        If(isWithin.and(rangeSquared.lessThan(reachSquared)).and(facing.greaterThan(0)), () => {
            const window = rangeSquared.div(reachSquared).oneMinus().toVar();
            // Its lamps burn metres apart, so close to it the light grows no brighter, and its own gilt takes none of its figure.
            const level = facing
                .mul(window)
                .mul(window)
                .mul(smoothstep(0.4, 2.2, sqrt(rangeSquared)))
                .div(rangeSquared.add(4))
                .toVar();
            const around = atan(offset.z, offset.x).add(figure.z).toVar();
            const up = atan(offset.y, length(offset.xz)).toVar();
            const thrown = vec3(0).toVar();
            If(figure.x.lessThan(0.5), () => {
                thrown.assign(starFigure(around, up, figure.y));
            })
                .ElseIf(figure.x.lessThan(1.5), () => {
                    thrown.assign(prismFigure(around, up, figure.y, shared.u_time));
                })
                .ElseIf(figure.x.lessThan(2.5), () => {
                    thrown.assign(laceFigure(around, up, figure.y, sqrt(rangeSquared)));
                })
                .Else(() => {
                    thrown.assign(candleFigure(around, up, figure.y, shared.u_time));
                });
            way.from.assign(apex.xyz);
            way.margin.assign(0.35);
            result.assign(thrown.mul(level));
        });
        return result;
    })();

/** What the spots near the player give a surface (see `SpotLights`), gathered by {@link gatherSpots}. */
export type SpotLight = {
    /** Light every kind but the fans gives, to be added to the irradiance before the fans' shade. */
    irradiance: Node<'vec3'>;
    /** The fans' own light, which their blades do not shade. */
    fanLight: Node<'vec3'>;
    /** What the fans' blades leave of every other light on the surface, from 0 to 1. */
    fanShade: Node<'float'>;
    /** The hooded lamps' glints in rain lying on the surface. */
    glint: Node<'vec3'>;
};

/** The spots whose light may reach the square of the ground a surface at `position` stands over, a bit each. */
const spotsOver = (shared: SharedUniforms, position: Node<'vec2'>): Node<'uint'> =>
    Fn(() => {
        const { across, cellMeters } = spotGround;
        const spots = uint(shared.u_spotGround.z).toVar();
        const square = ivec2(floor(position.sub(shared.u_spotGround.xy).div(cellMeters))).toVar();
        const within = (at: Node<'int'>) => at.greaterThanEqual(0).and(at.lessThan(across));
        If(spots.greaterThan(uint(0)).and(within(square.x)).and(within(square.y)), () => {
            const index = square.y.mul(across).add(square.x).toVar();
            const eight = shared.u_spotSquares.element(index.div(8)).toVar();
            const place = index.div(2).mod(4).toVar();
            const two = select(
                place.lessThan(2),
                select(place.equal(0), eight.x, eight.y),
                select(place.equal(2), eight.z, eight.w),
            );
            spots.assign(two.shiftRight(uint(index.mod(2).mul(spotCount))).bitAnd(uint(2 ** spotCount - 1)));
        });
        return spots;
    })();

/** The surface the spots light: see {@link gatherSpots}. */
type LitSurface = Record<'position' | 'normal' | 'surfaceNormal', Node<'vec3'>> & { rainGloss: Node<'float'> };

/** The four vectors of a spot, as `SpotLights` packs them. */
type SpotVectors = Record<'first' | 'second' | 'third' | 'light', Node<'vec4'>>;

/** What a spot would give a surface were there no walls. */
type SpotInTheOpen = {
    light: Node<'vec3'>;
    throughFan: Node<'vec3'>;
    /** What a fan's blades take of every other light, from 0 to 1. */
    taken: Node<'float'>;
    glinting: Node<'vec3'>;
};

/** What one spot, of whichever kind, would give a surface were there no walls, and the `way` its light comes. */
const spotInTheOpen = (
    shared: SharedUniforms,
    { first, second, third, light }: SpotVectors,
    way: SpotWay,
    { position, normal, surfaceNormal, rainGloss }: LitSurface,
): SpotInTheOpen => {
    const coming = vec3(0).toVar();
    const throughFan = vec3(0).toVar();
    const taken = float(0).toVar();
    const glinting = vec3(0).toVar();
    If(light.w.lessThan(0.5), () => {
        coming.assign(light.rgb.mul(spotShaft(shared, first, second, third, position, normal, way)));
    })
        .ElseIf(light.w.lessThan(1.5), () => {
            const lit = spotCone(shared, first, second, position, normal, way).toVar();
            coming.assign(light.rgb.mul(lit));
            // Wet with rain, the surface mirrors the lamp: a glint, drawn out into a shimmer by the rings.
            If(rainGloss.greaterThan(0).and(lit.greaterThan(0)), () => {
                const toLamp = worldToView(first.xyz.sub(position));
                const specular = BRDF_GGX({
                    lightDirection: toLamp,
                    f0: specularColorBlended,
                    f90: specularF90,
                    roughness,
                });
                glinting.assign(light.rgb.mul(rainGloss.mul(lit)).mul(nodeOf<'vec3'>(specular, 'The glint')));
            });
        })
        .ElseIf(light.w.lessThan(2.5), () => {
            coming.assign(spotPool(shared, first, second, light.rgb, position, normal, surfaceNormal, way));
        })
        .ElseIf(light.w.lessThan(3.5), () => {
            throughFan.assign(light.rgb.mul(spotFan(shared, first, second, third, position, normal, way, taken)));
        })
        .ElseIf(light.w.lessThan(4.5), () => {
            coming.assign(light.rgb.mul(spotFlood(shared, first, second, third, position, normal, way)));
        })
        .ElseIf(light.w.greaterThan(6.5), () => {
            coming.assign(light.rgb.mul(spotLustre(shared, first, second, third, position, normal, way)));
        })
        .ElseIf(light.w.greaterThan(5.5), () => {
            coming.assign(spotLava(shared, first, second.x, light.rgb, position, normal, way));
        })
        .Else(() => {
            coming.assign(light.rgb.mul(spotWindow(shared, first, second, third, position, normal, way)));
        });
    return { light: coming, throughFan, taken, glinting };
};

/**
 * The light of the spots near the player on a surface at world `position` facing world `normal`
 * (`surfaceNormal` without its bumps), four vectors a spot as `SpotLights` packs them: the third holds its
 * colour times its strength, and its kind in w (0 shaft, 1 cone, 2 pool, 3 fan, 4 flood, 5 window, 6 lava, 7 lustre, below 0 off).
 * `rainGloss` is how much rain has left the surface a mirror: the hooded lamps glint in it.
 */
export const gatherSpots = (
    shared: SharedUniforms,
    position: Node<'vec3'>,
    normal: Node<'vec3'>,
    surfaceNormal: Node<'vec3'>,
    rainGloss: Node<'float'>,
): SpotLight => {
    const irradiance = vec3(0).toVar();
    const fanLight = vec3(0).toVar();
    const fanShade = float(1).toVar();
    const glint = vec3(0).toVar();
    const left = spotsOver(shared, position.xz).toVar();
    namedLoop('spot', { start: 0, end: spotCount }, () => {
        If(left.equal(uint(0)), () => {
            Break();
        });
        const base = int(nodeOf<'uint'>(countTrailingZeros(left), 'The next spot'))
            .mul(4)
            .toVar();
        left.bitAndAssign(left.sub(uint(1)));
        const spot: SpotVectors = {
            first: shared.u_spots.element(base).toVar(),
            second: shared.u_spots.element(base.add(1)).toVar(),
            light: shared.u_spots.element(base.add(2)).toVar(),
            third: shared.u_spots.element(base.add(3)).toVar(),
        };
        // Light that says nothing of its way, as under a pool's own water, crosses no wall.
        const way: SpotWay = { from: position.toVar(), to: position.toVar(), margin: float(0.2).toVar() };
        const { light, throughFan, taken, glinting } = spotInTheOpen(shared, spot, way, {
            position,
            normal,
            surfaceNormal,
            rainGloss,
        });
        If(dot(light.add(throughFan), vec3(1)).add(taken).greaterThan(0), () => {
            const reached = spotReach(shared, way, normal).toVar();
            irradiance.addAssign(light.mul(reached));
            fanLight.addAssign(throughFan.mul(reached));
            fanShade.mulAssign(taken.mul(reached).oneMinus());
            glint.addAssign(glinting.mul(reached));
        });
    });
    return { irradiance, fanLight, fanShade, glint };
};
