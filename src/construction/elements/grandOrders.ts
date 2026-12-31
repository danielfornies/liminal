import { churchGlassOf, isWindowless } from '../../design/churchGlass';
import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp, middleOfSpan } from '../../shared/math';
import type { Vec2 } from '../../types/geometry';
import type { WallOrder } from '../../types/zones';
import type { MeshBatcher } from '../MeshBatcher';
import { archCurve } from '../walls';
import type { Bay, FacadePatch } from './facadeSite';
import { cavettoHeight, colossalEntablatureHeight, entablatureHeight } from './mouldings';
import { keystoned, type OrderBays, type OrderSite } from './orderSite';
import { addStainedWindow } from './stainedWindow';

/**
 * The orders of the grand halls: the palace's pilasters and gilded panelling, the basilica's twice as large, the hotel's
 * timber panelling, and the amber halls' niches sunk between plain piers.
 */

/** The zone's own wall finishes, as the site's wing is done out. */
const finishOf = (site: OrderSite) => site.context.info.zone.materials;

/** A flat frame of mouldings round `patch`, `width` wide and `depth` proud of the face. */
const panelFrame = (
    site: OrderSite,
    material: MaterialKey,
    { span, heights }: FacadePatch,
    width: number,
    depth: number,
) => {
    const { mesh } = site;
    const [x0, x1] = span;
    const [y0, y1] = heights;
    mesh.box(material, [x0, y0, 0], [x1, y0 + width, depth], ['n']);
    mesh.box(material, [x0, y1 - width, 0], [x1, y1, depth], ['n']);
    // The stiles end inside the rails, so their own ends are never seen.
    mesh.box(material, [x0, y0 + width, 0], [x0 + width, y1 - width, depth], ['n', 'top', 'bottom']);
    mesh.box(material, [x1 - width, y0 + width, 0], [x1, y1 - width, depth], ['n', 'top', 'bottom']);
    if (width >= 0.03 && width < 0.1 && x1 - x0 > 0.5 && y1 - y0 > 0.5)
        panelFrame(
            site,
            material,
            { span: [x0 + width * 1.8, x1 - width * 1.8], heights: [y0 + width * 1.8, y1 - width * 1.8] },
            width * 0.35,
            depth * 0.6,
        );
};

/** Panels in a row along `span` between `heights`, each about `width` across, framed in `material`. */
const panelRow = (
    site: OrderSite,
    material: MaterialKey,
    [x0, x1]: Vec2,
    heights: Vec2,
    width: number,
    frame: Vec2,
) => {
    const count = Math.max(1, Math.round((x1 - x0) / width));
    const step = (x1 - x0) / count;
    for (let index = 0; index < count; index++) {
        const span: Vec2 = [x0 + index * step + 0.08, x0 + (index + 1) * step - 0.08];
        if (span[1] - span[0] > 0.3) panelFrame(site, material, { span, heights }, frame[0], frame[1]);
    }
};

/**
 * A moulded surround over the opening of `bay`: an architrave up both sides and over the head, or, over an
 * arched opening, a ring of alternating stones with a keystone. Over a door, a cornice above its casing.
 */
const drawSurround = (site: OrderSite, bay: Bay, materials: readonly [MaterialKey, MaterialKey], width: number) => {
    const opening = bay.passage;
    if (!opening) return;

    const { mesh } = site;
    const [x0, x1] = opening.span;
    const [level, top] = opening.heights;
    const isDoor = site.context.edgeKind(site.side) === 'door';
    // The surround starts outside a door's casing.
    const margin = site.casing.reach + 0.04;
    const head = top + site.casing.rise;
    if (!site.mount({ span: [x0 - margin - width, x1 + margin + width], heights: [level, head + width + 0.5] })) return;

    if (site.archHeights && !isDoor) {
        const [springing, crown] = site.archHeights;
        const curve = archCurve({ start: x0, end: x1, springing, crown }, mesh.segments(12, 6));
        keystoned(site, curve, width, materials);
        for (const x of [x0 - margin - width, x1 + margin])
            mesh.box(materials[0], [x, level, 0], [x + width, springing, 0.06], ['n']);
        return;
    }
    for (const x of [x0 - margin - width, x1 + margin])
        mesh.box(materials[0], [x, level, 0], [x + width, head, 0.06], ['n']);
    mesh.box(materials[0], [x0 - margin - width, head, 0], [x1 + margin + width, head + width, 0.06], ['n']);
    if (!isDoor) return;

    // A cornice in two steps, which overhangs the surround but for where something hangs right beside it, such as glass.
    const [from, to] = [x0 - margin - width, x1 + margin + width];
    const overhang = 0.12;
    const heights: Vec2 = [head + width, head + width + 0.22];
    const isBeforeBare = site.isBare({ span: [from - overhang, from], heights });
    const isAfterBare = site.isBare({ span: [to, to + overhang], heights });
    const step = (material: MaterialKey, out: number, [low, high]: Vec2, depth: number) =>
        mesh.box(
            material,
            [from - (isBeforeBare ? out : 0), head + width + low, 0],
            [to + (isAfterBare ? out : 0), head + width + high, depth],
        );
    step(materials[1], 0.08, [0, 0.1], 0.16);
    step(materials[0], overhang, [0.1, 0.22], 0.22);
};

