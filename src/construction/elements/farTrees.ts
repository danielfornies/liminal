import type { ArchetypeId } from '../../design/archetypes';
import type { japaneseGardenArchetypes } from '../../design/archetypes/japaneseGarden';
import type { MaterialKey } from '../../materials/materialCatalog';
import { hash, SeededRandom, valueNoise } from '../../shared/random';
import { cross, lerp3, minus, plus, times, unit } from '../../shared/vectors';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ZoneId } from '../../types/world';
import type { MeshBatcher } from '../MeshBatcher';
import type { EdgeOwner } from '../walls';

/**
 * How a kind of tree looks from too far off to be built. Lengths are in metres: how high its top is, and how wide it spreads
 * from its stem.
 */
type FarTree = { stem: MaterialKey; tall: Vec2; wide: Vec2 } & (Crowned | Tiered | Bare);

/**
 * One crown of leaves on a stem: the share of the tree's height that is crown. It is cut `around` its stem into so many
 * sides, and into `rings` from under it to its top, each by how high it lies in it, from −1 to 1, and its share of the
 * width.
 */
type Crowned = { leaves: MaterialKey; crown: number; around: number; rings: readonly Vec2[] };

/**
 * A spruce: `tiers` of boughs one over the other, each hanging out ragged over the one below. `crown` is the share of its
 * height they take, and each is cut into `boughs`, every other one shorter.
 */
type Tiered = { needles: MaterialKey; crown: number; tiers: number; boughs: number };

/** Nothing but wood against the sky: so many limbs, and how far aside the stem leans and bends, as a share of its height. */
type Bare = { limbs: number; crooked: number };

/** A dome, widest a little under its middle, as a tree standing free grows. */
const dome: readonly Vec2[] = [
    [-0.75, 0.55],
    [-0.15, 1],
    [0.5, 0.72],
];

/** The same, for a tree that stands in a wood among many others. */
const crowded: readonly Vec2[] = [
    [-0.45, 0.95],
    [0.4, 0.8],
];

/** A heap of boughs with a blunt top, as a yew grows once nobody clips it. */
const shaggy: readonly Vec2[] = [
    [-0.8, 0.7],
    [-0.25, 1],
    [0.4, 0.86],
    [0.84, 0.46],
];

/** A spire, widest at its foot: a clipped yew. */
const spire: readonly Vec2[] = [[-0.86, 1]];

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
    spruce: {
        needles: 'foliageDark',
        stem: 'bark',
        tall: [6, 13.5],
        wide: [1.2, 2.2],
        crown: 0.8,
        tiers: 3,
        boughs: 5,
    },
    broadleaf: {
        leaves: 'foliageOlive',
        stem: 'bark',
        tall: [7.5, 12.5],
        wide: [2, 3.3],
        crown: 0.6,
        around: 5,
        rings: crowded,
    },
    birch: {
        leaves: 'foliageOlive',
        stem: 'fairCream',
        tall: [5, 12],
        wide: [1, 1.8],
        crown: 0.62,
        around: 4,
        rings: crowded,
    },
    aspen: {
        leaves: 'birchLeaf',
        stem: 'fairCream',
        tall: [5, 12],
        wide: [1, 1.8],
        crown: 0.62,
        around: 4,
        rings: crowded,
    },
    autumn: {
        leaves: 'autumnLeaf',
        stem: 'bark',
        tall: [8, 12.4],
        wide: [2.2, 3.4],
        crown: 0.6,
        around: 5,
        rings: crowded,
    },
    ancient: {
        leaves: 'foliageDark',
        stem: 'bark',
        tall: [8.5, 11.5],
        wide: [4, 5.4],
        crown: 0.66,
        around: 8,
        rings: dome,
    },
    yew: {
        leaves: 'yewHedge',
        stem: 'bark',
        tall: [2.2, 3.2],
        wide: [0.55, 0.7],
        crown: 0.96,
        around: 5,
        rings: spire,
    },
    greatYew: {
        leaves: 'yewHedge',
        stem: 'bark',
        tall: [4.5, 6.5],
        wide: [1.7, 2.3],
        crown: 0.82,
        around: 6,
        rings: shaggy,
    },
    dead: { stem: 'deadwood', tall: [4.5, 11], wide: [0.9, 1.9], limbs: 4, crooked: 0.07 },
    bareBirch: { stem: 'fairCream', tall: [5, 12], wide: [0.8, 1.5], limbs: 4, crooked: 0.04 },
    twisted: { stem: 'mireBark', tall: [4.5, 9], wide: [1.4, 2.7], limbs: 5, crooked: 0.16 },
    greatTwisted: { stem: 'mireBark', tall: [11, 14], wide: [3.4, 4.6], limbs: 8, crooked: 0.1 },
} as const satisfies Record<string, FarTree>;

type FarTreeKind = keyof typeof farTrees;

