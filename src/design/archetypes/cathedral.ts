import type { ChunkContext } from '../../construction/ChunkContext';
import { archHead, extrudeOutline } from '../../construction/elements/facadeSite';
import { addLeafClump } from '../../construction/elements/nature';
import { addRoundRoom, type RoundRoomGap } from '../../construction/elements/rotunda';
import {
    addArchRib,
    addClusteredPier,
    addLantern,
    addPointedArcade,
    addRoseWindow,
} from '../../construction/elements/sacred';
import { addSkylight } from '../../construction/elements/structure';
import { addCrossVaults } from '../../construction/elements/vaults';
import { addGrassTuft, addMossCushion } from '../../construction/props/groundCover';
import {
    addAltar,
    addBellFrame,
    addCandelabrum,
    addCandleCrown,
    addChoirStalls,
    addEffigyTomb,
    addFont,
    addLedgerStone,
    addNavePew,
    addParclose,
    addPulpit,
    addReredos,
    addVotiveRack,
    addWell,
} from '../../construction/props/sacredProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround, rectOf, subtractRects } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { facingAlong } from '../seating';
import type { Archetype } from './archetype';
import { cathedralRuinArchetypes } from './cathedralRuins';
import { alongSolidWalls, scatter } from './grandKit';
import { buildSpiralHall } from './levels';
import { type AxisFrame, axisFrame, claimFreeSpot, preferredAxis } from './recipes';
import { beamOf, lightFromWindows, windowGlasses } from './sacredKit';

/** The end of `frame`'s axis, `1` or `-1`, that has a solid wall: `prefer` if it does, else the other. */
const solidEnd = (context: ChunkContext, frame: AxisFrame, prefer: 1 | -1): 1 | -1 | undefined => {
    const ends: [1 | -1, Side][] =
        prefer === 1
            ? [
                  [1, frame.endSide],
                  [-1, frame.startSide],
              ]
            : [
                  [-1, frame.startSide],
                  [1, frame.endSide],
              ];
    return ends.find(([, side]) => context.info.edges[side].shape.kind === 'wall')?.[0];
};

/** A slab of floor `height` up over `rect`, which the player steps onto. */
const raiseFloor = (context: ChunkContext, rect: Rect, height: number): void => {
    const stone = context.info.zone.materials.wallLower;
    context.mesh.box(stone, [rect.x0, 0, rect.z0], [rect.x1, height, rect.z1], ['bottom']);
    context.addFloorRegion(rect, height);
    context.placement.reserve(rect);
};

/**
 * A nave: a tall aisled hall between two arcades of clustered piers, their arches springing under walls
 * of coloured lancets, ribs flung across the vault from pier to pier. Down the middle runs the aisle between
 * rows of pews all facing one way, with grave slabs in the floor, a font and, now and then, a pulpit. Light
 * comes down in coloured shafts and from crowns of candles hung low.
 */
const nave: Archetype = {
    zone: 'cathedral',
    label: 'Nave',
    weight: 2.4,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const half = random.pick([3, 3.4]);
        const toward = random.chance(0.5) ? 1 : -1;
        const stone = context.info.zone.materials.wallLower;
        const glass = random.pick(windowGlasses);
        for (const side of [-1, 1])
            addPointedArcade(context, frame.point(2, middle + side * half), frame.point(14, middle + side * half), {
                bays: 3,
                springHeight: 6.2,
                wallTop: 12,
                pierHeight: 15,
                material: stone,
                glass,
            });
        for (const along of [2, 6, 10, 14])
            addArchRib(context, [frame.point(along, middle - half), frame.point(along, middle + half)], 14.4, {
                material: stone,
                boss: stone,
            });
        const font = frame.point(toward === 1 ? 1.6 : size - 1.6, middle);
        if (context.placement.claim(rectAround(font, 0.9))) addFont(context, { position: font, turns: 0 });
        if (random.chance(0.5)) {
            const spot = frame.point(6.5, middle - half + 1.3);
            if (context.placement.claim(rectAround(spot, 1.4, 1.2)))
                addPulpit(context, { position: spot, turns: frame.facingAcross(1) });
        }
        const length = half - 1.5;
        for (let row = 0, along = 4.2; along < size - 3.6; row++, along += 1.15) {
            if (row % 4 === 3) continue;

            for (const side of [-1, 1]) {
                const across = middle + side * (0.7 + length / 2);
                const footprint = frame.rect([along - 0.5, along + 0.5], [across - length / 2, across + length / 2]);
                if (context.placement.claim(footprint))
                    addNavePew(
                        context,
                        { position: frame.point(along, across), turns: frame.facingAlong(toward) },
                        length,
                    );
            }
        }
        for (let slab = random.integer(2, 4); slab > 0; slab--)
            addLedgerStone(context, {
                position: frame.point(random.range(3, size - 3), middle + random.range(-0.4, 0.4)),
                turns: frame.facingAlong(1),
            });
        for (const along of [5, 11]) addCandleCrown(context, frame.point(along, middle), random.range(5.5, 7));
        lightFromWindows(context, 2, 11);
    },
};

