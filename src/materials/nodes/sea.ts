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
import { smoothstep as step } from '../../shared/math';
import type { SharedUniforms } from '../sharedUniforms';
import { namedLoop } from './namedLoop';

/**
 * How light fares in the sea, per metre: `veils` is what it takes of the sight of a thing, which is lost in the water's own light.
 * The water ahead is looked through in `steps`, for the shafts of sun and the glow of lamps in it.
 */
export const seaLight = {
    veils: [0.2, 0.12, 0.13],
    steps: 5,
    /** How far the eye sees in it at most, in metres: past here there is only the water's own light. */
    sight: 70,
    /**
     * This is no tank: the surf stirs the bed up, so close in it is thick with silt and clears going out. `murk` is how
     * much of the veil there is near the shore and out by the lip, over these metres from the waterline, and `clouds`
     * how far that swings between a drift of silt and a clear lane in it.
     */
    murk: { ashore: 0.85, out: 0.5, from: 18, to: 92, clouds: 0.6 },
    /** Over how many metres either side of the lip the bed's own light is lost, and what is left past them. */
    gloom: { either: 33, left: 0.1 },
    /**
     * It is darker the way the bed falls away than back towards the shore: the light there, over how many metres either way of
     * the eye. So the way down always looks like the way down.
     */
    seaward: { either: 34, ashore: 1.18, out: 0.58 },
    /**
     * Below `under` metres the light goes only `share` as fast. No day reaches so far down, but an eye that has been
     * long in the dark still tells the bed from the water.
     */
    deep: { under: 17, share: 0.1 },
} as const;

/** How much of a thing's look the water may leave when it is no longer drawn: too little to tell from the water itself. */
const leastSeen = 0.08;

/**
 * How much murk hangs in water `share` as thick as usual, `out` metres from the waterline. It is nowhere clearer than out by
 * the lip, so nowhere is more of the bed in sight, and drawn, than there.
 */
export const murkIn = (out: number, share: number): number => {
    const { ashore, out: clear, from, to } = seaLight.murk;
    return Math.max(clear, (ashore + (clear - ashore) * step(from, to, out)) * share);
};

/** How far off anything can still be made out through so much `murk`, in metres. */
export const seenWithin = (murk: number): number => -Math.log(leastSeen) / (Math.min(...seaLight.veils) * murk);

/** The surge under the swell: radians a second and a metre, and how fast it is lost with depth, a metre. */
export const surge = { rate: 0.95, perMeter: 0.13, fades: 0.09 } as const;

const veils = vec3(...seaLight.veils);

/** What the sea leaves of the daylight `depth` metres down in it, by what a metre of the water there takes (`u_seaSwallows`). */
export const daylightLeft = (shared: SharedUniforms, depth: Node<'float'>): Node<'vec3'> => {
    const { under, share } = seaLight.deep;
    const down = clamp(depth, 0, under).add(max(depth.sub(under), 0).mul(share));
    return exp(shared.u_seaSwallows.mul(down).negate());
};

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
export const shafts = (shared: SharedUniforms, point: Node<'vec3'>): Node<'float'> => {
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
    const light = pow(clamp(gathered, 0, 1), 3)
        .mul(2)
        .add(0.72);
    // Under cloud the light comes from everywhere alike.
    return max(mix(1, light, shared.u_seaSky.x), 0);
};

/** How thick with silt the water is at a point, about 1: drifts of it, metres across, that roll by with the swell. */
const siltAt = (shared: SharedUniforms, point: Node<'vec3'>): Node<'float'> => {
    const time = shared.u_time;
    const drift = sin(
        point.x
            .mul(0.31)
            .add(sin(point.z.mul(0.23).add(time.mul(0.07))).mul(1.7))
            .add(time.mul(0.05)),
    )
        .add(
            sin(
                point.z
                    .mul(0.37)
                    .sub(time.mul(0.06))
                    .add(sin(point.x.mul(0.19).sub(point.y.mul(0.4))).mul(2.1)),
            ),
        )
        .mul(0.5);
    return drift.mul(seaLight.murk.clouds).add(1);
};

/** How much more of the sun comes towards the eye looking up at it than away from it. */
const towardsSun = (shared: SharedUniforms, direction: Node<'vec3'>): Node<'float'> => {
    // Bent at the surface, the sun stands higher seen from under it.
    const sun = normalize(shared.u_sunDirection.mul(vec3(0.75, 1, 0.75)).add(vec3(0, 0.35, 0)));
    return pow(max(dot(direction, sun), 0), 5)
        .mul(shared.u_seaSky.x.mul(1.35).add(0.25))
        .add(1);
};

/** How far the light in the water at a point is filled in by the bed's: about 1 over the shallows, less out to sea, and little over the abyss. */
const bedLight = (shared: SharedUniforms, point: Node<'vec3'>): Node<'float'> => {
    const { gloom, seaward } = seaLight;
    const { u_seaOutward, u_seaTide } = shared;
    const ahead = dot(point.xz.sub(cameraPosition.xz), u_seaOutward.xy).toVar();
    const falls = smoothstep(seaward.either * -1, seaward.either, ahead);
    const lip = smoothstep(gloom.either * -1, gloom.either, u_seaOutward.z.add(ahead).sub(u_seaTide.z));
    return mix(1, gloom.left, lip).mul(mix(seaward.ashore, seaward.out, falls));
};

