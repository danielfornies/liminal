import {
    advanceHunt,
    type BeastCry,
    beastOf,
    beasts,
    eyesOf,
    goneAfter,
    type Hunt,
    huntBegun,
    huntConfig,
    isFromAfar,
    overAfter,
    stalkConfig,
} from '../design/huntingBeasts';
import type { Variation } from '../design/reactions';
import type { BeastStanding } from '../rendering/BeastFigure';
import { type BeastPose, rearedUp } from '../rendering/beastPose';
import { hoovesFallen } from '../rendering/goatGait';
import { feetFallen } from '../rendering/machineGait';
import { gaitMetres, treadBegun, treadOn, type WolfPlace, type WolfTread } from '../rendering/wolfTread';
import { distanceBetween, groundDistance } from '../shared/geometry';
import { clamp, dampFactor, lerp, smoothFraction, smoothstep, turnTo } from '../shared/math';
import { anyWithin } from '../shared/random';
import type { Beast, BeastStone } from '../types/chunk';
import type { Vec2, Vec3 } from '../types/geometry';
import type { Collider } from '../types/world';
import { drawnAlong, facingAlong, type Roof, roofOver, squaredUp } from './crawling';
import { hasRoomRound } from './footholds';
import type { StandingBeasts } from './StandingBeasts';
import type { WayFinder } from './WayFinder';
import type { WorldPhysics } from './WorldPhysics';

/** What the player is doing this frame, and how the beast looks to them. */
export type Hunted = {
    deltaSeconds: number;
    feet: Vec3;
    /** How high over their feet their eyes are. */
    eyeHeight: number;
    speed: number;
};

export type BeastHooks = {
    physics: Pick<WorldPhysics, 'floorAt' | 'drawnFloorAt' | 'isAnyBlocked' | 'resolveCircle'>;
    /** Whether such a beast goes there: where its kind hunts, and not up to a cabin. */
    mayGo: (at: Vec3, kind: Beast) => boolean;
    /** Whether one that rears up has the roof for it there. */
    mayRear: (at: Vec3) => boolean;
    /** Whether any of it, standing there, might be seen now. */
    couldBeSeen: (standing: BeastStanding) => boolean;
    /** How far it is from the middle of the view, in radians, while the player sees it. */
    offCentre: (standing: BeastStanding) => number | undefined;
    figure: {
        prepare: (stone: BeastStone) => boolean;
        show: (stone: BeastStone) => void;
        hide: () => void;
        pose: (standing: BeastStanding, pose: BeastPose, burning: number, isSeen: boolean) => void;
    };
    /** The beasts as they stand in their places (`StandingBeasts.ts`). */
    statues: Pick<StandingBeasts, 'take' | 'restore' | 'giveBack' | 'lose' | 'stoneNearby'>;
    /** Growls from where it stands, `effort` from 0 stopped to 1 at its fastest; without it, it is silent. */
    growl: (from: { kind: Beast; feet: Vec3; effort: number; slowing: number; nearness: number } | undefined) => void;
    /** A foot of one that is heard to walk coming down where it stands, the harder the more it bears. */
    tread: (kind: Beast, at: Vec3, weight: number) => void;
    /** What it drags after it scraping over the ground. */
    scrape: (kind: Beast, at: Vec3) => void;
    /** What it cries as its hunt takes a turn. */
    cry: (kind: Beast, at: Vec3, cry: BeastCry) => void;
    /** It has the player: its snarl, broken off after `seconds`. */
    maul: (kind: Beast, at: Vec3, seconds: number) => void;
    /** Looks for the way on foot from it to the player, round everything and through shut doors. */
    findWay: (kind: Beast, from: Vec3, to: Vec3) => Pick<WayFinder, 'advance'>;
    /** The shut door that holds it up, standing there and going `towards` somewhere. */
    doorBefore: (kind: Beast, at: Vec3, towards: Vec3) => HeldDoor | undefined;
    /** In the dark, drags the player off to somewhere they had been; false where there is nowhere, and they stay. */
    dragOff: (kind: Beast) => boolean;
    /** One that came of itself is no longer out in the world: it caught them, or was left behind there. */
    over: (how: 'caught' | 'lost', at: Vec3) => void;
};

/** A shut door in its way, to strike and to break open. */
export type HeldDoor = { key: string; strike: () => void; breakOpen: () => void };

/** How wide each end of it is to whoever walks into it. */
const stands = 0.36;
/** How high a wreck lies. */
const lies = 0.6;
/** How far down it is on its knees, as a share of lying flat (`machineStanceIn`). */
const onItsKnees = 0.5;
/** Metres between the points of a way looked along, and how much the floor may rise or fall from one to the next. */
const stride = 0.4;
const underfoot = 0.3;
/** Points of a way looked along together, over floors near enough level to share. */
const together = 5;
/** Metres between the places the player is remembered to have walked, and how many. */
const trailEvery = 0.45;
const trailMost = 180;
/** How near one of them it comes before it makes for the next, and how many of them on it looks to cut a corner. */
const arrived = 0.3;
const cutsAhead = 6;
/** Seconds between looks for a shorter way to them. */
const lookSeconds = 0.25;
/** Metres the player may move in a frame and still have walked it. */
const strides = 3;
/** Metres further off than it rears up at that it stays up, so that it does not bob between the two. */
const staysUp = 2.5;
/** How far a floor may lie from another and be the same to someone standing on it. */
const sameFloor = 1;
/**
 * It leaps the last metres to the player and stops short of them, so of its way only the last `within` metres need be
 * clear of walls, `radius` to either side: else nobody with their back to a rock could be reached.
 */
