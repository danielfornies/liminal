import type { AxisFrame } from '../../design/archetypes/recipes';
import { concourseRunsOn, mallConfig } from '../../design/mallHalls';
import type { WearState } from '../../design/wear';
import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp, middleOfSpan } from '../../shared/math';
import type { SeededRandom } from '../../shared/random';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { type Side, turnsFromWall } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { openSpanOf } from '../edgeFrame';
import type { BoxFace, MeshBatcher } from '../MeshBatcher';
import { addMannequin } from '../props/homeProps';
import { addShatteredGlass, addStruckPane } from '../props/shatteredGlass';
import { wallFrame } from './levels';
import { addGlow, behaviorOf, type FixtureState } from './lighting';

/**
 * What the concourse of a shopping mall is built of: shopfronts standing out from the walls of it on two storeys, a gallery before the upper
 * ones, and a roof of glass over the floor between. Every room of the concourse builds its own length, and it all runs on into the next.
 */

const size = worldConfig.chunkSize;

/** How far out from the walls the shopfronts stand and the galleries reach, how high the galleries are and what hangs under them, and the roof. */
export const mallHall = {
    front: 1.3,
    gallery: 4.4,
    storey: 4.5,
    soffit: 4.06,
    head: 3,
    rise: 2,
} as const;

/** What a mall is done out in, by its finish. */
type MallLook = {
    band: MaterialKey;
    fascia: MaterialKey;
    trim: MaterialKey;
    rail: MaterialKey;
    pier: MaterialKey;
    shops: readonly MaterialKey[];
};

const looks: readonly MallLook[] = [
    {
        band: 'mallBand',
        fascia: 'paintCream',
        trim: 'mallTeak',
        rail: 'mallTeak',
        pier: 'plaster',
        shops: ['mallPeach', 'paintCream', 'mallTeak', 'mallSeaGreen', 'darkPaint', 'mallMustard'],
    },
    {
        band: 'mallBand',
        fascia: 'mallTeak',
        trim: 'brass',
        rail: 'brass',
        pier: 'mallTeak',
        shops: ['mallMustard', 'mallTeak', 'paintCream', 'terracotta', 'darkPaint'],
    },
    {
        band: 'mallBandGreen',
        fascia: 'plaster',
        trim: 'mallSeaGreen',
        rail: 'chrome',
        pier: 'plaster',
        shops: ['mallPeach', 'mallMauve', 'mallSeaGreen', 'paintCream', 'darkPaint'],
    },
];

export const mallLookOf = ({ info }: ChunkContext): MallLook => looks[info.record.finish ?? 0] ?? looks[0];

/** Draws a block against a wall: so far along it, so high, and so far out. */
type Blocks = (material: MaterialKey, along: Vec2, up: Vec2, out: Vec2, hidden?: readonly BoxFace[]) => void;

const blocksOn =
    (mesh: MeshBatcher, rect: (along: Vec2, out: Vec2) => Rect): Blocks =>
    (material, along, [low, high], out, hidden) => {
        const { x0, z0, x1, z1 } = rect(along, out);
        mesh.box(material, [x0, low, z0], [x1, high, z1], hidden);
    };

/**
 * A grille let down: bars across it and links down it, and a rail along its foot. `at` is a place on it, so far along and so high. One that is
 * `bent` has been pushed in near its foot by somebody who wanted to be on the other side.
 */
export const drawGrille = (
    mesh: MeshBatcher,
    at: (along: number, up: number) => Vec3,
    [from, to]: Vec2,
    [low, high]: Vec2,
    material: MaterialKey = 'metalPaint',
): void => {
    const bars = Math.round((high - low) / 0.15);
    for (let bar = 1; bar < bars; bar++) {
        const y = lerp(low, high, bar / bars);
        mesh.tube(material, at(from, y), at(to, y), 0.006, 3);
    }
    const links = Math.max(2, Math.round((to - from) / 0.42));
    for (let link = 0; link <= links; link++) {
        const along = lerp(from, to, link / links);
        mesh.tube(material, at(along, low), at(along, high), link % links ? 0.005 : 0.022, 3);
    }
    mesh.tube('metalDark', at(from, low + 0.03), at(to, low + 0.03), 0.03, 6);
};

const frontKinds = ['window', 'grille', 'shutter', 'hoarding', 'smashed'] as const;
type FrontKind = (typeof frontKinds)[number];

