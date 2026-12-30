import { wadingPace } from '../../player/wading';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { drownedConfig } from '../drowned';
import { carriedBy, currentIn } from '../seaCurrents';

/** Metres a second a body walks on a dry floor (`player/PlayerController.ts`). */
const walkSpeed = 1.4;

const rooms = Array.from({ length: 24 }, (_, index) => {
    const layout = new WorldLayout(5, emptySave(), { zone: 'office', archetype: 'openPlan', drowned: 0.88 });
    const info = layout.commitInfo({ x: index, z: 2 });
    const onward = (['n', 'e', 's', 'w'] as const).find((side) => info.edges[side].shape.kind !== 'wall');
    return { ...info, ...(onward ? { onward } : {}) };
});

test('the sea drains out of some rooms and stands in others', () => {
    const drained = rooms.filter((info) => currentIn(info));
    expect(drained.length).toBeGreaterThan(0);
    expect(drained.length).toBeLessThan(rooms.length);
});

test('it pulls towards the way on, slower than anyone wades against it, and lets go before the door', () => {
    const [current] = rooms.flatMap((info) => currentIn(info) ?? []);
    for (let x = 1; x < 16; x++)
        for (let z = 1; z < 16; z++) {
            const [dx, dz] = carriedBy(current, [x, z]);
            expect(Math.hypot(dx, dz)).toBeLessThan(walkSpeed * wadingPace(drownedConfig.depths[0], false) * 0.75);
            expect(dx * (current.to[0] - x) + dz * (current.to[1] - z)).toBeGreaterThanOrEqual(0);
        }
    expect(Math.hypot(...carriedBy(current, [current.to[0] + 0.5, current.to[1]]))).toBe(0);
});
