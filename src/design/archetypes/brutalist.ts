import type { ChunkContext } from '../../construction/ChunkContext';
import { otherAxis } from '../../construction/edgeFrame';
import { addGallery, gallerySides } from '../../construction/elements/galleries';
import { addBareBulb } from '../../construction/elements/lighting';
import {
    addEdgeGuard,
    addPathGuard,
    addPathWall,
    addShaft,
    addSlab,
    orientedRect,
    polar,
} from '../../construction/elements/organic';
import { addPlatform, addSunkenFloor } from '../../construction/elements/platforms';
import { addSwitchback, addWellStair } from '../../construction/elements/stairs';
import { addColumn, addSkylight } from '../../construction/elements/structure';
import { addCeilingBeams } from '../../construction/elements/vaults';
import { addWallPanel } from '../../construction/elements/wallDecor';
import { addBench, addPlant } from '../../construction/props/spaProps';
import { rectAround, rectCenter } from '../../shared/rect';
import type { Axis, Rect, Vec2 } from '../../types/geometry';
import { addArtwork, pickPiece } from '../artworks';
import { placeSeat } from '../seating';
import type { Archetype } from './archetype';
import { axisFrame, gridCenters, preferredAxis, quarterTurns, randomTurns, solidSides } from './recipes';

/** Deep beams across the room with a strip of sky between each pair, light raking down between them. */
const beamsAndSlots = (context: ChunkContext, beamAxis: Axis, spacing = 4): void => {
    const { size } = context;
    addCeilingBeams(context, { x0: 0, z0: 0, x1: size, z1: size }, [beamAxis], {
        spacing,
        width: 0.5,
        depth: 1.3,
        material: 'boardConcrete',
    });
    const frame = axisFrame(beamAxis);
    for (let across = spacing; across < size - 0.1; across += spacing) {
        if (context.random.chance(0.7))
            addSkylight(context, frame.rect([0.6, size - 0.6], [across - 0.7, across + 0.7]), {
                mullionSpacing: 3,
                shaftHeight: 2,
            });
    }
};

/**
 * Now and then, with odds `chance`, a monument in the hall: a heroic figure, a head or a hand too big for
 * any statue, a giant kneeling under the beams.
 */
const monument = (context: ChunkContext, chance: number): void => {
    const { random } = context;
    if (random.chance(chance))
        addArtwork(context, random, random.chance(0.45) ? 'colossal' : 'large', {
            clearance: 1.1,
            averted: random.chance(0.3),
        });
};

/** A concrete planter with a plant in it. */
const planter = (context: ChunkContext, center: Vec2): void => {
    if (!context.placement.claim(rectAround(center, 0.7))) return;

    context.addSight(center, 0.7);
    context.mesh.box('boardConcrete', [center[0] - 0.6, 0, center[1] - 0.6], [center[0] + 0.6, 0.55, center[1] + 0.6]);
    context.addBoxCollider(rectAround(center, 0.6));
    addPlant(context, { position: center, turns: 0, elevation: 0.1 }, 1.7);
};

