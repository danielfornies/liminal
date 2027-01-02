import {
    abs,
    clamp,
    cos,
    dot,
    exp,
    Fn,
    float,
    floor,
    fract,
    If,
    length,
    max,
    min,
    mix,
    pow,
    screenCoordinate,
    screenSize,
    sin,
    smoothstep,
    sqrt,
    uniform,
    uv,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { type Node, type PerspectiveCamera, type TextureNode, Vector3 } from 'three/webgpu';
import { bayer } from '../materials/nodes/dither';
import { turnedDisc } from '../materials/nodes/turnedDisc';
import type { Arrivals } from './Arrivals';
import { blurredShare, lensConfig, spreadOf, viewDistanceOf } from './LensBlur';
import type { openWaterIn } from './sea/openWater';

/**
 * The look laid over every frame: a soft lens with faint colour fringes, warm halation round bright
 * things, a faded print with lifted blacks, light film grain, colour a little softer than brightness as
 * on tape, and colour posterised to 15 bits through an ordered dither, so the world reads as a
 * half-remembered photograph rather than a clean render.
 */
const dream = {
    softness: 0.4,
    glow: 0.18,
    fade: 0.55,
    levels: 32,
    chromaBleed: 0.6,
} as const;

const grainIntensity = 0.02;
const vignetteIntensity = 0.55;
const aberrationIntensity = 0.01;

/** What changes from frame to frame: see `GradeSettings` in `PostProcessing.ts`. */
export const createGradeUniforms = () => ({
    seconds: uniform(0),
    tint: uniform(new Vector3(1, 1, 1)),
    /** The place's colour for its shadows and middle tones, fading out towards white. */
    shade: uniform(new Vector3(1, 1, 1)),
    /** How much richer the colours are, from 0. */
    vivid: uniform(0),
    underwater: uniform(0),
    heat: uniform(0),
    /** How far the dreamer's eye bends the view (`DreamLens.ts`), 0 for not at all. */
    bend: uniform(0),
    /** From 0 to 1: the dark closing in from the edges and the colour draining, in an uneasy moment. */
    dread: uniform(0),
    /** From 0 to 1: how far everything has gone black. */
    blackout: uniform(0),
    /** Seconds since the great wave took them, 0 for anyone else, who see `BeneathWave.ts` instead of the place. */
    under: uniform(0),
    /** How far out from the middle they still see, how much, and how hard their heart beats this moment, from 0 to 1. */
    rim: uniform(2),
    left: uniform(1),
    pulse: uniform(0),
});

type GradeUniforms = ReturnType<typeof createGradeUniforms>;

const lumaWeights = vec3(0.299, 0.587, 0.114);

const hash = (position: Node<'vec2'>) => {
    const p = fract(vec3(position.x, position.y, position.x).mul(0.1031)).toVar();
    p.addAssign(dot(p, p.yzx.add(33.33)));
    return fract(p.x.add(p.y).mul(p.z));
};

/**
 * Where the eye of the dreamer finds what it shows at `at` (`DreamLens.ts`): nearer the middle the further in, by `bend` in the
 * very middle and not at all in the corners. So the bent view never looks for anything past the edge of the one drawn.
 */
const bentUv = (at: Node<'vec2'>, bend: Node<'float'>): Node<'vec2'> => {
    const fromCentre = at.sub(0.5);
    const aspect = screenSize.x.div(screenSize.y);
    const across = fromCentre.mul(vec2(aspect, 1));
    // The square of how far out it lies, 1 in the corners.
    const out = dot(across, across).mul(4).div(aspect.mul(aspect).add(1));
    return fromCentre.mul(float(1).sub(bend.mul(out.oneMinus()))).add(0.5);
};

/**
 * Where the picture is read from: bent by the dreamer's eye, swaying underwater, and wavering in heat rising off hot ground, where far
 * things, and the sky low over them, waver in fine ripples running upwards while what is near the eye stays
 * still. The picture's v runs down the screen.
 */
const swayedUv = (settings: GradeUniforms, distanceAt: (at: Node<'vec2'>) => Node<'float'>): Node<'vec2'> => {
    const { seconds, underwater, heat, bend } = settings;
    const bent = bentUv(uv(), bend).toVar();
    const at = bent.toVar();
    at.addAssign(
        vec2(sin(at.y.mul(22).add(seconds.mul(2))), cos(at.x.mul(18).add(seconds.mul(1.7))))
            .mul(0.004)
            .mul(underwater),
    );
    If(heat.greaterThan(0.001), () => {
        const far = smoothstep(7, 38, distanceAt(bent));
        const ripple = vec2(at.x.mul(screenSize.x.div(screenSize.y)), float(1).sub(at.y)).mul(vec2(31, 47));
        const rising = ripple.y.sub(seconds.mul(4.1));
        const waver = vec2(
            sin(rising.add(sin(ripple.x.mul(0.61).add(seconds.mul(0.9))).mul(1.7))),
            sin(rising.mul(1.31).add(ripple.x.mul(0.37)).add(2)).mul(0.6),
        );
        at.addAssign(waver.mul(heat).mul(far).mul(float(2.2).div(screenSize.y)).mul(vec2(1, -1)));
    });
    return at;
};

/**
 * Soft focus: a ring of taps around the pixel, wider towards the edges of the picture, as through an old lens
 * with petroleum jelly at its rim.
 */
const softFocus = (
    sample: (point: Node<'vec2'>) => Node<'vec4'>,
    at: Node<'vec2'>,
    radiusSquared: Node<'float'>,
    texel: Node<'float'>,
): Node<'vec3'> => {
    const pixel = vec2(1).div(screenSize);
    const reach = radiusSquared.mul(14).add(2).mul(texel);
    const spin = hash(floor(screenCoordinate.xy.div(texel)))
        .mul(6.2832)
        .toVar();
    const turn = vec2(cos(spin), sin(spin)).mul(reach).toVar();
    const blur = vec3(0).toVar();
    for (const way of turnedDisc(turn, 8)) blur.addAssign(sample(at.add(way.mul(pixel))).rgb);
    return blur.div(8);
};

/** The richness of the hour, the place's tint and shade, the green of being underwater, and the vignette and greying of dread. */
const placeLook = (colour: Node<'vec3'>, settings: GradeUniforms, fromCentre: Node<'vec2'>): void => {
    const { tint, shade, vivid, underwater, dread } = settings;
    // Deeper as well as stronger, or an evening's reds only come out paler. Its shadows are its own, not the place's.
    const rich = mix(vec3(dot(colour, lumaWeights)), colour, vivid.add(1));
    colour.assign(pow(max(rich, 0), vec3(vivid.mul(0.35).add(1))));
    colour.mulAssign(tint);
    const keepsShade = mix(shade, vec3(1), clamp(vivid.mul(1.4), 0, 0.85));
    colour.mulAssign(mix(keepsShade, vec3(1), smoothstep(0.1, 0.9, dot(colour, lumaWeights))));
    colour.assign(mix(colour, colour.mul(vec3(0.35, 0.75, 0.85)).add(vec3(0, 0.05, 0.07)), underwater));
    const vignette = smoothstep(
        float(0.9).sub(dread.mul(0.3)),
        float(0.25).sub(dread.mul(0.15)),
        length(fromCentre.mul(vec2(1, 0.85))),
    );
    colour.mulAssign(mix(1, vignette, min(1, dread.mul(0.4).add(vignetteIntensity))));
    colour.assign(mix(colour, vec3(dot(colour, lumaWeights)), dread.mul(0.45)));
};

/**
 * A faded print: blacks lifted to a soft violet-grey, highlights rolled off short of white, and the colour
 * drained a little. Then grain, coarse and stepped at twelve frames a second like film, strongest in the middle
 * tones, and a posterise to a few levels a channel through an ordered dither, so gradients break into a fine
 * cross-hatch instead of bands.
 */
const printed = (colour: Node<'vec3'>, seconds: Node<'float'>, texel: Node<'float'>): Node<'vec3'> => {
    const luma = dot(colour, lumaWeights).toVar();
    colour.assign(mix(vec3(luma), colour, 1 - 0.12 * dream.fade));
    colour.assign(
        mix(
            vec3(0.06, 0.052, 0.07).mul(dream.fade),
            vec3(1 - 0.06 * dream.fade, 0.975 - 0.04 * dream.fade, 0.93 - 0.03 * dream.fade),
            colour,
        ),
    );
    const grainCell = floor(screenCoordinate.xy.div(texel));
    const frame = floor(seconds.mul(12));
    const grain = hash(grainCell.add(frame.mul(vec2(37, 17))))
        .add(hash(grainCell.mul(1.7).add(frame.mul(vec2(11, 53)))))
        .sub(1);
    colour.addAssign(grain.mul(grainIntensity).mul(luma.mul(float(1).sub(luma)).mul(2.2).add(0.3)));
    const threshold = bayer(screenCoordinate.xy.div(texel)).sub(0.5);
    return floor(colour.mul(dream.levels).add(threshold.add(0.5))).div(dream.levels);
};

/** `seen` with its colour carried a little softer than its brightness, as on tape: the chroma of `soft` under its own luma. */
const bled = (seen: Node<'vec3'>, soft: Node<'vec3'>): Node<'vec3'> => {
    const softChroma = soft.sub(dot(soft, lumaWeights));
    const sharpChroma = seen.sub(dot(seen, lumaWeights));
    return seen.add(softChroma.sub(sharpChroma).mul(dream.chromaBleed));
};

/** What someone under the great wave sees: the blow itself, white, and then the water, the dark coming in with every beat of the heart. */
const takenView = (view: TextureNode, { under, rim, left, pulse, seconds }: GradeUniforms): Node<'vec3'> => {
    const at = uv().toVar();
    const away = length(
        at
            .sub(0.5)
            .mul(vec2(screenSize.x.div(screenSize.y), 1))
            .mul(2),
    ).toVar();
    // Water in the eyes: the picture runs, less as it slows.
    const runs = exp(under.mul(-0.3)).mul(0.006).add(0.002);
    at.addAssign(vec2(sin(at.y.mul(19).add(seconds.mul(6.1))), cos(at.x.mul(15).sub(seconds.mul(4.7)))).mul(runs));
    const apart = at.sub(0.5).mul(away.mul(0.005));
    const seen = vec3(
        view.sample(at.sub(apart)).level(float(0)).r,
        view.sample(at).level(float(0)).g,
        view.sample(at.add(apart)).level(float(0)).b,
    );
    const narrowed = smoothstep(rim, rim.sub(0.9), away.add(pulse.mul(0.16)));
    return mix(sqrt(max(seen, 0)), vec3(0.78, 0.84, 0.83), exp(under.mul(-4.2)).mul(0.85))
        .mul(narrowed)
        .mul(left);
};

/**
 * The film grade over the tone-mapped `view`: soft focus, fringes, heat shimmer, what is out of
 * focus as `blurred` shows it (see `lensBlur`), what is new far off coming in slowly, glow, the place's tint and shade, dread, a faded print, grain and a
 * dithered posterise. Without a `focus` nothing is blurred or fringed, neither what is out of focus nor the edges of the
 * view, and `blurred` is only a small copy of it (see `sharpLens`).
 */
export const filmGrade = (
    view: TextureNode,
    depth: TextureNode,
    blurred: TextureNode,
    focus: Node<'float'> | undefined,
    camera: PerspectiveCamera,
    waterIn: ReturnType<typeof openWaterIn>,
    arrivals: Arrivals,
    settings: GradeUniforms,
    under: TextureNode,
): Node<'vec4'> =>
    Fn(() => {
        const distanceAt = (at: Node<'vec2'>) => viewDistanceOf(depth.sample(at).level(float(0)).r, camera);
        // How big one pixel of the picture's texture is: the dither and grain keep the size they have on a
        // screen about 540 pixels high, so they read as texture on any display.
        const texel = max(1, floor(screenSize.y.div(540).add(0.5)));
        const at = swayedUv(settings, distanceAt);
        const fromCentre = uv().sub(0.5);
        const radiusSquared = dot(fromCentre, fromCentre);
        const sample = (point: Node<'vec2'>) => view.sample(point).level(float(0));

        // What is out of focus gives way to the lens's own picture of it, wholly but for the thinnest rim, so no
        // sharp ghost shows through. Near things out of focus spread over sharp ones as well.
        const lens = blurred.sample(at).level(float(0)).toVar();
        const own = depth.sample(at).level(float(0)).r.toVar();
        const colour = lens.rgb.toVar();
        const blur = lens.rgb.toVar();
        if (focus) {
            const spread = spreadOf(own, focus, camera, (metres) => waterIn(at, metres));
            const share = blurredShare(abs(spread).mul(lensConfig.widest).mul(screenSize.y));
            const unfocused = mix(share, 1, lens.a).toVar();
            If(unfocused.lessThan(0.995), () => {
                // Colour fringes, faint near the middle and growing towards the edges, as from a cheap lens.
                const aberration = fromCentre.mul(radiusSquared.add(0.3)).mul(aberrationIntensity);
                const sharp = vec3(sample(at.sub(aberration)).r, sample(at).g, sample(at.add(aberration)).b);
                const soft = softFocus(sample, at, radiusSquared, texel).toVar();
                const edge = smoothstep(0.03, 0.3, radiusSquared);
                const seen = mix(sharp, soft, edge.mul(0.88).add(0.12).mul(dream.softness)).toVar();
                colour.assign(mix(bled(seen, soft), lens.rgb, unfocused));
                blur.assign(mix(soft, lens.rgb, unfocused));
            });
        } else colour.assign(bled(sample(at).rgb.toVar(), blur));
        arrivals.over([colour, blur], own, at);

        // Glow: the light parts of the blur screened over the picture, so bright things bleed into the air
        // around them in a warm halo.
        const bright = max(blur.sub(0.45), 0).div(0.55);
        const halo = bright
            .mul(bright)
            .mul(vec3(1, 0.86, 0.74))
            .mul(dream.glow);
        colour.assign(float(1).sub(float(1).sub(colour).mul(float(1).sub(halo))));
        placeLook(colour, settings, fromCentre);
        If(settings.under.greaterThan(0), () => {
            colour.assign(takenView(under, settings));
        });
        const print = printed(colour, settings.seconds, texel).mul(settings.blackout.oneMinus());
        return vec4(clamp(print, 0, 1), 1);
    })();
