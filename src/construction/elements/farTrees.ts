import type { japaneseGardenArchetypes } from '../../design/archetypes/japaneseGarden';
import type { MaterialKey } from '../../materials/materialCatalog';
import { hash, SeededRandom, valueNoise } from '../../shared/random';
import { minus, unit } from '../../shared/vectors';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { MeshBatcher } from '../MeshBatcher';
import type { EdgeOwner } from '../walls';

/**
 * How a kind of tree looks from too far off to be built: one crown of its leaves' colour on a bare stem. Lengths are in
 * metres: how high its top is, how wide its crown is from the stem, and the share of its height that is crown. The crown is
 * cut `around` its stem into so many sides, and into `rings` from under it to its top, each by how high it lies in it, from
 * −1 to 1, and its share of the width.
 */
type FarTree = {
    leaves: MaterialKey;
    stem: MaterialKey;
    tall: Vec2;
    wide: Vec2;
    crown: number;
    around: number;
    rings: readonly Vec2[];
};

/** A dome, widest a little under its middle, as a tree standing free grows. */
const dome: readonly Vec2[] = [
    [-0.75, 0.55],
    [-0.15, 1],
    [0.5, 0.72],
];

/** A feather, no wider anywhere than its few leaves: a culm of bamboo, which comes by the dozen. */
const feather: readonly Vec2[] = [
    [-0.45, 0.8],
    [0.35, 1],
];

const farTrees = {
    red: { leaves: 'mapleRed', stem: 'bark', tall: [5.8, 6.9], wide: [2.4, 3.2], crown: 0.62, around: 7, rings: dome },
    gold: {
        leaves: 'mapleGold',
        stem: 'bark',
        tall: [5.4, 6.3],
        wide: [2.2, 2.9],
        crown: 0.62,
        around: 7,
        rings: dome,
    },
    cherry: { leaves: 'cherry', stem: 'bark', tall: [5.4, 6.6], wide: [2.7, 3.5], crown: 0.6, around: 7, rings: dome },
    willow: {
        leaves: 'foliageOlive',
        stem: 'bark',
        tall: [6.5, 8],
        wide: [2.3, 3],
        crown: 0.82,
        around: 7,
        rings: dome,
    },
    bamboo: {
        leaves: 'bambooThicket',
        stem: 'bambooCulm',
        tall: [7.8, 10.5],
        wide: [0.16, 0.34],
        crown: 0.8,
        around: 3,
        rings: feather,
    },
} as const satisfies Record<string, FarTree>;

type FarTreeKind = keyof typeof farTrees;

/** The trees each garden grows, as many of each kind as its recipe plants, so none changes as it comes near. */
const planted: Record<keyof typeof japaneseGardenArchetypes, Partial<Record<FarTreeKind, number>>> = {
    redBridge: { red: 1, gold: 1 },
    islandHall: { red: 3, gold: 1 },
    willowPavilion: { willow: 3 },
    dryGarden: { red: 1 },
    bambooGrove: { bamboo: 17 },
    mapleWalk: { red: 4, gold: 1 },
    moonGate: { red: 1, gold: 1, bamboo: 7 },
    cherryStream: { cherry: 5 },
    hillPavilion: { red: 1, gold: 1 },
    viewingRoom: { red: 2, gold: 1 },
    boardHall: { red: 5, gold: 2 },
};

const isPlanted = (archetype: string): archetype is keyof typeof planted => archetype in planted;

/** How near the edge of its garden a tree stands, and how many places it tries for one clear of the others. */
const standing = { inset: 2.6, tries: 6 } as const;

/** The trees of a far garden, standing over the walls round it. */
export const drawFarTrees = ({ info, size, groundHeight }: EdgeOwner, mesh: MeshBatcher): void => {
    const { archetype } = info.record;
    if (!isPlanted(archetype)) return;

    const random = new SeededRandom(hash(info.worldSeed, info.coordinates.x, info.coordinates.z, 'far trees'));
    const stood: Vec2[] = [];
    const clearance = ([x, z]: Vec2): number => Math.min(...stood.map(([a, b]) => Math.hypot(a - x, b - z)));
    for (const kind of Object.keys(farTrees) as FarTreeKind[])
        for (let count = planted[archetype][kind] ?? 0; count > 0; count--) {
            const places = Array.from(
                { length: standing.tries },
                (): Vec2 => [
                    random.range(standing.inset, size - standing.inset),
                    random.range(standing.inset, size - standing.inset),
                ],
            );
            const at = places.reduce((best, place) => (clearance(place) > clearance(best) ? place : best));
            stood.push(at);
            drawTree(mesh, farTrees[kind], [at[0], groundHeight(at), at[1]], random);
        }
};

const drawTree = (mesh: MeshBatcher, kind: FarTree, [x, y, z]: Vec3, random: SeededRandom): void => {
    const { leaves, stem, crown, around, rings } = kind;
    const tall = random.range(...kind.tall);
    const wide = random.range(...kind.wide);
    const seed = random.integer(0, 1e6);
    const half = (tall * crown) / 2;
    const heart: Vec3 = [x, y + tall - half, z];
    mesh.taperedTube(stem, [x, y - 0.2, z], [x, heart[1], z], [Math.min(0.16, wide * 0.4), 0.05], 3);
    const corners = rings.map(([up, out], ring) =>
        Array.from({ length: around }, (_, at): Vec3 => {
            const angle = ((at + ring * 0.5) / around) * Math.PI * 2;
            // No two sides of a crown reach as far, or as high.
            const lump = 1 + 0.3 * valueNoise(at * 1.7, ring * 2.3, seed);
            const lift = 0.22 * valueNoise(at * 1.3 + 40, ring * 1.9, seed);
            return [
                heart[0] + Math.cos(angle) * wide * out * lump,
                heart[1] + (up + lift) * half,
                heart[2] + Math.sin(angle) * wide * out * lump,
            ];
        }),
    );
    const normalOf = (point: Vec3): Vec3 => unit(minus(point, heart));
    const face = (a: Vec3, b: Vec3, c: Vec3): void =>
        mesh.smoothTriangle(leaves, [a, b, c], [normalOf(a), normalOf(b), normalOf(c)]);
    const [under, top]: [Vec3, Vec3] = [
        [heart[0], heart[1] - half, heart[2]],
        [heart[0], heart[1] + half, heart[2]],
    ];
    for (let at = 0; at < around; at++) {
        const next = (at + 1) % around;
        face(under, corners[0][at], corners[0][next]);
        for (let ring = 0; ring + 1 < corners.length; ring++) {
            const [low, high] = [corners[ring], corners[ring + 1]];
            face(low[at], low[next], high[at]);
            face(low[next], high[next], high[at]);
        }
        const last = corners[corners.length - 1];
        face(last[at], last[next], top);
    }
};
