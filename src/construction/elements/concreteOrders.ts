import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2 } from '../../types/geometry';
import type { WallOrder } from '../../types/zones';
import type { Bay } from './facadeSite';
import { beamHeight } from './mouldings';
import type { OrderBays, OrderSite } from './orderSite';

/**
 * The orders of cast concrete: the concrete halls' deep fins and board-marked walls, and the
 * megastructure's colossal buttresses, slit with seams of cold light.
 */

/**
 * The outline of an upright standing `depth` out from the wall, as `[out, height]` points from its foot:
 * plumb up to the springing, then on up the wall's lean to the ceiling, keeping its depth. Where its foot
 * is lifted off the floor, its underside slopes back into the wall over `corbel` metres.
 */
const uprightOutline = (site: OrderSite, depth: number, foot: number, corbel: number): Vec2[] => {
    const { head } = site;
    const base: Vec2[] =
        foot > 0
            ? [
                  [0, foot - corbel],
                  [depth, foot],
              ]
            : [
                  [0, 0.003],
                  [depth, 0.003],
              ];
    if (head.kind !== 'lean' || head.lean.shape !== 'straight')
        return [...base, [depth, head.springing], [0, head.springing]];

    const ceiling = site.context.ceilingHeight - 0.01;
    return [
        ...base,
        [depth, head.springing],
        [head.reach + depth, ceiling],
        [head.reach, ceiling],
        [0, head.springing],
    ];
};

/** A drawn upright: its outline swept across `span` along the wall. */
const drawUpright = (site: OrderSite, material: MaterialKey, outline: readonly Vec2[], span: Vec2) =>
    site.mesh.extrudeSide(material, outline, span);

/** A deep frame of cast concrete round the opening, `width` wide and `depth` proud. */
const drawCastFrame = (site: OrderSite, bay: Bay, material: MaterialKey, width: number, depth: number) => {
    const opening = bay.passage;
    if (!opening) return;

    const [x0, x1] = opening.span;
    const [level, top] = opening.heights;
    const margin = site.casing.reach + 0.04;
    const head = top + site.casing.rise;
    const span: Vec2 = [x0 - margin - width, x1 + margin + width];
    if (head + width > site.springing - 0.05 || !site.mount({ span, heights: [level, head + width] })) return;

    const { mesh } = site;
    mesh.box(material, [span[0], level, 0], [x0 - margin, head, depth], ['n']);
    mesh.box(material, [x1 + margin, level, 0], [span[1], head, depth], ['n']);
    mesh.box(material, [span[0], head, 0], [span[1], head + width, depth], ['n']);
};

/** Tie holes left by the formwork, in rows across `span` between `heights`: small dark squares on the face. */
const drawTieHoles = (site: OrderSite, [x0, x1]: Vec2, [y0, y1]: Vec2) => {
    const spacing = 0.6;
    const half = 0.016;
    const columns = Math.floor((x1 - x0) / spacing);
    const rows = Math.floor((y1 - y0) / spacing);
    const [left, bottom] = [x0 + (x1 - x0 - columns * spacing) / 2, y0 + (y1 - y0 - rows * spacing) / 2];
    for (let row = 0; row <= rows; row++)
        for (let column = 0; column <= columns; column++) {
            const [x, y] = [left + column * spacing, bottom + row * spacing];
            if (!site.isClearOfOpening({ span: [x - 0.1, x + 0.1], heights: [y - 0.1, y + 0.1] })) continue;

            site.mesh.quad(
                'darkPaint',
                [
                    [x - half, y - half, 0.004],
                    [x + half, y - half, 0.004],
                    [x + half, y + half, 0.004],
                    [x - half, y + half, 0.004],
                ],
                [0, 0, 1],
            );
        }
};

/** The joints between the boards of the formwork, across the face of an upright standing `depth` out: a fine groove each 30 cm. */
const drawBoardMarks = (site: OrderSite, [x0, x1]: Vec2, [bottom, top]: Vec2, depth: number) => {
    site.context.withDetail(
        'boardMarks',
        () => {
            for (let y = bottom; y < top; y += 0.3)
                site.mesh.box('darkPaint', [x0, y, depth], [x1, y + 0.008, depth + 0.004], ['n', 'top', 'bottom']);
            for (const x of [x0, x1 - 0.012])
                site.mesh.box('grimeConcrete', [x, bottom, depth - 0.012], [x + 0.012, top, depth + 0.004], ['n']);
        },
        true,
    );
};

const finSizes = { half: 0.11, depth: 0.55 } as const;

