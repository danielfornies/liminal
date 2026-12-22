import type { MaterialKey } from '../../materials/materialCatalog';
import { hash } from '../../shared/random';
import type { WindowPalette } from '../../shared/windowDesign';
import type { Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { WallOrder } from '../../types/zones';
import { archCurve } from '../walls';
import { type ArchKind, archHead, archOpening, type Bay, type FacadePatch, voussoirs } from './facadeSite';
import { impostHeight } from './mouldings';
import { keystoned, type OrderBays, type OrderSite } from './orderSite';
import { glassLight } from './sacred';
import { addStainedWindow, widestTracery } from './stainedWindow';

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

/**
 * How a gothic wall is worked: the stone of its shafts, bands and the rings round its windows (`trim`),
 * the metal of its capitals, and the glass its lancets hold.
 */
type GothicStyle = { trim: MaterialKey; capital: MaterialKey; glasses: readonly MaterialKey[]; candela: number };

/** The widest a lancet is, and the least of the bay's width left to stone either side of it. */
const lancetHalf = 0.8;

/**
 * A lancet in the bay: a tall pointed window of stained glass in a ring of stone, with a dim light behind
 * it falling coloured into the room, and a sill of stone at its foot. Narrower bays and lower halls make
 * it smaller, and the passage a door opens through gets a plain pointed surround instead.
 */
const drawLancet = (site: OrderSite, bay: Bay, style: GothicStyle) => {
    const { mesh, random } = site;
    if (bay.passage) {
        drawBrickArch(site, bay, [style.trim, style.trim]);
        return;
    }
    const middle = (bay.span[0] + bay.span[1]) / 2;
    const half = Math.min(lancetHalf, (bay.span[1] - bay.span[0]) / 2 - 0.9);
    const crown = site.springing - 0.7;
    const sill = 3.4;
    if (half < 0.45 || crown - sill < 3.5) return;

    const span: Vec2 = [middle - half, middle + half];
    const springing = crown - half * 1.483;
    const patch: FacadePatch = { span: [span[0] - 0.3, span[1] + 0.3], heights: [sill - 0.2, crown + 0.5] };
    if (!site.isClearOfOpening(patch) || !site.mount(patch)) return;

    const segments = mesh.segments(12, 6);
    const lancet = random.pick(style.glasses);
    site.shape(lancet, archOpening('pointed', span, [sill, springing], segments), [0, 0.05]);
    const ring = 0.22;
    voussoirs(site, archHead('pointed', span, springing, segments), ring, [0, 0.16], [style.trim]);
    for (const x of [span[0] - ring, span[1]])
        mesh.box(style.trim, [x, sill - 0.12, 0], [x + ring, springing, 0.16], ['n']);
    mesh.box(style.trim, [span[0] - ring, sill - 0.18, 0], [span[1] + ring, sill, 0.26], ['n']);
    // A bar of tracery up the middle splits it in two.
    mesh.box(style.trim, [middle - 0.04, sill, 0], [middle + 0.04, springing + 0.2, 0.1], ['n']);
    if (random.chance(0.55))
        site.context.addLight([middle, (sill + springing) / 2, 1.8], {
            color: glassLight(lancet),
            candela: style.candela,
            behavior: steadyLight,
            fill: true,
        });
};

/**
 * A cluster of shafts at a joint between bays: a core of stone with a slender shaft either side and one
 * in front, standing on a plinth, banded and capped under the springing, and a rib carried off it across
 * the vault. Where the floor in front is taken it hangs from a corbel.
 */
const drawShaftCluster = (site: OrderSite, x: number, style: GothicStyle) => {
    const { mesh, head } = site;
    const springing = site.springing;
    const span: Vec2 = [x - 0.42, x + 0.42];
    const foot = site.standUpright(span, 0.42, springing - 0.25, 3, 0.7);
    if (foot === undefined) return;

    const { wallLower } = site.context.info.zone.materials;
    const base = foot === 0 ? 0.5 : foot;
    if (foot === 0) mesh.box(wallLower, [x - 0.4, 0.003, 0], [x + 0.4, base, 0.4], ['n']);
    else
        mesh.extrudeSide(
            wallLower,
            [
                [0, foot - 0.7],
                [0.36, foot],
                [0, foot],
            ],
            [x - 0.3, x + 0.3],
        );
    const top = springing - 0.25;
    mesh.box(wallLower, [x - 0.2, base, 0], [x + 0.2, top, 0.24], ['n']);
    for (const [dx, depth, radius] of [
        [-0.27, 0.12, 0.085],
        [0.27, 0.12, 0.085],
        [0, 0.3, 0.11],
    ] as const)
        mesh.cylinder(style.trim, [x + dx, depth], radius, [base, top], { segments: 10, capped: false });
    for (const height of [base + (top - base) * 0.45, top - 0.45]) {
        mesh.box(style.trim, [x - 0.36, height, 0], [x + 0.36, height + 0.09, 0.18], ['n']);
        mesh.torus(style.trim, [x, height + 0.04, 0.3], 0.12, 0.03, { axis: 'y' });
    }
    mesh.box(style.capital, [x - 0.4, top, 0], [x + 0.4, springing, 0.34], ['n']);
    const reach = head.kind === 'plumb' ? 0 : head.reach;
    if (reach > 0 && site.isStructureClear(span, reach + 0.3, [springing, site.context.ceilingHeight]))
        drawRib(site, x, 0.4, 0.14, site.context.info.zone.materials.ceiling);
};

const gothicBays = (style: GothicStyle): OrderBays => ({
    bayWidths: [3.8, 4.8],
    even: true,
    gatewayReach: 0.8,
    drawBay: (site, bay) => {
        drawLancet(site, bay, style);
        return 0;
    },
    drawJoint: (site, x) => drawShaftCluster(site, x, style),
});

/** The glass a church wall is most often filled with, by the mood the wing was given. */
const palettesOf = (site: OrderSite): readonly WindowPalette[] => {
    switch (site.context.info.record.mood) {
        case 'menacing':
        case 'creepy':
            return ['sunset', 'sunset', 'ember'];
        case 'eerie':
        case 'melancholy':
        case 'lonely':
            return ['tide', 'jewel', 'ember'];
        default:
            return ['ember', 'jewel', 'sunset', 'tide'];
    }
};

/** One wall's glass, all of a kind along it, so each side of a room throws a colour of its own. */
const paletteOf = (site: OrderSite): WindowPalette => {
    const { coordinates, worldSeed } = site.context.info;
    const palettes = palettesOf(site);
    return palettes[hash(worldSeed, coordinates.x, coordinates.z, site.side, 'glass') % palettes.length];
};

/** The least a great window of the cathedral is tall and wide, and the stone left over it. */
const greatWindow = { height: 3.2, width: 1.5, over: 0.75, sill: 2.7 } as const;

/**
 * The great window of a bay: traceried lancets as tall as the wall lets them be, from above the way through, or
 * from over a man's head, up to where the vault springs. A bay too low for one keeps its plain surround.
 */
const drawGreatWindow = (site: OrderSite, bay: Bay, palette: WindowPalette) => {
    const { passage } = bay;
    if (passage) drawBrickArch(site, bay, ['gothicStone', 'gothicStone']);
    const sill = passage ? passage.heights[1] + Math.max(0.9, site.casing.rise + 0.6) : greatWindow.sill;
    const height = Math.min(site.springing - greatWindow.over - sill, 14);
    if (height < greatWindow.height) return;

    const [middle, room] = [(bay.span[0] + bay.span[1]) / 2, bay.span[1] - bay.span[0] - 1.7];
    const width = Math.min(room, widestTracery(height), 7.4);
    if (width < greatWindow.width) return;

    const reach = width / 2 + 0.35;
    if (!site.mount({ span: [middle - reach, middle + reach], heights: [sill - 0.4, sill + height + 0.35] })) return;

    addStainedWindow(
        site.context,
        { style: 'tracery', width, height, lights: width > 4.2 ? 4 : width > 1.9 ? 2 : 1 },
        { palette, stone: 'gothicStone', sill, x: middle },
    );
};

const gothicStyle = {
    trim: 'gothicStone',
    capital: 'gothicStone',
    glasses: ['stainedBlue', 'stainedRuby', 'stainedAmber'],
    candela: 16,
} as const satisfies GothicStyle;

const gothicOrder: OrderBays = {
    bayWidths: [4.6, 5.6],
    even: true,
    gatewayReach: 2,
    drawBay: (site, bay) => {
        drawGreatWindow(site, bay, paletteOf(site));
        return 0;
    },
    drawJoint: (site, x) => drawShaftCluster(site, x, gothicStyle),
};

const aureateOrder = gothicBays({
    trim: 'spireMarble',
    capital: 'spireGold',
    glasses: ['spireCloud'],
    candela: 12,
});

export const vaultOrders = {
    ribbed: ribbedOrder,
    thermae: thermaeOrder,
    gothic: gothicOrder,
    aureate: aureateOrder,
} as const satisfies Partial<Record<WallOrder, OrderBays>>;
