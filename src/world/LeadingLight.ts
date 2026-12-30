import { leadingLightConfig } from '../design/leadingLight';
import { distanceBetween } from '../shared/geometry';
import { lerp, smoothFraction } from '../shared/math';
import type { Vec2 } from '../types/geometry';

/** How the walk goes, as the light over the way on asks. */
export type LeadingState = {
    deltaSeconds: number;
    /** Whether they are out in the dream and on their feet, going somewhere. */
    walking: boolean;
    /** Whether it is asked for, lost or not: by someone keeping still to find their bearings (`world/Sensing.ts`). */
    asked?: boolean;
    /** The room they are in, and how far along the band it lies, in chunks, if it is on it. */
    room: string;
    along?: number;
    /** The lamp nearest where the way on foot leaves their room, if one hangs there, or `looking` until that way is found. */
    lamp: () => Vec2 | 'looking' | undefined;
};

/** Metres from the lamp chosen within which its other bulbs burn brighter with it. */
const sameLamp = 0.6;

/** The lamp over the way on, burning brighter for someone who is getting nowhere (see `design/leadingLight.ts`). */
export class LeadingLight {
    /** The furthest along they have been. */
    private furthest = Number.NEGATIVE_INFINITY;
    private lostFor = 0;
    private room?: string;
    /** The lamp burning brighter, or fading, and how far it has come, from 0 to 1. */
    private lamp?: Vec2;
    private level = 0;
    private seconds = 0;

    get isLost(): boolean {
        return this.lostFor >= leadingLightConfig.lostAfter;
    }

    update({ deltaSeconds, walking, asked = false, room, along, lamp }: LeadingState): void {
        const { gains, comes } = leadingLightConfig;
        this.seconds += deltaSeconds;
        if (along !== undefined && along >= this.furthest + gains) {
            this.furthest = along;
            this.lostFor = 0;
        } else if (walking) this.lostFor += deltaSeconds;
        const isWanted = this.isLost || asked;
        const leads = isWanted && this.lamp !== undefined && this.room === room;
        this.level = Math.min(1, Math.max(0, this.level + (leads ? deltaSeconds : -deltaSeconds) / comes));
        // The lamp of the room they left goes back to itself before the next one takes over.
        if (!isWanted || leads || this.level > 0) return;

        if (this.room === room) return;

        const found = lamp();
        if (found === 'looking') return;

        this.lamp = found;
        this.room = room;
    }

    /** How many times its own light a lamp at `[x, , z]` gives. */
    liftAt([x, , z]: readonly [number, number, number]): number {
        if (this.level === 0 || !this.lamp || distanceBetween(this.lamp, [x, z]) > sameLamp) return 1;

        const { brighter, sinksTo, swells } = leadingLightConfig;
        const swell = 0.5 - 0.5 * Math.cos((this.seconds / swells) * Math.PI * 2);
        return 1 + brighter * smoothFraction(this.level) * lerp(sinksTo, 1, swell);
    }
}
