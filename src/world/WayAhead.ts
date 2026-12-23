import { statueConfig } from '../design/dreamerStatue';
import { worldConfig } from '../design/worldConfig';
import { distanceBetween } from '../shared/geometry';
import type { Vec2, Vec3 } from '../types/geometry';
import type { Standing } from '../types/statue';
import type { ChunkCoordinates, Collider, LightFixture } from '../types/world';
import { chunkAt, chunkKey } from './chunkKeys';
import { blocksBodyAt, pushOut, type WorldPhysics } from './WorldPhysics';

/** What looking for a place ahead asks of the world. */
export type AheadWorld = {
    floorAt: WorldPhysics['floorAt'];
    /** What stands in a built chunk and never gives way: its walls and furniture, and doors that will not open. */
    colliders: (coordinates: ChunkCoordinates) => readonly Collider[] | undefined;
    /** Whether the statue may stand there: on open floor, clear of doors, with room to pass it. */
    mayStand: (feet: Vec3) => boolean;
    /** Whether nothing of it, standing there, is seen by the player now. */
    hidden: (feet: Vec3) => boolean;
    /** Whether the day lights what stands there. */
    isInDaylight?: (at: Vec3) => boolean;
    /** The lamps round `at`, and the lights that stand for the day let in. */
    lamps: (at: Vec3) => readonly Pick<LightFixture, 'position' | 'candela'>[];
    /** Whether a chunk lies on the way the journey takes from here. */
    isOnTheWay: (coordinates: ChunkCoordinates) => boolean;
};

/**
 * Where the player sets out from, the way they are going, how many metres they walk before they should meet it, and
 * where it stands already, if it does. `openly`, it may be in plain view from where they are, as long as they look
 * elsewhere: in open country no wall ever hides it.
 */
export type SettingOut = { from: Vec3; heading: Vec2; soonest: number; standing?: Standing; openly?: boolean };

/** A place on the floor the player could walk to, `length` metres on, and the one they would come from. */
type Step = { at: Vec3; length: number; before?: Step };

const { chunkSize } = worldConfig;
const { warning } = statueConfig;

/** Metres between the places tried, and how wide a body must have room for there. */
const pitch = 0.4;
const bodyRadius = 0.22;
/** How far a lamp lights it, and how high the middle of what it lights is, in metres. */
const [lampReach, chest] = [10, 1.4];
/** Metres either way of a bucket of colliders. */
const bucketSize = 2;
/** How far behind them the player may step on the way, in metres. */
const backwards = 1.5;
/** How many steps on, the statue must still be in view: a glimpse past a doorpost warns nobody. */
const lasting = 4;
/** How much better another place must be than where it stands already, for it to move there. */
const staying = 0.4;
/** How far to one side of where it faces, in radians, they may come on it: from the side, its palm is for nobody. */
const withinFacing = 0.8;
/** How far off the way they walk, in radians, it may first come into view. */
const withinView = 0.75;
/**
 * How many places are tried, how many of those that would do are judged, and by how many of the ways on each. Along
 * a way, the player looks up every `lookingUp` steps.
 */
const [mostTried, mostMeetings, mostWays] = [800, 40, 24];
const lookingUp = 3;

const neighbours = [-1, 0, 1].flatMap((i) => [-1, 0, 1].filter((j) => i || j).map((j) => [i, j] as const));

/** The steps from the start to `step`. */
const pathTo = (step: Step): Step[] => {
    const path: Step[] = [];
    for (let each: Step | undefined = step; each; each = each.before) path.unshift(each);
    return path;
};

const flat = ([x, , z]: Vec3): Vec2 => [x, z];
const alongOf = ([x, z]: Vec2, [toX, toZ]: Vec2, [hx, hz]: Vec2) => (toX - x) * hx + (toZ - z) * hz;

