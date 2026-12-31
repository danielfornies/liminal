import { DataTexture, LinearFilter, RepeatWrapping, RGBAFormat } from 'three';
import {
    Break,
    dot,
    exp,
    Fn,
    float,
    If,
    max,
    mix,
    normalize,
    pow,
    reflect,
    smoothstep,
    texture,
    vec2,
    vec3,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import { namedLoop } from '../materials/nodes/namedLoop';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { clamp } from '../shared/math';
import { hash, SeededRandom } from '../shared/random';
import { periodicNoise } from './periodicNoise';
import { skyAir } from './skyAir';

/**
 * The land far below the ways in the air (`ZoneDefinition.aloft`), past all that is drawn. Lengths are in
 * metres.
 *
 * - Hills and ranges of mountains rise up to `relief` over the fallen land, where it has fallen further than
 *   `rises[0]`, in full past `rises[1]`. Their shapes repeat every `repeatMeters`.
 * - Lakes lie in the hollows lower than `lake` of the relief, and snow on the peaks higher than `snow`.
 * - To an eye aloft it lies as far down as `under`, beneath the places beside the sea as well as the ways, so its
 *   peaks stay far off.
 * - The air between pales it into the haze, `hazePerMeter`.
 */
const landBelowConfig = {
    relief: 190,
    rises: [40, 160],
    under: 330,
    repeatMeters: 2400,
    lake: 0.012,
    snow: 0.74,
    hazePerMeter: 0.0005,
    steps: 64,
} as const;

/** Colours of the land below, linear. */
const colours = {
    meadow: [vec3(0.12, 0.28, 0.07), vec3(0.32, 0.5, 0.13)],
    forest: vec3(0.05, 0.14, 0.06),
    flowers: [vec3(0.86, 0.36, 0.55), vec3(0.92, 0.7, 0.16), vec3(0.55, 0.42, 0.85)],
    rock: vec3(0.17, 0.16, 0.2),
    snow: vec3(0.4, 0.44, 0.52),
} as const;

/** Texels a side of the relief map. */
const mapSize = 256;

/** Ridged noise from 0 to 1, each octave's ridges only where the coarser ones already rise. */
const ridged = (octaves: { period: number; lattice: Float32Array }[], at: (period: number) => number[]): number => {
    let [sum, weight, amplitude, total] = [0, 1, 1, 0];
    for (const { period, lattice } of octaves) {
        const ridge = (1 - Math.abs(periodicNoise(lattice, period, at(period)) * 2 - 1)) ** 2 * weight;
        weight = Math.min(1, ridge * 1.8);
        sum += ridge * amplitude;
        total += amplitude;
        amplitude *= 0.5;
    }
    return sum / total;
};

/**
 * The relief of the land below, repeating on every side: in red its height from 0 to 1, rolling hills
 * between ranges of ridged mountains; in green how lush it grows; in blue where flowers drift over it.
 */
const reliefMap = (): DataTexture => {
    const random = new SeededRandom(hash(5113, 'land below'));
    const octave = (period: number) => ({
        period,
        lattice: Float32Array.from({ length: period ** 3 }, () => random.next()),
    });
    const ridges = [4, 8, 16, 32, 64].map(octave);
    const [ranges, hills, finer, lush, flowers] = [5, 8, 24, 12, 40].map(octave);
    const data = new Uint8Array(mapSize * mapSize * 4);
    for (let y = 0; y < mapSize; y++)
        for (let x = 0; x < mapSize; x++) {
            const at = (period: number) => [((x + 0.5) / mapSize) * period, ((y + 0.5) / mapSize) * period, 0];
            const noise = ({ period, lattice }: { period: number; lattice: Float32Array }) =>
                periodicNoise(lattice, period, at(period));
            const range = clamp((noise(ranges) - 0.3) / 0.35, 0, 1);
            const rolling = noise(hills) * 0.7 + noise(finer) * 0.3;
            const height = clamp(rolling * 0.3 + range * ridged(ridges, at) * 1.1 - 0.06, 0, 1);
            const index = (x + y * mapSize) * 4;
            data[index] = Math.round(height * 255);
            data[index + 1] = Math.round(noise(lush) * 255);
            data[index + 2] = Math.round(noise(flowers) * 255);
            data[index + 3] = 255;
        }
    const map = new DataTexture(data, mapSize, mapSize, RGBAFormat);
    Object.assign(map, {
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        wrapS: RepeatWrapping,
        wrapT: RepeatWrapping,
        needsUpdate: true,
    });
    return map;
};

/** A one-texel stand-in for the relief map, until land below first comes near. */
const flatMap = (): DataTexture => {
    const map = new DataTexture(new Uint8Array(4), 1, 1, RGBAFormat);
    map.needsUpdate = true;
    return map;
};

/** The light of the sky where the eye is, linear: its haze, its zenith and its sun. */
type SkyLight = { haze: Node<'vec3'>; zenith: Node<'vec3'>; sun: Node<'vec3'> };

/** How far along a ray the land below lies, and how much of it shows there, from 0 to 1. */
type LandSeen = { distance: Node<'float'>; seen: Node<'float'> };

/**
 * The land far below a sea of cloud: green hills between ranges of mountains, forests up their sides, bare
 * rock where they are steep and snow on their peaks, lakes in the hollows and drifts of flowers in the
 * meadows. It lies where the land has fallen away (`skyAir` layer 3), drawn by marching each ray looking
 * down past all that is drawn, and pales blue into the haze far off, as remembered in a dream.
 */
export class LandBelow {
    private readonly relief = texture(flatMap());
    private filled = false;

    constructor(private readonly shared: SharedUniforms) {}

    /** Bakes the relief the first time land below is near, so no other place pays for it. */
    update(): void {
        if (this.filled || this.shared.u_cloudSeaNear.value <= 0) return;

        this.relief.value = reliefMap();
        this.filled = true;
    }

    /** Where the ray from `eye`, as far `aloft` as given, meets the land along `direction` before `reach`. */
    seen(eye: Node<'vec3'>, direction: Node<'vec3'>, reach: number, aloft: Node<'float'>): LandSeen {
        const { steps, rises } = landBelowConfig;
        const distance = float(1).toVar();
        const previous = vec3(1, 0, 0).toVar();
        const found = float(0).toVar();
        namedLoop('landStep', { start: 0, end: steps }, () => {
            If(distance.greaterThanEqual(reach), () => {
                Break();
            });
            const point = eye.add(direction.mul(distance));
            const gap = point.y.sub(this.heightAt(point.xz, aloft)).toVar();
            If(gap.lessThan(0), () => {
                // Between the last step above the land and this one below it, where the two gaps meet.
                distance.assign(mix(previous.x, distance, previous.y.div(previous.y.sub(gap))));
                found.assign(1);
                Break();
            });
            previous.assign(vec3(distance, gap, 0));
            distance.addAssign(max(gap.mul(0.55), distance.mul(0.012).add(0.5)));
        });
        // Land that has not fallen away is no land below: it goes on under the haze of the sky there.
        const fallen = smoothstep(0, rises[0], this.fallAt(eye.add(direction.mul(distance)).xz, aloft).fall);
        return { distance, seen: found.mul(smoothstep(reach, reach * 0.8, distance)).mul(fallen) };
    }

    /** The relief map at a world point: height, lushness and flowers, each from 0 to 1. */
    private reliefAt(xz: Node<'vec2'>): Node<'vec4'> {
        return this.relief.sample(xz.div(landBelowConfig.repeatMeters)).level(float(0));
    }

    /**
     * How far the land at `xz` has fallen, the height it has fallen to, and how much of the relief rises from it, from
     * 0 to 1.
     */
    private fallAt(xz: Node<'vec2'>, aloft: Node<'float'>): Record<'fall' | 'floor' | 'rising', Node<'float'>> {
        const air = skyAir(this.shared, xz, 3).toVar();
        const { rises, under } = landBelowConfig;
        const fall = max(air.a, aloft.mul(under)).toVar();
        return { fall, floor: air.b.sub(fall), rising: smoothstep(rises[0], rises[1], fall) };
    }

    /** The world height of the land below at `xz`. */
    private heightAt(xz: Node<'vec2'>, aloft: Node<'float'>): Node<'float'> {
        const { floor, rising } = this.fallAt(xz, aloft);
        return floor.add(this.reliefAt(xz).r.mul(landBelowConfig.relief).mul(rising));
    }

    /**
     * The land's colour `distance` along `direction` from `eye`, through the haze, lit by `light` and shaded by the
     * cloud above it (`shade`, from 0 for none of the sun to 1 for all of it).
     */
    colourAt(
        eye: Node<'vec3'>,
        direction: Node<'vec3'>,
        distance: Node<'float'>,
        { haze, zenith, sun }: SkyLight,
        shade: (point: Node<'vec3'>) => Node<'float'>,
        aloft: Node<'float'>,
    ): Node<'vec3'> {
        return Fn(() => {
            const point = eye.add(direction.mul(distance)).toVar();
            const { lake, snow, hazePerMeter } = landBelowConfig;
            const across = max(distance.mul(0.006), 3).toVar();
            const height = (dx: number, dz: number) => this.heightAt(point.xz.add(vec2(dx, dz).mul(across)), aloft);
            const normal = normalize(
                vec3(height(-1, 0).sub(height(1, 0)), across.mul(2), height(0, -1).sub(height(0, 1))),
            ).toVar();
            const relief = this.reliefAt(point.xz).toVar();
            const rising = this.fallAt(point.xz, aloft).rising;
            const steep = smoothstep(0.3, 0.6, normal.y.oneMinus().mul(2));
            const [shadow, lit] = colours.meadow;
            const [rose, gold, violet] = colours.flowers;
            const meadow = mix(shadow, lit, relief.g).toVar();
            const flower = mix(
                mix(rose, gold, smoothstep(0.35, 0.55, relief.g)),
                violet,
                smoothstep(0.62, 0.8, relief.g),
            );
            meadow.assign(mix(meadow, flower, smoothstep(0.62, 0.8, relief.b).mul(0.7)));
            const wooded = mix(
                meadow,
                colours.forest,
                smoothstep(0.1, 0.22, relief.r).mul(smoothstep(0.5, 0.36, relief.r)),
            );
            const ground = mix(wooded, colours.rock, steep.max(smoothstep(0.45, 0.6, relief.r))).toVar();
            ground.assign(
                mix(ground, colours.snow, smoothstep(snow - 0.04, snow + 0.04, relief.r.add(normal.y.mul(0.1)))),
            );
            const toSun = normalize(this.shared.u_sunDirection);
            const sunlit = max(dot(normal, toSun), 0).mul(shade(point));
            // The sky reaches the hollows less than the heights.
            const open = mix(0.55, 1, smoothstep(0, 0.5, relief.r)).mul(normal.y.mul(0.4).add(0.6));
            const skylight = zenith.mul(0.25).add(haze.mul(0.35)).mul(open);
            const land = ground.mul(sun.mul(sunlit).add(skylight));
            // Still water mirrors the sky and glints where it faces the sun.
            const glint = pow(max(dot(reflect(direction, normal), toSun), 0), 60);
            const water = mix(haze, zenith, 0.45).mul(0.75).add(sun.mul(glint).mul(0.6));
            const surface = mix(land, water, smoothstep(lake, lake * 0.6, relief.r).mul(rising));
            // Mist lies in the valleys, so the ridges stand out of it.
            const misted = mix(surface, haze, smoothstep(0.35, 0, relief.r).mul(rising).mul(0.3));
            return mix(misted, haze, exp(distance.mul(-hazePerMeter)).oneMinus());
        })();
    }
}
