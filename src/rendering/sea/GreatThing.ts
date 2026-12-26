import { type Mesh, Vector3 } from 'three';
import { type AbyssState, abyssConfig } from '../../design/abyss';
import { clamp, lerp, smoothstep } from '../../shared/math';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Gait, MakeSwimmer } from './DeepShapes';
import { jaws, leviathanGeometry } from './swimmers';

/**
 * What lives past the lip of the abyss: something `length` metres long, and `shadows` of more of its kind further down,
 * which are only ever seen before the glow (`AbyssGlow.ts`). All lengths in metres, all speeds in metres a second.
 */
const greatConfig = {
    length: 46,
    gait: { beats: 0.09, swings: 0.16, waves: 6.5, paddles: 0.24 },
    /**
     * It goes by once: out of the deep on one side, `nearest` metres past whoever stands there and a little `over` their
     * eyes, and down again on the other, `span` metres to either side and from `under` them.
     */
    passes: { speed: 3.1, nearest: 21, over: 1.5, span: 66, under: 34, curves: 20 },
    /**
     * It comes from `from` metres off, `under` metres below them, up out of the dark, its jaws opening over the last of the
     * way `gapes` radians wide, one over them and one under, until their hinge is `ends` metres off. Whoever looks away from
     * it by more than `aside` radians has it come from there.
     */
    strikes: { from: 74, under: 34, gapes: 1.1, aside: 1.05, ends: 1.6 },
    /** Of its kind, each `out` from the eye, `down` under it, going to and fro over `span` metres either side. */
    shadows: [
        { length: 118, out: 76, down: 25, span: 58, speed: 1.7, phase: 0.55 },
        { length: 46, out: 92, down: 15, span: 72, speed: -2.4, phase: 0.2 },
    ],
    /** How much light of the water it stirs lies on it as it goes by, and as it reaches them. */
    alight: { passing: 0.05, striking: 0.3 },
} as const;

/** What the abyss does with it, this frame. */
export type GreatDeed = {
    state: AbyssState;
    /** Seconds in this state, and that the player has stood at the lip. */
    seconds: number;
    stayed: number;
    fell: boolean;
    /** The way out to sea, and the way the player looks: about the vertical, and up. */
    outward: Vec2;
    yaw: number;
    pitch: number;
    /** How strongly the glow burns, from 0 to about 1. */
    glow: number;
};

/** The great thing itself, and the shadows of its kind. */
export class GreatThing {
    private readonly body: Mesh;
    private readonly shadows: Mesh[];
    /** How far along its way past the player it is, and to which side it goes; none while it does not go by. */
    private passing?: { along: number; side: 1 | -1; middle: Vector3; outward: Vec2 };
    private hasPassed = false;
    /** The way it comes from, a unit vector from the eye. */
    private from?: Vec3;
    private come = 0;
    private seconds = 0;

    constructor(swimmer: MakeSwimmer) {
        const { length, shadows } = greatConfig;
        const gait: Gait = greatConfig.gait;
        const geometry = leviathanGeometry();
        const make = (long: number, phase: number) => {
            const mesh = swimmer(geometry, long, phase, { ...gait, beats: (gait.beats * length) / long });
            mesh.userData.alight = new Vector3();
            return mesh;
        };
        this.body = make(length, 0);
        this.shadows = shadows.map(({ length: long, phase }) => make(long, phase * 9));
    }

    /** The way it comes to the player, and how far it has come from 0 to 1, while it does. */
    get coming(): { way: Vec3; come: number } | undefined {
        return this.from && { way: this.from, come: smoothstep(0, 0.5, this.come) };
    }

    hide(): void {
        this.body.visible = false;
        for (const mesh of this.shadows) mesh.visible = false;
        this.passing = undefined;
        this.hasPassed = false;
        this.from = undefined;
        this.come = 0;
    }

    /** Moves it on about `eye`. */
    update(deltaSeconds: number, eye: Vector3, deed: GreatDeed): void {
        this.seconds += deltaSeconds;
        const { state } = deed;
        if (state === 'away') {
            this.hide();
            return;
        }
        this.drift(deltaSeconds, eye, deed);
        this.body.visible = false;
        if (state === 'striking') this.strike(eye, deed);
        else if (state === 'watched') this.goBy(deltaSeconds, eye, deed);
    }

