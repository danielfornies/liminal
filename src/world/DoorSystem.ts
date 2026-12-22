import type { Object3D } from 'three';
import { worldConfig } from '../design/worldConfig';
import { leafPose, leafYaw } from '../shared/doorMath';
import { distanceToSegment } from '../shared/geometry';
import type { Door, DoorLeaf, DoorMotion, DoorStyle } from '../types/doors';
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
    /** How far from the eyes a door can be reached, in metres. */
    reach: 2.4,
} as const;

/** Seconds a door takes to open fully, or to shut. */
export const doorSeconds = (door: Door): number => doorMotion.swingSeconds[door.style] * doorMotion.pace[door.motion];

/**
 * The moving parts of one leaf: `turn` pivots on its hinge, and `slide`, inside it, carries the leaf along
 * its own frame as it slides or sinks. `follow` brings along what is drawn apart from them (`leafGlass.ts` in
 * `construction/`), each time they have moved.
 */
export type LeafParts = { turn: Object3D; slide: Object3D; follow?: () => void };

/** A door in a loaded chunk, with the parts of each leaf that move. */
export type HungDoor = { door: Door; leaves: readonly LeafParts[] };

/**
 * Something a door did that can be heard: it began to open (the latch, then the hinges), began to close,
 * or came to rest shut (the thud and the latch catching).
 */
export type DoorEvent = { door: Door; kind: 'open' | 'close' | 'shut' };

/** Turns and slides a leaf's parts to stand `openness` of the way open. Returns whether they moved. */
export const poseLeaf = (parts: LeafParts, door: Door, leaf: DoorLeaf, openness: number): boolean => {
    const { angle, shift } = leafPose(door, leaf, openness);
    const yaw = leafYaw(leaf, angle);
    const { rotation } = parts.turn;
    const { position } = parts.slide;
    if (rotation.y === yaw && position.x === shift[0] && position.y === shift[1] && position.z === shift[2])
        return false;

    rotation.y = yaw;
    position.set(...shift);
    parts.follow?.();
    return true;
};

/** Who might stand in a door's way: where on the floor, how wide, and the height of their feet. */
export type DoorBody = { position: Vec2; radius: number; feet: number };

type DoorState = { openness: number; target: number };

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
        return this.locked.includes(door.key);
    }

    /** Keeps the door with this key from opening again, until {@link unlockAll}. */
    lock(key: string): void {
        if (!this.locked.includes(key)) this.locked.push(key);
    }

    /** Lets every locked door open again. */
    unlockAll(): void {
        this.locked.length = 0;
    }

    /** How open a door stands, from 0 (shut) to 1 (fully open). */
    openness(door: Door): number {
        return this.stateOf(door).openness;
    }

    /** Whether a door is opening or open, rather than closing or shut. */
    isOpening(door: Door): boolean {
        return this.stateOf(door).target > 0.5;
    }

    /** Shuts a door at once, wherever it stood, without a sound: as it was all along. */
    shut(key: string): void {
        this.saved[key] = 0;
        this.states.set(key, { openness: 0, target: 0 });
    }

    /**
     * Opens a door that is shut or closing, closes one that is open or opening. A locked door only
     * rattles in its frame: heard as the latch catching, and staying shut.
     */
    toggle(door: Door): void {
        const state = this.stateOf(door);
        if (state.target <= 0.5 && this.isLocked(door)) {
            this.onEvent?.({ door, kind: 'shut' });
            return;
        }
        state.target = state.target > 0.5 ? 0 : 1;
        this.saved[door.key] = state.target;
        this.onEvent?.({ door, kind: state.target > 0 ? 'open' : 'close' });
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
                const distance = rayToUpright(eye, direction, target, 0, top);
                if (distance !== undefined && distance < nearestDistance) {
                    nearest = door;
                    nearestDistance = distance;
                }
            }
        }
        return nearest;
    }

    /**
     * Swings every moving door on by `deltaSeconds` and moves the leaves to match. Returns whether any leaf
     * moved, as the shadows it casts then need drawing again.
     */
    update(deltaSeconds: number, doors: Iterable<HungDoor>, body?: DoorBody): boolean {
        let moved = false;
        for (const { door, leaves } of doors) {
            const state = this.stateOf(door);
            if (state.openness !== state.target) this.swing(door, state, deltaSeconds, body);
            door.leaves.forEach((leaf, index) => {
                const parts = leaves[index];
                if (parts && poseLeaf(parts, door, leaf, state.openness)) moved = true;
            });
        }
        return moved;
    }

    /** What stops a body at each leaf of these doors, as they stand now. */
    colliders(doors: Iterable<Door>): Collider[] {
        const colliders: Collider[] = [];
        for (const door of doors) {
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

    private swing(door: Door, state: DoorState, deltaSeconds: number, body?: DoorBody): void {
        const step = deltaSeconds / doorSeconds(door);
        const next =
            state.target > state.openness
                ? Math.min(state.target, state.openness + step)
                : Math.max(state.target, state.openness - step);
        if (body && blocks(door, next, body) && !blocks(door, state.openness, body)) return;

        const wasOpen = state.openness > 0;
        state.openness = next;
        if (wasOpen && next === 0) this.onEvent?.({ door, kind: 'shut' });
    }

    private stateOf(door: Door): DoorState {
        let state = this.states.get(door.key);
        if (!state) {
            const openness = this.saved[door.key] ?? door.initial;
            state = { openness, target: openness };
            this.states.set(door.key, state);
        }
        return state;
    }
}
