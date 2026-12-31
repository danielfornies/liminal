import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { raisedOpenings } from '../../construction/elements/levels';
import { addPlatform } from '../../construction/elements/platforms';
import { addPool } from '../../construction/elements/pool';
import { addSkylight } from '../../construction/elements/structure';
import { addDeck, addGreatPlinth, addLightSlit, addStoneBench, slotAbove } from '../../construction/props/amberProps';
import { onAxis } from '../../shared/geometry';
import { middleOfSpan } from '../../shared/math';
import { expandRect, rectAround, rectOf, rectsOverlap, subtractRects } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { type Side, sides } from '../../types/world';
import { pickPiece } from '../artworks';
import { amberRoomArchetypes } from './amberRooms';
import type { Archetype } from './archetype';
import { type AxisFrame, alongWall, axisFrame, preferredAxis } from './recipes';

/** The pool's finish here: dark polished tile under tea-coloured water, with gold lamps under it. */
const amberPool = {
    coping: 'amberStone',
    tile: 'amberFloor',
    water: 'amberWater',
    light: 'amberGlow',
} as const;

const beamMaterial = 'amberShaft';

/** Sides whose opening stands above the floor, where a balcony and its stair already hold the wall. */
const raisedSides = (context: ChunkContext): Side[] => raisedOpenings(context).map((opening) => opening.side);

/** A slab of stone from the chunk's edge `depth` metres in along `side`, the full length of the wall. */
const bandAlong = (context: ChunkContext, side: Side, depth: number): Rect => {
    const { size } = context;
    switch (side) {
        case 'n':
            return rectOf(0, 0, size, depth);
        case 's':
            return rectOf(0, size - depth, size, size);
        case 'w':
            return rectOf(0, 0, depth, size);
        case 'e':
            return rectOf(size - depth, 0, size, size);
    }
};

/**
 * Tall slits of gold light in each solid wall, `count` of them spread along it, from just off the floor to
 * a little under the ceiling.
 */
const slitsInWalls = (context: ChunkContext, count: number): void => {
    const { random, size, ceilingHeight } = context;
    for (const side of sides) {
        if (context.edgeKind(side) !== 'wall') continue;

        for (let slit = 0; slit < count; slit++) {
            const along = ((slit + 0.5) / count) * size + random.range(-0.6, 0.6);
            addLightSlit(context, side, along, [1.2, ceilingHeight - random.range(1.4, 3)]);
        }
    }
};

/**
 * Timber causeways across a pool, one from every opening at the floor's level, each running straight in
 * from the wall and turning at the middle of the room to the island there. A causeway never lies over
 * another, so the boards meet cleanly where they cross.
 */
const layCauseways = (context: ChunkContext, island: Rect, width: number): void => {
    const { random, size } = context;
    const middle = size / 2;
    const half = width / 2;
    const laid: Rect[] = [island];
    const deck = (rect: Rect) => {
        for (const piece of subtractRects(rect, laid)) addDeck(context, piece);
        laid.push(rect);
    };
    addDeck(context, island);
    const raised = raisedSides(context);
    for (const side of sides) {
        const span = openSpanOf(context.info.edges[side].shape);
        if (!span || raised.includes(side)) continue;

        const open = context.edgeKind(side) === 'open';
        const along = open ? random.range(4, size - 4) : middleOfSpan(span);
        const lower = Math.min(along, middle);
        const upper = Math.max(along, middle);
        if (side === 'n') deck(rectOf(along - half, 0, along + half, middle + half));
        else if (side === 's') deck(rectOf(along - half, middle - half, along + half, size));
        else if (side === 'w') deck(rectOf(0, along - half, middle + half, along + half));
        else deck(rectOf(middle - half, along - half, size, along + half));
        if (side === 'n' || side === 's') deck(rectOf(lower - half, middle - half, upper + half, middle + half));
        else deck(rectOf(middle - half, lower - half, middle + half, upper + half));
    }
};

/**
 * A hall given over to still water: a pool filling most of the floor, gold light under it throwing ripples
 * up the stone, timber causeways from every doorway to a square island in the middle, tall slits of light
 * in the walls and one slanting shaft of sun from a slot in the roof coming to rest on the island.
 */
