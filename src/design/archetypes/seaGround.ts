import type { ChunkContext } from '../../construction/ChunkContext';
import { addLump } from '../../construction/elements/nature';
import { addBoughs, addStump } from '../../construction/props/forestProps';
import { addGrave } from '../../construction/props/graveProps';
import { addColumnStump, addSlabPile, addWallFragment } from '../../construction/props/outdoorProps';
import { addBasaltColumns, addSeaPost } from '../../construction/props/seaProps';
import { addTwistedTree } from '../../construction/props/swampProps';
import { soilAt } from '../../construction/terrain';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { blocks, headstonesNear, pierBy } from '../seaFloors';
import { type FloorStyle, rockFallsIn, rockUnder } from '../seaForms';
import { type ShoreStyle, shoreOfFinish } from '../shores';
import { askew, randomTurns } from './recipes';

/**
 * What stands rooted in the bed off each shore, where the bed itself says it should (`design/seaFloors.ts`): stumps on
 * the drowned forest floor, headstones at the heads of the graves, piles down the scour a pier left.
 */

/** How deep the sea lies over the ground at a point, in metres; below 0 on dry land. */
export const depthAt = (context: ChunkContext, point: Vec2): number =>
    (context.info.seaLevel ?? 0) - (context.info.record.elevation ?? 0) - context.groundHeight(point);

/** The way down into the deep from the middle of a room, as a heading about the vertical that faces it. */
export const headingDown = (context: ChunkContext): number => {
    const { size } = context;
    const at = (x: number, z: number) => depthAt(context, [x * size, z * size]);
    const [x, z] = [at(1, 0.5) - at(0, 0.5), at(0.5, 1) - at(0.5, 0)];
    return Math.atan2(x, z);
};

/** The shore a room of the sea belongs to. */
export const shoreOfRoom = (context: ChunkContext): ShoreStyle => shoreOfFinish(context.info.record.finish);

/** The rock a shore's bed breaks up into. */
export const rockOf = (context: ChunkContext): MaterialKey => rockUnder(shoreOfRoom(context));

/** A rock `radius` metres across, split and worn round again, sunk in the bed where it came to rest. */
export const addSeaRock = (context: ChunkContext, position: Vec2, radius: number, material = rockOf(context)): void => {
    const { random } = context;
    const height = radius * random.range(0.55, 0.9);
    addLump(
        context,
        material,
        [position[0], context.groundHeight(position) + height * random.range(0.1, 0.4), position[1]],
        {
            radii: [radius * random.range(0.9, 1.25), height, radius * random.range(0.8, 1.1)],
            roughness: 0.42,
            facets: radius > 0.3 ? random.integer(7, 12) : 3,
            cut: 0.42,
            detail: radius > 0.8 ? 3 : radius > 0.3 ? 2 : radius > 0.13 ? 1 : 0,
            up: [random.range(-0.3, 0.3), 1, random.range(-0.3, 0.3)],
            spin: random.range(0, Math.PI * 2),
        },
    );
    if (radius > 0.35) context.addCircleCollider(position, radius * 0.85);
};

/** Lays the rocks that have come away from the great shapes of the bed in a room of it, great ones, over the floor `style`. */
export const layRockFalls = (context: ChunkContext, style: FloorStyle = shoreOfRoom(context)): void => {
    const { info, origin, random, size } = context;
    if (!info.ground?.coast?.formed) return;

    for (const [x, z] of rockFallsIn(style, origin, size)) {
        const at: Vec2 = [x - origin[0], z - origin[1]];
        const isInside = Math.min(...at) > 1 && Math.max(...at) < size - 1;
        if (!isInside || depthAt(context, at) < 2.2 || random.chance(0.25)) continue;

        const radius = random.range(0.55, 1) ** 2 * 1.9;
        if (context.placement.claim(rectAround(at, radius * 0.9))) addSeaRock(context, at, radius, rockUnder(style));
    }
};

/** Points of the room under at least `least` metres of water, on any of `soils`, out of `tries`. */
const spotsOn = (context: ChunkContext, soils: readonly MaterialKey[], tries: number, least = 1): Vec2[] => {
    const { random, size } = context;
    return Array.from(
        { length: tries },
        (): Vec2 => [random.range(1.2, size - 1.2), random.range(1.2, size - 1.2)],
    ).filter((at) => {
        const soil = soilAt(context.terrain, at);
        return soil !== undefined && soils.includes(soil) && depthAt(context, at) > least;
    });
};

/** From how near the smallest things on the bed are drawn, in metres to their room: past there the murk has the rest of them. */
export const smallThingsWithin = 14;

