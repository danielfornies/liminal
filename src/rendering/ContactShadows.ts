import {
    HalfFloatType,
    LinearFilter,
    Matrix4,
    NoBlending,
    type PerspectiveCamera,
    RenderTarget,
    Texture,
    Vector3,
    Vector4,
} from 'three';
import {
    Break,
    dot,
    Fn,
    float,
    getNormalFromDepth,
    getViewPosition,
    If,
    int,
    interleavedGradientNoise,
    length,
    max,
    perspectiveDepthToViewZ,
    screenCoordinate,
    smoothstep,
    texture,
    uniform,
    uniformArray,
    uv,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node, QuadMesh, type WebGPURenderer } from 'three/webgpu';
import { namedLoop } from '../materials/nodes/namedLoop';
import { pointReach, storeyOf } from '../materials/nodes/spots';
import { contactShadowLights, type SharedUniforms, valuesOf, vectorsOf } from '../materials/sharedUniforms';
import { HeldSlots } from '../shared/heldSlots';
import { type Lamp, lampHandover } from './FixtureLights';
import type { LampShadowFrame, LampShadows } from './LampShadows';

/**
 * How the small shadows things cast under the lamps are found. `reach` is how far, in metres, a ray
 * looks from a surface towards each lamp for something in the way; `thickness` how deep, in metres, a thing
 * seen in the view is taken to be behind its front face; `fadeFrom` and `fadeTo` the distances from the eye
 * they fade out over; `lookAhead` how far ahead of the eye, in metres, the lamps that light the view are judged.
 */
const contactConfig = {
    reach: 1.2,
    steps: 16,
    thickness: 0.35,
    strength: 1,
    lookAhead: 3,
    fadeFrom: 14,
    fadeTo: 22,
};

/** What the lamps' shadows are found for: the eye, the time, and all that throws one (see `LampShadows`). */
export type ShadowFrame = Omit<LampShadowFrame, 'lamps' | 'channelOf'> & { camera: PerspectiveCamera };

/**
 * The small shadows the lamps that light the view throw past what stands near a surface: under a chair,
 * along the foot of a partition, beside a bed. Only the strongest lamps throw any further (`LampShadows.ts`), and the
 * light field lets furniture pass, so without these most of it would stand in its lamps' light as if it were not there.
 *
 * Each frame, after the view is drawn, a ray from every pixel walks towards each lamp through that frame's
 * depth, and whatever it passes behind shades it. The surfaces of the next frame look their shadows up where
 * they stood in this one (`materials/nodes/contactShade.ts`). The world holds still, so the frame's lag never
 * shows, and a surface that was hidden a frame ago stays lit.
 */
export class ContactShadows {
    private readonly target = new RenderTarget(1, 1, {
        type: HalfFloatType,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        depthBuffer: false,
        generateMipmaps: false,
    });
    /** Transparent but unblended, since three.js writes an opaque material's alpha as 1 and the distance is kept there. */
    private readonly material = new MeshBasicNodeMaterial({
        depthTest: false,
        depthWrite: false,
        transparent: true,
        blending: NoBlending,
    });
    private readonly quad: QuadMesh;
    private readonly depth = texture(new Texture());
    private readonly projectionInverse = uniform(new Matrix4());
    private readonly cameraWorld = uniform(new Matrix4());
    private readonly near = uniform(0.1);
    private readonly far = uniform(1000);
    /** Each lamp's world position, and how far its shadows have faded in, from 0 to 1. */
    private readonly lamps = uniformArray<'vec4'>(
        Array.from({ length: contactShadowLights }, () => new Vector4()),
        'vec4',
    );
    private readonly slots = new HeldSlots<Lamp>(contactShadowLights, lampHandover);
    private readonly ahead = new Vector3();
    private visible = true;

    constructor(
        private readonly renderer: WebGPURenderer,
        private readonly shared: SharedUniforms,
        private readonly lights: readonly Lamp[],
        /** The soft shadows the strongest of them throw further than these reach, if the picture has them. */
        private readonly lampShadows?: LampShadows,
    ) {
        this.material.colorNode = this.shade();
        this.quad = new QuadMesh(this.material);
        shared.u_contactMask.value = this.target.texture;
    }