/** What has become of the shops behind the fronts, by how far gone the place is. */
const fronts: Record<WearState, Record<FrontKind, number>> = {
    kept: { window: 5, grille: 2.2, shutter: 0.8, hoarding: 0.5, smashed: 0 },
    tired: { window: 3, grille: 4, shutter: 1.6, hoarding: 1.4, smashed: 0 },
    left: { window: 1.1, grille: 4, shutter: 2, hoarding: 2.4, smashed: 0.5 },
    wrecked: { window: 0.3, grille: 2.6, shutter: 1.8, hoarding: 1.6, smashed: 3 },
};

/** The odds that a shop with a window still has a light on at the back of it. */
const litOdds: Record<WearState, number> = { kept: 0.85, tired: 0.5, left: 0.22, wrecked: 0.06 };

/** Half how wide the piers between one shop and the next are. */
const pierHalf = 0.17;

/** From where to where along a wall of the concourse each shopfront is. */
const bays: readonly Vec2[] = mallConfig.entrance.fronts.map((middle, index, all) => [
    index ? (all[index - 1] + middle) / 2 : 0,
    index + 1 < all.length ? (middle + all[index + 1]) / 2 : size,
]);

type FrontSite = {
    context: ChunkContext;
    side: Side;
    draw: Blocks;
    look: MallLook;
    state: WearState;
    random: SeededRandom;
    /** How many more mannequins and lights the fronts of the room may have. */
    left: { dummies: number; lights: number };
};

/** One closed front: the recess of the shop behind it, and what is across the mouth of it. */
const drawClosedFront = (site: FrontSite, [from, to]: Vec2, base: number, isUpper: boolean): void => {
    const { context, side, draw, look, state, random, left } = site;
    const { mesh } = context;
    const wall = wallFrame(side);
    const { front } = mallHall;
    const head = base + (isUpper ? 2.6 : mallHall.head);
    const kind = random.weighted(fronts[state]);
    const paint = random.pick(look.shops);
    const at = (along: number, up: number, out = front - 0.05): Vec3 => {
        const [x, z] = wall.point(along, out);
        return [x, up, z];
    };
    if (kind === 'shutter') {
        draw('metalPaint', [from, to], [base, head], [front - 0.1, front - 0.06]);
        for (let rib = 0; rib < 16; rib++)
            draw(
                'metalPaint',
                [from, to],
                [base + 0.05 + rib * 0.18, base + 0.14 + rib * 0.18],
                [front - 0.06, front - 0.045],
                ['bottom'],
            );
        draw('metalDark', [from, to], [base, base + 0.06], [front - 0.11, front - 0.03]);
        return;
    }
    if (kind === 'hoarding') {
        const boards = Math.round((to - from) / 1.22);
        const colour = random.pick(['paintCream', 'paintCream', 'plasticWhite', 'mallGhost'] as const);
        draw(colour, [from, to], [base, head], [front - 0.1, front - 0.04]);
        for (let seam = 1; seam < boards; seam++) {
            const along = lerp(from, to, seam / boards);
            draw('metalDark', [along - 0.004, along + 0.004], [base, head], [front - 0.04, front - 0.037]);
        }
        // A door in it for whoever was going to do the work.
        if (!isUpper && random.chance(0.6)) {
            const along = lerp(from, to, (random.integer(0, boards - 1) + 0.5) / boards);
            draw(colour, [along - 0.42, along + 0.42], [base + 0.02, base + 2.05], [front - 0.04, front - 0.025]);
            draw('metalDark', [along + 0.3, along + 0.36], [base + 0.95, base + 1.1], [front - 0.025, front + 0.01]);
        }
        return;
    }
    // What can be seen of the shop: a strip of carpet, a wall across it, and the dark.
    const isLit = kind === 'window' && random.chance(litOdds[state]) && left.lights > 0;
    const ground = wall.rect([from, to], [0, front]);
    mesh.level(random.pick(['mallCarpet', 'mallCarpetWorn', 'laminate'] as const), ground, base + 0.02);
    mesh.level('darkPaint', ground, head, 'down');
    draw(isLit ? paint : 'darkPaint', [from, to], [base, head], [0.02, 0.05]);
    if (kind === 'grille') {
        drawGrille(mesh, at, [from + 0.02, to - 0.02], [base + 0.02, head]);
        return;
    }
    draw(paint, [from, to], [base, base + 0.34], [front - 0.14, front]);
    for (const along of [from + 0.03, middleOfSpan([from, to]), to - 0.03])
        draw('metalPaint', [along - 0.025, along + 0.025], [base + 0.34, head], [front - 0.1, front - 0.04]);
    const panes: Vec2[] = [
        [from + 0.05, middleOfSpan([from, to]) - 0.02],
        [middleOfSpan([from, to]) + 0.02, to - 0.05],
    ];
    for (const pane of panes) {
        const isGone = kind === 'smashed' && random.chance(0.7);
        if (!isGone) {
            draw('glass', pane, [base + 0.34, head], [front - 0.076, front - 0.064], ['top', 'bottom']);
            continue;
        }
        const half = (pane[1] - pane[0]) / 2;
        mesh.withFrame({ position: wall.point(middleOfSpan(pane), front - 0.07), turns: turnsFromWall[side] }, () =>
            addStruckPane(
                context,
                { across: [-half, half], up: [base + 0.36, head - 0.02], out: 0, state: 'broken' },
                random,
            ),
        );
        if (!isUpper) addShatteredGlass(context, wall.point(middleOfSpan(pane), front + 0.55), random);
    }
    if (isLit) {
        left.lights--;
        const middle = middleOfSpan([from, to]);
        draw('tube', [middle - 0.6, middle + 0.6], [head - 0.07, head - 0.04], [0.5, 0.56]);
        context.addLight(at(middle, head - 0.5, 0.75), {
            color: 0xfff0d8,
            candela: isUpper ? 4 : 6,
            behavior: steadyLight,
        });
    }
    if (isUpper || !random.chance(0.75)) return;

    // What the window was dressed with, and whoever is still in it.
    for (const along of panes.map(middleOfSpan)) {
        if (random.chance(0.35)) continue;

        const high = random.pick([0.14, 0.14, 0.34]);
        draw('plasticWhite', [along - 0.42, along + 0.42], [base + 0.02, base + high], [0.25, 0.95]);
        if (left.dummies <= 0 || random.chance(0.35)) continue;

        left.dummies--;
        context.withRandom(random, () =>
            addMannequin(context, {
                position: wall.point(along, 0.6),
                turns: turnsFromWall[side],
                elevation: base + high,
                pose: { yaw: random.range(-0.5, 0.5) },
            }),
        );
    }
};