const finsOrder: OrderBays = {
    bayWidths: [2.6, 3.4],
    even: true,
    gatewayReach: 0.8,
    drawBay: (site, bay) => {
        const { wallUpper } = site.context.info.zone.materials;
        if (bay.passage) {
            drawCastFrame(site, bay, wallUpper, 0.36, 0.3);
            return 0;
        }
        const span: Vec2 = [bay.span[0] + finSizes.half + 0.2, bay.span[1] - finSizes.half - 0.2];
        if (span[1] - span[0] > 0.6) drawTieHoles(site, span, [0.5, site.springing - beamHeight - 0.3]);
        return 0;
    },
    drawJoint: (site, x) => {
        const span: Vec2 = [x - finSizes.half, x + finSizes.half];
        const foot = site.standUpright(span, finSizes.depth, site.springing - 0.01, 2.7, 1.1);
        if (foot === undefined) return;

        drawUpright(
            site,
            site.context.info.zone.materials.wallUpper,
            uprightOutline(site, finSizes.depth, foot, 1.1),
            span,
        );
        drawBoardMarks(site, span, [foot + 0.2, site.springing - 0.15], finSizes.depth);
    },
};

/** The lines where one pour of concrete met the last, a band of grime across a buttress tier's face every 1.2 m. */
const drawPourLines = (site: OrderSite, [x0, x1]: Vec2, [bottom, top]: Vec2, depth: number) => {
    for (let y = bottom + 1.2; y < top - 0.2; y += 1.2)
        site.mesh.box('grimeConcrete', [x0, y, depth], [x1, y + 0.03, depth + 0.012], ['n']);
    site.mesh.box('grimeConcrete', [x0, bottom + 0.003, depth], [x1, bottom + 0.1, depth + 0.02], ['n']);
};

/** A buttress's tiers, from its foot up: half its width, its depth, and the share of the springing it rises to. */
const buttressTiers = [
    { half: 0.95, depth: 1.5, to: 0.32 },
    { half: 0.75, depth: 1.05, to: 0.66 },
    { half: 0.55, depth: 0.65, to: 1 },
] as const;

/**
 * A buttress of the megastructure at `x`: three tiers stepping back as they rise, each set back from the
 * one below over a sloped weathering and slit up its face with a seam of cold light, then a rib on up the
 * lean to the ceiling.
 */
const drawButtress = (site: OrderSite, x: number) => {
    const { mesh } = site;
    const { wallLower, wallUpper } = site.context.info.zone.materials;
    const springing = site.springing;
    const [first] = buttressTiers;
    const corbel = 2.4;
    const span: Vec2 = [x - first.half, x + first.half];
    const foot = site.standUpright(span, first.depth, springing - 0.01, springing * first.to, corbel);
    if (foot === undefined) return;

    let bottom = foot;
    for (const [index, tier] of buttressTiers.entries()) {
        const top = springing * tier.to;
        if (top <= bottom + 0.5) continue;

        const next = buttressTiers[index + 1];
        const weathering = next ? Math.min(1.2, (top - bottom) * 0.3) : 0;
        // Lifted off the floor, the lowest tier drawn sits on a corbel sloping back into the wall.
        const outline: Vec2[] =
            bottom === foot && foot > 0
                ? [
                      [0, bottom - corbel],
                      [tier.depth, bottom],
                  ]
                : [
                      [0, bottom + 0.003],
                      [tier.depth, bottom + 0.003],
                  ];
        outline.push([tier.depth, top - weathering]);
        if (next) outline.push([next.depth, top]);
        outline.push([0, top]);
        mesh.extrudeSide(index === 0 ? wallLower : wallUpper, outline, [x - tier.half, x + tier.half]);
        drawPourLines(site, [x - tier.half, x + tier.half], [bottom, top - weathering], tier.depth);
        // A seam of light up the middle of the tier's face.
        const [seamBottom, seamTop] = [bottom + 1.2, top - weathering - 0.6];
        if (seamTop - seamBottom > 1)
            mesh.box('lightSeam', [x - 0.035, seamBottom, tier.depth], [x + 0.035, seamTop, tier.depth + 0.012]);
        bottom = top;
    }
    const last = buttressTiers[buttressTiers.length - 1];
    const { head } = site;
    if (head.kind === 'lean' && head.lean.shape === 'straight') {
        const ceiling = site.context.ceilingHeight - 0.01;
        mesh.extrudeSide(
            wallUpper,
            [
                [0, springing],
                [last.depth, springing],
                [head.reach + last.depth, ceiling],
                [head.reach, ceiling],
            ],
            [x - last.half, x + last.half],
        );
    }
};

const buttressedOrder: OrderBays = {
    bayWidths: [6, 8],
    even: true,
    gatewayReach: 1.4,
    drawBay: (site, bay) => {
        const { wallLower } = site.context.info.zone.materials;
        if (bay.passage) {
            drawCastFrame(site, bay, wallLower, 0.8, 0.7);
            const opening = bay.passage;
            // A seam of light along the lintel.
            const head = opening.heights[1] + site.casing.rise;
            if (head + 0.8 < site.springing - 0.05)
                site.mesh.box(
                    'lightSeam',
                    [opening.span[0] - 0.5, head + 0.38, 0.7],
                    [opening.span[1] + 0.5, head + 0.42, 0.712],
                );
        }
        return 0;
    },
    drawJoint: (site, x) => drawButtress(site, x),
};

export const concreteOrders = {
    fins: finsOrder,
    buttressed: buttressedOrder,
} as const satisfies Partial<Record<WallOrder, OrderBays>>;
