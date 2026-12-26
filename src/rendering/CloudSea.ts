import { HalfFloatType, type PerspectiveCamera } from 'three';
import {
    abs,
    Break,
    clamp,
    dot,
    exp,
    Fn,
    float,
    getViewPosition,
    If,
    interleavedGradientNoise,
    length,
    max,
    min,
    mix,
    normalize,
    pow,
    rtt,
    screenCoordinate,
    screenSize,
    select,
    smoothstep,
    sqrt,
    uniform,
    uv,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import type { Node, TextureNode } from 'three/webgpu';
import { openAt } from '../materials/nodes/air';
import { namedLoop } from '../materials/nodes/namedLoop';
import type { SharedUniforms } from '../materials/sharedUniforms';
import type { CloudNoise } from './CloudNoise';
import { halfView, startOfMarch, veilAt } from './halfView';
import { LandBelow } from './landBelow';
import { skyAir } from './skyAir';
import { lightningColor } from './weather/weatherAir';

/**
 * The sea of cloud where a place has one (`Atmosphere.cloudSea`). Lengths are in metres.
 *
 * - Its base lies over the land where the land would lie: `base.edge` over it at the edge of the sea, where
 *   the ways climb up through it from the ground, and `base.within` out in it, where the land has fallen
 *   far away beneath (`ZoneDefinition.aloft`) and the ways run over it. It rolls up and down by `swell`.
 * - Its heaps rise between `depth[0]` and `depth[1]` over that, low in one stretch and towering up past the ways
 *   in the next, stretches `regions` across.
 * - Its broad pattern repeats every `scale`, and its fluff every `fluffScale`. `coverage` is how much of the
 *   sky it fills, from 0 to 1.
 * - Over it drift loose `banks` at every height the ways climb to, `heights` over the land: each within
 *   `thickness` of a sheet that rises and falls every `scale`, `thin` beside the sea, and gone past `reach`.
 * - `extinction` is how much light a metre of its thickest cloud stops. Nearer the eye than `clearAround`
 *   it thins away, so someone walking through it sees the way at their feet and mist round it.
 * - To an eye `aloft`, between these heights over the land, it lies over the places beside it too, open in the same
 *   gaps. Whatever stands there pales between the distances `lost` into the cloud and the far land behind it, while
 *   out in the sea the ways and slides `under` the eye by as much are only `veiled`.
 * - It is marched out to `reach`, and drifts `windMeters` for each unit the sky's clouds drift
 *   (`u_cloudDrift`), reshaping `churn` times as fast as they do.
 */
export const cloudSeaConfig = {
    base: { edge: 6, within: -30 },
    swell: 16,
    depth: [13, 66],
    regions: 520,
    scale: 170,
    fluffScale: 26,
    coverage: 0.72,
    banks: { heights: [-6, 62], thickness: 9, scale: 420, thin: 0.16, reach: 420 },
    extinction: 0.6,
    clearAround: 12,
    beside: {
        aloft: [12, 34],
        lost: [10, 40],
        under: [8, 34],
        veiled: 0.35,
    },
    reach: 1600,
    windMeters: 160,
    churn: 0.16,
    /** How far towards the sun a point looks for the cloud that shades it. */
    shadowReach: 9,
    /**
     * How the sea lies round the eye is drawn once a frame into a map this many texels a side, out to `reach` on every
     * side, and each step of the march reads it there. Its texels are finer than those of the noise it is made of.
     */
    lieTexels: 512,
    /** The fewest steps through any stretch of cloud, however short. */
    fewestSteps: 12,
    /** How short its steps may grow on average before a short stretch takes fewer. */
    shortestStep: 1.5,
    /** Steps through what little cloud drifts between the eye and a pane of glass, at the view's own size. */
    stepsToGlass: 8,
    /** How far the air between the eye and the cloud pales it, per metre. */
    hazePerMeter: 0.0006,
} as const;

/** How near a sea of cloud must be, as `u_cloudSeaNear`, before any of it is drawn. */
const nearEnough = 0.002;

/**
 * What the sky dome writes for its opacity, where everything solid writes 1. Glass over the sky lowers it by
 * as much as it hides, so the opacity left in the frame says how much of the sky still shows through a pixel
 * (`throughGlass`), and the cloud behind the glass can be laid behind it.
 */
export const skyOpacity = 64;

/**
 * How to find the ray through a point of the view, from the `colour` and `depth` the scene left there. `open` where
 * nothing but glass stands before the sky, `glass` how much of the sky shows through (see {@link throughGlass}), and
 * how far off the glass or the surface hangs in `distance`: glass that wrote no depth hangs close by. The cloud runs
 * out to `reach`.
 */
const rayThrough = (colour: TextureNode, depth: TextureNode, camera: PerspectiveCamera) => {
    const projectionInverse = uniform(camera.projectionMatrixInverse);
    const cameraWorld = uniform(camera.matrixWorld);
    return (at: Node<'vec2'>) => {
        const sampled = depth.sample(at).level(float(0)).r.toVar();
        const view = getViewPosition(at, sampled, projectionInverse);
        const eye = cameraWorld.mul(vec4(0, 0, 0, 1)).xyz.toVar();
        const toTarget = cameraWorld.mul(vec4(view, 1)).xyz.sub(eye).toVar();
        const sky = sampled.greaterThanEqual(1);
        const glass = throughGlass(colour.sample(at).level(float(0)).a).toVar();
        const open = sky.or(glass.greaterThan(0.01)).toVar();
        const distance = select(sky, float(0), length(toTarget)).toVar();
        return {
            eye,
            direction: normalize(toTarget).toVar(),
            open,
            glass,
            distance,
            reach: select(open, float(cloudSeaConfig.reach), distance).toVar(),
        };
    };
};

/** How much of the sky shows through a pixel of the scene, from 0 behind solid things to 1 in the open. */
const throughGlass = (opacity: Node<'float'>): Node<'float'> => clamp(opacity.sub(1).div(skyOpacity - 1), 0, 1);

/**
 * The world height of the sea of cloud's base over `land`, where there is as much `sea` (see {@link SeaLie}):
 * over the land at the edge of the sea, sinking with it further out.
 */
const cloudBase = (land: Node<'float'>, sea: Node<'float'>): Node<'float'> => {
    const { edge, within } = cloudSeaConfig.base;
    return land.add(mix(edge, within, smoothstep(0.35, 0.95, sea)));
};

/** Where the wind has carried the noise over a point, and how far it has reshaped. */
type CloudDrift = { carried: Node<'vec2'>; churned: Node<'float'> };
type BroadNoise = (across: number, turn: number, offset: number, pace: number, tall?: number) => Node<'float'>;

/** What the march reads at each point: how thick the cloud is there, and how high up it, from 0 to 1. */
type CloudSample = { density: Node<'float'>; height: Node<'float'> };

/**
 * What of the sea changes only over tens of metres and never with height: the world height of the `land` it lies over
 * and how much `sea` there is, from 0 to 1 (`skyAir` layer 3), which `region` of low or towering heaps this is, and how
 * much of the sky they `cover`.
 */
type SeaLie = Record<'land' | 'sea' | 'region' | 'cover', Node<'float'>>;

/**
 * The sea of cloud, laid over the view after the scene is drawn and before the eye adapts, so it is lit and
 * glares as anything else does. Each pixel marches its ray through the deck of cloud between the eye and
 * whatever the depth says it shows, or out to the horizon where it shows the sky.
 *
 * - The cloud lies with flat bases at one height over the land, and heaps up into rounded crowns, frayed at
 *   their edges, with gaps between them through which the land shows far below.
 * - The sun lights its tops and edges, silver towards it; its bellies are shaded rose and lavender by the
 *   sky. Far off it pales into the haze.
 * - It drifts on the wind and slowly reshapes as the sky's clouds do.
 *
 * It is drawn at half the view's size, and only laid over it at full size, so its marching costs a quarter of
 * what it would. Where no place near has any (`u_cloudSeaNear`) it is not drawn, and costs one comparison a pixel.
 */
export class CloudSea {
    private readonly land: LandBelow;
    private started = false;
    /** How the sea lies round the eye (see {@link mapOfLies}), once {@link over} has laid it over the view. */
    private lies: ReturnType<typeof rtt> | null = null;
    /** What {@link veil} draws, once {@link over} has laid it over the view. */
    private drawn: ReturnType<typeof rtt> | null = null;

    constructor(
        private readonly shared: SharedUniforms,
        private readonly steps: number,
        private readonly noise: CloudNoise,
    ) {
        this.land = new LandBelow(shared);
    }

    /** Bakes the clouds' noise ahead, a little a frame, and all of it behind the title where a sea of cloud is in view. */
    update(): void {
        this.land.update();
        const near = this.shared.u_cloudSeaNear.value;
        // Its first drawing goes ahead wherever that is, so its shader is compiled behind the title.
        for (const pass of [this.lies, this.drawn]) if (pass) pass.autoUpdate = near > nearEnough;
        this.noise.bake(near > 0, near > 0 && !this.started);
        this.started = true;
    }

    /** The view `colour`, with the sea of cloud laid over it along every ray out to what `depth` shows. */
    over(colour: TextureNode, lit: Node<'vec4'>, depth: TextureNode, camera: PerspectiveCamera): Node<'vec4'> {
        const { shared } = this;
        const ray = rayThrough(colour, depth, camera);
        const { lieTexels } = cloudSeaConfig;
        const eyeNow = uniform(camera.matrixWorld).mul(vec4(0, 0, 0, 1)).xyz;
        this.lies = rtt(this.mapOfLies(eyeNow), lieTexels, lieTexels, { type: HalfFloatType });
        const veil = rtt(this.veil(ray), null, null, {
            resolutionScale: halfView,
            type: HalfFloatType,
        });
        this.drawn = veil;
        return Fn(() => {
            const result = vec4(lit).toVar();
            If(shared.u_cloudSeaNear.greaterThan(nearEnough), () => {
                const here = ray(uv());
                const { eye, direction, open, glass, distance, reach } = here;
                const aloft = this.aloftAt(eye).toVar();
                // What is lost reaches as far as what shows in its place, so its outline leaves no line.
                const seenTo = (seen: ReturnType<typeof ray>) => {
                    const to = seen.reach.toVar();
                    If(aloft.greaterThan(0).and(seen.open.not()), () => {
                        const point = eye.add(seen.direction.mul(seen.reach));
                        to.assign(mix(to, cloudSeaConfig.reach, this.lostBeside(eye, point, seen.reach, aloft)));
                    });
                    return to;
                };
                const far = veilAt(veil, seenTo(here), (at) => seenTo(ray(at))).toVar();
                const cloud = far.rgb.toVar();
                const clear = far.a.toVar();
                If(open.and(glass.lessThan(0.995)), () => {
                    // What the glass gives back of itself is what the haze behind it does not account for. The cloud
                    // this side of the glass hides that, and the glass what lies beyond it.
                    const hazeBehind = skyAir(shared, eye.xz, 0).rgb.toVar();
                    const reflected = max(result.rgb.sub(hazeBehind.mul(glass)), 0);
                    const span = this.spanThroughDeck(eye, direction, distance);
                    const start = interleavedGradientNoise(screenCoordinate.xy);
                    const before = this.march(eye, direction, span, cloudSeaConfig.stepsToGlass, start);
                    // Its few steps may find more light this side than the finer march finds along the whole ray.
                    const lightBefore = min(before.light, cloud).toVar();
                    const beyond = cloud.sub(lightBefore).add(hazeBehind.mul(clear)).mul(glass);
                    const through = lightBefore.add(reflected.mul(before.transmittance)).add(beyond);
                    const off = distance.toVar();
                    If(aloft.greaterThan(0).and(distance.lessThanEqual(0)), () => {
                        off.assign(this.offWithoutDepth(ray, eye, direction, glass));
                    });
                    // It is lost in the haze as all else beside the sea is.
                    const lost = this.lostBeside(eye, eye.add(direction.mul(off)), off, aloft);
                    result.assign(vec4(mix(through, cloud.add(hazeBehind.mul(clear)), lost), 1));
                }).Else(() => {
                    // An edge too thin for the half-size veil is lost here, or it would draw a line across the cloud.
                    const kept = this.lostBeside(eye, eye.add(direction.mul(reach)), reach, aloft).oneMinus();
                    result.assign(vec4(cloud.add(result.rgb.mul(min(clear, select(open, 1, kept)))), 1));
                });
            });
            return result;
        })();
    }

    /**
     * How far off something lies that shows over the sky but writes no depth, or 0 where nothing says. The edge of a
     * solid thing, half of it sky, lies where the solid pixels beside it do. Open water, which hides far more of the
     * sky than glass does, lies down at the land.
     */
    private offWithoutDepth(
        ray: ReturnType<typeof rayThrough>,
        eye: Node<'vec3'>,
        direction: Node<'vec3'>,
        glass: Node<'float'>,
    ): Node<'float'> {
        const { reach } = cloudSeaConfig;
        const beside = float(reach).toVar();
        for (const [x, y] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
        ]) {
            const { distance } = ray(uv().add(vec2(x, y).div(screenSize)));
            beside.assign(min(beside, select(distance.greaterThan(0), distance, reach)));
        }
        const down = eye.y.sub(skyAir(this.shared, eye.xz, 3).b).div(max(direction.y.negate(), 0.02));
        const water = direction.y.lessThan(0).and(glass.lessThan(0.5));
        return select(beside.lessThan(reach), beside, select(water, max(down, 0), 0));
    }

    /**
     * What lies along each ray past all that is drawn near, or before it: the light of the cloud and of the land far
     * below seen through it, and in `a` how much of what is behind them both still shows. Glass is looked through.
     */
    private veil(ray: ReturnType<typeof rayThrough>): Node<'vec4'> {
        const { shared } = this;
        return Fn(() => {
            const result = vec4(0, 0, 0, 1).toVar();
            If(shared.u_cloudSeaNear.greaterThan(nearEnough), () => {
                const { eye, direction, open, reach } = ray(uv());
                const surface = reach.toVar();
                const land = float(0).toVar();
                const seen = float(0).toVar();
                const aloft = this.aloftAt(eye).toVar();
                // Of a solid thing, how much the cloud and the land beyond it show in its place.
                const lost = float(1).toVar();
                If(open.not(), () => {
                    lost.assign(this.lostBeside(eye, eye.add(direction.mul(reach)), reach, aloft));
                    surface.assign(mix(reach, cloudSeaConfig.reach, lost.mul(lost)));
                });
                If(lost.greaterThan(0).and(direction.y.lessThan(0)), () => {
                    const below = this.land.seen(eye, direction, cloudSeaConfig.reach, aloft);
                    land.assign(below.distance);
                    seen.assign(below.seen.mul(lost));
                    surface.assign(select(below.seen.greaterThan(0), min(land, surface), surface));
                });
                const span = this.spanThroughDeck(eye, direction, surface);
                const { light, transmittance } = this.march(eye, direction, span, this.steps, startOfMarch());
                If(open.not().and(lost.greaterThan(0)), () => {
                    // Where no land lies beyond it, there is only haze.
                    light.addAssign(skyAir(shared, eye.xz, 0).rgb.mul(transmittance).mul(lost.sub(seen)));
                });
                // Under thick cloud the land's colour is not worked out.
                If(seen.greaterThan(0).and(transmittance.greaterThan(0.01)), () => {
                    const colour = this.land.colourAt(
                        eye,
                        direction,
                        land,
                        this.lightAt(eye),
                        (point) => this.sunThrough(point, aloft),
                        aloft,
                    );
                    light.addAssign(colour.mul(seen).mul(transmittance));
                });
                result.assign(vec4(light, transmittance.mul(select(open, seen, lost).oneMinus())));
            });
            return result;
        })();
    }

    /** How far the eye has climbed over the land out on the ways of the sea, from 0 on the ground to 1 (`beside`). */
    private aloftAt(eye: Node<'vec3'>): Node<'float'> {
        const [from, to] = cloudSeaConfig.beside.aloft;
        const air = skyAir(this.shared, eye.xz, 3).toVar();
        return smoothstep(from, to, eye.y.sub(air.b)).mul(smoothstep(0.2, 0.6, air.g));
    }

    /** How much of a solid thing at `point`, `distance` from an eye up on the ways, is lost in the haze beside the sea. */
    private lostBeside(
        eye: Node<'vec3'>,
        point: Node<'vec3'>,
        distance: Node<'float'>,
        aloft: Node<'float'>,
    ): Node<'float'> {
        const { lost, under, veiled } = cloudSeaConfig.beside;
        const sea = skyAir(this.shared, point.xz, 3).g.toVar();
        const below = smoothstep(under[0], under[1], eye.y.sub(point.y)).toVar();
        // At the edge of the sea the ways still show, and only what lies under them is lost.
        const beside = max(smoothstep(0.3, 0.75, sea).oneMinus(), smoothstep(0.5, 0.95, sea).oneMinus().mul(below));
        return max(beside, below.mul(veiled))
            .mul(smoothstep(lost[0], lost[1], distance))
            .mul(aloft);
    }

    /** The light of the sky where the eye is: its haze, its zenith and its sun. */
    private lightAt(eye: Node<'vec3'>) {
        const { shared } = this;
        return {
            haze: skyAir(shared, eye.xz, 0).rgb.toVar(),
            zenith: skyAir(shared, eye.xz, 1).rgb.toVar(),
            sun: skyAir(shared, eye.xz, 2).rgb.toVar(),
        };
    }

    /** How much of the sun reaches `point` far below an eye so far `aloft` through the cloud, from a third under the thickest to all of it. */
    private sunThrough(point: Node<'vec3'>, aloft: Node<'float'>): Node<'float'> {
        const toSun = normalize(this.shared.u_sunDirection);
        const air = skyAir(this.shared, point.xz, 3).toVar();
        const middle = cloudBase(air.b, max(air.g, aloft)).add(cloudSeaConfig.depth[0] * 0.5);
        const along = middle.sub(point.y).div(max(toSun.y, 0.15));
        const above = point.add(toSun.mul(along)).toVar();
        const reach = float(cloudSeaConfig.reach);
        const density = this.sample(above, reach, this.lieAt(above.xz, aloft), float(0)).density.mul(
            mix(openAt(this.shared, above.xz), 1, aloft),
        );
        return mix(1, 0.3, clamp(density.mul(1.5), 0, 1));
    }

    /**
     * Where along the ray from `eye` it is inside the deck, as distances from the eye, out to `surface`: a
     * span empty (its end before its start) where it never is. The deck's base is read under the eye, and
     * the span widened a little, as the base rolls with the land.
     */
    private spanThroughDeck(eye: Node<'vec3'>, direction: Node<'vec3'>, surface: Node<'float'>): Node<'vec2'> {
        const { base, depth, swell, banks } = cloudSeaConfig;
        const slack = 4 + swell / 2;
        const land = skyAir(this.shared, eye.xz, 3).b;
        const low = land.add(base.within - slack);
        const high = land.add(Math.max(base.within + depth[1] + slack, banks.heights[1] + banks.thickness));
        const rising = select(abs(direction.y).lessThan(1e-4), float(1e-4), direction.y);
        const toLow = low.sub(eye.y).div(rising);
        const toHigh = high.sub(eye.y).div(rising);
        const start = max(min(toLow, toHigh), 0);
        const end = min(min(max(toLow, toHigh), surface), cloudSeaConfig.reach);
        return vec2(start, end);
    }

    /**
     * The broad noise of the sea round `point`: scaled down by `across` metres, turned by `turn` so no two scales
     * line up, reshaping `pace` times as fast as the sea does, and leaning over with height by `tall`.
     */
    private broadNoise(point: Node<'vec3'>, { carried, churned }: CloudDrift) {
        return (across: number, turn: number, offset: number, pace: number, tall = 0) => {
            const [c, s] = [Math.cos(turn), Math.sin(turn)];
            const u = carried.x.mul(c).sub(carried.y.mul(s)).div(across).add(offset);
            const v = carried.x
                .mul(s)
                .add(carried.y.mul(c))
                .div(across)
                .add(offset * 0.7);
            const slice = churned.mul(pace).add(offset * 0.13);
            const lifted = tall ? slice.add(point.y.mul(tall / across)) : slice;
            return this.noise.volume.sample(vec3(u, lifted, v)).level(float(0)).r;
        };
    }

    /** How thick a loose bank lies at `point`, near the `sheet` they drift by, below 0 where there is none. */
    private bankAt(point: Node<'vec3'>, sheet: Node<'float'>, distance: Node<'float'>, broadAt: BroadNoise) {
        const { banks, scale } = cloudSeaConfig;
        const off = abs(point.y.sub(sheet)).div(banks.thickness).toVar();
        const bank = float(-1).toVar();
        If(off.lessThan(1).and(distance.lessThan(banks.reach)), () => {
            const drawnOut = broadAt(scale * 1.3, 1.7, 0.71, 1.2, 0.2)
                .mul(0.5)
                .add(broadAt(scale * 0.33, -0.4, 0.23, 2.4, 0.5).mul(0.5));
            bank.assign(drawnOut.sub(0.42).sub(off.mul(off).mul(0.25)));
        });
        return bank;
    }

    /** How thick the cloud at `point` is once its edges fray: the heaps, `inDeck` of them, and the loose banks. */
    private frayed(
        point: Node<'vec3'>,
        distance: Node<'float'>,
        { carried, churned }: CloudDrift,
        { heap, bank, inDeck }: { heap: Node<'float'>; bank: Node<'float'>; inDeck: Node<'float'> },
    ): Node<'float'> {
        const { volume } = this.noise;
        const { fluffScale, banks } = cloudSeaConfig;
        // Far off, finer than a pixel, the fluff evens out to its mean, so distant tops do not sparkle.
        const evened = float(0.4).toVar();
        If(distance.lessThan(fluffScale * 20), () => {
            const fluff = volume
                .sample(
                    vec3(
                        carried.x.div(fluffScale),
                        point.y.div(fluffScale * 0.8).add(churned.mul(3)),
                        carried.y.div(fluffScale),
                    ),
                )
                .level(float(0)).g;
            evened.assign(mix(fluff, 0.4, smoothstep(fluffScale * 3, fluffScale * 20, distance)));
        });
        const frayed = evened.oneMinus().mul(0.16).toVar();
        // Far off, where the steps are long, its edges soften, so they never band.
        const edge = mix(16, 5, smoothstep(150, 700, distance));
        const sea = clamp(heap.sub(frayed).mul(edge), 0, 1).mul(inDeck);
        const loose = float(0).toVar();
        If(bank.greaterThan(0), () => {
            const wisps = volume
                .sample(vec3(carried.x.div(11), point.y.div(8).add(churned.mul(6)), carried.y.div(11)))
                .level(float(0)).g;
            const torn = evened.oneMinus().mul(0.22).add(wisps.oneMinus().mul(0.14));
            loose.assign(
                clamp(bank.sub(torn).mul(4), 0, 1)
                    .mul(smoothstep(banks.reach, banks.reach * 0.4, distance))
                    .mul(banks.thin),
            );
        });
        return max(sea, loose);
    }

    /** Where the wind has carried the noise over `point`. */
    private driftAt(point: Node<'vec3'>): CloudDrift {
        const wind = this.shared.u_cloudDrift;
        return {
            carried: point.xz.sub(wind.xy.mul(cloudSeaConfig.windMeters)).toVar(),
            churned: wind.z.mul(cloudSeaConfig.churn).toVar(),
        };
    }

    /** How the sea lies at `xz`, worked out from the air and the noise, to an eye as far `aloft` as given (`beside`). */
    private lieAt(xz: Node<'vec2'>, aloft: Node<'float'>): SeaLie {
        const { regions, scale, coverage } = cloudSeaConfig;
        const air = skyAir(this.shared, xz, 3).toVar();
        const point = vec3(xz.x, 0, xz.y);
        const broadAt = this.broadNoise(point, this.driftAt(point));
        const cover = broadAt(scale * 3.7, 1.1, 0.31, 0.5)
            .sub(0.5)
            .mul(0.9)
            .add(coverage);
        return {
            land: air.b,
            sea: max(air.g, aloft),
            region: broadAt(regions, 0.9, 0.17, 0.35).toVar(),
            cover: cover.toVar(),
        };
    }

    /** The corner of the map of how the sea lies round `eye`, which moves a whole texel at a time so it never crawls. */
    private cornerOfLies(eye: Node<'vec3'>): Node<'vec2'> {
        const { reach, lieTexels } = cloudSeaConfig;
        const texel = (reach * 2) / lieTexels;
        return eye.xz.div(texel).round().mul(texel).sub(reach);
    }

    /** The map of how the sea lies round `eye`: land, over the eye's height, sea, region and cover. */
    private mapOfLies(eye: Node<'vec3'>): Node<'vec4'> {
        return Fn(() => {
            const xz = this.cornerOfLies(eye).add(uv().mul(cloudSeaConfig.reach * 2));
            const { land, sea, region, cover } = this.lieAt(xz.toVar(), this.aloftAt(eye).toVar());
            return vec4(land.sub(eye.y), sea, region, cover);
        })();
    }

    /** How the sea lies at `xz`, no further than `reach` from `eye`, as the map of it says. */
    private lieNear(eye: Node<'vec3'>, xz: Node<'vec2'>): SeaLie {
        if (!this.lies) throw new Error('The sea of cloud is marched before its lie is mapped');

        const at = xz.sub(this.cornerOfLies(eye)).div(cloudSeaConfig.reach * 2);
        const lie = this.lies.sample(at).level(float(0)).toVar();
        return { land: lie.x.add(eye.y), sea: lie.y, region: lie.z, cover: lie.w };
    }

    /**
     * The height of the sheet the loose banks over `land` drift by, which climbs and sinks across the sky, so they pass
     * over the ways at every height. Further off than any bank it is 0.
     */
    private sheetAt(point: Node<'vec3'>, land: Node<'float'>, distance: Node<'float'>): Node<'float'> {
        const { banks } = cloudSeaConfig;
        const sheet = float(0).toVar();
        If(distance.lessThan(banks.reach), () => {
            const noise = this.broadNoise(point, this.driftAt(point))(banks.scale, 0.2, 0.43, 0.6);
            sheet.assign(land.add(mix(banks.heights[0], banks.heights[1], smoothstep(0.25, 0.75, noise))));
        });
        return sheet;
    }

    /**
     * How thick the cloud is at `point`, `distance` from the eye, and how high up its heap it lies there, where the
     * sea lies as given and the loose banks near `sheet`. That there is none
     * under a roof is left to the caller (`openAt`).
     */
    private sample(
        point: Node<'vec3'>,
        distance: Node<'float'>,
        { land, sea, region, cover }: SeaLie,
        sheet: Node<'float'>,
    ): CloudSample {
        const { depth, swell, scale, clearAround } = cloudSeaConfig;
        const tall = mix(depth[0], depth[1], smoothstep(0.4, 0.68, region)).toVar();
        const base = cloudBase(land, sea).add(region.sub(0.5).mul(-swell));
        const drift = this.driftAt(point);
        const broadAt = this.broadNoise(point, drift);
        const height = point.y.sub(base).div(tall).toVar();
        const heap = float(-1).toVar();
        If(height.greaterThan(0).and(height.lessThan(1.05)), () => {
            const broad = broadAt(scale, 0.45, 0, 1, 0.8)
                .mul(0.62)
                .add(broadAt(scale * 0.41, -0.8, 0.57, 1.9, 0.9).mul(0.38));
            // Heaps narrow as they rise, so their crowns are round and their bases flat.
            heap.assign(broad.sub(cover.oneMinus()).sub(height.mul(height).mul(0.45)));
        });
        const bank = this.bankAt(point, sheet, distance, broadAt);
        const density = float(0).toVar();
        If(max(heap, bank).greaterThan(0), () => {
            const inDeck = smoothstep(0, 0.06, height).mul(smoothstep(1.05, 0.9, height));
            density.assign(
                this.frayed(point, distance, drift, { heap, bank, inDeck })
                    .mul(sea)
                    .mul(smoothstep(1, clearAround, distance)),
            );
        });
        return { density, height: select(bank.greaterThan(heap), float(0.85), clamp(height, 0, 1)) };
    }

    /** How many of up to `steps` steps to march through `length` of cloud: none where there is none. */
    private stepsAlong(length: Node<'float'>, steps: number): Node<'float'> {
        const { shortestStep, fewestSteps } = cloudSeaConfig;
        const enough = clamp(length.div(shortestStep).ceil(), Math.min(steps, fewestSteps), steps);
        return select(length.greaterThan(0), enough, float(0));
    }

    /**
     * The light that comes to the eye from the cloud along `span` of the ray, in up to `steps` steps, and how much of
     * what lies behind it shows through. Each is read `start` of the way along it, from 0 to 1. Steps lengthen with
     * distance, so the near cloud is sharp and the far costs no more. A short span takes fewer
     * (see {@link stepsAlong}).
     */
    private march(
        eye: Node<'vec3'>,
        direction: Node<'vec3'>,
        span: Node<'vec2'>,
        steps: number,
        start: Node<'float'>,
    ): { light: Node<'vec3'>; transmittance: Node<'float'> } {
        const { shared } = this;
        const { extinction, shadowReach, hazePerMeter } = cloudSeaConfig;
        const { sun, zenith, haze } = this.lightAt(eye);
        const toSun = normalize(shared.u_sunDirection).toVar();
        const facing = max(dot(direction, toSun), 0);
        // Light through thin cloud towards the sun: a silver lining.
        const forward = pow(facing, 6).mul(0.6).add(pow(facing, 40).mul(1.2)).add(0.55).toVar();
        const skylight = zenith.mul(0.75).add(haze.mul(0.7)).toVar();
        // Lightning in the deck lights it from within round where it struck, out towards the far strikes.
        const flash = shared.u_weatherFlash;
        const struck = eye.xz.add(flash.xy.mul(mix(1200, 160, flash.z))).toVar();
        const belly = vec3(0.86, 0.66, 0.98);
        // From above, it lies over the roofs that keep it out of the rooms under them.
        const aloft = this.aloftAt(eye).toVar();
        const jitter = start.toVar();
        const length = max(span.y.sub(span.x), 0).toVar();
        const transmittance = float(1).toVar();
        const light = vec3(0).toVar();
        const taken = this.stepsAlong(length, steps).toVar();
        namedLoop('cloudStep', { start: 0, end: taken.toInt() }, (index) => {
            If(transmittance.lessThanEqual(0.01), () => {
                Break();
            });
            const near = float(index).div(taken);
            const far = float(index).add(1).div(taken);
            const [from, to] = [near.mul(near), far.mul(far)];
            const distance = span.x.add(length.mul(mix(from, to, jitter))).toVar();
            const stepLength = length.mul(to.sub(from)).toVar();
            const point = eye.add(direction.mul(distance)).toVar();
            const lie = this.lieNear(eye, point.xz);
            const sheet = this.sheetAt(point, lie.land, distance);
            const { density: thickness, height } = this.sample(point, distance, lie, sheet);
            If(thickness.greaterThan(0.002), () => {
                const open = mix(openAt(shared, point.xz), 1, aloft).toVar();
                const density = thickness.mul(open);
                const towardsSun = point.add(toSun.mul(shadowReach)).toVar();
                const shading = this.sample(
                    towardsSun,
                    distance.add(shadowReach),
                    this.lieNear(eye, towardsSun.xz),
                    sheet,
                ).density.mul(open);
                const sunlit = exp(shading.mul(-extinction * shadowReach * 0.55));
                const ambient = skylight
                    .mul(mix(belly, vec3(1), smoothstep(0, 0.8, height)))
                    .mul(height.mul(0.72).add(0.24));
                const fromStrike = point.xz.sub(struck);
                const nearStrike = exp(sqrt(dot(fromStrike, fromStrike)).div(-380))
                    .mul(0.9)
                    .add(0.1);
                const lightning = lightningColor
                    .mul(flash.w.mul(nearStrike).mul(0.4))
                    .mul(height.oneMinus().mul(0.6).add(0.4));
                const lit = sun.mul(sunlit).mul(forward).mul(0.42).add(ambient).add(lightning);
                const aired = mix(lit, haze, exp(distance.mul(-hazePerMeter)).oneMinus());
                const absorbed = exp(density.mul(stepLength).mul(-extinction)).toVar();
                light.addAssign(aired.mul(transmittance.mul(absorbed.oneMinus())));
                transmittance.mulAssign(absorbed);
            });
        });
        return { light, transmittance };
    }
}
