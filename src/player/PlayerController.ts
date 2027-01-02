import { type PerspectiveCamera, Vector2, Vector3 } from 'three';
import { type Quake, stillGround } from '../design/quake';
import { worldConfig } from '../design/worldConfig';
import { lerp2 } from '../shared/geometry';
import { clamp, dampFactor, lerp } from '../shared/math';
import type { Effort, Gait } from '../types/gait';
import type { Vec2, Vec3 } from '../types/geometry';
import type { FootstepSurface } from '../types/world';
import { alongEdge, longestStep, type WorldPhysics } from '../world/WorldPhysics';
import { bentTo, lowestOnFoot, neckConfig } from './neck';
import type { MovementIntent, PlayerInput } from './PlayerInput';
import { isLedge, PoolClimb, wayOut } from './PoolClimb';
import { Stamina } from './Stamina';
import { paceOn, slopeFelt } from './slopes';
import { WetFeet } from './WetFeet';
import {
    abyssDraw,
    abyssPace,
    dragDepth,
    heldPace,
    holdOfWater,
    sinkingSpeed,
    wadingAcceleration,
    wadingPace,
    wadingSurge,
} from './wading';

const movement = {
    walkSpeed: 1.45,
    jogSpeed: 2.3,
    sprintSpeed: 3.3,
    /** The sprint of a body with hardly any strength left (see `Stamina`). */
    tiredSprintSpeed: 2.4,
    radius: 0.3,
    lookRadiansPerPixel: 0.0022,
    gravity: 9.8,
    strideMeters: 0.75,
    /** How much longer the stride is at a full sprint, so that the feet do not patter. */
    sprintingStride: 1.52,
    /** How hard a foot lands at a walk, as a share of how hard it does at a full sprint. */
    walkingLanding: 0.71,
    /** How much higher or lower the floor may be where the body steps back from a door, in metres: never up or down a stair. */
    givesWayLevel: 0.06,
    /** How far ahead a wading body looks for the way along an edge it cannot step onto, in metres. */
    keepsOff: 0.1,
    /** Coming to a stop, a foot lifted further than this share of a stride is set down beside the other, this quick. */
    footLifted: 0.12,
    settlingRadiansPerSecond: 7,
    /** How much harder a foot lands for each metre it has come down since the last one, and softer climbing. */
    landing: { perMeter: 0.8, softest: 0.9, hardest: 1.2 },
    /** Run out of strength, how far the body stoops to catch its breath, in metres, and how far the head hangs, in radians. */
    stoop: { drop: 0.12, nod: 0.1 },
    bobHeight: 0.045,
    bobSway: 0.02,
    /** How far each foot lands from the middle of the body, sideways and ahead. */
    footSpread: 0.13,
    footReach: 0.22,
    /** Crouched: the speed factor, and how much softer a step lands. */
    crouchFactor: 0.48,
    crouchSoftening: 0.5,
    /**
     * How the body ducks and rises, as a spring: how quick (radians a second) and how damped. Ducking, the knees
     * give a little past the crouch before they hold; rising, the body straightens without bobbing past upright.
     */
    ducking: { quickness: 15, damping: 0.7 },
    rising: { quickness: 12, damping: 1 },
    /** Crouched, how far forward the head leans over the knees, in metres. */
    crouchLean: 0.07,
    /** How far the head nods with the body ducking or rising, in radians for each unit of crouch a second. */
    duckNod: 0.01,
    /** How far the head rolls from side to side with each stride, upright and crouched, in radians. */
    strideRoll: 0.004,
    crouchedStrideRoll: 0.009,
    /** Hurt, how far the head sinks and rolls each time the bad leg takes the weight, and how much softer it treads. */
    limpDip: 0.055,
    limpRoll: 0.016,
    limpSoftening: 0.45,
    /** How far ahead a ceiling too low to walk under upright is noticed. */
    lowAhead: 0.55,
    /** How much a slide's polish holds back whoever slides down it, and the fastest they go. */
    slideFriction: 0.2,
    slideSpeed: 7,
    /**
     * The hop off a pool's edge into the water: how fast it leaves the ground, the least it carries the body
     * forward, the headroom it needs, and how hard the knees give as the feet find the floor.
     */
    hop: { lift: 1.9, forward: 1.5, headroom: 0.25, kneesGive: 4, kneesGiveMost: 7 },
    /** How far to either side of the body a pool's steps are felt for, about a tread. */
    stepsReach: 0.36,
    /** Wading waist-deep: how much shorter the stride is, and how the body leans into it and rolls, in radians. */
    wadingStride: 0.75,
    wadingLean: 0.03,
    wadingRoll: 0.012,
} as const;

