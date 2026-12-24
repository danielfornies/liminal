import { BufferAttribute, BufferGeometry, type Camera, DoubleSide, Mesh, type Scene, Vector3 } from 'three';
import {
    cameraPosition,
    cameraProjectionMatrix,
    clamp,
    exp,
    Fn,
    float,
    length,
    max,
    min,
    mix,
    modelViewMatrix,
    positionGeometry,
    positionLocal,
    positionWorld,
    pow,
    sin,
    smoothstep,
    tan,
    uniform,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { dampFactor } from '../../shared/math';
import { skyAir } from '../skyAir';

/**
 * The wave on the horizon, right across it, that is always about to come. It keeps as far off however anyone walks, and
 * its crest is always breaking. Lengths are in metres.
 *
 * - `away` is how far off it stands straight out to sea, and `aside` how far round to either side it is drawn, in radians.
 * - It is `least` high as it is first seen, and `grows` a little each time it goes unseen for `unseen` seconds, up to `most`.
 * - It rises once someone has stood on the shore for `after` seconds, and only while they look elsewhere.
 */
export const tsunamiConfig = {
    away: 900,
    aside: 1.33,
    least: 85,
    most: 250,
    grows: 19,
    unseen: 3.5,
    after: 26,
    /** How far round from straight out to sea a look must be turned for none of it to be seen, in radians. */
    turnedAway: 2.05,
    /** How much of it the haze has at most, straight out. */
    veiled: 0.27,
} as const;

/** The points across it, and up its face and over its crest. */
const mesh = { across: 220, up: 30 } as const;

/** Where on the way up the face ends, and the crest's lip; past that is the spray blown back off it. */
const [crestAt, lipAt] = [0.74, 0.88];

/** A sheet of points: `x` from -1 to 1 across the wave, `y` from 0 at its foot, over its crest, to 1 in its spray. */
const sheetGeometry = (): BufferGeometry => {
    const { across, up } = mesh;
    const positions = new Float32Array((across + 1) * (up + 1) * 3);
    const indices: number[] = [];
    for (let row = 0; row <= up; row++)
        for (let column = 0; column <= across; column++) {
            const at = row * (across + 1) + column;
            positions[at * 3] = (column / across) * 2 - 1;
            positions[at * 3 + 1] = row / up;
            if (row < up && column < across)
                indices.push(at, at + 1, at + across + 1, at + 1, at + across + 2, at + across + 1);
        }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    return geometry;
};

/** How high the crest stands along the wave, about 1: long shoulders that slide along it, too slowly to be sure of. */
const crestAlong = (along: Node<'float'>, time: Node<'float'>): Node<'float'> =>
    sin(along.mul(0.0013).add(time.mul(0.021)).add(1.9))
        .mul(0.045)
        .add(sin(along.mul(0.0047).sub(time.mul(0.034))).mul(0.016))
        .add(sin(along.mul(0.021).add(time.mul(0.06))).mul(0.007))
        .add(1);

const createTsunamiMaterial = (shared: SharedUniforms, height: Node<'float'>, shown: Node<'float'>) => {
    const { away, aside, veiled } = tsunamiConfig;
    const { u_time, u_seaPattern, u_seaLight, u_seaOutward } = shared;
    const material = new MeshBasicNodeMaterial({
        name: 'tsunami',
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        fog: false,
    });
    /** Metres along the wave from straight out: a wall right across the horizon, not a ring about the eye. */
    const along = tan(positionGeometry.x.mul(aside)).mul(away).toVarying('v_waveAlong');
    const side = positionGeometry.x.abs().toVarying('v_waveSide');
    const up = positionGeometry.y.toVarying('v_waveUp');
    material.positionNode = Fn(() => {
        const s = positionGeometry.y;
        const line = tan(positionGeometry.x.mul(aside)).mul(away).toVar();
        const tall = height.mul(crestAlong(line, u_time)).toVar();
        const climb = clamp(s.div(crestAt), 0, 1).toVar();
        const over = clamp(s.sub(crestAt).div(lipAt - crestAt), 0, 1).toVar();
        const blown = clamp(s.sub(lipAt).div(1 - lipAt), 0, 1).toVar();
        // Its foot runs far out ahead of it, its face steepens until it stands, and its lip hangs forward and falls.
        const forward = pow(climb.oneMinus(), 2.4)
            .mul(1.5)
            .add(sin(over.mul(Math.PI * 0.62)).mul(0.17))
            .mul(blown.oneMinus())
            .sub(blown.mul(0.42));
        const rise = pow(climb, 1.75)
            .add(sin(over.mul(Math.PI)).mul(0.035))
            .sub(over.pow(2).mul(0.12))
            .add(
                blown.mul(
                    sin(line.mul(0.017).add(u_time.mul(0.11)))
                        .mul(0.09)
                        .add(0.27),
                ),
            );
        const out = float(away).sub(forward.mul(tall)).toVar();
        const { x, y } = u_seaOutward;
        return vec3(x.mul(out).sub(y.mul(line)), rise.mul(tall), y.mul(out).add(x.mul(line)));
    })();
    // As the sea itself, it lies just inside the far plane, behind everything that is drawn.
    material.vertexNode = Fn(() => {
        const clip = cameraProjectionMatrix.mul(modelViewMatrix).mul(vec4(positionLocal, 1)).toVar();
        return vec4(clip.xy, min(clip.z, clip.w.mul(0.99994)), clip.w);
    })();
    material.outputNode = Fn(() => {
        const ray = positionWorld.sub(cameraPosition).toVar();
        const distance = length(ray).toVar();
        const look = ray.div(distance).toVar();
        const face = clamp(up.div(crestAt), 0, 1).toVar();
        const spray = smoothstep(lipAt, lipAt + 0.03, up).toVar();
        // Water drawn up the face in long ropes, and foam torn off the crest that streams back down it in threads.
        const ropes = u_seaPattern.sample(vec2(along.div(520), up.mul(0.16).sub(u_time.mul(0.004)))).toVar();
        const threads = u_seaPattern.sample(vec2(along.div(95), up.mul(0.5).add(u_time.mul(0.011)))).toVar();
        const torn = u_seaPattern.sample(vec2(along.div(210), up.mul(1.9).add(u_time.mul(0.02)))).toVar();
        // No two stretches of it break alike: here it hangs dark, there it is already coming down.
        const broken = u_seaPattern
            .sample(vec2(along.div(4300).add(u_time.mul(0.0007)), along.div(9100)))
            .y.mul(1.6)
            .sub(0.3)
            .clamp(0, 1)
            .toVar();
        const thin = smoothstep(0.5, 1, face).toVar();
        const haze = skyAir(shared, cameraPosition.xz.add(look.xz.mul(60)), 0).toVar();
        const zenith = skyAir(shared, cameraPosition.xz, 1).rgb.toVar();
        // Black at the foot, and green where the light comes through it, under the crest.
        const body = u_seaLight
            .mul(thin.pow(3).mul(0.85).add(0.07))
            .mul(ropes.y.sub(0.5).mul(1.1).add(threads.z.sub(0.5).mul(1.5)).add(1).max(0.3))
            .add(zenith.mul(ropes.w.mul(0.03)))
            .toVar();
        const crest = smoothstep(mix(0.985, 0.9, broken), 1, face.add(torn.y.sub(0.5).mul(0.09))).toVar();
        const streaks = smoothstep(0.5, 0.95, face)
            .pow(2)
            .mul(smoothstep(0.42, 0.8, threads.x.mul(0.65).add(ropes.y.mul(0.5))))
            .mul(broken.mul(0.6).add(0.12));
        const lip = smoothstep(crestAt, lipAt, up).mul(torn.x.mul(0.45).add(broken.mul(0.35)).add(0.3));
        const white = clamp(max(max(crest.mul(torn.x.mul(0.8).add(0.45)), streaks), max(lip, spray)), 0, 1).toVar();
        const froth = haze.rgb.mul(0.5).add(zenith.mul(0.45));
        const water = mix(body, froth, white.mul(0.9));
        const straight = clamp(distance.sub(away).div(away * 2.4), 0, 1).toVar();
        const thick = exp(pow(distance.mul(haze.a).div(5.2), 0.9).negate())
            .oneMinus()
            .min(mix(veiled, 0.97, straight))
            // A mist of its own lies along its foot.
            .add(smoothstep(0.34, 0, face).mul(0.3))
            .toVar();
        const wisps = smoothstep(0.3, 0.75, torn.y.mul(0.55).add(ropes.y.mul(0.5)))
            .mul(
                up
                    .oneMinus()
                    .div(1 - lipAt)
                    .pow(1.6),
            )
            .mul(broken.mul(0.75).add(0.2));
        const solid = smoothstep(0, 0.16, face).mul(smoothstep(1, 0.8, side));
        return vec4(mix(water, haze.rgb, clamp(thick, 0, 1)), solid.mul(mix(1, wisps, spray)).mul(shown));
    })();
    return material;
};

/**
 * A wave hundreds of metres high across the whole horizon that never comes. Nobody sees it rise: it is there as they
 * turn back to the sea, and a little taller each time after.
 */
export class Tsunami {
    readonly mesh: Mesh;
    private readonly height = uniform(0);
    private readonly shown = uniform(0);
    /** Seconds on the shore before it rose, and seconds since it was last in sight. */
    private ashore = 0;
    private unseen = 0;
    private isGrown = false;
    private wanted = 0;
    private readonly ahead = new Vector3();

    constructor(
        scene: Scene,
        private readonly shared: SharedUniforms,
        layer: number,
    ) {
        this.mesh = new Mesh(sheetGeometry(), createTsunamiMaterial(shared, this.height, this.shown));
        this.mesh.frustumCulled = false;
        this.mesh.visible = false;
        this.mesh.layers.set(layer);
        // Straight after the sea it stands in, before rain and spray.
        this.mesh.renderOrder = -9;
        scene.add(this.mesh);
    }

    /** How near it seems to be to coming, from 0 where there is none to 1 at its tallest. */
    get dread(): number {
        return this.mesh.visible ? this.wanted / tsunamiConfig.most : 0;
    }

    hide(): void {
        this.mesh.visible = false;
    }

    /** Stands it off the shore about the eye at `level`, where `isDue`: the walk's one bay that has it. */
    update(deltaSeconds: number, camera: Camera, level: number, isDue: boolean): void {
        const { least, most, grows, unseen, after, turnedAway } = tsunamiConfig;
        const { u_sea, u_seaOutward } = this.shared;
        const isOut = isDue && u_sea.value.z === 0 && u_sea.value.y > 0.5;
        if (isDue) this.ashore += deltaSeconds;
        camera.getWorldDirection(this.ahead);
        const { x, y } = u_seaOutward.value;
        const facing = (this.ahead.x * x + this.ahead.z * y) / (Math.hypot(this.ahead.x, this.ahead.z) || 1);
        const isUnseen = !isOut || facing < Math.cos(turnedAway);
        this.unseen = isUnseen ? this.unseen + deltaSeconds : 0;
        if (!isUnseen) this.isGrown = false;
        if (this.ashore > after && this.unseen > unseen && !this.isGrown) {
            this.wanted = this.wanted ? Math.min(most, this.wanted + grows) : least;
            this.height.value = this.wanted;
            this.isGrown = true;
        }
        // While it is watched it still rises, by less than anyone could swear to.
        if (this.wanted && !isUnseen) this.wanted = Math.min(most, this.wanted + deltaSeconds * 0.07);
        this.height.value += (this.wanted - this.height.value) * dampFactor(0.5, deltaSeconds);
        this.shown.value = u_sea.value.y;
        this.mesh.visible = isOut && this.wanted > 0;
        this.mesh.position.set(camera.position.x, level, camera.position.z);
        this.mesh.updateMatrixWorld();
    }
}
