import type { Object3D } from 'three';
import { worldConfig } from '../design/worldConfig';
import { leafPose, leafYaw } from '../shared/doorMath';
import { distanceToSegment } from '../shared/geometry';
import { clamp, lerp, smoothFraction } from '../shared/math';
import type { Door, DoorDeed, DoorHandle, DoorLeaf, DoorMotion, DoorStyle } from '../types/doors';
import type { Vec2, Vec3 } from '../types/geometry';
import type { Collider } from '../types/world';

export const doorMotion = {
    /** Seconds a leaf takes to swing from shut to fully open: a heavy fire door slower than a glass one. */
    swingSeconds: {
        panel: 1.1,
        grand: 1.4,
        flush: 0.95,
        glass: 0.9,
        metal: 1.25,
        sauna: 1,
        gate: 1.35,
        dream: 1.6,
        blast: 2.2,
        boarded: 1.4,
        bronze: 1.6,
        plank: 1.3,
        paling: 1.2,
        security: 1.2,
        porthole: 1,
        padded: 1.3,
        oak: 1.8,
    } satisfies Record<DoorStyle, number>,
    /**
     * How a door's motion stretches that: a slide runs on rollers a little quicker than a swing, and a
     * leaf sinking into the floor takes its time.
     */
    pace: { swing: 1, slide: 0.85, sink: 1.8 } satisfies Record<DoorMotion, number>,
    /**
     * How the weight of a leaf shows, as its pace at the start of its way and at the end: pushed open it goes
     * quickly and then drifts to its stop, and drawn shut it gathers way and is slowed into its frame. Either
     * takes as long as an even pace would.
     */
    weight: { opening: [1.34, 0.72], closing: [1.26, 0.78] },
    handle: {
        /** Seconds a hand takes to work a handle all the way, and as long for it to spring back. */
        workSeconds: 0.24,
        /** How far it is worked when the latch lets go and the leaf begins to move. */
        latchAt: 0.85,
        /** The leaf is let go once this open; drawn shut, the handle is worked again from here until it is home. */
        releasedAt: 0.2,
    },
    /**
     * A locked door tried: when the hand works the handle and lets it back, in seconds, how far it gives, and how
     * far each tug jolts the free edge of the leaf against its latch, in metres, `after` it begins, how often a
     * second it knocks and how soon it stills. A jolt towards whoever tries a door hardly shows from the front, so a
     * leaf knocks aside as well, and the gap at its latch flashes open. A painted one stays behind the plinth and
     * mouldings round it. A shutter is heaved upwards instead.
     */
    rattle: {
        tugs: [
            [0, 0.24],
            [0.36, 0.58],
            [0.68, 0.86],
        ] as Vec2[],
        gives: 0.9,
        jolt: 0.055,
        /** The shares of a jolt a leaf goes out into the room and aside, by how it is hung. */
        hung: { out: 1, aside: 0.3 },
        painted: { out: 0.12, aside: 0.7 },
        sliding: { out: 0, aside: 0.6 },
        rate: 7,
        stilling: 7,
        after: 0.12,
        seconds: 1.6,
    },
    /** Someone knocking on the far side: when each knuckle falls in the recording, in seconds, and how far it jolts the leaf. */
    knuckles: { at: [0.08, 0.27, 0.47], jolt: 0.02 },
    /** How far the free edge springs back off the frame as a leaf falls shut, in metres. */
    rebound: 0.004,
    /** How far from the eyes a door can be reached, in metres. */
    reach: 2.4,
} as const;

const { handle: grasp, knuckles, rattle, rebound, weight } = doorMotion;

/** Seconds a door takes to open fully, or to shut, once its latch has let go. */
export const doorSeconds = (door: Door): number => doorMotion.swingSeconds[door.style] * doorMotion.pace[door.motion];

/**
 * The moving parts of one leaf: `turn` pivots on its hinge, and `slide`, inside it, carries the leaf along
 * its own frame as it slides or sinks. `handles` move on the leaf as a hand works them. `follow` brings along what
 * is drawn apart from them (`hungLeaves.ts` in `construction/`), each time they have moved.
 */
export type LeafParts = {
    turn: Object3D;
    slide: Object3D;
    handles: readonly { part: Object3D; handle: DoorHandle }[];
    follow?: () => void;
};

/** A door in a loaded chunk, with the parts of each leaf that move. */
export type HungDoor = { door: Door; leaves: readonly LeafParts[] };

/** Something a door did that can be heard. */
export type DoorEvent = { door: Door; kind: DoorDeed };

