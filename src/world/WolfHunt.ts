import { advanceHunt, eyesOf, goneAfter, type Hunt, huntBegun, overAfter, wolfConfig } from '../design/huntingWolf';
import type { Variation } from '../design/reactions';
import type { WolfStanding } from '../rendering/WolfFigure';
import { pawsFallen, type WolfPose } from '../rendering/wolfGait';
import { distanceBetween } from '../shared/geometry';
import { clamp, dampFactor, lerp } from '../shared/math';
import type { WolfStone } from '../types/chunk';
import type { Vec2, Vec3 } from '../types/geometry';
import type { Collider } from '../types/world';
import { hasRoomRound } from './footholds';
import type { StandingWolves } from './StandingWolves';
import type { WorldPhysics } from './WorldPhysics';

/** What the player is doing this frame, and how the wolf looks to them. */
export type Hunted = {
    deltaSeconds: number;
    feet: Vec3;
    /** How high over their feet their eyes are. */
    eyeHeight: number;
    speed: number;
};

export type WolfHooks = {
    physics: Pick<WorldPhysics, 'floorAt' | 'isAnyBlocked' | 'resolveCircle'>;
    /** Whether a wolf goes there: out in the wild, and not up to a cabin. */
    mayGo: (at: Vec3) => boolean;
    /** Whether any of it, standing there, might be seen now. */
    couldBeSeen: (standing: WolfStanding) => boolean;
    /** How far it is from the middle of the view, in radians, while the player sees it. */
    offCentre: (standing: WolfStanding) => number | undefined;
    figure: {
        prepare: (stone: WolfStone) => boolean;
        show: (stone: WolfStone) => void;
        hide: () => void;
        pose: (standing: WolfStanding, pose: WolfPose, burning: number, isSeen: boolean) => void;
    };
    /** The wolves as they stand in their places (`StandingWolves.ts`). */
    statues: Pick<StandingWolves, 'take' | 'giveBack' | 'lose' | 'stoneNearby'>;
    /** Growls from where it stands, `effort` from 0 stopped to 1 at its fastest; without it, it is silent. */
    growl: (from: { feet: Vec3; effort: number; slowing: number } | undefined) => void;
    /** A paw of stone comes down. */
    tread: (at: Vec3) => void;
    /** It has the player: its snarl, broken off after `seconds`. */
    maul: (at: Vec3, seconds: number) => void;
};

/** The body of the wolf as it finds its way, and once it stands: how wide, and how tall. */
const body = { radius: 0.32, height: 0.95, stands: 0.36 } as const;
/** Metres between the points of a way looked along, and how much the floor may rise or fall from one to the next. */
const stride = 0.4;
const levelWithin = 0.3;
/** Points of a way looked along together, over floors near enough level to share. */
const together = 5;
/** Metres between the places the player is remembered to have walked, and how many. */
const trailEvery = 0.9;
const trailMost = 90;
/** Seconds between looks for a shorter way to them. */
const lookSeconds = 0.25;
/** Metres the player may move in a frame and still have walked it. */
const strides = 3;
/** Where a leap ends: this far from the player, its jaws open before their eyes, `leapHeight` over its own feet. */
const leapStops = 1.4;
const leapHeight = 1.3;
/** How fast it turns, in radians a second, and how fast its head does. */
const turning = 1.6;

const turnTo = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** One wolf, from where it sets out to where it stands as stone. */
type Wolf = WolfStanding & {
    hunt: Hunt;
    pose: WolfPose;
    /** Which of the wolves it is, by the key of its place. */
    key: string;
    /** Which of the places the player has walked it makes for, or straight for them. */
    towards: number;
    direct: boolean;
    lookedFor: number;
    barred: boolean;
    distance: number;
    /** How fast this one is, 1 as usual. */
    eagerness: number;
    /** Whether it will hold up a body: only where one can walk round it. */
    blocks: boolean;
};

