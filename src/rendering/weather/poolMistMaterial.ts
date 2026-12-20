import { Color, NormalBlending } from 'three';
import {
    abs,
    attribute,
    cameraPosition,
    cameraProjectionMatrix,
    cameraViewMatrix,
    cameraWorldMatrix,
    cos,
    Discard,
    exp,
    Fn,
    fract,
    If,
    length,
    max,
    mix,
    positionGeometry,
    pow,
    select,
    sin,
    smoothstep,
    uniform,
    varying,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import type { Vec2 } from '../../types/geometry';
import { particleLight } from './particleLight';
import { hidden, puffNoise } from './particleMaterial';

/** How one kind of wisp looks and moves over the water. */
type WispLook = {
    /** Width and height when it first lifts, in metres. */
    size: Vec2;
    /** How much wider and taller it has grown by the time it fades. */
    growth: Vec2;
    opacity: number;
    /** Shortest and longest lifetimes, in seconds. */
    seconds: Vec2;
    /** Its middle's height over the water when it lifts and when it fades, in metres. */
    lift: Vec2;
    /** How fast the steam flows up through it, metres a second. */
    flow: number;
    /** How far it sways, in metres. */
    sway: number;
};

const poolMistLooks = {
    /** A low bank lying along the water, drawn out in strands, slow to come and go. */
    blanket: {
        size: [2.6, 0.5],
        growth: [0.5, 0.4],
        opacity: 0.24,
        seconds: [10, 18],
        lift: [0.16, 0.3],
        flow: 0.05,
        sway: 0.06,
    },
    /** A wisp curling up off the surface, rising faster as it goes and fraying apart. */
    plume: {
        size: [0.7, 0.9],
        growth: [1, 0.9],
        opacity: 0.32,
        seconds: [4, 7],
        lift: [0.2, 1.2],
        flow: 0.3,
        sway: 0.16,
    },
} as const satisfies Record<string, WispLook>;

/** The kinds of wisp, as `a_kind` holds them: 0 a blanket, 1 a plume. */
export type WispKind = keyof typeof poolMistLooks;

const mistConfig = {
    color: '#eef0ef',
    /** Distance from the eye, in metres, within which a wisp fades rather than smear across the lens. */
    near: [0.6, 1.6],
    /** How fast the draught over the pools carries the steam, metres a second. */
    draught: 0.05,
    /** Height over the water, in metres, through which a wisp fades in from nothing at the surface. */
    surface: 0.16,
} as const;

/** One of each look's settings, as a node chosen per wisp by `plume`, 0 or 1. */
const byKind = (plume: Node<'float'>, pick: (look: WispLook) => number): Node<'float'> =>
    mix(pick(poolMistLooks.blanket), pick(poolMistLooks.plume), plume);

/** A pair of each look's settings, as {@link byKind}. */
const pairByKind = (plume: Node<'float'>, pick: (look: WispLook) => Vec2): Node<'vec2'> =>
    vec2(
        byKind(plume, (look) => pick(look)[0]),
        byKind(plume, (look) => pick(look)[1]),
    );

/** One wisp's own draws, as `PoolMist` lays them in its attributes. */
type WispDraws = {
    /** Where it rises from, on the water. */
    from: Node<'vec3'>;
    /** 0 for the bank, 1 for a plume. */
    plume: Node<'float'>;
    strength: Node<'float'>;
    lifetime: Node<'float'>;
    /** Where in its life it is at time 0, from 0 to 1. */
    start: Node<'float'>;
    seed: Node<'float'>;
};

/** Where a wisp is now, how far through its life, and how large it has grown. */
const wispMotion = (
    time: Node<'float'>,
    draws: WispDraws,
): { at: Node<'vec3'>; life: Node<'float'>; size: Node<'vec2'> } => {
    const { from, plume, lifetime, start } = draws;
    const seconds = pairByKind(plume, ({ seconds }) => seconds).toVar();
    const lasts = mix(seconds.x, seconds.y, lifetime).toVar();
    const life = fract(time.div(lasts).add(start)).toVar();
    const age = life.mul(lasts);
    // Plumes rise faster as they go; the bank barely lifts.
    const lift = pairByKind(plume, ({ lift }) => lift).toVar();
    const height = mix(lift.x, lift.y, pow(life, plume.mul(0.5).add(1)));
    // One slow draught over all the pools, turning now and then, and each wisp wandering about it.
    const heading = time.mul(0.023).add(sin(time.mul(0.061)).mul(1.3));
    const phase = start.mul(Math.PI * 2);
    const drift = vec2(cos(heading), sin(heading))
        .mul(age.mul(mistConfig.draught))
        .add(
            vec2(sin(age.mul(0.9).add(phase)), cos(age.mul(0.7).add(phase.mul(1.3)))).mul(
                byKind(plume, ({ sway }) => sway).mul(life),
            ),
        );
    const grown = pairByKind(plume, ({ growth }) => growth)
        .mul(life)
        .add(1);
    return {
        at: from.add(vec3(drift.x, height, drift.y)),
        life,
        size: pairByKind(plume, ({ size }) => size)
            .mul(grown)
            .mul(lifetime.mul(0.5).add(0.75)),
    };
};

/** How much of a wisp at `at` shows to the eye, through its life and the haze. */
const wispAlpha = (shared: SharedUniforms, at: Node<'vec3'>, life: Node<'float'>, draws: WispDraws): Node<'float'> => {
    const { plume, strength } = draws;
    const toEye = cameraPosition.sub(at).toVar();
    const distance = length(toEye).toVar();
    const optical = shared.u_fogDensity.mul(distance);
    // A plume comes and goes quickly, and fades as it climbs; the bank lingers.
    const fading = smoothstep(0, mix(0.2, 0.12, plume), life).mul(
        smoothstep(mix(0.55, 0.3, plume), 1, life).oneMinus(),
    );
    // Across the water the eye looks through a long run of the low steam, from above through little of it.
    const across = mix(1.5, 0.45, smoothstep(0.08, 0.7, abs(toEye.y).div(distance)));
    return fading
        .mul(strength)
        .mul(byKind(plume, ({ opacity }) => opacity))
        .mul(across)
        .mul(smoothstep(mistConfig.near[0], mistConfig.near[1], distance))
        .mul(exp(optical.mul(optical).negate()));
};

/** What a wisp's fragments are told of it: see {@link wispCoverage}. */
type WispShape = {
    /** From -1 to 1 across the quad. */
    corner: Node<'vec2'>;
    /** Half its width and height, in metres. */
    metres: Node<'vec2'>;
    /** How high over the water this point of it stands, in metres. */
    above: Node<'float'>;
    life: Node<'float'>;
    plume: Node<'float'>;
    seed: Node<'float'>;
};

/** How much of a wisp covers a point of its quad; points it leaves bare are discarded. */
const wispCoverage = (time: Node<'float'>, shape: WispShape): Node<'float'> => {
    const { corner, metres, above, life, plume, seed } = shape;
    const up = corner.y.add(1).mul(0.5);
    // A soft lens for the bank; a plume narrows as it rises and thins towards its top.
    const sideways = corner.x.div(mix(1, mix(1, 0.5, up), plume));
    const envelope = pow(max(sideways.mul(sideways).oneMinus(), 0), 1.5)
        .mul(pow(max(corner.y.mul(corner.y).oneMinus(), 0), mix(1.5, 1, plume)))
        .mul(mix(1, up.mul(-0.6).add(1), plume))
        .mul(smoothstep(0, mistConfig.surface, above))
        .toVar();
    If(envelope.lessThan(0.003), () => {
        Discard();
    });

    // Noise in metres, flowing up through the wisp and curling more the higher it has climbed: the bank's drawn
    // out along the water, a plume's up it.
    const point = corner.mul(metres).toVar();
    const curl = sin(
        point.y
            .mul(mix(2, 4, plume))
            .add(time.mul(0.6))
            .add(seed.mul(6.28)),
    )
        .mul(mix(0.08, 0.2, plume))
        .mul(up);
    const flow = time.mul(byKind(plume, ({ flow }) => flow));
    const drifted = vec2(point.x.add(curl).add(seed.mul(17)), point.y.add(seed.mul(9)).sub(flow))
        .mul(mix(vec2(1, 3), vec2(2.2, 1.6), plume))
        .toVar();
    const strands = puffNoise(drifted)
        .mul(0.5)
        .add(puffNoise(drifted.mul(2.1).add(3.7)).mul(0.3))
        .add(puffNoise(drifted.mul(4.3).add(9.1)).mul(0.2));
    // As it ages the thinner steam goes first, and the wisp breaks into strands before it is gone.
    const threshold = mix(0.28, 0.55, life).toVar();
    return envelope.mul(smoothstep(threshold, threshold.add(0.3), strands));
};

/**
 * The material steam rising off pools is drawn with, one wisp per instance of a unit quad facing the eye, placed
 * by `PoolMist`. Each wisp lifts off the water, drifts on the draught and sways, grows and frays as the steam
 * flows up through it, then fades and another lifts in its place. It fades in from the surface rather than
 * being cut off by it, and shows more thickly looked at across the water than from above.
 */
export const createPoolMistMaterial = (shared: SharedUniforms): MeshBasicNodeMaterial => {
    const random = attribute<'vec4'>('a_random', 'vec4');
    const draws: WispDraws = {
        from: attribute<'vec3'>('a_seed', 'vec3'),
        plume: attribute<'float'>('a_kind', 'float'),
        strength: random.x,
        lifetime: random.y,
        start: random.z,
        seed: random.w,
    };
    const motion = wispMotion(shared.u_time, draws);
    const at = vec3(motion.at).toVar();
    const size = vec2(motion.size).toVar();
    const alpha = wispAlpha(shared, at, motion.life, draws).toVar();
    const corner = positionGeometry.xy;
    const offset = corner.mul(size).toVar();
    const view = cameraViewMatrix.mul(vec4(at, 1)).toVar();
    const material = new MeshBasicNodeMaterial({
        name: 'particles:mist',
        transparent: true,
        depthWrite: false,
        blending: NormalBlending,
        fog: false,
    });
    material.vertexNode = select(
        alpha.greaterThanEqual(0.002),
        cameraProjectionMatrix.mul(vec4(view.xy.add(offset), view.zw)),
        hidden,
    );

    const tint = particleLight(shared, at).mul(uniform(new Color(mistConfig.color)));
    // Each point's height over the water, its offset turned from the view into the world.
    const above = at.y.sub(draws.from.y).add(cameraWorldMatrix.mul(vec4(offset, 0, 0)).y);
    const shape: WispShape = {
        corner: varying(corner.mul(2)),
        metres: varying(size.mul(0.5)),
        above: varying(above),
        life: varying(motion.life),
        plume: varying(draws.plume),
        seed: varying(draws.seed),
    };
    material.colorNode = Fn(() => vec4(varying(tint), varying(alpha).mul(wispCoverage(shared.u_time, shape))))();
    return material;
};
