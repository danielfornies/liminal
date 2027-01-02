import { lerp } from '../shared/math';
import { typedEntries, typedKeys } from '../shared/objects';
import { hash, hashUnit, SeededRandom } from '../shared/random';
import type { ZoneId } from '../types/world';
import type { Bay } from './coastBays';
import type { FamilyId, ZoneOdds } from './worldConfig';
import { zones } from './zones';

/**
 * The order of a walk that comes through every place there is, each after another it could lie beside: no dream goes from an
 * overgrown park straight into the megastructure. Every place has a stretch of the walk to itself, right across it, so
 * no way through misses one. Lengths are in chunks along the walk.
 */
export const placeOrderConfig = {
    /** The places of each family, and about how long each is: a sauna is soon crossed, and the megastructure is not. */
    lengths: {
        baths: { spa: 5, nightPools: 3.5, sauna: 3, poolrooms: 3.5 },
        work: { office: 5, airport: 9 },
        grand: { hotel: 6, palace: 4, amberHalls: 4 },
        raw: { brutalist: 6, parking: 3.5 },
        city: { street: 5, alley: 3.5, metro: 5, oldTown: 5 },
        sprawl: { megablock: 7, viaduct: 4, sewer: 3.5 },
        land: { field: 4, downs: 4, cornfield: 3.5, backyards: 3, desert: 5, forest: 5 },
        megastructure: { megastructure: 11, mainframe: 5 },
        retail: { furnitureStore: 6 },
        overgrown: { ghostPark: 7 },
        fairground: { fair: 6 },
        gardens: { japaneseGarden: 6, winterGarden: 4 },
        nightFair: { nightFair: 5, fairHall: 3.5 },
        depths: { canyon: 6, cave: 5 },
        frozen: { winter: 9 },
        mire: { swamp: 7 },
        industry: { works: 6, gasworks: 6 },
        sacred: { cathedral: 5, cemetery: 4, catacombs: 3.5 },
        heaven: { meadow: 4, celestial: 3.5, skyway: 8 },
        underworld: { hell: 8, fallenSky: 4 },
        nightlife: { club: 5, arcade: 3.5 },
        learning: { school: 7 },
        art: { gallery: 6 },
    },
    /** How much shorter or longer than that a world may have each. */
    uneven: [0.75, 1.4],
    /** The least any place is given, and the least that holds all of one: an airport from its concourse to the far side of its runway. */
    least: { any: 2.6, airport: 8.5 },
    /**
     * Where a convent takes the seaward side of the walk, no place is passed by behind it: each goes on at least this far past
     * one end of it, and the walk is about so much longer there, as a share of its length.
     */
    convent: { clear: 2, costs: 0.7 },
    /** How much likelier the walk is to come by the coast through places that go well with it than through one that clashes (`clashes`). */
    suits: 30,
    /**
     * How ill a place goes with what lies beside it: one that does not suit a convent, one that no beach can be come to from, and the
     * ways over the clouds by a convent, whose cliff would cut off their lanes.
     */
    clashes: { convent: 1, beach: 3, lanes: 100 },
    /** How many walks are drawn, at the most, for one that goes well with the coast beside it. */
    attempts: 24,
    /** How far past the streets of home another place lies to either side of the one straight on. */
    ways: 4,
} as const satisfies { lengths: Record<FamilyId, Partial<Record<ZoneId, number>>>; [key: string]: unknown };

