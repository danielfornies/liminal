import {
    abs,
    attribute,
    cameraPosition,
    Discard,
    dot,
    exp,
    Fn,
    floor,
    fract,
    If,
    length,
    max,
    mix,
    normalize,
    normalWorld,
    positionWorld,
    screenCoordinate,
    sin,
    smoothstep,
    uniform,
    varying,
    vec3,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import { clearnessOf, clearThrough, horizonAir, skyAir } from '../rendering/skyAir';
import { applyAtmosphericFog, atmosphereLayer } from './nodes/air';
import { leftByDark } from './nodes/followingDark';
import type { SharedUniforms } from './sharedUniforms';

/**
 * How bright a stand-in's fill from the room environment is, as a factor on its place's environment
 * intensity: matched by eye against the chunk it stands in for.
 */
export const standInLight = { environmentFill: 0.35 } as const;

const bayer2 = (cell: Node<'vec2'>): Node<'float'> => {
    const whole = floor(cell).toVar();
    return fract(whole.x.div(2).add(whole.y.mul(whole.y).mul(0.75)));
};

/** A 4×4 ordered dither threshold in [0, 1). */
const bayer = (cell: Node<'vec2'>): Node<'float'> => bayer2(cell.mul(0.5)).mul(0.25).add(bayer2(cell));

/**
 * How the last of the land is lost in the air, so the world never ends in an edge against the sky: over which share of the
 * way the ring of stand-ins reaches, and how high over the eye, as the sine of the angle, what stands there keeps its
 * outline. A tower's foot is lost, and its top is not. The air takes it up to `uneven` metres sooner in some places than in
 * others, in banks `banks` metres wide, or it would close in a ring round the eye. Whatever stands upright loses no more
 * than `upright` of itself: only the ground goes, or a dark wall hangs over a pale hole where its foot should be.
 *
 * At the very `rim` whatever stands there pales too, up to `rim.most`, and comes out of the air as the player nears it, or
 * the front of a house would stand out alone before the house behind it is in reach. In sight of the sea it is the water that
 * lies behind the ground, and the land beyond is drawn with it: there only what stands against the sky pales, past
 * `rim.skyline` as such a sine.
 *
 * What the air takes turns the colour of the sky behind it, which in clear air darkens over the horizon towards the zenith,
 * quicker the greater `deepens`: given the air of the horizon itself, a dark ruin would stand white against the blue.
 */
export const farAir = {
    from: 0.72,
    to: 0.97,
    keepsOutline: [0, 0.09],
    uneven: 20,
    banks: 13,
    upright: 0.25,
    rim: { from: 0.74, to: 1.04, skyline: [-0.02, 0.005], most: 0.8 },
    deepens: 5,
} as const;

/** What the air between the eye and `position` makes of `color` there. */
export type ThroughAir = (color: Node<'vec3'>, position: Node<'vec3'>) => Node<'vec3'>;

/**
 * How the things on the skyline are seen: the air before them, how much of what stands at a point is left there, from 0 to
 * 1, and where on the screen their corners go, for what lies past the far plane.
 */
export type SkylineLook = {
    throughAir: ThroughAir;
    remains: (position: Node<'vec3'>) => Node<'float'>;
    corners?: Node<'vec4'>;
};

/** How far the beds of rock run aside of level, in metres, and how much paler or darker one is than the next. */
const farBeds = { wavers: 0.22, contrast: 0.15 } as const;

/** How pale the bed of rock `thick` metres through is that a point lies in, as a factor on the rock's colour. */
const bedAt = (point: Node<'vec3'>, thick: Node<'float'>): Node<'float'> => {
    const waver = sin(point.x.mul(0.31).add(sin(point.z.mul(0.23))))
        .add(sin(point.z.mul(0.37)))
        .mul(farBeds.wavers);
    const depth = point.y.add(waver).div(thick).toVar();
    const toneOf = (bed: Node<'float'>) => fract(sin(bed.mul(12.9898)).mul(43758.5453));
    const bed = floor(depth).toVar();
    const tone = mix(toneOf(bed), toneOf(bed.add(1)), smoothstep(0.7, 1, depth.sub(bed)));
    return mix(1 + farBeds.contrast, 1 - farBeds.contrast, tone);
};

/** What `a_beds` says of a surface that gives its own light: no rock, and nothing shines on it. */
export const burning = -1;

/** How far from the player the stand-ins go, in metres. */
export type StandInReach = { reachMeters: number };

/** `seen` at `positionWorld`, given over to the air of the horizon behind it towards the end of the land. */
const lostInFarAir = (shared: SharedUniforms, seen: Node<'vec3'>, reachMeters: number): Node<'vec3'> => {
    const ray = positionWorld.sub(cameraPosition);
    const { from, to, keepsOutline, uneven, banks, upright, rim, deepens } = farAir;
    const [near, far] = [from * reachMeters, to * reachMeters];
    const horizon = varying(
        Fn(() => {
            const air = vec4(0).toVar();
            // Nearer by nothing is made of it, and it is read in several places.
            If(length(ray.xz).greaterThan(near * 0.7), () => {
                const at = positionWorld.xz.div(banks).toVar();
                const bank = sin(at.x.add(sin(at.y.mul(0.7)).mul(1.3))).mul(sin(at.y.mul(1.1).add(at.x.mul(0.4))));
                air.assign(vec4(horizonAir(shared, normalize(ray.xz)).rgb, bank.mul(0.5).add(0.5).mul(uneven)));
            });
            return air;
        })(),
        'v_standInHorizon',
    );
    // The zenith that way, and how clear the air is before it.
    const overhead = varying(
        Fn(() => {
            const there = cameraPosition.xz.add(normalize(ray.xz).mul(60)).toVar();
            return vec4(skyAir(shared, there, 1).rgb, clearnessOf(skyAir(shared, there, 0)));
        })(),
        'v_standInZenith',
    );
    const away = length(ray.xz).add(horizon.w).toVar();
    const rises = ray.y.div(length(ray)).toVar();
    const overLand = smoothstep(near, far, away)
        .mul(smoothstep(...keepsOutline, rises).oneMinus())
        .mul(mix(upright, 1, smoothstep(0.3, 0.75, abs(normalWorld.y))));
    const atRim = smoothstep(rim.from * reachMeters, rim.to * reachMeters, away)
        .mul(rim.most)
        .toVar();
    const lost = mix(max(overLand, atRim), atRim.mul(smoothstep(...rim.skyline, rises)), shared.u_sea.y).toVar();
    const behind = mix(horizon.rgb, overhead.rgb, exp(max(rises, 0).mul(overhead.w).mul(-deepens)).oneMinus());
    return mix(seen, behind.mul(leftByDark(shared, positionWorld.xz)), lost);
};

/**
 * The one material of every stand-in (see `construction/standIn.ts`): lit by the air of its own place alone,
 * its sky and ground fill and its sun, with no light field, spots or shadows, and fogged with the haze along
 * the view ray like every other surface. The outside of a building is seen through the open air over the roofs
 * instead. Each vertex's `a_presence` dithers its stand-in in and out; `a_albedo` is its colour from far off, and
 * `a_light` the share of its place's fill that reaches it, whether the sun does, and whether it is such an outside. In the
 * ring of stand-ins `a_beds` says how thick the beds of its rock are, if it has any, or that it is {@link burning}.
 */
export const createStandInMaterial = (
    shared: SharedUniforms,
    look: SkylineLook | StandInReach,
): MeshBasicNodeMaterial => {
    const skyline = 'reachMeters' in look ? undefined : look;
    const environmentFill = uniform(standInLight.environmentFill);
    const albedo = attribute<'vec3'>('a_albedo', 'vec3');
    const light = attribute<'vec3'>('a_light', 'vec3');
    const presence = attribute<'float'>('a_presence', 'float');
    const material = new MeshBasicNodeMaterial({ fog: false, transparent: !!skyline });
    if (skyline?.corners) material.vertexNode = skyline.corners;
    // Inside an `Fn`, since the march through the haze needs a shader's statements to stand in.
    material.colorNode = Fn(() => {
        const remains = skyline?.remains(positionWorld).toVar();
        // What the clouds have taken hides nothing behind it, and is not worked out.
        if (remains) Discard(remains.lessThan(0.004));
        const normal = normalize(normalWorld).toVar();
        // The air of the place this surface faces, or the eye's for the outside of a building, as the surface material
        // reads it.
        const point = mix(positionWorld.xz.add(normal.xz.mul(0.6)), cameraPosition.xz, light.z).toVar();
        const sky = atmosphereLayer(shared, point, 0).toVar();
        const ground = atmosphereLayer(shared, point, 1).toVar();
        const sun = atmosphereLayer(shared, point, 2).rgb;
        const fill = mix(ground.rgb, sky.rgb, normal.y.mul(0.5).add(0.5)).mul(light.x);
        const direct = sun.mul(max(dot(normal, shared.u_sunDirection), 0)).mul(light.y);
        const environment = vec3(environmentFill.mul(sky.a).mul(light.x));
        const lit = fill
            .add(direct)
            .mul(1 / Math.PI)
            .add(environment);
        const color = albedo.mul(lit).toVar();
        if (!skyline) {
            const beds = attribute<'float'>('a_beds', 'float').toVar();
            If(beds.greaterThan(0), () => {
                color.mulAssign(bedAt(positionWorld, beds));
            }).ElseIf(beds.lessThan(0), () => {
                color.assign(albedo);
            });
        }
        if (skyline && remains) return vec4(skyline.throughAir(color, positionWorld), remains);

        const seen = vec3(0).toVar();
        // Over the roofs lies the open air the eye is in, and not that of the rooms under them.
        If(light.z.greaterThan(0.5), () => {
            const haze = skyAir(shared, cameraPosition.xz, 0).toVar();
            const away = length(positionWorld.sub(cameraPosition));
            seen.assign(mix(haze.rgb, color, clearThrough(shared, away, positionWorld.y, haze.a)));
        }).Else(() => {
            seen.assign(applyAtmosphericFog(shared, color, positionWorld, { fromSea: false }));
        });
        if ('reachMeters' in look) seen.assign(lostInFarAir(shared, seen, look.reachMeters));
        return vec4(seen, 1);
    })();
    material.maskNode = presence.greaterThanEqual(1).or(bayer(screenCoordinate.xy).lessThan(presence));
    return material;
};
