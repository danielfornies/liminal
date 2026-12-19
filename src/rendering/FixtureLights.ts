import { PointLight, type Scene, type Vector3 } from 'three';
import { lightColor, lightLevel } from '../shared/lightBehavior';
import { clamp, smoothstep } from '../shared/math';
import type { Vec3 } from '../types/geometry';
import type { LightFixture } from '../types/world';

/** A fixture and the light seed of the chunk it belongs to. */
export type SeededFixture = { fixture: LightFixture; seed: number };

/** How far a fixture's point light reaches: brighter fixtures carry further. */
export const reachOf = (fixture: LightFixture): number => clamp(Math.sqrt(fixture.candela) * 3.6, 8, 24);

/**
 * A fixed handful of point lights that jump to the fixtures nearest the player, ranked by how much light
 * they bring. Their count never changes, since that would recompile every material; distant ones fade
 * out before they are swapped. Each follows its fixture's behaviour: flicker, buzz, pulse, colour cycles.
 */
export class FixtureLights {
    /** In the order they were added to the scene, which is the order three.js lights them in. */
    readonly lights: readonly PointLight[];

    constructor(scene: Scene, count: number) {
        this.lights = Array.from({ length: count }, () => {
            const light = new PointLight(0xffffff, 0, 0, 2);
            scene.add(light);
            return light;
        });
    }

    /** Lights the fixtures nearest `focus`; `power` scales each by where it hangs, as when the power fails. */
    update(focus: Vector3, fixtures: SeededFixture[], seconds: number, power?: (position: Vec3) => number): void {
        const ranked = fixtures
            .filter((entry) => !entry.fixture.fill)
            .map((entry) => {
                const [x, y, z] = entry.fixture.position;
                const distance = Math.hypot(x - focus.x, y - focus.y, z - focus.z);
                const reach = reachOf(entry.fixture);
                return { entry, distance, reach, weight: smoothstep(reach, reach * 0.55, distance) };
            })
            .filter(({ weight }) => weight > 0)
            .sort(
                (a, b) => b.weight * Math.sqrt(b.entry.fixture.candela) - a.weight * Math.sqrt(a.entry.fixture.candela),
            )
            .slice(0, this.lights.length);
        this.lights.forEach((light, index) => {
            const candidate = ranked[index];
            if (!candidate) {
                light.intensity = 0;
                return;
            }
            const { fixture, seed } = candidate.entry;
            light.position.set(...fixture.position);
            light.color.setHex(lightColor(fixture.behavior, fixture.color, seconds, seed));
            const supply = power ? power(fixture.position) : 1;
            light.intensity = fixture.candela * lightLevel(fixture.behavior, seconds, seed) * candidate.weight * supply;
            light.distance = candidate.reach * 1.4;
        });
    }
}