const terraceAtrium: Archetype = {
    zone: 'brutalist',
    label: 'Terrace atrium',
    weight: 2,
    build: (context) => {
        const { size, random } = context;
        const walls = solidSides(context);
        const side = walls.length ? random.pick(walls) : null;
        const height = 2.04;
        if (side) {
            const depth = random.range(3.6, 4.6);
            const span: Vec2 = [2.6, size - 2.6];
            const terrace = {
                n: { x0: span[0], z0: 0.12, x1: span[1], z1: depth },
                s: { x0: span[0], z0: size - depth, x1: span[1], z1: size - 0.12 },
                w: { x0: 0.12, z0: span[0], x1: depth, z1: span[1] },
                e: { x0: size - depth, z0: span[0], x1: size - 0.12, z1: span[1] },
            }[side] satisfies Rect;
            const stairsSide = { n: 's', s: 'n', w: 'e', e: 'w' } as const;
            addPlatform(context, terrace, {
                height,
                material: 'polishedConcrete',
                sideMaterial: 'boardConcrete',
                stairs: [{ side: stairsSide[side], width: 1.8, along: random.pick([5, size - 5]) }],
                railing: { material: 'metalDark', postSpacing: 2 },
            });
        } else {
            const middle = size / 2;
            const frame = axisFrame(preferredAxis(context));
            const terrace = frame.rect([middle - 2.4, middle + 2.4], [middle - 1.6, middle + 1.6]);
            addPlatform(context, terrace, {
                height,
                material: 'polishedConcrete',
                sideMaterial: 'boardConcrete',
                stairs: [{ side: frame.startSide }, { side: frame.endSide }],
                railing: { material: 'metalDark', postSpacing: 2 },
            });
        }
        beamsAndSlots(context, random.chance(0.5) ? 'x' : 'z');
        monument(context, 0.3);
        for (let attempt = 0; attempt < 5; attempt++)
            if (random.chance(0.5)) planter(context, [random.range(2, size - 2), random.range(2, size - 2)]);
        // Benches facing the monument or a planter, or set back against a wall looking out over the hall.
        const benches = random.integer(1, 3);
        for (let bench = 0; bench < benches; bench++) {
            const placement = placeSeat(context, random, [2, 0.5], 0.8);
            if (placement) addBench(context, placement, 2);
        }
    },
};

const sunkenForum: Archetype = {
    zone: 'brutalist',
    label: 'Sunken forum',
    weight: 2,
    build: (context) => {
        const { size, random } = context;
        const middle = size / 2;
        const half = random.range(3.4, 4.2);
        const depth = random.pick([1.02, 1.36]);
        const pit = rectAround([middle, middle], half);
        addSunkenFloor(context, pit, {
            depth,
            floor: 'polishedConcrete',
            wall: 'boardConcrete',
            stairs: ['n', 's', 'e', 'w'],
        });
        const frame = axisFrame(preferredAxis(context));
        for (const sign of [-1, 1] as const) {
            const across = middle + sign * (half - 0.45);
            addBench(
                context,
                {
                    position: frame.point(middle - 2.4, across),
                    turns: frame.facingAcross(sign === 1 ? -1 : 1),
                    elevation: -depth,
                },
                2.2,
            );
            addBench(
                context,
                {
                    position: frame.point(middle + 2.4, across),
                    turns: frame.facingAcross(sign === 1 ? -1 : 1),
                    elevation: -depth,
                },
                2.2,
            );
        }
        addSkylight(context, rectAround([middle, middle], half - 0.6), { mullionSpacing: 1.5, shaftHeight: 2.4 });
        for (const x of [middle - half - 1.6, middle + half + 1.6]) {
            for (const z of [middle - half - 1.6, middle + half + 1.6]) {
                addColumn(context, [x, z], { style: 'square', radius: 0.5, material: 'boardConcrete' });
            }
        }
        // A piece set in the middle of the pit under its skylight, as the forum was built for.
        const piece = random.chance(0.45)
            ? pickPiece(context, random, 'large', context.ceilingHeight + depth - 0.4)
            : undefined;
        if (piece && Math.max(...piece.half) < 1.6)
            piece.draw({ position: [middle, middle], turns: randomTurns(random), elevation: -depth });
    },
};

const pillarHall: Archetype = {
    zone: 'brutalist',
    label: 'Pillar hall',
    weight: 2,
    build: (context) => {
        const { size, random } = context;
        const spacing = size / 3;
        for (const x of gridCenters(size, spacing)) {
            for (const z of gridCenters(size, spacing)) {
                addColumn(context, [x, z], { style: 'square', radius: 0.62, material: 'boardConcrete' });
            }
        }
        const beamAxis = random.chance(0.5) ? 'x' : 'z';
        addCeilingBeams(context, { x0: 0, z0: 0, x1: size, z1: size }, [beamAxis], {
            spacing,
            width: 1.3,
            depth: 1.6,
            material: 'boardConcrete',
        });
        const frame = axisFrame(otherAxis(beamAxis));
        for (const along of [spacing, spacing * 2]) {
            if (random.chance(0.75))
                addSkylight(context, frame.rect([along - 0.5, along + 0.5], [0.8, size - 0.8]), { mullionSpacing: 4 });
        }
        monument(context, 0.35);
    },
};

