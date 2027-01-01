import { DoubleSide, Vector2, Vector4 } from 'three';
import {
    abs,
    attribute,
    cameraPosition,
    cameraProjectionMatrix,
    clamp,
    cos,
    dot,
    exp,
    Fn,
    float,
    fract,
    If,
    length,
    log,
    max,
    min,
    mix,
    modelViewMatrix,
    normalize,
    positionGeometry,
    positionLocal,
    positionWorld,
    pow,
    reflect,
    sin,
    smoothstep,
    step,
    tan,
    uniform,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import type { WaveManner } from '../design/greatWave';
import { waveFallConfig } from '../design/waveFall';
import { clearThrough, horizonAir, horizonReach, skyAir } from '../rendering/skyAir';
import { clearOfSmog } from './nodes/smog';
import { skyIn } from './oceanMaterial';
import type { SharedUniforms } from './sharedUniforms';

/**
 * How the wave that never arrives is laid out.
 *
 * - `aside` is how far round to either side it is drawn, in radians, as from at least `widest` metres off it.
 * - `crestAt` and `lipAt` are where on the way up its sheet the face ends, and the crest's lip; past that is the spray
 *   blown back off it.
 * - `sunk` is how much of the round of its barrel lies under the ground, once it comes down in one, to half its height.
 * - `runsOut` is how far its foot lies before its crest, to its height, where its `apron` is whole.
 */
export const waveShape = { aside: 1.5, widest: 900, crestAt: 0.76, lipAt: 0.84, runsOut: 1.5, sunk: 0.55 } as const;

/**
 * How it moves and is seen.
 *
 * - `rush` is how fast its water climbs at the foot, in metres a second; it is drawn up faster the steeper it stands.
 * - A swell is swallowed at the foot every `swell` seconds, and climbs until it lifts the crest.
 * - From `fineFrom` metres off and nearer it shows the small ripples and threads of foam that are lost further away.
 * - Between the two distances of `fluted`, in metres, once it has set out, it is seen to be drawn up into flutes from foot to crest, black between
 *   and torn white along their edges. That pours up it `pours` times as fast again, for this near its speed is seen.
 */
const waveLook = { rush: 24, swell: 19, fineFrom: 2600, fluted: [1050, 230], pours: 0.7 } as const;

/**
 * How the weather takes it, by the depth of the haze and the smog as far as `horizonReach`, over 1 of which a roof on land is
 * lost in them. First it pales into them and still hides the clouds behind it, by `pales` for each of that depth. Then it goes,
 * `gone` deep and more, and shows the sky itself, so that no roof lost in that air stands before it as a hole.
 *
 * - `sheets` is how much more of it the air has in some places than in others, on a dry day and in a downpour.
 * - Under heavy cloud its crest goes up into the cloud from `crest` of the way up its sheet.
 * - However plainly a wave stands (`clear` in `WaveManner`), the air keeps `least` of its usual share: nothing so far off is black.
 * - From `whole` metres off and further, all of that air is before it.
 * - A `trace` of it is left in any rain or snow. From `hiddenIn` haze a metre, as in fog, nothing is: then it may come nearer.
 */
export const waveAir = {
    pales: 0.065,
    gone: 11,
    sheets: [0.24, 0.3],
    crest: [0.72, 1.04],
    least: 0.6,
    trace: 0.36,
    hiddenIn: 0.05,
    whole: 1000,
} as const;

/** What the wave's shader is told of it. */
export const createTsunamiState = () => ({
    /** Its own seconds, which stand still as its water does. */
    time: uniform(0),
    height: uniform(0),
    /** How it stands: see `WaveStance` in `design/greatWave.ts`. `veiled` is its crest and its foot. */
    away: uniform(5000),
    apron: uniform(1),
    leans: uniform(0.04),
    /** How hard its foot boils as it runs in, from 0 where it hangs to 1. */
    boils: uniform(0),
    /** How far its crest has come down over the eye, from 0 to 1. */
    closes: uniform(0),
    /** How far its crest is thrown over, from 0 to 1 where it has landed, how far inland of the eye that is, and how high it then hangs. */
    thrown: uniform(0),
    lands: uniform(0),
    least: uniform(0),
    /** How far it has come apart, spent, from 0 to 1. */
    spills: uniform(0),
    /** What it is like: see `WaveManner` in `design/greatWave.ts`. */
    look: {
        pace: uniform(1),
        shade: uniform(1),
        glow: uniform(1),
        foam: uniform(1),
        rough: uniform(1),
        ragged: uniform(1),
        grey: uniform(0),
        clear: uniform(1),
        sun: uniform(0),
        leans: uniform(1),
    } satisfies Record<keyof WaveManner['look'], unknown>,
    veiled: uniform(new Vector2(0.66, 0.86)),
    /** The way out to it, a unit vector along `x` and `z`. */
    way: uniform(new Vector2(0, 1)),
    /** How far along it the eye has walked, in metres. */
    walked: uniform(0),
    /** What swims in it: where along it and how far up, the way it swims, 1 or -1, and how plainly it shows. */
    swimmer: uniform(new Vector4(0, 0, 1, 0)),
});
export type TsunamiState = ReturnType<typeof createTsunamiState>;

/** A crest from a sine: sharp on top and round between, from 0 to 1. */
const peaked = (phase: Node<'float'>): Node<'float'> => sin(phase).abs().oneMinus();

/** How far the swells along the wave are out of step with one another, in swells, so none lifts all of it at once. */
const outOfStep = (along: Node<'float'>): Node<'float'> =>
    sin(along.mul(0.0011))
        .mul(0.9)
        .add(sin(along.mul(0.0029).add(1.3)).mul(0.42))
        .add(sin(along.mul(0.0083).add(0.4)).mul(0.13));

/** Where in its swell the water is that set out `travelled` seconds ago, from 0 to 1. */
const swellAt = (along: Node<'float'>, travelled: Node<'float'>, time: Node<'float'>): Node<'float'> =>
    fract(time.sub(travelled).div(waveLook.swell).add(outOfStep(along)));

const liftOf = (swell: Node<'float'>): Node<'float'> =>
    smoothstep(0, 0.6, swell).mul(smoothstep(0.6, 1, swell).oneMinus());

/** How high the crest stands along the wave, about 1: long shoulders, ragged water along the top, and what each swell lifts. */
const crestAlong = (
    along: Node<'float'>,
    lift: Node<'float'>,
    time: Node<'float'>,
    ragged: Node<'float'>,
): Node<'float'> => {
    const wander = sin(along.mul(0.0007).add(time.mul(0.013))).mul(1.4);
    return sin(along.mul(0.00061).add(time.mul(0.009)).add(1.9))
        .mul(0.07)
        .add(
            peaked(along.mul(0.0017).sub(time.mul(0.007)).add(wander))
                .pow(1.4)
                .mul(0.07),
        )
        .add(
            peaked(along.mul(0.0067).add(time.mul(0.021)).add(wander.mul(1.7)))
                .pow(2)
                .mul(0.022),
        )
        .add(sin(along.mul(0.031).sub(time.mul(0.12)).add(wander.mul(3))).mul(0.005))
        .mul(ragged.mul(0.6).add(0.4))
        .add(lift.mul(0.03))
        .add(0.9);
};

/** How far the wave has begun to come down along it, from 0 where it still hangs to 1 where its crest is falling. */
const fallenAlong = (along: Node<'float'>, time: Node<'float'>): Node<'float'> =>
    smoothstep(
        0.1,
        1,
        sin(along.mul(0.0023).add(time.mul(0.008)))
            .add(sin(along.mul(0.0071).sub(time.mul(0.013)).add(2.1)).mul(0.6))
            .mul(0.62),
    );

/**
 * Something over half a kilometre long, side on, at a point `at` metres from its middle with its head along +x: how much of it
 * there is. It drives itself with a slow wave down its back, and holds one long fin under it.
 */
const swimmerAt = (at: Node<'vec2'>, time: Node<'float'>): Node<'float'> => {
    const long = at.div(280).toVar();
    const behind = clamp(long.x.oneMinus().mul(0.5), 0, 1).toVar();
    const beat = time.mul(0.36).toVar();
    const spine = sin(long.x.mul(3.6).add(beat)).mul(behind.pow(1.3)).mul(0.1);
    // Blunt before and drawn out behind, spreading a little into the flukes.
    const thick = pow(clamp(long.x.oneMinus(), 0, 1), 0.5)
        .mul(pow(clamp(long.x.add(1), 0, 1), 0.85))
        .mul(0.085)
        .add(
            smoothstep(-0.8, -0.95, long.x)
                .mul(smoothstep(-1.08, -0.97, long.x))
                .mul(0.035),
        )
        .toVar();
    const body = smoothstep(0.014, -0.016, abs(long.y.sub(spine)).sub(thick)).mul(smoothstep(0, 0.012, thick));
    const swept = long.sub(vec2(0.5, -0.05)).toVar();
    const angle = sin(beat.mul(0.6)).mul(0.22).add(0.75).toVar();
    const down = swept.x
        .mul(cos(angle))
        .add(swept.y.mul(sin(angle)))
        .negate()
        .toVar();
    const across = swept.x.mul(sin(angle)).sub(swept.y.mul(cos(angle)));
    const wide = smoothstep(0.34, 0, down).mul(0.03).toVar();
    const fin = smoothstep(0.012, -0.012, abs(across).sub(wide))
        .mul(smoothstep(0, 0.008, wide))
        .mul(smoothstep(-0.02, 0.05, down));
    return max(body, fin.mul(0.8));
};

type Shaded = {
    shared: SharedUniforms;
    state: TsunamiState;
    along: Node<'float'>;
    /** Where on its sheet: see `waveShape`. */
    up: Node<'float'>;
    /** How the face lies there: how far it turns to the shore, and how far up. */
    turned: Node<'vec2'>;
    /** Seconds water takes to climb there from the foot. */
    travelled: Node<'float'>;
    look: Node<'vec3'>;
    haze: Node<'vec4'>;
};

/**
 * The water of the wave where its sheet is read: its colour, and how much of it shows. It is the sea stood on end. Its foot
 * mirrors the sky as any sea far off does, and the steeper it stands the more is seen into it, dark, until the light comes
 * through under the crest. All of it climbs, and is drawn out longer the faster it goes.
 */
const waterOf = ({ shared, state, along, up, turned, travelled, look, haze }: Shaded) => {
    const { u_seaPattern, u_seaLight, u_sunDirection, u_hourSun } = shared;
    const { time, way, height, away, swimmer, closes, boils, spills, look: manner } = state;
    const { crestAt, lipAt } = waveShape;
    const { rush, fineFrom, fluted } = waveLook;
    const face = clamp(up.div(crestAt), 0, 1).toVar();
    /** How far it is from the lip its crest comes down by, once it does, from 0 there to 1. */
    const behindLip = clamp(up.sub(crestAt).div(lipAt - crestAt), 0, 1)
        .oneMinus()
        .mul(closes)
        .toVar();
    const fallen = fallenAlong(along, time).toVar();
    const flow = along.add(sin(along.mul(0.0019)).mul(70).mul(face.mul(face))).toVar();
    const climbed = travelled.sub(time).mul(manner.pace.mul(rush)).toVar();
    const read = (across: number, high: number, pace = 1) =>
        u_seaPattern.sample(vec2(flow.div(across), climbed.mul(pace).div(high))).toVar();
    const broad = read(1310, 590, 0.93);
    const waves = read(433, 223);
    const chop = read(149, 89, 1.04);
    const grain = read(53, 37, 1.1);
    const fine = read(17, 13, 1.16);
    const near = smoothstep(fineFrom, 1000, away).toVar();
    const upon = smoothstep(...fluted, away)
        .mul(boils)
        .toVar();
    // Drawn up so fast, what is on it runs out into lines. They bend a little with the broad water.
    const bend = broad.y.sub(0.5).mul(13).add(waves.y.sub(0.5).mul(6)).toVar();
    const stray = chop.y.sub(0.5).mul(3.6).add(grain.y.sub(0.5).mul(2.6)).toVar();
    const poured = climbed.sub(time.mul(rush * waveLook.pours)).toVar();
    const drawn = (across: number, high: number, pace: number, strays = 0) =>
        u_seaPattern
            .sample(
                vec2(
                    flow.add(bend).add(stray.mul(strays)).div(across),
                    poured
                        .mul(pace)
                        .add(stray.mul(strays * 2))
                        .div(high),
                ),
            )
            .toVar();
    // It stands in ribs that take the light on one side. What lies on them is froth, not paint: lace on lace, thin at its edges. None of it
    // is read far off.
    const [flutes, ribs, froths, streams, ropes] = [0, 1, 2, 3, 4].map(() => float(0).toVar());
    If(upon.greaterThan(0), () => {
        const [great, middling, small] = [drawn(263, 1500, 1), drawn(101, 540, 1.07), drawn(39, 190, 1.15, 0.5)];
        flutes.assign(great.y.mul(0.45).add(middling.y.mul(0.33)).add(small.y.mul(0.22)));
        ribs.assign(great.z.mul(1.3).add(middling.z.mul(1.1)).add(small.z.mul(0.8)).sub(1.6));
        froths.assign(
            drawn(73, 250, 1.1, 1)
                .x.mul(0.4)
                .add(drawn(31, 88, 1.2, 1.3).x.mul(0.33))
                .add(drawn(12.7, 31, 1.3, 1.6).x.mul(0.27)),
        );
        streams.assign(smoothstep(0.34, 0.66, drawn(431, 2600, 0.9).y));
        ropes.assign(
            drawn(149, 230, -0.8)
                .y.mul(0.36)
                .add(drawn(47, 92, -0.9).y.mul(0.34))
                .add(drawn(13, 29, -1).y.mul(0.3)),
        );
    });
    const swell = swellAt(along.add(broad.y.sub(0.5).mul(160)), travelled, time).toVar();
    const swellSlope = cos(swell.mul(Math.PI * 2)).mul(0.42);
    const slope = broad.zw
        .sub(0.5)
        .mul(0.8)
        .add(waves.zw.sub(0.5).mul(0.95))
        .add(chop.zw.sub(0.5).mul(0.85))
        .add(grain.zw.sub(0.5).mul(0.6))
        .add(fine.zw.sub(0.5).mul(near.mul(0.6)))
        .mul(manner.rough)
        .add(vec2(ribs.mul(1.7), swellSlope.add(chop.w.sub(0.5).mul(upon.mul(0.9)))))
        .toVar();

    const beside = vec3(way.y.negate(), 0, way.x);
    const ashore = vec3(way.x.negate(), 0, way.y.negate());
    const skyward = vec3(0, 1, 0);
    const uphill = skyward.mul(turned.x).sub(ashore.mul(turned.y));
    const normal = normalize(
        ashore.mul(turned.x).add(skyward.mul(turned.y)).sub(beside.mul(slope.x)).sub(uphill.mul(slope.y)),
    ).toVar();
    const facing = clamp(dot(normal, look.negate()), 0.04, 1).toVar();
    const mirrored = pow(facing.oneMinus(), 5).mul(0.9).add(0.03).toVar();
    const bounce = reflect(look, normal).toVar();
    // What leans out over the sea mirrors the sea, and not the sky.
    const sky = skyIn(shared, normalize(vec3(bounce.x, abs(bounce.y).add(0.05), bounce.z)), float(0.12), haze.rgb)
        .mul(smoothstep(-0.5, 0.1, bounce.y).mul(0.75).add(0.25))
        .mul(manner.shade.min(1))
        .toVar();
    const zenith = skyAir(shared, cameraPosition.xz, 1).rgb.toVar();
    const day = u_hourSun.mul(clamp(u_sunDirection.y.mul(3), 0.15, 1)).toVar();
    // Light falls on it from over the crest and from the open sky before it, so what leans back is the brighter.
    // Near, one side of each rib and swell takes the light and the other lies in its own shade.
    const raked = clamp(dot(normal, normalize(ashore.mul(0.5).add(skyward.mul(0.62)).add(beside.mul(0.6)))), 0, 1);
    const lit = mix(normal.y.mul(0.55).add(0.5).max(0.12), raked.pow(1.5).mul(1.25).add(0.08), upon).toVar();
    const through = smoothstep(mix(0.6, 0.35, upon), 1, face)
        .pow(2)
        .mul(behindLip.oneMinus().pow(2.2))
        .mul(slope.y.mul(0.8).add(0.8).max(0.2));
    // The sun behind it, gold in the thin water at the top and green further down, moving as the ripples do.
    const sunlit = mix(vec3(0.16, 0.5, 0.42), vec3(1, 0.86, 0.55), smoothstep(0.62, 1, face))
        .mul(day)
        .mul(smoothstep(0.22, 0.95, face).pow(1.4))
        .mul(slope.y.mul(0.5).add(broad.y.mul(0.6)).add(0.5).max(0.15))
        .mul(manner.sun.mul(0.4))
        // Near, light comes green through the thin of it under its crest, whatever the day, and less as that comes down.
        .add(
            vec3(0.1, 0.34, 0.31)
                .mul(haze.rgb.add(zenith).mul(0.5))
                .mul(smoothstep(0.35, 0.95, face).pow(1.5))
                .mul(flutes.mul(1.3).add(0.2))
                .mul(closes.oneMinus().pow(2))
                .mul(upon.mul(1.5)),
        );
    const body = u_seaLight
        .mul(lit.mul(0.42).add(through.mul(manner.glow.mul(0.75))))
        .add(zenith.add(haze.rgb).mul(lit.mul(0.05)))
        .add(sunlit)
        .mul(manner.shade)
        .mul(mix(1, smoothstep(0.3, 0.72, flutes).mul(1.3).add(0.35), upon))
        .toVar();
    const water = mix(body, sky, mirrored).toVar();
    // What swims in it is behind the water: its foam lies over it, and its ripples bend it.
    const from = vec2(along.sub(swimmer.x).mul(swimmer.z), up.sub(swimmer.y.mul(crestAt)).mul(height).mul(0.62)).add(
        slope.mul(5),
    );
    const swimming = swimmerAt(from, time).mul(swimmer.w).toVar();
    // Dark against the light in the water, or, where the water is black, pale in it.
    const skin = mix(
        body.mul(2.6).add(haze.rgb.mul(0.065)),
        body.mul(manner.clear.min(1).mul(0.2)),
        smoothstep(0.3, 0.65, manner.shade),
    );
    water.assign(mix(water, skin, swimming.mul(0.86)));

    // Foam lies in thin veins that the climb draws out, thicker where a swell is on its way up, in some stretches only.
    const patches = smoothstep(0.42, 0.75, broad.y.mul(0.6).add(waves.y.mul(0.4))).toVar();
    // Close by, the threads wander and part, or their repeat shows as the teeth of a comb. Each is read at its own size and one
    // gives way to the other: were the size itself to change as it comes, all of them would slide along the face.
    const strays = waves.y.sub(0.5).mul(150).add(chop.y.sub(0.5).mul(46)).toVar();
    const threads = mix(
        u_seaPattern.sample(vec2(flow.div(37), climbed.mul(1.05).div(310))),
        u_seaPattern.sample(vec2(flow.add(strays).div(83), climbed.mul(1.05).add(strays.mul(1.7)).div(190))),
        near,
    ).toVar();
    const lace = threads.x
        .mul(0.5)
        .add(waves.x.mul(0.25))
        .add(mix(grain.x, threads.y, face).mul(0.4))
        .add(fine.x.sub(0.4).mul(near.mul(0.3)))
        .toVar();
    const veins = smoothstep(0.5, 1, lace.add(liftOf(swell).mul(0.12)))
        .mul(patches.mul(0.75).add(0.1))
        .mul(manner.foam.mul(0.42))
        .mul(upon.mul(0.8).oneMinus());
    /** How thick the foam lies on it: in streams, along its ribs, and the thicker towards the foot it was ploughed up at and the crest it falls from. */
    const cover = smoothstep(0.38, 0.72, flutes.mul(0.72).add(streams.mul(0.28)))
        .mul(mix(0.62, 1, smoothstep(0.25, 0, face).max(smoothstep(0.7, 1, face))))
        .toVar();
    const torrents = smoothstep(cover.mul(-0.44).add(0.7), cover.mul(-0.36).add(1.12), froths)
        .mul(cover.mul(0.8).add(0.2))
        .mul(upon)
        .mul(behindLip.mul(0.35).oneMinus())
        .toVar();
    // The crest breaks white all along its edge, thin and ragged, and a little further down where it is falling.
    const torn = u_seaPattern.sample(vec2(along.div(970), climbed.div(700))).toVar();
    const shred = u_seaPattern.sample(vec2(along.div(89), climbed.div(190))).toVar();
    const down = face
        .oneMinus()
        .add(behindLip)
        .add(torn.y.sub(0.5).mul(mix(0.05, 0.2, near)))
        .add(shred.y.sub(0.5).mul(mix(0.01, 0.12, near)))
        .toVar();
    const reach = fallen.mul(0.11).mul(broad.y).add(0.016).add(closes.mul(flutes).mul(0.9)).toVar();
    // Close by, the edge is seen to be in rags, with dark water between them. They are laid by the sheet's own length, since
    // what is laid by the climb is drawn out into a fringe where the crest curls over.
    const over = up.mul(height).mul(2.2).sub(time.mul(manner.pace).mul(rush)).toVar();
    const blots = (meters: number) =>
        u_seaPattern.sample(
            vec2(along, over)
                .div(meters)
                .add(vec2(torn.y, broad.y).mul(0.55))
                .add(vec2(0, along.div(meters * 2.7))),
        ).y;
    const rags = smoothstep(0.3, 0.72, blots(331).mul(0.45).add(blots(97).mul(0.33)).add(blots(29).mul(0.22))).toVar();
    const curled = smoothstep(0.88, 1, face).mul(near).toVar();
    const sheet = smoothstep(reach.add(mix(0.05, 0.15, near)), 0, down)
        .mul(shred.x.mul(0.35).add(torn.x.mul(0.3)).add(0.4))
        .mul(mix(1, rags.mul(0.8).add(0.1), near))
        .mul(manner.ragged.mul(0.8).add(0.2).min(1));
    const spray = smoothstep(lipAt - 0.03, lipAt + 0.015, up).toVar();
    // Running in, it ploughs the sea up before it: its foot is white water, thrown up in heads that climb and fall back into it.
    const ploughed = waves.y.mul(0.34).add(chop.y.mul(0.3)).add(grain.y.mul(0.22)).add(fine.y.mul(0.14)).toVar();
    const bore = smoothstep(0.3, 0.62, ploughed.add(face.mul(-3.4)).add(0.2)).mul(boils);
    const white = clamp(max(max(max(max(sheet, veins), torrents), bore), spray), 0, 1).toVar();
    const froth = haze.rgb
        .mul(0.5)
        .add(zenith.mul(0.36))
        .add(day.mul(0.05))
        .mul(mix(slope.y.mul(0.35).add(shred.y.mul(0.3)), rags.mul(0.25).add(0.2), curled).add(0.82))
        // In its own shadow it has only the light that comes through water.
        .mul(mix(vec3(1), vec3(0.95, 1.22, 1.26).mul(lit.mul(1.15).add(0.45)), upon))
        .mul(behindLip.mul(0.5).oneMinus())
        .toVar();

    // The wind takes the top of it back as smoke, the most where a swell has just come up.
    const thrown = liftOf(swell).mul(0.5).add(fallen.mul(0.5)).add(near.mul(0.35)).mul(manner.ragged).toVar();
    const blown = clamp(up.sub(lipAt).div(1 - lipAt), 0, 1).toVar();
    const plume = u_seaPattern.sample(
        vec2(along.sub(time.mul(5)).add(blown.mul(130)).div(390), up.mul(1.1).add(time.mul(0.016))),
    ).y;
    // It streams off the crest, torn finer the further it is blown.
    const smoke = smoothstep(blown.mul(0.4).add(0.12), blown.mul(0.4).add(0.6), plume.mul(0.7).add(shred.y.mul(0.35)))
        .mul(blown.oneMinus().pow(1.3))
        .mul(thrown.mul(0.7).add(0.3))
        .mul(smoothstep(0, 0.1, manner.foam))
        .toVar();
    // Once its crest is coming down, the smoke off it is a curtain of falling water.
    const thins = blown.mul(0.34).add(0.16);
    const curtain = smoothstep(thins, thins.add(0.42), ropes).mul(blown.mul(0.2).oneMinus());

    // Spray before the sun shines with it, the more the nearer the eye looks to it.
    const shone = day
        .mul(pow(max(dot(look, u_sunDirection), 0), 7))
        .mul(smoothstep(0, 0.3, blown).mul(0.6).add(sheet.mul(0.22)));
    const color = mix(water, froth.mul(manner.shade.mul(0.7).add(0.3).min(1)).add(shone), white.mul(0.85)).toVar();
    const drained = color.dot(vec3(0.3, 0.45, 0.25));
    color.assign(mix(color, vec3(drained).mul(1.12), manner.grey));
    // What the water throws up at its foot, and lets fall from its crest, in heads that climb with it.
    const heads = broad.y.mul(0.4).add(waves.y.mul(0.42)).add(chop.y.mul(0.18)).sub(0.5).mul(2).toVar();
    const falls = fallen
        .mul(smoothstep(0.5, 0.97, face))
        .mul(spray.oneMinus())
        .mul(manner.ragged.min(1));
    const left = smoothstep(0, 0.2, froths.mul(0.5).add(0.45).sub(spills.mul(1.2))).toVar();
    const shows = mix(
        1,
        // The smoke is gone before the crest it stood over goes down, or it would be drawn out from there to the ground.
        smoke
            .mul(smoothstep(waveFallConfig.begins.closed * 0.3, 0, closes))
            .add(curtain.mul(smoothstep(0.3, 0.6, closes))),
        spray,
    ).mul(mix(1, left, step(0.001, spills)));
    return { color, shows, face, heads, falls };
};

/** The wave's material: laid by its `profile` (how far forward, how high, how long up, each to its height) and `turned`. */
export const createTsunamiMaterial = (shared: SharedUniforms, state: TsunamiState): MeshBasicNodeMaterial => {
    const { height, away, apron, leans, veiled, way, walked, time, closes, thrown, lands, least, look: manner } = state;
    const climbs = manner.pace.mul(waveLook.rush);
    const hangs = leans.mul(manner.leans);
    const { aside, crestAt, lipAt } = waveShape;
    const { u_time, u_seaPattern, u_greatWave, u_weather, u_weatherAir, u_weatherHaze } = shared;
    const material = new MeshBasicNodeMaterial({
        name: 'tsunami',
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        fog: false,
    });
    const profile = attribute<'vec3'>('profile', 'vec3');
    /** Metres along the wave from straight out: a wall right across the horizon, not a ring about the eye, however near. */
    const line = tan(positionGeometry.x.mul(aside)).mul(away.max(waveShape.widest));
    const along = line.add(walked).toVarying('v_waveAlong');
    /** How far over the crest it is, from 0 to 1 at the lip, and how far round its fall has bent it there, in radians. */
    const overCrest = clamp(positionGeometry.y.sub(crestAt).div(lipAt - crestAt), 0, 1);
    /**
     * Coming down, it stands in a barrel: one curve from its foot up its face, over the eye and down to the ground inland,
     * as a breaking wave throws itself over. `round` is how far round that a point is, in radians, from straight out to sea.
     */
    const barrelled = smoothstep(0, waveFallConfig.begins.closed, closes);
    const footRound = -Math.asin(waveShape.sunk);
    const crestRound = 1.2;
    const raggedLip = sin(line.mul(0.031))
        .mul(0.11)
        .add(sin(line.mul(0.083).add(2)).mul(0.07))
        .add(sin(line.mul(0.0123).add(1)).mul(0.13));
    const lipRound = mix(1.5, Math.PI - footRound, thrown).add(raggedLip.mul(thrown.oneMinus()));
    const round = mix(
        mix(footRound, crestRound, clamp(positionGeometry.y.div(crestAt), 0, 1).pow(0.9)),
        lipRound,
        overCrest,
    );
    const travelled = profile.z
        .add(overCrest.mul(closes.max(hangs)))
        .mul(height)
        .div(climbs)
        .toVarying('v_waveTravelled');
    /** A point `out` metres off and `beside` metres along, on the floor plane about the eye. */
    const laid = (out: Node<'float'>, beside: Node<'float'>) =>
        vec2(way.x.mul(out).sub(way.y.mul(beside)), way.y.mul(out).add(way.x.mul(beside)));
    const haze = horizonAir(shared, normalize(laid(away, line))).toVarying('v_waveHorizon');
    const side = positionGeometry.x.abs().toVarying('v_waveSide');
    const up = positionGeometry.y.toVarying('v_waveUp');
    const lies = attribute<'vec2'>('turned', 'vec2');
    // What hangs over the shore faces down onto it.
    const turned = normalize(
        mix(vec2(lies.x, lies.y.mul(apron)), vec2(cos(round), sin(round).negate()), barrelled),
    ).toVarying('v_waveTurned');
    material.positionNode = Fn(() => {
        const s = positionGeometry.y;
        const at = line.add(walked).toVar();
        const lift = liftOf(swellAt(at, profile.z.mul(height).div(climbs), time)).toVar();
        const tall = height.mul(crestAlong(at, lift, time, manner.ragged)).toVar();
        const fallen = fallenAlong(at, time).toVar();
        const over = overCrest.toVar();
        const blown = clamp(s.sub(lipAt).div(1 - lipAt), 0, 1).toVar();
        const forward = profile.x
            .mul(apron)
            // It goes on up out of the face and only then over, or there is a fold all along it where its crest begins.
            .add(
                cos(over.mul(Math.PI * 0.62))
                    .oneMinus()
                    .mul(0.68)
                    .mul(fallen.mul(0.06).add(hangs)),
            )
            .mul(blown.oneMinus())
            .sub(blown.mul(0.06));
        const rise = profile.y
            .add(sin(over.mul(Math.PI * 0.62)).mul(fallen.mul(0.02).add(hangs.mul(0.4)).add(0.012)))
            .sub(over.pow(2).mul(fallen.mul(0.03).add(hangs.mul(0.4))))
            .add(
                blown.mul(
                    lift.mul(0.1).add(fallen.mul(0.09)).add(hangs.mul(0.5)).add(manner.ragged.mul(0.1)).add(0.04),
                ),
            );
        const { sunk } = waveShape;
        const out = away.sub(forward.mul(tall)).toVar();
        const roof = mix(tall, least, smoothstep(waveFallConfig.begins.closed, 1, closes).pow(0.7));
        const [reaches, stands] = [away.add(lands).mul(0.5).toVar(), roof.div(1 + sunk).toVar()];
        const barrelOut = away
            .sub(lands)
            .mul(0.5)
            .add(reaches.mul(cos(round)));
        // What comes off its lip falls to the ground, thrown on a little further.
        const barrelUp = stands.mul(sin(round).add(sunk)).max(0).mul(blown.oneMinus());
        const spot = laid(mix(out, barrelOut.sub(blown.mul(22)), barrelled), line).toVar();
        return vec3(spot.x, mix(rise.mul(tall), barrelUp, barrelled), spot.y);
    })();
    // As the sea itself, it lies just inside the far plane, behind everything that is drawn.
    material.vertexNode = Fn(() => {
        const clip = cameraProjectionMatrix.mul(modelViewMatrix).mul(vec4(positionLocal, 1)).toVar();
        return vec4(clip.xy, min(clip.z, clip.w.mul(0.99994)), clip.w);
    })();
    /** How deep the haze and the smog are one way, as far as anything on land is drawn. */
    const airBefore = (look: Node<'vec3'>, sheet: Node<'float'>): Node<'float'> => {
        const height = cameraPosition.y.add(look.y.mul(horizonReach));
        return log(
            clearThrough(shared, float(horizonReach), height, haze.a)
                .mul(clearOfSmog(shared, look, horizonReach, sheet))
                .max(1e-12),
        ).negate();
    };
    const isInSight = smoothstep(waveAir.hiddenIn, waveAir.hiddenIn * 0.85, u_weatherAir.w);
    const belowCloud = (climbed: Node<'float'>, sheet: Node<'float'>): Node<'float'> =>
        smoothstep(...waveAir.crest, climbed.add(sheet.sub(0.5).mul(0.6)))
            .mul(smoothstep(0.1, 0.7, u_weatherHaze.w))
            .mul(0.5)
            .oneMinus();
    material.outputNode = Fn(() => {
        const ray = positionWorld.sub(cameraPosition).toVar();
        const distance = length(ray).toVar();
        const look = ray.div(distance).toVar();
        const upon = smoothstep(...waveLook.fluted, away).mul(state.boils);
        const { color, shows, face, heads, falls } = waterOf({
            shared,
            state,
            along,
            up,
            turned,
            travelled,
            look,
            haze,
        });
        // It is lost off to either side, and not for standing high.
        const straight = clamp(length(ray.xz).sub(away).div(away.max(waveShape.widest).mul(1.7)), 0, 1).toVar();
        // A mist of its own lies along its foot, in banks that drift by.
        const bank = u_seaPattern.sample(vec2(along.add(u_time.mul(7)).div(2300), u_time.mul(0.002))).y;
        // Where the wave foams, that mist is spray: it stands up in heads, each lit on top and dark beneath.
        const boils = manner.foam.min(1).toVar();
        const low = smoothstep(0.62, 0, face.add(bank.sub(0.5).mul(0.45)).sub(heads.mul(boils.mul(0.16).add(0.05))));
        const billow = heads
            .mul(smoothstep(0.02, 0.1, face))
            .mul(smoothstep(0.5, 0.15, face))
            .mul(boils)
            .toVar();
        const usual = mix(veiled.x, veiled.y, low).toVar();
        // However clear it stands, its foot comes up out of mist, or a dark one meets the bright sea along a cut.
        const plain = mix(
            usual.max(veiled.y),
            pow(usual, manner.clear).max(usual.mul(waveAir.least)),
            smoothstep(0, 0.24, face),
        );
        // Sheets of thicker air hang before all of it, and drift by.
        const sheet = u_seaPattern
            .sample(vec2(along.add(u_time.mul(13)).div(9700), face.mul(height).div(5200).add(u_time.mul(0.0012))))
            .y.toVar();
        const uneven = mix(...waveAir.sheets, clamp(u_weather.z, 0, 1));
        // Once it comes in over the shore, only so much of the air is left before it as there is way.
        const left = clamp(away.div(waveAir.whole), 0, 1).toVar();
        const deep = airBefore(look, sheet).mul(left).toVar();
        const veil = plain
            .oneMinus()
            .mul(smoothstep(0.35, 0.75, sheet).mul(uneven).oneMinus())
            .mul(exp(deep.mul(-waveAir.pales)))
            .oneMinus();
        const thick = exp(pow(distance.mul(haze.a).div(5.2), 0.9).negate())
            .oneMinus()
            .min(mix(veil, 0.97, straight))
            .add(falls.mul(0.22))
            .mul(upon.oneMinus().mul(0.95).add(0.05));
        const solid = smoothstep(0, 0.02, face)
            .mul(smoothstep(1, 0.92, side))
            .mul(max(exp(pow(deep.div(waveAir.gone), 1.3).negate()), waveAir.trace).mul(isInSight))
            .mul(mix(1, belowCloud(face.mul(crestAt).max(up), sheet), left));
        return vec4(
            mix(color, haze.rgb.mul(billow.mul(0.3).add(1)), clamp(thick, 0, 1)),
            solid.mul(shows).mul(u_greatWave.z).mul(step(0.001, height)),
        );
    })();
    return material;
};
