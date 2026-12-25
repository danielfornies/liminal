import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf, wallFacePoint } from '../../construction/edgeFrame';
import { addGlow } from '../../construction/elements/lighting';
import { addLightCone } from '../../construction/elements/lightVolumes';
import { addEdgeGuard, addSlab } from '../../construction/elements/organic';
import { addSkylight } from '../../construction/elements/structure';
import { signedArea } from '../../construction/MeshBatcher';
import { edgeOpeningTop } from '../../construction/walls';
import type { SeededRandom } from '../../shared/random';
import { expandRect, rectAround, rectOf, subtractRects } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { dressFace, lightsGoingDown, rectFaces, slungCable, wallFaceOf } from './megastructureFacades';
import {
    cellFace,
    cellWall,
    coldBulb,
    cornersOf,
    endlessDepth,
    guardRim,
    hangingCables,
    highCells,
    openingRandom,
    openOntoStructure,
    outsideOf,
    overOpening,
    railing,
    windowFace,
} from './megastructureParts';
import { type AxisFrame, axisFrame, preferredAxis } from './recipes';

/** How high a bridge's deck stands over the floor it meets, enough that no one trips on the lip. */
const deckTop = 0.03;

/**
 * A grated bridge over a void: `deck` the rect it covers, railed along `rails` (segments over the void, so
 * that it is stepped onto freely from either end).
 */
export const addBridge = (context: ChunkContext, deck: Rect, rails: [Vec2, Vec2][]): void => {
    addSlab(context, cornersOf(deck), deckTop, {
        thickness: 0.5,
        material: 'grating',
        sideMaterial: 'megaConcrete',
        guard: false,
    });
    for (const [from, to] of rails) addEdgeGuard(context, from, to, deckTop, railing);
};

/**
 * A segmental arch of dressed blocks, laid in the plane across `frame`'s axis at `along`: its ring
 * `thickness` deep, `radial` thick, rising `rise` from a springing line at `springing` between `span`
 * (the across coordinates of its feet). Every other block stands proud of the ring, as in a joint
 * left rough on purpose.
 */
const addArch = (
    context: ChunkContext,
    frame: AxisFrame,
    arch: { along: number; span: Vec2; springing: number; rise: number; thickness: number; radial: number },
): void => {
    const { along, span, springing, rise, thickness, radial } = arch;
    const chord = span[1] - span[0];
    const radius = (chord * chord) / 4 / (2 * rise) + rise / 2;
    const centre: Vec2 = [(span[0] + span[1]) / 2, springing + rise - radius];
    const half = Math.asin(Math.min(1, chord / 2 / radius));
    const blocks = Math.max(9, Math.round(half * 9));
    for (let block = 0; block < blocks; block++) {
        const angle = Math.PI / 2 - half + ((block + 0.5) / blocks) * half * 2;
        const proud = block % 2 === 0 ? 0 : 0.28;
        const depth = radial + proud;
        const middle = radius + depth / 2;
        const [x, z] = frame.point(along, centre[0] + Math.cos(angle) * middle);
        const long = ((middle * half * 2) / blocks) * 0.97;
        const y = centre[1] + Math.sin(angle) * middle;
        const material = block === Math.floor(blocks / 2) ? 'megaConcrete' : 'megaStone';
        if (frame.axis === 'x')
            context.mesh.orientedBox(material, [x, y, z], [thickness, depth, long], [Math.PI / 2 - angle, 0, 0]);
        else context.mesh.orientedBox(material, [x, y, z], [long, depth, thickness], [0, 0, angle - Math.PI / 2]);
    }
};

/** A pier of the structure rising `height` from `rect`, set on a wider plinth, its shaft a little narrower than its foot. */
const addPier = (context: ChunkContext, rect: Rect, height: number): void => {
    const { mesh } = context;
    const plinth = expandRect(rect, 0.2);
    mesh.box('megaConcrete', [plinth.x0, 0, plinth.z0], [plinth.x1, 1.3, plinth.z1], ['bottom']);
    mesh.box('megaPanel', [rect.x0, 1.3, rect.z0], [rect.x1, height, rect.z1], ['bottom']);
    context.addBoxCollider(plinth);
    context.placement.reserve(expandRect(plinth, 0.2));
};

/** Cables hanging into `area` from `top`, lost in the haze long before they end. */
const dropCables = (context: ChunkContext, area: Rect, lowest: number, top: number): void => {
    hangingCables(context, area, context.random.integer(3, 5), lowest, top);
};