/**
 * A square shaft falling out of sight, crossed corner to corner by a bridge, with a stair winding down
 * its walls past landings lit by bare bulbs to a floor far below.
 */
const abyss: Archetype = {
    zone: 'brutalist',
    label: 'Abyss',
    weight: 1.5,
    build: (context) => {
        const { size, random } = context;
        context.raiseCeiling(random.pick([15, 18]));
        const inset = 3;
        const pit: Rect = { x0: inset, z0: inset, x1: size - inset, z1: size - inset };
        const depth = random.pick([11.5, 15.5]);
        const stairWidth = 1.5;
        addShaft(context, pit, { depth, wall: 'boardConcrete', floor: 'concrete' });
        addWellStair(context, pit, {
            width: stairWidth,
            from: 0,
            to: -depth,
            material: 'boardConcrete',
            guard: { style: 'parapet', material: 'boardConcrete', height: 0.95 },
        });
        const span = pit.x1 - pit.x0;
        const bridgeHalf = 1.1;
        const gap = bridgeHalf * Math.SQRT2;
        const perimeter = span * 4;
        addPathGuard(
            context,
            [
                [pit.x0, pit.z0],
                [pit.x1, pit.z0],
                [pit.x1, pit.z1],
                [pit.x0, pit.z1],
            ],
            0,
            {
                closed: true,
                style: 'parapet',
                material: 'boardConcrete',
                gaps: [
                    [span - gap, span + gap],
                    [span * 3 - gap, span * 3 + gap],
                    [perimeter - stairWidth, perimeter],
                ],
            },
        );
        diagonalBridge(context, [pit.x1, pit.z0], [pit.x0, pit.z1], bridgeHalf);
        shaftLights(context, pit, depth);
        beamsAndSlots(context, random.chance(0.5) ? 'x' : 'z', 4);
    },
};

/** A slab bridge from rim corner `from` to rim corner `to`, its ends resting on the floor beyond. */
const diagonalBridge = (context: ChunkContext, from: Vec2, to: Vec2, half: number): void => {
    const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const overhang = 1.2;
    const start = polar(from, angle, -overhang);
    addSlab(context, orientedRect(start, angle, length + overhang * 2, half * 2), 0.02, {
        thickness: 0.7,
        material: 'boardConcrete',
        guard: false,
    });
    for (const sign of [-1, 1]) {
        const edge = (along: number) => polar(polar(start, angle, along), angle + (sign * Math.PI) / 2, half - 0.1);
        addEdgeGuard(context, edge(overhang + half), edge(overhang + length - half), 0.02, {
            style: 'parapet',
            material: 'boardConcrete',
        });
    }
};

/** Bare bulbs down the shaft's walls and one hanging over its floor. */
const shaftLights = (context: ChunkContext, pit: Rect, depth: number): void => {
    const { random } = context;
    const corners: Vec2[] = [
        [pit.x1 - 0.5, pit.z0 + 0.5],
        [pit.x1 - 0.5, pit.z1 - 0.5],
        [pit.x0 + 0.5, pit.z1 - 0.5],
        [pit.x0 + 0.5, pit.z0 + 0.5],
    ];
    for (let level = 1; level * 4.2 < depth; level++) {
        const [x, z] = corners[(level - 1) % 4];
        const state = random.chance(0.2) ? 'flickering' : 'lit';
        addBareBulb(context, [x, -level * 4.2 + 2.1, z], { material: 'sodium', candela: 5, state });
    }
    const [cx, cz] = rectCenter(pit);
    addBareBulb(context, [cx + 1.5, -depth + 2.6, cz - 1.5], {
        material: 'bulbWarm',
        candela: 9,
        cableTop: -depth + 6,
    });
};

