import { clamp, lerp, smoothstep } from '../shared/math';
import { hash, hashUnit, valueNoise } from '../shared/random';
import type { Vec2 } from '../types/geometry';
import { landHeight } from './elevation';
import { landKey } from './landForm';

/**
 * The lie of the swamps (`ZoneDefinition.terrain.mire`): mud as far as anyone can see, sunk everywhere into sheets of
 * standing water to wade through, with low backs of mud between them. Water lies level, and the land under it does not,
 * so the swamp goes down the land in broad flats, each with water at its own height behind a lip of mud. All of it is
 * worked out from a point of the world alone, so it runs on through as many chunks as there are swamps. Metres.
 */
const mireConfig = {
    /** The flats: how far apart their middles lie, and how far their edges stray over how many metres. */
    flat: { across: 34, strays: 4, straysOver: 13 },
    /** How steeply a flat comes down to the next, how high the lip that holds its water is, and how wide. */
    bank: { slope: 0.34, lip: 0.2, lipWidth: 1.7 },
    /** The sheets of water: how wide they are, the share of the ground they leave dry, and how deep the deepest lie. */
    water: { across: 13, dry: 0.28, depth: 0.9 },
    /** The backs of mud between them, and the churned lumps all over. */
    mud: { backs: 0.42, lumps: 0.1, lumpsAcross: 1.5 },
    /** How far out of the land beside it the ground must have given way to swamp before water lies on it. */
    watersFrom: 0.9,
    /** Between which shares of swamp the land beside it is banked up to the height of that water, for none to stand over a drop. */
    bankedUp: [0.3, 0.85],
} as const;

/** The middle of a flat, and the height of its water. */
type Flat = { x: number; z: number; level: number };

/** The flats met so far, by the land they lie on and then by their cell. */
const flats = new Map<string, Map<number, Flat>>();

/** The most flats kept of one land, and a row's step in the number of a cell: more than any walk reaches across. */
const keptFlats = { most: 20_000, row: 2 ** 24 } as const;

const flatsOn = (land: string): Map<number, Flat> => {
    let known = flats.get(land);
    if (!known) {
        known = new Map();
        flats.set(land, known);
    }
    return known;
};

/** The flat of a cell of the grid the flats are strewn on. */
const flatOf = (known: Map<number, Flat>, seed: number, column: number, row: number): Flat => {
    const key = row * keptFlats.row + column;
    const met = known.get(key);
    if (met) return met;

    const { across } = mireConfig.flat;
    const x = (column + 0.2 + hashUnit(seed, 'mire', column, row, 'x') * 0.6) * across;
    const z = (row + 0.2 + hashUnit(seed, 'mire', column, row, 'z') * 0.6) * across;
    const flat = { x, z, level: landHeight(seed, [x, z]) };
    if (known.size > keptFlats.most) known.clear();
    known.set(key, flat);
    return flat;
};

/** What the swamp is at a world point, where nothing beside it holds it back. */
type Mire = {
    /** The height of the water of the flat the point lies on, whether or not any covers it. */
    level: number;
    /** The height the mud there lies at before its backs and hollows: its flat's, or that of the slope a higher one comes down by. */
    base: number;
    /** The world height of the mud. */
    ground: number;
    /** How far under its water the mud is sunk there, before its lumps: 0 on dry ground. */
    sunk: number;
};

/** The noise of one world's swamps, a stream to each of their shapes. */
const streams = new Map<number, Record<'x' | 'z' | 'water' | 'edge' | 'lumps', number>>();

const streamsOf = (seed: number) => {
    let own = streams.get(seed);
    if (!own) {
        const stream = (name: string) => hash(seed, 'mire', name);
        own = {
            x: stream('strays x'),
            z: stream('strays z'),
            water: stream('water'),
            edge: stream('edge'),
            lumps: stream('lumps'),
        };
        streams.set(seed, own);
    }
    return own;
};

