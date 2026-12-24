import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec3 } from '../../types/geometry';
import type { MeshBatcher } from '../MeshBatcher';

/** A model house: half its size along and across, how high its walls and its ridge stand, and what it is painted. */
export type ModelHouse = {
    wide: number;
    deep: number;
    eaves: number;
    ridge: number;
    walls: MaterialKey;
    roof: MaterialKey;
    door: MaterialKey;
    lit: boolean;
};

/** The house on the scales, big enough to look in at the windows of. */
export const fullHouse: ModelHouse = {
    wide: 0.8,
    deep: 0.62,
    eaves: 1.15,
    ridge: 1.95,
    walls: 'heavenWhite',
    roof: 'fairRed',
    door: 'doorBlue',
    lit: true,
};

/** A whole small house standing at `foot`, its windows two to a side with the lamps lit or out, its chimney smokeless. */
export const drawModelHouse = (mesh: MeshBatcher, [x, floor, z]: Vec3, house: ModelHouse): void => {
    const { wide, deep, walls, roof, door, lit } = house;
    const [eaves, ridge, unit] = [floor + house.eaves, floor + house.ridge, house.eaves / 1.15];
    mesh.box(walls, [x - wide, floor, z - deep], [x + wide, eaves, z + deep], ['bottom']);
    for (const front of [-1, 1]) {
        mesh.quad(
            roof,
            [
                [x - wide - 0.1 * unit, eaves - 0.08 * unit, z + front * (deep + 0.12 * unit)],
                [x + wide + 0.1 * unit, eaves - 0.08 * unit, z + front * (deep + 0.12 * unit)],
                [x + wide + 0.1 * unit, ridge, z],
                [x - wide - 0.1 * unit, ridge, z],
            ],
            [0, 0.6, front * 0.8],
        );
        for (const along of [-0.6 * wide, 0.6 * wide]) {
            const face = z + front * (deep + 0.006);
            const [low, high] = [floor + 0.55 * unit, floor + 0.95 * unit];
            mesh.box(
                lit ? 'lampWindow' : 'slate',
                [x + along - 0.15 * unit, low, face - 0.01],
                [x + along + 0.15 * unit, high, face + 0.01],
            );
            mesh.box(walls, [x + along - 0.012, low, face - 0.02], [x + along + 0.012, high, face + 0.02]);
        }
        mesh.box(
            door,
            [x - 0.13 * unit, floor, z + front * deep - 0.02],
            [x + 0.13 * unit, floor + 0.62 * unit, z + front * (deep + 0.02) + 0.01],
        );
        mesh.triangle(
            walls,
            [
                [x + front * wide, eaves, z - deep],
                [x + front * wide, eaves, z + deep],
                [x + front * wide, ridge - 0.1 * unit, z],
            ],
            [front, 0, 0],
        );
    }
    mesh.box(
        'terracotta',
        [x + 0.38 * unit, ridge - 0.5 * unit, z + 0.12 * unit],
        [x + 0.6 * unit, ridge + 0.3 * unit, z + 0.34 * unit],
    );
};
