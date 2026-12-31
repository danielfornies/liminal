import { Object3D } from 'three';
import { ChunkContext } from '../../construction/ChunkContext';
import { buildShell } from '../../construction/shell';
import { archetypes } from '../../design/archetypes';
import { doorManners } from '../../design/doorManners';
import { doorConfig, planDoor } from '../../design/doors';
import { leafPose, leafSegment } from '../../shared/doorMath';
import { distanceToSegment } from '../../shared/geometry';
import { holds } from '../../shared/tests/holds';
import type { Door, DoorMotion } from '../../types/doors';
import type { Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { chunksOfEdge } from '../chunkKeys';
import { type DoorEvent, DoorSystem, type LeafParts, rayToUpright } from '../DoorSystem';
import { WorldLayout } from '../WorldLayout';
import { emptySave, parseSave } from '../worldSave';

/**
 * A shut door across the line z = 5, from x = 0 to 1, swinging into +z; or sliding back past x = 0, or
 * sinking into the floor.
 */
const door = (initial = 0, motion: DoorMotion = 'swing'): Door => ({
    key: 'test',
    style: 'panel',
    motion,
    leaves: [
        {
            hinge: [0, 5],
            closed: [1, 0],
            width: 1,
            swing: -1,
            maxAngle: motion === 'swing' ? Math.PI / 2 : 0,
            travel: motion === 'slide' ? 0.97 : motion === 'sink' ? 2.1 : 0,
        },
    ],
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

/** `each` with one leaf that moves and a lever on it, and a way to let time pass for it a frame at a time. */
const hung = (system: DoorSystem, each: Door) => {
    const parts: LeafParts = {
        turn: new Object3D(),
        slide: new Object3D(),
        handles: [{ part: new Object3D(), handle: { pivot: [0.9, 1], turn: 0.6, press: 0 } }],
    };
    const update = (seconds: number) => system.update(seconds, [{ door: each, leaves: [parts] }]);
    update(0);
    const step = (seconds: number) => {
        for (let left = seconds; left > 1e-6; left -= 1 / 60) update(Math.min(left, 1 / 60));
    };
    return { parts, step };
};

describe('doors left behind', () => {
    test('are remembered as they stood, without the room they hung in', () => {
        const system = new DoorSystem({});
        const each = door();
        const { parts, step } = hung(system, each);
        system.toggle(each);
        step(10);
        expect(system.openness(each)).toBe(1);
        expect(holds(system, parts)).toBe(false);
    });
});

describe('door leaves', () => {
    test('swing into the room their normal points into', () => {
        const [from, to] = leafSegment(door().leaves[0], 0.05, Math.PI / 2);
        expect(to[1]).toBeGreaterThan(from[1] + 0.9);
        expect(Math.abs(to[0] - from[0])).toBeLessThan(0.05);
    });

    test('slide back along their own line into the wall', () => {
        const sliding = door(0, 'slide');
        const [leaf] = sliding.leaves;
        const shut = leafPose(sliding, leaf, 0);
        const open = leafPose(sliding, leaf, 1);
        expect(open.angle).toBe(0);
        expect(open.shift).toEqual([-0.97, 0, 0]);
        expect(open.segment[1][0]).toBeCloseTo(shut.segment[1][0] - 0.97);
        expect(open.segment[1][1]).toBeCloseTo(shut.segment[1][1]);
        expect(open.bottom).toBe(sliding.bottom);
    });

    test('sink straight down into the floor', () => {
        const sinking = door(0, 'sink');
        const open = leafPose(sinking, sinking.leaves[0], 1);
        expect(open.segment).toEqual(leafPose(sinking, sinking.leaves[0], 0).segment);
        expect(open.shift).toEqual([0, -2.1, 0]);
        expect(open.bottom + sinking.height).toBeCloseTo(0);
    });
});

describe('DoorSystem', () => {
    test('shuts a door at once, wherever it stood, and keeps it shut in the save', () => {
        const saved: Record<string, number> = {};
        const system = new DoorSystem(saved);
        const open = door(1);
        expect(system.openness(open)).toBe(1);
        system.stand(open.key, 0);
        expect(system.openness(open)).toBe(0);
        expect(system.isOpening(open)).toBe(false);
        expect(saved[open.key]).toBe(0);
    });

    test('a locked door only rattles in its frame, until every lock is let go', () => {
        const locked: string[] = [];
        const system = new DoorSystem({}, locked);
        const shut = door();
        const events: string[] = [];
        system.onEvent = ({ kind }) => events.push(kind);
        system.lock(shut.key);
        expect(locked).toEqual([shut.key]);
        system.toggle(shut);
        run(system, [shut], 2);
        expect(system.openness(shut)).toBe(0);
        expect(events).toEqual(['rattle']);
        expect(system.isKnownLocked(shut)).toBe(true);

        system.unlockAll();
        expect(system.isKnownLocked(shut)).toBe(false);
        expect(locked).toEqual([]);
        system.toggle(shut);
        run(system, [shut], 2);
        expect(system.openness(shut)).toBe(1);
    });

    test('a door broken open swings open though it was locked, but not one with nothing behind it', () => {
        const locked: string[] = [];
        const system = new DoorSystem({}, locked);
        const shut = door();
        system.lock(shut.key);
        system.breakOpen(shut);
        system.breakOpen(shut);
        run(system, [shut], 2);
        expect(system.openness(shut)).toBe(1);
        expect(locked).toEqual([]);
        const sealed: Door = { ...door(), key: 'sealed', sealed: true };
        system.breakOpen(sealed);
        run(system, [sealed], 2);
        expect(system.openness(sealed)).toBe(0);
    });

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
        expect(events).toEqual(['close', 'closing', 'shut']);
        expect(new DoorSystem({ test: 1 }).openness(shut)).toBe(1);
    });

    test('works its handle before the leaf leaves its frame, and lets the handle go as it swings', () => {
        const system = new DoorSystem({});
        const shut = door();
        const { parts, step } = hung(system, shut);
        const [{ part: handle }] = parts.handles;
        const rest = parts.turn.rotation.y;
        system.toggle(shut);
        step(0.08);
        expect(handle.rotation.z).toBeGreaterThan(0);
        expect(system.openness(shut)).toBe(0);
        step(0.4);
        expect(parts.turn.rotation.y).not.toBe(rest);
        step(2);
        expect(handle.rotation.z).toBe(0);
        expect(system.openness(shut)).toBe(1);
    });

    test('a sealed door shakes a little when tried, comes back to rest, and no unlocking opens it', () => {
        const system = new DoorSystem({ test: 1 });
        const sealed: Door = { ...door(), sealed: true };
        const { parts, step } = hung(system, sealed);
        const rest = parts.turn.rotation.y;
        system.unlockAll();
        system.toggle(sealed);
        let [shaken, turned] = [0, 0];
        for (let frame = 0; frame < 60; frame++) {
            step(1 / 60);
            shaken = Math.max(shaken, Math.abs(parts.turn.rotation.y - rest));
            turned = Math.max(turned, parts.handles[0].part.rotation.z);
        }
        expect(shaken).toBeGreaterThan(0.015);
        expect(shaken).toBeLessThan(0.06);
        expect(turned).toBeGreaterThan(0.1);
        step(1);
        expect(parts.turn.rotation.y).toBeCloseTo(rest, 6);
        expect(parts.handles[0].part.rotation.z).toBeCloseTo(0, 6);
        expect(system.openness(sealed)).toBe(0);
    });

    test('a painted door is tried from the front alone, stops nobody and never opens', () => {
        const system = new DoorSystem({});
        const painted: Door = { ...door(), sealed: true, painted: true };
        expect(system.aimed([0.5, 1.6, 6.5], [0, 0, -1], [painted])).toBe(painted);
        expect(system.aimed([0.5, 1.6, 3.5], [0, 0, 1], [painted])).toBeUndefined();
        expect(system.colliders([painted])).toEqual([]);
        system.toggle(painted);
        run(system, [painted], 3);
        expect(system.openness(painted)).toBe(0);
        expect(system.isKnownLocked(painted)).toBe(true);
    });

    test('a painted door up on a gallery is not reached from the floor below it', () => {
        const upstairs: Door = { ...door(), sealed: true, painted: true, bottom: 3 };
        expect(new DoorSystem({}).aimed([0.5, 1.6, 6.5], [0, 0, -1], [upstairs])).toBeUndefined();
    });

    test('a door below the level of the bedroom is reached as any other, and not from a floor above it', () => {
        const cellar: Door = { ...door(), bottom: -3.2 };
        expect(new DoorSystem({}).aimed([0.5, -1.6, 6.5], [0, 0, -1], [cellar])).toBe(cellar);
        expect(new DoorSystem({}).aimed([0.5, 1.6, 6.5], [0, 0, -1], [cellar])).toBeUndefined();
    });

    test('knuckles on the far side jolt a shut leaf, which stills, and leave an open one alone', () => {
        const system = new DoorSystem({});
        const shut = door();
        const { parts, step } = hung(system, shut);
        const still = parts.turn.rotation.y;
        system.knockOn(shut);
        let furthest = 0;
        for (let frame = 0; frame < 60; frame++) {
            step(1 / 60);
            furthest = Math.max(furthest, Math.abs(parts.turn.rotation.y - still));
        }
        expect(furthest).toBeGreaterThan(0.005);
        step(2);
        expect(parts.turn.rotation.y).toBeCloseTo(still, 6);
        expect(system.openness(shut)).toBe(0);
        expect(system.isKnownLocked(shut)).toBe(false);
    });

    test('one knuckle jolts it once, where someone asking to be let in jolts it three times', () => {
        const jolts = (by: 'knuckle' | 'knuckles') => {
            const system = new DoorSystem({});
            const shut = door();
            const { parts, step } = hung(system, shut);
            const still = parts.turn.rotation.y;
            system.knockOn(shut, by);
            const off = Array.from({ length: 180 }, () => {
                step(1 / 180);
                return Math.abs(parts.turn.rotation.y - still);
            });
            const most = Math.max(...off);
            return off.filter((each, frame) => each > most * 0.8 && each >= off[frame - 1] && each > off[frame + 1])
                .length;
        };
        expect(jolts('knuckle')).toBe(1);
        expect(jolts('knuckles')).toBe(3);
    });

    test('a shutter is heaved up when tried, and falls back', () => {
        const system = new DoorSystem({});
        const { parts, step } = hung(system, { ...door(0, 'sink'), sealed: true, painted: true });
        const shutter: Door = { ...door(0, 'sink'), sealed: true, painted: true };
        system.toggle(shutter);
        let lifted = 0;
        for (let frame = 0; frame < 60; frame++) {
            step(1 / 60);
            lifted = Math.max(lifted, parts.slide.position.y);
        }
        expect(lifted).toBeGreaterThan(0.02);
        step(1);
        expect(parts.slide.position.y).toBeCloseTo(0, 6);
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

    test('has someone who can step back do so as it opens on them, and never touches them', () => {
        const system = new DoorSystem({});
        const shut = door();
        const events: string[] = [];
        system.onEvent = ({ kind }) => events.push(kind);
        const body = {
            position: [0.6, 5.5] as Vec2,
            radius: 0.3,
            feet: 0,
            yields: ([x, z]: Vec2) => {
                expect(Math.hypot(x, z)).toBeLessThan(0.2);
                body.position = [body.position[0] + x, body.position[1] + z];
                return true;
            },
        };
        system.toggle(shut);
        run(system, [shut], 3, body);
        expect(system.openness(shut)).toBe(1);
        expect(events).not.toContain('held');
        const { segment } = leafPose(shut, shut.leaves[0], 1);
        expect(distanceToSegment(body.position, ...segment)).toBeGreaterThanOrEqual(0.3);
        expect(Math.hypot(body.position[0] - 0.6, body.position[1] - 5.5)).toBeLessThan(1.2);
    });

    test('has someone with a wall behind them slip out along its leaf, and opens all the way', () => {
        const system = new DoorSystem({});
        const shut = door();
        const body = {
            position: [0.75, 5.45] as Vec2,
            radius: 0.3,
            feet: 0,
            // The wall stands along x = 0.8, so nobody gets further that way.
            yields: ([x, z]: Vec2) => {
                if (body.position[0] + x > 0.8) return false;
                body.position = [body.position[0] + x, body.position[1] + z];
                return true;
            },
        };
        system.toggle(shut);
        run(system, [shut], 5, body);
        expect(system.openness(shut)).toBe(1);
        expect(body.position[0]).toBeLessThanOrEqual(0.8);
    });

    test('waits for someone with no room to step back, and shutting, for anyone', () => {
        const system = new DoorSystem({});
        const shut = door();
        system.toggle(shut);
        run(system, [shut], 3, { position: [0.6, 5.5], radius: 0.3, feet: 0, yields: () => false });
        expect(system.openness(shut)).toBeLessThan(1);

        const open = door(1);
        system.stand(open.key, 1);
        system.toggle(open);
        run(system, [open], 3, { position: [0.6, 5.5], radius: 0.3, feet: 0, yields: () => true });
        expect(system.openness(open)).toBeGreaterThan(0);
    });

    test('tells how long its leaf has to go as it sets off, waits for someone in its way, and comes to rest', () => {
        const system = new DoorSystem({});
        const shut = door();
        const events: DoorEvent[] = [];
        system.onEvent = (event) => events.push(event);
        system.toggle(shut);
        run(system, [shut], 3, { position: [0.6, 5.5], radius: 0.3, feet: 0 });
        expect(events.map(({ kind }) => kind)).toEqual(['open', 'unlatch', 'opening', 'held']);
        run(system, [shut], 3);
        expect(events.map(({ kind }) => kind).slice(4)).toEqual(['opening', 'opened']);
        const [first, resumed] = events.flatMap((event) => (event.kind === 'opening' ? [event.seconds] : []));
        expect(first).toBeCloseTo(doorManners.panel.seconds[0], 1);
        expect(resumed).toBeLessThan(first);
    });

    test('a door turned back halfway shuts from where it had got to', () => {
        const system = new DoorSystem({});
        const shut = door();
        system.toggle(shut);
        run(system, [shut], 0.7);
        const before = system.openness(shut);
        expect(before).toBeGreaterThan(0);
        system.toggle(shut);
        run(system, [shut], 0.05);
        expect(Math.abs(system.openness(shut) - before)).toBeLessThan(0.1);
        run(system, [shut], 2);
        expect(system.openness(shut)).toBe(0);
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

    test('a door that slides or sinks clears its doorway, and is aimed at only through the doorway', () => {
        for (const motion of ['slide', 'sink'] as const) {
            const system = new DoorSystem({});
            const shut = door(0, motion);
            system.toggle(shut);
            run(system, [shut], 4);
            expect(system.openness(shut)).toBe(1);
            const [collider] = system.colliders([shut]);
            if (collider.shape !== 'segment') throw new Error('a leaf collides along a segment');
            if (motion === 'sink') expect(collider.top).toBeLessThan(0.45);
            else expect(Math.max(collider.from[0], collider.to[0])).toBeLessThan(0.1);
            expect(system.aimed([0.5, 1.6, 6.5], [0, 0, -1], [shut])).toBe(shut);
            // Beside the doorway, where the slid leaf hides in the wall, there is nothing to use.
            expect(system.aimed([-0.5, 1.6, 6.5], [0, 0, -1], [shut])).toBeUndefined();
        }
    });

    test('a sliding door waits for someone standing in its doorway before closing', () => {
        const system = new DoorSystem({ test: 1 });
        const open = door(1, 'slide');
        system.toggle(open);
        run(system, [open], 4, { position: [0.5, 5], radius: 0.3, feet: 0 });
        expect(system.openness(open)).toBeGreaterThan(0);
        run(system, [open], 4, { position: [3, 8], radius: 0.3, feet: 0 });
        expect(system.openness(open)).toBe(0);
    });

    test('a save keeps only sensible door states', () => {
        const save = parseSave({ chunks: {}, edges: {}, doors: { a: 1, b: 0.2, c: 4, d: 'open' } });
        expect(save.doors).toEqual({ a: 1, b: 0.2 });
        expect(parseSave({ chunks: {}, edges: {}, locked: ['h:1:2', 3] }).locked).toEqual(['h:1:2']);
    });

    test('a door locks only where the rooms either side of it still meet another way', () => {
        const layout = new WorldLayout(31, emptySave());
        const bedroomDoor = sides
            .map((side) => layout.edgesOf({ x: 0, z: 0 })[side])
            .find((edge) => edge.shape.kind === 'door');
        expect(bedroomDoor).toBeDefined();
        expect(layout.meetsWithout(bedroomDoor?.key ?? '', [])).toBe(false);

        const around = Array.from({ length: 49 }, (_, index) => ({ x: (index % 7) - 3, z: Math.floor(index / 7) - 3 }));
        const openings = [
            ...new Set(
                around.flatMap((chunk) =>
                    sides.map((side) => layout.edgesOf(chunk)[side]).filter(({ shape }) => shape.kind !== 'wall'),
                ),
            ),
        ].map(({ key }) => key);
        const spare = openings.filter((key) => layout.meetsWithout(key, []));
        expect(spare.length).toBeGreaterThan(0);
        expect(
            layout.meetsWithout(
                spare[0],
                openings.filter((key) => key !== spare[0]),
            ),
        ).toBe(false);
    });
});

/** A doorway's span along its wall, `start` to `end`. */
type Span = { start: number; end: number };

/** A swinging leaf turns far enough, and shut it lies within the opening. */
const expectSwingFits = (door: Door, span: Span, alongOf: (point: Vec2) => number) => {
    for (const leaf of door.leaves) {
        expect(leaf.maxAngle).toBeGreaterThanOrEqual(doorConfig.narrowestSwing);
        for (const along of leafSegment(leaf, door.thickness, 0).map(alongOf)) {
            expect(along).toBeGreaterThanOrEqual(span.start);
            expect(along).toBeLessThanOrEqual(span.end);
        }
    }
};

/**
 * Leaves that slide or sink span the doorway shut, their ends in the jambs; open, a slid leaf leaves the
 * doorway clear but for its pull, and none ever runs out of its own wall.
 */
const expectHiddenFits = (door: Door, span: Span, alongOf: (point: Vec2) => number) => {
    const shut = door.leaves.flatMap((leaf) => leafSegment(leaf, door.thickness, 0).map(alongOf));
    expect(Math.min(...shut)).toBeLessThanOrEqual(span.start + 0.01);
    expect(Math.max(...shut)).toBeGreaterThanOrEqual(span.end - 0.01);
    for (const leaf of door.leaves) {
        const open = leafPose(door, leaf, 1).segment.map(alongOf);
        expect(Math.min(...open, ...shut)).toBeGreaterThan(0);
        expect(Math.max(...open, ...shut)).toBeLessThan(16);
        if (door.motion !== 'slide') continue;
        const inside = open.map((along) => Math.min(along - span.start, span.end - along));
        expect(Math.max(...inside)).toBeLessThan(0.04);
    }
};

const expectFits = (door: Door, span: Span, side: Side) => {
    const alongOf = (point: Vec2) => (side === 'n' || side === 's' ? point[0] : point[1]);
    if (door.motion === 'swing') expectSwingFits(door, span, alongOf);
    else expectHiddenFits(door, span, alongOf);
};

describe('doors in the world', () => {
    const seed = 4431;
    // This edition begins indoors, in the baths.
    const layout = new WorldLayout(seed, { ...emptySave(), journey: 44 });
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

    test('every door hangs from one side of its doorway only, and opens freely its own way', () => {
        const hung: Record<DoorMotion, number> = { swing: 0, slide: 0, sink: 0 };
        for (const coordinates of area) {
            for (const side of sides) {
                const { key, shape } = layout.edgesOf(coordinates)[side];
                if (shape.kind !== 'door') continue;

                const [a, b] = chunksOfEdge(key);
                const doors = [a, b].map((chunk) => build(chunk).hungDoors.filter((each) => each.key === key));
                expect(doors[0].length + doors[1].length).toBeLessThanOrEqual(1);
                const { opensInto } = layout.edgesOf(coordinates)[side];
                const plan = planDoor(seed, key, layout.chunk(a).zone, layout.chunk(b).zone, opensInto);
                const found = doors.flat()[0];
                if (!found) continue;

                hung[found.motion]++;
                expect(plan).toBeDefined();
                expect(doors[plan?.owner ?? 0]).toHaveLength(1);
                expectFits(found, shape, side);
            }
        }
        expect(hung.swing).toBeGreaterThan(5);
        expect(hung.slide).toBeGreaterThan(0);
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
