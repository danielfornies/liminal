import { dealt } from '../../../scripts/tests/dealt';
import { WorldLayout } from '../WorldLayout';
import { emptySave } from '../worldSave';

/** The seeds of the worlds whose exits are checked. */
export const exitSeeds = Array.from({ length: 40 }, (_, index) => index * 7919 + 1);

const shareFiles = Object.keys(import.meta.glob('./exitAgain.*.test.ts'));

/** Plans each world dealt to the file at `fileUrl` twice, and compares their exits. */
export const checkExitsAgain = (fileUrl: string): void => {
    describe('the exit', () => {
        test.each(dealt(exitSeeds, fileUrl, shareFiles))('is the same for the same seed (seed %i)', (seed) => {
            const { exit } = new WorldLayout(seed, emptySave());
            expect(exit).toBeDefined();
            expect(new WorldLayout(seed, emptySave()).exit).toEqual(exit);
        });
    });
};
