import { describe, expect, test } from 'vitest';
import { archetypes } from '../../design/archetypes';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';

/** A room's context at `detail`, from the same seed and place every time. */
const contextAt = (detail: number) => {
    const layout = new WorldLayout(5, emptySave(), { zone: archetypes.mirrorGallery.zone, archetype: 'mirrorGallery' });
    return new ChunkContext(layout.commitInfo({ x: 2, z: 3 }), detail);
};

/** Draws a part inside a prop frame at `position`, then the room's next three draws. */
const drawAround = (context: ChunkContext, position: [number, number], fine: boolean) => {
    const drawn: number[] = [];
    context.withFrame({ position, turns: 0 }, () =>
        context.withDetail(
            'knob',
            () => {
                drawn.push(context.random.next());
                context.mesh.box('chrome', [0, 0, 0], [0.1, 0.1, 0.1]);
            },
            fine,
        ),
    );
    return { drawn, after: [context.random.next(), context.random.next(), context.random.next()] };
};

describe('detail', () => {
    test('finer parts never shift what the room draws after them', () => {
        const plain = contextAt(1);
        const before = [plain.random.next(), plain.random.next(), plain.random.next()];
        expect(drawAround(contextAt(1), [4, 5], false).after).toEqual(before);
    });

    test('the same prop in the same place draws the same parts, and another place draws others', () => {
        expect(drawAround(contextAt(1), [4, 5], false).drawn).toEqual(drawAround(contextAt(1), [4, 5], false).drawn);
        expect(drawAround(contextAt(1), [4, 5], false).drawn).not.toEqual(
            drawAround(contextAt(1), [6, 5], false).drawn,
        );
    });

    test('the finest parts are left out below full detail', () => {
        const low = contextAt(0.5);
        expect(drawAround(low, [4, 5], true).drawn).toEqual([]);
        expect(low.mesh.triangleCount).toBe(0);
        expect(drawAround(contextAt(1), [4, 5], true).drawn).toHaveLength(1);
    });
});
