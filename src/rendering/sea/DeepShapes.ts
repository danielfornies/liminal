import { type BufferGeometry, Mesh, type Scene, Sphere, Vector3, Vector4 } from 'three';
import {
    attribute,
    cameraPosition,
    clamp as clampNode,
    cos,
    dot,
    exp,
    exp2,
    Fn,
    float,
    fract,
    instanceIndex,
    length,
    max,
    min,
    mix,
    modelWorldMatrix,
    normalGeometry,
    normalize,
    positionGeometry,
    positionLocal,
    positionWorld,
    pow,
    sin,
    smoothstep,
    uniform,
    varying,
    varyingProperty,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { InstancedMesh, MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import { lampsInSea } from '../../materials/nodes/air';
import { seaWithoutEnd, shafts, underSeaOr } from '../../materials/nodes/sea';
import { spaceNoise } from '../../materials/nodes/spaceNoise';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { clamp, dampFactor, lerp } from '../../shared/math';
import type { Vec2 } from '../../types/geometry';
import { fishGeometry, leviathanGeometry, sharkGeometry } from './swimmers';
import { humpbackGeometry, spermWhaleGeometry } from './whales';

/**
 * What moves far off in the sea, as slow as a bad thought and never near: `sharks` alone, `banks` of small fish that
 * turn as one, one of the `whales` once in a while, and, off the lip of the abyss, something too large to be seen whole. All lengths in metres, all speeds
 * in metres a second.
 *
 * - `near` and `far` bound how close one comes and how far it strays before it is let go and another drifts in.
 * - It `stays` so many seconds before it makes off, and the water is left empty while the next `waits`.
 * - `depth` is the least water one swims in, and `swims` how far down in it, as shares of the depth there.
 */
export const deepConfig = {
    sharks: {
        count: 2,
        length: [3.6, 6.5],
        speed: 0.85,
        near: 19,
        far: 52,
        depth: 7.5,
        swims: [0.35, 0.75],
        stays: [25, 60],
        waits: [20, 80],
        turns: 0.22,
        gait: { beats: 0.42, swings: 0.13, waves: 7, paddles: 0.05 },
        /** How far it curves into its turns. */
        bends: 0.35,
    },
    banks: {
        count: 2,
        fish: 260,
        /** How far from its middle any of them strays. */
        spread: 9,
        length: 0.26,
        speed: 0.55,
        near: 17,
        far: 44,
        depth: 3.5,
        swims: [0.3, 0.8],
        stays: [40, 100],
        waits: [4, 40],
        turns: 0.3,
    },
    whales: {
        speed: 1.25,
        near: 18,
        far: 58,
        depth: 13,
        swims: [0.35, 0.6],
        stays: [70, 130],
        waits: [90, 280],
        turns: 0.11,
        bends: 0.3,
        kinds: {
            humpback: { length: 14, gait: { beats: 0.13, swings: 0.07, waves: 4, paddles: 0.3 } },
            sperm: { length: 17, gait: { beats: 0.11, swings: 0.07, waves: 4, paddles: 0.12 } },
        },
    },
    leviathan: {
        length: 46,
        speed: 2.1,
        gait: { beats: 0.09, swings: 0.16, waves: 6.5, paddles: 0.24 },
        /** How far out from the waterline the player must stand for it to come, and how far past them it goes by. */
        from: 66,
        past: [30, 42],
        /** How far either side it comes out of the dark, and goes back into it. */
        span: 78,
        /** How far over the bed it keeps its middle. */
        clears: 8,
        /** Seconds between one passing and the next. */
        waits: [35, 110],
    },
    /** How far off half of a thing's darkness is lost in the water between. */
    fades: 14,
} as const;

/** What the sea tells whoever swims in it of a point; undefined off the chart. */
export type SeaBelow = (point: Vec2) => { depth: number; out: number; outward: Vec2 } | undefined;

type Cruising = {
    near: number;
    far: number;
    depth: number;
    speed: number;
    turns: number;
    swims: readonly [number, number];
    stays: readonly [number, number];
    waits: readonly [number, number];
};

const between = ([from, to]: readonly [number, number]) => lerp(from, to, Math.random());

/** The shorter way round from one heading to another, in radians. */
const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/**
 * One thing cruising about the player at the edge of sight. It wanders, sheers off from whoever comes near and from
 * shallow water, and once it has strayed out of sight comes back in from somewhere else.
 */
class Cruiser {
    readonly position = new Vector3();
    heading = Math.random() * Math.PI * 2;
    /** How hard it is turning, for it to lean into. */
    lean = 0;
    isAbroad = false;
    private wander = Math.random() * 100;
    private readonly level = Math.random();
    private rate = 0;
    /** Seconds left before it makes off, or, gone, before another comes. */
    private left = 0;

    constructor(private readonly ways: Cruising) {
        this.left = Math.random() * ways.waits[1];
    }

    update(deltaSeconds: number, eye: Vector3, sea: number, below: SeaBelow): void {
        const { near, far, depth, speed, turns, swims } = this.ways;
        const away = Math.hypot(this.position.x - eye.x, this.position.z - eye.z);
        this.left -= deltaSeconds;
        if (!this.isAbroad) {
            if (this.left <= 0) this.comeFrom(eye, sea, below);
            return;
        }
        if (away > far) {
            this.isAbroad = false;
            this.left = between(this.ways.waits);
            return;
        }
        this.wander += deltaSeconds * 0.13;
        let wanted = this.heading + Math.sin(this.wander) * 0.7 + Math.sin(this.wander * 2.7) * 0.4;
        const ahead: Vec2 = [
            this.position.x + Math.sin(this.heading) * 9,
            this.position.z + Math.cos(this.heading) * 9,
        ];
        const there = below(ahead);
        const outward = Math.atan2(eye.x - this.position.x, eye.z - this.position.z) + Math.PI;
        if (away < near + 6 || this.left <= 0) wanted = outward;
        else if (away > far * 0.72) wanted = outward + Math.PI + Math.sign(Math.sin(this.wander)) * 0.9;
        if (there && there.depth < depth + 1.5) wanted = Math.atan2(there.outward[0], there.outward[1]);
        const turn = clamp(turnTo(this.heading, wanted), -1, 1) * turns * (away < near ? 2.2 : 1);
        this.rate += (turn - this.rate) * dampFactor(0.8, deltaSeconds);
        this.heading += this.rate * deltaSeconds;
        this.lean = this.rate * 1.2;
        this.position.x += Math.sin(this.heading) * speed * deltaSeconds;
        this.position.z += Math.cos(this.heading) * speed * deltaSeconds;
        const here = below([this.position.x, this.position.z]);
        if (here) this.sink(deltaSeconds, sea, here.depth, swims);
    }

    /** Makes off now, or, gone already, keeps away a while yet. */
    flee(): void {
        this.left = this.isAbroad ? 0 : Math.max(this.left, 20);
    }

    private sink(deltaSeconds: number, sea: number, depth: number, swims: readonly [number, number]): void {
        // Over the abyss they keep to where the eye can still make them out.
        const wanted = sea - Math.min(depth, 24) * lerp(...swims, this.level);
        this.position.y += (wanted - this.position.y) * dampFactor(0.25, deltaSeconds);
    }

    /** Drifts in out of the dark somewhere it cannot yet be seen, if any water there will have it. */
    private comeFrom(eye: Vector3, sea: number, below: SeaBelow): void {
        const { far, depth, swims } = this.ways;
        const [angle, reach] = [Math.random() * Math.PI * 2, far * (0.7 + Math.random() * 0.22)];
        const at: Vec2 = [eye.x + Math.sin(angle) * reach, eye.z + Math.cos(angle) * reach];
        const there = below(at);
        this.isAbroad = there !== undefined && there.depth > depth + 1;
        if (!this.isAbroad || !there) return;

        this.position.set(at[0], sea - Math.min(there.depth, 24) * lerp(...swims, this.level), at[1]);
        this.heading = angle + Math.PI + (Math.random() - 0.5) * 2;
        this.rate = 0;
        this.left = between(this.ways.stays);
    }
}

/**
 * How a swimmer's skin takes the light: from under it, from above and round its edge, and at most, as shares of the
 * water's own. The first of `shows` is how near it shows whole, and the second how far off it is all darkness.
 */
const skinConfig = { under: 0.1, above: 0.62, most: 0.8, rim: 0.14, blotches: 0.7, shows: [8, 34] } as const;

/** What a swimmer's skin is at a point: which way it faces, how pale it is, and where on its body it lies, in metres. */
type Skin = { normal: Node<'vec3'>; pale: Node<'float'>; place: Node<'vec3'> };

/** How a point of a swimmer lies: how pale it is there, and how far out along a paddle. */
const skinAttribute = attribute<'vec2'>('skin', 'vec2');

/**
 * A shape in the water: what the water there would have looked like with nothing in it, less the light the thing stands
 * in the way of. Far off that is all of it; from near, its back takes the day from above, in the shafts the swell
 * gathers, and gives a share of it back. As a share of the water's own light it is never paler than the water behind it.
 * From over the sea, a shadow in it.
 */
const shapeIn = (shared: SharedUniforms, { normal, pale, place }: Skin): Node<'vec4'> => {
    const ray = positionWorld.sub(cameraPosition).toVar();
    const distance = length(ray).toVar();
    const look = ray.div(distance).toVar();
    const stopped = exp2(distance.div(-deepConfig.fades));
    const shade = underSeaOr(
        shared,
        () => {
            const facing = normalize(normal).toVar();
            // Broad blotches, and scars and folds that run along it.
            const blotch = smoothstep(0.3, 0.7, spaceNoise(place.mul(0.9)))
                .mul(0.55)
                .add(spaceNoise(place.mul(vec3(6, 6, 1.7))).mul(0.45))
                .toVar();
            const up = clampNode(facing.y.mul(0.5).add(0.5).add(blotch.sub(0.5).mul(0.4)), 0, 1);
            const deep = max(shared.u_sea.x.sub(positionWorld.y), 0);
            const gathered = mix(1, shafts(shared, positionWorld), exp(deep.mul(-0.12)));
            const { under, above, most, rim, blotches, shows } = skinConfig;
            const edge = pow(max(dot(facing, look).add(1), 0), 3)
                .mul(rim)
                .mul(up);
            const lit = pow(up, 1.7)
                .mul(gathered)
                .mul(above)
                .add(under)
                .mul(pale)
                .mul(mix(1 - blotches, 1 + blotches, blotch))
                .add(edge);
            const water = seaWithoutEnd(shared, look, lampsInSea(shared));
            return water.mul(
                stopped
                    .mul(
                        min(lit, most)
                            .mul(smoothstep(...shows, distance).oneMinus())
                            .oneMinus(),
                    )
                    .oneMinus(),
            );
        },
        () => shared.u_seaLight.mul(0.08),
    );
    return vec4(shade, 1);
};

/** How a swimmer moves: `beats` a second, how far it `swings` its tail, in `waves` down its body, and beats its `paddles`. */
type Gait = { beats: number; swings: number; waves: number; paddles: number };

/**
 * The material of all that swims alone, by the {@link Gait} its mesh carries: its body swings from side to side, or
 * up and down as a whale's does, the more towards the tail, and bends into its turns, and its paddles beat.
 */
const swimmingMaterial = (shared: SharedUniforms): MeshBasicNodeMaterial => {
    const material = new MeshBasicNodeMaterial({ name: 'swimmer', fog: false });
    const gait = uniform(new Vector4()).onObjectUpdate(({ object }) => object?.userData.gait);
    const own = uniform(new Vector4()).onObjectUpdate(({ object }) => object?.userData.own);
    const [turning, waves, swings, paddles] = [gait.x, gait.y, gait.z, gait.w];
    const [phase, bend, long, upright] = [own.x, own.y, own.z, own.w];
    const { x, y, z: along } = positionGeometry;
    const rear = float(0.5).sub(along);
    const beat = along.mul(waves).add(shared.u_time.mul(turning)).add(phase);
    const swung = sin(beat).mul(swings);
    const stroke = sin(beat.sub(along.mul(4))).mul(paddles);
    const across = swung.mul(upright.oneMinus()).add(bend).mul(rear.pow(2));
    const over = swung.mul(upright).mul(rear.pow(2)).add(stroke.mul(skinAttribute.y));
    material.positionNode = vec3(x.add(across), y.add(over), along);
    // Leaning with the body where it swings.
    const slope = cos(beat).mul(waves).mul(swings).mul(rear.pow(2)).sub(swung.mul(rear).mul(2)).toVar();
    const slopeAcross = slope.mul(upright.oneMinus()).sub(bend.mul(rear).mul(2));
    const { x: right, y: up, z: ahead } = normalGeometry;
    const normal = vec3(right, up, ahead.sub(slopeAcross.mul(right)).sub(slope.mul(upright).mul(up)));
    const skin = {
        normal: varying(modelWorldMatrix.mul(vec4(normal, 0)).xyz),
        pale: varying(skinAttribute.x),
        place: varying(positionGeometry.mul(long)),
    };
    material.outputNode = Fn(() => shapeIn(shared, skin))();
    return material;
};

/** A point of something nose to +z, turned about the vertical to face along the floor plane. */
const turnedTo = ({ x, y, z }: Node<'vec3'>, facing: Node<'vec2'>): Node<'vec3'> =>
    vec3(z.mul(facing.x).add(x.mul(facing.y)), y, z.mul(facing.y).sub(x.mul(facing.x)));

/**
 * A bank of fish about the middle of its mesh: each keeps a place of its own in a slowly turning cloud that stretches,
 * folds and closes again, all of them heading the way they turn.
 */
const bankMaterial = (shared: SharedUniforms): MeshBasicNodeMaterial => {
    const material = new MeshBasicNodeMaterial({ name: 'fish', fog: false });
    const phase = uniform(0).onObjectUpdate(({ object }) => Number(object?.userData.phase ?? 0));
    // Set where the place of each fish is worked out, and read again for how it is lit.
    const heading = varyingProperty('vec2', 'v_fishHeading');
    material.positionNode = Fn(() => {
        const own = float(instanceIndex).add(1).toVar();
        const [a, b, c] = [0.61803, 0.75488, 0.56984].map((step) => fract(own.mul(step)).toVar());
        const time = shared.u_time.mul(0.16).add(phase).toVar();
        const round = a
            .mul(Math.PI * 2)
            .add(time.mul(b.mul(0.5).add(0.8)))
            .toVar();
        const reach = b
            .sqrt()
            .mul(3.4)
            .add(0.6)
            .mul(
                sin(time.mul(0.7).add(round.mul(2)))
                    .mul(0.22)
                    .add(1),
            )
            .toVar();
        const stretch = sin(time.mul(0.43)).mul(0.35).add(1.25).toVar();
        const middle = vec3(
            cos(round).mul(reach).mul(stretch),
            c
                .sub(0.5)
                .mul(2.6)
                .add(sin(round.mul(2).add(time)).mul(0.5)),
            sin(round).mul(reach).div(stretch),
        ).toVar();
        const facing = normalize(vec2(sin(round).negate().mul(stretch), cos(round).div(stretch))).toVar();
        heading.assign(facing);
        const quiver = sin(shared.u_time.mul(9).add(own.mul(2.4)).add(positionLocal.z.mul(4))).mul(0.07);
        const size = c.mul(0.5).add(0.75).mul(deepConfig.banks.length);
        const local = positionLocal
            .add(vec3(quiver.mul(float(0.5).sub(positionLocal.z)), 0, 0))
            .mul(size)
            .toVar();
        return middle.add(turnedTo(local, facing));
    })();
    const skin = {
        normal: turnedTo(varying(normalGeometry), heading),
        pale: varying(skinAttribute.x),
        place: varying(positionGeometry.mul(deepConfig.banks.length)),
    };
    material.outputNode = Fn(() => shapeIn(shared, skin))();
    return material;
};

/** Turns a swimmer the way it goes, leaning and curving into its turns. */
const steer = (mesh: Mesh, { heading, lean }: Cruiser, bends: number): void => {
    mesh.rotation.set(0, heading, -lean, 'YXZ');
    mesh.userData.own.y = lean * bends;
};

/** What passes off the lip now and then: where it is on its way by, or how long until it next comes. */
type Passing = { along: number; side: 1 | -1; past: number; down: number; middle: Vector3; across: Vec2; out: Vec2 };

/** Everything that swims far off about the player, drawn as shapes in the murk. */
export class DeepShapes {
    private readonly sharks: { cruiser: Cruiser; mesh: Mesh }[];
    private readonly banks: { cruiser: Cruiser; mesh: Mesh }[];
    /** One whale at a time, of whichever kind it came as. */
    private readonly whale: { cruiser: Cruiser; kinds: Mesh[]; mesh: Mesh };
    private readonly leviathan: Mesh;
    private passing?: Passing;
    private waits = 14;
    /** The world height the great thing swims at. */
    private height = 0;
    /** Called as the great thing comes near, about when it can first be made out. */
    onPassing?: () => void;

    constructor(scene: Scene, shared: SharedUniforms, layer: number) {
        const { sharks, banks, whales, leviathan } = deepConfig;
        const add = <T extends Mesh>(mesh: T): T => {
            mesh.visible = false;
            mesh.layers.set(layer);
            scene.add(mesh);
            return mesh;
        };
        const material = swimmingMaterial(shared);
        const swimmer = (geometry: BufferGeometry, long: number, phase: number, gait: Gait, upright = 0): Mesh => {
            const mesh = add(new Mesh(geometry, material));
            mesh.scale.setScalar(long);
            mesh.userData.gait = new Vector4(gait.beats * Math.PI * 2, gait.waves, gait.swings, gait.paddles);
            mesh.userData.own = new Vector4(phase, 0, long, upright);
            return mesh;
        };
        const shark = sharkGeometry();
        this.sharks = Array.from({ length: sharks.count }, (_, index) => {
            const long = lerp(sharks.length[0], sharks.length[1], index / (sharks.count - 1));
            return { cruiser: new Cruiser(sharks), mesh: swimmer(shark, long, index * 2.1, sharks.gait) };
        });
        const bank = { geometry: fishGeometry(), material: bankMaterial(shared) };
        this.banks = Array.from({ length: banks.count }, (_, index) => {
            const mesh = add(new InstancedMesh(bank.geometry, bank.material, banks.fish));
            mesh.userData.phase = index * 40;
            mesh.boundingSphere = new Sphere(new Vector3(), banks.spread);
            return { cruiser: new Cruiser(banks), mesh };
        });
        const { humpback, sperm } = whales.kinds;
        const kinds = [
            swimmer(humpbackGeometry(), humpback.length, 0, humpback.gait, 1),
            swimmer(spermWhaleGeometry(), sperm.length, 0, sperm.gait, 1),
        ];
        this.whale = { cruiser: new Cruiser(whales), kinds, mesh: kinds[0] };
        this.leviathan = swimmer(leviathanGeometry(), leviathan.length, 0, leviathan.gait);
    }

    /** What to compile ahead of the first sea. */
    get meshes(): Mesh[] {
        return [this.sharks[0].mesh, this.banks[0].mesh];
    }

    hide(): void {
        for (const { mesh } of [...this.sharks, ...this.banks]) mesh.visible = false;
        for (const mesh of this.whale.kinds) mesh.visible = false;
        this.leviathan.visible = false;
    }

    update(deltaSeconds: number, eye: Vector3, sea: number, below: SeaBelow): void {
        for (const { cruiser, mesh } of [...this.sharks, ...this.banks]) {
            cruiser.update(deltaSeconds, eye, sea, below);
            mesh.visible = cruiser.isAbroad;
            mesh.position.copy(cruiser.position);
        }
        for (const { cruiser, mesh } of this.sharks) steer(mesh, cruiser, deepConfig.sharks.bends);
        this.roam(deltaSeconds, eye, sea, below);
        this.pass(deltaSeconds, eye, sea, below);
    }

    /** Has a whale come by, of either kind. It makes off as the great thing comes, and none comes while that passes. */
    private roam(deltaSeconds: number, eye: Vector3, sea: number, below: SeaBelow): void {
        const { whale } = this;
        const { cruiser, kinds } = whale;
        if (this.passing) cruiser.flee();
        const wasAbroad = cruiser.isAbroad;
        cruiser.update(deltaSeconds, eye, sea, below);
        if (cruiser.isAbroad && !wasAbroad) whale.mesh = kinds[Math.floor(Math.random() * kinds.length)];
        for (const mesh of kinds) mesh.visible = cruiser.isAbroad && mesh === whale.mesh;
        whale.mesh.position.copy(cruiser.position);
        steer(whale.mesh, cruiser, deepConfig.whales.bends);
    }

    /** Lets the great thing go by, out past the lip, for whoever stands far enough down to see it. */
    private pass(deltaSeconds: number, eye: Vector3, sea: number, below: SeaBelow): void {
        const { from, past, span, speed, waits, clears } = deepConfig.leviathan;
        const here = below([eye.x, eye.z]);
        this.leviathan.visible = this.passing !== undefined;
        if (!this.passing) {
            if (!here || here.out < from || eye.y > sea) return;

            this.waits -= deltaSeconds;
            if (this.waits > 0) return;

            const [x, z] = here.outward;
            this.passing = {
                along: -span,
                side: Math.random() < 0.5 ? 1 : -1,
                past: between(past),
                down: between([-9, 5]),
                middle: eye.clone(),
                across: [-z, x],
                out: [x, z],
            };
            return;
        }
        const { side, middle, across, out, down } = this.passing;
        const before = this.passing.along;
        this.passing.along += speed * deltaSeconds;
        const { along } = this.passing;
        if (before < -span / 2 && along >= -span / 2) this.onPassing?.();
        if (along > span) {
            this.passing = undefined;
            this.waits = between(waits);
            return;
        }
        // It comes in out of the dark, bends a little nearer, and goes back into it.
        const reach = this.passing.past + (along / span) ** 2 * 16;
        const [x, z] = [
            middle.x + across[0] * along * side + out[0] * reach,
            middle.z + across[1] * along * side + out[1] * reach,
        ];
        // It clears the bed, however near that comes to the surface of the sea.
        const bed = sea - (below([x, z])?.depth ?? Number.POSITIVE_INFINITY);
        const wanted = Math.max(bed + clears, middle.y + down + Math.sin(along * 0.03) * 2.5);
        this.height = before === -span ? wanted : lerp(this.height, wanted, dampFactor(0.4, deltaSeconds));
        this.leviathan.position.set(x, Math.min(sea - 7, this.height), z);
        const bend = ((2 * along) / span ** 2) * 16;
        this.leviathan.rotation.set(
            0,
            Math.atan2(across[0] * side + out[0] * bend, across[1] * side + out[1] * bend),
            0,
        );
    }
}
