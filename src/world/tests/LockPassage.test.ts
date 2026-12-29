import { seaLockConfig } from '../../design/seaLock';
import type { Door } from '../../types/doors';
import type { QuarterTurns, Vec2, Vec3 } from '../../types/geometry';
import { DoorSystem, shuttingSeconds } from '../DoorSystem';
import { type BasinFlow, LockBasin } from '../LockBasin';
import { type LockChunk, LockPassage } from '../LockPassage';
import type { LockPhase } from '../SeaLock';

const frame = 1 / 30;

/** The two ends of a lock between the sea and the dry, or either end of a lift. */
type End = 'sea' | 'land' | 'lift';

/** Water that only comes and goes, a metre in four seconds: how it really runs is `LockBasin`'s own to show. */
class PlainWater extends LockBasin {
    override update(deltaSeconds: number, flow: BasinFlow): void {
        const change = flow === 'filling' ? 0.25 : flow === 'draining' ? -0.25 : 0;
        this.fill(Math.max(0, Math.min(seaLockConfig.height, this.level + change * deltaSeconds)));
    }
}

const doorOf = (key: string, stands: 0 | 1): Door => ({
    key,
    style: 'blast',
    motion: 'swing',
    leaves: [{ hinge: [-50, 0], closed: [1, 0], width: 1, swing: 1, maxAngle: 1.75, travel: 0 }],
    height: 2.1,
    thickness: 0.09,
    bottom: 0,
    center: [-50, 0],
    normal: [0, 1],
    halfWidth: 0.5,
    initial: stands,
    ...(stands ? {} : { sealed: true }),
});

/** One end of a lock in a chunk of its own, with its door open and the other sealed, or one end of a lift, which has one door. */
const chunkWith = (end: End, x: number, middle: Vec3, turns: QuarterTurns): LockChunk => {
    if (end === 'lift') {
        const door = doorOf(`lift ${x}`, 1);
        return { coordinates: { x, z: 0 }, doors: [door], lock: { end, middle, turns, doors: { lift: door.key } } };
    }
    const doors = { sea: `${end} sea`, land: `${end} land` };
    return {
        coordinates: { x, z: 0 },
        doors: [doorOf(doors.sea, end === 'sea' ? 1 : 0), doorOf(doors.land, end === 'land' ? 1 : 0)],
        lock: { end, middle, turns, doors },
    };
};

/** A lock and someone in it, by where they stand on the floor of the world. */
const lockedIn = (start: End, { leads = true, builtAfter = 0 } = {}) => {
    const isLift = start === 'lift';
    const sea = chunkWith(isLift ? 'lift' : 'sea', 0, [8, -40, 8], 0);
    const land = chunkWith(isLift ? 'lift' : 'land', 5, [88, 3, 8], 1);
    const doors = new DoorSystem({});
    const body = { position: [...middleOf(start === 'land' ? land : sea)] as Vec2, turned: 0, feet: 0 };
    let seconds = 0;
    const chunkAt = ([x]: Vec2) => (x < 16 ? sea : x >= 80 ? land : undefined);
    const passage = new LockPassage(
        {
            chunkAt,
            ensure: ({ x }) => (x === 0 ? sea : land),
            isBuilt: () => seconds >= builtAfter,
            doors,
            layout: {
                lockRoomOf: () => (leads ? land.coordinates : undefined),
                lockSeaOf: () => (leads ? sea.coordinates : undefined),
                liftFarEnd: ({ x }) => (leads ? (x === 0 ? land : sea).coordinates : undefined),
            },
            arrive: ([x, y, z], turned) => {
                body.position = [x, z];
                body.feet = y;
                body.turned = turned;
            },
        },
        new PlainWater(),
    );
    const phases: LockPhase[] = [];
    const run = (until: () => boolean, most = 60): number => {
        const from = seconds;
        while (!until() && seconds - from < most) {
            seconds += frame;
            const hung = [...sea.doors, ...land.doors].map((door) => ({ door, leaves: [] }));
            doors.update(frame, hung);
            passage.update(frame, { position: body.position, velocity: [0, 0] });
            if (phases.at(-1) !== passage.lock.phase) phases.push(passage.lock.phase);
        }
        return seconds - from;
    };
    return { sea, land, doors, body, passage, phases, run };
};

const middleOf = ({ lock }: LockChunk): Vec2 => (lock ? [lock.middle[0], lock.middle[2]] : [0, 0]);

const nearDoor = ({ doors }: LockChunk): Door => {
    const door = doors.find(({ sealed }) => !sealed);
    if (!door) throw new Error('The end has no door that opens');
    return door;
};

