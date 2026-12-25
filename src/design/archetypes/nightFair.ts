import type { ChunkContext } from '../../construction/ChunkContext';
import { addBulbTruss, addCanvasRoof, addFlatBracing, canvases } from '../../construction/elements/fairStructures';
import { addLightCone } from '../../construction/elements/lightVolumes';
import { addBannerLine, addMarqueeGate, addPaintedFace, addWaltzer } from '../../construction/props/carnivalProps';
import { addCircusTent, fairStripes } from '../../construction/props/fairProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Mood } from '../../types/moods';
import { type Side, sides } from '../../types/world';
import { moodOf } from '../moods';
import type { Archetype } from './archetype';
import {
    bigWheel,
    boothAtCorner,
    boothFacing,
    carouselSquare,
    centrePiece,
    chairSwing,
    dodgems,
    type FairStyle,
    faceTheHub,
    fairPaint,
    festoonLane,
    festoonRing,
    ghostTrain,
    hauntedHouse,
    helterSkelter,
    layStallLane,
    lightsOf,
    midway,
    mirrorHall,
    sideshowAlley,
    stallRows,
    stallSlots,
    teaCups,
} from './fair';
import { layPark, plantPark, railOffRide } from './fairPark';
import { bigTop, coasterYard, darkRide, greatWheel, helterClimb, mirrorMaze } from './fairWonders';

/** Moods in which the fair at night burns old warm bulbs, a carnival out of an old film. Elsewhere it runs in neon. */
const carnivalMoods: readonly Mood[] = ['eerie', 'creepy', 'menacing', 'melancholy'];

/** The fair still running at night: every bulb but a few burning, the tread plate swept, and no one there. */
const nightFair: FairStyle = {
    zone: 'nightFair',
    lit: 0.92,
    glow: (context: ChunkContext) => (carnivalMoods.includes(moodOf(context.info.record)) ? 'bulbs' : 'neon'),
    stripes: fairStripes,
    deck: 'fairDeck',
    rusted: false,
};

/** The same fair indoors, under a great roof of striped canvas. */
const hallFair: FairStyle = { ...nightFair, zone: 'fairHall', glow: () => 'bulbs', roofed: true };

/** The coloured air a spotlight over a neon ride may throw. */
const spotNeons = ['spotMagenta', 'spotCyan'] as const satisfies readonly MaterialKey[];

/** How high the trusses hang over a ride in the fair under the roof, and the eaves and peak of its canvas. */
const hallRoof = { truss: 8.2, eaves: 6.4, peak: 13.6 } as const;

/** Painted flats seen from behind, their timbers bare, along every closed side of a hall. */
const flats = (context: ChunkContext): void => {
    const { size } = context;
    const inset = 0.2;
    const lines: Record<Side, readonly [Vec2, Vec2]> = {
        n: [
            [0.6, inset],
            [size - 0.6, inset],
        ],
        s: [
            [0.6, size - inset],
            [size - 0.6, size - inset],
        ],
        w: [
            [inset, 0.6],
            [inset, size - 0.6],
        ],
        e: [
            [size - inset, 0.6],
            [size - inset, size - 0.6],
        ],
    };
    for (const side of sides)
        if (context.info.edges[side].shape.kind === 'wall') addFlatBracing(context, ...lines[side], 3.2);
};

/**
 * A room of the fair under the roof: a big top's striped canvas going up to its peak overhead, two trusses
 * hung with bulbs across it, spotlights on them throwing cones of coloured air down on the ride, and the
 * painted flats of the sideshows seen from behind along its closed sides.
 */
const underTheRoof = (archetype: Archetype): Archetype => ({
    ...archetype,
    worksWalls: true,
    build: (context) => {
        archetype.build(context);
        const { random, size } = context;
        const canvas = random.pick(canvases);
        flats(context);
        const lights = lightsOf(context, hallFair);
        const across = random.chance(0.5);
        const at = (along: number, offset: number): Vec3 =>
            across ? [along, hallRoof.truss, size / 2 + offset] : [size / 2 + offset, hallRoof.truss, along];
        for (const offset of [-3.6, 3.6]) {
            addBulbTruss(context, at(0.2, offset), at(size - 0.2, offset), lights);
            if (lights === 'dark') continue;

            const apex = at(size / 2 + offset, offset);
            const material = random.pick(spotNeons);
            addLightCone(context, [apex[0], apex[1] - 0.6, apex[2]], 2.6, { material, topRadius: 0.24, candela: 14 });
        }
        // A way climbing high to a neighbour would go through the canvas, so such a hall keeps its bare roof.
        if (sides.some((side) => context.info.edges[side].level > 1)) return;

        const corners: Vec2[] = [
            [0.14, 0.14],
            [size - 0.14, 0.14],
            [size - 0.14, size - 0.14],
            [0.14, size - 0.14],
        ];
        addCanvasRoof(context, {
            canvas,
            heights: [hallRoof.eaves, hallRoof.peak],
            eaves: corners,
            peak: [size / 2, size / 2],
        });
    },
});