const waterHall: Archetype = {
    zone: 'amberHalls',
    label: 'Water hall',
    weight: 4,
    build: (context) => {
        const { random, size } = context;
        const inset = random.range(2.6, 3.2);
        const pool = rectOf(inset, inset, size - inset, size - inset);
        const stepsFrom = sides.find((side) => context.edgeKind(side) === 'wall');
        addPool(context, pool, { depth: 1.1, copingWidth: 0.35, stepsFrom, finish: amberPool });
        const middle = size / 2;
        const island = rectAround([middle, middle], random.range(1.6, 2.1));
        layCauseways(context, island, 1.8);
        slitsInWalls(context, 3);
        const slot = slotAbove(context, [middle, middle], [0.6, 1.5]);
        addSkylight(context, slot, { mullionSpacing: 30, shaftHeight: 1.6, beam: beamMaterial });
    },
};

/** How many tiers the atrium's walls step in, and by how much each time. */
const tierStep = 0.7;

/** The thin strip along the face of a ledge `piece` thrust out from `side`, where a seam of light runs. */
const glowAlong = (piece: Rect, side: Side): Rect => {
    switch (side) {
        case 'n':
            return rectOf(piece.x0, piece.z1, piece.x1, piece.z1 + 0.04);
        case 's':
            return rectOf(piece.x0, piece.z0 - 0.04, piece.x1, piece.z0);
        case 'w':
            return rectOf(piece.x1, piece.z0, piece.x1 + 0.04, piece.z1);
        case 'e':
            return rectOf(piece.x0 - 0.04, piece.z0, piece.x0, piece.z1);
    }
};

/**
 * Great ledges stepping into the room up the walls, each tier tall as the rest of the wall and thrust
 * further than the one below: the hall narrows as it rises, an inverted ziggurat. The slot in the roof is
 * left clear, and the tiers begin above any opening in the wall.
 */
const steppedWalls = (context: ChunkContext, slot: Rect, tiers: number): void => {
    const { mesh, ceilingHeight } = context;
    const clear = expandRect(slot, 0.4);
    for (const side of sides) {
        const edge = context.info.edges[side];
        const first = Math.max(6, edge.shape.kind === 'wall' ? 0 : edge.level + 4.6);
        const spacing = (ceilingHeight - 3 - first) / tiers;
        if (spacing < 1.4) continue;

        for (let tier = 0; tier < tiers; tier++) {
            const bottom = first + tier * spacing;
            const depth = 0.12 + tierStep * (tier + 1);
            for (const piece of subtractRects(bandAlong(context, side, depth), [clear])) {
                mesh.box('amberStone', [piece.x0, bottom, piece.z0], [piece.x1, ceilingHeight, piece.z1], ['top']);
                const strip = glowAlong(piece, side);
                mesh.box('amberGlowDim', [strip.x0, bottom, strip.z0], [strip.x1, bottom + 0.1, strip.z1]);
            }
        }
    }
};

/** A great plinth at `position` with one piece of art standing on it, shown like the one thing worth owning. */
const showOnPlinth = (context: ChunkContext, position: Vec2): void => {
    const { random } = context;
    const height = addGreatPlinth(context, position, 1.3, random.range(0.9, 1.3));
    // Only what fits the floor kept round the plinth, so nothing great spills across the way through.
    let piece = pickPiece(context, random, random.chance(0.6) ? 'large' : 'colossal');
    for (let attempt = 0; attempt < 4 && piece && Math.max(...piece.half) > 2.1; attempt++)
        piece = pickPiece(context, random, 'large');
    if (!piece || Math.max(...piece.half) > 2.1) return;

    piece.draw({ position, turns: 0, elevation: height });
    context.addSight(position, Math.max(...piece.half), piece.tone, piece.motif);
};

/**
 * A square shaft of a room, three storeys of blank stone going up into the dark, its walls stepping in as
 * they rise in great ledges, and a strong amber beam falling through a square in the roof onto a plinth
 * where one piece is shown. Stone benches stand along the sides, in shadow.
 */
