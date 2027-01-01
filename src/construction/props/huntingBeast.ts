import { beastOf } from '../../design/huntingBeasts';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { BeastCut, BeastStone, WreckPlate } from '../../types/chunk';
import type { BeastDraw } from './beastPieces';
import { wreckPatches } from './brokenMachine';
import { drawHuntingGoat } from './huntingGoat';
import { drawHuntingMachine } from './huntingMachine';
import { drawHuntingWolf } from './huntingWolf';

const isWreckPlate = (stone: BeastStone): stone is WreckPlate => stone in wreckPatches;

/** The beast cut so in pieces, as plain data, so a worker can make it and hand it over. */
export const drawHuntingBeast = (cut: BeastCut): BeastDraw[] => {
    if ('breed' in cut) return drawHuntingWolf(cut.stone, cut.breed);

    return isWreckPlate(cut.stone) ? drawHuntingMachine(cut.stone) : drawHuntingGoat();
};

/** What the beast cut from `stone` is drawn in: the teeth of one of stone are bone, and a machine is patched. */
export const beastMaterials = (stone: BeastStone): readonly MaterialKey[] => [
    stone,
    isWreckPlate(stone) ? wreckPatches[stone] : 'bone',
    ...(beastOf(stone) === 'wolf' ? (['deadwood'] as const) : []),
];
