import { wadingPace } from '../../player/wading';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { drainConfig, floodingConfig } from '../draining';
import { drownedConfig } from '../drowned';
import { carriedBy, currentIn, drawnBy, drawReach, sillsOf } from '../seaCurrents';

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

test('it runs to the door that lets it out and from the one it comes in by, no faster than anyone wades', () => {
    const wades = walkSpeed * wadingPace(drownedConfig.depths[0], false);
    const [at, to]: [number, number][] = [
        [2, 3],
        [8, 3],
    ];
    const out = drawnBy({ to, pace: drainConfig.pace }, at) ?? [0, 0];
    const back = drawnBy({ to, pace: -floodingConfig.paces[0] }, at) ?? [0, 0];
    expect(out[0]).toBeGreaterThan(0);
    expect(back[0]).toBeLessThan(0);
    for (const drawn of [out, back]) expect(Math.hypot(...drawn)).toBeLessThan(wades);
    expect(drawnBy({ to: [at[0] + drawReach, at[1]], pace: 1 }, at)).toBeUndefined();
});

test('it falls out of a room into any that is lower, and is held back by one as wet', () => {
    const [info] = rooms;
    expect(sillsOf(info)).toEqual([]);
    const side = info.onward ?? 'n';
    const { edges, record } = info;
    const lower = (drowned?: number) => ({
        record,
        edges: { ...edges, [side]: { ...edges[side], neighbor: { ...edges[side].neighbor, drowned } } },
    });
    const [ontoSea] = sillsOf(lower(0.7));
    expect(ontoSea).toMatchObject({ level: 0.88, beyond: 0.7, ontoSea: true });
    const [ontoFloor] = sillsOf(lower());
    expect(ontoFloor).toMatchObject({ beyond: edges[side].level, ontoSea: false });
    expect(sillsOf({ edges, record: { ...record, drowned: undefined } })).toEqual([]);
});
