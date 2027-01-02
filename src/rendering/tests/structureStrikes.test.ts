import type { Vec3 } from '../../types/geometry';
import { aerialsRound, strikeAmongTowers } from '../structureStrikes';
import { Lightning } from '../weather/Lightning';

/** Eyes in rooms all over the megastructure. */
const eyes: Vec3[] = Array.from({ length: 60 }, (_, index) => [
    index * 97 - 2900,
    2 + (index % 9) * 8,
    index * 61 - 1700,
]);

describe('lightning among the endless structure', () => {
    test('nearly every room that looks out has an aerial to be struck, out over a canyon', () => {
        const counts = eyes.map((eye) => aerialsRound(eye).length);
        expect(counts.filter((count) => count > 0).length / counts.length).toBeGreaterThan(0.9);
        for (const eye of eyes)
            for (const { tip } of aerialsRound(eye)) {
                const bays = [0, 2].map((axis) => Math.floor(tip[axis] / 48) - Math.floor(eye[axis] / 48));
                // In one of the two canyons through the room's own bay, and never in that bay.
                expect(bays.filter((bay) => bay === 0)).toHaveLength(1);
            }
    });

    test('the same aerials stand there every time', () => {
        for (const eye of eyes) expect(aerialsRound(eye)).toEqual(aerialsRound(eye));
    });

    test('every bolt has one end on an aerial', () => {
        for (const eye of eyes) {
            const tips = aerialsRound(eye).map(({ tip }) => tip);
            const way = strikeAmongTowers(eye);
            if (way) expect(tips.some((tip) => [way.from, way.to].some((end) => `${end}` === `${tip}`))).toBe(true);
        }
    });

    test('a bolt is seen from the eye where it stands in the world', () => {
        const lightning = new Lightning();
        const strike = lightning.strikeAmong(0, [0, 50, 0], { from: [0, 150, -100], to: [0, 50, -100] });
        expect(strike.meters).toBeCloseTo(100);
        expect(strike.toward[1]).toBeCloseTo(-1);
        const { bolt, struck } = lightning.flashAt(0);
        expect(bolt?.from[1]).toBeCloseTo(Math.PI / 4);
        expect(bolt?.to[1]).toBeCloseTo(0);
        expect(struck?.middle).toEqual([0, 100, -100]);
    });
});