/** Stones and cobbles strewn thick wherever the bed is of `soils`, few of them higher than a shoe. */
const strewStones = (context: ChunkContext, soils: readonly MaterialKey[], tries: number, most = 0.3): void => {
    for (const at of spotsOn(context, soils, tries)) {
        const radius = 0.07 + (most - 0.07) * context.random.next() ** 3;
        const lay = () => addSeaRock(context, at, radius);
        if (radius < 0.17) context.mesh.within(smallThingsWithin, lay);
        else lay();
    }
};

/** Lays something `radius` metres round at each of the first `count` spots that are free. */
const layAt = (context: ChunkContext, spots: Vec2[], radius: number, count: number, lay: (at: Vec2) => void): void => {
    let left = count;
    for (const at of spots) {
        if (left <= 0 || !context.placement.claim(rectAround(at, radius))) continue;

        lay(at);
        left--;
    }
};

/** What is left of the line down the middle of each drowned street that runs through the room, dash by dash. */
const paintStreets = (context: ChunkContext): void => {
    const { random, size, origin, mesh } = context;
    const [long, half, every] = [1.5, 0.07, 4];
    for (const alongX of [true, false]) {
        const [from, apart] = alongX ? [origin[1], blocks.z] : [origin[0], blocks.x];
        const across = Math.ceil(from / apart) * apart - from;
        // A line on the border is drawn by the room it begins.
        const middle = across === 0 ? half : across;
        if (middle >= size - half) continue;

        for (let start = 0.8; start + long < size; start += every) {
            const point = (along: number, side: number): Vec2 =>
                alongX ? [along, middle + side] : [middle + side, along];
            const corners = [
                point(start, -half),
                point(start + long, -half),
                point(start + long, half),
                point(start, half),
            ];
            if (random.chance(0.2) || corners.some((at) => soilAt(context.terrain, at) !== 'drownedAsphalt')) continue;

            const [a, b, c, d] = corners.map(([x, z]): Vec3 => [x, context.groundHeight([x, z]) + 0.02, z]);
            mesh.quad('roadPaint', [a, b, c, d], [0, 1, 0]);
        }
    }
};

/** Walls left standing a course or two high round the plots of a drowned city, and what fell from them. */
const layRuins = (context: ChunkContext): void => {
    const { random, size } = context;
    paintStreets(context);
    const plots = spotsOn(context, ['seaConcrete', 'seaShingle', 'seaSilt'], 9, 1.5);
    layAt(context, plots, 1.5, 2, (at) => {
        const [half, along] = [random.range(1, 1.5), random.chance(0.5)];
        const end = (way: number): Vec2 => {
            const to = Math.min(size - 0.6, Math.max(0.6, at[along ? 0 : 1] + way * half));
            return along ? [to, at[1]] : [at[0], to];
        };
        const height = context.groundHeight(at);
        context.mesh.withFrame({ position: [0, 0], turns: 0, elevation: height - 0.3 }, () =>
            addWallFragment(context, end(-1), end(1), {
                height: random.range(0.7, 2.4),
                thickness: 0.32,
                material: random.pick(['seaConcrete', 'brickDark'] as const),
            }),
        );
    });
    strewStones(context, ['seaShingle'], 40, 0.4);
};

/** The piles of a pier in pairs down its scour, most broken off, the tallest still reaching for the deck. */
const layPiles = (context: ChunkContext): void => {
    const { random, size, origin } = context;
    const line = pierBy([origin[0] + size / 2, origin[1] + size / 2]) - origin[0];
    for (const side of [-2, 2])
        for (let along = 2; along < size; along += 4) {
            const at: Vec2 = [line + side, along];
            const depth = depthAt(context, at);
            if (at[0] < 0.6 || at[0] > size - 0.6 || depth < 0.6 || random.chance(0.15)) continue;
            if (!context.placement.claim(rectAround(at, 0.4))) continue;

            addSeaPost(
                context,
                at,
                random.chance(0.45) ? depth + random.range(-0.4, 1.2) : depth * random.range(0.15, 0.7),
            );
        }
    strewStones(context, ['seaShingle', 'fairGround'], 60, 0.28);
};

