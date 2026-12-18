import { ChunkContext } from '../../construction/ChunkContext';
import { buildShell } from '../../construction/shell';
import { archetypes } from '../../design/archetypes';
import { doorConfig, planDoor } from '../../design/doors';
import { leafSegment } from '../../shared/doorMath';
import type { Door } from '../../types/doors';
import type { Vec2 } from '../../types/geometry';
import { sides } from '../../types/world';
import { chunksOfEdge } from '../chunkKeys';
import { DoorSystem, rayToUpright } from '../DoorSystem';
import { WorldLayout } from '../WorldLayout';
import { emptySave, parseSave } from '../worldSave';

/** A shut door across the line z = 5, from x = 0 to 1, swinging into +z. */
const door = (initial = 0): Door => ({
    key: 'test',
    style: 'panel',
    leaves: [{ hinge: [0, 5], closed: [1, 0], width: 1, swing: -1, maxAngle: Math.PI / 2 }],
    height: 2.1,
    thickness: 0.05,
    bottom: 0,
    center: [0.5, 5],
    normal: [0, 1],
    halfWidth: 0.5,
    initial,
});

const run = (system: DoorSystem, doors: Door[], seconds: number, body?: Parameters<DoorSystem['update']>[2]) => {
    for (let t = 0; t < seconds; t += 0.05)
        system.update(
            0.05,
            doors.map((each) => ({ door: each, leaves: [] })),
            body,
        );
};

describe('door leaves', () => {
    test('swing into the room their normal points into', () => {
        const [from, to] = leafSegment(door().leaves[0], 0.05, Math.PI / 2);
        expect(to[1]).toBeGreaterThan(from[1] + 0.9);
        expect(Math.abs(to[0] - from[0])).toBeLessThan(0.05);
    });
});

describe('DoorSystem', () => {
    test('opens a shut door over its swing, remembers it, and closes it again', () => {
        const saved: Record<string, number> = {};
        const system = new DoorSystem(saved);
        const shut = door();
        const before = system.colliders([shut])[0];
        system.toggle(shut);
        expect(saved.test).toBe(1);
        run(system, [shut], 0.3);
        expect(system.openness(shut)).toBeGreaterThan(0);
        expect(system.openness(shut)).toBeLessThan(1);
        run(system, [shut], 2);
        expect(system.openness(shut)).toBe(1);
        const after = system.colliders([shut])[0];
        expect(after).not.toEqual(before);

        const events: string[] = [];
        system.onEvent = ({ kind }) => events.push(kind);
        system.toggle(shut);
        run(system, [shut], 2);
        expect(system.openness(shut)).toBe(0);
        expect(events).toEqual(['close', 'shut']);
        expect(new DoorSystem({ test: 1 }).openness(shut)).toBe(1);
    });

    test('waits for someone standing in its way', () => {
        const system = new DoorSystem({});
        const shut = door();
        system.toggle(shut);
        run(system, [shut], 3, { position: [0.6, 5.5], radius: 0.3, feet: 0 });
        const blocked = system.openness(shut);
        expect(blocked).toBeLessThan(1);
        run(system, [shut], 3, { position: [3, 8], radius: 0.3, feet: 0 });
        expect(system.openness(shut)).toBe(1);
    });

    test('is aimed at through its leaf or its doorway, within reach', () => {
        const system = new DoorSystem({});
        const shut = door();
        expect(system.aimed([0.5, 1.6, 6.5], [0, 0, -1], [shut])).toBe(shut);
        expect(system.aimed([0.5, 1.6, 9], [0, 0, -1], [shut])).toBeUndefined();
        expect(system.aimed([0.5, 1.6, 6.5], [0, 0, 1], [shut])).toBeUndefined();
        expect(
            rayToUpright(
                [0, 1, 0],
                [1, 0, 0],
                [
                    [2, -1],
                    [2, 1],
                ],
                0,
                2,
            ),
        ).toBeCloseTo(2);
        expect(
            rayToUpright(
                [0, 3, 0],
                [1, 0, 0],
                [
                    [2, -1],
                    [2, 1],
                ],
                0,
                2,
            ),
        ).toBeUndefined();
    });

    test('a save keeps only sensible door states', () => {
        const save = parseSave({ chunks: {}, edges: {}, doors: { a: 1, b: 0.2, c: 4, d: 'open' } });
        expect(save.doors).toEqual({ a: 1, b: 0.2 });
    });
});

describe('doors in the world', () => {
    const seed = 31;
    const layout = new WorldLayout(seed, emptySave());
    const built = new Map<string, ChunkContext>();
    const build = (coordinates: { x: number; z: number }) => {
        const key = `${coordinates.x},${coordinates.z}`;
        let context = built.get(key);
        if (!context) {
            context = new ChunkContext(layout.commitInfo(coordinates));
            archetypes[context.info.record.archetype].build(context);
            buildShell(context);
            built.set(key, context);
        }
        return context;
    };
    const area = Array.from({ length: 64 }, (_, index) => ({ x: (index % 8) - 4, z: Math.floor(index / 8) - 4 }));

    test('every door hangs from one side of its doorway only, inside the opening, and swings freely', () => {
        let hung = 0;
        for (const coordinates of area) {
            for (const side of sides) {
                const { key, shape } = layout.edgesOf(coordinates)[side];
                if (shape.kind !== 'door') continue;

                const [a, b] = chunksOfEdge(key);
                const doors = [a, b].map((chunk) => build(chunk).hungDoors.filter((each) => each.key === key));
                expect(doors[0].length + doors[1].length).toBeLessThanOrEqual(1);
                const plan = planDoor(seed, key, layout.chunk(a).zone, layout.chunk(b).zone);
                const found = doors.flat()[0];
                if (!found) continue;

                hung++;
                expect(plan).toBeDefined();
                expect(doors[plan?.owner ?? 0]).toHaveLength(1);
                for (const leaf of found.leaves) {
                    expect(leaf.maxAngle).toBeGreaterThanOrEqual(doorConfig.narrowestSwing);
                    const [from, to] = leafSegment(leaf, found.thickness, 0);
                    const alongOf = (point: Vec2) => (side === 'n' || side === 's' ? point[0] : point[1]);
                    for (const point of [from, to]) {
                        expect(alongOf(point)).toBeGreaterThanOrEqual(shape.start);
                        expect(alongOf(point)).toBeLessThanOrEqual(shape.end);
                    }
                }
            }
        }
        expect(hung).toBeGreaterThan(5);
    });
});

describe('room for a leaf to swing', () => {
    const fresh = () =>
        new ChunkContext(new WorldLayout(9, emptySave(), { zone: 'office' }).commitInfo({ x: 3, z: 3 }));
    const whole = { x0: 0, z0: 0, x1: 16, z1: 16 };
    const span = { bottom: 0.05, top: 2.2 };
    const clear = (context: ChunkContext) => context.isFloorClear([8, 8], 0.06, span);

    test('a basement under a floor slab, or a gallery overhead, leaves it free', () => {
        const basement = fresh();
        basement.addFloorRegion(whole, -2.9);
        basement.addFloorRegion(whole, 0);
        expect(clear(basement)).toBe(true);
        const gallery = fresh();
        gallery.addFloorRegion(whole, 4);
        expect(clear(gallery)).toBe(true);
    });

    test('a pit with nothing over it, or a floor within its reach, blocks it', () => {
        const pit = fresh();
        pit.addFloorRegion(whole, -1.4, true);
        expect(clear(pit)).toBe(false);
        const platform = fresh();
        platform.addFloorRegion(whole, 0.6);
        expect(clear(platform)).toBe(false);
    });
});
