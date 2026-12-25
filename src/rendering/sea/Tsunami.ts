import { BufferAttribute, BufferGeometry, type Camera, DoubleSide, Mesh, type Scene, Vector2, Vector3 } from 'three';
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
    normalize,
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
import type { Vec2 } from '../../types/geometry';
import { horizonAir, skyAir } from '../skyAir';

/**
 * The wave on the horizon, right across it, that is always about to come. It keeps as far off however anyone walks, and
 * its crest is always breaking. It lies square to the way out to the open sea, whichever way the shore bends, so it
 * never swings round the horizon, and whoever walks along it passes it by. Lengths are in metres.
 *
 * - `away` is how far off it stands straight out to sea, and `aside` how far round to either side it is drawn, in radians.
 * - It is `least` high as it is first seen, and `grows` a little each time it goes unseen for `unseen` seconds, up to `most`.
 * - It rises once someone has stood on the shore for `after` seconds, and only while they look elsewhere.
 */
export const tsunamiConfig = {
    away: 900,
    aside: 1.5,
    least: 85,
    most: 250,
    grows: 19,
    unseen: 3.5,
    after: 26,
    /** How far round from straight out to sea a look must be turned for none of it to be seen, in radians. */
    turnedAway: 2.3,
    /** How much of it the haze has at most, straight out. */
    veiled: 0.14,
} as const;

/** The points across it, and up its face and over its crest. */
const mesh = { across: 420, up: 34 } as const;

/** Where on the way up the face ends, and the crest's lip; past that is the spray blown back off it. */
const [crestAt, lipAt] = [0.7, 0.84];

/**
 * Over which thickness of haze, a metre, the wave goes out of sight altogether. It stands clear of the haze of a fair
 * day, though it is far past where that ends, but whatever hides the beach hides it too.
 */
const lostIn = { from: 0.02, to: 0.05 } as const;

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

/** A crest from a sine: sharp on top and round between, from 0 to 1. */
const peaked = (phase: Node<'float'>): Node<'float'> => sin(phase).abs().oneMinus();

/**
 * How high the crest stands along the wave, about 1: long shoulders, the peaks that heave up out of them, and the ragged
 * water along the top. All of it slides along at a pace of its own, too slowly to be sure of.
 */
const crestAlong = (along: Node<'float'>, time: Node<'float'>): Node<'float'> => {
    const wander = sin(along.mul(0.0019).add(time.mul(0.013)))
        .mul(1.4)
        .toVar();
    return sin(along.mul(0.0013).add(time.mul(0.021)).add(1.9))
        .mul(0.1)
        .add(
            peaked(along.mul(0.0031).sub(time.mul(0.017)).add(wander))
                .pow(1.6)
                .mul(0.19),
        )
        .add(
            peaked(along.mul(0.0097).add(time.mul(0.031)).add(wander.mul(1.7)))
                .pow(2)
                .mul(0.085),
        )
        .add(sin(along.mul(0.041).sub(time.mul(0.09)).add(wander.mul(3))).mul(0.011))
        .add(sin(along.mul(0.093).add(time.mul(0.16))).mul(0.006))
        .add(0.9);
};

/** How far the wave has begun to come down along it, from 0 where it still hangs to 1 where its crest is falling. */
const fallenAlong = (along: Node<'float'>, time: Node<'float'>): Node<'float'> =>
    smoothstep(
        -0.25,
        0.95,
        sin(along.mul(0.0046).add(time.mul(0.019)))
            .add(sin(along.mul(0.0117).sub(time.mul(0.027)).add(2.1)).mul(0.6))
            .mul(0.62),
    );

/** What the wave's shader is told of it. */
const createState = () => ({
    height: uniform(0),
    shown: uniform(0),
    /** The way out to it, a unit vector along `x` and `z`. */
    way: uniform(new Vector2(0, 1)),
    /** How far along it the eye has walked, in metres. */
    walked: uniform(0),
});

