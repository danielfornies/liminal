import type { Vec3 } from './geometry';

/** How often a machine goes round, in turns a second (below 0, the other way), and where in its turn it starts, from 0 to 1. */
export type Beat = { rate: number; phase: number };

/**
 * How a part of a machine moves for as long as the player looks at it. Parts driven at one `rate` and `phase` keep
 * time, so a crank, its rod and its piston go round together. Everything is given in the current frame while it is
 * drawn, and is drawn as it stands at the start of its turn. The parts of a machine only look as if they move:
 * what they sweep is kept clear by the colliders around them. See `shared/drives.ts`.
 *
 * - `turn`: round `axis` through `pivot`: a gear, a flywheel, a fan.
 * - `rock`: to and fro about `axis` through `pivot`, `angle` radians each way: a beam, a gauge's needle.
 * - `slide`: to and fro by `travel` each way: a sieve, a carriage, a rattling pipe.
 * - `slam`: hangs still, falls all at once by `travel`, rests there and climbs back: a press, a drop hammer.
 * - `piston`: what the crank at `radius` moves along `up`: up to `2 * radius` down from where it is drawn.
 * - `rod`: from the pin of the crank of `radius` round `axis` through `pivot`, drawn with its pin `radius` over the
 *   pivot, up to a piston {@link rodLength} further. Its crank must turn upright.
 * - `labour`: hauled up by `travel` from where it is drawn in fits and starts, held there straining, and let go: a ram
 *   with too much on it. It lands as its turn begins.
 * - `strung`: a cable slung from `pivot` along `axis`, its middle `sag` metres under the line between its ends. It swings
 *   about that line in the wind, as far as the wind reaches it, and jolts each time what it is tied to lands a blow:
 *   `rate` of them a second, one as its turn begins, or none at 0.
 * - `hawser`: a `strung` cable too thick and heavy to move far: the works' own.
 * - `convey`: along `travel` and back to the start at once, so both ends must be out of sight.
 * - `float`: on standing water at `pivot`, by up to `travel`, which is level, each way: it bobs, tips and slowly turns as it goes.
 *   It reaches `draught` metres under the water, and comes to rest on the floor once that sinks so far.
 * - `arm`: a `link` of a robot's arm standing at `pivot`, drawn straight up, `scale` times the size `armJoints` gives.
 *   Links of one `phase` belong to one robot, which snatches from pose to pose.
 */
export type Drive = MachineDrive | GivesWay;

type MachineDrive = Beat &
    (
        | { kind: 'turn'; pivot: Vec3; axis: Vec3 }
        | { kind: 'rock'; pivot: Vec3; axis: Vec3; angle: number }
        | { kind: 'slide' | 'slam' | 'labour' | 'convey'; travel: Vec3 }
        | { kind: 'piston'; up: Vec3; radius: number }
        | { kind: 'rod'; pivot: Vec3; axis: Vec3; radius: number }
        | { kind: 'strung' | 'hawser'; pivot: Vec3; axis: Vec3; sag: number }
        | { kind: 'float'; pivot: Vec3; travel: Vec3; draught: number }
        | { kind: 'arm'; pivot: Vec3; link: ArmLink; scale: number }
    );

/**
 * How what stands or lies on a shore gives way as the great wave comes in (`design/shoreGives.ts`): it `holds` until so many
 * seconds after the wave has set out. Its `phase`, from 0 to 1, is its luck: how it goes, to those beside it.
 *
 * - `torn`: a board about its middle, `pivot`. It works loose, is thrown up, and is drawn out over the bed.
 * - `felled`: a post with its foot in the bed at `pivot`: it goes over towards the sea and lies there.
 * - `adrift`: a boat, its waterline at `pivot`. It lies on the water, or on the bed once the tide has bared it, and is drawn out.
 */
export type GivesWay = { kind: 'torn' | 'felled' | 'adrift'; pivot: Vec3; holds: number; phase: number };

/** The parts of a robot's arm, each carrying the next: the turntable, the upper arm, the forearm and the tool. */
export type ArmLink = 0 | 1 | 2 | 3;

export type DriveKind = Drive['kind'];

/** What moves a batch of triangles in the shaders: nothing, the wind, or a machine. */
export type Motion = 'still' | 'windborne' | 'driven';

/** What lands with a jolt over and over, where and when, and how heavily: 1 for a press as tall as a house. */
export type Jolt = Beat & { position: Vec3; weight: number };