const { crouch } = worldConfig;
/** How soon a current takes hold of whoever wades into it, or lets go: a share of the way a second. */
const currentTakesHold = 0.8;

/** How far `speed` lies from a walk, at 0, to a full sprint, at 1. */
const hasteAt = (speed: number): number => {
    const { walkSpeed, sprintSpeed } = movement;
    return clamp((speed - walkSpeed) / (sprintSpeed - walkSpeed), 0, 1);
};

/** How long a stride on dry ground is, in metres, at `speed`. */
const strideAt = (speed: number): number => {
    const { strideMeters, sprintingStride } = movement;
    return strideMeters * lerp(1, sprintingStride, hasteAt(speed));
};

/** How hard a foot lands at `speed`, from 0 to 1. */
const landingAt = (speed: number): number => {
    const { walkSpeed, walkingLanding } = movement;
    return speed < walkSpeed ? (walkingLanding * speed) / walkSpeed : lerp(walkingLanding, 1, hasteAt(speed));
};

/** Radians the view turns for each pixel the mouse moves. */
export const lookRadiansPerPixel = movement.lookRadiansPerPixel;

/**
 * A footfall: where the foot came down, how hard, how deep in water (0 on dry floors), and how wet the foot is,
 * from 0 (dry) to about 1 (just out of the water).
 */
export type FootstepEvent = {
    surface: FootstepSurface;
    intensity: number;
    position: Vec2;
    waterDepth: number;
    wetness: number;
};

/**
 * The feet breaking the water's surface: going in, with how hard they hit it, or climbing out, where that surface
 * stands.
 */
export type WaterCrossing = { entering: boolean; strength: number; position: Vec2; surface: number };

/** First-person walking: smoothed movement, collisions, stepping in and out of pools and head bob. */
export class PlayerController {
    /** Feet position, in world metres. */
    readonly position = new Vector3();
    yaw = 0;
    pitch = 0;
    /** How far the ground under it shakes the eye now, along x, y and z, in metres (`tremor.ts`). */
    readonly tremor = new Vector3();
    /** How far the ground throws the head, and what it leaves of anyone's pace (`design/quake.ts`). */
    quake: Pick<Quake, 'nods' | 'rolls' | 'pace'> = stillGround;
    /** The way out over the abyss, a unit vector along `x` and `z`, once the water there has let go of the body and it falls. */
    drawnOut?: Vec2;
    onFootstep?: (event: FootstepEvent) => void;
    onWaterCrossing?: (event: WaterCrossing) => void;
    /** The strength to run: tired, the body goes slower, and spent, it stands until it has caught its breath. */
    readonly stamina = new Stamina();
    private readonly velocity = new Vector2();
    /** How the current draws at the body by now, in metres a second. */
    private readonly pull = new Vector2();
    private fallSpeed = 0;
    /** Whether they are over a crack in the ground, or down in it, whose sides nobody climbs. */
    private inCrack = false;
    private stridePhase = 0;
    /** What the legs do now. */
    private legs: Effort = 'still';
    /** How steep the ground is the way the body goes, as the legs feel it (`slopes.ts`). */
    private climbs = 0;
    /** Whether the player asks the body to go somewhere, and it can. */
    private walking = false;
    /** Metres a second the body gets over the floor, whatever it pushes against: a wall holds the feet still. */
    private pace = 0;
    /** World height of the last footfall. */
    private lastFootfall = 0;
    /** How far the body stoops, out of strength, from 0 to 1. */
    private stoop = 0;
    private standingInWater = false;
    /** Whether the body pushes on into the abyss and the water holds it back. */
    private heldAtLip = false;
    private readonly wetFeet = new WetFeet();
    /** How far down the body is, from 0 (upright) to 1 (crouched). */
    private duck = 0;
    /** How far down the head is, as `duck` but free to sink past the crouch as the knees give. */
    private duckEye = 0;
    /** How fast the head ducks, in units of crouch a second: rising below 0. */
    private duckSpeed = 0;
    /** Whether a ceiling just ahead stops the body upright but not crouched. */
    private lowCeilingAhead = false;
    /** Whether something overhead keeps the body crouched though the player has asked to stand. */
    private heldDown = false;
    /** World height of the surface of the water underfoot, or of the pools of the floor stood on. */
    private waterSurface: number = worldConfig.waterLevel;
    /** On a slide, how far it falls for each metre along `x` and `z`; nothing on a floor that can be stood on. */
    private slope?: Vec2;
    /** The way into a pool from its edge: in the air, then sinking until the feet find the floor. */
    private plunge?: 'airborne' | 'sinking';
    /** Climbing out of a pool over its edge; the player only looks round until it is done. */
    private climb?: PoolClimb;

