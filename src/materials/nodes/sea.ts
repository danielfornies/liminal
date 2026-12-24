import {
    cameraPosition,
    clamp,
    cos,
    dot,
    exp,
    Fn,
    float,
    If,
    length,
    max,
    min,
    mix,
    normalize,
    pow,
    sin,
    smoothstep,
    vec2,
    vec3,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../sharedUniforms';
import { namedLoop } from './namedLoop';

/**
 * How light fares in the sea, per metre: `swallows` is what the water takes of the daylight coming down, red first, so
 * colour goes and then light; `veils` what it takes of the sight of a thing, which is lost in the water's own light.
 * The water ahead is looked through in `steps`, for the shafts of sun and the glow of lamps in it.
 */
export const seaLight = {
    swallows: [0.3, 0.125, 0.105],
    veils: [0.13, 0.066, 0.06],
    steps: 5,
    /** How far the eye sees in it at most, in metres: past here there is only the water's own light. */
    sight: 70,
    /** Metres out from the waterline over which the bed's own light is lost, and what is left past them. */
    gloom: { from: 62, to: 128, left: 0.1 },
} as const;

const swallows = vec3(...seaLight.swallows);
const veils = vec3(...seaLight.veils);

/** What the sea leaves of the daylight `depth` metres down in it. */
export const daylightLeft = (depth: Node<'float'>): Node<'vec3'> => exp(swallows.mul(max(depth, 0)).negate());

/**
 * How many metres of sea lie over a point, where the place is the sea's (`sea` from 0 to 1, as the atmosphere map has
 * it): 0 out of the water. A room beside the sea whose floor lies lower stays dry.
 */
export const seaOver = (shared: SharedUniforms, height: Node<'float'>, sea: Node<'float'>): Node<'float'> =>
    max(shared.u_sea.x.sub(height), 0)
        .mul(smoothstep(0.05, 0.3, sea))
        .mul(shared.u_sea.y);

/**
 * The sunlight in the water at a point, about 1: the swell overhead gathers it into shafts that lean with the sun and
 * drift, and break up as they go down.
 */
const shafts = (shared: SharedUniforms, point: Node<'vec3'>): Node<'float'> => {
    const { u_sunDirection, u_time } = shared;
    const lean = u_sunDirection.xz.div(max(u_sunDirection.y, 0.35));
    const at = point.xz.add(lean.mul(shared.u_sea.x.sub(point.y))).toVar();
    const bent = at
        .add(vec2(sin(at.y.mul(0.43).add(u_time.mul(0.31))), cos(at.x.mul(0.37).sub(u_time.mul(0.23)))).mul(1.3))
        .toVar();
    const gathered = sin(bent.x.mul(0.83).add(bent.y.mul(0.51)))
        .add(sin(bent.y.mul(1.21).sub(bent.x.mul(0.62)).add(u_time.mul(0.2))))
        .add(sin(bent.x.mul(1.9).add(bent.y.mul(1.3)).sub(u_time.mul(0.35))).mul(0.6))
        .mul(0.19)
        .add(0.5);
    return pow(clamp(gathered, 0, 1), 3)
        .mul(4)
        .add(0.45);
};

/** How much more of the sun comes towards the eye looking up at it than away from it. */
const towardsSun = (shared: SharedUniforms, direction: Node<'vec3'>): Node<'float'> => {
    // Bent at the surface, the sun stands higher seen from under it.
    const sun = normalize(shared.u_sunDirection.mul(vec3(0.75, 1, 0.75)).add(vec3(0, 0.35, 0)));
    return pow(max(dot(direction, sun), 0), 5)
        .mul(1.6)
        .add(1);
};

/** How far the light in the water at a point is filled in by the bed's, from 1 over the shallows to little over the abyss. */
const bedLight = (shared: SharedUniforms, point: Node<'vec3'>): Node<'float'> => {
    const { from, to, left } = seaLight.gloom;
    const { u_seaOutward } = shared;
    const out = u_seaOutward.z.add(dot(point.xz.sub(cameraPosition.xz), u_seaOutward.xy));
    return mix(1, left, smoothstep(from, to, out));
};

/**
 * The sea's own light along a look of `reach` metres through it from the eye, and how much of what lies behind shows:
 * paler looking up, black looking down, and less of everything the deeper the eye is.
 */
const waterAhead = (
    shared: SharedUniforms,
    direction: Node<'vec3'>,
    reach: Node<'float'>,
    lampsAt: ((point: Node<'vec3'>) => Node<'vec3'>) | null,
): { light: Node<'vec3'>; left: Node<'vec3'> } => {
    const eyeDepth = max(shared.u_sea.x.sub(cameraPosition.y), 0).toVar();
    const light = vec3(0).toVar();
    const seen = min(reach, seaLight.sight).toVar();
    const left = vec3(1).toVar();
    const stride = seen.div(seaLight.steps).toVar();
    const stepLeft = exp(veils.mul(stride).negate()).toVar();
    // Rough down in the dark, where the swell's gathering no longer reaches.
    const gathering = exp(eyeDepth.mul(-0.09)).toVar();
    namedLoop('seaStep', { start: 0, end: seaLight.steps }, (i) => {
        const point = cameraPosition.add(direction.mul(stride.mul(float(i).add(0.5)))).toVar();
        const down = max(shared.u_sea.x.sub(point.y), 0).toVar();
        const lit = shared.u_seaLight
            .mul(daylightLeft(down))
            .mul(mix(1, shafts(shared, point), gathering))
            .toVar();
        lit.mulAssign(bedLight(shared, point));
        if (lampsAt) lit.addAssign(lampsAt(point));
        light.addAssign(left.mul(stepLeft.oneMinus()).mul(lit));
        left.mulAssign(stepLeft);
    });
    return { light: light.mul(towardsSun(shared, direction)).toVar(), left };
};

/** What the eye under the sea sees of something `color` at `position`, through the water between. */
export const throughSea = (
    shared: SharedUniforms,
    color: Node<'vec3'>,
    position: Node<'vec3'>,
    lampsAt: ((point: Node<'vec3'>) => Node<'vec3'>) | null = null,
): Node<'vec3'> => {
    const ray = position.sub(cameraPosition).toVar();
    const reach = length(ray).toVar();
    const { light, left } = waterAhead(shared, ray.div(max(reach, 1e-4)).toVar(), reach, lampsAt);
    return color.mul(left).add(light);
};

/** The water one way from an eye under the sea, where nothing stands in it as far as it can see. */
export const seaWithoutEnd = (shared: SharedUniforms, direction: Node<'vec3'>): Node<'vec3'> => {
    // Looking up, only as far as the surface.
    const toSurface = max(shared.u_sea.x.sub(cameraPosition.y), 0).div(max(direction.y, 1e-3));
    return waterAhead(shared, direction, min(toSurface, seaLight.sight), null).light;
};

/** Whether the eye is under the sea. */
export const isEyeUnderSea = (shared: SharedUniforms): Node<'bool'> => shared.u_sea.z.greaterThan(0.5);

/** `drowned` where the eye is under the sea, or else `dry`, working out only the one that is seen. */
export const underSeaOr = (
    shared: SharedUniforms,
    drowned: () => Node<'vec3'>,
    dry: () => Node<'vec3'>,
): Node<'vec3'> =>
    Fn(() => {
        const seen = vec3(0).toVar();
        If(isEyeUnderSea(shared), () => {
            seen.assign(drowned());
        }).Else(() => {
            seen.assign(dry());
        });
        return seen;
    })();

/**
 * How wet the sea leaves a point just out of it, from 0 to 1: soaked where the last wave ran, and drying over the
 * half metre above in an uneven line. `sea` as for {@link seaOver}.
 */
export const seaSoaked = (shared: SharedUniforms, position: Node<'vec3'>, sea: Node<'float'>): Node<'float'> => {
    const line = sin(position.x.mul(0.9).add(sin(position.z.mul(0.7)).mul(1.4)))
        .mul(0.06)
        .add(sin(position.z.mul(2.3).add(position.x.mul(1.7))).mul(0.025));
    const over = position.y.sub(shared.u_sea.x).add(line);
    return smoothstep(0.1, 0.42, over)
        .oneMinus()
        .mul(smoothstep(0.05, 0.3, sea))
        .mul(shared.u_sea.y);
};
