import type { ChunkContext } from '../../construction/ChunkContext';
import { addLeafClump } from '../../construction/elements/nature';
import { addPathGuard, addShaft } from '../../construction/elements/organic';
import {
    addFallenMasonry,
    addRuinArch,
    addRuinPier,
    addRuinWall,
    type RuinBay,
} from '../../construction/elements/ruins';
import { addWellStair, wellStairEntry } from '../../construction/elements/stairs';
import { addTree } from '../../construction/props/forestProps';
import {
    addBareRafters,
    addFloorSlab,
    addGraveLantern,
    addLavabo,
    addPew,
    addRuinedAltar,
} from '../../construction/props/graveProps';
import { expandRect, rectAround } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { stairLookFor, stairOf } from '../stairLooks';
import type { Archetype } from './archetype';
import { deadTrees, lanternBeside, layRow, plantYews } from './cemeteryKit';
import { type AxisFrame, askew, axisFrame, layTrails, randomTurns } from './recipes';

/** A stretch of wall that stands, for hanging ivy on. */
type Standing = { position: Vec2; width: number };

type WallRun = {
    height: number;
    thickness?: number;
    bayWidth?: Vec2;
    /** Odds of each kind of bay, windows chiefly. */
    kinds?: Partial<Record<RuinBay['kind'], number>>;
    ruin?: number;
    /** Bays laid in order from the start of the wall instead of chosen, such as the three lancets of an east end. */
    fixed?: readonly RuinBay[];
};

/**
 * Lays a ruined wall along `frame`'s axis at `across`, from `along[0]` to `along[1]`, a bay at a time. A bay that
 * would stand on a trail or a claimed spot is a heap of rubble instead, so every way through stays open.
 */
const layWall = (context: ChunkContext, frame: AxisFrame, across: number, along: Vec2, run: WallRun): Standing[] => {
    const { random, placement } = context;
    const thickness = run.thickness ?? 0.8;
    const standing: Standing[] = [];
    const [narrow, broad] = run.bayWidth ?? [2.8, 3.6];
    let cursor = along[0];
    const fixed = [...(run.fixed ?? [])];
    while (along[1] - cursor > 1) {
        const given = fixed.shift();
        let width = given?.width ?? random.range(narrow, broad);
        if (!given && along[1] - cursor - width < narrow) width = along[1] - cursor;
        let kind = given?.kind ?? random.weighted(run.kinds ?? { window: 5, solid: 1.4, gap: 1 });
        const rect = frame.rect([cursor, cursor + width], [across - thickness / 2, across + thickness / 2]);
        if (kind !== 'gap' && !placement.claim(rect, { borderMargin: 0.1 })) kind = 'gap';
        const position = frame.point(cursor + width / 2, across);
        addRuinWall(
            context,
            { position, turns: frame.facingAlong(1) },
            { bays: [{ kind, width }], height: run.height, thickness, ruin: run.ruin ?? 1.4 },
        );
        if (kind !== 'gap') standing.push({ position, width });
        cursor += width;
    }
    return standing;
};

/** Ivy clumps hung on the faces of standing wall, on the side of `inward`, as high as they have climbed. */
const hangIvy = (context: ChunkContext, standing: readonly Standing[], frame: AxisFrame, inward: 1 | -1): void => {
    const { random } = context;
    for (const { position } of standing) {
        if (!random.chance(0.6)) continue;

        const [ox, oz] = frame.point(0, inward * 0.55);
        const shift = frame.point(0, 0);
        const offset: Vec2 = [ox - shift[0], oz - shift[1]];
        addLeafClump(
            context,
            'foliageDark',
            [position[0] + offset[0], random.range(0.8, 3.4), position[1] + offset[1]],
            { radii: [0.42, random.range(0.4, 0.7), 0.42], roughness: 0.25, facets: 0 },
        );
    }
};

/**
 * Piers and broken arches of an arcade along `across`, a bay apart (3.2 to 3.8 m unless given): some piers
 * whole, some stumps, the arches broken.
 */
