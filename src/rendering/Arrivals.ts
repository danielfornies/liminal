import {
    clamp,
    Fn,
    float,
    If,
    int,
    ivec2,
    max,
    min,
    mix,
    reference,
    select,
    smoothstep,
    texture,
    textureLoad,
    textureSize,
    uniform,
    vec2,
    vec3,
    vec4,
    viewZToPerspectiveDepth,
} from 'three/tsl';
import {
    Matrix4,
    type Node,
    type PerspectiveCamera,
    type Texture,
    type TextureNode,
    Vector2,
    Vector3,
    WebGLCoordinateSystem,
    type WebGPURenderer,
} from 'three/webgpu';
import { nodeOf } from '../materials/nodes/nodeOf';
import { clamp as clampNumber } from '../shared/math';
import { viewDistanceOf } from './LensBlur';
import { type Aside, asideOf, type SmallPasses, type Texel } from './SmallPasses';

/** How what is built or taken down comes into the view. */
export const arrivalConfig = {
    /** How long the view as it was takes to give way to the view as it is, in seconds. */
    seconds: 1.5,
    /**
     * From how many metres off things come in slowly in full, and from what share of that they begin to. Nearer, hardly
     * anything is built in sight, so there the view stays as it is. Where something is all the same, as on a slow machine,
     * it reaches as near as that, though never nearer than `nearest`.
     */
    reach: { usual: 30, nearest: 2, begins: 0.6 },
    /** An eye that has moved further than this many metres since the last frame is somewhere else. */
    leap: 3,
    /** How far an eye has moved, in metres, or turned, in radians, once it counts as stirred. */
    stirs: { metres: 0.3, turn: 0.02 },
} as const;

/** Between how many metres from the eye something that changed `metres` off comes in slowly. */
const reachFor = (metres: number): Vector2 => {
    const { usual, nearest, begins } = arrivalConfig.reach;
    const full = clampNumber(metres, nearest, usual);
    return new Vector2(full * begins, full);
};

/** How far off the sky counts, in metres. */
const skyMetres = 10_000;

/** The corners of what lies round a point of the lens's picture, in texels of it. */
const besideTexel = [
    [-1.6, -1.6],
    [1.6, -1.6],
    [-1.6, 1.6],
    [1.6, 1.6],
] as const;

/** The texel and those round it that a texel of a view kept is made of, in texels. */
const roundTexel = [-1, 0, 1].flatMap((x) => [-1, 0, 1].map((y) => [x, y] as const));

/**
 * Lets rooms far off come in slowly. A room is built all at once, trees, lamps and all, some 45 m from the eye. The lens
 * already shows what is so far off in a small soft picture (see `LensBlur`), so the last such picture without the room is
 * kept, and what it differs in from the picture now is laid over the view and fades. Where nothing changed the two are one,
 * and the view stays as sharp as it was. No surface has to be see-through for it, and while nothing comes or goes it costs
 * next to nothing.
 */
export class Arrivals {
    /** How far the old view has given way, from 0 to 1. */
    private readonly passed = uniform(1);
    /** Between how many metres from the eye the old view begins to show, and shows in full. */
    private readonly reach = uniform(reachFor(arrivalConfig.reach.usual));
    /** From the depth of the view, from 0 to 1, to that of the space its corners are set in, which WebGL has from -1. */
    private readonly clipFromDepth = new Matrix4();
    /** From a point of the view now, as the screen has it, to where it lay in the view kept. */
    private readonly toKept = uniform(new Matrix4());
    /** From the world to the screen, in the frame last drawn and in the one kept. */
    private readonly lastView = new Matrix4();
    private readonly keptView = new Matrix4();
    private readonly lastEye = new Vector3(Number.POSITIVE_INFINITY);
    private readonly eye = new Vector3();
    /** How far the eye has stirred since the view was kept, from 0 to 1: moved, or turned its head. */
    private readonly stirred = uniform(0);
    private readonly keptEye = new Vector3();
    private readonly keptWay = new Vector3();
    private readonly way = new Vector3();
    /** What lies far off in the view kept, and in the view now while it is needed. The first is one of {@link keeps}. */
    private far?: { kept: TextureNode; now: TextureNode };
    /** Two views to keep by turns, since one kept while another still gives way is made of both. */
    private keeps: readonly Aside[] = [];
    private turn = 0;
    private changes = 0;
    private isWarm = false;

    constructor(
        private readonly renderer: WebGPURenderer,
        private readonly camera: PerspectiveCamera,
    ) {
        if (renderer.coordinateSystem === WebGLCoordinateSystem)
            this.clipFromDepth.makeScale(1, 1, 2).setPosition(0, 0, -1);
    }

