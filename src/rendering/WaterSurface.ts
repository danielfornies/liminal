import {
    DataTexture,
    DataUtils,
    FloatType,
    HalfFloatType,
    LinearFilter,
    NearestFilter,
    NoBlending,
    RenderTarget,
    RGBAFormat,
    type Texture,
    Vector2,
    Vector4,
} from 'three';
import {
    Break,
    clamp,
    dot,
    exp,
    Fn,
    float,
    If,
    ivec2,
    max,
    min,
    mix,
    screenCoordinate,
    smoothstep,
    texture,
    uniform,
    uniformArray,
    vec2,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node, QuadMesh, type WebGPURenderer } from 'three/webgpu';
import { worldConfig } from '../design/worldConfig';
import { namedLoop } from '../materials/nodes/namedLoop';
import { type SharedUniforms, vectorsOf } from '../materials/sharedUniforms';
import { distanceBetween } from '../shared/geometry';
import type { StandingWater } from '../types/chunk';
import type { Vec2 } from '../types/geometry';
import type { ChunkCoordinates, FloorRegion } from '../types/world';
import { regionContains, regionHeight } from '../world/WorldPhysics';

/** How the pools' water is simulated round the player. */
export const waterSurfaceConfig = {
    /** Metres one texel of the simulation spans: fine enough for the rings a foot raises, about 0.3 m long. */
    texelMeters: 0.06,
    /** Metres the player strays from the window's centre before it is laid round them again. */
    recenter: 2.5,
    /** Seconds one step of the simulation covers, and the most steps run in a frame. */
    stepSeconds: 1 / 60,
    maxSteps: 3,
    /** How quickly, each second, the waves lose their height, and the finest ripples on top of that. */
    damping: 0.3,
    viscosity: 0.0012,
    /** Metres in from the window's sides over which waves die away rather than strike its edge. */
    sponge: 0.9,
    /** Seconds after the water was last stirred that it is taken to be still, and no longer stepped. */
    quietSeconds: 12,
    /** Disturbances the water takes in a frame at the most; more wait for the next. */
    impulses: 16,
    /** Seconds foam takes to thin to about a third. */
    foamSeconds: 2.6,
    /** Metres of depth the mask tells apart at the most: deeper water reads as this deep, dark all the same. */
    deepest: 6,
} as const;

/**
 * The response of the water's surface to its own height, as a convolution with these weights, by offset class
 * `[a, b]` (every offset whose absolute coordinates are `a` and `b` in either order). Deep water waves of
 * wavenumber k run at frequency sqrt(g k), so the surface's acceleration answers |k| times its height, which no
 * finite stencil makes exactly: these weights were fitted by least squares to |k| across the grid's band, rolling
 * off smoothly towards its finest waves, and every one of them keeps the response positive, so the simulation is
 * stable. After Tessendorf's iWave.
 */
export const waveKernel: readonly (readonly [number, number, number])[] = [
    [1, 0, 0.18754],
    [1, 1, 0.08283],
    [2, 0, 0.01714],
    [2, 1, 0.01731],
    [2, 2, 0.01074],
    [3, 0, 0.01421],
    [3, 1, 0.00975],
    [3, 2, 0.0069],
    [3, 3, 0.00586],
    [4, 0, 0.00348],
    [4, 1, 0.00532],
    [4, 2, 0.00563],
];

/** Every offset of one class of {@link waveKernel}. */
export const offsetsOf = (a: number, b: number): Vec2[] => {
    const offsets = new Map<string, Vec2>();
    for (const [x, z] of [
        [a, b],
        [b, a],
    ])
        for (const sx of [1, -1]) for (const sz of [1, -1]) offsets.set(`${x * sx},${z * sz}`, [x * sx, z * sz]);
    return [...offsets.values()];
};

/** A disturbance of the water: a dip `height` metres deep (a mound if positive) and `radius` across, at `position`. */
export type WaterImpulse = { position: Vec2; radius: number; height: number };

/** A body wading: where it is, how it moves in metres a second, and how much of it is in the water, 0 to 1.2. */
export type WaterBody = { position: Vec2; velocity: Vec2; amount: number };

/** The sea in rooms is laid out again once it has sunk or risen this far, in metres: less makes no odds to a wave. */
const levelStep = 0.004;

/** What the mask needs of a loaded chunk. */
type WaterChunk = {
    coordinates: ChunkCoordinates;
    floorRegions: readonly FloorRegion[];
    elevation: number;
    standingWater?: StandingWater;
    holdsSea?: true;
};

