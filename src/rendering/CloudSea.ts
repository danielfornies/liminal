import { Data3DTexture, LinearFilter, type PerspectiveCamera, RepeatWrapping, RGFormat } from 'three';
import {
    abs,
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
    screenCoordinate,
    select,
    smoothstep,
    sqrt,
    texture3D,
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
import { hash, SeededRandom } from '../shared/random';
import { LandBelow } from './landBelow';
import { periodicLumps, periodicNoise } from './periodicNoise';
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
    reach: 1600,
    windMeters: 160,
    churn: 0.16,
    /** How far towards the sun a point looks for the cloud that shades it. */
    shadowReach: 9,
    /** How far the air between the eye and the cloud pales it, per metre. */
    hazePerMeter: 0.0006,
} as const;

/**
 * What the sky dome writes for its opacity, where everything solid writes 1. Glass over the sky lowers it by
 * as much as it hides, so the opacity left in the frame says how much of the sky still shows through a pixel
 * (`throughGlass`), and the cloud behind the glass can be laid behind it.
 */
export const skyOpacity = 64;

/** How much of the sky shows through a pixel of the scene, from 0 behind solid things to 1 in the open. */
const throughGlass = (opacity: Node<'float'>): Node<'float'> => clamp(opacity.sub(1).div(skyOpacity - 1), 0, 1);

/**
 * The world height of the sea of cloud's base, from the sky's air where it lies (`skyAir` layer 3): over the
 * land at the edge of the sea, sinking with it further out.
 */
export const cloudBase = (air: Node<'vec4'>): Node<'float'> => {
    const { edge, within } = cloudSeaConfig.base;
    return air.b.add(mix(edge, within, smoothstep(0.35, 0.95, air.g)));
};

/** Texels a side of the cloud's noise, which repeats every side. */
const volumeSize = 48;

/**
 * The cloud's noise, repeating on every side: in red, broad billows (smooth noise heaped into rounded
 * lumps); in green, finer lumps that fray their edges into fluff.
 */
const cloudVolume = (): Data3DTexture => {
    const random = new SeededRandom(hash(5113, 'cloud sea'));
    const lattice = (period: number) => Float32Array.from({ length: period ** 3 }, () => random.next());
    const points = (period: number) => Float32Array.from({ length: period ** 3 * 3 }, () => random.next());
    const octaves = [4, 8, 16].map((period) => ({ period, lattice: lattice(period) }));
    const [coarse, fine] = [
        { period: 4, points: points(4) },
        { period: 8, points: points(8) },
    ];
    const data = new Uint8Array(volumeSize ** 3 * 2);
    for (let z = 0; z < volumeSize; z++)
        for (let y = 0; y < volumeSize; y++)
            for (let x = 0; x < volumeSize; x++) {
                const at = (period: number) => [x, y, z].map((value) => ((value + 0.5) / volumeSize) * period);
                const smooth = octaves.reduce(
                    (sum, { period, lattice: values }, octave) =>
                        sum + periodicNoise(values, period, at(period)) * 0.5 ** octave,
                    0,
                );
                const billows = smooth / 1.75;
                const lumps = periodicLumps(coarse.points, coarse.period, at(coarse.period));
                const broad = billows * 0.45 + lumps * 0.8 - 0.2;
                const fluff = periodicLumps(fine.points, fine.period, at(fine.period));
                const index = (x + y * volumeSize + z * volumeSize * volumeSize) * 2;
                data[index] = Math.round(Math.min(1, Math.max(0, broad)) * 255);
                data[index + 1] = Math.round(fluff * 255);
            }
    const volume = new Data3DTexture(data, volumeSize, volumeSize, volumeSize);
    Object.assign(volume, {
        format: RGFormat,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        wrapS: RepeatWrapping,
        wrapT: RepeatWrapping,
        wrapR: RepeatWrapping,
        unpackAlignment: 1,
        needsUpdate: true,
    });
    return volume;
};

/** A one-texel stand-in for the cloud's noise, until a sea of cloud first comes near. */
const emptyVolume = (): Data3DTexture => {
    const volume = new Data3DTexture(new Uint8Array([0, 0]), 1, 1, 1);
    Object.assign(volume, { format: RGFormat, unpackAlignment: 1, needsUpdate: true });
    return volume;
};

/** Where the wind has carried the noise over a point, and how far it has reshaped. */
type CloudDrift = { carried: Node<'vec2'>; churned: Node<'float'> };
type BroadNoise = (across: number, turn: number, offset: number, pace: number, tall?: number) => Node<'float'>;

/** What the march reads at each point: how thick the cloud is there, and how high up it, from 0 to 1. */
type CloudSample = { density: Node<'float'>; height: Node<'float'> };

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
 * It costs one comparison a pixel where no place near has any (`u_cloudSeaNear`).
 */
export class CloudSea {
    private readonly volume = texture3D(emptyVolume());
    private readonly land: LandBelow;
    private filled = false;

