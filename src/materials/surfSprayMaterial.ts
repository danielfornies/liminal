import {
    cameraPosition,
    cameraProjectionMatrix,
    cameraViewMatrix,
    dot,
    exp,
    Fn,
    float,
    floor,
    fract,
    instanceIndex,
    length,
    max,
    mix,
    normalize,
    positionLocal,
    pow,
    select,
    smoothstep,
    uv,
    varying,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import { behindCrest, seaMotion, surgeAt } from '../rendering/sea/swell';
import { horizonAir } from '../rendering/skyAir';
import { hidden } from '../rendering/weather/particleMaterial';
import { sampleLightField } from './nodes/air';
import { leftByDark } from './nodes/followingDark';
import { chartAt } from './nodes/seaChart';
import { frothLight, nearVeil, seaVeil, tumbling } from './oceanMaterial';
import type { SharedUniforms } from './sharedUniforms';

/**
 * What the breakers throw up. A share of it (`thrown`) is water flung off a crest, which falls back within a second; the
 * rest is mist, which hangs over the surf and goes with the wind. Sizes are how wide each is in metres as it leaves the
 * water and as it goes, `lasts` seconds.
 */
export const surfSprayLook = {
    /** How far from the eye it is drawn, in metres. */
    reach: 58,
    /** How far out from the waterline it comes up, in metres. */
    out: [3, 25],
    thrown: { share: 0.62, size: [0.7, 1.9], lasts: 1.05, rises: 3.5, shows: 0.72 },
    mist: { size: [1.2, 4.4], lasts: 3.6, rises: 1.3, shows: 0.26 },
    /** How fast an ordinary wind carries the mist, in metres a second. */
    blown: 1.7,
} as const;

/** One of its own numbers for each quad, another each time it is thrown up again: from 0 to 1. */
const own = (step: number, turn: Node<'float'>): Node<'float'> =>
    fract(float(instanceIndex).add(1).mul(step).add(turn.mul(0.6180339)));

/**
 * The crest nearest in from `out` metres off the shore by a point, at so many `seconds`: the breaker is found again from
 * there, since its line bends.
 */
const crestBy = (shared: SharedUniforms, by: Node<'vec2'>, out: Node<'float'>, seconds: Node<'float'>) => {
    const { length: apart } = seaMotion.breakers;
    const shore = chartAt(shared, by);
    const from = by.sub(shore.outward.mul(shore.out.sub(out))).toVar();
    const there = chartAt(shared, from);
    const near = from.sub(there.outward.mul(behindCrest(from, there.atRest, seconds).mul(apart))).toVar();
    const sea = chartAt(shared, near);
    const outward = sea.outward.toVar();
    const past = behindCrest(near, sea.atRest, seconds).toVar();
    const at = near.sub(outward.mul(past.sub(select(past.greaterThan(0.5), 1, 0)).mul(apart))).toVar();
    const point = { depth: sea.depth.toVar(), out: sea.out.toVar(), atRest: sea.atRest.toVar(), outward };
    return { at, outward, surge: surgeAt(at, point, seconds, shared.u_sea.w) };
};

/** What a quad of spray sends the eye `distance` metres off along `ray`: lit as foam is, and lost in the same haze. */
const lightOn = (
    shared: SharedUniforms,
    middle: Node<'vec3'>,
    ray: Node<'vec3'>,
    distance: Node<'float'>,
    isMist: Node<'float'>,
): Node<'vec3'> => {
    const haze = horizonAir(shared, normalize(ray.xz.add(1e-4))).toVar();
    const veil = max(seaVeil(distance, haze.a), nearVeil(shared, distance, haze.a));
    // Mist before the sun shines with it.
    const shone = pow(max(dot(ray.div(distance), shared.u_sunDirection), 0), 6).mul(isMist.mul(0.5).add(0.25));
    const lit = frothLight(shared, middle.xz)
        .mul(1.4)
        .add(shared.u_hourSun.mul(shone).mul(0.35))
        .add(sampleLightField(shared, middle).rgb.mul(0.3));
    return mix(lit, haze.rgb, veil).mul(leftByDark(shared, middle.xz));
};

/** How much of a quad covers a point of it, `corner` from -1 to 1 across it, where the pattern reads `read`. */
const coverage = (corner: Node<'vec2'>, read: Node<'vec4'>, isMist: Node<'float'>): Node<'float'> => {
    const round = max(dot(corner, corner).oneMinus(), 0).toVar();
    // Flung water is whole at the crest it leaves, and parts into drops towards its top.
    const parted = corner.y.mul(0.26).add(corner.x.mul(corner.x).mul(0.12)).add(0.34);
    const drops = smoothstep(parted, parted.add(0.3), read.z.mul(0.42).add(read.w.mul(0.3)).add(read.x.mul(0.3)));
    const wisps = smoothstep(0.25, 0.85, read.y.mul(0.7).add(read.z.mul(0.35)));
    return mix(drops.mul(round.sqrt()), wisps.mul(round.mul(round)), isMist);
};

/**
 * Spray off the breakers near the eye, one instance of a quad each: every one finds its crest in the chart as it is thrown,
 * so it leaves the water where the foam tumbles, and costs the page nothing. Its fragments read one texture, once.
 */
export const createSurfSprayMaterial = (shared: SharedUniforms): MeshBasicNodeMaterial => {
    const { reach, out, thrown, mist, blown } = surfSprayLook;
    const { u_time, u_sea, u_weather, u_seaPattern } = shared;
    const material = new MeshBasicNodeMaterial({ name: 'surfSpray', transparent: true, depthWrite: false, fog: false });
    const light = varying(vec3(0), 'v_surfLight');
    const shows = varying(float(0), 'v_surfShows');
    /** Where on the pattern it is read, and whether it is mist, from 0 to 1. */
    const reads = varying(vec3(0), 'v_surfReads');
    material.vertexNode = Fn(() => {
        const still = float(0);
        const isMist = select(own(0.754877, still).lessThan(thrown.share), 0, 1).toVar();
        const lasts = mix(thrown.lasts, mist.lasts, isMist).mul(own(0.569841, still).mul(0.5).add(0.75)).toVar();
        const turns = u_time.div(lasts).add(own(0.328119, still)).toVar();
        const turn = floor(turns).mod(977).toVar();
        const life = fract(turns).toVar();
        const age = life.mul(lasts).toVar();
        const [a, b, c, d] = [0.819173, 0.671044, 0.5497, 0.45036].map((step) => own(step, turn).toVar());

        // The square it comes up in goes with the eye, and comes round on itself, so none of it moves with it.
        const box = reach * 2;
        const about = fract(vec2(a, b).sub(cameraPosition.xz.div(box)))
            .sub(0.5)
            .mul(box)
            .toVar();
        // Whatever is about to come round to the other side of it is gone by then.
        const within = smoothstep(reach * 0.88, reach, max(about.x.abs(), about.y.abs())).oneMinus();
        const since = u_time.sub(age).toVar();
        const { at, outward, surge } = crestBy(shared, cameraPosition.xz.add(about), mix(...out, d), since);
        const breaks = smoothstep(0.14, 0.5, surge.rise).toVar();
        // On a quiet day the breakers only fold over, and little leaves them.
        const gusts = mix(0.5, 1.4, smoothstep(0.7, 1.5, u_sea.w)).toVar();
        const force = breaks.mul(gusts).toVar();
        const isThrown = breaks
            .mul(gusts.div(1.4))
            .mul(tumbling(shared, at, since).mul(0.85).add(0.15))
            .greaterThan(c);

        const slowed = exp(age.mul(-1.5)).oneMinus().div(1.5).toVar();
        const runs = seaMotion.breakers.length / seaMotion.breakers.seconds;
        const upward = mix(
            age.mul(thrown.rises).mul(d.mul(0.6).add(0.6)).sub(age.mul(age).mul(4.4)),
            slowed.mul(mist.rises).mul(d.mul(0.8).add(0.5)),
            isMist,
        );
        const carried = u_weather.xy
            .mul(u_weather.w.mul(blown))
            .mul(mix(age.mul(0.35), age.sub(slowed).add(0.1), isMist));
        const size = mix(
            mix(thrown.size[0], thrown.size[1], life.sqrt()),
            mix(mist.size[0], mist.size[1], life),
            isMist,
        )
            .mul(d.mul(0.6).add(0.7))
            .mul(force.mul(0.5).add(0.5))
            .toVar();
        const spot = at.sub(outward.mul(runs).mul(slowed)).add(carried);
        const height = u_sea.x.add(surge.height).add(upward.mul(force)).add(size.mul(0.12));
        const middle = vec3(spot.x, height, spot.y).toVar();
        const ray = middle.sub(cameraPosition).toVar();
        const distance = length(ray).toVar();

        light.assign(lightOn(shared, middle, ray, distance, isMist));
        shows.assign(
            mix(thrown.shows, mist.shows, isMist)
                .mul(smoothstep(0, mix(0.1, 0.25, isMist), life))
                .mul(smoothstep(mix(0.45, 0.3, isMist), 1, life).oneMinus())
                .mul(smoothstep(reach * 0.7, reach * 0.98, distance).oneMinus())
                .mul(smoothstep(0.7, mix(2, 4.5, isMist), distance))
                .mul(force.min(1).mul(0.6).add(0.4))
                .mul(within)
                .mul(u_sea.y),
        );
        const corner = positionLocal.xy;
        reads.assign(
            vec3(
                corner
                    .mul(mix(0.44, 0.12, isMist))
                    .add(vec2(a.add(c), b.add(d)).mul(3))
                    .sub(vec2(0, age.mul(mix(0.1, 0.02, isMist)))),
                isMist,
            ),
        );
        const view = cameraViewMatrix.mul(vec4(middle, 1)).toVar();
        const wide = vec2(size, size.mul(mix(0.95, 0.72, isMist))).mul(0.5);
        const clip = cameraProjectionMatrix.mul(vec4(view.xy.add(corner.mul(wide)), view.zw));
        return select(isThrown.and(shows.greaterThan(0.004)), clip, hidden);
    })();
    material.colorNode = Fn(() => {
        const read = u_seaPattern.sample(reads.xy).toVar();
        return vec4(light, shows.mul(coverage(uv().mul(2).sub(1).toVar(), read, reads.z)));
    })();
    return material;
};
