import type { MaterialKey } from '../../materials/materialCatalog';
import { clamp, lerp } from '../../shared/math';
import type { SeededRandom } from '../../shared/random';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addBulb, type FixtureState } from '../elements/lighting';
import { addPaintedDoor, doorwayOnFace } from '../elements/paintedDoors';
import { addLeafMass, hangCurtain } from '../elements/vines';
import { signedArea } from '../MeshBatcher';
import type { Quad } from '../quads';
import { addBackDoor, addBackSign, addBackWindow, addDownpipes, addIronLanding, addRoofGear } from './backFittings';
import { addDoorIrons, addOpening, fillOutline, type Opening } from './cliffHouse';

/**
 * The houses of the old town: tall, narrow and out of true, a foot of rough stone and on it storey after storey of plaster
 * between timbers, each standing out further over the lane than the one below, until the roofs all but touch.
 */

/** Lengths in metres. */
export const houseConfig = {
    storey: 2.45,
    /** How far each storey stands out over the one below at the most, and the least gap left between two houses across a lane. */
    jetty: 0.3,
    gap: 0.42,
    /** The least room for a head under whatever stands out over a lane. */
    headroom: 2.3,
    eaves: 0.24,
    door: { wide: 0.86, springing: 1.62 },
} as const;

/** What a stretch of the town is built of, and how it is lived in: `warmth` from 0, where nobody is, to 1. */
export type TownManner = {
    stones: readonly MaterialKey[];
    plasters: readonly MaterialKey[];
    timber: MaterialKey;
    roof: MaterialKey;
    paints: readonly MaterialKey[];
    /** What its lanes are paved with where they lie over the ground, if not as the rest of the zone is. */
    paving?: MaterialKey;
    warmth: number;
    /** What it is fitted with: timber, shutters and flowers, or the iron, concrete and machines of the backs of a city. */
    fittings:
        | { kind: 'timber' }
        | {
              kind: 'iron' /** Asked before every sign, whether the lane has room for one more. */;
              hangsSign: () => boolean;
          };
};

/** A side of a house on a lane, from its left end to its right as seen from there. */
export type TownFront = {
    from: Vec2;
    to: Vec2;
    /** The level of the lane before a place along it, in metres from its left end; undefined where another house stands. */
    floorAt: (along: number) => number | undefined;
    /** Whether a house stands over the lane before a place along it, so that nothing of this one shows there over the lane's own walls. */
    isCovered: (along: number) => boolean;
    /** How far it is from a place along it to the house across the lane. */
    gapAt: (along: number) => number;
};

/** A house by its four corners, in the order west, south, east and north lie between them, and which of its sides stand on a lane. */
export type TownHouse = {
    outline: readonly [Vec2, Vec2, Vec2, Vec2];
    fronts: readonly (TownFront | undefined)[];
    storeys: number;
    /** For a house built over a lane from side to side, how high over the floor of the room it begins. */
    over?: number;
};

const middleOf = (outline: readonly Vec2[]): Vec2 => [
    outline.reduce((sum, [x]) => sum + x, 0) / outline.length,
    outline.reduce((sum, [, z]) => sum + z, 0) / outline.length,
];

type Tier = { bottom: number; top: number; outline: Vec2[]; out: number[] };

const outwardOf = (a: Vec2, b: Vec2): Vec2 => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / long, (b[0] - a[0]) / long];
};

/** `outline`, whichever way round it goes, with each of its sides moved out by so much and the corners where the moved sides meet. */
export const pushedOut = (outline: readonly Vec2[], out: readonly number[]): Vec2[] => {
    const turn = signedArea(outline) < 0 ? 1 : -1;
    const lines = outline.map((a, index) => {
        const b = outline[(index + 1) % outline.length];
        const [nx, nz] = outwardOf(a, b);
        return {
            at: [a[0] + nx * out[index] * turn, a[1] + nz * out[index] * turn] as Vec2,
            way: [b[0] - a[0], b[1] - a[1]] as Vec2,
        };
    });
    return outline.map((corner, index) => {
        const [before, after] = [lines[(index + lines.length - 1) % lines.length], lines[index]];
        const cross = before.way[0] * after.way[1] - before.way[1] * after.way[0];
        if (Math.abs(cross) < 1e-4) return corner;

        const along =
            ((after.at[0] - before.at[0]) * after.way[1] - (after.at[1] - before.at[1]) * after.way[0]) / cross;
        return [before.at[0] + before.way[0] * along, before.at[1] + before.way[1] * along];
    });
};

