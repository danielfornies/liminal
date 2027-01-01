import type { ArchetypeId } from '../../design/archetypes';
import { axisFrame } from '../../design/archetypes/recipes';
import {
    estateRailwayConfig,
    holdsMast,
    messengerHeight,
    overgrownSide,
    railwayMiddle,
} from '../../design/estateRailway';
import {
    estateAxis,
    isAvenueRoom,
    isGreen,
    isHousePlot,
    isRailRoom,
    isStreetRoom,
    type StreetSection,
    streetPosts,
    streetSections,
} from '../../design/hillEstate';
import type { MaterialKey } from '../../materials/materialCatalog';
import { onAxis } from '../../shared/geometry';
import { hash, SeededRandom } from '../../shared/random';
import type { ChunkInfo } from '../../types/chunk';
import type { Axis, Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { MeshBatcher } from '../MeshBatcher';
import type { EdgeOwner } from '../walls';

/**
 * The estate on the hill (`design/archetypes/hillEstate.ts`) as it is seen down a long street, past the rooms that are built:
 * the road and its pavements running on, the garden walls, a pole and a lamp to each stretch, the planes of the avenue and the
 * houses, each a box under its own roof. A few hundred triangles a room, all in the colours of what they stand for.
 */

/** Draws a box from `[along, across]` corners, `heights` over the floor of the room. */
type Block = (material: MaterialKey, along: Vec2, across: Vec2, heights: Vec2) => void;

const blockAlong =
    (mesh: MeshBatcher, axis: Axis): Block =>
    (material, [a0, a1], [c0, c1], [low, high]) => {
        const [from, to]: [Vec3, Vec3] =
            axis === 'x'
                ? [
                      [a0, low, c0],
                      [a1, high, c1],
                  ]
                : [
                      [c0, low, a0],
                      [c1, high, a1],
                  ];
        mesh.box(material, from, to, ['bottom']);
    };

const { street, avenue } = streetSections;

const wallStones = ['schoolPlasterWhite', 'estateBrick', 'greyRubble', 'estateRoughcast', 'concrete'] as const;

const { pole, lamp } = streetPosts;
const around = (middle: number, half: number): Vec2 => [middle - half, middle + half];

/** The road stands over the grass by this much, or the two would flicker into each other from so far off. */
const [roadLift, kerbLift] = [0.05, 0.14];

/** A crown of leaves `wide` about `[x, z]`, its middle at `height`, on a stem. */
const drawTree = (
    mesh: MeshBatcher,
    [x, z]: Vec2,
    { height, wide, leaves, stem = 'bark' }: { height: number; wide: number; leaves: MaterialKey; stem?: MaterialKey },
): void => {
    mesh.taperedTube(stem, [x, 0, z], [x, height, z], [wide * 0.11, wide * 0.05], 5);
    mesh.ellipsoid(leaves, [x, height, z], [wide, wide * 0.7, wide], [0, 1, 0], 0, 6);
};

/** One stretch of street, as its section has it, between such of its garden `walls` as it has. */
const drawStretch = (
    block: Block,
    { pavements, roads, promenade }: StreetSection,
    walls: readonly number[],
    random: SeededRandom,
): void => {
    const whole: Vec2 = [0, 16];
    for (const road of roads) block('estateAsphalt', whole, road, [0, roadLift]);
    for (const pavement of pavements) block('estatePaving', whole, pavement, [0, kerbLift]);
    if (promenade) block('ribbedPaving', whole, promenade.across, [0, kerbLift]);
    for (const wall of walls) block(random.pick(wallStones), whole, [wall - 0.1, wall + 0.1], [0, 1.5]);
};

/** Which ways the streets leave a crossing by: along it, and across. */
type FarWays = { ends: readonly [boolean, boolean]; across: readonly [boolean, boolean] };

/** A crossing: both its roads, and the corners between them, walled, as is any side no street leaves by. */
const drawCrossing = (
    block: Block,
    { walls, pavements, roads, promenade }: StreetSection,
    { ends, across }: FarWays,
    random: SeededRandom,
): void => {
    const [near, far] = street.walls;
    const [start, end] = [ends[0] ? 0 : street.roads[0][0], ends[1] ? 16 : street.roads[0][1]];
    for (const road of roads) block('estateAsphalt', [start, end], road, [0, roadLift]);
    const reach: Vec2 = [across[0] ? 0 : roads[0][0], across[1] ? 16 : roads[roads.length - 1][1]];
    block('estateAsphalt', street.roads[0], reach, [0, roadLift]);
    for (const [index, isOpen] of across.entries())
        if (!isOpen)
            block(
                wallStones[0],
                [ends[0] ? 0 : near, ends[1] ? 16 : far],
                [walls[index] - 0.1, walls[index] + 0.1],
                [0, 1.5],
            );
    for (const [index, along] of (
        [
            [0, near],
            [far, 16],
        ] as Vec2[]
    ).entries()) {
        if (!ends[index]) {
            const corner = index ? far : near;
            const span: Vec2 = [across[0] ? 0 : walls[0], across[1] ? 16 : walls[1]];
            block(random.pick(wallStones), [corner - 0.1, corner + 0.1], span, [0, 1.5]);
            continue;
        }
        for (const pavement of pavements) block('estatePaving', along, pavement, [0, kerbLift]);
        if (promenade) block('ribbedPaving', along, promenade.across, [0, kerbLift]);
        const stone = random.pick(wallStones);
        const corner = along[0] ? along[0] : along[1];
        for (const [side, wall] of walls.entries()) {
            if (!across[side]) continue;

            block(stone, along, [wall - 0.1, wall + 0.1], [0, 1.5]);
            block(stone, [corner - 0.1, corner + 0.1], side ? [wall, 16] : [0, wall], [0, 1.5]);
        }
    }
};

/** How each house of the estate stands from afar: its ground plan, its walls and what they are built of, and its roof. */
const farHouses: Partial<
    Record<ArchetypeId, { plan: Vec2; tall: number; walls: MaterialKey; roof?: MaterialKey; rise?: number }>
> = {
    villaPlot: { plan: [9.2, 7.4], tall: 5.6, walls: 'estateCream', roof: 'pantile', rise: 1.8 },
    ochreVilla: { plan: [8.4, 6.8], tall: 5.6, walls: 'renderOchre', roof: 'pantile', rise: 3.6 },
    whiteWallGarden: { plan: [6.6, 6], tall: 5.6, walls: 'estateCream', roof: 'pantile', rise: 1.6 },
    pinkCottage: { plan: [7.6, 8.2], tall: 3, walls: 'estateRose', roof: 'pantile', rise: 2.4 },
    terraceHouse: { plan: [10, 6.4], tall: 4.8, walls: 'estateCream', roof: 'pantile', rise: 1.3 },
    roofTerraceHouse: { plan: [7.4, 7.8], tall: 8.4, walls: 'schoolPlasterWhite' },
    rowOfHouses: { plan: [13.5, 7], tall: 5.5, walls: 'estateRose', roof: 'pantile', rise: 1.6 },
    steppedHouse: { plan: [8.4, 7.4], tall: 7.6, walls: 'estateBrick', roof: 'pantile', rise: 1.8 },
    slateHouse: { plan: [8.8, 7], tall: 3, walls: 'schoolPlasterWhite', roof: 'slate', rise: 3.4 },
    finHouse: { plan: [9.2, 7.1], tall: 5.8, walls: 'estateBrick', roof: 'pantile', rise: 0.5 },
};

/** Four slopes to a short ridge over a box `[along, across]` big, from `eaves` up by `rise`. */
const drawFarRoof = (mesh: MeshBatcher, axis: Axis, plan: Vec2, [eaves, rise]: Vec2, tiles: MaterialKey): void => {
    const [x, z] = (axis === 'x' ? plan : [plan[1], plan[0]]).map((length) => length / 2 + 0.45);
    const run = Math.min(x, z);
    const at = (sx: number, sz: number): Vec3 => [8 + sx * x, eaves, 8 + sz * z];
    const ridge = (sx: number, sz: number): Vec3 => [
        8 + sx * Math.max(x - run, 0.02),
        eaves + rise,
        8 + sz * Math.max(z - run, 0.02),
    ];
    const steep = Math.hypot(run, rise);
    for (const [a, b, normal] of [
        [
            [-1, 1],
            [1, 1],
            [0, run / steep, rise / steep],
        ],
        [
            [1, -1],
            [-1, -1],
            [0, run / steep, -rise / steep],
        ],
        [
            [1, 1],
            [1, -1],
            [rise / steep, run / steep, 0],
        ],
        [
            [-1, -1],
            [-1, 1],
            [-rise / steep, run / steep, 0],
        ],
    ] as [Vec2, Vec2, Vec3][])
        mesh.quad(tiles, [at(...a), at(...b), ridge(...b), ridge(...a)], normal);
};

type FarRoom = { mesh: MeshBatcher; archetype: ArchetypeId; axis: Axis; random: SeededRandom };

/** A street or a crossing of the estate from afar, its poles, lamps and planes in step with the ones that are built. */
const drawFarStreet = (
    { mesh, archetype, axis, random }: FarRoom,
    { walls, ways }: { walls: readonly number[]; ways: FarWays },
): void => {
    const block = blockAlong(mesh, axis);
    const point = (along: number, across: number): Vec2 => onAxis(axis, along, across);
    const plane = { wide: 3, leaves: 'leaf', stem: 'planeBark' } as const;
    if (archetype === 'planeAvenue') {
        drawStretch(block, avenue, avenue.walls, random);
        for (const along of avenue.promenade.along)
            for (const across of avenue.promenade.rows) drawTree(mesh, point(along, across), { height: 6, ...plane });
        return;
    }
    if (archetype === 'villaCrossing') {
        drawCrossing(block, street, ways, random);
        return;
    }
    if (isAvenueRoom(archetype)) {
        drawCrossing(block, avenue, ways, random);
        if (archetype !== 'avenueCrossing') drawTree(mesh, [8, 8], { height: 6.2, ...plane });
        return;
    }
    drawStretch(block, street, walls, random);
    block('deadwood', around(pole[0], 0.11), around(pole[1], 0.11), [0, 7.6]);
    block('metalPaint', around(lamp[0], 0.07), around(lamp[1], 0.07), [0, 5.6]);
    for (const across of [1.5, 14.5])
        drawTree(mesh, point(random.range(2, 14), across), {
            height: random.range(2.2, 3),
            wide: random.range(1, 1.4),
            leaves: random.pick(['foliageOlive', 'leaf', 'azaleaShade'] as const),
        });
};

/** The garden walls of a street, but for that on a side the railway runs down. */
const wallsOf = ({ edges, streetAxis }: ChunkInfo): number[] => {
    const beside = axisFrame(streetAxis ?? 'x').acrossSides;
    return street.walls.filter((_, index) => !isRailRoom(edges[beside[index]].neighbor.archetype));
};

/** The ways the streets leave a room by, along `axis` and across it. */
const waysOf = ({ streetArms = sides }: ChunkInfo, axis: Axis): FarWays => {
    const { startSide, endSide, acrossSides } = axisFrame(axis);
    const has = (side: Side) => streetArms.includes(side);
    return { ends: [has(startSide), has(endSide)], across: [has(acrossSides[0]), has(acrossSides[1])] };
};

/** A room of the railway from afar: its bed, its rails, its mast and wires, and the reeds in one long bank. */
const drawFarRailway = ({ mesh, archetype }: FarRoom, { worldSeed, coordinates }: ChunkInfo): void => {
    const axis = estateAxis(worldSeed);
    const block = blockAlong(mesh, axis);
    const { bed, masts } = estateRailwayConfig;
    const side = overgrownSide(worldSeed, coordinates);
    for (const from of [0, 4, 8, 12]) {
        const along: Vec2 = [from, from + 4];
        const middle = railwayMiddle(worldSeed, coordinates, from + 2);
        block('ballast', along, around(middle, bed.foot - 0.4), [0, bed.high]);
        for (const rail of [-0.72, 0.72])
            block('railIron', along, around(middle + rail, 0.05), [bed.high, bed.high + 0.15]);
        for (const height of [masts.contact, messengerHeight(worldSeed, coordinates, from + 2)])
            block('metalDark', along, around(middle, 0.02), [height, height + 0.04]);
        if (archetype !== 'levelCrossing')
            block('foliageOlive', along, around(middle + side * 5, 1), [0, 3.4 + ((from * 7) % 5) * 0.2]);
    }
    if (archetype === 'levelCrossing') block('estateAsphalt', street.roads[0], [0, 2.7], [0, roadLift]);
    if (archetype === 'levelCrossing') block('estateAsphalt', street.roads[0], [13.3, 16], [0, roadLift]);
    if (!holdsMast(worldSeed, coordinates)) return;

    const foot = railwayMiddle(worldSeed, coordinates, 8) + side * masts.aside;
    block('metalPaint', around(8, 0.16), around(foot, 0.06), [0, masts.feeder + 0.35]);
};

/** A house of the estate from afar, with a small tree on either side of it. */
const drawFarHouse = ({ mesh, archetype, axis, random }: FarRoom): void => {
    const house = farHouses[archetype];
    if (house) {
        const { plan, tall, walls, roof, rise = 0 } = house;
        const [a, c] = [plan[0] / 2, plan[1] / 2];
        blockAlong(mesh, axis)(walls, [8 - a, 8 + a], [8 - c, 8 + c], [0, tall]);
        if (roof) drawFarRoof(mesh, axis, plan, [tall, rise], roof);
    }
    for (const x of [2, 14])
        drawTree(mesh, [x, random.range(2, 14)], {
            height: random.range(2.4, 3.4),
            wide: random.range(1, 1.5),
            leaves: 'foliageOlive',
        });
};

/** Where the pines of a green stand from afar. */
const farPines: readonly Vec2[] = [
    [4, 4],
    [12, 5],
    [5, 12],
    [12, 12],
];

/** The likeness of a room of the estate from afar; nothing for any other. */
export const drawFarEstate = ({ info }: EdgeOwner, mesh: MeshBatcher): void => {
    const { archetype } = info.record;
    const random = new SeededRandom(hash(info.worldSeed, info.coordinates.x, info.coordinates.z, 'estate from afar'));
    const room = { mesh, archetype, axis: info.streetAxis ?? estateAxis(info.worldSeed), random };
    if (isRailRoom(archetype)) drawFarRailway(room, info);
    else if (isStreetRoom(archetype)) drawFarStreet(room, { walls: wallsOf(info), ways: waysOf(info, room.axis) });
    else if (isHousePlot(archetype)) drawFarHouse(room);
    else if (isGreen(archetype))
        for (const spot of farPines)
            drawTree(mesh, spot, {
                height: random.range(5, 7),
                wide: random.range(2, 2.8),
                leaves: 'foliageOlive',
            });
};
