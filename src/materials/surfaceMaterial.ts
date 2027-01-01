import { Color, type Material } from 'three';
import {
    atan,
    BRDF_Lambert,
    bool,
    cameraPosition,
    cameraViewMatrix,
    cameraWorldMatrix,
    clamp,
    cos,
    diffuseColor,
    diffuseContribution,
    dot,
    exp,
    Fn,
    faceDirection,
    float,
    fwidth,
    getDistanceAttenuation,
    getRoughness,
    If,
    int,
    length,
    luminance,
    materialColor,
    materialReference,
    materialRoughness,
    max,
    metalness,
    min,
    mix,
    modelWorldMatrix,
    normalGeometry,
    normalize,
    normalLocal,
    normalView,
    normalWorld,
    normalWorldGeometry,
    positionGeometry,
    positionLocal,
    positionView,
    positionViewDirection,
    positionWorld,
    pow,
    reflect,
    roughness,
    select,
    sin,
    smoothstep,
    step,
    texture,
    uv,
    varying,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import {
    type LightingModelDirectInput,
    MeshBasicNodeMaterial,
    MeshPhysicalNodeMaterial,
    MeshStandardNodeMaterial,
    type Node,
    type NodeBuilder,
    type NodeMaterial,
    PhysicalLightingModel,
} from 'three/webgpu';
import { channels } from '../rendering/atmosphere/atmosphereBlend';
import { carriedPosition, shadowsAtRest } from '../rendering/weather/treeSway';
import { alongWind, windGustAt } from '../rendering/weather/wind';
import { unit2 } from '../shared/geometry';
import type { Vec2 } from '../types/geometry';
import type { Motion } from '../types/machinery';
import type { StandardSpec } from './materialSpec';
import { movedPosition } from './movedPosition';
import {
    airChannel,
    applyAtmosphericFog,
    atmosphereLayer,
    lightFieldOn,
    openAt,
    sampleLightField,
    seaDepthAt,
} from './nodes/air';
import { bedroomBeyond } from './nodes/bedroomBeyond';
import { causticPattern } from './nodes/caustics';
import { contactLightThrough, contactShadowsAt, fillThrough } from './nodes/contactShade';
import { drivenPosition } from './nodes/drives';
import { fanOpening } from './nodes/fan';
import { mirroredAlpha, withReflection } from './nodes/floorMirror';
import { grainOn, grimeOn } from './nodes/grain';
import { type LavaFlow, lavaColor } from './nodes/lava';
import { baseNormalOf, lightingContextOf, replaceNormal } from './nodes/lightingContext';
import { namedLoop } from './nodes/namedLoop';
import { nodeOf } from './nodes/nodeOf';
import { pairedNormalOf } from './nodes/pairedNormal';
import { hasRoomSheens, roomSheenAt } from './nodes/roomSheen';
import { daylightLeft, dryOver, seaSoaked, surgeUnder } from './nodes/sea';
import { lightOffSea, seaOnSurface } from './nodes/seaRooms';
import { snowOn } from './nodes/snowCover';
import { solidFbm, solidPattern } from './nodes/solidPattern';
import { gatherSpots, pointReach, type SpotLight, storeyOf } from './nodes/spots';
import { leftByTiredLamp } from './nodes/tiredLamp';
import { waderChurn, waterFocusAt, waterHeightAt } from './nodes/waterDisturbance';
import { brimOf, wetnessOn, worldToView } from './nodes/wetness';
import type { PaintTable } from './PaintTable';
import type { SharedUniforms } from './sharedUniforms';

/** World height of the frame a surface was built in: its chunk's floor, which caustics and running water measure from. */
const floorPlane = modelWorldMatrix.mul(vec4(0, 0, 0, 1)).y;

/** What a surface worked out before it is lit, for its lighting and its finish to read. */
type Finish = {
    /** Roughness after the pattern, grain and water, before three.js clamps it for lighting. */
    roughness: Node<'float'>;
    /** The surface's own normal, without bumps, in world space. */
    surfaceNormal: Node<'vec3'>;
    /** The surface's own normal with its bumps, in view space. */
    normal: Node<'vec3'>;
    rainGloss: Node<'float'>;
    /** How much of the bright line lies here where dark water standing in the room clings to it. */
    clings: Node<'float'>;
    /** The small shadows of the lamps that light the view most (see `contactShadowsAt`). */
    contactShadows: Node<'vec3'>;
};

/** Light that soaks into a surface and comes out tinted `color` on its shadowed side. */
type Translucency = { color: Node<'color'>; wrap: Node<'float'> };

/**
 * three.js's physical lighting with the air of the surface's own place. The sun (the one directional light)
 * takes its colour and strength from the atmosphere map. Every fixture's point light is stopped by the walls
 * between it and the surface (see `pointReach`), so a lamp lights its own room, not the next, and is not
 * shaded at all where the walls shut it out. The sky and ground fill, the light field and the spots come in
 * with the indirect light.
 */
/** The colour of a light as it arrives at the surface, shadows and all. */
const colourOf = (input: LightingModelDirectInput): Node<'vec3'> =>
    nodeOf<'vec3'>(input.lightColor, 'The light colour');

/** How far over the eye the outside of a building reads how much of the sky reaches it, clear of what stands about. */
const outsideAbove = 5;

/** How far off a surface it reads the light field, in metres: a wall reads the room it faces rather than the one behind it. */
const lightFieldOff = 0.6;

/** How many times as far as it leans a bump looks aside for its light, so that relief turned to the lamps stands out from that turned away. */
const lightFieldLean = 2.6;

/** How bright a room mirrors against the light that falls on the surface, whose lamps' own light it leaves out. */
const roomSheenStrength = 1.25;

/**
 * Where a surface takes its air and its lamps from, read once for all its lights: `point`, a little off it towards
 * the room it faces, or where the eye is for the outside of a building, how `open` that is to the sky, the height of the `storey` it stands on, and the
 * `water` over it, where the sea reaches it.
 */
type Place = {
    point: Node<'vec2'>;
    open: Node<'float'>;
    storey: Node<'float'>;
    water: WaterOver | null;
    /** The light of the shapes near the player. */
    spots: SpotLight;
};

/** How many metres of sea lie over a surface (`drowned`), and how much of the daylight they let through. */
type WaterOver = { drowned: Node<'float'>; daylight: Node<'vec3'> };

const waterOver = (shared: SharedUniforms): WaterOver => {
    const drowned = seaDepthAt(shared, positionWorld).toVar();
    // Shut in a lock, no day comes in however little water is left overhead.
    return { drowned, daylight: daylightLeft(shared, drowned).mul(shared.u_seaOutward.w.oneMinus()).toVar() };
};

class SurfaceLightingModel extends PhysicalLightingModel {
    private place: Place | null = null;

    constructor(
        private readonly shared: SharedUniforms,
        private readonly surfaceFinish: Finish,
        private readonly translucency: Translucency | null,
        private readonly kind: { mirrors: boolean; bySea: boolean; outside: boolean },
        flags: ConstructorParameters<typeof PhysicalLightingModel> = [],
    ) {
        super(...flags);
    }

    start(builder: NodeBuilder): void {
        const { surfaceNormal, rainGloss } = this.surfaceFinish;
        // Gathered before anything else is worked out: their many shapes need the most room (see `rendering/AGENTS.md`, Measuring).
        const spots = gatherSpots(this.shared, positionWorld, normalWorld, surfaceNormal, rainGloss);
        const point = (this.kind.outside ? cameraPosition.xz : positionWorld.xz.add(normalWorld.xz.mul(0.6))).toVar();
        this.place = {
            point,
            open: openAt(this.shared, point).toVar(),
            storey: storeyOf(this.shared, positionWorld, normalWorld).toVar(),
            water: this.kind.bySea ? waterOver(this.shared) : null,
            spots,
        };
        // three.js gathers every light from here.
        super.start(builder);
    }

    private get ownPlace(): Place {
        if (!this.place) throw new Error('A surface was lit before its lighting was started');
        return this.place;
    }

    direct(input: LightingModelDirectInput, builder: NodeBuilder): void {
        const { point, open, water } = this.ownPlace;
        const sun = atmosphereLayer(this.shared, point, 2, open).rgb;
        const airSun = (
            water ? sun.mul(water.daylight).mul(sunGathered(this.shared, positionWorld, water.drowned)) : sun
        ).toVar();
        const sunlight = vec3(0).toVar();
        // Its shadows are looked up only where any of it comes in.
        If(airSun.greaterThan(0).any().and(this.catches(input)), () => {
            sunlight.assign(colourOf(input).mul(airSun));
        });
        // three.js would set these to nothing where they are first named: within the `If`, or anew for each lamp.
        const { directDiffuse, directSpecular } = input.reflectedLight;
        nodeOf<'vec3'>(directDiffuse, 'The direct diffuse light').assign(vec3(0));
        nodeOf<'vec3'>(directSpecular, 'The direct specular light').assign(vec3(0));
        If(sunlight.greaterThan(0).any(), () => {
            this.shine({ ...input, lightColor: sunlight }, builder);
        });
        this.shineLamps(input, builder);
    }

    /**
     * Whether a light can reach the side of the surface in view: one with its back to the light takes none, but
     * for what soaks through it. A clear coat keeps a normal of its own, so it is never left out.
     */
    private catches(input: LightingModelDirectInput): Node<'bool'> {
        if (this.clearcoat) return bool(true);

        const facing = dot(normalView, nodeOf<'vec3'>(input.lightDirection, 'The light direction'));
        return facing.greaterThan(this.translucency ? this.translucency.wrap.negate() : 0);
    }

    /** The light of the lamps near the player (`u_lamps`), in one loop, which keeps the shader short. */
    private shineLamps(input: LightingModelDirectInput, builder: NodeBuilder): void {
        const { shared } = this;
        namedLoop('lamp', { start: 0, end: int(shared.u_lampsLit) }, (index) => {
            const lamp = shared.u_lamps.element(index.mul(2)).toVar();
            const toLamp = lamp.xyz.sub(positionWorld).toVar();
            // Nothing of a lamp that is out, or further off than it shines, reaches the surface.
            If(dot(toLamp, toLamp).lessThan(lamp.w.mul(lamp.w)), () => {
                const reach = pointReach(shared, index, lamp, positionWorld, normalWorld, this.ownPlace.storey);
                // The lamps that light the view most also throw small shadows past what stands near the surface.
                reach.mulAssign(contactLightThrough(shared, index, this.surfaceFinish.contactShadows));
                // Most lamps reach only a part of the view: skip the rest rather than shade every lamp at every pixel.
                If(reach.greaterThan(0), () => {
                    const lightVector = cameraViewMatrix.mul(vec4(toLamp, 0)).xyz.toVar();
                    const falloff = getDistanceAttenuation({
                        lightDistance: length(lightVector),
                        cutoffDistance: lamp.w,
                        decayExponent: float(2),
                    });
                    const lightColor = shared.u_lamps.element(index.mul(2).add(1)).rgb.mul(falloff.mul(reach));
                    const lightDirection = normalize(lightVector);
                    this.shine({ ...input, lightDirection, lightColor }, builder);
                });
            });
        });
    }

    /** The light field a little off the surface. The outside of a building has none of the lamps of the rooms under it. */
    private lampsHere(): Node<'vec4'> {
        const { surfaceNormal } = this.surfaceFinish;
        const towards = mix(surfaceNormal, normalWorld, lightFieldLean).mul(lightFieldOff);
        if (!this.kind.outside) return lightFieldOn(this.shared, positionWorld.add(towards), normalWorld);

        return vec4(0, 0, 0, sampleLightField(this.shared, cameraPosition.add(vec3(0, outsideAbove, 0))).a);
    }

    /** three.js's direct light, with some of it wrapped round past the shadow line if the surface is translucent. */
    private shine(input: LightingModelDirectInput, builder: NodeBuilder): void {
        super.direct(input, builder);
        if (!this.translucency) return;

        const { color, wrap } = this.translucency;
        const lightDirection = nodeOf<'vec3'>(input.lightDirection, 'The light direction');
        const lightColor = colourOf(input);
        const directDiffuse = nodeOf<'vec3'>(input.reflectedLight.directDiffuse, 'The direct diffuse light');
        const dotNL = dot(normalView, lightDirection).clamp();
        const wrapped = dot(normalView, lightDirection).add(wrap).div(wrap.add(1)).clamp();
        directDiffuse.addAssign(
            wrapped
                .sub(dotNL)
                .mul(lightColor)
                .mul(color)
                .mul(nodeOf<'vec3'>(BRDF_Lambert({ diffuseColor: diffuseContribution }), 'The diffuse light')),
        );
    }

    indirect(builder: NodeBuilder): void {
        const { irradiance, radiance, reflectedLight } = lightingContextOf(builder);
        const { shared, surfaceFinish: finish } = this;
        // The sky and ground fill of the place this surface stands in, not of wherever the player is.
        const { point, open, water, spots } = this.ownPlace;
        const airSky = atmosphereLayer(shared, point, 0, open).toVar();
        const airGround = atmosphereLayer(shared, point, 1, open).toVar();
        const fill = mix(airGround.rgb, airSky.rgb, normalWorld.y.mul(0.5).add(0.5));
        // In place of three.js's studio, which stands nowhere in the dream: only its reflection is used, below.
        irradiance.assign(water ? fill.mul(water.daylight).add(litByWater(shared, water)) : fill);
        const field = this.lampsHere().toVar();
        irradiance.assign(
            irradiance
                .mul(field.a)
                .add(fillThrough(shared, field.rgb, finish.contactShadows, positionWorld, normalWorld)),
        );

        // Fans' light is kept apart: their blades shade everything else that lights the surface, not it.
        irradiance.addAssign(spots.irradiance);
        reflectedLight.directSpecular.addAssign(spots.glint);
        irradiance.assign(irradiance.mul(spots.fanShade).add(spots.fanLight));
        reflectedLight.directDiffuse.mulAssign(spots.fanShade);
        reflectedLight.directSpecular.mulAssign(spots.fanShade);

        // What a surface mirrors is as bright as the light that falls on it.
        const light = luminance(irradiance)
            .mul(roomSheenStrength / Math.PI)
            .toVar();
        radiance.mulAssign(light);
        // A looking-glass shows its room by itself, and has no texture to spare for this (see `rendering/AGENTS.md`).
        if (!this.kind.mirrors) {
            const ray = reflect(positionViewDirection.negate(), finish.normal)
                .transformDirection(cameraWorldMatrix)
                .toVar();
            const roughness = finish.roughness;
            if (hasRoomSheens(shared)) {
                const sheen = roomSheenAt(shared, positionWorld, finish.surfaceNormal, ray, roughness).toVar();
                radiance.assign(mix(radiance, sheen.rgb.mul(light), sheen.a));
            }
            // Where a bump turns the look back into the surface, the surface itself is in the way of what it would mirror.
            const clear = clamp(dot(ray, finish.surfaceNormal).add(1), 0, 1).toVar();
            radiance.mulAssign(clear.mul(clear));
        }

        super.indirect(builder);
    }
}

/** How wet the sea leaves a surface it reaches, from 0 to 1. */
const soakedBySea = (shared: SharedUniforms): Node<'float'> =>
    Fn(() => {
        const amount = float(0).toVar();
        If(shared.u_sea.y.greaterThan(0).and(positionWorld.y.lessThan(dryOver(shared))), () => {
            amount.assign(seaSoaked(shared, positionWorld, airChannel(shared, positionWorld.xz, channels.sea)));
        });
        return amount;
    })();

/**
 * What the water itself sheds on what lies `drowned` metres under it: light from every side, most of it from above, so
 * the lie of the bed shows even where little of the day comes down.
 */
const litByWater = (shared: SharedUniforms, { drowned, daylight }: WaterOver): Node<'vec3'> =>
    shared.u_seaLight
        .mul(daylight)
        .mul(smoothstep(0, 0.6, drowned))
        .mul(pow(normalWorld.y.mul(0.5).add(0.5), 3).mul(11).add(1.2));

/**
 * How the swell overhead gathers the sun on what lies `drowned` metres under the sea, about 1: a bright network that
 * wanders over the shallows and has gone soft ten metres down.
 */
const sunGathered = (shared: SharedUniforms, position: Node<'vec3'>, drowned: Node<'float'>): Node<'float'> =>
    Fn(() => {
        const gathered = float(1).toVar();
        If(drowned.greaterThan(0.02), () => {
            const network = causticPattern(position.xz.mul(0.21), shared.u_time.mul(0.5));
            const strength = smoothstep(0.02, 0.8, drowned).mul(exp(drowned.mul(-0.16)));
            gathered.assign(mix(1, network.mul(2.6).add(0.35), strength));
        });
        return gathered;
    })();

/** Tileable caustics' strength and the height of the water over the floor they lie under. */
type Caustics = { intensity: Node<'float'>; waterLevel: Node<'float'> };

/**
 * The values a surface's shader reads from whichever material it is drawing, so that materials with the same
 * features share one shader. three.js keys a shader by its material's type and nodes, never by what a material
 * adds while it is built, so a value held in a uniform of one material would reach every material sharing it.
 */
type SurfaceSettings = {
    solidColor: Color;
    solidScale: number;
    solidAmount: number;
    smoulderColor: Color;
    smoulderLuminance: number;
    smoulderReach: number;
    translucencyColor: Color;
    translucencyWrap: number;
    condensation: number;
    reflection: number;
    mirrorBlur: number;
    causticsIntensity: number;
    causticsWaterLevel: number;
    sway: number;
    wave: number;
    wear: number;
    grime: number;
    patchColor: Color;
    patchAmount: number;
    patchEdge: number;
    patchMeters: number;
    patchRoughness: number;
    standingBrim: number;
};

/**
 * The spread of the mottling a surface's blotches are drawn from, round its centre (see `nodes/grain.ts`): the
 * average of two layers, each spread three to a side across a byte.
 */
const patchSpread = 127 / 3 / 255 / Math.SQRT2;

/** The mottling's value above which `cover` of a surface lies, taking it as spread normally. */
const patchEdgeOf = (cover: number): number => {
    const share = Math.min(0.98, Math.max(0.02, cover));
    // The logistic curve, scaled, stands in for the inverse of the normal one.
    return (patchSpread * Math.log((1 - share) / share)) / 1.702;
};

const settingsOf = (spec: StandardSpec): SurfaceSettings => ({
    solidColor: new Color(spec.solid?.color ?? '#000000'),
    solidScale: spec.solid?.scale ?? 1,
    solidAmount: spec.solid?.amount ?? 1,
    smoulderColor: new Color(spec.solid?.smoulders?.color ?? '#000000'),
    smoulderLuminance: spec.solid?.smoulders?.luminance ?? 0,
    smoulderReach: spec.solid?.smoulders?.reach ?? 1,
    translucencyColor: new Color(spec.translucency?.color ?? '#000000'),
    translucencyWrap: spec.translucency?.wrap ?? 0,
    condensation: spec.condensation ?? 0,
    reflection: spec.reflection?.intensity ?? 0,
    mirrorBlur: spec.mirror?.blur ?? 0,
    causticsIntensity: spec.caustics?.intensity ?? 0,
    causticsWaterLevel: spec.caustics?.waterLevel ?? 0,
    sway: spec.sway ?? 0,
    wave: spec.wave ?? 0,
    wear: spec.wear ?? 0,
    grime: spec.grime ?? 0,
    patchColor: new Color(spec.patches?.color ?? '#000000'),
    patchAmount: spec.patches?.amount ?? 0,
    patchEdge: patchEdgeOf(spec.patches?.cover ?? 0),
    patchMeters: spec.patches?.meters ?? 1,
    patchRoughness: spec.patches?.roughness ?? 0,
    standingBrim: brimOf(spec.standingWater ?? 0),
});

/**
 * A value of {@link SurfaceSettings}, read from the material being drawn, or from `material` where a pass draws
 * with a stand-in for it, as shadows and the map of cover do: there only the vertices are its own.
 */
const setting = <TNodeType extends 'float' | 'color'>(
    name: keyof SurfaceSettings,
    type: TNodeType,
    material: Material | null = null,
) => nodeOf<TNodeType>(materialReference(`surfaceSettings.${name}`, type, material), `The surface's ${name}`);

/**
 * Which of the features a {@link Surface} can add a spec asks for, what moves it and whether the sea reaches it:
 * materials alike in these share a shader.
 */
const programKeyOf = (spec: StandardSpec, motion: Motion, bySea: boolean): string =>
    [
        motion,
        bySea,
        spec.solid?.pattern ?? '',
        !!spec.solid?.smoulders,
        !!spec.translucency,
        !!spec.condensation,
        !!spec.reflection,
        !!spec.mirror,
        !!spec.caustics,
        !!spec.sway,
        !!spec.wave,
        spec.givesWay ?? 0,
        !!spec.litFromAbove,
        !!spec.outside,
        !!spec.afloat,
        !!spec.puddles,
        !!spec.standingWater,
        !!spec.wear,
        !!spec.grime,
        !!spec.patches,
        spec.snow ?? '',
    ].join(':');

/**
 * Everything a surface adds to three.js's standard material: its pattern, its grain, the water on it, its
 * lighting, its mirror and caustics, the haze before it, and the sway of leaves or the drift of a floating toy.
 * Built once per material; {@link SurfaceMaterial} and {@link PhysicalSurfaceMaterial} call into it as three.js
 * builds each of their shaders, and carry its {@link Surface.settings} for the shaders to read.
 */
class Surface {
    readonly settings: SurfaceSettings;
    readonly programKey: string;
    private readonly solid;
    private readonly translucency: Translucency | null;
    private readonly condensation;
    private readonly reflection;
    private readonly mirror;
    private readonly caustics: Caustics | null;
    private readonly standingBrim;
    private readonly wear;
    /** How much of it rust and grease have eaten. */
    readonly grime: Node<'float'> | null;
    private readonly patches;
    /** Set while a shader is built, between its variants and its output. */
    private finish: Finish | null = null;
    private solidMix: Node<'float'> | null = null;

    /**
     * `motion` says whether the wind carries it (`rendering/weather/swing.ts`) or a machine (`nodes/drives.ts`), and
     * `bySea` whether the sea reaches it: only then does its shader know of the water.
     */
    constructor(
        private readonly spec: StandardSpec,
        private readonly shared: SharedUniforms,
        private readonly motion: Motion,
        private readonly bySea: boolean,
    ) {
        const { solid, translucency, condensation, reflection, caustics } = spec;
        this.settings = settingsOf(spec);
        this.programKey = programKeyOf(spec, motion, bySea);
        this.solid = solid
            ? {
                  pattern: solid.pattern,
                  color: setting('solidColor', 'color'),
                  scale: setting('solidScale', 'float'),
                  amount: setting('solidAmount', 'float'),
                  smoulders: solid.smoulders
                      ? {
                            color: setting('smoulderColor', 'color'),
                            luminance: setting('smoulderLuminance', 'float'),
                            reach: setting('smoulderReach', 'float'),
                        }
                      : null,
              }
            : null;
        this.translucency = translucency
            ? { color: setting('translucencyColor', 'color'), wrap: setting('translucencyWrap', 'float') }
            : null;
        this.condensation = condensation ? setting('condensation', 'float') : null;
        this.reflection = reflection ? setting('reflection', 'float') : null;
        this.mirror = spec.mirror ? setting('mirrorBlur', 'float') : null;
        this.standingBrim = spec.standingWater ? setting('standingBrim', 'float') : null;
        this.wear = spec.wear ? setting('wear', 'float') : null;
        this.grime = spec.grime ? setting('grime', 'float') : null;
        this.patches = spec.patches
            ? {
                  edge: setting('patchEdge', 'float'),
                  meters: setting('patchMeters', 'float'),
                  roughness: setting('patchRoughness', 'float'),
                  color: setting('patchColor', 'color'),
                  amount: setting('patchAmount', 'float'),
              }
            : null;
        this.caustics = caustics
            ? { intensity: setting('causticsIntensity', 'float'), waterLevel: setting('causticsWaterLevel', 'float') }
            : null;
    }

    /** Where a point of the surface is in its own mesh, and its facing there: at rest, if a machine moves it. */
    private get place(): { position: Node<'vec3'>; normal: Node<'vec3'> } {
        return this.motion === 'driven'
            ? { position: varying(positionGeometry), normal: varying(normalGeometry) }
            : { position: positionLocal, normal: normalLocal };
    }

    /** Has what the wind carries throw and take its shadows where `shadowsAtRest` says, and machines at rest. */
    restShadows(material: NodeMaterial): void {
        if (this.motion === 'driven') {
            // As with trees, what moved since the sun's shadows were drawn would stand in its own.
            material.castShadowPositionNode = positionGeometry;
            material.receivedShadowPositionNode = modelWorldMatrix.mul(vec4(positionGeometry, 1)).xyz;
        }
        if (this.motion !== 'windborne') return;

        const { cast, received } = shadowsAtRest(this.shared);
        material.castShadowPositionNode = cast;
        material.receivedShadowPositionNode = received;
    }

    /** Where each vertex goes: trees bend, hanging lamps swing, leaves stir in the wind, toys ride the water, machines turn. */
    position(material: Material): Node<'vec3'> | null {
        const sway = this.spec.sway ? setting('sway', 'float', material) : undefined;
        if (this.motion === 'driven') return drivenPosition(this.shared);
        if (this.motion === 'windborne') {
            const carried = carriedPosition(this.shared);
            return sway ? swaying(this.shared, sway, this.bySea, carried) : carried;
        }
        if (sway) return this.waded(swaying(this.shared, sway, this.bySea));
        if (this.spec.wave) return waving(this.shared, setting('wave', 'float', material));
        if (this.spec.afloat) return afloat(this.shared);
        return null;
    }

    /** `position` as it is while someone wades through, for what gives way to them. */
    private waded(position: Node<'vec3'>): Node<'vec3'> {
        return this.spec.givesWay ? givingWay(position, this.spec.givesWay) : position;
    }

    /** The pattern's colour over the surface's own. */
    colour(): void {
        if (!this.solid) return;

        const { pattern, color, scale, amount } = this.solid;
        const solidMix = solidPattern(pattern, this.place.position.mul(scale)).mul(amount).toVar();
        this.solidMix = solidMix;
        diffuseColor.assign(vec4(mix(diffuseColor.rgb, color, solidMix), diffuseColor.a));
    }

    /**
     * Runs after three.js's own variants: patina dulls the metal it covers, then the grain and the water on the
     * surface tilt its normal, change its gloss and darken it. `baseNormal` is the normal-mapped normal, and
     * `own` the surface's roughness before all that, and its grime.
     */
    variants(
        builder: NodeBuilder,
        baseNormal: Node<'vec3'>,
        own: { roughness: Node<'float'>; grime: Node<'float'> | null } = {
            roughness: materialRoughness,
            grime: this.grime,
        },
    ): void {
        const { shared, spec, solid, solidMix } = this;
        let surfaceRoughness = own.roughness;
        if (solid?.pattern === 'patina' && solidMix) {
            metalness.mulAssign(solidMix.oneMinus());
            surfaceRoughness = mix(surfaceRoughness, 0.9, solidMix);
        }
        const { place } = this;
        const grain = grainOn(shared, positionView, baseNormal, place.position, place.normal, surfaceRoughness, {
            wear: this.wear,
            patches: this.patches,
        });
        const grime = own.grime ? grimeOn(diffuseColor.rgb, grain.roughness, own.grime, grain.filth) : null;
        if (grime) metalness.mulAssign(grime.cover.mul(0.85).oneMinus());
        const grainedRoughness = (grime?.roughness ?? grain.roughness).toVar();
        // A card lit from above keeps the normal it was given on both faces, undoing three's turning of the back.
        const facing = spec.litFromAbove ? normalWorldGeometry : normalWorldGeometry.mul(faceDirection);
        const surfaceNormal = facing.toVar();
        const wet = wetnessOn(shared, {
            position: positionWorld,
            floorPlane: floorPlane,
            normal: grain.normal.toVar(),
            surfaceNormal,
            roughness: grainedRoughness,
            metalness,
            condensation: this.condensation,
            puddles: !!spec.puddles,
            standingBrim: this.standingBrim,
        });
        const snow =
            spec.snow === 'never'
                ? null
                : snowOn(shared, {
                      position: positionWorld,
                      surfaceNormal,
                      normal: wet.normal.toVar(),
                      hold: spec.snow ?? 'lies',
                      bySea: this.bySea,
                  });
        const soaked = this.bySea ? soakedBySea(shared).toVar() : null;
        // Only a room holds dark water, and no snow lies in one.
        const footprint = length(fwidth(positionWorld)).toVar();
        const stood = seaOnSurface(shared, positionWorld, surfaceNormal, footprint);
        const dampRoughness = mix(wet.roughness, min(wet.roughness, 0.36), stood.soaked);
        const runningRoughness = mix(dampRoughness, 0.09, max(stood.running, stood.puddled)).toVar();
        const dryRoughness = snow ? mix(runningRoughness, snow.roughness, snow.amount) : runningRoughness;
        const finishedRoughness = (soaked ? mix(dryRoughness, min(dryRoughness, 0.46), soaked) : dryRoughness).toVar();
        const bare = grime?.color ?? diffuseColor.rgb;
        const stained =
            grain.patch && this.patches ? mix(bare, this.patches.color, grain.patch.mul(this.patches.amount)) : bare;
        const porous = grainedRoughness.mul(0.4).add(0.22).mul(metalness.oneMinus()).mul(stood.soaked);
        const dry = stained.mul(grain.tint).mul(wet.tint).mul(porous.oneMinus());
        const soakedColor = soaked ? dry.mul(mix(1, 0.5, soaked)) : dry;
        diffuseColor.assign(vec4(snow ? mix(soakedColor, snow.color, snow.amount) : soakedColor, diffuseColor.a));
        if (snow) metalness.mulAssign(snow.amount.oneMinus());
        roughness.assign(getRoughness({ roughness: finishedRoughness }));
        const normal = (snow ? snow.normal : wet.normal).toVar();
        const along = vec3(surfaceNormal.z.negate(), 0, surfaceNormal.x);
        const flat = mix(normal, worldToView(surfaceNormal), stood.puddled.mul(0.9));
        normal.assign(normalize(flat.sub(cameraViewMatrix.mul(vec4(along.mul(stood.slope), 0)).xyz)));
        if (spec.litFromAbove) normal.mulAssign(faceDirection);
        replaceNormal(builder, normal);
        this.finish = {
            normal,
            roughness: finishedRoughness,
            surfaceNormal,
            rainGloss: max(wet.rainGloss, stood.running.mul(0.7)),
            clings: stood.clings,
            contactShadows: contactShadowsAt(shared, positionWorld).toVar(),
        };
    }

    lightingModel(flags?: ConstructorParameters<typeof PhysicalLightingModel>): PhysicalLightingModel {
        return new SurfaceLightingModel(
            this.shared,
            this.finished(),
            this.translucency,
            { mirrors: !!this.mirror, bySea: this.bySea, outside: !!this.spec.outside },
            flags,
        );
    }

    /**
     * The lit colour with caustics, a smouldering pattern's glow and the floor's mirror over it, or the room a
     * looking-glass shows, then the haze before it. `isSolid` is false where its alpha says how much of it there is.
     */
    output(outputNode: Node<'vec4'>, isSolid: boolean): Node<'vec4'> {
        const { shared } = this;
        const finish = this.finished();
        // Kept here: three.js would write all of the lighting out again in every branch below that first reads it.
        const lit = outputNode.toVar();
        let color: Node<'vec3'> = lit.rgb;
        if (this.caustics) color = withCaustics(shared, this.caustics, color);
        const thrown = lightOffSea(shared, positionWorld, finish.surfaceNormal).toVar();
        // Where the water clings to a wall it turns up to the light, and shows a hair of it.
        color = color
            .add(diffuseColor.rgb.add(finish.clings.mul(0.12)).mul(thrown))
            .add(color.mul(finish.clings).mul(0.7));
        if (this.solid?.smoulders && this.solidMix) color = color.add(this.smoulder(this.solidMix));
        if (this.reflection) color = withReflection(shared, this.reflection, finish.roughness, color);
        if (this.mirror) color = withMirror(shared, this.mirror, finish.surfaceNormal, color);
        this.finish = null;
        this.solidMix = null;
        const alpha = isSolid ? mirroredAlpha(shared, lit.a) : lit.a;
        return vec4(applyAtmosphericFog(shared, color, positionWorld, { fromSea: this.bySea }), alpha);
    }

    /**
     * The glow of a smouldering pattern where it shows, `mix`: in patches of heat, hottest at the foot of the
     * surface, breathing slowly as the heat under it shifts.
     */
    private smoulder(mix: Node<'float'>): Node<'vec3'> {
        const smoulders = this.solid?.smoulders;
        if (!smoulders) return vec3(0);

        const patches = smoothstep(0.44, 0.62, solidFbm(this.place.position.mul(0.45)));
        const cooling = smoothstep(0, smoulders.reach, this.place.position.y).oneMinus();
        const breath = sin(this.shared.u_time.mul(0.6).add(positionWorld.x.mul(0.4)).add(positionWorld.z.mul(0.3)))
            .mul(0.25)
            .add(0.75);
        return smoulders.color.mul(mix).mul(patches).mul(smoulders.luminance).mul(cooling).mul(breath);
    }

    private finished(): Finish {
        if (!this.finish) throw new Error('A surface was lit before its variants were set up');
        return this.finish;
    }
}

/**
 * Leaves and fronds lean and stir with the wind where it reaches them, more the higher they stand above their
 * floor, leaning further as each gust front sweeps through them and as hard as the weather blows (`u_weather.w`).
 * `sway` is how far, in metres, the highest parts go. They stir about `rest`, where the bough they grow on is.
 */
const swaying = (
    shared: SharedUniforms,
    sway: Node<'float'>,
    bySea: boolean,
    rest: Node<'vec3'> = positionLocal,
): Node<'vec3'> => {
    const { u_time, u_weather, u_sea } = shared;
    const at = modelWorldMatrix.mul(vec4(positionLocal, 1)).xyz.toVar();
    const exposure = airChannel(shared, at.xz, channels.wind).toVar();
    const height = at.y.sub(floorPlane).max(0);
    const reach = sway
        .mul(exposure)
        .mul(clamp(height.div(6), 0.12, 1))
        .mul(clamp(u_weather.w, 0.3, 2.5))
        .toVar();
    const gust = windGustAt(shared, at.xz).toVar();
    // Each tree and frond answers at its own phase, so the canopy ripples rather than moving as one.
    const stir = dot(at, vec3(0.73, 0.31, 0.57)).toVar();
    const lean = gust
        .mul(0.75)
        .add(0.25)
        .add(sin(u_time.mul(1.1).add(stir)).mul(0.18));
    const flutter = vec3(
        sin(u_time.mul(3.7).add(stir.mul(5))),
        sin(u_time.mul(4.3).add(stir.mul(3))).mul(0.5),
        cos(u_time.mul(3.1).add(stir.mul(4))),
    );
    const leaning = vec3(u_weather.x, 0, u_weather.y).mul(reach.mul(lean));
    const moved = rest.add(leaning).add(flutter.mul(reach.mul(gust.mul(0.3).add(0.12))));
    const blown = select(exposure.greaterThan(0.01), moved, rest);
    if (!bySea) return blown;

    // Under the sea there is no wind: the swell leans it in towards the shore and draws it out again.
    return Fn(() => {
        const swayed = blown.toVar();
        If(u_sea.y.greaterThan(0).and(at.y.lessThan(u_sea.x)), () => {
            const pull = surgeUnder(shared, at)
                .mul(sway)
                .mul(clamp(height.div(5), 0, 1.4));
            const carried = rest.add(vec3(pull.x, 0, pull.y)).add(flutter.mul(sway.mul(0.04)));
            swayed.assign(select(airChannel(shared, at.xz, channels.sea).greaterThan(0.5), carried, swayed));
        });
        return swayed;
    })();
};

/**
 * Waves of wind running over a meadow or a field: the top of each card bends downwind by up to `reach` metres,
 * in crests a few metres apart that travel with the wind, its foot staying put however the land lies.
 */
const waving = (shared: SharedUniforms, reach: Node<'float'>): Node<'vec3'> => {
    const { u_time, u_weather } = shared;
    const at = modelWorldMatrix.mul(vec4(positionLocal, 1)).xyz.toVar();
    const lies = alongWind(shared, at.xz).toVar();
    const [along, across] = [lies.x, lies.y];
    // The crests wander across the wind, so they never cross the field as ruled lines.
    const crest = sin(
        along
            .mul(0.75)
            .sub(u_time.mul(2.1))
            .add(sin(across.mul(0.23)).mul(1.8)),
    );
    const swell = sin(along.mul(0.21).sub(u_time.mul(0.8)).add(across.mul(0.11)));
    const lean = crest.mul(0.55).add(swell.mul(0.35)).add(0.45);
    const bend = reach
        .mul(lean)
        .mul(uv().y)
        .mul(clamp(u_weather.w, 0.4, 1.8))
        .toVar();
    return positionLocal.add(vec3(u_weather.x.mul(bend), bend.mul(bend).mul(-0.5), u_weather.y.mul(bend)));
};

/** How far below the eye what gives way to a body folds, and how far away from it, in metres. */
const waded = { below: 0.75, away: 0.45 } as const;

/**
 * `position` where a card gives way to whoever wades through: within `reach` metres of the eye its top (`v` = 1) goes down and
 * away from it, so that nobody has the blades across their eyes. The foot stays put.
 */
const givingWay = (position: Node<'vec3'>, reach: number): Node<'vec3'> => {
    const at = modelWorldMatrix.mul(vec4(position, 1)).xyz.toVar();
    const off = at.xz.sub(cameraPosition.xz).toVar();
    const away = length(off).max(0.001).toVar();
    const share = smoothstep(reach / 2, reach, away)
        .oneMinus()
        .mul(uv().y)
        .toVar();
    const pushed = off.div(away).mul(share.mul(waded.away));
    const down = max(at.y.sub(cameraPosition.y.sub(waded.below)), 0).mul(share);
    return position.add(vec3(pushed.x, down.negate(), pushed.y));
};

/**
 * How a wave of the pool's swell (see `waveSlope` in the water) moves the water at its surface: `y` up and down
 * by its height, `xz` to and fro along its heading a quarter turn behind, as each bit of water circles under it.
 */
const swellMotion = (
    shared: SharedUniforms,
    position: Node<'vec2'>,
    direction: Vec2,
    frequency: number,
    amplitude: number,
): Node<'vec3'> => {
    const [x, z] = unit2(direction);
    const phase = dot(position, vec2(x, z))
        .mul(frequency)
        .add(shared.u_time.mul(0.5 * Math.sqrt(9.81 * frequency)))
        .toVar();
    return vec3(cos(phase).mul(x), sin(phase), cos(phase).mul(z)).mul(amplitude);
};

/**
 * Toys left in a pool ride its water. Every point goes where the water under it goes, so a toy heaves on the
 * swell, tips as a crest passes beneath it, sways to and fro with the water's own circling under each wave,
 * rocks on the rings of a splash nearby, and wanders as the pool's skin creeps slowly about. All of it is far
 * longer than a toy, so each one moves nearly whole, as a floating thing does.
 */
const afloat = (shared: SharedUniforms): Node<'vec3'> => {
    const { u_time } = shared;
    const world = modelWorldMatrix.mul(vec4(positionLocal, 1)).xyz.toVar();
    const at = world.xz.toVar();
    // The swell the water's surface shows, with the same slow warp of its crests.
    const warped = at
        .add(vec2(sin(at.y.mul(0.63).add(u_time.mul(0.21))), cos(at.x.mul(0.71).sub(u_time.mul(0.17)))).mul(0.22))
        .toVar();
    const swell = swellMotion(shared, warped, [1, 0.3], 1.7, 0.014)
        .add(swellMotion(shared, warped, [-0.4, 1], 2.6, 0.011))
        .add(swellMotion(shared, at, [0.7, -0.8], 4.3, 0.007));
    // A drift of a few centimetres, over a minute or two, as warm water turns over in a still hall.
    const drift = u_time.mul(0.05).toVar();
    const wander = vec2(
        sin(drift.mul(1.3).add(at.y.mul(0.04))).add(sin(drift.mul(2.9).add(1.7)).mul(0.5)),
        cos(drift.mul(1.1).add(at.x.mul(0.04))).add(cos(drift.mul(2.3).add(0.4)).mul(0.5)),
    ).mul(0.045);
    return positionLocal.add(swell.mul(1.6)).add(vec3(wander.x, waterHeightAt(shared, world).mul(1.5), wander.y));
};

/**
 * Light focused by water over the floor: the caustics' network on what lies under the water, and the bands of
 * focused light and shadow that ripples and churn overhead sweep across it, stronger the deeper it lies.
 */
const withCaustics = (shared: SharedUniforms, caustics: Caustics, color: Node<'vec3'>): Node<'vec3'> => {
    const { intensity, waterLevel } = caustics;
    const height = positionWorld.y.sub(floorPlane).toVar();
    const submerged = smoothstep(waterLevel.sub(0.02), waterLevel.sub(0.35), height).toVar();
    const at = positionWorld.xz.mul(0.55).toVar();
    const first = causticPattern(at, shared.u_time.mul(0.6)).toVar();
    const second = causticPattern(at.add(vec2(0.37, 0.11)), shared.u_time.mul(0.6).add(1.3)).toVar();
    const network = vec3(first.mul(0.9), first.add(second).mul(0.5), second.mul(1.1));
    const lit = color.add(diffuseColor.rgb.mul(network).mul(intensity).mul(submerged));
    const depthBelow = clamp(waterLevel.sub(height).mul(1.2), 0, 1.5);
    const focus = waterFocusAt(shared, positionWorld)
        .add(waderChurn(shared, positionWorld.xz).z)
        .mul(depthBelow)
        .mul(submerged);
    return lit.mul(clamp(focus.mul(intensity).mul(0.9), -0.45, 1.2).add(1));
};

/**
 * What a looking-glass shows: the room round the nearest mirror (see `MirrorProbe`), found where the ray
 * reflected off the glass's own face leaves the box the room is taken as, softened by `blur` and tinted by the
 * glass. A glass outside that box keeps its own lit colour.
 */
const withMirror = (
    shared: SharedUniforms,
    blur: Node<'float'>,
    surfaceNormal: Node<'vec3'>,
    color: Node<'vec3'>,
): Node<'vec3'> => {
    const ray = reflect(normalize(positionWorld.sub(cameraPosition)), surfaceNormal).toVar();
    const toFar = max(
        shared.u_mirrorBoxMax.sub(positionWorld).div(ray),
        shared.u_mirrorBoxMin.sub(positionWorld).div(ray),
    ).toVar();
    const leaves = positionWorld.add(ray.mul(min(min(toFar.x, toFar.y), toFar.z)));
    const seen = shared.u_mirrorMap.sample(leaves.sub(shared.u_mirrorProbe)).level(blur).rgb;
    const above = step(shared.u_mirrorBoxMin.sub(0.3), positionWorld);
    const below = step(positionWorld, shared.u_mirrorBoxMax.add(0.3));
    const inside = above.x.mul(above.y).mul(above.z).mul(below.x).mul(below.y).mul(below.z);
    return mix(color, seen.mul(materialColor.rgb), inside);
};

/** Whether a material hides all that is behind it, wherever it is drawn at all. */
const isSolid = ({ transparent, alphaToCoverage }: Material): boolean => !transparent && !alphaToCoverage;

/** A lit surface of the world: three.js's standard material with all that {@link Surface} adds. */
export class SurfaceMaterial extends MeshStandardNodeMaterial {
    private readonly surface: Surface;
    /** What its shader reads of this material in particular. */
    readonly surfaceSettings: SurfaceSettings;

    constructor(spec: StandardSpec, shared: SharedUniforms, motion: Motion = 'still', bySea = false) {
        super();
        this.surface = new Surface(spec, shared, motion, bySea);
        this.surfaceSettings = this.surface.settings;
        this.positionNode = this.surface.position(this);
        this.surface.restShadows(this);
    }

    /** How rough it is before the grain and the weather. */
    protected get ownRoughness(): Node<'float'> {
        return materialRoughness;
    }

    /** How much of it rust and grease have eaten. */
    protected get ownGrime(): Node<'float'> | null {
        return this.surface.grime;
    }

    customProgramCacheKey(): string {
        return `${super.customProgramCacheKey()}:${this.surface.programKey}`;
    }

    setupNormal(): Node {
        return pairedNormalOf(this) ?? super.setupNormal();
    }

    setupDiffuseColor(builder: NodeBuilder): void {
        super.setupDiffuseColor(builder);
        this.surface.colour();
    }

    setupVariants(builder: NodeBuilder): void {
        super.setupVariants(builder);
        this.surface.variants(builder, baseNormalOf(builder), {
            roughness: this.ownRoughness,
            grime: this.ownGrime,
        });
        this.setupSpecular();
        diffuseContribution.assign(diffuseColor.rgb.mul(metalness.oneMinus()));
    }

    setupLightingModel(): PhysicalLightingModel {
        return this.surface.lightingModel();
    }

    setupOutput(builder: NodeBuilder, outputNode: Node): Node {
        return super.setupOutput(
            builder,
            this.surface.output(nodeOf<'vec4'>(outputNode, 'The lit colour'), isSolid(this)),
        );
    }
}

/** Flat lit surfaces of any colour, drawn together: each corner's colour and gloss come from its row of `paints`. */
export class PaintedSurfaceMaterial extends SurfaceMaterial {
    private readonly paint: ReturnType<PaintTable['read']>;

    constructor(paints: PaintTable, shared: SharedUniforms, motion: Motion = 'still', bySea = false) {
        super({ kind: 'standard' }, shared, motion, bySea);
        this.paint = paints.read();
        this.colorNode = vec4(this.paint.color, 1);
        this.metalnessNode = this.paint.extra;
        this.roughnessNode = this.paint.roughness;
    }

    protected get ownRoughness(): Node<'float'> {
        return this.paint.roughness;
    }

    protected get ownGrime(): Node<'float'> {
        return this.paint.grime;
    }
}

/** A lit surface with a clear coat or an iridescent film: three.js's physical material with all {@link Surface} adds. */
export class PhysicalSurfaceMaterial extends MeshPhysicalNodeMaterial {
    private readonly surface: Surface;
    /** What its shader reads of this material in particular. */
    readonly surfaceSettings: SurfaceSettings;

    constructor(spec: StandardSpec, shared: SharedUniforms, motion: Motion = 'still', bySea = false) {
        super();
        this.surface = new Surface(spec, shared, motion, bySea);
        this.surfaceSettings = this.surface.settings;
        this.positionNode = this.surface.position(this);
        this.surface.restShadows(this);
    }

    customProgramCacheKey(): string {
        return `${super.customProgramCacheKey()}:${this.surface.programKey}`;
    }

    setupNormal(): Node {
        return pairedNormalOf(this) ?? super.setupNormal();
    }

    setupDiffuseColor(builder: NodeBuilder): void {
        super.setupDiffuseColor(builder);
        this.surface.colour();
    }

    setupVariants(builder: NodeBuilder): void {
        super.setupVariants(builder);
        this.surface.variants(builder, baseNormalOf(builder));
        this.setupSpecular();
        diffuseContribution.assign(diffuseColor.rgb.mul(metalness.oneMinus()));
    }

    setupLightingModel(): PhysicalLightingModel {
        return this.surface.lightingModel([
            this.useClearcoat,
            this.useSheen,
            this.useIridescence,
            this.useAnisotropy,
            this.useTransmission,
            this.useDispersion,
            this.useRetroreflection,
            this.useDiffuseRoughness,
        ]);
    }

    setupOutput(builder: NodeBuilder, outputNode: Node): Node {
        return super.setupOutput(
            builder,
            this.surface.output(nodeOf<'vec4'>(outputNode, 'The lit colour'), isSolid(this)),
        );
    }
}

/** The normal three.js would light the surface with: its normal map over its geometry, in view space. */

/** The parameters three.js's unlit material takes. */
type BasicParameters = ConstructorParameters<typeof MeshBasicNodeMaterial>[0];

/** Where the look towards a point meets a sheet of cloud far overhead, in repeats of its texture. */
const cloudsAfar = () => {
    const look = normalize(positionWorld.sub(cameraPosition));
    return look.xz.div(look.y.max(0).add(0.3)).mul(0.3);
};

/**
 * An unlit surface of the world, such as a lamp's glowing shade, a window's daylight or a pool's water, in the
 * haze before it. A `fan` face turns its blades over its glow; its `motion` says what moves it;
 * a `lava` one creeps and glows as molten rock; one `afar` shows its texture as a sky without end; one
 * `ontoBedroom` is a doorway with the real bedroom behind it.
 */
export class HazedMaterial extends MeshBasicNodeMaterial {
    private readonly fan: boolean;
    private readonly motion: Motion;
    private readonly lava?: LavaFlow;
    private readonly afar: boolean;
    private readonly ontoBedroom: boolean;
    private readonly shinesInTheDark: boolean;

    constructor(
        private readonly shared: SharedUniforms,
        parameters: BasicParameters = {},
        {
            fan = false,
            motion = 'still',
            lava,
            afar = false,
            ontoBedroom = false,
            shinesInTheDark = false,
        }: {
            fan?: boolean;
            motion?: Motion;
            lava?: LavaFlow;
            afar?: boolean;
            ontoBedroom?: boolean;
            /** Whether the dark that follows leaves its light alone. */
            shinesInTheDark?: boolean;
        } = {},
    ) {
        super(parameters);
        this.fan = fan;
        this.motion = motion;
        this.lava = lava;
        this.afar = afar;
        this.ontoBedroom = ontoBedroom;
        this.shinesInTheDark = shinesInTheDark;
        this.positionNode = movedPosition(shared, motion);
    }

    customProgramCacheKey(): string {
        return `${super.customProgramCacheKey()}:${this.fan ? 'fan' : ''}:${this.motion}:${this.lava ?? ''}:${this.afar ? 'afar' : ''}:${this.ontoBedroom ? 'ontoBedroom' : ''}:${this.shinesInTheDark ? 'shinesInTheDark' : ''}`;
    }

    setupDiffuseColor(builder: NodeBuilder): void {
        super.setupDiffuseColor(builder);
        if (this.afar && this.map) {
            const color = texture(this.map, cloudsAfar()).rgb.mul(
                nodeOf<'vec3'>(materialReference('color', 'color'), "The sky's colour"),
            );
            diffuseColor.assign(vec4(color, 1));
            return;
        }
        if (this.ontoBedroom) {
            diffuseColor.assign(vec4(bedroomBeyond(this.shared, diffuseColor.rgb), 1));
            return;
        }
        if (this.lava) {
            diffuseColor.assign(
                vec4(lavaColor(this.shared, diffuseColor.rgb, positionWorld, this.lava), diffuseColor.a),
            );
            return;
        }
        if (!this.fan) return;

        const offset = uv().sub(0.5).toVar();
        const open = fanOpening(this.shared, length(offset).mul(2), atan(offset.y, offset.x));
        diffuseColor.assign(vec4(mix(vec3(0.006), diffuseColor.rgb, open), diffuseColor.a));
    }

    setupOutput(builder: NodeBuilder, outputNode: Node): Node {
        const output = nodeOf<'vec4'>(outputNode, 'The glow');
        const glow = output.rgb.mul(leftByTiredLamp(this.shared, positionWorld));
        return super.setupOutput(
            builder,
            vec4(
                applyAtmosphericFog(this.shared, glow, positionWorld, { shinesInTheDark: this.shinesInTheDark }),
                isSolid(this) ? mirroredAlpha(this.shared, output.a) : output.a,
            ),
        );
    }
}
