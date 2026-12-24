import { materialCatalog } from '../materialCatalog';

/** Every file of the catalog, by its path, with the tables it exports. */
const files = import.meta.glob<Record<string, unknown>>('../catalog/*Materials.ts', { eager: true });

/** Names two files give to near shades of one thing, the later file's shade being the one laid. */
const shared = ['terracotta', 'window', 'pineWood', 'pewter', 'candleWax', 'candleFlame'];

describe('the material catalog', () => {
    test('names every material once, so no place repaints what another is made of', () => {
        const names = Object.values(files).flatMap((file) =>
            Object.entries(file)
                .filter(([table]) => table.endsWith('Materials'))
                .flatMap(([, materials]) => Object.keys(materials as object)),
        );
        expect(names.filter((name, index) => names.indexOf(name) !== index)).toEqual(shared);
        expect(Object.keys(materialCatalog).filter((name) => !names.includes(name))).toEqual([]);
    });
});
