import { outWhereDeep } from '../../design/coastLand';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { lerp } from '../../shared/math';

/**
 * How the sea draws out before the great wave (`design/greatWave.ts`): once someone has been by a shore `after` seconds it
 * sinks by `ebbs` metres a second under its level, baring the bed, and stays out as long as they do. It comes back at
 * `floods` metres a second. For each metre it stands over its level, its edge lies `inland` metres up the beach.
 */
export const tideConfig = { after: 7, ebbs: 0.085, floods: 0.3, inland: 11 } as const;

/** The tide: how far the sea has sunk, and how far out its edge has drawn. */
export class Tide {
    /** Metres the sea lies under its level at rest. */
    low = 0;
    /** Metres its edge has drawn out. */
    out = 0;
    private waited = 0;
    /** How far it had sunk as it began to come back up the beach before the great wave. */
    private sank?: number;

    constructor(private readonly shared: SharedUniforms) {}

    /**
     * Draws it out to `lowest` metres under its level; none while no shore is near. A `surge` before the great wave brings it
     * back, for the share `come` of the way to `height` metres over its level.
     */
    update(deltaSeconds: number, lowest: number | undefined, surge?: { come: number; height: number }): void {
        const { after, ebbs, floods, inland } = tideConfig;
        this.waited = lowest === undefined ? 0 : this.waited + deltaSeconds;
        const before = this.low;
        if (surge && surge.come > 0 && lowest !== undefined) {
            this.sank ??= this.low;
            this.low = lerp(this.sank, -surge.height, surge.come);
        } else this.sank = undefined;
        if (this.sank !== undefined) this.waited = 0;
        else if (this.low < 0) this.low = Math.min(0, this.low + floods * deltaSeconds);
        else if (lowest === undefined) this.low = Math.max(0, this.low - floods * deltaSeconds);
        // Slower as it nears its lowest, so nobody sees it stop.
        else if (this.waited > after) this.low += Math.min(ebbs, Math.max(0, lowest - this.low) * 0.12) * deltaSeconds;
        if (this.low !== before) this.out = this.low < 0 ? this.low * inland : outWhereDeep(this.low);
        const tide = this.shared.u_seaTide.value;
        [tide.x, tide.y] = [this.low, this.out];
    }
}
