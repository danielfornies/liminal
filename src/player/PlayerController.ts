import { type PerspectiveCamera, Vector2, Vector3 } from 'three';
import { worldConfig } from '../design/worldConfig';
import { clamp, dampFactor } from '../shared/math';
import type { Vec2, Vec3 } from '../types/geometry';
import type { FootstepSurface } from '../types/world';
import type { WorldPhysics } from '../world/WorldPhysics';
import type { PlayerInput } from './PlayerInput';

const movement = {
    walkSpeed: 1.55,
    runSpeed: 2.5,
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
} as const;

/** Radians the view turns for each pixel the mouse moves. */
export const lookRadiansPerPixel = movement.lookRadiansPerPixel;

/** A footfall: where the foot came down, how hard, and how deep in water, 0 on dry floors. */
export type FootstepEvent = { surface: FootstepSurface; intensity: number; position: Vec2; waterDepth: number };

/** The feet breaking the water's surface: going in, with how hard they hit it, or climbing out. */
export type WaterCrossing = { entering: boolean; strength: number; position: Vec2 };

/** First-person walking: smoothed movement, collisions, stepping in and out of pools and head bob. */
export class PlayerController {
    /** Feet position, in world metres. */
    readonly position = new Vector3();
    yaw = 0;
    pitch = 0;
    onFootstep?: (event: FootstepEvent) => void;
    onWaterCrossing?: (event: WaterCrossing) => void;
    private readonly velocity = new Vector2();
    private fallSpeed = 0;
    private stridePhase = 0;
    private standingInWater = false;
    /** World height of the surface of the water underfoot, or of the pools of the floor stood on. */
    private waterSurface: number = worldConfig.waterLevel;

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

    private walk(deltaSeconds: number): void {
        const intent = this.input.movement();
        const speed =
            (intent.running ? movement.runSpeed : movement.walkSpeed) *
            (this.standingInWater ? movement.waterFactor : 1);
        const sin = Math.sin(this.yaw);
        const cos = Math.cos(this.yaw);
        const wish = new Vector2(
            -sin * intent.forward + cos * intent.strafe,
            -cos * intent.forward - sin * intent.strafe,
        );
        if (wish.lengthSq() > 1) wish.normalize();
        this.velocity.lerp(wish.multiplyScalar(speed), dampFactor(movement.accelerationPerSecond, deltaSeconds));

        const step = this.velocity.clone().multiplyScalar(deltaSeconds);
        const substeps = Math.max(1, Math.ceil(step.length() / 0.15));
        for (let i = 0; i < substeps; i++) {
            const next: Vec2 = [this.position.x + step.x / substeps, this.position.z + step.y / substeps];
            const [x, z] = this.physics.resolveCircle(next, movement.radius, this.position.y);
            this.position.x = x;
            this.position.z = z;
        }
    }

    /** Falls into pools under gravity and climbs out of them smoothly, as if up their steps. */
    private followFloor(deltaSeconds: number): void {
        const wasWet = this.waterDepth > 0;
        const floor = this.physics.floorAt([this.position.x, this.position.z], this.position.y);
        this.standingInWater = floor.water;
        this.waterSurface = floor.surface;
        let impact = 0;
        if (floor.height < this.position.y) {
            this.fallSpeed += movement.gravity * deltaSeconds;
            impact = this.fallSpeed;
            this.position.y = Math.max(floor.height, this.position.y - this.fallSpeed * deltaSeconds);
        } else {
            this.fallSpeed = 0;
            this.position.y += (floor.height - this.position.y) * dampFactor(10, deltaSeconds);
        }
        const isWet = this.waterDepth > 0;
        if (isWet !== wasWet) {
            this.onWaterCrossing?.({
                entering: isWet,
                strength: clamp(0.3 + impact * 0.35 + this.speed * 0.2, 0.3, 1.5),
                position: [this.position.x, this.position.z],
            });
        }
    }

    private updateCamera(deltaSeconds: number): void {
        const speed = this.velocity.length();
        const previousStep = Math.floor(this.stridePhase / Math.PI);
        this.stridePhase += (deltaSeconds * speed * Math.PI) / movement.strideMeters;
        const step = Math.floor(this.stridePhase / Math.PI);
        if (step !== previousStep && speed > 0.3) this.footstep(step, speed);
        // Wading, the water holds the body up and drags at the legs: less bounce, more roll from side to side.
        const wading = clamp(this.waterDepth / 0.9, 0, 1);
        const bob = clamp(speed / movement.walkSpeed, 0, 1.4);
        const vertical = (Math.abs(Math.sin(this.stridePhase)) - 0.5) * movement.bobHeight * bob * (1 - 0.5 * wading);
        const sway = Math.cos(this.stridePhase) * movement.bobSway * bob * (1 + 0.7 * wading);
        this.camera.position.set(
            this.position.x + Math.cos(this.yaw) * sway,
            this.position.y + worldConfig.eyeHeight + vertical,
            this.position.z - Math.sin(this.yaw) * sway,
        );
        this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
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
            intensity: clamp(speed / movement.runSpeed, 0.3, 1),
            position,
            waterDepth: this.waterDepth,
        });
    }
}