/**
 * How large a classical order is raised: `scale` times the palace's pilasters, under an entablature `entablature` tall, and
 * whether it has a window high in each bay.
 */
type ClassicalSize = { scale: number; entablature: number; windowed: boolean };

const palatial: ClassicalSize = { scale: 1, entablature: entablatureHeight, windowed: false };
const colossal: ClassicalSize = { scale: 1.9, entablature: colossalEntablatureHeight, windowed: true };

const classicalSizes = {
    pedestal: 0.36,
    shaft: 0.28,
} as const;

/** What an order of a size is gilded in: the basilica's gold is deeper than the palace's. */
const giltOf = (scale: number): MaterialKey => (scale > 1 ? 'basilicaGold' : 'gold');

/** The pedestal under a pilaster, standing to the dado, its cap moulded. */
const drawPedestal = (site: OrderSite, x: number, dado: number, material: MaterialKey, scale: number) => {
    const { mesh } = site;
    const half = classicalSizes.pedestal * scale;
    const [base, cap] = [0.24 * scale, 0.22 * scale];
    mesh.box(material, [x - half - 0.03, 0, 0], [x + half + 0.03, 0.16, base], ['n']);
    mesh.box(material, [x - half, 0.16, 0], [x + half, dado - 0.08, 0.2 * scale], ['n']);
    mesh.box(material, [x - half - 0.03, dado - 0.08, 0], [x + half + 0.03, dado, base], ['n']);
    mesh.box(material, [x - half - 0.01, dado - 0.1, 0], [x + half + 0.01, dado - 0.08, cap], ['n']);
    if (dado > 0.8)
        panelFrame(
            site,
            giltOf(scale),
            { span: [x - half + 0.07, x + half - 0.07], heights: [0.3, dado - 0.2] },
            0.02,
            0.2 * scale + 0.015,
        );
};

/** A console under a pilaster lifted off the floor: a scroll of gilt stepping back into the wall. */
const drawConsole = (site: OrderSite, x: number, foot: number, scale: number) => {
    const [half, out] = [0.22 * scale, 0.2 * scale];
    site.mesh.extrudeSide(
        giltOf(scale),
        [
            [0, foot - 0.7],
            [0.05, foot - 0.7],
            [0.08, foot - 0.45],
            [out, foot - 0.12],
            [out, foot],
            [0, foot],
        ],
        [x - half, x + half],
    );
};

/**
 * A pilaster at `x`, on a pedestal or a console, its shaft sunk with a panel, gilded in the basilica, under a gilded capital
 * whose abacus carries the entablature.
 */
const drawPilaster = (site: OrderSite, x: number, { scale, entablature }: ClassicalSize) => {
    const { mesh } = site;
    const { wallLower } = finishOf(site);
    const dado = site.context.info.zone.wainscotHeight;
    const top = site.springing - entablature;
    if (top - dado < 2 * scale) return;

    const half = classicalSizes.pedestal * scale;
    const foot = site.standUpright([x - half - 0.03, x + half + 0.03], 0.24 * scale, top - 0.01);
    if (foot === undefined) return;

    if (foot === 0) drawPedestal(site, x, dado, wallLower, scale);
    else drawConsole(site, x, foot, scale);
    const base = foot === 0 ? dado : foot;
    const shaft = classicalSizes.shaft * scale;
    const stone = scale > 1 ? 'basilicaMarble' : wallLower;
    const out = (depth: number) => depth * scale;
    // The base: a plinth and a gilt torus.
    mesh.box(stone, [x - shaft - 0.05, base, 0], [x + shaft + 0.05, base + 0.12, out(0.17)], ['n']);
    mesh.box(giltOf(scale), [x - shaft - 0.02, base + 0.12, 0], [x + shaft + 0.02, base + 0.17, out(0.15)], ['n']);
    mesh.box(stone, [x - shaft - 0.03, base + 0.17, 0], [x + shaft + 0.03, base + 0.2, out(0.13)], ['n']);
    // The shaft: two stiles standing proud of a sunk panel, a gilt fillet down the panel's edges.
    const [low, high] = [base + 0.17, top - 0.5 * scale];
    const stile = 0.09 * scale;
    mesh.box(stone, [x - shaft, low, 0], [x - shaft + stile, high, out(0.12)], ['n']);
    mesh.box(stone, [x + shaft - stile, low, 0], [x + shaft, high, out(0.12)], ['n']);
    mesh.box(
        scale > 1 ? 'basilicaLeaf' : stone,
        [x - shaft + stile, low, 0],
        [x + shaft - stile, high, out(0.08)],
        ['n'],
    );
    for (const edge of [x - shaft + stile, x + shaft - stile - 0.01])
        mesh.box(giltOf(scale), [edge, low + 0.12, 0], [edge + 0.01, high - 0.12, out(0.08) + 0.005], ['n']);
    drawCapital(mesh, x, [high, top], scale);
};