const layArcade = (context: ChunkContext, frame: AxisFrame, across: number, along: Vec2, pitch?: number): void => {
    const { random, placement } = context;
    const bay = pitch ?? random.range(3.2, 3.8);
    const count = Math.floor((along[1] - along[0]) / bay);
    const piers: (number | undefined)[] = [];
    const [spring, shaft] = [3.1, 3.1];
    for (let index = 0; index <= count; index++) {
        const at = along[0] + (index * (along[1] - along[0])) / count;
        const position = frame.point(at, across);
        if (!placement.claim(rectAround(position, 0.6), { borderMargin: 0.1 })) {
            piers.push(undefined);
            continue;
        }
        const whole = random.chance(0.6);
        addRuinPier(context, { position, turns: 0 }, whole ? shaft : random.range(0.9, shaft), whole);
        piers.push(whole ? at : undefined);
    }
    for (let index = 0; index < count; index++) {
        const [left, right] = [piers[index], piers[index + 1]];
        if (left === undefined || right === undefined) continue;

        const span = right - left - 1.1;
        const kept = random.chance(0.45) ? 1 : random.range(0.35, 0.8);
        addRuinArch(
            context,
            { position: frame.point((left + right) / 2, across), turns: frame.facingAlong(1) },
            { span, spring, kept, band: 0.5 },
        );
    }
};

/** Floor slabs, fallen masonry and young trees, set about the inside of a ruin where its middle lies clear. */
const littering = (context: ChunkContext, floor: Rect): void => {
    const { random, placement } = context;
    const spot = (): Vec2 => [
        random.range(floor.x0 + 0.8, floor.x1 - 0.8),
        random.range(floor.z0 + 0.8, floor.z1 - 0.8),
    ];
    for (let slab = random.integer(2, 5); slab > 0; slab--) {
        const position = spot();
        if (placement.claim(rectAround(position, 0.6, 1), { borderMargin: 0.2 }))
            addFloorSlab(context, { position, turns: randomTurns(random), pose: askew(random, 0.08) }, random);
    }
    for (let heap = random.integer(2, 4); heap > 0; heap--) {
        const position = spot();
        if (placement.claim(rectAround(position, 1.2), { borderMargin: 0.2 }))
            addFallenMasonry(context, { position, turns: 0, pose: askew(random, Math.PI) }, random.integer(1, 3));
    }
    for (let sapling = random.integer(0, 2); sapling > 0; sapling--) {
        const position = spot();
        if (placement.claim(rectAround(position, 0.8), { borderMargin: 0.2 }))
            addTree(
                context,
                { position, turns: 0, pose: askew(random, Math.PI, 0.04) },
                {
                    kind: random.pick(['broadleaf', 'birch', 'dead'] as const),
                    girth: random.range(0.1, 0.18),
                    height: random.range(4, 6),
                },
            );
    }
};

/**
 * The church of a ruined Cistercian abbey, roofless in the mist: a nave of two broken arcades between aisles, their
 * outer walls pierced by empty pointed windows, the square east end with its three tall lancets, the altar under
 * them, grave slabs worn smooth in the grass between, drums of fallen pier and ivy up the stone.
 */