/**
 * Turns and slides a leaf's parts to stand `openness` of the way open, its free edge knocked `jolt` metres off
 * where it stands. Returns whether they moved.
 */
export const poseLeaf = (parts: LeafParts, door: Door, leaf: DoorLeaf, openness: number, jolt = 0): boolean => {
    const { angle, shift } = leafPose(door, leaf, openness);
    const heaved = door.motion === 'sink';
    const share = door.motion === 'slide' ? rattle.sliding : door.painted ? rattle.painted : rattle.hung;
    const yaw = leafYaw(leaf, angle + (heaved ? 0 : (jolt * share.out) / leaf.width));
    const x = shift[0] - (heaved ? 0 : jolt * share.aside);
    const y = shift[1] + (heaved ? jolt : 0);
    const { rotation } = parts.turn;
    const { position } = parts.slide;
    if (rotation.y === yaw && position.x === x && position.y === y && position.z === shift[2]) return false;

    rotation.y = yaw;
    position.set(x, y, shift[2]);
    parts.follow?.();
    return true;
};

/** Works a leaf's handles `grip` of the way, from 0 (at rest) to 1. */
const poseHandles = ({ handles, follow }: LeafParts, grip: number): void => {
    const eased = smoothFraction(grip);
    let moved = false;
    for (const { part, handle } of handles) {
        const [turned, pressed] = [handle.turn * eased, handle.press * eased];
        if (part.rotation.z === turned && part.position.z === pressed) continue;

        part.rotation.z = turned;
        part.position.z = pressed;
        moved = true;
    }
    if (moved) follow?.();
};

/** Who might stand in a door's way: where on the floor, how wide, and the height of their feet. */
export type DoorBody = { position: Vec2; radius: number; feet: number };

/**
 * How a door stands and what a hand is doing to it. `grip` is how far its handle is worked, from 0 to 1. `knocked`
 * is how long ago, in seconds, its leaf was last jolted: by someone who `tried` it locked, by `knuckles` on its far
 * side, or by falling shut.
 */
type DoorState = {
    openness: number;
    target: number;
    grip: number;
    knocked?: { by: 'tried' | 'knuckles' | 'shut'; seconds: number };
    /** The leaves last posed at rest as this door stands: nothing to do for them until it moves. */
    settled?: readonly LeafParts[];
};

/** How far a hand wants the handle worked now. */
const gripWanted = ({ openness, target, knocked }: DoorState): number => {
    if (knocked?.by === 'tried') {
        const tugged = rattle.tugs.some(([from, to]) => knocked.seconds >= from && knocked.seconds < to);
        return tugged ? rattle.gives : 0;
    }
    if (openness === target) return 0;

    return openness < grasp.releasedAt ? 1 : 0;
};

/** How far something knocked `reach` metres off its place stands from it `seconds` later, knocking back and stilling. */
const knock = (reach: number, seconds: number): number =>
    (reach * (1 - Math.cos(2 * Math.PI * rattle.rate * seconds)) * Math.exp(-rattle.stilling * seconds)) / 2;

/** How far the free edge of a leaf stands off its place, `seconds` after it was knocked: only ever into its room. */
const joltOf = ({ knocked }: DoorState): number => {
    if (!knocked) return 0;

    if (knocked.by === 'shut') return knock(rebound, knocked.seconds);

    const [blows, reach] =
        knocked.by === 'tried'
            ? [rattle.tugs.map(([from]) => from + rattle.after), rattle.jolt]
            : [knuckles.at, knuckles.jolt];
    // Each blow takes over from the one before, where it stilled.
    const since = blows.map((at) => knocked.seconds - at).filter((seconds) => seconds > 0);
    return since.length ? knock(reach, Math.min(...since)) : 0;
};

const cross = (a: Vec2, b: Vec2) => a[0] * b[1] - a[1] * b[0];

/**
 * How far along a ray from `eye` in the unit `direction` it meets the upright rectangle standing on the
 * floor-plane segment `from`–`to` between the heights `bottom` and `top`, or `undefined` if it misses.
 */
export const rayToUpright = (
    eye: Vec3,
    direction: Vec3,
    [from, to]: [Vec2, Vec2],
    bottom: number,
    top: number,
): number | undefined => {
    const ray: Vec2 = [direction[0], direction[2]];
    const edge: Vec2 = [to[0] - from[0], to[1] - from[1]];
    const denominator = cross(ray, edge);
    if (Math.abs(denominator) < 1e-9) return undefined;

    const offset: Vec2 = [from[0] - eye[0], from[1] - eye[2]];
    const distance = cross(offset, edge) / denominator;
    const along = cross(offset, ray) / denominator;
    if (distance <= 0 || along < 0 || along > 1) return undefined;

    const height = eye[1] + direction[1] * distance;
    return height >= bottom && height <= top ? distance : undefined;
};

