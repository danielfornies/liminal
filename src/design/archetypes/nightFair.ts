import type { ChunkContext } from '../../construction/ChunkContext';
import { addLightCone } from '../../construction/elements/lightVolumes';
import { addBannerLine, addClownHead, addMarqueeGate, addWaltzer } from '../../construction/props/carnivalProps';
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

/** The same fair indoors, in a hall whose roof is lost in the dark overhead. */
const hallFair: FairStyle = { ...nightFair, zone: 'fairHall' };

/** The coloured air a spotlight over a neon ride may throw. */
const spotNeons = ['spotMagenta', 'spotCyan'] as const satisfies readonly MaterialKey[];

/** How high the truss of spotlights hangs over a ride in the fair under the roof, in metres. */
const trussHeight = 12;

/**
 * A room of the fair under the roof: a truss hung across it far overhead, two spotlights on it throwing
 * cones of coloured air down on the ride below, warm over a carnival.
 */
const underTheRoof = (archetype: Archetype): Archetype => ({
    ...archetype,
    build: (context) => {
        archetype.build(context);
        const { mesh, random, size } = context;
        const lights = lightsOf(context, hallFair);
        if (lights === 'dark') return;

        const across = random.chance(0.5);
        const at = (along: number, offset: number): Vec3 =>
            across ? [along, trussHeight, size / 2 + offset] : [size / 2 + offset, trussHeight, along];
        mesh.tube('metalDark', at(0.4, 0), at(size - 0.4, 0), 0.12, 6);
        for (const offset of [-3.2, 3.2]) {
            const apex = at(size / 2 + offset, 0);
            mesh.cylinder('metalDark', [apex[0], apex[2]], 0.28, [apex[1] - 0.55, apex[1] - 0.1], { segments: 10 });
            const material = lights === 'neon' ? random.pick(spotNeons) : 'spotAmber';
            addLightCone(context, [apex[0], apex[1] - 0.6, apex[2]], 2.8, { material, topRadius: 0.24, candela: 14 });
        }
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
 * A fun house: a clown's head as big as a house, its mouth the way in and its throat a black passage that
 * goes nowhere, a line of sideshow banners beside it, festoons and a booth.
 */
const funHouse = (style: FairStyle): Archetype => ({
    zone: style.zone,
    label: 'Fun house',
    weight: 1.2,
    build: (context) => {
        const { size, random } = context;
        const stripe = random.pick(style.stripes);
        const { hub, park } = centrePiece(context, { width: 7.6, front: 1.2, back: 3.6 }, (placement) =>
            addClownHead(context, placement, { stripe, lights: lightsOf(context, style) }),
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
} satisfies Record<string, Archetype>;
