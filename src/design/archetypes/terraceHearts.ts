import type { ChunkContext } from '../../construction/ChunkContext';
import { addTrampoline } from '../../construction/props/backGardenProps';
import { addStrayCar } from '../../construction/props/car';
import { addScarecrow } from '../../construction/props/farmProps';
import { addCloudPine, addMaple } from '../../construction/props/japaneseProps';
import { addVendingTwin } from '../../construction/props/officeHallProps';
import { addStoneLantern } from '../../construction/props/spaProps';
import { addLightColumn } from '../../construction/props/sprawlProps';
import { addDryFountain, addKiosk, addWashingLine } from '../../construction/props/streetProps';
import { addTwistedTree } from '../../construction/props/swampProps';
import { hash, SeededRandom } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import type { ZoneId } from '../../types/world';
import { claimAcrossWays, randomTurns } from './recipes';

/**
 * What a square under terraces is about. Such squares come up wherever the ground steps, so each has at most one thing in
 * the middle of it, belonging to where it is, and the steps go round it.
 */
type Heart = {
    /** Half the floor it takes, each way. */
    half: number;
    mood?: SightMood;
    draw: (context: ChunkContext, placement: PropPlacement, random: SeededRandom) => void;
};

type SightMood = Parameters<ChunkContext['addSight']>[2];

/** Two drinks machines back to back, the only light on the square. */
const machinesBackToBack: Heart = {
    half: 0.9,
    draw: (context, { position: [x, z], turns }) => {
        const across = turns % 2 === 1;
        for (const [side, facing] of [
            [-1, across ? 3 : 2],
            [1, across ? 1 : 0],
        ] as const)
            addVendingTwin(context, {
                position: across ? [x + side * 0.42, z] : [x, z + side * 0.42],
                turns: facing,
            });
    },
};

const deadTree = (height: number): Heart => ({
    half: 0.8,
    mood: 'sombre',
    draw: (context, placement) => addTwistedTree(context, placement, { height, girth: 0.34 }),
});

/** White washing over the whole square, line behind line, higher than anyone could have hung it. */
const washingOverhead: Heart = {
    half: 0,
    mood: 'nostalgic',
    draw: (context, { turns }, random) => {
        const { size } = context;
        for (let line = 0; line < 5; line++) {
            const along = 2.6 + line * 2.7;
            const [from, to]: [Vec2, Vec2] =
                turns % 2
                    ? [
                          [along, 0.4],
                          [along, size - 0.4],
                      ]
                    : [
                          [0.4, along],
                          [size - 0.4, along],
                      ];
            addWashingLine(context, from, to, random.range(7.4, 9.4));
        }
    },
};

const hearts: Partial<Record<ZoneId, readonly Heart[]>> = {
    street: [
        { half: 1.9, mood: 'nostalgic', draw: (context, placement) => addDryFountain(context, placement, 1.8) },
        { half: 1.3, draw: addKiosk },
        deadTree(7),
        machinesBackToBack,
    ],
    alley: [
        washingOverhead,
        machinesBackToBack,
        { half: 2.4, mood: 'sombre', draw: (context, placement, random) => addStrayCar(context, placement, random) },
    ],
    megablock: [
        {
            half: 0.8,
            mood: 'wondrous',
            draw: (context, { position }, random) =>
                addLightColumn(context, position, random.pick(['holoCyan', 'holoMagenta', 'holoAmber'] as const), 9),
        },
        machinesBackToBack,
        washingOverhead,
    ],
    cornfield: [{ half: 0.7, mood: 'dreadful', draw: addScarecrow }, deadTree(6)],
    backyards: [
        { half: 1.5, mood: 'nostalgic', draw: (context, placement) => addTrampoline(context, placement) },
        deadTree(5),
    ],
    japaneseGarden: [
        { half: 0.7, draw: (context, { position }) => addCloudPine(context, position, 5) },
        { half: 0.7, mood: 'wondrous', draw: (context, { position }) => addMaple(context, position, 6, 'mapleRed') },
        { half: 0.4, mood: 'tender', draw: addStoneLantern },
    ],
};

/** How often a square is left with nothing in it. */
const emptyOdds = 0.25;

/** Spots a metre apart over the inside of a square whose middle is at `middle` both ways, the nearest to it first. */
const spotsFromMiddle = (middle: number): Vec2[] => {
    const steps = Array.from({ length: 9 }, (_, index) => index - 4);
    return steps
        .flatMap((x) => steps.map((z): Vec2 => [x, z]))
        .sort((a, b) => Math.hypot(...a) - Math.hypot(...b))
        .map(([x, z]) => [middle + x, middle + z]);
};

/** Puts the heart of the square in its middle, or as near as the steps leave room. Returns whether it has one. */
export const addTerraceHeart = (context: ChunkContext): boolean => {
    const { worldSeed, coordinates, record } = context.info;
    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'terrace heart'));
    const choices = hearts[record.zone];
    if (!choices || random.chance(emptyOdds)) return false;

    const { half, mood, draw } = random.pick(choices);
    const middle = context.size / 2;
    const turns = randomTurns(random);
    const position = half
        ? spotsFromMiddle(middle).find((spot) => claimAcrossWays(context, rectAround(spot, half), { round: 0.7 }))
        : ([middle, middle] satisfies Vec2);
    if (!position) return false;

    draw(context, { position, turns }, random);
    if (mood) context.addSight(position, Math.max(half, 1), mood);
    return true;
};
