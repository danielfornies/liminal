import { expect, test } from 'vitest';
import { sides } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { isEndlessRoom } from '../endlessRooms';

const reach = 9;

/** The rooms of the megastructure round the start of a dream of nothing else. */
const megastructureOf = (seed: number) => {
    const layout = new WorldLayout(seed, { ...emptySave(), steps: [{ zone: 'megastructure' }] });
    const span = Array.from({ length: reach * 2 }, (_, index) => index - reach);
    const rooms = span.flatMap((x) => span.map((z) => ({ x, z })));
    return { layout, rooms: rooms.filter((room) => layout.zoneOf(room) === 'megastructure') };
};

test.each([211, 422, 633])('world %i of the megastructure opens onto the endless structure every few rooms', (seed) => {
    const { layout, rooms } = megastructureOf(seed);
    const endless = rooms.filter((room) => isEndlessRoom(layout.chunk(room).archetype));
    expect(endless.length / rooms.length).toBeGreaterThan(0.08);
    expect(endless.length / rooms.length).toBeLessThan(0.2);

    const shapes = endless.flatMap((room) => {
        const { edges } = layout.commitInfo(room);
        return sides.map((side) => edges[side].shape.kind);
    });
    expect(shapes).not.toContain('open');
    expect(shapes.filter((kind) => kind === 'wall').length / shapes.length).toBeGreaterThan(0.25);
});
