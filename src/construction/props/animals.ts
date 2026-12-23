import { type Scan, type ScanId, scanIds, scans } from '../../design/scans';
import type { MaterialKey } from '../../materials/materialCatalog';
import { hash, SeededRandom } from '../../shared/random';
import type { PropPlacement, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addFloorBreach } from '../elements/breach';
import type { MeshBatcher } from '../MeshBatcher';
import { type Decay, decayKinds, drawDecayed } from '../sculpt/degenerate';
import { scanBounds } from '../sculpt/scans';
import { drawScan, type ScanVision, scanVisionOf, visionReach } from '../sculpt/scanVisions';
import {
    capsule,
    clipped,
    displace,
    ellipsoid,
    roundCone,
    type Solid,
    smoothUnion,
    subtract,
    torus,
    valueNoise,
    warp,
} from '../sculpt/sdf';
import { drawHumanHead, lerp3, minus, plus, times, unit } from './figures';

/**
 * Animals for plinths, pools and plazas: smooth, faceless beasts and birds, fish and whales, built as
 * distance fields exactly as the people of `figures.ts` are, so they are carved from one piece and come
 * apart the same ways. An animal faces +z with its feet (or its belly, or its coil) on y = 0, at the size
 * of the real animal, and its placement's pose scales it up to a colossus.
 */

export type AnimalSpecies =
    | 'horse'
    | 'stag'
    | 'dog'
    | 'cat'
    | 'lion'
    | 'bear'
    | 'bull'
    | 'elephant'
    | 'ram'
    | 'wolf'
    | 'hare'
    | 'owl'
    | 'heron'
    | 'swan'
    | 'carp'
    | 'whale'
    | 'tortoise'
    | 'snake';

/**
 * How an animal is set. `standing` is the plain stance of its kind, `grazing` has its head down to the
 * ground, `sitting` is on its haunches, `lying` is down on its belly, `curled` is asleep (a coil, a tucked
 * head, an arch), `rearing` is up on its hind legs or raised from the ground, `calling` has its head
 * thrown back: a howl, a roar, a trumpet, spread wings.
 */
export type AnimalPose = 'standing' | 'grazing' | 'sitting' | 'lying' | 'curled' | 'rearing' | 'calling';

/**
 * How a sculptor saw an animal. `natural` is the animal as it is; the rest are a dream of one: drawn out
 * thin and tall, bored through with holes, melting into a pool, with a row of legs too many, with a second
 * head, or a smooth egg where the head should be.
 */
export type AnimalStyle =
    'natural' | 'elongated' | 'hollow' | 'melting' | 'manyLegged' | 'twoHeaded' | 'eggHead' | 'headless';

/** The poses each species is carved in. */
export const animalPoses: Record<AnimalSpecies, readonly AnimalPose[]> = {
    horse: ['standing', 'standing', 'grazing', 'rearing', 'lying', 'calling'],
    stag: ['standing', 'standing', 'grazing', 'lying', 'calling'],
    dog: ['standing', 'sitting', 'sitting', 'lying', 'curled', 'calling'],
    cat: ['sitting', 'sitting', 'standing', 'lying', 'curled'],
    lion: ['standing', 'sitting', 'lying', 'lying', 'calling'],
    bear: ['standing', 'sitting', 'rearing', 'curled'],
    bull: ['standing', 'grazing', 'lying'],
    elephant: ['standing', 'standing', 'calling'],
    ram: ['standing', 'grazing', 'lying', 'rearing'],
    wolf: ['standing', 'sitting', 'curled', 'calling'],
    hare: ['sitting', 'sitting', 'lying', 'rearing', 'standing'],
    owl: ['standing', 'sitting', 'calling'],
    heron: ['standing', 'grazing', 'sitting', 'calling'],
    swan: ['standing', 'grazing', 'sitting', 'calling'],
    carp: ['standing', 'rearing', 'curled', 'lying'],
    whale: ['lying', 'rearing', 'curled'],
    tortoise: ['standing', 'curled', 'rearing'],
    snake: ['curled', 'rearing', 'lying'],
};

export const animalSpecies = Object.keys(animalPoses) as AnimalSpecies[];

/** The animals that stand in water without drowning: a plinth under the surface, legs and all. */
export const waterAnimals: readonly AnimalSpecies[] = ['heron', 'swan', 'carp', 'whale', 'tortoise', 'snake'];

/** What a species is, for a sculptor choosing a size and a hand: its kind, and the place it belongs. */
export type AnimalKind = 'beast' | 'bird' | 'water' | 'crawler';

export const animalKind: Record<AnimalSpecies, AnimalKind> = {
    horse: 'beast',
    stag: 'beast',
    dog: 'beast',
    cat: 'beast',
    lion: 'beast',
    bear: 'beast',
    bull: 'beast',
    elephant: 'beast',
    ram: 'beast',
    wolf: 'beast',
    hare: 'beast',
    owl: 'bird',
    heron: 'bird',
    swan: 'bird',
    carp: 'water',
    whale: 'water',
    tortoise: 'crawler',
    snake: 'crawler',
};

// ---------------------------------------------------------------------------------------------------------
// Building blocks

/** The parts of one animal, melted together later, with the box they all lie in. */
class Kit {
    readonly parts: Solid[] = [];
    readonly low: Vec3 = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
    readonly high: Vec3 = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
    /** Hollows carved out of the melted whole: the sockets of eyes, nostrils, the cup of an ear. */
    private readonly cuts: Solid[] = [];
    /** Forms set into the melted whole with a crisp edge, within its reach: eyeballs, joints, muscle, claws. */
    private readonly inlays: Solid[] = [];

    private reach(point: Vec3, radii: Vec3): void {
        for (let axis = 0; axis < 3; axis++) {
            this.low[axis] = Math.min(this.low[axis], point[axis] - radii[axis]);
            this.high[axis] = Math.max(this.high[axis], point[axis] + radii[axis]);
        }
    }

    rod(a: Vec3, b: Vec3, ra: number, rb = ra): void {
        this.parts.push(roundCone(a, b, ra, rb));
        this.reach(a, [ra, ra, ra]);
        this.reach(b, [rb, rb, rb]);
    }

    /** A rod through each point in turn, the radius easing from one `radii` entry to the next. */
    chain(points: readonly Vec3[], radii: readonly number[]): void {
        for (let i = 1; i < points.length; i++) this.rod(points[i - 1], points[i], radii[i - 1], radii[i]);
    }

    blob(center: Vec3, radii: Vec3, up?: Vec3): void {
        this.parts.push(ellipsoid(center, radii, up));
        const widest = Math.max(...radii);
        this.reach(center, up ? [widest, widest, widest] : radii);
    }

    /** A torus lying in the plane square to `up`, for a coil or a ring of body. */
    ring(center: Vec3, radius: number, tube: number, up: Vec3 = [0, 1, 0]): void {
        this.parts.push(torus(center, radius, tube, up));
        const reach = radius + tube;
        this.reach(center, [reach, reach, reach]);
    }

    /** A hollow `radii` across at `center`, carved once everything is melted. */
    hollow(center: Vec3, radii: Vec3, up?: Vec3): void {
        this.cuts.push(ellipsoid(center, radii, up));
    }

    /** A groove along a rod from `a` to `b`, carved once everything is melted. */
    groove(a: Vec3, b: Vec3, radius: number): void {
        this.cuts.push(roundCone(a, b, radius, radius));
    }

    /** A form `radii` across at `center`, set in once everything is melted; it never widens the animal's reach. */
    set(center: Vec3, radii: Vec3, up?: Vec3): void {
        this.inlays.push(ellipsoid(center, radii, up));
    }

    /** A rod set in like {@link set}. */
    setRod(a: Vec3, b: Vec3, ra: number, rb = ra): void {
        this.inlays.push(roundCone(a, b, ra, rb));
    }

    /** The melted whole, its joins filleted about `blend` wide. */
    solid(blend: number): Solid {
        const margin = blend * 0.4 + 0.02;
        const melted = smoothUnion(blend, ...this.parts);
        const carved = this.cuts.length ? subtract(melted, smoothUnion(0.006, ...this.cuts), 0.008) : melted;
        const set = this.inlays.length ? smoothUnion(0.01, carved, ...this.inlays) : carved;
        return {
            field: set.field,
            bounds: [
                [this.low[0] - margin, this.low[1] - margin, this.low[2] - margin],
                [this.high[0] + margin, this.high[1] + margin, this.high[2] + margin],
            ],
        };
    }
}

/** What a builder hands back: the solid, and the middle of its body, where a hole is bored or a drip starts. */
type Built = {
    solid: Solid;
    core: Vec3;
    legs: readonly Vec3[];
    /** Where the head is, or would be: for a head to be put on in its place. */
    head?: Vec3;
    /** The top of the back, where something may sit. */
    seat?: Vec3;
};

/** How an animal is dreamt, as the builders read it: extra pairs of legs, how many heads, an egg for a head. */
type Dream = { legPairs: number; heads: 1 | 2; egg: boolean; headless: boolean };

const dreamOf = (style: AnimalStyle): Dream => ({
    legPairs: style === 'manyLegged' ? 3 : 0,
    heads: style === 'twoHeaded' ? 2 : 1,
    egg: style === 'eggHead',
    headless: style === 'headless',
});

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

/** A point `x` across, `y` up and `z` ahead in the frame of something facing `forward` with `up` above it. */
const framed =
    (center: Vec3, yaw: number, pitch: number) =>
    (x: number, y: number, z: number): Vec3 => {
        // Pitch is the snout's tilt downwards; yaw swings the whole frame about the vertical.
        const [sp, cp, sy, cy] = [Math.sin(pitch), Math.cos(pitch), Math.sin(yaw), Math.cos(yaw)];
        const [px, py, pz] = [x, y * cp - z * sp, y * sp + z * cp];
        return [center[0] + px * cy + pz * sy, center[1] + py, center[2] - px * sy + pz * cy];
    };

// ---------------------------------------------------------------------------------------------------------
// Four-legged animals

type Ears = 'pointed' | 'tall' | 'round' | 'floppy' | 'small' | 'flap' | 'cat';
type Tail = 'whip' | 'brush' | 'stub' | 'rope' | 'long';
type Extra = 'mane' | 'ruff' | 'antlers' | 'horns' | 'curlHorns' | 'trunk' | 'hump' | 'beard';

type QuadSpec = {
    /** From the middle of the hips to the middle of the chest. */
    length: number;
    /** The height of the spine over the ground when it stands. */
    stand: number;
    /** The radius of the chest and of the hips. */
    chest: number;
    hip: number;
    /** How wide the body is against how tall: 1 round, less narrow. */
    wide: number;
    leg: { top: number; foot: number; stance: number; hock: number };
    neck: { length: number; angle: number; radius: number };
    head: { size: number; snout: number; snoutRadius: number; pitch: number };
    ears: Ears;
    tail: Tail;
    extras: readonly Extra[];
    /** Whether it lies with its legs folded under it, as a cow does, rather than stretched ahead, as a lion. */
    folds?: boolean;
    /** Whether it sits to call (a howling dog) and not stand. */
    callsSitting?: boolean;
};

const quadSpecs: Record<
    'horse' | 'stag' | 'dog' | 'cat' | 'lion' | 'bear' | 'bull' | 'elephant' | 'ram' | 'wolf' | 'hare',
    QuadSpec
