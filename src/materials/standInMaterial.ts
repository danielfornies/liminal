import {
    attribute,
    cameraPosition,
    Discard,
    dot,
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
    uniform,
    vec3,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import { clearThrough, skyAir } from '../rendering/skyAir';
import { applyAtmosphericFog, atmosphereLayer } from './nodes/air';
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

/**
 * The one material of every stand-in (see `construction/standIn.ts`): lit by the air of its own place alone,
 * its sky and ground fill and its sun, with no light field, spots or shadows, and fogged with the haze along
 * the view ray like every other surface. The outside of a building is seen through the open air over the roofs
 * instead. Each vertex's `a_presence` dithers its stand-in in and out; `a_albedo` is its colour from far off, and
 * `a_light` the share of its place's fill that reaches it, whether the sun does, and whether it is such an outside.
 */
export const createStandInMaterial = (shared: SharedUniforms, skyline?: SkylineLook): MeshBasicNodeMaterial => {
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
        const color = albedo.mul(
            fill
                .add(direct)
                .mul(1 / Math.PI)
                .add(environment),
        );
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
        return vec4(seen, 1);
    })();
    material.maskNode = presence.greaterThanEqual(1).or(bayer(screenCoordinate.xy).lessThan(presence));
    return material;
};
