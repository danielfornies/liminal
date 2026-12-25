import type { Vec2, Vec3 } from '../../types/geometry';
import type { Bay, FacadeBuilder, FacadeSite } from './facadeSite';

/** The wall round a Japanese garden: how high its plaster goes, and how far its little roof reaches out over it. */
const wall = { height: 2.3, thick: 0.22, eaves: 0.42 } as const;

/** One length of it: a stone foot, white plaster between dark posts, and a roof of round tiles along the top. */
const plasterLength = (site: FacadeSite, { span, base, street }: Bay): number => {
    const { mesh } = site;
    const [from, to] = span;
    // Low between two gardens; before anything taller, bamboo shows over the top of it.
    const top = street + Math.min(wall.height, site.top - street - 0.1);
    site.slab('stonePath', { span, heights: [base - 0.4, street + 0.35] }, [0, wall.thick + 0.06]);
    site.slab('gardenPlaster', { span, heights: [street + 0.35, top] }, [0, wall.thick]);
    for (const x of [from + 0.08, to - 0.08])
        site.slab('pavilionTimber', { span: [x - 0.07, x + 0.07], heights: [street + 0.3, top] }, [
            0,
            wall.thick + 0.03,
        ]);
    // Under the opening's head there is no wall to roof over.
    if (site.opening && from < site.opening.span[1] && to > site.opening.span[0]) return wall.thick;

    const slope: [Vec3, Vec3, Vec3, Vec3] = [
        [from, top + 0.02, wall.eaves + wall.thick],
        [to, top + 0.02, wall.eaves + wall.thick],
        [to, top + 0.45, 0],
        [from, top + 0.45, 0],
    ];
    mesh.quad('pavilionTile', slope, [0, 0.8, 0.6]);
    mesh.quad('pavilionTimber', slope, [0, -0.8, -0.6]);
    const tiles = Math.max(2, Math.round((to - from) / 0.3));
    for (let tile = 0; tile <= tiles; tile++) {
        const x = from + ((to - from) * tile) / tiles;
        mesh.tube('pavilionTile', [x, top + 0.05, wall.eaves + wall.thick], [x, top + 0.48, 0], 0.045, 5);
    }
    mesh.tube('pavilionTile', [from, top + 0.5, 0.04], [to, top + 0.5, 0.04], 0.1, 6);
    return wall.thick;
};

/** What closes a Japanese garden in: a white plaster wall under a roof of its own, the bamboo standing thick behind it. */
export const gardenFacade: FacadeBuilder = { bayWidths: [2.2, 2.8] satisfies Vec2, even: true, drawBay: plasterLength };