const ruinedAbbey: Archetype = {
    zone: 'cemetery',
    label: 'Ruined abbey',
    weight: 2.2,
    build: (context) => {
        const { random, size, placement } = context;
        const frame = axisFrame(random.chance(0.5) ? 'x' : 'z');
        const crossing = axisFrame(frame.axis === 'x' ? 'z' : 'x');
        const hub: Vec2 = [size / 2 + random.range(-2, 2), size / 2 + random.range(-2, 2)];
        const trails = layTrails(context, hub, 1);
        placement.reserve(rectAround(hub, 1.4));
        const aisle = random.range(4.3, 4.6);
        const [north, south] = [size / 2 - aisle, size / 2 + aisle];
        const run: WallRun = { height: random.range(4.6, 5.6), thickness: 0.85, bayWidth: [2.8, 3.4] };
        const northWall = layWall(context, frame, north, [0.9, size - 0.9], run);
        const southWall = layWall(context, frame, south, [0.9, size - 0.9], run);
        const pitch = random.range(3.2, 3.7);
        layArcade(context, frame, size / 2 - 2.3, [1.4, size - 1.4], pitch);
        layArcade(context, frame, size / 2 + 2.3, [1.4, size - 1.4], pitch);
        const east = random.chance(0.5);
        const gable = east ? size - 1.3 : 1.3;
        const lancets: RuinBay[] = [
            { kind: 'solid', width: 1.3 },
            { kind: 'window', width: 1.5 },
            { kind: 'solid', width: 0.7 },
            { kind: 'window', width: 1.5 },
            { kind: 'solid', width: 0.7 },
            { kind: 'window', width: 1.5 },
            { kind: 'solid', width: 1.3 },
        ];
        const endWall = layWall(context, crossing, gable, [north + 0.4, south - 0.4], {
            ...run,
            height: run.height + 0.8,
            fixed: lancets,
        });
        hangIvy(context, northWall, frame, 1);
        hangIvy(context, southWall, frame, -1);
        hangIvy(context, endWall, crossing, east ? -1 : 1);
        const altar = frame.point(east ? size - 2.6 : 2.6, size / 2);
        const altarTurns = frame.facingAlong(east ? -1 : 1);
        if (placement.claim(rectAround(altar, 1.3, 0.7), { borderMargin: 0.1 }))
            addRuinedAltar(context, { position: altar, turns: altarTurns === 0 ? 1 : altarTurns }, random.chance(0.5));
        littering(context, frame.rect([2.4, size - 2.4], [north + 1, south - 1]));
        layRow(context, { from: [1, 1.2], to: [size - 1, 1.2], gap: 1.6, turns: 0, era: 'old', skip: 0.3, ruin: 0.3 });
        plantYews(context, random.integer(1, 3), { cone: 0.5, stacked: 0.5, ancient: 2 });
        if (random.chance(0.5)) lanternBeside(context, trails, random.chance(0.5));
        deadTrees(context, random.integer(0, 2));
    },
};

/**
 * The cloister of a ruined Cistercian abbey: a square garth of grass with a lavabo fountain, grave slabs of the
 * brothers in it, an arcade of broken piers round it and a covered walk behind that. The church's wall stands
 * tall along the north, the chapter house opens off the east walk through a doorway between windows, the
 * refectory's windows line the south and the cellarer's range, mostly solid, the west.
 */
const abbeyCloister: Archetype = {
    zone: 'cemetery',
    label: 'Abbey cloister',
    weight: 1.4,
    build: (context) => {
        const { random, size, placement } = context;
        const middle = size / 2;
        const frame = axisFrame(random.chance(0.5) ? 'x' : 'z');
        const crossing = axisFrame(frame.axis === 'x' ? 'z' : 'x');
        const trails = layTrails(context, [middle, middle], 1);
        placement.reserve(rectAround([middle, middle], 1.4));
        const [garth, outer, reach] = [3, 5.4, 5.1];
        const run: WallRun = { height: random.range(4.2, 5), thickness: 0.8, bayWidth: [2, 2.6] };
        const walls: [AxisFrame, number, 1 | -1, WallRun][] = [
            [
                frame,
                middle - outer,
                1,
                { ...run, height: run.height + 1.4, kinds: { solid: 4, window: 2, door: 0.8, gap: 0.5 } },
            ],
            [frame, middle + outer, -1, { ...run, kinds: { window: 5, solid: 1.5, gap: 1 } }],
            [crossing, middle + outer, -1, { ...run, kinds: { window: 3, door: 1.8, solid: 1, gap: 0.4 } }],
            [crossing, middle - outer, 1, { ...run, kinds: { solid: 3, window: 1.4, gap: 1 } }],
        ];
        for (const [wallFrame, across, inward, wallRun] of walls)
            hangIvy(
                context,
                layWall(
                    context,
                    wallFrame,
                    across,
                    wallFrame === frame
                        ? [middle - reach - 0.7, middle + reach + 0.7]
                        : [middle - reach, middle + reach],
                    wallRun,
                ),
                wallFrame,
                inward,
            );
        for (const across of [middle - garth, middle + garth])
            layArcade(context, frame, across, [middle - garth, middle + garth], 2);
        for (const across of [middle - garth, middle + garth])
            layArcade(context, crossing, across, [middle - garth + 2, middle + garth - 2], 2);
        const lavabo: Vec2 = frame.point(middle + random.pick([-1, 1]) * 0.4, middle + 1.9);
        if (placement.claim(rectAround(lavabo, 0.95), { borderMargin: 0.1 }))
            addLavabo(context, { position: lavabo, turns: 0 });
        littering(
            context,
            frame.rect([middle - garth + 0.7, middle + garth - 0.7], [middle - garth + 0.7, middle + garth - 0.7]),
        );
        plantYews(context, random.integer(1, 2), { cone: 0.5, stacked: 0.5, ancient: 2 });
        if (random.chance(0.5)) lanternBeside(context, trails, random.chance(0.5));
        deadTrees(context, random.integer(0, 1));
    },
};