/** Whether `at` is in view of someone walking from `from` towards `next`. */
const isAheadOf = (from: Vec2, next: Vec2, at: Vec2): boolean =>
    alongOf(from, at, [next[0] - from[0], next[1] - from[1]]) >=
    Math.cos(withinView) * distanceBetween(from, at) * distanceBetween(from, next);

const shuffled = <Item>(items: readonly Item[]): Item[] =>
    items
        .map((item) => ({ item, order: Math.random() }))
        .sort((a, b) => a.order - b.order)
        .map(({ item }) => item);

/** The box round a collider on the floor plane, as `[x0, z0, x1, z1]`. */
const boundsOf = (collider: Collider): [number, number, number, number] => {
    if (collider.shape === 'box') return [collider.x0, collider.z0, collider.x1, collider.z1];

    const points =
        collider.shape === 'circle'
            ? [collider.center]
            : collider.shape === 'segment'
              ? [collider.from, collider.to]
              : collider.points;
    const radius = collider.shape === 'polygon' ? 0 : collider.radius;
    const [xs, zs] = [points.map(([x]) => x), points.map(([, z]) => z)];
    return [Math.min(...xs) - radius, Math.min(...zs) - radius, Math.max(...xs) + radius, Math.max(...zs) + radius];
};

/**
 * Looks for somewhere the statue would be met by someone hurrying on: hidden from them now, and come upon round a
 * corner or through a door, facing them, in the light of a lamp. It spreads over the floor they could walk, a door
 * that opens no hindrance, and keeps the place most of the ways on would meet. The work is long, so it is done a
 * little each frame.
 */
export class WayAhead {
    private readonly buckets = new Map<string, Map<string, Collider[]>>();
    private readonly reached = new Set<string>();
    private readonly steps: Step[];
    private spread = 0;
    private candidates?: Step[];
    /** Where it would do for it to stand, to be judged. */
    private readonly meetings: Standing[] = [];
    /** Some of the ways the player may take, each to somewhere far on. */
    private ways: Step[][] = [];
    /** The places judged, the best of them last. */
    private readonly ranked: { standing: Standing; score: number }[] = [];
    private judged = 0;
    /** Of the place being judged: how many ways are weighed, and how many of those would meet it. */
    private weighed = { ways: 0, met: 0 };

    constructor(
        private readonly world: AheadWorld,
        private readonly settingOut: SettingOut,
    ) {
        this.steps = [{ at: settingOut.from, length: 0 }];
        if (settingOut.standing) this.meetings.push(settingOut.standing);
        this.reached.add('0,0');
    }

    /**
     * Looks on for about `milliseconds`: the best place once it has one, and the next best each time it is asked
     * again; or none, once there are no more.
     */
    advance(milliseconds: number): Standing | 'looking' | undefined {
        const until = performance.now() + milliseconds;
        do {
            if (this.spread < this.steps.length) this.spreadFrom(this.steps[this.spread++]);
            else if (!this.candidates) this.candidates = this.unseenSteps();
            else if (this.candidates.length && this.meetings.length < mostMeetings) this.meet(this.candidates.pop());
            else if (this.judged < this.meetings.length) this.judge(this.meetings[this.judged]);
            else return this.ranked.pop()?.standing;
        } while (performance.now() < until);
        return 'looking';
    }

    private get furthest(): number {
        return this.settingOut.soonest + warning.within;
    }

    private spreadFrom(step: Step): void {
        const { from, heading } = this.settingOut;
        for (const [i, j] of neighbours) {
            const [x, y, z] = [step.at[0] + i * pitch, step.at[1], step.at[2] + j * pitch];
            const key = `${Math.round((x - from[0]) / pitch)},${Math.round((z - from[2]) / pitch)}`;
            const length = step.length + pitch * Math.hypot(i, j);
            if (this.reached.has(key) || length > this.furthest) continue;
            if (alongOf(flat(from), [x, z], heading) < -backwards) continue;

            const floor = this.world.floorAt([x, z], y);
            if (floor.water || Math.abs(floor.height - y) > worldConfig.maximumStep) continue;
            if (this.isBlocked([x, z], floor.height, worldConfig.bodyHeight, bodyRadius)) continue;

            this.reached.add(key);
            this.steps.push({ at: [x, floor.height, z], length, before: step });
        }
    }

