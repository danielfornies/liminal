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
    length,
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
import { horizonAir, skyAir } from '../rendering/skyAir';
import { skyIn } from './oceanMaterial';
import type { SharedUniforms } from './sharedUniforms';

/**
 * How the wave that never arrives is laid out.
 *
 * - `aside` is how far round to either side it is drawn, in radians.
 * - `crestAt` and `lipAt` are where on the way up its sheet the face ends, and the crest's lip; past that is the spray
 *   blown back off it.
 */
export const waveShape = { aside: 1.5, crestAt: 0.76, lipAt: 0.84 } as const;

/**
 * How it moves and is seen.
 *
 * - `rush` is how fast its water climbs at the foot, in metres a second; it is drawn up faster the steeper it stands.
 * - A swell is swallowed at the foot every `swell` seconds, and climbs until it lifts the crest.
 * - From `fineFrom` metres off and nearer it shows the small ripples and threads of foam that are lost further away.
 */
const waveLook = { rush: 24, swell: 19, fineFrom: 2600 } as const;

/**
 * Over which thickness of haze, a metre, the wave goes out of sight altogether. It stands clear of the haze of a fair
 * day, though it is far past where that ends, but whatever hides the beach hides it too.
 */
export const lostIn = { from: 0.02, to: 0.05 } as const;

/** How much of the way up the face the ship is. */
const shipRides = 0.52;

