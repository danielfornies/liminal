import type { Object3D } from 'three';
import { type Bounce, type Moving, movingOf } from '../design/doorManners';
import { worldConfig } from '../design/worldConfig';
import { easeSwing, leafPose, leafYaw, mannerOf } from '../shared/doorMath';
import { closestOnSegment } from '../shared/geometry';
import { clamp, inverseSmoothFraction, smoothFraction } from '../shared/math';
import type { Door, DoorDeed, DoorHandle, DoorLeaf } from '../types/doors';
import type { Vec2, Vec3 } from '../types/geometry';
import type { Collider } from '../types/world';

/** How every door is worked, whatever it is made of; how each kind moves is in `design/doorManners.ts`. */
export const doorMotion = {
    handle: {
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
    /** One knuckle, once. */
    knuckle: { at: [0.03], jolt: 0.024 },
    /** The side of a fist, as many times, harder. */
    fist: { at: [0.08, 0.3, 0.54], jolt: 0.05 },
    /** Seconds someone must stand in a leaf's way before it is said to wait for them: less is only a brush past it. */
    patience: 0.12,
    /** How far from the eyes a door can be reached, in metres. */
    reach: 2.4,
} as const;

const { handle: grasp, patience, rattle } = doorMotion;

/** How someone on the far side of a door knocks. */
export type KnockManner = 'knuckles' | 'knuckle' | 'fist';

const movingBy = (door: Door): Moving => movingOf(mannerOf(door), door.motion);

/** Seconds a door takes to shut from wide open. */
export const shuttingSeconds = (door: Door): number => movingBy(door).closing.seconds;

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

/** Something a door did. */
export type DoorEvent = { door: Door } & DoorDeed;

/** How far a leaf stands off its place, in metres at its free edge: out into its room, aside along the wall, and up. */
export type Offset = { out: number; aside: number; up: number };

const inPlace: Offset = { out: 0, aside: 0, up: 0 };

/** `metres` further along the way a door opens. */
const onward = ({ motion }: Door, metres: number): Offset => {
    if (metres === 0) return inPlace;
    if (motion === 'swing') return { ...inPlace, out: metres };
    return motion === 'slide' ? { ...inPlace, aside: metres } : { ...inPlace, up: -metres };
};

/** Turns and slides a leaf's parts to stand `openness` of the way open, `offset` from there. Returns whether they moved. */
export const poseLeaf = (parts: LeafParts, door: Door, leaf: DoorLeaf, openness: number, offset = inPlace): boolean => {
    const { angle, shift } = leafPose(door, leaf, openness);
    const yaw = leafYaw(leaf, angle + offset.out / leaf.width);
    const x = shift[0] - offset.aside;
    const y = shift[1] + offset.up;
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

/**
 * Who might stand in a door's way: where on the floor, how wide, and the height of their feet. One who can be moved
 * `yields` to a leaf that opens on them, by a step in metres: false where there is no room for it.
 */
export type DoorBody = { position: Vec2; radius: number; feet: number; yields?: (step: Vec2) => boolean };

/**
 * How a door stands and what a hand is doing to it. `grip` is how far its handle is worked, from 0 to 1. `knocked`
 * is how long ago, in seconds, its leaf was last jolted: by someone who `tried` it locked, by a knock on its far
 * side, or by coming to rest, `shut` or `opened` wide. `moving` is the way its leaf is going, and `waited` how long
 * it has waited for someone in its way.
 */
type DoorState = {
    openness: number;
    target: number;
    grip: number;
    knocked?: { by: 'tried' | KnockManner | 'shut' | 'opened'; seconds: number };
    moving?: 'opening' | 'closing';
    waited?: number;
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

/** How far something that springs back off what it met stands from it `seconds` later, stilling. */
const bounced = ({ reach, rate, stilling }: Bounce, seconds: number): number =>
    (reach * (1 - Math.cos(2 * Math.PI * rate * seconds)) * Math.exp(-stilling * seconds)) / 2;

/** How many times over a bounce has died away before the leaf is left at rest. */
const stilled = 7;

/** How long after it was knocked a leaf is still. */
const stillAfter = (by: NonNullable<DoorState['knocked']>['by'], { shut, rest }: Moving): number => {
    if (by === 'shut') return stilled / shut.stilling;
    return by === 'opened' ? stilled / rest.stilling : rattle.seconds;
};

/** How far a leaf at rest has sprung back, in metres along the way it opens. */
const recoilOf = ({ knocked }: DoorState, { shut, rest }: Moving): number => {
    if (knocked?.by === 'shut') return bounced(shut, knocked.seconds);
    return knocked?.by === 'opened' ? -bounced(rest, knocked.seconds) : 0;
};

/** How far a leaf jumps in its frame, `seconds` after someone tried it locked or knocked on its far side. */
const joltOf = (by: 'tried' | KnockManner, seconds: number): number => {
    const [blows, reach] =
        by === 'tried'
            ? [rattle.tugs.map(([from]) => from + rattle.after), rattle.jolt]
            : [doorMotion[by].at, doorMotion[by].jolt];
    // Each blow takes over from the one before, where it stilled.
    const since = blows.map((at) => seconds - at).filter((each) => each > 0);
    return since.length ? bounced({ reach, rate: rattle.rate, stilling: rattle.stilling }, Math.min(...since)) : 0;
};

/** How far the leaves of a door stand off where it is said to stand: knocked, springing back, or shaking as they go. */
const offsetOf = (door: Door, state: DoorState, moving: Moving): Offset => {
    const { knocked } = state;
    if (knocked && knocked.by !== 'shut' && knocked.by !== 'opened') {
        const jolt = joltOf(knocked.by, knocked.seconds);
        if (door.motion === 'sink') return { ...inPlace, up: jolt };

        const share = door.motion === 'slide' ? rattle.sliding : door.painted ? rattle.painted : rattle.hung;
        return { ...inPlace, out: jolt * share.out, aside: jolt * share.aside };
    }
    if (state.moving && moving.shudder) {
        const { reach, shakes } = moving.shudder;
        const gone = easeSwing(state.openness);
        return onward(door, reach * Math.sin(2 * Math.PI * shakes * gone) * Math.sin(Math.PI * gone));
    }
    return onward(door, recoilOf(state, moving));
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
const blocks = (door: Door, openness: number, body: DoorBody): boolean => stepClear(door, openness, body) !== undefined;

/** Metres a second someone with a wall behind them slips out along a leaf opening on them. */
const slipSpeed = 1.2;

/** `metres` along a door's leaves at `openness`, out from their hinges into the room. */
const alongLeaves = (door: Door, openness: number, metres: number): Vec2 => {
    const [nx, nz] = door.normal;
    const [out] = door.leaves
        .map((leaf) => leafPose(door, leaf, openness).segment)
        .map(([from, to]) => (to[0] - from[0]) * nx + (to[1] - from[1]) * nz);
    return [nx * Math.sign(out) * metres, nz * Math.sign(out) * metres];
};

/** The step that takes a body clear of a door's leaves at `openness`, straight away from them, if one would touch it. */
const stepClear = (door: Door, openness: number, body: DoorBody): Vec2 | undefined => {
    let step: Vec2 | undefined;
    for (const leaf of door.leaves) {
        const { segment, bottom } = leafPose(door, leaf, openness);
        if (body.feet + worldConfig.maximumStep > bottom + door.height || body.feet + worldConfig.bodyHeight < bottom)
            continue;

        const [x, z] = closestOnSegment(body.position, ...segment);
        const [awayX, awayZ] = [body.position[0] - x, body.position[1] - z];
        const distance = Math.hypot(awayX, awayZ);
        const overlap = body.radius + door.thickness / 2 - distance;
        if (overlap <= 0) continue;

        const share = distance > 1e-6 ? (overlap + 1e-3) / distance : 0;
        step = [(step?.[0] ?? 0) + awayX * share, (step?.[1] ?? 0) + awayZ * share];
    }
    return step;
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
    /** The doors that something else is working, which answer no hand. */
    private readonly held = new Set<string>();
    /**
     * The leaves last posed at rest, and the state they stand in: nothing to do for them until it moves. Held weakly, since
     * a door's state outlasts its chunk, and through its leaves it would keep the whole of it.
     */
    private readonly settled = new WeakMap<readonly LeafParts[], DoorState>();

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

    /** Keeps a door from answering any hand, or lets it again: one of a lock's (`SeaLock.ts`) as it goes about its work. */
    hold(key: string, isHeld: boolean): void {
        if (isHeld) this.held.add(key);
        else this.held.delete(key);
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
        const moving = movingBy(door);
        this.takeUp(door, state, moving);
        state.target = state.target > 0.5 ? 0 : 1;
        this.saved[door.key] = state.target;
        this.onEvent?.({ door, kind: state.target > 0 ? 'open' : 'close' });
        if (state.target > 0 && state.openness === 0 && moving.isHeld) this.onEvent?.({ door, kind: 'unlatch' });
    }

    /** Something breaks a shut door open, locked or not. One with nothing behind it holds. */
    breakOpen(door: Door): void {
        if (door.sealed || this.isOpening(door)) return;

        const index = this.locked.indexOf(door.key);
        if (index >= 0) this.locked.splice(index, 1);
        this.toggle(door);
    }

    /** Has someone knock on the far side of a shut door: its leaf jumps in its frame at each blow. */
    knockOn(door: Door, by: KnockManner = 'knuckles'): void {
        const state = this.stateOf(door);
        if (state.openness === 0 && state.target === 0) state.knocked = { by, seconds: 0 };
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
            if (this.held.has(door.key)) continue;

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
            if (still && this.settled.get(leaves) === state) continue;

            if (still) this.settled.set(leaves, state);
            else this.settled.delete(leaves);
            const moving = movingBy(door);
            this.handle(state, moving, deltaSeconds);
            if (state.openness !== state.target) this.move(door, state, moving, deltaSeconds, body);
            const offset = offsetOf(door, state, moving);
            door.leaves.forEach((leaf, index) => {
                const parts = leaves[index];
                if (!parts) return;

                poseHandles(parts, state.grip);
                if (poseLeaf(parts, door, leaf, state.openness, offset)) moved = true;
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
    private handle(state: DoorState, moving: Moving, deltaSeconds: number): void {
        if (state.knocked) {
            state.knocked.seconds += deltaSeconds;
            if (state.knocked.seconds > stillAfter(state.knocked.by, moving)) delete state.knocked;
        }
        const wanted = gripWanted(state);
        const step = deltaSeconds / moving.work;
        state.grip = wanted > state.grip ? Math.min(wanted, state.grip + step) : Math.max(wanted, state.grip - step);
    }

    /** Has a hand take hold of a leaf still springing back where it has got to, not where it is settling. */
    private takeUp(door: Door, state: DoorState, moving: Moving): void {
        const [leaf] = door.leaves;
        const recoil = recoilOf(state, moving);
        delete state.knocked;
        if (recoil === 0 || door.motion !== 'swing' || !leaf.maxAngle) return;

        const share = easeSwing(state.openness) + recoil / leaf.width / leaf.maxAngle;
        state.openness = inverseSmoothFraction(clamp(share, 0, 1));
    }

    /** Moves a leaf along its way, as its weight and its hinges let it, and tells what became of it. */
    private move(door: Door, state: DoorState, moving: Moving, deltaSeconds: number, body?: DoorBody): void {
        // A latch or a bolt holds a shut leaf until it has been worked.
        if (state.openness === 0 && moving.isHeld && state.grip < grasp.latchAt) return;

        const kind = state.target > state.openness ? 'opening' : 'closing';
        const way = moving[kind];
        const shareGone = (openness: number) => (kind === 'opening' ? easeSwing(openness) : 1 - easeSwing(openness));
        const [gone, end] = [shareGone(state.openness), shareGone(state.target)];
        const reached = gone + (deltaSeconds * way.speedAt(gone)) / way.seconds;
        const isHome = reached >= end;
        const next = isHome ? state.target : inverseSmoothFraction(kind === 'opening' ? reached : 1 - reached);
        if (body && blocks(door, next, body) && !blocks(door, state.openness, body)) {
            const step = kind === 'opening' && stepClear(door, next, body);
            if (!step || !body.yields?.(step)) {
                // With a wall behind them they slip out along the leaf instead, and it goes on once they are past its edge.
                const slips = step && body.yields?.(alongLeaves(door, next, slipSpeed * deltaSeconds));
                if (!slips) this.wait(door, state, deltaSeconds);
                return;
            }
        }
        if (state.moving !== kind) this.onEvent?.({ door, kind, seconds: way.seconds * way.leftAt(gone) });
        state.moving = kind;
        state.waited = 0;
        state.openness = next;
        if (!isHome) return;

        delete state.moving;
        const by = kind === 'opening' ? 'opened' : 'shut';
        state.knocked = { by, seconds: 0 };
        this.onEvent?.({ door, kind: by });
    }

    /** Keeps a leaf where it is for someone in its way. */
    private wait(door: Door, state: DoorState, deltaSeconds: number): void {
        state.waited = (state.waited ?? 0) + deltaSeconds;
        if (!state.moving || state.waited < patience) return;

        delete state.moving;
        this.onEvent?.({ door, kind: 'held' });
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