    constructor(
        private readonly shared: SharedUniforms,
        private readonly steps: number,
    ) {
        this.land = new LandBelow(shared);
    }

    /** Bakes the cloud's noise the first time a sea of cloud is near, so no other place pays for it. */
    update(): void {
        this.land.update();
        if (this.filled || this.shared.u_cloudSeaNear.value <= 0) return;

        this.volume.value = cloudVolume();
        this.filled = true;
    }

    /** The view `colour`, with the sea of cloud laid over it along every ray out to what `depth` shows. */
    over(colour: Node<'vec4'>, depth: TextureNode, camera: PerspectiveCamera): Node<'vec4'> {
        const { shared } = this;
        const projectionInverse = uniform(camera.projectionMatrixInverse);
        const cameraWorld = uniform(camera.matrixWorld);
        return Fn(() => {
            const result = vec4(colour).toVar();
            If(shared.u_cloudSeaNear.greaterThan(0.002), () => {
                const at = uv().toVar();
                const sampled = depth.sample(at).level(float(0)).r.toVar();
                const view = getViewPosition(at, sampled, projectionInverse);
                const eye = cameraWorld.mul(vec4(0, 0, 0, 1)).xyz.toVar();
                const toTarget = cameraWorld.mul(vec4(view, 1)).xyz.sub(eye).toVar();
                const direction = normalize(toTarget).toVar();
                const sky = sampled.greaterThanEqual(1);
                // A pixel is glass where the sky still shows through it; it hangs at the depth it wrote, or, where it
                // wrote none, close by.
                const through = throughGlass(result.a).toVar();
                const open = sky.or(through.greaterThan(0.01)).toVar();
                const pane = select(open, through, float(1)).toVar();
                const paneDistance = select(sky, float(0), length(toTarget)).toVar();
                const surface = select(open, float(cloudSeaConfig.reach), length(toTarget)).toVar();
                const glazed = open.and(through.lessThan(0.995));
                // What the glass gives back of itself is what the haze behind it does not account for.
                const hazeBehind = skyAir(shared, eye.xz, 0).rgb;
                const behind = select(glazed, hazeBehind, result.rgb).toVar();
                const reflected = select(glazed, max(result.rgb.sub(hazeBehind.mul(through)), 0), vec3(0)).toVar();
                If(open.and(direction.y.lessThan(0)), () => {
                    const land = this.land.seen(eye, direction, cloudSeaConfig.reach, this.lightAt(eye), (point) =>
                        this.sunThrough(point),
                    );
                    behind.assign(mix(behind, land.colour, land.seen));
                    surface.assign(select(land.seen.greaterThan(0), land.distance, surface));
                });
                const span = this.spanThroughDeck(eye, direction, surface);
                const { light, transmittance } = this.march(eye, direction, span, {
                    distance: paneDistance,
                    light: reflected,
                    through: pane,
                });
                result.assign(vec4(light.add(behind.mul(transmittance)), 1));
            });
            return result;
        })();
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

    /** How much of the sun reaches `point` far below through the cloud, from a third under the thickest to all of it. */
    private sunThrough(point: Node<'vec3'>): Node<'float'> {
        const toSun = normalize(this.shared.u_sunDirection);
        const middle = cloudBase(skyAir(this.shared, point.xz, 3)).add(cloudSeaConfig.depth[0] * 0.5);
        const along = middle.sub(point.y).div(max(toSun.y, 0.15));
        const { density } = this.sample(point.add(toSun.mul(along)), float(cloudSeaConfig.reach));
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
            return this.volume.sample(vec3(u, lifted, v)).level(float(0)).r;
        };
    }

    /** How thick a loose bank lies at `point`, over land `land` high, below 0 where there is none. */
    private bankAt(point: Node<'vec3'>, land: Node<'float'>, distance: Node<'float'>, broadAt: BroadNoise) {
        const { banks, scale } = cloudSeaConfig;
        // Loose banks, near a sheet that climbs and sinks across the sky, so they pass over the ways at every height.
        const sheet = land.add(
            mix(banks.heights[0], banks.heights[1], smoothstep(0.25, 0.75, broadAt(banks.scale, 0.2, 0.43, 0.6))),
        );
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
        const { volume } = this;
        const { fluffScale, banks } = cloudSeaConfig;
        const fluff = volume
            .sample(
                vec3(
                    carried.x.div(fluffScale),
                    point.y.div(fluffScale * 0.8).add(churned.mul(3)),
                    carried.y.div(fluffScale),
                ),
            )
            .level(float(0)).g;
        // Far off, finer than a pixel, the fluff evens out to its mean, so distant tops do not sparkle.
        const evened = mix(fluff, 0.4, smoothstep(fluffScale * 3, fluffScale * 20, distance));
        const frayed = evened.oneMinus().mul(0.16).toVar();
        // Far off, where the steps are long, its edges soften, so they never band.
        const edge = mix(16, 5, smoothstep(150, 700, distance));
        const sea = clamp(heap.sub(frayed).mul(edge), 0, 1).mul(inDeck);
        const wisps = volume
            .sample(vec3(carried.x.div(11), point.y.div(8).add(churned.mul(6)), carried.y.div(11)))
            .level(float(0)).g;
        const torn = evened.oneMinus().mul(0.22).add(wisps.oneMinus().mul(0.14));
        const loose = clamp(bank.sub(torn).mul(4), 0, 1)
            .mul(smoothstep(banks.reach, banks.reach * 0.4, distance))
            .mul(banks.thin);
        return max(sea, loose);
    }

