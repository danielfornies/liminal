import type { BufferAttribute } from 'three';
import { type SheetPlace, StandInSheet, type StandInSurfaces, surfacesFor } from '../StandInSheet';

/** Something with `corners` corners, all of them at `x`. */
const thing = (corners: number, x: number): StandInSurfaces => {
    const surfaces = surfacesFor(corners);
    surfaces.position.fill(x);
    surfaces.a_beds.fill(x);
    return surfaces;
};

const positionsOf = (sheet: StandInSheet) => sheet.geometry.getAttribute('position') as BufferAttribute;
/** What lies at each corner that is drawn. */
const drawnOn = (sheet: StandInSheet): number[] =>
    Array.from({ length: sheet.geometry.drawRange.count }, (_, corner) => positionsOf(sheet).array[corner * 3]);
const at = (sheet: StandInSheet, { start, count }: SheetPlace): number[] => drawnOn(sheet).slice(start, start + count);

describe('a sheet of stand-ins', () => {
    test('what comes and goes touches only its own stretch', () => {
        const sheet = new StandInSheet();
        const [first, second, third] = sheet.change([], [thing(30, 1), thing(6, 2), thing(30, 3)]);
        const { geometry } = sheet;
        const [fourth] = sheet.change([second], [thing(3, 4)]);
        expect(sheet.geometry).toBe(geometry);
        expect(at(sheet, first)).toEqual(Array(30).fill(1));
        expect(at(sheet, third)).toEqual(Array(30).fill(3));
        expect(at(sheet, fourth)).toEqual([4, 4, 4]);
        expect(drawnOn(sheet).filter((x) => x === 2)).toEqual([]);
        const sent = positionsOf(sheet).updateRanges.reduce((sum, { count }) => sum + count, 0);
        expect(sent).toBeLessThanOrEqual((6 + 3) * 3);
    });

    test('a sheet with no room left is laid out anew, with all that was on it', () => {
        const sheet = new StandInSheet();
        const [first, second] = sheet.change([], [thing(9, 1), thing(9, 2)]);
        const { geometry } = sheet;
        const [third] = sheet.change([first], [thing(60, 3)]);
        expect(sheet.geometry).not.toBe(geometry);
        expect(at(sheet, second)).toEqual(Array(9).fill(2));
        expect(at(sheet, third)).toEqual(Array(60).fill(3));
        expect(sheet.geometry.drawRange.count).toBe(69);
        expect(Array.from(sheet.geometry.getAttribute('a_beds').array.slice(0, 69))).toEqual(drawnOn(sheet));
    });

    test('however much comes and goes, it holds no more than it needs', () => {
        const sheet = new StandInSheet();
        let places = sheet.change([], [thing(30, 1), thing(30, 2)]);
        for (let round = 0; round < 50; round++) places = [...sheet.change([places[0]], [thing(30, round)]), places[1]];
        expect(positionsOf(sheet).count).toBeLessThanOrEqual(60 * 1.3);
    });
});