/**
 * The way in: a marquee gate over the lane, its pillars capped with black balls and its glyphs studded with
 * bulbs, booths either side of it and stalls down the lane beyond, festoons strung from the gate to poles
 * along the way.
 */
const carnivalGate = (style: FairStyle): Archetype => ({
    zone: style.zone,
    label: 'Carnival gate',
    weight: 1.4,
    build: (context) => {
        const { random } = context;
        const lane = layStallLane(context);
        const { frame } = lane;
        const span = random.range(3.6, 4.2);
        const reach = span / 2 + 0.45;
        const along = random.pick([stallSlots[1], stallSlots[3]]);
        for (const side of [-1, 1])
            context.placement.reserve(rectAround(frame.point(along, lane.lane + side * reach), 0.6));
        addMarqueeGate(context, { position: frame.point(along, lane.lane), turns: frame.facingAlong(1) }, span, {
            stripe: fairPaint(context, style.stripes),
            lights: lightsOf(context, style),
        });
        for (const side of [-1, 1])
            boothFacing(
                context,
                style,
                frame.point(along, lane.lane + side * (reach + 1.6)),
                frame.point(along, lane.lane),
                'dark',
            );
        stallRows(context, style, lane);
        festoonLane(context, style, lane, 4.2);
        plantPark(context, lane.park, { lanes: lane.ways, spurs: 0 });
    },
});

/**
 * A fun house: a screaming face as big as a house with a clown painted over it, its mouth the way in and its throat a
 * black passage that goes nowhere, a line of sideshow banners beside it, festoons and a booth.
 */
const funHouse = (style: FairStyle): Archetype => ({
    zone: style.zone,
    label: 'Fun house',
    weight: 1.2,
    build: (context) => {
        const { size, random } = context;
        const stripe = fairPaint(context, style.stripes);
        const { hub, park } = centrePiece(context, { width: 7.6, front: 1.2, back: 3.6 }, (placement) =>
            addPaintedFace(context, placement, { stripe, lights: lightsOf(context, style) }),
        );
        const length = random.range(5, 8);
        faceTheHub(context, hub, { width: length + 0.4, front: 0.4, back: 0.4 }, (placement) =>
            addBannerLine(context, placement, length, lightsOf(context, style)),
        );
        festoonRing(context, style, [size / 2, size / 2], { radius: 6.9, height: 3.8 });
        boothAtCorner(context, style, hub);
        plantPark(context, park);
    },
});

/**
 * A freak show: a big top with its door flap open on the dark, a line of banners painted with the ones
 * inside (too tall, too many eyes, two heads), and a booth to pay at.
 */
const freakShow = (style: FairStyle): Archetype => ({
    zone: style.zone,
    label: 'Freak show',
    weight: 1.1,
    build: (context) => {
        const { size, random } = context;
        const radius = random.range(3, 3.6);
        const canvas = random.pick([
            ['fairCanvasRed', 'fairCanvas'],
            ['fairCanvasBlue', 'fairCanvasRed'],
        ] as const);
        const { hub, park } = centrePiece(context, { width: radius * 2, front: radius, back: radius }, (placement) =>
            addCircusTent(context, placement, radius, { canvas }),
        );
        for (let line = random.integer(1, 2); line > 0; line--) {
            const length = random.range(4.5, 7);
            faceTheHub(context, hub, { width: length + 0.4, front: 0.4, back: 0.4 }, (placement) =>
                addBannerLine(context, placement, length, lightsOf(context, style)),
            );
        }
        festoonRing(context, style, [size / 2, size / 2], { radius: 6.9, height: 3.8 });
        boothAtCorner(context, style, hub);
        plantPark(context, park);
    },
});

/**
 * A waltzer: tubs spun every way on a round deck of tread plate under a great arch of steel hung with
 * spotlamps, its lamps chasing round the arch, a booth and somewhere to sit and watch.
 */