/** The fascia over a front: a band of paint, and where a name was for years the paint it kept the light off, with the holes it was fixed by. */
const drawFascia = ({ draw, look, random }: FrontSite, [from, to]: Vec2, [low, high]: Vec2): void => {
    const { front } = mallHall;
    const paint = random.pick(look.shops);
    draw(paint, [from, to], [low, high], [front - 0.2, front + 0.02]);
    draw(look.trim, [from, to], [low - 0.05, low], [front - 0.14, front + 0.04]);
    if (!random.chance(0.75)) return;

    const middle = middleOfSpan([from, to]);
    const wide = random.range(0.9, 1.9);
    const up: Vec2 = [lerp(low, high, 0.28), lerp(low, high, 0.74)];
    // One patch for each letter there was, all of a height, and nothing to be read in them.
    const letters = random.integer(4, 9);
    for (let letter = 0; letter < letters; letter++) {
        const along = middle + ((letter + 0.5) / letters - 0.5) * wide * 2;
        const half = (wide / letters) * random.range(0.55, 0.82);
        draw('mallGhost', [along - half, along + half], up, [front + 0.02, front + 0.0225]);
        for (const y of up)
            draw('darkPaint', [along - 0.008, along + 0.008], [y - 0.05, y - 0.034], [front + 0.0225, front + 0.024]);
    }
};

/** The way in under a front whose shop stands open: cheeks either side of it, and the grille that came down here put up again. */
const drawEntrance = ({ context, side, draw, look }: FrontSite, [from, to]: Vec2, [start, end]: Vec2): void => {
    const { front, head } = mallHall;
    const wall = wallFrame(side);
    for (const [near, far] of [
        [from, start],
        [end, to],
    ]) {
        if (far - near < 0.04) continue;

        draw(look.trim, [near, far], [0, head], [0, front - 0.04]);
        for (const along of [near, far])
            context.addSegmentCollider(wall.point(along, 0), wall.point(along, front), 0.05, { bottom: 0, top: 4 });
        context.addSegmentCollider(wall.point(near, front - 0.06), wall.point(far, front - 0.06), 0.06, {
            bottom: 0,
            top: 4,
        });
    }
    draw('plaster', [start, end], [head, head + 0.05], [0, front - 0.1]);
    draw('metalDark', [start, end], [head - 0.16, head], [front - 0.34, front - 0.1]);
    draw('metalPaint', [start, end], [head - 0.22, head - 0.16], [front - 0.24, front - 0.2]);
};

