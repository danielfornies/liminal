import { findingsOf } from '../findings.ts';
import type { Frame, WalkRecord } from '../record.ts';
import { summaryOf } from '../summary.ts';

const frame = (index: number, changes: Partial<Frame> = {}): Frame =>
    ({
        index,
        kind: 'room',
        seconds: index * 10,
        feet: [0, 0, 0],
        height: 0,
        yaw: 0,
        chunk: { x: index, z: 0 },
        zone: 'spa',
        color: '#ffffff',
        archetype: `hall${index}`,
        mood: 'serene',
        weather: 'clear',
        measure: { brightness: 0.4, contrast: 0.5 },
        cost: { triangles: 100_000, drawCalls: 100, memory: 1e9 },
        ...changes,
    }) as Frame;

const walk = (frames: Frame[], changes: Partial<WalkRecord> = {}): WalkRecord => ({
    world: 'seed=7',
    server: 'http://localhost:5173',
    commit: 'abc',
    startedAt: '2026-01-01T00:00:00.000Z',
    outcome: 'finished',
    frames,
    complaints: [],
    hangs: [],
    ...changes,
});

describe('findings', () => {
    test('says nothing of a walk with nothing wrong', () => {
        expect(findingsOf(walk([frame(0), frame(1), frame(2)]))).toEqual([]);
    });

    test('names trouble on the way, dark views and heavy ones by their moment', () => {
        const frames = [
            frame(0),
            frame(1, { kind: 'carried' }),
            frame(2, { measure: { brightness: 0.01, contrast: 0.5 } }),
            frame(3, { cost: { triangles: 900_000, drawCalls: 700, memory: 1e9 } }),
            frame(4),
        ];
        expect(findingsOf(walk(frames)).map(({ moment, kind }) => [moment, kind])).toEqual([
            [1, 'problem'],
            [2, 'idea'],
            [3, 'idea'],
        ]);
    });

    test('names the moment the graphics memory had grown most', () => {
        const heldAt = (index: number, memory: number) =>
            frame(index, { cost: { triangles: 100_000, drawCalls: 100, memory } });
        expect(findingsOf(walk([heldAt(0, 1e9), heldAt(1, 3.2e9), heldAt(2, 1.1e9)]))).toEqual([
            { moment: 1, kind: 'problem', text: 'Graphics memory has grown from 1.0 to 3.2 GB by here.' },
        ]);
    });

    test('names a long stretch of one place, and one where nothing happens, from where it begins', () => {
        const frames = [
            frame(0, { zone: 'hotel' }),
            frame(1, { kind: 'uneasy', what: 'knock' } as Partial<Frame>),
            frame(2, { seconds: 600 }),
            frame(3, { seconds: 700, zone: 'cave' }),
        ];
        expect(findingsOf(walk(frames))).toEqual([
            { moment: 1, kind: 'idea', text: '12 minutes on end in one kind of place, spa.' },
            {
                moment: 1,
                kind: 'idea',
                text: 'Nothing happens for the 12 minutes after this: no uneasy moment, and no statue.',
            },
        ]);
    });

    test('passes on what the console said, and that the game hung', () => {
        const found = findingsOf(walk([frame(0)], { outcome: 'hung', complaints: ['Shader failed'] }));
        expect(found.map(({ kind }) => kind)).toEqual(['problem', 'problem']);
    });

    test('counts the same room several times running, once', () => {
        const rooms = ['a', 'b', 'b', 'b', 'c', 'c'].map((archetype, index) => frame(index, { archetype } as never));
        const found = findingsOf(walk(rooms)).filter(({ text }) => text.startsWith('The same room'));
        expect(found).toEqual([{ moment: 1, kind: 'idea', text: 'The same room 3 times running.' }]);
    });

    test('are told in a summary with where they are, for a log', () => {
        const uneasy = { kind: 'uneasy', what: 'wolf' } as Partial<Frame>;
        const summary = summaryOf(walk([frame(0), frame(6, uneasy), frame(12, { kind: 'stuck' })]));
        expect(summary).toContain('- 1.0 min: uneasy (wolf), spa hall6 (0.0, 0.0, 0.0, facing 0°)');
        expect(summary).toContain('### What the rules found');
    });
});
