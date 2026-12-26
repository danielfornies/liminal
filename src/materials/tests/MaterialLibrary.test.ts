import { MaterialLibrary } from '../MaterialLibrary';

describe('what keeps rain and snow off the ground', () => {
    const shelters = (key: Parameters<MaterialLibrary['roleOf']>[0]) => MaterialLibrary.prototype.roleOf(key).shelters;

    test('is anything solid, a pane or a sheet of water', () => {
        for (const key of ['frostRockBlack', 'swampMud', 'deadwood', 'window', 'mireWater'] as const)
            expect(shelters(key), key).toBe(true);
    });

    test('is no root or limb, nor fire', () => {
        for (const key of ['mireBark', 'fireFlame'] as const) expect(shelters(key), key).toBe(false);
    });
});
