import type { Vec2, Vec3 } from '../types/geometry';
import type { Obstacles } from './Obstacles';
import type { WorldPhysics } from './WorldPhysics';

/** What finding a way asks of the world. */
export type WayWorld = {
    floorAt: WorldPhysics['floorAt'];
    /** What stands in the way and never gives: walls and furniture, and not the doors that open. */
    obstacles: Pick<Obstacles, 'isBlocked'>;
    /** Whether whoever goes there may be there at all. */
    mayGo: (at: Vec3) => boolean;
};

/** Who goes: how wide from the middle, how tall, and how far the floor may rise or fall from one place to the next. */
export type WayBody = { radius: number; height: number; climbs: number };

/** From where, and roughly to where: anywhere that is `isThere` will do. */
export type WayWish = { from: Vec3; aim: Vec3; isThere: (at: Vec3) => boolean };

/** How far from a drop someone careful keeps, and how deep one is that they keep from, in metres. */
const careful = { keepsOff: 0.3, drop: 1 } as const;

/** Whether nobody careful minds standing at a place: the floor falls away nowhere within a step of it. */
export const isWellClear = (floorAt: WayWorld['floorAt'], [x, y, z]: Vec3): boolean =>
    [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
    ].every(([dx, dz]) => floorAt([x + dx * careful.keepsOff, z + dz * careful.keepsOff], y).height > y - careful.drop);

/** A way over the floor, place by place. Where it does not `arrive`, it leads as near as one can come. */
export type Way = { places: Vec3[]; arrives: boolean };

/** A place reached, `length` metres from the start, the least the whole way by it can come to, and the place before it. */
type Step = { at: Vec3; length: number; least: number; before?: Step };

/**
 * Metres between the places tried: `usual` passes nearly everywhere the player does, `close` through a gap hardly wider than
 * they are and up the steepest bank too, at four times the places.
 */
export const wayPitch = { usual: 0.3, close: 0.15 } as const;
/** Two floors at least this far apart are different places, one over the other. */
const storey = 1.2;
/** How many places are tried before it settles for the nearest, unless told otherwise. */
const mostTried = 24_000;

const neighbours = [-1, 0, 1].flatMap((i) => [-1, 0, 1].filter((j) => i || j).map((j): Vec2 => [i, j]));

/** The steps still to go on from, the one that promises the shortest way first. */
class Frontier {
    private readonly heap: Step[] = [];

    push(step: Step): void {
        const { heap } = this;
        let index = heap.push(step) - 1;
        while (index > 0) {
            const parent = (index - 1) >> 1;
            if (heap[parent].least <= step.least) break;

            heap[index] = heap[parent];
            index = parent;
        }
        heap[index] = step;
    }

    pop(): Step | undefined {
        const { heap } = this;
        const [first] = heap;
        const last = heap.pop();
        if (!last || !heap.length) return first;

        let index = 0;
        for (let child = 1; child < heap.length; child = 2 * index + 1) {
            if (child + 1 < heap.length && heap[child + 1].least < heap[child].least) child++;
            if (heap[child].least >= last.least) break;

            heap[index] = heap[child];
            index = child;
        }
        heap[index] = last;
        return first;
    }
}

/**
 * Finds the shortest way on foot over the floors of the built chunks, round what stands on them, up and down their
 * stairs and through their doors. The work is long, so it is done a little each frame.
 */
export class WayFinder {
    private readonly frontier = new Frontier();
    /** The shortest way found so far to each place reached. */
    private readonly reached = new Map<string, number>();
    private nearest: Step;
    private tried = 0;

    constructor(
        private readonly world: WayWorld,
        private readonly body: WayBody,
        private readonly wish: WayWish,
        private readonly most = mostTried,
        private readonly pitch: number = wayPitch.usual,
    ) {
        this.nearest = { at: wish.from, length: 0, least: this.leastFrom(wish.from) };
        this.frontier.push(this.nearest);
        this.reached.set(this.keyOf(wish.from), 0);
    }

    /** Looks on for about `milliseconds`: the way once it has one. */
    advance(milliseconds: number): Way | 'looking' {
        const until = performance.now() + milliseconds;
        do {
            const step = this.tried++ < this.most ? this.frontier.pop() : undefined;
            if (!step) return { places: placesTo(this.nearest), arrives: false };
            if (this.wish.isThere(step.at)) return { places: placesTo(step), arrives: true };
            if (step.length > (this.reached.get(this.keyOf(step.at)) ?? 0) + 1e-6) continue;

            if (step.least - step.length < this.nearest.least - this.nearest.length) this.nearest = step;
            this.goOnFrom(step);
        } while (performance.now() < until);
        return 'looking';
    }

    private goOnFrom(step: Step): void {
        const { world, body, pitch } = this;
        const [x, y, z] = step.at;
        for (const [i, j] of neighbours) {
            const point: Vec2 = [x + i * pitch, z + j * pitch];
            const length = step.length + pitch * Math.hypot(i, j);
            const floor = world.floorAt(point, y);
            if (floor.water || Math.abs(floor.height - y) > body.climbs) continue;
            // Nobody walks up a slide.
            if (floor.downhill && floor.height > y) continue;

            const at: Vec3 = [point[0], floor.height, point[1]];
            const key = this.keyOf(at);
            if (length >= (this.reached.get(key) ?? Number.POSITIVE_INFINITY) - 1e-6) continue;
            if (!world.mayGo(at) || world.obstacles.isBlocked(point, floor.height, body.height, body.radius)) {
                this.reached.set(key, 0);
                continue;
            }
            this.reached.set(key, length);
            this.frontier.push({ at, length, least: length + this.leastFrom(at), before: step });
        }
    }

    /** The least it can be on from there. */
    private leastFrom([x, y, z]: Vec3): number {
        const { aim } = this.wish;
        return Math.hypot(aim[0] - x, aim[1] - y, aim[2] - z);
    }

    private keyOf([x, y, z]: Vec3): string {
        const { pitch, wish } = this;
        const { from } = wish;
        return `${Math.round((x - from[0]) / pitch)},${Math.round((z - from[2]) / pitch)},${Math.round(y / storey)}`;
    }
}

const placesTo = (step: Step): Vec3[] => {
    const places: Vec3[] = [];
    for (let each: Step | undefined = step; each; each = each.before) places.push(each.at);
    return places.reverse();
};
