import { PerspectiveCamera } from 'three';
import { escapeStairConfig } from '../../design/escapeStair';
import { worldConfig } from '../../design/worldConfig';
import { PlayerController } from '../../player/PlayerController';
import type { MovementIntent, PlayerInput } from '../../player/PlayerInput';
import { inTurnedFrame, yawAlong } from '../../shared/geometry';
import type { StairPlace } from '../../types/chunk';
import type { Door } from '../../types/doors';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkCoordinates } from '../../types/world';
import { chunkOfKey } from '../chunkKeys';
import { StairPassage } from '../StairPassage';
import { type BuiltDream, builtDream } from './builtDream';

const frame = 1 / 60;
const { doorway, half, rise, flight } = escapeStairConfig;
const aside = doorway.aside;
/** Along z in the stair's frame: the middle of the landing by its doors, of the one at its back, and a step out of doors. */
const [near, far, outside] = [half[1] - 0.6, -half[1] + 0.6, half[1] + 1.9];

/** The corners of a walk up it, from before its lower door to just inside its upper, in its own frame. */
const wayUp: Vec2[] = [
    [-aside, near],
    [-aside, far],
    [aside, far],
    [aside, near],
    [-aside, near],
    [-aside, far],
    [aside, far],
    [aside, near],
];

/** Somebody who walks with their own legs about a dream that has an emergency stair in it. */
const climberIn = (dream: BuiltDream, { strangeness = 0, draws = [0, 0], isBuilt = true } = {}) => {
    const { layout, doors, physics } = dream;
    const intent: MovementIntent = { forward: 0, strafe: 0, gait: 'walking', crouching: false };
    const input = { movement: () => intent, consumeLook: () => [0, 0], standUp: () => {} } as unknown as PlayerInput;
    const player = new PlayerController(new PerspectiveCamera(), input, physics, () => 'concrete');
    const carried: { from: Vec3; to: Vec3; speed: Vec2 }[] = [];
    let drawn = 0;
    const enter = (room: ChunkCoordinates) => ({ ...dream.enter(room), coordinates: room });
    const chunkUnder = ([x, z]: Vec2) => {
        const { chunkSize } = worldConfig;
        return enter({ x: Math.floor(x / chunkSize), z: Math.floor(z / chunkSize) });
    };
    const passage = new StairPassage({
        chunkAt: chunkUnder,
        ensure: enter,
        isBuilt: () => isBuilt,
        doors,
        layout,
        carry: (to, turned) => {
            const before = player.speed;
            const { x, y, z } = player.position;
            player.carry(to, turned);
            carried.push({ from: [x, y, z], to, speed: [before, player.speed] });
        },
        draw: () => draws[drawn++ % draws.length],
    });
    const stairHere = (): StairPlace => {
        const { stair } = chunkUnder([player.position.x, player.position.z]);
        if (!stair) throw new Error('There is no stair here');
        return stair;
    };
    const doorAt = (stair: StairPlace): Door => {
        const door = chunkUnder([stair.middle[0], stair.middle[2]]).doors.find(
            ({ key }) => key === stair.doors[stair.end],
        );
        if (!door) throw new Error('The stair has no door');
        return door;
    };
    const inWorld = ({ middle, turns }: StairPlace, at: Vec2): Vec2 => {
        const [x, z] = inTurnedFrame(at, turns);
        return [middle[0] + x, middle[2] + z];
    };
    const step = () => {
        const { x, z } = player.position;
        const hung = dream.around([x, z]).flatMap((chunk) => chunk.doors.map((door) => ({ door, leaves: [] })));
        doors.update(frame, hung);
        player.update(frame);
        passage.update(frame, {
            position: [player.position.x, player.position.z],
            feet: player.position.y,
            yaw: player.yaw,
            pitch: player.pitch,
            strangeness,
        });
    };
    const high = () => player.position.y - stairHere().middle[1];
    /** Walks to a corner in the frame of the stair they are on by then. Returns whether they got there. */
    const walkTo = (corner: Vec2, limit = 12): boolean => {
        intent.forward = 1;
        for (let seconds = 0; seconds < limit; seconds += frame) {
            const aim = inWorld(stairHere(), corner);
            const way: Vec2 = [aim[0] - player.position.x, aim[1] - player.position.z];
            if (Math.hypot(...way) < 0.25) return true;

            player.yaw = yawAlong(way);
            step();
        }
        return false;
    };
    const wait = (seconds: number) => {
        intent.forward = 0;
        for (let passed = 0; passed < seconds; passed += frame) step();
    };
    return { player, passage, carried, stairHere, doorAt, inWorld, walkTo, wait, high };
};