/** What the wave's shader is told of it. */
export const createTsunamiState = () => ({
    /** Its own seconds, which stand still as its water does. */
    time: uniform(0),
    height: uniform(0),
    /** How it stands: see `WaveStance` in `design/greatWave.ts`. `veiled` is its crest and its foot. */
    away: uniform(5000),
    apron: uniform(1),
    leans: uniform(0.04),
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
        leans: uniform(1),
    } satisfies Record<keyof WaveManner['look'], unknown>,
    veiled: uniform(new Vector2(0.66, 0.86)),
    shown: uniform(0),
    /** The way out to it, a unit vector along `x` and `z`. */
    way: uniform(new Vector2(0, 1)),
    /** How far along it the eye has walked, in metres. */
    walked: uniform(0),
    /** Where along it the ship is. */
    ship: uniform(0),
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

/** A ship on its way up the face, side on: how much of it there is at a point `at` metres from its middle, and its lamps. */
const shipAt = (at: Node<'vec2'>): Node<'vec2'> => {
    const box = (x: number, y: number, wide: number, high: number) =>
        smoothstep(wide + 1.5, wide - 1.5, abs(at.x.sub(x))).mul(smoothstep(high + 1.2, high - 1.2, abs(at.y.sub(y))));
    // Flat along the water, and its deck sweeping up to both ends.
    const deck = at.x.mul(at.x).mul(0.0011).add(4);
    const bow = smoothstep(2, -2, abs(at.x).sub(at.y.mul(0.5).add(66)));
    const hull = smoothstep(-8, -6, at.y)
        .mul(smoothstep(1, -1, at.y.sub(deck)))
        .mul(bow);
    const body = max(
        max(hull, box(-46, 15, 8, 11)),
        max(box(-46, 29, 2, 6), max(box(4, 14, 1.2, 11), box(38, 14, 1.2, 11))),
    );
    const lamps = box(-46, 21, 7, 0.9)
        .add(box(4, 25, 0.9, 1))
        .add(box(60, 12, 0.8, 1));
    return vec2(body, lamps);
};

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
    const { time, way, height, away, ship, swimmer, look: manner } = state;
    const { crestAt, lipAt } = waveShape;
    const { rush, fineFrom } = waveLook;
    const face = clamp(up.div(crestAt), 0, 1).toVar();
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
        .add(vec2(0, swellSlope))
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
    const lit = normal.y.mul(0.55).add(0.5).max(0.12);
    const through = smoothstep(0.6, 1, face).pow(2).mul(slope.y.mul(0.8).add(0.8).max(0.2));
    const body = u_seaLight
        .mul(lit.mul(0.42).add(through.mul(manner.glow.mul(0.75))))
        .add(zenith.add(haze.rgb).mul(lit.mul(0.05)))
        .mul(manner.shade)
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
    // Close by, the threads wander and part, or their repeat shows as the teeth of a comb.
    const strays = waves.y.sub(0.5).mul(150).add(chop.y.sub(0.5).mul(46)).mul(near).toVar();
    const threads = u_seaPattern
        .sample(
            vec2(
                flow.add(strays).div(mix(37, 83, near)),
                climbed
                    .mul(1.05)
                    .add(strays.mul(1.7))
                    .div(mix(310, 190, near)),
            ),
        )
        .toVar();
    const lace = threads.x
        .mul(0.5)
        .add(waves.x.mul(0.25))
        .add(mix(grain.x, threads.y, face).mul(0.4))
        .add(fine.x.sub(0.4).mul(near.mul(0.3)))
        .toVar();
    const veins = smoothstep(0.5, 1, lace.add(liftOf(swell).mul(0.12)))
        .mul(patches.mul(0.75).add(0.1))
        .mul(manner.foam.mul(0.42));
    // The crest breaks white all along its edge, thin and ragged, and a little further down where it is falling.
    const torn = u_seaPattern.sample(vec2(along.div(970), climbed.div(700))).toVar();
    const shred = u_seaPattern.sample(vec2(along.div(89), climbed.div(190))).toVar();
    const down = face.oneMinus().add(torn.y.sub(0.5).mul(0.05)).add(shred.y.sub(0.5).mul(0.01)).toVar();
    const reach = fallen.mul(0.11).mul(broad.y).add(0.016).toVar();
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
    const sheet = smoothstep(reach.add(0.05), 0, down)
        .mul(shred.x.mul(0.35).add(torn.x.mul(0.3)).add(0.4))
        .mul(mix(1, rags.mul(0.8).add(0.1), near))
        .mul(manner.ragged.mul(0.8).add(0.2).min(1));
    const spray = smoothstep(lipAt - 0.03, lipAt + 0.015, up).toVar();
    const white = clamp(max(max(sheet, veins), spray), 0, 1).toVar();
    const froth = haze.rgb
        .mul(0.5)
        .add(zenith.mul(0.36))
        .add(day.mul(0.05))
        .mul(mix(slope.y.mul(0.35).add(shred.y.mul(0.3)), rags.mul(0.25).add(0.2), curled).add(0.82))
        .toVar();

    // The wind takes the top of it back as smoke, the most where a swell has just come up.
    const thrown = liftOf(swell).mul(0.5).add(fallen.mul(0.5)).add(near.mul(0.35)).mul(manner.ragged).toVar();
    const plume = u_seaPattern.sample(vec2(along.sub(time.mul(5)).div(390), up.mul(1.1).add(time.mul(0.016)))).y;
    const puff = u_seaPattern.sample(vec2(along.add(time.mul(2)).div(113), up.mul(2.3).add(time.mul(0.031)))).y;
    const blown = clamp(up.sub(lipAt).div(1 - lipAt), 0, 1).toVar();
    const smoke = smoothstep(blown.mul(0.4).add(0.12), blown.mul(0.4).add(0.6), plume.mul(0.6).add(puff.mul(0.45)))
        .mul(blown.oneMinus().pow(1.7))
        .mul(thrown.mul(0.7).add(0.3));

    const color = mix(water, froth.mul(manner.shade.mul(0.7).add(0.3).min(1)), white.mul(0.85)).toVar();
    const drained = color.dot(vec3(0.3, 0.45, 0.25));
    color.assign(mix(color, vec3(drained).mul(1.12), manner.grey));
    // It rides part of the way up, bow to the crest and never nearer to it.
    const rides = vec2(
        along.sub(ship),
        up
            .sub(shipRides * crestAt)
            .mul(height)
            .mul(0.62),
    );
    const heel = sin(time.mul(0.23)).mul(0.05).add(0.2).toVar();
    const seen = shipAt(
        vec2(
            rides.x.mul(cos(heel)).add(rides.y.mul(sin(heel))),
            rides.y
                .mul(cos(heel))
                .sub(rides.x.mul(sin(heel)))
                .sub(sin(time.mul(0.31)).mul(3)),
        ),
    ).toVar();
    color.assign(mix(color, body.mul(0.16), seen.x));
    color.addAssign(vec3(1, 0.62, 0.3).mul(seen.y).mul(0.75));
    return { color, shows: mix(1, smoke, spray), face };
};