/**
 * A slot of a chasm falling from the floor `depth` metres to a pale glow at its foot, or, `endless`, down out
 * of sight into the storeys of the structure below: walls pocked with dark cells or, given `windows`, with
 * small windows that share of them lit, specks the size of a hand, a guard along its rim (but over `gaps`, where bridges cross it) and
 * nothing to land on that anyone could reach.
 */
export const addChasm = (
    context: ChunkContext,
    rect: Rect,
    depth: number | 'endless',
    gaps: Partial<Record<Side, Vec2[]>>,
    windows?: number,
): void => {
    const { mesh } = context;
    context.floorHoles.push(rect);
    context.placement.reserve(expandRect(rect, 0.4));
    const outline = cornersOf(rect);
    const fall = depth === 'endless' ? endlessDepth : depth;
    mesh.wall('megaPanel', outline, [-fall, 0], signedArea(outline) > 0 ? 1 : -1, { closed: true });
    if (depth !== 'endless') {
        const [x, z] = [(rect.x0 + rect.x1) / 2, (rect.z0 + rect.z1) / 2];
        addGlow(context, 'chasmGlow', { lightPosition: [x, 3 - depth, z], candela: 46 }, (slot) =>
            mesh.level(slot, rect, -depth),
        );
    }
    const cellsTo = depth === 'endless' ? -30 : 4 - depth;
    rectFaces(rect, 'in').forEach((face, index) => {
        if (windows === undefined) cellFace(context, face, [cellsTo, -1.2], 0.14);
        else windowFace(context, face, [-1.2, cellsTo], windows, 0.45);
        if (depth === 'endless') lightsGoingDown(context, face, [cellsTo, 6 - endlessDepth], `chasm${index}`);
    });
    guardRim(context, rect, 0, gaps);
};

/**
 * The chasm's slot along `frame`: `width` wide, as long as the room leaves it, or null where stairs and
 * landings built before it have no room for one.
 */
export const chasmRoom = (context: ChunkContext, frame: AxisFrame, middle: number, width: number): Rect | null => {
    const { size, random, placement } = context;
    const attempts: Vec2[] = [
        [random.range(2.6, 3.4), size - random.range(2.6, 3.4)],
        [4.6, size - 4.6],
    ];
    for (const along of attempts) {
        const rect = frame.rect(along, [middle - width / 2, middle + width / 2]);
        if (placement.isFree(expandRect(rect, 0.5), { ignoreDoorways: true })) return rect;
    }
    return null;
};

/**
 * One great arch over the chasm at `along`, springing from a pier either side of the slot at `springing`,
 * with perhaps a thin catwalk slung between the piers beneath it; false where the piers have no room.
 */
const archOver = (context: ChunkContext, frame: AxisFrame, slot: Rect, along: number, springing: number): boolean => {
    const { random, placement, mesh, ceilingHeight } = context;
    const [low, high] = frame.axis === 'x' ? [slot.z0, slot.z1] : [slot.x0, slot.x1];
    const span: Vec2 = [low - random.range(1, 1.45), high + random.range(1, 1.45)];
    const chord = span[1] - span[0];
    const rise = random.chance(0.5) ? chord / 2 : chord * random.range(0.25, 0.4);
    const thickness = 1.9;
    const piers = [
        [span[0] - 1.1, span[0] + 0.15],
        [span[1] - 0.15, span[1] + 1.1],
    ].map(([a, b]) => frame.rect([along - thickness / 2, along + thickness / 2], [a, b]));
    if (!piers.every((pier) => placement.isFree(expandRect(pier, 0.2)))) return false;

    const height = Math.min(springing, ceilingHeight - rise - 2.4);
    for (const pier of piers) addPier(context, pier, height);
    addArch(context, frame, { along, span, springing: height, rise, thickness, radial: 1.1 });
    if (random.chance(0.55)) {
        const y = random.range(3.8, height - 2.4);
        const deck = frame.rect([along - 0.7, along + 0.7], [span[0] + 0.15, span[1] - 0.15]);
        mesh.box('megaConcrete', [deck.x0, y - 0.4, deck.z0], [deck.x1, y, deck.z1]);
        for (const [from, to] of [
            [along - 0.7, along - 0.58],
            [along + 0.58, along + 0.7],
        ]) {
            const edge = frame.rect([from, to], [span[0], span[1]]);
            mesh.box('megaConcrete', [edge.x0, y, edge.z0], [edge.x1, y + 0.9, edge.z1]);
        }
    }
    return true;
};

/**
 * Great arches over the chasm at different heights: each a segmental ring of dressed blocks springing from
 * a pier either side of the slot, some with a thin catwalk slung between the piers beneath. Visual
 * mass, nothing to climb: the way across is the bridge at the floor.
 */