    /** The steps far enough on to stand at, in no order, that the player does not see from where they are. */
    private unseenSteps(): Step[] {
        const { soonest, from, heading } = this.settingOut;
        const [nearest] = warning.seenFrom;
        const forward = this.steps.filter(({ at }) => alongOf(flat(from), flat(at), heading) > 0);
        const farOn = forward.filter(({ length }) => length >= soonest + warning.within / 2);
        this.ways = shuffled(farOn)
            .slice(0, mostWays)
            .map((step) => pathTo(step).filter((_, index) => index % lookingUp === 0));
        return shuffled(forward.filter(({ length }) => length >= soonest + nearest)).slice(0, mostTried);
    }

    /** Keeps `step` if the player would come on it in time, at the right distance, and in the light. */
    private meet(step: Step | undefined): void {
        const { from, soonest, openly } = this.settingOut;
        if (!step || (!openly && this.isInSight(from, step.at))) return;

        const [nearest, furthest] = warning.seenFrom;
        const path = pathTo(step);
        const nearEnough = ({ at, length }: Step) =>
            length >= soonest && distanceBetween(flat(at), flat(step.at)) <= furthest;
        const first = path.findIndex((each) => (!openly || nearEnough(each)) && this.isInSight(each.at, step.at));
        const seenFrom = path[first];
        const further = path[first + lasting];
        if (!further || seenFrom.length < soonest) return;

        const [eye, next, at] = [flat(seenFrom.at), flat(further.at), flat(step.at)];
        const distance = distanceBetween(eye, at);
        if (distance < nearest || distance > furthest || !isAheadOf(eye, next, at)) return;
        if (!path.slice(first, first + lasting + 1).every((each) => this.isInSight(each.at, step.at))) return;
        if (!this.world.hidden(step.at) || !this.world.mayStand(step.at)) return;
        if (!this.world.isInDaylight?.(step.at) && this.lightOn(step.at, eye) < warning.lit) return;

        this.meetings.push({ feet: step.at, turn: Math.atan2(eye[0] - at[0], eye[1] - at[1]) });
    }

    /** Takes one more way on into account for a meeting, and scores it after the last. */
    private judge(meeting: Standing): void {
        const { weighed, ways } = this;
        const way = ways[weighed.ways++];
        if (way && this.wouldMeet(way, meeting)) weighed.met++;
        if (weighed.ways < ways.length) return;

        this.score(meeting, weighed.met / Math.max(ways.length, 1));
        this.weighed = { ways: 0, met: 0 };
        this.judged++;
    }

    /**
     * Whether someone taking `way` would come upon the statue from its front, at the right distance: from `soonest` metres on, or at
     * once where it stands already, for they may be about to come upon it.
     */
    private wouldMeet(way: readonly Step[], standing: Standing): boolean {
        const { feet, turn } = standing;
        const front: Vec2 = [Math.sin(turn), Math.cos(turn)];
        const { soonest, standing: already } = this.settingOut;
        const least = standing === already ? 0 : soonest;
        const at = flat(feet);
        const [nearest, furthest] = warning.seenFrom;
        return way.some((each, index) => {
            const distance = distanceBetween(flat(each.at), at);
            const next = way[index + 1];
            if (!next || each.length < least || distance < nearest || distance > furthest) return false;
            if (alongOf(at, flat(each.at), front) < Math.cos(withinFacing) * distance) return false;

            return isAheadOf(flat(each.at), flat(next.at), at) && this.isInSight(each.at, feet);
        });
    }

