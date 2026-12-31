import type { MaterialKey } from '../../materials/materialCatalog';
import { middleOfSpan } from '../../shared/math';
import { rectBetween } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { flickeringLight, steadyLight } from '../../types/lights';
import { type Side, sides } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { openSpanOf, wallFaceNormal } from '../edgeFrame';
import { addSlab, type GuardOptions } from './organic';
import { addPaintedDoor, type PaintedDoorLook } from './paintedDoors';
import { addSwitchback, type StairFinish } from './stairs';

/**
 * A deck-access block: a long slab of flats standing against one side of an open-air chunk, every floor
 * reached along an open walkway on its front, the first of them up an outside stair. Ground floors hold
 * shuttered shops, and a passage cuts through where the chunk's edge has a way through.
 */

export type DeckBlockOptions = {
    side: Side;
    /** Metres along the side where a passage runs through the ground floor. */
    passage?: Vec2;
    /** How tall each floor is, how many walkways there are, the block's depth and the walkways'. */
    storey: number;
    levels: number;
    depth: number;
    deck: number;
    materials: { wall: MaterialKey; deck: MaterialKey; soffit: MaterialKey; door: MaterialKey; frame: MaterialKey };
    /** The outside stair, where it is not of the deck's own concrete behind a painted railing. */
    stair?: { material: MaterialKey; sideMaterial?: MaterialKey; finish?: StairFinish; guard?: GuardOptions };
};

/** Positions measured along the side and in from it. */
type SideFrame = {
    point: (along: number, depth: number) => Vec2;
    at: (along: number, height: number, depth: number) => Vec3;
    rect: (along: Vec2, depth: Vec2) => Rect;
    /** Headings, in radians, of increasing `along` and increasing depth. */
    alongHeading: number;
    inwardHeading: number;
};

const sideFrame = (side: Side, size: number): SideFrame => {
    const point = (along: number, depth: number): Vec2 => {
        switch (side) {
            case 'n':
                return [along, depth];
            case 's':
                return [along, size - depth];
            case 'w':
                return [depth, along];
            case 'e':
                return [size - depth, along];
        }
    };
    const inwardHeading = { n: Math.PI / 2, s: -Math.PI / 2, w: 0, e: Math.PI }[side];
    return {
        point,
        at: (along, height, depth) => {
            const [x, z] = point(along, depth);
            return [x, height, z];
        },
        rect: ([a0, a1], [d0, d1]) => {
            const [p, q] = [point(a0, d0), point(a1, d1)];
            return rectBetween(p, q);
        },
        alongHeading: side === 'n' || side === 's' ? 0 : Math.PI / 2,
        inwardHeading,
    };
};

/** What a panel on the block's front is made of, and its frame. */
type PanelMaterials = { face: MaterialKey; trim: MaterialKey };

/** A flat panel on the block's front: a door, window or shutter. */
const panelFace = (
    context: ChunkContext,
    frame: SideFrame,
    side: Side,
    depth: number,
    [a0, a1]: Vec2,
    [h0, h1]: Vec2,
    material: MaterialKey,
): void => {
    const face = depth + 0.012;
    context.mesh.quad(
        material,
        [frame.at(a0, h0, face), frame.at(a1, h0, face), frame.at(a1, h1, face), frame.at(a0, h1, face)],
        wallFaceNormal(side),
        [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
        ],
    );
};

/** The frame round a panel on the block's front, open at its foot. */
const panelTrim = (
    context: ChunkContext,
    frame: SideFrame,
    depth: number,
    [a0, a1]: Vec2,
    [h0, h1]: Vec2,
    material: MaterialKey,
): void => {
    const trim = 0.08;
    const box = (along: Vec2, heights: Vec2) =>
        context.mesh.box(material, frame.at(along[0], heights[0], depth), frame.at(along[1], heights[1], depth + 0.06));
    box([a0 - trim, a0], [h0, h1 + trim]);
    box([a1, a1 + trim], [h0, h1 + trim]);
    box([a0, a1], [h1, h1 + trim]);
};

