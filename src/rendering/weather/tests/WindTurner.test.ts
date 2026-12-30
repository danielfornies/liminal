import type { Vec2 } from '../../../types/geometry';
import { WindTurner, type WindWish, windTurning } from '../WindTurner';
import { gustAtPoint, type WindNow, windDirectionAt } from '../wind';

/** Far out along a walk, where a heading turned about the origin would sweep the gusts by. */
const farOut: Vec2 = [2400, -1800];
const step = 1 / 60;

const angleBetween = (a: Vec2, b: Vec2) => Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1]));

/** Blows for `seconds` from `from`, calling `see` with the wind of every frame. */
const blow = (
    turner: WindTurner,
    from: number,
    seconds: number,
    wish: Partial<WindWish> = {},
    see: (wind: WindNow, at: number) => void = () => {},
) => {
    let wind: WindNow | undefined;
    for (let at = from; at < from + seconds; at += step) {
        wind = turner.update({ seconds: at, deltaSeconds: step, veer: 0.3, position: farOut, ...wish });
        see(wind, at);
    }
    if (!wind) throw new Error('No wind blew');
    return wind;
};

describe('the wind coming round', () => {
    test('blows as the weather has it while nobody is shown the way', () => {
        blow(new WindTurner(), 100, 20, {}, ({ direction }, at) =>
            expect(angleBetween(direction, windDirectionAt(at, 0.3))).toBeLessThan(1e-3),
        );
    });

    test('comes round to blow along the way, whichever way that is, and goes back', () => {
        for (let turn = 0; turn < 8; turn++) {
            const toward: Vec2 = [Math.cos((turn * Math.PI) / 4), Math.sin((turn * Math.PI) / 4)];
            const turner = new WindTurner();
            blow(turner, 50, 5);
            const { direction } = blow(turner, 55, windTurning.seconds * 2, { toward });
            expect(angleBetween(direction, toward)).toBeLessThan(0.05);
            const later = 55 + windTurning.seconds * 2;
            const back = blow(turner, later, windTurning.seconds * 2);
            expect(angleBetween(back.direction, windDirectionAt(later + windTurning.seconds * 2, 0.3))).toBeLessThan(
                0.05,
            );
        }
    });

    test('turns slowly, and by the shorter way', () => {
        const turner = new WindTurner();
        const own = blow(turner, 10, 1).direction;
        const toward: Vec2 = [-own[1], own[0]];
        let [previous, turned] = [own, 0];
        blow(turner, 11, windTurning.seconds * 2, { toward }, ({ direction }) => {
            const by = angleBetween(previous, direction);
            expect(by).toBeLessThan((windTurning.fastest + 0.02) * step);
            turned += by;
            previous = direction;
        });
        expect(turned).toBeLessThan(Math.PI / 2 + 0.2);
    });

    test('never races the gusts past, however far from home the player has walked', () => {
        const turner = new WindTurner();
        blow(turner, 200, 2);
        const near: Vec2 = [farOut[0] + 12, farOut[1] - 9];
        let previous: number | undefined;
        blow(turner, 202, 15, { toward: [-1, 0] }, (wind, at) => {
            const gust = gustAtPoint(at, near, wind);
            if (previous !== undefined) expect(Math.abs(gust - previous)).toBeLessThan(0.03);
            previous = gust;
        });
    });

    test('leaves the gusts where they are as the player walks', () => {
        const [walking, standing] = [new WindTurner(), new WindTurner()];
        for (let at = 0; at < 20; at += step) {
            const wish = { seconds: at, deltaSeconds: step, veer: 0 };
            const walked = walking.update({ ...wish, position: [at * 1.45, 4] });
            const stood = standing.update({ ...wish, position: [0, 0] });
            // The wind veers slowly of itself, about whoever feels it.
            expect(gustAtPoint(at, [6, 6], walked)).toBeCloseTo(gustAtPoint(at, [6, 6], stood), 1);
        }
    });
});