type Shaded = { shared: SharedUniforms; along: Node<'float'>; up: Node<'float'>; tall: Node<'float'> };

/**
 * The water of the wave where its sheet is read: its colour, and how much of it shows. It is drawn up the face in long
 * ropes that lean the way the wave bends, black at the foot and green under the crest where the light comes through, and
 * comes down off the crest again in torn white sheets.
 */
const waterOf = ({ shared, along, up, tall }: Shaded, haze: Node<'vec4'>) => {
    const { u_time, u_seaPattern, u_seaLight, u_sunDirection, u_hourSun } = shared;
    const face = clamp(up.div(crestAt), 0, 1).toVar();
    const metres = face.mul(tall).toVar();
    const fallen = fallenAlong(along, u_time).toVar();
    const lean = sin(along.mul(0.0037)).mul(0.5).add(0.25);
    // No rope runs straight, or the face hangs in pleats like a curtain.
    const wound = u_seaPattern.sample(vec2(along.div(900), metres.div(700).sub(u_time.mul(0.0015)))).toVar();
    const flow = along.add(lean.mul(face).mul(metres)).add(wound.y.sub(0.5).mul(26)).toVar();
    const rush = u_time.mul(3.4);
    const read = (across: number, high: number, pace: number) =>
        u_seaPattern.sample(vec2(flow.div(across), metres.sub(rush.mul(pace)).div(high))).toVar();
    // The great folds in the face, the ropes of water in them, and the finest threads of foam drawn up between.
    const folds = read(610, 1900, 0.6);
    const ropes = read(210, 1050, 1);
    const threads = read(97, 760, 1.5);
    const relief = folds.z.sub(0.5).mul(1.1).add(ropes.z.sub(0.5).mul(1.2)).add(threads.z.sub(0.5).mul(0.4)).toVar();
    const zenith = skyAir(shared, cameraPosition.xz, 1).rgb.toVar();
    const through = smoothstep(0.42, 1, face)
        .pow(2.2)
        .mul(mix(1, 0.55, fallen))
        .toVar();
    const body = u_seaLight
        .mul(through.mul(1.5).add(0.09))
        .mul(relief.mul(1.15).add(1).max(0.28))
        .add(haze.rgb.mul(relief.max(0).mul(0.09)))
        .add(zenith.mul(ropes.w.sub(0.35).max(0).mul(0.1)))
        .toVar();
    // Where it falls, white water comes down the face in tongues, the furthest where it has been falling longest.
    const torn = u_seaPattern.sample(vec2(along.div(270), metres.add(rush.mul(2.2)).div(330))).toVar();
    const tongue = u_seaPattern.sample(vec2(along.div(720).add(u_time.mul(0.0006)), u_time.mul(0.0011))).toVar();
    const reach = fallen.mul(tongue.y.sub(0.2).max(0)).mul(0.85).add(0.03).toVar();
    const edge = face.oneMinus().add(torn.y.sub(0.5).mul(0.26)).add(torn.x.mul(0.05)).toVar();
    const sheet = smoothstep(reach, reach.mul(0.35), edge).mul(torn.x.mul(0.55).add(0.5));
    const trails = smoothstep(0.66, 1.05, threads.x.mul(0.6).add(ropes.x.mul(0.5)).add(wound.x.sub(0.4).mul(0.25)))
        .mul(smoothstep(0.1, 0.85, face))
        .mul(fallen.mul(0.35).add(0.14));
    // The sea it draws up after it breaks white all along its foot.
    const churned = smoothstep(0.17, 0.02, face.add(torn.y.sub(0.5).mul(0.12))).mul(ropes.x.mul(0.5).add(0.18));
    const spray = smoothstep(lipAt - 0.05, lipAt + 0.02, up).toVar();
    const white = clamp(max(max(sheet, trails), max(churned, spray)), 0, 1).toVar();
    const day = u_hourSun.mul(clamp(u_sunDirection.y.mul(3), 0.15, 1));
    const froth = haze.rgb.mul(0.52).add(zenith.mul(0.4)).add(day.mul(0.045)).mul(relief.mul(0.5).add(1));
    // The top of it is thrown off as spray that the wind takes back, in plumes, the thickest where it is falling.
    const plume = u_seaPattern
        .sample(vec2(along.sub(u_time.mul(2.1)).div(240), up.mul(0.62).add(u_time.mul(0.0085))))
        .toVar();
    const puff = u_seaPattern.sample(vec2(along.add(u_time.mul(1.3)).div(67), up.mul(1.7).add(u_time.mul(0.013)))).y;
    const blown = clamp(up.sub(lipAt).div(1 - lipAt), 0, 1);
    const wisps = smoothstep(blown.mul(0.5).add(0.2), blown.mul(0.45).add(0.62), plume.y.mul(0.72).add(puff.mul(0.4)))
        .mul(blown.oneMinus().pow(1.3))
        .mul(fallen.mul(0.5).add(0.5));
    return { color: mix(body, froth, white.mul(0.92)), shows: mix(1, wisps, spray), face };
};

