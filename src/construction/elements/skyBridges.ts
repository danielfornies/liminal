import type { MaterialKey } from '../../materials/materialCatalog';
import { distanceBetween, headingTo, polar } from '../../shared/geometry';
import { lerp } from '../../shared/math';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { type GuardOptions } from './organic';

/**
 * How the ways over the clouds are carried: one kind of bridge for a long stretch of them, each built from its own
 * first principles, as a real one is. All of it stands outside the rails, under the deck or well overhead, so nothing is
 * ever in the way; and every kind crosses the border between two rooms at one height, so it runs on unbroken.
 */

/**
 * A stretch of a way within a room: its middle line, half its width, and whether anything may stand beside or over a point
 * of it. One seen only from afar is drawn in long steps, without what is too fine to see from there.
 */
export type BridgeRun = { path: readonly Vec2[]; half: number; isFree: (point: Vec2) => boolean; isFar?: boolean };

/** What a bridge is drawn into, and drawn by. */
type BridgeSite = Pick<ChunkContext, 'mesh' | 'random'>;

export type Bridge = {
    /** Whether the deck is of glass, in panes. Otherwise it is of stone. */
    glazed: boolean;
    guard: GuardOptions;
    build: (site: BridgeSite, run: Laid) => void;
};

/** A run measured out: how long it is, and the point `s` metres along it, `across` to its right, `up` from its deck. */
type Laid = BridgeRun & {
    length: number;
    at: (s: number, across: number, up: number) => Vec3;
    /** Whether anything may stand by the way `s` metres along it. */
    freeAt: (s: number) => boolean;
    /** Even steps along it from end to end, each about `step` long, or longer from afar. */
    steps: (step: number) => number[];
    /** Of the points something bends through, those it is drawn through. */
    bend: (points: readonly Vec3[]) => readonly Vec3[];
};

/** How much longer the steps of a bridge seen from afar are. */
const farStep = 3;

const layOut = (run: BridgeRun): Laid => {
    const reached = run.path.reduce<number[]>(
        (sums, point, index) => [...sums, index ? sums[index - 1] + distanceBetween(run.path[index - 1], point) : 0],
        [],
    );
    const length = reached[reached.length - 1];
    const placeAt = (s: number): { point: Vec2; heading: number } => {
        const next = Math.min(
            Math.max(
                1,
                reached.findIndex((sum) => sum >= s - 1e-6),
            ),
            run.path.length - 1,
        );
        const [a, b] = [run.path[next - 1], run.path[next]];
        const heading = headingTo(a, b);
        return { point: polar(a, heading, s - reached[next - 1]), heading };
    };
    return {
        ...run,
        length,
        at: (s, across, up) => {
            const { point, heading } = placeAt(s);
            const [x, z] = polar(point, heading + Math.PI / 2, across);
            return [x, up, z];
        },
        freeAt: (s) => run.isFree(placeAt(s).point),
        steps: (step) => stepsAlong(length, run.isFar ? step * farStep : step),
        bend: (points) =>
            run.isFar ? points.filter((_, index) => index % 2 === 0 || index === points.length - 1) : points,
    };
};

/** The middles of equal bays about `pitch` long, so the border between two rooms falls halfway between two of them. */
const bayMiddles = (length: number, pitch: number): number[] => {
    const count = Math.max(1, Math.round(length / pitch));
    return Array.from({ length: count }, (_, index) => ((index + 0.5) * length) / count);
};

const stepsAlong = (length: number, step: number): number[] => {
    const count = Math.max(2, Math.ceil(length / step));
    return Array.from({ length: count + 1 }, (_, index) => (index * length) / count);
};

const { PI } = Math;

/** A bar bent through `points`, its radius running from `radii[0]` to `radii[1]` along it. */
const addBentBar = (
    { mesh }: BridgeSite,
    material: MaterialKey,
    points: readonly Vec3[],
    [from, to]: Vec2,
    segments = 7,
): void => {
    const last = points.length - 1;
    for (let index = 0; index < last; index++) {
        const [a, b] = [index, index + 1].map((step) => from + ((to - from) * step) / last);
        mesh.taperedTube(material, points[index], points[index + 1], [a, b], segments);
    }
};

/** How far down the piers of the ways stand before the cloud has them. */
const lostInCloud = 90;

/**
 * An arcade under the deck, as an aqueduct's: arches springing from piers that go down out of sight into the cloud,
 * round in heaven, pointed over hell on earth. An arch's crown falls on each border.
 */
