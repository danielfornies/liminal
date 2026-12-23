import { Color, PointLight, type Scene, type Vector3 } from 'three';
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

/** What a moment does to a lamp at a point: how much of its light it gives, and how far it turns warm, from 0 to 1. */
export type LampSway = { power: (position: Vec3) => number; warmth: (position: Vec3) => number };

/** The colour a lamp turns towards as it warms, and how far it goes at most. */
const warmLight = { color: new Color(0xffb765), most: 0.6 };

/** A fixture in reach: how much of its light arrives, how far it reaches, and how it ranks for a point light. */
type Candidate = { seed: number; weight: number; reach: number; score: number };

const candidatesNear = (focus: Vector3, fixtures: SeededFixture[]): Map<LightFixture, Candidate> => {
    const candidates = new Map<LightFixture, Candidate>();
    for (const { fixture, seed } of fixtures) {
        if (fixture.fill) continue;

        const [x, y, z] = fixture.position;
        const reach = reachOf(fixture);
        const weight = smoothstep(reach, reach * 0.55, Math.hypot(x - focus.x, y - focus.y, z - focus.z));
        if (weight > 0) candidates.set(fixture, { seed, weight, reach, score: weight * Math.sqrt(fixture.candela) });
    }
    return candidates;
};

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
     * Lights the fixtures nearest `focus`, swinging those that hang as `swing` says; `sway` changes each by where
     * it hangs, as when the power fails.
     */
    update(focus: Vector3, fixtures: SeededFixture[], seconds: number, swing: SwingOf, sway?: LampSway): void {
        const candidates = candidatesNear(focus, fixtures);
        const scores = new Map([...candidates].map(([fixture, { score }]) => [fixture, score]));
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
            if (sway) light.color.lerp(warmLight.color, warmLight.most * sway.warmth(fixture.position));
            const supply = sway ? sway.power(fixture.position) : 1;
            const level = lightLevel(fixture.behavior, seconds, candidate.seed);
            light.intensity = fixture.candela * level * candidate.weight * slot.presence * supply;
            light.distance = candidate.reach * 1.4;
        });
    }

    /** Calls `draw` with the lights on the fixtures nearest `focus` instead, each burning steadily, then puts them back. */
    shineFrom(focus: Vector3, fixtures: SeededFixture[], draw: () => void): void {
        const before = this.lights.map((light) => light.clone());
        const nearest = [...candidatesNear(focus, fixtures)].sort(([, a], [, b]) => b.score - a.score);
        this.lights.forEach((light, index) => {
            const [fixture, candidate] = nearest[index] ?? [];
            light.intensity = fixture && candidate ? fixture.candela * candidate.weight : 0;
            if (!fixture || !candidate) return;

            light.position.set(...fixture.position);
            light.color.setHex(fixture.color);
            light.distance = candidate.reach * 1.4;
        });
        draw();
        this.lights.forEach((light, index) => {
            const { position, color, intensity, distance } = before[index];
            light.position.copy(position);
            light.color.copy(color);
            light.intensity = intensity;
            light.distance = distance;
        });
    }
}
