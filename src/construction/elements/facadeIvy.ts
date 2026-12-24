import type { MaterialKey } from '../../materials/materialCatalog';
import type { Bay, FacadeSite } from './facadeSite';

/** Ivy climbing a front from the ground, thinning as it goes up. */
export const drawIvy = (site: FacadeSite, bay: Bay, face: number): void => {
    const { mesh, random } = site;
    let [x, y] = [random.range(bay.span[0] + 0.3, bay.span[1] - 0.3), bay.street];
    const height = random.range(2.5, Math.max(3, site.top - bay.street - 0.5));
    const material: MaterialKey = random.chance(0.7) ? 'foliageDark' : 'deadwood';
    while (y < bay.street + height) {
        const size = 0.42 * (1 - (y - bay.street) / height) + 0.15;
        if (site.isClearOfOpening({ span: [x - size, x + size], heights: [y - size, y + size] }))
            mesh.ellipsoid(
                material,
                [x, y, face + 0.05],
                [size * random.range(0.8, 1.4), size, 0.1],
                [0, 1, 0],
                random.range(0, 3),
                5,
            );
        x = Math.min(bay.span[1] - 0.2, Math.max(bay.span[0] + 0.2, x + random.range(-0.35, 0.35)));
        y += size * random.range(0.8, 1.2);
    }
};