/**
 * A crossing: four great piers carrying the vault, and over their square a lantern tower let into the
 * roof, its lancets of coloured glass lit from behind, a beam of colour falling onto the rings of the paving.
 * Arches span between the piers and ribs run up to the lantern from each.
 */
const crossing: Archetype = {
    zone: 'cathedral',
    label: 'Crossing',
    weight: 1.3,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.range(25, 27));
        const stone = context.info.zone.materials.wallLower;
        const middle = size / 2;
        const top = context.ceilingHeight - 6;
        const reach = 3.4;
        const piers: Vec2[] = [
            [middle - reach, middle - reach],
            [middle + reach, middle - reach],
            [middle + reach, middle + reach],
            [middle - reach, middle + reach],
        ];
        for (const [index, pier] of piers.entries()) {
            if (context.placement.claim(rectAround(pier, 1.5), { borderMargin: 0 }))
                addClusteredPier(context, pier, { height: top, radius: 0.9, material: stone });
            addArchRib(context, [pier, piers[(index + 1) % 4]], top - 0.6, { material: stone, width: 0.46 });
        }
        const glass = random.shuffle([...windowGlasses]).slice(0, 2);
        addLantern(context, rectAround([middle, middle], 2.1), {
            rise: 7,
            glass,
            beam: beamOf[glass[0]],
            stone,
            light: 70,
        });
        for (const [x, z] of piers)
            context.mesh.tube(
                stone,
                [x, top - 0.4, z],
                [x + (middle - x) * 0.58, context.ceilingHeight - 0.2, z + (middle - z) * 0.58],
                0.13,
                6,
            );
        context.mesh.disc('ledger', [middle, middle], [0, 3.4], 0.012);
        context.mesh.disc('gothicSoot', [middle, middle], [3, 3.4], 0.015);
        context.mesh.disc('gothicFloor', [middle, middle], [1, 1.4], 0.015);
        scatter(context, random.integer(1, 3), [0.5, 0.5], (placement) => addCandelabrum(context, placement), 0.9);
        lightFromWindows(context, 1, 11);
    },
};

/** Two rows of choir stalls facing each other across the middle of `frame`, between `span` along it. */
const stallRows = (context: ChunkContext, frame: AxisFrame, [from, to]: Vec2): void => {
    const middle = context.size / 2;
    for (const side of [-1, 1]) {
        const across = middle + side * 2.7;
        if (context.placement.claim(frame.rect([from, to], [across - 0.7, across + 0.7])))
            addChoirStalls(
                context,
                { position: frame.point((from + to) / 2, across), turns: frame.facingAcross(-side as 1 | -1) },
                to - from,
            );
    }
};

/**
 * A choir: two facing rows of carved oak stalls under finials and, past them, up a step, the high altar
 * before a screen of pointed niches with gilt figures, a great rose window of coloured glass over it,
 * candles either side. Where the wall at the room's far end has an opening, the altar stands in the open.
 */
const choir: Archetype = {
    zone: 'cathedral',
    label: 'Choir',
    weight: 1.5,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(23);
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const solid = solidEnd(context, frame, random.chance(0.5) ? 1 : -1);
        const toward = solid ?? 1;
        const dais = frame.rect(toward === 1 ? [size - 4.4, size] : [0, 4.4], [middle - 3.2, middle + 3.2]);
        const end = solid && context.clearOfStairs(dais) && context.placement.claim(dais) ? solid : undefined;
        const facing = frame.facingAlong(-toward as 1 | -1);
        const edge = toward === 1 ? size : 0;
        const step = end ? 0.3 : 0;
        if (end) {
            raiseFloor(context, dais, step);
            addReredos(
                context,
                { position: frame.point(edge - toward * 0.5, middle), turns: facing, elevation: step },
                6,
            );
            const wall = toward === 1 ? frame.endSide : frame.startSide;
            addRoseWindow(context, wall, middle, 10.5, 2.4, context.info.zone.materials.wallLower);
        }
        const altarAt = frame.point(end ? edge - toward * 2.7 : size / 2, middle);
        if (end || context.placement.claim(rectAround(altarAt, 1.6)))
            addAltar(context, { position: altarAt, turns: facing, elevation: step }, 2.6);
        for (const across of [middle - 2.4, middle + 2.4]) {
            const position = frame.point(end ? edge - toward * 2.4 : size / 2 - 1, across);
            if (end || context.placement.claim(rectAround(position, 0.5)))
                addCandelabrum(context, { position, turns: 0, elevation: step }, 2);
        }
        stallRows(context, frame, toward === 1 ? [2.4, 10.4] : [5.6, 13.6]);
        addCandleCrown(context, frame.point(size / 2, middle), random.range(5.5, 6.5));
        lightFromWindows(context, 2, 12);
    },
};