/** The block's solid mass, with a passage through its ground floor if asked. */
const addMass = (context: ChunkContext, frame: SideFrame, options: DeckBlockOptions, roof: number): void => {
    const { size } = context;
    const { passage, depth, side } = options;
    const hidden = [side, 'top', 'bottom'] as const;
    const pieces: Vec2[] = passage
        ? [
              [0, passage[0]],
              [passage[1], size],
          ]
        : [[0, size]];
    for (const piece of pieces) {
        if (piece[1] - piece[0] < 0.05) continue;
        const rect = frame.rect(piece, [0, depth]);
        context.mesh.box(options.materials.wall, [rect.x0, 0, rect.z0], [rect.x1, roof, rect.z1], hidden);
        context.addBoxCollider(rect);
    }
    if (!passage) return;

    const top = options.storey - 0.4;
    const rect = frame.rect(passage, [0, depth]);
    context.mesh.box(options.materials.wall, [rect.x0, top, rect.z0], [rect.x1, roof, rect.z1], [side, 'top']);
    context.addBoxCollider(rect, { bottom: top });
};

/** Doors and windows in bays along every floor; shutters and doors on the ground, lit by a few lamps. */
const addFront = (context: ChunkContext, frame: SideFrame, options: DeckBlockOptions, walkable: number): void => {
    const { size, random } = context;
    const { depth, storey, levels, passage, side, materials } = options;
    const bay = 3.2;
    const count = Math.floor((size - 0.8) / bay);
    const door = { face: materials.door, trim: materials.frame };
    for (let level = 0; level <= levels; level++) {
        const floor = level * storey;
        for (let index = 0; index < count; index++) {
            const middle = 0.4 + bay * (index + 0.5);
            if (level === 0 && passage && middle + 1.5 > passage[0] && middle - 1.5 < passage[1]) continue;
            // A door painted on the front, tried from the ground or from a walkway someone can stand on.
            const tried = (span: Vec2, heights: Vec2, look: PaintedDoorLook, materials: PanelMaterials) => {
                const doorway = {
                    from: frame.at(span[0], heights[0], depth),
                    to: frame.at(span[1], heights[0], depth),
                    height: heights[1] - heights[0],
                    out: wallFaceNormal(side),
                };
                if (level <= walkable)
                    addPaintedDoor(context, doorway, look, () =>
                        panelFace(context, frame, side, depth, span, heights, materials.face),
                    );
                else panelFace(context, frame, side, depth, span, heights, materials.face);
                panelTrim(context, frame, depth, span, heights, materials.trim);
            };
            if (level === 0 && random.chance(0.6)) {
                tried(
                    [middle - 1.3, middle + 1.3],
                    [0, 2.6],
                    { style: 'metal', manner: 'shutter', motion: 'sink' },
                    { face: 'metalPaint', trim: materials.frame },
                );
                continue;
            }
            tried([middle - 1.25, middle - 0.35], [floor, floor + 2.1], { style: 'metal' }, door);
            const window = random.chance(0.18) ? 'litWindow' : 'darkWindow';
            const pane: [Vec2, Vec2] = [
                [middle + 0.05, middle + 1.35],
                [floor + 0.95, floor + 2.15],
            ];
            panelFace(context, frame, side, depth, ...pane, window);
            panelTrim(context, frame, depth, ...pane, materials.frame);
            if (level > walkable || !random.chance(0.55)) continue;

            const lamp = frame.at(middle - 0.8, floor + 2.45, depth + 0.1);
            context.mesh.box(
                'bulbWarm',
                [lamp[0] - 0.12, lamp[1] - 0.06, lamp[2] - 0.12],
                [lamp[0] + 0.12, lamp[1] + 0.06, lamp[2] + 0.12],
            );
            context.addLight(frame.at(middle - 0.8, floor + 2.2, depth + 0.6), {
                color: 0xffc98a,
                candela: 4,
                behavior: random.chance(0.15) ? flickeringLight : steadyLight,
            });
        }
    }
};