/** Which places may follow which, either way round: each pair is named once, by whichever comes first here. */
const neighbours: Partial<Record<ZoneId, readonly ZoneId[]>> = {
    spa: ['nightPools', 'sauna', 'poolrooms', 'hotel', 'winterGarden'],
    nightPools: ['poolrooms', 'sauna', 'cave', 'brutalist'],
    sauna: ['winter'],
    poolrooms: ['brutalist', 'school'],
    office: ['airport', 'parking', 'school', 'street', 'brutalist', 'mainframe'],
    airport: ['parking', 'furnitureStore', 'metro', 'street'],
    hotel: ['palace', 'amberHalls', 'street', 'japaneseGarden', 'winter'],
    palace: ['amberHalls', 'gallery', 'cathedral', 'oldTown', 'winterGarden'],
    amberHalls: ['desert', 'gallery'],
    brutalist: ['parking', 'megastructure', 'gallery', 'school', 'works', 'viaduct'],
    parking: ['furnitureStore', 'street', 'megablock', 'viaduct'],
    street: ['alley', 'metro', 'oldTown', 'furnitureStore', 'megablock', 'viaduct', 'club', 'arcade', 'nightFair'],
    alley: ['metro', 'oldTown', 'club', 'megablock', 'sewer', 'arcade'],
    metro: ['sewer', 'megablock'],
    oldTown: ['cathedral', 'cemetery'],
    megablock: ['viaduct', 'sewer', 'megastructure', 'arcade', 'club'],
    viaduct: ['megastructure', 'works', 'gasworks'],
    sewer: ['catacombs', 'works'],
    field: ['downs', 'cornfield', 'backyards', 'forest', 'fair', 'ghostPark', 'school', 'meadow', 'desert'],
    downs: ['forest', 'backyards', 'meadow', 'cornfield', 'desert'],
    cornfield: ['fair', 'forest', 'backyards'],
    backyards: ['ghostPark', 'school', 'furnitureStore'],
    desert: ['canyon'],
    forest: ['ghostPark', 'winter', 'swamp', 'cave', 'japaneseGarden', 'cemetery', 'fair', 'meadow', 'canyon'],
    canyon: ['cave'],
    cave: ['catacombs', 'hell', 'swamp', 'winter'],
    megastructure: ['mainframe', 'works'],
    mainframe: ['brutalist', 'works', 'megablock', 'metro'],
    works: ['gasworks'],
    gasworks: ['hell', 'swamp'],
    furnitureStore: ['fair'],
    ghostPark: ['fair', 'winterGarden', 'swamp', 'japaneseGarden', 'school'],
    fair: ['nightFair', 'fairHall'],
    nightFair: ['fairHall', 'arcade', 'club'],
    fairHall: ['arcade', 'club'],
    winterGarden: ['japaneseGarden'],
    japaneseGarden: ['meadow'],
    meadow: ['celestial', 'skyway'],
    skyway: ['celestial', 'fallenSky'],
    fallenSky: ['hell', 'cemetery'],
    celestial: ['cathedral'],
    cathedral: ['cemetery', 'catacombs'],
    cemetery: ['swamp', 'winter', 'catacombs'],
    catacombs: ['hell'],
    club: ['arcade'],
    school: ['gallery'],
};

/** The places that may lie right beside the streets of home, at either end of the walk: nothing vast, nothing burning. */
const besideHome: readonly ZoneId[] = [
    'field',
    'downs',
    'cornfield',
    'backyards',
    'forest',
    'ghostPark',
    'japaneseGarden',
    'school',
    'furnitureStore',
    'fair',
];

/** The places a convent on its cliff may look out from. */
const besideConvent: readonly ZoneId[] = [
    'hotel',
    'palace',
    'amberHalls',
    'gallery',
    'cathedral',
    'cemetery',
    'oldTown',
    'spa',
    'nightPools',
    'field',
    'downs',
    'forest',
    'desert',
    'canyon',
    'meadow',
    'japaneseGarden',
    'winterGarden',
];

/** Where a walk sets off from and ends. */
const home = 'home';
type From = ZoneId | typeof home;

/** The place of each zone in the order of a walk, of a stretch of it, and how far along the walk it runs. */
export type DealtPlace = Bay & { zone: ZoneId };

/** A stretch of the walk: a family, and its places in the order they are come to. */
export type DealtStretch = { family: FamilyId; places: DealtPlace[] };

const beside = new Map<From, Set<ZoneId>>([[home, new Set(besideHome)]]);
for (const [zone, others] of typedEntries(neighbours))
    for (const [a, b] of (others ?? []).flatMap((other): [ZoneId, ZoneId][] => [
        [zone, other],
        [other, zone],
    ]))
        beside.set(a, (beside.get(a) ?? new Set()).add(b));

/** Whether two places may lie one after the other on a walk. */
export const mayFollow = (a: ZoneId, b: ZoneId): boolean => beside.get(a)?.has(b) ?? false;

/** Whether a place may lie beside the streets of home. */
export const mayLieByHome = (zone: ZoneId): boolean => besideHome.includes(zone);

const families = typedKeys(placeOrderConfig.lengths);
const lengths: Record<FamilyId, Partial<Record<ZoneId, number>>> = placeOrderConfig.lengths;
const lengthsOf = (family: FamilyId): [ZoneId, number][] =>
    typedEntries(lengths[family]).map(([zone, length = 0]) => [zone, length]);

/** Every order the places of a family may be come through in. */
const ordersOf = (family: FamilyId): ZoneId[][] => {
    const own = lengthsOf(family).map(([zone]) => zone);
    const grow = (order: ZoneId[]): ZoneId[][] =>
        order.length === own.length
            ? [order]
            : own
                  .filter((zone) => !order.includes(zone) && mayFollow(order[order.length - 1], zone))
                  .flatMap((zone) => grow([...order, zone]));
    return own.flatMap((zone) => grow([zone]));
};
const orders = families.map(ordersOf);