/** Whether a body overlaps the leaves of a door at `openness`. */
const blocks = (door: Door, openness: number, body: DoorBody): boolean => {
    return door.leaves.some((leaf) => {
        const { segment, bottom } = leafPose(door, leaf, openness);
        if (body.feet + worldConfig.maximumStep > bottom + door.height || body.feet + worldConfig.bodyHeight < bottom)
            return false;

        const [from, to] = segment;
        return distanceToSegment(body.position, from, to) < body.radius + door.thickness / 2;
    });
};

/**
 * Every door's state, kept by its key while chunks come and go: how open it is and where it is heading.
 * Opening and closing turns the leaves smoothly; a leaf that would swing into someone waits for them to
 * move. Where a door was left is written to the save, so it stands that way next time.
 */
export class DoorSystem {
    onEvent?: (event: DoorEvent) => void;
    private readonly states = new Map<string, DoorState>();
    /** The doors someone has tried and found locked. */
    private readonly tried = new Set<string>();

    /**
     * @param saved The save's record of doors moved by hand, by key: how open each was left.
     * @param locked The save's record of doors that will not open, by key.
     */
    constructor(
        private readonly saved: Record<string, number>,
        private readonly locked: string[] = [],
    ) {}

    /** Whether a door will not open. */
    isLocked(door: Door): boolean {
        return door.sealed === true || this.locked.includes(door.key);
    }

    /** Whether someone has tried a door and found it locked, as it still is. */
    isKnownLocked(door: Door): boolean {
        return this.tried.has(door.key) && this.isLocked(door);
    }

    /** Keeps the door with this key from opening again, until {@link unlockAll}. */
    lock(key: string): void {
        if (!this.locked.includes(key)) this.locked.push(key);
    }

    /** Lets every locked door open again, but for those with nothing behind them. */
    unlockAll(): void {
        this.locked.length = 0;
    }

    /** How open a door stands, from 0 (shut) to 1 (fully open). */
    openness(door: Door): number {
        return this.stateOf(door).openness;
    }

    /** Whether a door was ever opened, or closed, by hand. */
    wasUsed(door: Door): boolean {
        return door.key in this.saved;
    }

    /** Whether a door is opening or open, rather than closing or shut. */
    isOpening(door: Door): boolean {
        return this.stateOf(door).target > 0.5;
    }

    /** Stands a door `openness` of the way open at once, 0 being shut, without a sound: as it was all along. */
    stand(key: string, openness: 0 | 1): void {
        this.saved[key] = openness;
        this.states.set(key, { openness, target: openness, grip: 0 });
    }

    /**
     * Opens a door that is shut or closing, closes one that is open or opening. A locked door only
     * rattles in its frame: its handle gives a little, twice, and its leaf jolts against the latch.
     */
    toggle(door: Door): void {
        const state = this.stateOf(door);
        if (state.target <= 0.5 && this.isLocked(door)) {
            this.tried.add(door.key);
            state.knocked = { by: 'tried', seconds: 0 };
            this.onEvent?.({ door, kind: 'rattle' });
            return;
        }
        delete state.knocked;
        state.target = state.target > 0.5 ? 0 : 1;
        this.saved[door.key] = state.target;
        this.onEvent?.({ door, kind: state.target > 0 ? 'open' : 'close' });
    }

    /** Something breaks a shut door open, locked or not. One with nothing behind it holds. */
    breakOpen(door: Door): void {
        if (door.sealed || this.isOpening(door)) return;

        const index = this.locked.indexOf(door.key);
        if (index >= 0) this.locked.splice(index, 1);
        this.toggle(door);
    }

    /** Has someone knock on the far side of a shut door: its leaf jumps in its frame at each knuckle. */
    knockOn(door: Door): void {
        const state = this.stateOf(door);
        if (state.openness === 0 && state.target === 0) state.knocked = { by: 'knuckles', seconds: 0 };
    }

