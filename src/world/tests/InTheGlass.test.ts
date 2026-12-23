import { describe, expect, test } from 'vitest';
import { freshStatue, inGlassConfig } from '../../design/dreamerStatue';
import type { Vec3 } from '../../types/geometry';
import type { GlassPlace, StatueMemory } from '../../types/statue';
import { acrossGlass, type InGlassState, InTheGlass, isSeenInGlass } from '../InTheGlass';

/** A glass on the north wall of a room, facing south, and someone in the corner by the door four metres off. */
const place: GlassPlace = {
    middle: [8, 1.6, 0],
    facing: [0, 1],
    halfWidth: 0.85,
    stands: { feet: [6.7, 0, 4], turn: Math.PI },
};
const atBasin: Vec3 = [8, 1.62, 1];

const washroom = (memory: StatueMemory = freshStatue(), again = false) => {
    const world = { inView: false, ready: true, stood: 0, left: 0, changedInView: false };
    const change = () => {
        if (world.inView) world.changedInView = true;
    };
    const inGlass = new InTheGlass(
        memory,
        {
            prepare: () => {},
            isReady: () => world.ready,
            couldBeSeen: () => world.inView,
            arrive: () => {
                change();
                world.stood++;
            },
            leave: () => {
                change();
                world.left++;
            },
        },
        again,
    );
    const run = (seconds: number, state: Partial<InGlassState> = {}) => {
        for (let t = 0; t < seconds; t += 0.05)
            inGlass.update({
                deltaSeconds: 0.05,
                active: true,
                place,
                elsewhere: false,
                eye: atBasin,
                yaw: 0,
                ...state,
            });
    };
    /** Looks into the glass, then turns round. */
    const look = (seconds: number) => {
        world.inView = true;
        run(seconds);
        world.inView = false;
        run(1, { yaw: Math.PI });
    };
    return { world, inGlass, memory, run, look };
};

describe('where a looking-glass shows someone', () => {
    test('is where the line to their likeness behind it crosses it', () => {
        expect(acrossGlass(place, [6.7, 1.62, 1])).toBeCloseTo(-1.3);
        // One metre out, they four: a fifth of the way from the eye across to them.
        expect(acrossGlass(place, atBasin)).toBeCloseTo(-0.26);
        expect(acrossGlass(place, [8, 1.62, -1])).toBeUndefined();
    });

    test('is seen only facing it, and from where it falls within the glass', () => {
        expect(isSeenInGlass(place, atBasin, 0)).toBe(true);
        expect(isSeenInGlass(place, atBasin, Math.PI)).toBe(false);
        expect(isSeenInGlass(place, [5.5, 1.62, 2], -0.8)).toBe(false);
        expect(isSeenInGlass(place, [8, 1.62, inGlassConfig.sight + 1], 0)).toBe(false);
    });
});

describe('the one in the looking-glass', () => {
    test('is there before it comes into view, and gone once they have been seen and left', () => {
        const { world, inGlass, memory, run, look } = washroom();
        run(0.1, { yaw: Math.PI });
        expect(inGlass.standsIn).toBe(place);
        look(2);
        expect(inGlass.standsIn).toBeUndefined();
        expect(memory.mirrored).toBe(true);
        look(2);
        run(5, { yaw: Math.PI });
        expect(world).toMatchObject({ stood: 1, left: 1, changedInView: false });
    });

    test('waits for someone who only glanced', () => {
        const { inGlass, memory, run, look } = washroom();
        run(0.1, { yaw: Math.PI });
        look(inGlassConfig.seen / 2);
        expect(inGlass.standsIn).toBe(place);
        expect(memory.mirrored).toBeUndefined();
    });

    test('never comes into a glass in view, nor before it is carved', () => {
        const { world, inGlass, run } = washroom();
        world.inView = true;
        run(3);
        expect(inGlass.standsIn).toBeUndefined();
        world.inView = false;
        world.ready = false;
        run(3);
        expect(inGlass.standsIn).toBeUndefined();
    });

    test('makes way for the statue standing elsewhere, and does not come after their last meeting', () => {
        const { inGlass, memory, run } = washroom();
        run(1, { yaw: Math.PI });
        run(1, { yaw: Math.PI, elsewhere: true });
        expect(inGlass.standsIn).toBeUndefined();
        run(1, { yaw: Math.PI, elsewhere: true });
        expect(inGlass.standsIn).toBeUndefined();
        memory.unburdened = true;
        run(1, { yaw: Math.PI });
        expect(inGlass.standsIn).toBeUndefined();
    });

    test('comes back again and again to someone trying it out, and is not remembered', () => {
        const { world, memory, run, look } = washroom(freshStatue(), true);
        run(0.1, { yaw: Math.PI });
        look(2);
        look(2);
        expect(world.stood).toBeGreaterThan(1);
        expect(memory.mirrored).toBeUndefined();
    });
});
