import { hash, SeededRandom } from '../shared/random';
import type { DoorMotion, DoorStyle } from '../types/doors';
import type { ZoneId } from '../types/world';
import { chunksOfEdge } from '../world/chunkKeys';
import { isDeadEndEntrance } from './journey';
import { chunkStrangeness } from './strangeness';
import { kinship, transitionConfig } from './transitions';
import { bedroomConfig } from './worldConfig';
import { zones } from './zones';

/**
 * Which doorways hang a door, what kind, and how it stands when you first find it. Doors between unrelated
 * places are nearly always there and nearly always shut, so the next theme waits behind one; inside a
 * theme they follow its habits: every hotel room has its door, a spa hall rarely does.
 */
export const doorConfig = {
    /** Odds that a doorway between two chunks of this zone hangs a door. */
    leafOdds: {
        spa: 0.4,
        service: 0.85,
        nightPools: 0.4,
        sauna: 1,
        poolrooms: 0.3,
        office: 0.65,
        parking: 0.85,
        hotel: 0.95,
        palace: 0.75,
        cathedral: 0.75,
        celestial: 0.4,
        meadow: 0.15,
        skyway: 0,
        fallenSky: 0,
        brutalist: 0.6,
        arcade: 0.55,
        club: 0.8,
        school: 0.85,
        gallery: 0.12,
        street: 0.8,
        alley: 0.85,
        // Hardly ever: a passage under a house stands open.
        oldTown: 0.12,
        flats: 0.95,
        megablock: 0.6,
        sewer: 0.7,
        metro: 0.92,
        amberHalls: 0.35,
        field: 0.6,
        downs: 0.25,
        cornfield: 0.3,
        cliffTerraces: 0.6,
        backyards: 0.7,
        houses: 0.55,
        courtyard: 0.8,
        desert: 0.5,
        forest: 0.35,
        sea: 0.1,
        winter: 0.45,
        swamp: 0.3,
        works: 0.6,
        gasworks: 0.6,
        cemetery: 0.5,
        canyon: 0.1,
        cave: 0.12,
        catacombs: 0.3,
        hell: 0.05,
        megastructure: 0.7,
        mainframe: 0.75,
        viaduct: 0.8,
        airport: 0.7,
        mall: 0.6,
        furnitureStore: 0.3,
        fair: 0.6,
        ghostPark: 0.6,
        nightFair: 0.6,
        fairHall: 0.6,
        japaneseGarden: 0.3,
        winterGarden: 0.6,
        bedroom: 1,
        realBedroom: 1,
        house: 1,
    } satisfies Record<ZoneId, number>,
    /** Odds between two different zones: kin, and unrelated. */
    betweenOdds: { kin: 0.85, foreign: 0.97 },
    /** The door a zone hangs in its doorways. */
    styles: {
        spa: 'porthole',
        service: 'metal',
        nightPools: 'porthole',
        sauna: 'sauna',
        poolrooms: 'dream',
        office: 'flush',
        parking: 'metal',
        hotel: 'panel',
        palace: 'grand',
        cathedral: 'oak',
        celestial: 'grand',
        meadow: 'grand',
        skyway: 'grand',
        fallenSky: 'grand',
        brutalist: 'boarded',
        arcade: 'glass',
        club: 'padded',
        school: 'flush',
        gallery: 'glass',
        street: 'gate',
        alley: 'metal',
        oldTown: 'plank',
        flats: 'panel',
        megablock: 'security',
        sewer: 'gate',
        metro: 'metal',
        amberHalls: 'bronze',
        field: 'paling',
        downs: 'paling',
        cornfield: 'paling',
        cliffTerraces: 'plank',
        backyards: 'paling',
        houses: 'panel',
        courtyard: 'glass',
        desert: 'gate',
        forest: 'paling',
        sea: 'plank',
        winter: 'plank',
        swamp: 'plank',
        works: 'blast',
        gasworks: 'metal',
        cemetery: 'gate',
        canyon: 'gate',
        cave: 'plank',
        catacombs: 'gate',
        hell: 'gate',
        megastructure: 'blast',
        mainframe: 'security',
        viaduct: 'metal',
        airport: 'glass',
        mall: 'flush',
        furnitureStore: 'glass',
        fair: 'gate',
        ghostPark: 'gate',
        nightFair: 'gate',
        fairHall: 'gate',
        japaneseGarden: 'gate',
        winterGarden: 'glass',
        bedroom: 'panel',
        realBedroom: 'panel',
        house: 'panel',
    } satisfies Record<ZoneId, DoorStyle>,
    /** How doors stand when first found: shut, ajar, or wide open. */
    initial: {
        same: { shut: 0.55, ajar: 0.2, open: 0.25 },
        kin: { shut: 0.7, ajar: 0.15, open: 0.15 },
        foreign: { shut: 0.88, ajar: 0.1, open: 0.02 },
    },
    /**
     * Odds that a door here slides into a pocket in the wall rather than swinging, where both would fit:
     * glass doors gliding apart in the spa, an old house's parlour doors rolling into the wall. Wherever a
     * swinging leaf has no room, a door slides if the wall beside the opening can take it.
     */
    slideOdds: {
        spa: 0.4,
        service: 0.2,
        nightPools: 0.35,
        sauna: 0,
        poolrooms: 0.25,
        office: 0.12,
        parking: 0.25,
        hotel: 0.03,
        palace: 0.15,
        cathedral: 0.15,
        celestial: 0.15,
        meadow: 0.1,
        skyway: 0.1,
        fallenSky: 0.1,
        brutalist: 0.2,
        arcade: 0.35,
        club: 0.35,
        school: 0.08,
        gallery: 0.6,
        street: 0.1,
        alley: 0.15,
        oldTown: 0,
        flats: 0,
        megablock: 0.45,
        sewer: 0.05,
        metro: 0.12,
        amberHalls: 0.7,
        field: 0,
        downs: 0,
        cornfield: 0,
        cliffTerraces: 0,
        backyards: 0,
        houses: 0,
        courtyard: 0,
        desert: 0,
        forest: 0,
        sea: 0,
        winter: 0,
        swamp: 0,
        works: 0.3,
        gasworks: 0.1,
        cemetery: 0,
        canyon: 0,
        cave: 0,
        catacombs: 0,
        hell: 0,
        megastructure: 0.55,
        mainframe: 0.7,
        viaduct: 0.2,
        airport: 0.35,
        mall: 0.3,
        furnitureStore: 0.4,
        fair: 0,
        ghostPark: 0,
        nightFair: 0,
        fairHall: 0.5,
        japaneseGarden: 0,
        winterGarden: 0.25,
        bedroom: 0,
        realBedroom: 0,
        house: 0,
    } satisfies Record<ZoneId, number>,
    /** Where the world frays, the odds that a door sinks into the floor instead, as if it were never there. */
    sinkOdds: 0.15,
    /** Openings wider than this hang a pair of leaves. */
    pairFrom: 1.5,
    /** The furthest a leaf swings, in radians, where nothing stops it sooner. */
    widestSwing: 1.66,
    /** A leaf that cannot swing at least this far, or that nobody would get past, slides or is left off: the doorway stays empty. */
    narrowestSwing: 1.35,
} as const;