const lengthOf = ({ from, to }: TownFront): number => Math.hypot(to[0] - from[0], to[1] - from[1]);

/** What `measure` gives along a front, a hand apart. */
const alongFront = <T>(front: TownFront, measure: (along: number) => T): T[] => {
    const count = Math.max(2, Math.ceil(lengthOf(front) / 0.2));
    return Array.from({ length: count + 1 }, (_, index) => measure((lengthOf(front) * index) / count));
};

const highestFloor = (house: TownHouse): number =>
    Math.max(0, ...house.fronts.flatMap((front) => (front ? alongFront(front, (at) => front.floorAt(at) ?? 0) : [])));

/** The storeys of a house, one on another, each out over the lanes as far as the house across leaves it. */
const tiersOf = (random: SeededRandom, house: TownHouse): Tier[] => {
    const { storey, jetty, gap, headroom } = houseConfig;
    const room = house.fronts.map((front) =>
        front ? Math.max(0, (Math.min(...alongFront(front, front.gapAt)) - gap) / 2) : 0,
    );
    const tiers: Tier[] = [];
    let bottom = house.over ?? 0;
    for (let level = 0; level < house.storeys; level++) {
        const top =
            level || house.over !== undefined
                ? bottom + storey * random.range(0.92, 1.08)
                : highestFloor(house) + headroom + random.range(0, 0.35);
        const out = room.map((most, side) =>
            level ? Math.min(most, (tiers[level - 1].out[side] ?? 0) + jetty * random.range(0.5, 1)) : 0,
        );
        tiers.push({ bottom, top, out, outline: pushedOut(house.outline, out) });
        bottom = top;
    }
    return tiers;
};

/** A steep roof over `outline`, its ridge the long way of the house, and a gable of plaster at either end. */
const raiseRoof = (
    { mesh, random }: ChunkContext,
    { outline, top, out }: Tier,
    { roof, gable }: { roof: MaterialKey; gable: MaterialKey },
    overhangs: readonly boolean[],
): void => {
    const eaves = pushedOut(
        outline,
        overhangs.map((each) => (each ? houseConfig.eaves : 0)),
    );
    const side = (index: number) => {
        const [a, b] = [eaves[index], eaves[(index + 1) % 4]];
        return Math.hypot(b[0] - a[0], b[1] - a[1]);
    };
    // The ridge joins the middles of the two shorter sides.
    const first = side(0) + side(2) < side(1) + side(3) ? 0 : 1;
    const corner = (index: number): Vec2 => eaves[(first + index) % 4];
    const middle = (a: Vec2, b: Vec2): Vec2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const [near, far] = [middle(corner(0), corner(1)), middle(corner(2), corner(3))];
    const rise = clamp(((side(first) + side(first + 2)) / 4) * random.range(0.9, 1.35), 0.7, 2.6);
    const foot = top - 0.12;
    const at = ([x, z]: Vec2, y: number): Vec3 => [x, y, z];
    const slope = (a: Vec2, b: Vec2, ridgeB: Vec2, ridgeA: Vec2) => {
        const [nx, nz] = outwardOf(a, b);
        const corners: Quad = [at(a, foot), at(b, foot), at(ridgeB, foot + rise), at(ridgeA, foot + rise)];
        mesh.quad(roof, corners, [nx * 0.7, 0.7, nz * 0.7]);
        mesh.quad('plankOld', corners.map(([x, y, z]): Vec3 => [x, y - 0.05, z]) as Quad, [-nx * 0.7, -0.7, -nz * 0.7]);
    };
    slope(corner(1), corner(2), far, near);
    slope(corner(3), corner(0), near, far);
    const wall = (index: number): Vec2 => outline[(first + index) % 4];
    for (const [a, b] of [
        [wall(0), wall(1)],
        [wall(2), wall(3)],
    ]) {
        const [nx, nz] = outwardOf(a, b);
        mesh.triangle(gable, [at(a, top - 0.02), at(b, top - 0.02), at(middle(a, b), foot + rise - 0.08)], [nx, 0, nz]);
    }
    if (out.length && random.chance(0.55)) {
        const [x, z] = middle(near, middle(near, far));
        mesh.box('fieldStone', [x - 0.24, foot, z - 0.24], [x + 0.24, foot + rise + 0.8, z + 0.24], ['bottom']);
        mesh.box(
            'terracotta',
            [x - 0.1, foot + rise + 0.8, z - 0.1],
            [x + 0.1, foot + rise + 1.1, z + 0.1],
            ['bottom'],
        );
    }
};

