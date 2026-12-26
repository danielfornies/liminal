import { afterEach, describe, expect, test, vi } from 'vitest';
import { statueConfig } from '../../design/dreamerStatue';
import { SeededRandom } from '../../shared/random';
import type { Vec3 } from '../../types/geometry';
import type { Standing } from '../../types/statue';
import type { Collider } from '../../types/world';
import { hiddenByWalls } from '../footholds';
import { type AheadWorld, type SettingOut, WayAhead } from '../WayAhead';

const wall = (x0: number, x1: number, z0: number, z1: number): Collider => ({
    shape: 'box',
    x0,
    x1,
    z0,
    z1,
    wall: true,
});

/** A room 16 m square, and a doorway in its far wall to a second one, past it. */
const twoRooms: Collider[] = [
    wall(0, 6, -0.2, 0),
    wall(7.6, 16, -0.2, 0),
    wall(-0.2, 0, -16, 16),
    wall(16, 16.2, -16, 16),
    wall(0, 16, -16.2, -16),
    wall(0, 16, 16, 16.2),
];
const start: Vec3 = [3, 0, 10];
/** Just within the doorway, so that it lights the faces turned to whoever comes in. */
const lamp = { position: [6.8, 2.6, -1] as Vec3, candela: 60 };

const worldOf = (changes: Partial<AheadWorld> = {}, colliders = twoRooms): AheadWorld => ({
    floorAt: () => ({ height: 0, water: false, surface: 0 }),
    colliders: ({ x, z }) => (x === 0 && (z === 0 || z === -1) ? colliders : undefined),
    mayStand: () => true,
    hidden: (feet) => hiddenByWalls(colliders, [start[0], 1.6, start[2]], feet, 1.1),
    lamps: () => [lamp],
    isOnTheWay: () => true,
    ...changes,
});

/** What a whole search finds. Each draws the same chances, so two over the same floor weigh the same ways on. */
const found = (world: AheadWorld, settingOut: Partial<SettingOut> = {}) => {
    const random = new SeededRandom(7);
    vi.spyOn(Math, 'random').mockImplementation(() => random.next());
    return new WayAhead(world, { from: start, heading: [0, -1], soonest: 5, ...settingOut }).advance(60_000);
};

const look = (changes: Partial<AheadWorld> = {}, colliders = twoRooms, soonest = 5) =>
    found(worldOf(changes, colliders), { soonest });

describe('WayAhead', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    test('finds a place in the next room, hidden from here and faced towards whoever comes in', () => {
        const standing = look();
        if (!standing || standing === 'looking') throw new Error('found no place');

        const [x, , z] = standing.feet;
        expect(z).toBeLessThan(-1);
        expect(hiddenByWalls(twoRooms, [start[0], 1.6, start[2]], standing.feet, 1.1)).toBe(true);
        // It looks towards the doorway it is met through.
        expect(Math.sin(standing.turn) * (6.8 - x) + Math.cos(standing.turn) * (0 - z)).toBeGreaterThan(0);
        expect(Math.hypot(6.8 - x, z)).toBeLessThan(statueConfig.warning.seenFrom[1] + 2);
    });

    test('finds none in one open room, in the dark, lit from behind, or where it may not stand', () => {
        expect(look({}, twoRooms.slice(2))).toBeUndefined();
        expect(look({ lamps: () => [] })).toBeUndefined();
        expect(look({ lamps: () => [{ ...lamp, position: [6.8, 2.6, -15.9] }] })).toBeUndefined();
        expect(look({ mayStand: () => false })).toBeUndefined();
    });

    test('openly, stands in plain view of where they are too, as long as they look elsewhere, and in daylight', () => {
        const openly = (changes: Partial<AheadWorld>) =>
            found(worldOf({ hidden: () => true, ...changes }, twoRooms.slice(2)), { openly: true });
        const standing = openly({ lamps: () => [], isInDaylight: () => true });
        if (!standing || standing === 'looking') throw new Error('found no place');

        const [x, , z] = standing.feet;
        expect(Math.hypot(x - start[0], z - start[2])).toBeGreaterThan(statueConfig.warning.seenFrom[0]);
        expect(openly({ lamps: () => [], isInDaylight: () => false })).toBeUndefined();
        expect(openly({ hidden: () => false })).toBeUndefined();
    });

    test('keeps out of rooms not built, and from behind doors that will not open', () => {
        expect(look({ colliders: ({ x, z }) => (x === 0 && z === 0 ? twoRooms : undefined) })).toBeUndefined();
        const locked: Collider = { shape: 'segment', from: [6, -0.1], to: [7.6, -0.1], radius: 0.03 };
        expect(look({}, [...twoRooms, locked])).toBeUndefined();
    });

    test('keeps to where it stands already, unless hardly any way leads past there any more', () => {
        const from = (standing: Standing) => found(worldOf(), { standing });
        const standing = look();
        if (!standing || standing === 'looking') throw new Error('found no place');

        expect(from(standing)).toBe(standing);
        // Turned away from the door it is met through, it shows its palm to nobody.
        const turnedAway = { ...standing, turn: standing.turn + Math.PI };
        expect(from(turnedAway)).not.toBe(turnedAway);
        const passedBy: Standing = { feet: [15, 0, 15], turn: 0 };
        expect(from(passedBy)).not.toBe(passedBy);
    });

    test('takes its time a little each frame', () => {
        const search = new WayAhead(worldOf(), { from: start, heading: [0, -1], soonest: 5 });
        expect(search.advance(0)).toBe('looking');
    });
});