    constructor(
        private readonly camera: PerspectiveCamera,
        private readonly input: PlayerInput,
        private readonly physics: WorldPhysics,
        /** What the ground is made of under a point, for feet at `feet`. */
        private readonly surfaceAt: (position: Vec2, feet: number) => FootstepSurface,
    ) {}

    /** Whether the eyes are below the surface of the water the player wades in; dry floors below it do not count. */
    get isUnderwater(): boolean {
        return this.standingInWater && this.camera.position.y < this.waterSurface;
    }

    get inWater(): boolean {
        return this.standingInWater;
    }

    /** Whether the player pushes on over the lip of the abyss, against the water that holds them there. */
    get pushesAtLip(): boolean {
        return this.heldAtLip;
    }

    /** How far the feet are below the water's surface, 0 out of the water. */
    get waterDepth(): number {
        return this.standingInWater ? Math.max(0, this.waterSurface - this.position.y) : 0;
    }

    /** How wet the feet are, from 0 (dry) to about 1 just out of the water: steps sound wet until they dry. */
    get feetWetness(): number {
        return this.wetFeet.wetness;
    }

    /** How far down the body is, from 0 (upright) to 1 (crouched). */
    get crouching(): number {
        return this.duck;
    }

    /** Whether the player walks upright towards a ceiling they could pass only crouched. */
    get facesLowCeiling(): boolean {
        return this.lowCeilingAhead;
    }

    /** How tall the body stands now, between upright and crouched. */
    private get bodyHeight(): number {
        return lerp(worldConfig.bodyHeight, crouch.bodyHeight, this.duck);
    }

    /** Horizontal velocity in metres a second along `x` and `z`. */
    get planarVelocity(): Vec2 {
        return [this.velocity.x, this.velocity.y];
    }

    /** How high over their feet the eyes are held, crouched or upright. */
    get eyeHeight(): number {
        return lerp(worldConfig.eyeHeight, crouch.eyeHeight, this.duckEye);
    }

    get speed(): number {
        return this.velocity.length();
    }

    /** What the body does with its legs, whatever it is asked: out of strength it does not run, nor held by a wall. */
    get effort(): Effort {
        return this.legs;
    }

    /** Walking phase in radians: a footfall each time it passes a multiple of pi, a leg swinging through between. */
    get stride(): number {
        return this.stridePhase;
    }

    teleport([x, y, z]: Vec3, yaw: number, pitch = 0): void {
        this.position.set(x, y, z);
        this.yaw = yaw;
        this.pitch = pitch;
        this.velocity.set(0, 0);
        this.pace = 0;
        this.legs = 'still';
        this.climbs = 0;
        this.lastFootfall = y;
        this.fallSpeed = 0;
        this.plunge = undefined;
        this.climb = undefined;
        this.drawnOut = undefined;
        this.updateCamera(0);
    }

    /** Stands the body somewhere just like where it is, `turned` by so much about the vertical, without breaking its stride. */
    carry([x, y, z]: Vec3, turned: number): void {
        this.lastFootfall += y - this.position.y;
        this.position.set(x, y, z);
        this.yaw += turned;
        // A turn of the yaw runs the other way from a turn of the plane `velocity` is in.
        this.velocity.rotateAround(new Vector2(), -turned);
        this.updateCamera(0);
    }

    update(deltaSeconds: number): void {
        this.look(deltaSeconds);
        if (this.climb) this.climbOut(this.climb, deltaSeconds);
        else {
            const from = this.position.clone();
            this.walk(deltaSeconds);
            this.followFloor(deltaSeconds);
            this.feelSlope(from);
        }
        this.updateCamera(deltaSeconds);
    }

    /**
     * Steps back `[x, z]` metres from a door opening on the body, where the floor there is dry and as high, and nothing
     * stands on it. Returns whether it did.
     */
    giveWay([dx, dz]: Vec2): boolean {
        const { x, y, z } = this.position;
        const to: Vec2 = [x + dx, z + dz];
        const floor = this.physics.floorAt(to, y);
        if (this.climb || this.plunge || floor.water || Math.abs(floor.height - y) > movement.givesWayLevel)
            return false;
        if (this.physics.isAnyBlocked([to], y, this.bodyHeight, movement.radius - 0.02)) return false;

        this.position.x += dx;
        this.position.z += dz;
        return true;
    }