/**
 * The wolf that hunts (`design/huntingWolf.ts`), out in the world: one of those that stand in it, awake. It sets out
 * for the way the player walked past it and follows them along that, so it is never lost behind a rock. It is the
 * only stone the player sees move.
 */
export class WolfHunt {
    private wolf?: Wolf;
    /** Where the player has walked lately. */
    private readonly trail: Vec2[] = [];
    /** Set while it finds its way, in which its own body is no obstacle. */
    private isFinding = false;

    constructor(private readonly hooks: WolfHooks) {}

    /** The hunt as it goes, and how far off the wolf is, while one is on. */
    get now(): { hunt: Hunt; distance: number } | undefined {
        const { wolf } = this;
        return wolf && { hunt: wolf.hunt, distance: wolf.distance };
    }

    /** Has the wolf nearby ready to wake. */
    prepare(): void {
        const { figure, statues } = this.hooks;
        if (statues.stoneNearby) figure.prepare(statues.stoneNearby);
    }

    /** Wakes the wolf that stands at `key` behind the player; false where it cannot come after them, or not yet. */
    begin({ slow }: Variation, key: string, feet: Vec3): boolean {
        const { figure, statues, physics, couldBeSeen } = this.hooks;
        if (this.wolf && (this.wolf.hunt.state !== 'stone' || couldBeSeen(this.wolf))) return false;

        this.keepTrail([feet[0], feet[2]]);
        const statue = statues.take(key, feet);
        if (!statue) return false;

        const [x, y, z] = statue.feet;
        const at: Vec3 = [x, physics.floorAt([x, z], y + levelWithin).height, z];
        const way = figure.prepare(statue.stone) ? this.wayFrom(at, [feet[0], feet[2]]) : undefined;
        if (!way) {
            statues.giveBack(key);
            return false;
        }
        if (this.wolf) this.leave();
        this.wolf = {
            ...way,
            key,
            feet: at,
            turn: statue.turn,
            tilt: 0,
            hunt: huntBegun(),
            pose: { walked: Math.random(), headYaw: 0, headPitch: 0, gape: 0, leap: 0 },
            lookedFor: 0,
            barred: false,
            distance: distanceBetween([x, z], [feet[0], feet[2]]),
            eagerness: 1 / slow,
            blocks: false,
        };
        figure.show(statue.stone);
        return true;
    }

    /** How it comes to the player from `at`: straight, or by the nearest place they walked past it. */
    private wayFrom(at: Vec3, player: Vec2): Pick<Wolf, 'direct' | 'towards'> | undefined {
        const { trail } = this;
        if (this.runsTo(at, player)) return { direct: true, towards: trail.length - 1 };

        const away = (index: number) => distanceBetween([at[0], at[2]], trail[index]);
        const nearest = trail.reduce((best, _, index) => (away(index) < away(best) ? index : best), 0);
        const towards = [nearest + 3, nearest, nearest - 3].find(
            (index) => index in trail && this.runsTo(at, trail[index]),
        );
        return towards === undefined ? undefined : { direct: false, towards };
    }

    /** Calls the hunt off, as when the moment is cut short: the wolf is stone from here on. */
    abandon(): void {
        const { wolf } = this;
        if (wolf?.hunt.state === 'caught') this.leave();
        if (wolf?.hunt.state !== 'hunting') return;

        this.hooks.growl(undefined);
        wolf.hunt = { ...wolf.hunt, state: 'stone', speed: 0 };
        this.settle(wolf);
    }

    /** Stopped, it is stone to walk into, where one can walk round it. */
    colliders(): Collider[] {
        const { wolf } = this;
        if (!wolf || this.isFinding || wolf.hunt.speed > 0 || !wolf.blocks) return [];

        const [x, bottom, z] = wolf.feet;
        const [ahead, across] = [Math.sin(wolf.turn) * 0.42, Math.cos(wolf.turn) * 0.42];
        return [-1, 1].map((end) => ({
            shape: 'circle',
            center: [x + ahead * end, z + across * end],
            radius: body.stands,
            bottom,
            top: bottom + 0.9,
        }));
    }

