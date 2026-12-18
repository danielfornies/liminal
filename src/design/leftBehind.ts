import type { ChunkContext, Surface, SurfaceKind } from '../construction/ChunkContext';
import { addSmallThing, type SmallThing, smallThingReach } from '../construction/props/smallThings';
import { hash, SeededRandom } from '../shared/random';
import type { Vec2 } from '../types/geometry';
import type { ZoneId } from '../types/world';

/**
 * What people left behind on the tops of things: a mug by a keyboard, a coat across a chair, a towel
 * on a lounger, a newspaper on a bench. Every surface a prop offers (see {@link ChunkContext.addSurface})
 * may hold a few, chosen by what the zone is and what the top is.
 */

type Things = Partial<Record<SmallThing, number>>;

/** What a zone leaves on tables, desks and counters, and what on seats and beds. */
type Leavings = { tops: Things; seats: Things; desks?: Things; shelves?: Things };

const office: Things = {
    mug: 3,
    papers: 3,
    folder: 2,
    clipboard: 1,
    notebook: 1.5,
    penCup: 1.5,
    stapler: 1,
    calculator: 0.7,
    laptop: 1,
    phone: 1,
    keys: 0.6,
    glasses: 0.6,
    takeawayCup: 1.5,
    pottedPlant: 1,
    parcel: 0.8,
    lunchbox: 0.6,
    tumbler: 0.7,
    bookStack: 0.8,
    apple: 0.6,
    plate: 0.4,
};
const officeSeat: Things = {
    jacket: 3,
    handbag: 1.5,
    backpack: 1.5,
    tote: 1,
    papers: 1,
    folder: 1,
    cushion: 1,
    scarf: 1,
    newspaper: 0.8,
    laptop: 0.5,
};
const homeTop: Things = {
    mug: 2,
    cupAndSaucer: 1.5,
    plate: 1.5,
    bowl: 1.5,
    vase: 2,
    candle: 1.5,
    book: 1.5,
    bookStack: 1.5,
    openBook: 1,
    magazine: 1.5,
    newspaper: 1,
    glasses: 0.8,
    remote: 0.8,
    keys: 0.8,
    phone: 0.6,
    tumbler: 1,
    bottle: 1,
    ashtray: 1,
    radio: 0.6,
    clock: 0.6,
    pottedPlant: 1.2,
    tray: 0.8,
    apple: 0.6,
    wallet: 0.4,
    cards: 0.4,
};
const homeSeat: Things = {
    cushion: 3,
    blanket: 1.5,
    book: 1,
    openBook: 1,
    magazine: 1,
    newspaper: 1,
    jacket: 1,
    handbag: 0.8,
    remote: 0.6,
    glasses: 0.4,
    scarf: 0.6,
    plush: 0.5,
    hat: 0.4,
};
const bathTop: Things = {
    tumbler: 2,
    bottle: 1.5,
    lotion: 2,
    towelFolded: 2,
    towelRolled: 1,
    sunglasses: 1,
    magazine: 1,
    plate: 0.6,
    bowl: 0.6,
    pottedPlant: 0.8,
    candle: 0.8,
    ashtray: 0.4,
    keys: 0.5,
    phone: 0.5,
};
const bathSeat: Things = {
    towelFolded: 3,
    towelRolled: 1.5,
    robe: 1.5,
    flipFlops: 1.5,
    sunglasses: 1,
    lotion: 1,
    magazine: 1,
    book: 0.8,
    tumbler: 0.6,
    hat: 0.6,
    tote: 0.8,
    phone: 0.5,
    keys: 0.4,
};
const streetTop: Things = {
    can: 2,
    bottle: 1.5,
    takeawayCup: 2,
    plate: 0.8,
    ashtray: 1.2,
    newspaper: 1,
    tray: 0.4,
    keys: 0.4,
    phone: 0.4,
    cards: 0.4,
};
const streetSeat: Things = {
    newspaper: 2,
    takeawayCup: 1.5,
    can: 1.5,
    bottle: 1,
    shoppingBag: 1.5,
    backpack: 1,
    umbrella: 1,
    hat: 0.6,
    cap: 0.6,
    scarf: 0.6,
    gloves: 0.8,
    phone: 0.4,
    plush: 0.4,
    leaves: 0.8,
};
const wildSeat: Things = {
    leaves: 3,
    thermos: 1.2,
    hat: 0.6,
    cap: 0.6,
    book: 0.6,
    blanket: 0.8,
    backpack: 0.8,
    bottle: 0.8,
    can: 0.6,
    pebbles: 1.2,
    gloves: 0.6,
    umbrella: 0.4,
};
const wildTop: Things = {
    leaves: 2,
    thermos: 1,
    bottle: 1,
    can: 0.8,
    pebbles: 1.5,
    mug: 0.6,
    lunchbox: 0.6,
    cards: 0.3,
};
const fair: Things = {
    popcorn: 2.5,
    takeawayCup: 2,
    can: 1.5,
    plush: 1.5,
    cap: 1,
    backpack: 0.6,
    bottle: 0.6,
    tokens: 0.8,
    cards: 0.5,
    sunglasses: 0.5,
};
const arcade: Things = {
    takeawayCup: 2,
    can: 2,
    tokens: 3,
    phone: 1,
    cap: 0.6,
    backpack: 0.6,
    popcorn: 0.8,
    cards: 0.6,
    keys: 0.5,
};
const service: Things = {
    toolbox: 1.5,
    hardHat: 1,
    rag: 2,
    paintTin: 1,
    tapeRoll: 1.2,
    parcel: 1.2,
    clipboard: 1,
    takeawayCup: 1,
    thermos: 1,
    gloves: 1,
    lunchbox: 0.8,
    keys: 0.6,
    mug: 0.8,
    can: 0.6,
};
const hotelTop: Things = {
    tray: 1.5,
    cupAndSaucer: 1.5,
    tumbler: 1.2,
    bottle: 1,
    vase: 1.5,
    candle: 0.8,
    newspaper: 1,
    keycard: 1.5,
    magazine: 1,
    handbag: 0.6,
    glasses: 0.6,
    ashtray: 0.8,
    keys: 0.5,
    clock: 0.5,
    book: 0.6,
};
const hotelSeat: Things = {
    handbag: 1.5,
    jacket: 1.5,
    cushion: 1.5,
    newspaper: 1,
    magazine: 1,
    hat: 0.8,
    scarf: 0.8,
    tote: 0.6,
    shoppingBag: 0.6,
};
const palaceTop: Things = {
    vase: 3,
    candle: 2.5,
    cupAndSaucer: 1.5,
    openBook: 1.2,
    book: 1,
    glasses: 0.6,
    tumbler: 0.8,
    bottle: 0.6,
    clock: 0.6,
    tray: 0.6,
};
const palaceSeat: Things = { cushion: 3, openBook: 1, scarf: 1, hat: 0.6, gloves: 0.8, handbag: 0.6, blanket: 0.6 };
const study: Things = {
    papers: 3,
    book: 2,
    bookStack: 2,
    openBook: 1.5,
    notebook: 2,
    takeawayCup: 1.5,
    can: 1,
    folder: 1,
    laptop: 0.8,
    glasses: 0.6,
    phone: 0.6,
    apple: 0.5,
    bottle: 0.6,
};
const studySeat: Things = {
    backpack: 2.5,
    jacket: 1.5,
    papers: 1,
    book: 1,
    scarf: 0.8,
    tote: 1,
    cap: 0.5,
    umbrella: 0.5,
};
const showroom: Things = {
    vase: 2,
    bowl: 2,
    candle: 1.5,
    cushion: 1,
    book: 1.2,
    bookStack: 1,
    pottedPlant: 1.5,
    clock: 1,
    tray: 1,
    blanket: 0.8,
};
const showroomSeat: Things = { cushion: 4, blanket: 2, book: 0.5, magazine: 0.6 };
const bedroomTop: Things = {
    book: 1.5,
    mug: 1.5,
    glasses: 1,
    clock: 1.5,
    plush: 1,
    magazine: 1,
    phone: 0.8,
    keys: 0.6,
    candle: 0.6,
    tumbler: 0.8,
    pottedPlant: 0.6,
    radio: 0.6,
};
const bedroomSeat: Things = {
    plush: 2,
    cushion: 2,
    blanket: 1.5,
    book: 1,
    openBook: 1,
    magazine: 0.8,
    jacket: 0.8,
    scarf: 0.5,
};
const machine: Things = { rag: 2, toolbox: 1, hardHat: 1, can: 1.5, thermos: 1, tapeRoll: 0.8, gloves: 1, parcel: 0.8 };

