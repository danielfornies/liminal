import { archetypes } from '../../design/archetypes';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';
import { formReach } from '../elements/stairFormKit';
import { isSignatureForm, signatureFormNames } from '../elements/stairForms';
import {
    addFlight,
    addSpiralStair,
    addSwitchback,
    addWellStair,
    type StairForm,
    type StairTurn,
} from '../elements/stairs';

const plainForms: StairForm[] = [
    'block',
    'nosed',
    'runner',
    'boxed',
    'hewn',
    'open',
    'sawtooth',
    'spine',
    'cantilever',
];
const forms: StairForm[] = [...plainForms, ...signatureFormNames];
const turns: StairTurn[] = ['landing', 'winders', 'rounded'];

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
        const margin = isSignatureForm(form as StairForm) ? formReach + 0.05 : 0.1;
        expect(low[0]).toBeGreaterThan(Math.min(...corners.map(([x]) => x)) - margin);
        expect(high[0]).toBeLessThan(Math.max(...corners.map(([x]) => x)) + margin);
        expect(low[2]).toBeGreaterThan(Math.min(...corners.map(([, z]) => z)) - margin);
        expect(high[2]).toBeLessThan(Math.max(...corners.map(([, z]) => z)) + margin);
        // Floating flights hang no further below their lowest step than their slab is thick.
        expect(low[1]).toBeGreaterThan(isSignatureForm(form as StairForm) ? -0.75 : -0.6);
        // Closed strings stand a hand above the nosings, up to the head, and ribs and shards of rock a little higher.
        expect(high[1]).toBeLessThan(form === 'boxed' ? 3.25 : isSignatureForm(form as StairForm) ? 3.35 : 3.1);
    });
});

describe('stair turns', () => {
    const switchback = (turn: StairTurn, form: StairForm) => {
        const context = emptyRoom();
        const result = addSwitchback(context, {
            start: [4, 4],
            heading: Math.PI / 2,
            width: 1.2,
            heights: [0, 2.25, 4.5],
            gap: 0.3,
            finish: { form, trim: 'brass', turn },
        });
        return { context, result };
    };

    test.each(turns.flatMap((turn) => forms.map((form) => [turn, form])))(
        'a switchback turning on %s in %s form arrives where a landing would bring it',
        (turn, form) => {
            const { context, result } = switchback(turn as StairTurn, form as StairForm);
            const plain = switchback('landing', 'block').result;
            expect(result.end[0]).toBeCloseTo(plain.end[0], 6);
            expect(result.end[1]).toBeCloseTo(plain.end[1], 6);
            const { low, high } = boundsOf(context);
            for (const value of [...low, ...high]) expect(Number.isFinite(value)).toBe(true);
            // Within the ground a square landing would take: the turn never reaches further on.
            expect(high[2]).toBeLessThan(4 + Math.ceil(2.25 / 0.18) * 0.3 + 1.6 + 0.15);
        },
    );

    test('winders climb from the first flight to the second a step at a time', () => {
        const { context } = switchback('winders', 'block');
        const heights = [...new Set(context.raisedFloors.map((floor) => Math.round(floor.height * 1000)))].sort(
            (a, b) => a - b,
        );
        const rises = heights.slice(1).map((height, index) => height - heights[index]);
        expect(Math.max(...rises)).toBeLessThanOrEqual(180);
        expect(heights[heights.length - 1]).toBe(4500);
    });

    test.each(turns)('a well stair turning on %s reaches the foot of its well', (turn) => {
        const context = emptyRoom();
        addWellStair(
            context,
            { x0: 3, z0: 3, x1: 13, z1: 13 },
            { width: 1.3, from: 0, to: -9, finish: { form: 'nosed', trim: 'brass', turn } },
        );
        const lowest = Math.min(...context.raisedFloors.map((floor) => floor.height));
        expect(lowest).toBeCloseTo(-9, 6);
    });
});

describe('spirals', () => {
    const spiral = (wall?: { radius: number; rail?: 'brass' }) => {
        const context = emptyRoom();
        addSpiralStair(context, {
            center: [8, 8],
            inner: 0.1,
            outer: 1.5,
            startAngle: 0,
            sweep: Math.PI * 3,
            from: 0,
            to: 4.5,
            material: 'concrete',
            post: 'concrete',
            guard: { style: 'railing', material: 'brass' },
            wall,
        });
        return context;
    };
    const brassOf = (context: ChunkContext) =>
        context.mesh.entries().flatMap(({ slot, positions }) => (slot.material === 'brass' ? [...positions] : []));

    test('a spiral against a round wall hangs its handrail from the wall, with nothing standing on the steps', () => {
        const brass = brassOf(spiral({ radius: 1.5, rail: 'brass' }));
        expect(brass.length).toBeGreaterThan(0);
        for (let i = 0; i < brass.length; i += 3) {
            const [x, y, z] = brass.slice(i, i + 3);
            const step = ((Math.atan2(z - 8, x - 8) + Math.PI * 4) % (Math.PI * 2)) / (Math.PI * 2);
            // How far it is above the stair's slope, on whichever turn is nearest below it.
            const above = (((y - step * 3) % 3) + 3) % 3;
            expect(above).toBeGreaterThan(0.7);
            expect(Math.hypot(x - 8, z - 8)).toBeGreaterThan(1.35);
        }
    });

    test('a spiral against a round wall may leave it bare', () => {
        expect(brassOf(spiral({ radius: 1.5 }))).toHaveLength(0);
    });

    test('a spiral standing free is railed in one curve on a few posts, and stops a body at its edge', () => {
        const context = spiral();
        const brass = brassOf(context);
        // The feet of the posts are all of the rail that comes down as low as the steps.
        const feet = new Set<string>();
        for (let i = 0; i < brass.length; i += 3) {
            const [x, y, z] = brass.slice(i, i + 3);
            const step = ((Math.atan2(z - 8, x - 8) + Math.PI * 4) % (Math.PI * 2)) / (Math.PI * 2);
            const above = (((y - step * 3 + 0.5) % 3) + 3) % 3;
            if (above < 0.5) feet.add(`${Math.round((step * Math.PI * 2 * 1.5) / 0.3)}:${Math.round(y)}`);
        }
        const steps = context.raisedFloors.length;
        expect(feet.size).toBeGreaterThan(0);
        expect(feet.size).toBeLessThan(steps * 0.6);
        const guards = context.contents().colliders.filter((collider) => collider.shape === 'segment');
        expect(guards.length).toBeGreaterThanOrEqual(steps);
    });
});
