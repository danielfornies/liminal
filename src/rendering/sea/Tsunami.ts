import { BufferAttribute, BufferGeometry, type Camera, Mesh, type Scene, Vector3 } from 'three';
import {
    greatWaveConfig,
    type WaveAshore,
    type WaveManner,
    type WaveWonder,
    waveManners,
    waveStance,
} from '../../design/greatWave';
import { waveFallConfig, waveFills } from '../../design/waveFall';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { createTsunamiMaterial, createTsunamiState, waveAir, waveShape } from '../../materials/tsunamiMaterial';
import { clamp, lerp, smoothstep } from '../../shared/math';
import { typedEntries } from '../../shared/objects';
import type { Vec2 } from '../../types/geometry';
import { FarShip } from './FarShip';
import { WaveSwimmer } from './WaveSwimmer';

/**
 * The wave on the horizon, right across it, that is always about to come. It keeps as far off however anyone walks, and its
 * water never stops climbing. It lies square to the way out to the open sea, whichever way the shore bends, so it never
 * swings round the horizon, and whoever walks along it passes it by. How near it has come, and how it then stands, is in
 * `design/greatWave.ts`.
 *
 * - It comes nearer each time it goes unseen for `unseen` seconds. While it is watched it still creeps, by less than anyone
 *   could swear to.
 * - Where none has been seen yet, it is there once someone has stood on a shore for `after` seconds, and only as they turn
 *   back from looking elsewhere.
 * - Where it `stops` (`WaveWonder`), it is stared at once it lies within `middle` of the way someone looks, in radians. After
 *   `after` seconds of that its water slows over `slows` seconds and stands, until they look elsewhere and it `resumes`.
 * - A ship lies on the sea before it (`FarShip.ts`), anew off each shore, and fares as the wave comes on.
 */
export const tsunamiConfig = {
    unseen: 3.5,
    after: 26,
    /** How far round from straight out to sea a look must be turned for none of it to be seen, in radians. */
    turnedAway: 2.3,
    stops: { middle: 0.6, after: 4.5, slows: 5, resumes: 1.6 },
} as const;

/** The most of the way to the eye its foot runs out over. */
const footShare = 0.72;

/** The points across it, and up its face, over its crest to the lip, and in the spray blown off that. */
const mesh = { across: 420, face: 30, lip: 22, spray: 6 } as const;

/** How far up its sheet each row of points lies, from 0 to 1. */
const rows: readonly number[] = (() => {
    const { crestAt, lipAt } = waveShape;
    const between = (from: number, to: number, count: number) =>
        Array.from({ length: count }, (_, index) => from + ((to - from) * index) / count);
    return [
        ...between(0, crestAt, mesh.face),
        ...between(crestAt, lipAt, mesh.lip),
        ...between(lipAt, 1, mesh.spray),
        1,
    ];
})();

/** How far its face runs out ahead of the crest `climb` of the way up it, and how high it stands there, to its height. */
const faceAt = (climb: number): Vec2 => [waveShape.runsOut * (1 - climb) ** 2.4, climb ** 1.75];

/** How many times as fast the water climbs at the crest as at the foot. */
const drawnUp = 2.2;

/**
 * A sheet of points: `x` from -1 to 1 across the wave, `y` from 0 at its foot, over its crest, to 1 in its spray. With each go
 * how the face lies there (see `createTsunamiMaterial`), and how long the way up to it is to water that climbs ever faster.
 */