/** A walkway nobody can reach: its slab and parapet only, seen from below. */
const addOutOfReachDeck = (context: ChunkContext, frame: SideFrame, options: DeckBlockOptions, top: number) => {
    const { size } = context;
    const { depth, deck, materials } = options;
    const slab = frame.rect([0.4, size - 0.4], [depth, depth + deck]);
    context.mesh.box(materials.deck, [slab.x0, top - 0.28, slab.z0], [slab.x1, top, slab.z1], ['bottom']);
    context.mesh.level(materials.soffit, slab, top - 0.28, 'down');
    const parapet = frame.rect([0.4, size - 0.4], [depth + deck - 0.18, depth + deck]);
    context.mesh.box(materials.deck, [parapet.x0, top, parapet.z0], [parapet.x1, top + 1.05, parapet.z1], ['bottom']);
};

type StairPlan = { landing: number; heading: number; hand: 1 | -1; footprint: Rect; width: number; gap: number };

/** Where the stair to the first walkway goes, at whichever end keeps clear of the chunk's openings. */
const planStair = (context: ChunkContext, frame: SideFrame, options: DeckBlockOptions): StairPlan | undefined => {
    const { size } = context;
    const { depth, deck, storey, side } = options;
    const width = deck - 0.25;
    const gap = 0.3;
    const length = Math.ceil(storey / 2 / 0.18) * 0.3 + width + 0.4;
    const reach = depth + deck / 2 + width * 1.5 + gap + 0.4;
    const ends: { end: Side; landing: number; heading: number }[] = [
        { end: side === 'n' || side === 's' ? 'w' : 'n', landing: 0.4 + length, heading: frame.alongHeading + Math.PI },
        { end: side === 'n' || side === 's' ? 'e' : 's', landing: size - 0.4 - length, heading: frame.alongHeading },
    ];
    const passage = options.passage;
    const ordered = passage && middleOfSpan(passage) < size / 2 ? ends.reverse() : ends;
    for (const { end, landing, heading } of ordered) {
        if (blocksOpening(context, side, end, reach + 0.6)) continue;
        if (passage && landing - length < passage[1] + 1 && landing + length > passage[0] - 1) continue;

        const inward: Vec2 = [Math.cos(frame.inwardHeading), Math.sin(frame.inwardHeading)];
        const toward = (hand: number) =>
            Math.cos(heading + (hand * Math.PI) / 2) * inward[0] + Math.sin(heading + (hand * Math.PI) / 2) * inward[1];
        const hand: 1 | -1 = toward(1) < 0 ? 1 : -1;
        const along: Vec2 = landing < size / 2 ? [0.2, landing] : [landing, size - 0.2];
        return { landing, heading, hand, footprint: frame.rect(along, [depth, reach]), width, gap };
    }
    return undefined;
};

/** Whether anything built within `depth` metres of `side` would stand in an opening of the side `end`. */
const blocksOpening = (context: ChunkContext, side: Side, end: Side, depth: number): boolean => {
    const { shape } = context.info.edges[end];
    if (shape.kind === 'open' || shape.kind === 'wall') return false;
    const span = openSpanOf(shape);
    if (!span) return false;
    const fromSide = side === 'n' || side === 'w' ? span : [context.size - span[1], context.size - span[0]];
    return fromSide[0] < depth;
};

