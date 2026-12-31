import type { ChunkContext } from '../../construction/ChunkContext';
import {
    addAnemones,
    addSeaFan,
    addSeaGrass,
    addSeaPens,
    addSponge,
    addStoppedShoal,
    addUrchins,
} from '../../construction/props/reefProps';
import { soilAt } from '../../construction/terrain';
import type { MaterialKey } from '../../materials/materialCatalog';
import { hash, hashUnit, valueNoise } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { rockUnder } from '../seaForms';
import type { ShoreStyle } from '../shores';
import { depthAt, headingDown, shoreOfRoom, smallThingsWithin } from './seaGround';
import { weedOf } from './seaThings';

/**
 * What lives on the bed off each shore, from where the waves break to where the last of the day is lost. It gathers, as it
 * does in the sea: rich stretches with bare ones between them, what needs light above what does not, and what needs a
 * hold on rock.
 */

type Life = 'grass' | 'urchins' | 'anemones' | 'fans' | 'sponges' | 'pens';

/**
 * The water each kind is found in, in metres, and the room a patch of it takes. What `clings` grows on rock and stone, and
 * the rest on sand and mud.
 */
const kinds: Record<Life, { depth: Vec2; radius: number; clings: boolean }> = {
    grass: { depth: [1.6, 11], radius: 1.5, clings: false },
    urchins: { depth: [1.2, 13], radius: 0.7, clings: true },
    anemones: { depth: [1.6, 24], radius: 0.7, clings: true },
    fans: { depth: [5, 32], radius: 0.6, clings: true },
    sponges: { depth: [4, 34], radius: 0.6, clings: true },
    pens: { depth: [6, 46], radius: 1.1, clings: false },
};

/** How much of each kind there is off each shore, against 1 for all a stretch could hold. */
const lives: Record<ShoreStyle, Partial<Record<Life, number>>> = {
    strand: { grass: 0.6, urchins: 0.3, anemones: 0.3, pens: 0.5 },
    dunes: { grass: 0.3, fans: 0.6, pens: 0.5 },
    wood: { sponges: 0.5, anemones: 0.5, pens: 0.3 },
    ice: { anemones: 1, urchins: 0.7, sponges: 0.6, pens: 0.4 },
    city: { anemones: 0.7, sponges: 0.6, fans: 0.3 },
    seawall: { anemones: 0.9, sponges: 0.6, urchins: 0.5 },
    resort: { grass: 0.8, fans: 0.4, urchins: 0.3 },
    pier: { anemones: 1, urchins: 0.7, fans: 0.3 },
    graves: { fans: 0.8, pens: 0.7, anemones: 0.3 },
    black: { fans: 0.6, sponges: 0.5, urchins: 0.4 },
    mudflat: { pens: 1, grass: 0.35 },
    riviera: { grass: 1, fans: 0.9, sponges: 0.7, urchins: 0.8 },
};

/** The colours fans and sponges come in off each shore: red where it is bright, bone and violet where it is not. */
const isPale: Record<ShoreStyle, boolean> = {
    strand: true,
    dunes: true,
    wood: false,
    ice: true,
    city: false,
    seawall: true,
    resort: false,
    pier: false,
    graves: true,
    black: false,
    mudflat: true,
    riviera: false,
};

/** The shores whose water lets enough of the day down for grass to be green in it: elsewhere it is brown, as the weed is. */
const isGreen: readonly ShoreStyle[] = ['strand', 'dunes', 'resort', 'riviera'];

/** Ground hard enough to cling to, whatever shore it is off. */
const hard: readonly MaterialKey[] = [
    'seaShingle',
    'seaRock',
    'seaConcrete',
    'drownedPaving',
    'drownedAsphalt',
    'drownedTile',
    'canyonRockPale',
    'abyssRock',
];

/** How rich the bed is, from 0 to 1 over some 26 m: what lives there is crowded together, with bare bed between. */
const richness = ({ info: { coordinates, worldSeed }, size }: ChunkContext, [x, z]: Vec2): number =>
    0.5 +
    0.5 * valueNoise((coordinates.x * size + x) / 26, (coordinates.z * size + z) / 26, hash(worldSeed, 'sea', 'life'));

