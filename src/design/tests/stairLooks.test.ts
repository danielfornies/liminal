import { signatureFormNames } from '../../construction/elements/stairForms';
import { typedKeys } from '../../shared/objects';
import { type ZoneId, zoneIds } from '../../types/world';
import { archetypes, stairSeatOf } from '../archetypes';
import { seatedLook, solidForms, stairLooksOf } from '../stairLooks';

const recipesOf = (zone: ZoneId) => typedKeys(archetypes).filter((id) => archetypes[id].zone === zone);

const formsOf = (zone: ZoneId) => new Set(stairLooksOf(zone).map((look) => look.finish.form));

/** The zones with looks of their own: the rest build the plain, many-made ones. */
const ownLooks = zoneIds.filter((zone) => stairLooksOf(zone) !== stairLooksOf('bedroom'));

describe('stair looks', () => {
    test.each(zoneIds)('no two rooms of %s share a stair', (zone) => {
        const stairs = recipesOf(zone).map((id) => JSON.stringify(seatedLook(stairLooksOf(zone), stairSeatOf(id))));
        expect(new Set(stairs).size).toBe(stairs.length);
    });

    test.each(ownLooks)('%s builds a form of stair no other place does', (zone) => {
        const others = new Set(ownLooks.filter((other) => other !== zone).flatMap((other) => [...formsOf(other)]));
        expect([...formsOf(zone)].filter((form) => !others.has(form))).not.toEqual([]);
    });

    test('every signature form is built somewhere', () => {
        const built = new Set(ownLooks.flatMap((zone) => [...formsOf(zone)]));
        expect(signatureFormNames.filter((form) => !built.has(form))).toEqual([]);
    });

    test.each(ownLooks)('%s has a stair of solid mass to cut into its walls', (zone) => {
        expect(stairLooksOf(zone).some((look) => solidForms.includes(look.finish.form ?? 'block'))).toBe(true);
    });
});