/** The wave's material: laid by its `profile` (how far forward, how high, how long up, each to its height) and `turned`. */
export const createTsunamiMaterial = (shared: SharedUniforms, state: TsunamiState): MeshBasicNodeMaterial => {
    const { height, away, apron, leans, veiled, shown, way, walked, time, look: manner } = state;
    const climbs = manner.pace.mul(waveLook.rush);
    const hangs = leans.mul(manner.leans);
    const { aside, crestAt, lipAt } = waveShape;
    const { u_time, u_seaPattern } = shared;
    const material = new MeshBasicNodeMaterial({
        name: 'tsunami',
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        fog: false,
    });
    const profile = attribute<'vec3'>('profile', 'vec3');
    /** Metres along the wave from straight out: a wall right across the horizon, not a ring about the eye. */
    const line = tan(positionGeometry.x.mul(aside)).mul(away);
    const along = line.add(walked).toVarying('v_waveAlong');
    const travelled = profile.z.mul(height).div(climbs).toVarying('v_waveTravelled');
    /** A point `out` metres off and `beside` metres along, on the floor plane about the eye. */
    const laid = (out: Node<'float'>, beside: Node<'float'>) =>
        vec2(way.x.mul(out).sub(way.y.mul(beside)), way.y.mul(out).add(way.x.mul(beside)));
    const haze = horizonAir(shared, normalize(laid(away, line))).toVarying('v_waveHorizon');
    const side = positionGeometry.x.abs().toVarying('v_waveSide');
    const up = positionGeometry.y.toVarying('v_waveUp');
    const lies = attribute<'vec2'>('turned', 'vec2');
    const turned = normalize(vec2(lies.x, lies.y.mul(apron))).toVarying('v_waveTurned');
    material.positionNode = Fn(() => {
        const s = positionGeometry.y;
        const at = line.add(walked).toVar();
        const lift = liftOf(swellAt(at, profile.z.mul(height).div(climbs), time)).toVar();
        const tall = height.mul(crestAlong(at, lift, time, manner.ragged)).toVar();
        const fallen = fallenAlong(at, time).toVar();
        const over = clamp(s.sub(crestAt).div(lipAt - crestAt), 0, 1).toVar();
        const blown = clamp(s.sub(lipAt).div(1 - lipAt), 0, 1).toVar();
        const forward = profile.x
            .mul(apron)
            .add(sin(over.mul(Math.PI * 0.62)).mul(fallen.mul(0.06).add(hangs)))
            .mul(blown.oneMinus())
            .sub(blown.mul(0.3));
        const rise = profile.y
            .add(sin(over.mul(Math.PI)).mul(0.012))
            .sub(over.pow(2).mul(fallen.mul(0.03).add(hangs.mul(0.4))))
            .add(blown.mul(lift.mul(0.1).add(fallen.mul(0.09)).add(hangs.mul(0.5)).add(0.04)));
        const spot = laid(away.sub(forward.mul(tall)), line).toVar();
        return vec3(spot.x, rise.mul(tall), spot.y);
    })();
    // As the sea itself, it lies just inside the far plane, behind everything that is drawn.
    material.vertexNode = Fn(() => {
        const clip = cameraProjectionMatrix.mul(modelViewMatrix).mul(vec4(positionLocal, 1)).toVar();
        return vec4(clip.xy, min(clip.z, clip.w.mul(0.99994)), clip.w);
    })();
    material.outputNode = Fn(() => {
        const ray = positionWorld.sub(cameraPosition).toVar();
        const distance = length(ray).toVar();
        const look = ray.div(distance).toVar();
        const { color, shows, face } = waterOf({ shared, state, along, up, turned, travelled, look, haze });
        const straight = clamp(distance.sub(away).div(away.mul(1.7)), 0, 1).toVar();
        const lost = smoothstep(lostIn.from, lostIn.to, haze.a).toVar();
        // A mist of its own lies along its foot, in banks that drift by.
        const bank = u_seaPattern.sample(vec2(along.add(u_time.mul(7)).div(2300), u_time.mul(0.002))).y;
        const wisp = u_seaPattern.sample(
            vec2(along.add(u_time.mul(11)).div(610), face.mul(height).div(330).sub(u_time.mul(0.01))),
        ).y;
        const low = smoothstep(0.62, 0, face.add(bank.sub(0.5).mul(0.45)).add(wisp.sub(0.5).mul(0.22)));
        const usual = mix(veiled.x, veiled.y, low).toVar();
        // However clear it stands, its foot comes up out of mist, or a dark one meets the bright sea along a cut.
        const veil = mix(usual.max(veiled.y), pow(usual, manner.clear), smoothstep(0, 0.24, face));
        const thick = exp(pow(distance.mul(haze.a).div(5.2), 0.9).negate())
            .oneMinus()
            .min(mix(mix(veil, 1, lost), 0.97, straight));
        const solid = smoothstep(0, 0.02, face)
            .mul(smoothstep(1, 0.92, side))
            .mul(lost.oneMinus());
        return vec4(mix(color, haze.rgb, clamp(thick, 0, 1)), solid.mul(shows).mul(shown).mul(step(0.001, height)));
    })();
    return material;
};
