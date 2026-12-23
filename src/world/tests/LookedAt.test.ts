import { describe, expect, test } from 'vitest';
import { freshStatue } from '../../design/dreamerStatue';
import type { Sight } from '../../types/dreamer';
import type { Collider } from '../../types/world';
import { LookedAt, type LookingWorld } from '../LookedAt';
import { shownPast } from '../lookingPlaces';
import { WorldPhysics } from '../WorldPhysics';

const horse = { kind: 'animal', species: 'horse' } as const;

/**
 * A row of open rooms running east, a horse in the one ahead at `[24, 8]`, or a painting of one on a wall
 * along its north side; the player in the first.
 */
const row = ({ walls = [] as Collider[], thing = [24, 8] as [number, number], radius = 0.5 } = {}) => {
    const sight: Sight = { position: thing, radius, tone: 'wondrous', motif: horse };
    const discovered = new Set<number>();
    const chunk = { colliders: walls, floorRegions: [], elevation: 0, ground: () => 0 };
    const physics = new WorldPhysics({ around: () => [chunk as never], chunkAt: () => chunk as never });
    const world: LookingWorld = {
        physics,
        around: () => [{ doors: [], seats: [], fixtures: [] }],
        builtZone: () => 'gallery',
        wayOn: ({ x }) => (x < 3 ? { side: 'e', shape: { kind: 'open' }, height: 0 } : undefined),
        inSight: () => true,
        room: ({ x, z }) => ({ sights: x === 1 && z === 0 ? [sight] : [], colliders: x === 1 && z === 0 ? walls : [] }),
        isDiscovered: ({ x }) => discovered.has(x),
        couldBeSeen: () => false,
    };
    const memory = { ...freshStatue(), looked: { at: [horse] } };
    const lookedAt = new LookedAt(world, memory);
    const find = () => {
        for (let frame = 0; frame < 100; frame++) {
            const found = lookedAt.advance(0.05, [8, 8]);
            if (found) return found;
        }
        return undefined;
    };
    return { discovered, find, lookedAt };
};

/** Which way a standing faces, as `[x, z]`. */
const facing = (turn: number) => [Math.sin(turn), Math.cos(turn)].map((each) => Math.round(each * 100) / 100 + 0);

describe('where the statue stands to look', () => {
    test('is a few steps off, facing the thing, its back three-quarters to the way in, the thing showing past it', () => {
        const { find } = row();
        const found = find();
        const [x, , z] = found?.standing.feet ?? [0, 0, 0];
        expect(Math.hypot(x - 24, z - 8)).toBeCloseTo(0.5 * 1.35 + 1.3, 5);
        const towards = Math.atan2(24 - x, 8 - z);
        expect(found?.standing.turn).toBeCloseTo(towards, 5);
        expect(shownPast([17.5, 8], [x, z], { position: [24, 8], radius: 0.5 })).toBeGreaterThanOrEqual(0.55);
    });

    test('is out from the wall before a thing hung on it, or a little to one side of it', () => {
        const wall: Collider = { shape: 'box', wall: true, x0: 16, x1: 32, z0: 2.6, z1: 3 };
        const found = row({ walls: [wall], thing: [24, 3.02] }).find();
        const [x, , z] = found?.standing.feet ?? [0, 0, 0];
        expect(z).toBeGreaterThan(3.02);
        expect(Math.abs(x - 24)).toBeLessThanOrEqual(Math.sin(0.6) * 3);
        expect(shownPast([17.5, 8], [x, z], { position: [24, 3.02], radius: 0.5 }, [0, 1])).toBeGreaterThanOrEqual(
            0.55,
        );
    });

    test('hides little of a thing seen past its side, and much of one seen straight over its shoulders', () => {
        const thing: Sight = { position: [0, 0], radius: 0.5 };
        expect(shownPast([0, 8], [0, 2], thing)).toBeLessThan(0.55);
        expect(shownPast([0, 8], [1.2, 1.6], thing)).toBe(1);
    });

    test('is nowhere for a thing too little to be made out past it', () => {
        expect(row({ radius: 0.1 }).find()).toBeUndefined();
    });

    test('is nowhere once they have walked into the room', () => {
        const { discovered, find, lookedAt } = row();
        expect(find()).toBeDefined();
        discovered.add(1);
        expect(lookedAt.advance(0.05, [8, 8])).toBeUndefined();
    });
});