/**
 * The capital of a pilaster between `heights`: an astragal, a bell flaring out under acanthus leaves, a volute curling at
 * each corner, a row of dentils and the abacus. Its wall lies at z 0 of the current frame.
 */
export const drawCapital = (mesh: MeshBatcher, x: number, [high, top]: Vec2, scale: number) => {
    const shaft = classicalSizes.shaft * scale;
    const s = (metres: number) => metres * scale;
    mesh.box(giltOf(scale), [x - shaft - s(0.01), high, 0], [x + shaft + s(0.01), high + s(0.05), s(0.14)], ['n']);
    mesh.extrudeSide(
        giltOf(scale),
        [
            [0, high + s(0.05)],
            [s(0.12), high + s(0.05)],
            [s(0.2), high + s(0.36)],
            [0, high + s(0.36)],
        ],
        [x - shaft - s(0.06), x + shaft + s(0.06)],
    );
    mesh.box(giltOf(scale), [x - shaft - s(0.12), high + s(0.36), 0], [x + shaft + s(0.12), top, s(0.23)], ['n']);
    for (let leaf = 0; leaf < 5; leaf++) {
        const lx = x - shaft + s(0.06) + ((shaft * 2 - s(0.12)) * leaf) / 4;
        mesh.extrudeSide(
            giltOf(scale),
            [
                [s(0.125), high + s(0.06)],
                [s(0.15), high + s(0.06)],
                [s(0.215), high + s(0.27)],
                [s(0.19), high + s(0.34)],
                [s(0.17), high + s(0.3)],
            ],
            [lx - s(0.025), lx + s(0.025)],
        );
    }
    for (const side of [-1, 1])
        mesh.torus(giltOf(scale), [x + side * (shaft + s(0.02)), high + s(0.28), s(0.2)], s(0.04), s(0.013), {
            axis: 'z',
        });
    for (let dentil = 0; dentil < 9; dentil++)
        mesh.box(
            giltOf(scale),
            [x - shaft - s(0.09) + dentil * s(0.07), high + s(0.33), s(0.2)],
            [x - shaft - s(0.05) + dentil * s(0.07), high + s(0.36), s(0.235)],
            ['n', 'top'],
        );
};

/** The least a window of the basilica is tall, how far over the panels it starts and how much wall is left over it. */
const highWindow = { height: 2.6, width: 2.8, over: 0.6, share: 0.44 } as const;

/**
 * A round-headed window high in the bay, two lancets and a rose in it, and the height the wall is left bare up to: that of
 * the panel's top where there is no room for a window.
 */
const drawHighWindow = (site: OrderSite, bay: Bay, [low, top]: Vec2): number => {
    const sill = lerp(low, top, highWindow.share);
    const height = top - highWindow.over - sill;
    if (height < highWindow.height || isWindowless(site.context.info)) return top;

    const middle = middleOfSpan(bay.span);
    const reach = highWindow.width / 2 + 0.4;
    if (!site.mount({ span: [middle - reach, middle + reach], heights: [sill - 0.4, sill + height + 0.35] }))
        return top;

    addStainedWindow(
        site.context,
        { style: 'tiers', width: highWindow.width, height, lights: 2 },
        {
            palette: churchGlassOf(site.context.info)[site.side],
            stone: 'basilicaLeaf',
            sill,
            x: middle,
        },
    );
    return sill - 0.4;
};

