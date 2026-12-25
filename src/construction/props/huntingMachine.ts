import type { WreckPlate } from '../../types/chunk';
import { MeshBatcher } from '../MeshBatcher';
import { merged } from '../merge';
import { welded } from '../weld';
import type { BeastDraw } from './beastPieces';
import { type MachineMetals, machineCuts, wreckPatches } from './brokenMachine';

/** Stands for what still burns in it, until it is drawn with the light of its eyes. */
const lit = 'furnaceMouth';

/**
 * The wreck that gets up and comes after the player: the pieces of the one that lay there (`brokenMachine.ts`), each told
 * from its own joint, its eye and what glows behind its ribs lit. `rendering/machineGait.ts` says how each piece moves.
 */
export const drawHuntingMachine = (plate: WreckPlate): BeastDraw[] => {
    const metals: MachineMetals = { plate, patch: wreckPatches[plate], iron: 'greasyIron', eye: lit };
    return machineCuts(metals).flatMap(({ piece, draw }): BeastDraw[] => {
        const mesh = new MeshBatcher([0, 0], 1);
        mesh.withoutRefinement(() => draw(mesh));
        const batches = mesh.entries().map(welded);
        const burning = batches.filter(({ slot }) => slot.material === lit);
        return [
            ...merged(batches.filter((batch) => !burning.includes(batch))).meshes.map((each) => ({
                piece,
                mesh: each,
            })),
            ...merged(burning).meshes.map((each) => ({ piece, mesh: each, burns: true as const })),
        ];
    });
};
