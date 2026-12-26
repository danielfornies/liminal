import type { ChunkContext } from '../../construction/ChunkContext';
import { addGallery } from '../../construction/elements/galleries';
import { addPalm } from '../../construction/props/desertProps';
import { addBanana, addBarrelTub, addStalkedClump, addTravellersPalm } from '../../construction/props/gardenProps';
import { addParkBench } from '../../construction/props/outdoorProps';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { stairLookFor, stairOf } from '../stairLooks';
import type { Archetype } from './archetype';
import { layGardenPaths, plantJungle, plantThickly } from './gardenKit';
import { buildSpiralHall, climbTo, planGalleryClimb, raisedCeiling, raisedOpeningWithin } from './levels';
import { alongHeading, axisFrame, preferredAxis } from './recipes';

/** An iron seat running all the way round the foot of a tree at `at`. */
const ringSeat = (context: ChunkContext, at: Vec2): void => {
    const { mesh } = context;
    const [inner, outer, height] = [0.5, 0.95, 0.45];
    for (const reach of [0.58, 0.7, 0.82, 0.94])
        mesh.torus('gardenIron', [at[0], height - 0.02, at[1]], reach, 0.022, { axis: 'y' });
    for (let leg = 0; leg < 8; leg++) {
        const angle = (leg / 8) * Math.PI * 2;
        const [c, s] = [Math.cos(angle), Math.sin(angle)];
        const [near, far] = [inner + 0.06, outer].map((reach): Vec2 => [at[0] + c * reach, at[1] + s * reach]);
        mesh.tube('gardenIron', [near[0], height - 0.04, near[1]], [far[0], height - 0.04, far[1]], 0.014, 4);
        for (const [x, z] of [near, far]) mesh.tube('gardenIron', [x, 0, z], [x, height - 0.04, z], 0.014, 4);
        context.addSeat([at[0] + c * 0.75, height, at[1] + s * 0.75], { posture: 'upright' });
    }
    context.addCircleCollider(at, outer, { top: height });
};

/**
 * The palm house: a jungle kept behind glass, its paths so narrow that the leaves close over them, winding to a seat
 * round a traveller's palm, whose one great fan of leaves is always spread towards you.
 */
export const palmHouse: Archetype = {
    zone: 'winterGarden',
    label: 'Palm house',
    weight: 2.6,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, random } = context;
        context.finishIn({ floor: 'plotSoil' });
        const hub: Vec2 = [size / 2 + random.range(-1.2, 1.2), size / 2 + random.range(-1.2, 1.2)];
        layGardenPaths(context, hub, { half: 0.6, clearing: 1.95 });
        const heading = alongHeading(axisFrame(preferredAxis(context)));
        addTravellersPalm(
            context,
            { position: hub, turns: 0, decay: 'whole', pose: { yaw: Math.PI / 2 - heading } },
            random.range(2.6, 3.4),
        );
        ringSeat(context, hub);
        context.placement.reserve(rectAround(hub, 1.2));
        plantJungle(context, { crowns: [3.6, 7.6] });
        context.addSight(hub, 2.6, 'wondrous');
    },
};

/** The palm court's tubs: how far apart they stand, and how tall the palms in them are. */
const court = { rows: [3.7, 6.6, 9.4, 12.3], crowns: [2.6, 3.8] } as const;

/**
 * The palm court: palms in barrel tubs in four straight rows on brick paving, and benches between them where nobody waits. Every
 * palm but one is the same height. The roof lays its ribs over the floor in shadow, and the rows stand between them.
 */
export const palmCourt: Archetype = {
    zone: 'winterGarden',
    label: 'Palm court',
    weight: 2,
    takesStairs: false,
    build: (context) => {
        const { random, placement } = context;
        context.finishIn({ floor: 'gardenBrick' });
        const frame = axisFrame(preferredAxis(context));
        const height = random.range(...court.crowns);
        const odd = random.integer(0, court.rows.length ** 2 - 1);
        court.rows.forEach((along, row) => {
            court.rows.forEach((across, column) => {
                const position = frame.point(along, across);
                if (!placement.claim(rectAround(position, 0.7), { borderMargin: 0.4, ignoreOpenEdges: true })) return;

                const soil = addBarrelTub(context, { position, turns: 0, decay: 'whole' });
                const isOdd = row * court.rows.length + column === odd;
                addPalm(context, { position, turns: 0, elevation: soil }, isOdd ? 0.9 : height, 'lush');
            });
        });
        for (const along of [5.15, 10.85])
            for (const across of [6.6, 9.4]) {
                const position = frame.point(along, across);
                const [first, last] = frame.axis === 'x' ? ([0, 2] as const) : ([1, 3] as const);
                if (placement.claim(rectAround(position, 0.8), { ignoreOpenEdges: true }))
                    addParkBench(context, { position, turns: across < 8 ? first : last }, 1.45);
            }
        context.addSight(frame.point(8, 8), 4, 'wondrous');
    },
};