    update(player: Hunted): void {
        const { deltaSeconds, feet } = player;
        const at: Vec2 = [feet[0], feet[2]];
        this.keepTrail(at);
        const { wolf } = this;
        if (!wolf) return;

        const offCentre = this.hooks.offCentre(wolf);
        wolf.distance = distanceBetween([wolf.feet[0], wolf.feet[2]], at);
        if (wolf.hunt.state === 'stone') {
            this.stand(wolf, offCentre !== undefined);
            return;
        }
        this.isFinding = true;
        this.follow(wolf, at, deltaSeconds);
        const before = wolf.hunt;
        wolf.hunt = advanceHunt(before, {
            deltaSeconds,
            distance: wolf.distance,
            seen: offCentre !== undefined,
            stared: offCentre !== undefined && offCentre < wolfConfig.middle,
            playerSpeed: player.speed,
            barred: wolf.barred,
            reaches: wolf.direct && Math.abs(wolf.feet[1] - feet[1]) < 1,
            eagerness: wolf.eagerness,
        });
        this.enact(wolf, before, player, offCentre !== undefined);
        this.isFinding = false;
    }

    /** Has the wolf do what the hunt now says. */
    private enact(wolf: Wolf, before: Hunt, player: Hunted, isSeen: boolean): void {
        const { hunt } = wolf;
        const { figure, maul } = this.hooks;
        const walkedBefore = wolf.pose.walked;
        if (hunt.state === 'lost' || (hunt.state === 'caught' && hunt.seconds >= overAfter)) {
            this.leave();
            return;
        }
        if (hunt.state === 'caught') {
            if (before.state === 'hunting') {
                maul(wolf.feet, wolfConfig.caught.silenced);
                this.hooks.growl(undefined);
            }
            if (hunt.seconds >= goneAfter) figure.hide();
            this.leapAt(wolf, player);
        } else {
            this.walk(wolf, player);
            if (hunt.speed === 0 && before.speed > 0) this.settle(wolf);
            if (hunt.state === 'stone') this.hooks.growl(undefined);
            else {
                const slowing = Math.max(0, before.speed - hunt.speed) / Math.max(player.deltaSeconds, 1e-3);
                this.hooks.growl({
                    feet: wolf.feet,
                    effort: clamp(hunt.speed / wolfConfig.fastest, 0, 1),
                    slowing: clamp(slowing / wolfConfig.slows, 0, 1),
                });
            }
            for (const _ of pawsFallen(walkedBefore, wolf.pose.walked)) this.hooks.tread(wolf.feet);
        }
        figure.pose(wolf, wolf.pose, eyesOf(hunt), isSeen);
    }

    /** Stone again: it stands until it is left behind out of sight, or at once out of sight where it is in the way. */
    private stand(wolf: Wolf, isSeen: boolean): void {
        this.hooks.figure.pose(wolf, wolf.pose, 0, isSeen);
        const isLeft = wolf.distance > wolfConfig.leaves || !wolf.blocks;
        if (isLeft && !isSeen && !this.hooks.couldBeSeen(wolf)) this.leave();
    }

    /** It is gone from here: for good if it caught them, and back to its place if not. */
    private leave(): void {
        const { wolf } = this;
        const { growl, figure, statues } = this.hooks;
        growl(undefined);
        figure.hide();
        if (wolf?.hunt.state === 'caught') statues.lose(wolf.key);
        else if (wolf) statues.giveBack(wolf.key);
        this.wolf = undefined;
    }

    /** It has stopped here. */
    private settle(wolf: Wolf): void {
        // Asked before it counts as something in the way itself.
        wolf.blocks = false;
        wolf.blocks = hasRoomRound(this.hooks.physics, wolf.feet, body.height);
    }

