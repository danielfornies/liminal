import { BufferAttribute, BufferGeometry, type PerspectiveCamera, type Scene, Vector3 } from 'three';
import { abs, attribute, cos, Fn, float, instanceIndex, mix, positionWorld, sin, uniform, vec3, vec4 } from 'three/tsl';
import { InstancedMesh, MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import { applyAtmosphericFog, atmosphereLayer } from '../../materials/nodes/air';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { dampFactor } from '../../shared/math';

/** How the crows of the far north keep the player company. */
const flightConfig = {
    crows: 13,
    /** How far off the flock's middle settles, and how far the player may leave it behind before it moves on. */
    off: [16, 34],
    left: 58,
    /** Metres over the player's head that the lowest and the highest crow wheel at. */
    heights: [11, 21],
    /** Metres across each crow's circle, from the tightest to the widest. */
    radii: [4, 15],
    /** From how much falling snow on the crows are down in the trees, sitting it out. */
    grounded: 0.8,
    /** How quickly they come and go, a second. */
    gatherRate: 0.35,
} as const;

/** A crow gliding to +z with its wings spread, in ten triangles; `a_wing` is how far out along a wing a vertex is. */
const crowGeometry = (): BufferGeometry => {
    const wing = (side: number): number[][] => [
        [side * 0.04, 0, 0.11, 0],
        [side * 0.04, 0, -0.1, 0],
        [side * 0.27, 0, 0.13, 0.55],
        [side * 0.27, 0, -0.09, 0.55],
        [side * 0.5, 0, 0, 1],
    ];
    const body = [
        [0, 0.015, 0.25, 0],
        [-0.05, 0, 0.08, 0],
        [0.05, 0, 0.08, 0],
        [0, 0, -0.16, 0],
        [-0.075, 0, -0.31, 0],
        [0.075, 0, -0.31, 0],
    ];
    const vertices = [...wing(-1), ...wing(1), ...body];
    const wingFaces = [0, 1, 2, 1, 3, 2, 2, 3, 4];
    const faces = [...wingFaces, ...wingFaces.map((index) => index + 5), 10, 11, 12, 11, 13, 12, 13, 14, 15];
    const geometry = new BufferGeometry();
    geometry.setAttribute(
        'position',
        new BufferAttribute(new Float32Array(vertices.flatMap(([x, y, z]) => [x, y, z])), 3),
    );
    geometry.setAttribute('a_wing', new BufferAttribute(new Float32Array(vertices.map(([, , , along]) => along)), 1));
    geometry.setIndex(faces);
    return geometry;
};

/** A number of its own for each crow, from 0 to 1. */
const drawOf = (salt: number): Node<'float'> => float(instanceIndex).mul(0.61803).add(salt).fract();

/**
 * Crows wheeling over the snow, a way off and never overhead for long: black against the sky, each on a circle of its
 * own, beating their wings a few times and gliding. In a blizzard there are none.
 */
export class CrowFlight {
    private readonly mesh: InstancedMesh;
    private readonly center = uniform(new Vector3(0, -1000, 0));
    private readonly gathered = uniform(0);
    private placed = false;

    constructor(scene: Scene, shared: SharedUniforms, layer: number) {
        const material = new MeshBasicNodeMaterial({ fog: false, side: 2 });
        material.positionNode = this.flying(shared);
        material.colorNode = Fn(() => {
            const sky = atmosphereLayer(shared, positionWorld.xz, 0).rgb;
            return vec4(applyAtmosphericFog(shared, sky.mul(0.012), positionWorld), 1);
        })();
        this.mesh = new InstancedMesh(crowGeometry(), material, flightConfig.crows);
        this.mesh.name = 'crows';
        this.mesh.frustumCulled = false;
        this.mesh.layers.set(layer);
        this.mesh.visible = false;
        scene.add(this.mesh);
    }

    /** Keeps the flock near `camera` while snow lies there (`snowNear`) and not too much of it is `falling`. */
    update(deltaSeconds: number, camera: PerspectiveCamera, snowNear: number, falling: number): void {
        const { off, left, heights, grounded, gatherRate } = flightConfig;
        const flies = snowNear > 0.6 && falling < grounded;
        const { position } = camera;
        const center = this.center.value;
        const away = Math.hypot(center.x - position.x, center.z - position.z);
        const stays = flies && this.placed && away < left;
        this.gathered.value += ((stays ? 1 : 0) - this.gathered.value) * dampFactor(gatherRate, deltaSeconds);
        if (flies && !stays && this.gathered.value < 0.02) {
            const angle = Math.random() * Math.PI * 2;
            const reach = off[0] + Math.random() * (off[1] - off[0]);
            center.set(
                position.x + Math.cos(angle) * reach,
                position.y + heights[0],
                position.z + Math.sin(angle) * reach,
            );
            this.placed = true;
        }
        this.mesh.visible = this.gathered.value > 0.01;
    }

    /** Where a vertex of a crow is now: beating or gliding, banked into its circle, higher and gone as the flock leaves. */
    private flying(shared: SharedUniforms): Node<'vec3'> {
        const { radii, heights } = flightConfig;
        const { center, gathered } = this;
        return Fn(() => {
            const along = attribute<'float'>('a_wing', 'float');
            const crow = attribute<'vec3'>('position', 'vec3');
            const [one, two, three] = [drawOf(0.13).toVar(), drawOf(0.57).toVar(), drawOf(0.91).toVar()];
            const time = shared.u_time;
            const radius = mix(radii[0], radii[1], one)
                .mul(
                    sin(time.mul(0.05).add(two.mul(6)))
                        .mul(0.25)
                        .add(1),
                )
                .toVar();
            // As fast over the ground whatever its circle, a third of them the other way round.
            const way = two.sub(0.33).sign().toVar();
            const turn = time
                .mul(mix(3.6, 5, three))
                .div(radius)
                .add(three.mul(40))
                .mul(way)
                .toVar();
            const beating = sin(time.mul(0.45).add(two.mul(30))).smoothstep(-0.1, 0.4);
            const beat = sin(time.mul(mix(15, 19, one)).add(three.mul(20)));
            const lift = along.mul(along).mul(beat.mul(beating).mul(0.3).add(0.09)).toVar();
            const inward = abs(crow.x).mul(beat.mul(beating).mul(0.12).abs().negate().add(1));
            const flat = vec3(crow.x.sign().mul(inward), crow.y.add(lift), crow.z).toVar();
            const bank = way.mul(0.42).toVar();
            const banked = vec3(
                flat.x.mul(cos(bank)).sub(flat.y.mul(sin(bank))),
                flat.x.mul(sin(bank)).add(flat.y.mul(cos(bank))),
                flat.z,
            ).toVar();
            // Facing along the circle: its tangent is (−sin, cos) one way round and the reverse the other.
            const [ahead, aside] = [vec3(sin(turn).negate(), 0, cos(turn)).mul(way), vec3(cos(turn), 0, sin(turn))];
            const middle = vec3(
                cos(turn).mul(radius),
                three
                    .mul(heights[1] - heights[0])
                    .add(gathered.oneMinus().mul(14))
                    .add(sin(time.mul(0.3).add(one.mul(20)))),
                sin(turn).mul(radius),
            );
            const size = gathered.smoothstep(0, 0.4).mul(1.15);
            return center.add(middle).add(
                aside
                    .mul(banked.x.mul(way))
                    .add(vec3(0, 1, 0).mul(banked.y))
                    .add(ahead.mul(banked.z))
                    .mul(size),
            );
        })();
    }
}