/** Lays a swampy chunk's standing water into `into`, as {@link rasterizeWater} does its pools. Whether any lies there. */
const rasterizeStanding = (
    { cells, surface, deep }: StandingWater,
    { x, z }: ChunkCoordinates,
    [originX, originZ]: Vec2,
    texels: number,
    into: Float32Array,
    drained: number,
): boolean => {
    const { texelMeters } = waterSurfaceConfig;
    const size = worldConfig.chunkSize;
    const span = (from: number, origin: number): Vec2 => [
        Math.max(0, Math.ceil((from - origin) / texelMeters - 0.5)),
        Math.min(texels - 1, Math.floor((from + size - origin) / texelMeters - 0.5)),
    ];
    const [[i0, i1], [j0, j1]] = [span(x * size, originX), span(z * size, originZ)];
    const row = cells + 1;
    let any = false;
    if (deep.every((each) => each === deep[0]) && surface.every((each) => each === surface[0])) {
        const depth = deep[0] - drained;
        if (depth <= 0 || i1 < i0 || j1 < j0) return false;

        // Level from wall to wall, as the sea in a room is: a row laid once, and copied down the rest.
        for (let i = i0; i <= i1; i++) into.set([depth, surface[0] - drained, 1, 0], (j0 * texels + i) * 4);
        const [from, to] = [(j0 * texels + i0) * 4, (j0 * texels + i1 + 1) * 4];
        for (let j = j0 + 1; j <= j1; j++) into.copyWithin((j * texels + i0) * 4, from, to);
        return true;
    }
    for (let j = j0; j <= j1; j++) {
        const v = ((originZ + (j + 0.5) * texelMeters - z * size) * cells) / size;
        const down = Math.min(cells - 1, Math.max(0, Math.floor(v)));
        for (let i = i0; i <= i1; i++) {
            const u = ((originX + (i + 0.5) * texelMeters - x * size) * cells) / size;
            const across = Math.min(cells - 1, Math.max(0, Math.floor(u)));
            const at = down * row + across;
            const [s, t] = [u - across, v - down];
            const depth =
                (deep[at] * (1 - s) + deep[at + 1] * s) * (1 - t) +
                (deep[at + row] * (1 - s) + deep[at + row + 1] * s) * t -
                drained;
            if (depth <= 0) continue;

            let deepest = deep[at + 1] > deep[at] ? at + 1 : at;
            if (deep[at + row] > deep[deepest]) deepest = at + row;
            if (deep[at + row + 1] > deep[deepest]) deepest = at + row + 1;
            const index = (j * texels + i) * 4;
            into[index] = depth;
            into[index + 1] = surface[deepest] - drained;
            into[index + 2] = 1;
            any = true;
        }
    }
    return any;
};

/**
 * Where the pools and standing water lie in a window `texels` across from `origin`: for each texel, from the first row, its water's
 * depth in metres, the height of its surface, and 1 where it is water, in `into` as four values a texel. The last
 * water region over a point wins, as it does underfoot, so a basin's steps show shallower than its floor.
 * The sea standing in rooms has sunk by `drained` metres. Returns whether any water lies in the window.
 */
export const rasterizeWater = (
    chunks: Iterable<WaterChunk>,
    [originX, originZ]: Vec2,
    texels: number,
    into: Float32Array,
    drained = 0,
): boolean => {
    const { texelMeters } = waterSurfaceConfig;
    into.fill(0);
    let any = false;
    for (const chunk of chunks) {
        const { standingWater, coordinates, holdsSea } = chunk;
        const sunk = holdsSea ? drained : 0;
        if (standingWater && rasterizeStanding(standingWater, coordinates, [originX, originZ], texels, into, sunk))
            any = true;
        const surface = chunk.elevation + worldConfig.waterLevel;
        for (const region of chunk.floorRegions) {
            if (!region.water) continue;

            const i0 = Math.max(0, Math.floor((region.x0 - originX) / texelMeters));
            const i1 = Math.min(texels - 1, Math.ceil((region.x1 - originX) / texelMeters));
            const j0 = Math.max(0, Math.floor((region.z0 - originZ) / texelMeters));
            const j1 = Math.min(texels - 1, Math.ceil((region.z1 - originZ) / texelMeters));
            for (let j = j0; j <= j1; j++)
                for (let i = i0; i <= i1; i++) {
                    const point: Vec2 = [originX + (i + 0.5) * texelMeters, originZ + (j + 0.5) * texelMeters];
                    if (!regionContains(region, point)) continue;

                    const depth = surface - regionHeight(region, point);
                    if (depth <= 0) continue;

                    const index = (j * texels + i) * 4;
                    into[index] = depth;
                    into[index + 1] = surface;
                    into[index + 2] = 1;
                    any = true;
                }
        }
    }
    return any;
};

