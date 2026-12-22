import { type PerspectiveCamera, Vector2, Vector3 } from 'three';
import { worldConfig } from '../design/worldConfig';
import { clamp, dampFactor } from '../shared/math';
import type { Vec2, Vec3 } from '../types/geometry';
import type { FootstepSurface } from '../types/world';
import type { WorldPhysics } from '../world/WorldPhysics';
import type { MovementIntent, PlayerInput } from './PlayerInput';
import { Stamina } from './Stamina';
import { WetFeet } from './WetFeet';

const movement = {
    walkSpeed: 1.55,
    runSpeed: 2.2,
    /** Speed factor while wading. */
    waterFactor: 0.55,
    accelerationPerSecond: 9,
    radius: 0.3,
    lookRadiansPerPixel: 0.0022,
    pitchLimit: 1.45,
    gravity: 9.8,
    strideMeters: 0.75,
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
    /** How far ahead a ceiling too low to walk under upright is noticed. */
    lowAhead: 0.55,
    /** How much a slide's polish holds back whoever slides down it, and the fastest they go. */
    slideFriction: 0.2,
    slideSpeed: 7,
} as const;

const { crouch } = worldConfig;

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
    onFootstep?: (event: FootstepEvent) => void;
    onWaterCrossing?: (event: WaterCrossing) => void;
    /** Breath for running: run too long without a break and the body is winded, and walks until it recovers. */
    readonly stamina = new Stamina();
    private readonly velocity = new Vector2();
    private fallSpeed = 0;
    private stridePhase = 0;
    private standingInWater = false;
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

    /** Whether something overhead keeps the player crouched though they have asked to stand. */
    get keptDown(): boolean {
        return this.heldDown;
    }

    /** How tall the body stands now, between upright and crouched. */
    private get bodyHeight(): number {
        return worldConfig.bodyHeight + (crouch.bodyHeight - worldConfig.bodyHeight) * this.duck;
    }

    /** Horizontal velocity in metres a second along `x` and `z`. */
    get planarVelocity(): Vec2 {
        return [this.velocity.x, this.velocity.y];
    }

    get speed(): number {
        return this.velocity.length();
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
        this.updateCamera(0);
    }

    update(deltaSeconds: number): void {
        this.look();
        this.walk(deltaSeconds);
        this.followFloor(deltaSeconds);
        this.updateCamera(deltaSeconds);
    }

    private look(): void {
        const [dx, dy] = this.input.consumeLook();
        this.yaw -= dx * movement.lookRadiansPerPixel;
        this.pitch = clamp(this.pitch - dy * movement.lookRadiansPerPixel, -movement.pitchLimit, movement.pitchLimit);
    }

    /**
     * Ducks or rises towards what the player asks; breaking into a run stands them up. Under a ceiling too
     * low to stand they stay down until there is room.
     */
    private crouchTowards(intent: MovementIntent, deltaSeconds: number): void {
        const moving = intent.forward !== 0 || intent.strafe !== 0;
        if (intent.running && moving && intent.crouching) this.input.standUp();
        const wanted = intent.crouching && !(intent.running && moving);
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
        // Winded, the body walks however the player asks it to run.
        const intent = this.stamina.winded ? { ...asked, running: false } : asked;
        this.crouchTowards(intent, deltaSeconds);
        this.noticeLowCeiling(intent);
        const running = intent.running && this.duck < 0.5;
        const moving = intent.forward !== 0 || intent.strafe !== 0;
        this.stamina.update(running && moving, deltaSeconds);
        const upright = running ? movement.runSpeed : movement.walkSpeed;
        const speed =
            upright * (1 + (movement.crouchFactor - 1) * this.duck) * (this.standingInWater ? movement.waterFactor : 1);
        const sin = Math.sin(this.yaw);
        const cos = Math.cos(this.yaw);
        const wish = new Vector2(
            -sin * intent.forward + cos * intent.strafe,
            -cos * intent.forward - sin * intent.strafe,
        );
        if (wish.lengthSq() > 1) wish.normalize();
        if (this.slope) this.slideDown(this.slope, deltaSeconds);
        else this.velocity.lerp(wish.multiplyScalar(speed), dampFactor(movement.accelerationPerSecond, deltaSeconds));

        const step = this.velocity.clone().multiplyScalar(deltaSeconds);
        const substeps = Math.max(1, Math.ceil(step.length() / 0.15));
        for (let i = 0; i < substeps; i++) {
            const next: Vec2 = [this.position.x + step.x / substeps, this.position.z + step.y / substeps];
            const [x, z] = this.physics.resolveCircle(next, movement.radius, this.position.y, this.bodyHeight);
            this.position.x = x;
            this.position.z = z;
        }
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

    /** Falls into pools under gravity and climbs out of them smoothly, as if up their steps; a slide holds the feet. */
    private followFloor(deltaSeconds: number): void {
        const wasWet = this.waterDepth > 0;
        const floor = this.physics.floorAt([this.position.x, this.position.z], this.position.y);
        this.standingInWater = floor.water;
        this.waterSurface = floor.surface;
        this.slope = floor.downhill;
        let impact = 0;
        if (this.slope) {
            this.fallSpeed = 0;
            this.position.y = floor.height;
        } else if (floor.height < this.position.y) {
            this.fallSpeed += movement.gravity * deltaSeconds;
            impact = this.fallSpeed;
            this.position.y = Math.max(floor.height, this.position.y - this.fallSpeed * deltaSeconds);
        } else {
            this.fallSpeed = 0;
            this.position.y += (floor.height - this.position.y) * dampFactor(10, deltaSeconds);
        }
        const isWet = this.waterDepth > 0;
        this.wetFeet.update(this.waterDepth, deltaSeconds);
        if (isWet !== wasWet) {
            this.onWaterCrossing?.({
                entering: isWet,
                strength: clamp(0.3 + impact * 0.35 + this.speed * 0.2, 0.3, 1.5),
                position: [this.position.x, this.position.z],
                surface: this.waterSurface,
            });
        }
    }

    private updateCamera(deltaSeconds: number): void {
        // Sliding, the feet are still.
        const speed = this.slope ? 0 : this.velocity.length();
        const previousStep = Math.floor(this.stridePhase / Math.PI);
        this.stridePhase += (deltaSeconds * speed * Math.PI) / movement.strideMeters;
        const step = Math.floor(this.stridePhase / Math.PI);
        if (step !== previousStep && speed > 0.3) this.footstep(step, speed);
        // Wading, the water holds the body up and drags at the legs: less bounce, more roll from side to side.
        const wading = clamp(this.waterDepth / 0.9, 0, 1);
        const bob = clamp(speed / movement.walkSpeed, 0, 1.4);
        // Crouched, the steps are short and the head low and steady, rolling a little from side to side.
        const vertical =
            (Math.abs(Math.sin(this.stridePhase)) - 0.5) *
            movement.bobHeight *
            bob *
            (1 - 0.5 * wading) *
            (1 - 0.4 * this.duck);
        const swing = Math.cos(this.stridePhase);
        const sway = swing * movement.bobSway * bob * (1 + 0.7 * wading) * (1 + 0.5 * this.duck);
        const eye = worldConfig.eyeHeight + (crouch.eyeHeight - worldConfig.eyeHeight) * this.duckEye;
        const lean = movement.crouchLean * this.duckEye;
        const roll =
            -swing * bob * (movement.strideRoll + (movement.crouchedStrideRoll - movement.strideRoll) * this.duck);
        const nod = clamp(this.duckSpeed * movement.duckNod, -0.06, 0.06);
        this.camera.position.set(
            this.position.x + Math.cos(this.yaw) * sway - Math.sin(this.yaw) * lean,
            this.position.y + eye + vertical,
            this.position.z - Math.sin(this.yaw) * sway - Math.cos(this.yaw) * lean,
        );
        this.camera.rotation.set(this.pitch - nod, this.yaw, roll, 'YXZ');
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
        const surface = this.standingInWater
            ? 'water'
            : this.surfaceAt([this.position.x, this.position.z], this.position.y);
        this.onFootstep?.({
            surface,
            intensity: clamp(speed / movement.runSpeed, 0.3, 1) * (1 - movement.crouchSoftening * this.duck),
            position,
            waterDepth: this.waterDepth,
            wetness: this.standingInWater ? this.wetFeet.wetness : this.wetFeet.step(surface === 'water'),
        });
    }
}
