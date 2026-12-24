import { BufferAttribute, BufferGeometry, type PerspectiveCamera, type Scene, Vector3 } from 'three';
import { attribute, cos, Fn, float, floor, instanceIndex, mix, positionWorld, sin, uniform, vec3 } from 'three/tsl';
import { InstancedMesh, MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import { applyAtmosphericFog, atmosphereLayer } from '../../materials/nodes/air';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { dampFactor, smoothstep } from '../../shared/math';
import type { Vec3 } from '../../types/geometry';

/** How crows wheel over what lies dead, a long way off. */
export const flightConfig = {
    crows: 15,
    /** After-images each crow trails, itself among them, and how many seconds of its flight lie between two. */
    echoes: 4,
    echoSeconds: 0.13,
    /** How far off what they wheel over may be, and how much further before they are let go. */
    sees: 100,
    keeps: 12,
    /** Metres over it that the lowest and the highest crow wheel at, and across each circle. */
    heights: [15, 40],
    radii: [5, 21],
    /**
     * How fast time runs for them: never quite as fast as for the player, and slower the nearer the player comes,
     * until inside `still` metres they hang in the air as if they had been set there.
     */
    pace: 0.62,
    still: 13,
    stirs: 48,
    /** How quickly their time follows, a second. */
    slowing: 0.9,
    /** From how much falling snow on they are down in the trees, sitting it out. */
    grounded: 0.8,
    /** How quickly they come and go, a second. */
    gatherRate: 0.3,
    size: 1.35,
} as const;

/** How fast time runs for the crows with the player `away` metres from the ground under them: 0 when they hang still. */
export const crowPace = (away: number): number =>
    flightConfig.pace * smoothstep(flightConfig.still, flightConfig.stirs, away);

/** What the crows wheel over next: the nearest of `signs` in reach, or the one they are at while it still is. */
export const crowsOver = (
    signs: Iterable<Vec3>,
    [x, z]: readonly [number, number],
    current: Vec3 | undefined,
): Vec3 | undefined => {
    let nearest: { sign: Vec3; away: number } | undefined;
    for (const sign of signs) {
        const isCurrent = current !== undefined && sign.every((value, axis) => value === current[axis]);
        const away = Math.hypot(sign[0] - x, sign[2] - z) - (isCurrent ? flightConfig.keeps : 0);
        if (away < flightConfig.sees && (!nearest || away < nearest.away)) nearest = { sign, away };
    }
    return nearest?.sign;
};

/**
 * A crow gliding to +z, cut in flat planes: a keeled body, a fan of a tail and wings that end in fingers. `a_wing` is
 * how far out along a wing a corner is, and `a_tone` how much of the sky its plane catches.
 */
const crowGeometry = (): BufferGeometry => {
    const positions: number[] = [];
    const wing: number[] = [];
    const tone: number[] = [];
    const face = (light: number, ...corners: readonly [number, number, number, number?][]) => {
        for (let index = 1; index + 1 < corners.length; index++)
            for (const [x, y, z, along = 0] of [corners[0], corners[index], corners[index + 1]]) {
                positions.push(x, y, z);
                wing.push(along);
                tone.push(light);
            }
    };
    for (const side of [-1, 1]) {
        const at = (x: number, y: number, z: number, along = 0): [number, number, number, number] => [
            side * x,
            y,
            z,
            along,
        ];
        face(0.9, at(0, 0.05, 0.1), at(0.05, 0.01, 0.12), at(0.055, 0.01, -0.12), at(0, 0.045, -0.16));
        face(0.2, at(0, -0.055, 0.08), at(0.05, 0.01, 0.12), at(0.055, 0.01, -0.12), at(0, -0.03, -0.16));
        face(1, at(0, 0.05, 0.1), at(0.05, 0.01, 0.12), at(0.026, 0.02, 0.215), at(0, 0.045, 0.2));
        face(0.3, at(0, -0.055, 0.08), at(0.05, 0.01, 0.12), at(0.026, 0.02, 0.215), at(0, -0.01, 0.2));
        face(0.7, at(0, 0.045, 0.2), at(0.026, 0.02, 0.215), at(0, 0.006, 0.305));
        face(0.6, at(0, 0.02, -0.14), at(0.04, 0.01, -0.12), at(0.105, 0, -0.33), at(0.05, 0, -0.37), at(0, 0, -0.38));
        // The arm of the wing, the hand, and four fingers off the end of it.
        face(1, at(0.04, 0.02, 0.1), at(0.25, 0.02, 0.15, 0.5), at(0.24, 0.015, 0.03, 0.48), at(0.05, 0.02, 0));
        face(0.55, at(0.05, 0.02, 0), at(0.24, 0.015, 0.03, 0.48), at(0.23, 0, -0.13, 0.46), at(0.055, 0.005, -0.13));
        face(
            0.8,
            at(0.25, 0.02, 0.15, 0.5),
            at(0.39, 0.01, 0.09, 0.78),
            at(0.35, 0, -0.07, 0.7),
            at(0.23, 0, -0.13, 0.46),
        );
        for (const [finger, [x, z]] of (
            [
                [0.545, 0.0],
                [0.55, -0.065],
                [0.51, -0.125],
                [0.44, -0.165],
            ] as const
        ).entries()) {
            const [from, to] = [finger / 4, (finger + 1) / 4].map((t) => [0.39 - 0.04 * t, 0.09 - 0.16 * t]);
            face(
                0.4 + (finger % 2) * 0.4,
                at(from[0], 0.008, from[1], 0.78),
                at(x, 0, z, 1),
                at(to[0], 0.004, to[1], 0.74),
            );
        }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    geometry.setAttribute('a_wing', new BufferAttribute(new Float32Array(wing), 1));
    geometry.setAttribute('a_tone', new BufferAttribute(new Float32Array(tone), 1));
    return geometry;
};

/** Which crow an instance is or trails after, and which of its after-images it is, 0 being the crow. */
const crowOf = (): Node<'float'> => floor(float(instanceIndex).div(flightConfig.echoes));
const echoOf = (): Node<'float'> => float(instanceIndex).sub(crowOf().mul(flightConfig.echoes));

/** A number of its own for each crow, from 0 to 1. */
const drawOf = (salt: number): Node<'float'> => crowOf().mul(0.61803).add(salt).fract();

/**
 * Crows in a slow column over something dead or something that kills, far off: a sign to be read more than a bird.
 * Each trails faint images of where it has just been. Walked up to, they slow, the images close up behind them, and
 * they hang in the air without a wingbeat, for nothing near the player is alive.
 */
export class CrowFlight {
    private readonly mesh: InstancedMesh;
    private readonly center = uniform(new Vector3(0, -1000, 0));
    private readonly gathered = uniform(0);
    /** How long they have flown by their own time, and how fast it runs now. */
    private readonly flown = uniform(0);
    private readonly pace = uniform(flightConfig.pace as number);
    private over?: Vec3;

    constructor(scene: Scene, shared: SharedUniforms, layer: number) {
        const material = new MeshBasicNodeMaterial({ fog: false, side: 2, transparent: true, depthWrite: false });
        material.positionNode = this.flying();
        material.colorNode = Fn(() => {
            const sky = atmosphereLayer(shared, positionWorld.xz, 0).rgb;
            const plane = attribute<'float'>('a_tone', 'float').mul(0.028).add(0.006);
            return applyAtmosphericFog(shared, sky.mul(plane), positionWorld);
        })();
        const faded = echoOf().div(flightConfig.echoes).oneMinus();
        const image = mix(faded.mul(faded).mul(0.34), 1, echoOf().lessThan(0.5).select(1, 0));
        material.opacityNode = image.mul(this.gathered.smoothstep(0, 0.7));
        this.mesh = new InstancedMesh(crowGeometry(), material, flightConfig.crows * flightConfig.echoes);
        this.mesh.name = 'crows';
        this.mesh.frustumCulled = false;
        this.mesh.layers.set(layer);
        this.mesh.visible = false;
        scene.add(this.mesh);
    }

    /** Keeps the column over the nearest of `signs`, unless too much snow is `falling`. */
    update(deltaSeconds: number, camera: PerspectiveCamera, signs: Iterable<Vec3>, falling: number): void {
        const { position } = camera;
        const wanted =
            falling < flightConfig.grounded ? crowsOver(signs, [position.x, position.z], this.over) : undefined;
        const isThere = wanted !== undefined && this.over?.every((value, axis) => value === wanted[axis]) === true;
        const { gathered, center, pace, flown } = this;
        gathered.value += ((isThere ? 1 : 0) - gathered.value) * dampFactor(flightConfig.gatherRate, deltaSeconds);
        if (!isThere && gathered.value < 0.02) {
            this.over = wanted;
            if (wanted) center.value.set(...wanted);
        }
        this.mesh.visible = this.over !== undefined && gathered.value > 0.01;
        const away = Math.hypot(center.value.x - position.x, center.value.z - position.z);
        pace.value += (crowPace(away) - pace.value) * dampFactor(flightConfig.slowing, deltaSeconds);
        flown.value += deltaSeconds * pace.value;
    }

    /** Where a corner of a crow is now: beating or gliding, banked into its circle. */
    private flying(): Node<'vec3'> {
        const { radii, heights, echoSeconds, pace: fullPace, size } = flightConfig;
        const { center, flown, pace } = this;
        return Fn(() => {
            const along = attribute<'float'>('a_wing', 'float');
            const crow = attribute<'vec3'>('position', 'vec3');
            const [one, two, three] = [drawOf(0.13).toVar(), drawOf(0.57).toVar(), drawOf(0.91).toVar()];
            // The images lie as far behind as it has just flown, so they close up on a crow that slows.
            const time = flown.sub(echoOf().mul(echoSeconds).mul(pace.div(fullPace))).toVar();
            const radius = mix(radii[0], radii[1], one)
                .mul(
                    sin(time.mul(0.05).add(two.mul(6)))
                        .mul(0.2)
                        .add(1),
                )
                .toVar();
            // As fast over the ground whatever its circle, a few of them the other way round.
            const way = two.sub(0.2).sign().toVar();
            const turn = time
                .mul(mix(4.2, 5.6, three))
                .div(radius)
                .add(three.mul(40))
                .mul(way)
                .toVar();
            const beating = sin(time.mul(0.4).add(two.mul(30))).smoothstep(0.1, 0.6);
            const beat = sin(time.mul(mix(11, 14, one)).add(three.mul(20)));
            const lift = along.mul(along).mul(beat.mul(beating).mul(0.34).add(0.1)).toVar();
            const drawnIn = beat.mul(beating).abs().mul(along).mul(0.14).oneMinus();
            const flat = vec3(
                crow.x.mul(drawnIn),
                crow.y.add(lift),
                crow.z.sub(along.mul(beat).mul(beating).mul(0.04)),
            );
            const bank = way.mul(0.36).toVar();
            const banked = vec3(
                flat.x.mul(cos(bank)).sub(flat.y.mul(sin(bank))),
                flat.x.mul(sin(bank)).add(flat.y.mul(cos(bank))),
                flat.z,
            ).toVar();
            // Facing along the circle: its tangent is (−sin, cos) one way round and the reverse the other.
            const [ahead, aside] = [vec3(sin(turn).negate(), 0, cos(turn)).mul(way), vec3(cos(turn), 0, sin(turn))];
            // The column widens as it climbs.
            const high = three.mul(0.55).add(one.mul(0.45)).toVar();
            const middle = vec3(
                cos(turn).mul(radius),
                mix(heights[0], heights[1], high).add(sin(time.mul(0.22).add(one.mul(20))).mul(1.4)),
                sin(turn).mul(radius),
            );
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
