import type { DreamerPose } from '../construction/props/dreamer/poses';
import type { DreamerState } from '../construction/props/dreamer/statue';
import { inGlassConfig, wearOf } from '../design/dreamerStatue';
import { distanceBetween } from '../shared/geometry';
import type { Vec2, Vec3 } from '../types/geometry';
import type { GlassPlace, Standing, StatueMemory } from '../types/statue';

/** What the one in the glass acts through and asks of the world. */
export type InGlassHooks = {
    prepare: (poses: readonly DreamerPose[], stateOf: (pose: DreamerPose) => DreamerState) => void;
    isReady: (pose: DreamerPose, state: DreamerState) => boolean;
    /** Whether any of the glass might be seen now, or by turning a little. */
    couldBeSeen: (place: GlassPlace) => boolean;
    arrive: (pose: DreamerPose, standing: Standing, state: DreamerState) => void;
    leave: () => void;
};

/** What the one in the glass needs to know each frame. */
export type InGlassState = {
    deltaSeconds: number;
    /** Whether the player is out in the dream and free to move: nothing changes otherwise. */
    active: boolean;
    /** The glass someone may stand in, if any is near: the one in the room the player is in, before any other. */
    place?: GlassPlace;
    /** Whether the statue stands somewhere in the room or near it: there is only ever one of it. */
    elsewhere: boolean;
    eye: Vec3;
    /** Which way they look over the floor: 0 looks down -z. */
    yaw: number;
};

/** Where a looking-glass shows someone, from an eye at `eye`: how far across it from its middle, in metres; none from behind it. */
export const acrossGlass = ({ middle, facing, stands }: GlassPlace, eye: Vec3): number | undefined => {
    const outFrom = ([x, z]: Vec2) => (x - middle[0]) * facing[0] + (z - middle[2]) * facing[1];
    const alongFrom = ([x, z]: Vec2) => (x - middle[0]) * facing[1] - (z - middle[2]) * facing[0];
    const [here, there]: [Vec2, Vec2] = [
        [eye[0], eye[2]],
        [stands.feet[0], stands.feet[2]],
    ];
    const [eyeOut, theirOut] = [outFrom(here), outFrom(there)];
    if (eyeOut <= 0 || theirOut <= 0) return undefined;

    return alongFrom(here) + ((alongFrom(there) - alongFrom(here)) * eyeOut) / (eyeOut + theirOut);
};

/** Whether someone at `eye`, looking the way of `yaw`, sees whoever stands in the glass at `place`. */
export const isSeenInGlass = (place: GlassPlace, eye: Vec3, yaw: number): boolean => {
    const across = acrossGlass(place, eye);
    const { middle, facing, halfWidth } = place;
    if (across === undefined || Math.abs(across) > halfWidth - inGlassConfig.margin) return false;

    const at: Vec2 = [middle[0] + facing[1] * across, middle[2] - facing[0] * across];
    const distance = distanceBetween([eye[0], eye[2]], at);
    if (distance > inGlassConfig.sight) return false;

    const ahead = (-Math.sin(yaw) * (at[0] - eye[0]) - Math.cos(yaw) * (at[1] - eye[2])) / distance;
    return ahead > Math.cos(inGlassConfig.middle);
};

/**
 * Someone cut from slate who stands behind the dreamer in a looking-glass and nowhere else: turn round and the room
 * is empty, turn back and so is the glass. They are there before it comes into view, and go once they have been seen
 * and nobody looks. Once in a world.
 */
export class InTheGlass {
    private place?: GlassPlace;
    private seenFor = 0;
    private hiddenFor = 0;

    /** @param again For trying it out: they come back each time they are left, and the memory is left alone. */
    constructor(
        private readonly memory: StatueMemory,
        private readonly hooks: InGlassHooks,
        private readonly again = false,
    ) {}

    /** The glass they stand in, while they do. */
    get standsIn(): GlassPlace | undefined {
        return this.place;
    }

    private readonly stateOf = (): DreamerState => ({ wear: wearOf(this.memory) });

    update({ deltaSeconds, active, place, elsewhere, eye, yaw }: InGlassState): void {
        if (!active) return;

        if (this.place) this.watch(this.place, { deltaSeconds, place, elsewhere, eye, yaw });
        else this.wait(place, elsewhere);
    }

    private wait(place: GlassPlace | undefined, elsewhere: boolean): void {
        const may = place && (this.again || (!this.memory.mirrored && !this.memory.unburdened));
        this.hooks.prepare(may ? [inGlassConfig.pose] : [], this.stateOf);
        if (!may || elsewhere || !this.hooks.isReady(inGlassConfig.pose, this.stateOf())) return;
        if (this.hooks.couldBeSeen(place)) return;

        this.hooks.arrive(inGlassConfig.pose, place.stands, this.stateOf());
        this.place = place;
        this.seenFor = 0;
        this.hiddenFor = 0;
    }

    private watch(standing: GlassPlace, state: Omit<InGlassState, 'active'>): void {
        const { deltaSeconds, place, elsewhere, eye, yaw } = state;
        if (isSeenInGlass(standing, eye, yaw)) this.seenFor += deltaSeconds;
        const found = this.seenFor >= inGlassConfig.seen;
        if (found && !this.again) this.memory.mirrored = true;
        this.hiddenFor = this.hooks.couldBeSeen(standing) ? 0 : this.hiddenFor + deltaSeconds;
        if (this.hiddenFor < inGlassConfig.leaves || !(found || elsewhere || place !== standing)) return;

        this.hooks.leave();
        this.place = undefined;
    }
}
