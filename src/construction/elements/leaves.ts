import type { MaterialKey } from '../../materials/materialCatalog';
import { polarOffset } from '../../shared/geometry';
import { lerp } from '../../shared/math';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { Quad } from '../quads';

/**
 * Whole leaves, each a ribbon of card bending under its own weight, folded along its midrib so it shows a lit side
 * and a shaded one. The leaf itself is painted on the card (`materials/catalog/gardenMaterials.ts`).
 */

type LeafMaterial = Extract<
    MaterialKey,
    'palmLeaf' | 'fernFrond' | 'bananaLeaf' | 'fanLeaf' | 'splitLeaf' | 'bambooLeaf'
>;

export type LeafOptions = {
    /** Which way round it grows, as an angle on the floor plane. */
    heading: number;
    /** How steeply it leaves its stalk, above the level, and how far it has bent down by its tip. */
    rise: number;
    droop: number;
    length: number;
    width: number;
    /** How far its two halves fold: up into a trough above 0, hanging like a ridge below it. */
    fold?: number;
    /** How far it is turned about its own midrib: a quarter turn stands it on edge. */
    roll?: number;
    segments?: number;
};

const leafUvs = (hand: -1 | 1, from: number, to: number): [Vec2, Vec2, Vec2, Vec2] => {
    const edge = hand < 0 ? 0 : 1;
    return [
        [0.5, from],
        [0.5, to],
        [edge, to],
        [edge, from],
    ];
};

/** One leaf growing from `from`. Returns where its tip hangs. */
export const addLeaf = (context: ChunkContext, material: LeafMaterial, from: Vec3, options: LeafOptions): Vec3 => {
    const { heading, rise, droop, length, width, fold = 0, roll = 0, segments = 5 } = options;
    const { mesh } = context;
    const [c, s] = [Math.cos(heading), Math.sin(heading)];
    const count = mesh.detail < 0.75 ? Math.max(2, segments - 2) : segments;
    const spine = Array.from({ length: count + 1 }, () => ({ at: from, pitch: rise }));
    for (let index = 1; index <= count; index++) {
        // It bends the more the further out it reaches.
        const pitch = rise - droop * ((index - 0.5) / count) ** 1.4;
        const [x, y, z] = spine[index - 1].at;
        const run = (Math.cos(pitch) * length) / count;
        spine[index] = { at: [x + c * run, y + (Math.sin(pitch) * length) / count, z + s * run], pitch };
    }
    const half = width / 2;
    const [level, lifted] = polarOffset(fold, half);
    for (const hand of [-1, 1] as const) {
        /** So far out to this hand's side of the midrib, and so far up from it, at `pitch`. */
        const off = (pitch: number, out: number, up: number): Vec3 => {
            const aside = out * hand * Math.cos(roll) - up * Math.sin(roll);
            const over = out * hand * Math.sin(roll) + up * Math.cos(roll);
            return [
                -s * aside - c * Math.sin(pitch) * over,
                Math.cos(pitch) * over,
                c * aside - s * Math.sin(pitch) * over,
            ];
        };
        const edgeOf = ({ at: [x, y, z], pitch }: (typeof spine)[number]): Vec3 => {
            const [dx, dy, dz] = off(pitch, level, lifted);
            return [x + dx, y + dy, z + dz];
        };
        const normalOf = ({ pitch }: (typeof spine)[number]): Vec3 => off(pitch, -Math.sin(fold), Math.cos(fold));
        for (let index = 0; index < count; index++) {
            const [a, b] = [spine[index], spine[index + 1]];
            const corners: Quad = [a.at, b.at, edgeOf(b), edgeOf(a)];
            const [na, nb] = [normalOf(a), normalOf(b)];
            mesh.smoothQuad(material, corners, [na, nb, nb, na], leafUvs(hand, index / count, (index + 1) / count));
        }
    }
    return spine[count].at;
};

export type RosetteOptions = {
    leaves: number;
    length: Vec2;
    width: number;
    /** How steeply the innermost and the outermost leaves stand. */
    rise: Vec2;
    droop: Vec2;
    fold?: number;
    segments?: number;
    /** How far out from the middle each leaf starts. */
    out?: number;
};

/** Leaves growing out all round `at`, the young ones upright in the middle and the old ones hanging outside them. */
export const addRosette = (context: ChunkContext, material: LeafMaterial, at: Vec3, options: RosetteOptions): void => {
    const { random } = context;
    const { leaves, length, width, rise, droop, fold, segments, out = 0 } = options;
    const start = random.range(0, Math.PI * 2);
    for (let leaf = 0; leaf < leaves; leaf++) {
        const age = (leaf + random.range(0, 0.9)) / leaves;
        // The golden angle, by which most plants set one leaf after the last.
        const heading = start + leaf * 2.4 + random.range(-0.15, 0.15);
        const long = random.range(...length) * (0.75 + 0.25 * Math.min(1, age * 2.5));
        const foot: Vec3 = [at[0] + Math.cos(heading) * out, at[1], at[2] + Math.sin(heading) * out];
        addLeaf(context, material, foot, {
            heading,
            rise: lerp(rise[0], rise[1], age),
            droop: random.range(...droop),
            length: long,
            width: width * (long / length[1]),
            fold,
            segments,
        });
    }
};
