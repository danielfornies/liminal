import { worldConfig } from '../design/worldConfig';
import { distanceBetween } from '../shared/geometry';
import type { Vec2, Vec3 } from '../types/geometry';
import { hasRoomRound, roughGround } from './footholds';
import { longestStep, type WorldPhysics } from './WorldPhysics';

export const heldConfig = {
    /** Someone who has pushed on for this many seconds, and is still within so many metres of where they began, may be held. */
    seconds: 5,
    within: 3,
    /** So may someone who walks about, in a pit wider than that: every so many seconds of walking they are looked to as well. */
    walkingSeconds: 25,
    /** Whoever could walk this many metres off is not. */
    beyond: 7,
    /** How much longer the next look waits each time the last found them free. */
    patience: 2,
    /** Milliseconds the search may take of each frame. */
    eachFrame: 1,
    /** Places come by that are kept in mind, and how many places in all are tried for a way on. */
    kept: 16,
    tried: 24,
} as const;

const bodyRadius = 0.3;
const stride = 0.24;
const stepsToAStride = Math.ceil(stride / longestStep);
/** How finely the search tells places apart, along the floor and in height, in metres. */
const cells: Vec2 = [0.16, 0.25];
/** Heights over and under the feet at which a floor to stand on is looked for, where no place come by will do. */
const storeys = [0, 1.5, 3, 4.5, -1.5, -4.5];

const keyOf = ([x, y, z]: Vec3): string =>
    `${Math.floor(x / cells[0])},${Math.round(y / cells[1])},${Math.floor(z / cells[0])}`;

const across = (a: Vec3, b: Vec3): number => distanceBetween([a[0], a[2]], [b[0], b[2]]);

/** A walk, crouched and stepping off edges, to everywhere a body can get to from `from`, a few steps at a time. */
class Search {
    private readonly seen = new Map<string, Vec3>();
    private readonly open: Vec3[] = [];

    constructor(
        private readonly ground: WorldPhysics,
        private readonly from: Vec3,
    ) {
        this.seen.set(keyOf(from), from);
        this.open.push(from);
    }

    /** Whether the walk came by `place`, or so near that a body there stands with the rest. */
    cameBy(place: Vec3): boolean {
        return [...this.seen.values()].some(
            (each) => across(each, place) < bodyRadius && Math.abs(each[1] - place[1]) < worldConfig.maximumStep,
        );
    }

    /** Goes on for so many milliseconds. Says whether the body is free to go, held where it is, or not yet known. */
    advance(milliseconds: number): 'free' | 'held' | undefined {
        const started = performance.now();
        do {
            const next = this.takeFurthest();
            if (!next) return 'held';
            if (across(next, this.from) > heldConfig.beyond) return 'free';

            for (let index = 0; index < 8; index++) {
                const angle = (index / 8) * Math.PI * 2;
                const place = this.stepTo(next, [Math.cos(angle) * stride, Math.sin(angle) * stride]);
                // A body climbs out of water by itself, and a slide carries it on.
                if (place === 'carried') return 'free';
                const key = keyOf(place);
                if (this.seen.has(key)) continue;

                this.seen.set(key, place);
                this.open.push(place);
            }
        } while (performance.now() - started < milliseconds);
        return undefined;
    }

    private takeFurthest(): Vec3 | undefined {
        let furthest = 0;
        for (let index = 1; index < this.open.length; index++)
            if (across(this.open[index], this.from) > across(this.open[furthest], this.from)) furthest = index;
        return this.open.splice(furthest, 1)[0];
    }

    /** Where a stride leads, taken in steps as short as the body's own, so that it passes nothing they would not. */
    private stepTo(from: Vec3, [dx, dz]: Vec2): Vec3 | 'carried' {
        let at = from;
        for (let step = 0; step < stepsToAStride; step++) {
            const to: Vec2 = [at[0] + dx / stepsToAStride, at[2] + dz / stepsToAStride];
            const [x, z] = this.ground.walkCircle(at, to, bodyRadius, worldConfig.crouch.bodyHeight);
            const floor = this.ground.floorAt([x, z], at[1]);
            if (floor.water || floor.downhill) return 'carried';

            at = [x, floor.height, z];
        }
        return at;
    }
}

