import type { MaterialKey } from '../../materials/materialCatalog';
import type { SeededRandom } from '../../shared/random';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { fireLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';
import type { MeshBatcher } from '../MeshBatcher';
import { drawHumanSkull } from './skulls';

/** An oil lamp hung on a chain from the vault, its flame `height` metres up. It never goes out. */
export const addVaultLamp = (context: ChunkContext, at: Vec2, height: number, candela = 7): void => {
    const { mesh } = context;
    const [x, z] = at;
    mesh.tube('metalDark', [x, height + 0.34, z], [x, context.ceilingHeight, z], 0.009, 4);
    for (const angle of [0, 2.1, 4.2])
        mesh.tube(
            'metalDark',
            [x + Math.cos(angle) * 0.12, height, z + Math.sin(angle) * 0.12],
            [x, height + 0.34, z],
            0.005,
            3,
        );
    mesh.lathe(
        'brass',
        [x, height - 0.09, z],
        [
            [0, 0],
            [0.05, 0.01],
            [0.13, 0.07],
            [0.13, 0.09],
            [0, 0.08],
        ],
        10,
    );
    addGlow(context, 'nakedFlame', { behavior: fireLight, lightPosition: [x, height + 0.1, z], candela }, (slot) =>
        mesh.flame(slot, [x, height, z], 0.09, 30),
    );
};

/** The folds of a shroud from its hem to its shoulders. */
const shroudProfile: readonly Vec2[] = [
    [0.27, 0],
    [0.24, 0.12],
    [0.2, 0.6],
    [0.21, 0.95],
    [0.23, 1.22],
    [0.19, 1.36],
    [0.07, 1.46],
];

/** How one of the robed dead holds their head: bowed, leaning on a neighbour, or up. */
export type Bearing = 'bowed' | 'leaning' | 'up';

/**
 * Somebody long dead, dried and dressed in a robe of `cloth` roped at the waist, stood up in the current frame facing +z: hood
 * round the skull, and the bones of their hands crossed at the rope. `coarse` for one who stands out of reach.
 */
const drawRobedDead = (
    mesh: MeshBatcher,
    random: SeededRandom,
    cloth: MaterialKey,
    bearing: Bearing,
    coarse: boolean,
): void => {
    const sag = bearing === 'leaning' ? random.pick([-1, 1]) * random.range(0.05, 0.09) : random.range(-0.02, 0.02);
    const nod = { bowed: random.range(0.35, 0.62), leaning: 0.3, up: -0.12 }[bearing];
    mesh.shapedLathe(cloth, [0, 0, 0], shroudProfile, {
        scale: [1.08, 1, 0.78],
        rotation: [0.02, 0, -sag],
        segments: 9,
    });
    const neck: Vec3 = [sag * 1.45, 1.46, 0.04];
    // The hood, a shell open to the front, with the skull well back in it.
    mesh.ellipsoid(cloth, [neck[0], neck[1] + 0.1, neck[2] - 0.075], [0.14, 0.19, 0.1], [0, 1, 0.2], 0, 9);
    mesh.torus(cloth, [neck[0], neck[1] + 0.1, neck[2] - 0.005], 0.135, 0.03, { axis: 'z' });
    mesh.withFrame(
        {
            position: [neck[0] * 1.05, neck[2] + 0.075],
            turns: 0,
            pose: { yaw: sag * 2, pitch: nod, scale: 1.12 },
        },
        () => drawHumanSkull(mesh, 'bone', coarse ? 0.034 : 0.0245),
        neck[1] - 0.03,
    );
    mesh.torus('rope', [0, 0.86, 0], 0.205, 0.016, { axis: 'y' });
    mesh.tube('rope', [0.07, 0.86, 0.17], [0.09, 0.42, 0.2], 0.012, 4);
    for (const side of [-1, 1]) {
        const [shoulder, elbow, hand]: Vec3[] = [
            [side * 0.19, 1.3, 0.02],
            [side * 0.27, 1.02, 0.09],
            [side * -0.03, 0.95 + side * 0.03, 0.22],
        ];
        mesh.taperedTube(cloth, shoulder, elbow, [0.075, 0.07], 6);
        mesh.taperedTube(cloth, elbow, [side * 0.1, 0.96 + side * 0.03, 0.2], [0.07, 0.085], 6);
        mesh.taperedTube('bone', [side * 0.1, 0.96 + side * 0.03, 0.21], hand, [0.014, 0.02], 4);
    }
};

/** What stands in one stall of a corridor of the dead. */
export type StallTenant = { cloth: MaterialKey; bearing: Bearing } | 'nobody';

/** How wide a stall of the dead is, how deep, and how high its arch springs over its floor. */
export const stall = { width: 0.98, depth: 0.5, height: 1.95 } as const;

/** A stall cut in the wall for one of the dead to stand in, its floor `foot` metres up, facing +z from the wall behind it. */
export const addStall = (context: ChunkContext, placement: PropPlacement, foot: number, tenant: StallTenant): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = stall.width / 2;
        const top = foot + stall.height;
        mesh.box('cryptStone', [-half, foot - 0.1, 0], [half, foot, stall.depth], ['n']);
        mesh.box('inkBlack', [-half, foot, 0], [half, top, 0.02], ['n', 'w', 'e', 'top', 'bottom']);
        for (const side of [-1, 1])
            mesh.box(
                'cryptStone',
                [side * half - 0.06, foot, 0],
                [side * half + 0.06, top, stall.depth],
                ['n', 'bottom', 'top'],
            );
        if (tenant === 'nobody') return;

        mesh.withFrame(
            {
                position: [random.range(-0.05, 0.05), 0.22],
                turns: 0,
                pose: { yaw: random.range(-0.16, 0.16), scale: random.range(0.9, 1.06) },
            },
            () => drawRobedDead(mesh, random, tenant.cloth, tenant.bearing, foot > 1.5),
            foot,
        );
    });