> = {
    horse: {
        length: 1.05,
        stand: 1.3,
        chest: 0.31,
        hip: 0.3,
        wide: 0.78,
        leg: { top: 0.085, foot: 0.04, stance: 0.14, hock: 0.13 },
        neck: { length: 0.72, angle: 0.95, radius: 0.15 },
        head: { size: 0.145, snout: 0.3, snoutRadius: 0.085, pitch: 0.9 },
        ears: 'pointed',
        tail: 'whip',
        extras: ['mane'],
        folds: true,
    },
    stag: {
        length: 0.95,
        stand: 1.1,
        chest: 0.25,
        hip: 0.24,
        wide: 0.72,
        leg: { top: 0.06, foot: 0.028, stance: 0.11, hock: 0.11 },
        neck: { length: 0.6, angle: 0.95, radius: 0.11 },
        head: { size: 0.1, snout: 0.22, snoutRadius: 0.055, pitch: 0.85 },
        ears: 'tall',
        tail: 'stub',
        extras: ['antlers'],
        folds: true,
    },
    dog: {
        length: 0.55,
        stand: 0.56,
        chest: 0.15,
        hip: 0.14,
        wide: 0.8,
        leg: { top: 0.055, foot: 0.03, stance: 0.085, hock: 0.09 },
        neck: { length: 0.2, angle: 0.85, radius: 0.08 },
        head: { size: 0.085, snout: 0.12, snoutRadius: 0.042, pitch: 0.4 },
        ears: 'floppy',
        tail: 'brush',
        extras: [],
        callsSitting: true,
    },
    cat: {
        length: 0.34,
        stand: 0.26,
        chest: 0.085,
        hip: 0.09,
        wide: 0.85,
        leg: { top: 0.035, foot: 0.021, stance: 0.05, hock: 0.07 },
        neck: { length: 0.09, angle: 1.0, radius: 0.05 },
        head: { size: 0.062, snout: 0.035, snoutRadius: 0.032, pitch: 0.2 },
        ears: 'cat',
        tail: 'long',
        extras: [],
    },
    lion: {
        length: 0.85,
        stand: 0.85,
        chest: 0.24,
        hip: 0.2,
        wide: 0.82,
        leg: { top: 0.09, foot: 0.055, stance: 0.13, hock: 0.09 },
        neck: { length: 0.28, angle: 0.55, radius: 0.15 },
        head: { size: 0.13, snout: 0.11, snoutRadius: 0.075, pitch: 0.3 },
        ears: 'round',
        tail: 'rope',
        extras: ['ruff'],
        callsSitting: false,
    },
    bear: {
        length: 0.75,
        stand: 0.82,
        chest: 0.3,
        hip: 0.3,
        wide: 0.92,
        leg: { top: 0.125, foot: 0.07, stance: 0.17, hock: 0.04 },
        neck: { length: 0.2, angle: 0.4, radius: 0.18 },
        head: { size: 0.13, snout: 0.15, snoutRadius: 0.07, pitch: 0.3 },
        ears: 'round',
        tail: 'stub',
        extras: [],
    },
    bull: {
        length: 1.0,
        stand: 1.25,
        chest: 0.36,
        hip: 0.3,
        wide: 0.88,
        leg: { top: 0.09, foot: 0.045, stance: 0.17, hock: 0.1 },
        neck: { length: 0.42, angle: 0.3, radius: 0.2 },
        head: { size: 0.165, snout: 0.2, snoutRadius: 0.11, pitch: 0.7 },
        ears: 'small',
        tail: 'rope',
        extras: ['horns', 'hump'],
        folds: true,
    },
    elephant: {
        length: 1.5,
        stand: 2.0,
        chest: 0.68,
        hip: 0.62,
        wide: 0.85,
        leg: { top: 0.28, foot: 0.2, stance: 0.38, hock: 0.03 },
        neck: { length: 0.32, angle: 0.15, radius: 0.42 },
        head: { size: 0.4, snout: 0, snoutRadius: 0.2, pitch: 0.35 },
        ears: 'flap',
        tail: 'rope',
        extras: ['trunk'],
    },
    ram: {
        length: 0.6,
        stand: 0.72,
        chest: 0.2,
        hip: 0.19,
        wide: 0.8,
        leg: { top: 0.05, foot: 0.028, stance: 0.09, hock: 0.07 },
        neck: { length: 0.26, angle: 0.75, radius: 0.09 },
        head: { size: 0.085, snout: 0.13, snoutRadius: 0.055, pitch: 0.7 },
        ears: 'small',
        tail: 'stub',
        extras: ['curlHorns', 'beard'],
        folds: true,
    },
    wolf: {
        length: 0.75,
        stand: 0.76,
        chest: 0.16,
        hip: 0.14,
        wide: 0.74,
        leg: { top: 0.052, foot: 0.03, stance: 0.08, hock: 0.1 },
        neck: { length: 0.28, angle: 0.75, radius: 0.085 },
        head: { size: 0.09, snout: 0.17, snoutRadius: 0.048, pitch: 0.45 },
        ears: 'pointed',
        tail: 'brush',
        extras: [],
        callsSitting: true,
    },
    hare: {
        length: 0.3,
        stand: 0.3,
        chest: 0.1,
        hip: 0.13,
        wide: 0.8,
        leg: { top: 0.045, foot: 0.02, stance: 0.06, hock: 0.2 },
        neck: { length: 0.07, angle: 1.0, radius: 0.055 },
        head: { size: 0.06, snout: 0.055, snoutRadius: 0.038, pitch: 0.3 },
        ears: 'tall',
        tail: 'stub',
        extras: [],
    },
};

/** Cups the front of an ear running from `base` to `tip`, as the inside of an ear is hollow. */
const cupEar = (k: Kit, hs: number, base: Vec3, tip: Vec3, at: (x: number, y: number, z: number) => Vec3): void => {
    const length = Math.hypot(...minus(tip, base));
    const forward = unit(minus(at(0, 0, 1), at(0, 0, 0)));
    k.hollow(
        plus(lerp3(base, tip, 0.5), times(forward, hs * 0.15)),
        [hs * 0.13, length * 0.34, hs * 0.1],
        unit(minus(tip, base)),
    );
};

/** The eyes and nostrils of a four-legged animal's head: a socket round each eyeball, a hollow in each nostril. */
const carveFace = (k: Kit, spec: QuadSpec, at: (x: number, y: number, z: number) => Vec3, up: Vec3): void => {
    const hs = spec.head.size;
    const front = spec.head.snout > 0 && spec.head.snout < 0.16 ? 0.62 : 0.72;
    for (const side of [-1, 1]) {
        // On the skull's skin, found by scaling a direction to the head's radii.
        const [dx, dy, dz] = [side * 0.6, 0.24, front];
        const scale = 1 / Math.hypot(dx / 0.85, dy / 0.95, dz / 1.1);
        const eye = at(dx * scale * hs, dy * scale * hs, dz * scale * hs);
        const outward = unit(minus(at(dx / 0.85, dy / 0.95, dz / 1.1), at(0, 0, 0)));
        k.hollow(eye, [hs * 0.34, hs * 0.34, hs * 0.34], up);
        k.set(minus(eye, times(outward, hs * 0.07)), [hs * 0.25, hs * 0.25, hs * 0.25], up);
        // The brow over it.
        k.set(plus(eye, plus(times(up, hs * 0.2), times(outward, -hs * 0.1))), [hs * 0.3, hs * 0.1, hs * 0.2], up);
        if (spec.head.snout <= 0) continue;

        const sr = spec.head.snoutRadius;
        k.hollow(
            at(side * sr * 0.42, -hs * 0.32 + sr * 0.12, hs * 0.55 + spec.head.snout + sr * 0.82),
            [sr * 0.26, sr * 0.2, sr * 0.3],
            up,
        );
    }
};

/** The head of a four-legged animal at `center`, its snout tilted `pitch` down and swung `yaw` aside. */
const drawHead = (
    k: Kit,
    spec: QuadSpec,
    center: Vec3,
    pitch: number,
    yaw: number,
    pose: AnimalPose,
    egg: boolean,
): Vec3 => {
    const hs = spec.head.size;
    const at = framed(center, yaw, pitch);
    const up = unit(minus(at(0, 1, 0), center));
    if (egg) {
        k.blob(at(0, hs * 0.25, hs * 0.2), [hs * 1.05, hs * 1.55, hs * 1.15], up);
        return center;
    }
    k.blob(center, [hs * 0.85, hs * 0.95, hs * 1.1], up);
    if (spec.head.snout > 0) {
        const nose = spec.head.snout;
        k.rod(
            at(0, -hs * 0.25, hs * 0.55),
            at(0, -hs * 0.32, hs * 0.55 + nose),
            spec.head.snoutRadius * 1.25,
            spec.head.snoutRadius,
        );
    } else {
        k.blob(at(0, -hs * 0.2, hs * 0.55), [hs * 0.55, hs * 0.6, hs * 0.5], up);
    }
    const earBase = (side: number): Vec3 => at(side * hs * 0.5, hs * 0.72, -hs * 0.2);
    for (const side of [-1, 1]) {
        switch (spec.ears) {
            case 'pointed':
                k.rod(earBase(side), at(side * hs * 0.6, hs * 1.75, -hs * 0.45), hs * 0.3, hs * 0.06);
                cupEar(k, hs, earBase(side), at(side * hs * 0.6, hs * 1.75, -hs * 0.45), at);
                break;
            case 'tall':
                k.rod(earBase(side), at(side * hs * 0.9, hs * 2.9, -hs * 0.9), hs * 0.3, hs * 0.07);
                cupEar(k, hs, earBase(side), at(side * hs * 0.9, hs * 2.9, -hs * 0.9), at);
                break;
            case 'cat':
                k.rod(earBase(side), at(side * hs * 0.55, hs * 1.65, -hs * 0.1), hs * 0.38, hs * 0.05);
                cupEar(k, hs, earBase(side), at(side * hs * 0.55, hs * 1.65, -hs * 0.1), at);
                break;
            case 'round':
                k.blob(at(side * hs * 0.62, hs * 0.85, -hs * 0.15), [hs * 0.16, hs * 0.3, hs * 0.3], up);
                break;
            case 'floppy':
                k.rod(earBase(side), at(side * hs * 1.2, -hs * 0.3, -hs * 0.5), hs * 0.28, hs * 0.1);
                break;
            case 'small':
                k.rod(earBase(side), at(side * hs * 1.35, hs * 0.55, -hs * 0.35), hs * 0.2, hs * 0.07);
                break;
            case 'flap':
                k.blob(at(side * hs * 1.0, hs * 0.1, -hs * 0.25), [hs * 0.09, hs * 1.15, hs * 1.0], up);
                break;
        }
    }
    carveFace(k, spec, at, up);
    for (const extra of spec.extras) {
        switch (extra) {
            case 'antlers':
                for (const side of [-1, 1]) {
                    const size = hs * 3.4;
                    const base = at(side * hs * 0.4, hs * 0.85, -hs * 0.25);
                    const beam: Vec3[] = [
                        base,
                        at(side * hs * 0.9, hs * 1.7, -hs * 0.85),
                        at(side * hs * 1.5, hs * 2.9, -hs * 1.1),
                        at(side * hs * 1.5, hs * 4.1, -hs * 0.5),
                        at(side * hs * 1.1, hs * 5.1, hs * 0.1),
                    ];
                    k.chain(beam, [hs * 0.2, hs * 0.16, hs * 0.13, hs * 0.1, hs * 0.05]);
                    k.set(base, [hs * 0.3, hs * 0.16, hs * 0.3], up);
                    for (const [from, tip] of [
                        [1, at(side * hs * 1.9, hs * 2.3, hs * 0.5)],
                        [2, at(side * hs * 2.9, hs * 4.0, -hs * 0.6)],
                        [3, at(side * hs * 2.5, hs * 5.2, hs * 0.4)],
                        [4, at(side * hs * 0.4, hs * 6, -hs * 0.2)],
                    ] as const)
                        k.rod(beam[from], tip, hs * 0.1, hs * 0.035);
                    void size;
                }
                break;
            case 'horns':
                for (const side of [-1, 1])
                    k.chain(
                        [
                            at(side * hs * 0.7, hs * 0.55, -hs * 0.1),
                            at(side * hs * 1.7, hs * 0.75, -hs * 0.15),
                            at(side * hs * 2.3, hs * 1.3, hs * 0.15),
                            at(side * hs * 2.4, hs * 2.2, hs * 0.5),
                        ],
                        [hs * 0.26, hs * 0.2, hs * 0.14, hs * 0.04],
                    );
                break;
            case 'curlHorns':
                for (const side of [-1, 1]) {
                    const curl: Vec3[] = [];
                    for (let step = 0; step < 7; step++) {
                        const angle = Math.PI / 2 + step * 0.78;
                        const radius = hs * (1.05 - step * 0.09);
                        curl.push(
                            at(
                                side * (hs * 0.55 + step * hs * 0.1),
                                hs * 0.2 + Math.sin(angle) * radius,
                                -hs * 0.3 + Math.cos(angle) * radius,
                            ),
                        );
                    }
                    k.chain(curl, [hs * 0.3, hs * 0.28, hs * 0.25, hs * 0.2, hs * 0.16, hs * 0.1, hs * 0.04]);
                }
                break;
            case 'trunk': {
                const raised = pose === 'calling';
                const run: [number, number][] = raised
                    ? [
                          [-0.4, 0.9],
                          [0.2, 1.7],
                          [1.3, 2.1],
                          [2.4, 1.9],
                          [3.1, 1.4],
                      ]
                    : [
                          [-0.4, 0.9],
                          [-1.3, 1.3],
                          [-2.3, 1.4],
                          [-3.2, 1.25],
                          [-3.7, 1.55],
                      ];
                k.chain(
                    run.map(([y, z]) => at(0, hs * y, hs * z)),
                    [hs * 0.42, hs * 0.34, hs * 0.26, hs * 0.2, hs * 0.14],
                );
                for (const side of [-1, 1])
                    k.chain(
                        [
                            at(side * hs * 0.5, -hs * 0.6, hs * 0.7),
                            at(side * hs * 0.75, -hs * 1.5, hs * 1.5),
                            at(side * hs * 0.7, -hs * 1.4, hs * 2.5),
                            at(side * hs * 0.6, -hs * 0.5, hs * 3.1),
                        ],
                        [hs * 0.14, hs * 0.11, hs * 0.07, hs * 0.02],
                    );
                break;
            }
            case 'beard':
                k.rod(at(0, -hs * 0.6, hs * 0.8), at(0, -hs * 1.7, hs * 0.65), hs * 0.12, hs * 0.04);
                break;
            default:
                break;
        }
    }
    return center;
};

