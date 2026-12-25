import { Group, Mesh } from 'three';
import { showNearby } from '../nearby';

describe('what shows only from near by', () => {
    const group = new Group();
    group.position.set(16, 0, 0);
    const [close, far] = [new Mesh(), new Mesh()];
    const chunk = { group, nearby: [close, far].map((mesh, index) => ({ mesh, within: [8, 24][index] })) };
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
