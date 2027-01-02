import { describe, expect, test } from 'vitest';
import { beasts, type Hunt, huntBegun, packSize } from '../../design/huntingBeasts';
import type { Beast } from '../../types/chunk';
import type { Vec3 } from '../../types/geometry';
import type { BeastHunt } from '../BeastHunt';
import { BeastPack, type PackPlace } from '../BeastPack';
import type { PassedBeast } from '../StandingBeasts';

const usual = { side: 1 as const, far: 0.5, slow: 1, extra: 0 };
const player: Vec3 = [0, 0, 0];
const { joined } = beasts.wreck;
if (!joined) throw new Error('Wrecks hunt alone');

/** A hunter that only stands where it is put, `distance` metres down +z from the player. */
type Puppet = { now?: { kind: Beast; hunt: Hunt; distance: number; at: [number, number] } };

/** A pack of puppets of `kind`, and what the player has walked past. */
const pack = (kind: Beast, lying: PassedBeast[]) => {
    const puppets: Puppet[] = [];
    const places: PackPlace[] = [];
    const woken: string[] = [];
    /** Which of them reach the player as they next move. */
    const reaching = new Set<number>();
    const beastPack = new BeastPack(
        packSize,
        (index, place) => {
            const puppet: Puppet = {};
            puppets[index] = puppet;
            places[index] = place;
            return {
                get now() {
                    return puppet.now;
                },
                prepare: () => undefined,
                isReady: () => true,
                begin: (_variation: unknown, key: string) => {
                    const found = lying.findIndex((each) => each.key === key);
                    const distance = lying[found]?.distance ?? 12;
                    if (found >= 0) lying.splice(found, 1);
                    woken.push(key);
                    puppet.now = { kind, hunt: { ...huntBegun() }, distance, at: [0, distance] };
                    return true;
                },
                abandon: () => {
                    if (puppet.now) puppet.now.hunt = { ...puppet.now.hunt, state: 'stone' };
                },
                update: () => {
                    if (puppet.now?.hunt.state === 'hunting' && reaching.has(index))
                        puppet.now.hunt = { ...puppet.now.hunt, state: 'caught' };
                },
                colliders: () => [],
            } as unknown as BeastHunt;
        },
        () => lying,
    );
    const run = (seconds: number) => {
        for (let t = 0; t < seconds; t += 0.1)
            beastPack.update({ deltaSeconds: 0.1, feet: player, eyeHeight: 1.6, speed: 1 });
    };
    return { beastPack, puppets, places, woken, reaching, run };
};
const lyingAt = (...distances: number[]): PassedBeast[] =>
    distances.map((distance, index) => ({ key: `w${index}`, beast: 'wreck', cut: { stone: 'rustDeep' }, distance }));

describe('the beasts that hunt together', () => {
    test('others they have walked past get up one after another, and never more than there may be', () => {
        const { beastPack, woken, run } = pack('wreck', lyingAt(9, 12, 14, 18));
        run(60);
        expect(woken).toEqual([]);
        beastPack.begin(usual, 'first', player);
        run(joined.every[0] - 1);
        expect(woken).toEqual(['first']);
        run(joined.every[1]);
        expect(woken.length).toBeGreaterThan(1);
        run(200);
        expect(woken).toEqual(['first', 'w0', 'w1']);
    });

    test('a wolf that hunts is never taken for the goat', () => {
        const { beastPack } = pack('wolf', lyingAt(20));
        beastPack.begin(usual, 'w0', player);
        expect(beastPack.now?.kind).toBe('wolf');
        expect(beastPack.nowOf('wolf')?.distance).toBe(20);
        expect(beastPack.nowOf('goat')).toBeUndefined();
    });

    test('leave alone what is not of their kind, and a wolf hunts alone', () => {
        const other = pack('wreck', [
            { key: 'w0', beast: 'wolf', cut: { stone: 'basalt', breed: 'old' }, distance: 9 },
        ]);
        other.beastPack.begin(usual, 'first', player);
        other.run(100);
        expect(other.woken).toEqual(['first']);
        const wolf = pack('wolf', lyingAt(9));
        wolf.beastPack.begin(usual, 'first', player);
        wolf.run(100);
        expect(wolf.woken).toEqual(['first']);
    });

    test('break down once one of them has the player, which is the hunt that counts', () => {
        const { beastPack, puppets, reaching, run } = pack('wreck', lyingAt(9, 14));
        beastPack.begin(usual, 'first', player);
        run(60);
        expect(beastPack.now?.distance).toBe(9);
        // Two reach them in the same frame, and only one has them.
        reaching.add(1).add(2);
        run(0.1);
        expect(beastPack.now?.hunt.state).toBe('caught');
        expect(puppets.map(({ now }) => now?.hunt.state)).toEqual(['stone', 'caught', 'stone']);
    });

    test('keep off the heels of whichever is nearer the player, and only one of them is heard', () => {
        const { beastPack, places, run } = pack('wreck', lyingAt(9));
        beastPack.begin(usual, 'first', player);
        run(40);
        const [first, second] = places;
        // The first stands 12 m off, the second 9 m.
        expect(first.hasRoom([0, 0, 9 + joined.apart / 2])).toBe(false);
        expect(first.hasRoom([0, 0, 9 + joined.apart * 1.5])).toBe(true);
        expect(second.hasRoom([0, 0, 11.8])).toBe(true);
        expect([first.isHeard(), second.isHeard()]).toEqual([true, false]);
    });
});
