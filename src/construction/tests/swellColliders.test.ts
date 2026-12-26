import { pointInPolygon } from '../../shared/geometry';
import type { Vec2 } from '../../types/geometry';
import type { Collider, Swell } from '../../types/world';
import { pushOut } from '../../world/WorldPhysics';
import { liftedPieces } from '../swellColliders';

/** A slope that climbs a metre along x over 16 m. */
const swell: Swell = {
    corner: [0, 0],
    cell: 2,
    cells: 8,
    heights: Array.from({ length: 81 }, (_, index) => (index % 9) / 8),
};

/** A way bent back on itself: two arms along x, joined at the far end, with open air between them. */
const bent: Vec2[] = [
    [1, 1],
    [15, 1],
    [15, 9],
    [1, 9],
    [1, 7],
    [13, 7],
    [13, 3],
    [1, 3],
];

describe('what a long slope makes of a solid thing', () => {
    const pieces = liftedPieces({ shape: 'polygon', points: bent }, swell);

    test('covers the same floor, each point of it once', () => {
        for (let x = 0.31; x < 16; x += 0.5)
            for (let z = 0.27; z < 16; z += 0.5) {
                const holding = pieces.filter(
                    ({ piece }) => piece.shape === 'polygon' && pointInPolygon([x, z], piece.points),
                );
                expect(holding.length, `${x},${z}`).toBe(pointInPolygon([x, z], bent) ? 1 : 0);
            }
    });

    test('leaves nothing solid in the open air between two arms', () => {
        for (let x = 1; x < 12.5; x += 0.25)
            for (const { piece } of pieces) expect(pushOut([x, 5], 0.3, piece), `${x}`).toBeNull();
    });

    test('climbs with the slope, however long the thing is', () => {
        const rail: Collider = { shape: 'segment', from: [0, 5], to: [16, 5], radius: 0.06 };
        const [first, ...others] = liftedPieces(rail, swell);
        const last = others[others.length - 1];
        expect(first.lift).toBeCloseTo(1 / 16, 5);
        expect(last.lift).toBeCloseTo(15 / 16, 5);
    });
});