const arcade =
    (material: MaterialKey, pointed: boolean) =>
    (context: BridgeSite, run: Laid): void => {
        const { mesh } = context;
        const { length, at } = run;
        const [crown, pier, side] = [1.1, 0.8, run.half + 0.12];
        const piers = bayMiddles(length, 8);
        const reach = length / piers.length / 2 - pier;
        const rise = pointed ? reach * 1.7 : reach;
        /** How far under the deck the arch is, `out` from its crown. */
        const soffit = (out: number): number => {
            const share = Math.min(1, Math.max(0, out) / reach);
            const drop = pointed ? 1 - Math.sqrt(1 - share ** 1.6) + share * 0.35 : 1 - Math.sqrt(1 - share ** 2);
            return -crown - rise * Math.min(1, drop);
        };
        // Long steps would miss the feet of the arches, which stand on the edges of the piers.
        const feet = run.isFar ? piers.flatMap((middle) => [middle - pier, middle + pier]) : [];
        const outline = [...run.steps(0.45), ...feet]
            .sort((a, b) => a - b)
            .map((s) => {
                const off = Math.min(...piers.map((middle) => Math.abs(s - middle))) - pier;
                return { s, low: off <= 0 ? -crown - rise : soffit(reach - off) };
            });
        for (const hand of [1, -1]) {
            const out = at(0, hand, 0).map((value, axis) => value - at(0, 0, 0)[axis]) as Vec3;
            mesh.strip(
                material,
                outline.map(({ s }) => at(s, hand * side, -0.02)),
                outline.map(({ s, low }) => at(s, hand * side, low)),
                out,
            );
        }
        const under = (hand: number) => outline.map(({ s, low }) => at(s, hand * side, low));
        mesh.strip(material, under(1), under(-1), [0, -1, 0]);
        for (const s of piers) {
            const corners = [
                at(s - pier, -side, 0),
                at(s + pier, -side, 0),
                at(s + pier, side, 0),
                at(s - pier, side, 0),
            ].map(([x, , z]): Vec2 => [x, z]);
            mesh.prism(material, corners, [-lostInCloud, -crown - rise + 0.02], { hidden: ['top', 'bottom'] });
        }
    };

/**
 * A suspension bridge: a tall mast either side of the way in the middle of every room, two great cables sweeping down
 * from their heads to the rails and up again, and a hanger from cable to deck every step.
 */
const suspended =
    (mast: MaterialKey, cable: MaterialKey, sharp: boolean) =>
    (context: BridgeSite, run: Laid): void => {
        const { mesh } = context;
        const { length, at } = run;
        const middle = length / 2;
        if (!run.freeAt(middle)) return;

        const [head, low, out] = [sharp ? 17 : 13, 1.35, run.half + 0.5];
        const heightAt = (s: number): number => lerp(low, head, (1 - Math.min(1, Math.abs(s - middle) / middle)) ** 2);
        for (const hand of [1, -1]) {
            // A blade of a mast leans away from the way as it climbs; a fair one stands straight.
            const lean = sharp ? 2.6 : 0;
            const outAt = (s: number) => out + lean * ((heightAt(s) - low) / (head - low));
            const foot = at(middle, hand * (out - (sharp ? 0.5 : 0)), -40);
            const deck = at(middle, hand * out, low);
            const top = at(middle, hand * (out + lean), head + (sharp ? 2.5 : 0.6));
            mesh.taperedTube(mast, foot, deck, [0.5, 0.34], sharp ? 4 : 12);
            mesh.taperedTube(mast, deck, top, sharp ? [0.34, 0.01] : [0.34, 0.16], sharp ? 4 : 12);
            const along = run.steps(0.9);
            const points = along.map((s) => at(s, hand * outAt(s), heightAt(s)));
            addBentBar(context, cable, points, [0.045, 0.045], 6);
            for (const s of run.isFar ? [] : along.slice(1, -1))
                if (Math.abs(s - middle) > 0.6)
                    mesh.tube(
                        cable,
                        at(s, hand * (run.half + 0.1), -0.1),
                        at(s, hand * outAt(s), heightAt(s)),
                        0.012,
                        4,
                    );
        }
        // The deck hangs on cross beams, and in heaven the masts are tied over the way.
        for (const s of bayMiddles(length, 2.6)) mesh.tube(mast, at(s, -out, -0.25), at(s, out, -0.25), 0.09, 6, true);
        if (sharp) return;

        for (const height of [7.2, 11.4])
            mesh.tube(mast, at(middle, -out, height), at(middle, out, height), 0.13, 10, true);
    };

