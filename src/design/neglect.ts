import type { ChunkContext } from '../construction/ChunkContext';
import { addPlainChair } from '../construction/elements/surreal';
import { placementOn, takeSpot, wallFacesOf } from '../construction/elements/wallFace';
import { addOfficeChair } from '../construction/props/officeProps';
import {
    dropCeiling,
    dropLamp,
    dropTile,
    dropWires,
    liftTiles,
    peelSize,
    peelStrip,
    strewLeaves,
    strewPapers,
} from '../construction/props/ruin';
import { addShatteredGlass } from '../construction/props/shatteredGlass';
import type { MaterialKey } from '../materials/materialCatalog';
import { hash, SeededRandom } from '../shared/random';
import { rectAround } from '../shared/rect';
import type { Vec2 } from '../types/geometry';
import type { ZoneId } from '../types/world';
import { claimFreeSpot, isCeilingClear, randomTurns } from './archetypes/recipes';
import { keepsToPlace } from './belongings';
import { isDarkHall } from './darkHalls';
import { type WearState, wearOf, wearStateOf } from './wear';

/**
 * What nobody has looked after looks like in each place, by how far gone its mood has it (`wear.ts`). An office loses its ceiling a tile at a time
 * and a hotel its wallpaper by the strip; leaves blow into a bath house, and wires hang out of an arcade. A place that is kept shows nothing at all.
 */
type Sign = 'papers' | 'leaves' | 'glass' | 'ceiling' | 'wires' | 'lamp' | 'tiles' | 'peeling' | 'toppled';

const signsOf: Partial<Record<ZoneId, Partial<Record<Sign, number>>>> = {
    office: { ceiling: 3, papers: 3, lamp: 1.4, toppled: 1.6, peeling: 1.2, wires: 0.6 },
    school: { papers: 3, toppled: 2.4, ceiling: 2, peeling: 1.6, lamp: 1, leaves: 0.6 },
    mainframe: { wires: 3, ceiling: 1, papers: 1, lamp: 1 },
    airport: { papers: 2.4, leaves: 1, glass: 0.4 },
    mall: { leaves: 2, papers: 2, glass: 1, ceiling: 1.6, wires: 1, toppled: 0.5 },
    metro: { papers: 2, wires: 1.4, leaves: 0.5 },
    parking: { lamp: 2.4, glass: 2, leaves: 1.6, papers: 1, wires: 1 },
    service: { wires: 2, tiles: 1.6, lamp: 2, ceiling: 1.4, papers: 0.4 },
    spa: { tiles: 3, leaves: 2.4, ceiling: 1.4, peeling: 0.6 },
    nightPools: { tiles: 2.4, leaves: 2, ceiling: 1 },
    hotel: { peeling: 3, ceiling: 2, papers: 0.6, leaves: 0.6, lamp: 0.3 },
    flats: { peeling: 2.4, ceiling: 1.6, papers: 1.4, glass: 0.5 },
    houses: { peeling: 2.6, ceiling: 1.6, papers: 1, leaves: 1 },
    palace: { ceiling: 2.4, leaves: 1.4, peeling: 0.8, glass: 0.5 },
    brutalist: { leaves: 1.8, papers: 1.4, wires: 1, lamp: 0.6 },
    gallery: { ceiling: 1.6, leaves: 1, glass: 1, papers: 0.6 },
    furnitureStore: { papers: 1.6, ceiling: 1.4, lamp: 1.6, wires: 1 },
    arcade: { wires: 2.4, glass: 1.8, papers: 1, lamp: 1, toppled: 0.6 },
    club: { glass: 2.4, wires: 2, toppled: 1, papers: 0.6 },
    fairHall: { leaves: 2, wires: 1.4, papers: 1.4, glass: 0.8 },
    winterGarden: { leaves: 3, glass: 2.4 },
    cathedral: { leaves: 2, ceiling: 0.6, papers: 0.4 },
    works: { wires: 1.6, papers: 1, glass: 1.4, lamp: 1 },
};

/** How many of them a room shows, at least and at most. */
const shown: Record<WearState, Vec2> = { kept: [0, 0], tired: [0, 1], left: [2, 4], wrecked: [4, 7] };

/** What a ceiling does when it lets go: a hung one drops a tile, a plastered one its plaster, and concrete nothing. */
const fallsAs: Partial<Record<MaterialKey, 'tile' | 'plaster'>> = {
    ceilingTile: 'tile',
    hotelStainedTile: 'tile',
    hotelScorchedTile: 'tile',
    officePlasterCeiling: 'plaster',
    plaster: 'plaster',
    hammamPlaster: 'plaster',
    seaPlaster: 'plaster',
    darkPlaster: 'plaster',
    hotelCeiling: 'plaster',
    hotelRedCeiling: 'plaster',
    palaceCeiling: 'plaster',
    creamPaint: 'plaster',
    galleryCeiling: 'plaster',
};