const waltzer = (style: FairStyle): Archetype => ({
    zone: style.zone,
    label: 'Waltzer',
    weight: 1.6,
    build: (context) => {
        const { size, random } = context;
        const centre: Vec2 = [size / 2 + random.range(-0.6, 0.6), size / 2 + random.range(-0.6, 0.6)];
        const radius = random.range(4, 4.6);
        context.flatten(rectAround(centre, radius + 1.5));
        context.placement.reserve(rectAround(centre, radius + 0.7));
        addWaltzer(context, centre, radius, {
            stripe: fairPaint(context, style.stripes),
            lights: lightsOf(context, style),
        });
        const park = layPark(context, centre, { plaza: radius + 1.5 });
        railOffRide(context, park, radius + 1.1);
        festoonRing(context, style, centre, { radius: 7, height: 3.6 });
        boothAtCorner(context, style, centre);
        plantPark(context, park);
    },
});

/** The rides of a fair still running at night, out under the sky, with an old town's windows round it. */
export const nightFairArchetypes = {
    nightMidway: { ...midway(nightFair), weight: 2.6 },
    nightCarousel: carouselSquare(nightFair),
    nightWheel: bigWheel(nightFair),
    nightDodgems: { ...dodgems(nightFair), weight: 1.6 },
    nightSwings: { ...chairSwing(nightFair), weight: 1.2 },
    nightTeaCups: { ...teaCups(nightFair), weight: 1 },
    nightSideshow: { ...sideshowAlley(nightFair), weight: 1.6 },
    nightHelterSkelter: helterSkelter(nightFair),
    nightGhostTrain: { ...ghostTrain(nightFair), weight: 1.1 },
    nightHauntedHouse: { ...hauntedHouse(nightFair), weight: 0.9 },
    nightMirrors: { ...mirrorHall(nightFair), weight: 0.9 },
    carnivalGate: carnivalGate(nightFair),
    funHouse: funHouse(nightFair),
    freakShow: freakShow(nightFair),
    waltzer: waltzer(nightFair),
    nightGreatWheel: greatWheel(nightFair),
    nightHelterClimb: helterClimb(nightFair),
    nightCoasterYard: coasterYard(nightFair),
    nightBigTop: bigTop(nightFair),
    nightMirrorMaze: mirrorMaze(nightFair),
    nightDarkRide: darkRide(nightFair),
} satisfies Record<string, Archetype>;

/**
 * The same rides in a hall under a roof lost overhead, lit by themselves and by spotlights on a truss. A room
 * whose ride fills its middle takes no stairs, since the stair tower would stand in the ride.
 */
export const fairHallArchetypes = {
    hallMidway: { ...underTheRoof(midway(hallFair)), weight: 2.2 },
    hallCarousel: { ...underTheRoof(carouselSquare(hallFair)), takesStairs: false },
    hallWheel: { ...underTheRoof(bigWheel(hallFair)), weight: 1.4, takesStairs: false },
    hallDodgems: { ...underTheRoof(dodgems(hallFair)), weight: 2, takesStairs: false },
    hallSwings: { ...underTheRoof(chairSwing(hallFair)), weight: 1.2, takesStairs: false },
    hallTeaCups: { ...underTheRoof(teaCups(hallFair)), weight: 1, takesStairs: false },
    hallSideshow: { ...underTheRoof(sideshowAlley(hallFair)), weight: 1.4 },
    hallHelterSkelter: { ...underTheRoof(helterSkelter(hallFair)), weight: 1.2, takesStairs: false },
    hallGhostTrain: { ...underTheRoof(ghostTrain(hallFair)), weight: 1, takesStairs: false },
    hallGate: { ...underTheRoof(carnivalGate(hallFair)), weight: 0.8, takesStairs: false },
    hallFunHouse: { ...underTheRoof(funHouse(hallFair)), weight: 1, takesStairs: false },
    hallFreakShow: { ...underTheRoof(freakShow(hallFair)), weight: 1, takesStairs: false },
    hallWaltzer: { ...underTheRoof(waltzer(hallFair)), weight: 2, takesStairs: false },
    hallMirrorMaze: { ...underTheRoof(mirrorMaze(hallFair)), weight: 1.8 },
    hallDarkRide: { ...underTheRoof(darkRide(hallFair)), weight: 1.6 },
} satisfies Record<string, Archetype>;
