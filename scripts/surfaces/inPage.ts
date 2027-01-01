/** The half of `means.ts` that runs in a page of the game, where photographs and canvases can be read. */
import { isMaterialKey, type MaterialKey, materialCatalog } from '../../src/materials/materialCatalog';
import { meanColor } from '../../src/materials/textures/meanColor';
import { TextureBaker } from '../../src/materials/textures/TextureBaker';

/** The first material of each texture recipe. */
const firstOfEach = (): MaterialKey[] => {
    const keys = new Map<unknown, MaterialKey>();
    for (const key of Object.keys(materialCatalog).filter(isMaterialKey)) {
        const recipe = TextureBaker.recipeOf(key);
        if (recipe && !keys.has(recipe)) keys.set(recipe, key);
    }
    return [...keys.values()];
};

/** Bakes every recipe at its own size and tells the mean colour of each, as an sRGB hex, by its first material. */
export const bakeMeans = async (onProgress: (done: number, of: number) => void): Promise<Record<string, string>> => {
    const baker = new TextureBaker(1, { textures: 6 });
    const keys = firstOfEach();
    let done = 0;
    const means = await Promise.all(
        keys.map(async (key): Promise<[string, string]> => {
            const set = await baker.bake(key, () => true);
            if (!set) throw new Error(`${key} baked nothing`);

            onProgress(++done, keys.length);
            return [key, meanColor(set.map).getHexString()];
        }),
    );
    baker.dispose();
    return Object.fromEntries(means);
};