const archesOverChasm = (context: ChunkContext, frame: AxisFrame, slot: Rect, bridgeAt: number | null): void => {
    const { random } = context;
    const [from, to] = frame.axis === 'x' ? [slot.x0, slot.x1] : [slot.z0, slot.z1];
    const steps = Math.max(0, Math.floor((to - from - 1.2) / 3) + 1);
    const spots = random
        .shuffle(Array.from({ length: steps }, (_, step) => from + 1.2 + step * 3))
        .filter((at) => at < to - 0.9 && (bridgeAt === null || Math.abs(at - bridgeAt) > 2.4));
    const springings = random.shuffle([7, 13.5, 20].map((level) => level + random.range(0, 1.5)));
    const wanted = random.integer(2, 3);
    let placed = 0;
    for (const along of spots) {
        if (placed < wanted && archOver(context, frame, slot, along, springings[placed])) placed++;
    }
};

/**
 * A chasm splitting the hall along its length: a slot four or five metres wide between walkways, its walls
 * pocked with dark cells, thirty deep to a pale glow, or falling on out of sight into the storeys of the
 * structure below. Segmental arches of dressed blocks cross it at three heights, one thin bridge at the
 * floor crosses it for those who need to, and cables hang into it from far overhead. Most often the roof is
 * cut open over it too, onto the structure going on above.
 */
const archChasm: Archetype = {
    zone: 'megastructure',
    label: 'Arch chasm',
    weight: 1.8,
    build: (context) => {
        const { size, random } = context;
        context.raiseCeiling(random.pick([40, 46, 52]));
        const frame = axisFrame(preferredAxis(context));
        const width = random.range(4, 5.2);
        const middle = size / 2 + random.range(-0.8, 0.8);
        const depth = random.pick([32, 35]);
        const slot = chasmRoom(context, frame, middle, width);
        const opening = openingRandom(context);
        if (slot) {
            const open = opening.chance(0.7);
            const [low, high] = frame.axis === 'x' ? [slot.z0, slot.z1] : [slot.x0, slot.x1];
            const [from, to] = frame.axis === 'x' ? [slot.x0, slot.x1] : [slot.z0, slot.z1];
            if (open) openOntoStructure(context, frame.rect([from - 1, to + 1], [low - 3.5, high + 3.5]));
            const hungFrom = context.ceilingHeight + (open ? overOpening : 0);
            const at = random.range(from + 2.4, to - 2.4);
            const deck = frame.rect([at - 0.8, at + 0.8], [low - 0.9, high + 0.9]);
            const bridged = random.chance(0.8) && context.placement.isFree(deck, { ignoreDoorways: true });
            const gap: Vec2 = [at - 0.8, at + 0.8];
            addChasm(
                context,
                slot,
                opening.chance(0.6) ? 'endless' : depth,
                bridged ? { [frame.acrossSides[0]]: [gap], [frame.acrossSides[1]]: [gap] } : {},
            );
            if (bridged) {
                addBridge(context, deck, [
                    [frame.point(at - 0.75, low), frame.point(at - 0.75, high)],
                    [frame.point(at + 0.75, low), frame.point(at + 0.75, high)],
                ]);
            }
            archesOverChasm(context, frame, slot, bridged ? at : null);
            dropCables(context, expandRect(slot, -0.5), 6 - depth, hungFrom);
            for (let bulb = 0; bulb < 3; bulb++) {
                const [x, z] = frame.point(random.range(from + 0.6, to - 0.6), random.pick([low - 1.6, high + 1.6]));
                coldBulb(context, [x, random.range(3.4, 4.6), z], hungFrom);
            }
        }
        highCells(context);
    },
};

/** A point in a hole's own frame (`u`, `v` along and across it), and the corners of a rect in it. */
type UvRect = { u0: number; v0: number; u1: number; v1: number };

/**
 * A pillar too big to be a pillar: a wide plinth, a shaft that thins as it climbs, and a capital that
 * flares out to hold the slab ceiling, `radius` across its foot.
 */
const addFlaredPillar = (context: ChunkContext, [x, z]: Vec2, radius: number): void => {
    const top = context.ceilingHeight;
    const shaft = radius * 0.72;
    const profile: Vec2[] = [
        [radius, 0],
        [radius, 0.6],
        [radius * 0.82, 1.2],
        [shaft * 1.12, 2.6],
        [shaft, 5],
        [shaft * 0.9, top * 0.5],
        [shaft, top - 6],
        [shaft * 1.3, top - 3.4],
        [shaft * 2, top - 1.9],
        [shaft * 2.6, top - 0.9],
        [shaft * 2.7, top],
    ];
    context.mesh.lathe('megaPanel', [x, 0, z], profile, 10);
    context.addCircleCollider([x, z], radius);
};

