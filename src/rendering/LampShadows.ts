import {
    DepthTexture,
    DoubleSide,
    HalfFloatType,
    LinearFilter,
    type Mesh,
    type Object3D,
    RedFormat,
    RenderTarget,
    type Scene,
    Texture,
    Vector3,
    Vector4,
} from 'three';
import {
    cos,
    cross,
    cubeTexture,
    dot,
    Fn,
    float,
    If,
    interleavedGradientNoise,
    length,
    max,
    normalize,
    perspectiveDepthToViewZ,
    screenCoordinate,
    select,
    sin,
    texture,
    uniform,
    uniformArray,
    uv,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { CubeRenderTarget, MeshBasicNodeMaterial, type Node, QuadMesh, type WebGPURenderer } from 'three/webgpu';
import { type BuiltChunk, casterLayer, mirrorLayer, reflectiveLayer } from '../construction/buildChunk';
import { turnedDisc } from '../materials/nodes/turnedDisc';
import { vectorsOf } from '../materials/sharedUniforms';
import { type HeldSlot, HeldSlots } from '../shared/heldSlots';
import { CubeEye } from './CubeEye';
import { type Lamp, lampHandover } from './FixtureLights';
import { chunkBeyond } from './RoomCapture';
import { withoutSunShadows } from './sunShadows';

export const lampShadowConfig = {
    /** Texels along each side of each of the six views from a lamp. */
    texels: 512,
    /** How far from a lamp its shadows fall, in metres, and the share of that they fade out over at its end. */
    reach: 16,
    fades: 0.2,
    /** How wide the light in a lamp is, from its middle, in metres: what makes a shadow soft the further it falls. */
    bulb: 0.045,
    /** How far round from a point the lamp is looked towards for what stands between, as a tangent. */
    widest: 0.16,
    /** The least a shadow's edge is softened, as a tangent: about a texel and a half. */
    least: 0.006,
    /** How many looks find what stands between, and how many how much of the lamp it hides. */
    finds: 8,
    reads: 12,
    /** How far short of a surface something has to stop to shade it, in metres, and by how much more a metre of the way. */
    bias: { least: 0.03, perMeter: 0.006 },
    /** Views drawn a frame, of the six round each lamp, once the first lamps have theirs. */
    viewsPerFrame: 2,
    /** How often a view is drawn again at most while something in it is left out, its shader not ready yet. */
    mostTries: 240,
} as const;

/** The cube round one lamp: how far off the first thing each way stands. */
type LampMap = {
    target: CubeRenderTarget;
    /** Where the lamp was as its views were drawn, and how far they reach; `isWhole` once all six are of there. */
    at: Vector3;
    isWhole: boolean;
    /** The views still to draw, and how often one has been drawn with something left out since all of them last were due. */
    due: number[];
    tries: number;
    /** Where its shadows begin. */
    begins: number;
};

const allViews = [0, 1, 2, 3, 4, 5] as const;

/** A lamp nearer than this, in metres, to where it was when its views were drawn has not moved. */
const stillWithin = 0.02;

/** What the shadows of a frame are drawn from. */
export type LampShadowFrame = {
    scene: Scene;
    chunks: readonly BuiltChunk[];
    /** The lamps that may throw them, each with how much it lights what is ahead. */
    lamps: ReadonlyMap<Lamp, number>;
    /** The channel of the mask that holds a lamp's shadows. */
    channelOf: (lamp: Lamp) => number;
    /** Whether something that throws a shadow came, went or moved since the last frame. */
    haveCastersMoved: boolean;
    seconds: number;
};

/** What a pixel knows of itself: where it is, and which way it faces. */
type ShadedPoint = { position: Node<'vec3'>; normal: Node<'vec3'> };

/**
 * The soft shadows the strongest lamps near the player throw across a room, past chairs, beds and door frames. Each such lamp
 * has a cube of the distances to what stands round it, drawn from where it burns. A surface looks back at the lamp through a
 * disc as wide as the light in it, so a shadow is sharp at the foot of a chair and melts away across the floor.
 *
 * A cube is drawn two views a frame, and only for a new lamp or once something round it has moved. The shadows are found
 * with the small ones of `ContactShadows`, and handed on from lamp to lamp as those are.
 */
export class LampShadows {
    private readonly maps: LampMap[];
    private readonly slots: HeldSlots<Lamp>;
    private readonly eye: CubeEye;
    /** One view as it is drawn, as depths, before it goes into its face of the cube as distances. */
    private readonly view: RenderTarget;
    private readonly depth = texture(new Texture());
    private readonly lens = uniform(new Vector4());
    private readonly quad: QuadMesh;
    private readonly solid = new MeshBasicNodeMaterial({ side: DoubleSide, colorWrite: false });
    /** For each cube, the channel of the mask its shadows go to, or -1, and how far they have faded in. */
    private readonly given: { value: Vector4[]; node: ReturnType<typeof uniformArray<'vec4'>> };
    private hasBegun = false;

    /**
     * @param count How many lamps throw such shadows at once.
     * @param beginAt Where the shadows of a lamp begin (see `shadowsBegin`).
     */
    constructor(
        private readonly renderer: WebGPURenderer,
        count: number,
        private readonly beginAt: (lamp: Vector3) => number,
    ) {
        const { texels, reach } = lampShadowConfig;
        this.maps = Array.from({ length: count }, (): LampMap => {
            const target = new CubeRenderTarget(texels, {
                format: RedFormat,
                type: HalfFloatType,
                minFilter: LinearFilter,
                magFilter: LinearFilter,
                generateMipmaps: false,
                depthBuffer: false,
            });
            // Made a target before any shader reads it (see `RoomCapture`).
            for (const face of allViews) {
                renderer.setRenderTarget(target, face);
                renderer.clear();
            }
            return { target, at: new Vector3(), isWhole: false, due: [], tries: 0, begins: 0 };
        });
        renderer.setRenderTarget(null);
        this.slots = new HeldSlots(count, lampHandover);
        this.eye = new CubeEye(renderer, this.maps[0].target, [reflectiveLayer, mirrorLayer, casterLayer], 0.3, reach);
        this.view = new RenderTarget(texels, texels, { depthTexture: new DepthTexture(texels, texels) });
        if (this.view.depthTexture) this.depth.value = this.view.depthTexture;
        const material = new MeshBasicNodeMaterial({ depthTest: false, depthWrite: false });
        material.colorNode = this.distances();
        this.quad = new QuadMesh(material);
        const node = uniformArray<'vec4'>(
            this.maps.map(() => new Vector4(-1, 0, 0, 0)),
            'vec4',
        );
        this.given = { node, value: vectorsOf(node) };
    }

    /** The view just drawn as distances from the lamp, as shares of how far it sees. */
    private distances(): Node<'vec4'> {
        return Fn(() => {
            const depth = this.depth.sample(uv()).level(float(0)).r.toVar();
            const ahead = perspectiveDepthToViewZ(depth, this.lens.x, this.lens.y).negate();
            const aside = uv().mul(2).sub(1);
            const distance = ahead.mul(length(vec3(aside, 1))).div(lampShadowConfig.reach);
            return vec4(select(depth.lessThan(1), distance, float(2)), 0, 0, 1);
        })();
    }

    /** Hands the cubes to the strongest lamps and draws what is due of them. */
    update({ scene, chunks, lamps, channelOf, haveCastersMoved, seconds }: LampShadowFrame): void {
        const slots = this.slots.update(lamps, seconds);
        for (const [index, map] of this.maps.entries()) this.follow(map, slots[index], haveCastersMoved);
        this.drawDue(scene, chunks, slots);
        for (const [index, map] of this.maps.entries()) {
            const slot = slots[index];
            const isThrown = !!slot && map.isWhole;
            this.given.value[index].set(slot ? channelOf(slot.key) : -1, isThrown ? slot.presence : 0, 0, 0);
        }
        this.hasBegun ||= slots.some(Boolean);
    }

    /** Sets the views of a cube due again where its lamp is another or has moved, or something round it has. */
    private follow(map: LampMap, slot: HeldSlot<Lamp> | undefined, haveCastersMoved: boolean): void {
        if (!slot || slot.key.intensity <= 0) return;

        const { position } = slot.key;
        if (!map.isWhole && map.due.length > 0 && map.at.distanceTo(position) < stillWithin) return;

        if (!map.isWhole || map.at.distanceTo(position) >= stillWithin) {
            map.at.copy(position);
            map.isWhole = false;
            map.begins = this.beginAt(position);
            map.due = [...allViews];
            map.tries = 0;
        } else if (haveCastersMoved) {
            map.due = [...new Set([...map.due, ...allViews])];
            map.tries = 0;
        }
    }

    private drawDue(scene: Scene, chunks: readonly BuiltChunk[], slots: readonly (HeldSlot<Lamp> | undefined)[]): void {
        let left: number = this.hasBegun ? lampShadowConfig.viewsPerFrame : Number.POSITIVE_INFINITY;
        for (const [index, map] of this.maps.entries()) {
            if (!slots[index]) continue;

            for (const face of map.due.slice(0, left)) {
                map.due.shift();
                left--;
                const isComplete = this.drawView(scene, chunks, map, face);
                // What was left out is drawn once its shader is ready, or a room where nothing moves would never have its shadow.
                if (!isComplete && map.tries++ < lampShadowConfig.mostTries) map.due.push(face);
            }
            if (map.due.length === 0) map.isWhole = true;
        }
    }

    /** Draws one view from a lamp into its cube. Answers whether everything in it was drawn. */
    private drawView(scene: Scene, chunks: readonly BuiltChunk[], map: LampMap, face: number): boolean {
        const { renderer, eye } = this;
        const { reach } = lampShadowConfig;
        eye.standAt(map.at);
        eye.reach(map.begins, reach);
        this.lens.value.set(map.begins, reach, 0, 0);
        const hidden = chunks.filter((chunk) => chunk.group.visible && chunkBeyond(chunk, map.at, 1));
        for (const chunk of hidden) chunk.group.visible = false;
        const { overrideMaterial, background } = scene;
        const previous = renderer.getRenderTarget();
        const drawObject = renderer.getRenderObjectFunction();
        const { render } = renderer.info;
        let asked = 0;
        let drawn = 0;
        scene.overrideMaterial = this.solid;
        scene.background = null;
        renderer.setRenderObjectFunction((object: Object3D, ...rest) => {
            if (!throwsShadow(object)) return;

            asked++;
            renderer.renderObject(object, ...rest);
        });
        try {
            renderer.setRenderTarget(this.view);
            const before = render.drawCalls;
            withoutSunShadows(scene, () => renderer.render(scene, eye.view(face)));
            drawn = render.drawCalls - before;
        } finally {
            renderer.setRenderObjectFunction(drawObject);
            scene.overrideMaterial = overrideMaterial;
            scene.background = background;
            for (const chunk of hidden) chunk.group.visible = true;
        }
        renderer.setRenderTarget(map.target, face);
        this.quad.render(renderer);
        renderer.setRenderTarget(previous);
        return drawn >= asked;
    }

    /**
     * How much of each lamp is hidden from a point, one channel a lamp as in the mask. `lampAt` is where the lamp of a
     * channel burns.
     */
    hiddenFrom(point: ShadedPoint, lampAt: (channel: Node<'float'>) => Node<'vec3'>): Node<'vec3'> {
        return Fn(() => {
            const hidden = vec3(0).toVar();
            const angle = interleavedGradientNoise(screenCoordinate.xy)
                .mul(2 * Math.PI)
                .toVar();
            const turn = vec2(cos(angle), sin(angle)).toVar();
            for (const [index, { target }] of this.maps.entries()) {
                const given = this.given.node.element(index).toVar();
                If(given.y.greaterThan(0), () => {
                    const shade = hiddenBy(target.texture, point, lampAt(given.x), turn).mul(given.y).toVar();
                    const channel = given.x;
                    hidden.assign(
                        max(
                            hidden,
                            vec3(
                                select(channel.lessThan(0.5), shade, float(0)),
                                select(channel.greaterThan(0.5).and(channel.lessThan(1.5)), shade, float(0)),
                                select(channel.greaterThan(1.5), shade, float(0)),
                            ),
                        ),
                    );
                });
            }
            return hidden;
        })();
    }

    dispose(): void {
        for (const { target } of this.maps) target.dispose();
        this.view.dispose();
        this.solid.dispose();
    }
}

/** Whether something is solid all over and throws a shadow. What has holes cut in it is left to the sun. */
const throwsShadow = (object: Object3D): boolean => {
    if (!object.castShadow) return false;

    const { material } = object as Partial<Mesh>;
    return !!material && !Array.isArray(material) && material.alphaTest === 0;
};

/** How much of a lamp at `lamp` is hidden from `point` by what its cube of distances `map` holds, from 0 to 1. */
const hiddenBy = (
    map: CubeRenderTarget['texture'],
    { position, normal }: ShadedPoint,
    lamp: Node<'vec3'>,
    turn: Node<'vec2'>,
): Node<'float'> =>
    Fn(() => {
        const { reach, fades, bulb, widest, least, finds, reads, bias } = lampShadowConfig;
        const out = position.sub(lamp).toVar();
        const distance = length(out).toVar();
        const shade = float(0).toVar();
        // How far along each way from the lamp the surface itself lies, were it flat.
        const toPlane = dot(normal, out).toVar();
        If(distance.lessThan(reach).and(toPlane.lessThan(distance.mul(-0.03))), () => {
            const way = out.div(distance).toVar();
            const across = normalize(
                cross(way, select(way.y.abs().lessThan(0.9), vec3(0, 1, 0), vec3(1, 0, 0))),
            ).toVar();
            const up = cross(way, across).toVar();
            /** How far off the first thing stands along a way a little aside, and how far off the surface is there. */
            const look = (aside: Node<'vec2'>) => {
                const along = way.add(across.mul(aside.x)).add(up.mul(aside.y)).normalize().toVar();
                const surface = toPlane.div(dot(normal, along).min(-0.01)).toVar();
                const first = cubeTexture(map, along).level(float(0)).r.mul(reach);
                const isInFront = first.lessThan(surface.sub(surface.mul(bias.perMeter).add(bias.least)));
                return { first, isInFront };
            };
            const met = vec2(0).toVar();
            for (const aside of turnedDisc(turn.mul(widest), finds)) {
                const { first, isInFront } = look(aside);
                const stands = first.toVar();
                If(isInFront, () => {
                    met.addAssign(vec2(stands, 1));
                });
            }
            If(met.y.greaterThan(0), () => {
                const stands = met.x.div(met.y).toVar();
                // The further behind the thing the surface lies, the more of the lamp's width tells.
                const spread = distance.sub(stands).mul(bulb).div(stands.mul(distance)).clamp(least, widest);
                for (const aside of turnedDisc(turn.mul(spread).toVar(), reads))
                    shade.addAssign(select(look(aside).isInFront, float(1 / reads), float(0)));
                shade.mulAssign(
                    distance
                        .div(reach)
                        .sub(1 - fades)
                        .div(fades)
                        .clamp()
                        .oneMinus(),
                );
            });
        });
        return shade;
    })();
