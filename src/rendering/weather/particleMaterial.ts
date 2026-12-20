import {
    AdditiveBlending,
    Color,
    Float32BufferAttribute,
    InstancedBufferAttribute,
    InstancedBufferGeometry,
    NormalBlending,
    Vector2,
    Vector3,
} from 'three';
import {
    abs,
    attribute,
    cameraPosition,
    cameraProjectionMatrix,
    cameraViewMatrix,
    cos,
    cross,
    dot,
    exp,
    Fn,
    float,
    floor,
    fract,
    length,
    max,
    mix,
    mod,
    normalize,
    positionGeometry,
    pow,
    select,
    sin,
    smoothstep,
    step,
    uniform,
    varying,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import { airChannel } from '../../materials/nodes/air';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { coverAt } from './CoverMap';
import { particleLight } from './particleLight';
import type { ParticleLook, ParticleShape } from './particleLooks';

/** Where a clip-space position puts a mote that should not be drawn: past the far plane. */
const hidden = vec4(0, 0, 2, 1);

/** What a cloud of motes is told each frame: see {@link createParticleMaterial}. */
const createSettings = (look: ParticleLook) => ({
    /** The eye, round which the box of air is kept. */
    center: uniform(new Vector3()),
    boxSize: uniform(new Vector3(look.radius * 2, look.above - look.below, look.radius * 2)),
    /** How far the air has carried the motes since the start, wrapped into the box. */
    travel: uniform(new Vector3()),
    /** Their motion now, which streaks stretch along. */
    motion: uniform(new Vector3(...look.velocity)),
    /** Scales the place's density: rain comes and goes in showers. */
    densityScale: uniform(1),
    /** Radians of view one pixel spans: no mote is drawn thinner than that, or it would shimmer. */
    pixelAngle: uniform(0.001),
});

/** A cloud of motes' material, with what it is told each frame. */
export type ParticleMaterial = MeshBasicNodeMaterial & { settings: ReturnType<typeof createSettings> };

const puffHash = Fn(
    ([point]: [Node<'vec2'>]) => {
        const q = fract(vec3(point.x, point.y, point.x).mul(0.1031)).toVar();
        q.addAssign(dot(q, q.yzx.add(33.33)));
        return fract(q.x.add(q.y).mul(q.z));
    },
    { point: 'vec2', return: 'float' },
);

const puffNoise = Fn(
    ([p]: [Node<'vec2'>]) => {
        const i = floor(p).toVar();
        const f = fract(p).toVar();
        const u = f.mul(f).mul(f.mul(-2).add(3)).toVar();
        return mix(
            mix(puffHash(i), puffHash(i.add(vec2(1, 0))), u.x),
            mix(puffHash(i.add(vec2(0, 1))), puffHash(i.add(vec2(1, 1))), u.x),
            u.y,
        );
    },
    { p: 'vec2', return: 'float' },
);

/** A 2D offset turned by `angle`. */
const turned = (offset: Node<'vec2'>, angle: Node<'float'>): Node<'vec2'> => {
    const c = cos(angle).toVar();
    const s = sin(angle).toVar();
    return vec2(offset.x.mul(c).sub(offset.y.mul(s)), offset.x.mul(s).add(offset.y.mul(c)));
};

/** How much of a mote of `shape` covers a point of its quad, `corner` from -1 to 1 across it. */
const moteShape = (
    shape: ParticleShape,
    mist: boolean,
    corner: Node<'vec2'>,
    seed: Node<'float'>,
    time: Node<'float'>,
): Node<'float'> => {
    const radiusSquared = dot(corner, corner);
    switch (shape) {
        case 'streak':
            // Thin across, tapering at both ends.
            return corner.x
                .mul(corner.x)
                .oneMinus()
                .mul(smoothstep(0.35, 1, abs(corner.y)).oneMinus());
        case 'puff': {
            // A soft round wisp, torn by noise that drifts through it; mist lies in long strands.
            const drift = mist
                ? corner.mul(vec2(1.1, 3.2)).add(vec2(seed.mul(17).add(time.mul(0.05)), seed.mul(9)))
                : corner.mul(1.6).add(vec2(seed.mul(17), seed.mul(9).sub(time.mul(0.12))));
            const torn = puffNoise(drift)
                .mul(0.55)
                .add(puffNoise(drift.mul(2.3).add(4.1)).mul(0.45));
            return pow(max(radiusSquared.oneMinus(), 0), 1.6).mul(smoothstep(0.2, 0.8, torn));
        }
        case 'flake':
            return smoothstep(0.55, 1, radiusSquared).oneMinus();
        case 'mote':
        case 'glow':
            return exp(radiusSquared.mul(-4)).mul(step(radiusSquared, 1));
    }
};

/** One mote's own draws, read once per corner: see {@link createParticleGeometry}. */
type MoteDraws = {
    /** Where it starts in the box, as fractions of it; or for mist, where it rises from, in the world. */
    seed: Node<'vec3'>;
    /** Its threshold of density to show, its size, its phase, and a spare draw. */
    random: Node<'vec4'>;
    phase: Node<'float'>;
    scale: Node<'float'>;
};

/** Where a mote is this frame, how much of it shows there, and how large it is. */
type PlacedMote = { at: Node<'vec3'>; alpha: Node<'float'>; scale: Node<'float'> };

/**
 * A wisp lifting off the water, spreading and thinning as it goes, then another in its place: most of the steam
 * lies low along the surface.
 */
const placeMist = (look: ParticleLook, shared: SharedUniforms, draws: MoteDraws): PlacedMote => {
    const { seed, random, phase, scale } = draws;
    const life = fract(shared.u_time.div(random.y.mul(7).add(8)).add(random.z)).toVar();
    const swirl = shared.u_time.mul(0.13).add(phase);
    const at = seed
        .add(vec3(0, life.mul(life).mul(0.6).add(0.06), 0))
        .add(vec3(sin(swirl), 0, cos(swirl.mul(0.83))).mul(life.mul(0.4)));
    const alpha = pow(sin(life.mul(3.1416)), 1.5)
        .mul(random.x)
        .mul(look.opacity);
    return { at, alpha, scale: scale.mul(life.mul(0.6).add(0.7)) };
};

/**
 * A mote carried through the box of air kept round the eye, wandering as it goes, shown only where its place has
 * some, and thinning towards the box's sides, floor and top.
 */
const placeInBox = (
    look: ParticleLook,
    shared: SharedUniforms,
    settings: ReturnType<typeof createSettings>,
    channel: number,
    draws: MoteDraws,
): PlacedMote => {
    const { center, boxSize, travel, densityScale } = settings;
    const { seed, random, phase, scale } = draws;
    const boxMin = vec3(
        center.x.sub(boxSize.x.mul(0.5)),
        center.y.add(look.below),
        center.z.sub(boxSize.z.mul(0.5)),
    ).toVar();
    const wander = shared.u_time.mul(look.wanderHertz * Math.PI * 2).mul(random.y.mul(0.6).add(0.7));
    const at = boxMin
        .add(mod(seed.mul(boxSize).add(travel).sub(boxMin), boxSize))
        .add(
            vec3(
                sin(wander.add(phase)),
                sin(wander.mul(0.71).add(phase.mul(1.7))).mul(0.5),
                cos(wander.mul(0.83).add(phase.mul(2.3))),
            ).mul(look.wander),
        )
        .toVar();
    const density = airChannel(shared, at.xz, channel).mul(densityScale).div(look.fullDensity);
    const fromCenter = at.sub(center);
    const top = center.y.add(look.below).add(boxSize.y);
    let alpha: Node<'float'> = smoothstep(random.x.mul(0.92), random.x.mul(0.92).add(0.08), density)
        .mul(look.opacity)
        .mul(smoothstep(0.75, 1, length(fromCenter.xz).div(boxSize.x.mul(0.5))).oneMinus())
        .mul(smoothstep(boxMin.y, boxMin.y.add(0.6), at.y))
        .mul(smoothstep(top.sub(0.8), top, at.y).oneMinus());
    if (look.fromSky) {
        // Under a roof, an awning or a ceiling it does not fall; some drops catch more light than others.
        alpha = select(at.y.lessThan(coverAt(shared, at.xz).sub(0.05)), float(0), alpha).mul(
            random.w.mul(0.55).add(0.45),
        );
    }
    return { at, alpha, scale };
};

/** The colour a mote at `at` shows and how much of it, as its shape takes the light and the haze `fog` leaves. */
const moteLit = (
    look: ParticleLook,
    shared: SharedUniforms,
    mote: { at: Node<'vec3'>; alpha: Node<'float'>; fog: Node<'float'>; random: Node<'vec4'> },
): { tint: Node<'vec3'>; alpha: Node<'float'> } => {
    const { at, alpha, fog, random } = mote;
    const color = uniform(new Color(look.color));
    if (look.shape === 'glow') {
        // A firefly glows for a second or so, then goes dark for several.
        const flash = fract(shared.u_time.div(random.w.mul(4).add(3)).add(random.z)).toVar();
        return {
            tint: color.mul(look.glow ?? 0).mul(fog),
            alpha: alpha.mul(smoothstep(0, 0.08, flash)).mul(smoothstep(0.12, 0.35, flash).oneMinus()),
        };
    }
    if (look.shape === 'streak' || look.shape === 'mote') {
        return { tint: particleLight(shared, at).mul(color).mul(fog), alpha };
    }
    // Matter, seen through the haze: the haze takes over from it as it recedes.
    return { tint: particleLight(shared, at).mul(color), alpha: alpha.mul(fog) };
};

/**
 * Where a corner of a mote drawn facing the eye lands, `offset` metres from its middle in the view: flakes tumble,
 * and puffs other than mist slowly turn.
 */
const facingClip = (
    look: ParticleLook,
    shared: SharedUniforms,
    draws: MoteDraws & { mist: boolean },
    at: Node<'vec3'>,
    offset: Node<'vec2'>,
): Node<'vec4'> => {
    const { random, phase } = draws;
    const { u_time } = shared;
    const view = cameraViewMatrix.mul(vec4(at, 1)).toVar();
    let turnedOffset = offset;
    if (look.shape === 'flake') {
        // Tumbling: turning in the view, and narrowing as it turns edge on.
        const spin = u_time.mul(random.w.mul(2.5).add(1.5)).add(phase).toVar();
        const narrowed = abs(cos(spin.mul(0.7)))
            .mul(0.75)
            .add(0.25);
        turnedOffset = turned(vec2(offset.x.mul(narrowed), offset.y), spin);
    }
    if (look.shape === 'puff' && !draws.mist) {
        turnedOffset = turned(turnedOffset, phase.add(u_time.mul(0.05).mul(random.w.sub(0.5))));
    }
    return cameraProjectionMatrix.mul(vec4(view.xy.add(turnedOffset), view.zw));
};

/** Where a corner of a streak lands: drawn along the motion, turned across to face the eye. */
const streakClip = (
    at: Node<'vec3'>,
    toEye: Node<'vec3'>,
    motion: Node<'vec3'>,
    corner: Node<'vec2'>,
    extent: Node<'vec2'>,
): { clip: Node<'vec4'>; shown: Node<'bool'> } => {
    const along = normalize(motion).toVar();
    const across = cross(along, toEye).toVar();
    const acrossLength = length(across).toVar();
    const world = at
        .add(across.div(max(acrossLength, 1e-4)).mul(corner.x.mul(extent.x)))
        .add(along.mul(corner.y.mul(extent.y)));
    return {
        clip: cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(world, 1))),
        shown: acrossLength.greaterThanEqual(1e-4),
    };
};

