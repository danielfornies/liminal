import { describe, expect, test } from 'vitest';
import { cabinSkin } from '../../construction/props/jetliner/cabin';
import { doorways } from '../../construction/props/jetliner/draw';
import { carSkin } from '../../construction/props/metroCar';
import type { Skin } from '../../construction/Skin';
import type { ChunkInfo } from '../../types/chunk';
import { type Mood, moods } from '../../types/moods';
import { waitingIn } from '../waitingStatues';
import { wearOf, wearStateOf, wearStates } from '../wear';

const roomOf = (mood?: Mood, hold?: number): Pick<ChunkInfo, 'record'> => ({
    record: { zone: 'metro', archetype: 'metroPlatform', variant: 0, mood, hold },
});

const trianglesOf = (skin: Skin, material: Parameters<Skin['face']>[0]): number =>
    (skin.parts.get(material)?.positions.length ?? 0) / 9;

describe('wear', () => {
    test('leaves a hopeful place as it was kept, and wrecks a menacing one', () => {
        expect(wearStateOf(wearOf(roomOf('hopeful', 1)))).toBe('kept');
        expect(wearStateOf(wearOf(roomOf('menacing', 1)))).toBe('wrecked');
        expect(wearStateOf(wearOf(roomOf()))).toBe('kept');
    });

    test('goes further the firmer the mood holds', () => {
        for (const mood of moods) {
            const [loose, firm] = [0, 1].map((hold) => wearOf(roomOf(mood, hold)));
            expect(firm, mood).toBeGreaterThanOrEqual(loose);
            expect(firm, mood).toBeLessThanOrEqual(1);
        }
    });

    test('puts nobody in the seats of a calm airport, and a queue in an uncanny one', () => {
        expect(waitingIn(roomOf('serene', 1))).toEqual({ seated: 0, queue: 0, isTurned: false });
        expect(waitingIn(roomOf('creepy', 1)).queue).toBeGreaterThan(2);
        expect(waitingIn(roomOf('menacing', 1)).isTurned).toBe(true);
    });

    test('breaks more of a train the further gone it is', () => {
        const glass = wearStates.map((wear) =>
            trianglesOf(
                carSkin({ ends: ['cab', 'cab'], open: [undefined, undefined], through: [false, false], wear, look: 0 }),
                'shatteredGlass',
            ),
        );
        expect(glass[0]).toBe(0);
        expect(glass[1]).toBe(0);
        expect(glass[3]).toBeGreaterThan(glass[2]);
    });

    test('lets the masks down in the cabin of a plane that was left', () => {
        const masks = wearStates.map((state) => trianglesOf(cabinSkin(doorways(), state), 'plasticYellow'));
        expect(masks[0]).toBe(0);
        expect(masks[3]).toBeGreaterThan(masks[2]);
    });
});