/** A flat roof over a storey: a coping round it, and on some a tank or an aerial against the sky. */
const raiseFlatRoof = (context: ChunkContext, { outline, top }: Tier): void => {
    const { mesh, random } = context;
    const coping = pushedOut(
        outline,
        outline.map(() => 0.09),
    );
    mesh.prism('flakedConcrete', coping, [top - 0.12, top + 0.3], {});
    if (random.chance(0.5)) addRoofGear(context, middleOf(outline), top + 0.3);
};

/** A window of a front, `out` from it: a frame of timber round small panes, a sill, and what hangs beside and under it. */
const addWindow = (
    context: ChunkContext,
    { middle, wide, bottom, high, out }: { middle: number; wide: number; bottom: number; high: number; out: number },
    { timber, paints, warmth, fittings }: TownManner,
): void => {
    if (fittings.kind === 'iron') {
        addBackWindow(context, { middle, wide, bottom, high, out }, warmth);
        return;
    }
    const { mesh, random } = context;
    const [left, right, top] = [middle - wide / 2, middle + wide / 2, bottom + high];
    const isLit = random.chance(0.06 + warmth * 0.54);
    mesh.box(isLit ? 'litWindow' : 'darkWindow', [left, bottom, out], [right, top, out + 0.015], ['n']);
    for (const [x0, y0, x1, y1] of [
        [left - 0.07, bottom - 0.06, left, top + 0.07],
        [right, bottom - 0.06, right + 0.07, top + 0.07],
        [left, top, right, top + 0.07],
    ])
        mesh.box(timber, [x0, y0, out], [x1, y1, out + 0.07], ['n']);
    mesh.box(timber, [left - 0.12, bottom - 0.08, out], [right + 0.12, bottom, out + 0.13], ['n']);
    context.withDetail('townPanes', () => {
        mesh.box(timber, [middle - 0.016, bottom, out + 0.015], [middle + 0.016, top, out + 0.035], ['n']);
        mesh.box(
            timber,
            [left, bottom + high * 0.55, out + 0.015],
            [right, bottom + high * 0.55 + 0.03, out + 0.035],
            ['n'],
        );
    });
    const paint = paints[random.integer(0, paints.length - 1)];
    const shutters = random.next();
    // Where nobody is, the shutters are to, or one of them hangs by its last hinge.
    if (shutters < 0.62)
        for (const side of [-1, 1]) {
            const isShut = !isLit && random.chance(0.55 * (1 - warmth));
            const hangs = !isShut && random.chance(0.22 * (1 - warmth)) ? side * random.range(0.1, 0.3) : 0;
            const x = isShut ? middle + side * wide * 0.25 : middle + side * (wide * 0.75 + 0.09);
            mesh.withFrame(
                { position: [x, out + (isShut ? 0.06 : 0.03)], turns: 0, pose: { roll: hangs } },
                () => {
                    mesh.box(paint, [-wide / 4, 0, 0], [wide / 4, high, 0.035]);
                    for (const up of [0.12, high - 0.2])
                        mesh.box(
                            'metalDark',
                            [-wide / 4, up, 0.035],
                            [wide / 4, up + 0.04, 0.045],
                            ['n', 's'].slice(0, 1) as ['n'],
                        );
                },
                bottom,
            );
        }
    if (random.chance(0.1 + warmth * 0.4)) {
        mesh.box(timber, [left, bottom - 0.27, out + 0.02], [right, bottom - 0.09, out + 0.24]);
        if (warmth > 0.25)
            addLeafMass(
                context,
                random.pick(['flowering', 'bougainvillea', 'vine'] as const),
                [middle, bottom - 0.02, out + 0.15],
                {
                    radii: [wide / 2, 0.16, 0.14],
                    sprays: 16,
                    leaf: 0.14,
                },
            );
    }
};

/** A door on the lane or on a balcony over it: a deep surround of stone, boards on iron straps, and nobody to open it. */
const addTownDoor = (
    context: ChunkContext,
    { middle, bottom, out }: { middle: number; bottom: number; out: number },
    { stones, paints, fittings }: TownManner,
): void => {
    const { wide, springing } = houseConfig.door;
    const paint = paints[context.random.integer(0, paints.length - 1)];
    if (fittings.kind === 'iron') {
        addBackDoor(context, { middle, wide, bottom, out }, paint);
        return;
    }
    const opening: Opening = { middle: 0, wide, bottom: 0, springing, filling: 'inkBlack', trim: stones[0] };
    context.mesh.withFrame(
        { position: [middle, out], turns: 0 },
        () => {
            addOpening(context, 0, opening);
            addPaintedDoor(
                context,
                doorwayOnFace([-wide / 2, wide / 2], [0, springing + wide * 0.45], 0.02),
                { style: 'plank' },
                () => {
                    fillOutline(
                        context,
                        paint,
                        [
                            [-wide / 2, 0],
                            [-wide / 2, springing],
                            [-wide * 0.35, springing + wide * 0.35],
                            [0, springing + wide * 0.48],
                            [wide * 0.35, springing + wide * 0.35],
                            [wide / 2, springing],
                            [wide / 2, 0],
                        ],
                        [0.014, 0.03],
                    );
                    addDoorIrons(context, paint, { ...opening, filling: paint });
                },
            );
        },
        bottom,
    );
};

