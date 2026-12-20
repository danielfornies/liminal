import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2 } from '../../types/geometry';
import type { WallOrder } from '../../types/zones';
import { archCurve } from '../walls';
import { type ArchKind, archHead, archOpening, type Bay, type FacadePatch } from './facadeSite';
import { impostHeight } from './mouldings';
import { keystoned, type OrderBays, type OrderSite } from './orderSite';

/**
 * The orders of vaulted places: brick ribs over the sewers' tunnels, and the baths' great blind arches
 * between tiled piers, their lunettes laid in mosaic.
 */

/**
 * A rib `width` across at `x` and `thickness` proud, following the head of the wall from its springing up
 * into the ceiling, as a transverse arch carries a vault.
 */
const drawRib = (site: OrderSite, x: number, width: number, thickness: number, material: MaterialKey) => {
    const { head } = site;
    if (head.kind === 'plumb') return;

    const points = head.profile.points;
    for (let index = 0; index + 1 < points.length; index++) {
        const [a, b] = [points[index], points[index + 1]];
        const [out, rise] = [b.out - a.out, b.height - a.height];
        const length = Math.hypot(out, rise);
        if (length < 1e-4) continue;

        // Out of the head's face, into the room and down: across the stretch, on its inner side.
        const [nOut, nHeight] = [rise / length, -out / length];
        site.mesh.orientedBox(
            material,
            [x, (a.height + b.height) / 2 + (nHeight * thickness) / 2, (a.out + b.out) / 2 + (nOut * thickness) / 2],
            [width, length + 0.02, thickness],
            [Math.atan2(out, rise), 0, 0],
        );
    }
};

/** Where the wall's opening has an arched head, a ring of alternating brick round it. */
const drawBrickArch = (site: OrderSite, bay: Bay, materials: readonly MaterialKey[]) => {
    const opening = bay.passage;
    if (!opening || !site.archHeights) return;

    const [start, end] = opening.span;
    const [springing, crown] = site.archHeights;
    if (
        crown + 0.45 > site.springing ||
        !site.mount({ span: [start - 0.4, end + 0.4], heights: [springing, crown + 0.4] })
    )
        return;

    keystoned(site, archCurve({ start, end, springing, crown }, site.mesh.segments(12, 6)), 0.34, materials);
};

/** The courses of a brick pier, a shadow line each 22 cm across its face `depth` out. */
const drawBrickCourses = (site: OrderSite, [x0, x1]: Vec2, [bottom, top]: Vec2, depth: number) => {
    site.context.withDetail(
        'brickCourses',
        () => {
            for (let y = bottom; y < top; y += 0.225)
                site.mesh.box('brickDark', [x0, y, depth], [x1, y + 0.012, depth + 0.006], ['n', 'top', 'bottom']);
        },
        true,
    );
};

const ribbedOrder: OrderBays = {
    bayWidths: [2.8, 3.6],
    even: true,
    gatewayReach: 0.7,
    drawBay: (site, bay) => {
        drawBrickArch(site, bay, [site.context.info.zone.materials.ceiling, 'brickDark']);
        return 0;
    },
    drawJoint: (site, x) => {
        const { mesh, head } = site;
        const { wallUpper, ceiling } = site.context.info.zone.materials;
        const springing = site.springing;
        const span: Vec2 = [x - 0.26, x + 0.26];
        const foot = site.standUpright(span, 0.16, springing - 0.2, springing - 0.9, 0.6);
        if (foot === undefined) return;

        if (foot > 0)
            mesh.extrudeSide(
                wallUpper,
                [
                    [0, foot - 0.6],
                    [0.14, foot],
                    [0, foot],
                ],
                [x - 0.24, x + 0.24],
            );
        mesh.box(wallUpper, [x - 0.24, foot === 0 ? 0.003 : foot, 0], [x + 0.24, springing - 0.2, 0.14], ['n']);
        // The impost the rib springs from, then the rib itself, wherever the head runs on above it.
        mesh.box('sandstone', [x - 0.3, springing - 0.2, 0], [x + 0.3, springing, 0.2], ['n']);
        mesh.box('sandstone', [x - 0.27, springing - 0.26, 0], [x + 0.27, springing - 0.2, 0.17], ['n']);
        mesh.box('sandstone', [x - 0.33, springing, 0], [x + 0.33, springing + 0.04, 0.22], ['n']);
        drawBrickCourses(site, [x - 0.24, x + 0.24], [foot === 0 ? 0.1 : foot + 0.05, springing - 0.3], 0.14);
        const reach = head.kind === 'plumb' ? 0 : head.reach;
        if (reach > 0 && site.isStructureClear(span, reach + 0.3, [springing, site.context.ceilingHeight]))
            drawRib(site, x, 0.46, 0.13, ceiling);
    },
};

