import { onceOnlyRooms } from '../../design/onceOnly';
import type { DreamStep } from '../../design/presets';
import { type ChunkCoordinates, sides } from '../../types/world';
import { chunkOfKey, neighborOf } from '../chunkKeys';
import { WorldLayout } from '../WorldLayout';
import { emptySave, parseSave } from '../worldSave';

const steps: DreamStep[] = [{ zone: 'hotel' }, { zone: 'palace' }, { zone: 'gallery' }];

/** The rooms someone passes through who goes the shortest way from the bedroom to the exit, each built as they come to it. */
const walkedOut = (layout: WorldLayout, most = 400): ChunkCoordinates[] => {
    let here: ChunkCoordinates = { x: 0, z: 0 };
    const way = [here];
    while (!layout.isExit(here) && way.length < most) {
        layout.dreamAhead(here);
        layout.commitInfo(here);
        for (const side of sides) layout.commitInfo(neighborOf(here, side));
        const side = layout.wayOn(here);
        if (!side) break;

        here = neighborOf(here, side);
        way.push(here);
    }
    return way;
};

const lionHallsOf = ({ save }: WorldLayout) =>
    Object.entries(save.chunks).flatMap(([key, { archetype }]) => (archetype === 'lionHall' ? [chunkOfKey(key)] : []));

describe('rooms a world holds once', () => {
    const palaces = [3, 5, 8, 21, 40, 77].map((seed) => {
        const layout = new WorldLayout(seed, { ...emptySave(), steps });
        return { layout, way: walkedOut(layout) };
    });

    it('stand once in every dream with their place in it, in that place', () => {
        for (const { layout } of palaces) {
            const [hall, ...others] = lionHallsOf(layout);
            expect(others).toEqual([]);
            expect(layout.save.once?.lionHall).toEqual(hall);
            expect(layout.zoneOf(hall)).toBe('palace');
        }
    });

    it('are walked through by nearly everyone who keeps to the way on', () => {
        const met = palaces.filter(({ layout, way }) => {
            const [hall] = lionHallsOf(layout);
            return way.some(({ x, z }) => x === hall.x && z === hall.z);
        });
        expect(met.length).toBeGreaterThanOrEqual(palaces.length - 1);
    });

    it('open by doors alone where they are dark, and can be walked into', () => {
        for (const { layout } of palaces) {
            const kinds = Object.values(layout.commitInfo(lionHallsOf(layout)[0]).edges).map(({ shape }) => shape.kind);
            expect(kinds.filter((kind) => kind !== 'wall' && kind !== 'door')).toEqual([]);
            expect(kinds).toContain('door');
        }
    });

    it('stand nowhere in a dream without their place', () => {
        const layout = new WorldLayout(5, { ...emptySave(), steps: [{ zone: 'sewer' }, { zone: 'cave' }] });
        walkedOut(layout, 60);
        for (const room of onceOnlyRooms) expect(layout.save.once?.[room]).toBeUndefined();
        expect(lionHallsOf(layout)).toEqual([]);
    });

    it('stay where they were settled, read back from the save', () => {
        const [{ layout }] = palaces;
        const again = new WorldLayout(layout.seed, parseSave(JSON.parse(JSON.stringify(layout.save))));
        expect(again.save.once).toEqual(layout.save.once);
        walkedOut(again);
        expect(lionHallsOf(again)).toEqual(lionHallsOf(layout));
    });
});
