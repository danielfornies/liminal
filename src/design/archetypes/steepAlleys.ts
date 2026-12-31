import type { ChunkContext } from '../../construction/ChunkContext';
import type { TownManner } from '../../construction/props/oldTownHouse';
import { addWashingLine } from '../../construction/props/streetProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp } from '../../shared/math';
import type { Vec2 } from '../../types/geometry';
import { wingRandom } from '../moods';
import type { Archetype } from './archetype';
import { buildTown, candlesFor, type TownRecipe, warmthOf } from './oldTown';
import type { TownPlan } from './oldTownPlan';

/**
 * Where the back alleys run up the hill the old town stands on. The lanes are the town's, as narrow and as steep, but the
 * city has been built on top of them: brick backs six storeys high, iron landings, pipes, and a sign for something shut.
 */

/** The brick a wing of them is built of, the pale kind and the dark. */
const builds = {
    soot: { stones: ['sootBrick', 'flakedConcrete'], plasters: ['sootBrick', 'wornBrick', 'flakedConcrete'] },
    rust: { stones: ['wornBrick', 'carvedRock'], plasters: ['wornBrick', 'sootBrick', 'stockBrick'] },
    lime: { stones: ['sootBrick', 'carvedRock'], plasters: ['stockBrick', 'washCream', 'wornBrick'] },
} as const satisfies Record<string, { stones: MaterialKey[]; plasters: MaterialKey[] }>;

/** The most signs over the lanes of one room. */
const mostSigns = 1;

/** How lived in they are where nobody lives in them, on the scale of `warmthOf`. */
const leastWarmth = 0.24;

const mannerOf = ({ info, random }: ChunkContext): TownManner => {
    const wing = wingRandom(info, 'steep alleys');
    // No sky reaches the bottom of these, so somebody always keeps a lamp or two going.
    const warmth = lerp(leastWarmth, 0.85, info.record.mood ? warmthOf[info.record.mood] : 0.5);
    let hung = 0;
    return {
        ...builds[wing.pick(['soot', 'rust', 'lime'] as const)],
        timber: 'metalDark',
        roof: 'slate',
        paints: ['oldEnamelGrey', 'oldEnamelGreen', 'metalRust', 'oldEnamelBlue', 'oldEnamelRed'],
        paving: 'riverCobble',
        warmth,
        burnsBehind: candlesFor(warmth),
        fittings: {
            kind: 'iron',
            hangsSign: () => {
                if (hung >= mostSigns || !random.chance(0.16)) return false;

                hung++;
                return true;
            },
        },
    };
};

const buildSteepAlley = (context: ChunkContext, recipe: TownRecipe): void =>
    buildTown(context, { ...recipe, lampsKept: 4 }, mannerOf(context));

/** A lane of steps between the backs of tall blocks, which turns before anybody can see where it goes. */
const steepAlley: Archetype = {
    zone: 'alley',
    label: 'Alley of steps',
    weight: 2.4,
    connector: 2.4,
    holdsOddities: false,
    build: (context) =>
        buildSteepAlley(context, { yard: [0.75, 1.1], hill: [1.8, 4.4], over: 2, arches: 0, storeys: [4, 7] }),
};

/** Lanes that go on under the blocks themselves, one low passage after another with a slot of rain between. */
const underTheBacks: Archetype = {
    zone: 'alley',
    label: 'Under the backs',
    weight: 1.4,
    connector: 1,
    holdsOddities: false,
    build: (context) =>
        buildSteepAlley(context, { yard: [0.75, 1], hill: [0.8, 2.4], over: 6, arches: 0, storeys: [4, 6] }),
};

/** Washing on every storey over a yard, line above line until it is all there is of the sky. */
const washingUpTheWell = (context: ChunkContext, { yard, level }: Omit<TownPlan, 'houses'>): void => {
    const { random } = context;
    const lines = random.integer(4, 6);
    for (let line = 0; line < lines; line++) {
        const share = random.range(0.15, 0.85);
        const [from, to]: [Vec2, Vec2] =
            line % 2
                ? [
                      [lerp(yard.x0, yard.x1, share), yard.z0 + 0.1],
                      [lerp(yard.x0, yard.x1, share), yard.z1 - 0.1],
                  ]
                : [
                      [yard.x0 + 0.1, lerp(yard.z0, yard.z1, share)],
                      [yard.x1 - 0.1, lerp(yard.z0, yard.z1, share)],
                  ];
        context.outOfReach(() => addWashingLine(context, from, to, level + 4 + line * 2.1));
    }
};

/** The bottom of a light well: a yard four strides across and eight storeys deep, with everybody's washing hung over it. */
const washingWell: Archetype = {
    zone: 'alley',
    label: 'The bottom of the well',
    weight: 1.2,
    connector: 0.8,
    holdsOddities: false,
    build: (context) =>
        buildSteepAlley(context, {
            yard: [1.7, 2.2],
            hill: [0.8, 2],
            over: 2,
            arches: 0,
            storeys: [6, 8],
            furnish: washingUpTheWell,
        }),
};

export const steepAlleyArchetypes = { steepAlley, underTheBacks, washingWell } satisfies Record<string, Archetype>;
