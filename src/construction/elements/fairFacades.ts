/**
 * What closes a fair off: never a street, but the backs and flanks of the fair itself. Booths' backs of
 * painted boards, the striped flanks of big tops, the timber trestle of a scenic railway, a ghost train's
 * black front and painted scenery; and over an opening, the way into whatever stands beyond.
 */
import type { MaterialKey } from '../../materials/materialCatalog';
import { hash } from '../../shared/random';
import type { Vec2, Vec3 } from '../../types/geometry';
import {
    addGlyphRow,
    bulbFringe,
    type FairLights,
    type FairStripe,
    fairStripes,
    rustStripes,
} from '../props/fairProps';
import { drawIvy } from './facadeIvy';
import type { Bay, FacadeBuilder, FacadeSite } from './facadeSite';

/** How a fair's sides are kept: lit at night, rusted in the overgrown park. */
const keeping = ({ context }: FacadeSite): { lights: FairLights; stripes: readonly FairStripe[]; rusted: boolean } => {
    const { zone } = context.info.record;
    const rusted = zone === 'ghostPark';
    // One beat for every lamp along the sides, so they all cost one draw.
    return { lights: zone === 'nightFair' ? 'bulbs' : 'dark', stripes: rusted ? rustStripes : fairStripes, rusted };
};

/** The pair of paints every bay of a chunk's sides shares. */
const paintsOf = (site: FacadeSite): FairStripe => {
    const { worldSeed, coordinates } = site.context.info;
    const { stripes } = keeping(site);
    return stripes[hash(worldSeed, coordinates.x, coordinates.z, 'fair sides') % stripes.length];
};

/** A row of bulbs along `span` at height `y`, `out` from the wall. A lit row throws one light, where `glows`. */
const bulbRow = (site: FacadeSite, [from, to]: Vec2, y: number, out: number, glows = false): void => {
    const count = Math.max(2, Math.round((to - from) / 0.45));
    const points = Array.from(
        { length: count },
        (_, index): Vec3 => [from + ((index + 0.5) * (to - from)) / count, y, out],
    );
    const { lights } = keeping(site);
    bulbFringe(site.context, points, 0.04, lights, [(from + to) / 2, y - 0.2, out + 0.9], glows ? 6 : 0);
};

/** A pole with a pennant, from `foot` to `height`. */
const pennant = (site: FacadeSite, x: number, [foot, height]: Vec2, paint: MaterialKey): void => {
    const { mesh } = site;
    mesh.tube('oakBeam', [x, foot, 0.1], [x, height, 0.1], 0.035, 4);
    for (const facing of [1, -1])
        mesh.triangle(
            paint,
            facing > 0
                ? [
                      [x, height, 0.1],
                      [x, height - 0.45, 0.1],
                      [x + 0.7, height - 0.22, 0.1],
                  ]
                : [
                      [x, height, 0.1],
                      [x + 0.7, height - 0.22, 0.1],
                      [x, height - 0.45, 0.1],
                  ],
            [0, 0, facing],
        );
};

/** The backs of a row of booths: boards on a timber frame, a canvas gable over each. */
const boothBacks = (site: FacadeSite, { span, base, street }: Bay): number => {
    const { mesh, random } = site;
    const [from, to] = span;
    const eaves = street + random.range(2.7, 3.6);
    const [paint, trim] = paintsOf(site);
    const boards = random.pick(['fairBoards', 'fairBoards', 'fairTin'] as const);
    site.slab(boards, { span, heights: [base - 0.3, eaves] }, [0, 0.08]);
    for (let x = from + 0.1; x < to; x += 1.1)
        mesh.box('oakBeam', [x - 0.05, base - 0.3, 0.08], [x + 0.05, eaves, 0.16]);
    mesh.box('oakBeam', [from, eaves - 0.12, 0.08], [to, eaves, 0.2]);
    mesh.tube('oakBeam', [from + 0.15, street + 0.2, 0.19], [to - 0.15, eaves - 0.3, 0.19], 0.045, 4);
    const middle = (from + to) / 2;
    const peak = eaves + random.range(0.9, 1.7);
    site.shape(
        random.chance(0.5) ? paint : trim,
        [
            [from, eaves],
            [to, eaves],
            [middle, peak],
        ],
        [0, 0.1],
    );
    mesh.tube(trim, [from, eaves, 0.13], [middle, peak, 0.13], 0.05, 4);
    mesh.tube(trim, [middle, peak, 0.13], [to, eaves, 0.13], 0.05, 4);
    if (random.chance(0.6)) pennant(site, middle, [peak - 0.1, peak + 1.2], paint);
    if (random.chance(0.5)) bulbRow(site, span, eaves + 0.05, 0.24);
    return 0.2;
};