/** The hole of a rooftop sea in its own frame, `u` and `v` running from its corner, turned to any of eight ways in the chunk. */
type SeaFrame = {
    span: number;
    place: (point: Vec2) => Vec2;
    rectUv: (rect: UvRect) => Rect;
    guardAround: (rect: UvRect, gaps?: Partial<Record<'u0' | 'u1' | 'v0' | 'v1', Vec2[]>>) => void;
    bridge: (alongU: boolean, edges: Vec2, across: Vec2, reach: Vec2) => void;
};

const seaFrame = (context: ChunkContext, inset: number, turn: number): SeaFrame => {
    const span = context.size - 2 * inset;
    const place = ([u, v]: Vec2): Vec2 => {
        const [a, b] = turn & 4 ? [v, u] : [u, v];
        return [inset + (turn & 1 ? span - a : a), inset + (turn & 2 ? span - b : b)];
    };
    const run = (alongU: boolean, fixed: number, range: Vec2, gaps: Vec2[] = []): void => {
        for (const [from, to] of outsideOf(range, gaps)) {
            const [a, b]: [Vec2, Vec2] = alongU
                ? [
                      [from, fixed],
                      [to, fixed],
                  ]
                : [
                      [fixed, from],
                      [fixed, to],
                  ];
            addEdgeGuard(context, place(a), place(b), 0, railing);
        }
    };
    return {
        span,
        place,
        rectUv: ({ u0, v0, u1, v1 }) => {
            const [a, b] = [place([u0, v0]), place([u1, v1])];
            return rectOf(a[0], a[1], b[0], b[1]);
        },
        guardAround: (rect, gaps = {}) => {
            run(true, rect.v0, [rect.u0, rect.u1], gaps.v0);
            run(true, rect.v1, [rect.u0, rect.u1], gaps.v1);
            run(false, rect.u0, [rect.v0, rect.v1], gaps.u0);
            run(false, rect.u1, [rect.v0, rect.v1], gaps.u1);
        },
        bridge: (alongU, edges, [low, high], reach) => {
            const [a, b]: [Vec2, Vec2] = alongU
                ? [place([edges[0] - reach[0], low]), place([edges[1] + reach[1], high])]
                : [place([low, edges[0] - reach[0]]), place([high, edges[1] + reach[1]])];
            const rails = [low + 0.05, high - 0.05].map((across): [Vec2, Vec2] =>
                alongU
                    ? [place([edges[0], across]), place([edges[1], across])]
                    : [place([across, edges[0]]), place([across, edges[1]])],
            );
            addBridge(context, rectOf(a[0], a[1], b[0], b[1]), rails);
        },
    };
};

/** Lower blocks standing in the sea, tops three to twenty-five metres down, their sides pocked with windows into the haze. */
const addLowerBlocks = (context: ChunkContext, inset: number, span: number): void => {
    const { random, mesh } = context;
    for (let block = 0; block < 7; block++) {
        const [width, depth] = [random.range(1.8, 4.2), random.range(1.8, 4.2)];
        const [x, z] = [inset + random.range(0.2, span - width - 0.2), inset + random.range(0.2, span - depth - 0.2)];
        const top = -random.range(3, 25);
        const body = rectOf(x, z, x + width, z + depth);
        mesh.box('megaPanel', [body.x0, -endlessDepth, body.z0], [body.x1, top, body.z1], ['top', 'bottom']);
        mesh.level('megaFloor', body, top);
        rectFaces(body, 'out').forEach((face, index) => {
            windowFace(context, face, [top - 1.2, top - 17], 0.26);
            lightsGoingDown(context, face, [top - 18, 6 - endlessDepth], `block${block}:${index}`);
        });
    }
};

/**
 * Blocks of a city seen from its roofs: most of the floor gone, the walk hopping from a ring of floor across
 * narrow bridges onto the tops of three blocks at floor level, the sides of lower blocks pocked with
 * small windows falling away into pale haze under a slab ceiling held up on one colossal flared pillar.
 */
