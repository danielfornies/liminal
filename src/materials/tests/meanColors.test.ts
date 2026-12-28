import { Color } from 'three';
import { isMaterialKey, type MaterialKey, materialCatalog } from '../materialCatalog';
import { meanColors } from '../meanColors';
import { bakeJob } from '../textures/bakeJob';
import { meanColor } from '../textures/meanColor';
import { TextureBaker } from '../textures/TextureBaker';

/** One recipe in so many is baked again: all of them would take minutes. */
const oneIn = 12;
/** How far a colour may be off, in any channel, as a share of white: about as little as the eye tells apart. */
const tolerance = 0.012;
const remedy = 'run `pnpm surfaces:means`';

const told = (Object.keys(meanColors) as string[]).filter(isMaterialKey);

/** The mean colour of a recipe baked here, or undefined where it takes a browser to read its photograph or paint it. */
const bakedMean = async (key: MaterialKey): Promise<Color | undefined> => {
    const set = await bakeJob({ kind: 'material', key, detail: 1 }).catch(() => undefined);
    return set && meanColor(set.map);
};

describe('the mean colours', () => {
    test('are told of every texture recipe', () => {
        const recipes = new Set(told.map((key) => TextureBaker.recipeOf(key)));
        const untold = Object.keys(materialCatalog)
            .filter(isMaterialKey)
            .filter((key) => TextureBaker.recipeOf(key) && !recipes.has(TextureBaker.recipeOf(key)));
        expect(untold, remedy).toEqual([]);
    });

    test('are those of the textures as they are baked', async () => {
        const off: string[] = [];
        let baked = 0;
        for (const key of told.filter((_, index) => index % oneIn === 0)) {
            const mean = await bakedMean(key);
            if (!mean) continue;

            baked++;
            const [is, was] = [mean, new Color(`#${meanColors[key]}`)].map((color) => color.convertLinearToSRGB());
            if (
                Math.max(...(['r', 'g', 'b'] as const).map((channel) => Math.abs(is[channel] - was[channel]))) >
                tolerance
            )
                off.push(key);
        }
        expect(baked).toBeGreaterThan(10);
        expect(off, remedy).toEqual([]);
    });
});