type Layout = {
    hip: Vec3;
    chest: Vec3;
    angle: number;
    pitch: number;
    /** Whether the body rests on the ground, so the legs are drawn folded and the tail lies on the floor. */
    low: boolean;
};

/** A four-legged animal, a bird or a beast of any kind from its spec, in `pose`. */
const quadruped = (spec: QuadSpec, pose: AnimalPose, dream: Dream): Built => {
    const k = new Kit();
    const { length: L, stand: s, chest: c, hip: h, wide } = spec;
    const { top, foot, stance, hock } = spec.leg;
    const hs = spec.head.size;
    const legs: Vec3[] = [];
    let layout: Layout = {
        hip: [0, s, -L / 2],
        chest: [0, s, L / 2],
        angle: spec.neck.angle,
        pitch: spec.head.pitch,
        low: false,
    };
    const sits = pose === 'sitting' || (pose === 'calling' && spec.callsSitting);

    /** The foot's own detail: a joint above the hoof, the toes of a paw, the nails of an elephant. */
    const footDetail = (x: number, z: number, jointHeight: number): void => {
        if (spec.folds) {
            k.set([x, 0.1, z - 0.01], [foot * 1.2, 0.04, foot * 1.25]);
            k.set([x, 0.04, z + foot * 0.2], [foot * 1.32, 0.03, foot * 1.5]);
            k.set([x, jointHeight, z - foot * 0.2], [top * 0.8, top * 1.1, top * 0.75]);
        } else if (foot > 0.15) {
            for (const nail of [-0.6, 0, 0.6])
                k.set([x + nail * foot * 0.8, 0.05, z + foot * 1.5], [foot * 0.3, 0.035, foot * 0.28]);
        } else {
            for (const toe of [-0.45, 0.45])
                k.groove(
                    [x + toe * foot, 0.016, z + foot * 0.8],
                    [x + toe * foot * 1.2, 0.03, z + foot * 1.9],
                    foot * 0.12,
                );
            k.set([x, jointHeight, z - foot * 0.3], [top * 0.62, top * 0.9, top * 0.6]);
        }
    };
    const frontLeg = (x: number, z: number, from = layout.chest[1], raised = false): void => {
        if (raised) {
            k.chain(
                [
                    [x, from - 0.02, z],
                    [x * 1.1, from - s * 0.22, z + s * 0.3],
                    [x * 0.9, from - s * 0.12, z + s * 0.5],
                ],
                [top, top * 0.7, foot],
            );
            k.blob([x * 0.9, from - s * 0.14, z + s * 0.52], [foot * 1.1, foot * 1.1, foot * 1.4]);
            return;
        }
        k.chain(
            [
                [x, from - 0.02, z],
                [x, from * 0.5, z + 0.012],
                [x, 0.035, z + 0.016],
            ],
            [top, top * 0.66, foot],
        );
        k.blob([x, 0.03, z + 0.03], [foot * 1.15, 0.03, foot * 1.55]);
        footDetail(x, z + 0.03, from * 0.5);
        legs.push([x, 0, z]);
    };
    const hindLeg = (x: number, z: number, from = layout.hip[1]): void => {
        k.chain(
            [
                [x, from, z],
                [x * 1.1, from * 0.62, z + 0.1 * s],
                [x, from * 0.33, z - hock * s],
                [x, 0.035, z - hock * s * 0.3],
            ],
            [top * 1.35, top, foot * 1.05, foot],
        );
        k.blob([x, 0.03, z - hock * s * 0.3 + 0.03], [foot * 1.15, 0.03, foot * 1.55]);
        footDetail(x, z - hock * s * 0.3 + 0.03, from * 0.33);
        legs.push([x, 0, z]);
    };
    const torso = (): void => {
        const { hip, chest } = layout;
        const [dy, dz] = [chest[1] - hip[1], chest[2] - hip[2]];
        const tilt = Math.atan2(dy, dz);
        const radius = (h + c) / 2;
        k.blob(
            lerp3(hip, chest, 0.5),
            [radius * wide, radius * 0.98, Math.hypot(dy, dz) / 2 + radius * 0.3],
            [0, Math.cos(tilt), -Math.sin(tilt)],
        );
        k.blob(hip, [h * wide, h, h * 1.05]);
        k.blob(chest, [c * wide, c, c * 1.05]);
        for (const side of [-1, 1]) {
            // The shoulder, the haunch and the point of the hip, set into the barrel.
            k.set([side * c * wide * 0.78, chest[1] - c * 0.1, chest[2] - c * 0.1], [c * 0.3, c * 0.55, c * 0.55]);
            k.set([side * h * wide * 0.8, hip[1] - h * 0.15, hip[2] + h * 0.1], [h * 0.3, h * 0.6, h * 0.6]);
            k.set([side * h * wide * 0.5, hip[1] + h * 0.8, hip[2] + h * 0.25], [h * 0.22, h * 0.2, h * 0.25]);
        }
    };
    /** The extra pairs of legs a dream puts along the body, between the front and the hind. */
    const morePairs = (): void => {
        for (let pair = 1; pair <= dream.legPairs; pair++) {
            const along = lerp3(layout.hip, layout.chest, pair / (dream.legPairs + 1));
            for (const side of [-1, 1]) {
                const x = side * stance;
                k.chain(
                    [
                        [x, along[1] - c * 0.2, along[2]],
                        [x, along[1] * 0.5, along[2] + 0.01],
                        [x, 0.035, along[2] + 0.014],
                    ],
                    [top * 0.9, top * 0.6, foot],
                );
                k.blob([x, 0.03, along[2] + 0.03], [foot * 1.1, 0.03, foot * 1.5]);
            }
        }
    };

    switch (sits ? 'sitting' : pose) {
        case 'standing':
        case 'grazing':
        case 'calling': {
            if (pose === 'grazing') {
                const base = s + c * 0.4;
                layout = { ...layout, angle: Math.asin(clamp((hs * 1.15 - base) / spec.neck.length, -1, 1)) };
                layout.pitch = 1.2;
            } else if (pose === 'calling') {
                layout = { ...layout, angle: Math.min(1.45, spec.neck.angle + 0.55), pitch: -0.3 };
            }
            for (const side of [-1, 1]) {
                frontLeg(side * stance, layout.chest[2]);
                hindLeg(side * stance, layout.hip[2]);
            }
            break;
        }
        // A dog or a wolf that calls sits to do it.
        case 'sitting': {
            const hipSeat: Vec3 = [0, h * 1.05, -L * 0.6];
            layout = {
                hip: hipSeat,
                chest: [0, s * 0.88, -L * 0.1],
                angle: Math.min(1.35, spec.neck.angle + 0.45),
                pitch: pose === 'calling' ? -0.3 : spec.head.pitch * 0.6,
                low: false,
            };
            if (pose === 'calling') layout.angle = Math.min(1.45, layout.angle + 0.1);
            for (const side of [-1, 1]) {
                const x = side * stance;
                frontLeg(x, layout.chest[2] + c * 0.5, layout.chest[1]);
                k.blob([x * 1.35, h * 1.05, hipSeat[2] + 0.02], [h * 0.62, h * 1.0, h * 1.15]);
                k.chain(
                    [
                        [x * 1.35, h * 1.0, hipSeat[2] + 0.05],
                        [x * 1.1, h * 0.5, hipSeat[2] + s * 0.3],
                        [x, 0.035, hipSeat[2] + s * 0.55],
                    ],
                    [h * 0.5, top * 0.8, foot],
                );
                k.blob([x, 0.03, hipSeat[2] + s * 0.57], [foot * 1.1, 0.03, foot * 1.8]);
                legs.push([x, 0, hipSeat[2] + s * 0.4]);
            }
            break;
        }
        case 'lying': {
            const y = c * 0.92;
            layout = {
                hip: [0, h * 0.95, -L / 2],
                chest: [0, y, L / 2],
                angle: spec.folds ? spec.neck.angle : Math.min(1.1, spec.neck.angle + 0.3),
                pitch: spec.folds ? spec.head.pitch * 0.8 : spec.head.pitch * 0.5,
                low: true,
            };
            const ahead = spec.folds ? s * 0.28 : s * 0.55;
            for (const side of [-1, 1]) {
                const x = side * stance * 1.05;
                k.chain(
                    [
                        [x, y * 0.85, L / 2],
                        [x, foot * 1.1, L / 2 + ahead * 0.5],
                        [x, foot, L / 2 + ahead],
                    ],
                    [top, top * 0.75, foot],
                );
                k.blob([x, foot, L / 2 + ahead + 0.02], [foot * 1.2, foot, foot * 1.6]);
                k.blob([side * (stance + h * 0.55), h * 0.85, -L / 2 + 0.02], [h * 0.6, h * 0.85, h * 1.2]);
                k.chain(
                    [
                        [side * (stance + h * 0.55), h * 0.5, -L / 2 + h * 0.4],
                        [side * (stance * 1.5), foot * 1.1, -L / 2 + s * 0.3],
                        [side * stance * 1.2, foot, -L / 2 + s * 0.52],
                    ],
                    [top * 1.2, top, foot],
                );
                legs.push([x, 0, L / 2 + ahead * 0.4]);
            }
            break;
        }
        case 'curled': {
            const radius = Math.max(L * 0.36, c * 1.6);
            const tube = c * 0.95;
            k.ring([0, tube, 0], radius, tube);
            k.blob([0, tube * 0.85, 0], [radius, tube * 0.8, radius]);
            // A haunch and a shoulder humped up out of the ring.
            k.blob([radius * 0.75, tube * 1.25, -radius * 0.35], [tube * 0.9, tube * 0.95, tube * 1.0]);
            k.blob([-radius * 0.1, tube * 1.2, radius * 0.9], [tube * 0.9, tube * 0.95, tube * 0.9]);
            const rim = radius * 1.05;
            const tailPoints: Vec3[] = [];
            for (let step = 0; step < 6; step++) {
                const angle = -1.9 - step * 0.28;
                tailPoints.push([Math.sin(angle) * rim, tube * 0.55, Math.cos(angle) * rim]);
            }
            const tailRadius = spec.tail === 'stub' ? 0.01 : spec.tail === 'brush' ? hs * 0.45 : hs * 0.28;
            k.chain(
                tailPoints,
                tailPoints.map((_, i) => tailRadius * (1 - i * 0.1)),
            );
            const headAt: Vec3 = [-radius * 0.82, tube + hs * 0.35, radius * 0.12];
            drawHead(k, spec, headAt, 0.5, 0, pose, dream.egg);
            if (dream.heads === 2)
                drawHead(k, spec, [radius * 0.45, tube + hs * 0.35, radius * 0.9], 0.5, 2.2, pose, false);
            for (let pair = 1; pair <= dream.legPairs; pair++)
                for (const side of [-1, 1])
                    k.rod(
                        [side * radius * 0.3, tube * 0.8, (pair - 2) * radius * 0.5],
                        [side * radius * 0.6, 0.04, (pair - 2) * radius * 0.5],
                        top * 0.8,
                        foot,
                    );
            return { solid: k.solid(Math.min(0.06, c * 0.5)), core: [0, tube, 0], legs: [[0, 0, 0]] };
        }
        case 'rearing': {
            const lift = 0.78;
            const hipP: Vec3 = [0, s * 0.92, -L * 0.42];
            const chestP: Vec3 = [0, hipP[1] + Math.sin(lift) * L, hipP[2] + Math.cos(lift) * L];
            layout = {
                hip: hipP,
                chest: chestP,
                angle: Math.min(1.35, spec.neck.angle + 0.15),
                pitch: spec.head.pitch * 0.7,
                low: false,
            };
            for (const side of [-1, 1]) {
                hindLeg(side * stance, hipP[2], hipP[1]);
                frontLeg(side * stance * 1.05, chestP[2], chestP[1], true);
                // The front legs are not on the floor.
                legs.pop();
            }
            break;
        }
    }

    torso();
    morePairs();

    // The tail, hanging or lying on the ground behind.
    const rump: Vec3 = [0, layout.hip[1] + h * 0.2, layout.hip[2] - h * 0.75];
    const ground = layout.low || sits;
    const drop = (length: number, bend: number): Vec3[] =>
        ground
            ? [
                  [0, rump[1] - h * 0.3, rump[2]],
                  [bend * 0.5, foot * 1.1, rump[2] - length * 0.45],
                  [bend, foot, rump[2] - length],
              ]
            : [
                  rump,
                  [0, rump[1] - length * 0.25, rump[2] - length * 0.35],
                  [0, rump[1] - length * 0.7, rump[2] - length * 0.45],
              ];
    switch (spec.tail) {
        case 'whip':
            k.chain(drop(s * 0.65, 0.1), [h * 0.22, h * 0.16, h * 0.1]);
            k.blob(drop(s * 0.65, 0.1)[2], [h * 0.12, h * 0.4, h * 0.12]);
            break;
        case 'brush': {
            const path = drop(s * 0.7, 0.1);
            k.chain(path, [h * 0.2, h * 0.28, h * 0.12]);
            break;
        }
        case 'long':
            k.chain(drop(s * 1.5, 0.08), [h * 0.14, h * 0.12, h * 0.11]);
            break;
        case 'rope': {
            const path = drop(s * 0.85, 0.06);
            k.chain(path, [h * 0.1, h * 0.07, h * 0.06]);
            k.blob(path[2], [h * 0.14, h * 0.28, h * 0.14]);
            break;
        }
        case 'stub':
            k.blob([0, rump[1], rump[2] - h * 0.1], [h * 0.22, h * 0.22, h * 0.22]);
            break;
    }

    // The neck and the head, or heads.
    const base: Vec3 = [0, layout.chest[1] + c * 0.4, layout.chest[2] + c * 0.35];
    const headCount = dream.heads;
    let headCenter: Vec3 = base;
    for (let which = 0; which < headCount; which++) {
        const yaw = headCount === 2 ? (which === 0 ? -0.42 : 0.42) : 0;
        const [sa, ca] = [Math.sin(layout.angle), Math.cos(layout.angle)];
        const reach = spec.neck.length;
        const heading: Vec3 = [Math.sin(yaw) * ca * reach, sa * reach, Math.cos(yaw) * ca * reach];
        const tip = plus(base, heading);
        const center = plus(tip, times(unit([Math.sin(yaw) * ca, sa, Math.cos(yaw) * ca]), hs * 0.2));
        k.rod(base, tip, spec.neck.radius, hs * 0.72);
        if (which === 0) headCenter = center;
        if (!dream.headless) drawHead(k, spec, center, layout.pitch, yaw, pose, dream.egg);
    }
    for (const extra of spec.extras) {
        const [sa, ca] = [Math.sin(layout.angle), Math.cos(layout.angle)];
        const neckTip = plus(base, [0, sa * spec.neck.length, ca * spec.neck.length]);
        if (extra === 'mane') {
            for (let step = 0; step <= 5; step++) {
                const at = lerp3(base, neckTip, step / 5);
                k.blob([0, at[1] + spec.neck.radius * 0.75, at[2] - spec.neck.radius * 0.3], [0.035, 0.09, 0.09]);
                for (const side of [-1, 1])
                    k.set(
                        [side * 0.03, at[1] + spec.neck.radius * 0.55, at[2] - spec.neck.radius * 0.3],
                        [0.014, 0.075, 0.06],
                        [side * 0.4, 1, -0.3],
                    );
            }
            k.setRod(
                [0, neckTip[1] + hs * 0.8, neckTip[2] + hs * 0.55],
                [0, neckTip[1] + hs * 0.2, neckTip[2] + hs * 1.4],
                hs * 0.2,
                hs * 0.08,
            );
        } else if (extra === 'ruff') {
            const middle = lerp3(base, neckTip, 0.7);
            k.blob([0, middle[1] - hs * 0.2, middle[2] - hs * 0.4], [hs * 1.9, hs * 2.0, hs * 1.55]);
            for (let lock = 0; lock < 9; lock++) {
                const angle = (lock / 9) * Math.PI * 2;
                const [ax, ay] = [Math.cos(angle), Math.sin(angle)];
                k.setRod(
                    [ax * hs * 1.3, middle[1] - hs * 0.2 + ay * hs * 1.3, middle[2] - hs * 0.4],
                    [ax * hs * 1.95, middle[1] - hs * 0.2 + ay * hs * 1.95 - hs * 0.2, middle[2] - hs * 0.7],
                    hs * 0.28,
                    hs * 0.1,
                );
            }
        } else if (extra === 'hump') {
            k.blob([0, layout.chest[1] + c * 0.75, layout.chest[2] - c * 0.2], [c * 0.62, c * 0.5, c * 0.8]);
        }
    }

    const core = lerp3(layout.hip, layout.chest, 0.5);
    return {
        solid: k.solid(Math.min(0.07, c * 0.4)),
        core,
        legs,
        head: headCenter,
        seat: [0, layout.chest[1] + c * 0.95, lerp3(layout.hip, layout.chest, 0.6)[2]],
    };
};