/** A slab of the lower wall's marble in a gilt frame, filling `patch`. */
const drawMarblePanel = (site: OrderSite, patch: FacadePatch) => {
    const [x0, x1] = patch.span;
    const [y0, y1] = patch.heights;
    site.mesh.box(finishOf(site).wallLower, [x0, y0, 0], [x1, y1, 0.03], ['n']);
    panelFrame(site, 'basilicaGold', { span: [x0 - 0.06, x1 + 0.06], heights: [y0 - 0.06, y1 + 0.06] }, 0.09, 0.07);
};

const classicalBays = (size: ClassicalSize): OrderBays => ({
    bayWidths: size.windowed ? [4.8, 5.8] : [3.6, 4.6],
    even: true,
    gatewayReach: 0.9 * size.scale,
    drawBay: (site, bay) => {
        const { scale, entablature, windowed } = size;
        const top = site.springing - entablature;
        if (bay.passage) {
            const { wallLower } = finishOf(site);
            drawSurround(site, bay, windowed ? [wallLower, wallLower] : [wallLower, 'gold'], 0.24 * scale);
            if (windowed) drawHighWindow(site, bay, [bay.passage.heights[1], top]);
            return 0;
        }
        const dado = site.context.info.zone.wainscotHeight;
        const margin = classicalSizes.pedestal * scale + 0.15;
        const inner: Vec2 = [bay.span[0] + margin, bay.span[1] - margin];
        if (inner[1] - inner[0] < 0.8) return 0;

        // Panels in the dado, and one tall gilt-framed panel over it in each bay.
        const dadoPanels: FacadePatch = { span: inner, heights: [0.32, dado - 0.2] };
        if (dado > 0.8 && site.isClearOfOpening(dadoPanels) && site.mount(dadoPanels))
            panelRow(site, giltOf(scale), inner, dadoPanels.heights, 1.4, [0.035, 0.025]);
        const clear = windowed ? drawHighWindow(site, bay, [dado, top]) : top;
        const upper: FacadePatch = { span: inner, heights: [dado + 0.45, clear - 0.55] };
        if (upper.heights[1] - upper.heights[0] <= 1.2 || !site.isClearOfOpening(upper)) return 0;

        if (!windowed) panelFrame(site, 'gold', upper, 0.04, 0.03);
        else if (site.mount(upper)) drawMarblePanel(site, upper);
        return 0;
    },
    drawJoint: (site, x) => drawPilaster(site, x, size),
});

const panelledOrder: OrderBays = {
    bayWidths: [1.7, 2.3],
    even: true,
    gatewayReach: 0.5,
    drawBay: (site, bay) => {
        const dado = site.context.info.zone.wainscotHeight;
        if (bay.passage) {
            drawSurround(site, bay, ['walnut', 'walnut'], 0.12);
            return 0;
        }
        const panels: FacadePatch = {
            span: [bay.span[0] + 0.12, bay.span[1] - 0.12],
            heights: [0.26, dado - 0.12],
        };
        if (dado > 0.6 && site.isClearOfOpening(panels) && site.mount(panels))
            panelRow(site, finishOf(site).wallLower, panels.span, panels.heights, 2.4, [0.05, 0.03]);
        return 0;
    },
    drawJoint: (site, x) => {
        const dado = site.context.info.zone.wainscotHeight;
        const patch: FacadePatch = { span: [x - 0.06, x + 0.06], heights: [0.18, dado - 0.05] };
        if (dado > 0.6 && site.isClearOfOpening(patch) && site.isBare(patch))
            site.mesh.box(finishOf(site).wallLower, [x - 0.06, 0.18, 0], [x + 0.06, dado - 0.05, 0.03], ['n']);
    },
};

/** A stepped frame round `patch`: rings of `widths`, each set further back towards the wall, cut square. */
const steppedFrame = (
    site: OrderSite,
    material: MaterialKey,
    { span, heights }: FacadePatch,
    rings: readonly Vec2[],
) => {
    let [x0, x1, y0, y1] = [span[0], span[1], heights[0], heights[1]];
    for (const [width, depth] of rings) {
        panelFrame(site, material, { span: [x0, x1], heights: [y0, y1] }, width, depth);
        [x0, x1, y0, y1] = [x0 + width, x1 - width, y0 + width, y1 - width];
    }
};

/** How the amber halls' piers stand: a broad shaft on a plinth, up to a block under the cavetto. */
const amberSizes = { pier: 0.5, plinth: 0.68 } as const;