/** What stands across the mouth of a place that sold things to eat: a counter, its hood, and over it the boards that said what, lit and bare. */
const drawCounter = (site: FrontSite, [from, to]: Vec2): void => {
    const { context, side, draw, look, state, random, left } = site;
    const { front, head } = mallHall;
    const wall = wallFrame(side);
    const paint = random.pick(look.shops);
    draw('whiteSubway', [from, to], [0, head], [0.02, 0.05]);
    context.mesh.level('darkPaint', wall.rect([from, to], [0, front]), head, 'down');
    draw(paint, [from, to], [0, 1.02], [front - 0.62, front - 0.04]);
    draw('chrome', [from, to], [1.02, 1.06], [front - 0.66, front]);
    draw('glass', [from + 0.2, to - 1.3], [1.06, 1.42], [front - 0.2, front - 0.19]);
    draw('metalPaint', [to - 1, to - 0.55], [1.06, 1.36], [front - 0.5, front - 0.14]);
    const isLit = random.chance(litOdds[state] * 0.9) && left.lights > 0;
    const boards = 4;
    for (let board = 0; board < boards; board++) {
        const [a, b] = [0, 1].map((end) => lerp(from + 0.1, to - 0.1, (board + end) / boards));
        const isOut = !isLit || random.chance(state === 'kept' ? 0.05 : 0.3);
        draw('metalDark', [a, b], [2.18, 2.86], [front - 0.5, front - 0.43]);
        draw(isOut ? 'paintCream' : 'hoardingLight', [a + 0.03, b - 0.03], [2.21, 2.83], [front - 0.43, front - 0.425]);
    }
    if (isLit) {
        left.lights--;
        const [x, z] = wall.point(middleOfSpan([from, to]), front + 0.3);
        context.addLight([x, 2.45, z], { color: 0xf1f5ff, candela: 8, behavior: steadyLight });
    }
    context.addRail(wall.point(from, front), wall.point(to, front), 0, 1.06);
};

/**
 * Builds the fronts along one side of the concourse, on both its storeys. A shop that can be gone into stands open where the edge of the room
 * does. In the food court the lower ones are `counters`.
 */
const raiseFronts = (site: FrontSite, counters: boolean): void => {
    const { context, side, draw, look } = site;
    const { front, storey, soffit, head } = mallHall;
    const { ceilingHeight, info, placement } = context;
    const wall = wallFrame(side);
    const way = openSpanOf(info.edges[side].shape);
    for (const [index, [a, b]] of bays.entries()) {
        const span: Vec2 = [index ? a + pierHalf : 0, index + 1 < bays.length ? b - pierHalf : size];
        const isWayIn = way && way[0] < b && way[1] > a;
        if (isWayIn) drawEntrance(site, span, way);
        else {
            if (counters) drawCounter(site, span);
            else drawClosedFront(site, span, 0, false);
            context.addSegmentCollider(wall.point(a, front - 0.05), wall.point(b, front - 0.05), 0.08, {
                bottom: 0,
                top: soffit,
            });
        }
        drawFascia(site, span, [head, soffit]);
        drawClosedFront(site, span, storey, true);
        drawFascia(site, span, [storey + 2.6, storey + 3.35]);
        if (index) draw(look.pier, [a - pierHalf, a + pierHalf], [0, ceilingHeight], [0, front + 0.06], ['bottom']);
    }
    draw('plaster', [0, size], [storey + 3.35, ceilingHeight], [front - 0.1, front]);
    placement.reserve(wall.rect([0, size], [0, front + 0.1]));
    if (way) placement.reserve(wall.rect([way[0] + 0.1, way[1] - 0.1], [front, front + 1.4]));
    context.mountOnWall(side, [0, size], [0, ceilingHeight]);
};

