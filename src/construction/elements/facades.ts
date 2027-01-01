import { frontOf } from '../../design/fronts';
import type { Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { FacadeStyle } from '../../types/zones';
import type { ChunkContext } from '../ChunkContext';
import type { CornerPlan } from '../perimeter';
import { edgeWallHeight, isSeafrontEdge } from '../walls';
import { backsFacade } from './backsFacades';
import { officeFacade, storeFacade } from './boxFacades';
import { cityFacade } from './cityFacades';
import { courtFacade } from './courtFacades';
import { drawCourtRoof } from './courtRoofs';
import { estateFacade } from './estateFacades';
import { type Bay, type FacadeBuilder, FacadeSite } from './facadeSite';
import { fairFacade } from './fairFacades';
import { farmFacade } from './farmFacades';
import { drawBack, drawFlank } from './flanks';
import { gableFacade } from './gableFacades';
import { gardenFacade } from './gardenFacades';
import { addGlasshouseFront } from './glasshouse';
import { homeFacade } from './homeFacade';
import { cabinFacade, lodgeFacade } from './lodgeFacades';
import { drawMinster } from './minster';
import { plantFacade } from './plantFacades';
import { premisesFacade } from './premisesFacades';
import { drawRooftops } from './rooftops';
import { drawSeawall } from './seawall';
import { slabFacade } from './slabFacades';
import { soukFacade } from './soukFacades';
import { suburbFacade } from './suburbFacades';
import { templeFacade } from './templeFacades';
import { drawTempleRoof } from './templeRoof';

/** A wall that stands bare for its builder, such as {@link drawMinster}, which draws all there is before it and over it. */
const bareFacade: FacadeBuilder = { bayWidths: [16, 16], drawBay: () => 0 };

const facadeBuilders = {
    souk: soukFacade,
    fair: fairFacade,
    city: cityFacade,
    backs: backsFacade,
    slab: slabFacade,
    estate: estateFacade,
    court: courtFacade,
    plant: plantFacade,
    suburb: suburbFacade,
    home: homeFacade,
    premises: premisesFacade,
    farm: farmFacade,
    garden: gardenFacade,
    gable: gableFacade,
    lodge: lodgeFacade,
    cabin: cabinFacade,
    temple: templeFacade,
    store: storeFacade,
    office: officeFacade,
    seawall: bareFacade,
    minster: bareFacade,
} as const satisfies Record<FacadeStyle, FacadeBuilder>;

/**
 * `span` cut into bays: widths between `widths[0]` and `widths[1]`, the last taking what is left, or, for
 * a builder that keeps an even rhythm, all alike and as near the middle of the two as divides the span.
 */
const splitIntoBays = <Site extends FacadeSite>(
    site: Site,
    builder: FacadeBuilder<Site>,
    [start, end]: Vec2,
): Vec2[] => {
    const [narrowest, widest] = builder.bayWidths;
    if (builder.even) {
        const count = Math.max(1, Math.round((end - start) / ((narrowest + widest) / 2)));
        const width = (end - start) / count;
        return Array.from({ length: count }, (_, index): Vec2 => [start + index * width, start + (index + 1) * width]);
    }
    const spans: Vec2[] = [];
    for (let cursor = start; end - cursor > 0.01; ) {
        let width = site.random.range(narrowest, widest);
        if (end - cursor - width < narrowest) width = end - cursor;
        spans.push([cursor, cursor + width]);
        cursor += width;
    }
    return spans;
};

/**
 * The bays along the wall: one over the opening, if there is one, its way through under it, reaching
 * `gatewayReach` beyond it either side, and the rest either side of it.
 */
const layBays = <Site extends FacadeSite>(site: Site, builder: FacadeBuilder<Site>): Bay[] => {
    const [start, end] = site.span;
    if (end - start < 1.2) return [];

    const bayOver = (span: Vec2, passage?: Bay['passage']): Bay => {
        const [base, street] = site.groundRange(span);
        return { span, street, base, ...(passage ? { passage } : {}) };
    };
    const split = (span: Vec2) => splitIntoBays(site, builder, span).map((piece) => bayOver(piece));
    if (!site.opening) return split(site.span);

    const reach = builder.gatewayReach ?? 0.6;
    const gate: Vec2 = [Math.max(start, site.opening.span[0] - reach), Math.min(end, site.opening.span[1] + reach)];
    // A sliver left beside the gateway joins it.
    const narrowest = builder.bayWidths[0];
    if (gate[0] - start < narrowest * 0.6) gate[0] = start;
    if (end - gate[1] < narrowest * 0.6) gate[1] = end;
    return [
        ...(gate[0] > start ? split([start, gate[0]]) : []),
        bayOver(gate, site.opening),
        ...(gate[1] < end ? split([gate[1], end]) : []),
    ];
};

/** Draws `builder`'s bays along the wall of `site`, and whatever it runs down the joints between them. */
export const drawBays = <Site extends FacadeSite>(site: Site, builder: FacadeBuilder<Site>): void => {
    const bays = layBays(site, builder);
    site.draw(() => {
        const faces = bays.map((bay) => builder.drawBay(site, bay));
        for (let index = 0; index + 1 < bays.length; index++)
            builder.drawJoint?.(
                site,
                bays[index].span[1],
                [bays[index], bays[index + 1]],
                Math.max(faces[index], faces[index + 1]),
            );
        builder.drawOver?.(site);
    });
};

/**
 * Dresses the outdoor edge wall at `side` as the fronts of buildings, in the style its zone's form asks
 * for. Draws from a stream of its own, so the room's own randomness is left alone, and keeps clear of
 * whatever the room has put along the wall.
 */
export const buildFacade = (context: ChunkContext, side: Side, corners: CornerPlan): void => {
    if (!context.isOutdoor) return;
    if (context.edgeKind(side) === 'open' && !isSeafrontEdge(context, side)) return;
    if (context.builtOver.has(side) || context.bordered(side)) return;

    const beyond = context.info.edges[side].neighbor.zone;
    // Wherever it stands, a glasshouse shows its own front.
    if (beyond === 'winterGarden') {
        addGlasshouseFront(context, side, edgeWallHeight(context, side));
        return;
    }
    const front = frontOf(context.info, side);
    if (front?.land) return;

    const style = front?.style ?? context.frontStyle ?? context.info.zone.form?.facade;
    if (!style) return;

    drawBays(new FacadeSite(context, side, corners), facadeBuilders[style]);
    context.mesh.withoutHolding(() => {
        drawFlank(context, context.mesh, side, style);
        drawBack(context, context.mesh, side, style);
        drawRooftops(context, context.mesh, side, style);
        drawSeawall(context, context.mesh, side, style);
        drawMinster(context, context.mesh, side, style);
        drawTempleRoof(context, context.mesh, side, style);
        drawCourtRoof(context, context.mesh, side, style);
    });
};