const leapt = { within: 1, radius: 0.2 };
/**
 * How long, in seconds, it goes on by the way it has before it looks for a shorter one, and how long where that is
 * barred, how many milliseconds a frame that takes, and how much shorter a way must be to be worth turning for.
 */
const seeks = { every: 3, barred: 0.6, milliseconds: 0.7, shorter: 1.5 };
/** How fast it turns, in radians a second, upright and as it crawls. */
const turning = { walking: 1.6, crawling: 2.6 };

/** How near the player it is, from 0 far off to 1 right before them. */
export const nearnessOf = (distance: number): number => clamp(1 - (distance - 1.5) / 6, 0, 1);

/** One beast, from where it sets out to where it stands as stone. */
type Hunter = Omit<BeastStanding, 'paws'> & {
    kind: Beast;
    hunt: Hunt;
    pose: BeastPose;
    /** Which of the beasts it is, by the key of its place; none for one that came of itself. */
    key?: string;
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
    /** Of one that finds its own way: the seconds since it last looked, and the look under way, with where the player has walked since. */
    soughtFor: number;
    seeking?: { finder: Pick<WayFinder, 'advance'>; since: Vec3[] };
    /** Of one whose motor catches: the seconds until it does, below 0 while it is thrown forward. */
    catchesIn: number;
    /** Of one that is no good on stairs: how far what it stands on is one, from 0 to 1, and the seconds on them until it stumbles. */
    onStairs: number;
    stumblesIn: number;
    /** Set from when it misses its footing until it stands again. */
    stumbling?: 'falling' | 'rising';
    /** What hangs over it and its way just ahead. */
    roof: Roof;
    /** Where its hindquarters end over the ground, trailing after the rest of it. */
    trailing?: Vec2;
    /** Of a wolf: its paws, and how it sets them down. */
    tread?: WolfTread;
    /** The door it strikes at, for how long, and how many times it has. */
    door?: { key: string; seconds: number; blows: number };
};

/** Seconds until the motor of one of `kind` catches again. */
const untilItCatches = (kind: Beast): number => {
    const { catches } = beasts[kind];
    return catches ? anyWithin(catches.every) : 0;
};

/** Seconds on stairs until one of `kind` misses its footing again. */
const untilItStumbles = (kind: Beast): number => {
    const { stumbles } = beasts[kind];
    return stumbles ? anyWithin(stumbles.every) : 0;
};

/** A beast of `kind` at `feet`, about to set out for the player at `to`. */
const setOut = (kind: Beast, feet: Vec3, to: Vec3): Hunter => ({
    kind,
    feet,
    turn: 0,
    tilt: 0,
    hunt: huntBegun(),
    pose: { walked: Math.random(), headYaw: 0, headPitch: 0, gape: 0, leap: 0, coil: 0, rear: 0, low: 0, bend: 0 },
    towards: 0,
    direct: false,
    lookedFor: 0,
    barred: false,
    distance: groundDistance(feet, to),
    eagerness: 1,
    blocks: false,
    soughtFor: 0,
    catchesIn: untilItCatches(kind),
    onStairs: 0,
    stumblesIn: untilItStumbles(kind),
    roof: 'high',
});

/**
 * How far one that gathers itself for `gathers` seconds is into its leap, `seconds` after it caught the player: how far it
 * is crouched for it, how far it has sprung, fastest as it lets go, and how far its jaws are open. They are widest on the
 * way and have snapped shut as the player's eyes do.
 */
export const springAt = (seconds: number, gathers: number): Pick<BeastPose, 'coil' | 'leap' | 'gape'> => {
    const { leaps, shuts } = huntConfig.caught;
    const sprung = clamp((seconds - gathers) / (leaps - gathers), 0, 1);
    const { open, shut, snaps } = springConfig;
    return {
        coil: sprung ? Math.max(0, 1 - sprung * springConfig.uncoils) : 1 - (1 - clamp(seconds / gathers, 0, 1)) ** 2,
        leap: 1 - (1 - sprung) ** springConfig.bursts,
        gape: lerp(
            open * smoothstep(0, lerp(gathers, leaps, 0.6), seconds),
            shut,
            smoothstep(leaps - snaps, leaps + shuts * 0.3, seconds),
        ),
    };
};

/** How a wolf springs: how much faster than evenly it lets go, how soon it is stretched out, and its jaws, in radians, and the seconds before the end at which they begin to shut. */
const springConfig = { bursts: 2.2, uncoils: 3.5, open: 1, shut: 0.06, snaps: 0.045 } as const;