/** The pairs of places each family may be come into and left by, without the orders that lead from one to the other. */
const passes = orders.map((each) => [
    ...new Map(
        each.map((order) => [`${order[0]}|${order[order.length - 1]}`, [order[0], order[order.length - 1]]]),
    ).values(),
]);

/** Which families can be come to from a place, as bits. */
const ties = new Map(
    [...beside].map(([from, zones]) => [
        from,
        passes.reduce(
            (bits, each, index) => (each.some(([entry]) => zones.has(entry)) ? bits | (1 << index) : bits),
            0,
        ),
    ]),
);

const countOf = (bits: number): number => {
    let count = 0;
    for (let left = bits; left; left &= left - 1) count++;
    return count;
};

/** The families that can be come to from any way out of each family, as bits. */
const onward = passes.map((each) => each.reduce((bits, [, exit]) => bits | (ties.get(exit) ?? 0), 0));

/** The indices of the families in `bits`. */
const indicesOf = (bits: number): number[] => families.flatMap((_, index) => (bits & (1 << index) ? [index] : []));

/** The families a walk may end with, as bits. */
const mayEnd = passes.reduce(
    (bits, each, index) => (each.some(([, exit]) => mayLieByHome(exit)) ? bits | (1 << index) : bits),
    0,
);

/**
 * Whether families `left` can no longer all be come through from `from`, by how they hang together alone. All of them but the last
 * need a way in and a way on, the last has to lie by home, and none may be out of reach.
 */
const isCutOff = (from: From, left: number): boolean => {
    const first = (ties.get(from) ?? 0) & left;
    if (!(left & mayEnd)) return true;

    const ends = indicesOf(left).filter(
        (index) => countOf(onward[index] & left & ~(1 << index)) + ((first >> index) & 1) < 2,
    );
    if (ends.length > 1 || ends.some((index) => !(mayEnd & (1 << index)))) return true;

    let reached = first;
    for (let grown = reached; grown; ) {
        const more = indicesOf(grown).reduce((bits, index) => bits | onward[index], 0) & left & ~reached;
        reached |= more;
        grown = more;
    }
    return reached !== left;
};

const known = new Map<string, boolean>();

/** Whether a walk at `from` can still come through every family `left`, as bits, and home from the last of them. */
const comesHome = (from: From, left: number): boolean => {
    if (!left) return from !== home && mayLieByHome(from);

    const key = `${from}${left}`;
    const answer = known.get(key);
    if (answer !== undefined) return answer;

    // Those with the fewest ways on are come to first, or they are left over at the end.
    const does =
        !isCutOff(from, left) &&
        indicesOf(left & (ties.get(from) ?? 0))
            .map((index) => ({ index, ways: countOf(onward[index] & left & ~(1 << index)) }))
            .sort((a, b) => a.ways - b.ways)
            .some(({ index }) => leadsHome(from, index, left));
    known.set(key, does);
    return does;
};

const leadsHome = (from: From, index: number, left: number): boolean =>
    passes[index].some(([entry, exit]) => beside.get(from)?.has(entry) && comesHome(exit, left & ~(1 << index)));

/**
 * The ground a walk is dealt over: the seed of its world, from where to where, the convents beside it (`held`), behind each of
 * which the places stay as they are for a while, and the beaches that are come down to from it.
 */
export type DealtGround = Bay & { seed: number; held: readonly Bay[]; beaches: readonly Bay[] };

/** How ill places go with the coast beside them: nothing where every one of them suits it. */
const clashesOf = ({ held, beaches }: DealtGround, places: readonly DealtPlace[]): number => {
    const { clashes, convent } = placeOrderConfig;
    const isBy = (bays: readonly Bay[], { from, to }: Bay, clear: number) =>
        bays.some((bay) => from < bay.to + clear && to > bay.from - clear);
    return places.reduce((sum, place) => {
        const { aloft } = zones[place.zone];
        const byBeach = aloft || place.zone === 'hell' ? clashes.beach : 0;
        const unsuited = besideConvent.includes(place.zone) ? 0 : clashes.convent;
        const byConvent = aloft ? clashes.lanes : Math.max(byBeach, unsuited);
        return (
            sum +
            (isBy(held, place, convent.clear) ? byConvent : 0) +
            (byBeach && isBy(beaches, place, 0) ? byBeach : 0)
        );
    }, 0);
};

