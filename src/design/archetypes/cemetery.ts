import type { ChunkContext } from '../../construction/ChunkContext';
import { addSunkenFloor } from '../../construction/elements/platforms';
import {
    addCrossMonument,
    addGateChapels,
    addGraveAngel,
    addGraveUrn,
    addIronFence,
    addLedgerSlab,
    addLychGate,
    addMausoleum,
    addObelisk,
    addSpadeAndSpoil,
    addYew,
} from '../../construction/props/graveProps';
import { expandRect, rectAround, rectOf } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { wingRandom } from '../moods';
import { abbeyArchetypes } from './abbey';
import type { Archetype } from './archetype';
import { burialGroundArchetypes } from './burialGrounds';
import {
    boundaryWall,
    deadTrees,
    lanternAt,
    lanternBeside,
    layRow,
    plantYews,
    setMonument,
    stoneEras,
    yewAvenue,
} from './cemeteryKit';
import { layRound } from './openCabins';
import {
    type AxisFrame,
    askew,
    axisFrame,
    footprintOf,
    forwardOf,
    layTrails,
    type Trail,
    turnsToward,
    twinsIn,
} from './recipes';

/**
 * Rows of graves on the rolling ground as a Victorian cemetery lays them out: sections of three rows, every stone
 * facing the same way, a plot's pitch of a metre and a half, a grass path between the sections. Kerbs and
 * leaning stones are the older ones' mark. Over a stretch the graves are all of one age, and one thing is let stand
 * among them: clipped yews, dead trees, angels with their faces in their hands, or nothing.
 */
const graveRows: Archetype = {
    zone: 'cemetery',
    label: 'Rows of graves',
    weight: 3,
    build: (context) => {
        const { random, size, placement } = context;
        const hub: Vec2 = [size / 2 + random.range(-2.5, 2.5), size / 2 + random.range(-2.5, 2.5)];
        const trails = layTrails(context, hub, 0.95);
        placement.reserve(rectAround(hub, 1.2));
        const ground = wingRandom(context.info, 'grave rows');
        const era = ground.weighted({ old: 2, victorian: 3, plain: 1 } satisfies Record<
            keyof typeof stoneEras,
            number
        >);
        const company = ground.pick(['yews', 'dead trees', 'angel', 'none'] as const);
        const frame = axisFrame(ground.chance(0.5) ? 'x' : 'z');
        const turns = frame.facingAcross(random.chance(0.5) ? 1 : -1);
        const [rowGap, pathGap] = [random.range(2.8, 3.1), random.range(4.2, 4.8)];
        let inSection = 0;
        for (let across = 1.5 + random.range(0, 1); across < size - 1.4; ) {
            layRow(context, {
                from: frame.point(1.1, across),
                to: frame.point(size - 1.1, across),
                gap: 1.5,
                turns,
                era,
                skip: 0.04,
                ruin: era === 'old' ? random.range(0.15, 0.3) : random.range(0.04, 0.12),
                kerb: era === 'victorian' ? 0.4 : 0.14,
            });
            inSection = (inSection + 1) % 3;
            across += inSection ? rowGap : pathGap;
        }
        if (company === 'yews') plantYews(context, random.integer(3, 5), { cone: 1, stacked: 0, ancient: 0 });
        if (company === 'dead trees') deadTrees(context, random.integer(2, 4));
        if (company === 'angel') setMonument(context, 'angel');
        if (random.chance(0.55)) lanternBeside(context, trails, random.chance(0.6));
    },
};

/** Iron railings round `rect`, spear-tipped, with a gate a metre wide in the side that faces `gate`. */
const fenceRound = (context: ChunkContext, rect: Rect, gate: 0 | 1 | 2 | 3): void => {
    const corners: Vec2[] = [
        [rect.x0, rect.z0],
        [rect.x1, rect.z0],
        [rect.x1, rect.z1],
        [rect.x0, rect.z1],
    ];
    // Sides in the order of the turns that face them: south, east, north, west.
    const sides: [Vec2, Vec2][] = [
        [corners[3], corners[2]],
        [corners[2], corners[1]],
        [corners[1], corners[0]],
        [corners[0], corners[3]],
    ];
    sides.forEach(([from, to], side) => {
        if (side !== gate) {
            addIronFence(context, from, to);
            return;
        }
        const middle: Vec2 = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
        const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
        const [ux, uz] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
        addIronFence(context, from, [middle[0] - ux * 0.55, middle[1] - uz * 0.55]);
        addIronFence(context, [middle[0] + ux * 0.55, middle[1] + uz * 0.55], to);
    });
};