    /** Ranks a meeting: the more of the ways on meet it, and the straighter on it lies, the better. */
    private score(standing: Standing, met: number): void {
        const { from, heading, standing: already } = this.settingOut;
        const at = flat(standing.feet);
        const straight = alongOf(flat(from), at, heading) / Math.max(distanceBetween(flat(from), at), 1e-6);
        const onTheWay = this.world.isOnTheWay(chunkAt(at[0], at[1], chunkSize)) ? 0.3 : 0;
        const score = 2 * met + 0.4 * straight + onTheWay + (standing === already ? staying : 0);
        this.ranked.push({ standing, score });
        this.ranked.sort((a, b) => a.score - b.score);
    }

    /** How much light lamps throw on the side of something at `at` that faces `from`, in candela over square metres. */
    private lightOn(at: Vec3, from: Vec2): number {
        const [x, y, z] = at;
        const toEye: Vec2 = [from[0] - x, from[1] - z];
        return this.world.lamps(at).reduce((sum, { position, candela }) => {
            const [dx, dy, dz] = [position[0] - x, position[1] - (y + chest), position[2] - z];
            const distance = Math.hypot(dx, dy, dz);
            const facing = (dx * toEye[0] + dz * toEye[1]) / Math.max(distance * Math.hypot(...toEye), 1e-6);
            if (distance > lampReach || facing <= 0 || !this.isInSight([position[0], y, position[2]], at)) return sum;

            return sum + (candela * facing) / Math.max(distance * distance, 0.5);
        }, 0);
    }

    /** Whether nothing hides the statue at `to`, from the knees up, from someone at `from`. */
    private isInSight(from: Vec3, to: Vec3): boolean {
        const length = distanceBetween(flat(from), flat(to));
        const count = Math.floor(length / 0.3);
        for (let index = 1; index < count; index++) {
            const share = index / count;
            const point: Vec2 = [from[0] + (to[0] - from[0]) * share, from[2] + (to[2] - from[2]) * share];
            const feet = from[1] + (to[1] - from[1]) * share;
            if (this.isBlocked(point, feet + 0.6, 0.95, 0.15)) return false;
        }
        return true;
    }

    private isBlocked(point: Vec2, feet: number, height: number, radius: number): boolean {
        const [x, z] = point;
        // A wall on the border between two chunks may belong to either.
        const chunks = new Map(
            [-radius, radius].flatMap((dx) =>
                [-radius, radius].map((dz) => {
                    const coordinates = chunkAt(x + dx, z + dz, chunkSize);
                    return [chunkKey(coordinates), coordinates] as const;
                }),
            ),
        );
        const bucket = `${Math.floor(x / bucketSize)},${Math.floor(z / bucketSize)}`;
        for (const [key, coordinates] of chunks) {
            const buckets = this.bucketsOf(key, coordinates);
            if (!buckets) return true;

            const near = buckets.get(bucket) ?? [];
            if (near.some((each) => blocksBodyAt(each, feet, height) && pushOut(point, radius, each) !== null))
                return true;
        }
        return false;
    }

    /** What stands in a chunk, by the buckets it reaches into, or none where nothing is built. */
    private bucketsOf(key: string, coordinates: ChunkCoordinates): Map<string, Collider[]> | undefined {
        const known = this.buckets.get(key);
        if (known) return known;

        const colliders = this.world.colliders(coordinates);
        if (!colliders) return undefined;

        const buckets = new Map<string, Collider[]>();
        const around = bodyRadius;
        for (const collider of colliders) {
            const [x0, z0, x1, z1] = boundsOf(collider);
            for (let i = Math.floor((x0 - around) / bucketSize); i <= Math.floor((x1 + around) / bucketSize); i++)
                for (let j = Math.floor((z0 - around) / bucketSize); j <= Math.floor((z1 + around) / bucketSize); j++) {
                    const bucket = buckets.get(`${i},${j}`);
                    if (bucket) bucket.push(collider);
                    else buckets.set(`${i},${j}`, [collider]);
                }
        }
        this.buckets.set(key, buckets);
        return buckets;
    }
}