/** Throws a beast that has caught the player, `hunt.seconds` ago, at their face, wherever they are now. */
export const leapAt = (
    beast: Pick<Hunter, 'kind' | 'hunt' | 'feet' | 'turn' | 'pose' | 'size'>,
    { feet, eyeHeight, deltaSeconds }: Omit<Hunted, 'speed'>,
): void => {
    const { seconds } = beast.hunt;
    const { size = 1, pose: before } = beast;
    const { stops, height, gathers } = beasts[beast.kind].leap;
    const even = clamp(seconds / huntConfig.caught.leaps, 0, 1);
    const sprung = gathers ? springAt(seconds, gathers) : { coil: 0, leap: even, gape: 0.75 * even };
    const { leap } = sprung;
    const [dx, dz] = [feet[0] - beast.feet[0], feet[2] - beast.feet[2]];
    const length = Math.max(Math.hypot(dx, dz), 1e-6);
    const left = length - stops * size;
    // One that gathers itself stays where it is until it lets go, and is there as its leap ends.
    const isSpringing = gathers && before.leap < 1;
    const step = isSpringing
        ? (left * (leap - before.leap)) / (1 - before.leap)
        : clamp(left, -5 * deltaSeconds, 5 * deltaSeconds);
    // Under a low roof it lunges along the ground.
    const wanted = feet[1] + eyeHeight - height * size;
    const rises = isSpringing ? (leap - before.leap) / (1 - before.leap) : 1;
    const up = isSpringing ? beast.feet[1] + Math.max(0, wanted - beast.feet[1]) * rises * (1 - before.low) : undefined;
    beast.feet = [
        beast.feet[0] + (dx / length) * step,
        up ?? Math.max(beast.feet[1], feet[1] + (eyeHeight - height * size) * leap * (1 - before.low)),
        beast.feet[2] + (dz / length) * step,
    ];
    beast.turn += turnTo(beast.turn, Math.atan2(dx, dz)) * dampFactor(gathers ? 24 : 14, deltaSeconds);
    beast.pose = { ...before, ...sprung, headYaw: 0, headPitch: lerp(before.headPitch, 0.1, leap) };
};

/** Where a beast is, for its paws. */
const placeOf = ({
    feet,
    turn,
    size,
    pose: { walked },
}: Pick<Hunter, 'feet' | 'turn' | 'size' | 'pose'>): WolfPlace => ({
    feet,
    turn,
    size,
    walked,
});

/** How it is drawn standing: a wolf on its own paws. */
const standingOf = ({ feet, turn, tilt, roll, size, tread }: Hunter): BeastStanding => ({
    feet,
    turn,
    tilt,
    roll,
    size,
    paws: tread?.paws,
});

const isOnStairs = ({ onStairs }: Hunter): boolean => onStairs > 0.5;

/** How long a way is over the ground. */
const lengthOf = (places: readonly Vec3[]): number =>
    places.slice(1).reduce((sum, place, index) => sum + groundDistance(places[index], place), 0);

/** How far down on its belly it is after `seconds` more on the move. */
const loweredBy = ({ kind, pose: { low }, roof }: Hunter, seconds: number): number => {
    const { crawls } = beasts[kind];
    return crawls ? clamp(low + ((roof === 'tooLow' ? 1 : -1) * seconds) / crawls.seconds, 0, 1) : 0;
};

/**
 * The beast that hunts (`design/huntingBeasts.ts`), out in the world. A wolf is one of those that stand in it, awake: it
 * sets out for the way the player walked past it and follows them along that, so it is never lost behind a rock. The goat
 * comes from far off (`Stalker.ts`) by a way of its own, and looks for a shorter one as they go. A wrecked machine gets up
 * from where it lay, finds its own way too, and breaks down in the end. They are the only stone and the only wrecks the
 * player sees move.
 */
export class BeastHunt {
    private beast?: Hunter;
    /** Where the player has walked lately. */
    private readonly trail: Vec3[] = [];
    /** Set while it finds its way, in which its own body is no obstacle. */
    private isFinding = false;

    constructor(private readonly hooks: BeastHooks) {}

    /** The hunt as it goes, and how far off the beast is, while one is on. */
    get now(): { kind: Beast; hunt: Hunt; distance: number; at: Vec2 } | undefined {
        const { beast } = this;
        if (!beast) return undefined;

        const { kind, hunt, distance, feet } = beast;
        return { kind, hunt, distance, at: [feet[0], feet[2]] };
    }

    /** Has the beast nearby ready to wake. */
    prepare(): void {
        const { figure, statues } = this.hooks;
        if (statues.stoneNearby) figure.prepare(statues.stoneNearby);
    }

    /** Wakes the beast that stands at `key` behind the player; false where it cannot come after them, or not yet. */
    begin({ slow }: Variation, key: string, feet: Vec3): boolean {
        const { figure, statues, physics, couldBeSeen } = this.hooks;
        if (this.beast && (this.beast.hunt.state !== 'stone' || couldBeSeen(this.beast))) return false;

        this.keepTrail(feet);
        const statue = statues.take(key, feet);
        if (!statue) return false;

        const kind = beastOf(statue.stone);
        const [x, y, z] = statue.feet;
        const at: Vec3 = [x, physics.floorAt([x, z], y + underfoot).height, z];
        const way = figure.prepare(statue.stone) ? this.wayFrom(at, feet, kind) : undefined;
        if (!way) {
            statues.restore();
            return false;
        }
        if (this.beast) this.leave();
        this.beast = { ...setOut(kind, at, feet), ...way, key, turn: statue.turn, eagerness: 1 / slow };
        if (beasts[kind].wrecked) this.beast.pose.low = 1;
        if (kind === 'wolf') this.beast.tread = treadBegun(placeOf(this.beast), this.groundUnder);
        figure.show(statue.stone);
        return true;
    }

    /** The ground a paw is set down on. */
    private readonly groundUnder = (at: Vec2, feet: number): number => this.hooks.physics.drawnFloorAt(at, feet);