const steppedAtrium: Archetype = {
    zone: 'amberHalls',
    label: 'Stepped atrium',
    weight: 2,
    build: (context) => {
        const { random } = context;
        context.raiseCeiling(random.pick([20, 22, 24]));
        const candidates: Vec2[] = [
            [5, 4.5],
            [4, 6],
            [6, 3.5],
            [3.6, 3.6],
        ];
        const standing = candidates.find((point) => context.placement.claim(rectAround(point, 2.4)));
        const target = standing ?? candidates[0];
        const slot = slotAbove(context, target, [1.5, 1.5]);
        steppedWalls(context, slot, 3);
        addSkylight(context, slot, { mullionSpacing: 30, shaftHeight: 2, beam: beamMaterial });
        if (standing) showOnPlinth(context, standing);
        for (const side of sides) {
            if (context.edgeKind(side) !== 'wall' && raisedSides(context).includes(side)) continue;
            alongWall(context, side, 5, [2.4, 0.6], (position, turns) => {
                if (random.chance(0.7)) addStoneBench(context, { position, turns }, 2.4);
            });
        }
        slitsInWalls(context, 2);
    },
};

/**
 * A long hall of massive stone fins standing out from one wall with tall slits of light between them, the
 * roof opened in narrow slots that lay parallel bars of sun across the floor, and along the opposite wall
 * a long narrow channel of still water throwing its ripples up the stone.
 */
const slitGallery: Archetype = {
    zone: 'amberHalls',
    label: 'Slit gallery',
    weight: 2.5,
    build: (context) => {
        const { random, size, ceilingHeight } = context;
        const frame = axisFrame(preferredAxis(context));
        const finSide = random.pick(frame.acrossSides);
        const channelSide = finSide === frame.acrossSides[0] ? frame.acrossSides[1] : frame.acrossSides[0];
        const finsLow = finSide === frame.acrossSides[0];
        const fromWall = (distance: number) => (finsLow ? distance : size - distance);
        const raised = raisedSides(context);
        const slotsHalf = onAxis(frame.axis, 0.35, 1.5);
        if (!raised.includes(channelSide)) {
            const channel = frame.rect([2, size - 2], finsLow ? [size - 4.8, size - 3.2] : [3.2, 4.8]);
            addPool(context, channel, { depth: 0.9, copingWidth: 0.3, finish: amberPool });
        }
        for (let along = 1.6; along < size - 1; along += 3.2) {
            const [near, far] = [fromWall(0.12), fromWall(2.6)];
            const fin = frame.rect([along - 0.75, along + 0.75], [Math.min(near, far), Math.max(near, far)]);
            const solid =
                !raised.includes(finSide) &&
                [along - 1.6, along, along + 1.6].every((point) => {
                    const span = openSpanOf(context.info.edges[finSide].shape);
                    return !span || point < span[0] - 0.9 || point > span[1] + 0.9;
                });
            if (!solid || !context.placement.claim(fin, { borderMargin: 0.1 })) continue;

            context.mesh.box('amberStone', [fin.x0, 0, fin.z0], [fin.x1, ceilingHeight, fin.z1], ['top']);
            context.addBoxCollider(fin);
            addLightSlit(context, finSide, along + 1.6, [1, ceilingHeight - 2], 0.4);
        }
        const slots: Rect[] = [];
        for (const along of [2, 4.7, 7.4, 10.1]) {
            const target = frame.point(along, size / 2);
            const slot = slotAbove(context, target, slotsHalf);
            if (slots.some((other) => rectsOverlap(expandRect(other, 0.5), slot))) continue;

            slots.push(slot);
            addSkylight(context, slot, { mullionSpacing: 30, shaftHeight: 1.6, beam: beamMaterial });
        }
        slitsInWalls(context, 2);
    },
};

/**
 * One stack of bronze drawers, `block` on the floor and eight to eleven metres tall, its long faces ruled
 * in drawers and pricked here and there with a point of amber.
 */
