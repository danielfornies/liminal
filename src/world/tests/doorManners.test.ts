import { Object3D } from 'three';
import { doorManners, movingOf } from '../../design/doorManners';
import { typedKeys } from '../../shared/objects';
import { type Door, type DoorManner, doorMotions } from '../../types/doors';
import { DoorSystem, type LeafParts } from '../DoorSystem';

const manners = typedKeys(doorManners);

/** A shut door of this manner across the line z = 5, swinging into +z. */
const doorOf = (manner: DoorManner): Door => ({
    key: manner,
    style: 'panel',
    manner,
    motion: 'swing',
    leaves: [{ hinge: [0, 5], closed: [1, 0], width: 1, swing: -1, maxAngle: Math.PI / 2, travel: 0 }],
    height: 2.1,
    thickness: 0.05,
    bottom: 0,
    center: [0.5, 5],
    normal: [0, 1],
    halfWidth: 0.5,
    initial: 0,
});

/** Uses a door of this manner once and follows its leaf a frame at a time until it is still: its turn at each frame. */
const followed = (manner: DoorManner, from: 0 | 1): { turns: number[]; seconds: number } => {
    const door = doorOf(manner);
    const parts: LeafParts = { turn: new Object3D(), slide: new Object3D(), handles: [] };
    const system = new DoorSystem({ [door.key]: from });
    const update = (seconds: number) => system.update(seconds, [{ door, leaves: [parts] }]);
    update(0);
    const shutAt = from === 0 ? parts.turn.rotation.y : parts.turn.rotation.y + Math.PI / 2;
    let seconds = 0;
    let isMoving = true;
    system.onEvent = ({ kind }) => {
        if (kind === 'opened' || kind === 'shut') isMoving = false;
    };
    system.toggle(door);
    const turns: number[] = [];
    for (let frame = 0; frame < 60 * 9; frame++) {
        update(1 / 60);
        if (isMoving) seconds += 1 / 60;
        turns.push(shutAt - parts.turn.rotation.y);
    }
    return { turns, seconds };
};

describe('how each kind of door moves', () => {
    test.each(manners)('a %s door takes its own time to open and to shut, and is then at rest', (manner) => {
        const { seconds, work } = doorManners[manner];
        const opening = followed(manner, 0);
        expect(opening.seconds).toBeGreaterThan(seconds[0] * 0.93);
        expect(opening.seconds).toBeLessThan(seconds[0] * 1.07 + work + 0.05);
        expect(opening.turns.at(-1)).toBeCloseTo(Math.PI / 2, 4);
        const closing = followed(manner, 1);
        expect(Math.abs(closing.seconds - seconds[1])).toBeLessThan(seconds[1] * 0.07 + 0.05);
        expect(closing.turns.at(-1)).toBeCloseTo(0, 4);
    });

    test.each(manners)('a %s door springs back into its room, never through its frame or its stop', (manner) => {
        const turns = [...followed(manner, 0).turns, ...followed(manner, 1).turns];
        expect(Math.min(...turns)).toBeGreaterThan(-0.004);
        expect(Math.max(...turns)).toBeLessThan(Math.PI / 2 + 0.004);
    });

    test('a kitchen door swings back further off its frame than any with a latch', () => {
        const { porthole, padded: _padded, ...others } = doorManners;
        for (const { shut } of Object.values(others)) expect(porthole.shut.reach).toBeGreaterThan(shut.reach);
    });

    test.each(doorMotions)('every way of opening by %s is gone through once, in all its seconds', (motion) => {
        for (const manner of manners) {
            const { opening, closing } = movingOf(manner, motion);
            for (const { leftAt, speedAt } of [opening, closing]) {
                expect(leftAt(0)).toBeCloseTo(1, 6);
                expect(leftAt(1)).toBe(0);
                for (let gone = 0; gone <= 1; gone += 0.05) expect(speedAt(gone)).toBeGreaterThan(0);
            }
        }
    });
});