/**
 * Chantry chapels: bays along the walls each shut off by a low oak parclose with a gap in it, an altar of
 * stone against the wall, racks of votive candles and a stand of tall ones beside it, a coloured window over
 * each. The rest of the room is paved open floor round a font or a tomb with a figure lying on it.
 */
const chapels: Archetype = {
    zone: 'cathedral',
    label: 'Chantry chapels',
    weight: 1.4,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(19);
        alongSolidWalls(context, 5.2, [4.4, 3.4], (position, turns) => {
            if (!random.chance(0.8)) return;

            context.withFrame({ position, turns }, () => {
                addAltar(context, { position: [0, -1.1], turns: 0 }, 1.8);
                addVotiveRack(context, { position: [-1.6, -1.45], turns: 0 });
                if (random.chance(0.7)) addCandelabrum(context, { position: [1.6, -1.2], turns: 0 }, 1.8);
                addParclose(context, { position: [0, 1.65], turns: 0 }, 4.2);
            });
        });
        const heart = claimFreeSpot(context, random, [0.9, 1.4], { clearance: 0.8 });
        if (heart) {
            if (random.chance(0.5)) addEffigyTomb(context, { position: heart, turns: random.pick([0, 1] as const) });
            else addFont(context, { position: heart, turns: 0 });
        }
        addCandleCrown(context, [size / 2, size / 2], random.range(5, 6.5), 0.8);
        lightFromWindows(context, 1, 10);
    },
};

/** How high the vault of a hall standing `distance` metres from its wall has risen, as the pointed lean climbs. */
const vaultHeight = (distance: number): number =>
    13 + 9 * Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, distance / 4.5)) ** 2));

/** Whether `angle` falls within `margin` of one of a round room's `gaps`, however the angles wrap. */
const inGap = (gaps: readonly RoundRoomGap[], angle: number, margin: number): boolean =>
    gaps.some((gap) => {
        const middle = (gap.from + gap.to) / 2;
        const offset = Math.atan2(Math.sin(angle - middle), Math.cos(angle - middle));
        return Math.abs(offset) <= (gap.to - gap.from) / 2 + margin;
    });

/** Three pointed lancets of coloured glass in a chapter house's face from `a` to `b`, from the sill up to their heads. */
const addFaceLancets = (context: ChunkContext, [a, b]: [Vec2, Vec2], glass: MaterialKey, stone: MaterialKey): void => {
    const { mesh } = context;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
    const [sill, springing, half] = [4.6, 11, 0.5];
    mesh.withFrame({ position: a, turns: 0, pose: { yaw } }, () => {
        for (const lancet of [-1, 0, 1]) {
            const middle = length / 2 + lancet * 1.5;
            const head = archHead('pointed', [middle - half, middle + half], springing, 8);
            extrudeOutline(mesh, glass, [[middle - half, sill], ...head, [middle + half, sill]], [-0.24, 0.24]);
            extrudeOutline(
                mesh,
                stone,
                [
                    [middle - half - 0.14, sill - 0.14],
                    ...archHead('pointed', [middle - half - 0.14, middle + half + 0.14], springing, 8),
                    [middle + half + 0.14, sill - 0.14],
                ],
                [-0.3, 0.3],
            );
        }
    });
};

/**
 * A chapter house: an octagon of walls with a window of three lancets in every face, a single clustered
 * pier in the middle, eight ribs fanning from its capital to the corners and eight more to the faces, stone
 * benches along the faces where the chapter sat, and in the floor a ring of paving. Coloured light comes
 * through the windows, and a candle crown hangs low.
 */
