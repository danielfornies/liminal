import { Euler, Matrix4, Vector3 } from 'three';
import { describe, expect, test } from 'vitest';
import { drawHuntingWolf, huntingWolves, type WolfPiece, wolfLegs } from '../../construction/props/huntingWolf';
import { wolfBreeds } from '../../design/wolfBreeds';
import { typedKeys } from '../../shared/objects';
import type { BeastPose } from '../beastPose';
import { type PieceStance, wolfGait, wolfStance } from '../wolfGait';
import { pose } from './beastPoses';

const placed = ({ at, pitch, yaw = 0, roll = 0 }: PieceStance): Matrix4 =>
    new Matrix4().makeRotationFromEuler(new Euler(pitch, yaw, roll, 'YXZ')).setPosition(...at);
const stanceOf = (pieces: Map<WolfPiece, PieceStance>, piece: WolfPiece): PieceStance => {
    const stance = pieces.get(piece);
    if (!stance) throw new Error(`The wolf has no ${piece}`);
    return stance;
};
/** Where the end of the last bone of one of its `legs` is, from the ground under the wolf. */
const ankleOf = (
    legs: (typeof huntingWolves)['old']['legs'],
    pieces: Map<WolfPiece, PieceStance>,
    leg: (typeof wolfLegs)[number],
): Vector3 => {
    const { lower, lift } = legs[leg];
    return new Vector3(lift[0] - lower[0], lift[1] - lower[1], lift[2] - lower[2]).applyMatrix4(
        placed(stanceOf(pieces, `shank:${leg}`)),
    );
};
const strides = Array.from({ length: 200 }, (_, index) => (index / 200) * wolfGait.stride);

describe.each(typedKeys(wolfBreeds))('the gait of the %s wolf that hunts', (breed) => {
    const { legs: restingLegs } = huntingWolves[breed];
    const stand = (changes: Partial<BeastPose> = {}) => wolfStance(pose(changes), breed);
    const ankle = (pieces: Map<WolfPiece, PieceStance>, leg: (typeof wolfLegs)[number]) =>
        ankleOf(restingLegs, pieces, leg);

    test('a paw on the ground stays where it came down', () => {
        for (const leg of wolfLegs) {
            const rest = restingLegs[leg].lift[1];
            let planted = 0;
            for (const walked of strides) {
                const [now, next] = [walked, walked + 0.004].map((at) => ankle(stand({ walked: at }), leg));
                if (now.y > rest + 1e-6 || next.y > rest + 1e-6) continue;

                planted++;
                expect(now.y).toBeCloseTo(rest, 2);
                expect(next.z - now.z + 0.004).toBeCloseTo(0, 3);
            }
            expect(planted / strides.length).toBeGreaterThan(wolfGait.planted - 0.05);
        }
    });

    test('its bones stay joined, and as long as they were cut', () => {
        for (const walked of strides)
            for (const leap of [0, 0.5, 1]) {
                const pieces = stand({ walked, leap });
                for (const leg of wolfLegs) {
                    const { root, upper, lower } = restingLegs[leg];
                    const [high, middle, low] = (['upper', 'lower', 'shank'] as const).map((bone) =>
                        stanceOf(pieces, `${bone}:${leg}`),
                    );
                    const end = (from: PieceStance, [ax, ay, az]: readonly number[], [bx, by, bz]: readonly number[]) =>
                        new Vector3(bx - ax, by - ay, bz - az).applyMatrix4(placed(from));
                    expect(end(high, root, upper).distanceTo(new Vector3(...middle.at))).toBeLessThan(1e-4);
                    expect(end(middle, upper, lower).distanceTo(new Vector3(...low.at))).toBeLessThan(2e-3);
                }
            }
    });

    test('always has two paws down at least', () => {
        for (const walked of strides) {
            const pieces = stand({ walked });
            const down = wolfLegs.filter((leg) => ankle(pieces, leg).y < restingLegs[leg].lift[1] + 1e-3);
            expect(down.length).toBeGreaterThanOrEqual(2);
        }
    });

    test('says where every piece that is drawn stands', () => {
        const draws = drawHuntingWolf('honedSlate', breed);
        const pieces = new Set<string>(stand().keys());
        for (const { piece } of draws) expect(pieces.has(piece)).toBe(true);
        expect(structuredClone(draws)).toStrictEqual(draws);
        const triangles = draws.reduce((sum, { mesh }) => sum + mesh.indices.length / 3, 0);
        expect(triangles).toBeLessThan(4500);
    });
});
