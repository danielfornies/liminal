import { caughtTimes, type Hunt, huntBegun } from '../design/huntingBeasts';
import {
    eyesKindled,
    fromMouth,
    type Look,
    lidsOpen,
    looksIn,
    loomingAt,
    lurkingConfig,
    lyingAt,
} from '../design/lurkingWolf';
import type { BeastStanding } from '../rendering/BeastFigure';
import type { BeastPose } from '../rendering/beastPose';
import { gaitMetres, treadBegun, treadOn, type WolfTread } from '../rendering/wolfTread';
import { groundDistance } from '../shared/geometry';
import { clamp, dampFactor, lerp, turnTo } from '../shared/math';
import type { Lair, WolfBreed } from '../types/chunk';
import type { Vec2, Vec3 } from '../types/geometry';
import type { Collider } from '../types/world';
import { leapAt, nearnessOf } from './BeastHunt';
import type { WorldPhysics } from './WorldPhysics';
import { headOf } from './wolfSpring';

/** How the wolf is drawn now: how it stands, how brightly its eyes burn, how far their lids are open and how far they loom. */
export type LurkingLook = { standing: BeastStanding; pose: BeastPose; burning: number; lids: number; looming: number };

export type LurkingHooks = {
    physics: Pick<WorldPhysics, 'floorAt' | 'drawnFloorAt' | 'resolveCircle'>;
    figure: {
        /** Gets it ready to stand, a little more each time it is asked, and says whether it is. */
        prepare: () => boolean;
        show: () => void;
        hide: () => void;
        pose: (look: LurkingLook) => void;
    };
    /** Whether any of it, standing there, might be seen now. */
    couldBeSeen: (standing: BeastStanding) => boolean;
    /** Has its voice loaded, for its growl to begin the moment its eyes open. Called every frame while it waits. */
    readyVoice: () => void;
    /** Growls from where it is, `effort` from 0 still to 1 at its fastest; without it, it is silent. */
    growl: (from: { feet: Vec3; effort: number; nearness: number } | undefined) => void;
    /** It has the player: its snarl, broken off after `seconds`. */
    maul: (at: Vec3, seconds: number) => void;
    /** In the dark, it is dead, and the player lies beside it. */
    slain: (lair: Lair) => void;
};

/** What the player does this frame. */
export type LurkedFor = {
    deltaSeconds: number;
    feet: Vec3;
    eyeHeight: number;
    look: Look;
};

/** Where it has come to: lying in the dark, looking out of it, coming, at their throat, or dead. */
type Phase =
    | { kind: 'waits' }
    | { kind: 'wakes'; seconds: number }
    | { kind: 'comes'; nearest: number; heldFor: number }
    | { kind: 'caught' }
    | { kind: 'dead' };

type Wolf = Omit<BeastStanding, 'paws'> & {
    kind: 'wolf';
    breed: WolfBreed;
    key: string;
    lair: Lair;
    hunt: Hunt;
    pose: BeastPose;
    phase: Phase;
    /** Its paws, while it lives. */
    tread?: WolfTread;
};

/** How it lies dead: on its side, its legs drawn up and its jaws open. */
const deadPose: BeastPose = {
    walked: 0.2,
    headYaw: 0.35,
    headPitch: -0.3,
    gape: 0.5,
    leap: 0,
    coil: 0,
    rear: 0,
    low: 0.55,
    bend: 0,
};

/** How it lies waiting, its head on its paws. */
const lyingPose: BeastPose = { ...deadPose, walked: 0, headYaw: 0, headPitch: 0, gape: 0.04, low: 1 };

const facingOut = ({ outward }: Lair): number => Math.atan2(outward[0], outward[1]);

/** The wolf in the tunnel at the end of the swamp (`design/lurkingWolf.ts`). */
export class LurkingWolf {
    private wolf?: Wolf;
    /** Metres from it to the player. */
    private distance = Number.POSITIVE_INFINITY;

    /** @param memory Whether it is dead in this world, set once it is. */
    constructor(
        private readonly hooks: LurkingHooks,
        private readonly memory: { wolfSlain?: true },
    ) {}