/** A balcony of old boards on brackets, `deep` out over the lane, with its rail and whatever was left on it. */
const addTownBalcony = (
    context: ChunkContext,
    { middle, wide, floor, out, deep }: { middle: number; wide: number; floor: number; out: number; deep: number },
    { timber, warmth, fittings }: TownManner,
): void => {
    if (fittings.kind === 'iron') {
        addIronLanding(context, { middle, wide, bottom: floor, out, deep });
        return;
    }
    const { mesh, random } = context;
    const [left, right, edge] = [middle - wide / 2, middle + wide / 2, out + deep];
    mesh.box('plankOld', [left, floor - 0.09, out], [right, floor, edge], ['n']);
    for (const x of [left + 0.12, right - 0.12])
        mesh.taperedTube(timber, [x, floor - 0.62, out], [x, floor - 0.09, edge - 0.08], [0.045, 0.045], 4);
    const rail = floor + 0.88;
    const posts = Math.max(2, Math.round(wide / 0.17));
    for (let post = 0; post <= posts; post++) {
        const x = lerp(left + 0.03, right - 0.03, post / posts);
        const half = post === 0 || post === posts ? 0.035 : 0.014;
        mesh.box(
            timber,
            [x - half, floor, edge - half - 0.035],
            [x + half, rail, edge + half - 0.035],
            ['bottom', 'top'],
        );
    }
    mesh.box(timber, [left, rail, edge - 0.08], [right, rail + 0.05, edge + 0.01]);
    for (const x of [left, right - 0.05]) mesh.box(timber, [x, rail, out], [x + 0.05, rail + 0.05, edge], ['n']);
    if (random.chance(0.25 + warmth * 0.45))
        hangCurtain(context, warmth > 0.3 ? random.pick(['bougainvillea', 'flowering', 'vine'] as const) : 'vine', {
            from: [random.range(left + 0.3, right - 0.3), rail, edge - 0.03],
            facing: [0, 1],
            wide: Math.min(1, wide * 0.6),
            long: random.range(0.6, 1.5),
        });
};

/** The timbers of a storey: posts between its windows, a rail at its foot and its head, and a brace leaning in at either end. */
const frameStorey = (
    { mesh }: ChunkContext,
    { long, bottom, top, out }: { long: number; bottom: number; top: number; out: number },
    columns: number,
    timber: MaterialKey,
): void => {
    const [left, right] = [-long / 2, long / 2];
    for (const y of [bottom, top - 0.13]) mesh.box(timber, [left, y, out], [right, y + 0.13, out + 0.035], ['n']);
    for (let post = 0; post <= columns; post++) {
        const x = lerp(left + 0.07, right - 0.07, post / columns);
        mesh.box(timber, [x - 0.07, bottom + 0.13, out], [x + 0.07, top - 0.13, out + 0.035], ['n', 'top', 'bottom']);
    }
    const lean = Math.min(0.62, long / columns / 2.4);
    for (const [end, side] of [
        [left + 0.14, 1],
        [right - 0.14, -1],
    ]) {
        const [low, high] = [bottom + 0.13, bottom + (top - bottom) * 0.5];
        const corners: Quad = [
            [end + side * lean, low, out + 0.028],
            [end + side * (lean + 0.15), low, out + 0.028],
            [end, high + 0.2, out + 0.028],
            [end, high, out + 0.028],
        ];
        mesh.quad(timber, corners, [0, 0, 1]);
    }
};

type Storey = { front: TownFront; long: number; tier: Tier; out: number; below: number };