    private look(deltaSeconds: number): void {
        const [dx, dy] = this.input.consumeLook();
        this.yaw -= dx * movement.lookRadiansPerPixel;
        const tilt = -dy * movement.lookRadiansPerPixel;
        const lowest = -this.lowestLook;
        this.pitch =
            tilt < 0 ? bentTo(this.pitch, tilt, [lowest, neckConfig.up]) : Math.min(this.pitch + tilt, neckConfig.up);
        if (this.pitch < lowest) this.pitch = lerp(this.pitch, lowest, dampFactor(neckConfig.comesUp, deltaSeconds));
    }

    /** How far below the horizon the head bends where the body is now: furthest standing still over an open drop, or falling down one. */
    private get lowestLook(): number {
        const onFoot = lowestOnFoot(this.camera.fov);
        // The drop is felt for only once the head is down far enough for it to matter.
        if (this.drawnOut) return neckConfig.overDrop;
        if (this.pitch > neckConfig.heavyFrom - onFoot || this.walking) return onFoot;

        return this.standsOverDrop ? Math.max(neckConfig.overDrop, onFoot) : onFoot;
    }

    /** Whether the ground falls away just ahead, with no rail or wall before it. */
    private get standsOverDrop(): boolean {
        const { x, y, z } = this.position;
        const { ahead, deep, feels } = neckConfig.drop;
        const over: Vec2 = [x - Math.sin(this.yaw) * ahead, z - Math.cos(this.yaw) * ahead];
        return (
            y - this.physics.floorAt(over, y).height > deep &&
            !this.physics.isAnyBlocked([lerp2([x, z], over, 0.5), over], y, this.bodyHeight, feels)
        );
    }

    /**
     * Ducks or rises towards what the player asks; breaking into a sprint stands them up. Under a ceiling too
     * low to stand they stay down until there is room.
     */
    private crouchTowards(intent: MovementIntent, deltaSeconds: number): void {
        const moving = intent.forward !== 0 || intent.strafe !== 0;
        const sprints = intent.gait === 'sprinting' && moving;
        if (sprints && intent.crouching) this.input.standUp();
        const wanted = intent.crouching && !sprints;
        const position: Vec2 = [this.position.x, this.position.z];
        this.heldDown =
            !wanted && this.duck > 0 && !this.physics.hasHeadroom(position, movement.radius, this.position.y);
        const target = wanted || this.heldDown ? 1 : 0;
        const { quickness, damping } = target > this.duckEye ? movement.ducking : movement.rising;
        // In short steps, so that a slow frame cannot throw the spring.
        const steps = Math.ceil(deltaSeconds * 120);
        for (let i = 0; i < steps; i++) {
            const pull = quickness * quickness * (target - this.duckEye) - 2 * damping * quickness * this.duckSpeed;
            this.duckSpeed += (pull * deltaSeconds) / steps;
            this.duckEye += (this.duckSpeed * deltaSeconds) / steps;
        }
        if (Math.abs(target - this.duckEye) < 1e-3 && Math.abs(this.duckSpeed) < 1e-2) {
            this.duckEye = target;
            this.duckSpeed = 0;
        }
        this.duck = clamp(this.duckEye, 0, 1);
    }

    /** Whether, upright, the body walks into a ceiling just ahead that it could pass crouched. */
    private noticeLowCeiling(intent: MovementIntent): void {
        const { x, y, z } = this.position;
        if (this.duck > 0.5 || intent.forward <= 0) {
            this.lowCeilingAhead = false;
            return;
        }
        const ahead: Vec2 = [x - Math.sin(this.yaw) * movement.lowAhead, z - Math.cos(this.yaw) * movement.lowAhead];
        this.lowCeilingAhead =
            this.physics.isAnyBlocked([ahead], y, worldConfig.bodyHeight, movement.radius) &&
            !this.physics.isAnyBlocked([ahead], y, crouch.bodyHeight, movement.radius);
    }