/** The walkable first walkway and the stair up to it, or a walkway out of reach when no stair fits. */
const addFirstDeck = (context: ChunkContext, frame: SideFrame, options: DeckBlockOptions): boolean => {
    const { size } = context;
    const { depth, deck, storey, materials } = options;
    const stair = planStair(context, frame, options);
    if (!stair) {
        addOutOfReachDeck(context, frame, options, storey);
        return false;
    }
    const fromStart = stair.landing < size / 2;
    const [a0, a1] = fromStart ? [stair.landing, size - 0.4] : [0.4, stair.landing];
    const outline = [
        frame.point(a0, depth),
        frame.point(a1, depth),
        frame.point(a1, depth + deck),
        frame.point(a0, depth + deck),
    ];
    addSlab(context, outline, storey, {
        thickness: 0.28,
        material: materials.deck,
        sideMaterial: materials.deck,
        underside: materials.soffit,
        guard: { style: 'parapet', material: materials.deck },
        openEdges: [0, fromStart ? 3 : 1],
    });
    addSwitchback(context, {
        start: frame.point(stair.landing, depth + deck / 2 + stair.width + stair.gap),
        heading: stair.heading,
        width: stair.width,
        heights: [0, storey / 2, storey],
        gap: stair.gap,
        hand: stair.hand,
        material: options.stair?.material ?? materials.deck,
        sideMaterial: options.stair?.sideMaterial ?? materials.deck,
        finish: options.stair?.finish,
        guard: options.stair?.guard ?? { style: 'railing', material: 'metalPaint' },
    });
    context.placement.reserve(stair.footprint);
    return true;
};

/** Piers down the walkways' outer edge, clear of the passage and the stair. */
const addPiers = (context: ChunkContext, frame: SideFrame, options: DeckBlockOptions, top: number) => {
    const { size } = context;
    const { depth, deck, passage, materials } = options;
    for (let along = 0.4 + 3.2; along < size - 0.5; along += 3.2) {
        if (passage && along > passage[0] - 1 && along < passage[1] + 1) continue;
        const rect = frame.rect([along - 0.16, along + 0.16], [depth + deck - 0.32, depth + deck]);
        if (!context.placement.isFree(rect, { borderMargin: 0, ignoreDoorways: true })) continue;
        context.mesh.roundedPillar(materials.deck, rect, [0, top], context.edgeRadius, ['bottom']);
        context.addBoxCollider(rect);
    }
};

/** Builds the block and returns the floor it takes, walkways and stair included. */
export const addDeckBlock = (context: ChunkContext, options: DeckBlockOptions): Rect => {
    const { size } = context;
    const frame = sideFrame(options.side, size);
    const { storey, levels, depth, deck } = options;
    const roof = (levels + 1) * storey + 0.6;
    addMass(context, frame, options, roof);
    const walkable = addFirstDeck(context, frame, options) ? 1 : 0;
    for (let level = 2; level <= levels; level++) addOutOfReachDeck(context, frame, options, level * storey);
    addFront(context, frame, options, walkable);
    addPiers(context, frame, options, levels * storey + 1.05);
    const taken = frame.rect([0, size], [0, depth + deck + 0.3]);
    context.placement.reserve(taken);
    return taken;
};

/** The sides a deck block could stand against, best first: solid walls, then ways through, then open edges. */
export const deckBlockSides = (context: ChunkContext, depth: number): Side[] => {
    const rank = { wall: 0, door: 1, wide: 1, open: 2 } as const;
    return sides
        .filter((side) => {
            const ends: Side[] = side === 'n' || side === 's' ? ['w', 'e'] : ['n', 's'];
            return !ends.some((end) => blocksOpening(context, side, end, depth + 0.4));
        })
        .sort((a, b) => rank[context.edgeKind(a)] - rank[context.edgeKind(b)]);
};

/** The way through a block against `side`: lined up with the chunk's opening there, or anywhere on an open side. */
export const deckBlockPassage = (context: ChunkContext, side: Side): Vec2 | undefined => {
    const { shape } = context.info.edges[side];
    if (shape.kind === 'wall') return undefined;
    if (shape.kind === 'open') {
        const width = context.random.range(3, 4);
        const start = context.random.range(4, context.size - 4 - width);
        return [start, start + width];
    }
    return [Math.max(0.3, shape.start - 0.3), Math.min(context.size - 0.3, shape.end + 0.3)];
};