/**
 * Four family plots of one size behind iron railings, squared off by grass walks that cross in the middle, their gates to the
 * walk. At the heart of each stands the same monument, a great cross, an obelisk, an angel or an urn, with a ledger slab
 * at its foot, and a clipped yew at every corner of the crossing.
 */
const familyPlots: Archetype = {
    zone: 'cemetery',
    label: 'Railed family plots',
    weight: 2,
    build: (context) => {
        const { random, size, placement } = context;
        const kind = wingRandom(context.info, 'family plots').pick(['cross', 'obelisk', 'angel', 'urn'] as const);
        const frame = axisFrame(random.chance(0.5) ? 'x' : 'z');
        const [half, off] = [2.2, 3.75];
        const twin = twinsIn(context, 0.5);
        for (const across of [-1, 1] as const)
            for (const along of [-1, 1] as const) {
                const middle = frame.point(size / 2 + along * off, size / 2 + across * off);
                const plot = rectAround(middle, half);
                if (!placement.claim(expandRect(plot, 0.3), { borderMargin: 0.3 })) continue;

                const turns = frame.facingAcross(across === 1 ? -1 : 1);
                fenceRound(context, plot, turns);
                const [fx, fz] = forwardOf(turns);
                const pose = {
                    position: [middle[0] - fx * 1.1, middle[1] - fz * 1.1] as Vec2,
                    turns,
                    pose: askew(random, 0.05),
                };
                twin(() => {
                    if (kind === 'cross') addCrossMonument(context, pose, context.random.range(2.3, 3));
                    else if (kind === 'obelisk') addObelisk(context, pose, context.random.range(2.6, 3.4));
                    else if (kind === 'angel') addGraveAngel(context, pose, context.random.range(1.2, 1.45));
                    else addGraveUrn(context, pose, context.random.range(1.3, 1.7));
                });
                const slab: Vec2 = [middle[0] + fx * 0.9, middle[1] + fz * 0.9];
                addLedgerSlab(context, { position: slab, turns: turns % 2 ? 1 : 0, pose: askew(random, 0.1) });
            }
        placement.reserve(frame.rect([0, size], [size / 2 - 0.9, size / 2 + 0.9]));
        if (random.chance(0.4)) lanternAt(context, [size / 2 + 1.2, size / 2 + 1.2], true);
    },
};

/** A straight way of gravel through the room along `frame`, `half` metres either side of its middle, following the ground. */
const gravelWay = (context: ChunkContext, frame: AxisFrame, half: number): void => {
    const { size, mesh } = context;
    const edge = (across: number): Vec3[] =>
        Array.from({ length: 17 }, (_, step) => {
            const [x, z] = frame.point((step * size) / 16, size / 2 + across);
            return [x, context.groundHeight([x, z]) + 0.03, z];
        });
    mesh.strip('gravel', edge(-half), edge(0), [0, 1, 0]);
    mesh.strip('gravel', edge(0), edge(half), [0, 1, 0]);
};

/**
 * An avenue of mausolea, as on the terraced rises of the great garden cemeteries: tomb-houses of one size
 * standing in two ranks either side of a gravel way, their fronts to it, each with a pitched roof and two pillars
 * at the door. The grille of one hangs open on a bench of flags, a tomb and a candle, the others are shut on what
 * they keep. Yews stand clipped at their doors.
 */
