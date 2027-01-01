import { clamp, dot, Fn, If, max, mix, normalize, smoothstep, vec2, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { skyNoise } from './skyNoise';

/**
 * The hills round La Florida as they are seen from its streets, low and blue past the last of the town: two ranges one behind the
 * other, the further the paler, each lost at its foot in the haze over the plain. Only the sky shows them, where nothing stands
 * before it, so they cost a few pixels along the horizon there and nothing anywhere else.
 */
const farHillsConfig = {
    /**
     * Each range from the furthest in: how high its ridges stand over the eye's horizon at the least and how much higher they
     * climb, as the sine of the angle, how many hills go round, and what the air between leaves of its colour.
     */
    ranges: [
        { low: 0.02, climbs: 0.1, hills: 1.7, rough: 8, tone: [0.46, 0.6, 0.84], near: 0.72 },
        { low: 0.006, climbs: 0.055, hills: 3.1, rough: 13, tone: [0.33, 0.46, 0.5], near: 0.78 },
    ],
    /** How softly a ridge ends against the sky, and how far over the horizon its foot is lost. */
    edge: 0.0022,
    foot: 0.022,
} as const;

/** The far hills laid over the clear `sky`, the haze over the horizon coloured `haze`. */
export const farHillsOver = (
    shared: SharedUniforms,
    { direction, haze, clearness }: { direction: Node<'vec3'>; haze: Node<'vec3'>; clearness: Node<'float'> },
    sky: Node<'vec3'>,
): Node<'vec3'> =>
    Fn(() => {
        const seen = sky.toVar();
        const shown = shared.u_summer.mul(clearness).toVar();
        If(shown.greaterThan(0.001).and(direction.y.lessThan(0.11)).and(direction.y.greaterThan(-0.03)), () => {
            const way = normalize(direction.xz).toVar();
            // Highest the way the sun goes down, where the hills by the sea are not.
            const side = dot(way, normalize(vec2(-0.8, -0.6)))
                .mul(0.3)
                .add(0.7);
            for (const { low, climbs, hills, rough, tone, near } of farHillsConfig.ranges) {
                const broad = skyNoise(way.mul(hills).add(vec2(near * 31, near * 17)));
                const broken = skyNoise(way.mul(rough).add(vec2(near * 7, 3)));
                const ridge = max(broad.mul(1.5).sub(0.35), 0)
                    .mul(0.74)
                    .add(broken.mul(0.26))
                    .mul(climbs)
                    .mul(side)
                    .add(low)
                    .toVar();
                const over = smoothstep(
                    ridge.sub(farHillsConfig.edge),
                    ridge.add(farHillsConfig.edge),
                    direction.y,
                ).oneMinus();
                const risen = smoothstep(-0.012, farHillsConfig.foot, direction.y);
                const hill = haze.mul(mix(vec3(1), vec3(...tone), risen));
                seen.assign(mix(seen, hill, clamp(over.mul(near).mul(risen.mul(0.75).add(0.25)).mul(shown), 0, 1)));
            }
        });
        return seen;
    })();

/** How fast the player comes into the summer of La Florida and out of it, per second. */
export const summerRate = 0.35;