    /** Remembers where the player walks. */
    private keepTrail(player: Vec2): void {
        const { trail, wolf } = this;
        const last = trail.at(-1);
        // Set down somewhere else, they have not walked there.
        if (last && !wolf && distanceBetween(last, player) > strides) trail.length = 0;
        if (!trail.length || distanceBetween(trail[trail.length - 1], player) > trailEvery) trail.push([...player]);
        if (trail.length <= trailMost) return;

        trail.shift();
        if (wolf) wolf.towards = Math.max(0, wolf.towards - 1);
    }

    /** Picks which of the places the player walked to make for. */
    private follow(wolf: Wolf, player: Vec2, deltaSeconds: number): void {
        const { trail } = this;
        const at: Vec2 = [wolf.feet[0], wolf.feet[2]];
        while (wolf.towards < trail.length - 1 && distanceBetween(at, trail[wolf.towards]) < 0.5) wolf.towards++;
        wolf.lookedFor += deltaSeconds;
        if (wolf.lookedFor < lookSeconds) return;

        wolf.lookedFor = 0;
        wolf.direct = this.runsTo(wolf.feet, player);
        if (wolf.direct) {
            wolf.towards = trail.length - 1;
            return;
        }
        // Cutting a corner of the way they went, where it can.
        const further = Math.min(trail.length - 1, wolf.towards + 3);
        if (further > wolf.towards && this.runsTo(wolf.feet, trail[further])) wolf.towards = further;
    }

    /** Takes it as far as its speed does, over the floor, and has it look at the player. */
    private walk(wolf: Wolf, { deltaSeconds, feet, eyeHeight }: Hunted): void {
        const { physics, mayGo } = this.hooks;
        const target: Vec2 = wolf.direct ? [feet[0], feet[2]] : this.trail[wolf.towards];
        const [x, y, z] = wolf.feet;
        const [dx, dz] = [target[0] - x, target[1] - z];
        const length = Math.max(Math.hypot(dx, dz), 1e-6);
        const step = Math.min(wolf.hunt.speed * deltaSeconds, length);
        // Even stopped short it looks a step ahead, to know when the way is open again.
        const look = Math.max(step, 0.05);
        const wished: Vec2 = [x + (dx / length) * look, z + (dz / length) * look];
        const [toX, toZ] = physics.resolveCircle(wished, body.radius, y, body.height);
        const floor = physics.floorAt([toX, toZ], y);
        const isStuck = distanceBetween([x, z], [toX, toZ]) < 0.1 * look;
        wolf.barred =
            isStuck || floor.water || Math.abs(floor.height - y) > levelWithin || !mayGo([toX, floor.height, toZ]);
        const heading = Math.atan2(dx, dz);
        const share = wolf.barred || wolf.hunt.speed === 0 ? 0 : step / look;
        const moved: Vec2 = [x + (toX - x) * share, z + (toZ - z) * share];
        const under = physics.floorAt(moved, y).height;
        wolf.feet = [moved[0], share ? lerp(y, under, dampFactor(9, deltaSeconds)) : y, moved[1]];

        const { pose, hunt } = wolf;
        // Held up, it treads shorter as it slows to a stop.
        const walked = hunt.speed * deltaSeconds * (wolf.barred ? 0.4 : 1);
        const alive = hunt.speed / wolfConfig.slowest;
        const turned = clamp(turnTo(wolf.turn, heading), -turning * deltaSeconds, turning * deltaSeconds);
        wolf.turn += turned * clamp(alive, 0, 1);
        const ahead: Vec2 = [Math.sin(wolf.turn) * 0.45, Math.cos(wolf.turn) * 0.45];
        const fore = physics.floorAt([moved[0] + ahead[0], moved[1] + ahead[1]], under).height;
        const hind = physics.floorAt([moved[0] - ahead[0], moved[1] - ahead[1]], under).height;
        // Its head slows with the rest of it, so that stopped it is stone, and only its eyes are left.
        const ease = dampFactor(3 * clamp(alive, 0, 1), deltaSeconds);
        wolf.tilt = lerp(wolf.tilt, Math.atan2(clamp(hind - fore, -0.3, 0.3), 0.9), ease);
        const toPlayer = turnTo(wolf.turn, Math.atan2(feet[0] - x, feet[2] - z));
        const up = Math.atan2(feet[1] + eyeHeight - (wolf.feet[1] + 0.6), Math.max(wolf.distance, 0.8));
        const closeness = clamp(1 - (wolf.distance - 1.5) / 6, 0, 1);
        wolf.pose = {
            walked: pose.walked + walked,
            headYaw: lerp(pose.headYaw, clamp(toPlayer, -0.55, 0.55), ease),
            headPitch: lerp(pose.headPitch, clamp(-up * 0.8, -0.6, 0.15), ease),
            gape: lerp(pose.gape, 0.05 + 0.4 * closeness, ease),
            leap: 0,
        };
    }