const rooftopSea: Archetype = {
    zone: 'megastructure',
    label: 'Rooftop sea',
    takesStairs: false,
    weight: 1.6,
    build: (context) => {
        const { size, random, mesh } = context;
        context.raiseCeiling(random.pick([36, 42, 48]));
        const inset = random.range(2.2, 2.8);
        const { span, place, rectUv, guardAround, bridge } = seaFrame(context, inset, random.integer(0, 7));
        const hole = rectOf(inset, inset, size - inset, size - inset);
        const big: UvRect = { u0: 1.2, v0: 1.2, u1: 6, v1: 1.2 + random.range(4.6, 5) };
        const stepping: UvRect = { u0: 7.2, v0: 1.4, u1: 9, v1: 3.6 };
        const far: UvRect = { u0: span - 4, v0: span - 4.6, u1: span - 1.2, v1: span - 1.2 };
        const farMiddle = (far.v0 + far.v1) / 2;
        const meeting: Vec2 = [Math.max(stepping.u0, far.u0) + 0.05, Math.min(stepping.u1, far.u1) - 0.05];
        const hop = (meeting[0] + meeting[1]) / 2;
        const hopHalf = Math.min(0.65, (meeting[1] - meeting[0]) / 2);
        const [hopGap, toRim, fromFar, toStepping]: Vec2[] = [
            [hop - hopHalf, hop + hopHalf],
            [1.75, 3.05],
            [farMiddle - 0.65, farMiddle + 0.65],
            [1.85, 3.15],
        ];

        context.floorHoles.push(hole);
        context.placement.reserve(expandRect(hole, 0.3));
        const outline = cornersOf(hole);
        mesh.wall('megaPanel', outline, [-endlessDepth, 0], signedArea(outline) > 0 ? 1 : -1, { closed: true });
        rectFaces(hole, 'in').forEach((face, index) => {
            windowFace(context, face, [-2.4, -24], 0.2);
            lightsGoingDown(context, face, [-25, 6 - endlessDepth], `rim${index}`);
        });
        guardAround({ u0: 0, v0: 0, u1: span, v1: span }, { u0: [toRim], u1: [fromFar] });
        for (const island of [big, stepping, far]) {
            const rect = rectUv(island);
            addSlab(context, cornersOf(rect), 0, {
                thickness: endlessDepth,
                material: 'megaFloor',
                sideMaterial: 'megaPanel',
                guard: false,
            });
            for (const face of rectFaces(rect, 'out')) windowFace(context, face, [-1.8, -26], 0.24);
        }
        guardAround(big, { u0: [toRim], u1: [toStepping] });
        guardAround(stepping, { u0: [toStepping], v1: [hopGap] });
        guardAround(far, { v0: [hopGap], u1: [fromFar] });
        bridge(true, [0, big.u0], toRim, [0.6, 0.3]);
        bridge(true, [big.u1, stepping.u0], toStepping, [0.3, 0.3]);
        bridge(false, [stepping.v1, far.v0], hopGap, [0.3, 0.3]);
        bridge(true, [far.u1, span], fromFar, [0.3, 0.6]);
        addFlaredPillar(context, place([(big.u0 + big.u1) / 2, big.v1 - 1.9]), 1.4);
        addLowerBlocks(context, inset, span);

        for (const [at, height] of [
            [[hop, (stepping.v1 + far.v0) / 2], 3.2],
            [[3.4, 2.2], 3.4],
            [[span + 1, farMiddle], 3.2],
        ] as const) {
            const [x, z] = place([...at]);
            coldBulb(context, [x, height, z], context.ceilingHeight);
        }
        hangingCables(context, expandRect(hole, -1), random.integer(3, 5), 8);
        highCells(context);
    },
};

/**
 * Stacked masses on the wall at `side`, from `bottom` to near the ceiling: slabs of different lengths and
 * depths with recesses between them, a few with a balcony railed in concrete, and cells behind.
 */
const stackedWall = (context: ChunkContext, side: Side, bottom: number): void => {
    const { random, mesh, size, ceilingHeight } = context;
    const top = ceilingHeight - 2.5;
    if (top - bottom < 4) return;

    dressFace(context, wallFaceOf(context, side), [bottom + 1, top], { part: `stacked:${side}`, share: 0.3 });
    cellWall(context, side, [bottom, top]);
    let y = bottom + random.range(0, 1.2);
    while (y + 3 < top) {
        const height = random.range(2.4, 4.4);
        let along = random.range(0.4, 2);
        while (along < size - 2) {
            const end = Math.min(size - 0.4, along + random.range(2, 5.5));
            if (end - along > 1 && random.chance(0.72)) {
                const depth = random.range(0.5, 1.8);
                mesh.box(
                    'megaPanel',
                    wallFacePoint(side, along, y, 0),
                    wallFacePoint(side, end, y + height - 0.15, depth),
                );
                mesh.box(
                    'darkPaint',
                    wallFacePoint(side, along + 0.3, y + 0.8, depth - 0.02),
                    wallFacePoint(side, end - 0.3, y + 1.5, depth + 0.02),
                );
                if (random.chance(0.35)) {
                    mesh.box(
                        'megaConcrete',
                        wallFacePoint(side, along, y + height - 0.15, 0),
                        wallFacePoint(side, end, y + height + 0.05, depth + 1.4),
                    );
                    mesh.box(
                        'megaConcrete',
                        wallFacePoint(side, along, y + height + 0.05, depth + 1.28),
                        wallFacePoint(side, end, y + height + 0.95, depth + 1.4),
                    );
                }
            }
            along = end + random.range(0.8, 2.2);
        }
        y += height + random.range(0.2, 1);
    }
};

