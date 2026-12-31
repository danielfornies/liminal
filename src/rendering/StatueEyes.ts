import { Group, Mesh, SphereGeometry, type Vector3 } from 'three';
import { statueConfig } from '../design/dreamerStatue';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { HazedMaterial } from '../materials/surfaceMaterial';
import { lightLevel } from '../shared/lightBehavior';
import { clamp, lerp, smoothstep } from '../shared/math';
import type { Vec2, Vec3 } from '../types/geometry';
import type { Atmosphere } from '../types/zones';
import { reachOf, type SeededFixture } from './FixtureLights';

/** How bright a colour is to the eye, from 0 to 1. */
const brightnessOf = (color: string): number => {
    const value = Number.parseInt(color.slice(1), 16);
    const channel = (shift: number): number => (((value >> shift) & 255) / 255) ** 2.2;
    return 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);
};

/** The light a place gives of itself where none of its lamps reach, as bright as its exposure makes it. */
export const ambientOf = (
    { hemisphere, environment, sun, exposure, darkness }: Atmosphere,
    outdoors: boolean,
): number => {
    const fill = hemisphere.intensity * brightnessOf(hemisphere.skyColor) + (environment?.intensity ?? 0);
    const sunlight = outdoors ? sun.intensity * brightnessOf(sun.color) * 0.5 : 0;
    return (fill * (1 - (darkness ?? (outdoors ? 0 : 0.6))) + sunlight) * exposure;
};

/** A lamp that shines on the statue, and how much of its light arrives. */
type LampOn = SeededFixture & { share: number };

/** The lamps among `fixtures` whose light falls on something at `at`, with nothing between that `isInSight` finds. */
export const lampsOn = (at: Vec3, fixtures: readonly SeededFixture[], isInSight: (lamp: Vec2) => boolean): LampOn[] =>
    fixtures.flatMap(({ fixture, seed }) => {
        const [x, y, z] = fixture.position;
        const distance = Math.hypot(x - at[0], y - at[1], z - at[2]);
        const reach = reachOf(fixture);
        if (distance > reach || !isInSight([x, z])) return [];

        const share = smoothstep(reach, reach * 0.55, distance) / Math.max(distance * distance, 0.5);
        return [{ fixture, seed, share }];
    });

/** How brightly lamps shine on it now, `power` being how much of its light one at a point gives. */
export const lampLight = (lamps: readonly LampOn[], seconds: number, power: (lamp: Vec3) => number): number =>
    lamps.reduce(
        (sum, { fixture, seed, share }) =>
            sum + fixture.candela * share * lightLevel(fixture.behavior, seconds, seed) * power(fixture.position),
        0,
    );

/**
 * Two points of light where the statue's eyes would be. They open slowly where it stands in the dark, or as the lamps
 * round it die, and are gone almost at once in any light, so that its face is blank whenever it can be made out.
 */
export class StatueEyes {
    readonly group = new Group();
    private readonly points: readonly Mesh[];
    private open = 0;
    private readonly material: HazedMaterial;

    /**
     * @param layer The mesh layer they are drawn on.
     * @param looks Seconds they take to open, and how much larger and brighter they are than usual.
     */
    constructor(
        shared: SharedUniforms,
        layer: number,
        private readonly looks = { opens: statueConfig.eyes.opens as number, larger: 1, brighter: 1 },
    ) {
        const material = new HazedMaterial(shared, { color: statueConfig.eyes.color }, { shinesInTheDark: true });
        this.material = material;
        const sphere = new SphereGeometry(1, 10, 8);
        this.points = [0, 1].map(() => new Mesh(sphere, material));
        this.group.add(...this.points);
        this.group.traverse((each) => each.layers.set(layer));
    }

    /** Whether they show plainly. */
    get areOpen(): boolean {
        return this.open > 0.6;
    }

    /** Puts them, shut, on a statue whose eyes would be at `places`, from where it stands. */
    settle(places: readonly Vec3[]): void {
        this.points.forEach((point, index) => {
            point.position.set(...places[index]);
        });
        this.open = 0;
        this.group.visible = false;
    }

    /** Opens or shuts them by how brightly it is `lit`, for someone looking from `eye`; `shut`, they close however dark it is. */
    update(deltaSeconds: number, lit: number, eye: Vector3, shut = false): void {
        const { dark, lit: gone, closes, radius, least, color, glow } = statueConfig.eyes;
        const { larger, brighter } = this.looks;
        const wanted = shut ? 0 : 1 - smoothstep(dark, gone, lit);
        const most = deltaSeconds / (wanted > this.open ? this.looks.opens : closes);
        this.open += clamp(wanted - this.open, -most, most);
        this.group.visible = this.open > 0.02;
        if (!this.group.visible) return;

        this.material.color
            .setHex(color)
            .multiplyScalar(lerp(glow.black, glow.dim, clamp(lit / dark, 0, 1)) * brighter);
        for (const point of this.points) {
            const { x, y, z } = point.position;
            const at = this.group.matrixWorld.elements;
            const distance = Math.hypot(
                at[0] * x + at[4] * y + at[8] * z + at[12] - eye.x,
                at[1] * x + at[5] * y + at[9] * z + at[13] - eye.y,
                at[2] * x + at[6] * y + at[10] * z + at[14] - eye.z,
            );
            point.scale.setScalar(Math.max(radius, distance * least) * larger * this.open);
            point.updateMatrix();
        }
        this.group.updateMatrixWorld(true);
    }
}
