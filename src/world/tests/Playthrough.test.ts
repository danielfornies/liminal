import { Playthrough, type WalkState } from '../Playthrough';

const stateAt = (seconds: number, chunk = 0, state: Partial<WalkState> = {}): WalkState => ({
    place: {
        seconds,
        feet: [chunk * 16 + 8, 0, 8],
        height: 0,
        yaw: 0,
        chunk: { x: chunk, z: 0 },
        zone: 'spa',
        color: '#ffffff',
        archetype: 'steamHall',
        mood: 'serene',
        weather: 'clear',
    },
    hasView: true,
    statue: { behind: 0, ahead: 0 },
    ...state,
});

const cost = { triangles: 1000, drawCalls: 10, memory: 1e9 };

/** Draws until the moment held is due its photograph. */
const settle = (playthrough: Playthrough) => {
    for (let frame = 0; frame < 20 && !playthrough.due(); frame++) playthrough.drawn(cost);
    return playthrough.due();
};

describe('Playthrough', () => {
    test('holds the world still for the photograph of a room until it is taken', () => {
        const playthrough = new Playthrough(1, () => '');
        playthrough.watch(stateAt(0));
        expect(playthrough.isHeld).toBe(false);
        playthrough.watch(stateAt(4));
        expect(playthrough.isHeld).toBe(true);
        expect(playthrough.due()).toBeUndefined();
        expect(settle(playthrough)).toMatchObject({ index: 0, kind: 'room', seconds: 4, cost });
        playthrough.goOn();
        expect(playthrough.isHeld).toBe(false);
    });

    test('waits a while for a view, and then does without', () => {
        const playthrough = new Playthrough(1, () => '');
        playthrough.watch(stateAt(0));
        playthrough.watch(stateAt(5, 0, { hasView: false }));
        expect(playthrough.isHeld).toBe(false);
        playthrough.watch(stateAt(9, 0, { hasView: false }));
        expect(playthrough.isHeld).toBe(true);
    });

    test('photographs one room in so many, and writes every one down', () => {
        const playthrough = new Playthrough(3, () => '');
        const taken: number[] = [];
        for (let room = 0; room < 7; room++)
            for (const seconds of [0, 4]) {
                playthrough.watch(stateAt(room * 10 + seconds, room));
                if (!playthrough.isHeld) continue;

                taken.push(settle(playthrough)?.index ?? -1);
                playthrough.goOn();
            }
        expect(playthrough.moments).toHaveLength(7);
        expect(taken).toEqual([0, 3, 6]);
    });

    test('writes down each uneasy moment, sight of the statue and step of the ending once', () => {
        const playthrough = new Playthrough(1, () => '');
        playthrough.watch(stateAt(0));
        for (const seconds of [1, 2]) playthrough.watch(stateAt(seconds, 0, { unease: 'knock' }));
        for (const seconds of [3, 4]) playthrough.watch(stateAt(seconds, 0, { statue: { behind: 1, ahead: 0 } }));
        for (const seconds of [5, 6])
            playthrough.watch(stateAt(seconds, 0, { statue: { behind: 1, ahead: 0 }, ending: 'end' }));
        expect(playthrough.moments.map(({ kind }) => kind)).toEqual(['room', 'uneasy', 'statue', 'end']);
        expect(playthrough.hasEnded).toBe(true);
    });
});
