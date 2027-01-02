/**
 * Writes public/THIRD_PARTY_LICENSES.md, the list of all that others made for the game and the licence of each:
 *
 *   pnpm licences
 *
 * It reads what the game imports, its typefaces, `src/design/sampleLibrary.ts` and every `CREDITS.md` under `public/`.
 * It stops if any of it is not free to use, or if a file is credited to nobody. `sources.ts` asks the sources themselves.
 */
import { writeFileSync } from 'node:fs';
import { assets, thirdPartyFile, thirdPartyLicences } from './thirdParty.ts';

writeFileSync(thirdPartyFile, thirdPartyLicences());
console.log(`Wrote ${thirdPartyFile}, with ${assets().length} sounds, sculptures and surfaces.`);
