import type { MaterialKey } from '../../../materials/materialCatalog';
import { MeshBatcher } from '../../MeshBatcher';
import { placed, roundCone, type Solid, smoothUnion } from '../../sculpt/sdf';
import { type WeldedGeometry, welded } from '../../weld';
import { plus, times } from '../figures';
import { clothedSolid, neckwearSolid, shoesSolid } from './clothes';
import { bandsSolid } from './coat';
import { handSolid } from './hand';
import { headSolid } from './head';
import { type DreamerBody, type DreamerPose, dreamerBody } from './poses';

/** The stone the statue of the dreamer is cut from. */
export const dreamerStone: MaterialKey = 'wornStone';

/** How much bigger than life the statue stands: a little taller than the player. */
const stature = 1.06;

/** The cubes each part is meshed with, in metres: hair, fingers and the edges of cloth finer than its folds. */
const cells = { clothes: 0.0205, bands: 0.011, neckwear: 0.01, shoes: 0.0095, head: 0.0055, hand: 0.0068 } as const;

const headSize = 1.06;

const neckedHead = ({ head, neck, up }: DreamerBody): Solid =>
    smoothUnion(
        0.02,
        placed(headSolid(), { ...head, scale: headSize }),
        roundCone(plus(neck, times(up, -0.05)), plus(head.at, [0, -0.025, 0]), 0.057, 0.052),
    );

/**
 * The statue of the dreamer, always the same person in the same coat, in `pose`. It stands on the floor at its origin facing +z.
 */
export const drawDreamerStatue = (mesh: MeshBatcher, pose: DreamerPose): void =>
    mesh.withFrame(
        { position: [0, 0], turns: 0, pose: { scale: stature } },
        () => {
            const body = dreamerBody(pose);
            const parts = {
                clothes: clothedSolid,
                bands: bandsSolid,
                neckwear: neckwearSolid,
                shoes: shoesSolid,
                head: neckedHead,
            };
            for (const part of ['clothes', 'bands', 'neckwear', 'shoes', 'head'] as const)
                mesh.sculpture(dreamerStone, `dreamer:${pose}:${part}`, cells[part], () => parts[part](body));
            for (const { side, bones, hand } of body.arms)
                mesh.sculpture(dreamerStone, `dreamer:${pose}:hand:${side}`, cells.hand, () =>
                    handSolid(bones.joint, bones.end, hand, side),
                );
        },
        0,
    );

/** The statue drawn by itself, to show outside any chunk: plain data, so a worker can make it and hand it over. */
export const dreamerStatue = (pose: DreamerPose): WeldedGeometry => {
    const mesh = new MeshBatcher([0, 0], 1);
    drawDreamerStatue(mesh, pose);
    const [drawn] = mesh.entries().map(welded);
    return drawn;
};
