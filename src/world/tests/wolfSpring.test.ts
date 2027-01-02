import { beasts, caughtTimes, huntBegun, huntConfig, springOf } from '../../design/huntingBeasts';
import { lurkingConfig } from '../../design/lurkingWolf';
import { wolfBreeds } from '../../design/wolfBreeds';
import type { BeastPose } from '../../rendering/beastPose';
import { pose } from '../../rendering/tests/beastPoses';
import { typedKeys } from '../../shared/objects';
import type { WolfBreed } from '../../types/chunk';
import type { Vec3 } from '../../types/geometry';
import { leapAt } from '../BeastHunt';
import { headOf, springAt } from '../wolfSpring';

const spring = springOf('wolf');
if (!spring) throw new Error('The wolf does not spring');

const { gathers, flies } = spring;
const { lands, shuts } = caughtTimes('wolf');

/** Someone at the middle of the floor, and a wolf `off` metres from them that has caught them. */
const caught = ({
    breed = 'watchful',
    size = 1,
    off = 2,
    eyeHeight = 1.62,
    rate = 60,
    ...held
}: Partial<BeastPose> & { breed?: WolfBreed; size?: number; off?: number; eyeHeight?: number; rate?: number }) => {
    const wolf: Parameters<typeof leapAt>[0] = {
        kind: 'wolf',
        breed,
        hunt: { ...huntBegun(), state: 'caught' },
        feet: [0, 0, off],
        turn: Math.PI,
        size,
        pose: pose(held),
    };
    const player = { feet: [0, 0, 0] as Vec3, eyeHeight, deltaSeconds: 1 / rate };
    const until = (seconds: number) => {
        while (wolf.hunt.seconds < seconds - 1e-6) {
            wolf.hunt = { ...wolf.hunt, seconds: wolf.hunt.seconds + 1 / rate };
            leapAt(wolf, player);
        }
        return wolf;
    };
    return { wolf, player, until };
};

describe('the spring of the wolf', () => {
    it('begins crouched, bursts, gapes, and closes its jaws round them as their eyes begin to shut', () => {
        expect(springAt(gathers, spring)).toMatchObject({ coil: 1, leap: 0, bitten: 0 });
        expect(springAt(gathers + flies / 2, spring).leap).toBeGreaterThan(0.65);
        expect(springAt(lands, spring)).toMatchObject({ coil: 0, leap: 1, bitten: 0 });
        expect(springAt(shuts, spring).bitten).toBe(1);
        expect(springAt(shuts, spring).gape).toBeLessThan(springAt(lands, spring).gape);
    });

    it.each([30, 60, 144])('stays put until it lets go, and is there as it lands, at %i pictures a second', (rate) => {
        const { wolf, until } = caught({ rate });
        until(gathers - 1 / rate);
        expect(wolf.feet).toEqual([0, 0, 2]);
        until(lands + 1 / rate);
        expect(wolf.feet[2] - beasts.wolf.leap.stops).toBeLessThan(0.15);
        expect(wolf.pose.leap).toBe(1);
    });

    it.each([
        ...typedKeys(wolfBreeds).map((breed) => {
            const { size } = wolfBreeds[breed];
            return { breed, size, off: huntConfig.reach * size };
        }),
        { breed: lurkingConfig.breed, size: lurkingConfig.size, off: lurkingConfig.reach },
    ])('has its head right before their eyes, $breed and $size times as large, however low they or it are', (wolf) => {
        for (const eyeHeight of [1.62, 0.98])
            for (const low of [0, 1]) {
                const [x, y, z] = headOf(caught({ ...wolf, eyeHeight, low }).until(lands + 0.05));
                const said = `${low ? 'on its belly' : 'on its feet'}, eyes at ${eyeHeight}`;
                expect(Math.abs(x), said).toBeLessThan(0.01);
                expect(y - eyeHeight, said).toBeGreaterThan(0);
                expect(y - eyeHeight, said).toBeLessThan(0.16 * wolf.size);
                expect(z, said).toBeLessThan(0.5 * wolf.size);
            }
    });

    it('goes down with whoever it bears down', () => {
        const { player, until } = caught({
            breed: lurkingConfig.breed,
            size: lurkingConfig.size,
            off: lurkingConfig.reach,
        });
        until(lands);
        player.eyeHeight = 0.97;
        const [, y] = headOf(until(shuts));
        expect(Math.abs(y - player.eyeHeight)).toBeLessThan(0.25);
    });
});