    /** Gets one of `stone` ready to stand, a little more each time it is asked, and says whether it is. */
    isReady(stone: BeastStone): boolean {
        return this.hooks.figure.prepare(stone);
    }

    /** Has a beast cut from `stone` come to the player along `way`; false where it cannot yet. */
    comeAlong(stone: BeastStone, way: readonly Vec3[]): boolean {
        const { figure, couldBeSeen } = this.hooks;
        const { trail } = this;
        const [at, next] = way;
        const end = way.at(-1);
        if (this.beast || !at || !next || !end || !figure.prepare(stone)) return false;

        // The way leads to where they stood as it was looked for, and on along what they have walked since.
        const passed = trail.findLastIndex(
            (place) => groundDistance(place, end) < 1 && Math.abs(place[1] - end[1]) < sameFloor,
        );
        const player = trail.at(-1) ?? end;
        if (trail.length && passed < 0) return false;

        const beast = { ...setOut(beastOf(stone), at, player), turn: Math.atan2(next[0] - at[0], next[2] - at[2]) };
        if (couldBeSeen(beast)) return false;

        trail.splice(0, trail.length, ...way, ...trail.slice(passed + 1));
        beast.roof = roofOver(this.hooks.physics, beast, way);
        beast.pose.low = beast.roof === 'tooLow' ? 1 : 0;
        this.beast = beast;
        figure.show(stone);
        return true;
    }

    /** How it comes to the player from `at`: straight, or by the nearest place they walked past it. */
    private wayFrom(at: Vec3, player: Vec3, kind: Beast): Pick<Hunter, 'direct' | 'towards'> | undefined {
        const { trail } = this;
        if (this.runsTo(at, player, kind, true)) return { direct: true, towards: trail.length - 1 };

        const away = ([x, y, z]: Vec3) => Math.hypot(x - at[0], (y - at[1]) * 2, z - at[2]);
        const nearest = trail.reduce((best, place, index) => (away(place) < away(trail[best]) ? index : best), 0);
        const towards = [nearest + cutsAhead, nearest, nearest - cutsAhead].find(
            (index) => index in trail && this.runsTo(at, trail[index], kind),
        );
        if (towards !== undefined) return { direct: false, towards };
        // One that finds its own way sets out all the same, and looks for it.
        return beasts[kind].pace ? { direct: false, towards: Math.max(0, trail.length - 1) } : undefined;
    }

    /** Calls the hunt off, as when the moment is cut short: a wolf is stone and a wreck lies down from here on. Nothing calls off the goat. */
    abandon(): void {
        const { beast } = this;
        if (beast && isFromAfar(beast.kind)) return;
        if (beast?.hunt.state === 'caught') this.leave();
        if (beast?.hunt.state !== 'hunting') return;

        this.hooks.growl(undefined);
        beast.hunt = { ...beast.hunt, state: 'stone', speed: 0 };
        this.settle(beast);
    }

    /** Stopped, it is stone to walk into, where one can walk round it. */
    colliders(): Collider[] {
        const { beast } = this;
        if (!beast || this.isFinding || beast.hunt.speed > 0 || !beast.blocks) return [];

        const [x, bottom, z] = beast.feet;
        const { body, rears, wrecked } = beasts[beast.kind];
        const rear = rearedUp(beast.pose);
        const height = wrecked ? lerp(body.height, lies, beast.pose.low) : body.height;
        const reach = body.long * (1 - rear);
        const [ahead, across] = [Math.sin(beast.turn) * reach, Math.cos(beast.turn) * reach];
        return [-1, 1].map((end) => ({
            shape: 'circle',
            center: [x + ahead * end, z + across * end],
            radius: stands,
            bottom,
            top: bottom + lerp(height, rears?.head ?? height, rear),
        }));
    }

    update(player: Hunted): void {
        const { deltaSeconds, feet } = player;
        const at: Vec2 = [feet[0], feet[2]];
        this.keepTrail(feet);
        const { beast } = this;
        if (!beast) return;

        const { pace, crawls, wrecked, stumbles } = beasts[beast.kind];
        if (pace && deltaSeconds <= 0) {
            this.hooks.growl(undefined);
            return;
        }
        const offCentre = this.hooks.offCentre(beast);
        beast.distance = distanceBetween([beast.feet[0], beast.feet[2]], at);
        if (beast.hunt.state === 'stone') {
            this.stand(beast, offCentre !== undefined, deltaSeconds);
            return;
        }
        if (wrecked && beast.hunt.state === 'hunting' && beast.pose.low > 0) {
            if (beast.stumbling === 'falling') this.goDown(beast, player, deltaSeconds, offCentre !== undefined);
            else this.getUp(beast, player, deltaSeconds / wrecked.rises, offCentre !== undefined);
            return;
        }
        this.isFinding = true;
        this.follow(beast, feet, deltaSeconds);
        if (pace) this.seek(beast, feet, deltaSeconds);
        const before = beast.hunt;
        const thrown = this.thrownForward(beast, deltaSeconds);
        const onLevel = pace && lerp(pace, crawls?.pace ?? pace, beast.pose.low) * beast.eagerness;
        beast.hunt = advanceHunt(before, {
            deltaSeconds,
            distance: beast.distance,
            seen: offCentre !== undefined,
            stared: offCentre !== undefined && offCentre < huntConfig.middle,
            playerSpeed: player.speed,
            barred: beast.barred,
            reaches: beast.direct && Math.abs(beast.feet[1] - feet[1]) < sameFloor,
            eagerness: beast.eagerness,
            pace: thrown?.pace ?? (onLevel && lerp(onLevel, stumbles?.pace ?? onLevel, beast.onStairs)),
            gathers: thrown?.gathers,
            slows: isOnStairs(beast) ? stumbles?.slows : undefined,
            lasts: wrecked?.lasts,
        });
        this.enact(beast, before, player, offCentre !== undefined);
        this.missFooting(beast, deltaSeconds);
        this.isFinding = false;
    }