const createTsunamiMaterial = (shared: SharedUniforms, state: ReturnType<typeof createState>) => {
    const { height, shown, way, walked } = state;
    const { away, aside, veiled } = tsunamiConfig;
    const { u_time } = shared;
    const material = new MeshBasicNodeMaterial({
        name: 'tsunami',
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        fog: false,
    });
    /** Metres along the wave from straight out: a wall right across the horizon, not a ring about the eye. */
    const line = tan(positionGeometry.x.mul(aside)).mul(away);
    const along = line.add(walked).toVarying('v_waveAlong');
    /** A point `out` metres off and `beside` metres along, on the floor plane about the eye. */
    const laid = (out: Node<'float'>, beside: Node<'float'>) =>
        vec2(way.x.mul(out).sub(way.y.mul(beside)), way.y.mul(out).add(way.x.mul(beside)));
    const haze = horizonAir(shared, normalize(laid(float(away), line))).toVarying('v_waveHorizon');
    const side = positionGeometry.x.abs().toVarying('v_waveSide');
    const up = positionGeometry.y.toVarying('v_waveUp');
    const tallHere = height.mul(crestAlong(line.add(walked), u_time)).toVarying('v_waveTall');
    material.positionNode = Fn(() => {
        const s = positionGeometry.y;
        const at = line.add(walked).toVar();
        const tall = height.mul(crestAlong(at, u_time)).toVar();
        const fallen = fallenAlong(at, u_time).toVar();
        const climb = clamp(s.div(crestAt), 0, 1).toVar();
        const over = clamp(s.sub(crestAt).div(lipAt - crestAt), 0, 1).toVar();
        const blown = clamp(s.sub(lipAt).div(1 - lipAt), 0, 1).toVar();
        // Its foot runs far out ahead of it, its face steepens until it stands, and its lip hangs forward and falls.
        const forward = pow(climb.oneMinus(), 2.4)
            .mul(1.5)
            .add(sin(over.mul(Math.PI * 0.62)).mul(fallen.mul(0.16).add(0.1)))
            .mul(blown.oneMinus())
            .sub(blown.mul(0.42));
        const rise = pow(climb, 1.75)
            .add(sin(over.mul(Math.PI)).mul(0.035))
            .sub(over.pow(2).mul(fallen.mul(0.1).add(0.05)))
            .add(
                blown.mul(
                    sin(at.mul(0.017).add(u_time.mul(0.11)))
                        .mul(0.06)
                        .add(fallen.mul(0.24))
                        .add(0.22),
                ),
            );
        const out = float(away).sub(forward.mul(tall)).toVar();
        const spot = laid(out, line).toVar();
        return vec3(spot.x, rise.mul(tall), spot.y);
    })();
    // As the sea itself, it lies just inside the far plane, behind everything that is drawn.
    material.vertexNode = Fn(() => {
        const clip = cameraProjectionMatrix.mul(modelViewMatrix).mul(vec4(positionLocal, 1)).toVar();
        return vec4(clip.xy, min(clip.z, clip.w.mul(0.99994)), clip.w);
    })();
    material.outputNode = Fn(() => {
        const distance = length(positionWorld.sub(cameraPosition)).toVar();
        const { color, shows, face } = waterOf({ shared, along, up, tall: tallHere }, haze);
        const straight = clamp(distance.sub(away).div(away * 2.4), 0, 1).toVar();
        const lost = smoothstep(lostIn.from, lostIn.to, haze.a).toVar();
        const thick = exp(pow(distance.mul(haze.a).div(5.2), 0.9).negate())
            .oneMinus()
            .min(mix(mix(veiled, 1, lost), 0.97, straight))
            // A mist of its own lies along its foot.
            .add(smoothstep(0.3, 0, face).mul(0.3))
            .toVar();
        const solid = smoothstep(0, 0.12, face)
            .mul(smoothstep(1, 0.92, side))
            .mul(lost.oneMinus());
        return vec4(mix(color, haze.rgb, clamp(thick, 0, 1)), solid.mul(shows).mul(shown));
    })();
    return material;
};

