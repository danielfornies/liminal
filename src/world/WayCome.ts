import type { Vec3 } from '../types/geometry';
import type { ZoneId } from '../types/world';

/** A room the player came through, and a place in it where someone could lie with floor all round them. */
type RoomPassed = { room: string; zone: ZoneId; feet: Vec3 };

/** How many rooms are remembered, and the seconds between looks for a place to lie in the one they are in. */
const most = 24;
const lookSeconds = 0.4;

/** The rooms the player has come through lately, for when something drags them back the way they came. */
export class WayCome {
    /** The room come through last is the last. */
    private readonly passed: RoomPassed[] = [];
    private untilLook = 0;

    /** @param isOpen Whether there is open floor all round `feet`. */
    constructor(private readonly isOpen: (feet: Vec3) => boolean) {}

    /** Remembers the `room` the player stands in, out in the dream, once they have come by a place to lie in it. */
    update(deltaSeconds: number, room: string, zone: ZoneId, feet: Vec3): void {
        const { passed } = this;
        if (passed.at(-1)?.room === room) return;

        this.untilLook -= deltaSeconds;
        const known = passed.findIndex((each) => each.room === room);
        if (known >= 0) {
            passed.push(...passed.splice(known, 1));
            return;
        }
        if (this.untilLook > 0) return;

        this.untilLook = lookSeconds;
        if (!this.isOpen(feet)) return;

        passed.push({ room, zone, feet: [...feet] });
        if (passed.length > most) passed.shift();
    }

    /**
     * Where to lie `rooms` rooms back from `room`, or as many as there are, in a place of one of `zones`; in `room`
     * itself where they came through no other.
     */
    back(rooms: number, room: string, zones: readonly ZoneId[]): Vec3 | undefined {
        const known = this.passed.filter(({ zone }) => zones.includes(zone));
        const before = known.filter((each) => each.room !== room);
        return (before.length ? before.at(-Math.min(rooms, before.length)) : known.at(0))?.feet;
    }
}