/**
 * A hall so tall that the roof is a rumour, with one square opening in it onto the storeys above, and a
 * column of pale light falling the whole height of the dark onto a bright patch of floor. The walls are stacked blocks with deep recesses
 * and balconies well above reach, four piers stand round the light, and the floor is empty but for what
 * the builders left.
 */
const lightWell: Archetype = {
    zone: 'megastructure',
    label: 'Light well',
    weight: 1.4,
    build: (context) => {
        const { size, random, mesh, placement } = context;
        context.raiseCeiling(random.pick([54, 60, 64]));
        const [cx, cz] = [size / 2 + random.range(-1.2, 1.2), size / 2 + random.range(-1.2, 1.2)];
        const half = random.range(1.7, 2.1);
        addSkylight(context, rectAround([cx, cz], half), {
            sunbeam: false,
            shaftHeight: 3.5,
            mullionSpacing: 20,
            open: true,
        });
        addLightCone(context, [cx, context.ceilingHeight, cz], half * 0.82, {
            material: 'wellShaft',
            topRadius: half * 0.78,
            candela: 26,
        });
        mesh.disc('wellPatch', [cx, cz], [0, half * 0.8], 0.012);
        mesh.disc('megaStone', [cx, cz], [half * 0.86, half * 1.02], 0.01);
        for (const side of sides) stackedWall(context, side, Math.max(5, edgeOpeningTop(context, side) + 0.8));

        const radius = 0.9;
        for (const x of [4, 12]) {
            for (const z of [4, 12]) {
                const center: Vec2 = [x + random.range(-0.6, 0.6), z + random.range(-0.6, 0.6)];
                if (!placement.claim(rectAround(center, radius + 0.4))) continue;

                const foot = rectAround(center, radius);
                mesh.box(
                    'megaConcrete',
                    [foot.x0 - 0.5, 0, foot.z0 - 0.5],
                    [foot.x1 + 0.5, 1.4, foot.z1 + 0.5],
                    ['bottom'],
                );
                mesh.box(
                    'megaPanel',
                    [foot.x0, 1.4, foot.z0],
                    [foot.x1, context.ceilingHeight - 2.4, foot.z1],
                    ['bottom'],
                );
                const head = expandRect(foot, 0.9);
                mesh.box(
                    'megaConcrete',
                    [head.x0, context.ceilingHeight - 2.4, head.z0],
                    [head.x1, context.ceilingHeight, head.z1],
                    ['top'],
                );
                context.addBoxCollider(expandRect(foot, 0.5));
            }
        }
        for (let bulb = random.integer(1, 2); bulb > 0; bulb--) {
            const [x, z] = [random.range(2, size - 2), random.range(2, size - 2)];
            coldBulb(context, [x, random.range(3, 4.4), z], context.ceilingHeight);
        }
        hangingCables(context, { x0: 1, z0: 1, x1: size - 1, z1: size - 1 }, random.integer(2, 4), 6);
    },
};

/** `pieces` ranges that fill `[from, to]`, each at least `minimum` long, apart by `alleys` between them. */
const divide = (random: SeededRandom, [from, to]: Vec2, alleys: number[], minimum: number): Vec2[] => {
    const pieces = alleys.length + 1;
    const spare = to - from - alleys.reduce((sum, alley) => sum + alley, 0) - pieces * minimum;
    const shares = Array.from({ length: pieces }, () => random.range(0.4, 1.6));
    const total = shares.reduce((sum, share) => sum + share, 0);
    const ranges: Vec2[] = [];
    let cursor = from;
    shares.forEach((share, index) => {
        const length = minimum + (spare * share) / total;
        ranges.push([cursor, cursor + length]);
        cursor += length + (alleys[index] ?? 0);
    });
    return ranges;
};

/**
 * A monolith standing from floor to ceiling, set back in tiers as it climbs, every face of it honeycombed
 * with cells, bays of lit glass and masts standing out of some.
 */