/** The ends of the beams that carry a storey out over the lane, along the foot of it. */
const addBeamEnds = ({ mesh }: ChunkContext, { long, tier, out, below }: Storey, timber: MaterialKey): void => {
    if (out - below < 0.08) return;

    const count = Math.max(2, Math.round(long / 0.62));
    for (let beam = 0; beam < count; beam++) {
        const x = lerp(-long / 2 + 0.14, long / 2 - 0.14, beam / (count - 1));
        mesh.box(
            timber,
            [x - 0.07, tier.bottom - 0.17, below - 0.02],
            [x + 0.07, tier.bottom, out - 0.03],
            ['n', 'top'],
        );
    }
};

/** The concrete a storey of brick stands on, the pipes up it, and on a few a sign. */
const dressBack = (
    context: ChunkContext,
    { front, long, tier, out }: Storey,
    { warmth, hangsSign }: { warmth: number; hangsSign: () => boolean },
): void => {
    const { mesh, random } = context;
    mesh.box('flakedConcrete', [-long / 2, tier.bottom, out], [long / 2, tier.bottom + 0.16, out + 0.05], ['n']);
    const showsAt = (x: number) => front.floorAt(x + long / 2) !== undefined && !front.isCovered(x + long / 2);
    const pipe = random.pick([-1, 1]) * (long / 2 - 0.26);
    if (random.chance(0.45) && showsAt(pipe))
        addDownpipes(context, { at: pipe, bottom: tier.bottom, top: tier.top, out });

    const sign = -pipe;
    const deep = Math.min(0.7, front.gapAt(sign + long / 2) - out * 2 - 0.2);
    if (deep > 0.35 && long > 1.6 && showsAt(sign) && hangsSign())
        addBackSign(context, { at: sign, bottom: tier.bottom + 0.3, out, deep }, warmth);
};

/** The windows, doors and balconies of a storey over the lane. */
const dressStorey = (context: ChunkContext, storey: Storey, manner: TownManner, isTimbered: boolean): void => {
    const { random } = context;
    const { front, long, tier, out } = storey;
    const columns = clamp(Math.round(long / 1.35), 1, 4);
    const pitch = long / columns;
    if (manner.fittings.kind === 'timber') addBeamEnds(context, storey, manner.timber);
    else dressBack(context, storey, { warmth: manner.warmth, hangsSign: manner.fittings.hangsSign });
    if (isTimbered) frameStorey(context, { long, bottom: tier.bottom, top: tier.top, out }, columns, manner.timber);
    for (let column = 0; column < columns; column++) {
        const middle = (column - (columns - 1) / 2) * pitch;
        const isOverLane = front.floorAt(middle + long / 2) !== undefined;
        if (!isOverLane || front.isCovered(middle + long / 2) || pitch < 0.95 || random.chance(0.12)) continue;

        const free = front.gapAt(middle + long / 2) - out * 2;
        const deep = clamp(free * 0.5, 0, 0.75);
        if (deep > 0.34 && pitch > 1.1 && random.chance(0.34)) {
            const floor = tier.bottom + 0.2;
            addTownDoor(context, { middle, bottom: floor, out: out + 0.01 }, manner);
            addTownBalcony(context, { middle, wide: Math.min(pitch - 0.1, 1.7), floor, out, deep }, manner);
            continue;
        }
        const high = random.range(0.72, 1.02);
        addWindow(
            context,
            {
                middle: middle + random.range(-0.08, 0.08),
                wide: Math.min(random.range(0.5, 0.74), pitch - 0.45),
                bottom: tier.bottom + random.range(0.72, 0.98),
                high,
                out: out + (isTimbered ? 0.004 : 0),
            },
            manner,
        );
    }
};

/** The stone a plastered house stands on, showing to the knee along its lanes and stepping up with them. */
const addSkirt = ({ mesh }: ChunkContext, { fronts }: TownHouse, stone: MaterialKey): void => {
    for (const front of fronts) {
        if (!front) continue;

        const long = lengthOf(front);
        const [nx, nz] = outwardOf(front.from, front.to);
        const middle: Vec2 = [(front.from[0] + front.to[0]) / 2, (front.from[1] + front.to[1]) / 2];
        const pieces = Math.max(1, Math.round(long / 0.7));
        mesh.withFrame({ position: middle, turns: 0, pose: { yaw: Math.atan2(nx, nz) } }, () => {
            for (let piece = 0; piece < pieces; piece++) {
                const floor = front.floorAt(((piece + 0.5) / pieces) * long);
                if (floor === undefined) continue;

                const [x0, x1] = [piece, piece + 1].map((at) => (at / pieces - 0.5) * long);
                mesh.box(stone, [x0, 0, 0], [x1, floor + 0.62, 0.05], ['n', 'bottom']);
            }
        });
    }
};

