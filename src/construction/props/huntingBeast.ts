import { beastOf } from '../../design/huntingBeasts';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { BeastStone } from '../../types/chunk';
import type { BeastDraw } from './beastPieces';
import { drawHuntingGoat } from './huntingGoat';
import { drawHuntingWolf } from './huntingWolf';

/** The beast cut from `stone` in pieces, as plain data, so a worker can make it and hand it over. */
export const drawHuntingBeast = (stone: BeastStone): BeastDraw[] =>
    beastOf(stone) === 'goat' ? drawHuntingGoat() : drawHuntingWolf(stone);

/** What the teeth of either are cut from, whatever its stone. */
export const beastTeeth = 'bone' satisfies MaterialKey;