const mausoleumRow: Archetype = {
    zone: 'cemetery',
    label: 'Mausoleums',
    weight: 1.8,
    build: (context) => {
        const { random, size, placement } = context;
        // The street runs on through the next rooms of its stretch, built in the one stone.
        const street = wingRandom(context.info, 'mausoleum street');
        const frame = axisFrame(street.chance(0.5) ? 'x' : 'z');
        const [width, depth] = [street.range(3, 3.4), street.range(3.4, 3.8)];
        const stone = street.pick(['graveStone', 'abbeyStone'] as const);
        const walk = frame.rect([0, size], [size / 2 - 1.3, size / 2 + 1.3]);
        context.flatten(walk);
        gravelWay(context, frame, 1.3);
        const avenue = 1.55 + depth / 2 + 0.9;
        for (const side of [-1, 1] as const)
            for (const along of [2.9, 7.7, 12.5]) {
                const position = frame.point(along, size / 2 + side * avenue);
                const turns = frame.facingAcross(side === -1 ? 1 : -1);
                const [fx, fz] = forwardOf(turns);
                const centre: Vec2 = [position[0] + fx * 0.8, position[1] + fz * 0.8];
                const footprint = expandRect(footprintOf({ position: centre, turns }, [width + 0.8, depth + 1.8]), 0.3);
                if (!placement.claim(footprint, { borderMargin: 0.3 })) continue;

                context.flatten(footprint);
                addMausoleum(
                    context,
                    { position, turns },
                    { width, depth, enterable: random.chance(0.3), lit: random.chance(0.5), stone },
                );
                const yewSide: Vec2 = [-fz, fx];
                for (const sign of [-1, 1]) {
                    const spot: Vec2 = [
                        position[0] + fx * (depth / 2 + 1.2) + yewSide[0] * sign * (width / 2 + 0.2),
                        position[1] + fz * (depth / 2 + 1.2) + yewSide[1] * sign * (width / 2 + 0.2),
                    ];
                    if (placement.claim(rectAround(spot, 0.6), { borderMargin: 0.2 }))
                        addYew(context, { position: spot, turns: 0 }, { height: random.range(2.4, 3.1), kind: 'cone' });
                }
            }
        placement.reserve(walk);
        if (random.chance(0.5)) lanternAt(context, frame.point(random.pick([5.3, 10.1]), size / 2 + 1.6), true);
    },
};

/**
 * The lych-gate of a parish churchyard: a timber roof of slate on four posts with a bench in it where the coffin
 * rested, set in the churchyard wall, an avenue of clipped yews leading on between the graves, and a lantern still
 * alight on its post.
 */
const lychGate: Archetype = {
    zone: 'cemetery',
    label: 'Lych-gate and yew avenue',
    weight: 1.3,
    build: (context) => {
        const { random, size, placement } = context;
        const hub: Vec2 = [size / 2 + random.range(-1.5, 1.5), size / 2 + random.range(-1.5, 1.5)];
        const trails = layTrails(context, hub, 1.0);
        placement.reserve(rectAround(hub, 1.2));
        const trail = random.pick(trails.length ? trails : [{ side: 'n' as const, points: [hub, hub] }]);
        const index = Math.min(trail.points.length - 2, Math.round(trail.points.length * 0.3));
        const [at, next] = [trail.points[index], trail.points[index + 1]];
        const turns = turnsToward([next[0] - at[0], next[1] - at[1]]);
        placement.reserve(rectAround(at, 2.2));
        addLychGate(context, { position: at, turns });
        boundaryWall(context, at, turns, 2.2);
        for (const trailed of trails) yewAvenue(context, trailed, 2.8, 1.7);
        layRow(context, { from: [1.1, 1.4], to: [size - 1.1, 1.4], gap: 1.5, turns: 0, era: 'old', skip: 0.25 });
        layRow(context, {
            from: [1.1, size - 1.5],
            to: [size - 1.1, size - 1.5],
            gap: 1.5,
            turns: 2,
            era: 'old',
            skip: 0.25,
        });
        lanternBeside(context, trails, true);
        deadTrees(context, random.integer(0, 1));
    },
};

/**
 * A grave dug and waiting, as a sexton leaves it: a pit eight feet by three and six deep with its sides shored,
 * two timber bearers laid either side of it for the lowering straps, a runway of boards to its edge, the clay
 * heaped beside it with a spade standing in it, and old stones all round, with a lantern on a post to see by.
 */