    /** Whether the strongest lamps throw shadows across their room too. */
    get reachesFar(): boolean {
        return !!this.lampShadows;
    }

    /** Whether the lamps throw these shadows at all, as the quality asks. */
    set enabled(enabled: boolean) {
        this.visible = enabled;
        if (!enabled) this.shared.u_contactStrength.value = 0;
    }

    /** How far from the eye, along the view, the point `at` of the view lies in the frame just drawn. */
    private distanceAt(at: Node<'vec2'>): Node<'float'> {
        return perspectiveDepthToViewZ(this.depth.sample(at).level(float(0)).r, this.near, this.far).negate();
    }

    /**
     * How much of each lamp gets past the walls to a surface. Behind one there is none of its light to shadow, and the light
     * field holds none either.
     */
    private lampsReaching(position: Node<'vec3'>, normal: Node<'vec3'>): Node<'vec3'> {
        const { u_contactOwners: owners, u_lamps: lamps } = this.shared;
        const storey = storeyOf(this.shared, position, normal).toVar();
        const reaching = [owners.x, owners.y, owners.z].map((owner) => {
            const index = int(max(owner, 0)).toVar();
            return pointReach(this.shared, index, lamps.element(index.mul(2)).toVar(), position, normal, storey);
        });
        return vec3(reaching[0], reaching[1], reaching[2]);
    }

    /** For each pixel of the frame just drawn, how much of each lamp's light is in shadow, and how far off it lies. */
    private shade(): Node<'vec4'> {
        return Fn(() => {
            const at = uv().toVar();
            const depth = this.depth.sample(at).level(float(0)).r.toVar();
            const shadows = [float(0).toVar(), float(0).toVar(), float(0).toVar()];
            const distance = float(0).toVar();
            const hidden = this.lampShadows && vec3(0).toVar();
            If(depth.lessThan(1), () => {
                const view = getViewPosition(at, depth, this.projectionInverse).toVar();
                distance.assign(view.z.negate());
                const inView = getNormalFromDepth(at, this.depth, this.projectionInverse);
                const normal = this.cameraWorld.mul(vec4(inView, 0)).xyz.normalize().toVar();
                // Rays leave from a little off the surface, more further off, so a surface never shades itself.
                const lift = distance.mul(0.004).add(0.02);
                const surface = this.cameraWorld.mul(vec4(view, 1)).xyz.add(normal.mul(lift)).toVar();
                const from = this.shared.u_contactViewProjection.mul(vec4(surface, 1)).toVar();
                const lampAt = (channel: Node<'float'>) => this.lamps.element(int(channel)).xyz;
                if (this.lampShadows && hidden) {
                    hidden.assign(this.lampShadows.hiddenFrom({ position: surface, normal }, lampAt));
                    If(hidden.x.add(hidden.y).add(hidden.z).greaterThan(0), () => {
                        hidden.mulAssign(this.lampsReaching(surface, normal));
                    });
                }
                const jitter = interleavedGradientNoise(screenCoordinate.xy).toVar();
                const start = distance.mul(0.002).add(0.02).toVar();
                const faded = distance.sub(contactConfig.fadeFrom).div(contactConfig.fadeTo - contactConfig.fadeFrom);
                const nearness = faded.clamp().oneMinus().toVar();
                shadows.forEach((shadow, index) => {
                    const lamp = this.lamps.element(index).toVar();
                    const toLamp = lamp.xyz.sub(surface).toVar();
                    const direction = toLamp.normalize().toVar();
                    // A surface turned from the lamp gets none of its light to shadow.
                    const facing = dot(normal, direction).toVar();
                    If(lamp.w.greaterThan(0).and(nearness.greaterThan(0)).and(facing.greaterThan(0.05)), () => {
                        const reach = max(length(toLamp).sub(0.25).min(contactConfig.reach), 0).toVar();
                        const turned = smoothstep(0.05, 0.25, facing).toVar();
                        // The ray in the view's clip space, straight there too: a step along it is one addition.
                        const onward = this.shared.u_contactViewProjection.mul(vec4(direction, 0)).toVar();
                        namedLoop(`contactStep${index}`, { start: 0, end: contactConfig.steps }, (step) => {
                            const along = float(step).add(jitter).div(contactConfig.steps).toVar();
                            const travelled = start.add(reach.sub(start).mul(along)).toVar();
                            If(travelled.greaterThan(reach), () => {
                                Break();
                            });
                            const clip = from.add(onward.mul(travelled)).toVar();
                            const screen = clip.xy.div(clip.w).mul(0.5).add(0.5).toVar();
                            const there = vec2(screen.x, screen.y.oneMinus()).toVar();
                            If(there.clamp().sub(there).length().greaterThan(0), () => {
                                Break();
                            });
                            const behind = clip.w.sub(this.distanceAt(there)).toVar();
                            const bias = clip.w.mul(0.01).add(0.02);
                            If(behind.greaterThan(bias).and(behind.lessThan(contactConfig.thickness)), () => {
                                // Things right against the surface shade it fully, those further along less, so the first met counts.
                                shadow.assign(travelled.div(contactConfig.reach).oneMinus().mul(1.8).clamp());
                                Break();
                            });
                        });
                        shadow.mulAssign(nearness.mul(turned).mul(lamp.w));
                    });
                });
            });
            const small = vec3(shadows[0], shadows[1], shadows[2]);
            // What is hidden from a lamp is hidden once, whichever way it was found.
            return vec4(hidden ? max(small, hidden) : small, distance);
        })();
    }

