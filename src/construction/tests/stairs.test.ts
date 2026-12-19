import { archetypes } from '../../design/archetypes';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';
import { addFlight, type StairForm } from '../elements/stairs';

const forms: StairForm[] = ['block', 'nosed', 'runner', 'open', 'spine', 'cantilever'];

const emptyRoom = () => {
    const layout = new WorldLayout(5, emptySave(), { zone: archetypes.pillarHall.zone, archetype: 'pillarHall' });
    return new ChunkContext(layout.commitInfo({ x: 2, z: 3 }));
};

/** The bounds of everything drawn, in chunk coordinates. */
const boundsOf = (context: ChunkContext) => {
    const low = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
    const high = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
    for (const { positions } of context.mesh.entries())
        for (let i = 0; i < positions.length; i++) {
            low[i % 3] = Math.min(low[i % 3], positions[i]);
            high[i % 3] = Math.max(high[i % 3], positions[i]);
        }
    return { low, high };
};

describe('stair forms', () => {
    test.each(
        forms.flatMap((form) => [true, false].map((climbs) => [form, climbs, climbs ? 'climbing' : 'descending'])),
    )('a %s flight %s stays within its footprint and its two floors', (form, climbs) => {
        const context = emptyRoom();
        const [from, to] = climbs ? [0, 3] : [3, 0];
        // Diagonal, so a mistake in the frame turns the detail off the flight.
        const heading = Math.PI / 4;
        const flight = addFlight(context, {
            start: [4, 4],
            heading,
            width: 1.4,
            from,
            to,
            material: 'concrete',
            support: { kind: 'floating' },
            finish: { form: form as StairForm, trim: 'brass', soffit: 'raked' },
            left: false,
            right: false,
        });
        const { low, high } = boundsOf(context);
        for (const value of [...low, ...high]) expect(Number.isFinite(value)).toBe(true);
        const corners = [-1, 1].flatMap((side) =>
            [0, flight.length].map((along) => [
                4 + Math.cos(heading) * along - Math.sin(heading) * 0.7 * side,
                4 + Math.sin(heading) * along + Math.cos(heading) * 0.7 * side,
            ]),
        );
        const margin = 0.1;
        expect(low[0]).toBeGreaterThan(Math.min(...corners.map(([x]) => x)) - margin);
        expect(high[0]).toBeLessThan(Math.max(...corners.map(([x]) => x)) + margin);
        expect(low[2]).toBeGreaterThan(Math.min(...corners.map(([, z]) => z)) - margin);
        expect(high[2]).toBeLessThan(Math.max(...corners.map(([, z]) => z)) + margin);
        // Floating flights hang no further below their lowest step than their slab is thick.
        expect(low[1]).toBeGreaterThan(-0.6);
        expect(high[1]).toBeLessThan(3.1);
    });
});