const openGrave: Archetype = {
    zone: 'cemetery',
    label: 'Open grave',
    weight: 1,
    build: (context) => {
        const { random, size, placement } = context;
        const alongX = random.chance(0.5);
        const middle: Vec2 = [size / 2 + random.range(-1, 1), size / 2 + random.range(-1, 1)];
        placement.reserve(rectAround(middle, 3.2));
        // The ways meet at the foot of the grave, where the boards run up to it.
        const trails = layRound(
            context,
            alongX ? [middle[0] + 4, middle[1]] : [middle[0], middle[1] + 4],
            rectAround(middle, 3.8),
        );
        const [half, narrow] = [1.2, 0.45];
        const pit = alongX ? rectAround(middle, half, narrow) : rectAround(middle, narrow, half);
        addSunkenFloor(context, pit, { depth: 1.8, floor: 'plotSoil', wall: 'plotSoil' });
        context.addBoxCollider(expandRect(pit, 0.02));
        const ground = context.groundHeight(middle);
        for (const sign of [-1, 1]) {
            const offset = narrow + 0.3;
            const bearer = alongX
                ? rectOf(
                      middle[0] - half - 0.6,
                      middle[1] + sign * offset - 0.1,
                      middle[0] + half + 0.6,
                      middle[1] + sign * offset + 0.1,
                  )
                : rectOf(
                      middle[0] + sign * offset - 0.1,
                      middle[1] - half - 0.6,
                      middle[0] + sign * offset + 0.1,
                      middle[1] + half + 0.6,
                  );
            context.mesh.box('oakBeam', [bearer.x0, ground - 0.02, bearer.z0], [bearer.x1, ground + 0.1, bearer.z1]);
        }
        for (let board = 0; board < 4; board++) {
            const reach = half + 0.9 + board * 0.45;
            const planks = alongX
                ? rectOf(middle[0] + reach, middle[1] - 0.5, middle[0] + reach + 0.38, middle[1] + 0.5)
                : rectOf(middle[0] - 0.5, middle[1] + reach, middle[0] + 0.5, middle[1] + reach + 0.38);
            context.mesh.box('oakBeam', [planks.x0, ground - 0.02, planks.z0], [planks.x1, ground + 0.05, planks.z1]);
        }
        const spoil: Vec2 = alongX
            ? [middle[0] - 0.3, middle[1] + (narrow + 1.4) * (random.chance(0.5) ? 1 : -1)]
            : [middle[0] + (narrow + 1.4) * (random.chance(0.5) ? 1 : -1), middle[1] - 0.3];
        addSpadeAndSpoil(context, { position: spoil, turns: alongX ? 0 : 1 }, 2.4);
        const era = random.weighted({ old: 3, victorian: 2 } satisfies Partial<Record<keyof typeof stoneEras, number>>);
        for (const across of [1.6, 5, 8.3, 11.5, 14.4])
            layRow(context, {
                from: [1, across],
                to: [size - 1, across],
                gap: random.range(1.4, 1.8),
                turns: 0,
                era,
                ruin: 0.16,
            });
        plantYews(context, random.integer(1, 3), { cone: 1, stacked: 1, ancient: 1.4 });
        lanternBeside(context, trails, true);
    },
};

/**
 * The gate of a Victorian garden cemetery, the way in running between two small chapels of stone under one
 * lintel, one chapel for each faith, with the cemetery wall running off either side of them and clipped yews along
 * the drive beyond. Graves lie on either hand, and a lantern burns at the gate.
 */
const gatehouse: Archetype = {
    zone: 'cemetery',
    label: 'Gate chapels',
    weight: 1.1,
    build: (context) => {
        const { random, size, placement } = context;
        // The gate stands first, in the middle, and the drive runs straight through it.
        const frame = axisFrame(wingRandom(context.info, 'cemetery gate').chance(0.5) ? 'x' : 'z');
        const [at, turns, gap] = [[size / 2, size / 2] as Vec2, frame.facingAlong(random.pick([-1, 1])), 3.2];
        const site = frame.rect([size / 2 - 2.6, size / 2 + 2.6], [size / 2 - 5.3, size / 2 + 5.3]);
        placement.claim(site, { ignoreWays: true, ignoreCorners: true });
        context.flatten(rectAround(at, 5.5));
        addGateChapels(context, { position: at, turns }, { gap });
        boundaryWall(context, at, turns, gap / 2 + 3.4 + 0.3);
        const drive: Trail = {
            side: frame.startSide,
            points: Array.from({ length: 41 }, (_, step) => frame.point((step * size) / 40, size / 2)),
        };
        gravelWay(context, frame, 1.3);
        yewAvenue(context, drive, 3.2, 1.9);
        placement.reserve(frame.rect([0, size], [size / 2 - 1.4, size / 2 + 1.4]));
        for (const across of [1.6, size - 1.6])
            layRow(context, {
                from: frame.point(1.1, across),
                to: frame.point(size - 1.1, across),
                gap: 1.5,
                turns: frame.facingAcross(across < 2 ? 1 : -1),
                era: 'victorian',
                skip: 0.04,
            });
        lanternAt(context, frame.point(size / 2 - 3.2, size / 2 + 1.7), true);
    },
};

export const cemeteryArchetypes = {
    graveRows,
    familyPlots,
    mausoleumRow,
    lychGate,
    openGrave,
    gatehouse,
    ...abbeyArchetypes,
    ...burialGroundArchetypes,
} satisfies Record<string, Archetype>;