/**
 * The pull of the surface round a texel of `height` towards its neighbours, read through `load`, where they are
 * water: walls and steps reflect the waves. Also gives the four nearest neighbours, east, west, south and north.
 */
const pullOn = (
    height: Node<'float'>,
    load: (offset: Vec2) => Node<'vec4'>,
): { pull: Node<'float'>; neighbours: Node<'vec4'>[] } => {
    const pull = float(0).toVar();
    const neighbours: Node<'vec4'>[] = [];
    for (const [a, b, weight] of waveKernel)
        for (const offset of offsetsOf(a, b)) {
            const there = load(offset);
            if (a === 1 && b === 0) neighbours.push(there);
            pull.addAssign(there.x.sub(height).mul(there.z).mul(weight));
        }
    return { pull, neighbours };
};

/**
 * The pools' water round the player, simulated on the GPU. Each step is a pass over a window of texels, each
 * holding the water's height, its vertical speed, whether it is water and its foam. Waves run as deep water's do,
 * long ones outrunning short ones (see {@link waveKernel}), so a splash leaves a widening train of rings. They
 * glance off the pool's walls and steps and cross one another, and a body wading drives a bow wave ahead and a wake
 * behind out of the water itself. A last pass lays the surface's slope, height and foam into a filtered texture
 * every water surface and the caustics beneath read once a pixel (`waterDisturbance`).
 */
export class WaterSurface {
    private readonly texels: number;
    private readonly states: [RenderTarget, RenderTarget];
    private readonly surface: RenderTarget;
    private readonly maskData: Float32Array;
    private readonly maskTexture: DataTexture;
    /** A step from each of the two states into the other, and the surface from each. */
    private readonly stepQuads: [QuadMesh, QuadMesh];
    private readonly surfaceQuads: [QuadMesh, QuadMesh];
    /** 0 for the first step after the water was forgotten, so it starts from still water; 1 after. */
    private readonly kept = uniform(0);
    private readonly shift = uniform(new Vector2(0, 0));
    private readonly origin = uniform(new Vector2(0, 0));
    private readonly impulseCount = uniform(0, 'int');
    private readonly impulseSlots = uniformArray<'vec4'>(
        Array.from({ length: waterSurfaceConfig.impulses }, () => new Vector4()),
        'vec4',
    );
    private readonly body = uniform(new Vector4(0, 0, 0, 0));
    private current = 0;
    private center?: Vec2;
    private maskVersion = -1;
    private maskDrained = 0;
    private maskSeconds = Number.NEGATIVE_INFINITY;
    private hasWater = false;
    private settled = true;
    private isWarm = false;
    private carried = 0;
    /** Impulses waiting for the next step, and when the water was last struck or waded through. */
    private queued: WaterImpulse[] = [];
    private stirredSeconds = Number.NEGATIVE_INFINITY;

    constructor(
        private readonly renderer: WebGPURenderer,
        private readonly shared: SharedUniforms,
        texels: number,
    ) {
        this.texels = texels;
        const state = () =>
            new RenderTarget(texels, texels, {
                format: RGBAFormat,
                type: FloatType,
                minFilter: NearestFilter,
                magFilter: NearestFilter,
                depthBuffer: false,
                generateMipmaps: false,
            });
        this.states = [state(), state()];
        this.surface = new RenderTarget(texels, texels, {
            format: RGBAFormat,
            type: HalfFloatType,
            minFilter: LinearFilter,
            magFilter: LinearFilter,
            depthBuffer: false,
            generateMipmaps: false,
        });
        this.maskData = new Float32Array(texels * texels * 4);
        this.maskTexture = new DataTexture(
            new Uint16Array(texels * texels * 4),
            texels,
            texels,
            RGBAFormat,
            HalfFloatType,
        );
        this.maskTexture.minFilter = LinearFilter;
        this.maskTexture.magFilter = LinearFilter;
        this.maskTexture.needsUpdate = true;
        const [first, second] = this.states.map((target) => target.texture);
        this.stepQuads = [
            new QuadMesh(this.passMaterial(this.stepNode(first))),
            new QuadMesh(this.passMaterial(this.stepNode(second))),
        ];
        this.surfaceQuads = [
            new QuadMesh(this.passMaterial(this.surfaceNode(first))),
            new QuadMesh(this.passMaterial(this.surfaceNode(second))),
        ];
        shared.u_waterSurface.value = this.surface.texture;
        shared.u_waterMask.value = this.maskTexture;
        this.forget();
    }