const drawerStack = (context: ChunkContext, frame: AxisFrame, block: Rect): void => {
    const { random, mesh } = context;
    const height = random.range(8, 11);
    mesh.box('amberBronze', [block.x0, 0, block.z0], [block.x1, height, block.z1], ['top']);
    mesh.box('amberStone', [block.x0 - 0.04, 0, block.z0 - 0.04], [block.x1 + 0.04, 0.3, block.z1 + 0.04], ['bottom']);
    context.addBoxCollider(block);
    const faces = frame.axis === 'x' ? [block.z0, block.z1] : [block.x0, block.x1];
    for (let drawer = 1; drawer < height / 0.9; drawer++) {
        const y = drawer * 0.9;
        for (const [index, face] of faces.entries()) {
            const out = index ? 0.025 : -0.025;
            if (frame.axis === 'x') mesh.box('amberStone', [block.x0, y, face], [block.x1, y + 0.03, face + out]);
            else mesh.box('amberStone', [face, y, block.z0], [face + out, y + 0.03, block.z1]);
        }
    }
    for (let pin = random.integer(2, 5); pin > 0; pin--) {
        const [a, y] = [random.range(0.3, 3.1), random.range(1.2, height - 1)];
        const face = random.chance(0.5) ? 0 : 1;
        const [px, pz] =
            frame.axis === 'x'
                ? [block.x0 + a, face ? block.z1 : block.z0 - 0.05]
                : [face ? block.x1 : block.x0 - 0.05, block.z0 + a];
        mesh.box('amberGlow', [px, y, pz], [px + 0.05, y + 0.05, pz + 0.05]);
    }
};

/**
 * A low platform in the middle of the stacks with a long bronze table on it under one hung lamp, and a thread
 * of sun coming down through the roof onto it. Returns the platform.
 */
const readingPlatform = (context: ChunkContext, frame: AxisFrame): Rect => {
    const { mesh, ceilingHeight, size } = context;
    const middle = size / 2;
    const platform = frame.rect([5.2, 10.8], [5.2, 10.8]);
    addPlatform(context, platform, {
        height: 0.36,
        material: 'amberWood',
        sideMaterial: 'amberStone',
        railing: false,
    });
    const table = frame.rect([6.6, 9.4], [7.5, 8.5]);
    mesh.box('amberBronze', [table.x0, 0.36, table.z0], [table.x1, 1.1, table.z1]);
    context.addBoxCollider(table);
    const lamp = frame.point(middle, middle);
    mesh.box('amberBronze', [lamp[0] - 0.015, 2.5, lamp[1] - 0.015], [lamp[0] + 0.015, ceilingHeight, lamp[1] + 0.015]);
    mesh.box('amberGlow', [lamp[0] - 0.3, 2.4, lamp[1] - 0.3], [lamp[0] + 0.3, 2.5, lamp[1] + 0.3]);
    context.addLight([lamp[0], 2.2, lamp[1]], { color: 0xffa83c, candela: 18, behavior: steadyLight });
    const slot = slotAbove(context, [middle, middle], [0.3, 0.3]);
    addSkylight(context, slot, { mullionSpacing: 30, shaftHeight: 1.6, beam: beamMaterial });
    return platform;
};

/**
 * A dim deep hall of tall bronze drawer stacks in rows, narrow aisles between them barely wide enough for
 * one, a pin-point of amber here and there on the dark faces, and in the middle a low platform with a long
 * table under a single hung lamp and a thread of sun coming down onto it.
 */
const archive: Archetype = {
    zone: 'amberHalls',
    label: 'Archive',
    weight: 1.5,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const platform = readingPlatform(context, frame);
        const cleared = expandRect(platform, 0.8);
        const lit: Vec2[] = [];
        for (let row = 0; row < 5; row++) {
            const across = 2.3 + row * 2.6;
            for (const along of [1.3, 6.3, 11.3]) {
                const block = frame.rect([along, along + 3.4], [across, across + 1]);
                if (rectsOverlap(block, cleared) || !context.placement.claim(block)) continue;

                drawerStack(context, frame, block);
                lit.push([block.x0, block.z0]);
            }
        }
        for (const [x, z] of lit.filter(() => random.chance(0.25)).slice(0, 5)) {
            const spot: Vec2 = [Math.min(size - 1, Math.max(1, x - 0.8)), Math.min(size - 1, Math.max(1, z - 0.8))];
            if (context.isClear(rectAround(spot, 0.3)))
                context.addLight([spot[0], 2.4, spot[1]], { color: 0xff9a30, candela: 5, behavior: steadyLight });
        }
    },
};

export const amberHallArchetypes = {
    waterHall,
    steppedAtrium,
    slitGallery,
    archive,
    ...amberRoomArchetypes,
} satisfies Record<string, Archetype>;