const chapterHouse: Archetype = {
    zone: 'cathedral',
    label: 'Chapter house',
    weight: 1,
    takesStairs: false,
    build: (context) => {
        const { random, size, mesh } = context;
        const middle = size / 2;
        const centre: Vec2 = [middle, middle];
        const stone = context.info.zone.materials.wallLower;
        const [capital, radius] = [15, 7.6];
        const apothem = radius * Math.cos(Math.PI / 8);
        const gaps = addRoundRoom(context, { radius, sides: 8, height: 16, material: stone });
        context.placement.reserve(rectAround(centre, 1.4));
        addClusteredPier(context, centre, { height: capital, radius: 0.95, material: stone });
        for (let rib = 0; rib < 16; rib++) {
            const toCorner = rib % 2 === 0;
            const angle = (rib / 16) * Math.PI * 2 + Math.PI / 8;
            const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
            const reach = (toCorner ? radius : apothem) - 0.2;
            const wallGap = (at: number) => (toCorner ? (reach + 0.2 - at) * Math.cos(Math.PI / 8) : reach + 0.2 - at);
            const points = Array.from({ length: 13 }, (_, step): Vec3 => {
                const at = 0.9 + ((reach - 0.9) * step) / 12;
                const blend = Math.min(1, Math.max(0, (at - 0.9) / 2.6));
                const height = capital * (1 - blend) + (vaultHeight(wallGap(at)) - 0.35) * blend;
                return [middle + cos * at, height, middle + sin * at];
            });
            for (let step = 0; step + 1 < points.length; step++)
                mesh.tube(stone, points[step], points[step + 1], toCorner ? 0.16 : 0.1, 6);
        }
        mesh.disc('ledger', centre, [1.4, 4.2], 0.012);
        mesh.disc('gothicSoot', centre, [3.9, 4.2], 0.015);
        for (let face = 0; face < 8; face++) {
            const angle = (face / 8) * Math.PI * 2;
            if (inGap(gaps, angle, Math.PI / 8)) continue;

            const corners = [angle - Math.PI / 8, angle + Math.PI / 8].map(
                (at): Vec2 => [middle + Math.cos(at) * radius, middle + Math.sin(at) * radius],
            );
            addFaceLancets(context, [corners[0], corners[1]], random.pick(windowGlasses), stone);
            context.withFrame(
                {
                    position: [
                        middle + Math.cos(angle) * (apothem - 0.75),
                        middle + Math.sin(angle) * (apothem - 0.75),
                    ],
                    ...facingAlong([-Math.cos(angle), -Math.sin(angle)]),
                },
                () => {
                    mesh.box(stone, [-2, 0, -0.3], [2, 0.5, 0.3]);
                    mesh.box(stone, [-2, 0.5, 0.2], [2, 1.2, 0.3]);
                    context.addBoxCollider({ x0: -2, z0: -0.3, x1: 2, z1: 0.3 }, { top: 1.2 });
                },
            );
        }
        addCandleCrown(context, [middle + 2, middle - 2], random.range(5, 6), 0.7);
        lightFromWindows(context, 2, 11);
    },
};

/**
 * A cloister: a low vaulted walk of pointed arches round an open garth of grass, yew and a well, the sky
 * above it pale and still, the walls of the church standing tall over the roof of the walk on every side.
 */