    /**
     * Moves the water on by `deltaSeconds` round `eye`, taking in `impulses` and the wading `body`. `chunks` are the
     * loaded chunks, and `version` changes whenever they do. The sea standing in them has sunk by `u_drained`.
     */
    update(
        eye: Vec2,
        deltaSeconds: number,
        seconds: number,
        impulses: readonly WaterImpulse[],
        body: WaterBody,
        chunks: () => Iterable<WaterChunk>,
        version: number,
    ): void {
        const { stepSeconds, maxSteps, quietSeconds } = waterSurfaceConfig;
        this.warm();
        const shift = this.follow(eye, seconds, chunks, version);
        if (!this.hasWater) {
            this.queued = [];
            if (!this.settled) this.forget();
            return;
        }

        this.queued.push(...impulses);
        if (this.queued.length > 0 || body.amount > 0) this.stirredSeconds = seconds;
        const shifted = shift[0] !== 0 || shift[1] !== 0;
        // Water left alone long enough has all but settled: stop stepping it until something stirs it again.
        if (!shifted && !this.settled && seconds - this.stirredSeconds > quietSeconds) return;

        this.carried = Math.min(this.carried + deltaSeconds, stepSeconds * maxSteps);
        let steps = Math.floor(this.carried / stepSeconds);
        // A moved window must be stepped at once, so the state follows the mask laid for it.
        if (shifted || this.settled) steps = Math.max(steps, 1);
        this.carried = Math.max(0, this.carried - steps * stepSeconds);
        if (steps > 0) this.step(steps, shift, body);
    }

    /**
     * Lays the window round `eye` again once it strays far enough from its centre, or the mask again for chunks
     * that arrived, at most twice a second while the world streams in. Gives the texels the window moved by.
     */
    private follow(eye: Vec2, seconds: number, chunks: () => Iterable<WaterChunk>, version: number): Vec2 {
        const { recenter, texelMeters } = waterSurfaceConfig;
        const moved = !this.center || distanceBetween(this.center, eye) > recenter;
        const drained = this.shared.u_drained.value;
        const isOther = version !== this.maskVersion || Math.abs(drained - this.maskDrained) > levelStep;
        const changed = isOther && seconds - this.maskSeconds > 0.5;
        if (!moved && !changed) return [0, 0];

        const half = (this.texels / 2) * texelMeters;
        const snap = (value: number) => Math.round(value / texelMeters) * texelMeters;
        const center: Vec2 = moved || !this.center ? [snap(eye[0]), snap(eye[1])] : this.center;
        const shift: Vec2 = this.center
            ? [
                  Math.round((center[0] - this.center[0]) / texelMeters),
                  Math.round((center[1] - this.center[1]) / texelMeters),
              ]
            : [0, 0];
        const origin: Vec2 = [center[0] - half, center[1] - half];
        this.center = center;
        this.maskVersion = version;
        this.maskDrained = drained;
        this.maskSeconds = seconds;
        this.hasWater = rasterizeWater(chunks(), origin, this.texels, this.maskData, drained);
        this.uploadMask();
        this.origin.value.set(origin[0], origin[1]);
        return shift;
    }

    /** Runs `steps` steps of the water, the first moved by `shift` texels, then lays its surface for the shaders. */
    private step(steps: number, shift: Vec2, body: WaterBody): void {
        const { texelMeters, impulses } = waterSurfaceConfig;
        this.setImpulses(this.queued.splice(0, impulses));
        this.body.value.set(body.position[0], body.position[1], body.amount, 0);
        this.shared.u_waderFlow.value.set(body.velocity[0], body.velocity[1], body.amount, 0);
        const previous = this.renderer.getRenderTarget();
        for (let step = 0; step < steps; step++) {
            const [x, z] = step === 0 ? shift : [0, 0];
            this.shift.value.set(x, z);
            if (step === 1) {
                this.impulseCount.value = 0;
                this.kept.value = 1;
            }
            const from = this.current;
            this.current = 1 - this.current;
            this.renderer.setRenderTarget(this.states[this.current]);
            this.stepQuads[from].render(this.renderer);
        }
        this.kept.value = 1;
        this.renderer.setRenderTarget(this.surface);
        this.surfaceQuads[this.current].render(this.renderer);
        this.renderer.setRenderTarget(previous);
        const [x, z] = this.origin.value.toArray();
        this.shared.u_waterWindow.value.set(x, z, 1 / (this.texels * texelMeters), texelMeters);
        this.settled = false;
    }