    /**
     * The door the eyes are aimed at within reach: a swinging leaf, or the doorway it closes, so an open
     * door can be shut by looking through it. A leaf that slides or sinks stays in its doorway, or hidden
     * in the wall or the floor where nobody can point at it. The nearest wins.
     */
    aimed(eye: Vec3, direction: Vec3, doors: Iterable<Door>): Door | undefined {
        let nearest: Door | undefined;
        let nearestDistance: number = doorMotion.reach;
        for (const door of doors) {
            const [cx, cz] = door.center;
            if (Math.hypot(cx - eye[0], cz - eye[2]) > doorMotion.reach + door.halfWidth + 0.5) continue;
            // Nobody reaches a painted door through the wall it is painted on.
            if (door.painted && (eye[0] - cx) * door.normal[0] + (eye[2] - cz) * door.normal[1] <= 0) continue;

            const top = door.bottom + door.height;
            const openness = this.openness(door);
            const along: Vec2 = [-door.normal[1], door.normal[0]];
            const doorway: [Vec2, Vec2] = [
                [cx - along[0] * door.halfWidth, cz - along[1] * door.halfWidth],
                [cx + along[0] * door.halfWidth, cz + along[1] * door.halfWidth],
            ];
            const targets = [
                doorway,
                ...(door.motion === 'swing' ? door.leaves.map((leaf) => leafPose(door, leaf, openness).segment) : []),
            ];
            for (const target of targets) {
                const distance = rayToUpright(eye, direction, target, door.bottom, top);
                if (distance !== undefined && distance < nearestDistance) {
                    nearest = door;
                    nearestDistance = distance;
                }
            }
        }
        return nearest;
    }

    /**
     * Swings every moving door on by `deltaSeconds` and moves the leaves and their handles to match. Returns whether any leaf
     * moved, as the shadows it casts then need drawing again.
     */
    update(deltaSeconds: number, doors: Iterable<HungDoor>, body?: DoorBody): boolean {
        let moved = false;
        for (const { door, leaves } of doors) {
            const state = this.stateOf(door);
            const still = !state.knocked && state.grip === 0 && state.openness === state.target;
            if (still && state.settled === leaves) continue;

            state.settled = still ? leaves : undefined;
            this.handle(state, deltaSeconds);
            if (state.openness !== state.target) this.swing(door, state, deltaSeconds, body);
            const jolt = joltOf(state);
            door.leaves.forEach((leaf, index) => {
                const parts = leaves[index];
                if (!parts) return;

                poseHandles(parts, state.grip);
                if (poseLeaf(parts, door, leaf, state.openness, jolt)) moved = true;
            });
        }
        return moved;
    }

    /** What stops a body at each leaf of these doors, as they stand now. */
    colliders(doors: Iterable<Door>): Collider[] {
        const colliders: Collider[] = [];
        for (const door of doors) {
            if (door.painted) continue;

            const openness = this.openness(door);
            for (const leaf of door.leaves) {
                const { segment, bottom } = leafPose(door, leaf, openness);
                colliders.push({
                    shape: 'segment',
                    from: segment[0],
                    to: segment[1],
                    radius: door.thickness / 2 + 0.005,
                    bottom,
                    top: bottom + door.height,
                });
            }
        }
        return colliders;
    }

    /** Works a door's handle as the hand on it wants, and lets the leaf still where it was knocked. */
    private handle(state: DoorState, deltaSeconds: number): void {
        if (state.knocked) {
            state.knocked.seconds += deltaSeconds;
            if (state.knocked.seconds > rattle.seconds) delete state.knocked;
        }
        const wanted = gripWanted(state);
        const step = deltaSeconds / grasp.workSeconds;
        state.grip = wanted > state.grip ? Math.min(wanted, state.grip + step) : Math.max(wanted, state.grip - step);
    }

    private swing(door: Door, state: DoorState, deltaSeconds: number, body?: DoorBody): void {
        // The latch holds a shut leaf until the handle is worked. One that slides or sinks has none.
        if (state.openness === 0 && door.motion === 'swing' && state.grip < grasp.latchAt) return;

        const opening = state.target > state.openness;
        const [start, end] = opening ? weight.opening : weight.closing;
        const pace = lerp(start, end, clamp(opening ? state.openness : 1 - state.openness, 0, 1));
        const step = (deltaSeconds * pace) / doorSeconds(door);
        const next = opening
            ? Math.min(state.target, state.openness + step)
            : Math.max(state.target, state.openness - step);
        if (body && blocks(door, next, body) && !blocks(door, state.openness, body)) return;

        const wasOpen = state.openness > 0;
        state.openness = next;
        if (!wasOpen || next > 0) return;

        state.knocked = { by: 'shut', seconds: 0 };
        this.onEvent?.({ door, kind: 'shut' });
    }

    private stateOf(door: Door): DoorState {
        let state = this.states.get(door.key);
        if (!state) {
            const openness = this.saved[door.key] ?? door.initial;
            state = { openness: door.sealed ? 0 : openness, target: door.sealed ? 0 : openness, grip: 0 };
            this.states.set(door.key, state);
        }
        return state;
    }
}