    /**
     * Ends `passes` with the lens's picture, as `pictureAt` gives it, and what of it lies far off. The views kept are made of
     * that picture and of `depth`, both as the frame before left them.
     */
    ending(
        passes: SmallPasses,
        scale: number,
        depth: TextureNode,
        pictureAt: (texel: Texel) => Node<'vec4'>,
    ): TextureNode {
        const { renderer } = this;
        const picture = passes.add(scale, pictureAt);
        const keepAfter = (before: () => Aside): Aside =>
            asideOf(renderer, scale, (texel) => this.viewToKeep(picture.value, depth.value, before().texture, texel));
        const one: Aside = keepAfter(() => two);
        const two: Aside = keepAfter(() => one);
        this.keeps = [one, two];
        this.isWarm = false;
        // Read as a plain texture, since WebGL would draw the whole chain again for a second reader of the pass.
        const drawn = texture(picture.value);
        const now = passes.end(scale, (texel) =>
            Fn(() => {
                const far = vec4(0).toVar();
                If(this.passed.lessThan(1), () => {
                    far.assign(this.farOffIn((at) => drawn.sample(at).level(float(0)).rgb, depth, texel));
                });
                return far;
            })(),
        );
        this.far = { kept: texture(one.texture), now };
        return picture;
    }

    /**
     * Before a frame is drawn: keeps the last one should `changes`, which counts all that comes and goes at a stroke, have
     * moved on, and lets the one kept give way a little more. The `nearest` of what changed was so many metres off. Where what is
     * far off is itself on the move, all of it `isAtOnce`: kept, it would lie over itself as it was.
     */
    update(changes: number, nearest: number, deltaSeconds: number, isAtOnce: boolean): void {
        const { camera, passed, far } = this;
        this.warm();
        const step = deltaSeconds / arrivalConfig.seconds;
        camera.updateMatrixWorld();
        camera.getWorldPosition(this.eye);
        const isElsewhere = this.eye.distanceTo(this.lastEye) > arrivalConfig.leap;
        if (changes !== this.changes && !isElsewhere && !isAtOnce && far) {
            // Made while the uniforms still say how the last frame showed the one kept before.
            this.turn = 1 - this.turn;
            const next = this.keeps[this.turn];
            next.work();
            far.kept.value = next.texture;
            this.keptView.copy(this.lastView);
            this.keptEye.copy(this.lastEye);
            this.keptWay.copy(this.way);
            // One still coming in near by goes on doing so.
            const { usual } = arrivalConfig.reach;
            this.reach.value.copy(reachFor(Math.min(nearest, passed.value < 1 ? this.reach.value.y : usual)));
            // A step on already, or rooms that came frame after frame would hold the view still.
            passed.value = Math.min(1, step);
        } else passed.value = isElsewhere || isAtOnce ? 1 : Math.min(1, passed.value + step);
        camera.getWorldDirection(this.way);
        const { metres, turn } = arrivalConfig.stirs;
        this.stirred.value = Math.min(
            1,
            this.eye.distanceTo(this.keptEye) / metres + this.way.distanceTo(this.keptWay) / turn,
        );
        this.changes = changes;
        this.lastEye.copy(this.eye);
        this.lastView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        this.toKept.value.copy(this.lastView).invert().premultiply(this.keptView).multiply(this.clipFromDepth);
    }

    /** Works out both views to keep once, behind the title, or the first room to arrive would hold up the walk. */
    private warm(): void {
        if (this.isWarm) return;

        this.isWarm = true;
        for (const keep of this.keeps) keep.work();
    }

    /** How much something is far enough off to come in slowly, from 0 to 1, by one over the metres to it. */
    private farness(nearness: Node<'float'>): Node<'float'> {
        return smoothstep(this.reach.x, this.reach.y, float(1).div(nearness));
    }

    /**
     * Lays what is left of the view kept over `colours`, each a colour a point at `at` and `depth` has in the view now. Once
     * the eye has stirred, no edge falls on the texels as it did, so only a colour found nowhere beside the point is a change.
     */
    over(colours: readonly Node<'vec3'>[], depth: Node<'float'>, at: Node<'vec2'>): void {
        const { far } = this;
        if (!far) return;

        If(this.passed.lessThan(1), () => {
            const old = this.leftOf(far.kept, depth, at).toVar();
            const nowAt = (aside: Node<'vec2'>) => far.now.sample(at.add(aside)).level(float(0)).rgb.toVar();
            const now = nowAt(vec2(0));
            const [least, most] = [now.toVar(), now.toVar()];
            const texel = vec2(1).div(sizeOf(far.now));
            for (const corner of besideTexel) {
                const beside = nowAt(texel.mul(vec2(...corner)));
                least.assign(min(least, beside));
                most.assign(max(most, beside));
            }
            const alike = mix(now, clamp(old.rgb, least, most), this.stirred);
            const change = old.rgb.sub(alike).mul(old.a).toVar();
            // The change is soft and the view sharp, so beside an edge it would overshoot into a bright outline.
            for (const colour of colours) {
                const [darker, brighter] = [min(colour, old.rgb), max(colour, old.rgb)];
                colour.assign(clamp(colour.add(change), darker, brighter));
            }
        });
    }

