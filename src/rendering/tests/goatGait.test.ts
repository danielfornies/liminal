import { describe, expect, test } from 'vitest';
import type { GoatPiece } from '../../construction/props/cubistGoat';
import { drawHuntingGoat } from '../../construction/props/huntingGoat';
import { fromPiece, type PieceStance } from '../../construction/props/jointed';
import type { Vec3 } from '../../types/geometry';
import type { BeastPose } from '../beastPose';
import { goatGait, goatStanceIn, hoovesFallen } from '../goatGait';

const pose = (changes: Partial<BeastPose> = {}): BeastPose => ({
    walked: 0,
    headYaw: 0,
    headPitch: 0,
    gape: 0.1,
    leap: 0,
    rear: 0,
    low: 0,
    bend: 0,
    ...changes,
});
const sides = [0, 1] as const;
const endOf = (pieces: Map<GoatPiece, PieceStance>, piece: GoatPiece, long: number): Vec3 => {
    const stance = pieces.get(piece);
    if (!stance) throw new Error(`The goat has no ${piece}`);
    return fromPiece(stance, [0, -long, 0]);
};
const strides = Array.from({ length: 200 }, (_, index) => (index / 200) * goatGait.stride);
/** How far along its stride a foot is that is set down at `start`. */
const shareAt = (walked: number, start: number) => (walked / goatGait.stride - start + 2) % 1;

describe('the gait of the goat that hunts', () => {
    test('a hoof or a claw on the ground stays where it came down', () => {
        for (const side of sides)
            for (const [piece, long, start, holds] of [
                [`cannon:${side}`, 0.36, goatGait.hooves[side], [{ rear: 0 }, { rear: 1 }, { low: 1 }]],
                [`claw:${side}`, 0.28, goatGait.hooves[side] + goatGait.clawAfter, [{ rear: 0 }, { low: 1 }]],
            ] as const)
                for (const hold of holds) {
                    const down = strides
                        .filter((walked) => shareAt(walked, start) < goatGait.planted - 0.01)
                        .map((walked) => {
                            const [, y, z] = endOf(goatStanceIn(pose({ walked, ...hold })), piece, long);
                            return { y, place: z + shareAt(walked, start) * goatGait.stride };
                        });
                    for (const { y, place } of down) {
                        expect(Math.abs(y)).toBeLessThan(0.05);
                        expect(Math.abs(place - down[0].place)).toBeLessThan(0.06);
                    }
                }
    });

    test('says where every piece that is drawn stands', () => {
        const draws = drawHuntingGoat();
        const pieces = new Set<string>(goatStanceIn(pose()).keys());
        for (const { piece } of draws) expect(pieces.has(piece)).toBe(true);
        expect(draws.filter(({ burns }) => burns).map(({ piece }) => piece)).toEqual(['head']);
        expect(structuredClone(draws)).toStrictEqual(draws);
        const triangles = draws.reduce((sum, { mesh }) => sum + mesh.indices.length / 3, 0);
        expect(triangles).toBeLessThan(10000);
    });

    test('stands taller than a person once it has reared up, and under their chin before', () => {
        const headOf = (rear: number) => goatStanceIn(pose({ rear })).get('head')?.at[1] ?? 0;
        expect(headOf(1)).toBeGreaterThan(1.85);
        expect(headOf(0)).toBeLessThan(1.2);
    });

    test('down on its belly, passes the lowest tunnel of hell without touching it, even as it lunges', () => {
        // A metre wide, its vault springing 0.75 m up.
        const [half, spring] = [0.5, 0.75];
        const draws = drawHuntingGoat();
        for (const leap of [0, 1])
            for (const headYaw of [-0.55, 0, 0.55])
                for (const walked of strides.filter((_, index) => index % 10 === 0)) {
                    const stance = goatStanceIn(pose({ low: 1, rear: 1, gape: 0.45, walked, headYaw, leap }));
                    const furthest = draws.flatMap(({ piece, mesh: { corners } }) => {
                        const at = stance.get(piece as GoatPiece);
                        return at
                            ? Array.from({ length: corners.positions.length / 3 }, (_, index) => {
                                  const [x, y] = fromPiece(at, [
                                      corners.positions[index * 3],
                                      corners.positions[index * 3 + 1],
                                      corners.positions[index * 3 + 2],
                                  ]);
                                  return Math.hypot(x, Math.max(0, y - spring));
                              })
                            : [];
                    });
                    expect(Math.max(...furthest)).toBeLessThan(half);
                }
    });

    test('its hooves fall two and two on all fours, and one by one reared up', () => {
        const fallsOver = (rear: number) => {
            let count = 0;
            for (let walked = 0.01; walked < goatGait.stride; walked += 0.01)
                count += hoovesFallen(pose({ walked, rear }), pose({ walked: walked + 0.01, rear }));
            return count;
        };
        expect(fallsOver(0)).toBe(4);
        expect(fallsOver(1)).toBe(2);
        expect(hoovesFallen(pose({ walked: 1 }), pose({ walked: 1 }))).toBe(0);
    });
});
