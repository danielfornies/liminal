import { BackSide, Mesh, PerspectiveCamera, type Scene, SphereGeometry } from 'three';
import {
    Break,
    cameraPosition,
    clamp,
    dot,
    exp,
    Fn,
    float,
    floor,
    If,
    Loop,
    length,
    max,
    min,
    mix,
    normalize,
    positionLocal,
    pow,
    select,
    sin,
    smoothstep,
    varying,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import { lampsInSea, openAt, sampleLightField } from '../materials/nodes/air';
import { leftByDark } from '../materials/nodes/followingDark';
import { namedLoop } from '../materials/nodes/namedLoop';
import { isEyeUnderSea, seaWithoutEnd } from '../materials/nodes/sea';
import { throughSmog } from '../materials/nodes/smog';
import { solidHash } from '../materials/nodes/solidPattern';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { skyOpacity } from './CloudSea';
import { cityBeyond } from './cityBeyond';
import { afterglow, glowInHaze, litFromBeneath, lowSun, raysOver, wispsOver } from './eveningSky';
import { farHillsOver } from './farHills';
import { partedLight } from './prism';
import { clearnessOf, skyAir } from './skyAir';
import { skyNoise } from './skyNoise';
import { type LookingOut, structureBeyond, wellAt } from './structureBeyond';
import { boltIn } from './weather/bolts';
import { frontOver } from './weather/fronts';
import { thunderheadsIn } from './weather/Thunderheads';
import { lampsInMist, lightningColor, lightningInSky, throughHaze, towardStrike } from './weather/weatherAir';

/**
 * Metres the sky's air is read out to: about where every place's haze has closed in. The dome itself is
 * drawn just inside the far plane.
 */
const skyDistance = 120;
/** How far out along a ray, in metres, the sky goes dark with the room the dark that follows has taken. */
const darkenedFrom = 30;
/** How far out the sky's own colour is read, in metres: further, and the sky of a place a little to one side stands in a column. */
const zenithReach = 90;
/** Height of the cloud deck in metres: where a ray upward meets the sky of the place beneath it. */
const cloudDeck = 70;
/**
 * The moon: how wide it is across half its disc, in radians, larger than life; where on it the sun falls from, so it is
 * a few days short of full; and how brightly it and the halo round it shine.
 */
const moonLook = { radius: 0.036, sunFrom: [0.62, 0.3, 0.72], shines: 1.5, halo: 0.05 } as const;
/**
 * The sun on the horizon: how much bigger the square of its breadth is than by day, how flat it lies, the colour of its
 * crown and its foot over its own light, and how brightly it shines.
 */
const sunLook = { swells: 3.4, flat: 0.5, crown: [1.1, 0.95, 0.5], foot: [1.1, 0.42, 0.16], shines: 7 } as const;
/** How much of a sun on the horizon shows before the haze rather than through it. */
const burnsThrough = 0.6;
/** The sun of a place whose own time is night is fainter than this, from none to all of it taken for the moon. */
const faintSun = { from: 0.65, to: 0.35 } as const;
/** Stretches the haze before the sky is marched through, and how many of the first are near enough for lamps to light. */
const skyHazeSteps = 6;
const lampsWithin = 2;

/** The point turned by the cloud octaves' rotation, a little under 37 degrees. */
const turn = (p: Node<'vec2'>): Node<'vec2'> => vec2(p.x.mul(0.8).add(p.y.mul(0.6)), p.x.mul(-0.6).add(p.y.mul(0.8)));
/** The slide turned on for the next octave, by 120 degrees. */
const veer = (p: Node<'vec2'>): Node<'vec2'> =>
    vec2(p.x.mul(-0.5).sub(p.y.mul(0.866)), p.x.mul(0.866).sub(p.y.mul(0.5)));

/**
 * Billowing noise from 0 to 1 that reshapes as `churn` grows: every octave above the first slides its own way by
 * `churn`, so the billows part, merge and reform rather than only sliding past.
 */
const cloudNoise = Fn(([point, churn]: [Node<'vec2'>, Node<'float'>]) => {
    const p = vec2(point).toVar();
    const sum = skyNoise(p).mul(0.5).toVar();
    const amplitude = float(0.25).toVar();
    const slide = vec2(churn, 0).toVar();
    Loop(4, () => {
        p.assign(turn(p).mul(2.03).add(17.1));
        slide.assign(veer(slide).mul(2.03));
        sum.addAssign(amplitude.mul(skyNoise(p.add(slide))));
        amplitude.mulAssign(0.5);
    });
    return sum.div(0.96875);
});

/** Stars as soft points, one at most in each cell of a grid around the eye. */
const starField = Fn(
    ([direction, time]: [Node<'vec3'>, Node<'float'>]) => {
        const scaled = direction.mul(260).toVar();
        const cell = floor(scaled).toVar();
        const chance = solidHash(cell).toVar();
        const star = float(0).toVar();
        If(chance.greaterThanEqual(0.965), () => {
            const jitter = vec3(solidHash(cell.add(3.1)), solidHash(cell.add(7.7)), solidHash(cell.add(1.9)));
            const centre = cell.add(0.5).add(jitter.sub(0.5).mul(0.6));
            const point = smoothstep(0.32, 0, length(scaled.sub(centre)));
            const twinkle = sin(time.mul(2.3).add(chance.mul(400)))
                .mul(0.4)
                .add(0.6);
            star.assign(point.mul(twinkle).mul(solidHash(cell.add(5.3)).mul(0.6).add(0.4)));
        });
        return star;
    },
    { direction: 'vec3', time: 'float', return: 'float' },
);

/** The sky one way from the eye, as its air sets it: see {@link skyColour}. */
type SkyView = {
    direction: Node<'vec3'>;
    up: Node<'float'>;
    height: Node<'float'>;
    zenith: Node<'vec4'>;
    haze: Node<'vec4'>;
    /** How overcast it is, from 0 to 1. */
    cover: Node<'float'>;
    /** How clear the air is: in thin haze, as over the desert, it hugs the ground and the sky overhead is blue. */
    clearness: Node<'float'>;
    /** The sun's colour and how strongly it shines, tamed so a desert noon and a moonlit street both read. */
    sunLight: Node<'vec3'>;
    sunStrength: Node<'float'>;
    toSun: Node<'float'>;
    /** How far what shines there is the moon rather than the sun, from 0 to 1. */
    moon: Node<'float'>;
    lightning: Node<'vec3'>;
    /** How bright the auroras hang over the eye, from 0 to 1: the blood red one, and the far north's. */
    aurora: Node<'float'>;
    polarAurora: Node<'float'>;
};

const skyViewOf = (shared: SharedUniforms, look: Node<'vec3'>): SkyView => {
    const direction = look.toVar();
    const up = direction.y.toVar();
    const height = max(up, 0).toVar();
    // The air of the place beneath where the ray meets the cloud deck, and of the far horizon.
    const reach = min(float(cloudDeck).div(max(height, 0.08)), zenithReach);
    const beneath = cameraPosition.xz.add(direction.xz.mul(reach)).toVar();
    const sunAndClouds = skyAir(shared, beneath, 2).toVar();
    const haze = skyAir(shared, cameraPosition.xz.add(direction.xz.mul(skyDistance * 0.5)), 0).toVar();
    const sunPower = max(max(sunAndClouds.r, sunAndClouds.g), sunAndClouds.b).toVar();
    const sunStrength = sunPower.div(sunPower.add(2)).toVar();
    // What a place's sun is before the hour and the weather take of it says whether its own time is night.
    const { u_hourSun, u_weatherAir, u_moon } = shared;
    const left = max(max(u_hourSun.x, u_hourSun.y), u_hourSun.z).mul(u_weatherAir.y);
    const ownSun = sunPower.div(max(left, 1e-3));
    const ownNight = smoothstep(faintSun.to, faintSun.from, ownSun)
        .oneMinus()
        .mul(smoothstep(0, 0.08, ownSun));
    const auroras = skyAir(shared, cameraPosition.xz, 4).toVar();
    return {
        direction,
        up,
        height,
        zenith: skyAir(shared, beneath, 1).toVar(),
        haze,
        cover: clamp(sunAndClouds.a, 0, 1).toVar(),
        clearness: clearnessOf(haze).toVar(),
        sunLight: sunAndClouds.rgb.div(max(sunPower, 1e-4)).mul(sunStrength).toVar(),
        sunStrength,
        toSun: max(dot(direction, normalize(shared.u_sunDirection)), 0).toVar(),
        moon: max(u_moon, ownNight).toVar(),
        lightning: lightningInSky(shared, direction).toVar(),
        aurora: auroras.r,
        polarAurora: auroras.g.mul(shared.u_polarAurora).toVar(),
    };
};

/**
 * One sheet of the aurora's curtains, where the ray meets it at `sheet`: `x` how bright its folds hang there, and
 * `y` how near their hems, the lower, brighter edges. The folds are carried about by a slow noise that is itself
 * carried by another, so they part, double back and close again as they go.
 */
const auroraSheet = Fn(([sheet, time]: [Node<'vec2'>, Node<'float'>]) => {
    const slow = vec2(
        skyNoise(sheet.mul(0.16).add(vec2(time.mul(0.021), 40.3))),
        skyNoise(sheet.mul(0.16).add(vec2(12.7, time.mul(-0.026)))),
    )
        .sub(0.5)
        .mul(5)
        .toVar();
    const writhe = skyNoise(
        sheet
            .mul(0.34)
            .add(slow)
            .add(vec2(time.mul(-0.045), time.mul(0.034))),
    )
        .sub(0.5)
        .toVar();
    const fold = sheet.y.add(slow.y).add(writhe.mul(4.2)).toVar();
    const band = sin(fold.mul(1.05)).mul(0.5).add(0.5).toVar();
    // Whole curtains kindle and die away along their length.
    const kindled = smoothstep(0.25, 0.7, skyNoise(sheet.mul(0.2).add(slow.mul(0.5)).add(time.mul(0.03))));
    const shimmer = skyNoise(vec2(sheet.x.mul(4.5).add(fold.mul(1.7)).add(slow.x.mul(3)), time.mul(0.55)));
    const rays = shimmer.mul(shimmer).mul(1.1).add(0.22);
    const hem = pow(band, 20);
    return vec2(pow(band, 4).mul(rays).add(hem.mul(0.55)).mul(kindled), hem);
});

/**
 * An aurora: two sheets of curtains, one high over the other, folding across the sky and reshaping as they go,
 * rays shimmering up through them. Over hell on earth it is the red of blood, wandering between crimson, ember and
 * a bruised violet; in the far north green, its hems nearly white, its veils going to violet and rose. Nothing
 * where the place has none.
 */
const auroraOver = (shared: SharedUniforms, view: SkyView): Node<'vec3'> => {
    const { up, height, direction, aurora, polarAurora } = view;
    const brightest = max(aurora, polarAurora).toVar();
    const glow = vec3(0).toVar();
    If(brightest.greaterThan(0.002).and(up.greaterThan(0.02)), () => {
        const time = shared.u_time;
        // Where the ray meets a sheet high above, so the curtains close in towards the horizon.
        const sheet = direction.xz.div(height.add(0.12)).mul(2.5).toVar();
        const near = auroraSheet(sheet, time).toVar();
        const far = auroraSheet(vec2(sheet.y, sheet.x.negate()).mul(0.62).add(71.3), time.mul(0.7).add(90)).toVar();
        const wander = skyNoise(sheet.mul(0.12).add(vec2(time.mul(0.018), time.mul(-0.013)))).toVar();
        const polar = polarAurora.greaterThan(aurora);
        const violet = smoothstep(0.4, 0.75, wander).toVar();
        const veil = select(
            polar,
            mix(vec3(0.02, 0.4, 0.2), vec3(0.24, 0.08, 0.42), violet),
            mix(vec3(0.5, 0.0, 0.05), vec3(0.34, 0.01, 0.42), violet),
        ).toVar();
        const edge = select(
            polar,
            mix(vec3(0.3, 1.0, 0.5), vec3(0.16, 0.9, 0.62), violet),
            mix(vec3(1.0, 0.3, 0.05), vec3(1.0, 0.06, 0.05), smoothstep(0.2, 0.5, wander)),
        );
        glow.assign(
            mix(veil, edge, near.y)
                .mul(near.x)
                .add(veil.mul(far.x).mul(0.55))
                .mul(smoothstep(0.04, 0.3, up))
                .mul(brightest)
                .mul(3.6),
        );
    });
    return glow;
};

/**
 * The moon in the sky, its seas grey on it and one side of it in the dark, in a faint halo; `w` is how far it hides what
 * lies behind. It takes a little of the colour of the light it gives, so it is red over hell on earth.
 */
const moonOver = (shared: SharedUniforms, { direction, sunLight, sunStrength, toSun, moon }: SkyView): Node<'vec4'> => {
    const { radius, sunFrom, shines, halo } = moonLook;
    const seen = vec4(0).toVar();
    If(moon.greaterThan(0.002).and(toSun.greaterThan(0.9)), () => {
        const tint = mix(vec3(0.95, 0.96, 1), sunLight.div(max(sunStrength, 1e-4)), 0.45).toVar();
        const towards = normalize(shared.u_sunDirection).toVar();
        const right = normalize(vec3(towards.z.negate(), 0, towards.x)).toVar();
        const over = vec3(
            right.y.mul(towards.z).sub(right.z.mul(towards.y)),
            right.z.mul(towards.x).sub(right.x.mul(towards.z)),
            right.x.mul(towards.y).sub(right.y.mul(towards.x)),
        );
        const on = vec2(dot(direction, right), dot(direction, over)).div(radius).toVar();
        const out = length(on).toVar();
        const facing = max(out.mul(out).oneMinus(), 0).sqrt();
        const lit = smoothstep(-0.05, 0.5, dot(vec3(on, facing), normalize(vec3(...sunFrom))));
        const seas = smoothstep(0.44, 0.62, cloudNoise(turn(on).mul(1.1).add(21.4), 0)).toVar();
        const rough = skyNoise(on.mul(11).add(133.1)).mul(0.14).add(0.93);
        const disc = smoothstep(0.95, 1.02, out).oneMinus();
        const glow = exp(max(out.sub(1), 0).mul(-0.45))
            .mul(halo)
            .mul(disc.oneMinus());
        seen.assign(
            vec4(
                tint.mul(
                    lit.mul(0.985).add(0.015).mul(seas.mul(-0.5).add(1)).mul(rough).mul(shines).mul(disc).add(glow),
                ),
                disc,
            ).mul(moon),
        );
    });
    return seen;
};

/**
 * The sun itself: small and white by day; low down it swells, sinks a little flat, and burns from gold at its crown to red
 * at its foot, in a glow that fills that part of the sky.
 */
const sunOver = (shared: SharedUniforms, { up, sunLight, toSun, moon }: SkyView): Node<'vec3'> => {
    const low = lowSun(shared).toVar();
    const { swells, flat, crown, foot, shines } = sunLook;
    const rises = up.sub(shared.u_sunDirection.y).toVar();
    // Off the middle of the sun, by the square of the angle, with its height counted for more as it flattens.
    const off = toSun.oneMinus().mul(2).add(rises.mul(rises).mul(low).mul(flat));
    const [edge, rim] = [mix(0.0003, 0.0003 * swells, low), mix(0.0009, 0.00036 * swells, low)];
    const disc = smoothstep(edge, rim, off).oneMinus();
    const height = clamp(rises.div(0.03).add(0.5), 0, 1);
    const colour = mix(vec3(1), mix(vec3(...foot), vec3(...crown), height), low);
    const glow = pow(toSun, 220).mul(0.55).add(pow(toSun, 1400).mul(0.9)).mul(low);
    return sunLight
        .mul(colour)
        .mul(disc.mul(mix(5, shines, low)).add(glow))
        .mul(moon.oneMinus());
};

/**
 * Clear sky: the zenith overhead, paling into the haze towards the horizon, brightest near the sun; then stars,
 * the sun or the moon, and the aurora where there is one.
 */
const clearSky = (shared: SharedUniforms, view: SkyView): Node<'vec3'> => {
    const { direction, up, height, zenith, haze, cover, clearness, sunLight, toSun } = view;
    const toZenith = exp(height.negate().mul(clearness.mul(3).add(3.2))).oneMinus();
    const horizonColor = mix(haze.rgb, haze.rgb.add(zenith.rgb.mul(0.35)), 0.5);
    const sky = mix(horizonColor, zenith.rgb, toZenith).add(afterglow(shared, direction)).toVar();
    sky.addAssign(sunLight.mul(pow(toSun, 4).mul(0.12).add(pow(toSun, 48).mul(0.35))).mul(cover.mul(0.5).oneMinus()));
    // Stars and the disc of the sun or the moon, before the clouds pass in front.
    const moonThere = moonOver(shared, view).toVar();
    const stars = starField(direction, shared.u_time)
        .mul(zenith.a)
        .mul(1.6)
        .mul(smoothstep(0.06, 0.35, up))
        .mul(moonThere.w.oneMinus());
    sky.addAssign(vec3(0.9, 0.93, 1).mul(stars));
    sky.addAssign(sunOver(shared, view));
    sky.addAssign(moonThere.xyz);
    sky.addAssign(auroraOver(shared, view));
    return sky;
};

/**
 * Clouds on a deck overhead, carried along by the wind and shifting a little as the eye moves beneath. Their
 * wisps run a little ahead of their bodies, and whole banks slowly swell and thin away.
 */
const cloudsOver = (shared: SharedUniforms, view: SkyView, sky: Node<'vec3'>): Node<'vec3'> => {
    const { u_cloudDrift } = shared;
    const { direction, up, height, zenith, haze, cover, sunLight, toSun, lightning } = view;
    const deck = direction.xz
        .div(height.add(0.1))
        .mul(1.6)
        .add(cameraPosition.xz.mul(0.004))
        .sub(u_cloudDrift.xy)
        .toVar();
    const churn = u_cloudDrift.z.toVar();
    // Each part of the deck is drawn out its own way, and the way it is drawn wanders.
    const drawn = deck.mul(0.55).toVar();
    deck.addAssign(
        vec2(skyNoise(drawn.add(vec2(churn, 5.2))), skyNoise(drawn.add(vec2(19.1, churn.negate()))))
            .sub(0.5)
            .mul(0.9),
    );
    const shape = cloudNoise(deck, churn);
    const detail = cloudNoise(deck.sub(u_cloudDrift.xy.mul(0.15)).mul(2.7).add(4.3), churn.mul(3));
    const swell = skyNoise(
        deck
            .mul(0.35)
            .add(vec2(churn.mul(0.3), churn.mul(-0.2)))
            .add(31.7),
    );
    const billow = shape.mul(0.75).add(detail.mul(0.25)).add(swell.sub(0.5).mul(0.2)).toVar();
    const threshold = mix(0.78, 0.18, cover).toVar();
    // A heavy sky is overcast between its billows too, though its billows still show.
    const cloud = mix(smoothstep(threshold, threshold.add(0.32), billow), 1, cover.mul(cover).mul(cover).mul(0.35))
        .mul(smoothstep(-0.02, 0.12, up))
        .mul(smoothstep(0, 0.15, cover))
        .toVar();
    // Cloud is lit by the sky around it, the haze below (a city's glow at night), the sun behind it and the
    // lightning in it: pale where it is thin, darker in its thick bellies, silver at its edges towards the sun.
    const ambient = zenith.rgb
        .mul(0.55)
        .add(haze.rgb.mul(0.75))
        .add(lightning.mul(0.8))
        .add(litFromBeneath(shared, direction).mul(0.35))
        .toVar();
    const thickness = smoothstep(0.35, 1, billow).toVar();
    // Under a storm the bellies hang low and nearly black, and tatters of paler cloud show between them.
    const brooding = smoothstep(0.62, 1, shared.u_weatherHaze.a).toVar();
    const lit = ambient
        .add(sunLight.mul(pow(toSun, 3).mul(0.45).add(0.25)))
        .add(litFromBeneath(shared, direction).mul(0.75));
    const cloudColor = mix(
        lit.mul(brooding.mul(-0.3).add(1.25)),
        ambient.mul(brooding.mul(-0.29).add(0.45)),
        mix(thickness.mul(0.85), smoothstep(0.32, 0.62, billow), brooding),
    ).add(sunLight.mul(pow(toSun, 12)).mul(thickness.oneMinus()).mul(0.8));
    return mix(sky, cloudColor, cloud);
};

/**
 * The storm clouds towering over the horizon before the clear `sky`, and in `a` how far they hide it. The sun, or the
 * moon, lights their heaped sides and the sky their hollows, they pale a little into the air so far off, and lightning
 * lights them from within, round where it goes.
 */
const thunderheadsOver = (shared: SharedUniforms, view: SkyView, sky: Node<'vec3'>): Node<'vec4'> => {
    const { direction, up, height, zenith, haze, sunLight, toSun } = view;
    const seen = vec4(sky, 0).toVar();
    const { x: amount } = shared.u_thunder;
    If(amount.greaterThan(0.002).and(up.greaterThan(-0.05)), () => {
        // Their edges fray finer than the picture they are drawn in.
        const fine = direction.xz.div(height.add(0.35)).mul(42).toVar();
        const frays = vec3(skyNoise(fine), skyNoise(fine.mul(1.7).add(9.2)), skyNoise(fine.add(31.4))).sub(0.5);
        const cloud = thunderheadsIn(shared, normalize(direction.add(frays.mul(0.007)))).toVar();
        const shows = smoothstep(0, 0.4, amount).toVar();
        const skylight = zenith.rgb.mul(0.38).add(haze.rgb.mul(0.24)).add(afterglow(shared, direction).mul(0.7));
        const facing = pow(toSun, 6).mul(0.5).add(1);
        const flash = towardStrike(shared, direction).toVar();
        // Wide rather than bright, or the glow drowns the creases it shows and the bolt before them.
        const within = pow(flash, 60).mul(0.85).add(pow(flash, 9).mul(0.55)).mul(shared.u_weatherFlash.w);
        const creased = cloud.b.mul(cloud.b).div(max(cloud.a, 0.05)).mul(1.7);
        const lit = sunLight
            .mul(cloud.r)
            .mul(facing)
            .mul(1.35)
            .add(skylight.mul(cloud.g))
            .add(lightningColor.mul(creased).mul(within));
        const paled = mix(lit, haze.rgb.mul(cloud.a), exp(height.mul(-4)).mul(0.27));
        seen.assign(vec4(sky.mul(cloud.a.mul(shows).oneMinus()).add(paled.mul(shows)), cloud.a.mul(shows)));
    });
    return seen;
};

/**
 * The haze between the eye and the sky, marched through the places the ray crosses, thinning with height so the
 * zenith shows overhead. Under a cloud deck the haze lies low, as fog does beneath an overcast, so the clouds
 * above it still show; thin haze lies lower still. How low goes by the air the eye is in, one way for the whole sky: read
 * out along each ray, it changes within a few degrees where a clear place meets a dull one, and draws an edge up the sky.
 */
const hazeBefore = (shared: SharedUniforms, view: SkyView, sky: Node<'vec3'>): Node<'vec3'> => {
    const { direction, lightning } = view;
    const stepLength = skyDistance / skyHazeSteps;
    const evening = afterglow(shared, direction).mul(glowInHaze).toVar();
    const opticalDepth = float(0).toVar();
    const transmittance = float(1).toVar();
    const scattered = vec3(0).toVar();
    const thinningRate = varying(
        Fn(() => {
            const cover = clamp(skyAir(shared, cameraPosition.xz, 2).a, 0, 1);
            const clearness = clearnessOf(skyAir(shared, cameraPosition.xz, 0));
            return shared.u_atmosphereWindow.w.mul(cover.mul(1.8).add(1)).mul(clearness.mul(2.5).add(1));
        })(),
        'v_skyHazeThinning',
    );
    namedLoop('hazeStep', { start: 0, end: skyHazeSteps }, (i) => {
        If(transmittance.lessThan(0.008), () => {
            Break();
        });
        const point = cameraPosition.add(direction.mul(float(i).add(0.5).mul(stepLength))).toVar();
        const fog = skyAir(shared, point.xz, 0).toVar();
        const thinning = exp(max(point.y.sub(4), 0).negate().mul(thinningRate));
        opticalDepth.addAssign(fog.a.mul(thinning).mul(stepLength));
        const remaining = throughHaze(shared, opticalDepth).toVar();
        // Mist close by glows with the lamps before the sky as it does before a wall.
        If(shared.u_groundMist.greaterThan(0).and(float(i).lessThan(lampsWithin)), () => {
            const field = sampleLightField(shared, point);
            fog.rgb.addAssign(lampsInMist(shared, field.rgb, openAt(shared, point.xz)));
        });
        scattered.addAssign(transmittance.sub(remaining).mul(fog.rgb.add(evening)));
        transmittance.assign(remaining);
    });
    return sky
        .mul(transmittance)
        .add(scattered)
        .add(lightning.mul(transmittance.oneMinus().mul(0.25)));
};

/**
 * Mist lying along the horizon in banks, thicker where the air is thick. The banks ride the wind with the clouds:
 * they slide round the horizon across it, and reshape as they go.
 */
const horizonMist = (shared: SharedUniforms, view: SkyView, sky: Node<'vec3'>): Node<'vec3'> => {
    const { u_cloudDrift } = shared;
    const { direction, up, haze, sunStrength, toSun } = view;
    const around = direction.xz.div(max(length(direction.xz), 0.2));
    const banks = cloudNoise(
        around
            .mul(2.4)
            .add(vec2(up.mul(9), 0))
            .sub(u_cloudDrift.xy.mul(1.5)),
        u_cloudDrift.z,
    );
    const mistDepth = clamp(haze.a.mul(22), 0.25, 1).toVar();
    const mist = smoothstep(-0.05, mistDepth.mul(0.12).add(0.28), up)
        .oneMinus()
        .mul(mix(0.35, 0.9, banks))
        .mul(mistDepth);
    const mistColor = haze.rgb
        .mul(sunStrength.mul(0.15).mul(pow(toSun, 2)).add(1))
        .add(afterglow(shared, direction).mul(glowInHaze));
    return mix(sky, mistColor, clamp(mist, 0, 1));
};

/**
 * The sky over each place: its zenith overhead, its sun or moon behind drifting cloud, and towards the horizon
 * its own haze, thickening into mist. Everything is read from the sky's soft copy of the air, so looking across
 * borders shows one place's sky giving way gradually to the next. In `a` is its opacity (`skyOpacity`): an endless structure
 * is as solid as anything, so no sea of cloud near by is laid over it.
 */
const skyColour = (shared: SharedUniforms, look: Node<'vec3'>, from: LookingOut): Node<'vec4'> =>
    Fn(() => {
        const direction = look.toVar();
        const structure = structureBeyond(
            shared,
            direction,
            (position, layer) => skyAir(shared, position, layer),
            from,
        ).toVar();
        const seen = structure.rgb.toVar();
        // Under the lid of the structure there is no sky, so none is worked out.
        If(structure.a.lessThan(0.999), () => {
            const view = skyViewOf(shared, direction);
            const clear = wispsOver(shared, view.direction, shared.u_cloudDrift.xy, clearSky(shared, view));
            const stormy = thunderheadsOver(shared, view, clear).toVar();
            const clouded = cloudsOver(shared, view, stormy.rgb).toVar();
            // Within a storm cloud a bolt shows only where the cloud is thin before it.
            const through = smoothstep(0.3, 0.6, skyNoise(view.direction.xz.mul(19).add(view.up.mul(23))));
            const bolt = boltIn(shared, view.direction)
                .mul(mix(1, through.mul(0.8).add(0.08), stormy.a))
                .toVar();
            clouded.addAssign(lightningColor.mul(bolt));
            const smoggy = throughSmog(shared, clouded, cameraPosition.add(view.direction.mul(skyDistance)), () =>
                float(1),
            );
            const hazed = hazeBefore(shared, view, smoggy).toVar();
            hazed.assign(raysOver(shared, view.direction, view.cover, hazed));
            const sun = view.sunStrength.mul(view.moon.oneMinus());
            hazed.assign(partedLight(shared, { direction: view.direction, sun, cover: view.cover }, hazed));
            // Low down it burns through haze that would hide it at noon.
            const low = lowSun(shared).toVar();
            If(low.greaterThan(0), () => {
                hazed.addAssign(sunOver(shared, view).mul(low).mul(burnsThrough).mul(view.cover.oneMinus()));
            });
            // A bolt close by burns through any haze.
            hazed.addAssign(lightningColor.mul(bolt).mul(shared.u_weatherFlash.z).mul(0.3));
            hazed.assign(
                frontOver(shared, view.direction, { haze: view.haze.rgb, zenith: view.zenith.rgb, bolt }, hazed),
            );
            const city = cityBeyond(shared, view.direction).toVar();
            hazed.assign(hazed.mul(city.a.oneMinus()).add(city.rgb));
            const misty = horizonMist(shared, view, hazed).toVar();
            const far = { direction: view.direction, haze: view.haze.rgb, clearness: clearnessOf(view.haze) };
            seen.assign(mix(farHillsOver(shared, far, misty), structure.rgb, structure.a));
        });
        const beyondRoom = cameraPosition.xz.add(direction.xz.mul(darkenedFrom));
        return vec4(seen.mul(leftByDark(shared, beyondRoom)), mix(skyOpacity, 1, structure.a));
    })();

/**
 * What the sky shows along `look`, a unit vector from the eye, and the opacity it writes: all that is drawn where nothing
 * stands, or through a surface that opens onto it (`materials/beyondMaterial.ts`), which the structure begins behind.
 */
export const skyAlong = (
    shared: SharedUniforms,
    look: Node<'vec3'>,
    from: LookingOut = { started: float(0), well: wellAt(cameraPosition.xz, shared.u_looksOut) },
): Node<'vec4'> =>
    Fn(() => {
        const seen = vec4(0).toVar();
        If(isEyeUnderSea(shared), () => {
            seen.assign(vec4(seaWithoutEnd(shared, look.toVar(), lampsInSea(shared)), skyOpacity));
        }).Else(() => {
            seen.assign(skyColour(shared, look, from));
        });
        return seen;
    })();

/**
 * The sky, drawn behind everything and following the eye: each place's own zenith overhead, its sun or moon,
 * storm clouds towering over the horizon, drifting cloud as heavy as the place's sky asks, stars where the night is
 * clear, and the haze of the places a ray crosses, settling into mist along the horizon. Where a place has one, an endless structure stands in it
 * (`structureBeyond.ts`), or a city without end stands before it (`cityBeyond.ts`). It reads the air's soft copy, so the borders between places never draw lines across
 * it. It is drawn after every solid surface, just inside the far plane, so only the pixels it shows in pay for it.
 */
export class SkyDome {
    readonly mesh: Mesh<SphereGeometry, MeshBasicNodeMaterial>;

    /** `layer` keeps the dome out of passes that take it for a solid surface, such as ambient occlusion. */
    constructor(scene: Scene, shared: SharedUniforms, layer: number) {
        const material = new MeshBasicNodeMaterial({ name: 'sky', side: BackSide, depthWrite: false, fog: false });
        material.outputNode = skyAlong(shared, normalize(positionLocal));
        this.mesh = new Mesh(new SphereGeometry(skyDistance, 48, 24), material);
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = 1000;
        this.mesh.layers.set(layer);
        this.mesh.onBeforeRender = (_renderer, _scene, camera) => {
            this.mesh.position.setFromMatrixPosition(camera.matrixWorld);
            // The sphere's facets dip a little inside its radius: this keeps every one past what is drawn.
            if (camera instanceof PerspectiveCamera) this.mesh.scale.setScalar((camera.far * 0.97) / skyDistance);
            this.mesh.updateMatrixWorld();
        };
        scene.add(this.mesh);
    }
}
