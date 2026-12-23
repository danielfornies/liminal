import { statueConfig } from '../design/dreamerStatue';
import { smoothFraction } from '../shared/math';

/** The dreamer holding the hand the statue holds out: how the place falls quiet, and comes back once they let go. */
export class HandInHand {
    private level = 0;
    private heldFor = 0;

    /** How far the place has fallen quiet, from 0 to 1. */
    get quiet(): number {
        return smoothFraction(this.level);
    }

    /** Whether they have held it long enough to have taken it. */
    get isTaken(): boolean {
        return this.heldFor >= statueConfig.hand.holds;
    }

    /** Whether nothing uneasy may begin: they hold it, or the place is still quiet from it. */
    get holds(): boolean {
        return this.heldFor > 0 || this.level > 0;
    }

    /** @param holding Whether their hand is in its hand now. */
    update(deltaSeconds: number, holding: boolean): void {
        const { quietens, returns } = statueConfig.hand;
        this.heldFor = holding ? this.heldFor + deltaSeconds : 0;
        this.level = holding
            ? Math.min(1, this.level + deltaSeconds / quietens)
            : Math.max(0, this.level - deltaSeconds / returns);
    }
}