/** The baths' piers: how wide either side of the joint, how proud, and the impost band they rise to. */
const thermaeSizes = { pier: 0.32, depth: 0.2 } as const;

/** The kind of arch the baths' blind arcade takes: pointed under a pointed vault, round otherwise. */
const blindArchKind = (site: OrderSite): ArchKind =>
    site.head.kind === 'lean' && site.head.lean.shape === 'pointed' ? 'pointed' : 'round';

/** How far a blind arch of `kind` rises over half its span. */
const riseOverHalf = {
    round: 1,
    pointed: Math.sqrt(1.6 ** 2 - 0.6 ** 2),
    horseshoe: 1.2,
    flat: 0,
} as const satisfies Record<ArchKind, number>;

/**
 * A great blind arch in the bay between two piers: jambs up from the plinth, a ring of tiles round its
 * head, crowned under the impost, and its lunette laid in mosaic. Narrower than the bay where the hall is
 * too low for one so wide.
 */
const drawBlindArch = (site: OrderSite, bay: Bay) => {
    const { mesh } = site;
    const { wallLower } = site.context.info.zone.materials;
    const kind = blindArchKind(site);
    const crown = site.springing - impostHeight - 0.2;
    const plinth = 0.42;
    const room = (bay.span[1] - bay.span[0]) / 2 - thermaeSizes.pier - 0.3;
    const half = Math.min(room, (crown - plinth - 1.2) / riseOverHalf[kind]);
    if (half < 0.7) return;

    const middle = (bay.span[0] + bay.span[1]) / 2;
    const span: Vec2 = [middle - half, middle + half];
    const springing = crown - half * riseOverHalf[kind];
    const ring = 0.2;
    const patch: FacadePatch = { span: [span[0] - ring, span[1] + ring], heights: [plinth, crown + ring * 1.4] };
    if (!site.isClearOfOpening(patch) || !site.mount(patch)) return;

    const segments = mesh.segments(12, 6);
    site.shape('columnTile', archOpening(kind, span, [springing, springing], segments), [0, 0.01]);
    const head = archHead(kind, span, springing, segments);
    keystoned(site, head, ring, [wallLower, wallLower]);
    for (const x of [span[0] - ring, span[1]]) mesh.box(wallLower, [x, plinth, 0], [x + ring, springing, 0.07], ['n']);
};

const thermaeOrder: OrderBays = {
    bayWidths: [4.4, 5.6],
    even: true,
    gatewayReach: 0.9,
    drawBay: (site, bay) => {
        if (bay.passage) drawBrickArch(site, bay, [site.context.info.zone.materials.wallLower, 'columnTile']);
        else drawBlindArch(site, bay);
        return 0;
    },
    drawJoint: (site, x) => {
        const { mesh } = site;
        const { wallLower, wallUpper } = site.context.info.zone.materials;
        const top = site.springing - impostHeight;
        const { pier, depth } = thermaeSizes;
        const foot = site.standUpright([x - pier - 0.04, x + pier + 0.04], depth + 0.04, top - 0.01, 2.9, 0.8);
        if (foot === undefined) return;

        if (foot === 0) mesh.box(wallLower, [x - pier - 0.04, 0.003, 0], [x + pier + 0.04, 0.42, depth + 0.04], ['n']);
        else
            mesh.extrudeSide(
                wallLower,
                [
                    [0, foot - 0.8],
                    [depth, foot],
                    [0, foot],
                ],
                [x - pier, x + pier],
            );
        mesh.box(wallLower, [x - pier, foot === 0 ? 0.42 : foot, 0], [x + pier, top - 0.22, depth], ['n']);
        mesh.box(wallUpper, [x - pier - 0.05, top - 0.22, 0], [x + pier + 0.05, top, depth + 0.06], ['n']);
        mesh.box(wallUpper, [x - pier - 0.08, top - 0.05, 0], [x + pier + 0.08, top, depth + 0.09], ['n']);
        mesh.box(wallLower, [x - pier - 0.02, top - 0.26, 0], [x + pier + 0.02, top - 0.22, depth + 0.02], ['n']);
        const bottom = foot === 0 ? 0.42 : foot;
        for (let flute = 0; flute < 5; flute++) {
            const fx = x - pier + 0.07 + (flute * (pier * 2 - 0.14)) / 4;
            mesh.box(
                wallUpper,
                [fx - 0.015, bottom + 0.1, depth - 0.008],
                [fx + 0.015, top - 0.32, depth + 0.004],
                ['n'],
            );
        }
    },
};

export const vaultOrders = {
    ribbed: ribbedOrder,
    thermae: thermaeOrder,
} as const satisfies Partial<Record<WallOrder, OrderBays>>;
