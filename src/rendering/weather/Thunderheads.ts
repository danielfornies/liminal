import { HalfFloatType, LinearFilter, NoBlending, RenderTarget, Vector4 } from 'three';
import {
    abs,
    atan,
    Break,
    clamp,
    dot,
    exp,
    Fn,
    float,
    If,
    interleavedGradientNoise,
    length,
    max,
    min,
    mix,
    normalize,
    screenCoordinate,
    select,
    smoothstep,
    sqrt,
    uniform,
    uniformArray,
    uv,
    vec3,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node, QuadMesh, type WebGPURenderer } from 'three/webgpu';
import { namedLoop } from '../../materials/nodes/namedLoop';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { clamp as clampNumber, lerp, smoothstep as smoothstepNumber } from '../../shared/math';
import type { Vec2 } from '../../types/geometry';
import type { CloudNoise } from '../CloudNoise';

/**
 * The storm clouds that tower over the horizon (`WeatherTraits.thunderheads`), in kilometres: a trunk heaped up out of
 * a flat base, spreading at the top into an anvil the wind draws out, rain hanging under it.
 */
export const thunderheadConfig = {
    /** Texels a side of the picture of the whole sky they are drawn in, and tiles a side it is drawn by. */
    texels: 768,
    tiles: 8,
    /** Tiles drawn a frame, and while there is nothing yet to show. */
    tilesPerFrame: 1,
    tilesAtFirst: 4,
    steps: 96,
    /** Height of their flat undersides, and how far off the eye can make any of them out. */
    base: 1.5,
    furthest: 42,
    /** How much light a kilometre of their thickest cloud stops. */
    extinction: 5.5,
    /** How much further off they stand while the weather has only a share of them. */
    farOff: 2.7,
    /** Kilometres a second they come nearer, down to a share of how far off they first stood. */
    comesOn: 0.012,
    nearest: 0.72,
    /** Seconds one takes to grow to its height, and how tall it stands as it first shows, as a share of that. */
    growsFor: 75,
    sprouts: 0.35,
    /** How fast they boil. */
    boils: 0.0045,
} as const;

/** One storm cloud: which way it lies off the greatest of them, in radians, how far off, and its size, in kilometres. */
type StormCloud = { aside: number; away: number; radius: number; height: number; anvil: number; seed: number };

const stormClouds: readonly StormCloud[] = [
    { aside: 0, away: 14.5, radius: 4.4, height: 13, anvil: 11, seed: 0.13 },
    { aside: 0.37, away: 14, radius: 3.1, height: 7.8, anvil: 3.7, seed: 0.47 },
    { aside: -0.31, away: 17, radius: 3.5, height: 9.8, anvil: 5.4, seed: 0.79 },
    { aside: 2.7, away: 23, radius: 3.6, height: 11, anvil: 8.5, seed: 0.31 },
];

/** Where lightning may strike in one of them, as the eye sees it: the way to it, and the angles it stands between. */
export type StrikableCloud = { toward: Vec2; meters: number; base: number; top: number; halfWidth: number };

/** How far from its middle to the horizon the picture of the sky reaches, as a share of its width. */
const horizonAt = 0.47;

/** TSL: where in the picture of the sky a direction shows: the zenith in its middle, the horizon a circle round it. */
const inPicture = (direction: Node<'vec3'>): Node<'vec2'> =>
    direction.xz.div(max(direction.y, -0.2).add(1)).mul(horizonAt).add(0.5);

/** TSL: the direction a point of the picture shows. */
const throughPicture = (at: Node<'vec2'>): Node<'vec3'> => {
    const flat = at.sub(0.5).div(horizonAt).toVar();
    const out = dot(flat, flat).toVar();
    return vec3(flat.x.mul(2), out.oneMinus(), flat.y.mul(2)).div(out.add(1));
};

