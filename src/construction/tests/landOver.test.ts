import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { MeshBatcher } from '../MeshBatcher';
import { buildLandOver } from '../shell';

/** How high the roof is, and how far over the land the room stands, so that all of its walls show. */
const [roof, over] = [5, 20];

/** How low the land over a room of a dream of caves hangs, which stands high over the land it is in. */
const lowestOf = (beside: 'cave' | 'skyway', isClosed: boolean): number => {
    const info = new WorldLayout(5, emptySave(), { zone: 'cave' }).plannedInfo({ x: 3, z: 3 });
    const mesh = new MeshBatcher([0, 0]);
    const shape = isClosed ? ({ kind: 'wall' } as const) : ({ kind: 'open' } as const);
    const edge = { ...info.edges.n, shape, neighbor: { ...info.edges.n.neighbor, zone: beside } };
    const raised = { ...info, elevation: info.elevation + over, edges: { n: edge, s: edge, w: edge, e: edge } };
    buildLandOver(mesh, raised, roof);
    return Math.min(
        ...mesh.entries().flatMap(({ positions }) => Array.from(positions).filter((_, index) => index % 3 === 1)),
    );
};

test('the land over a deep place never hangs in a way into it', () => {
    expect(lowestOf('cave', false)).toBeGreaterThanOrEqual(roof);
    expect(lowestOf('skyway', false)).toBeGreaterThanOrEqual(roof);
    expect(lowestOf('cave', true)).toBeGreaterThanOrEqual(roof);
});

test('the land over a deep place hides the walls that only sky lies beside', () => {
    expect(lowestOf('skyway', true)).toBeLessThan(0);
});