/**
 * A parish church gone to ruin: a nave under a roof that is all rafters now, a pointed door in the west gable,
 * the oak pews still in their rows either side of the aisle, and a narrower chancel through a chancel arch with
 * a triple lancet in its east wall and an altar slab below it. Slates lie all over the floor.
 */
const crumblingChapel: Archetype = {
    zone: 'cemetery',
    label: 'Crumbling chapel',
    weight: 1.5,
    build: (context) => {
        const { random, size, placement } = context;
        const frame = axisFrame(random.chance(0.5) ? 'x' : 'z');
        const crossing = axisFrame(frame.axis === 'x' ? 'z' : 'x');
        const middle: Vec2 = [size / 2 + random.range(-1.2, 1.2), size / 2 + random.range(-1.2, 1.2)];
        const [nave, chancel, width] = [random.range(5.4, 6.2), 2.6, random.range(4.8, 5.4)];
        const chancelWidth = width - 1.4;
        const centre = frame.axis === 'x' ? middle[0] : middle[1];
        const side = frame.axis === 'x' ? middle[1] : middle[0];
        const a0 = centre - (nave + chancel) / 2;
        const [a1, a2] = [a0 + nave, a0 + nave + chancel];
        const [c0, c1] = [side - width / 2, side + width / 2];
        const [d0, d1] = [side - chancelWidth / 2, side + chancelWidth / 2];
        const hub: Vec2 = [size / 2 + random.range(-2, 2), size / 2 + random.range(-2, 2)];
        const trails = layTrails(context, hub, 0.95);
        placement.reserve(rectAround(hub, 1.2));
        const run: WallRun = {
            height: random.range(4, 4.8),
            thickness: 0.7,
            bayWidth: [2.2, 2.7],
            kinds: { window: 5, solid: 1.5, gap: 0.4 },
        };
        const north = layWall(context, frame, c0, [a0 - 0.35, a1 + 0.35], run);
        const south = layWall(context, frame, c1, [a0 - 0.35, a1 + 0.35], run);
        const chancelNorth = layWall(context, frame, d0, [a1 - 0.35, a2 + 0.35], { ...run, bayWidth: [1.3, 1.6] });
        const chancelSouth = layWall(context, frame, d1, [a1 - 0.35, a2 + 0.35], { ...run, bayWidth: [1.3, 1.6] });
        const west = layWall(context, crossing, a0, [c0, c1], {
            ...run,
            bayWidth: [1.5, 2.2],
            kinds: { door: 2, solid: 1, window: 0.3 },
        });
        const arch = chancelWidth - 0.8;
        layWall(context, crossing, a1, [c0, c1], {
            ...run,
            fixed: [
                { kind: 'solid', width: (width - arch) / 2 },
                { kind: 'door', width: arch },
                { kind: 'solid', width: (width - arch) / 2 },
            ],
        });
        const east = layWall(context, crossing, a2, [d0, d1], {
            ...run,
            height: run.height + 0.8,
            bayWidth: [1.1, 1.3],
            kinds: { window: 1 },
        });
        hangIvy(context, north, frame, 1);
        hangIvy(context, south, frame, -1);
        hangIvy(context, chancelNorth, frame, 1);
        hangIvy(context, chancelSouth, frame, -1);
        hangIvy(context, west, crossing, 1);
        hangIvy(context, east, crossing, -1);
        addBareRafters(
            context,
            { position: frame.point((a0 + a1) / 2, side), turns: frame.facingAlong(1) },
            { length: nave - 0.4, width: width - 0.2, eaves: run.height - 0.2, rise: 1.9 },
        );
        const pews = Math.floor((nave - 2.2) / 1.05);
        for (let row = 0; row < pews; row++) {
            const along = a0 + 1.5 + row * 1.05;
            for (const sign of [-1, 1]) {
                if (random.chance(0.15)) continue;

                const position = frame.point(along, side + sign * 1.3);
                if (placement.claim(rectAround(position, 0.3, 0.85), { borderMargin: 0.1 }))
                    addPew(context, { position, turns: frame.facingAcross(1), pose: askew(random, 0.06) }, 1.6);
            }
        }
        const altar = frame.point(a2 - 0.9, side);
        if (placement.claim(rectAround(altar, 1.3, 0.7), { borderMargin: 0.1 }))
            addRuinedAltar(context, { position: altar, turns: frame.facingAcross(1) }, random.chance(0.6));
        littering(context, frame.rect([a0 + 0.8, a2 - 0.8], [d0 + 0.8, d1 - 0.8]));
        layRow(context, { from: [1, 1.3], to: [size - 1, 1.3], gap: 1.55, turns: 0, era: 'old', skip: 0.25 });
        layRow(context, {
            from: [1, size - 1.5],
            to: [size - 1, size - 1.5],
            gap: 1.55,
            turns: 2,
            era: 'victorian',
            skip: 0.3,
        });
        plantYews(context, random.integer(1, 3), { cone: 1, stacked: 1, ancient: 1.4 });
        lanternBeside(context, trails, true);
    },
};