/** A dream with a stair in it, and the chunks its two ends stand in. */
const stairIn = (seed: number, words: string) => {
    const dream = builtDream(seed, words);
    for (const room of dream.rooms) {
        dream.layout.dreamAhead(room);
        dream.layout.commitInfo(room);
        const [found] = Object.entries(dream.layout.save.lifts ?? {});
        if (found) return { dream, above: chunkOfKey(found[0]), below: found[1].room };
    }
    throw new Error('The dream has no stair');
};

/** Stands somebody before the door of the end of the stair in a chunk, that door standing open as it is found. */
const standBefore = (climber: ReturnType<typeof climberIn>, dream: BuiltDream, room: ChunkCoordinates) => {
    const { stair } = dream.enter(room);
    if (!stair) throw new Error('There is no stair');

    dream.doors.stand(stair.doors[stair.end], 1);
    const isFoot = stair.end === 'foot';
    const [x, z] = climber.inWorld(stair, [isFoot ? -aside : aside, outside]);
    climber.player.teleport([x, stair.middle[1] + (isFoot ? 0 : rise), z], 0);
};

describe('the emergency stair out of the metro', () => {
    const { dream, above, below } = stairIn(8, 'metro,winter,metro');

    it('is walked up from the line to the open country, each door shut but never locked behind', () => {
        const climber = climberIn(dream);
        standBefore(climber, dream, below);
        for (const corner of wayUp) expect(climber.walkTo(corner), `${corner} at ${climber.high()}`).toBe(true);
        expect(climber.carried).toHaveLength(1);
        expect(climber.stairHere().end).toBe('head');
        expect(climber.high()).toBeCloseTo(rise, 1);
        // In mid-stride: as fast as before, and on the same step.
        const [{ from, to, speed }] = climber.carried;
        expect(speed[1]).toBeCloseTo(speed[0], 5);
        const foot = dream.enter(below).stair?.middle[1] ?? 0;
        const head = dream.enter(above).stair?.middle[1] ?? 0;
        expect(to[1] - head).toBeCloseTo(from[1] - foot, 5);

        const door = climber.doorAt(climber.stairHere());
        expect(dream.doors.openness(door)).toBe(0);
        expect(dream.doors.isLocked(door)).toBe(false);
        dream.doors.toggle(door);
        climber.wait(3);
        expect(climber.walkTo([aside, outside])).toBe(true);
        expect(dream.chunkOf([climber.player.position.x, climber.player.position.z]).stair?.end).toBe('head');
    });

    it('is walked down again from there', () => {
        const climber = climberIn(dream);
        standBefore(climber, dream, above);
        for (const corner of [...wayUp].reverse())
            expect(climber.walkTo(corner), `${corner} at ${climber.high()}`).toBe(true);
        expect(climber.carried).toHaveLength(1);
        expect(climber.stairHere().end).toBe('foot');
        expect(climber.high()).toBeCloseTo(0, 1);
    });

    it('lets whoever turns back halfway out by the door they came in by', () => {
        const climber = climberIn(dream);
        standBefore(climber, dream, below);
        for (const corner of wayUp.slice(0, 3)) climber.walkTo(corner);
        for (const corner of wayUp.slice(0, 2).reverse()) expect(climber.walkTo(corner)).toBe(true);
        expect(climber.carried).toHaveLength(0);
        const door = climber.doorAt(climber.stairHere());
        expect(dream.doors.openness(door)).toBe(0);
        dream.doors.toggle(door);
        climber.wait(0.3);
        expect(dream.doors.openness(door)).toBeGreaterThan(0);
    });

    it('brings them to the other end before the last flight even where that is not built yet', () => {
        const climber = climberIn(dream, { isBuilt: false });
        standBefore(climber, dream, below);
        for (const corner of wayUp) expect(climber.walkTo(corner)).toBe(true);
        expect(climber.carried).toHaveLength(1);
        expect(climber.stairHere().end).toBe('head');
    });

    it('has a flight too many where the dream frays, and still comes out', () => {
        const climber = climberIn(dream, { strangeness: 1, draws: [0, 0.99] });
        standBefore(climber, dream, below);
        const round = wayUp.slice(4, 6);
        for (const corner of wayUp.slice(0, 6)) expect(climber.walkTo(corner)).toBe(true);
        // Each time round they come out on the first landing, where they ought to be on the third.
        for (let times = 1; times <= 2; times++) {
            expect(climber.carried).toHaveLength(times);
            expect(climber.high()).toBeCloseTo(flight.climb, 1);
            for (const corner of [...wayUp.slice(2, 4), ...round]) expect(climber.walkTo(corner)).toBe(true);
        }
        for (const corner of wayUp.slice(6)) expect(climber.walkTo(corner)).toBe(true);
        expect(climber.carried).toHaveLength(3);
        expect(climber.stairHere().end).toBe('head');
    });
});
