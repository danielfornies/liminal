import { type BufferGeometry, DoubleSide, Mesh, type Scene, Vector3 } from 'three';
import {
    cameraPosition,
    cos,
    exp2,
    Fn,
    float,
    fract,
    instanceIndex,
    length,
    normalize,
    positionLocal,
    positionWorld,
    sin,
    uniform,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { InstancedMesh, MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import { lampsInSea } from '../../materials/nodes/air';
import { seaWithoutEnd, underSeaOr } from '../../materials/nodes/sea';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { clamp, dampFactor, lerp } from '../../shared/math';
import type { Vec2 } from '../../types/geometry';
import { fishGeometry, leviathanGeometry, sharkGeometry } from './swimmers';

/**
 * What moves far off in the sea, as slow as a bad thought and never near: `sharks` alone, `banks` of small fish that
 * turn as one, and, off the lip of the abyss, something too large to be seen whole. All lengths in metres, all speeds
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
    },
    banks: {
        count: 2,
        fish: 260,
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
    leviathan: {
        length: 46,
        speed: 2.1,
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
 * A darkness in the water: what the water there would have looked like with nothing in it, less the light a thing
 * stands in the way of. From over the sea, a shadow in it.
 */
const shadeOf = (shared: SharedUniforms): Node<'vec4'> => {
    const ray = positionWorld.sub(cameraPosition).toVar();
    const distance = length(ray).toVar();
    const stopped = exp2(distance.div(-deepConfig.fades));
    const shade = underSeaOr(
        shared,
        () => seaWithoutEnd(shared, ray.div(distance), lampsInSea(shared)).mul(stopped.oneMinus()),
        () => shared.u_seaLight.mul(0.08),
    );
    return vec4(shade, 1);
};

/** A swimmer's material: its body swings from side to side, the more towards the tail, `beats` times a second. */
const swimmingMaterial = (
    shared: SharedUniforms,
    beats: number,
    swing: number,
    waves: number,
): MeshBasicNodeMaterial => {
    const material = new MeshBasicNodeMaterial({ name: 'swimmer', side: DoubleSide, fog: false });
    const phase = uniform(0).onObjectUpdate(({ object }) => Number(object?.userData.phase ?? 0));
    const along = positionLocal.z;
    const loose = float(0.5).sub(along).pow(2).mul(swing);
    const sway = sin(
        along
            .mul(waves)
            .add(shared.u_time.mul(beats * Math.PI * 2))
            .add(phase),
    ).mul(loose);
    material.positionNode = vec3(positionLocal.x.add(sway), positionLocal.y, along);
    material.outputNode = Fn(() => shadeOf(shared))();
    return material;
};

/**
 * A bank of fish about the middle of its mesh: each keeps a place of its own in a slowly turning cloud that stretches,
 * folds and closes again, all of them heading the way they turn.
 */
const bankMaterial = (shared: SharedUniforms): MeshBasicNodeMaterial => {
    const material = new MeshBasicNodeMaterial({ name: 'fish', side: DoubleSide, fog: false });
    const phase = uniform(0).onObjectUpdate(({ object }) => Number(object?.userData.phase ?? 0));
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
        const quiver = sin(shared.u_time.mul(9).add(own.mul(2.4)).add(positionLocal.z.mul(4))).mul(0.07);
        const size = c.mul(0.5).add(0.75).mul(deepConfig.banks.length);
        const local = positionLocal
            .add(vec3(quiver.mul(float(0.5).sub(positionLocal.z)), 0, 0))
            .mul(size)
            .toVar();
        return middle.add(
            vec3(
                local.z.mul(facing.x).add(local.x.mul(facing.y)),
                local.y,
                local.z.mul(facing.y).sub(local.x.mul(facing.x)),
            ),
        );
    })();
    material.outputNode = Fn(() => shadeOf(shared))();
    return material;
};

/** What passes off the lip now and then: where it is on its way by, or how long until it next comes. */
type Passing = { along: number; side: 1 | -1; past: number; down: number; middle: Vector3; across: Vec2; out: Vec2 };

/** Everything that swims far off about the player, drawn as shapes in the murk. */
export class DeepShapes {
    private readonly sharks: { cruiser: Cruiser; mesh: Mesh }[];
    private readonly banks: { cruiser: Cruiser; mesh: Mesh }[];
    private readonly leviathan: Mesh;
    private passing?: Passing;
    private waits = 14;
    /** The world height the great thing swims at. */
    private height = 0;
    /** Called as the great thing comes near, about when it can first be made out. */
    onPassing?: () => void;

    constructor(scene: Scene, shared: SharedUniforms, layer: number) {
        const { sharks, banks, leviathan } = deepConfig;
        const add = <T extends Mesh>(mesh: T, phase: number): T => {
            mesh.userData.phase = phase;
            mesh.frustumCulled = false;
            mesh.visible = false;
            mesh.layers.set(layer);
            scene.add(mesh);
            return mesh;
        };
        const shark = { geometry: sharkGeometry(), material: swimmingMaterial(shared, 0.42, 0.13, 7) };
        this.sharks = Array.from({ length: sharks.count }, (_, index) => {
            const mesh = add(new Mesh<BufferGeometry>(shark.geometry, shark.material), index * 2.1);
            mesh.scale.setScalar(lerp(sharks.length[0], sharks.length[1], index / (sharks.count - 1)));
            return { cruiser: new Cruiser(sharks), mesh };
        });
        const bank = { geometry: fishGeometry(), material: bankMaterial(shared) };
        this.banks = Array.from({ length: banks.count }, (_, index) => ({
            cruiser: new Cruiser(banks),
            mesh: add(new InstancedMesh(bank.geometry, bank.material, banks.fish), index * 40),
        }));
        this.leviathan = add(new Mesh(leviathanGeometry(), swimmingMaterial(shared, 0.09, 0.16, 6.5)), 0);
        this.leviathan.scale.setScalar(leviathan.length);
    }

    /** What to compile ahead of the first sea. */
    get meshes(): Mesh[] {
        return [this.sharks[0].mesh, this.banks[0].mesh];
    }

    hide(): void {
        for (const { mesh } of [...this.sharks, ...this.banks]) mesh.visible = false;
        this.leviathan.visible = false;
    }

    update(deltaSeconds: number, eye: Vector3, sea: number, below: SeaBelow): void {
        for (const { cruiser, mesh } of [...this.sharks, ...this.banks]) {
            cruiser.update(deltaSeconds, eye, sea, below);
            mesh.visible = cruiser.isAbroad;
            mesh.position.copy(cruiser.position);
        }
        for (const { cruiser, mesh } of this.sharks) mesh.rotation.set(0, cruiser.heading, -cruiser.lean, 'YXZ');
        this.pass(deltaSeconds, eye, sea, below);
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