    /** Sizes the shadows' map for a view of `width` × `height` pixels: half as fine as the view. */
    setSize(width: number, height: number): void {
        this.target.setSize(Math.max(1, Math.round(width / 2)), Math.max(1, Math.round(height / 2)));
    }

    /**
     * Gives the shadows to the lamps that light the view most: the brightest for a point a little ahead of the
     * eye, wherever they rank among those round the player. They fade as they pass from lamp to lamp.
     * Returns whether any lamp has them.
     */
    private chooseLamps({ camera, seconds, ...casting }: ShadowFrame): boolean {
        camera.getWorldDirection(this.ahead).multiplyScalar(contactConfig.lookAhead).add(camera.position);
        const lightAhead = new Map(
            this.lights
                .filter(({ intensity }) => intensity > 0)
                .map((light) => [light, light.intensity / Math.max(1, light.position.distanceToSquared(this.ahead))]),
        );
        const slots = this.slots.update(lightAhead, seconds);
        const channels = valuesOf(this.shared.u_contactChannels);
        channels.fill(-1);
        const [first = -1, second = -1, third = -1] = slots.map((slot) => (slot ? this.lights.indexOf(slot.key) : -1));
        this.shared.u_contactOwners.value.set(first, second, third);
        vectorsOf(this.lamps).forEach((lamp, channel) => {
            const slot = slots[channel];
            if (slot) {
                const { x, y, z } = slot.key.position;
                lamp.set(x, y, z, slot.presence);
                channels[this.lights.indexOf(slot.key)] = channel;
            } else lamp.set(0, 0, 0, 0);
        });
        const held = slots.flatMap((slot) => (slot ? [slot.key] : []));
        this.lampShadows?.update({
            ...casting,
            seconds,
            lamps: new Map(held.map((lamp) => [lamp, lightAhead.get(lamp) ?? 0])),
            channelOf: (lamp) => slots.findIndex((slot) => slot?.key === lamp),
        });
        return slots.some((slot) => slot && slot.presence > 0);
    }

    /** Finds the shadows in the frame just drawn into `depth`, for the next frame's surfaces to read. */
    update(depth: Texture, frame: ShadowFrame): void {
        if (!this.visible) return;

        const { camera } = frame;
        // By daylight, or away from every lamp, there is nothing to find.
        if (!this.chooseLamps(frame)) {
            this.shared.u_contactStrength.value = 0;
            return;
        }
        this.depth.value = depth;
        this.projectionInverse.value.copy(camera.projectionMatrixInverse);
        this.cameraWorld.value.copy(camera.matrixWorld);
        this.near.value = camera.near;
        this.far.value = camera.far;
        this.shared.u_contactViewProjection.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        const previous = this.renderer.getRenderTarget();
        this.renderer.setRenderTarget(this.target);
        this.quad.render(this.renderer);
        this.renderer.setRenderTarget(previous);
        this.shared.u_contactStrength.value = contactConfig.strength;
    }

    dispose(): void {
        this.lampShadows?.dispose();
        this.target.dispose();
        this.material.dispose();
    }
}