    /**
     * What the view `kept` had where a point at `at` and `depth` is now, and in alpha how much is left of it. Something
     * nearer may have stood in the way there, which since then has moved aside as the eye went by. So it is looked for once
     * more, as far off as what the first look finds.
     */
    private leftOf(kept: TextureNode, depth: Node<'float'>, at: Node<'vec2'>): Node<'vec4'> {
        const placeOf = (own: Node<'float'>): Node<'vec3'> => {
            const point = this.toKept.mul(vec4(at.x.mul(2).sub(1), at.y.mul(-2).add(1), own, 1)).toVar();
            return vec3(point.xy.div(point.w).mul(vec2(0.5, -0.5)).add(0.5), point.w);
        };
        const first = placeOf(depth).toVar();
        // Between something near and the sky behind it there is nothing, so the distance is one texel's own.
        const size = sizeOf(kept).toVar();
        const found = textureLoad(kept, ivec2(clamp(first.xy, 0, 0.9999).mul(size))).a.toVar();
        const place = placeOf(depthAt(float(1).div(max(found, 1 / skyMetres)), this.camera)).toVar();
        const isIn = (each: Node<'vec3'>) =>
            each.xy.greaterThan(0).all().and(each.xy.lessThan(1).all()).and(each.z.greaterThan(0));
        const old = kept.sample(place.xy).level(float(0)).toVar();
        const left = this.passed
            .oneMinus()
            .mul(this.farness(nearnessAt(depth, this.camera)))
            .mul(this.farness(old.a))
            .mul(select(isIn(first).and(isIn(place)), float(1), float(0)));
        return vec4(old.rgb, left);
    }

    /** A texel of the last frame to keep: what lay far off in the `lens`'s picture, with what was left of the view `before`. */
    private viewToKeep(lens: Texture, depth: Texture, before: Texture, texel: Texel): Node<'vec4'> {
        const [picture, depths, old] = [texture(lens), texture(depth), texture(before)];
        return Fn(() => {
            const colourAt = (at: Node<'vec2'>, own: Node<'float'>) => {
                const colour = picture.sample(at).level(float(0)).rgb.toVar();
                If(this.passed.lessThan(1), () => {
                    const left = this.leftOf(old, own, at).toVar();
                    colour.assign(mix(colour, left.rgb, left.a));
                });
                return colour;
            };
            return this.farOffIn(colourAt, depths, texel);
        })();
    }

    /**
     * What lies far off in a texel of the lens's picture, and in alpha one over the metres to it, or 1 where nothing does. It
     * reaches a texel over whatever stands before it, whose edges are finer than a texel.
     */
    private farOffIn(
        colourAt: (at: Node<'vec2'>, own: Node<'float'>) => Node<'vec3'>,
        depth: TextureNode,
        { at, size }: Texel,
    ): Node<'vec4'> {
        const sum = vec4(0).toVar();
        const weights = float(0).toVar();
        for (const [x, y] of roundTexel) {
            const beside = at.add(vec2(x, y).div(size)).toVar();
            const own = depth.sample(beside).level(float(0)).r.toVar();
            const nearness = nearnessAt(own, this.camera).toVar();
            // The texel's own colour, where it is far off itself, and hardly any of those round it.
            const weight = this.farness(nearness)
                .mul(x || y ? 0.01 : 1)
                .toVar();
            sum.addAssign(vec4(colourAt(beside, own), nearness).mul(weight));
            weights.addAssign(weight);
        }
        return mix(vec4(sum.rgb, 1), sum.div(max(weights, 1e-4)), smoothstep(0, 0.01, weights));
    }
}

/** How many texels across and down `picture` is. */
const sizeOf = (picture: TextureNode): Node<'vec2'> => vec2(nodeOf<'uvec2'>(textureSize(picture, int(0)), 'the size'));

/** One over the metres to what a depth of the view at `depth` shows. */
const nearnessAt = (depth: Node<'float'>, camera: PerspectiveCamera): Node<'float'> =>
    select(depth.greaterThanEqual(1), float(1 / skyMetres), float(1).div(viewDistanceOf(depth, camera)));

/** The depth the view would hold for something `metres` off. */
const depthAt = (metres: Node<'float'>, camera: PerspectiveCamera): Node<'float'> =>
    nodeOf<'float'>(
        viewZToPerspectiveDepth(metres.negate(), reference('near', 'float', camera), reference('far', 'float', camera)),
        'the depth',
    );