    /** The hunt as it goes, how far off it is and where its head is, while it comes for the player or has them. */
    get now(): { hunt: Hunt; distance: number; head: Vec3 } | undefined {
        const { wolf } = this;
        return wolf && (wolf.phase.kind === 'comes' || wolf.phase.kind === 'caught')
            ? { hunt: wolf.hunt, distance: this.distance, head: headOf(wolf) }
            : undefined;
    }

    /** Whether it has seen the player and is not done with them. */
    get isAwake(): boolean {
        const kind = this.wolf?.phase.kind;
        return kind === 'wakes' || kind === 'comes' || kind === 'caught';
    }

    /** Dead, it lies in the way. */
    colliders(): Collider[] {
        const { wolf } = this;
        if (wolf?.phase.kind !== 'dead') return [];

        const [x, bottom, z] = wolf.feet;
        const { long, radius, high } = lurkingConfig.dead;
        const [ahead, across] = [Math.sin(wolf.turn) * long, Math.cos(wolf.turn) * long];
        const [from, to]: [Vec2, Vec2] = [
            [x - ahead, z - across],
            [x + ahead, z + across],
        ];
        return [{ shape: 'segment', from, to, radius, bottom, top: bottom + high }];
    }

    /** @param found The tunnel nearest the player that stands built, by the key of its room. */
    update(found: { key: string; lair: Lair } | undefined, player: LurkedFor): void {
        const { figure, growl } = this.hooks;
        if (!found) {
            if (this.wolf) {
                figure.hide();
                growl(undefined);
            }
            this.wolf = undefined;
            return;
        }
        if (this.wolf?.key !== found.key) {
            if (!figure.prepare()) return;

            this.wolf = this.laidIn(found.key, found.lair);
            figure.show();
        }
        const { wolf } = this;
        if (!wolf) return;

        this.distance = groundDistance(wolf.feet, player.feet);
        if (player.deltaSeconds > 0) this.advance(wolf, player);
        // By now it may lie elsewhere.
        this.show(this.wolf);
    }

    /** The wolf as it is found in `lair`: lying there, or dead before it. */
    private laidIn(key: string, lair: Lair): Wolf {
        const { wolfSlain } = this.memory;
        const own = {
            kind: 'wolf',
            key,
            lair,
            hunt: huntBegun(),
            tilt: 0,
            size: lurkingConfig.size,
            breed: lurkingConfig.breed,
        } as const;
        if (wolfSlain) return { ...own, ...lair.dead, roll: 1, pose: deadPose, phase: { kind: 'dead' } };

        const [feet, turn] = [lyingAt(lair), facingOut(lair)];
        const tread = treadBegun(
            { breed: own.breed, feet, turn, size: own.size, walked: lyingPose.walked },
            this.groundUnder,
        );
        return { ...own, feet, turn, tread, pose: lyingPose, phase: { kind: 'waits' } };
    }

    /** The ground a paw is set down on. */
    private readonly groundUnder = (at: Vec2, feet: number): number => this.hooks.physics.drawnFloorAt(at, feet);

    private advance(wolf: Wolf, player: LurkedFor): void {
        const { phase, lair } = wolf;
        const { wakes, looksIn: looked } = lurkingConfig;
        if (phase.kind === 'waits') {
            this.hooks.readyVoice();
            if (this.distance < looked.near || looksIn(lair, player.look)) wolf.phase = { kind: 'wakes', seconds: 0 };
        } else if (phase.kind === 'wakes') {
            phase.seconds += player.deltaSeconds;
            const [low, full] = wakes.growls;
            const isStaring = phase.seconds < wakes.opens + wakes.stares;
            const wakesFor = wakes.opens + wakes.stares + wakes.stalks;
            this.growl(wolf, lerp(low, full, clamp(phase.seconds / wakesFor, 0, 1)));
            this.watch(wolf, player);
            // Nobody it has seen is spared the sight of its eyes, however near they already are.
            if (phase.seconds < wakes.opens) return;

            if (!isStaring) this.creep(wolf, player);
            const isLeaving = fromMouth(lair, player.feet).out > wakes.flees;
            if (phase.seconds > wakesFor || this.distance < looked.near || isLeaving)
                wolf.phase = { kind: 'comes', nearest: this.distance, heldFor: 0 };
        } else if (phase.kind === 'comes') this.come(wolf, phase, player);
        else if (phase.kind === 'caught') this.fall(wolf, player);
    }