const grow = (context: ChunkContext, life: Life, at: Vec2, style: ShoreStyle, rich: number): void => {
    const { random } = context;
    const depth = depthAt(context, at);
    switch (life) {
        case 'grass':
            addSeaGrass(context, at, {
                radius: random.range(0.8, 1.5),
                tall: random.range(0.45, 0.95),
                material: isGreen.includes(style) ? 'seaGrass' : weedOf(context),
            });
            return;
        case 'urchins':
            addUrchins(context, at, 0.7, random.integer(3, 7));
            return;
        case 'anemones':
            addAnemones(context, at, 0.7, random.integer(3, 7));
            return;
        case 'fans': {
            // The way the swell comes in, so every fan of a stretch stands across it.
            const across = headingDown(context) + Math.PI / 2;
            const material = isPale[style] || depth > 20 ? 'seaFanPale' : 'seaFanRed';
            for (let fan = random.integer(1, 3); fan > 0; fan--)
                addSeaFan(context, [at[0] + random.range(-0.5, 0.5), at[1] + random.range(-0.5, 0.5)], {
                    height: random.range(0.45, 1.1) * (0.7 + rich * 0.6),
                    across: Math.PI / 2 - across + random.range(-0.2, 0.2),
                    material,
                });
            return;
        }
        case 'sponges':
            addSponge(context, at, random.range(0.35, 1), isPale[style] ? 'spongeViolet' : 'spongeOchre');
            return;
        case 'pens':
            addSeaPens(context, at, 1.2, random.integer(5, 11), Math.PI / 2 - headingDown(context));
            return;
    }
};

/** Grows whatever lives on the bed in a room of the sea, over `tries` spots of it. */
export const growSeaLife = (context: ChunkContext, tries: number): void => {
    const { random, size, terrain } = context;
    const style = shoreOfRoom(context);
    const shares = Object.entries(lives[style]) as [Life, number][];
    for (let attempt = 0; attempt < tries; attempt++) {
        const at: Vec2 = [random.range(1, size - 1), random.range(1, size - 1)];
        const [life, share] = random.pick(shares);
        const { depth: within, radius, clings } = kinds[life];
        const depth = depthAt(context, at);
        const rich = richness(context, at);
        if (depth < within[0] || depth > within[1] || !random.chance(share * (rich * 2.4 - 0.5))) continue;

        const soil = soilAt(terrain, at);
        const isHard = soil !== undefined && (hard.includes(soil) || soil === rockUnder(style));
        if (isHard !== clings && !random.chance(0.12)) continue;
        if (!context.placement.claim(rectAround(at, radius))) continue;

        // Fans stand high enough to be made out from further off, and brown grass is drawn with the weed.
        if (life === 'fans' || (life === 'grass' && !isGreen.includes(style))) grow(context, life, at, style, rich);
        else context.mesh.within(smallThingsWithin, () => grow(context, life, at, style, rich));
    }
};

/** How many rooms of the bed have a shoal that has stopped in them, and the water it hangs in. */
const stopped = { odds: 0.09, depth: [7, 60] } as const;

/** Hangs a shoal over the bed in a few rooms, every fish of it still, and turned to the deep. */
export const hangStoppedShoal = (context: ChunkContext): void => {
    const { info, random, size } = context;
    const { coordinates, worldSeed } = info;
    if (hashUnit(worldSeed, coordinates.x, coordinates.z, 'stopped shoal') > stopped.odds) return;

    const at: Vec2 = [size / 2 + random.range(-2, 2), size / 2 + random.range(-2, 2)];
    const depth = depthAt(context, at);
    if (depth < stopped.depth[0] || depth > stopped.depth[1]) return;

    addStoppedShoal(context, at, {
        count: 64,
        up: Math.min(3.2, depth * 0.4),
        heading: headingDown(context),
        spread: 4.2,
    });
};
