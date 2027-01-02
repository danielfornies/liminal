import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFrame } from '../../construction/elements/levels';
import { mallLookOf } from '../../construction/elements/mallHall';
import { addColumn } from '../../construction/elements/structure';
import { addCrateStack, addTrashBags } from '../../construction/props/cityProps';
import { addStepLadder } from '../../construction/props/homeFurniture';
import { addMannequin } from '../../construction/props/homeProps';
import {
    addClothesRack,
    addGlassCounter,
    addSlatWall,
    addTill,
    clothesRackRadius,
    glassCounterSize,
    tillSize,
} from '../../construction/props/mallProps';
import { addMopBucket } from '../../construction/props/serviceProps';
import { addPalletRack, addTrolley } from '../../construction/props/storeProps';
import type { SeededRandom } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import { turnsFromWall } from '../../types/world';
import { mallPlaceAt } from '../mallHalls';
import type { WearState } from '../wear';
import type { Archetype } from './archetype';
import { lowerCeiling } from './cityRecipes';
import { mallLamps, mallStateOf, mallStream } from './mallKit';
import {
    type AxisFrame,
    axisFrame,
    ceilingLightGrid,
    claimFreeSpot,
    footprintOf,
    isSolidAt,
    randomTurns,
    solidSides,
} from './recipes';

/** What lies behind the fronts of a shopping mall: the shops that can still be walked into, the department stores, and the way the stock came. */

const frameOf = ({ info }: ChunkContext): AxisFrame => axisFrame(mallPlaceAt(info.worldSeed, info.coordinates).axis);

/** Hangs slat walls along the shop's own walls wherever there is a length of wall for one. */
const lineWalls = (context: ChunkContext, random: SeededRandom, odds: number): void => {
    const wide = 3.4;
    for (const side of solidSides(context))
        for (const along of [2.9, 6.5, 10.1, 13.3]) {
            if (!random.chance(odds) || !isSolidAt(context, side, along, wide / 2)) continue;

            const wall = wallFrame(side);
            const rect = wall.rect([along - wide / 2 + 0.05, along + wide / 2 - 0.05], [0, 0.3]);
            if (!context.placement.claim(rect, { borderMargin: -1 })) continue;

            addSlatWall(
                context,
                { position: wall.point(along, 0.02), turns: turnsFromWall[side] },
                { wide: wide - 0.1, random },
            );
        }
};

/** Puts `count` of something down where there is floor for it, `half` of it each way. */
const putAbout = (
    context: ChunkContext,
    random: SeededRandom,
    count: number,
    half: Vec2,
    add: (placement: PropPlacement) => void,
): void => {
    for (let left = count; left > 0; left--) {
        const at = claimFreeSpot(context, random, half, { clearance: 0.5 });
        if (at) add({ position: at, turns: randomTurns(random) });
    }
};

/** Patches of the carpet as it was when it was new, where something stood on it for years. */
const markCarpet = ({ mesh, size }: ChunkContext, random: SeededRandom): void => {
    for (let mark = random.integer(3, 7); mark > 0; mark--) {
        const at: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
        if (random.chance(0.5)) mesh.disc('mallCarpetFresh', at, [0, 0.62], 0.004 + mark * 0.0004);
        else
            mesh.level(
                'mallCarpetFresh',
                rectAround(at, random.range(0.3, 1.2), random.range(0.3, 0.5)),
                0.004 + mark * 0.0004,
            );
    }
};

/** What a shop is left with, as likely as each is by how far gone the place is. */
const shopLeft: Record<WearState, { stocked: number; bare: number; gutted: number }> = {
    kept: { stocked: 3, bare: 0.8, gutted: 0.3 },
    tired: { stocked: 2, bare: 1.4, gutted: 0.6 },
    left: { stocked: 0.8, bare: 2, gutted: 1.4 },
    wrecked: { stocked: 0.3, bare: 1.4, gutted: 2.4 },
};

/** A shop the grille was left up on: its racks pushed together, its till open, and the marks in the carpet of everything that was sold. */
const mallShop: Archetype = {
    zone: 'mall',
    label: 'A shop that has closed',
    weight: 4,
    takesStairs: false,
    keepsSquare: true,
    worksWalls: true,
    build: (context) => {
        const { placement, size } = context;
        const frame = frameOf(context);
        const random = mallStream(context, 'shop');
        const look = mallLookOf(context);
        const left = random.weighted(shopLeft[mallStateOf(context)]);
        const paint = random.pick(look.shops);
        context.finishIn({
            floor:
                left === 'gutted'
                    ? 'grimeConcrete'
                    : random.pick(['mallCarpet', 'mallCarpetWorn', 'laminate'] as const),
            wallUpper: random.pick(['plaster', 'paintCream', paint] as const),
            wallLower: paint,
        });
        const low = lowerCeiling(context, 3.7);
        // The desk stands across the back of the shop or along it, wherever it has a wall behind it.
        const [side] = random.shuffle(solidSides(context));
        if (side) {
            const wall = wallFrame(side);
            const till: PropPlacement = {
                position: wall.point(random.range(4, size - 4), 1.9),
                turns: turnsFromWall[side],
            };
            if (left !== 'gutted' && placement.claim(footprintOf(till, tillSize), { borderMargin: 0.3 }))
                addTill(context, till, paint);
        }
        if (left !== 'gutted') {
            lineWalls(context, random, left === 'stocked' ? 0.85 : 0.5);
            markCarpet(context, random);
        }
        if (left === 'stocked') {
            putAbout(context, random, random.integer(4, 7), [clothesRackRadius, clothesRackRadius], (at) =>
                addClothesRack(context, at, random),
            );
            context.withRandom(random, () =>
                putAbout(context, random, random.integer(1, 3), [0.4, 0.4], (at) => addMannequin(context, at)),
            );
        } else
            context.withRandom(random, () => {
                putAbout(context, random, random.integer(0, 2), [0.5, 0.5], (at) => addCrateStack(context, at));
                if (random.chance(0.35)) putAbout(context, random, 1, [0.5, 0.5], (at) => addStepLadder(context, at));
                if (left === 'gutted' && random.chance(0.5))
                    putAbout(context, random, 1, [0.6, 0.6], (at) => addTrashBags(context, at));
            });
        context.underSoffit(low, () =>
            ceilingLightGrid(context, { kind: 'troffer', spacing: 4, axis: frame.axis, odds: mallLamps(context) }),
        );
    },
};

