import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, type Scene } from 'three';
import {
    abs,
    cameraPosition,
    cameraProjectionMatrix,
    clamp,
    cos,
    exp,
    Fn,
    float,
    If,
    length,
    min,
    mix,
    modelViewMatrix,
    mx_noise_float,
    normalize,
    positionGeometry,
    positionLocal,
    positionWorld,
    sin,
    smoothstep,
    step,
    tan,
    uniform,
    varying,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import type { WhiteWater } from '../../design/waveFall';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import type { Vec2, Vec3 } from '../../types/geometry';
import { horizonAir } from '../skyAir';

/**
 * The white water that runs in before the great wave as it breaks (`whiteWaterAt` in `design/waveFall.ts`): a front of foam
 * right across the beach, rolling over itself, with spray torn off the top of it. Unlike the wave it stands in the place, so
 * it goes over the rocks and houses one after another as it comes.
 */
const breakerLook = {
    /** How many points it has along it, and up over it and in its spray. */
    mesh: { across: 260, over: 26, spray: 7 },
    /** How far round to either side it is drawn, in radians, as from so many metres off it at the least. */
    aside: 1.45,
    widest: 46,
    /**
     * How far its body reaches back behind its crest, and from how far up it, to its height, its spray stands, and how much higher that
     * reaches: from well within it, or the foot of that shows as a line where the top of it is torn.
     */
    back: 3.2,
    spray: { from: 0.25, reaches: 1.45 },
    /** How far under the ground it is drawn, in metres, for the beach falls away before it. */
    sunk: 5,
    /** Lumps are thrown out of it as on a front so high, in metres, where it is higher. */
    lumps: 42,
    /** How far off the air has taken most of it, in metres. */
    lost: 800,
} as const;

/**
 * Points along it from -1 to 1, in rows, `y` from 0 at its foot over its crest to 1 at its back, and from 1 to 2 in its spray. It
 * hides nothing by depth, or the lens would take it to be out of focus, so what is nearest whoever it runs at comes last.
 */
const frontGeometry = (): BufferGeometry => {
    const { across, over, spray } = breakerLook.mesh;
    const rows = [
        ...Array.from({ length: spray + 1 }, (_, index) => 2 - (0.999 * index) / spray),
        ...Array.from({ length: over + 1 }, (_, index) => 1 - index / over),
    ];
    const positions = new Float32Array(rows.length * (across + 1) * 3);
    const indices: number[] = [];
    for (const [row, up] of rows.entries())
        for (let column = 0; column <= across; column++) {
            const at = row * (across + 1) + column;
            positions.set([(column / across) * 2 - 1, up, 0], at * 3);
            if (column < across && row !== spray && row < rows.length - 1)
                indices.push(at, at + 1, at + across + 1, at + 1, at + across + 2, at + across + 1);
        }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    return geometry;
};

/**
 * One front: how far out to sea of the eye it is and how high, and which way it runs, 1 inland and -1 out to sea.
 *
 * - Its billows are so many `meters` across, whatever its height: were their size to change with that, they would slide along it.
 * - It stands so much higher in some places than in others (`uneven`), in stretches so `long`, and some runs so far `ahead`, to its height.
 * - Its water `climbs` so fast, in metres a second, or falls, below 0. `lit` is the light on it, to the open sky's.
 */
type FrontLook = {
    runs: 1 | -1;
    meters: number;
    long: number;
    uneven: number;
    ahead: number;
    climbs: number;
    lit: number;
};

const createFront = (look: FrontLook) => ({ ...look, away: uniform(0), high: uniform(0) });
type Front = ReturnType<typeof createFront>;

/** Its fronts, the furthest first, as they are drawn. */
const frontNames = ['splash', 'burst', 'foot'] as const;
type FrontName = (typeof frontNames)[number];

export class Breaker {
    readonly meshes: Mesh[];
    private readonly fronts = {
        foot: createFront({ runs: 1, meters: 8, long: 95, uneven: 0.42, ahead: 1.1, climbs: -7, lit: 0.95 }),
        splash: createFront({ runs: 1, meters: 27, long: 140, uneven: 0.75, ahead: 0.12, climbs: 26, lit: 0.85 }),
        // What light there is comes from behind it.
        burst: createFront({ runs: -1, meters: 15, long: 120, uneven: 0.8, ahead: 0.3, climbs: 21, lit: 0.7 }),
    };
    /** Metres along the shore from the world's origin to the eye. */
    private readonly walked = uniform(0);
    /** How far out they stood as it landed, where it runs up after someone who is out of its reach. */
    private stood?: number;
    /** Where the front that comes in from the sea stands now, in metres out from the world's origin, and how high. */
    readonly foot = { out: 0, high: 0 };

    constructor(
        scene: Scene,
        shared: SharedUniforms,
        layer: number,
        private readonly way: Vec2,
    ) {
        const geometry = frontGeometry();
        this.meshes = frontNames
            .map((name) => this.fronts[name])
            .map((front, index) => {
                const mesh = new Mesh(geometry, this.material(shared, front));
                mesh.name = 'breaker';
                mesh.frustumCulled = false;
                mesh.visible = false;
                mesh.layers.set(layer);
                // Over the sea and the wave, under what falls round the eye.
                mesh.renderOrder = -8 + index;
                scene.add(mesh);
                return mesh;
            });
    }

    /** Stands its fronts about an eye at `[x, z]` whose feet are at `ground`, or, where it passes them, about where they stood then. */
    update(water: { [front in FrontName]?: WhiteWater }, [x, ground, z]: Vec3, isPassing: boolean): void {
        const out = x * this.way[0] + z * this.way[1];
        this.stood = isPassing ? (this.stood ?? out) : undefined;
        this.walked.value = z * this.way[0] - x * this.way[1];
        this.foot.out = (water.foot?.away ?? 0) + (this.stood ?? out);
        this.foot.high = water.foot?.high ?? 0;
        for (const [index, name] of frontNames.entries()) {
            const front = water[name];
            const mesh = this.meshes[index];
            mesh.visible = !!front && front.high > 0.05;
            if (!front) continue;

            this.fronts[name].away.value = front.away + (this.stood ?? out) - out;
            this.fronts[name].high.value = front.high;
            mesh.position.set(x, ground, z);
            mesh.updateMatrixWorld();
        }
    }

    private material(shared: SharedUniforms, front: Front): MeshBasicNodeMaterial {
        const { runs, meters, long, uneven, away, high } = front;
        const { u_time } = shared;
        const { aside, widest, back, spray, sunk } = breakerLook;
        const [seaward, alongshore] = [vec2(...this.way), vec2(-this.way[1], this.way[0])];
        const material = new MeshBasicNodeMaterial({
            name: 'breaker',
            transparent: true,
            depthWrite: false,
            side: DoubleSide,
            forceSinglePass: true,
            fog: false,
        });
        const line = tan(positionGeometry.x.mul(aside)).mul(abs(away).max(widest));
        const air = horizonAir(shared, normalize(seaward.mul(runs * widest).add(alongshore.mul(line)))).rgb.toVarying(
            'v_breakerAir',
        );
        /** How far up it, to its height there, over 1 in its spray; and how far behind its crest, from 0 to 1. */
        const upon = varying(float(0), 'v_breakerUpon');
        const isBehind = varying(float(0), 'v_breakerBehind');
        /** Where it is in the water that runs in with it, in metres: along it, up it and ahead. */
        const within = varying(vec3(0), 'v_breakerWithin');
        material.positionNode = Fn(() => {
            const at = line.add(this.walked).toVar();
            const up = positionGeometry.y;
            // Its front is round and hangs out a little over its foot; behind its crest it falls away slowly.
            const crest = 0.62;
            const climb = clamp(up.div(crest), 0, 1).toVar();
            const behind = clamp(up.sub(crest).div(1 - crest), 0, 1).toVar();
            // Lumps, and smaller ones on them, that turn over and over as it runs.
            const rolls = u_time.mul(1.5).sub(climb.add(behind).mul(2)).toVar();
            const broad = mx_noise_float(vec3(at.div(meters * 2), rolls.mul(0.55), float(runs * 7))).toVar();
            const heads = mx_noise_float(vec3(at.div(meters * 0.8), rolls.mul(1.3).add(9), broad.mul(0.6)));
            const small = mx_noise_float(vec3(at.div(meters * 0.33), rolls.mul(2.9).add(31), 0.5));
            const shoved = broad.mul(0.17).add(heads.mul(0.2)).add(small.mul(0.12)).toVar();
            // Some of it runs ahead of the rest, and stands higher.
            const first = mx_noise_float(vec2(at.div(long), u_time.mul(0.16).add(runs * 3))).toVar();
            const tall = high.mul(first.mul(uneven).add(broad.mul(0.24)).add(0.95)).toVar();
            const bulge = sin(climb.mul(Math.PI * 0.86)).mul(0.42);
            const forward = bulge.sub(climb.pow(3).mul(0.3)).sub(behind.pow(1.4).mul(back));
            const rise = sin(climb.mul(Math.PI / 2)).mul(
                cos(behind.mul(Math.PI / 2))
                    .mul(0.86)
                    .add(0.14),
            );
            const isSpray = step(1.0005, up).toVar();
            const blown = clamp(up.sub(1), 0, 1).toVar();
            const reaches = mix(forward, float(-0.3).sub(blown.mul(0.45)), isSpray)
                .add(first.mul(front.ahead))
                .mul(tall)
                .add(shoved.mul(tall.min(breakerLook.lumps)));
            const stood = mix(rise, blown.mul(spray.reaches).add(spray.from), isSpray).toVar();
            const stands = stood
                .add(shoved.mul(climb).mul(0.6))
                .mul(tall)
                .sub(smoothstep(0.25, 0, climb).mul(isSpray.oneMinus()).mul(sunk));
            upon.assign(stood);
            within.assign(vec3(at, stands, reaches));
            isBehind.assign(behind.mul(isSpray.oneMinus()));
            const spot = seaward
                .mul(away.sub(reaches.mul(runs)))
                .add(alongshore.mul(line))
                .toVar();
            return vec3(spot.x, stands, spot.y);
        })();
        // However far off, it lies before the wave, which lies behind everything.
        material.vertexNode = Fn(() => {
            const clip = cameraProjectionMatrix.mul(modelViewMatrix).mul(vec4(positionLocal, 1)).toVar();
            return vec4(clip.xy, min(clip.z, clip.w.mul(0.9998)), clip.w);
        })();
        material.outputNode = this.foamOf(shared, front, { within, upon, isBehind, air });
        return material;
    }

    /**
     * Foam as it is seen: billows of it, each lit from over it, and dark beneath and in the creases round it. They are cut from the
     * water all the way through, for laid along its face they would smear wherever that folds over.
     */
    private foamOf(
        { u_seaPattern, u_sea, u_time }: SharedUniforms,
        { meters, climbs, lit, high }: Front,
        {
            within,
            upon,
            isBehind,
            air,
        }: Record<'upon' | 'isBehind', Node<'float'>> & Record<'within' | 'air', Node<'vec3'>>,
    ): Node<'vec4'> {
        const billows = (at: Node<'vec3'>): Node<'float'> => {
            const heads = (across: number, faster: number, turns: number) =>
                abs(mx_noise_float(at.sub(vec3(0, climbs * faster, turns * across).mul(u_time)).div(across)));
            const sized = (across: number) =>
                heads(across, 1, 0.4)
                    .mul(0.72)
                    .add(heads(across * 0.41, 1.15, 0.7).mul(0.64))
                    .add(heads(across * 0.15, 1.35, 1).mul(0.38));
            // Once it has sunk low, the great billows give way to small ones.
            const low = smoothstep(9, 2, high).toVar();
            const foam = sized(meters).toVar();
            If(low.greaterThan(0), () => {
                foam.assign(mix(foam, sized(meters * 0.13), low));
            });
            return foam;
        };
        // White water has hardly a colour of its own, whatever the haze has.
        const cool = mix(air, vec3(0.92, 1.03, 1.06).mul(air.dot(vec3(0.3, 0.5, 0.2))), 0.7);
        return Fn(() => {
            const far = length(positionWorld.sub(cameraPosition)).toVar();
            const thick = billows(within).toVar();
            const over = thick.sub(billows(within.add(vec3(0.02, 0.06, 0.04).mul(meters)))).toVar();
            const flat = vec2(within.x, within.y.sub(within.z.mul(0.6)));
            const fizzOf = (across: number, faster: number) =>
                u_seaPattern.sample(flat.sub(vec2(0, u_time.mul(climbs * faster))).div(across)).y;
            const fizz = fizzOf(5.3, 1.4)
                .mul(0.4)
                .add(fizzOf(1.7, 1.6).mul(0.34))
                .add(fizzOf(0.47, 1.8).mul(0.26))
                .toVar();
            /** From 0 where it has sunk too low for anything of it to stand in the shade of the rest. */
            const tall = smoothstep(3, 20, high).toVar();
            const shone = over
                .mul(1.25)
                .add(smoothstep(0.05, 0.75, thick).mul(0.66))
                .add(fizz.sub(0.5).mul(1.05))
                // Some of it stands in the shade of the rest, in masses far larger than its heads.
                .add(fizzOf(61, 0.7).add(fizzOf(23, 0.9)).sub(1).mul(0.6).mul(tall))
                .add(upon.mul(0.34))
                // Where it meets the sea it boils.
                .add(smoothstep(0.3, 0, upon).mul(fizz.mul(0.5).add(0.12)))
                .add(mix(0.3, -0.08, tall))
                .toVar();
            // Its hollows darken by degrees and never end in one flat shade: even those are full of bubbles, and light goes all through it.
            const white = mix(mix(0.62, 0.24, tall), 1.05, smoothstep(-0.5, 1.15, shone)).toVar();
            // Towards its top it comes apart, and what is flung over that is rags of it.
            const holds = smoothstep(
                0,
                mix(0.2, 0.9, smoothstep(0.3, 1.2, upon)),
                thick
                    .mul(0.9)
                    .add(fizz.mul(0.5))
                    .sub(smoothstep(0.12, 1.5, upon).mul(1.75))
                    .add(0.06),
            );
            // Its back is seen over it only where it is low, and thins out into the sea it leaves behind it.
            // The sea hides the foot of it, and writes no depth to do so.
            const overSea = smoothstep(-0.3, 0.5, positionWorld.y.sub(u_sea.x));
            const back = mix(1, smoothstep(1, 0.5, isBehind).mul(smoothstep(4, 1.6, high)), step(0.001, isBehind));
            const seen = cool
                .mul(mix(vec3(0.42, 0.66, 0.7), vec3(0.86, 0.95, 0.96), white.min(1)))
                .mul(white.mul(1.1 * lit).add(0.03));
            return vec4(mix(cool.mul(lit), seen, exp(far.div(-breakerLook.lost))), holds.mul(back).mul(overSea));
        })();
    }
}