    private walk(deltaSeconds: number): void {
        const asked = this.input.movement();
        // Spent, the body stands however the player asks it to go on.
        const intent = this.stamina.spent ? { ...asked, forward: 0, strafe: 0 } : asked;
        this.crouchTowards(intent, deltaSeconds);
        this.noticeLowCeiling(intent);
        const gait = this.duck < 0.5 ? this.stamina.gaitFor(intent.gait) : 'walking';
        const moving = intent.forward !== 0 || intent.strafe !== 0;
        this.walking = moving;
        this.legs = this.effortOf(moving ? gait : 'walking');
        this.stamina.update(this.legs, deltaSeconds, this.climbs);
        const upright = this.speedAt(gait) * paceOn(this.climbs, gait);
        const sin = Math.sin(this.yaw);
        const cos = Math.cos(this.yaw);
        const wish = new Vector2(
            -sin * intent.forward + cos * intent.strafe,
            -cos * intent.forward - sin * intent.strafe,
        );
        if (wish.lengthSq() > 1) wish.normalize();
        if (this.drawnOut) {
            this.fallFrom(this.drawnOut, wish, deltaSeconds);
            return;
        }
        if (moving && this.takeHoldOfEdge(wish.clone().normalize())) return;

        const depth = this.waterDepth;
        const onSteps = depth > 0 && moving && this.isOnPoolSteps(wish);
        const { x, y, z } = this.position;
        const drag = dragDepth(depth, this.surfaceAt([x, z], y) === 'mud');
        const left = depth > 0 ? abyssPace(depth, this.depthAhead(wish), this.physics.brink) : 1;
        this.heldAtLip = moving && left < heldPace;
        const pace = wadingPace(drag, onSteps) * wadingSurge(drag, this.stridePhase) * left;
        const speed = upright * this.quake.pace * lerp(1, movement.crouchFactor, this.duck) * pace;
        if (this.slope) this.slideDown(this.slope, deltaSeconds);
        else if (this.plunge !== 'airborne')
            this.velocity.lerp(
                wish.multiplyScalar(speed).add(this.pullOfWater(depth, deltaSeconds)),
                dampFactor(wadingAcceleration(drag, onSteps), deltaSeconds),
            );
        this.advance(deltaSeconds);
    }

    /**
     * What the current of the water does to a body wading in it; one that crouches has dug its feet in. It takes hold little by
     * little, so that nobody is snatched at who wades out of a quiet room into one that runs.
     */
    private pullOfWater(depth: number, deltaSeconds: number): Vector2 {
        if (depth <= 0) return this.pull.set(0, 0).clone();

        const { x, z } = this.position;
        this.pull.lerp(new Vector2(...this.physics.currentAt([x, z])), dampFactor(currentTakesHold, deltaSeconds));
        return this.pull.clone().multiplyScalar(1 - this.duck);
    }

    /** Drawn out over the abyss, the body goes where the water takes it, and hardly where it is asked to. */
    private fallFrom([x, z]: Vec2, wish: Vector2, deltaSeconds: number): void {
        const { outward, steers, gathers } = abyssDraw;
        this.heldAtLip = false;
        this.velocity.lerp(
            wish.multiplyScalar(steers).add(new Vector2(x, z).multiplyScalar(outward)),
            dampFactor(gathers, deltaSeconds),
        );
        this.advance(deltaSeconds);
    }

    /** How fast an upright body goes on level ground at `gait`, with the strength it has left. */
    private speedAt(gait: Gait): number {
        const { walkSpeed, jogSpeed, tiredSprintSpeed, sprintSpeed } = movement;
        if (gait === 'sprinting') return lerp(tiredSprintSpeed, sprintSpeed, this.stamina.vigour);

        return gait === 'jogging' ? lerp(walkSpeed, jogSpeed, this.stamina.ease) : walkSpeed;
    }

    /** What a body asked for `gait` does with its legs: carried down a slide or held by a wall, it does not run. */
    private effortOf(gait: Gait): Effort {
        if (gait !== 'walking' && !this.slope && !this.plunge && !this.isHeld) return gait;

        return this.pace > 0.3 ? 'walking' : 'still';
    }

    /** Has the legs feel how steep the way from `from` was. In water it is the water that sets the pace, and a slide carries them. */
    private feelSlope(from: Vector3): void {
        const { x, y, z } = this.position;
        const isAfoot = this.waterDepth <= 0 && !this.slope && !this.plunge && !this.climb;
        this.climbs = isAfoot ? slopeFelt(this.climbs, Math.hypot(x - from.x, z - from.z), y - from.y) : 0;
    }

