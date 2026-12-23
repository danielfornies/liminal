import { statueConfig } from '../design/dreamerStatue';
import { distanceBetween } from '../shared/geometry';
import type { Vec2, Vec3 } from '../types/geometry';
import type { StoodPlace } from '../types/statue';
import { turnBetween } from './Bearing';

/** How the dreamer stays where they are, or sits over `hips`, this frame. */
export type Staying = { feet: Vec3; yaw: number; hips?: Vec2 };

/** A stay that may still go on: which way they have faced since they last turned, and which way they did longest. */
type Stay = { place: StoodPlace; seconds: number; facing: { yaw: number; seconds: number }; longest: number };

const floorOf = ({ feet: [x, , z], hips }: StoodPlace | Staying): Vec2 => hips ?? [x, z];

/** Keeps in mind the last few places the dreamer lingered in, for the statue to stand there (`statueConfig.stood`). */
export class StoodPlaces {
    private readonly kept: StoodPlace[] = [];
    private stay?: Stay;

    /** The places they lingered in and have left, the latest first. */
    get places(): StoodPlace[] {
        return this.kept.filter((place) => place !== this.stay?.place).reverse();
    }

    /** Follows them for a frame: `staying` while they stand still or sit. */
    update(deltaSeconds: number, staying: Staying | undefined): void {
        const { still, least, kept, sameWay } = statueConfig.stood;
        if (!staying) {
            this.stay = undefined;
            return;
        }
        if (!this.stay || distanceBetween(floorOf(this.stay.place), floorOf(staying)) > still)
            this.stay = {
                place: { ...staying },
                seconds: 0,
                facing: { yaw: staying.yaw, seconds: 0 },
                longest: 0,
            };
        const { stay } = this;
        stay.seconds += deltaSeconds;
        if (turnBetween(stay.facing.yaw, staying.yaw) > sameWay) stay.facing = { yaw: staying.yaw, seconds: 0 };
        stay.facing.seconds += deltaSeconds;
        if (stay.facing.seconds > stay.longest) {
            stay.longest = stay.facing.seconds;
            stay.place.yaw = stay.facing.yaw;
        }
        if (stay.seconds < least || this.kept.includes(stay.place)) return;

        const same = this.kept.findIndex((place) => distanceBetween(floorOf(place), floorOf(staying)) <= still * 2);
        if (same !== -1) this.kept.splice(same, 1);
        this.kept.push(stay.place);
        if (this.kept.length > kept) this.kept.shift();
    }
}