/**
 * A wave hundreds of metres high across the whole horizon that never comes. Nobody sees it rise: it is there as they
 * turn back to the sea, and a little taller each time after.
 */
export class Tsunami {
    readonly mesh: Mesh;
    private readonly state = createState();
    /** Seconds on the shore before it rose, and seconds since it was last in sight. */
    private ashore = 0;
    private unseen = 0;
    private isGrown = false;
    private wanted = 0;
    private readonly ahead = new Vector3();

    /** `way` is the way out to the open sea, a unit vector. */
    constructor(
        scene: Scene,
        private readonly shared: SharedUniforms,
        layer: number,
        private readonly way: Vec2,
    ) {
        this.state.way.value.set(...way);
        this.mesh = new Mesh(sheetGeometry(), createTsunamiMaterial(shared, this.state));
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

    /** Stands it out to sea from the eye at `level`, where `isDue`: the walk's one bay that has it. */
    update(deltaSeconds: number, camera: Camera, level: number, isDue: boolean): void {
        const { least, most, grows, unseen, after, turnedAway } = tsunamiConfig;
        const { u_sea } = this.shared;
        const { height, shown, walked } = this.state;
        const isOut = isDue && u_sea.value.z === 0 && u_sea.value.y > 0.5;
        if (isDue) this.ashore += deltaSeconds;
        camera.getWorldDirection(this.ahead);
        const [x, z] = this.way;
        const facing = (this.ahead.x * x + this.ahead.z * z) / (Math.hypot(this.ahead.x, this.ahead.z) || 1);
        const isHidden = this.shared.u_weatherAir.value.w >= lostIn.to;
        const isUnseen = !isOut || isHidden || facing < Math.cos(turnedAway);
        this.unseen = isUnseen ? this.unseen + deltaSeconds : 0;
        if (!isUnseen) this.isGrown = false;
        if (this.ashore > after && this.unseen > unseen && !this.isGrown) {
            this.wanted = this.wanted ? Math.min(most, this.wanted + grows) : least;
            height.value = this.wanted;
            this.isGrown = true;
        }
        // While it is watched it still rises, by less than anyone could swear to.
        if (this.wanted && !isUnseen) this.wanted = Math.min(most, this.wanted + deltaSeconds * 0.07);
        height.value += (this.wanted - height.value) * dampFactor(0.5, deltaSeconds);
        walked.value = camera.position.z * x - camera.position.x * z;
        shown.value = u_sea.value.y;
        this.mesh.visible = isOut && !isHidden && this.wanted > 0;
        this.mesh.position.set(camera.position.x, level, camera.position.z);
        this.mesh.updateMatrixWorld();
    }
}