// ---------------------------------------------------------------------------------------------------------
// Birds

/** A pair of wings, folded to the body or held out, centred at `at`. */
const wings = (k: Kit, at: Vec3, span: number, chord: number, spread: number, droop = 0): void => {
    for (const side of [-1, 1]) {
        if (spread < 0.05) {
            k.blob(
                [at[0] + side * chord * 0.35, at[1], at[2] - chord * 0.15],
                [chord * 0.12, span * 0.45, chord * 0.55],
            );
            // Folded: the long flight feathers laid over one another along its edge.
            for (let row = 0; row < 3; row++)
                k.set(
                    [
                        at[0] + side * chord * 0.42,
                        at[1] - span * (0.12 + row * 0.1),
                        at[2] - chord * (0.3 + row * 0.12),
                    ],
                    [chord * 0.05, span * 0.28, chord * 0.2],
                    [0, 1, -0.2],
                );
            continue;
        }
        const out = span * spread;
        const angle = 0.3 - droop;
        k.blob(
            [at[0] + side * out * 0.55, at[1] + out * 0.25 * Math.sin(angle * 2), at[2] - chord * 0.1],
            [out * 0.55, chord * 0.04, chord * 0.5],
            [-side * Math.sin(angle), Math.cos(angle), 0],
        );
        k.blob(
            [at[0] + side * out * 1.0, at[1] + out * 0.25, at[2] - chord * 0.2],
            [out * 0.4, chord * 0.035, chord * 0.38],
            [-side * Math.sin(angle + 0.2), Math.cos(angle + 0.2), 0],
        );
        // The flight feathers fanned along the trailing edge, and the grooves between them.
        for (let feather = 0; feather < 5; feather++) {
            const reach = 0.35 + feather * 0.16;
            const root: Vec3 = [at[0] + side * out * reach, at[1] + out * 0.25 * reach, at[2] - chord * 0.25];
            k.setRod(
                root,
                [root[0] + side * out * 0.12, root[1] + out * 0.03, root[2] - chord * 0.55],
                chord * 0.05,
                chord * 0.03,
            );
        }
    }
};

/** Legs thin as reeds: `count` pairs, each from the belly to the ground, with long toes. */
const reeds = (
    k: Kit,
    belly: Vec3,
    standing: number,
    thin: number,
    pairs: number,
    legs: Vec3[],
    foldOne = false,
): void => {
    for (let pair = 0; pair <= pairs; pair++)
        for (const side of [-1, 1]) {
            const z = belly[2] + (pair - pairs / 2) * 0.12;
            const x = side * (0.045 + thin * 2);
            if (foldOne && side === 1 && pair === 0) {
                k.chain(
                    [
                        [x, belly[1], z],
                        [x * 1.4, belly[1] - standing * 0.3, z + 0.1],
                        [x, belly[1] - standing * 0.5, z - 0.02],
                    ],
                    [thin * 1.3, thin, thin],
                );
                continue;
            }
            k.chain(
                [
                    [x, belly[1], z],
                    [x, standing * 0.5, z + 0.01],
                    [x, 0.02, z + 0.02],
                ],
                [thin * 1.3, thin, thin * 0.9],
            );
            for (const toe of [-0.3, 0, 0.3])
                k.rod([x, 0.02, z + 0.02], [x + toe * thin * 7, 0.015, z + thin * 14], thin * 0.8, thin * 0.5);
            legs.push([x, 0, z]);
        }
};

/** An eyeball in a socket on each side of a bird's head at `center`, `forward` and `size` from its middle. */
const birdEyes = (k: Kit, center: Vec3, size: number, forward = 0.45): void => {
    for (const side of [-1, 1]) {
        const eye: Vec3 = [center[0] + side * size * 0.8, center[1] + size * 0.2, center[2] + size * forward];
        k.hollow(eye, [size * 0.36, size * 0.36, size * 0.36]);
        k.set([eye[0] - side * size * 0.07, eye[1], eye[2]], [size * 0.26, size * 0.26, size * 0.26]);
    }
};