/**
 * The sea's own light along a look of `reach` metres through it from the eye, and how much of what lies behind shows:
 * paler looking up, black looking down, and less of everything the deeper the eye is.
 */
const waterAhead = (
    shared: SharedUniforms,
    direction: Node<'vec3'>,
    reach: Node<'float'>,
    lampsAt: (point: Node<'vec3'>) => Node<'vec3'>,
): { light: Node<'vec3'>; left: Node<'vec3'> } => {
    const eyeDepth = max(shared.u_sea.x.sub(cameraPosition.y), 0).toVar();
    const light = vec3(0).toVar();
    const seen = min(reach, seaLight.sight).toVar();
    const left = vec3(1).toVar();
    // Rough down in the dark, where the swell's gathering no longer reaches.
    const gathering = exp(eyeDepth.mul(-0.1)).toVar();
    namedLoop('seaStep', { start: 0, end: seaLight.steps }, (i) => {
        // Each stretch is longer than the last: near the eye is most of what is seen of the water, and of a lamp in it.
        const stride = seen
            .mul(
                float(i)
                    .mul(2)
                    .add(1)
                    .div(seaLight.steps ** 2),
            )
            .toVar();
        const along = seen.mul(
            float(i)
                .mul(float(i).add(1))
                .add(0.5)
                .div(seaLight.steps ** 2),
        );
        const point = cameraPosition.add(direction.mul(along)).toVar();
        const down = max(shared.u_sea.x.sub(point.y), 0).toVar();
        const lit = shared.u_seaLight
            .mul(daylightLeft(shared, down))
            .mul(mix(1, shafts(shared, point), gathering))
            .toVar();
        lit.mulAssign(bedLight(shared, point));
        const stepLeft = exp(veils.mul(stride).mul(shared.u_seaSky.y).mul(siltAt(shared, point)).negate()).toVar();
        lit.addAssign(lampsAt(point));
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
    lampsAt: (point: Node<'vec3'>) => Node<'vec3'>,
): Node<'vec3'> => {
    const ray = position.sub(cameraPosition).toVar();
    const reach = length(ray).toVar();
    const { light, left } = waterAhead(shared, ray.div(max(reach, 1e-4)).toVar(), reach, lampsAt);
    return color.mul(left).add(light);
};

/**
 * The water one way from an eye under the sea, where nothing stands in it as far as it can see. `lampsAt` is the glow of
 * the lamps, as for {@link throughSea}: without it, whatever stands far off shows as a lit cut-out against the dark.
 */
export const seaWithoutEnd = (
    shared: SharedUniforms,
    direction: Node<'vec3'>,
    lampsAt: (point: Node<'vec3'>) => Node<'vec3'>,
): Node<'vec3'> => {
    // Looking up, only as far as the surface.
    const toSurface = max(shared.u_sea.x.sub(cameraPosition.y), 0).div(max(direction.y, 1e-3));
    return waterAhead(shared, direction, min(toSurface, seaLight.sight), lampsAt).light;
};

/**
 * How the swell carries everything in the water to and fro as it goes over, in metres along `x` and `z`: in towards the
 * shore and out again, slowly, further the harder it blows up there, and less the deeper it is. The CPU's half, for the eye, is `rock` in `sea/Ocean.ts`.
 */
export const surgeUnder = (shared: SharedUniforms, point: Node<'vec3'>): Node<'vec2'> => {
    const { u_seaOutward, u_sea, u_time } = shared;
    const along = dot(point.xz, u_seaOutward.xy).mul(surge.perMeter);
    const swing = sin(u_time.mul(surge.rate).add(along)).add(
        sin(u_time.mul(surge.rate * 0.61).add(along.mul(1.7))).mul(0.5),
    );
    return u_seaOutward.xy.mul(swing.mul(u_sea.w).mul(exp(max(u_sea.x.sub(point.y), 0).mul(-surge.fades))));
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

/** The world height over which the sea leaves everything dry. */
export const dryOver = (shared: SharedUniforms): Node<'float'> => shared.u_sea.x.add(shared.u_seaTide.x).add(0.6);

/**
 * How wet the sea leaves a point just out of it, from 0 to 1: soaked where the last wave ran, and drying over the
 * half metre above in an uneven line. `sea` as for {@link seaOver}.
 */
export const seaSoaked = (shared: SharedUniforms, position: Node<'vec3'>, sea: Node<'float'>): Node<'float'> => {
    const line = sin(position.x.mul(0.9).add(sin(position.z.mul(0.7)).mul(1.4)))
        .mul(0.06)
        .add(sin(position.z.mul(2.3).add(position.x.mul(1.7))).mul(0.025));
    // What the tide has bared stays wet.
    const over = position.y.sub(shared.u_sea.x).sub(shared.u_seaTide.x).add(line);
    return smoothstep(0.1, 0.42, over)
        .oneMinus()
        .mul(smoothstep(0.05, 0.3, sea))
        .mul(shared.u_sea.y);
};