    /** Whether something the body pushes against keeps it where it is. */
    private get isHeld(): boolean {
        return this.speed > 0.3 && this.pace < 0.2 * this.speed;
    }

    /** How deep the water a body in it is in stands a stride along `wish`. */
    private depthAhead(wish: Vector2): number {
        const { x, y, z } = this.position;
        return this.waterSurface - this.physics.floorAt([x + wish.x, z + wish.y], y).height;
    }

    /** Moves the body by its velocity, out of whatever stops it and, wading, along the walls of the pool. */
    private advance(deltaSeconds: number): void {
        const from: Vec2 = [this.position.x, this.position.z];
        const step = this.velocity.clone().multiplyScalar(deltaSeconds);
        const substeps = Math.max(1, Math.ceil(step.length() / longestStep));
        for (let i = 0; i < substeps; i++) {
            const next = this.keepOffLedges([step.x / substeps, step.y / substeps]);
            const at: Vec3 = [this.position.x, this.position.y, this.position.z];
            const [x, z] = this.physics.walkCircle(at, next, movement.radius, this.bodyHeight);
            this.position.x = x;
            this.position.z = z;
        }
        if (deltaSeconds <= 0) return;

        const covered = Math.hypot(this.position.x - from[0], this.position.z - from[1]) / deltaSeconds;
        this.pace = lerp(this.pace, Math.min(covered, this.speed), dampFactor(25, deltaSeconds));
    }

    /** Where a move by `[dx, dz]` leads: wading, no further than an edge that must be climbed, but along it. */
    private keepOffLedges([dx, dz]: Vec2): Vec2 {
        const { x, y, z } = this.position;
        const next: Vec2 = [x + dx, z + dz];
        if (this.waterDepth <= 0) return next;

        const isOpen = (way: Vec2) => !isLedge(this.physics, way, y);
        return isOpen(next) ? next : (alongEdge([x, z], next, movement.keepsOff, isOpen).find(isOpen) ?? [x, z]);
    }

    /** Whether the floor a tread ahead of or behind a body going `wish` steps up or down, as a pool's steps do. */
    private isOnPoolSteps(wish: Vector2): boolean {
        const { x, y, z } = this.position;
        const { height } = this.physics.floorAt([x, z], y);
        const reach = movement.stepsReach / Math.max(wish.length(), 1e-6);
        return [reach, -reach].some((along) => {
            const rise = Math.abs(this.physics.floorAt([x + wish.x * along, z + wish.y * along], y).height - height);
            return rise > 0.1 && rise <= worldConfig.maximumStep;
        });
    }

    /** Starts climbing out when a body standing in water pushes towards `wish` (of length 1) at the pool's edge. */
    private takeHoldOfEdge(wish: Vector2): boolean {
        if (this.waterDepth <= 0 || this.plunge || this.inCrack) return false;

        const from: Vec3 = [this.position.x, this.position.y, this.position.z];
        const body = { surface: this.waterSurface, radius: movement.radius };
        const landing = wayOut(this.physics, from, [wish.x, wish.y], body);
        if (!landing) return false;

        this.climb = new PoolClimb(from, landing, this.waterSurface);
        this.velocity.set(0, 0);
        this.pace = 0;
        this.fallSpeed = 0;
        // The legs kick off through the water.
        this.onFootstep?.({
            surface: 'water',
            intensity: 0.6,
            position: [from[0], from[2]],
            waterDepth: this.waterDepth,
            wetness: this.wetFeet.wetness,
        });
        return true;
    }

    /** Heaves the body on over the pool's edge, the water running off it. */
    private climbOut(climb: PoolClimb, deltaSeconds: number): void {
        this.legs = 'walking';
        this.stamina.update(this.legs, deltaSeconds);
        const wasWet = this.waterDepth > 0;
        const landed = climb.advance(deltaSeconds);
        this.position.set(...climb.pose.position);
        this.wetFeet.update(this.waterDepth, deltaSeconds);
        this.noticeWaterCrossing(wasWet, 0);
        const { landing } = climb;
        if (landed && landing[1] > this.waterSurface)
            this.onFootstep?.({
                surface: this.surfaceAt([landing[0], landing[2]], landing[1]),
                intensity: 0.45,
                position: [landing[0], landing[2]],
                waterDepth: 0,
                wetness: this.wetFeet.step(false),
            });
        if (!climb.done) return;

        this.climb = undefined;
        // Under a ceiling too low to stand up in, the body stays down.
        const headroom = this.physics.hasHeadroom([landing[0], landing[2]], movement.radius, landing[1]);
        if (!headroom) this.duck = this.duckEye = 1;
    }