/** A long beak from a head at `center`. */
const beak = (k: Kit, center: Vec3, direction: Vec3, length: number, radius: number): void => {
    const tip = plus(center, times(unit(direction), length));
    k.rod(plus(center, times(unit(direction), radius * 0.5)), tip, radius, radius * 0.18);
    // The ridge along the top of it, the slit of the mouth, and the nostril near its root.
    const [dx, dy, dz] = unit(direction);
    const ridge = (t: number, lift: number): Vec3 => [
        center[0],
        center[1] + dy * length * t + radius * lift,
        center[2] + dz * length * t,
    ];
    k.setRod(ridge(0.1, 0.6), ridge(0.85, 0.15), radius * 0.28, radius * 0.1);
    k.groove(ridge(0.1, -0.15), ridge(0.95, -0.1), radius * 0.1);
    for (const side of [-1, 1])
        k.hollow(
            [center[0] + side * radius * 0.55, ridge(0.22, 0.3)[1], center[2] + dz * length * 0.22 + dx],
            [radius * 0.14, radius * 0.1, radius * 0.3],
        );
};

const owl = (pose: AnimalPose, dream: Dream): Built => {
    const k = new Kit();
    const hunched = pose === 'sitting';
    const bodyTop = hunched ? 0.27 : 0.35;
    k.blob([0, 0.19, 0], [0.105, 0.19, 0.105], [0, 1, hunched ? -0.25 : -0.1]);
    k.blob([0, 0.12, -0.02], [0.12, 0.12, 0.13]);
    wings(k, [0, 0.2, 0], 0.15, 0.2, pose === 'calling' ? 2.6 : 0, 0.1);
    k.rod([0, 0.12, -0.08], [0, 0.03, -0.24], 0.06, 0.07);
    for (const side of [-1, 1]) {
        k.blob([side * 0.045, 0.02, 0.03], [0.025, 0.02, 0.055]);
        // Three toes and their talons on each foot.
        for (const toe of [-1, 0, 1])
            k.setRod(
                [side * 0.045 + toe * 0.014, 0.014, 0.05],
                [side * 0.045 + toe * 0.02, 0.012, 0.092],
                0.007,
                0.004,
            );
    }
    // The barring of the breast, in rows of overlapping feathers.
    for (const row of [0.1, 0.17, 0.24]) k.set([0, row, hunched ? 0.085 : 0.095], [0.085, 0.032, 0.018]);
    const headAt = (x: number): Vec3 => [x, bodyTop + 0.1, 0.02];
    const heads = dream.heads === 2 ? [-0.09, 0.09] : [0];
    for (const x of heads) {
        const head = headAt(x);
        if (dream.headless) break;
        if (dream.egg) {
            k.blob([x, head[1] + 0.03, 0.02], [0.095, 0.15, 0.1]);
            continue;
        }
        k.blob(head, [0.1, 0.085, 0.085]);
        k.blob([x, head[1] - 0.005, 0.075], [0.08, 0.075, 0.018]);
        // Round eyes in the facial disc, and the rim of the disc round them.
        for (const side of [-1, 1]) {
            const eye: Vec3 = [x + side * 0.035, head[1] + 0.005, 0.094];
            k.hollow(eye, [0.03, 0.03, 0.02]);
            k.set([eye[0], eye[1], eye[2] - 0.01], [0.021, 0.021, 0.018]);
            k.set([x + side * 0.062, head[1] - 0.005, 0.07], [0.012, 0.07, 0.025], [side * 0.15, 1, 0]);
        }
        k.set([x, head[1] + 0.07, 0.06], [0.085, 0.012, 0.03]);
        for (const side of [-1, 1])
            k.rod([x + side * 0.06, head[1] + 0.06, 0.01], [x + side * 0.085, head[1] + 0.14, 0], 0.022, 0.006);
        k.rod([x, head[1] - 0.01, 0.09], [x, head[1] - 0.05, 0.115], 0.014, 0.004);
    }
    for (let pair = 1; pair <= dream.legPairs; pair++)
        for (const side of [-1, 1])
            k.rod([side * 0.09, 0.1, pair * 0.05 - 0.1], [side * 0.11, 0.02, pair * 0.05 - 0.1], 0.02, 0.014);
    return { solid: k.solid(0.03), core: [0, 0.22, 0], legs: [[0, 0, 0]], head: headAt(0), seat: [0, 0.4, 0] };
};

const longNeck = (points: readonly Vec3[], side: number): Vec3[] =>
    points.map(([x, y, z], i) => [x + side * 0.05 * i, y, z + Math.abs(side) * 0.01 * i] as Vec3);

const heron = (pose: AnimalPose, dream: Dream): Built => {
    const k = new Kit();
    const legs: Vec3[] = [];
    const belly: Vec3 = [0, 0.9, 0];
    reeds(k, belly, 0.9, 0.013, dream.legPairs, legs, pose === 'sitting');
    k.blob([0, 0.97, -0.02], [0.1, 0.13, 0.26], [0, 1, -0.1]);
    // The lacy plumes hanging over the breast.
    for (const tuft of [0, 1, 2, 3])
        k.set([0, 1.0 - tuft * 0.035, 0.1 + tuft * 0.02], [0.05, 0.02, 0.07 - tuft * 0.01], [0, 1, 0.5]);
    k.rod([0, 0.97, -0.2], [0, 0.85, -0.42], 0.05, 0.015);
    wings(k, [0, 0.99, -0.02], 0.5, 0.45, pose === 'calling' ? 1.1 : 0, pose === 'calling' ? 0.1 : 0);
    const necks: Record<AnimalPose, Vec3[]> = {
        standing: [
            [0, 1.05, 0.18],
            [0, 1.2, 0.28],
            [0, 1.38, 0.2],
            [0, 1.52, 0.26],
            [0, 1.64, 0.29],
        ],
        calling: [
            [0, 1.05, 0.18],
            [0, 1.25, 0.24],
            [0, 1.45, 0.22],
            [0, 1.65, 0.24],
            [0, 1.8, 0.26],
        ],
        sitting: [
            [0, 1.05, 0.15],
            [0, 1.15, 0.22],
            [0, 1.2, 0.1],
            [0, 1.15, 0.0],
            [0, 1.2, 0.14],
        ],
        grazing: [
            [0, 1.05, 0.18],
            [0, 1.12, 0.38],
            [0, 1.0, 0.55],
            [0, 0.8, 0.62],
            [0, 0.62, 0.64],
        ],
        lying: [],
        curled: [],
        rearing: [],
    };
    const path = necks[pose].length ? necks[pose] : necks.standing;
    const sides = dream.heads === 2 ? [-1, 1] : [0];
    for (const side of sides) {
        const neck = longNeck(path, side);
        k.chain(neck, [0.05, 0.035, 0.03, 0.028, 0.03]);
        const head = neck[neck.length - 1];
        const down = pose === 'grazing' ? -1 : -0.12;
        if (dream.headless) continue;
        if (dream.egg) k.blob([head[0], head[1] + 0.04, head[2]], [0.07, 0.1, 0.07]);
        else {
            k.blob(head, [0.034, 0.034, 0.05]);
            beak(k, head, [0, down, 1], 0.26, 0.02);
            birdEyes(k, head, 0.034, 0.5);
            // The long black plumes streaming back from the crown.
            k.setRod(
                [head[0], head[1] + 0.025, head[2] - 0.02],
                [head[0], head[1] + 0.02, head[2] - 0.13],
                0.008,
                0.002,
            );
        }
    }
    return { solid: k.solid(0.03), core: [0, 0.97, 0], legs, seat: [0, 1.1, 0] };
};

const swan = (pose: AnimalPose, dream: Dream): Built => {
    const k = new Kit();
    const legs: Vec3[] = [[0, 0, 0]];
    k.blob([0, 0.22, 0], [0.21, 0.2, 0.44], [0, 1, 0.1]);
    k.blob([0, 0.28, -0.3], [0.15, 0.16, 0.3], [0, 1, -0.5]);
    k.rod([0, 0.3, -0.5], [0, 0.34, -0.72], 0.06, 0.02);
    const spread = pose === 'calling' ? 1.15 : 0;
    if (spread) wings(k, [0, 0.38, -0.05], 0.55, 0.5, spread, 0.0);
    else
        for (const side of [-1, 1]) {
            k.blob([side * 0.17, 0.36, -0.1], [0.05, 0.19, 0.38], [side * 0.5, 1, 0.15]);
            // Folded wings: rows of feathers, each overlying the next, and a raised arch of the shoulder.
            for (let row = 0; row < 4; row++)
                k.set(
                    [side * (0.205 - row * 0.004), 0.3 + row * 0.045, -0.2 - row * 0.02 + 0.07 * (3 - row)],
                    [0.022, 0.07, 0.16],
                    [side * 0.5, 1, 0.1],
                );
        }
    const necks: Record<AnimalPose, Vec3[]> = {
        standing: [
            [0, 0.32, 0.3],
            [0, 0.5, 0.42],
            [0, 0.78, 0.36],
            [0, 1.0, 0.44],
            [0, 1.1, 0.52],
        ],
        calling: [
            [0, 0.32, 0.3],
            [0, 0.55, 0.38],
            [0, 0.85, 0.34],
            [0, 1.1, 0.3],
            [0, 1.28, 0.32],
        ],
        sitting: [
            [0, 0.32, 0.3],
            [0, 0.45, 0.4],
            [0, 0.55, 0.2],
            [0, 0.5, 0.0],
            [0, 0.5, -0.12],
        ],
        grazing: [
            [0, 0.32, 0.3],
            [0, 0.42, 0.55],
            [0, 0.3, 0.75],
            [0, 0.18, 0.8],
            [0, 0.06, 0.86],
        ],
        lying: [],
        curled: [],
        rearing: [],
    };
    const path = necks[pose].length ? necks[pose] : necks.standing;
    const sides = dream.heads === 2 ? [-1, 1] : [0];
    for (const side of sides) {
        const neck = longNeck(path, side * 0.8);
        k.chain(neck, [0.075, 0.05, 0.04, 0.036, 0.04]);
        const head = neck[neck.length - 1];
        if (dream.headless) continue;
        if (dream.egg) k.blob([head[0], head[1] + 0.05, head[2]], [0.09, 0.13, 0.09]);
        else {
            k.blob(head, [0.045, 0.04, 0.065]);
            beak(k, head, [0, pose === 'grazing' ? -1 : -0.2, 1], 0.1, 0.03);
            birdEyes(k, head, 0.045, 0.3);
            // The knob over the bill.
            k.set([head[0], head[1] + 0.032, head[2] + 0.06], [0.018, 0.018, 0.024]);
        }
    }
    for (let pair = 1; pair <= dream.legPairs; pair++)
        for (const side of [-1, 1])
            k.rod([side * 0.12, 0.15, pair * 0.14 - 0.3], [side * 0.14, 0.02, pair * 0.14 - 0.3], 0.025, 0.02);
    return { solid: k.solid(0.04), core: [0, 0.25, 0], legs, seat: [0, 0.4, 0] };
};

// ---------------------------------------------------------------------------------------------------------
// Water and crawling things

/** Points along a body from the tail to the head, easing through `radii`. */
const along = (from: Vec3, to: Vec3, bend: (t: number) => Vec3, steps: number): Vec3[] =>
    Array.from({ length: steps + 1 }, (_, i) => {
        const t = i / steps;
        const base = lerp3(from, to, t);
        const [dx, dy, dz] = bend(t);
        return [base[0] + dx, base[1] + dy, base[2] + dz] as Vec3;
    });

/** The radius at `t` along a body that swells in the middle and tapers at both ends. */
const girth = (t: number, tail: number, head: number, max: number): number => {
    const swell = Math.sin(Math.min(1, Math.max(0, t)) * Math.PI);
    return Math.max(
        0.008,
        max * (tail + (1 - tail) * Math.pow(swell, 0.7)) * (1 - 0.15 * Math.max(0, t - 0.8) * (1 - head)),
    );
};

