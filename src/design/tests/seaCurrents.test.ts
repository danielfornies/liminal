import { wadingPace } from '../../player/wading';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { drainConfig, floodingConfig } from '../draining';
import { drownedConfig } from '../drowned';
import { carriedBy, currentIn, drawConfig, drawFelt, drawnBy, roomsOfDoor, sillsOf } from '../seaCurrents';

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

/** The sea drawn to a door in the wall between two rooms, once that is felt as far as it gets. */
const door: [number, number] = [16, 6];
const draws = { to: door, pace: drainConfig.pace, felt: drawConfig.reach, within: roomsOfDoor(door) };

test('it runs to the door that lets it out and from the one it comes in by, no faster than anyone wades', () => {
    const wades = walkSpeed * wadingPace(drownedConfig.depths[0], false);
    const [out] = drawnBy(draws, [12, 6]);
    const [back] = drawnBy({ ...draws, pace: -floodingConfig.paces[0] }, [12, 6]);
    expect(out).toBeGreaterThan(0.1);
    expect(back).toBeLessThan(-0.1);
    for (const drawn of [out, back]) expect(Math.abs(drawn)).toBeLessThan(wades);
});

test('that is felt in the rooms the door belongs to, less the further off, and in no room beside them', () => {
    expect(roomsOfDoor(door)).toEqual([
        [0, 0],
        [32, 16],
    ]);
    expect(roomsOfDoor([5, 7])).toEqual([
        [0, 0],
        [16, 16],
    ]);
    const felt = [13, 11, 9, 7, 5, 3].map((x) => drawFelt(draws, [x, 6]));
    expect(felt).toEqual([...felt].sort((a, b) => b - a));
    expect(felt[0]).toBeGreaterThan(0.9);
    expect(drawFelt(draws, [16, -1])).toBe(0);
    expect(drawFelt(draws, [16, 0.1])).toBeLessThan(0.05);
    // It has only just been let out, and is still quiet across the room.
    expect(drawFelt({ ...draws, felt: 2 }, [12, 6])).toBe(0);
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
