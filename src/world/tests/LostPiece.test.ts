import { describe, expect, test } from 'vitest';
import type { DreamerPiece } from '../../construction/props/dreamer/pieces';
import { freshStatue, stateFound, statueConfig } from '../../design/dreamerStatue';
import { worldConfig } from '../../design/worldConfig';
import type { Standing, StatueMemory } from '../../types/statue';
import { LostPiece, type LostPieceState } from '../LostPiece';

const spot: Standing = { feet: [0, 0, 10], turn: 0 };
const { after, still, lost } = statueConfig.pieces;

/** A hall whose way on has room for a piece, with what the player sees of it set by hand. */
const hall = (memory: StatueMemory) => {
    const world = { inView: false, place: spot as Standing | undefined, laid: [] as DreamerPiece[], left: 0 };
    let ready: DreamerPiece | undefined;
    const lostPiece = new LostPiece(memory, {
        prepare: (piece) => {
            ready = piece;
        },
        isReady: (piece) => ready === piece,
        find: () => world.place,
        couldBeSeen: () => world.inView,
        isSeen: () => world.inView,
        arrive: (piece) => {
            expect(world.inView).toBe(false);
            world.laid.push(piece);
        },
        leave: () => {
            expect(world.inView).toBe(false);
            world.left++;
        },
    });
    const run = (seconds: number, state: Partial<LostPieceState> = {}) => {
        for (let t = 0; t < seconds; t += 0.05)
            lostPiece.update({
                deltaSeconds: 0.05,
                active: true,
                busy: false,
                feet: [0, 0, 0],
                moving: true,
                ...state,
            });
    };
    return { world, lostPiece, run };
};
const broken = (answers: StatueMemory['answers']): StatueMemory => ({
    ...freshStatue(),
    behind: 2,
    last: 'fled',
    answers,
});
const beside = { feet: [0, 0, 9], moving: false } satisfies Partial<LostPieceState>;

describe('a piece the statue lost', () => {
    test('waits at the far side of the next room, however far that is', () => {
        const { world, lostPiece, run } = hall(broken({ fled: 1 }));
        const { chunkSize } = worldConfig;
        run(after[1] + 5, { feet: [chunkSize, 0, 10 + 2 * chunkSize] });
        expect(world.laid).toHaveLength(1);
        expect(lostPiece.lies).toBeDefined();
    });

    test('is what is missing of it, and none where it is whole or put its coat off', () => {
        for (const [answers, piece] of [
            [{ fled: 1 }, 'hand'],
            [{ fled: 1, stared: 1 }, 'face'],
            [{ stared: 1, passed: 2 }, 'waist'],
        ] as const) {
            const { world, run } = hall(broken(answers));
            run(after[1] + 1);
            expect(world.laid).toEqual([piece]);
        }
        for (const memory of [freshStatue(), { ...broken({ fled: 3 }), unburdened: true } satisfies StatueMemory]) {
            const { world, run } = hall(memory);
            run(after[1] + 1);
            expect(world.laid).toEqual([]);
        }
    });

    test('mends a step of the statue for someone who stays by it, and goes only once they look away', () => {
        const memory = broken({ fled: 5 });
        const { world, lostPiece, run } = hall(memory);
        run(after[1] + 1);
        world.inView = true;
        run(still + 1, beside);
        expect(memory).toMatchObject({ last: 'gathered', answers: { fled: 5, gathered: 1 } });
        expect(stateFound(memory).wear).toBeCloseTo(2 / 3);
        run(5, beside);
        expect(memory.answers?.gathered).toBe(1);
        expect(lostPiece.lies).toBeDefined();
        world.inView = false;
        run(1, beside);
        expect(lostPiece.lies).toBeUndefined();
        run(after[1] * 2);
        expect(world.laid).toHaveLength(1);
        memory.answers = { ...memory.answers, fled: 6 };
        run(after[1] + 1);
        expect(world.laid).toHaveLength(2);
    });

    test('is nothing to someone who walks past it', () => {
        const memory = broken({ fled: 2 });
        const { world, run } = hall(memory);
        run(after[1] + 1);
        world.inView = true;
        run(still + 1, { ...beside, moving: true });
        world.inView = false;
        run(1, { feet: [0, 0, 10 + lost + 1] });
        expect(world.left).toBe(1);
        expect(memory.answers).toEqual({ fled: 2 });
        run(after[1] * 2);
        expect(world.laid).toHaveLength(1);
    });

    test('is laid again further on where nobody saw it, and waits while the statue stands', () => {
        const { world, run } = hall(broken({ fled: 2 }));
        run(after[1] + 1, { busy: true });
        expect(world.laid).toEqual([]);
        run(after[1] + 1);
        run(1, { feet: [0, 0, 10 + lost + 1] });
        expect(world.left).toBe(1);
        expect(world.laid).toHaveLength(2);
    });
});
