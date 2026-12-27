import { cameraPosition, dot, length, min, mix, sin, smoothstep, vec3 } from 'three/tsl';
import { applyAtmosphericFog } from '../materials/nodes/air';
import type { SharedUniforms } from '../materials/sharedUniforms';
import type { SkylineLook } from '../materials/standInMaterial';
import { farPlane } from './farPlane';
import { skyAir } from './skyAir';
import { drawnFarOff } from './skylinePlant';

/**
 * How the ways over the clouds are lost in the distance, in metres:
 *
 * - They thin away over the shares `thins` of their reach, up to `uneven` metres sooner in some places than in others, in
 *   banks `banks` metres wide, so the air takes a way rather than cutting it off.
 * - What runs down under them, as their piers do, is lost in the cloud between `sinks[0]` and `sinks[1]` below the eye, and
 *   `bySea` times sooner in sight of the sea: the cloud pass lays less haze before a solid thing than before the open sky.
 * - They pale over `pales` into the haze that lies their way, up to `palest` of it, or a black way would stand sharp in
 *   white air.
 * - The map of the air ends, so what lies past `airWithin` is seen through the air as it is there. The depth of the view ends
 *   too: what is further off than `depths[0]`, past the last land that is not lost in the air, is pressed together before
 *   `depths[1]`.
 */
const farWayConfig = {
    thins: [0.5, 0.94],
    uneven: 34,
    banks: 21,
    sinks: [9, 34],
    bySea: 1.8,
    pales: [50, 210],
    palest: 0.72,
    airWithin: 118,
    depths: [farPlane * 0.74, farPlane * 0.98],
} as const;

/** How far off the haze is read that they pale into, in metres. */
const hazeAt = 60;

/** How the ways over the clouds are seen from afar, those `reach` metres off no longer at all. */
export const farWayLook = (shared: SharedUniforms, reach: number): SkylineLook => {
    const { thins, uneven, banks, sinks, bySea, pales, palest, airWithin, depths } = farWayConfig;
    return {
        throughAir: (color, position) => {
            const ray = position.sub(cameraPosition).toVar();
            const away = length(ray).toVar();
            const near = cameraPosition.add(ray.mul(min(away, airWithin).div(away)));
            const seen = applyAtmosphericFog(shared, color, near, { fromSea: false });
            const haze = skyAir(shared, cameraPosition.xz.add(ray.xz.mul(min(away, hazeAt).div(away))), 0).rgb;
            return mix(seen, haze, smoothstep(...pales, away).mul(palest));
        },
        remains: (position) => {
            const at = position.div(banks).toVar();
            const bank = sin(at.x.add(sin(at.z.mul(0.7)).mul(1.3))).mul(sin(dot(at, vec3(0.4, 0.5, 1.1))));
            const away = length(position.xz.sub(cameraPosition.xz)).add(bank.mul(0.5).add(0.5).mul(uneven));
            const under = cameraPosition.y
                .sub(position.y)
                .add(bank.mul(6))
                .mul(mix(1, bySea, shared.u_sea.y));
            return smoothstep(thins[0] * reach, thins[1] * reach, away)
                .oneMinus()
                .mul(smoothstep(...sinks, under).oneMinus());
        },
        corners: drawnFarOff([depths[0], reach], depths),
    };
};