const leavings: Record<ZoneId, Leavings> = {
    spa: { tops: bathTop, seats: bathSeat },
    nightPools: { tops: bathTop, seats: bathSeat },
    poolrooms: { tops: bathTop, seats: bathSeat },
    sauna: {
        tops: { towelFolded: 3, towelRolled: 1.5, tumbler: 1, bottle: 0.6, lotion: 0.6 },
        seats: { towelFolded: 3, towelRolled: 2, robe: 1, flipFlops: 1 },
    },
    service: { tops: service, seats: { ...service, jacket: 1.5, newspaper: 1 } },
    office: { tops: office, desks: office, seats: officeSeat },
    hotel: { tops: hotelTop, seats: hotelSeat },
    palace: { tops: palaceTop, seats: palaceSeat },
    amberHalls: { tops: palaceTop, seats: palaceSeat },
    brutalist: { tops: study, desks: study, seats: studySeat },
    parking: { tops: streetTop, seats: streetSeat },
    arcade: { tops: arcade, seats: { ...arcade, jacket: 1, backpack: 1.5 } },
    street: { tops: streetTop, seats: streetSeat },
    alley: { tops: streetTop, seats: streetSeat },
    megablock: { tops: { ...streetTop, can: 1.5, takeawayCup: 1 }, seats: streetSeat },
    sewer: { tops: machine, seats: machine },
    field: { tops: wildTop, seats: wildSeat },
    desert: { tops: { ...wildTop, sunglasses: 1, hat: 1 }, seats: { ...wildSeat, sunglasses: 1, hat: 1.5 } },
    forest: { tops: wildTop, seats: wildSeat },
    canyon: { tops: { ...wildTop, sunglasses: 1, hat: 1 }, seats: { ...wildSeat, sunglasses: 1, hat: 1.5 } },
    cave: { tops: { ...machine, candle: 1 }, seats: machine },
    megastructure: { tops: machine, seats: machine },
    furnitureStore: { tops: showroom, seats: showroomSeat, shelves: showroom },
    fair: { tops: fair, seats: fair },
    bedroom: { tops: { ...homeTop, ...bedroomTop }, seats: { ...homeSeat, ...bedroomSeat } },
    realBedroom: { tops: { ...homeTop, ...bedroomTop }, seats: { ...homeSeat, ...bedroomSeat } },
    house: { tops: homeTop, seats: homeSeat },
};