/** A carp's eyes, its lips and barbels, and the line of its gill covers, on the head at the end of `path`. */
const carpFace = (k: Kit, path: readonly Vec3[], body: number): void => {
    const head = path[path.length - 1];
    const gills = path[path.length - 2];
    for (const side of [-1, 1]) {
        const eye: Vec3 = [head[0] + side * body * 0.66, head[1] + body * 0.22, head[2] - 0.0];
        k.hollow(eye, [0.038, 0.038, 0.038]);
        k.set([eye[0] - side * 0.008, eye[1], eye[2]], [0.027, 0.027, 0.027]);
        // The gill cover, a crescent edge behind the eye.
        k.groove(
            [gills[0] + side * body * 0.8, gills[1] + body * 0.55, gills[2] - 0.01],
            [gills[0] + side * body * 0.9, gills[1] - body * 0.55, gills[2] - 0.01],
            0.012,
        );
        k.setRod(
            [head[0] + side * 0.03, head[1] - body * 0.3, head[2] + 0.1],
            [head[0] + side * 0.07, head[1] - body * 0.75, head[2] + 0.12],
            0.011,
            0.006,
        );
    }
    k.set([head[0], head[1] - body * 0.22, head[2] + 0.1], [body * 0.3, body * 0.14, 0.05]);
};

const carp = (pose: AnimalPose, dream: Dream): Built => {
    const k = new Kit();
    const length = 0.9;
    const body = 0.17;
    let path: Vec3[];
    let lift = 0.34;
    if (pose === 'rearing') {
        path = along(
            [0, 0.12, -length * 0.5],
            [0, 0.72, length * 0.28],
            (t) => [0, Math.sin(t * Math.PI) * 0.22, -Math.sin(t * Math.PI) * 0.1],
            9,
        );
        lift = 0;
    } else if (pose === 'curled') {
        path = along(
            [0, 0.34, -length * 0.45],
            [0, 0.34, length * 0.45],
            (t) => [Math.sin(t * Math.PI) * 0.34, 0, 0],
            9,
        );
    } else if (pose === 'lying') {
        path = along(
            [0.05, 0.1, -length * 0.5],
            [0, 0.1, length * 0.5],
            (t) => [Math.sin(t * Math.PI * 2) * 0.05, 0, 0],
            9,
        );
        lift = 0.1;
    } else
        path = along(
            [0, lift, -length * 0.5],
            [0, lift, length * 0.5],
            (t) => [0, Math.sin(t * Math.PI * 2) * 0.01, 0],
            9,
        );
    const radii = path.map((_, i) => body * girth(i / 9, 0.18, 0.6, 1));
    k.chain(path, radii);
    const tail = path[0];
    const head = path[path.length - 1];
    const toTail = unit(minus(path[1], path[0]));
    for (const side of [-1, 1]) {
        k.blob(plus(tail, [side * 0.01, 0.07, -0.07]), [0.012, 0.14, 0.1], [0, 1, 0.25 * side]);
        k.blob(plus(path[6], [side * 0.14, -0.1, 0]), [0.08, 0.012, 0.05], [side * 0.5, 1, 0]);
        k.blob(plus(path[3], [side * 0.12, -0.12, 0]), [0.06, 0.012, 0.04], [side * 0.5, 1, 0]);
    }
    k.blob(plus(path[4], [0, body * 0.95, -0.05]), [0.012, 0.09, 0.2], [0, 1, -0.2]);
    // The rays of the dorsal fin and a row of large scales along the flank.
    for (let ray = 0; ray < 5; ray++) {
        const root = plus(path[3 + (ray > 2 ? 1 : 0)], [0, body * (0.95 + ray * 0.01), -0.12 + ray * 0.07]);
        k.setRod(root, plus(root, [0, 0.1, -0.05]), 0.01, 0.005);
    }
    for (const side of [-1, 1])
        for (const station of [3, 4, 5, 6, 7])
            k.set(
                plus(path[station], [side * body * 0.82, body * 0.2, 0]),
                [body * 0.12, body * 0.28, 0.07],
                [side * 0.3, 1, 0],
            );
    k.hollow(plus(path[0], [0, 0.07, -0.19]), [0.03, 0.09, 0.07]);
    void toTail;
    if (dream.egg) k.blob(plus(head, [0, 0.03, 0.04]), [0.14, 0.17, 0.2], unit(minus(head, path[path.length - 2])));
    else {
        k.blob(plus(head, [0, 0, -0.02]), [body * 0.8, body * 0.78, 0.12]);
        carpFace(k, path, body);
    }
    if (dream.heads === 2) k.blob(plus(tail, [0, 0, -0.1]), [body * 0.6, body * 0.6, 0.1]);
    for (let pair = 1; pair <= dream.legPairs; pair++)
        for (const side of [-1, 1]) {
            const at = path[pair * 2 + 1];
            k.rod([at[0] + side * 0.04, at[1] - body * 0.5, at[2]], [side * 0.08, 0.03, at[2]], 0.025, 0.018);
        }
    const stalk = pose !== 'lying';
    if (stalk) k.rod([path[5][0], 0.0, path[5][2]], [path[5][0], path[5][1] - body * 0.5, path[5][2]], 0.05, 0.03);
    return { solid: k.solid(0.04), core: path[5], legs: [[0, 0, path[5][2]]] };
};

/** A whale's eye, the long line of its mouth, the pleats of its throat and its blowhole. */
const whaleFace = (k: Kit, path: readonly Vec3[], body: number): void => {
    const head = path[12];
    const neck = path[10];
    const forward = unit(minus(head, path[11]));
    for (const side of [-1, 1]) {
        const eye: Vec3 = [neck[0] + side * body * 0.88, neck[1] + body * 0.05, neck[2] + 0.05];
        k.hollow(eye, [0.1, 0.1, 0.1]);
        k.set([eye[0] - side * 0.02, eye[1], eye[2]], [0.07, 0.07, 0.07]);
        k.groove(
            [path[11][0] + side * body * 0.86, path[11][1] - body * 0.2, path[11][2] - 0.2],
            [head[0] + side * body * 0.5, head[1] - body * 0.28, head[2] - 0.05],
            0.035,
        );
        for (let pleat = 0; pleat < 4; pleat++)
            k.groove(
                [
                    path[9][0] + side * body * (0.2 + pleat * 0.17),
                    path[9][1] - body * (0.95 - pleat * 0.05),
                    path[9][2],
                ],
                [
                    path[11][0] + side * body * (0.15 + pleat * 0.14),
                    path[11][1] - body * (0.9 - pleat * 0.06),
                    path[11][2],
                ],
                0.028,
            );
    }
    k.hollow(plus(path[10], [0, body * 0.98, 0.1]), [0.09, 0.05, 0.14], forward);
};

const whale = (pose: AnimalPose, dream: Dream): Built => {
    const k = new Kit();
    const length = 3.2;
    const body = 0.5;
    let path: Vec3[];
    if (pose === 'rearing') {
        path = along([0, 0.25, -0.3], [0, 2.4, 0.5], (t) => [0, 0, Math.sin(t * Math.PI) * -0.15], 12);
    } else if (pose === 'curled') {
        // A dive: out of the floor at the head, over in an arch, and the tail up on the far side.
        path = Array.from({ length: 13 }, (_, i) => {
            const angle = (i / 12) * Math.PI;
            return [0, Math.sin(angle) * 1.25 - 0.15, Math.cos(angle) * 1.55] as Vec3;
        });
    } else
        path = along(
            [0, body, -length / 2],
            [0, body, length / 2],
            (t) => [Math.sin(t * Math.PI * 2) * 0.05, 0, 0],
            12,
        );
    const radii = path.map((_, i) => {
        const t = i / 12;
        // Fat at the front, tapering to the root of the tail.
        const swell = Math.sin(Math.pow(t, 0.8) * Math.PI * 0.82 + 0.15);
        return Math.max(0.06, body * swell * (t > 0.9 ? 1.0 : 1));
    });
    k.chain(path, radii);
    const tail = path[0];
    const head = path[12];
    const tailDirection = unit(minus(path[0], path[1]));
    const sideways: Vec3 = [1, 0, 0];
    for (const side of [-1, 1]) {
        k.blob(
            plus(tail, plus(times(tailDirection, 0.1), times(sideways, side * 0.32))),
            [0.34, 0.035, 0.14],
            [0, 1, 0],
        );
        const fin = path[9];
        k.blob(
            [fin[0] + side * body * 0.95, fin[1] - body * 0.45, fin[2] - 0.05],
            [0.09, 0.28, 0.1],
            [side * 0.7, 1, 0],
        );
    }
    if (dream.egg)
        k.blob(plus(head, [0, 0.05, 0.05]), [body * 1.0, body * 1.2, body * 1.0], unit(minus(head, path[11])));
    else whaleFace(k, path, body);
    if (dream.heads === 2) k.blob(plus(tail, times(tailDirection, 0.2)), [body * 0.35, body * 0.35, body * 0.4]);
    for (let pair = 1; pair <= dream.legPairs; pair++)
        for (const side of [-1, 1]) {
            const at = path[pair * 3];
            k.rod([at[0] + side * 0.2, at[1] - body * 0.6, at[2]], [side * 0.3, 0.05, at[2]], 0.08, 0.05);
        }
    const core = path[6];
    return { solid: k.solid(0.12), core, legs: [[0, 0, core[2]]] };
};

const tortoise = (pose: AnimalPose, dream: Dream): Built => {
    const k = new Kit();
    const hidden = pose === 'curled';
    const rise = hidden ? 0.05 : 0.14;
    const domeY = rise + 0.15;
    k.blob([0, domeY, 0], [0.3, 0.18, 0.36]);
    k.blob([0, rise + 0.05, 0], [0.33, 0.05, 0.38]);
    if (!hidden)
        for (const side of [-1, 1]) {
            for (const z of [-0.22, 0.22])
                k.rod([side * 0.2, rise + 0.08, z], [side * 0.24, 0.04, z + 0.04], 0.07, 0.065);
            k.blob([side * 0.22, 0.03, z0(side)], [0.07, 0.03, 0.09]);
            for (const toe of [-1, 0, 1])
                k.setRod(
                    [side * 0.22 + toe * 0.03, 0.03, z0(side) + 0.06],
                    [side * 0.22 + toe * 0.035, 0.026, z0(side) + 0.1],
                    0.014,
                    0.01,
                );
        }
    const heads = dream.heads === 2 ? [-0.1, 0.1] : [0];
    const [reach, up] = pose === 'rearing' ? [0.35, 0.34] : hidden ? [0.1, 0.02] : [0.22, 0.04];
    for (const x of heads) {
        const base: Vec3 = [x * 0.5, rise + 0.1, 0.3];
        const tip: Vec3 = [x * 2, rise + 0.08 + up, 0.3 + reach];
        k.rod(base, tip, 0.065, 0.045);
        if (dream.egg) k.blob(plus(tip, [0, 0.04, 0.03]), [0.07, 0.11, 0.08]);
        else k.blob(plus(tip, [0, 0, 0.04]), [0.05, 0.045, 0.07]);
    }
    k.rod([0, rise + 0.1, -0.34], [0, rise + 0.06, -0.46], 0.03, 0.008);
    for (let pair = 1; pair <= dream.legPairs; pair++)
        for (const side of [-1, 1])
            k.rod([side * 0.25, rise + 0.1, pair * 0.12 - 0.2], [side * 0.28, 0.03, pair * 0.12 - 0.2], 0.05, 0.045);
    for (let scute = 0; scute < 14; scute++) {
        // The scutes round the rim of the shell, each a raised plate.
        const angle = (scute / 14) * Math.PI * 2;
        k.set(
            [Math.sin(angle) * 0.3, rise + 0.07, Math.cos(angle) * 0.35],
            [0.075, 0.03, 0.085],
            [Math.sin(angle) * 0.3, 1, Math.cos(angle) * 0.3],
        );
    }
    for (const side of [-1, 1]) {
        k.hollow([side * 0.065 * 1.0, rise + 0.115 + up, 0.3 + reach + 0.03], [0.015, 0.015, 0.015]);
        k.set([side * 0.065, rise + 0.115 + up, 0.3 + reach + 0.025], [0.011, 0.011, 0.011]);
    }
    const solid = k.solid(0.03);
    // The plates of the shell: shallow ridges between hexagonal scutes.
    const plated = displace(
        solid,
        (x, y, z) =>
            y > rise + 0.08
                ? 0.012 * Math.sin(x * 26 + Math.sin(z * 11) * 1.5) * Math.sin(z * 22 + Math.sin(x * 9))
                : 0,
        0.02,
    );
    return { solid: plated, core: [0, domeY, 0], legs: [[0, 0, 0]], seat: [0, domeY + 0.16, 0] };
};
const z0 = (side: number): number => (side > 0 ? -0.22 : 0.22);

