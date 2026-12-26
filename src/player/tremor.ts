import { clamp, smoothstep } from '../shared/math';
import type { Vec3 } from '../types/geometry';
import type { Jolt } from '../types/machinery';

/**
 * How the ground shakes under the player as something heavy lands near by. A blow of weight 1 throws the eye `lift` metres,
 * less the further off it is, by a factor of e every `reach` metres, and trembles away, `fades` a second, at `trembles`
 * radians a second. However many land at once, it never goes further than `most` metres.
 */
export const tremorConfig = { lift: 0.008, reach: 4.5, fades: 6.5, trembles: 68, most: 0.007 } as const;

/** How far the shaking ground throws an eye at `eye`, `seconds` into the dream, along x, y and z, in metres. */
export const tremorAt = (jolts: readonly Jolt[], eye: Vec3, seconds: number): Vec3 => {
    const { lift, reach, fades, trembles, most } = tremorConfig;
    let [across, up] = [0, 0];
    for (const { position, rate, phase, weight } of jolts) {
        const away = Math.hypot(position[0] - eye[0], position[1] - eye[1], position[2] - eye[2]);
        if (away > reach * 4) continue;

        const turns = seconds * rate + phase;
        const since = (turns - Math.floor(turns)) / rate;
        const thrown = lift * weight * Math.exp(-away / reach - since * fades) * smoothstep(0, 0.03, since);
        up += thrown * Math.sin(since * trembles);
        across += thrown * 0.4 * Math.sin(since * trembles * 0.73 + position[0]);
    }
    return [clamp(across, -most, most), clamp(up, -most, most), clamp(across * 0.6, -most, most)];
};