/**
 * TSL: the storm clouds one way from the eye: in `r` how much of the sun, and in `g` how much of the sky, lights them, in
 * `b` how plainly lightning inside them shows, and in `a` how far they hide what is behind. All but `a` count it in.
 */
export const thunderheadsIn = (shared: SharedUniforms, direction: Node<'vec3'>): Node<'vec4'> => {
    const at = inPicture(direction).toVar();
    const now = shared.u_thunderheads.sample(at).level(float(0));
    const next = shared.u_thunderheadsNext.sample(at).level(float(0));
    return mix(now, next, shared.u_thunder.y);
};

const pictureOfSky = () =>
    new RenderTarget(thunderheadConfig.texels, thunderheadConfig.texels, {
        type: HalfFloatType,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        depthBuffer: false,
        generateMipmaps: false,
    });

/** What of a storm cloud stands at a point: how far outside its smooth outline, how high up it, and how far in its anvil. */
type Outline = { outside: Node<'float'>; height: Node<'float'>; anvil: Node<'float'>; seed: Node<'float'> };

/**
 * Storm clouds kilometres high standing over the land. Marching through them for every pixel of every frame would cost
 * more than all the rest of the sky, so they are marched a tile a frame into a picture of the whole sky, and the sky
 * reads that. A picture takes about a second, and the sky passes from each to the next while the one after is drawn, so
 * they boil and grow without a step. The picture holds how they take light rather than their colour, so the sun, the hour
 * and the lightning show on them at once.
 */
export class Thunderheads {
    private readonly pictures = [pictureOfSky(), pictureOfSky(), pictureOfSky()];
    private readonly material = new MeshBasicNodeMaterial({
        depthTest: false,
        depthWrite: false,
        transparent: true,
        blending: NoBlending,
    });
    private readonly quad: QuadMesh;
    /** Each cloud's `x`, `z`, radius and height, and its anvil's radius and seed. */
    private readonly places = uniformArray<'vec4'>(
        stormClouds.map(() => new Vector4(1e3, 1e3, 1, 1)),
        'vec4',
    );
    private readonly shapes = uniformArray<'vec4'>(
        stormClouds.map(({ seed }) => new Vector4(1, seed, 0, 0)),
        'vec4',
    );
    private readonly boil = uniform(0);
    /** The next tile of the picture being drawn, and how many pictures these clouds have had. */
    private tile = 0;
    private drawn = 0;
    private heading = 0;
    /** How far they have grown, from 0 to 1, and how much nearer they have come, as a share of how far off they stood. */
    private grown = 0;
    private nearer = 1;
    private started = false;
    private compiled = false;

    constructor(
        private readonly renderer: WebGPURenderer,
        private readonly shared: SharedUniforms,
        private readonly noise: CloudNoise,
    ) {
        this.material.fragmentNode = this.marched();
        this.quad = new QuadMesh(this.material);
    }

    /**
     * Follows the weather, which has `amount` of them, and draws a little more of their picture. New ones come up before
     * someone looking along `yaw`.
     */
    update(deltaSeconds: number, amount: number, yaw: number): void {
        // The first tile compiles the shader behind the title, wherever that is.
        if (!this.compiled) {
            this.compiled = true;
            this.drawTiles(1);
            this.tile = 0;
        }
        const { u_thunder } = this.shared;
        if (amount <= 0.002) {
            this.started = false;
            u_thunder.value.x = 0;
            return;
        }
        if (!this.noise.isBaked) return;

        if (!this.started) this.start(amount, yaw);
        const { growsFor, comesOn, nearest, boils, tilesPerFrame, tilesAtFirst } = thunderheadConfig;
        this.grown = Math.min(amount, this.grown + deltaSeconds / growsFor);
        this.nearer = Math.max(nearest, this.nearer - (comesOn / stormClouds[0].away) * deltaSeconds);
        this.boil.value += boils * deltaSeconds;
        if (this.tile === 0) this.placeClouds(amount);
        this.drawTiles(this.drawn < 2 ? tilesAtFirst : tilesPerFrame);
        u_thunder.value.set(this.drawn < 2 ? 0 : amount, this.tile / thunderheadConfig.tiles ** 2, 0, 0);
    }