const layHeadstones = (context: ChunkContext): void => {
    const { random, size, origin } = context;
    const middle: Vec2 = [origin[0] + size / 2, origin[1] + size / 2];
    for (const [x, z] of headstonesNear(middle, size / 2 - 0.8)) {
        const at: Vec2 = [x - origin[0], z - origin[1]];
        if (depthAt(context, at) < 0.8 || random.chance(0.3) || !context.placement.claim(rectAround(at, 0.5))) continue;

        const fallen = random.chance(0.18);
        addGrave(
            context,
            {
                position: at,
                turns: 0,
                elevation: context.groundHeight(at) - (fallen ? 0.02 : random.range(0.02, 0.3)),
                pose: fallen
                    ? { yaw: random.range(-0.5, 0.5), pitch: random.range(1.35, 1.5) }
                    : askew(random, 0.2, 0.2),
            },
            {
                shape: random.pick(['round', 'round', 'gothic', 'cross'] as const),
                width: random.range(0.5, 0.75),
                height: random.range(0.6, 1.2),
                mound: false,
                kerb: false,
                wreath: false,
            },
        );
    }
};

const byShore: Record<ShoreStyle, (context: ChunkContext) => void> = {
    strand: (context) => strewStones(context, ['seaShingle'], 70, 0.26),
    dunes: (context) => strewStones(context, ['canyonRockPale'], 45, 0.45),
    wood: (context) => {
        const { random } = context;
        layAt(context, spotsOn(context, ['forestFloor'], 14), 0.8, random.integer(2, 4), (position) =>
            addStump(
                context,
                {
                    position,
                    turns: randomTurns(random),
                    elevation: context.groundHeight(position) - 0.06,
                    pose: askew(random, Math.PI, 0.12),
                },
                random.range(0.26, 0.5),
            ),
        );
        layAt(context, spotsOn(context, ['forestFloor', 'seaSilt'], 6), 0.7, 2, (position) =>
            addBoughs(context, { position, turns: randomTurns(random), elevation: context.groundHeight(position) }),
        );
        strewStones(context, ['seaShingle'], 90, 0.34);
    },
    ice: (context) => {
        strewStones(context, ['seaShingle', 'frostRockBlack'], 90, 0.5);
        layAt(context, spotsOn(context, ['frostRockBlack', 'seaShingle'], 12, 2), 1.1, 3, (at) =>
            addSeaRock(context, at, context.random.range(0.6, 1.3)),
        );
    },
    city: layRuins,
    seawall: (context) => {
        layAt(context, spotsOn(context, ['seaConcrete', 'seaShingle', 'seaSilt'], 8, 1.5), 1.7, 1, (position) =>
            addSlabPile(
                context,
                {
                    position,
                    turns: randomTurns(context.random),
                    elevation: context.groundHeight(position) - 0.1,
                    pose: askew(context.random, 0.6, 0.22),
                },
                'seaConcrete',
            ),
        );
        strewStones(context, ['seaShingle'], 70, 0.5);
    },
    resort: (context) => {
        layAt(context, spotsOn(context, ['drownedPaving'], 8, 1.5), 0.7, 1, (position) =>
            addColumnStump(
                context,
                {
                    position,
                    turns: 0,
                    elevation: context.groundHeight(position) - 0.05,
                    pose: askew(context.random, 0.2, 0.06),
                },
                { height: context.random.range(0.8, 3.4), radius: 0.28 },
            ),
        );
        strewStones(context, ['seaRipples'], 18, 0.16);
    },
    pier: layPiles,
    graves: layHeadstones,
    black: (context) => {
        layAt(context, spotsOn(context, ['hellBasalt'], 9, 3), 1.5, 1, (at) =>
            addBasaltColumns(
                context,
                at,
                context.random.range(1, 1.7),
                Math.min(depthAt(context, at) * 0.6, context.random.range(1.2, 4)),
            ),
        );
        strewStones(context, ['blackSand', 'hellBasalt'], 40, 0.4);
    },
    // Boulders off the cliff, washed green, in water one can see to the bottom of.
    riviera: (context) => {
        strewStones(context, ['seaShingle', 'seaRock'], 60, 0.5);
        layAt(context, spotsOn(context, ['seaRipples', 'drownedPaving'], 10, 2), 1.3, 2, (at) =>
            addSeaRock(context, at, context.random.range(0.7, 1.7), 'cragPale'),
        );
    },
    mudflat: (context) =>
        layAt(context, spotsOn(context, ['swampMud'], 10, 2), 1.4, 2, (position) =>
            addTwistedTree(
                context,
                { position, turns: 0, elevation: context.groundHeight(position) },
                { height: context.random.range(3, 6), girth: context.random.range(0.16, 0.3) },
            ),
        ),
};

/** Lays what is rooted in the bed off a room's shore: call it before anything else is set down there. */
export const layShoreBed = (context: ChunkContext): void => byShore[shoreOfRoom(context)](context);