/** What is on a wall in strips, and comes off it in strips. */
const papers: ReadonlySet<MaterialKey> = new Set<MaterialKey>([
    'wallpaper',
    'paperRose',
    'paperBlue',
    'paperOchre',
    'paperOlive',
    'bedroomWallpaper',
    'bedroomWallpaperWorn',
    'hotelIvory',
    'hotelBurgundySilk',
    'hotelMidnightSilk',
    'hotelEmeraldSilk',
    'hotelLozenges',
    'hotelYellowedPaper',
    'hotelAshenPaper',
    'hotelFlayedFlock',
    'hotelScorchedPaper',
    'hotelSeaStripe',
    'hotelRedDamask',
    'hotelSilverDamask',
    'grandStripe',
    'grandStripeRose',
    'grandBlueDamask',
    'grandSilkRose',
    'grandLozenge',
    'grandTartan',
]);

/** How large the tiles of a floor are, where it has tiles that can come up. */
const tileSides: Partial<Record<MaterialKey, number>> = {
    spaFloor: 0.15,
    serviceFloor: 0.15,
    checkerFloor: 0.3,
    nightDeck: 0.15,
    grimeTile: 0.15,
};

/** A room that has drawn this many triangles has enough in it. */
const mostTriangles = 75_000;

type Showing = { context: ChunkContext; random: SeededRandom; state: WearState };

/** A clear patch of floor, `half` each way, for something flat that is walked over. */
const patchOf = ({ context, random }: Showing, half: number): Vec2 | undefined =>
    claimFreeSpot(context, random, [half, half], { clearance: 0, margin: 0.3 });

/** A patch of flat ceiling over clear floor, away from any lamp. */
const ceilingPatchOf = (showing: Showing, half: number): Vec2 | undefined => {
    const { context } = showing;
    if (context.isOutdoor || context.ceilingHeight > 7) return undefined;

    const at = patchOf(showing, half);
    const isUnlit = (point: Vec2): boolean =>
        context.lights.every(({ position: [x, , z] }) => Math.hypot(x - point[0], z - point[1]) > half + 0.55);
    return at && isUnlit(at) && isCeilingClear(context, rectAround(at, half + 0.2)) ? at : undefined;
};

const show: Record<Sign, (showing: Showing) => void> = {
    papers: (showing) => {
        const at = patchOf(showing, 0.8);
        if (at) strewPapers(showing.context, at, showing.random);
    },
    leaves: (showing) => {
        const at = patchOf(showing, 0.7);
        if (at) strewLeaves(showing.context, at, showing.random);
    },
    glass: (showing) => {
        const at = patchOf(showing, 0.5);
        if (at) addShatteredGlass(showing.context, at, showing.random);
    },
    ceiling: (showing) => {
        const { context, random } = showing;
        const falls = fallsAs[context.info.zone.materials.ceiling];
        const at = falls && ceilingPatchOf(showing, 0.75);
        if (at) (falls === 'tile' ? dropTile : dropCeiling)(context, at, context.ceilingHeight, random);
    },
    wires: (showing) => {
        const { context, random, state } = showing;
        const at = ceilingPatchOf(showing, 0.35);
        if (at) dropWires(context, at, context.ceilingHeight, random, state === 'wrecked' && random.chance(0.3));
    },
    lamp: (showing) => {
        const { context, random } = showing;
        const at = context.ceilingHeight > 2.5 && context.ceilingHeight < 4.6 && ceilingPatchOf(showing, 1);
        if (at) dropLamp(context, at, context.ceilingHeight, random, random.chance(0.35));
    },
    tiles: (showing) => {
        const { context, random } = showing;
        const side = tileSides[context.info.zone.materials.floor];
        const at = side && patchOf(showing, 0.6);
        if (at) liftTiles(context, at, side, random);
    },
    peeling: ({ context, random }) => {
        if (context.isOutdoor || !papers.has(context.info.zone.materials.wallUpper)) return;

        const top = Math.min(context.ceilingHeight - 0.06, 3.4);
        const foot = top - peelSize[1];
        const spot = takeSpot(wallFacesOf(context, random), random, peelSize, [foot, foot]);
        if (spot) context.mesh.withFrame(placementOn(spot.face, spot.x), () => peelStrip(context, random), spot.bottom);
    },
    toppled: (showing) => {
        const { context, random } = showing;
        const at = patchOf(showing, 0.6);
        if (!at) return;

        const isOffice = context.info.record.zone === 'office';
        const fallen = {
            position: at,
            turns: randomTurns(random),
            elevation: isOffice ? 0.3 : 0.235,
            pose: { roll: Math.PI / 2, yaw: random.range(-1, 1) },
        };
        if (isOffice) addOfficeChair(context, fallen);
        else addPlainChair(context, fallen);
    },
};

/** Lets a finished room go as far as its mood has let its place go. It draws from a stream of its own, and takes only floor and wall that were left bare. */
export const showNeglect = (context: ChunkContext): void => {
    const { worldSeed, coordinates, record } = context.info;
    const signs = signsOf[record.zone];
    if (!signs || context.isHome || isDarkHall(record.archetype) || !keepsToPlace(context.info)) return;

    const state = wearStateOf(wearOf(context.info));
    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'neglect'));
    context.underLining(() => {
        for (let count = random.integer(...shown[state]); count > 0; count--) {
            if (context.mesh.layoutTriangles > mostTriangles) return;

            show[random.weighted(signs)]({ context, random, state });
        }
    });
};