/** What climbs a front where somebody lets it, from over the door to the eaves of the first storey. */
const addCreeper = (context: ChunkContext, long: number, high: number): void => {
    const { random } = context;
    hangCurtain(context, random.pick(['vine', 'bougainvillea', 'flowering'] as const), {
        from: [random.range(-long * 0.35, long * 0.35), high, 0.04],
        facing: [0, 1],
        wide: random.range(0.8, 1.5),
        long: random.range(0.8, 1.7),
    });
};

/** The foot of a front: its door on the lane, a small barred window, a lamp on an iron arm and what stands by the step. */
const dressFoot = (
    context: ChunkContext,
    { front, long }: Pick<Storey, 'front' | 'long'>,
    manner: TownManner,
    lampOf: (at: Vec2) => FixtureState | undefined,
): void => {
    const { mesh, random } = context;
    const places: { at: number; low: number; high: number }[] = [];
    const half = houseConfig.door.wide / 2 + 0.16;
    for (let at = half; at <= long - half; at += 0.3) {
        const floors = [at - half, at, at + half].map(front.floorAt);
        if (floors.some((floor) => floor === undefined)) continue;

        const levels = floors as number[];
        places.push({ at, low: Math.min(...levels), high: Math.max(...levels) });
    }
    if (!places.length) return;

    const level = places.filter(({ low, high }) => high - low < 0.05);
    const door = random.pick(level.length && random.chance(0.8) ? level : places);
    const x = door.at - long / 2;
    addTownDoor(context, { middle: x, bottom: door.high + 0.05, out: 0 }, manner);
    mesh.box(manner.stones[0], [x - half, door.low - 0.3, 0], [x + half, door.high + 0.05, 0.13], ['n', 'bottom']);
    // The lamp hangs on whichever side of the door the wall goes on.
    const lampX = [x + 0.72, x - 0.72].find((at) => Math.abs(at) < long / 2 - 0.12);
    const state = lampX === undefined ? undefined : lampOf([lampX, 0.32]);
    if (state && lampX !== undefined) {
        const lampY = door.high + 2.2;
        mesh.tube('metalDark', [lampX, lampY + 0.24, 0], [lampX, lampY + 0.24, 0.34], 0.014, 5);
        mesh.tube('metalDark', [lampX, lampY, 0], [lampX, lampY + 0.24, 0.24], 0.011, 4);
        const candela = manner.fittings.kind === 'iron' ? 2.2 : 0.8 + manner.warmth * 0.4;
        addBulb(context, [lampX, lampY, 0.32], { state, candela, cableTop: lampY + 0.24 });
    }
    const spare = places.filter(({ at }) => Math.abs(at - door.at) > 1.3);
    if (!spare.length || !random.chance(0.6)) return;

    const window = random.pick(spare);
    const [wx, wy] = [window.at - long / 2, window.high + 1.15];
    addWindow(context, { middle: wx, wide: 0.46, bottom: wy, high: 0.56, out: 0 }, { ...manner, paints: ['plankOld'] });
    for (const bar of [-0.12, 0, 0.12])
        mesh.tube('metalDark', [wx + bar, wy, 0.1], [wx + bar, wy + 0.56, 0.1], 0.011, 4);
};

/**
 * Raises a house. `lampOf` is asked at every door for the state of its lamp, and answers with none where the lane has light
 * enough.
 */
