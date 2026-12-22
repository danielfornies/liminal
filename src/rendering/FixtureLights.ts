import { PointLight, type Scene, type Vector3 } from 'three';
import { HeldSlots } from '../shared/heldSlots';
import { lightColor, lightLevel } from '../shared/lightBehavior';
import { clamp, smoothstep } from '../shared/math';
import type { Vec2, Vec3 } from '../types/geometry';
import type { Hang } from '../types/lights';
import type { LightFixture } from '../types/world';
import { swungPoint } from './weather/swing';

/** A fixture and the light seed of the chunk it belongs to. */
export type SeededFixture = { fixture: LightFixture; seed: number };

/** How far a lamp hanging from a hook swings out now: see `swingTilt` in `weather/swing.ts`. */
export type SwingOf = (hang: Hang) => Vec2;

/** How far a fixture's point light reaches: brighter fixtures carry further. */
export const reachOf = (fixture: LightFixture): number => clamp(Math.sqrt(fixture.candela) * 3.6, 8, 24);

/**
 * How lamps hand on the point lights, and the shadows of `ContactShadows`: see `HeldSlots`. So a room never
 * turns lit or dark at a stroke as the player walks.
 */
export const lampHandover = { keepBias: 1.5, fadeSeconds: 0.6 } as const;

/**
 * A fixed handful of point lights handed to the fixtures nearest the player, ranked by how much light they
 * bring (see {@link lampHandover}). Their count never changes, since that would recompile every
 * material. Each follows its fixture's behaviour: flicker, buzz, pulse, colour cycles.
 */
export class FixtureLights {
    /** In the order they were added to the scene, which is the order three.js lights them in. */
    readonly lights: readonly PointLight[];
    private readonly slots: HeldSlots<LightFixture>;

    constructor(scene: Scene, count: number) {
        this.lights = Array.from({ length: count }, () => {
            const light = new PointLight(0xffffff, 0, 0, 2);
            scene.add(light);
            return light;
        });
        this.slots = new HeldSlots(count, lampHandover);
    }

    /**
     * Lights the fixtures nearest `focus`, swinging those that hang as `swing` says; `power` scales each by
     * where it hangs, as when the power fails.
     */
    update(
        focus: Vector3,
        fixtures: SeededFixture[],
        seconds: number,
        swing: SwingOf,
        power?: (position: Vec3) => number,
    ): void {
        const candidates = new Map<LightFixture, { seed: number; weight: number; reach: number }>();
        const scores = new Map<LightFixture, number>();
        for (const { fixture, seed } of fixtures) {
            if (fixture.fill) continue;

            const [x, y, z] = fixture.position;
            const reach = reachOf(fixture);
            const weight = smoothstep(reach, reach * 0.55, Math.hypot(x - focus.x, y - focus.y, z - focus.z));
            if (weight <= 0) continue;

            candidates.set(fixture, { seed, weight, reach });
            scores.set(fixture, weight * Math.sqrt(fixture.candela));
        }
        const slots = this.slots.update(scores, seconds);
        this.lights.forEach((light, index) => {
            const slot = slots[index];
            const candidate = slot && candidates.get(slot.key);
            if (!slot || !candidate) {
                light.intensity = 0;
                return;
            }
            const fixture = slot.key;
            const { hang } = fixture;
            light.position.set(...(hang ? swungPoint(fixture.position, hang.pivot, swing(hang)) : fixture.position));
            light.color.setHex(lightColor(fixture.behavior, fixture.color, seconds, candidate.seed));
            const supply = power ? power(fixture.position) : 1;
            const level = lightLevel(fixture.behavior, seconds, candidate.seed);
            light.intensity = fixture.candela * level * candidate.weight * slot.presence * supply;
            light.distance = candidate.reach * 1.4;
        });
    }
}