/** A snake's head: a flat wedge with deep-set eyes, nostrils and the grooves of its jaw, or a bare egg. */
const drawSnakeHead = (k: Kit, head: Vec3, forward: Vec3, pose: AnimalPose, dream: Dream): void => {
    if (dream.egg) k.blob(plus(head, [0, 0.04, 0]), [0.1, 0.14, 0.11]);
    else {
        k.blob(plus(head, times(forward, 0.04)), [0.05, 0.035, 0.075], pose === 'rearing' ? [0, 0.6, -0.8] : [0, 1, 0]);
        if (pose === 'rearing') k.blob(plus(head, [0, -0.2, -0.04]), [0.1, 0.22, 0.015]);
        for (const side of [-1, 1]) {
            const eye = plus(head, [side * 0.034, 0.016, 0.04]);
            k.hollow(eye, [0.016, 0.016, 0.016]);
            k.set(plus(eye, [-side * 0.004, 0, 0]), [0.011, 0.011, 0.011]);
            k.hollow(plus(head, [side * 0.01, 0.008, 0.1]), [0.006, 0.005, 0.01]);
        }
        k.groove(plus(head, [-0.04, -0.012, -0.01]), plus(head, [0, -0.01, 0.105]), 0.006);
        k.groove(plus(head, [0.04, -0.012, -0.01]), plus(head, [0, -0.01, 0.105]), 0.006);
    }
};

const snake = (pose: AnimalPose, dream: Dream): Built => {
    const k = new Kit();
    const legs: Vec3[] = [[0, 0, 0]];
    let path: Vec3[] = [];
    const girthAt = (t: number, max: number): number =>
        max *
        (0.35 + 0.65 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.9 + 0.1) ** 0.6) *
        (t < 0.12 ? 0.4 + t * 5 : 1);
    if (pose === 'curled') {
        // A coil of two turns, the head raised at the centre.
        for (let i = 0; i <= 36; i++) {
            const t = i / 36;
            const angle = t * Math.PI * 4;
            const radius = 0.42 - t * 0.2;
            path.push([
                Math.cos(angle) * radius,
                0.07 + t * 0.1 + Math.sin(angle * 2) * 0.01,
                Math.sin(angle) * radius,
            ]);
        }
        const last = path[path.length - 1];
        path.push([last[0] * 0.5, 0.22, last[2] * 0.5], [0, 0.4, 0.04], [0, 0.55, 0.1], [0.0, 0.6, 0.18]);
    } else if (pose === 'rearing') {
        for (let i = 0; i <= 8; i++) {
            const t = i / 8;
            path.push([Math.sin(t * Math.PI * 2) * 0.22 * (1 - t), 0.07, -0.7 + t * 0.6]);
        }
        path.push([0, 0.2, -0.05], [0, 0.5, 0.0], [0, 0.85, 0.02], [0, 1.1, 0.06], [0, 1.18, 0.14]);
    } else {
        for (let i = 0; i <= 30; i++) {
            const t = i / 30;
            path.push([Math.sin(t * Math.PI * 3) * 0.22, 0.065, -0.9 + t * 1.8]);
        }
    }
    const total = path.length - 1;
    const radii = path.map((_, i) => girthAt(i / total, 0.065));
    k.chain(path, radii);
    // The broad scutes of the belly seen at the flanks, and a ridge down the spine.
    for (let ring = 2; ring < total - 2; ring += 2)
        k.set(
            [path[ring][0], path[ring][1] + radii[ring] * 0.85, path[ring][2]],
            [radii[ring] * 0.34, radii[ring] * 0.2, 0.035],
        );
    const head = path[total];
    const before = path[total - 1];
    const forward = unit(minus(head, before));
    drawSnakeHead(k, head, forward, pose, dream);
    if (dream.heads === 2) {
        const tail = path[0];
        k.blob(plus(tail, [0, 0.0, -0.04]), [0.05, 0.035, 0.07]);
    }
    for (let pair = 1; pair <= dream.legPairs + 1; pair++)
        for (const side of [-1, 1]) {
            const at = path[Math.floor(total * (pair / (dream.legPairs + 2)))];
            if (pose === 'rearing' && at[1] > 0.15) continue;
            k.rod([at[0] + side * 0.03, at[1], at[2]], [at[0] + side * 0.09, 0.02, at[2]], 0.02, 0.012);
        }
    return { solid: k.solid(0.03), core: path[Math.floor(total / 2)], legs };
};

// ---------------------------------------------------------------------------------------------------------
// The whole animal, dreamt or not

type AnimalBuilder = (pose: AnimalPose, dream: Dream) => Built;

const builders: Record<AnimalSpecies, AnimalBuilder> = {
    horse: (pose, dream) => quadruped(quadSpecs.horse, pose, dream),
    stag: (pose, dream) => quadruped(quadSpecs.stag, pose, dream),
    dog: (pose, dream) => quadruped(quadSpecs.dog, pose, dream),
    cat: (pose, dream) => quadruped(quadSpecs.cat, pose, dream),
    lion: (pose, dream) => quadruped(quadSpecs.lion, pose, dream),
    bear: (pose, dream) => quadruped(quadSpecs.bear, pose, dream),
    bull: (pose, dream) => quadruped(quadSpecs.bull, pose, dream),
    elephant: (pose, dream) => quadruped(quadSpecs.elephant, pose, dream),
    ram: (pose, dream) => quadruped(quadSpecs.ram, pose, dream),
    wolf: (pose, dream) => quadruped(quadSpecs.wolf, pose, dream),
    hare: (pose, dream) => quadruped(quadSpecs.hare, pose, dream),
    owl,
    heron,
    swan,
    carp,
    whale,
    tortoise,
    snake,
};

/** How much a style stretches an animal's height: the low and the long are drawn out more. */
const stretchOf = (low: number): number => (low < 0.6 ? 1.9 : low < 1.2 ? 1.5 : 1.3);

type Anatomy = { solid: Solid; size: Vec3; low: Vec3; high: Vec3; core: Vec3; head: Vec3; seat: Vec3 };

/** The solid of an animal in `pose` and `style`, with its box and the middle of its body; built once. */
const anatomyCache = new Map<string, Anatomy>();

const anatomyOf = (species: AnimalSpecies, pose: AnimalPose, style: AnimalStyle): Anatomy => {
    const key = `${species}:${pose}:${style}`;
    const cached = anatomyCache.get(key);
    if (cached) return cached;

    const { solid: whole, core, legs, head, seat } = builders[species](pose, dreamOf(style));
    let solid = whole;
    const [low, high] = whole.bounds;
    const height = high[1];
    if (style === 'elongated') {
        const [kx, ky, kz] = [0.82, stretchOf(height), 0.92];
        solid = warp(
            whole,
            ([x, y, z]) => [x / kx, y / ky, z / kz],
            [
                [low[0] * kx, low[1] * ky, low[2] * kz],
                [high[0] * kx, high[1] * ky, high[2] * kz],
            ],
            Math.max(1 / kx, ky, 1 / kz),
        );
        for (const point of [core, head, seat])
            if (point) {
                point[0] *= kx;
                point[1] *= ky;
                point[2] *= kz;
            }
    } else if (style === 'hollow') {
        // Bored through from side to side at the body, and a ring round the legs, as a carver opens a beast to the air.
        const girthHere = Math.min(high[1] - low[1], high[2] - low[2]);
        const bore = clamp(girthHere * 0.15, 0.03, 0.4);
        solid = subtract(
            solid,
            capsule([-1 - high[0], core[1], core[2]], [1 + high[0], core[1], core[2]], bore),
            bore * 0.4,
        );
        const front = lerp3([core[0], core[1], low[2]], [core[0], core[1], high[2]], 0.18);
        solid = subtract(
            solid,
            capsule([-1 - high[0], core[1] * 1.05, front[2]], [1 + high[0], core[1] * 1.05, front[2]], bore * 0.55),
            bore * 0.25,
        );
        if (height > 0.7)
            solid = subtract(solid, torus([0, high[1] * 0.78, core[2]], bore * 1.1, bore * 0.4, [0, 0, 1]), bore * 0.2);
    } else if (style === 'melting') {
        const pool = ellipsoid(
            [0, 0.03, core[2]],
            [Math.max(0.3, high[0] * 2.4), 0.05 + height * 0.04, (high[2] - low[2]) * 0.7],
        );
        const drips: Solid[] = legs.length
            ? [-1, 0, 1].map((spot) =>
                  roundCone(
                      [spot * high[0] * 0.5, core[1] * 0.8, core[2] + spot * 0.1],
                      [spot * high[0] * 0.55, 0.02, core[2] + spot * 0.12],
                      0.04 + height * 0.02,
                      0.02,
                  ),
              )
            : [];
        solid = smoothUnion(0.16, solid, pool);
        solid = smoothUnion(0.06, solid, ...drips);
        const sag = 0.035 * Math.max(1, height);
        solid = displace(
            solid,
            (x, y, z) => Math.max(0, height * 0.7 - y) * sag * (valueNoise(x * 9, y * 4, z * 9) + 0.6),
            0.07,
        );
        solid = {
            ...solid,
            bounds: [
                [Math.min(low[0], -0.3), -0.02, Math.min(low[2], low[2] - 0.3)],
                [Math.max(high[0], 0.3), high[1], Math.max(high[2], high[2] + 0.3)],
            ],
        };
    }
    const [lo, hi] = solid.bounds;
    const anatomy = {
        solid,
        size: [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]] as Vec3,
        low: lo,
        high: hi,
        core,
        head: head ?? core,
        seat: seat ?? [core[0], core[1] + 0.2, core[2]],
    };
    anatomyCache.set(key, anatomy);
    return anatomy;
};

/** The animal's measures at life size: how far it reaches each way across the floor, and how tall it stands. */
export const animalExtent = (
    species: AnimalSpecies,
    pose: AnimalPose,
    style: AnimalStyle = 'natural',
): { half: [number, number]; height: number; length: number; zRange: [number, number] } => {
    const { low, high } = anatomyOf(species, pose, style);
    const half: [number, number] = [
        Math.max(Math.abs(low[0]), Math.abs(high[0])),
        Math.max(Math.abs(low[2]), Math.abs(high[2])),
    ];
    return { half, height: Math.max(0, high[1]), length: high[2] - low[2], zRange: [low[2], high[2]] };
};

/** Where the middle of an animal's head is at life size, for eyes to be set in it. */
export const animalHead = (species: AnimalSpecies, pose: AnimalPose): Vec3 => anatomyOf(species, pose, 'natural').head;

/** Cube sizes animals are meshed with, by how big they stand: life size, crowds, giants. */
const animalCells = [1, 0.8, 0.65, 0.55];