/**
 * A door decided for an edge: which of its two chunks owns it (the room it swings into, or whose half of
 * the wall it slides into), its style, how it would rather open, how open it starts and, for a single
 * leaf, whether it hangs (or its pocket lies) at the start of the opening or at its end. The motion is a
 * wish: where it does not fit, the builder tries the others.
 */
export type DoorPlan = { owner: 0 | 1; style: DoorStyle; motion: DoorMotion; initial: number; hingeAtStart: boolean };

/** The door of an edge of the player's home: the bedroom's own, or one at an end of its hallways. Always there and shut. */
const homeDoor = (edgeKey: string, a: ZoneId, b: ZoneId): DoorPlan | undefined => {
    const isHome = [a, b].map((zone) => zone === 'bedroom' || zone === 'realBedroom');
    if (!isHome[0] && !isHome[1]) return undefined;

    // It swings into the home, and the bedroom's into the bedroom.
    const { x, z } = bedroomConfig.chunk;
    const [first] = chunksOfEdge(edgeKey);
    const isFirst = isHome[0] && (!isHome[1] || (first.x === x && first.z === z));
    return { owner: isFirst ? 0 : 1, style: 'panel', motion: 'swing', initial: 0, hingeAtStart: false };
};

/**
 * The door in the doorway between chunks of zones `a` and `b` (in the edge's order, see `chunksOfEdge`),
 * or none. Pure: both chunks work it out alike, and only the owner builds it. A door swings into a building, never
 * out over rolling ground; between two rooms, or two stretches of open land, it opens into the one `onward` names,
 * the further along the walk, or into either where that was never settled.
 */
