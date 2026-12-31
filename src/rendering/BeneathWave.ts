import {
    BackSide,
    DoubleSide,
    Euler,
    HalfFloatType,
    Matrix4,
    Mesh,
    PerspectiveCamera,
    PlaneGeometry,
    Quaternion,
    RenderTarget,
    Scene,
    SphereGeometry,
    type Texture,
    Vector3,
} from 'three';
import {
    abs,
    attribute,
    cameraProjectionMatrix,
    cameraViewMatrix,
    clamp,
    dot,
    exp,
    Fn,
    float,
    instanceIndex,
    length,
    max,
    mix,
    mod,
    mx_fractal_noise_float,
    normalize,
    normalWorld,
    positionGeometry,
    positionWorld,
    pow,
    sin,
    smoothstep,
    uniform,
    varying,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { InstancedMesh, MeshBasicNodeMaterial, type Node, type WebGPURenderer } from 'three/webgpu';
import { currentUnder, waveFallConfig } from '../design/waveFall';
import { clamp as clamped, smoothstep as eased, lerp } from '../shared/math';
import { anyBetween } from '../shared/random';
import { wreckage } from './wreckage';

/**
 * How it is under the great wave. Distances in metres, seconds since it struck, speeds in metres a second.
 */
const underLook = {
    /** How far off everything there is goes round again, to come by once more: past where the water hides it. */
    around: 6,
    /** The water runs so fast at first (`currentUnder`), turns everything over so fast even where it has stopped, and surges by so much of its way again. */
    runs: { first: 13, eddies: 0.7, surges: 0.75 },
    /** How fast it rolls the eye over at first, in radians a second, and how far a knock throws it. */
    rolls: { first: 2.7, last: 0.22, slows: 0.34, knocked: 0.34 },
    /** How much of the light of the day comes down to it at first, and how fast it goes. */
    light: { first: 0.5, fades: 0.21 },
    /** How soon what is off is lost: at first in froth, and then in the dark. */
    thick: [0.5, 0.36],
    grit: 1500,
    /** How large the picture of it is drawn, to the view's. */
    scale: 0.75,
} as const;

/** One thing of the wreckage: which of its kind it is, where it is, how it turns, and how the water takes it. */
type Loose = {
    mesh: InstancedMesh;
    index: number;
    clears: number;
    at: Vector3;
    turn: Quaternion;
    axis: Vector3;
    spins: number;
    /** How readily it goes with the water: what is heavy lags. */
    goes: number;
    size: number;
};

const anyWay = (): Vector3 => new Vector3(anyBetween(-1, 1), anyBetween(-1, 1), anyBetween(-1, 1)).normalize();

/**
 * What somebody sees whom the great wave has taken (`design/waveFall.ts`): black water full of grit and froth, running at them
 * and then across them, rolling them over and over, and all it has taken with it. The light of the surface goes round them,
 * each time less. It is a place of its own, drawn instead of the world by the film grade.
 */
export class BeneathWave {
    private readonly scene = new Scene();
    private readonly camera = new PerspectiveCamera(82, 1, 0.05, 40);
    private readonly target = new RenderTarget(16, 16, { type: HalfFloatType, samples: 4 });
    private readonly drift = uniform(new Vector3());
    private readonly runs = uniform(new Vector3());
    private readonly light = uniform(1);
    private readonly froth = uniform(1);
    private readonly seconds = uniform(0);
    private readonly loose: Loose[] = [];
    private readonly turning = new Vector3(1, 0.3, 0.6);
    private isReady = false;

    get picture(): Texture {
        return this.target.texture;
    }

    /** Has everything there is in it ready to be drawn, before it is wanted all at once. */
    prepare(renderer: WebGPURenderer): void {
        if (this.isReady) return;

        this.isReady = true;
        this.scene.add(this.water(), this.grit());
        for (const { geometry, count, clears } of wreckage()) {
            const mesh = new InstancedMesh(geometry, this.wreckMaterial(), count);
            mesh.frustumCulled = false;
            this.scene.add(mesh);
            for (let index = 0; index < count; index++) this.loose.push(this.anyThing(mesh, index, clears));
        }
        this.update(0, 0, false);
        this.draw(renderer, 32, 32);
    }

    private anyThing(mesh: InstancedMesh, index: number, clears: number): Loose {
        const { around } = underLook;
        const span = () => anyBetween(-around, around);
        return {
            mesh,
            index,
            clears,
            at: new Vector3(span(), span(), span()),
            turn: new Quaternion().setFromAxisAngle(anyWay(), anyBetween(0, 6)),
            axis: anyWay(),
            spins: anyBetween(0.6, 2.6),
            goes: anyBetween(0.55, 1.15) / Math.sqrt(Math.max(1, clears * 1.4)),
            size: anyBetween(0.78, 1.18),
        };
    }

    /** Takes it `deltaSeconds` on, to `under` seconds since it struck, and hardly turns whoever asked for less motion. */
    update(deltaSeconds: number, under: number, isGentle: boolean): void {
        const { runs, rolls, light } = underLook;
        const slow = (first: number, last: number, rate: number) => last + (first - last) * Math.exp(-under * rate);
        const since = under - (waveFallConfig.knocks.findLast((knock) => knock <= under) ?? -10);
        const knocked = Math.exp(-since * 3.2);
        // It runs in surges, until all its way is spent.
        const surge = 1 + runs.surges * Math.sin(under * 2.3) * Math.sin(under * 0.83 + 1) + knocked * 0.8;
        const current = currentUnder(under);
        const speed = Math.abs(current) * runs.first * surge + runs.eddies;
        // Up the beach, swinging from side to side; and, once it has stopped, the other way.
        const heading = Math.sin(under * 1.1) * 0.9 + Math.sin(under * 0.47) * 0.5 + (current < 0 ? Math.PI : 0);
        const flow = this.runs.value.set(
            Math.cos(heading) * 0.8,
            Math.sin(under * 0.9) * 0.5 - 0.15,
            Math.sin(heading),
        );
        flow.normalize().multiplyScalar(speed);
        this.drift.value.addScaledVector(flow, deltaSeconds);
        this.seconds.value = under;
        this.froth.value = Math.exp(-under * 0.62);
        const flicker = 0.82 + 0.18 * Math.sin(under * 7.1) * Math.sin(under * 3.3);
        this.light.value = light.first * Math.exp(-under * light.fades) * flicker;
        this.rollOver(deltaSeconds, under, isGentle ? 0.06 : 1, slow(rolls.first, rolls.last, rolls.slows), knocked);
        for (const thing of this.loose) this.carry(thing, flow, deltaSeconds, speed);
        for (const mesh of new Set(this.loose.map((thing) => thing.mesh))) mesh.instanceMatrix.needsUpdate = true;
    }

    private rollOver(deltaSeconds: number, under: number, share: number, rate: number, knocked: number): void {
        const { camera, turning } = this;
        turning.set(Math.sin(under * 0.71 + 0.4), Math.sin(under * 0.53 + 2) * 0.7, Math.cos(under * 0.37) * 1.1);
        const angle = rate * deltaSeconds * share * (1 + knocked * 2.2);
        camera.quaternion.multiply(new Quaternion().setFromAxisAngle(turning.normalize(), angle)).normalize();
        // The currents shake what they carry, and what strikes it throws it aside.
        const shake = (hertz: number, phase: number) => Math.sin(under * hertz + phase) * share;
        const hard = 0.012 + 0.05 * knocked + 0.03 * Math.exp(-under * 0.4);
        const thrown = underLook.rolls.knocked * knocked * share * deltaSeconds * 8;
        camera.quaternion.multiply(
            new Quaternion().setFromEuler(
                new Euler(
                    shake(41, 0) * hard + thrown * Math.sin(under * 19),
                    shake(37, 2) * hard,
                    shake(29, 4) * hard + thrown * Math.cos(under * 13),
                ),
            ),
        );
        camera.position.set(shake(33, 1) * hard, shake(45, 3) * hard, shake(39, 5) * hard);
    }

    /** Carries one thing along, round again once it is past seeing, and by the eye rather than through it. */
    private carry(thing: Loose, flow: Vector3, deltaSeconds: number, speed: number): void {
        const { around } = underLook;
        const { at, turn, axis, spins, goes, size, clears, mesh, index } = thing;
        at.addScaledVector(flow, deltaSeconds * goes);
        const wrapped = (value: number) => value - Math.round(value / (2 * around)) * 2 * around;
        at.set(wrapped(at.x), wrapped(at.y), wrapped(at.z));
        const near = at.length();
        if (near < clears) at.multiplyScalar(clears / Math.max(near, 0.01));
        const spun = spins * deltaSeconds * lerp(0.35, 1.5, clamped(speed / underLook.runs.first, 0, 1));
        turn.premultiply(new Quaternion().setFromAxisAngle(axis, spun)).normalize();
        mesh.setMatrixAt(index, new Matrix4().compose(at, turn, new Vector3(size, size, size)));
    }

    draw(renderer: WebGPURenderer, width: number, height: number): void {
        const { camera, target, scene } = this;
        const { scale } = underLook;
        const [across, down] = [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
        if (target.width !== across || target.height !== down) target.setSize(across, down);
        camera.aspect = across / down;
        camera.updateProjectionMatrix();
        const previous = renderer.getRenderTarget();
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
        renderer.setRenderTarget(previous);
    }

    /** What the water itself sends the eye from one way: the last of the day from above, and otherwise next to nothing. */
    private waterFrom(way: Node<'vec3'>): Node<'vec3'> {
        const up = clamp(way.y.mul(0.5).add(0.5), 0, 1);
        const above = pow(up, 5).mul(this.light);
        return vec3(0.0025, 0.006, 0.0075)
            .add(vec3(0.011, 0.031, 0.03).mul(this.light).mul(up.mul(0.8).add(0.2)))
            .add(vec3(0.16, 0.27, 0.24).mul(above));
    }

    /** How much of what is `away` metres off is lost in it. */
    private lostAt(away: Node<'float'>): Node<'float'> {
        const [frothy, clear] = underLook.thick;
        return exp(away.mul(mix(float(clear), float(frothy), this.froth)).negate()).oneMinus();
    }

    /** The water, with sand and silt boiling through it in clouds. */
    private water(): Mesh {
        const material = new MeshBasicNodeMaterial({ side: BackSide, depthWrite: false, fog: false });
        material.outputNode = Fn(() => {
            const way = normalize(positionWorld).toVar();
            const past = this.drift.mul(0.16);
            const boil = mx_fractal_noise_float(way.mul(2.1).sub(past), 4).toVar();
            const fine = mx_fractal_noise_float(way.mul(6.5).sub(past.mul(2.3)).add(boil), 3);
            const clouds = boil.mul(0.8).add(fine.mul(0.45)).toVar();
            const seen = this.waterFrom(way).mul(clouds.mul(1.9).add(0.82).max(0.05)).toVar();
            // Torn white at first, all through it.
            const torn = smoothstep(0.02, 0.62, clouds.add(this.froth.mul(0.62)).sub(0.3)).mul(this.froth);
            return vec4(mix(seen, vec3(0.2, 0.26, 0.255), torn.mul(0.85)), 1);
        })();
        const mesh = new Mesh(new SphereGeometry(20, 32, 20), material);
        mesh.renderOrder = -1;
        mesh.frustumCulled = false;
        return mesh;
    }

    /** What was wood and iron and paper, wet through: lit from where the surface is, and soon lost. */
    private wreckMaterial(): MeshBasicNodeMaterial {
        const material = new MeshBasicNodeMaterial({ side: DoubleSide, fog: false });
        material.outputNode = Fn(() => {
            const away = length(positionWorld).toVar();
            const way = positionWorld.div(max(away, 0.001)).toVar();
            const facing = normalWorld.y.mul(0.5).add(0.5);
            // Close by it has the little light that is about the eye, so that it is seen to be what it is.
            const lit = this.light.mul(facing.pow(1.6).mul(0.95).add(0.09)).add(exp(away.mul(-0.75)).mul(0.13));
            const grain = mx_fractal_noise_float(positionGeometry.mul(vec3(3, 23, 23)), 2)
                .mul(0.4)
                .add(0.85);
            const own = attribute<'vec3'>('color', 'vec3')
                .mul(vec3(0.6, 0.86, 0.8))
                .mul(grain)
                .mul(lit);
            return vec4(mix(own, this.waterFrom(way).mul(0.6), this.lostAt(away.mul(0.55))), 1);
        })();
        return material;
    }

    /** Bubbles, sand and scraps, drawn out along the way they are swept. */
    private grit(): InstancedMesh {
        const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
        const { around } = underLook;
        const own = (step: number): Node<'float'> => float(instanceIndex).add(1).mul(step).fract();
        const isBubble = smoothstep(0.55, 0.56, own(0.7548776));
        const shows = varying(float(0), 'v_gritShows');
        const light = varying(vec3(0), 'v_gritLight');
        const corner = varying(vec2(0), 'v_gritCorner');
        material.vertexNode = Fn(() => {
            const base = vec3(own(0.819173), own(0.671043), own(0.5497)).mul(around * 2);
            const wander = vec3(
                sin(this.seconds.mul(1.9).add(own(0.31).mul(40))),
                sin(this.seconds.mul(2.3).add(own(0.47).mul(40))).add(this.seconds.mul(isBubble)),
                sin(this.seconds.mul(1.7).add(own(0.59).mul(40))),
            ).mul(0.22);
            const swept = base.add(this.drift.mul(own(0.38).mul(0.5).add(0.7))).add(wander);
            const at = mod(swept, vec3(around * 2))
                .sub(around)
                .toVar();
            const away = length(at).toVar();
            const seen = cameraViewMatrix.mul(vec4(at, 1)).toVar();
            const going = cameraViewMatrix.mul(vec4(this.runs, 0)).xy.toVar();
            const fast = length(going).toVar();
            const along = going.div(max(fast, 0.001)).toVar();
            const across = vec2(along.y.negate(), along.x);
            const size = mix(own(0.27).mul(0.007).add(0.003), own(0.27).pow(3).mul(0.024).add(0.004), isBubble);
            const place = positionGeometry.xy;
            seen.xy.addAssign(along.mul(place.x.mul(size.add(fast.mul(0.011)))).add(across.mul(place.y.mul(size))));
            corner.assign(place);
            light.assign(
                this.waterFrom(at.div(max(away, 0.001)))
                    .mul(mix(1.2, 3.2, isBubble))
                    .add(vec3(0.2, 0.25, 0.24).mul(this.froth).mul(isBubble))
                    .add(vec3(0.05, 0.06, 0.055).mul(exp(away.mul(-0.8)))),
            );
            shows.assign(
                this.lostAt(away)
                    .oneMinus()
                    .mul(smoothstep(0.5, 1.3, away)),
            );
            return cameraProjectionMatrix.mul(seen);
        })();
        material.outputNode = Fn(() => {
            const round = dot(corner, corner).toVar();
            // A bubble is bright at its rim.
            const body = smoothstep(1, 0.55, round).mul(abs(round.sub(0.55)).oneMinus().mul(0.6).add(0.4));
            return vec4(light, body.mul(shows).mul(0.8));
        })();
        const mesh = new InstancedMesh(new PlaneGeometry(2, 2), material, underLook.grit);
        mesh.frustumCulled = false;
        mesh.renderOrder = 2;
        return mesh;
    }

    dispose(): void {
        this.target.dispose();
    }
}

/** How much is left of the view, as they lose it: 1 at first, narrowing with each beat, and none in the end. */
export const eyesight = (under: number): { rim: number; left: number } => {
    const whole = waveFallConfig.under;
    return {
        rim: lerp(1.95, 0.55, eased(0.28, 0.92, under / whole)),
        left: 1 - eased(whole - 2.6, whole - 0.7, under),
    };
};