    /** The clouds as lightning finds them, the nearest first. */
    strikable(): StrikableCloud[] {
        if (this.shared.u_thunder.value.x <= 0) return [];

        return stormClouds.map((_, index) => {
            const place = this.places.array[index];
            const [x, z, radius, height] = place instanceof Vector4 ? place.toArray() : [0, 0, 0, 0];
            const away = Math.hypot(x, z);
            return {
                toward: [x / away, z / away],
                meters: away * 1000,
                base: Math.atan2(thunderheadConfig.base, away),
                top: Math.atan2(height * 0.8, away),
                halfWidth: Math.atan2(radius * 0.8, away),
            };
        });
    }

    private start(amount: number, yaw: number): void {
        this.started = true;
        this.tile = 0;
        this.drawn = 0;
        this.nearer = 1;
        // Already over the land as someone comes out under it, or only now coming up.
        this.grown = amount > 0.5 ? amount : 0;
        this.heading = yaw + (Math.random() < 0.5 ? -1 : 1) * lerp(0.15, 0.55, Math.random());
    }

    private placeClouds(amount: number): void {
        const { farOff, sprouts } = thunderheadConfig;
        const away = lerp(farOff, 1, amount) * this.nearer;
        stormClouds.forEach((cloud, index) => {
            const heading = this.heading + cloud.aside;
            const distance = cloud.away * away;
            // The lesser ones come up after the greatest.
            const grown = clampNumber(this.grown * 1.35 - index * 0.1, 0, 1);
            const height = cloud.height * lerp(sprouts, 1, grown);
            const place = this.places.array[index];
            const shape = this.shapes.array[index];
            if (!(place instanceof Vector4) || !(shape instanceof Vector4)) return;

            place.set(-Math.sin(heading) * distance, -Math.cos(heading) * distance, cloud.radius, height);
            shape.x = lerp(cloud.radius, cloud.anvil, smoothstepNumber(0.45, 1, grown));
        });
    }

    /** Draws the next `count` tiles, and hands the sky the picture once it is whole. */
    private drawTiles(count: number): void {
        const { renderer, quad } = this;
        const { texels, tiles } = thunderheadConfig;
        const target = this.pictures[2];
        const size = texels / tiles;
        const previous = renderer.getRenderTarget();
        const { autoClear } = renderer;
        renderer.autoClear = false;
        for (let left = count; left > 0; left--) {
            const [x, y] = [(this.tile % tiles) * size, Math.floor(this.tile / tiles) * size];
            target.scissor.set(x, y, size, size);
            target.scissorTest = true;
            renderer.setRenderTarget(target);
            quad.render(renderer);
            this.tile++;
            if (this.tile === tiles ** 2) {
                this.showNext();
                break;
            }
        }
        renderer.setRenderTarget(previous);
        renderer.autoClear = autoClear;
    }

    /** The picture just finished is the one the sky passes to next, from the one it had come to. */
    private showNext(): void {
        const [now, next, finished] = this.pictures;
        this.pictures.splice(0, 3, next, finished, now);
        this.shared.u_thunderheads.value = next.texture;
        this.shared.u_thunderheadsNext.value = finished.texture;
        this.tile = 0;
        this.drawn++;
    }