/** A nave with no walls: pointed ribs over the way, one after another, joined along their crowns and at their springing. */
const nave =
    (rib: MaterialKey, ridge: MaterialKey, broken: boolean) =>
    (context: BridgeSite, run: Laid): void => {
        const { random } = context;
        const { length, at } = run;
        const [out, spring, apex] = [run.half + 0.3, 2.7, 6.1];
        const arch = (s: number, hand: number): Vec3[] =>
            Array.from({ length: 9 }, (_, index) => {
                const share = index / 8;
                const angle = share * 1.02;
                const across = out * (1 - (1 - Math.cos(angle)) / (1 - Math.cos(1.02)));
                return at(s, hand * across, spring + ((apex - spring) * Math.sin(angle)) / Math.sin(1.02));
            });
        const ribs = bayMiddles(length, 3.2).filter((s) => run.freeAt(s));
        for (const s of ribs)
            for (const hand of [1, -1]) {
                context.mesh.taperedTube(rib, at(s, hand * out, -1.6), at(s, hand * out, spring), [0.05, 0.11], 8);
                const whole = arch(s, hand);
                // Over hell on earth some have broken off short, and end in the air.
                const kept = broken && random.chance(0.45) ? whole.slice(0, random.integer(3, 6)) : whole;
                addBentBar(context, rib, run.bend(kept), kept.length < whole.length ? [0.11, 0.03] : [0.11, 0.08], 8);
            }
        const line = run.steps(1.6).filter((s) => run.freeAt(s));
        if (line.length < 2) return;

        if (!broken)
            addBentBar(
                context,
                ridge,
                line.map((s) => at(s, 0, apex)),
                [0.05, 0.05],
                6,
            );
        for (const hand of [1, -1])
            addBentBar(
                context,
                ridge,
                line.map((s) => at(s, hand * out, spring)),
                [0.035, 0.035],
                6,
            );
    };

/** Nothing but the deck and one deep keel under it, thin as a blade: a fish's belly in heaven, a knife over hell on earth. */
const keeled =
    (material: MaterialKey, deepest: number) =>
    ({ mesh }: BridgeSite, run: Laid): void => {
        const { length, at, half } = run;
        const steps = run.steps(0.8);
        const keel = steps.map((s) =>
            at(s, 0, -0.35 - deepest * (0.12 + 0.88 * Math.max(0, Math.sin((PI * s) / length)) ** 1.2)),
        );
        for (const hand of [1, -1]) {
            const edge = steps.map((s) => at(s, hand * (half + 0.05), -0.12));
            const [middle, beside] = [at(0, 0, 0), at(0, hand, 0)];
            mesh.strip(material, edge, keel, [beside[0] - middle[0], -0.6, beside[2] - middle[2]]);
        }
    };

/** Columns to either side carrying a long beam, open to the sky between: a walk through a temple that is only its outline. */
const colonnade =
    (material: MaterialKey) =>
    (context: BridgeSite, run: Laid): void => {
        const { mesh } = context;
        const { length, at } = run;
        const [out, top] = [run.half + 0.42, 4.3];
        for (const s of bayMiddles(length, 3.6).filter((each) => run.freeAt(each)))
            for (const hand of [1, -1]) {
                if (run.isFar) {
                    mesh.taperedTube(material, at(s, hand * out, -1.5), at(s, hand * out, top), [0.2, 0.24], 8);
                    continue;
                }
                const [x, , z] = at(s, hand * out, 0);
                mesh.lathe(
                    material,
                    [x, 0, z],
                    [
                        [0.02, -1.5],
                        [0.3, -0.5],
                        [0.34, 0.06],
                        [0.25, 0.16],
                        [0.22, 0.3],
                        [0.18, top - 0.32],
                        [0.24, top - 0.2],
                        [0.33, top - 0.1],
                        [0.33, top],
                    ],
                    14,
                );
            }
        const line = run.steps(1.2).filter((s) => run.freeAt(s));
        if (line.length < 2) return;

        for (const hand of [1, -1]) {
            const edge = (across: number, up: number) => line.map((s) => at(s, hand * across, up));
            const [low, high] = [top, top + 0.55];
            const [middle, beside] = [at(0, 0, 0), at(0, hand, 0)];
            const outward: Vec3 = [beside[0] - middle[0], 0, beside[2] - middle[2]];
            mesh.strip(material, edge(out + 0.3, low), edge(out + 0.3, high), outward);
            mesh.strip(material, edge(out - 0.3, low), edge(out - 0.3, high), [-outward[0], 0, -outward[2]]);
            mesh.strip(material, edge(out - 0.3, low), edge(out + 0.3, low), [0, -1, 0]);
            mesh.strip(material, edge(out - 0.38, high), edge(out + 0.38, high), [0, 1, 0]);
            mesh.strip(material, edge(out + 0.38, high - 0.12), edge(out + 0.38, high), outward);
        }
    };