/** The flank of a big top: a striped wall, the roof climbing in stripes to a king pole and its flag. */
const bigTopFlank = (site: FacadeSite, { span, base, street }: Bay): number => {
    const { mesh, random } = site;
    const [from, to] = span;
    const [first, second] = site.context.random.chance(0.5)
        ? (['fairCanvasRed', 'fairCanvas'] as const)
        : (['fairCanvasBlue', 'fairCanvas'] as const);
    const eaves = street + random.range(2.8, 3.4);
    const peak: Vec3 = [(from + to) / 2, eaves + random.range(2.8, 4.6), 0.05];
    const stripes = Math.max(3, Math.round((to - from) / 0.75));
    const width = (to - from) / stripes;
    for (let stripe = 0; stripe < stripes; stripe++) {
        const [a, b] = [from + stripe * width, from + (stripe + 1) * width];
        const cloth = stripe % 2 ? first : second;
        site.slab(cloth, { span: [a, b], heights: [base - 0.2, eaves] }, [0, 0.1 + (stripe % 2) * 0.04]);
        mesh.triangle(cloth, [[a, eaves, 0.2], [b, eaves, 0.2], peak], [0, 0, 1]);
        // The valance's scallop under the eaves.
        mesh.triangle(
            stripe % 2 ? second : first,
            [
                [a, eaves, 0.23],
                [(a + b) / 2, eaves - 0.38, 0.23],
                [b, eaves, 0.23],
            ],
            [0, 0, 1],
        );
    }
    mesh.tube('oakBeam', [from, eaves, 0.23], [to, eaves, 0.23], 0.04, 4);
    pennant(site, peak[0], [peak[1] - 0.3, peak[1] + 1.1], paintsOf(site)[0]);
    bulbRow(site, span, eaves + 0.06, 0.27);
    return 0.27;
};

/** A scenic railway's trestle: white timber bents braced crosswise, the track riding over them, now and then a car. */
const trestle = (site: FacadeSite, { span, base, street }: Bay): number => {
    const { mesh, random } = site;
    const [from, to] = span;
    const { rusted } = keeping(site);
    const timber: MaterialKey = rusted ? 'deadwood' : random.pick(['fairCream', 'fairCream', 'oakBeam'] as const);
    site.slab('fairSoot', { span, heights: [base - 0.3, street + 1.2] }, [0, 0.04]);
    const { origin } = site.context;
    const { coordinates } = site.context.info;
    // The track's height runs on with the wall, so each bay takes up where the last left off.
    const height = (x: number) =>
        5.6 + 2.2 * Math.sin((x + origin[0] + origin[1]) / 2.6) + 0.8 * Math.sin((x + coordinates.z * 5) / 1.3);
    const bents = Math.max(2, Math.round((to - from) / 1.4));
    const xs = Array.from({ length: bents + 1 }, (_, index) => from + ((to - from) * index) / bents);
    for (const [index, x] of xs.entries()) {
        const top = street + height(x);
        mesh.tube(timber, [x, base - 0.3, 0.14], [x, top, 0.14], 0.07, 4);
        if (index === bents) continue;

        const [next, over] = [xs[index + 1], street + height(xs[index + 1])];
        for (let low = street + 0.6; low + 1.4 < Math.min(top, over); low += 1.5) {
            mesh.tube(timber, [x, low, 0.12], [next, low + 1.4, 0.12], 0.028, 3);
            mesh.tube(timber, [next, low, 0.12], [x, low + 1.4, 0.12], 0.028, 3);
            mesh.tube(timber, [x, low + 1.4, 0.14], [next, low + 1.4, 0.14], 0.035, 3);
        }
        for (const lift of [0.05, 0.5]) mesh.tube('metalRust', [x, top + lift, 0.2], [next, over + lift, 0.2], 0.05, 4);
        mesh.tube(timber, [x, top + 0.5, 0.2], [x, top, 0.2], 0.03, 3);
    }
    if (random.chance(0.3)) {
        const x = (from + to) / 2;
        const [paint, trim] = paintsOf(site);
        const seat = street + height(x) + 0.55;
        mesh.roundedBox(paint, [x - 0.65, seat, 0.02], [x + 0.65, seat + 0.55, 0.45], 0.12, 1);
        mesh.box(trim, [x - 0.65, seat + 0.2, 0.45], [x + 0.65, seat + 0.3, 0.47]);
    }
    return 0.2;
};