/** The shade house's nave: how far its columns stand from the walls, how thick they are and how wide its path is. */
const shade = { aisle: 4.3, column: 0.1, path: 1.15 } as const;

/**
 * The shade house: one long vault of slats on pierced iron arches, a path of sand straight down the middle between two walls of
 * leaves, and the sun coming through the roof in more blades than anyone could count.
 */
export const shadeHouse: Archetype = {
    zone: 'winterGarden',
    label: 'Shade house',
    weight: 2,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, random, mesh, ceilingHeight, placement } = context;
        context.finishIn({ floor: 'plotSoil' });
        layGardenPaths(context, [size / 2, size / 2], { half: shade.path, clearing: 1.9, paving: 'gardenSand' });
        for (const x of [shade.aisle, size - shade.aisle])
            for (const z of [2.9, 8, 13.1]) {
                if (!placement.claim(rectAround([x, z], 0.2), { ignoreOpenEdges: true })) continue;

                const head = ceilingHeight + 1.35;
                mesh.tube('gardenIron', [x, 0, z], [x, head, z], shade.column, 9);
                mesh.cylinder('gardenIron', [x, z], 0.19, [0, 0.22], { segments: 9 });
                // Brackets reaching out from the head of the column to the arches.
                for (const [dx, dz] of [
                    [0.9, 0],
                    [-0.9, 0],
                    [0, 0.9],
                    [0, -0.9],
                ])
                    mesh.tube('gardenIron', [x, head - 1.1, z], [x + dx, head - 0.1, z + dz], 0.035, 5);
                context.addCircleCollider([x, z], 0.14);
            }
        for (const [x, turns] of [
            [size / 2 - 1.75, 1],
            [size / 2 + 1.75, 3],
        ] as const)
            for (const z of [4.6, 11.4])
                if (placement.claim(rectAround([x, z], 0.75), { ignoreOpenEdges: true }))
                    addParkBench(context, { position: [x, z], turns }, 1.5);
        plantThickly(context, [
            { attempts: 170, radius: 0.5, grow: (at) => addBanana(context, at, random.range(1.4, 3)) },
            {
                attempts: 420,
                radius: 0.36,
                soft: true,
                grow: (at) =>
                    addStalkedClump(
                        context,
                        at,
                        random.pick(['splitLeaf', 'splitLeaf', 'fanLeaf']),
                        random.range(0.8, 1.7),
                    ),
            },
        ]);
        context.addSight([size / 2, size / 2], 3, 'wondrous');
    },
};

/** How deep the walk among the crowns is, and how thick its iron floor. */
const walk = { depth: 1.5, thickness: 0.14 } as const;

/**
 * The walk among the crowns: a palm house with an iron walkway all round it at the height of the leaves, and a spiral
 * stair going up to it out of the ferns. It stands only below a house a storey up, whose door its walkway meets.
 */
export const crownWalk: Archetype = {
    zone: 'winterGarden',
    label: 'Walk among the crowns',
    weight: 0,
    connector: 3,
    build: (context) => {
        const { size } = context;
        const hub: Vec2 = [size / 2, size / 2];
        const target = raisedOpeningWithin(context, [3.6, 5.4]);
        if (!target) {
            buildSpiralHall(context);
            plantJungle(context, { crowns: [3, 5], palms: 14 });
            return;
        }
        context.finishIn({ floor: 'plotSoil' });
        context.raiseCeiling(raisedCeiling(context, 3.6));
        const height = target.level;
        const { onGallery, others } = planGalleryClimb(context, height, walk.depth, walk.thickness);
        const look = stairLookFor(context);
        const gallery =
            onGallery.length > 0 &&
            addGallery(context, {
                sides: [...onGallery, ...others],
                height,
                ...walk,
                floor: 'grating',
                fascia: 'gardenIron',
                underside: 'grating',
                guard: look.guard,
                stair: { width: 1.05, ...stairOf(look), guard: look.guard, winds: 'gardenIron' },
                piers: { material: 'gardenIron', half: 0.06, spacing: 3.4 },
            });
        if (!gallery) climbTo(context, onGallery);
        layGardenPaths(context, hub, { half: 0.65, clearing: 1.3 });
        plantJungle(context, { crowns: [height - 1, height + 1.6], canopy: gallery ? gallery.well : undefined });
        context.addSight(hub, 2.6, 'wondrous');
    },
};
