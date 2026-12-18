import type { Object3D } from 'three';
import { worldConfig } from '../design/worldConfig';
import { easeSwing, leafSegment, leafYaw } from '../shared/doorMath';
import type { Door, DoorStyle } from '../types/doors';
import type { Vec2, Vec3 } from '../types/geometry';
import type { Collider } from '../types/world';
import { closestOnSegment } from './WorldPhysics';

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
    } satisfies Record<DoorStyle, number>,
    /** How far from the eyes a door can be reached, in metres. */
    reach: 2.4,
} as const;

/** A door in a loaded chunk, with the parts of it that turn: one per leaf, pivoting on its hinge. */
export type HungDoor = { door: Door; leaves: readonly Object3D[] };

/**
 * Something a door did that can be heard: it began to open (the latch, then the hinges), began to close,
 * or came to rest shut (the thud and the latch catching).
 */
export type DoorEvent = { door: Door; kind: 'open' | 'close' | 'shut' };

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
    if (body.feet > door.bottom + door.height || body.feet + worldConfig.bodyHeight < door.bottom) return false;

    const angle = easeSwing(openness);
    return door.leaves.some((leaf) => {
        const [from, to] = leafSegment(leaf, door.thickness, leaf.maxAngle * angle);
        const [x, z] = closestOnSegment(body.position, from, to);
        return Math.hypot(body.position[0] - x, body.position[1] - z) < body.radius + door.thickness / 2;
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

    /** @param saved The save's record of doors moved by hand, by key: how open each was left. */
    constructor(private readonly saved: Record<string, number>) {}

    /** How open a door stands, from 0 (shut) to 1 (fully open). */
    openness(door: Door): number {
        return this.stateOf(door).openness;
    }

    /** Whether a door is opening or open, rather than closing or shut. */
    isOpening(door: Door): boolean {
        return this.stateOf(door).target > 0.5;
    }

    /** Opens a door that is shut or closing, closes one that is open or opening. */
    toggle(door: Door): void {
        const state = this.stateOf(door);
        state.target = state.target > 0.5 ? 0 : 1;
        this.saved[door.key] = state.target;
        this.onEvent?.({ door, kind: state.target > 0 ? 'open' : 'close' });
    }

    /**
     * The door the eyes are aimed at within reach: one of its leaves, or the doorway it closes, so an open
     * door can be shut by looking through it. The nearest wins.
     */
    aimed(eye: Vec3, direction: Vec3, doors: Iterable<Door>): Door | undefined {
        let nearest: Door | undefined;
        let nearestDistance: number = doorMotion.reach;
        for (const door of doors) {
            const [cx, cz] = door.center;
            if (Math.hypot(cx - eye[0], cz - eye[2]) > doorMotion.reach + door.halfWidth + 0.5) continue;

            const top = door.bottom + door.height;
            const angle = easeSwing(this.openness(door));
            const along: Vec2 = [-door.normal[1], door.normal[0]];
            const doorway: [Vec2, Vec2] = [
                [cx - along[0] * door.halfWidth, cz - along[1] * door.halfWidth],
                [cx + along[0] * door.halfWidth, cz + along[1] * door.halfWidth],
            ];
            const targets = [
                doorway,
                ...door.leaves.map((leaf) => leafSegment(leaf, door.thickness, leaf.maxAngle * angle)),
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

    /** Swings every moving door on by `deltaSeconds` and turns the leaves to match. */
    update(deltaSeconds: number, doors: Iterable<HungDoor>, body?: DoorBody): void {
        for (const { door, leaves } of doors) {
            const state = this.stateOf(door);
            if (state.openness !== state.target) this.swing(door, state, deltaSeconds, body);
            const angle = easeSwing(state.openness);
            door.leaves.forEach((leaf, index) => {
                const pivot = leaves[index];
                if (pivot) pivot.rotation.y = leafYaw(leaf, leaf.maxAngle * angle);
            });
        }
    }

    /** What stops a body at each leaf of these doors, as they stand now. */
    colliders(doors: Iterable<Door>): Collider[] {
        const colliders: Collider[] = [];
        for (const door of doors) {
            const angle = easeSwing(this.openness(door));
            for (const leaf of door.leaves) {
                const [from, to] = leafSegment(leaf, door.thickness, leaf.maxAngle * angle);
                colliders.push({
                    shape: 'segment',
                    from,
                    to,
                    radius: door.thickness / 2 + 0.005,
                    bottom: door.bottom,
                    top: door.bottom + door.height,
                });
            }
        }
        return colliders;
    }

    private swing(door: Door, state: DoorState, deltaSeconds: number, body?: DoorBody): void {
        const step = deltaSeconds / doorMotion.swingSeconds[door.style];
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