    /** Has the beast do what the hunt now says. */
    private enact(beast: Hunter, before: Hunt, player: Hunted, isSeen: boolean): void {
        const { hunt } = beast;
        const { figure, maul } = this.hooks;
        if (hunt.state === 'lost' || (hunt.state === 'caught' && hunt.seconds >= overAfter)) {
            this.leave();
            return;
        }
        if (hunt.state === 'caught') {
            if (before.state === 'hunting') {
                maul(beast.kind, beast.feet, huntConfig.caught.silenced);
                this.hooks.growl(undefined);
            }
            if (hunt.seconds >= goneAfter) {
                figure.hide();
                if (before.seconds < goneAfter && this.hooks.dragOff(beast.kind)) {
                    this.leave();
                    return;
                }
            }
            leapAt(beast, player);
        } else {
            this.walk(beast, player);
            if (hunt.speed === 0 && before.speed > 0) this.settle(beast);
            if (hunt.state === 'stone') this.hooks.growl(undefined);
            else {
                const slowing = Math.max(0, before.speed - hunt.speed) / Math.max(player.deltaSeconds, 1e-3);
                this.hooks.growl({
                    kind: beast.kind,
                    feet: beast.feet,
                    effort: clamp(hunt.speed / huntConfig.fastest, 0, 1),
                    slowing: clamp(slowing / huntConfig.slows, 0, 1),
                    nearness: nearnessOf(beast.distance),
                });
            }
        }
        figure.pose(standingOf(beast), beast.pose, eyesOf(hunt), isSeen);
    }

    /** How it is thrown forward while its motor catches, if it does now. */
    private thrownForward(beast: Hunter, deltaSeconds: number): { pace: number; gathers: number } | undefined {
        const { catches } = beasts[beast.kind];
        if (!catches || beast.hunt.state !== 'hunting') return undefined;

        if (isOnStairs(beast)) {
            // Thrown at the foot of a stair, it trips over it.
            if (beast.catchesIn <= 0) {
                beast.catchesIn = untilItCatches(beast.kind);
                beast.stumblesIn = 0;
            }
            return undefined;
        }
        const before = beast.catchesIn;
        beast.catchesIn -= deltaSeconds;
        if (before > 0 && beast.catchesIn <= 0) this.hooks.cry(beast.kind, beast.feet, 'catches');
        if (beast.catchesIn > 0) return undefined;
        if (beast.catchesIn < -catches.seconds) beast.catchesIn = untilItCatches(beast.kind);
        return catches;
    }

    /** Has one on stairs miss its footing, once it is time for it to. */
    private missFooting(beast: Hunter, deltaSeconds: number): void {
        const { hunt, kind, feet } = beast;
        if (!isOnStairs(beast) || hunt.state !== 'hunting' || hunt.speed === 0) return;

        beast.stumblesIn -= deltaSeconds;
        if (beast.stumblesIn > 0) return;

        beast.stumblesIn = untilItStumbles(kind);
        beast.stumbling = 'falling';
        beast.hunt = { ...hunt, speed: 0 };
        // Down by the least there is, so that the next frame has it falling rather than walking.
        beast.pose = { ...beast.pose, low: 1e-3 };
        this.hooks.cry(kind, feet, 'stumbles');
    }

    /** Drops it onto its knees where it missed its footing. */
    private goDown(beast: Hunter, player: Hunted, deltaSeconds: number, isSeen: boolean): void {
        const { stumbles } = beasts[beast.kind];
        const low = Math.min(onItsKnees, beast.pose.low + (onItsKnees * deltaSeconds) / (stumbles?.falls ?? 1));
        if (low === onItsKnees) {
            beast.stumbling = 'rising';
            this.hooks.tread(beast.kind, beast.feet, 1.4);
        }
        this.holdLow(beast, player, low, isSeen);
    }

    /** Gets it up from where it lay or knelt, `share` more of the way. */
    private getUp(beast: Hunter, player: Hunted, share: number, isSeen: boolean): void {
        const { pose, kind, feet } = beast;
        const { tread, cry } = this.hooks;
        const low = Math.max(0, pose.low - share);
        if (pose.low === 1) cry(kind, feet, 'rouses');
        if (low === 0 && !beast.stumbling) cry(kind, feet, 'stands');
        if (low === 0) beast.stumbling = undefined;
        // Its knee comes down under it, and then its foot.
        if ((pose.low > 0.5 && low <= 0.5) || low === 0) tread(kind, feet, 1.2);
        this.holdLow(beast, player, low, isSeen);
    }

    /** Holds it as far down as `low`, its head turned to the player the more the further up it is. */
    private holdLow(beast: Hunter, { feet }: Hunted, low: number, isSeen: boolean): void {
        const { figure, growl } = this.hooks;
        const towards = turnTo(beast.turn, Math.atan2(feet[0] - beast.feet[0], feet[2] - beast.feet[2]));
        beast.pose = { ...beast.pose, low, headYaw: clamp(towards, -0.55, 0.55) * smoothFraction(1 - low) };
        growl({
            kind: beast.kind,
            feet: beast.feet,
            effort: 1 - low,
            slowing: 0,
            nearness: nearnessOf(beast.distance),
        });
        figure.pose(standingOf(beast), beast.pose, 1 - low, isSeen);
    }

