import { describe, expect, test } from 'vitest';
import { ankleHeight, type MachinePiece, machineStance, machineWrecks } from '../../construction/props/brokenMachine';
import { drawHuntingBeast } from '../../construction/props/huntingBeast';
import type { PieceStance } from '../../construction/props/jointed';
import type { BeastPose } from '../beastPose';
import { feetFallen, machineGait, machineStanceIn } from '../machineGait';

const pose = (changes: Partial<BeastPose> = {}): BeastPose => ({
    walked: 0,
    headYaw: 0,
    headPitch: 0,
    gape: 0.05,
    leap: 0,
    coil: 0,
    rear: 0,
    low: 0,
    bend: 0,
    ...changes,
});
const at = (stance: Map<MachinePiece, PieceStance>, piece: MachinePiece) => {
    const found = stance.get(piece);
    if (!found) throw new Error(`The machine has no ${piece}`);
    return found.at;
};
const strides = Array.from({ length: 100 }, (_, index) => (index / 100) * machineGait.stride);

describe('the gait of a machine that gets up', () => {
    test('lies as the wreck lay before it does', () => {
        const [lying, wreck] = [machineStanceIn(pose({ low: 1 })), machineStance(machineWrecks.fallen)];
        for (const [piece, { at: where, turn }] of wreck) {
            expect(at(lying, piece)).toEqual(where);
            expect(lying.get(piece)?.turn.angleTo(turn)).toBeCloseTo(0);
        }
    });

    test('sets its good foot down where it stays, and never lifts the other off the ground', () => {
        const { planted } = machineGait.legs[0];
        const down = strides.filter((walked) => walked / machineGait.stride < planted - 0.01);
        const places = down.map((walked) => at(machineStanceIn(pose({ walked })), 'foot:0')[2] + walked);
        for (const place of places) expect(Math.abs(place - places[0])).toBeLessThan(0.05);
        for (const walked of strides)
            expect(at(machineStanceIn(pose({ walked })), 'foot:1')[1]).toBeLessThan(ankleHeight + 0.03);
    });

    test('goes from lying to walking without a jump', () => {
        const heads = Array.from({ length: 101 }, (_, index) =>
            at(machineStanceIn(pose({ low: index / 100 })), 'head'),
        );
        for (const [index, head] of heads.slice(1).entries())
            expect(Math.hypot(...head.map((value, axis) => value - heads[index][axis]))).toBeLessThan(0.08);
        expect(heads[0][1]).toBeGreaterThan(1.2);
        expect(heads[100][1]).toBeLessThan(0.6);
    });

    test('stamps and scrapes once a stride', () => {
        let [stamps, scrapes] = [0, 0];
        for (let step = 0; step < 1000; step++) {
            const [before, after] = [step, step + 1].map((each) =>
                pose({ walked: 0.003 + (each / 100) * machineGait.stride }),
            );
            const fallen = feetFallen(before, after);
            stamps += Number(fallen.stamps);
            scrapes += Number(fallen.scrapes);
        }
        expect([stamps, scrapes]).toEqual([10, 10]);
    });

    test('says where every piece that is drawn stands, and burns in its head and its chest', () => {
        const draws = drawHuntingBeast({ stone: 'rustDeep' });
        const pieces = new Set<string>(machineStanceIn(pose()).keys());
        for (const { piece } of draws) expect(pieces.has(piece)).toBe(true);
        expect(draws.flatMap(({ piece, burns }) => (burns ? [piece] : [])).sort()).toEqual(['head', 'trunk']);
        expect(structuredClone(draws)).toStrictEqual(draws);
        expect(draws.length).toBeLessThan(45);
        expect(draws.reduce((sum, { mesh }) => sum + mesh.indices.length / 3, 0)).toBeLessThan(7000);
    });
});