/**
 * The material motes of `look` are drawn with, one per instance of a unit quad. Everything a mote needs is
 * worked out once per corner, so the fragments only shape it: where it is, whether its place has any of it, how
 * it is lit and fogged. `channel` is where their density sits in the air (see `particleChannels`); without one,
 * as for steam rising off pools, the motes sit where `PoolMist` puts them instead of filling a box.
 */
export const createParticleMaterial = (
    look: ParticleLook,
    shared: SharedUniforms,
    channel?: number,
): ParticleMaterial => {
    const settings = createSettings(look);
    const { motion, pixelAngle } = settings;
    const size = uniform(new Vector2(...look.size));
    const near = uniform(new Vector2(...look.near));
    const { shape } = look;
    const mist = channel === undefined;
    const random = attribute<'vec4'>('a_random', 'vec4');
    const draws: MoteDraws = {
        seed: attribute<'vec3'>('a_seed', 'vec3'),
        random,
        phase: random.z.mul(Math.PI * 2).toVar(),
        scale: random.y.mul(0.8).add(0.6).toVar(),
    };
    const placed = mist ? placeMist(look, shared, draws) : placeInBox(look, shared, settings, channel, draws);
    const at = vec3(placed.at).toVar();
    const moteScale = float(placed.scale).toVar();
    const toEye = cameraPosition.sub(at).toVar();
    const distance = length(toEye).toVar();
    const optical = shared.u_fogDensity.mul(distance);
    const fog = exp(optical.mul(optical).negate()).toVar();
    const lit = moteLit(look, shared, {
        at,
        alpha: float(placed.alpha).mul(smoothstep(near.x, near.y, distance)),
        fog,
        random,
    });

    const corner = positionGeometry.xy;
    const pixel = distance.mul(pixelAngle).toVar();
    const width = size.x.mul(moteScale).toVar();
    // Kept at least a pixel and a half wide, the light it catches spread over the width it is drawn.
    const drawnWidth = max(width, pixel.mul(1.5)).toVar();
    const shownAlpha = (
        shape === 'puff' || shape === 'flake' ? lit.alpha : lit.alpha.mul(width.div(drawnWidth))
    ).toVar();
    const extent = vec2(drawnWidth, max(size.y.mul(moteScale), pixel.mul(shape === 'streak' ? 2 : 1.5)));
    let clip: Node<'vec4'>;
    let shown: Node<'bool'> = shownAlpha.greaterThanEqual(0.002);
    if (shape === 'streak') {
        const streak = streakClip(at, toEye, motion, corner, extent);
        clip = streak.clip;
        shown = shown.and(streak.shown);
    } else {
        clip = facingClip(look, shared, { ...draws, mist }, at, corner.mul(extent));
    }

    const material = new MeshBasicNodeMaterial({
        name: `particles:${shape}`,
        transparent: true,
        depthWrite: false,
        blending: look.blending === 'add' ? AdditiveBlending : NormalBlending,
        fog: false,
    });
    material.vertexNode = select(shown, clip, hidden);
    const quadCorner = varying(corner.mul(2));
    const coverage = moteShape(shape, mist, quadCorner, varying(random.w), shared.u_time);
    material.colorNode = vec4(varying(lit.tint), varying(shownAlpha).mul(coverage));
    return Object.assign(material, { settings });
};

/**
 * A unit quad drawn once for each of `count` motes, with room for each one's `a_seed` (where it starts) and
 * `a_random` (its threshold, size, phase and a spare draw), filled by the caller.
 */
export const createParticleGeometry = (count: number): InstancedBufferGeometry => {
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute(
        'position',
        new Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3),
    );
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.setAttribute('a_seed', new InstancedBufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute('a_random', new InstancedBufferAttribute(new Float32Array(count * 4), 4));
    geometry.instanceCount = count;
    return geometry;
};