const steppedOrder: OrderBays = {
    bayWidths: [4.2, 5.4],
    even: true,
    gatewayReach: 1.1,
    drawBay: (site, bay) => {
        const { wallUpper } = finishOf(site);
        if (bay.passage) {
            drawPortal(site, bay, wallUpper);
            return 0;
        }
        const top = site.springing - cavettoHeight - 0.5;
        const niche: FacadePatch = {
            span: [bay.span[0] + amberSizes.plinth + 0.35, bay.span[1] - amberSizes.plinth - 0.35],
            heights: [1, top],
        };
        if (niche.span[1] - niche.span[0] < 1 || top - 1 < 1.6) return 0;
        if (!site.isClearOfOpening(niche) || !site.mount(niche)) return 0;

        steppedFrame(site, wallUpper, niche, [
            [0.3, 0.24],
            [0.18, 0.12],
        ]);
        // A ledge for a sill, and a bronze fillet round the innermost reveal.
        site.mesh.box(wallUpper, [niche.span[0] - 0.05, 0.86, 0], [niche.span[1] + 0.05, 1, 0.34], ['n']);
        panelFrame(
            site,
            'amberBronze',
            { span: [niche.span[0] + 0.48, niche.span[1] - 0.48], heights: [1.48, top - 0.48] },
            0.025,
            0.02,
        );
        return 0;
    },
    drawJoint: (site, x) => {
        const { mesh } = site;
        const { wallLower, wallUpper } = finishOf(site);
        const top = site.springing - cavettoHeight;
        const foot = site.standUpright([x - amberSizes.plinth, x + amberSizes.plinth], 0.44, top - 0.01, 3.2);
        if (foot === undefined) return;

        if (foot === 0) mesh.box(wallLower, [x - amberSizes.plinth, 0, 0], [x + amberSizes.plinth, 0.7, 0.44], ['n']);
        else
            mesh.extrudeSide(
                wallLower,
                [
                    [0, foot - 1],
                    [0.3, foot],
                    [0, foot],
                ],
                [x - amberSizes.pier, x + amberSizes.pier],
            );
        mesh.box(
            wallUpper,
            [x - amberSizes.pier, foot === 0 ? 0.7 : foot, 0],
            [x + amberSizes.pier, top - 0.4, 0.3],
            ['n'],
        );
        mesh.box(wallLower, [x - amberSizes.pier - 0.08, top - 0.4, 0], [x + amberSizes.pier + 0.08, top, 0.38], ['n']);
        mesh.box(
            wallUpper,
            [x - amberSizes.pier - 0.04, top - 0.4, 0],
            [x + amberSizes.pier + 0.04, top - 0.36, 0.42],
            ['n'],
        );
        mesh.box(
            'amberBronze',
            [x - amberSizes.pier + 0.1, 1, 0.3],
            [x - amberSizes.pier + 0.12, top - 0.55, 0.314],
            ['n'],
        );
        mesh.box(
            'amberBronze',
            [x + amberSizes.pier - 0.12, 1, 0.3],
            [x + amberSizes.pier - 0.1, top - 0.55, 0.314],
            ['n'],
        );
    },
};

/** A portal of stepped frames round the opening, under a lintel and its cavetto, as the amber halls cut them. */
const drawPortal = (site: OrderSite, bay: Bay, material: MaterialKey) => {
    const opening = bay.passage;
    if (!opening) return;

    const [x0, x1] = opening.span;
    const [level, top] = opening.heights;
    const margin = site.casing.reach + 0.04;
    const outer: FacadePatch = {
        span: [x0 - margin - 0.66, x1 + margin + 0.66],
        heights: [level, top + site.casing.rise + 0.66],
    };
    if (!site.mount({ span: outer.span, heights: [level, outer.heights[1] + 0.7] })) return;

    const { mesh } = site;
    for (const [width, depth, inset] of [
        [0.36, 0.3, 0],
        [0.3, 0.16, 0.36],
    ] as const) {
        const [a, b] = [outer.span[0] + inset, outer.span[1] - inset];
        const head = outer.heights[1] - inset;
        mesh.box(material, [a, level, 0], [a + width, head, depth], ['n']);
        mesh.box(material, [b - width, level, 0], [b, head, depth], ['n']);
        mesh.box(material, [a + width, head - width, 0], [b - width, head, depth], ['n']);
    }
    mesh.extrudeSide(
        material,
        [
            [0, outer.heights[1]],
            [0.36, outer.heights[1]],
            [0.36, outer.heights[1] + 0.12],
            [0.62, outer.heights[1] + 0.6],
            [0.62, outer.heights[1] + 0.7],
            [0, outer.heights[1] + 0.7],
        ],
        [outer.span[0] - 0.1, outer.span[1] + 0.1],
    );
};

export const grandOrders = {
    classical: classicalBays(palatial),
    colossal: classicalBays(colossal),
    panelled: panelledOrder,
    stepped: steppedOrder,
} as const satisfies Partial<Record<WallOrder, OrderBays>>;