    /**
     * Carried down a slide by its slope, whatever the player asks: gravity pulls along it, the polish holds a
     * little back, and the body keeps to the slide's line.
     */
    private slideDown([dx, dz]: Vec2, deltaSeconds: number): void {
        const grade = Math.hypot(dx, dz);
        if (grade < 1e-4) return;
        const angle = Math.atan(grade);
        const pull = movement.gravity * (Math.sin(angle) - movement.slideFriction * Math.cos(angle));
        const [ux, uz] = [dx / grade, dz / grade];
        const along = this.velocity.x * ux + this.velocity.y * uz;
        const speed = clamp(Math.max(along, 0) + pull * deltaSeconds, 0, movement.slideSpeed);
        this.velocity.set(ux * speed, uz * speed);
    }

    /**
     * Hops off a pool's edge when the feet leave it for water too far down to step into: up a little and forward,
     * less so crouched, and only down under a low ceiling.
     */
    private hopIn(): void {
        const { lift, forward, headroom } = movement.hop;
        const { x, y, z } = this.position;
        this.plunge = 'airborne';
        this.velocity.setLength(Math.max(this.speed, forward * (1 - 0.5 * this.duck)));
        const clear = this.physics.hasHeadroom([x, z], movement.radius, y + headroom);
        this.fallSpeed = clear ? -lift * (1 - 0.6 * this.duck) : 0;
    }

    /** Drops into pools, sinking to their floor, and follows steps up and down smoothly; a slide holds the feet. */
    private followFloor(deltaSeconds: number): void {
        const wasWet = this.waterDepth > 0;
        const wasSupported = !this.standingInWater && !this.slope && this.fallSpeed < 1.5;
        const floor = this.physics.floorAt([this.position.x, this.position.z], this.position.y);
        this.standingInWater = floor.water;
        this.waterSurface = floor.surface;
        this.inCrack = !!floor.sunk;
        this.slope = floor.downhill;
        const drop = this.position.y - floor.height;
        if (floor.water && !this.slope && wasSupported && !this.plunge)
            if (drop > worldConfig.maximumStep && this.speed > 0.2) this.hopIn();
        let impact = 0;
        if (this.slope) {
            this.fallSpeed = 0;
            this.position.y = floor.height;
        } else if (drop > 0) {
            this.fallSpeed = sinkingSpeed(
                this.fallSpeed,
                this.waterDepth,
                movement.gravity,
                deltaSeconds,
                !!this.drawnOut,
            );
            impact = this.fallSpeed;
            this.position.y = Math.max(floor.height, this.position.y - this.fallSpeed * deltaSeconds);
        } else {
            this.fallSpeed = 0;
            this.position.y -= drop * dampFactor(10, deltaSeconds);
        }
        this.wetFeet.update(this.waterDepth, deltaSeconds);
        // Let down by a leg still on the step above, the foot goes in softly.
        this.noticeWaterCrossing(wasWet, drop > worldConfig.maximumStep ? impact : impact * 0.4);
        this.followPlunge(floor.height, impact);
    }

    /** Follows a hop into the water, and down until the feet find the floor and the knees give. */
    private followPlunge(floorHeight: number, impact: number): void {
        if (!this.plunge) return;

        if (this.waterDepth > 0) this.plunge = 'sinking';
        if (this.position.y > floorHeight) return;

        this.plunge = undefined;
        this.duckSpeed += Math.min(impact * movement.hop.kneesGive, movement.hop.kneesGiveMost);
    }

    /** Reports the feet going into the water, hitting it at `impact` metres a second, or coming out of it. */
    private noticeWaterCrossing(wasWet: boolean, impact: number): void {
        const isWet = this.waterDepth > 0;
        if (isWet === wasWet) return;

        this.onWaterCrossing?.({
            entering: isWet,
            strength: clamp(0.3 + impact * 0.35 + this.speed * 0.2, 0.3, 1.5),
            position: [this.position.x, this.position.z],
            surface: this.waterSurface,
        });
    }