/** The trees of a place, as many of each kind as its recipe plants on the whole, so none changes much as it comes near. */
type Planting = Partial<Record<FarTreeKind, number>>;

/** What grows in any room of a wooded zone that has no planting of its own in {@link planted}. */
const wooded: Partial<Record<ZoneId, Planting>> = {
    forest: { spruce: 5, broadleaf: 4, birch: 3, dead: 3 },
    winter: { dead: 3, spruce: 1, bareBirch: 1 },
    swamp: { twisted: 2 },
    ghostPark: { birch: 3, aspen: 1, bareBirch: 1 },
    cemetery: { greatYew: 2, dead: 1 },
};

/** The Japanese gardens, each its own. */
const gardens: Record<keyof typeof japaneseGardenArchetypes, Planting> = {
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

/** The rooms that grow something else than the rest of their zone, or grow anything in a zone with no trees. */
const planted: Partial<Record<ArchetypeId, Planting>> = {
    ...gardens,
    pinewood: { spruce: 18 },
    birchGrove: { birch: 12, bareBirch: 2, dead: 2 },
    autumnWood: { autumn: 7, aspen: 2, spruce: 2 },
    gorge: { spruce: 10, birch: 1, dead: 2 },
    rockDen: { spruce: 10, birch: 1, dead: 1 },
    swallowHole: { spruce: 8, birch: 1, dead: 1 },
    ravine: { spruce: 7, birch: 2, dead: 2 },
    tor: { spruce: 5, birch: 2, dead: 1 },
    boulderField: { spruce: 6 },
    bog: { willow: 2, birch: 2, dead: 2, spruce: 2 },
    snowySpruces: { spruce: 9, dead: 3 },
    winterBirches: { bareBirch: 13, dead: 2 },
    deadWood: { dead: 12, bareBirch: 3 },
    frozenCanyon: { dead: 8, bareBirch: 2 },
    iceDen: { dead: 8, bareBirch: 2 },
    icefall: { dead: 7, bareBirch: 2 },
    burntHomestead: { dead: 7 },
    snowfield: { bareBirch: 2, dead: 1 },
    snowCrowd: { dead: 2 },
    frozenLake: {},
    planeWreck: { bareBirch: 1 },
    drownedWood: { twisted: 11 },
    greatTree: { greatTwisted: 1 },
    sunkenCauseway: { twisted: 3 },
    sinkingCrowd: { twisted: 1 },
    parkGreatWheel: {},
    gatehouse: { yew: 6 },
    lychGate: { yew: 2 },
    tombCircle: { ancient: 1 },
    graveRows: { yew: 1, dead: 1 },
    familyPlots: {},
    mausoleumRow: {},
    whiteStones: {},
    loneTree: { ancient: 1 },
};

/**
 * How near the edge of its chunk a tree stands, how many places it tries for one clear of the others, and how far over the
 * sea its foot is, in metres.
 */
const standing = { inset: 1.6, tries: 4, overSea: 1.5 } as const;

/** The trees of a far place, standing over whatever walls there are round it. */
export const drawFarTrees = ({ info, size, groundHeight }: EdgeOwner, mesh: MeshBatcher): void => {
    const { archetype, zone } = info.record;
    const planting = planted[archetype] ?? wooded[zone];
    if (!planting) return;

    const isDry = (at: Vec2): boolean =>
        info.seaLevel === undefined || info.elevation + groundHeight(at) > info.seaLevel + standing.overSea;
    const random = new SeededRandom(hash(info.worldSeed, info.coordinates.x, info.coordinates.z, 'far trees'));
    const stood: Vec2[] = [];
    const clearance = ([x, z]: Vec2): number => Math.min(...stood.map(([a, b]) => Math.hypot(a - x, b - z)));
    for (const kind of Object.keys(farTrees) as FarTreeKind[])
        for (let count = planting[kind] ?? 0; count > 0; count--) {
            const places = Array.from(
                { length: standing.tries },
                (): Vec2 => [
                    random.range(standing.inset, size - standing.inset),
                    random.range(standing.inset, size - standing.inset),
                ],
            );
            const at = places.reduce((best, place) => (clearance(place) > clearance(best) ? place : best));
            stood.push(at);
            if (isDry(at)) drawTree(mesh, farTrees[kind], [at[0], groundHeight(at), at[1]], random);
        }
};

const drawTree = (mesh: MeshBatcher, kind: FarTree, foot: Vec3, random: SeededRandom): void => {
    if ('leaves' in kind) drawCrowned(mesh, kind, foot, random);
    else if ('tiers' in kind) drawTiered(mesh, kind, foot, random);
    else drawBare(mesh, kind, foot, random);
};

/**
 * A length of wood, three-sided and open at its ends, from one radius to another. With none left it ends in a point. It faces
 * the sky less than it does, or all the snow on a bough would lie on it as one white blade.
 */
const drawSpike = (mesh: MeshBatcher, wood: MaterialKey, from: Vec3, to: Vec3, [thick, thin]: Vec2): void => {
    const along = unit(minus(to, from));
    const across = unit(cross(along, Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const over = cross(along, across);
    const outward = (corner: number): Vec3 => {
        const angle = (corner / 3) * Math.PI * 2;
        return plus(times(across, Math.cos(angle)), over, Math.sin(angle));
    };
    for (let corner = 0; corner < 3; corner++) {
        const [a, b] = [outward(corner), outward(corner + 1)];
        const [low, high] = [
            [plus(from, a, thick), plus(from, b, thick)],
            [plus(to, a, thin), plus(to, b, thin)],
        ];
        const [facingA, facingB] = [a, b].map(([nx, ny, nz]) => unit([nx, ny * 0.4, nz]));
        mesh.smoothTriangle(wood, [low[0], low[1], high[0]], [facingA, facingB, facingA]);
        if (thin > 0) mesh.smoothTriangle(wood, [low[1], high[1], high[0]], [facingB, facingB, facingA]);
    }
};

/** A stem in two lengths, bent where they meet, and its limbs reaching up and out from the upper half of it. */
const drawBare = (mesh: MeshBatcher, kind: FarTree & Bare, [x, y, z]: Vec3, random: SeededRandom): void => {
    const { stem, limbs, crooked } = kind;
    const tall = random.range(...kind.tall);
    const girth = tall * 0.028;
    const aside = (share: number): number => random.range(-share, share) * tall;
    const bend: Vec3 = [x + aside(crooked), y + tall * 0.5, z + aside(crooked)];
    const top: Vec3 = [bend[0] + aside(crooked), y + tall, bend[2] + aside(crooked)];
    drawSpike(mesh, stem, [x, y - 0.2, z], bend, [girth, girth * 0.7]);
    drawSpike(mesh, stem, bend, top, [girth * 0.7, 0]);
    const first = random.range(0, Math.PI * 2);
    for (let limb = 0; limb < limbs; limb++) {
        const up = random.range(0.05, 0.75);
        const from = lerp3(bend, top, up);
        const angle = first + limb * 2.4;
        const reach = random.range(...kind.wide) * (1 - up * 0.45);
        const tip = plus(from, [Math.cos(angle) * reach, reach * random.range(0.25, 0.95), Math.sin(angle) * reach]);
        drawSpike(mesh, stem, from, tip, [girth * 0.42, 0]);
    }
};

/** How far a tier hangs over the one below it, in tiers, and how long the shorter boughs of it are. */
const tierShape = { hangs: 1.6, narrows: 0.75, short: 0.62 } as const;

const drawTiered = (mesh: MeshBatcher, kind: FarTree & Tiered, [x, y, z]: Vec3, random: SeededRandom): void => {
    const { needles, stem, crown, tiers, boughs } = kind;
    const tall = random.range(...kind.tall);
    const wide = random.range(...kind.wide);
    const step = (tall * crown) / (tiers + tierShape.hangs - 1);
    drawSpike(mesh, stem, [x, y - 0.2, z], [x, y + tall, z], [Math.min(0.18, wide * 0.4), 0]);
    for (let tier = 0; tier < tiers; tier++) {
        const apex: Vec3 = [x, y + tall - (tiers - 1 - tier) * step, z];
        const reach = wide * (1 - (tier / tiers) * tierShape.narrows) * random.range(0.85, 1.15);
        const drop = step * tierShape.hangs;
        const first = random.range(0, Math.PI * 2);
        const rim = Array.from({ length: boughs }, (_, bough) => {
            const angle = first + (bough / boughs) * Math.PI * 2;
            const out = reach * (bough % 2 ? tierShape.short : 1) * random.range(0.88, 1.12);
            const [aside, ahead] = [Math.cos(angle), Math.sin(angle)];
            const foot: Vec3 = [x + aside * out, apex[1] - drop * (bough % 2 ? 0.8 : 1), z + ahead * out];
            return { foot, normal: unit([aside * drop, reach, ahead * drop]) };
        });
        for (const [bough, a] of rim.entries()) {
            const b = rim[(bough + 1) % boughs];
            const up = unit(plus(a.normal, b.normal));
            mesh.smoothTriangle(needles, [a.foot, b.foot, apex], [a.normal, b.normal, up]);
        }
    }
};

const drawCrowned = (mesh: MeshBatcher, kind: FarTree & Crowned, [x, y, z]: Vec3, random: SeededRandom): void => {
    const { leaves, stem, crown, around, rings } = kind;
    const tall = random.range(...kind.tall);
    const wide = random.range(...kind.wide);
    const seed = random.integer(0, 1e6);
    const half = (tall * crown) / 2;
    const heart: Vec3 = [x, y + tall - half, z];
    drawSpike(mesh, stem, [x, y - 0.2, z], [x, heart[1], z], [Math.min(0.16, wide * 0.4), 0.05]);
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