/** A square column built of stacked slabs, each turned a little further than the one below. */
const addTwistedColumn = (context: ChunkContext, center: Vec2, radius: number, [bottom, top]: Vec2, twist: number) => {
    const layers = Math.ceil((top - bottom) / 0.42);
    for (let layer = 0; layer < layers; layer++) {
        const angle = (layer / layers) * twist;
        const outline = [0, 1, 2, 3].map((corner) => polar(center, angle + (corner + 0.5) * (Math.PI / 2), radius));
        const [y0, y1] = [layer, layer + 1].map((at) => bottom + ((top - bottom) * at) / layers);
        context.mesh.prism('boardConcrete', outline, [y0, y1 - 0.03]);
    }
    context.addCircleCollider(center, radius * 0.95, { bottom, top });
    context.placement.reserve(rectAround(center, radius + 0.3));
};

/**
 * A cliff of a stair: a switchback rising corner to corner through a towering hall to a balcony nine
 * metres up, beside a column twisting into the dark and a monolith hanging from the roof.
 */
const monolithStair: Archetype = {
    zone: 'brutalist',
    label: 'Monolith stair',
    weight: 1.5,
    build: (context) => {
        const { size, random } = context;
        const ceiling = random.pick([14, 16]);
        context.raiseCeiling(ceiling);
        const turns = random.integer(0, 3);
        const at = quarterTurns(size, turns);
        const heading = -Math.PI / 4 + (turns * Math.PI) / 2;
        const [half, head] = [6.12, 9.36];
        const width = 2.2;
        const guard = { style: 'parapet', material: 'boardConcrete', height: 1 } as const;
        const top = addSwitchback(context, {
            start: at([2.8, 13.2]),
            heading,
            width,
            heights: [0, half, head],
            material: 'boardConcrete',
            guard,
        });
        addSlab(context, orientedRect(top.end, top.heading, 2.6, width), head, {
            thickness: 0.5,
            material: 'boardConcrete',
            guard,
            openEdges: [3],
        });
        const [bx, bz] = polar(top.end, top.heading, 1.6);
        addBareBulb(context, [bx, head + 2.4, bz], { material: 'sodium', candela: 7, cableTop: ceiling });
        const [lx, lz] = polar(top.end, top.heading, 1.3);
        addBareBulb(context, [lx, head - 1.6, lz], { material: 'sodium', candela: 8, cableTop: head - 0.5 });
        addTwistedColumn(context, at([4, 4]), random.range(0.9, 1.2), [0, ceiling], random.range(0.8, 1.6));
        const [mx, mz] = at([12.4, 12.4]);
        const monolith = [0, 1, 2, 3].map((corner) => polar([mx, mz], 0.5 + (corner + 0.5) * (Math.PI / 2), 1.3));
        context.mesh.prism('boardConcrete', monolith, [ceiling - random.range(4, 6), ceiling]);
        beamsAndSlots(context, random.chance(0.5) ? 'x' : 'z', 4);
    },
};

/**
 * Two concrete walls snaking through the hall like a riverbed, the passage between them swelling and
 * pinching, light falling across them in stripes, a long bench following one of the curves.
 */