const addMonolith = (context: ChunkContext, footprint: Rect, top: number): void => {
    const { random, mesh, ceilingHeight } = context;
    const tiers = [
        { inset: 0, to: Math.min(top, random.range(6, 10)), material: 'megaPanel' },
        { inset: 0.4, to: Math.min(top, random.range(14, 20)), material: 'megaConcrete' },
        { inset: 0.8, to: top, material: 'megaConcrete' },
    ] as const;
    let from = 0;
    for (const tier of tiers) {
        if (tier.to - from < 1) continue;

        const rect = expandRect(footprint, -tier.inset);
        const roof = tier.to < ceilingHeight - 0.01 ? [] : (['top'] as const);
        mesh.box(tier.material, [rect.x0, from, rect.z0], [rect.x1, tier.to, rect.z1], ['bottom', ...roof]);
        const heights: Vec2 = [Math.max(3.2, from + 0.4), tier.to - 1.2];
        rectFaces(rect, 'out').forEach((face, index) => {
            cellFace(context, face, heights, 0.16);
            const part = `monolith:${footprint.x0}:${footprint.z0}:${from}:${index}`;
            dressFace(context, face, heights, { part, share: 0.28 });
        });
        from = tier.to;
    }
    context.addBoxCollider(footprint);
};

/**
 * A city inside the building: four to six monoliths of different footprints from floor to ceiling, alleys two
 * or three metres wide between them and a ring of street round the lot, every face pocked with cells
 * a few of which are lit, cables slung across the gaps and a cold bulb or two hung over the crossings.
 * More often than not the roof over the lot is gone, and the structure goes on above the monoliths' tops.
 */
const monolithStreet: Archetype = {
    zone: 'megastructure',
    label: 'Monolith street',
    takesStairs: false,
    weight: 1.6,
    holdsOddities: false,
    build: (context) => {
        const { size, random } = context;
        context.raiseCeiling(random.pick([40, 46, 52]));
        const ring = random.range(2.4, 2.8);
        const wide = random.range(2, 3);
        const [west, east] = divide(random, [ring, size - ring], [wide], 3.2);
        const blocks: Rect[] = [];
        for (const [x0, x1] of [west, east]) {
            const rows = random.chance(0.5) ? 3 : 2;
            const alleys = rows === 3 ? [2, 2] : [random.range(2, 3)];
            for (const [z0, z1] of divide(random, [ring, size - ring], alleys, rows === 3 ? 2 : 3.2))
                blocks.push({ x0, z0, x1, z1 });
        }
        context.placement.reserve({ x0: ring, z0: ring, x1: size - ring, z1: size - ring });
        const open = openingRandom(context).chance(0.6);
        for (const block of blocks) {
            const below = random.pick([0, 0, 0, 5, 10]);
            addMonolith(context, block, context.ceilingHeight - (open ? below + 3 : below));
        }
        if (open) openOntoStructure(context, rectOf(ring / 2, ring / 2, size - ring / 2, size - ring / 2));
        const hungFrom = context.ceilingHeight + (open ? overOpening : 0);

        const lane = (west[1] + east[0]) / 2;
        for (let cable = random.integer(3, 5); cable > 0; cable--) {
            const z = random.range(ring + 0.5, size - ring - 0.5);
            const y = random.range(6, context.ceilingHeight - 6);
            slungCable(
                context,
                [west[1], y, z],
                [east[0], y + random.range(-1.5, 1.5), z + random.range(-1, 1)],
                random.range(0.8, 2.2),
                0.05,
            );
        }
        for (const z of [ring / 2, size - ring / 2]) coldBulb(context, [lane, 3.6, z], hungFrom);
        hangingCables(context, { x0: 1, z0: 1, x1: size - 1, z1: size - 1 }, random.integer(2, 4), 4, hungFrom);
        highCells(context);
    },
};

/**
 * The spaces cut from the mass: the corridor across `[near, far]` along `frame`'s axis, and a short cut from it to
 * each opening of the room (with the stretches along the corridor they take, for the ribs to keep clear of).
 */