/** What a dreamer chose of a walk: a family, and how much likelier, here longer, each of its places is. */
type Chosen = { family: FamilyId; themes?: Partial<Record<ZoneId, number>> };

const leftAfter = (dealt: readonly DealtStretch[]): number =>
    families.reduce(
        (bits, family, index) => (dealt.some((stretch) => stretch.family === family) ? bits : bits | (1 << index)),
        0,
    );

const lastOf = (dealt: readonly DealtStretch[]): { zone: From; to?: number } =>
    dealt[dealt.length - 1]?.places.slice(-1)[0] ?? { zone: home };

const unevenLength = (seed: number, zone: ZoneId, length: number): number =>
    length * lerp(...placeOrderConfig.uneven, hashUnit(seed, 'how long', zone));

const wholeLength = (seed: number, family: FamilyId): number =>
    lengthsOf(family).reduce((sum, [zone, length]) => sum + unevenLength(seed, zone, length), 0);

/** How much longer than its own length each place still to come is, from `at` on, so that the walk ends where it should. */
const stretchedFrom = ({ seed, to, held }: DealtGround, at: number, left: number): number => {
    const own = families.reduce(
        (sum, family, index) => (left & (1 << index) ? sum + wholeLength(seed, family) : sum),
        0,
    );
    const convents = held.reduce(
        (sum, convent) => sum + Math.max(0, convent.to - Math.max(at, convent.from)) * placeOrderConfig.convent.costs,
        0,
    );
    return Math.max(0.5, (to - at - convents) / (own || 1));
};

/** Where a place that begins at `from` ends, `length` on, or by a convent in the middle of it or clear of it. */
const endOf = (held: readonly Bay[], from: number, length: number): number => {
    const { clear } = placeOrderConfig.convent;
    const end = from + length;
    const convent = held.find((each) => end > each.from - clear && from < each.to);
    if (!convent || end >= convent.to + clear) return end;

    return from <= convent.from - clear ? (convent.from + convent.to) / 2 : convent.to + clear;
};

/** The places of a family one after the other `from` a point of the walk on, each about as long as `lengths` says, with room left for so many `after`. */
const layPlaces = (
    { held, to }: DealtGround,
    order: readonly ZoneId[],
    { from, lengths, after }: { from: number; lengths: ReadonlyMap<ZoneId, number>; after: number },
): DealtPlace[] => {
    const { least } = placeOrderConfig;
    let at = from;
    return order.map((zone, step) => {
        const length = Math.max(zone === 'airport' ? least.airport : least.any, lengths.get(zone) ?? 0);
        const still = after + order.length - 1 - step;
        const place = { zone, from: at, to: still ? Math.min(endOf(held, at, length), to - still * least.any) : to };
        at = place.to;
        return place;
    });
};

/** Each way the places of `family` may come next on a walk, of those that lead on to all the rest, and how likely it is. */
const waysThrough = (
    ground: DealtGround,
    dealt: readonly DealtStretch[],
    { family, themes = {} }: Chosen,
): { places: DealtPlace[]; weight: number }[] => {
    const { seed } = ground;
    const { suits } = placeOrderConfig;
    const index = families.indexOf(family);
    const left = leftAfter(dealt);
    const after = left & ~(1 << index);
    const { zone: last, to: at = ground.from } = lastOf(dealt);
    const own = lengthsOf(family).map(([zone, length]) => ({ zone, length: unevenLength(seed, zone, length) }));
    const leaned = own.map(({ zone, length }) => ({ zone, length: length * Math.sqrt(themes[zone] ?? 1) }));
    const sumOf = (each: { length: number }[]) => each.reduce((sum, { length }) => sum + length, 0);
    const stretched = (stretchedFrom(ground, at, left) * sumOf(own)) / sumOf(leaned);
    const laid = new Map(leaned.map(({ zone, length }) => [zone, length * stretched]));
    const still = indicesOf(after).reduce((sum, each) => sum + orders[each][0].length, 0);
    return orders[index]
        .filter((order) => beside.get(last)?.has(order[0]) && comesHome(order[order.length - 1], after))
        .map((order) => {
            const places = layPlaces(ground, order, { from: at, lengths: laid, after: still });
            return { places, weight: suits / (1 + suits * clashesOf(ground, places)) };
        });
};

/** The odds of each family of coming next on a walk `dealt` so far: of those that can, and leave all the rest in reach. */
export const nextFamilies = (ground: DealtGround, dealt: readonly DealtStretch[]): Partial<Record<FamilyId, number>> =>
    Object.fromEntries(
        indicesOf(leftAfter(dealt)).flatMap((index) => {
            const family = families[index];
            const likeliest = Math.max(0, ...waysThrough(ground, dealt, { family }).map(({ weight }) => weight));
            return likeliest ? [[family, likeliest]] : [];
        }),
    );