    /** Turns its head to the player, as far as it goes. */
    private watch(wolf: Wolf, { deltaSeconds, feet, eyeHeight }: LurkedFor): void {
        const { pose } = wolf;
        const [dx, dz] = [feet[0] - wolf.feet[0], feet[2] - wolf.feet[2]];
        const up = Math.atan2(
            feet[1] + eyeHeight - (wolf.feet[1] + lurkingConfig.eyes.up),
            Math.max(this.distance, 0.8),
        );
        const ease = dampFactor(6, deltaSeconds);
        wolf.pose = {
            ...pose,
            headYaw: lerp(pose.headYaw, clamp(turnTo(wolf.turn, Math.atan2(dx, dz)), -0.6, 0.6), ease),
            headPitch: lerp(pose.headPitch, clamp(-up * 0.8, -0.6, 0.3), ease),
            gape: lerp(pose.gape, 0.12 + 0.45 * nearnessOf(this.distance), ease),
        };
    }

    /** Creeps on towards the player on its belly, no faster than its eyes seem to grow in the dark. */
    private creep(wolf: Wolf, { deltaSeconds, feet }: LurkedFor): void {
        const metres = lurkingConfig.wakes.creeps * deltaSeconds;
        this.step(wolf, this.heading(wolf, feet, fromMouth(wolf.lair, wolf.feet)), metres, deltaSeconds);
        this.distance = groundDistance(wolf.feet, feet);
    }

    /** Crawls out of its hole after the player, and runs them down. */
    private come(wolf: Wolf, phase: Extract<Phase, { kind: 'comes' }>, player: LurkedFor): void {
        const { comes, reach, lost, patience, wakes } = lurkingConfig;
        const { deltaSeconds, feet } = player;
        const { out, aside } = fromMouth(wolf.lair, wolf.feet);
        const isOut = out > comes.rises.from;
        const speed = Math.min(
            wolf.hunt.speed + comes.gathers * deltaSeconds,
            lerp(comes.running, comes.crawling, wolf.pose.low),
        );
        wolf.hunt = { ...wolf.hunt, speed, seconds: wolf.hunt.seconds + deltaSeconds };
        const low = clamp(wolf.pose.low + ((isOut ? -1 : 1) * deltaSeconds) / comes.rises.seconds, 0, 1);
        this.step(wolf, this.heading(wolf, feet, { out, aside }), speed * deltaSeconds, deltaSeconds);
        wolf.pose = { ...wolf.pose, low };
        this.watch(wolf, player);
        this.growl(wolf, clamp(0.55 + speed / comes.running, wakes.growls[1], 1));

        this.distance = groundDistance(wolf.feet, feet);
        if (this.distance <= reach && Math.abs(wolf.feet[1] - feet[1]) < 1.2) {
            wolf.hunt = { ...wolf.hunt, state: 'caught', seconds: 0 };
            wolf.phase = { kind: 'caught' };
            this.hooks.maul(wolf.feet, caughtTimes(wolf.kind).silenced);
            this.hooks.growl(undefined);
            return;
        }
        const isNearer = this.distance < phase.nearest - 0.1;
        if (isNearer) phase.nearest = this.distance;
        phase.heldFor = isNearer ? 0 : phase.heldFor + deltaSeconds;
        const isLost = groundDistance(wolf.lair.mouth, feet) > lost || phase.heldFor > patience;
        if (!isLost || this.hooks.couldBeSeen(wolf)) return;

        this.hooks.growl(undefined);
        this.wolf = this.laidIn(wolf.key, wolf.lair);
    }

    /** Where it makes for next: straight for the player once out of its hole or in line with them, or else for the mouth. */
    private heading({ lair, feet }: Wolf, player: Vec3, at: ReturnType<typeof fromMouth>): Vec2 {
        const theirs = fromMouth(lair, player);
        const { mouth, outward, half } = lair;
        if (at.out > 0.4 || (Math.abs(theirs.aside) < half && theirs.out > at.out)) return [player[0], player[2]];
        // They have crept in behind it.
        if (theirs.out < at.out && this.distance < 3) return [player[0], player[2]];

        const next = Math.min(0.9, at.out + 1);
        const floor: Vec2 = [mouth[0] + outward[0] * next, mouth[2] + outward[1] * next];
        return groundDistance(feet, [floor[0], 0, floor[1]]) < 0.05 ? [player[0], player[2]] : floor;
    }