    /** How thick the cloud is at `point`, `distance` from the eye, and how high up its heap it lies there. */
    private sample(point: Node<'vec3'>, distance: Node<'float'>): CloudSample {
        const { shared } = this;
        const { depth, swell, regions, scale, coverage, windMeters, churn, clearAround } = cloudSeaConfig;
        const air = skyAir(shared, point.xz, 3).toVar();
        const wind = shared.u_cloudDrift;
        const drift = {
            carried: point.xz.sub(wind.xy.mul(windMeters)).toVar(),
            churned: wind.z.mul(churn).toVar(),
        };
        const broadAt = this.broadNoise(point, drift);
        // The lie of the sea: how tall it heaps in this stretch, how its base rolls, and how thick it lies.
        const region = broadAt(regions, 0.9, 0.17, 0.35).toVar();
        const tall = mix(depth[0], depth[1], smoothstep(0.4, 0.68, region)).toVar();
        const base = cloudBase(air).add(region.sub(0.5).mul(-swell));
        const height = point.y.sub(base).div(tall).toVar();
        const heap = float(-1).toVar();
        If(height.greaterThan(0).and(height.lessThan(1.05)), () => {
            const cover = broadAt(scale * 3.7, 1.1, 0.31, 0.5)
                .sub(0.5)
                .mul(0.9)
                .add(coverage);
            const broad = broadAt(scale, 0.45, 0, 1, 0.8)
                .mul(0.62)
                .add(broadAt(scale * 0.41, -0.8, 0.57, 1.9, 0.9).mul(0.38));
            // Heaps narrow as they rise, so their crowns are round and their bases flat.
            heap.assign(broad.sub(cover.oneMinus()).sub(height.mul(height).mul(0.45)));
        });
        const bank = this.bankAt(point, air.b, distance, broadAt);
        const density = float(0).toVar();
        If(max(heap, bank).greaterThan(0), () => {
            const inDeck = smoothstep(0, 0.06, height).mul(smoothstep(1.05, 0.9, height));
            density.assign(
                this.frayed(point, distance, drift, { heap, bank, inDeck })
                    .mul(air.g)
                    .mul(openAt(shared, point.xz))
                    .mul(smoothstep(1, clearAround, distance)),
            );
        });
        return { density, height: select(bank.greaterThan(heap), float(0.85), clamp(height, 0, 1)) };
    }

    /**
     * The light that comes to the eye along `span` of the ray, from the cloud and from the `pane` of glass that
     * may hang in it, and how much of what lies behind them all shows through. Steps lengthen with distance, so
     * the near cloud is sharp and the far costs no more.
     */
    private march(
        eye: Node<'vec3'>,
        direction: Node<'vec3'>,
        span: Node<'vec2'>,
        pane: { distance: Node<'float'>; light: Node<'vec3'>; through: Node<'float'> },
    ): { light: Node<'vec3'>; transmittance: Node<'float'> } {
        const { shared, steps } = this;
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
        const jitter = interleavedGradientNoise(screenCoordinate.xy).toVar();
        const length = max(span.y.sub(span.x), 0).toVar();
        const transmittance = float(1).toVar();
        const light = vec3(0).toVar();
        const passed = float(0).toVar();
        const passPane = () => {
            light.addAssign(pane.light.mul(transmittance));
            transmittance.mulAssign(pane.through);
            passed.assign(1);
        };
        namedLoop('cloudStep', { start: 0, end: steps }, (index) => {
            If(length.greaterThan(0).and(transmittance.greaterThan(0.01)), () => {
                const near = float(index).div(steps);
                const far = float(index).add(1).div(steps);
                const [from, to] = [near.mul(near), far.mul(far)];
                const distance = span.x.add(length.mul(mix(from, to, jitter))).toVar();
                const stepLength = length.mul(to.sub(from)).toVar();
                const point = eye.add(direction.mul(distance)).toVar();
                If(passed.lessThan(0.5).and(distance.greaterThan(pane.distance)), passPane);
                const { density, height } = this.sample(point, distance);
                If(density.greaterThan(0.002), () => {
                    const shading = this.sample(point.add(toSun.mul(shadowReach)), distance.add(shadowReach)).density;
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
        });
        If(passed.lessThan(0.5), passPane);
        return { light, transmittance };
    }
}
