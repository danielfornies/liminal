import { bedDepth } from '../../design/coastLand';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { clamp } from '../../shared/math';

/**
 * How the sea draws out before the great wave (`design/greatWave.ts`): once someone has been by a shore `after` seconds it
 * sinks by `ebbs` metres a second under its level, baring the bed, and stays out as long as they do. It comes back at
 * `floods` metres a second.
 */
export const tideConfig = { after: 7, ebbs: 0.085, floods: 0.3 } as const;

/** Metres out from the waterline where the bed lies `deep` under the sea at rest: in the shallows, alike in every sea. */
const baredTo = (deep: number): number => {
    const step = 0.25;
    let out = 0;
    while (bedDepth(out + step, 'deep') < deep) out += step;
    const [from, to] = [bedDepth(out, 'deep'), bedDepth(out + step, 'deep')];
    return out + step * clamp((deep - from) / (to - from), 0, 1);
};

/** The tide: how far the sea has sunk, and how far out its edge has drawn. */
export class Tide {
    /** Metres the sea lies under its level at rest. */
    low = 0;
    /** Metres its edge has drawn out. */
    out = 0;
    private waited = 0;

    constructor(private readonly shared: SharedUniforms) {}

    /** Draws it out to `lowest` metres under its level; none while no shore is near. */
    update(deltaSeconds: number, lowest: number | undefined): void {
        const { after, ebbs, floods } = tideConfig;
        this.waited = lowest === undefined ? 0 : this.waited + deltaSeconds;
        const before = this.low;
        if (lowest === undefined) this.low = Math.max(0, this.low - floods * deltaSeconds);
        // Slower as it nears its lowest, so nobody sees it stop.
        else if (this.waited > after) this.low += Math.min(ebbs, Math.max(0, lowest - this.low) * 0.12) * deltaSeconds;
        if (this.low !== before) this.out = baredTo(this.low);
        const tide = this.shared.u_seaTide.value;
        [tide.x, tide.y] = [this.low, this.out];
    }
}