export const planDoor = (seed: number, edgeKey: string, a: ZoneId, b: ZoneId, onward?: 0 | 1): DoorPlan | undefined => {
    const home = homeDoor(edgeKey, a, b);
    if (home) return home;

    const random = new SeededRandom(hash(seed, edgeKey, 'door'));
    const outdoor = [a, b].map((zone) => zones[zone].enclosure === 'outdoor');
    const ownerOf = (): 0 | 1 => {
        if (outdoor[0] !== outdoor[1]) return outdoor[0] ? 1 : 0;

        const either = random.chance(0.5) ? 0 : 1;
        return onward ?? either;
    };
    // A dead end hides behind a plain door, always there and always shut: a gate in the open, steel indoors.
    if (isDeadEndEntrance(seed, edgeKey)) {
        const owner = ownerOf();
        const style: DoorStyle = outdoor[0] && outdoor[1] ? doorConfig.styles[owner === 0 ? a : b] : 'metal';
        return { owner, style, motion: 'swing', initial: 0, hingeAtStart: random.chance(0.5) };
    }
    const relation = kinship(a, b);
    const odds = relation === 'same' ? doorConfig.leafOdds[a] : doorConfig.betweenOdds[relation];
    if (!random.chance(odds)) return undefined;

    const owner = ownerOf();
    const ownerZone = owner === 0 ? a : b;
    const serviceSide = a !== b && [a, b].includes(transitionConfig.buffer);
    const style: DoorStyle =
        outdoor[0] && outdoor[1] ? doorConfig.styles[ownerZone] : serviceSide ? 'metal' : indoorStyle(ownerZone);
    const stance = random.weighted(doorConfig.initial[relation]);
    const initial = stance === 'shut' ? 0 : stance === 'ajar' ? random.range(0.1, 0.25) : random.range(0.75, 1);
    return { owner, style, motion: doorMotionFor(seed, edgeKey, ownerZone), initial, hingeAtStart: random.chance(0.5) };
};

/** How the door on an edge would rather open, by its own draw so the rest of its plan stays as it was. */
const doorMotionFor = (seed: number, edgeKey: string, ownerZone: ZoneId): DoorMotion => {
    const random = new SeededRandom(hash(seed, edgeKey, 'door motion'));
    const strangeness = Math.max(...chunksOfEdge(edgeKey).map((chunk) => chunkStrangeness(seed, chunk)));
    if (strangeness >= transitionConfig.surrealFrom && random.chance(doorConfig.sinkOdds)) return 'sink';
    return random.chance(doorConfig.slideOdds[ownerZone]) ? 'slide' : 'swing';
};

/** A gate belongs in a fence; a building's own doors are what it hangs indoors. */
export const indoorStyle = (zone: ZoneId): DoorStyle => {
    const style = doorConfig.styles[zone];
    return style === 'gate' ? 'metal' : style;
};
