import type { ChunkContext } from '../../construction/ChunkContext';
import { addBulbTruss, addCanvasRoof, addFlatBracing, canvases } from '../../construction/elements/fairStructures';
import { addLightCone } from '../../construction/elements/lightVolumes';
import { addBannerLine, addMarqueeGate, addPaintedFace, addWaltzer } from '../../construction/props/carnivalProps';
import {
    addCircusTent,
    addFestoon,
    addPopcornCart,
    addTicketBooth,
    fairStripes,
} from '../../construction/props/fairProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Mood } from '../../types/moods';
import { type Side, sides } from '../../types/world';
import { moodOf } from '../moods';
import type { Archetype } from './archetype';
import {
    bigWheel,
    carouselSquare,
    centrePiece,
    chairSwing,
    dodgems,
    type FairStyle,
    faceTheHub,
    festoonPole,
    ghostTrain,
    glyphBoard,
    hauntedHouse,
    helterSkelter,
    laneOf,
    lightsOf,
    litter,
    midway,
    mirrorHall,
    seating,
    sideshowAlley,
    stallRow,
    stringFestoons,
    teaCups,
} from './fair';
import { layPark, plantPark, railOffRide } from './fairPark';
import { bigTop, coasterYard, darkRide, greatWheel, helterClimb, mirrorMaze } from './fairWonders';
import { axisFrame, preferredAxis, randomTurns, turnsToward } from './recipes';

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

/** Festoons strung between `count` poles set about the room at random, lit as the fair has it. */
const scatteredFestoons = (context: ChunkContext, style: FairStyle, count: number): void => {
    const { random, size } = context;
    const paint = random.pick(style.stripes)[0];
    const poles: (Vec3 | undefined)[] = [];
    for (let pole = count; pole > 0; pole--)
        poles.push(festoonPole(context, [random.range(2, size - 2), random.range(2, size - 2)], 3.8, paint));
    stringFestoons(context, style, poles);
};

/** A ticket booth on a free spot, turned to face `hub`, if the ground there is free. */
const boothFacing = (context: ChunkContext, style: FairStyle, position: Vec2, hub: Vec2): void => {
    if (!context.placement.claim(rectAround(position, 0.95))) return;

    addTicketBooth(
        context,
        { position, turns: turnsToward([hub[0] - position[0], hub[1] - position[1]]) },
        context.random.pick(style.stripes),
        lightsOf(context, style),
    );
};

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
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const lane = size / 2 + random.range(-0.8, 0.8);
        const hub = frame.point(size / 2, lane);
        const span = random.range(3.6, 4.4);
        const reach = span / 2 + 0.45;
        // The pillars stand before the trails are laid, to one side of where the trails meet.
        const along = size / 2 + random.pick([-2.5, 2.5]);
        const pillars = [frame.point(along, lane - reach), frame.point(along, lane + reach)];
        for (const pillar of pillars) context.placement.reserve(rectAround(pillar, 0.6));
        const park = layPark(context, hub);
        context.placement.reserve(frame.rect([0, size], [lane - 1.6, lane + 1.6]));
        context.flatten(frame.rect([0, size], [lane - 4.6, lane + 4.6]));
        addMarqueeGate(context, { position: frame.point(along, lane), turns: frame.facingAlong(1) }, span, {
            stripe: random.pick(style.stripes),
            lights: lightsOf(context, style),
        });
        for (const side of [-1, 1])
            boothFacing(
                context,
                style,
                frame.point(along + random.pick([-1.6, 1.6]), lane + side * (reach + 1.4)),
                hub,
            );
        for (const sign of [-1, 1] as const) stallRow(context, style, frame, lane + sign * 3.35, sign > 0 ? -1 : 1);
        const paint = random.pick(style.stripes)[0];
        const poles: (Vec3 | undefined)[] = [];
        for (let along = 2; along < size - 1; along += random.range(3.6, 4.6))
            poles.push(festoonPole(context, frame.point(along, lane + (poles.length % 2 ? 1.8 : -1.8)), 4.2, paint));
        stringFestoons(context, style, poles);
        litter(context, random.integer(1, 4));
        plantPark(context, park, { lanes: [laneOf(frame, size, lane)], spurs: 0 });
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
        const stripe = random.pick(style.stripes);
        const { hub, park } = centrePiece(context, { width: 7.6, front: 1.2, back: 3.6 }, (placement) =>
            addPaintedFace(context, placement, { stripe, lights: lightsOf(context, style) }),
        );
        const length = random.range(5, 8);
        faceTheHub(context, hub, { width: length + 0.4, front: 0.4, back: 0.4 }, (placement) =>
            addBannerLine(context, placement, length, lightsOf(context, style)),
        );
        glyphBoard(context, style, hub, 0.5);
        scatteredFestoons(context, style, random.integer(2, 4));
        boothFacing(context, style, [random.range(2, size - 2), random.range(2, size - 2)], hub);
        litter(context, random.integer(1, 4));
        plantPark(context, park);
    },
});

/**
 * A freak show: a big top with its door flap open on the dark, a line of banners painted with the ones
 * inside (too tall, too many eyes, two heads), a booth to pay at and a popcorn cart.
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
        boothFacing(context, style, [random.range(2.5, size - 2.5), random.range(2.5, size - 2.5)], hub);
        const cart: Vec2 = [random.range(2.5, size - 2.5), random.range(2.5, size - 2.5)];
        if (context.placement.claim(rectAround(cart, 1.1, 0.9)))
            addPopcornCart(
                context,
                { position: cart, turns: randomTurns(random) },
                { stripe: random.pick(style.stripes), lights: lightsOf(context, style) },
            );
        scatteredFestoons(context, style, random.integer(2, 4));
        litter(context, random.integer(1, 4));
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
        addWaltzer(context, centre, radius, { stripe: random.pick(style.stripes), lights: lightsOf(context, style) });
        const park = layPark(context, centre, { plaza: radius + 1.5 });
        railOffRide(context, park, radius + 1.1);
        boothFacing(context, style, [random.range(2, size - 2), random.range(2, size - 2)], centre);
        glyphBoard(context, style, centre, 0.5);
        const tie: Vec3 = [centre[0], 3.4 + context.groundHeight(centre), centre[1]];
        for (let pole = random.integer(2, 4); pole > 0; pole--) {
            const angle = random.range(0, Math.PI * 2);
            const reach = random.range(6.4, 7.2);
            const top = festoonPole(
                context,
                [centre[0] + Math.cos(angle) * reach, centre[1] + Math.sin(angle) * reach],
                3.6,
                random.pick(style.stripes)[1],
            );
            if (top)
                addFestoon(
                    context,
                    top,
                    [tie[0] + Math.cos(angle) * 2, tie[1], tie[2] + Math.sin(angle) * 2],
                    0.4,
                    lightsOf(context, style),
                );
        }
        for (let each = random.integer(1, 3); each > 0; each--)
            seating(context, [random.range(2, size - 2), random.range(2, size - 2)]);
        litter(context, random.integer(1, 3));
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