    /** Has a wreck go down again where it stands. */
    private breakDown(beast: Hunter, deltaSeconds: number): void {
        const { wrecked } = beasts[beast.kind];
        const { low } = beast.pose;
        if (!wrecked || low >= 1) return;

        if (low === 0) this.hooks.cry(beast.kind, beast.feet, 'falls');
        beast.pose = { ...beast.pose, low: Math.min(1, low + deltaSeconds / wrecked.falls) };
        if ((low < 0.5 && beast.pose.low >= 0.5) || beast.pose.low === 1) this.hooks.tread(beast.kind, beast.feet, 1.6);
    }

    /** Stone again: it stands until it is left behind out of sight, or at once out of sight where it is in the way. */
    private stand(beast: Hunter, isSeen: boolean, deltaSeconds: number): void {
        this.breakDown(beast, deltaSeconds);
        this.hooks.figure.pose(standingOf(beast), beast.pose, 0, isSeen);
        const isLeft = beast.distance > huntConfig.leaves || !beast.blocks;
        if (isLeft && !isSeen && !this.hooks.couldBeSeen(beast)) this.leave();
    }

    /** It is gone from here: for good if it caught them, and back to its place if not. */
    private leave(): void {
        const { beast } = this;
        const { growl, figure, statues, over } = this.hooks;
        growl(undefined);
        figure.hide();
        this.beast = undefined;
        if (!beast) return;

        const hasCaught = beast.hunt.state === 'caught';
        if (beast.key === undefined) over(hasCaught ? 'caught' : 'lost', beast.feet);
        else if (hasCaught) statues.lose(beast.key);
        else statues.giveBack(beast.key);
    }

    /** It has stopped here. */
    private settle(beast: Hunter): void {
        // Asked before it counts as something in the way itself.
        beast.blocks = false;
        beast.blocks = hasRoomRound(this.hooks.physics, beast.feet, beasts[beast.kind].body.height);
    }

    /** Remembers where the player walks. */
    private keepTrail(player: Vec3): void {
        const { trail, beast } = this;
        const last = trail.at(-1);
        // Set down somewhere else, they have not walked there.
        if (last && !beast && groundDistance(last, player) > strides) trail.length = 0;
        if (!trail.length || groundDistance(trail[trail.length - 1], player) > trailEvery) {
            trail.push([...player]);
            beast?.seeking?.since.push([...player]);
        }
        // What lies before it on its way is still to be walked.
        if (trail.length <= trailMost || beast?.towards === 0) return;

        trail.shift();
        if (beast) beast.towards--;
    }

    /**
     * Has one that always knows where they are look for a shorter way to them now and then, a little each frame, and at
     * once where the way it has is barred.
     */
    private seek(beast: Hunter, player: Vec3, deltaSeconds: number): void {
        const { trail } = this;
        beast.soughtFor += deltaSeconds;
        if (beast.direct) beast.seeking = undefined;
        if (beast.direct || beast.door) return;

        const { seeking } = beast;
        if (!seeking) {
            if (beast.soughtFor >= (beast.barred ? seeks.barred : seeks.every))
                beast.seeking = { finder: this.hooks.findWay(beast.kind, beast.feet, player), since: [] };
            return;
        }
        const found = seeking.finder.advance(seeks.milliseconds);
        if (found === 'looking') return;

        beast.seeking = undefined;
        beast.soughtFor = 0;
        const way = [...found.places, ...seeking.since];
        const left = lengthOf([beast.feet, ...trail.slice(beast.towards)]);
        const isBetter = beast.barred || (found.arrives && lengthOf(way) < left - seeks.shorter);
        if (!isBetter || way.length < 2) return;

        trail.splice(0, trail.length, ...way);
        // It has walked on while it looked.
        const near = way.findIndex((place) => groundDistance(place, beast.feet) < arrived);
        beast.towards = Math.max(0, near);
    }

    /** Has it strike at a shut door that bars its way to `target`, until that gives. */
    private strikeDoor(beast: Hunter, target: Vec3, deltaSeconds: number): void {
        const { holds, every } = stalkConfig.door;
        const door =
            beasts[beast.kind].pace && beast.barred ? this.hooks.doorBefore(beast.kind, beast.feet, target) : undefined;
        if (!door) {
            beast.door = undefined;
            return;
        }
        if (beast.door?.key !== door.key) beast.door = { key: door.key, seconds: 0, blows: 0 };
        const { door: struck } = beast;
        struck.seconds += deltaSeconds;
        if (struck.seconds >= holds) {
            door.breakOpen();
            beast.door = undefined;
        } else if (struck.seconds >= struck.blows * every) {
            struck.blows++;
            door.strike();
        }
    }

