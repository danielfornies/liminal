import type { MaterialKey } from '../../materials/materialCatalog';
import { rectsOverlap } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import type { CornerPlan } from '../perimeter';
import type { WallHead } from '../softening';
import { edgeArch } from '../walls';
import { type FacadeBuilder, type FacadePatch, FacadeSite, voussoirs } from './facadeSite';

/** How high an upright's foot is lifted, on a corbel, where the floor in front of the wall is taken. */
const corbelledFoot = 2.7;

/**
 * A hall's wall as its order dresses it, bay by bay: a façade site (see {@link FacadeSite}) that knows how
 * the wall meets the ceiling, and lets what stands against the wall stand on the floor.
 */
export class OrderSite extends FacadeSite {
    /** Where the arched head of the wall's opening springs and where it crowns, if it has one. */
    readonly archHeights: Vec2 | undefined;

    constructor(
        context: ChunkContext,
        side: Side,
        corners: CornerPlan,
        readonly head: WallHead,
    ) {
        super(context, side, corners);
        const arch = edgeArch(context, side);
        this.archHeights = arch && [arch.springing, arch.crown];
    }

    /** Where the wall stops rising plumb, and leans or coves into the ceiling. */
    get springing(): number {
        return this.head.springing;
    }

    /**
     * Takes the wall over `span` up to `top` for an upright standing `depth` out of it, such as a pilaster or
     * a fin, and returns the height its foot stands at. It stands on the floor where the floor in front is
     * free, keeping that floor and standing solid on it. Otherwise it starts high, at `highestFoot`, on a
     * corbel reaching `corbel` metres below that, where nothing stands up there. Nothing where neither is
     * free.
     */
    standUpright(span: Vec2, depth: number, top: number, highestFoot = corbelledFoot, corbel = 1): number | undefined {
        for (const foot of [0, highestFoot]) {
            if (top - foot < 0.8) continue;

            const patch: FacadePatch = { span, heights: [foot === 0 ? 0 : Math.max(0.3, foot - corbel), top] };
            if (!this.isClearOfOpening(patch)) continue;
            const clear =
                foot === 0
                    ? this.isFreeInFront(span, depth + 0.15)
                    : this.isStructureClear(span, depth + 0.15, patch.heights);
            if (!clear || !this.mount(patch)) continue;

            if (foot === 0) this.claimFloor(span, depth, top);
            return foot;
        }
        return undefined;
    }

    /**
     * Whether no structure stands in front of `span`, out to `depth` from the face, between `heights`, and,
     * where they reach the ceiling, no hole is cut in it there.
     */
    isStructureClear(span: Vec2, depth: number, heights: Vec2): boolean {
        const rect = this.floorRect(span, depth);
        const holes = heights[1] > this.context.ceilingHeight - 0.05 ? this.context.ceilingHoles : [];
        return ![...this.context.structureBetween(heights), ...holes].some((other) => rectsOverlap(other, rect));
    }

    /**
     * Keeps the floor in front of `span` out to `depth` from the face, and makes it solid up to `top`. Call
     * it inside the site's frame.
     */
    claimFloor(span: Vec2, depth: number, top: number): void {
        this.context.placement.reserve(this.floorRect(span, depth));
        this.context.addBoxCollider({ x0: span[0], z0: 0, x1: span[1], z1: depth }, { top });
    }
}

/** How an order dresses a hall's walls, bay by bay: raised before the room is dressed, so nothing is hung over it. */
export type OrderBays = FacadeBuilder<OrderSite>;

/** A ring of stones round an arch's `curve`, `ring` deep and alternating between `materials`, locked by a proud keystone. */
export const keystoned = (site: OrderSite, curve: readonly Vec2[], ring: number, materials: readonly MaterialKey[]) => {
    voussoirs(site, curve, ring, [0, 0.07], materials);
    const crown = curve.reduce((highest, point) => (point[1] > highest[1] ? point : highest), curve[0]);
    site.mesh.box(
        materials[0],
        [crown[0] - 0.11, crown[1] - 0.06, 0],
        [crown[0] + 0.11, crown[1] + ring * 1.35, 0.12],
        ['n'],
    );
};