const passageCuts = (context: ChunkContext, frame: AxisFrame, [near, far]: Vec2): { free: Rect[]; cuts: Vec2[] } => {
    const { size } = context;
    const free: Rect[] = [frame.rect([0, size], [near, far])];
    const cuts: Vec2[] = [];
    for (const side of sides) {
        const span = openSpanOf(context.info.edges[side].shape);
        if (!span) continue;

        const reach = Math.max(1.6, Math.min(span[1] - span[0], 2.8));
        const centre = Math.min(size - reach / 2, Math.max(reach / 2, (span[0] + span[1]) / 2));
        const [low, high] = [centre - reach / 2, centre + reach / 2];
        if (side === frame.acrossSides[0] || side === frame.acrossSides[1]) {
            free.push(frame.rect([low, high], side === frame.acrossSides[0] ? [0, near] : [far, size]));
            cuts.push([low, high]);
        } else {
            const [a0, a1]: Vec2 = side === frame.startSide ? [0, reach] : [size - reach, size];
            free.push(frame.rect([a0, a1], [Math.min(low, near), Math.max(high, far)]));
            cuts.push([a0, a1]);
        }
    }
    return { free, cuts };
};

/** The mass round the cuts: blocks of it to the lowered ceiling, a slab of it above them, a ceiling over every cut. */
const addMass = (context: ChunkContext, free: Rect[], height: number): void => {
    const { size, mesh, ceilingHeight } = context;
    const area: Rect = { x0: 0, z0: 0, x1: size, z1: size };
    const solid = subtractRects(area, free);
    const buried = sides.filter((side) => context.info.edges[side].shape.kind === 'wall');
    const hiddenAt = (rect: Rect): Side[] =>
        buried.filter((side) => ({ n: rect.z0 <= 0, s: rect.z1 >= size, w: rect.x0 <= 0, e: rect.x1 >= size })[side]);
    for (const rect of solid) {
        mesh.box('megaPanel', [rect.x0, 0, rect.z0], [rect.x1, height, rect.z1], ['top', 'bottom', ...hiddenAt(rect)]);
        context.addBoxCollider(rect);
    }
    mesh.box('megaConcrete', [0, height, 0], [size, ceilingHeight, size], ['top', 'bottom', ...buried]);
    for (const rect of subtractRects(area, solid)) {
        mesh.level('megaConcrete', rect, height - 0.01, 'down');
        context.placement.reserve(rect);
    }
};

/**
 * Compression after the vastness: a slot of corridor two or three metres wide and under three high, cut
 * through solid mass, its ceiling a lowered slab with the whole weight of the structure above it, a
 * strip of daylight at one end the only way to tell which. Every opening of the room is let in by a short cut
 * from the slot.
 */
const lowPassage: Archetype = {
    zone: 'megastructure',
    label: 'Low passage',
    takesStairs: false,
    weight: 1.2,
    build: (context) => {
        const { size, random, mesh } = context;
        const frame = axisFrame(preferredAxis(context));
        const [width, height] = [random.range(2, 3), random.range(2.4, 2.8)];
        const middle = size / 2 + random.range(-1.8, 1.8);
        const [near, far] = [middle - width / 2, middle + width / 2];
        const { free, cuts } = passageCuts(context, frame, [near, far]);
        addMass(context, free, height);

        for (let along = 1.8; along < size - 1.5; along += 3) {
            if (cuts.some(([from, to]) => along + 0.25 > from - 0.4 && along - 0.25 < to + 0.4)) continue;

            for (const across of [[near, near + 0.16] as Vec2, [far - 0.16, far] as Vec2]) {
                const rib = frame.rect([along - 0.25, along + 0.25], across);
                mesh.box('megaConcrete', [rib.x0, 0, rib.z0], [rib.x1, height - 0.01, rib.z1]);
            }
        }
        const lit = random.chance(0.5);
        const strip = frame.rect(lit ? [size - 3.6, size - 1.2] : [1.2, 3.6], [near + 0.3, far - 0.3]);
        const [sx, sz] = [(strip.x0 + strip.x1) / 2, (strip.z0 + strip.z1) / 2];
        addGlow(context, 'stripLight', { lightPosition: [sx, height - 0.5, sz], candela: 15 }, (slot) =>
            mesh.level(slot, strip, height - 0.02, 'down'),
        );
        const [a, b] = [frame.point(0.2, near + 0.3), frame.point(size - 0.2, near + 0.3)];
        mesh.tube('metalRust', [a[0], height - 0.3, a[1]], [b[0], height - 0.3, b[1]], 0.08, 8);
        mesh.level('grating', frame.rect([0.3, size - 0.3], [middle - 0.3, middle + 0.3]), 0.005);
        const [bx, bz] = frame.point(lit ? 4.8 : size - 4.8, middle);
        coldBulb(context, [bx, height - 0.45, bz]);
    },
};

export const megastructureSpaces = {
    archChasm,
    rooftopSea,
    lightWell,
    lowPassage,
    monolithStreet,
} satisfies Record<string, Archetype>;
