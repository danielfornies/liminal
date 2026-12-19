import { describe, expect, it } from 'vitest';
import type { ZoneDefinition } from '../../types/zones';
import { finishedZone, finishOf } from '../finishes';
import { zones } from '../zones';

const office: ZoneDefinition = {
    ...zones.office,
    finishes: [
        { floor: 'concrete', ceiling: 'plaster', wallLower: 'concrete', wallUpper: 'plaster' },
        {
            floor: 'laminate',
            ceiling: 'plaster',
            wallLower: 'baseboard',
            wallUpper: 'plaster',
            grade: { tint: [1, 1, 0.8] },
        },
    ],
};

describe('finishes', () => {
    it('does a zone out in its own materials, or in one of its finishes', () => {
        expect(finishedZone(office, 0).materials).toBe(office.materials);
        expect(finishedZone(office, 2).materials.floor).toBe('laminate');
        expect(finishedZone(office, 2)).toBe(finishedZone(office, 2));
    });

    it("lights a wing under its own finish's colour, or else the zone's", () => {
        expect(finishedZone(office, 1).atmosphere).toBe(office.atmosphere);
        expect(finishedZone(office, 2).atmosphere.grade).toEqual({ ...office.atmosphere.grade, tint: [1, 1, 0.8] });
        expect(finishedZone(office, 2).materials).not.toHaveProperty('grade');
    });

    it('falls back to the zone itself for a finish it does not have', () => {
        expect(finishedZone(office, 3)).toBe(office);
        expect(finishedZone(office, -1)).toBe(office);
        expect(finishedZone(office, 1.5)).toBe(office);
    });

    it('keeps the ground of open land under every finish', () => {
        const field: ZoneDefinition = { ...zones.field, finishes: [{ ...office.materials, floor: 'carpet' }] };
        expect(finishedZone(field, 1).materials.floor).toBe(zones.field.materials.floor);
        expect(finishedZone(field, 1).materials.wallUpper).toBe(office.materials.wallUpper);
    });

    it('gives neighbours in one wing one finish, and every zone a finish it has', () => {
        for (const zone of Object.keys(zones) as (keyof typeof zones)[]) {
            const count = zones[zone].finishes?.length ?? 0;
            for (let x = -6; x <= 6; x++)
                for (let z = -6; z <= 6; z++) {
                    const finish = finishOf(11, { x, z }, zone);
                    expect(finish).toBeGreaterThanOrEqual(0);
                    expect(finish).toBeLessThanOrEqual(count);
                    expect(finishOf(11, { x, z }, zone)).toBe(finish);
                }
        }
    });
});
