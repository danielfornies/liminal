import { Group, Mesh } from 'three';
import { leafShadowReach, shadeNearby, showNearby } from '../nearby';

describe('what shows only from near by', () => {
    const group = new Group();
    group.position.set(16, 0, 0);
    const [close, far] = [new Mesh(), new Mesh()];
    const chunk = {
        group,
        nearby: [close, far].map((mesh, index) => ({
            mesh,
            seen: { kind: 'within' as const, metres: [8, 24][index] },
        })),
    };
    const shownFrom = (x: number) => {
        showNearby([chunk], [x, 8]);
        return [close.visible, far.visible];
    };

    test('comes and goes by how far its chunk is, each part at its own distance', () => {
        expect(shownFrom(20)).toEqual([true, true]);
        expect(shownFrom(0)).toEqual([false, true]);
        expect(shownFrom(-10)).toEqual([false, false]);
        expect(shownFrom(39)).toEqual([true, true]);
    });
});

test('what stands in from far off shows only where the finer thing does not', () => {
    const [fine, coarse] = [new Mesh(), new Mesh()];
    const nearby = [
        { mesh: fine, seen: { kind: 'within' as const, metres: 20 } },
        { mesh: coarse, seen: { kind: 'beyond' as const, metres: 20 } },
    ];
    for (const away of [5, 19.9, 20, 45]) {
        showNearby([{ group: new Group(), nearby }], [-away, 8]);
        expect([fine.visible, coarse.visible]).toEqual([away < 20, away >= 20]);
    }
});

describe('the shadows of leaves', () => {
    const { from, until } = leafShadowReach;

    test('come with a chunk drawing near and go with it, and stay as they are between the two', () => {
        const leaves = new Mesh();
        const chunk = { group: new Group(), nearCasters: [leaves] };
        const steps = [until + 1, from + 1, from - 1, from + 1, until + 1].map((metres) => {
            const hasChanged = shadeNearby([chunk], [-metres, 8]);
            return [leaves.castShadow, hasChanged];
        });
        expect(steps).toEqual([
            [false, false],
            [false, false],
            [true, true],
            [true, false],
            [false, true],
        ]);
    });
});