const curvedGallery: Archetype = {
    zone: 'brutalist',
    label: 'Curved gallery',
    weight: 1.5,
    build: (context) => {
        const { size, random, ceilingHeight } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const period = random.range(9, 12);
        const phase = random.range(0, Math.PI * 2);
        const wave = (along: number, shift: number) => Math.sin(((along / period) * 2 + shift) * Math.PI + phase);
        const path = (base: number, amplitude: number, shift: number, [from, to]: Vec2) =>
            Array.from({ length: Math.round((to - from) / 0.4) + 1 }, (_, index) => {
                const along = from + index * 0.4;
                return frame.point(along, base + amplitude * wave(along, shift));
            });
        const wall = { thickness: 0.35, material: 'boardConcrete', smooth: true } as const;
        addPathWall(context, path(middle - 3.1, 1.3, 0, [2.4, size - 2.4]), { ...wall, height: ceilingHeight });
        addPathWall(context, path(middle + 3.1, 1.3, 0.55, [2.8, size - 2.8]), {
            ...wall,
            height: random.pick([ceilingHeight, 5.5]),
        });
        addPathWall(context, path(middle - 2.2, 1.3, 0, [4, size - 4]), {
            thickness: 0.5,
            height: 0.45,
            material: 'concrete',
            smooth: true,
        });
        beamsAndSlots(context, frame.axis === 'x' ? 'z' : 'x', 3.2);
    },
};

/**
 * A civic atrium three storeys high: a deep concrete gallery round it on square piers, its parapet the
 * only rail, a stair doubling back up to it; steel doors along the gallery, slots of sky above the well.
 */
const galleryAtrium: Archetype = {
    zone: 'brutalist',
    label: 'Gallery atrium',
    weight: 1.5,
    build: (context) => {
        const { random } = context;
        context.raiseCeiling(10);
        const [height, thickness] = [4.6, 0.55];
        const candidates = random.shuffle(gallerySides(context, height, thickness));
        const chosen = candidates.slice(0, Math.max(Math.min(2, candidates.length), random.integer(2, 4)));
        const parapet = { style: 'parapet', material: 'boardConcrete' } as const;
        const gallery =
            chosen.length >= 2 &&
            addGallery(context, {
                sides: chosen,
                height,
                depth: random.range(2.8, 3.4),
                thickness,
                floor: 'polishedConcrete',
                fascia: 'boardConcrete',
                underside: 'boardConcrete',
                guard: parapet,
                stair: { width: 1.4, material: 'boardConcrete', guard: parapet },
                piers: { material: 'boardConcrete', half: 0.32, spacing: 4.2 },
            });
        if (!gallery) {
            pillarHall.build(context);
            return;
        }
        for (const side of chosen) {
            for (let along = 2.4; along < context.size - 2; along += random.range(3.4, 5)) {
                addWallPanel(
                    context,
                    side,
                    [along - 0.55, along + 0.55],
                    [height, height + 2.2],
                    'metalPaint',
                    'concrete',
                );
            }
        }
        const { well } = gallery;
        const alongX = well.x1 - well.x0 >= well.z1 - well.z0;
        const frame = axisFrame(alongX ? 'z' : 'x');
        const [c0, c1] = alongX ? [well.x0, well.x1] : [well.z0, well.z1];
        const [a0, a1] = alongX ? [well.z0, well.z1] : [well.x0, well.x1];
        for (let across = c0 + 2; across < c1 - 1.4; across += 3.2)
            addSkylight(context, frame.rect([a0 + 0.8, a1 - 0.8], [across - 0.55, across + 0.55]), {
                mullionSpacing: 3,
                shaftHeight: 2.6,
            });
        for (const { rect } of gallery.strips) {
            const centre = rectCenter(rect);
            if (random.chance(0.7))
                addBareBulb(context, [centre[0], height - thickness - 0.6, centre[1]], {
                    state: random.chance(0.3) ? 'flickering' : 'lit',
                    cableTop: height - thickness,
                });
        }
        monument(context, 0.4);
        for (let attempt = 0; attempt < 6; attempt++) {
            planter(context, [random.range(well.x0 + 1.5, well.x1 - 1.5), random.range(well.z0 + 1.5, well.z1 - 1.5)]);
        }
    },
};

export const brutalistArchetypes = {
    terraceAtrium,
    sunkenForum,
    pillarHall,
    abyss,
    monolithStair,
    curvedGallery,
    galleryAtrium,
} satisfies Record<string, Archetype>;