/** A ghost train's front: black boards up to a jagged parapet, a skull grinning from it and ghosts painted by. */
const ghostFront = (site: FacadeSite, { span, base, street }: Bay): number => {
    const { mesh, random } = site;
    const [from, to] = span;
    const top = street + random.range(3.8, 4.8);
    site.slab('fairLacquer', { span, heights: [base - 0.3, top] }, [0, 0.08]);
    for (let x = from; x < to - 0.3; x += 0.8)
        site.shape(
            'fairSoot',
            [
                [x, top],
                [Math.min(to, x + 0.8), top],
                [x + 0.4, top + random.range(0.4, 1.4)],
            ],
            [0, 0.08],
        );
    const middle = (from + to) / 2;
    const skull = street + 2.7;
    mesh.ellipsoid('fairBone', [middle, skull, 0.09], [0.85, 0.8, 0.12], [0, 1, 0], 0, 10);
    for (const side of [-1, 1])
        mesh.ellipsoid('fairSoot', [middle + side * 0.3, skull + 0.1, 0.19], [0.2, 0.24, 0.04], [0, 1, 0], 0, 8);
    for (let tooth = -3; tooth <= 3; tooth++)
        mesh.box(
            'fairBone',
            [middle + tooth * 0.16 - 0.06, skull - 1, 0.08],
            [middle + tooth * 0.16 + 0.06, skull - 0.66, 0.16],
        );
    for (const x of [from + 0.55, to - 0.55]) {
        const height = street + random.range(1, 1.7);
        mesh.ellipsoid('fairBone', [x, height + 0.5, 0.09], [0.3, 0.42, 0.05], [0, 1, 0], 0, 8);
        site.shape(
            'fairBone',
            [
                [x - 0.3, height + 0.45],
                [x + 0.3, height + 0.45],
                [x + random.range(-0.2, 0.2), height - 0.5],
            ],
            [0.08, 0.12],
        );
        for (const eye of [-0.11, 0.11]) mesh.sphere('fairSoot', [x + eye, height + 0.62, 0.15], 0.05, 5);
    }
    addGlyphRow(site.context, [middle, top - 0.4, 0.13], [Math.min(3.2, to - from - 0.6), 0.5], 'dark');
    return 0.2;
};

/** Painted scenery in a frame: a range of mountains under a sun or a moon, bulbs round the top of it. */
const scenery = (site: FacadeSite, { span, base, street }: Bay): number => {
    const { mesh, random } = site;
    const [from, to] = span;
    const top = street + random.range(3.6, 4.6);
    const { rusted } = keeping(site);
    const sky: MaterialKey = rusted ? 'metalRust' : random.pick(['fairBlue', 'fairPlum', 'fairTeal'] as const);
    site.slab(sky, { span, heights: [base - 0.3, top] }, [0, 0.06]);
    const sun: MaterialKey = random.chance(0.5) ? 'fairYellow' : 'fairCream';
    mesh.ellipsoid(
        sun,
        [from + (to - from) * random.range(0.2, 0.8), top - 1, 0.07],
        [0.55, 0.55, 0.03],
        [0, 1, 0],
        0,
        12,
    );
    for (const [paint, lift, depth] of [
        ['fairTeal', 2.6, 0.1],
        ['fairGreen', 1.6, 0.13],
    ] as const) {
        for (let x = from; x < to - 0.2; ) {
            const wide = Math.min(to - x, random.range(1.4, 2.8));
            const peak: Vec2 = [x + wide * random.range(0.3, 0.7), street + lift * random.range(0.55, 1)];
            site.shape(rusted ? 'deadwood' : paint, [[x, base], [x + wide, base], peak], [0, depth]);
            x += wide * 0.75;
        }
    }
    for (const x of [from + 0.06, to - 0.06]) mesh.box('gold', [x - 0.06, base - 0.2, 0], [x + 0.06, top, 0.18]);
    mesh.box('gold', [from, top, 0], [to, top + 0.14, 0.2]);
    bulbRow(site, span, top + 0.22, 0.2);
    return 0.2;
};