/** Glass on posts with a rail over it, from one place to another along the edge of a floor at `y`. It is drawn, and stops nobody by itself. */
export const drawBalustrade = (mesh: MeshBatcher, from: Vec2, to: Vec2, y: number, rail: MaterialKey): void => {
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [dx, dz] = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
    const at = (along: number, up: number, out = 0): Vec3 => [
        from[0] + dx * along - dz * out,
        y + up,
        from[1] + dz * along + dx * out,
    ];
    const panes = Math.max(1, Math.round(long / 1.6));
    for (let pane = 0; pane < panes; pane++) {
        const [a, b] = [(pane / panes) * long + 0.03, ((pane + 1) / panes) * long - 0.03];
        for (const way of [-1, 1])
            mesh.quad(
                'glass',
                [at(a, 0.1, way * 0.005), at(b, 0.1, way * 0.005), at(b, 0.95, way * 0.005), at(a, 0.95, way * 0.005)],
                [-dz * way, 0, dx * way],
            );
    }
    for (let post = 0; post <= panes; post++) {
        const along = Math.min(long - 0.02, Math.max(0.02, (post / panes) * long));
        mesh.tube('chrome', at(along, 0), at(along, 1), 0.018, 6);
    }
    mesh.tube(rail, at(0, 1.04), at(long, 1.04), 0.042, 8, true);
};

/** The lamps let in under the gallery and how each fares, and the columns that hold it up, a shop's breadth apart. */
const hangGallery = (
    context: ChunkContext,
    side: Side,
    draw: Blocks,
    look: MallLook,
    next: (at: Vec2) => FixtureState,
): void => {
    const { mesh, ceilingHeight, placement } = context;
    const wall = wallFrame(side);
    const { front, gallery, storey, soffit } = mallHall;
    const slab = wall.rect([0, size], [0, gallery]);
    mesh.level(context.info.zone.materials.floor, slab, storey);
    mesh.level('ceilingTile', slab, soffit, 'down');
    draw(look.fascia, [0, size], [soffit - 0.06, storey + 0.06], [gallery - 0.08, gallery]);
    draw(look.trim, [0, size], [soffit + 0.12, soffit + 0.2], [gallery, gallery + 0.014]);
    for (const along of [bays[0][1], bays[1][1]]) {
        const at = wall.point(along, gallery - 0.42);
        mesh.cylinder(look.pier, at, 0.25, [0, soffit], { segments: 24 });
        mesh.cylinder(look.trim, at, 0.262, [0, 0.16], { segments: 24 });
        mesh.cylinder(look.trim, at, 0.262, [2.2, 2.26], { segments: 24 });
        mesh.cylinder(look.pier, at, 0.2, [storey, ceilingHeight], { segments: 20 });
        placement.claim(
            { x0: at[0] - 0.35, z0: at[1] - 0.35, x1: at[0] + 0.35, z1: at[1] + 0.35 },
            { borderMargin: 0 },
        );
        context.addCircleCollider(at, 0.28);
    }
    const out = (front + gallery) / 2;
    for (const middle of mallConfig.entrance.fronts) {
        const at = wall.point(middle, out);
        const state = next(at);
        mesh.cylinder('metalPaint', at, 0.17, [soffit - 0.02, soffit], { segments: 16 });
        const lens = (slot: Parameters<typeof mesh.cylinder>[0]): void =>
            mesh.cylinder(slot, at, 0.13, [soffit - 0.028, soffit - 0.02], { segments: 14 });
        if (state === 'dead') lens('trofferDead');
        else
            addGlow(
                context,
                'bulbWarm',
                { behavior: behaviorOf(state), lightPosition: [at[0], soffit - 0.35, at[1]], candela: 9 },
                lens,
            );
    }
};

/** The share of the panes in the roof that are gone, by how far gone the place is. */
const fallenPanes: Record<WearState, number> = { kept: 0, tired: 0.01, left: 0.06, wrecked: 0.18 };

