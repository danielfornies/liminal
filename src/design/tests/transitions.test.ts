import { zoneIds } from '../../types/world';
import { proceduralZone } from '../../world/zoneMap';
import { chunkStrangeness } from '../strangeness';
import { kinship, transitionConfig, yieldsTo } from '../transitions';
import { zones } from '../zones';

describe('kinship', () => {
    test('is symmetric, and every zone is itself', () => {
        for (const a of zoneIds) {
            expect(kinship(a, a)).toBe('same');
            for (const b of zoneIds) expect(kinship(a, b)).toBe(kinship(b, a));
        }
    });

    test('the back-of-house is kin to everything', () => {
        for (const zone of zoneIds) expect(kinship('service', zone)).not.toBe('foreign');
    });

    test('themes of one family are kin, unrelated ones are not', () => {
        expect(kinship('spa', 'sauna')).toBe('kin');
        expect(kinship('hotel', 'palace')).toBe('kin');
        expect(kinship('office', 'hotel')).toBe('foreign');
        expect(kinship('sauna', 'parking')).toBe('foreign');
    });

    test('of two unrelated zones exactly one gives way', () => {
        for (const a of zoneIds)
            for (const b of zoneIds) if (a !== b) expect(yieldsTo(7, a, b)).toBe(!yieldsTo(7, b, a));
    });
});

describe('borders between unrelated places', () => {
    const indoor = (zone: (typeof zoneIds)[number]) => zones[zone].enclosure === 'indoor';

    test('unrelated indoor themes only touch where the world frays', () => {
        for (const seed of [4242, 7]) {
            let touching = 0;
            for (let x = -40; x < 40; x++) {
                for (let z = -40; z < 40; z++) {
                    const a = proceduralZone(seed, { x, z });
                    for (const [nx, nz] of [
                        [x + 1, z],
                        [x, z + 1],
                    ]) {
                        const b = proceduralZone(seed, { x: nx, z: nz });
                        if (!indoor(a) || !indoor(b) || kinship(a, b) !== 'foreign') continue;

                        touching++;
                        const strangest = Math.max(
                            chunkStrangeness(seed, { x, z }),
                            chunkStrangeness(seed, { x: nx, z: nz }),
                        );
                        expect(strangest).toBeGreaterThanOrEqual(transitionConfig.surrealFrom);
                    }
                }
            }
            expect(touching).toBeLessThan(200);
        }
    });

    test('the band of service corridors between them is laid somewhere', () => {
        let buffers = 0;
        for (let x = -40; x < 40; x++)
            for (let z = -40; z < 40; z++) {
                const distance = Math.hypot(x, z);
                if (distance > 8 && proceduralZone(4242, { x, z }) === 'service') buffers++;
            }
        expect(buffers).toBeGreaterThan(20);
    });
});