export const raiseTownHouse = (
    context: ChunkContext,
    house: TownHouse,
    manner: TownManner,
    lampOf: (at: Vec2) => FixtureState | undefined,
): void => {
    const { mesh, random } = context;
    const tiers = tiersOf(random, house);
    const [stone, plaster] = [random.pick(manner.stones), random.pick(manner.plasters)];
    const soffit = manner.fittings.kind === 'iron' ? 'flakedConcrete' : 'plankOld';
    const isOver = house.over !== undefined;
    const isTimbered = random.chance(isOver ? 0.8 : 0.5) && manner.fittings.kind === 'timber';
    // Some are stone all the way up, and lean on nothing.
    const isStone = random.chance(0.18);
    // Some are plastered down to the lane, but for a skirt of the stone they stand on.
    const isPainted = random.chance(0.4);
    for (const [level, tier] of tiers.entries()) {
        const isFoot = level === 0 && !isOver;
        const wall = (isFoot && !isPainted) || isStone ? stone : plaster;
        mesh.prism(wall, tier.outline, [tier.bottom, tier.top], { hidden: ['top', 'bottom'] });
        if (isFoot && isPainted && !isStone) addSkirt(context, house, stone);
        if (level || isOver) mesh.polygon(soffit, tier.outline, tier.bottom, 'down');
        for (const [side, front] of house.fronts.entries()) {
            if (!front) continue;

            const long = lengthOf(front);
            const [out, below] = [tier.out[side], level ? tiers[level - 1].out[side] : 0];
            const middle: Vec2 = [(front.from[0] + front.to[0]) / 2, (front.from[1] + front.to[1]) / 2];
            const [nx, nz] = outwardOf(front.from, front.to);
            context.withFrame(
                { position: middle, turns: 0, decay: 'whole', elevation: 0, pose: { yaw: Math.atan2(nx, nz) } },
                () => {
                    if (level || isOver)
                        dressStorey(context, { front, long, tier, out, below }, manner, isTimbered && !isStone);
                    else {
                        dressFoot(context, { front, long }, manner, lampOf);
                        if (manner.fittings.kind === 'timber' && random.chance(0.06 + manner.warmth * 0.3))
                            addCreeper(context, long, tier.top - 0.1);
                    }
                },
            );
        }
    }
    const head = tiers[tiers.length - 1];
    if (manner.fittings.kind === 'iron') raiseFlatRoof(context, head);
    else raiseRoof(context, head, { roof: manner.roof, gable: isStone ? stone : plaster }, house.fronts.map(Boolean));
    context.addPolygonCollider(house.outline, isOver ? { bottom: house.over } : {});
};

/** A slice of a tower: its outline drawn in towards the middle as it goes up, and carried over to one side as it leans. */
const sliceOf = (outline: readonly Vec2[], share: number, lean: Vec2): Vec2[] => {
    const middle = middleOf(outline);
    const kept = 1 - 0.14 * share;
    return outline.map(
        ([x, z]): Vec2 => [
            middle[0] + (x - middle[0]) * kept + lean[0] * share ** 1.6,
            middle[1] + (z - middle[1]) * kept + lean[1] * share ** 1.6,
        ],
    );
};

/** The clock of the tower: a pale face with a stroke for each hour, its hands stopped, or gone where nobody lives under it. */
const addTownClock = ({ mesh, random }: ChunkContext, warmth: number): void => {
    const radius = 0.72;
    mesh.withFrame({ position: [0, 0.02], turns: 0, pose: { pitch: Math.PI / 2 } }, () => {
        mesh.cylinder('estateStone', [0, 0], radius + 0.1, [0, 0.07], { segments: 24, capped: true });
        mesh.cylinder('adobeWhite', [0, 0], radius, [0.07, 0.085], { segments: 24, capped: true });
    });
    for (let hour = 0; hour < 12; hour++) {
        const angle = (hour / 12) * Math.PI * 2;
        const at = (reach: number): Vec3 => [Math.sin(angle) * reach, Math.cos(angle) * reach, 0.115];
        mesh.tube('metalDark', at(radius * 0.78), at(radius * 0.92), 0.018, 4);
    }
    if (warmth < 0.1) return;

    const minutes = random.range(0, Math.PI * 2);
    for (const [angle, reach, thick] of [
        [minutes, radius * 0.74, 0.016],
        [minutes / 12 + (random.integer(0, 11) / 12) * Math.PI * 2, radius * 0.48, 0.026],
    ])
        mesh.tube('metalDark', [0, 0, 0.13], [Math.sin(angle) * reach, Math.cos(angle) * reach, 0.13], thick, 4);
};