/** The places of a family `chosen` next on a walk, in an order drawn of those that lead on. */
const dealStretch = (ground: DealtGround, dealt: readonly DealtStretch[], chosen: Chosen): DealtStretch => {
    const ways = waysThrough(ground, dealt, chosen);
    const random = new SeededRandom(hash(ground.seed, 'places', ...dealt.map(({ family }) => family), chosen.family));
    const drawn = random.weighted(Object.fromEntries(ways.map(({ weight }, which) => [String(which), weight])));
    return { family: chosen.family, places: ways[Number(drawn)].places };
};

/** A walk on from what is `dealt` of it, each family drawn by the rules on a stream that goes by `attempt`. */
const drawnOn = (ground: DealtGround, dealt: readonly DealtStretch[], attempt: number): DealtStretch[] => {
    const walk = [...dealt];
    while (walk.length < families.length) {
        const before = walk.map(({ family }) => family);
        const random = new SeededRandom(hash(ground.seed, 'next family', attempt, ...before));
        walk.push(dealStretch(ground, walk, { family: random.weighted(nextFamilies(ground, walk)) }));
    }
    return walk;
};

/** The rest of a walk after what is `dealt` of it, drawn by the rules: of a few such walks, the one that goes best with its coast. */
const dealRest = (ground: DealtGround, dealt: readonly DealtStretch[]): DealtStretch[] => {
    const clashesIn = (walk: DealtStretch[]) =>
        walk.slice(dealt.length).reduce((sum, { places }) => sum + clashesOf(ground, places), 0);
    let walk = drawnOn(ground, dealt, 0);
    let clashes = clashesIn(walk);
    for (let attempt = 1; attempt < placeOrderConfig.attempts && clashes; attempt++) {
        const other = drawnOn(ground, dealt, attempt);
        const others = clashesIn(other);
        if (others < clashes) [walk, clashes] = [other, others];
    }
    return walk;
};

/** The walks the rules lay, by their ground: one is asked for again at every choice its dreamer makes. */
const ruledWalks = new Map<string, DealtStretch[]>();

const ruledWalk = (ground: DealtGround): DealtStretch[] => {
    const key = JSON.stringify(ground);
    const walk = ruledWalks.get(key) ?? dealRest(ground, []);
    if (ruledWalks.size > 16) ruledWalks.clear();
    ruledWalks.set(key, walk);
    return walk;
};

/**
 * A walk through every place there is: first through what its dreamer has `chosen`, each after the first, as far as it can be, and then
 * as the rules draw it. One who chose as the rules would goes on as they laid it.
 */
export const dealPlaces = (ground: DealtGround, chosen: readonly Chosen[] = []): DealtStretch[] => {
    const ruled = ruledWalk(ground);
    const turned = chosen.findIndex(({ family, themes }, index) => !!themes || family !== ruled[index + 1]?.family);
    if (turned < 0) return ruled;

    const dealt = ruled.slice(0, turned + 1);
    for (const asked of chosen.slice(turned)) {
        if (!nextFamilies(ground, dealt)[asked.family]) break;
        dealt.push(dealStretch(ground, dealt, asked));
    }
    return dealRest(ground, dealt);
};

/** What a railway out of the streets of home may come up in: the city where it can, or what lies between there and the first place. */
const byRail: readonly ZoneId[] = ['street', 'furnitureStore', 'school'];

/**
 * What lies to the left of the first place past the streets of home (0) and to the right of it (2), and by their railway, if that
 * goes by either: others that go with both, or that place itself.
 */
export const waysBeside = (seed: number, first: ZoneId, rail?: 0 | 2): Record<0 | 2, ZoneId> => {
    const [left = first, right = first] = new SeededRandom(hash(seed, 'ways from home')).shuffle(
        besideHome.filter((zone) => mayFollow(zone, first)),
    );
    const line = byRail.find((zone) => mayFollow(zone, first)) ?? first;
    return { 0: rail === 0 ? line : left, 2: rail === 2 ? line : right };
};

/** The pockets a family may slip into one of its places: those that could lie beside it, and whatever leaks in anywhere (`anywhere`). */
export const pocketsIn = (zone: ZoneId, pockets: ZoneOdds, anywhere: readonly ZoneId[]): ZoneOdds =>
    Object.fromEntries(
        typedEntries(pockets).filter(([pocket]) => mayFollow(zone, pocket) || anywhere.includes(pocket)),
    );