    /** Takes it `metres` towards a point over the ground, round what stands there. */
    private step(wolf: Wolf, [toX, toZ]: Vec2, metres: number, deltaSeconds: number): void {
        const { physics } = this.hooks;
        const { radius, height } = lurkingConfig.body;
        const { size = 1, turn: facing, feet: from } = wolf;
        const { walked } = wolf.pose;
        const [x, y, z] = from;
        const [dx, dz] = [toX - x, toZ - z];
        const length = Math.max(Math.hypot(dx, dz), 1e-6);
        const share = Math.min(metres, length) / length;
        const [nextX, nextZ] = physics.resolveCircle([x + dx * share, z + dz * share], radius, y, height);
        const under = physics.floorAt([nextX, nextZ], y).height;
        wolf.feet = [nextX, lerp(y, under, dampFactor(10, deltaSeconds)), nextZ];
        wolf.turn += clamp(turnTo(wolf.turn, Math.atan2(dx, dz)), -4.5 * deltaSeconds, 4.5 * deltaSeconds);
        const half = 0.45 * lurkingConfig.size;
        const [ahead, across] = [Math.sin(wolf.turn) * half, Math.cos(wolf.turn) * half];
        const fore = physics.floorAt([nextX + ahead, nextZ + across], under).height;
        const hind = physics.floorAt([nextX - ahead, nextZ - across], under).height;
        const slope = Math.atan2(clamp(hind - fore, -0.6 * lurkingConfig.size, 0.6 * lurkingConfig.size), half * 2);
        wolf.tilt = lerp(wolf.tilt, slope, dampFactor(8, deltaSeconds));

        // Held up, it treads shorter.
        const treads = Math.max(groundDistance(from, wolf.feet), metres * 0.4);
        const speed = treads / Math.max(deltaSeconds, 1e-6);
        const turned = wolf.turn - facing;
        wolf.pose = { ...wolf.pose, walked: walked + gaitMetres(treads, { turned, speed, tilt: wolf.tilt, size }) };
        const place = { breed: wolf.breed, feet: wolf.feet, turn: wolf.turn, size, walked: wolf.pose.walked };
        if (wolf.tread)
            wolf.tread = treadOn(
                wolf.tread,
                { ...place, feet: from, turn: facing, walked },
                place,
                speed,
                this.groundUnder,
            );
    }

    /** Leaps, and in the dark that follows it is dead. */
    private fall(wolf: Wolf, player: LurkedFor): void {
        wolf.hunt = { ...wolf.hunt, seconds: wolf.hunt.seconds + player.deltaSeconds };
        leapAt(wolf, player);
        if (wolf.hunt.seconds < caughtTimes(wolf.kind).gone) return;

        this.memory.wolfSlain = true;
        this.wolf = this.laidIn(wolf.key, wolf.lair);
        this.hooks.slain(wolf.lair);
    }

    private growl({ feet }: Wolf, effort: number): void {
        this.hooks.growl({ feet, effort, nearness: nearnessOf(this.distance) });
    }

    private show({ lair, phase, pose, feet, turn, tilt, roll, size, tread }: Wolf): void {
        const { wakes } = lurkingConfig;
        const isLit = phase.kind === 'comes' || phase.kind === 'caught';
        const lids = isLit ? 1 : phase.kind === 'wakes' ? lidsOpen(phase.seconds) : 0;
        const looming = isLit || phase.kind === 'wakes' ? loomingAt(fromMouth(lair, feet).out) : 0;
        const burnsNow = phase.kind === 'caught' ? wakes.springs : lerp(1, wakes.burns, looming);
        const burning = phase.kind === 'wakes' ? eyesKindled(phase.seconds) : lids * burnsNow;
        this.hooks.figure.pose({
            standing: { feet, turn, tilt, roll, size, paws: tread?.paws },
            pose,
            burning,
            lids,
            looming,
        });
    }
}
