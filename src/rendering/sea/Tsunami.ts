import { BufferAttribute, BufferGeometry, type Camera, Mesh, type Scene, Vector3 } from 'three';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { createTsunamiMaterial, createTsunamiState, lostIn, waveShape } from '../../materials/tsunamiMaterial';
import { dampFactor } from '../../shared/math';
import type { Vec2 } from '../../types/geometry';
import { FarShip } from './FarShip';

/**
 * The wave on the horizon, right across it, that is always about to come. It keeps as far off however anyone walks, and its
 * water never stops climbing. It lies square to the way out to the open sea, whichever way the shore bends, so it never
 * swings round the horizon, and whoever walks along it passes it by. Lengths are in metres.
 *
 * - It is `least` high as it is first seen, and `grows` a little each time it goes unseen for `unseen` seconds, up to `most`.
 *   While it is watched it still rises, by `creeps` a second: less than anyone could swear to.
 * - It rises once someone has stood on the shore for `after` seconds, and only while they look elsewhere.
 */
export const tsunamiConfig = {
    least: 215,
    most: 620,
    grows: 47,
    creeps: 0.2,
    unseen: 3.5,
    after: 26,
    /** How far round from straight out to sea a look must be turned for none of it to be seen, in radians. */
    turnedAway: 2.3,
} as const;

/** The points across it, and up its face and over its crest. */
const mesh = { across: 420, up: 38 } as const;

/** How far its face runs out ahead of the crest `climb` of the way up it, and how high it stands there, to its height. */
const faceAt = (climb: number): Vec2 => [1.5 * (1 - climb) ** 2.4, climb ** 1.75];

/** How many times as fast the water climbs at the crest as at the foot. */
const drawnUp = 2.2;

/**
 * A sheet of points: `x` from -1 to 1 across the wave, `y` from 0 at its foot, over its crest, to 1 in its spray. With each go
 * how the face lies there (see `createTsunamiMaterial`), and how long the way up to it is to water that climbs ever faster.
 */
const sheetGeometry = (): BufferGeometry => {
    const { across, up } = mesh;
    const points = (across + 1) * (up + 1);
    const positions = new Float32Array(points * 3);
    const profiles = new Float32Array(points * 3);
    const turned = new Float32Array(points * 2);
    const indices: number[] = [];
    let travelled = 0;
    let [lastForward, lastRise] = faceAt(0);
    for (let row = 0; row <= up; row++) {
        const climb = row / up / waveShape.crestAt;
        const [forward, rise] = faceAt(Math.min(1, climb));
        const [run, risen] = [lastForward - forward, rise - lastRise];
        const step = climb <= 1 ? Math.hypot(run, risen) : 1 / up;
        travelled += step / (1 + (drawnUp - 1) * Math.min(1, climb));
        [lastForward, lastRise] = [forward, rise];
        const [below, above] = [faceAt(Math.max(0, Math.min(1, climb) - 0.01)), faceAt(Math.min(1, climb + 0.01))];
        const [leans, stands] = [below[0] - above[0], above[1] - below[1]];
        const length = Math.hypot(leans, stands);
        for (let column = 0; column <= across; column++) {
            const at = row * (across + 1) + column;
            positions.set([(column / across) * 2 - 1, row / up, 0], at * 3);
            profiles.set([forward, rise, travelled], at * 3);
            turned.set([stands / length, leans / length], at * 2);
            if (row < up && column < across)
                indices.push(at, at + 1, at + across + 1, at + 1, at + across + 2, at + across + 1);
        }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('profile', new BufferAttribute(profiles, 3));
    geometry.setAttribute('turned', new BufferAttribute(turned, 2));
    geometry.setIndex(indices);
    return geometry;
};

/**
 * A wave hundreds of metres high across the whole horizon that never comes. Nobody sees it rise: it is there as they
 * turn back to the sea, and a little taller each time after.
 */
export class Tsunami {
    readonly mesh: Mesh;
    /** On the sea before it. */
    private readonly ship: FarShip;
    private readonly state = createTsunamiState();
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
        this.ship = new FarShip(scene, shared, layer, way);
    }

    /** Everything of it there is to compile a shader for. */
    get meshes(): Mesh[] {
        return [this.mesh, ...this.ship.meshes];
    }

    /** How near it seems to be to coming, from 0 where there is none to 1 at its tallest. */
    get dread(): number {
        return this.mesh.visible ? this.wanted / tsunamiConfig.most : 0;
    }

    hide(): void {
        this.mesh.visible = false;
        this.ship.hide();
    }

    /** Stands it out to sea from the eye at `level`, where `isDue`: the walk's one bay that has it. */
    update(deltaSeconds: number, camera: Camera, level: number, isDue: boolean): void {
        const { least, most, grows, creeps, unseen, after, turnedAway } = tsunamiConfig;
        const { u_sea, u_time } = this.shared;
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
        walked.value = camera.position.z * x - camera.position.x * z;
        if (this.ashore > after && this.unseen > unseen && !this.isGrown) {
            if (!this.wanted) this.ship.layOff(camera);
            this.wanted = this.wanted ? Math.min(most, this.wanted + grows) : least;
            height.value = this.wanted;
            this.isGrown = true;
        }
        if (this.wanted && !isUnseen) this.wanted = Math.min(most, this.wanted + deltaSeconds * creeps);
        height.value += (this.wanted - height.value) * dampFactor(0.5, deltaSeconds);
        shown.value = u_sea.value.y;
        this.mesh.visible = isOut && !isHidden && this.wanted > 0;
        this.ship.update(camera, level, u_time.value, this.mesh.visible);
        this.mesh.position.set(camera.position.x, level, camera.position.z);
        this.mesh.updateMatrixWorld();
    }
}