    /** Runs each pass once on still water, behind the title, or the first pool the player comes to would hold up the walk. */
    private warm(): void {
        if (this.isWarm) return;

        this.isWarm = true;
        const previous = this.renderer.getRenderTarget();
        for (const from of [0, 1] as const) {
            this.renderer.setRenderTarget(this.states[1 - from]);
            this.stepQuads[from].render(this.renderer);
            this.renderer.setRenderTarget(this.surface);
            this.surfaceQuads[from].render(this.renderer);
        }
        this.renderer.setRenderTarget(previous);
    }

    /** Until the water is stepped it reaches nowhere, so every surface keeps its own swell alone. */
    private forget(): void {
        this.shared.u_waterWindow.value.set(1e9, 1e9, 1, waterSurfaceConfig.texelMeters);
        this.kept.value = 0;
        this.settled = true;
    }

    private uploadMask(): void {
        const data = this.maskTexture.image.data;
        if (!(data instanceof Uint16Array)) return;

        const { deepest } = waterSurfaceConfig;
        const one = DataUtils.toHalfFloat(1);
        data.fill(0);
        let last = { depth: Number.NaN, level: Number.NaN, halves: [0, 0] };
        for (let index = 0; index < this.maskData.length; index += 4) {
            if (this.maskData[index + 2] === 0) continue;

            // Most of the water lies as the texel before it does, and is not worked out again.
            const [depth, level] = [this.maskData[index], this.maskData[index + 1]];
            if (depth !== last.depth || level !== last.level)
                last = {
                    depth,
                    level,
                    halves: [DataUtils.toHalfFloat(Math.min(depth, deepest)), DataUtils.toHalfFloat(level)],
                };
            data[index] = last.halves[0];
            data[index + 1] = last.halves[1];
            data[index + 2] = one;
        }
        this.maskTexture.needsUpdate = true;
    }

    private setImpulses(impulses: readonly WaterImpulse[]): void {
        const slots = vectorsOf(this.impulseSlots);
        const count = Math.min(impulses.length, slots.length);
        for (let index = 0; index < count; index++) {
            const { position, radius, height } = impulses[index];
            slots[index].set(position[0], position[1], radius, height);
        }
        this.impulseCount.value = count;
    }

    private passMaterial(output: Node<'vec4'>): MeshBasicNodeMaterial {
        const material = new MeshBasicNodeMaterial({
            depthTest: false,
            depthWrite: false,
            blending: NoBlending,
            fog: false,
        });
        material.outputNode = output;
        return material;
    }

    /** One step of the water: see the class. */
    private stepNode(state: Texture): Node<'vec4'> {
        const { stepSeconds, damping, viscosity, texelMeters } = waterSurfaceConfig;
        const texels = this.texels;
        return Fn(() => {
            const texel = ivec2(screenCoordinate.xy).toVar();
            const from = texel.add(ivec2(this.shift)).toVar();
            const load = (offset: Vec2) =>
                texture(state)
                    .load(ivec2(clamp(vec2(from).add(vec2(offset[0], offset[1])), vec2(0), vec2(texels - 1))))
                    .mul(this.kept)
                    .toVar();
            const wet = texture(this.maskTexture).load(texel).z.toVar();
            const result = vec4(0).toVar();
            // Off the water there is nothing to step: most of a window is floor and wall.
            If(wet.greaterThan(0), () => {
                const here = load([0, 0]);
                const { pull, neighbours } = pullOn(here.x, load);
                const [east, west, south, north] = neighbours;
                const meters = vec2(texel).add(0.5).mul(texelMeters).add(this.origin).toVar();
                const spread = east.y.add(west.y).add(south.y).add(north.y).sub(here.y.mul(4));
                const speed = here.y
                    .add(pull.mul((9.81 / texelMeters) * stepSeconds))
                    .add(spread.mul((viscosity / (texelMeters * texelMeters)) * stepSeconds))
                    .mul(exp(this.spongeAt(texel).add(damping).mul(-stepSeconds)))
                    .toVar();
                const { push, footprint } = this.bodyPush(meters);
                const next = here.x.add(speed.add(push).mul(stepSeconds)).toVar();
                const foam = this.foamAfter(here, neighbours, footprint);
                this.strike(meters, next, foam);
                result.assign(vec4(next, speed, wet, min(foam, 1.5)));
            });
            return result;
        })();
    }