const cloister: Archetype = {
    zone: 'cathedral',
    label: 'Cloister',
    weight: 1.2,
    // The walk's low roof would cut through a stair tower.
    takesStairs: false,
    build: (context) => {
        const { random, size, mesh } = context;
        const walk = random.pick([2.8, 3.2]);
        const court = rectOf(walk, walk, size - walk, size - walk);
        const soffit = 4.6;
        const { ceiling, wallLower } = context.info.zone.materials;
        for (const strip of subtractRects(rectOf(0, 0, size, size), [court]))
            mesh.box(ceiling, [strip.x0, soffit, strip.z0], [strip.x1, soffit + 0.35, strip.z1]);
        const corners: Vec2[] = [
            [court.x0, court.z0],
            [court.x1, court.z0],
            [court.x1, court.z1],
            [court.x0, court.z1],
        ];
        for (const [index, from] of corners.entries()) {
            const to = corners[(index + 1) % 4];
            const ordered: [Vec2, Vec2] = from[0] + from[1] < to[0] + to[1] ? [from, to] : [to, from];
            addPointedArcade(context, ...ordered, {
                bays: 4,
                pierRadius: 0.32,
                springHeight: 2.7,
                wallTop: soffit,
                pierHeight: soffit,
                material: wallLower,
                thickness: 0.4,
            });
        }
        const garth = rectOf(court.x0 + 0.5, court.z0 + 0.5, court.x1 - 0.5, court.z1 - 0.5);
        mesh.level('grass', garth, 0.012);
        mesh.box(wallLower, [garth.x0 - 0.15, 0, garth.z0 - 0.15], [garth.x1 + 0.15, 0.12, garth.z0], ['bottom']);
        mesh.box(wallLower, [garth.x0 - 0.15, 0, garth.z1], [garth.x1 + 0.15, 0.12, garth.z1 + 0.15], ['bottom']);
        mesh.box(wallLower, [garth.x0 - 0.15, 0, garth.z0], [garth.x0, 0.12, garth.z1], ['bottom']);
        mesh.box(wallLower, [garth.x1, 0, garth.z0], [garth.x1 + 0.15, 0.12, garth.z1], ['bottom']);
        addSkylight(context, garth, { mullionSpacing: 40, shaftHeight: 1 });
        addWell(context, [size / 2, size / 2], 0.9);
        for (const [x, z] of [
            [garth.x0 + 1.4, garth.z0 + 1.4],
            [garth.x1 - 1.4, garth.z1 - 1.4],
        ])
            addLeafClump(context, 'foliageDark', [x, 1.2, z], { radii: [1.1, 1.2, 1.1], roughness: 0.3, detail: 1 });
        for (let tuft = 0; tuft < 7; tuft++) {
            const at: Vec2 = [
                random.range(garth.x0 + 0.4, garth.x1 - 0.4),
                random.range(garth.z0 + 0.4, garth.z1 - 0.4),
            ];
            addGrassTuft(context, random, at, random.range(0.6, 1), 'grassTuft');
        }
        addMossCushion(context, random, [garth.x0 + 2, garth.z1 - 2], 1.2);
        const edge = walk / 2;
        for (const along of [4, 12])
            for (const [x, z] of [
                [along, edge],
                [along, size - edge],
                [edge, along],
                [size - edge, along],
            ] satisfies Vec2[])
                context.addLight([x, soffit - 0.6, z], { color: 0xffb35c, candela: 3, behavior: { kind: 'fire' } });
    },
};

/**
 * A crypt: groin vaults ribbed along every line of squat clustered piers, three bays each way, the vaults
 * running on past the walls into the next crypt. It is dark but for candles; slabs of the dead are let into
 * the floor, tombs have figures lying on them, and racks of votive lights burn.
 */
const crypt: Archetype = {
    zone: 'cathedral',
    label: 'Crypt',
    weight: 1.2,
    // The low vault would cut through a stair tower.
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        const { materials } = context.info.zone;
        const { piers } = addCrossVaults(context, {
            spring: 2.7,
            material: materials.ceiling,
            rib: materials.wallLower,
        });
        for (const pier of piers)
            if (context.placement.claim(rectAround(pier, 0.7)))
                addClusteredPier(context, pier, { height: 2.7, radius: 0.46, material: materials.wallLower });
        scatter(context, random.integer(2, 3), [0.65, 1.2], (placement) => addEffigyTomb(context, placement), 0.9);
        scatter(context, random.integer(2, 4), [0.4, 0.4], (placement) => addVotiveRack(context, placement), 0.7);
        scatter(context, random.integer(1, 2), [0.4, 0.4], (placement) => addCandelabrum(context, placement, 1.5), 0.7);
        for (let slab = random.integer(3, 6); slab > 0; slab--)
            addLedgerStone(context, {
                position: [random.range(2, size - 2), random.range(2, size - 2)],
                turns: random.pick([0, 1] as const),
            });
    },
};

/**
 * A bell tower: a stone shaft the height of the church, its stair winding up the walls to every way out
 * above, a bronze bell on an oak stand in a corner of the floor.
 */
const bellTower: Archetype = {
    zone: 'cathedral',
    label: 'Bell tower',
    weight: 0.7,
    connector: 1,
    build: (context) => {
        buildSpiralHall(context);
        const spot = claimFreeSpot(context, context.random, [1.1, 0.7], { clearance: 0.8 });
        if (spot) addBellFrame(context, { position: spot, turns: context.random.pick([0, 1] as const) });
    },
};

export const cathedralArchetypes = {
    nave,
    crossing,
    choir,
    chapels,
    chapterHouse,
    cloister,
    crypt,
    bellTower,
    ...cathedralRuinArchetypes,
} satisfies Record<string, Archetype>;