    /** Picks which of the places the player walked to make for. */
    private follow(beast: Hunter, player: Vec3, deltaSeconds: number): void {
        const { trail } = this;
        while (beast.towards < trail.length - 1 && groundDistance(beast.feet, trail[beast.towards]) < arrived)
            beast.towards++;
        beast.lookedFor += deltaSeconds;
        if (beast.lookedFor < lookSeconds) return;

        beast.lookedFor = 0;
        beast.direct = this.runsTo(beast.feet, player, beast.kind, true);
        beast.roof = roofOver(this.hooks.physics, beast, this.wayBefore(beast, player));
        if (beast.direct) {
            beast.towards = trail.length - 1;
            return;
        }
        if (beast.roof === 'tooLow') {
            const led = squaredUp(this.hooks.physics, beast.kind, this.wayBefore(beast, player));
            trail.splice(beast.towards, trail.length, ...led);
            return;
        }
        // Cutting a corner of the way they went, where it can.
        const further = Math.min(trail.length - 1, beast.towards + cutsAhead);
        if (further > beast.towards && this.runsTo(beast.feet, trail[further], beast.kind)) beast.towards = further;
    }

    /** The way that lies before it, from where it is. */
    private wayBefore({ feet, direct, towards }: Hunter, player: Vec3): Vec3[] {
        return [feet, ...(direct ? [player] : this.trail.slice(towards))];
    }

    /** Draws the hindquarters of one that crawls after it, and says how far they then lie from the way it faces. */
    private drawAlong(beast: Hunter): number {
        if (!beasts[beast.kind].crawls) return 0;

        const { trailing, bend } = drawnAlong(this.hooks.physics, beast);
        beast.trailing = trailing;
        return bend;
    }

    /** Where a step to `wished` takes it: down on its belly, along the middle of a tunnel rather than along its wall. */
    private stepTo(wished: Vec2, { kind, feet: [x, y, z], pose: { low } }: Hunter): Vec2 {
        const { physics } = this.hooks;
        const { body, crawls } = beasts[kind];
        if (crawls && low > 0) {
            const [toX, toZ] = physics.resolveCircle(wished, lerp(body.radius, crawls.aside, low), y, body.height);
            const [wishedX, wishedZ] = [wished[0] - x, wished[1] - z];
            const onward = (toX - x) * wishedX + (toZ - z) * wishedZ;
            // Too narrow for that, it squeezes through as it can.
            if (onward > 0.3 * (wishedX ** 2 + wishedZ ** 2)) return [toX, toZ];
        }
        return physics.resolveCircle(wished, body.radius, y, body.height);
    }

    /** Takes it as far as its speed does, over the floor, and has it look at the player. */
    private walk(beast: Hunter, { deltaSeconds, feet, eyeHeight }: Hunted): void {
        const { physics, mayGo } = this.hooks;
        const target = beast.direct ? feet : this.trail[beast.towards];
        const { climbs, head, rears, crawls, wrecked, stumbles } = beasts[beast.kind];
        const [x, y, z] = beast.feet;
        const [dx, dz] = [target[0] - x, target[2] - z];
        const length = Math.max(Math.hypot(dx, dz), 1e-6);
        const step = Math.min(beast.hunt.speed * deltaSeconds, length);
        // Even stopped short it looks a step ahead, to know when the way is open again.
        const look = Math.max(step, 0.05);
        const wished: Vec2 = [x + (dx / length) * look, z + (dz / length) * look];
        const [toX, toZ] = this.stepTo(wished, beast);
        const floor = physics.floorAt([toX, toZ], y);
        const isStuck = distanceBetween([x, z], [toX, toZ]) < 0.1 * look;
        // At the end of a way that leads no nearer, it stands and waits.
        const isEnd = !beast.direct && beast.towards >= this.trail.length - 1 && length < 0.05;
        beast.barred =
            isStuck ||
            isEnd ||
            floor.water ||
            Math.abs(floor.height - y) > climbs ||
            !mayGo([toX, floor.height, toZ], beast.kind);
        this.strikeDoor(beast, target, deltaSeconds);
        const { low } = beast.pose;
        const onward = low > 0 ? facingAlong(physics, beast, this.wayBefore(beast, feet)) : Math.atan2(dx, dz);
        const heading = isEnd ? Math.atan2(feet[0] - x, feet[2] - z) : onward;
        const share = beast.barred || beast.hunt.speed === 0 ? 0 : step / look;
        const moved: Vec2 = [lerp(x, toX, share), lerp(z, toZ, share)];
        const under = physics.floorAt(moved, y).height;
        beast.feet = [moved[0], share ? lerp(y, under, dampFactor(9, deltaSeconds)) : y, moved[1]];

        const { pose, hunt } = beast;
        const alive = hunt.speed / lerp(huntConfig.slowest, crawls?.pace ?? huntConfig.slowest, low);
        const turns = lerp(wrecked?.turns ?? turning.walking, turning.crawling, low) * deltaSeconds;
        const turned = clamp(turnTo(beast.turn, heading), -turns, turns) * clamp(alive, 0, 1);
        beast.turn += turned;
        // Held up, it treads shorter as it slows to a stop.
        const treads = hunt.speed * deltaSeconds * (beast.barred ? 0.4 : 1);
        const walked = beast.tread ? gaitMetres(treads, { turned, speed: hunt.speed, tilt: beast.tilt }) : treads;
        // Its head slows with the rest of it, so that stopped it is stone, and only its eyes are left.
        const ease = dampFactor(3 * clamp(alive, 0, 1), deltaSeconds);
        const rear = rearedUp(pose);
        const slope = this.slopeUnder(moved, under, beast.turn);
        beast.tilt = lerp(beast.tilt, slope * (1 - rear), ease);
        beast.onStairs = stumbles ? smoothstep(...stumbles.slopes, Math.abs(slope)) : 0;
        const toPlayer = turnTo(beast.turn, Math.atan2(feet[0] - x, feet[2] - z));
        const eyes = lerp(lerp(head, rears?.head ?? head, rear), crawls?.head ?? head, low);
        const up = Math.atan2(feet[1] + eyeHeight - (beast.feet[1] + eyes), Math.max(beast.distance, 0.8));
        beast.pose = {
            walked: pose.walked + walked,
            headYaw: lerp(pose.headYaw, clamp(toPlayer, -0.55, 0.55), ease),
            headPitch: lerp(pose.headPitch, clamp(-up * 0.8, -0.6, 0.3), ease),
            gape: lerp(pose.gape, 0.05 + 0.4 * nearnessOf(beast.distance), ease),
            leap: 0,
            coil: 0,
            rear: this.rearedBy(beast, deltaSeconds * clamp(alive, 0, 1)),
            low: loweredBy(beast, deltaSeconds * clamp(alive, 0, 1)),
            bend: this.drawAlong(beast) * smoothFraction(low),
        };
        if (beast.tread) {
            const place = placeOf(beast);
            const from: WolfPlace = { ...place, feet: [x, y, z], turn: beast.turn - turned, walked: pose.walked };
            beast.tread = treadOn(beast.tread, from, place, hunt.speed, this.groundUnder);
        }
        this.hearFeet(beast, pose);
    }