    /** The smooth outline of whichever cloud stands nearest `point`. */
    private outlineAt(point: Node<'vec3'>): Outline {
        const wind = this.shared.u_weather.xy;
        const outside = float(1e3).toVar();
        const height = float(0).toVar();
        const anvil = float(0).toVar();
        const seed = float(0).toVar();
        stormClouds.forEach((_, index) => {
            const place = this.places.element(index);
            const shape = this.shapes.element(index);
            const up = point.y.div(place.w).toVar();
            const spread = smoothstep(0.56, 0.97, up).toVar();
            // The trunk leans with the wind, and the anvil is drawn out along it.
            const away = point.xz
                .sub(place.xy)
                .sub(wind.mul(up.mul(up).mul(1.6).add(spread.mul(shape.x).mul(0.5))))
                .toVar();
            const along = dot(away, wind).toVar();
            const drawnOut = away.sub(wind.mul(along.mul(spread).mul(select(along.greaterThan(0), 0.5, 0))));
            const waist = place.z.mul(smoothstep(0.75, 0.05, up).mul(0.42).add(0.86));
            const reach = mix(waist, shape.x, spread.mul(spread));
            const top = point.y.sub(place.w.mul(smoothstep(place.z.mul(1.1), 0, length(away)).mul(0.07).add(1)));
            const here = max(length(drawnOut).sub(reach), max(top, float(thunderheadConfig.base).sub(point.y))).toVar();
            If(here.lessThan(outside), () => {
                outside.assign(here);
                height.assign(up);
                anvil.assign(spread);
                seed.assign(shape.y);
            });
        });
        return { outside, height, anvil, seed };
    }

    /** How far the cloud heaps out past its outline at `point`, in kilometres, its finest lumps left out where not `fine`. */
    private heapsAt(point: Node<'vec3'>, { anvil, seed }: Outline, fine: boolean): Node<'float'> {
        const { volume } = this.noise;
        // The anvil lies in thin sheets, and everything boils upwards.
        const lies = vec3(point.x, point.y.mul(anvil.mul(1.6).add(1)), point.z).toVar();
        const rises = vec3(0, this.boil, 0);
        const at = (across: number, pace: number) =>
            volume.sample(lies.div(across).add(seed).sub(rises.mul(pace))).level(float(0));
        const broad = at(12, 0.6).r.sub(0.43).mul(3.4);
        const lumps = at(4.1, 1.5).r.sub(0.43).mul(1.9);
        const heaped = fine ? lumps.add(at(1.35, 4).g.sub(0.34).mul(0.62)) : lumps;
        // The rim of the anvil runs out in tongues, however smooth its sheets are.
        return heaped.mul(mix(1, 0.42, anvil)).add(broad.mul(mix(1, 1.35, anvil)));
    }

    /** How deep in cloud `point` is, in kilometres, below 0 outside it. */
    private depthIn(point: Node<'vec3'>): Node<'float'> {
        const depth = float(-1).toVar();
        const outline = this.outlineAt(point);
        If(outline.outside.lessThan(3.4), () => {
            depth.assign(this.heapsAt(point, outline, false).sub(outline.outside));
        });
        return depth;
    }

    /** How the sun and the sky light the cloud at `point`: what is left of each. */
    private lightAt(point: Node<'vec3'>, height: Node<'float'>): { sun: Node<'float'>; sky: Node<'float'> } {
        const towards = normalize(max(this.shared.u_sunDirection, vec3(-1, 0.04, -1))).toVar();
        const thick = float(0).toVar();
        const looks = [0.35, 0.9, 2, 4, 7.5];
        looks.forEach((away, index) => {
            const span = away - (looks[index - 1] ?? 0);
            thick.addAssign(clamp(this.depthIn(point.add(towards.mul(away))).mul(2.2), 0, 1).mul(span));
        });
        const over = clamp(this.depthIn(point.add(vec3(0, 0.8, 0))), 0, 1.5);
        return {
            sun: exp(thick.mul(-1.5))
                .mul(0.78)
                .add(exp(thick.mul(-0.32)).mul(0.22)),
            sky: exp(over.mul(-0.9)).mul(0.65).add(0.35).mul(height.mul(0.88).add(0.12)),
        };
    }