/** The roof over the floor between the galleries: a low vault of white steel and glass, and the day let down through it. */
const glazeRoof = (context: ChunkContext, frame: AxisFrame, state: WearState, random: SeededRandom): void => {
    const { mesh, ceilingHeight, info } = context;
    const { gallery, rise } = mallHall;
    const [near, far] = [gallery + 0.15, size - gallery - 0.15];
    const hole = frame.rect([0, size], [near, far]);
    context.ceilingHoles.push(hole);
    context.glazed = true;
    context.addNaturalLight(hole, 4);
    const eaves = ceilingHeight + 0.36;
    const at = (along: number, share: number, lift = 0): Vec3 => {
        const [x, z] = frame.point(along, lerp(near, far, share));
        return [x, eaves + (rise + lift) * Math.sin(Math.PI * share), z];
    };
    for (const across of [near, far]) {
        const curb = frame.rect([0, size], [across - 0.07, across + 0.07]);
        mesh.box('paintCream', [curb.x0, ceilingHeight - 0.1, curb.z0], [curb.x1, eaves + 0.05, curb.z1]);
    }
    const [facets, lengths] = [8, 8];
    for (let length = 0; length < lengths; length++) {
        const [a, b] = [(length / lengths) * size, ((length + 1) / lengths) * size];
        for (let facet = 0; facet < facets; facet++) {
            const [low, high] = [facet / facets, (facet + 1) / facets];
            if (random.chance(fallenPanes[state])) {
                if (random.chance(0.35))
                    addShatteredGlass(context, frame.point((a + b) / 2, lerp(near, far, low + 0.06)), random);
                continue;
            }
            const inwards = Math.cos(Math.PI * (low + high) * 0.5);
            const [nx, nz] = frame.point(0, inwards * 0.8);
            mesh.quad('mallSkylight', [at(a, low), at(b, low), at(b, high), at(a, high)], [nx, -1, nz]);
        }
        const arc = Array.from({ length: facets + 1 }, (_, step) => at(a, step / facets, -0.06));
        for (let step = 0; step < facets; step++)
            mesh.tube('paintCream', arc[step], arc[step + 1], length % 2 ? 0.03 : 0.055, 5);
    }
    for (let bar = 1; bar < facets; bar++)
        mesh.tube('paintCream', at(0, bar / facets, -0.03), at(size, bar / facets, -0.03), 0.026, 4);
    // Closed with plaster where the concourse goes no further.
    for (const [side, along, way] of [
        [frame.startSide, 0.06, 1],
        [frame.endSide, size - 0.06, -1],
    ] as const) {
        if (concourseRunsOn(info, side)) continue;

        const [nx, nz] = frame.point(way, 0);
        for (let step = 0; step < facets; step++) {
            const [a, b] = [at(along, step / facets), at(along, (step + 1) / facets)];
            mesh.quad(
                'plaster',
                [[a[0], ceilingHeight - 0.1, a[2]], [b[0], ceilingHeight - 0.1, b[2]], b, a],
                [nx, 0, nz],
            );
        }
    }
    for (const along of [size / 6, size / 2, (size * 5) / 6]) {
        const [x, z] = frame.point(along, size / 2);
        context.addLight([x, ceilingHeight - 0.9, z], {
            color: 0xe3eaec,
            candela: 15,
            behavior: steadyLight,
            fill: true,
        });
    }
};

/** What is let into the floor: a band along under the edge of either gallery, others across between them, and a diamond where they would meet. */
const layFloor = (context: ChunkContext, frame: AxisFrame, { band }: MallLook): void => {
    const { mesh } = context;
    const { gallery } = mallHall;
    const lift = 0.014;
    for (const across of [gallery + 0.25, size - gallery - 0.25])
        mesh.level(band, frame.rect([0, size], [across - 0.15, across + 0.15]), lift);
    for (const along of [0, size / 3, (size * 2) / 3, size])
        mesh.level(
            band,
            frame.rect(
                [Math.max(0, along - 0.15), Math.min(size, along + 0.15)],
                [gallery + 0.4, size - gallery - 0.4],
            ),
            lift,
        );
    for (const along of [size / 6, size / 2, (size * 5) / 6])
        mesh.polygon(
            band,
            [
                frame.point(along - 0.85, size / 2),
                frame.point(along, size / 2 - 0.85),
                frame.point(along + 0.85, size / 2),
                frame.point(along, size / 2 + 0.85),
            ],
            lift,
        );
};

/** What stands at the end of a concourse: how wide the front there is and how high, and how high up the clock hangs. */
const endFront = { half: 2.9, head: 3.5, band: 4.9, out: 0.42, clock: 6.7, face: 0.72 } as const;

/**
 * Closes an end of the concourse that has no way through it with the front of a department store: a surround of tile, a grille let down in it, the
 * ghost of a long name over that, and a clock that has stopped, with marks round it and no numbers.
 */