describe('the way through a lock', () => {
    it('shuts and drains round whoever walks in from the sea, and lets them out on the same step at the dry end', () => {
        const { sea, land, doors, body, passage, phases, run } = lockedIn('sea');
        body.position = [8 + 0.6, 8 - 1.1];
        run(() => passage.lock.isSealed);
        expect(doors.openness(nearDoor(sea))).toBe(0);
        run(() => passage.lock.phase === 'open' && passage.place?.end === 'land');
        expect(phases).toEqual([
            'open',
            'shutting',
            'bolting',
            'draining',
            'dripping',
            'dimming',
            'lighting',
            'releasing',
            'open',
        ]);
        // The dry end is turned a quarter from the other, and so is where they stand in it.
        expect(body.position[0]).toBeCloseTo(88 - 1.1);
        expect(body.position[1]).toBeCloseTo(8 - 0.6);
        expect(body.feet).toBe(3);
        expect(body.turned).toBeCloseTo(Math.PI / 2);
        run(() => doors.openness(nearDoor(land)) === 1, 8);
        expect(doors.openness(nearDoor(land))).toBe(1);
        // The door they came in by stands as it was found.
        expect(doors.openness(nearDoor(sea))).toBe(1);
        run(() => passage.isWorking, 10);
        expect(passage.isWorking).toBe(false);
    });

    it('takes them back down when they shut its door on themselves, and fills before it opens on the sea', () => {
        const { land, doors, passage, phases, run } = lockedIn('land');
        run(() => passage.isWorking, 5);
        expect(passage.isWorking).toBe(false);
        doors.toggle(nearDoor(land));
        run(() => passage.lock.phase === 'filling');
        expect(passage.held?.level).toBeCloseTo(-40, 1);
        expect(passage.held?.shut).toBe(1);
        run(() => !passage.isWorking);
        expect(phases).toEqual(['open', 'bolting', 'dimming', 'lighting', 'filling', 'releasing', 'open']);
        expect(passage.place?.end).toBe('sea');
        expect(passage.held?.level).toBeUndefined();
        // It waits for them to go before it takes anybody else.
        run(() => passage.isWorking, 10);
        expect(passage.isWorking).toBe(false);
    });

    it('fills again and lets them back out where it leads nowhere', () => {
        const { passage, phases, run } = lockedIn('sea', { leads: false });
        run(() => phases.length > 1 && !passage.isWorking);
        expect(phases).toEqual(['open', 'shutting', 'bolting', 'draining', 'dripping', 'filling', 'releasing', 'open']);
        expect(passage.place?.end).toBe('sea');
    });

    it('opens again if they step back out before its door is home', () => {
        const { sea, doors, body, passage, run } = lockedIn('sea');
        run(() => passage.lock.phase === 'shutting');
        run(() => false, shuttingSeconds(nearDoor(sea)) / 3);
        body.position = [8, 8 + seaLockConfig.half[1] + 1];
        run(() => doors.openness(nearDoor(sea)) === 1, 10);
        expect(doors.openness(nearDoor(sea))).toBe(1);
        expect(passage.isWorking).toBe(false);
    });

    it('answers no hand on its doors while it works', () => {
        const { land, sea, doors, passage, run } = lockedIn('sea');
        const inFront = nearDoor(sea);
        const aim = () => doors.aimed([-50, 1.6, 1.5], [0, 0, -1], [inFront]);
        expect(aim()).toBe(inFront);
        run(() => passage.lock.phase === 'draining');
        expect(aim()).toBeUndefined();
        run(() => passage.place?.end === 'land' && !passage.isWorking);
        expect(doors.aimed([-50, 1.6, 1.5], [0, 0, -1], [nearDoor(land)])).toBe(nearDoor(land));
    });

    it('stays drained until its far end is built, but not for ever', () => {
        const { passage, run } = lockedIn('sea', { builtAfter: 1000 });
        run(() => passage.lock.phase === 'dripping');
        expect(passage.ahead).toEqual({ x: 5, z: 0 });
        const waited = run(() => passage.lock.phase !== 'dripping');
        expect(waited).toBeGreaterThan(8);
        expect(waited).toBeLessThan(16);
        run(() => passage.lock.phase === 'releasing');
        expect(passage.ahead).toBeUndefined();
    });
});

describe('the way in a lift of the metro', () => {
    it('shuts on whoever steps in, goes for a while, and opens at its other end on the same step', () => {
        const { sea: here, land: there, doors, body, passage, phases, run } = lockedIn('lift');
        body.position = [8 + 0.4, 8 - 0.7];
        run(() => passage.lock.phase === 'riding');
        expect(doors.openness(nearDoor(there))).toBe(0);
        const ridden = run(() => passage.lock.phase === 'releasing');
        expect(ridden).toBeGreaterThan(4);
        run(() => !passage.isWorking);
        expect(phases).toEqual(['open', 'shutting', 'bolting', 'dimming', 'lighting', 'riding', 'releasing', 'open']);
        expect(body.position[0]).toBeCloseTo(88 - 0.7);
        expect(body.position[1]).toBeCloseTo(8 - 0.4);
        expect(body.feet).toBe(3);
        expect(passage.held).toBeUndefined();
        run(() => doors.openness(nearDoor(there)) === 1, 8);
        expect(doors.openness(nearDoor(there))).toBe(1);
        expect(doors.openness(nearDoor(here))).toBe(1);
        // It waits for them to get out before it goes again.
        run(() => passage.isWorking, 10);
        expect(passage.isWorking).toBe(false);
    });

    it('takes them back once they have stepped out and in again', () => {
        const { body, passage, run } = lockedIn('lift');
        run(() => passage.lock.phase === 'releasing');
        run(() => !passage.isWorking);
        body.position = [93, 8];
        run(() => false, 0.2);
        body.position = [88, 8];
        run(() => passage.lock.phase === 'riding');
        expect(body.feet).toBe(-40);
    });

    it('lets them out where they got in, if it goes nowhere', () => {
        const { passage, phases, run } = lockedIn('lift', { leads: false });
        run(() => phases.length > 1 && !passage.isWorking);
        expect(phases).toEqual(['open', 'shutting', 'bolting', 'releasing', 'open']);
    });
});