/**
 * Lets nobody stay where there is no way out: wedged at the foot of a ledge, or fallen in between two walls. It
 * minds only someone who has pushed on for a while and got nowhere, and then looks for a way they could go, a
 * little each frame. Where there is none, it names the last place they came by that has one.
 */
export class HeldFast {
    /** The places come by, a few metres apart, the last of them last. */
    private passed: Vec3[] = [];
    private began?: Vec3;
    private pushing = 0;
    private walking = 0;
    private wait: number = heldConfig.seconds;
    private search?: Search;

    /** `ground` is the world with every door in it open and nothing moving. */
    constructor(private readonly ground: WorldPhysics) {}

    /** Where to set down a body with its feet at `feet` that no way leads out for, once that is known. */
    update(deltaSeconds: number, feet: Vec3, isPushing: boolean): Vec3 | undefined {
        if (!this.began || across(feet, this.began) > heldConfig.within) this.setOutFrom(feet);
        if (isPushing) {
            this.pushing += deltaSeconds;
            this.walking += deltaSeconds;
        }
        if (this.pushing < this.wait && this.walking < heldConfig.walkingSeconds) return undefined;

        this.search ??= new Search(this.ground.heldStill(), feet);
        const found = this.search.advance(heldConfig.eachFrame);
        if (!found) return undefined;

        const { search } = this;
        this.search = undefined;
        this.wait = this.pushing < this.wait ? this.wait : this.wait * heldConfig.patience;
        this.pushing = 0;
        this.walking = 0;
        return found === 'held' ? this.placeOutside(search, feet) : undefined;
    }

    private setOutFrom(feet: Vec3): void {
        this.began = [...feet];
        this.pushing = 0;
        this.wait = heldConfig.seconds;
        // Going round and round in one place crowds out nowhere else.
        const elsewhere = this.passed.filter((place) => across(place, feet) > heldConfig.within);
        this.passed = [...elsewhere, [...feet] satisfies Vec3].slice(-heldConfig.kept);
    }

    /** The last place come by, or else the nearest to stand on, that `held` does not reach and a way leads on from. */
    private placeOutside(held: Search, feet: Vec3): Vec3 | undefined {
        const closed = [held];
        const ground = this.ground.heldStill();
        const leadsOn = (place: Vec3): boolean => {
            if (closed.length > heldConfig.tried || closed.some((search) => search.cameBy(place))) return false;

            const search = new Search(ground, place);
            if (search.advance(Number.POSITIVE_INFINITY) === 'free') return true;

            closed.push(search);
            return false;
        };
        const place = this.passed.findLast(leadsOn) ?? this.placesRound(feet).find(leadsOn);
        if (place) this.setOutFrom(place);
        return place;
    }

    /** The places round `feet` with open floor about them, on any level, the nearest first. */
    private placesRound([x, y, z]: Vec3): Vec3[] {
        return Array.from({ length: 16 }, (_, ring) => 0.5 + ring * 0.5).flatMap((radius) =>
            storeys.flatMap((height) =>
                Array.from({ length: 12 }, (_, index) => (index / 12) * Math.PI * 2).flatMap((angle): Vec3[] => {
                    const point: Vec2 = [x + Math.cos(angle) * radius, z + Math.sin(angle) * radius];
                    const floor = this.ground.floorAt(point, y + height);
                    const place: Vec3 = [point[0], floor.height, point[1]];
                    return hasRoomRound(this.ground, place, worldConfig.bodyHeight, roughGround) ? [place] : [];
                }),
            ),
        );
    }
}