const closeEnd = (
    context: ChunkContext,
    side: Side,
    look: MallLook,
    { state, random }: { state: WearState; random: SeededRandom },
): void => {
    const { mesh, placement } = context;
    const { half, head, band, out, clock, face } = endFront;
    const middle = size / 2;
    const wall = wallFrame(side);
    const draw = blocksOn(mesh, wall.rect);
    if (!placement.claim(wall.rect([middle - half - 0.5, middle + half + 0.5], [0, out + 0.1]), { borderMargin: -1 }))
        return;

    for (const way of [-1, 1]) {
        const [a, b] = [middle + way * half, middle + way * (half + 0.5)];
        draw(look.band, [Math.min(a, b), Math.max(a, b)], [0, band], [0, out]);
    }
    draw(look.band, [middle - half, middle + half], [head, band], [0, out]);
    draw('darkPaint', [middle - half, middle + half], [0, head], [0, 0.03]);
    const at = (along: number, up: number): Vec3 => {
        const [x, z] = wall.point(along, out - 0.12);
        return [x, up, z];
    };
    drawGrille(mesh, at, [middle - half, middle + half], [0.02, head]);
    context.addSegmentCollider(wall.point(middle - half - 0.5, out), wall.point(middle + half + 0.5, out), 0.06);
    const letters = random.integer(7, 11);
    for (let letter = 0; letter < letters; letter++) {
        const along = middle + ((letter + 0.5) / letters - 0.5) * 4.6;
        const wide = (2.3 / letters) * random.range(0.6, 0.85);
        draw('mallGhost', [along - wide, along + wide], [head + 0.38, band - 0.38], [out, out + 0.003]);
    }
    mesh.withFrame({ position: wall.point(middle, 0), turns: turnsFromWall[side], elevation: clock }, () => {
        mesh.torus(look.trim, [0, 0, 0.06], face, 0.045, { axis: 'z' });
        const ring = Array.from({ length: 33 }, (_, step): Vec3 => {
            const angle = (step / 32) * Math.PI * 2;
            return [Math.cos(angle) * face, Math.sin(angle) * face, 0.05];
        });
        for (let step = 0; step < 32; step++)
            mesh.triangle('paintCream', [[0, 0, 0.05], ring[step], ring[step + 1]], [0, 0, 1]);
        for (let mark = 0; mark < 12; mark++) {
            const angle = (mark / 12) * Math.PI * 2;
            const long = mark % 3 ? 0.08 : 0.15;
            mesh.orientedBox(
                'darkPaint',
                [Math.sin(angle) * (face - 0.06 - long / 2), Math.cos(angle) * (face - 0.06 - long / 2), 0.056],
                [0.025, long, 0.008],
                [0, 0, -angle],
            );
        }
        if (state === 'wrecked') return;

        for (const [long, thick] of [
            [0.36, 0.04],
            [0.54, 0.026],
        ]) {
            const angle = random.range(0, Math.PI * 2);
            mesh.orientedBox(
                'darkPaint',
                [(Math.sin(angle) * long) / 2, (Math.cos(angle) * long) / 2, 0.066],
                [thick, long, 0.01],
                [0, 0, -angle],
            );
        }
    });
};

/**
 * Builds a room's length of the concourse round whatever is to stand on its floor: the fronts along both sides of it, the galleries over them
 * and the glass above. `next` says how each lamp fares. What has become of it all is drawn from a stream of its own.
 */
export const raiseConcourse = (
    context: ChunkContext,
    frame: AxisFrame,
    {
        state,
        random,
        next,
        counters = false,
    }: { state: WearState; random: SeededRandom; next: (at: Vec2) => FixtureState; counters?: boolean },
): void => {
    const look = mallLookOf(context);
    const { gallery, storey } = mallHall;
    const left = { dummies: 3, lights: 5 };
    layFloor(context, frame, look);
    for (const side of frame.acrossSides) {
        const wall = wallFrame(side);
        const draw = blocksOn(context.mesh, wall.rect);
        raiseFronts({ context, side, draw, look, state, random, left }, counters);
        hangGallery(context, side, draw, look, next);
        drawBalustrade(
            context.mesh,
            wall.point(0, gallery - 0.04),
            wall.point(size, gallery - 0.04),
            storey,
            look.rail,
        );
    }
    glazeRoof(context, frame, state, random);
    for (const side of [frame.startSide, frame.endSide])
        if (context.edgeKind(side) === 'wall') closeEnd(context, side, look, { state, random });
};