/**
 * A family vault: a roofless house of stone with a pit sunk in its floor, an iron rail round it and a stair
 * winding down the walls of the shaft into the dark of the catacombs below. A lantern burns on the rim.
 */
const familyVault: Archetype = {
    zone: 'cemetery',
    label: 'Family vault',
    weight: 1.2,
    build: (context) => {
        const { random, size, placement } = context;
        const middle = size / 2;
        const pitHalf = 3;
        const pit: Rect = { x0: middle - pitHalf, z0: middle - pitHalf, x1: middle + pitHalf, z1: middle + pitHalf };
        // Every trail ends at the pit, so each breaches the house wall and meets the others round the rim.
        const trails = layTrails(context, [middle, middle], 0.95);
        const frame = axisFrame('x');
        const crossing = axisFrame('z');
        const half = 5.6;
        const run: WallRun = {
            height: random.range(3.2, 4),
            thickness: 0.55,
            bayWidth: [2.2, 3],
            kinds: { solid: 3, window: 1.4, gap: 0.2 },
            ruin: 1,
        };
        const walls = [
            [frame, middle - half, 1],
            [frame, middle + half, -1],
            [crossing, middle - half, 1],
            [crossing, middle + half, -1],
        ] as const;
        for (const [wallFrame, across, inward] of walls)
            hangIvy(
                context,
                layWall(
                    context,
                    wallFrame,
                    across,
                    [middle - half + (wallFrame === frame ? 0 : 0.3), middle + half - (wallFrame === frame ? 0 : 0.3)],
                    run,
                ),
                wallFrame,
                inward,
            );
        const stairWidth = 1.3;
        const stair = {
            width: stairWidth,
            ...stairOf(stairLookFor(context)),
            guard: { style: 'railing', material: 'metalDark', height: 0.95 },
        } as const;
        const depth = random.pick([9, 13.5]);
        addShaft(context, pit, { depth, wall: 'abbeyStone', floor: 'catacombFloor' });
        const firstWall = 0;
        addWellStair(context, pit, { ...stair, from: 0, to: -depth, firstWall });
        addPathGuard(
            context,
            [
                [pit.x0, pit.z0],
                [pit.x1, pit.z0],
                [pit.x1, pit.z1],
                [pit.x0, pit.z1],
            ],
            0,
            {
                closed: true,
                style: 'railing',
                material: 'metalDark',
                height: 0.95,
                gaps: [wellStairEntry(pit, firstWall, stairWidth)],
            },
        );
        context.flatten(expandRect(pit, 5));
        const lantern: Vec2 = [pit.x0 - 0.7, pit.z1 + 0.7];
        if (placement.claim(rectAround(lantern, 0.3), { borderMargin: 0.2 }))
            addGraveLantern(context, { position: lantern, turns: 0 }, random.chance(0.75));
        layRow(context, { from: [1, 1.3], to: [size - 1, 1.3], gap: 1.6, turns: 0, era: 'victorian', skip: 0.3 });
        plantYews(context, random.integer(2, 3), { cone: 1, stacked: 1, ancient: 1 });
        lanternBeside(context, trails, random.chance(0.5));
    },
};

export const abbeyArchetypes = { ruinedAbbey, abbeyCloister, crumblingChapel, familyVault } satisfies Record<
    string,
    Archetype
>;
