import { statueConfig } from '../design/dreamerStatue';
import { worldConfig } from '../design/worldConfig';
import { distanceBetween } from '../shared/geometry';
import { smoothFraction } from '../shared/math';
import type { Vec2 } from '../types/geometry';
import { chunkAt } from './chunkKeys';

/** What the room needs to know each frame of whoever may sit beside the statue. */
export type CompanyState = {
    deltaSeconds: number;
    position: Vec2;
    /** Whether they sit, or are sitting down, in the place left free beside the statue. */
    beside: boolean;
    /** Whether they have settled there and nothing else is going on. */
    quiet: boolean;
};

/**
 * How a room answers someone who sits down beside the statue and stays: after a while of nothing at all it warms,
 * stays so while they are in it, and lets go once they have left. It is of the moment, and nothing of it is kept.
 */
export class Company {
    private level = 0;
    private stillFor = 0;
    private seated?: Vec2;
    /** Whether they stayed until it was warm, and have not left the room since. */
    private stays = false;

    /** How far the room has warmed, from 0 to 1. */
    get warmth(): number {
        return smoothFraction(this.level);
    }

    /** Whether they stayed until the room was warm. */
    get isWarmed(): boolean {
        return this.stays;
    }

    /** Where they sat down, until the room has cooled. */
    get place(): Vec2 | undefined {
        return this.seated;
    }

    /** Whether nothing uneasy may begin: they sit beside it, or the room is still warm. */
    get holds(): boolean {
        return this.seated !== undefined;
    }

    update({ deltaSeconds, position, beside, quiet }: CompanyState): void {
        const { still, warming, fading } = statueConfig.beside;
        if (beside) {
            this.seated = position;
            this.stillFor = quiet ? this.stillFor + deltaSeconds : 0;
            if (this.stillFor > still) this.level = Math.min(1, this.level + deltaSeconds / warming);
            if (this.level === 1) this.stays = true;
            return;
        }
        this.stillFor = 0;
        if (this.stays && this.seated && isInRoomOf(this.seated, position)) return;

        this.stays = false;
        this.level = Math.max(0, this.level - deltaSeconds / fading);
        if (this.level === 0) this.seated = undefined;
    }
}

const isInRoomOf = (place: Vec2, position: Vec2): boolean => {
    const [there, here] = [place, position].map(([x, z]) => chunkAt(x, z, worldConfig.chunkSize));
    return (there.x === here.x && there.z === here.z) || distanceBetween(place, position) < statueConfig.beside.leaves;
};
