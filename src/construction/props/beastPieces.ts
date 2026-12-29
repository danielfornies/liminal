import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec3 } from '../../types/geometry';
import { MeshBatcher } from '../MeshBatcher';
import type { DrawnMesh } from '../merge';
import { welded } from '../weld';
import type { MachinePiece } from './brokenMachine';
import type { GoatPiece } from './cubistGoat';
import { meshStones, type Stone } from './dreamer/stone';
import type { WolfPiece } from './huntingWolf';

/** A piece of a beast that hunts, that moves as one. */
export type BeastPiece = WolfPiece | GoatPiece | MachinePiece;

/** One draw of a beast that hunts, its corners told from the `piece`'s own joint. What `burns` dies out with its eyes. */
export type BeastDraw = { piece: BeastPiece; mesh: DrawnMesh; burns?: true };

/** Where an eye of a beast is, and the way it looks as a unit vector. */
export type BeastEye = { at: Vec3; facing: Vec3 };

/** Draws `stones` as one piece turning about `joint`, as plain data, so a worker can make it and hand it over. */
export const drawPiece = (
    piece: BeastPiece,
    stones: readonly Stone[],
    material: MaterialKey,
    joint: Vec3 = [0, 0, 0],
): BeastDraw => {
    const mesh = new MeshBatcher([0, 0], 1);
    mesh.withFrame(
        { position: [-joint[0], -joint[2]], turns: 0 },
        () => mesh.faceted(material, `hunting:${piece}:${material}`, () => meshStones(stones)),
        -joint[1],
    );
    const [{ slot, indices, corners }] = mesh.entries().map(welded);
    return { piece, mesh: { indices, corners, parts: [{ slot, from: 0, to: corners.positions.length / 3 }] } };
};