/** The flats near a world point, once it has strayed: the nearest, how much further off the next is, and how high the highest slope down onto it stands. */
const flatsAt = (seed: number, [x, z]: Vec2): { nearest: Flat; next: number; base: number } => {
    const { across, strays, straysOver } = mireConfig.flat;
    const own = streamsOf(seed);
    const atX = x + strays * valueNoise(x / straysOver, z / straysOver, own.x);
    const atZ = z + strays * valueNoise(x / straysOver, z / straysOver, own.z);
    const column = Math.floor(atX / across);
    const row = Math.floor(atZ / across);
    const known = flatsOn(landKey(seed));
    let nearest = flatOf(known, seed, column - 2, row - 2);
    let least = Number.POSITIVE_INFINITY;
    let second = Number.POSITIVE_INFINITY;
    for (let i = column - 2; i <= column + 2; i++)
        for (let j = row - 2; j <= row + 2; j++) {
            const flat = flatOf(known, seed, i, j);
            const further = Math.hypot(flat.x - atX, flat.z - atZ);
            if (further < least) {
                second = least;
                least = further;
                nearest = flat;
            } else if (further < second) second = further;
        }
    let base = nearest.level;
    for (let i = column - 2; i <= column + 2; i++)
        for (let j = row - 2; j <= row + 2; j++) {
            const flat = flatOf(known, seed, i, j);
            if (flat.level <= base) continue;

            const further = Math.hypot(flat.x - atX, flat.z - atZ) - least;
            base = Math.max(base, flat.level - mireConfig.bank.slope * further);
        }
    return { nearest, next: second - least, base };
};

/** The mud and the water of the swamps at a world point. */
const mireAt = (seed: number, point: Vec2): Mire => {
    const { bank, water, mud } = mireConfig;
    const own = streamsOf(seed);
    // Every flat runs level to its edge, and the higher comes down onto the lower, so no water ever stands over a drop.
    const { nearest, next, base } = flatsAt(seed, point);
    const { level } = nearest;
    // Half of how much further off the next flat is comes to how far in from the edge the point lies.
    const inside = next / 2;
    const held = smoothstep(bank.lipWidth * 0.5, bank.lipWidth * 1.6, inside) * (1 - smoothstep(0, 0.6, base - level));
    const [x, z] = point;
    const pooled =
        valueNoise(x / water.across, z / water.across, own.water) * 0.72 +
        valueNoise(x / (water.across * 0.38), z / (water.across * 0.38), own.edge) * 0.28;
    // The noise keeps close to its middle, so the ground is dry over about the share asked for.
    const dryTo = (water.dry - 0.5) * 0.9;
    const wet = smoothstep(dryTo, dryTo + 0.85, pooled);
    const back = smoothstep(dryTo, dryTo - 0.45, pooled);
    const lump = mud.lumps * valueNoise(x / mud.lumpsAcross, z / mud.lumpsAcross, own.lumps);
    const lip = bank.lip * (1 - smoothstep(0, bank.lipWidth, inside));
    const sunk = water.depth * wet * held;
    return {
        level,
        base,
        ground: base + Math.max(lip, 0.07 + mud.backs * back) * (1 - wet * held) - sunk + lump,
        sunk,
    };
};

/** How much of the swamp's water a point keeps, `share` of the way out of the land beside it: none until near all the way. */
const watered = (share: number): number => smoothstep(mireConfig.watersFrom, 1, share);

/** The ground at a world point where `share` of it is swamp, from 0 to 1, and the rest `land`, the world height it had. */
export const mireGround = (seed: number, point: Vec2, land: number, share: number): number => {
    const { base, ground, sunk } = mireAt(seed, point);
    const settled = ground + sunk * (1 - watered(share));
    const between = lerp(land, settled, clamp(share, 0, 1));
    // By the edge of the water that is let lie, the land may still come up from below it: it is banked over it, and by
    // degrees, since a ledge in the ground stops whoever walks there.
    const banked = smoothstep(...mireConfig.bankedUp, share) * (1 - watered(share));
    return between + Math.max(0, base + 0.05 - (1 - share) - between) * banked;
};

/** The world height of the water over a world point where `share` of the ground is swamp; none where none is let lie. */
export const mireWater = (seed: number, point: Vec2, share: number): number | undefined => {
    if (watered(share) <= 0) return undefined;

    const { level, sunk } = mireAt(seed, point);
    return sunk > 0 ? level : undefined;
};