    /** The shadows go to and fro far down, seen only before the glow, and are gone from it as the great thing comes. */
    private drift(
        deltaSeconds: number,
        eye: Vector3,
        { outward: [x, z], state, seconds, fell, glow }: GreatDeed,
    ): void {
        const sunk = state === 'falling' ? smoothstep(0, 9, seconds) : Number(fell);
        greatConfig.shadows.forEach(({ out, down, span, speed, phase }, index) => {
            const mesh = this.shadows[index];
            mesh.visible = glow > 0;
            const turn = ((this.seconds * speed) / (span * 4) + phase) % 1;
            const swept = turn < 0 ? turn + 1 : turn;
            // Round a long loop, nearer one way than the other.
            const angle = swept * Math.PI * 2;
            const across = Math.sin(angle) * span;
            const away = lerp(out, out * 0.55, sunk) + Math.cos(angle) * 9;
            const deep = lerp(down, down + 30, sunk) + Math.sin(angle * 2 + index) * 4;
            mesh.position.set(eye.x + x * away - z * across, eye.y - deep, eye.z + z * away + x * across);
            const way = Math.sign(speed);
            const [ahead, aside] = [Math.cos(angle) * span * way, -Math.sin(angle) * 9 * way];
            const heading = Math.atan2(x * aside - z * ahead, z * aside + x * ahead);
            mesh.rotation.set(0, heading, Math.sin(angle + index) * 0.3, 'YXZ');
            mesh.userData.own.y = Math.sin(angle * 2 + phase * 9) * 0.13;
            const { alight } = mesh.userData;
            alight.z = clamp(alight.z + (state === 'striking' ? deltaSeconds : -deltaSeconds), 0, 1);
        });
    }

    /** Lets it go by, out past the lip, once whoever stands there has stood there long enough. */
    private goBy(deltaSeconds: number, eye: Vector3, { stayed, outward }: GreatDeed): void {
        const { speed, nearest, over, span, under, curves } = greatConfig.passes;
        if (!this.passing) {
            if (this.hasPassed || stayed < abyssConfig.passes) return;

            this.hasPassed = true;
            const side = Math.random() < 0.5 ? 1 : -1;
            this.passing = { along: -span, side, middle: eye.clone(), outward: [...outward] };
        }
        const { passing } = this;
        passing.along += speed * deltaSeconds;
        const { along, side, middle } = passing;
        if (along > span) {
            this.passing = undefined;
            return;
        }
        const [x, z] = passing.outward;
        const swung = along / span;
        const out = nearest + swung ** 2 * curves;
        const up = over - under * swung ** 2;
        const { body } = this;
        body.visible = true;
        body.position.set(middle.x - z * along * side + x * out, middle.y + up, middle.z + x * along * side + z * out);
        // Facing the way it goes: across, out and up as fast as each of them changes.
        const [outwards, upwards] = [(2 * swung * curves) / span, (-2 * swung * under) / span];
        body.rotation.set(-Math.atan(upwards), Math.atan2(-z * side + x * outwards, x * side + z * outwards), 0, 'YXZ');
        body.userData.own.y = -side * 0.08;
        body.userData.alight.set(0.16, greatConfig.alight.passing, 0);
    }

    /** It comes up out of the dark at the player, wherever they go meanwhile. */
    private strike(eye: Vector3, { seconds, fell, outward, yaw, pitch }: GreatDeed): void {
        const { from, under, gapes, aside, ends } = greatConfig.strikes;
        const { body } = this;
        const come = clamp(seconds / abyssConfig.strikes, 0, 1);
        this.come = come;
        if (!this.from) {
            // From where they look, so long as that is out over the abyss.
            const out = Math.atan2(-outward[0], -outward[1]);
            const turned = Math.atan2(Math.sin(yaw - out), Math.cos(yaw - out));
            const facing = fell ? yaw : out + clamp(turned, -aside, aside);
            const down = fell ? clamp(-pitch, 0.45, 1.2) : Math.asin(under / from);
            this.from = [-Math.sin(facing) * Math.cos(down), -Math.sin(down), -Math.cos(facing) * Math.cos(down)];
        }
        const [x, y, z] = this.from;
        // Slowly, and then not slowly at all, until its jaws are past the eye.
        const left = 1 - come ** 2.1;
        const reach = lerp(ends, from, left);
        // It rises over the lip rather than through it, and comes level with them.
        const rise = fell ? 1 : left ** 0.8;
        const at = new Vector3(x * reach, y * reach * rise, z * reach);
        const gape = gapes * smoothstep(0.55, 0.93, come);
        body.visible = true;
        // Its head thrown back by half of what its jaws are open, and their hinge on the way to the eye.
        const climbs = Math.atan2(-at.y, Math.hypot(at.x, at.z)) + gape / 2;
        body.rotation.set(-climbs, Math.atan2(-at.x, -at.z), Math.sin(come * 5) * 0.16, 'YXZ');
        const head = new Vector3(0, 0, jaws.hinge * greatConfig.length).applyEuler(body.rotation);
        body.position.copy(eye).add(at).sub(head);
        body.userData.own.y = 0;
        body.userData.alight.set(gape, greatConfig.alight.striking * smoothstep(0.1, 0.8, come), 0);
    }
}