/** Striped pylons either side of the way through, a gilt ball and a flag on each. */
const gatePylons = (
    site: FacadeSite,
    [from, to]: Vec2,
    [left, right]: Vec2,
    { street, head, paints }: { street: number; head: number; paints: FairStripe },
): void => {
    const { mesh } = site;
    const [paint, trim] = paints;
    for (const [x, side] of [
        [left, -1],
        [right, 1],
    ] as const) {
        const centre = Math.min(to - 0.24, Math.max(from + 0.24, x + side * 0.65));
        for (let band = 0; band * 0.55 < head + 1.2 - street; band++) {
            const low = street + band * 0.55;
            mesh.box(band % 2 ? paint : trim, [centre - 0.22, low, 0], [centre + 0.22, low + 0.55, 0.34]);
        }
        mesh.sphere('gold', [centre, head + 2, 0.18], 0.2, 8);
        pennant(site, centre, [head + 2.1, head + 3.4], paint);
    }
};

/** A gable over the gate, striped from its peak, as high as the wall lets it. */
const gateGable = (site: FacadeSite, [from, to]: Vec2, foot: number, head: number, flag: MaterialKey): void => {
    const { mesh, random } = site;
    const peak = Math.max(head + 2.6, Math.min(site.top + 1.5, head + random.range(3.4, 5)));
    const stripes = Math.max(4, Math.round((to - from) / 0.8));
    for (let stripe = 0; stripe < stripes; stripe++) {
        const [a, b] = [from + ((to - from) * stripe) / stripes, from + ((to - from) * (stripe + 1)) / stripes];
        mesh.triangle(
            stripe % 2 ? 'fairCanvasRed' : 'fairCanvas',
            [
                [a, foot + 0.15, 0.09],
                [b, foot + 0.15, 0.09],
                [(from + to) / 2, peak, 0.09],
            ],
            [0, 0, 1],
        );
    }
    pennant(site, (from + to) / 2, [peak - 0.2, peak + 1.3], flag);
};

/**
 * The way through: striped pylons either side of the opening, a canvas pelmet over it, a painted board of
 * glyphs and bulbs; and over it all, where a hall stands beyond, its gable and flags.
 */
const gateway = (site: FacadeSite, { span, base, street, passage }: Bay): number => {
    const { mesh } = site;
    if (!passage) return 0;

    const [left, right] = passage.span;
    const head = passage.heights[1];
    const [paint, trim] = paintsOf(site);
    const middle = (left + right) / 2;
    site.slab('fairBoards', { span, heights: [base - 0.3, head + 1.5] }, [0, 0.05]);
    gatePylons(site, span, passage.span, { street, head, paints: [paint, trim] });
    // The pelmet of canvas scallops over the way in.
    const scallops = Math.max(3, Math.round((right - left) / 0.6));
    const step = (right - left) / scallops;
    for (let index = 0; index < scallops; index++) {
        const x = left + index * step;
        site.mesh.triangle(
            index % 2 ? 'fairCanvas' : 'fairCanvasRed',
            [
                [x, head + 0.62, 0.3],
                [x + step / 2, head + 0.06, 0.3],
                [x + step, head + 0.62, 0.3],
            ],
            [0, 0, 1],
        );
    }
    mesh.box('gold', [left - 0.2, head + 0.6, 0.05], [right + 0.2, head + 0.72, 0.36]);
    const board: Vec2 = [head + 0.72, head + 1.5];
    mesh.box('fairSoot', [left, board[0], 0.05], [right, board[1], 0.18]);
    const { lights } = keeping(site);
    addGlyphRow(site.context, [middle, (board[0] + board[1]) / 2, 0.21], [right - left - 0.4, 0.5], lights);
    bulbRow(site, [left - 0.2, right + 0.2], board[1] + 0.1, 0.22, true);
    gateGable(site, span, board[1], head, trim);
    return 0.36;
};

export const fairFacade: FacadeBuilder = {
    bayWidths: [3, 5.2],
    gatewayReach: 1.2,
    drawBay: (site, bay) => {
        if (bay.passage) return gateway(site, bay);

        const draw = site.random.weighted({ booths: 3, bigTop: 2.5, trestle: 2, ghost: 1, scenery: 1.5 });
        const face = { booths: boothBacks, bigTop: bigTopFlank, trestle, ghost: ghostFront, scenery }[draw](site, bay);
        // In the park left to grow over, ivy has taken some of them.
        if (keeping(site).rusted && site.random.chance(0.3)) drawIvy(site, bay, face);
        return face;
    },
};