/** The open room at the head of a tower on `foot`: four piers, a bell between them, and a steep roof over it. */
const raiseBelfry = (context: ChunkContext, slice: readonly Vec2[], foot: number, manner: TownManner): void => {
    const { mesh } = context;
    const [x, z] = middleOf(slice);
    const [stone, trim] = manner.stones;
    const head = foot + 2.5;
    mesh.prism(
        trim,
        pushedOut(
            slice,
            slice.map(() => 0.14),
        ),
        [foot - 0.16, foot],
        {},
    );
    for (const [index, corner] of slice.entries()) {
        const next = slice[(index + 1) % slice.length];
        const before = slice[(index + slice.length - 1) % slice.length];
        const towards = (to: Vec2, by: number): Vec2 => {
            const long = Math.hypot(to[0] - corner[0], to[1] - corner[1]);
            return [((to[0] - corner[0]) / long) * by, ((to[1] - corner[1]) / long) * by];
        };
        const [a, b] = [towards(before, 0.5), towards(next, 0.5)];
        const pier: Vec2[] = [
            corner,
            [corner[0] + b[0], corner[1] + b[1]],
            [corner[0] + a[0] + b[0], corner[1] + a[1] + b[1]],
            [corner[0] + a[0], corner[1] + a[1]],
        ];
        mesh.prism(stone, pier, [foot, head], { hidden: ['top', 'bottom'] });
    }
    mesh.prism(
        trim,
        pushedOut(
            slice,
            slice.map(() => 0.08),
        ),
        [head, head + 0.4],
        {},
    );
    mesh.box(manner.timber, [x - 1.1, head - 0.2, z - 0.08], [x + 1.1, head, z + 0.08]);
    mesh.lathe(
        'verdigris',
        [x, head - 1.5, z],
        [
            [0.52, 0],
            [0.49, 0.1],
            [0.37, 0.5],
            [0.29, 0.9],
            [0.12, 1.15],
            [0.1, 1.32],
            [0, 1.32],
        ],
        14,
    );
    const eaves = pushedOut(
        slice,
        slice.map(() => 0.34),
    );
    const top: Vec3 = [x, head + 3.6, z];
    for (const [index, a] of eaves.entries()) {
        const b = eaves[(index + 1) % eaves.length];
        const [nx, nz] = outwardOf(a, b);
        mesh.triangle(manner.roof, [[a[0], head + 0.36, a[1]], [b[0], head + 0.36, b[1]], top], [nx, 0.5, nz]);
    }
    mesh.polygon('plankOld', eaves, head + 0.35, 'down');
    mesh.tube('metalDark', [x, head + 3.5, z], [x, head + 4.6, z], 0.03, 5);
    mesh.box('metalDark', [x - 0.32, head + 4.1, z - 0.02], [x + 0.32, head + 4.15, z + 0.02]);
};

/** How many slices a tower is raised in, the more the smoother it leans. */
const slices = 7;

/**
 * Raises the bell tower on the ground of a house. It is the one thing in the town that stands over all the roofs, it leans, and its
 * clock has stopped.
 */
export const raiseBellTower = (
    context: ChunkContext,
    house: Pick<TownHouse, 'outline' | 'fronts'>,
    manner: TownManner,
    lampOf: (at: Vec2) => FixtureState | undefined,
): void => {
    const { mesh, random } = context;
    const [stone, trim] = manner.stones;
    const high = random.range(14.5, 17);
    const angle = random.range(0, Math.PI * 2);
    const leans = lerp(1.5, 0.6, manner.warmth);
    const lean: Vec2 = [Math.cos(angle) * leans, Math.sin(angle) * leans];
    for (let slice = 0; slice < slices; slice++) {
        const [low, up] = [slice / slices, (slice + 1) / slices];
        const [below, above] = [sliceOf(house.outline, low, lean), sliceOf(house.outline, up, lean)];
        for (const [index, a] of below.entries()) {
            const next = (index + 1) % below.length;
            const [nx, nz] = outwardOf(a, below[next]);
            const corners: Quad = [
                [a[0], low * high, a[1]],
                [below[next][0], low * high, below[next][1]],
                [above[next][0], up * high, above[next][1]],
                [above[index][0], up * high, above[index][1]],
            ];
            mesh.quad(stone, corners, [nx, 0.03, nz]);
        }
        if (slice % 2 === 1)
            mesh.prism(
                trim,
                pushedOut(
                    above,
                    above.map(() => 0.07),
                ),
                [up * high - 0.08, up * high + 0.08],
                {},
            );
    }
    for (const [side, front] of house.fronts.entries()) {
        if (!front) continue;

        const middle: Vec2 = [(front.from[0] + front.to[0]) / 2, (front.from[1] + front.to[1]) / 2];
        const [nx, nz] = outwardOf(front.from, front.to);
        const yaw = Math.atan2(nx, nz);
        context.withFrame({ position: middle, turns: 0, decay: 'whole', elevation: 0, pose: { yaw } }, () =>
            dressFoot(context, { front, long: lengthOf(front) }, manner, lampOf),
        );
        const share = 0.62;
        const around = sliceOf(house.outline, share, lean);
        const [from, to] = [around[side], around[(side + 1) % around.length]];
        mesh.withFrame(
            {
                position: [(from[0] + to[0]) / 2 + nx * 0.03, (from[1] + to[1]) / 2 + nz * 0.03],
                turns: 0,
                pose: { yaw },
            },
            () => addTownClock(context, manner.warmth),
            share * high,
        );
    }
    raiseBelfry(context, sliceOf(house.outline, 1, lean), high, manner);
    context.addPolygonCollider(house.outline);
};