    /** Sounds the feet it set down, and what it dragged, since it held itself as `before`. */
    private hearFeet({ kind, feet, pose }: Hunter, before: BeastPose): void {
        const { tread, scrape } = this.hooks;
        if (kind === 'goat') {
            const fallen = hoovesFallen(before, pose);
            if (fallen) tread(kind, feet, fallen * lerp(0.75, 1, rearedUp(before)));
        }
        if (kind !== 'wreck') return;

        const { stamps, scrapes } = feetFallen(before, pose);
        if (stamps) tread(kind, feet, 1);
        if (scrapes) scrape(kind, feet);
    }

    /** How far the floor at `at` falls the way it faces, in radians, from its forefeet to its hind ones. */
    private slopeUnder([x, z]: Vec2, height: number, turn: number): number {
        const { physics } = this.hooks;
        const [ahead, across] = [Math.sin(turn) * 0.45, Math.cos(turn) * 0.45];
        const fore = physics.floorAt([x + ahead, z + across], height).height;
        const hind = physics.floorAt([x - ahead, z - across], height).height;
        return Math.atan2(clamp(hind - fore, -0.6, 0.6), 0.9);
    }

    /** How far it is reared up after `seconds` more on the move: up near the player with the way open, else down. */
    private rearedBy({ kind, pose: { rear }, distance, direct, feet, roof }: Hunter, seconds: number): number {
        const { rears } = beasts[kind];
        if (!rears) return 0;

        const within = rears.within + (rear > 0.5 ? staysUp : 0);
        const wants = direct && roof === 'high' && distance < within && this.hooks.mayRear(feet);
        return clamp(rear + ((wants ? 1 : -1) * seconds) / rears.seconds, 0, 1);
    }

    /**
     * The places it could go in a straight line from `from`, out along `direction`, as far as `furthest`. It needs room
     * for its body only up to `narrows` metres out.
     */
    private runFrom(from: Vec3, direction: Vec2, furthest: number, kind: Beast, narrows: number): Vec3[] {
        const { physics, mayGo } = this.hooks;
        const { body, climbs } = beasts[kind];
        const places: Vec3[] = [];
        let height = from[1];
        for (let start = stride; start <= furthest; start += stride * together) {
            const level = height;
            const batch: Vec3[] = [];
            const [wide, narrow]: [Vec2[], Vec2[]] = [[], []];
            for (let i = 0; i < together && start + i * stride <= furthest; i++) {
                const distance = start + i * stride;
                const point: Vec2 = [from[0] + direction[0] * distance, from[2] + direction[1] * distance];
                const floor = physics.floorAt(point, height);
                const isOpen =
                    !floor.water &&
                    Math.abs(floor.height - height) <= climbs &&
                    mayGo([point[0], floor.height, point[1]], kind);
                if (!isOpen) return places;

                height = floor.height;
                batch.push([point[0], height, point[1]]);
                (distance <= narrows ? wide : narrow).push(point);
            }
            if (physics.isAnyBlocked(wide, level, body.height, body.radius)) return places;
            if (physics.isAnyBlocked(narrow, level, body.height, leapt.radius)) return places;

            places.push(...batch);
        }
        return places;
    }

    /**
     * Whether such a beast could walk straight from `from` to `to`, and come out on the same floor, or come near enough
     * to leap where `to` is the player.
     */
    private runsTo(from: Vec3, to: Vec3, kind: Beast, isPlayer = false): boolean {
        const length = groundDistance(from, to);
        if (length < stride) return Math.abs(from[1] - to[1]) < sameFloor;

        const direction: Vec2 = [(to[0] - from[0]) / length, (to[2] - from[2]) / length];
        const steps = Math.floor(length / stride + 1e-6);
        const run = this.runFrom(
            from,
            direction,
            steps * stride + 1e-6,
            kind,
            isPlayer ? length - leapt.within : length,
        );
        return run.length >= steps && Math.abs((run.at(-1) ?? from)[1] - to[1]) < sameFloor;
    }
}
