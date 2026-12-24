import { bedDepth } from '../../design/coastLand';
import type { SharedUniforms } from '../../materials/sharedUniforms';

/**
 * How the sea draws out off the shore a great wave stands before (`Tsunami.ts`): once someone has been there `after`
 * seconds it sinks by `ebbs` metres a second to `lowest` under its level, baring the bed, and stays out as long as they
 * do. It comes back at `floods` metres a second.
 */
export const tideConfig = { after: 7, lowest: 3.3, ebbs: 0.085, floods: 0.3 } as const;

/** Metres out from the waterline where the bed lies `deep` under the sea at rest: in the shallows, alike in every sea. */
const baredTo = (deep: number): number => {
    let out = 0;
    while (bedDepth(out, 'deep') < deep) out += 0.25;
    return out;
};

/** The tide: how far the sea has sunk, and how far out its edge has drawn. */
export class Tide {
    /** Metres the sea lies under its level at rest. */
    low = 0;
    /** Metres its edge has drawn out. */
    out = 0;
    private waited = 0;

    constructor(private readonly shared: SharedUniforms) {}

    update(deltaSeconds: number, isDue: boolean): void {
        const { after, lowest, ebbs, floods } = tideConfig;
        this.waited = isDue ? this.waited + deltaSeconds : 0;
        const before = this.low;
        // Slower as it nears its lowest, so nobody sees it stop.
        if (this.waited > after) this.low += Math.min(ebbs, (lowest - this.low) * 0.12) * deltaSeconds;
        else if (!isDue) this.low = Math.max(0, this.low - floods * deltaSeconds);
        if (this.low !== before) this.out = baredTo(this.low);
        const tide = this.shared.u_seaTide.value;
        [tide.x, tide.y] = [this.low, this.out];
    }
}