/** The ground floor of a department store: an aisle of pale stone between islands of carpet, counters that sold scent, and nobody to say no to. */
const mallDepartment: Archetype = {
    zone: 'mall',
    label: 'The department store',
    weight: 2,
    takesStairs: false,
    keepsSquare: true,
    worksWalls: true,
    build: (context) => {
        const { mesh, placement, size } = context;
        const frame = frameOf(context);
        const random = mallStream(context, 'store');
        const state = mallStateOf(context);
        context.finishIn({ floor: 'marbleWhite', wallLower: 'mallTeak', wallUpper: 'paintCream' });
        const low = lowerCeiling(context, 4.6);
        for (const along of [4, 12])
            for (const across of [4, 12]) {
                const at = frame.point(along, across);
                mesh.level('mallCarpet', rectAround(at, 2.9), 0.006);
                if (placement.claim(rectAround(at, 0.5), { borderMargin: 0 }))
                    addColumn(context, at, { style: 'square', radius: 0.38, material: 'mirrorSilver' });
                for (const turn of [0, 1, 2, 3] as const) {
                    if (random.chance(0.22)) continue;

                    const [dx, dz] = [
                        [0, 1.35],
                        [1.35, 0],
                        [0, -1.35],
                        [-1.35, 0],
                    ][turn];
                    const counter: PropPlacement = { position: [at[0] + dx, at[1] + dz], turns: turn };
                    if (placement.claim(footprintOf(counter, glassCounterSize), { borderMargin: 0.2 }))
                        addGlassCounter(
                            context,
                            counter,
                            random.chance({ kept: 0.4, tired: 0.2, left: 0.08, wrecked: 0 }[state]),
                            random,
                        );
                }
            }
        // Two or three together on a low stage, where the aisles cross.
        const middle: Vec2 = [size / 2, size / 2];
        if (placement.claim(rectAround(middle, 1.25), { borderMargin: 0 })) {
            mesh.cylinder('plasticWhite', middle, 1.2, [0, 0.22], { segments: 40 });
            mesh.cylinder('brass', middle, 1.212, [0, 0.05], { segments: 40 });
            context.addCircleCollider(middle, 1.2, { bottom: 0, top: 0.22 });
            context.withRandom(random, () => {
                const count = random.integer(2, 3);
                for (let index = 0; index < count; index++) {
                    const angle = (index / count) * Math.PI * 2 + 0.5;
                    addMannequin(context, {
                        position: [middle[0] + Math.cos(angle) * 0.62, middle[1] + Math.sin(angle) * 0.62],
                        turns: 0,
                        elevation: 0.22,
                        pose: { yaw: Math.PI / 2 - angle + random.range(-0.4, 0.4) },
                    });
                }
            });
            context.addSight(middle, 2, 'sombre');
        }
        context.underSoffit(low, () =>
            ceilingLightGrid(context, { kind: 'troffer', spacing: 4, axis: frame.axis, odds: mallLamps(context) }),
        );
    },
};

/** The corridor behind the shops, where the floor is concrete and the walls are painted to the height of a trolley, and nobody was to be seen from the front. */
const mallBackway: Archetype = {
    zone: 'mall',
    label: 'Behind the shops',
    weight: 2,
    takesStairs: false,
    keepsSquare: true,
    worksWalls: true,
    build: (context) => {
        const { placement, size } = context;
        const frame = frameOf(context);
        const random = mallStream(context, 'stock');
        context.finishIn({
            floor: 'grimeConcrete',
            wallLower: 'serviceWall',
            wallUpper: 'paintCream',
            ceiling: 'grimeConcrete',
        });
        const low = lowerCeiling(context, 4.2);
        for (const across of [2.2, size - 2.2])
            for (const along of [4, 11.4]) {
                if (random.chance(0.35)) continue;

                const rack: PropPlacement = { position: frame.point(along, across), turns: frame.axis === 'x' ? 0 : 1 };
                if (placement.claim(footprintOf(rack, [5.5, 1.2]), { borderMargin: 0.2 }))
                    context.withRandom(random, () => addPalletRack(context, rack, 2, [0.15, 1.6]));
            }
        context.withRandom(random, () => {
            putAbout(context, random, random.integer(1, 3), [0.5, 0.5], (at) => addCrateStack(context, at));
            putAbout(context, random, random.integer(0, 2), [0.4, 0.55], (at) => addTrolley(context, at, false));
            putAbout(context, random, random.integer(0, 1), [0.5, 0.5], (at) => addMopBucket(context, at));
            putAbout(context, random, random.integer(0, 1), [0.6, 0.6], (at) => addTrashBags(context, at));
        });
        context.underSoffit(low, () =>
            ceilingLightGrid(context, { kind: 'tube', spacing: 5.3, axis: frame.axis, odds: mallLamps(context) }),
        );
    },
};

export const mallShopArchetypes = { mallShop, mallDepartment, mallBackway } satisfies Record<string, Archetype>;