/** The odds a top of each kind holds anything, and the most it holds per square metre. */
const surfaceOdds: Record<SurfaceKind, { chance: number; density: number; most: number }> = {
    table: { chance: 0.6, density: 4, most: 6 },
    desk: { chance: 0.75, density: 5, most: 6 },
    counter: { chance: 0.45, density: 3, most: 5 },
    shelf: { chance: 0.35, density: 4, most: 4 },
    seat: { chance: 0.2, density: 2.5, most: 2 },
    bed: { chance: 0.35, density: 1.5, most: 3 },
};

/** The most things left on one chunk's tops, for the triangle budget. */
const mostPerChunk = 48;

const thingsFor = (leaving: Leavings, kind: SurfaceKind): Things => {
    if (kind === 'seat' || kind === 'bed') return leaving.seats;
    if (kind === 'desk') return leaving.desks ?? leaving.tops;
    if (kind === 'shelf') return leaving.shelves ?? leaving.tops;
    return leaving.tops;
};

/**
 * Up to a few things on `surface`, each clear of the others and of the top's edges, turned any way.
 * Returns how many went down.
 */
const leaveOn = (
    context: ChunkContext,
    random: SeededRandom,
    surface: Surface,
    things: Things,
    count: number,
): number => {
    const { center, half, yaw } = surface;
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    const placed: { at: Vec2; reach: number }[] = [];
    for (let attempt = 0; attempt < count * 4 && placed.length < count; attempt++) {
        const thing = random.weighted(things);
        const reach = smallThingReach[thing];
        // Things that are too big for this top are passed over, not hung over its edge.
        const room: Vec2 = [half[0] - reach * 0.8, half[1] - reach * 0.8];
        if (room[0] < 0 || room[1] < 0) continue;
        const local: Vec2 = [random.range(-room[0], room[0]), random.range(-room[1], room[1])];
        // The frame's turn: local x runs along (cos, -sin), local z along (sin, cos).
        const at: Vec2 = [center[0] + local[0] * c + local[1] * s, center[2] - local[0] * s + local[1] * c];
        if (placed.some((other) => Math.hypot(other.at[0] - at[0], other.at[1] - at[1]) < (other.reach + reach) * 0.85))
            continue;
        placed.push({ at, reach });
        addSmallThing(
            context,
            { position: at, turns: 0, elevation: center[1] + 0.002, pose: { yaw: random.range(-Math.PI, Math.PI) } },
            thing,
            random,
        );
    }
    return placed.length;
};

/** Leaves things on the tops of a finished room's furniture, as its zone would. Draws from its own stream. */
export const leaveThingsBehind = (context: ChunkContext): void => {
    const { coordinates, worldSeed, record } = context.info;
    const leaving = leavings[record.zone];
    if (coordinates.x === 0 && coordinates.z === 0) return;
    if (!leaving || !context.surfaces.length) return;
    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'leftBehind'));
    // Every room its own mood: some tidied away, some left in a hurry.
    const mood = random.range(0.35, 1.5);
    let left = 0;
    for (const surface of random.shuffle([...context.surfaces])) {
        if (left >= mostPerChunk) break;
        const odds = surfaceOdds[surface.kind];
        if (!random.chance(Math.min(0.95, odds.chance * mood))) continue;
        if (surface.kind === 'seat' && context.isSeatTaken(surface.center)) continue;
        const area = 4 * surface.half[0] * surface.half[1];
        const most = Math.max(1, Math.min(odds.most, Math.round(area * odds.density * mood)));
        left += leaveOn(context, random, surface, thingsFor(leaving, surface.kind), random.integer(1, most));
    }
};