/** The animal's finest cube: a thirty-second of its longest reach, so a mouse and a whale come out as smooth. */
const baseCell = (species: AnimalSpecies, pose: AnimalPose, style: AnimalStyle): number => {
    const { size } = anatomyOf(species, pose, style);
    return Math.max(0.011, Math.max(...size) / 32);
};

/**
 * The body of an animal, without colliders. A big frame gets a finer mesh, to stay smooth up close. With a
 * `cut`, everything behind z = `cut` is gone, as where it comes out of a wall.
 */
export const drawAnimal = (
    mesh: MeshBatcher,
    species: AnimalSpecies,
    pose: AnimalPose,
    material: MaterialKey,
    style: AnimalStyle = 'natural',
    decay?: Decay,
    cut?: number,
): void => {
    const scale = mesh.frameScale;
    // Small copies in crowds and mobiles are meshed more coarsely: no one comes close enough to see.
    const small = scale < 0.5 ? 1.8 : scale < 0.8 ? 1.3 : 1;
    const cell =
        baseCell(species, pose, style) * small * animalCells[scale > 3.5 ? 3 : scale > 2.2 ? 2 : scale > 1.3 ? 1 : 0];
    const solid = () => anatomyOf(species, pose, style).solid;
    drawDecayed(
        mesh,
        material,
        `animal:${species}:${pose}:${style}${cut === undefined ? '' : `:cut${cut.toFixed(3)}`}`,
        cell,
        cut === undefined ? solid : () => clipped(solid(), cut),
        decay,
    );
};

/**
 * A decay for an animal in `pose`, drawn from `random`: up from the back, so the body comes apart towards
 * the spine and the head, or along its length from the tail, or now and then up from the ruin of its legs.
 */
export const animalDecay = (
    random: SeededRandom,
    species: AnimalSpecies,
    pose: AnimalPose,
    style: AnimalStyle = 'natural',
): Decay => {
    const { high, low } = anatomyOf(species, pose, style);
    const height = high[1];
    const kind = random.pick(decayKinds);
    const seed = random.integer(0, 3);
    const roll = random.next();
    if (roll < 0.2) return { kind, seed, from: -height * 0.75, to: -height * 0.2, axis: [0, -1, 0] };
    if (roll < 0.55) {
        const front = random.chance(0.5) ? 1 : -1;
        const [near, far] = front > 0 ? [low[2], high[2]] : [-high[2], -low[2]];
        return { kind, seed, from: near + (far - near) * 0.3, to: near + (far - near) * 0.95, axis: [0, 0, front] };
    }
    const start = random.range(0.25, 0.5);
    return { kind, seed, from: height * start, to: height * Math.min(1.05, start + 0.5), axis: [0, 1, 0] };
};

/**
 * A way of seeing an animal: as it is, or dreamt strange with odds `strangeness`, or coming apart partway
 * into something else. `height` is how tall it then stands at life size, with room for what flies off it.
 */
export type AnimalVision = { style: AnimalStyle; decay?: Decay; height: number };

export const animalVisionOf = (
    random: SeededRandom,
    species: AnimalSpecies,
    pose: AnimalPose,
    strangeness: number,
): AnimalVision => {
    if (!random.chance(strangeness)) return { style: 'natural', height: animalExtent(species, pose).height };
    if (random.chance(0.5)) {
        const decay = animalDecay(random, species, pose);
        return { style: 'natural', decay, height: animalExtent(species, pose).height * 1.2 };
    }
    const style = random.weighted<AnimalStyle>({
        elongated: 1.3,
        hollow: 1.2,
        melting: 1,
        manyLegged: 1,
        twoHeaded: 0.9,
        eggHead: 1,
        headless: 0.6,
    });
    return { style, height: animalExtent(species, pose, style).height };
};

/** A species and a pose to carve it in, drawn from `random`, among the `allowed` species. */
export const pickAnimal = (
    random: SeededRandom,
    allowed: readonly AnimalSpecies[] = animalSpecies,
): { species: AnimalSpecies; pose: AnimalPose } => {
    const species = random.pick(allowed);
    return { species, pose: random.pick(animalPoses[species]) };
};

/** How often a plain modelled animal gives way to a scanned sculpture of its kind. */
const scannedShare = 0.7;

/** How far past the modelled animal's own reach a scan in its place may stand, and how much shorter it may be. */
const [scanOverhang, scanShortest] = [1.15, 0.7];

/**
 * A scanned sculpture of `species` in `pose` to stand where the modelled one would, no taller and hardly wider; or
 * none. Drawn from a stream of its own seeded by where it stands, so the room's own stream is left alone.
 */
const scanInPlaceOf = (
    context: ChunkContext,
    species: AnimalSpecies,
    pose: AnimalPose,
): { id: ScanId; scale: number; vision: ScanVision } | undefined => {
    const { worldSeed, coordinates } = context.info;
    const [x, , z] = context.mesh.toChunk([0, 0, 0]);
    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, 'scanned animal', x * 977, z * 131));
    if (!random.chance(scannedShare)) return undefined;

    const fitting = scanIds.filter((id) => {
        const { carves }: Scan = scans[id];
        return carves?.species === species && carves.poses.includes(pose);
    });
    if (!fitting.length) return undefined;

    const id = random.pick(fitting);
    const { half, height, length } = animalExtent(species, pose);
    const [min, max] = scanBounds(id);
    /** How big the scan may stand here seen as `vision`, where that is no less than a fair share of the animal's height. */
    const scaleAs = (vision: ScanVision): number | undefined => {
        const [across, up, along] = visionReach(id, vision);
        const scale = Math.min(
            height / (max[1] * up),
            (half[0] * scanOverhang) / (max[0] * across),
            (length * scanOverhang) / ((max[2] - min[2]) * along),
        );
        return scale * max[1] * up >= height * scanShortest ? scale : undefined;
    };
    for (const vision of [scanVisionOf(random, id, context.fraying), { kind: 'whole' } as const]) {
        const scale = scaleAs(vision);
        if (scale !== undefined) return { id, scale, vision };
    }
    return undefined;
};

/**
 * An animal on a plain plinth that fits it, life size unless its placement scales it, with a collider
 * round its body. `plinthHeight` 0 stands it straight on the floor. A plain one may be a sculpture scanned in a
 * museum instead (`design/scans.ts`).
 */
export const addAnimal = (
    context: ChunkContext,
    placement: PropPlacement,
    options: {
        species: AnimalSpecies;
        pose: AnimalPose;
        material: MaterialKey;
        style?: AnimalStyle;
        decay?: Decay;
        plinth?: MaterialKey;
        plinthHeight?: number;
        scale?: number;
        /** How far the creature sinks into the ground, as a share of its height (a buried colossus), the floor heaved round it. */
        sunk?: number;
        /**
         * Where the face of a wall crosses it, along its length at life size: all of it behind is cut away,
         * as a beast bursting out of the wall. Its collider stops at the cut.
         */
        cut?: number;
        /** A human head in place of its own: a sphinx, a winged bull, a ram-bodied man. */
        humanHead?: boolean;
        /** Keeps the animal modelled here, never a scan on a base of its own: one in the air, or carrying another. */
        modelled?: boolean;
    },
): void => {
    const scale = options.scale ?? 1;
    const style = options.humanHead ? 'headless' : (options.style ?? 'natural');
    const { half, zRange, height } = animalExtent(options.species, options.pose, style);
    const middle = (zRange[0] + zRange[1]) / 2;
    const plain = style === 'natural' && !options.decay && !options.sunk && options.cut === undefined;
    // A big carving is already a great many triangles: the dream does not take it apart a second time.
    context.withFrame({ ...placement, decay: placement.decay ?? (scale > 1.6 ? 'whole' : undefined) }, () => {
        const { mesh, random } = context;
        const slab: [number, number] = [(half[0] + 0.07) * scale, ((zRange[1] - zRange[0]) / 2 + 0.07) * scale];
        let top = 0;
        const plinthHeight = options.plinthHeight ?? 0;
        if (options.plinth && plinthHeight > 0) {
            const material = options.plinth;
            const [px, pz] = slab;
            const centre = middle * scale;
            mesh.roundedBox(
                material,
                [-px - 0.05, 0, centre - pz - 0.05],
                [px + 0.05, 0.12, centre + pz + 0.05],
                0.02,
                1,
            );
            mesh.box(material, [-px, 0.12, centre - pz], [px, plinthHeight - 0.1, centre + pz], ['bottom', 'top']);
            mesh.roundedBox(
                material,
                [-px - 0.04, plinthHeight - 0.1, centre - pz - 0.04],
                [px + 0.04, plinthHeight, centre + pz + 0.04],
                0.02,
                1,
            );
            top = plinthHeight;
        }
        // Now and then the plinth has settled, and the piece stands a hair out of true.
        const settled = options.plinth && random.chance(0.3) ? 0.03 : 0;
        const pose = { pitch: random.range(-settled, settled), roll: random.range(-settled, settled) };
        mesh.withFrame(
            { position: [0, 0], turns: 0, pose: { scale, ...pose } },
            () => {
                const scanned =
                    plain && !options.modelled ? scanInPlaceOf(context, options.species, options.pose) : undefined;
                if (scanned) {
                    mesh.withFrame({ position: [0, middle], turns: 0, pose: { scale: scanned.scale } }, () =>
                        drawScan(mesh, options.material, scanned.id, scanned.vision),
                    );
                    return;
                }
                drawAnimal(mesh, options.species, options.pose, options.material, style, options.decay, options.cut);
                if (!options.humanHead) return;
                const { head } = anatomyOf(options.species, options.pose, style);
                const size =
                    (options.species in quadSpecs
                        ? quadSpecs[options.species as keyof typeof quadSpecs].head.size
                        : 0.07) * 1.15;
                mesh.withFrame(
                    { position: [head[0], head[2]], turns: 0, pose: { scale: size / 0.09 } },
                    () => drawHumanHead(mesh, options.material),
                    head[1],
                );
            },
            top - (options.sunk ?? 0) * height * scale,
        );
        context.addBoxCollider({
            x0: -slab[0] * 0.95,
            z0: options.cut === undefined ? zRange[0] * scale - 0.05 : options.cut * scale,
            x1: slab[0] * 0.95,
            z1: zRange[1] * scale + 0.05,
        });
    });
    if (!options.sunk) return;

    const length = (zRange[1] - zRange[0]) / 2;
    addFloorBreach(context, placement, {
        center: [0, middle * scale],
        radii: [half[0] * scale * 0.85, length * scale * 0.8],
        reach: [(half[0] + 0.1) * scale + 0.8, (length + 0.1) * scale + 0.8],
        sense: 'bursting',
    });
};

/** A free-standing group helper for oddities: the room an animal takes, for claiming floor. */
export const animalFootprint = (
    species: AnimalSpecies,
    pose: AnimalPose,
    scale = 1,
    style: AnimalStyle = 'natural',
): { half: [number, number]; height: number } => {
    const { half, height } = animalExtent(species, pose, style);
    return { half: [(half[0] + 0.1) * scale, (half[1] + 0.1) * scale], height: height * scale };
};

/** A low dais for an animal staged by hand. */
export const animalDais = (
    mesh: MeshBatcher,
    material: MaterialKey,
    half: [number, number],
    height: number,
): number => {
    mesh.roundedBox(material, [-half[0], 0, -half[1]], [half[0], height, half[1]], 0.03, 1);
    return height;
};

/** The solid of an animal, life size, for tests and for sculptors who build on it. */
export const animalSolid = (species: AnimalSpecies, pose: AnimalPose, style: AnimalStyle = 'natural'): Solid =>
    anatomyOf(species, pose, style).solid;

/** Where something may sit on an animal: the top of its back, `[x, y, z]` at life size. */
export const animalSeat = (species: AnimalSpecies, pose: AnimalPose): Vec3 => anatomyOf(species, pose, 'natural').seat;