/**
 * The way laid down the inside of something's back: a spine under the deck, and from it, side after side, ribs that swing
 * out beneath the rails and up past them, to sharp ends that never meet.
 */
const ribcage =
    (material: MaterialKey) =>
    (context: BridgeSite, run: Laid): void => {
        const { mesh } = context;
        const { length, at, half } = run;
        /** Across the way and up, from the spine out and round to a rib's end. */
        const curve: readonly Vec2[] = [
            [0.1, -1.5],
            [half * 0.6, -1.45],
            [half + 0.55, -0.85],
            [half + 1.25, 0.35],
            [half + 1.45, 1.8],
            [half + 1.25, 3.2],
            [half + 0.75, 4.4],
            [half + 0.05, 5.2],
        ];
        const ribs = bayMiddles(length, 2);
        for (const [index, s] of ribs.entries()) {
            const wide = 0.3;
            mesh.orientedBox(
                material,
                at(s, 0, -1.55),
                [length / ribs.length - 0.35, 0.5, 0.55],
                [0, -Math.atan2(at(s + 0.1, 0, 0)[2] - at(s, 0, 0)[2], at(s + 0.1, 0, 0)[0] - at(s, 0, 0)[0]), 0],
            );
            mesh.taperedTube(material, at(s, 0, -1.7), at(s + 0.5, 0, -2.9), [wide * 0.8, 0.02], 5);
            if (!run.freeAt(s)) continue;

            // No two ribs are of one length: each lets go a little higher or lower than the last.
            const kept = curve.slice(0, curve.length - ((index * 7) % 3 === 1 ? 1 : 0));
            for (const hand of [1, -1])
                addBentBar(
                    context,
                    material,
                    run.bend(kept.map(([across, up], step) => at(s + step * 0.07, hand * across, up))),
                    [0.17, 0.012],
                    6,
                );
        }
    };

const railed = (style: GuardOptions['style'], material: MaterialKey): GuardOptions => ({ style, material });

/** Every kind of bridge there is over the clouds, in heaven and in hell on earth. */
export const skyBridges = {
    fair: [
        { glazed: false, guard: railed('balustrade', 'heavenWhite'), build: arcade('heavenWhite', false) },
        { glazed: true, guard: railed('railing', 'spireGold'), build: suspended('heavenWhite', 'spireGold', false) },
        { glazed: true, guard: railed('balusters', 'spireGold'), build: nave('heavenWhite', 'spireGold', false) },
        { glazed: true, guard: railed('glass', 'heavenWhite'), build: keeled('heavenWhite', 2.4) },
        { glazed: false, guard: railed('balustrade', 'heavenWhite'), build: colonnade('heavenWhite') },
    ],
    fallen: [
        { glazed: false, guard: railed('railing', 'metalDark'), build: ribcage('bone') },
        { glazed: true, guard: railed('bars', 'metalDark'), build: suspended('obsidian', 'metalDark', true) },
        { glazed: false, guard: railed('parapet', 'hellBasalt'), build: arcade('hellBasalt', true) },
        { glazed: true, guard: railed('glass', 'metalDark'), build: keeled('obsidian', 5) },
        { glazed: false, guard: railed('railing', 'metalDark'), build: nave('hellBasalt', 'metalDark', true) },
    ],
} as const satisfies Record<string, readonly Bridge[]>;

/** Draws `bridge` along `run`, unless that is too short to be carried by anything. */
export const drawBridge = (site: BridgeSite, bridge: Bridge, run: BridgeRun): void => {
    const laid = layOut(run);
    if (laid.length > 1.5) bridge.build(site, laid);
};

/** Builds `bridge` along `run`, for looking at only: the rails stop everyone short of it. */
export const buildBridge = (context: ChunkContext, bridge: Bridge, run: BridgeRun): void =>
    context.outOfReach(() => drawBridge(context, bridge, run));