    /** How hard the water at `texel` is damped so its waves die before they reach the window's sides. */
    private spongeAt(texel: Node<'ivec2'>): Node<'float'> {
        const { sponge, texelMeters } = waterSurfaceConfig;
        const sides = min(vec2(texel), vec2(this.texels - 1).sub(vec2(texel))).toVar();
        return smoothstep(0, sponge, min(sides.x, sides.y).mul(texelMeters)).oneMinus().mul(12);
    }

    /**
     * A body moving through pushes the water up ahead of it and leaves a hollow behind: the volume of its legs
     * sweeping through, h_t = -U . grad(B) for its footprint B = a exp(-r^2 / R^2) round the point `meters`.
     */
    private bodyPush(meters: Node<'vec2'>): { push: Node<'float'>; footprint: Node<'float'> } {
        const toBody = meters.sub(this.body.xy).toVar();
        const reachSquared = 0.18 * 0.18;
        const footprint = this.body.z
            .mul(0.06)
            .mul(exp(dot(toBody, toBody).negate().div(reachSquared)))
            .toVar();
        const push = dot(this.shared.u_waderFlow.xy, toBody)
            .mul(2 / reachSquared)
            .mul(footprint);
        return { push, footprint };
    }

    /** Foam thins with time, spreads a little, and gathers where the water is struck hard or crests steeply. */
    private foamAfter(here: Node<'vec4'>, neighbours: Node<'vec4'>[], footprint: Node<'float'>): Node<'float'> {
        const { stepSeconds, foamSeconds, texelMeters } = waterSurfaceConfig;
        const [east, west, south, north] = neighbours;
        const around = east.w.add(west.w).add(south.w).add(north.w).mul(0.25);
        const foam = mix(around, here.w, 0.85)
            .mul(Math.exp(-stepSeconds / foamSeconds))
            .toVar();
        const steepness = vec2(east.x.sub(west.x), south.x.sub(north.x))
            .length()
            .div(texelMeters * 2);
        foam.addAssign(smoothstep(0.18, 0.5, steepness).mul(stepSeconds * 3));
        foam.addAssign(footprint.mul(this.shared.u_waderFlow.xy.length()).mul(stepSeconds * 4));
        return foam;
    }

    /** Lays this frame's impulses into the water's height `next` and its `foam` at the point `meters`. */
    private strike(meters: Node<'vec2'>, next: Node<'float'>, foam: Node<'float'>): void {
        namedLoop('impulse', { start: 0, end: waterSurfaceConfig.impulses }, (i) => {
            If(i.greaterThanEqual(this.impulseCount), () => {
                Break();
            });
            const impulse = this.impulseSlots.element(i).toVar();
            const offset = meters.sub(impulse.xy);
            const q = dot(offset, offset).div(impulse.z.mul(impulse.z)).toVar();
            If(q.lessThan(9), () => {
                // (1 - q) exp(-q) holds as much water above the level as below it, so nothing is added to the pool.
                const shape = exp(q.negate());
                next.addAssign(impulse.w.mul(q.oneMinus()).mul(shape));
                foam.addAssign(smoothstep(0.006, 0.04, impulse.w.abs()).mul(shape).mul(1.2));
            });
        });
    }

    /** The surface the shaders read: its slope along `x` and `z`, its height, and its foam. */
    private surfaceNode(state: Texture): Node<'vec4'> {
        const { texelMeters } = waterSurfaceConfig;
        const texels = this.texels;
        return Fn(() => {
            const texel = ivec2(screenCoordinate.xy).toVar();
            const at = (x: number, z: number) =>
                texture(state).load(ivec2(clamp(vec2(texel).add(vec2(x, z)), vec2(0), vec2(texels - 1))));
            const here = at(0, 0).toVar();
            const slope = vec2(at(1, 0).x.sub(at(-1, 0).x), at(0, 1).x.sub(at(0, -1).x)).div(texelMeters * 2);
            return vec4(slope, here.x, max(here.w, 0));
        })();
    }
}