    /** The rain under the clouds one way from the eye, as a curtain in streaks: how far it hides what is behind. */
    private rainIn(direction: Node<'vec3'>): Node<'float'> {
        const flat = normalize(direction.xz.add(1e-5)).toVar();
        const hides = float(0).toVar();
        const { base } = thunderheadConfig;
        const streaks = this.noise.volume
            .sample(vec3(atan(flat.x, flat.y).mul(5.5), direction.y.mul(1.1), this.boil.mul(8)))
            .level(float(0)).r;
        stormClouds.forEach((_, index) => {
            const place = this.places.element(index);
            const along = dot(place.xy, flat).toVar();
            const beside = abs(place.x.mul(flat.y).sub(place.y.mul(flat.x)));
            const across = clamp(beside.div(place.z.mul(0.85)).oneMinus(), 0, 1);
            const under = smoothstep(1.25, 0.75, direction.y.mul(max(along, 0.1)).div(base));
            const falls = across
                .sqrt()
                .mul(under)
                .mul(smoothstep(0.2, 0.62, streaks.add(across.mul(0.25))));
            hides.assign(max(hides, select(along.greaterThan(0), falls, 0)));
        });
        return hides.mul(0.8);
    }

    /** One texel of the picture: the clouds marched along the way it shows. */
    private marched(): Node<'vec4'> {
        const { steps, extinction, furthest, base } = thunderheadConfig;
        return Fn(() => {
            const direction = throughPicture(uv()).toVar();
            const seen = vec3(0).toVar();
            const left = float(1).toVar();
            If(direction.y.greaterThan(0.004), () => {
                const top = 15;
                const away = max(float(base * 0.9).div(direction.y), 1.2).toVar();
                const end = min(float(top).div(direction.y), furthest).toVar();
                // Enough to break up the edges of the steps, not so much that it shows as grain.
                const jitter = interleavedGradientNoise(screenCoordinate.xy).toVar();
                away.addAssign(jitter.mul(0.4));
                namedLoop('thunderStep', { start: 0, end: steps }, () => {
                    If(away.greaterThan(end).or(left.lessThan(0.015)), () => {
                        Break();
                    });
                    const point = direction.mul(away).toVar();
                    const outline = this.outlineAt(point);
                    const stride = max(outline.outside.sub(2.2).mul(0.8), 0.45).toVar();
                    If(outline.outside.lessThan(2.9), () => {
                        const heaps = this.heapsAt(point, outline, true).toVar();
                        const depth = heaps.sub(outline.outside).toVar();
                        stride.assign(clamp(depth.negate().mul(0.5), 0.1, 0.9).mul(jitter.mul(0.24).add(0.88)));
                        If(depth.greaterThan(0), () => {
                            const soft = mix(3.2, 0.8, outline.anvil);
                            const density = clamp(depth.mul(soft), 0, 1).mul(smoothstep(base, base + 0.35, point.y));
                            const stops = exp(density.mul(stride).mul(-extinction)).oneMinus().toVar();
                            If(stops.greaterThan(0.004), () => {
                                const { sun, sky } = this.lightAt(point, outline.height);
                                // Lightning in the heart of it shows in the creases, the lumps before it dark.
                                const inwards = exp(max(outline.outside.add(1.4), 0).mul(-0.55));
                                const glow = inwards.mul(smoothstep(1.5, -0.9, heaps).mul(0.85).add(0.15));
                                seen.addAssign(vec3(sun, sky, glow).mul(stops).mul(left));
                                left.mulAssign(stops.oneMinus());
                            });
                        });
                    });
                    away.addAssign(stride.mul(sqrt(max(away, 6).div(12))));
                });
                const rain = this.rainIn(direction).toVar();
                seen.addAssign(vec3(0.02, 0.22, 0.3).mul(rain).mul(left));
                left.mulAssign(rain.oneMinus());
            });
            return vec4(seen, left.oneMinus());
        })();
    }

    dispose(): void {
        for (const picture of this.pictures) picture.dispose();
        this.material.dispose();
    }
}
