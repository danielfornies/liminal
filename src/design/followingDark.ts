import { clamp, smoothstep } from '../shared/math';
import type { Vec2 } from '../types/geometry';
import { uneaseConfig } from './unease';

/**
 * The dark that follows: lamps go out one after another behind the player, up to a front that comes on after
 * them. It moves by how they move. Whoever runs is gained on, whoever stops is waited for, and whoever turns and
 * walks into it drives it off. Played out by `world/Unease.ts` and drawn by `materials/nodes/followingDark.ts`.
 */
export type FollowingDark = {
    /** The unit vector `[x, z]` pointing from the dark to the player: the way they have been going. */
    heading: Vec2;
    /** How far behind the player the front stands, in metres. */
    gap: number;
    /** Seconds the player has stood still, and has walked into it. */
    stoodFor: number;
    facedFor: number;
    seconds: number;
    withdrawing: boolean;
};

/**
 * How the player's body moves this frame: over the ground in metres a second, whatever they push against. `warned` is
 * whether someone in sight holds up a palm to them, so standing still sends the dark off sooner.
 */
export type Pace = { deltaSeconds: number; velocity: Vec2; running: boolean; warned?: boolean };

const { dark } = uneaseConfig;

/** The dark as it sets out, behind someone going `heading`. */
export const darkBehind = (heading: Vec2): FollowingDark => ({
    heading,
    gap: dark.from,
    stoodFor: 0,
    facedFor: 0,
    seconds: 0,
    withdrawing: false,
});

/** `heading` turned towards the way of `velocity`, by at most `most` radians. */
const turnedTowards = ([x, z]: Vec2, [vx, vz]: Vec2, most: number): Vec2 => {
    const turn = clamp(Math.atan2(x * vz - z * vx, x * vx + z * vz), -most, most);
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    return [x * cos - z * sin, x * sin + z * cos];
};

/** Metres a second the front comes on, after someone moving at `speed` and getting `away` from it that fast. */
const comingOn = (gap: number, speed: number, away: number, running: boolean, eagerness: number): number => {
    if (gap > dark.near) return away + dark.arriving;
    if (running) return speed * (1 + dark.gaining * eagerness);

    return away + (gap > dark.follows ? dark.closing : 0);
};

/**
 * Moves the dark on by a frame. `eagerness` scales how fast it gains on a run, 1 as usual. Standing still, the
 * player stops it where it is in the world; it is never closer than arm's length to someone facing it.
 */
export const advanceDark = (
    before: FollowingDark,
    { deltaSeconds, velocity, running, warned }: Pace,
    eagerness = 1,
): FollowingDark => {
    const seconds = before.seconds + deltaSeconds;
    const speed = Math.hypot(...velocity);
    const moving = speed > dark.stillSpeed;
    const facing =
        moving && velocity[0] * before.heading[0] + velocity[1] * before.heading[1] < speed * Math.cos(dark.facing);
    const heading =
        moving && !facing ? turnedTowards(before.heading, velocity, dark.turnRate * deltaSeconds) : before.heading;
    const away = velocity[0] * heading[0] + velocity[1] * heading[1];
    const stoodFor = moving ? 0 : before.stoodFor + deltaSeconds;
    // Further off it cannot be made out yet, so walking its way only holds it there.
    const facedFor = facing && before.gap <= dark.near ? before.facedFor + deltaSeconds : 0;
    const patience = warned ? dark.patienceWarned : dark.patience;
    const withdrawing = before.withdrawing || facedFor >= dark.faced || stoodFor >= patience || seconds >= dark.longest;
    const speedOn = withdrawing
        ? -dark.withdrawing
        : moving && !facing
          ? comingOn(before.gap, speed, away, running, eagerness)
          : 0;
    const gap = before.gap + (away - speedOn) * deltaSeconds;
    return {
        heading,
        gap: facing || withdrawing ? Math.max(gap, Math.min(before.gap, dark.armsLength)) : gap,
        stoodFor,
        facedFor,
        seconds,
        withdrawing,
    };
};

/** Whether the front has come up with the player. */
export const hasCaught = ({ gap, withdrawing }: FollowingDark): boolean => !withdrawing && gap <= dark.caughtAt;

/** Whether the front has drawn so far off that nothing of it is left to see. */
export const isGone = ({ gap, withdrawing }: FollowingDark): boolean => withdrawing && gap >= dark.from;

/** Seconds until the dark is near enough to be noticed by someone who keeps moving. */
export const noticedIn = ({ gap }: FollowingDark): number => Math.max(0, gap - dark.near) / dark.arriving;

/** Where the dark stands in the world: everything `[x, z]` with `x * heading[0] + z * heading[1] < edge` is in it. */
export type DarkFront = {
    heading: Vec2;
    edge: number;
    /** How dark it is behind the front, from 0 to 1. */
    strength: number;
};

/** The front of a dark `gap` metres behind someone standing at `position`. */
export const frontOf = ({ heading, gap }: FollowingDark, position: Vec2, strength: number): DarkFront => ({
    heading,
    edge: position[0] * heading[0] + position[1] * heading[1] - gap,
    strength,
});

/** How much light a lamp at `[x, z]` still gives, from 0 to 1: it dies as the front passes it. */
export const lampBefore = ({ heading, edge, strength }: DarkFront, [x, z]: Vec2): number =>
    1 - strength * smoothstep(dark.lampSoftness, -dark.lampSoftness, x * heading[0] + z * heading[1] - edge);
