import { readFileSync } from 'node:fs';
import { assets, thirdPartyFile, thirdPartyLicences, uncredited } from '../thirdParty.ts';

describe('the third-party licences', () => {
    test('are written down as they stand (if not, run `pnpm licences`)', () => {
        expect(readFileSync(thirdPartyFile, 'utf8')).toBe(thirdPartyLicences());
    });

    test('name whoever made each file, and miss one that nobody is credited for', () => {
        const credited = assets();
        expect(uncredited(credited)).toEqual([]);
        expect(uncredited(credited.filter(({ file }) => file !== 'scans/mars.scan'))).toEqual(['scans/mars.scan']);
    });

    test('carry the notice of every library in the game', () => {
        const text = thirdPartyLicences();
        for (const holder of [
            'three.js authors',
            'Arjun Barrett',
            'Spectral Project Authors',
            'Ysabeau Project Authors',
        ])
            expect(text).toContain(holder);
    });
});