    private updateCamera(deltaSeconds: number): void {
        // Sliding, falling or on the way into a pool, the feet are still.
        const afoot = !this.slope && !this.plunge && !this.climb && !this.drawnOut;
        const speed = afoot ? this.pace : 0;
        const wading = holdOfWater(this.waterDepth);
        const strideMeters = strideAt(speed) * lerp(1, movement.wadingStride, wading);
        const previousStep = Math.floor(this.stridePhase / Math.PI);
        // Come to a stop, or up against something, with a foot in the air: it is set down beside the other.
        const halted = afoot && speed < 0.3 && (!this.walking || this.isHeld);
        const settling = halted && this.stridePhase / Math.PI - previousStep > movement.footLifted;
        this.stridePhase +=
            deltaSeconds * (settling ? movement.settlingRadiansPerSecond : (speed * Math.PI) / strideMeters);
        const step = Math.floor(this.stridePhase / Math.PI);
        if (step !== previousStep && (speed > 0.3 || settling)) this.footstep(step, speed);
        // Wading, the water holds the body up and drags at the legs: less bounce, more roll from side to side.
        const bob = clamp(speed / movement.walkSpeed, 0, 1.4);
        // Crouched, the steps are short and the head low and steady, rolling a little from side to side.
        const vertical =
            (Math.abs(Math.sin(this.stridePhase)) - 0.5) *
            movement.bobHeight *
            bob *
            (1 - 0.5 * wading) *
            (1 - 0.4 * this.duck);
        const swing = Math.cos(this.stridePhase);
        const sway = swing * movement.bobSway * bob * (1 + 1.4 * wading) * (1 + 0.5 * this.duck);
        // Hurt, every other step gives way a little.
        const limp = this.stamina.hurting * bob * Math.max(0, Math.sin(this.stridePhase));
        const lean = movement.crouchLean * this.duckEye;
        this.stoop = lerp(this.stoop, this.stamina.spent ? 1 : 0, dampFactor(3, deltaSeconds));
        const roll =
            -swing *
                bob *
                (lerp(movement.strideRoll, movement.crouchedStrideRoll, this.duck) + movement.wadingRoll * wading) +
            movement.limpRoll * limp;
        // Wading, the head dips as each leg shoves through.
        const shove = movement.wadingLean * wading * bob * (1 + 0.5 * Math.cos(this.stridePhase * 2));
        const nod = clamp(this.duckSpeed * movement.duckNod, -0.06, 0.06) + shove + movement.stoop.nod * this.stoop;
        const climbing = this.climb?.pose;
        this.camera.position.set(
            this.position.x + Math.cos(this.yaw) * sway - Math.sin(this.yaw) * lean,
            this.position.y +
                this.eyeHeight +
                vertical -
                movement.limpDip * limp -
                movement.stoop.drop * this.stoop -
                (climbing?.lower ?? 0),
            this.position.z - Math.sin(this.yaw) * sway - Math.cos(this.yaw) * lean,
        );
        this.camera.position.add(this.tremor);
        this.camera.rotation.set(
            clamp(this.pitch - nod - this.quake.nods - (climbing?.nod ?? 0), -neckConfig.up, neckConfig.up),
            this.yaw,
            roll + this.quake.rolls + (climbing?.roll ?? 0),
            'YXZ',
        );
    }

    /** Reports footfall number `step`, left and right feet in turn, landing a little ahead of the body. */
    private footstep(step: number, speed: number): void {
        const side = step % 2 === 0 ? 1 : -1;
        const sin = Math.sin(this.yaw);
        const cos = Math.cos(this.yaw);
        const position: Vec2 = [
            this.position.x + cos * side * movement.footSpread - sin * movement.footReach,
            this.position.z - sin * side * movement.footSpread - cos * movement.footReach,
        ];
        const inWater = this.waterDepth > 0;
        const surface = inWater ? 'water' : this.surfaceAt([this.position.x, this.position.z], this.position.y);
        // A slow stride through deep water is as hard a one.
        const effort = inWater ? speed * Math.max(1, 0.55 / wadingPace(this.waterDepth, false)) : speed;
        const { perMeter, softest, hardest } = movement.landing;
        const fallen = this.lastFootfall - this.position.y;
        const landing = inWater ? 1 : clamp(1 + fallen * perMeter, softest, hardest);
        this.lastFootfall = this.position.y;
        this.onFootstep?.({
            surface,
            intensity:
                clamp(landingAt(effort) * landing, 0.3, 1) *
                (1 - movement.crouchSoftening * this.duck) *
                (1 - (side > 0 ? movement.limpSoftening * this.stamina.hurting : 0)),
            position,
            waterDepth: this.waterDepth,
            wetness: inWater ? this.wetFeet.wetness : this.wetFeet.step(surface === 'water'),
        });
    }
}
