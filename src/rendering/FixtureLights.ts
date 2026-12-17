import { PointLight, type Scene, type Vector3 } from 'three';
import { flickerFactor } from '../shared/flicker';
import { smoothstep } from '../shared/math';
import type { LightFixture } from '../types/world';

/** A fixture and the flicker seed of the chunk it belongs to. */
export type SeededFixture = { fixture: LightFixture; flickerSeed: number };

const reachMeters = 11;

/**
 * A fixed handful of point lights that jump to the fixtures nearest the player. Their count never
 * changes, since that would recompile every material; distant ones fade out before they are swapped.
 */
export class FixtureLights {
    private readonly lights: PointLight[];

    constructor(scene: Scene, count: number) {
        this.lights = Array.from({ length: count }, () => {
            const light = new PointLight(0xffffff, 0, 0, 2);
            scene.add(light);
            return light;
        });
    }

    update(focus: Vector3, fixtures: SeededFixture[], seconds: number): void {
        const distanceOf = ({ fixture }: SeededFixture) =>
            Math.hypot(fixture.position[0] - focus.x, fixture.position[1] - focus.y, fixture.position[2] - focus.z);
        const nearest = fixtures
            .map((entry) => ({ entry, distance: distanceOf(entry) }))
            .filter(({ distance }) => distance < reachMeters)
            .sort((a, b) => a.distance - b.distance)
            .slice(0, this.lights.length);
        this.lights.forEach((light, index) => {
            const candidate = nearest[index];
            if (!candidate) {
                light.intensity = 0;
                return;
            }
            const { fixture, flickerSeed } = candidate.entry;
            const flicker = fixture.flickers ? flickerFactor(seconds, flickerSeed) : 1;
            light.position.set(...fixture.position);
            light.color.setHex(fixture.color);
            light.intensity =
                fixture.candela * flicker * smoothstep(reachMeters, reachMeters * 0.55, candidate.distance);
        });
    }
}