    /** Throws it at the player's face, wherever they are now. */
    private leapAt(wolf: Wolf, { feet, eyeHeight, deltaSeconds }: Hunted): void {
        const leap = clamp(wolf.hunt.seconds / wolfConfig.caught.leaps, 0, 1);
        const [dx, dz] = [feet[0] - wolf.feet[0], feet[2] - wolf.feet[2]];
        const length = Math.max(Math.hypot(dx, dz), 1e-6);
        const step = clamp(length - leapStops, -5 * deltaSeconds, 5 * deltaSeconds);
        wolf.feet = [
            wolf.feet[0] + (dx / length) * step,
            Math.max(wolf.feet[1], feet[1] + (eyeHeight - leapHeight) * leap),
            wolf.feet[2] + (dz / length) * step,
        ];
        wolf.turn += turnTo(wolf.turn, Math.atan2(dx, dz)) * dampFactor(14, deltaSeconds);
        wolf.pose = {
            ...wolf.pose,
            headYaw: 0,
            headPitch: lerp(wolf.pose.headPitch, 0.1, leap),
            gape: 0.75 * leap,
            leap,
        };
    }

    /** The places it could come from in a straight line towards `from`, out along `direction`, as far as `furthest`. */
    private runFrom(from: Vec3, direction: Vec2, furthest: number): Vec3[] {
        const { physics, mayGo } = this.hooks;
        const places: Vec3[] = [];
        let height = from[1];
        for (let start = stride; start <= furthest; start += stride * together) {
            const level = height;
            const batch: Vec3[] = [];
            for (let i = 0; i < together && start + i * stride <= furthest; i++) {
                const distance = start + i * stride;
                const point: Vec2 = [from[0] + direction[0] * distance, from[2] + direction[1] * distance];
                const floor = physics.floorAt(point, height);
                const isOpen =
                    !floor.water &&
                    Math.abs(floor.height - height) <= levelWithin &&
                    mayGo([point[0], floor.height, point[1]]);
                if (!isOpen) return places;

                height = floor.height;
                batch.push([point[0], height, point[1]]);
            }
            const points = batch.map(([x, , z]): Vec2 => [x, z]);
            if (physics.isAnyBlocked(points, level, body.height, body.radius)) return places;

            places.push(...batch);
        }
        return places;
    }

    /** Whether it could walk straight from `from` to `to`. */
    private runsTo(from: Vec3, to: Vec2): boolean {
        const length = distanceBetween([from[0], from[2]], to);
        if (length < stride) return true;

        const direction: Vec2 = [(to[0] - from[0]) / length, (to[1] - from[2]) / length];
        const steps = Math.floor(length / stride + 1e-6);
        return this.runFrom(from, direction, steps * stride + 1e-6).length >= steps;
    }
}
