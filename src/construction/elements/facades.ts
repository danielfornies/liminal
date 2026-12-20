import type { Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { FacadeStyle } from '../../types/zones';
import type { ChunkContext } from '../ChunkContext';
import type { CornerPlan } from '../softening';
import { cityFacade } from './cityFacades';
import { type Bay, type FacadeBuilder, FacadeSite } from './facadeSite';
import { soukFacade } from './soukFacades';
import { townFacade } from './townFacades';

const facadeBuilders = { souk: soukFacade, town: townFacade, city: cityFacade } as const satisfies Record<
    FacadeStyle,
    FacadeBuilder
>;

/** How far either side of an opening the building over it reaches. */
const gatewayReach = 0.6;

/** `span` cut into widths between `widths[0]` and `widths[1]`, the last taking what is left. */
const splitIntoBays = (site: FacadeSite, [start, end]: Vec2, [narrowest, widest]: Vec2): Vec2[] => {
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
 * The buildings along the façade: one over the opening, if there is one, its way through under it, and
 * the rest either side of it.
 */
const layBays = (site: FacadeSite, widths: Vec2): Bay[] => {
    const [start, end] = site.span;
    if (end - start < 1.2) return [];

    const bayOver = (span: Vec2, passage?: Bay['passage']): Bay => {
        const [base, street] = site.groundRange(span);
        return { span, street, base, ...(passage ? { passage } : {}) };
    };
    if (!site.opening) return splitIntoBays(site, site.span, widths).map((span) => bayOver(span));

    const gate: Vec2 = [
        Math.max(start, site.opening.span[0] - gatewayReach),
        Math.min(end, site.opening.span[1] + gatewayReach),
    ];
    // A sliver left beside the gateway joins it.
    if (gate[0] - start < widths[0] * 0.6) gate[0] = start;
    if (end - gate[1] < widths[0] * 0.6) gate[1] = end;
    return [
        ...(gate[0] > start ? splitIntoBays(site, [start, gate[0]], widths).map((span) => bayOver(span)) : []),
        bayOver(gate, site.opening),
        ...(gate[1] < end ? splitIntoBays(site, [gate[1], end], widths).map((span) => bayOver(span)) : []),
    ];
};

/**
 * Dresses the outdoor edge wall at `side` as the fronts of buildings, in the style its zone's form asks
 * for. Draws from a stream of its own, so the room's own randomness is left alone, and keeps clear of
 * whatever the room has put along the wall.
 */
export const buildFacade = (context: ChunkContext, side: Side, corners: CornerPlan): void => {
    const style = context.info.zone.form?.facade;
    if (!style || !context.isOutdoor || context.info.edges[side].shape.kind === 'open') return;

    const site = new FacadeSite(context, side, corners);
    const builder = facadeBuilders[style];
    const bays = layBays(site, builder.bayWidths);
    site.draw(() => {
        const faces = bays.map((bay) => builder.drawBay(site, bay));
        for (let index = 0; index + 1 < bays.length; index++)
            builder.drawJoint?.(
                site,
                bays[index].span[1],
                [bays[index], bays[index + 1]],
                Math.max(faces[index], faces[index + 1]),
            );
    });
};