const sheetGeometry = (): BufferGeometry => {
    const { across } = mesh;
    const up = rows.length - 1;
    const points = (across + 1) * (up + 1);
    const positions = new Float32Array(points * 3);
    const profiles = new Float32Array(points * 3);
    const turned = new Float32Array(points * 2);
    const indices: number[] = [];
    let travelled = 0;
    let [lastForward, lastRise] = faceAt(0);
    for (const [row, height] of rows.entries()) {
        const climb = height / waveShape.crestAt;
        const [forward, rise] = faceAt(Math.min(1, climb));
        const [run, risen] = [lastForward - forward, rise - lastRise];
        const step = climb <= 1 ? Math.hypot(run, risen) : height - rows[row - 1];
        travelled += step / lerp(1, drawnUp, Math.min(1, climb));
        [lastForward, lastRise] = [forward, rise];
        const [below, above] = [faceAt(Math.max(0, Math.min(1, climb) - 0.01)), faceAt(Math.min(1, climb + 0.01))];
        const [leans, stands] = [below[0] - above[0], above[1] - below[1]];
        const length = Math.hypot(leans, stands);
        for (let column = 0; column <= across; column++) {
            const at = row * (across + 1) + column;
            positions.set([(column / across) * 2 - 1, height, 0], at * 3);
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
 * A wave hundreds of metres high across the whole horizon that never arrives. Nobody sees it come: it is there as they
 * turn back to the sea, and a little nearer each time after.
 */
export class Tsunami {
    readonly mesh: Mesh;
    /** On the sea before it. */
    readonly ship: FarShip;
    /** What it is like off this bay. It changes only while nobody sees it. */
    manner: WaveManner = waveManners.glassy;
    /** How fast its water climbs, from 0 where it stands still to 1. */
    moves = 1;
    /** How far it has come in over the shore, from 0 where it hangs to 1 (`design/waveFall.ts`), and whether it has gone over for good. */
    fall = 0;
    isOver = false;
    /** For how much of its way in it has been coming, from 0 to 1. From when it sets out no stare holds its water. */
    comes = 0;
    /** How far its crest has come down over the eye, from 0 to 1. */
    closes = 0;
    /**
     * As it breaks (`world/WaveFalling.ts`): how far through that it is, how far its crest is thrown and how far inland of the eye
     * it lands. Where it `isPassing`, all of it sinks down short of the eye.
     */
    breaking = { broken: 0, thrown: 0, lands: 0, isPassing: false };
    /** Whether the weather hides all of it, however near it is. */
    isLostInFog = false;
    /** How squarely the eye looks out to it: the cosine of how far round from it. */
    facing = 0;
    private wonder?: WaveWonder;
    private readonly swimmer = new WaveSwimmer();
    /** Seconds it has been stared at without a break. */
    private stared = 0;
    private readonly state = createTsunamiState();
    /** Seconds on a shore, and seconds since the sea was last in sight. */
    private ashore = 0;
    private unseen = 0;
    private hasCome = false;
    /** Whether anyone has looked out to sea since it was last put away: until then it may stand anywhere. */
    private isWatched = false;
    private readonly ahead = new Vector3();

    /** `way` is the way out to the open sea, a unit vector, and `near` how near the wave had come when last seen. */
    constructor(
        scene: Scene,
        private readonly shared: SharedUniforms,
        layer: number,
        private readonly way: Vec2,
        public near: number,
    ) {
        this.state.way.value.set(...way);
        shared.u_greatWave.value.set(...way, 0);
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

    /** Whether there is a wave yet, in sight or not. */
    get hasRisen(): boolean {
        return this.near >= greatWaveConfig.stances[0].at;
    }

    /** Puts it away where there is no sea in view. On the next shore it may have come on. */
    hide(): void {
        this.mesh.visible = false;
        this.shared.u_greatWave.value.z = 0;
        this.ship.hide();
        this.isWatched = false;
        this.stared = 0;
        this.moves = 1;
        this.swimmer.leave();
    }

    /**
     * Stands it out to sea from the eye at `level`, no nearer than the `span` of the bay the eye is by lets it come, and as
     * that bay has it.
     */
    update(deltaSeconds: number, camera: Camera, level: number, { span, manner, wonder, ship }: WaveAshore): void {
        if (this.isOver) {
            this.hide();
            return;
        }
        const [least, most] = span;
        const { unseen, after, turnedAway } = tsunamiConfig;
        const { comes, creeps } = greatWaveConfig;
        const { u_sea, u_greatWave, u_time } = this.shared;
        const { walked } = this.state;
        const isOut = u_sea.value.z === 0 && u_sea.value.y > 0.5;
        if (isOut) this.ashore += deltaSeconds;
        camera.getWorldDirection(this.ahead);
        const [x, z] = this.way;
        const facing = (this.ahead.x * x + this.ahead.z * z) / (Math.hypot(this.ahead.x, this.ahead.z) || 1);
        this.facing = facing;
        this.isLostInFog = this.shared.u_weatherAir.value.w >= waveAir.hiddenIn;
        const isHidden = this.isLostInFog;
        const isUnseen = !isOut || isHidden || facing < Math.cos(turnedAway);
        walked.value = camera.position.z * x - camera.position.x * z;
        const { hasRisen } = this;
        if (isUnseen || !this.isWatched) {
            this.near = Math.max(this.near, least);
            this.manner = waveManners[manner];
            this.wonder = this.near >= greatWaveConfig.wonderFrom ? wonder : undefined;
            this.ship.fare(this.near, ship);
        }
        // Nobody has seen yet where the ship lies.
        if (!hasRisen || !this.isWatched) this.ship.layOff(camera);
        this.unseen = isUnseen ? this.unseen + deltaSeconds : 0;
        if (!isUnseen) {
            this.hasCome = false;
            this.isWatched = true;
            if (hasRisen) this.come(creeps * this.moves * deltaSeconds, most);
        } else if (this.ashore > after && this.unseen > unseen && !this.hasCome) {
            this.come(comes, most);
            this.hasCome = true;
        }
        this.stop(deltaSeconds, isUnseen ? -1 : facing);
        this.swim(deltaSeconds, isUnseen);
        this.stand();
        const isSpent = this.breaking.isPassing && this.breaking.broken === 1;
        this.mesh.visible = isOut && !isHidden && this.hasRisen && !isSpent;
        u_greatWave.value.z = this.mesh.visible ? smoothstep(0.5, 1, u_sea.value.y) : 0;
        this.ship.update(camera, level, u_time.value, this.mesh.visible);
        this.mesh.position.set(camera.position.x, level, camera.position.z);
        this.mesh.updateMatrixWorld();
    }

    /** Brings it `by` nearer, but never past `most`, nor back to it. */
    private come(by: number, most: number): void {
        this.near = Math.max(this.near, Math.min(most, this.near + by));
    }

    /** Slows its water to a stand under a stare, where it does that, and lets it climb again as they look away. */
    private stop(deltaSeconds: number, facing: number): void {
        const { middle, after, slows, resumes } = tsunamiConfig.stops;
        this.stared =
            this.wonder === 'stops' && this.comes === 0 && facing > Math.cos(middle) ? this.stared + deltaSeconds : 0;
        const by = this.stared > after ? -deltaSeconds / slows : deltaSeconds / resumes;
        this.moves = clamp(this.moves + by, 0, 1);
        this.state.time.value +=
            deltaSeconds * smoothstep(0, 1, this.moves) * lerp(1, waveFallConfig.hastens, this.comes);
    }

    /** Has something swim in it, where that is what is wrong with it. */
    private swim(deltaSeconds: number, isUnseen: boolean): void {
        const { swimmer, state } = this;
        if (this.wonder === 'swims') swimmer.update(deltaSeconds, state.walked.value);
        else if (isUnseen) swimmer.leave();
        state.swimmer.value.set(swimmer.along, swimmer.up, swimmer.heading, swimmer.shows);
    }

    private stand(): void {
        const stance = waveStance(this.near);
        if (!stance) return;

        const { height, away, apron, leans, veiled, look, closes, thrown, lands, least, spills, boils } = this.state;
        const { over, shut, look: near } = waveFallConfig;
        const { fall, breaking } = this;
        const { broken, isPassing } = breaking;
        // As it is seen, twice as near is as big a step from far off as from close by.
        const cameTo = stance.away * (over.away / stance.away) ** fall;
        const comesTo = lerp(cameTo, shut.away, isPassing ? 0 : broken);
        // It fills more and more of the view, and its crest stays in sight over it until that is thrown.
        const tall = cameTo * waveFills((stance.height * this.manner.tall) / stance.away, fall);
        boils.value = smoothstep(0, 0.45, this.comes);
        for (const [name, uniform] of typedEntries(look)) if (uniform) uniform.value = this.manner.look[name];
        // It darkens, and comes out of the haze, all the way in.
        const looms = Math.max(fall, smoothstep(0.12, 0.8, this.comes));
        look.shade.value *= lerp(1, near.shade, looms);
        look.glow.value = lerp(look.glow.value, near.glow, fall ** 2);
        closes.value = this.closes;
        thrown.value = breaking.thrown;
        lands.value = breaking.lands;
        least.value = shut.hangs;
        spills.value = isPassing ? smoothstep(0.62, 1, broken) : 0;
        height.value = tall;
        away.value = comesTo;
        // Its foot never reaches the eye, so it stands the steeper the nearer it is.
        apron.value = Math.min(stance.apron / this.manner.tall, (comesTo * footShare) / (waveShape.runsOut * tall));
        leans.value = lerp(stance.leans, over.leans, fall ** 2);
        veiled.value.set(lerp(stance.veiled.crest, over.veiled, looms), lerp(stance.veiled.foot, over.veiled, looms));
    }
}
