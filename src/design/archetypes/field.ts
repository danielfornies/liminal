import type { ChunkContext } from '../../construction/ChunkContext';
import { addStreetLamp } from '../../construction/props/cityProps';
import {
    addBentSign,
    addDrum,
    addFenceRun,
    addLotChair,
    addParkBench,
    addPicnicTable,
    addSlabPile,
    addSwingSet,
    addTrolley,
    addTyres,
    addUtilityPole,
    addWires,
} from '../../construction/props/outdoorProps';
import { addBench } from '../../construction/props/spaProps';
import { buildInteriorWall, type WallFinish } from '../../construction/walls';
import { expandRect, rectAround } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import { pickPiece } from '../artworks';
import type { Archetype } from './archetype';
import {
    anyWay,
    askew,
    axisFrame,
    facadeWindows,
    fixtureState,
    preferredAxis,
    randomTurns,
    solidSides,
} from './recipes';

/** Panel-block façades with their rows of small windows. */
const panelFacades = (context: ChunkContext): void => {
    for (const side of solidSides(context))
        facadeWindows(context, side, { firstFloor: 1.2, storey: 2.8, spacing: 3.2, lit: 0.1 });
};

/** Concrete slabs dropped wherever the ground is free, each turned however it landed. */
const scatterSlabs = (context: ChunkContext, count: number): void => {
    const { random, size } = context;
    for (let attempt = 0, placed = 0; attempt < count * 4 && placed < count; attempt++) {
        const position: Vec2 = [random.range(2.5, size - 2.5), random.range(2.5, size - 2.5)];
        const turns = randomTurns(random);
        const footprint = turns % 2 ? rectAround(position, 1.3, 2.1) : rectAround(position, 2.1, 1.3);
        if (!context.placement.claim(footprint)) continue;

        addSlabPile(context, { position, turns, pose: askew(random, 0.2) });
        placed++;
    }
};

/** What gets dumped on waste ground: tyres, a trolley, a chair, drums, a run of fence, a bent sign. */
const litter = (context: ChunkContext, count: number): void => {
    const { random, size } = context;
    const kinds = {
        tyres: { radius: 0.55, draw: addTyres },
        trolley: { radius: 0.8, draw: addTrolley },
        chair: { radius: 0.5, draw: addLotChair },
        chairs: {
            radius: 0.5,
            draw: (c: ChunkContext, at: PropPlacement) => {
                addLotChair(c, at);
                // A second, a little way off, as if someone had sat across from the first.
                const [x, z] = at.position;
                const other: Vec2 = [x + random.range(-0.9, 0.9), z + random.range(-0.9, 0.9)];
                if (c.placement.claim(rectAround(other, 0.5))) addLotChair(c, anyWay(random, other));
            },
        },
        bench: { radius: 1.1, draw: (c: ChunkContext, at: PropPlacement) => addParkBench(c, at, random.range(1.4, 2)) },
        picnic: { radius: 1.5, draw: addPicnicTable },
        drum: { radius: 0.6, draw: addDrum },
        sign: { radius: 0.3, draw: addBentSign },
        fence: {
            radius: 2.4,
            draw: (c: ChunkContext, at: PropPlacement) => addFenceRun(c, at, random.range(2.4, 5)),
        },
    };
    for (let attempt = 0, placed = 0; attempt < count * 5 && placed < count; attempt++) {
        const kind = kinds[random.pick(Object.keys(kinds) as (keyof typeof kinds)[])];
        const position: Vec2 = [random.range(2, size - 2), random.range(2, size - 2)];
        if (!context.placement.claim(rectAround(position, kind.radius), { borderMargin: 0.3 })) continue;

        kind.draw(context, anyWay(random, position));
        placed++;
    }
};

/**
 * On a slope a ruin's pad may not quite reach the ends of a wall from `from` to `to`: where the ground
 * falls below the floor plane, the wall's foot goes down into it.
 */
const footInGround = (context: ChunkContext, from: Vec2, to: Vec2): { bottom?: number } => {
    const lowest = Math.min(
        ...[0, 0.25, 0.5, 0.75, 1].map((t) =>
            context.groundHeight([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]),
        ),
    );
    return lowest < 0.02 ? { bottom: Math.min(0, lowest) - 0.3 } : {};
};

const emptyLot: Archetype = {
    zone: 'field',
    label: 'Empty lot',
    weight: 3,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const pathAcross = random.range(5.5, 10.5);
        const path = frame.rect([0, size], [pathAcross - 0.7, pathAcross + 0.7]);
        context.flatten(path);
        context.mesh.level('gravel', frame.rect([1.6, size - 1.6], [pathAcross - 0.7, pathAcross + 0.7]), 0.012);
        context.placement.reserve(expandRect(path, 0.3));
        const lampAlong = random.range(4, 12);
        const lampSide = random.chance(0.5) ? 1 : -1;
        addStreetLamp(
            context,
            {
                position: frame.point(lampAlong, pathAcross + lampSide * 1.3),
                turns: frame.facingAcross(lampSide > 0 ? -1 : 1),
                pose: askew(random, 0.05, 0.04),
            },
            { state: fixtureState(random, { flickering: 0.25, dead: 0.25 }), height: 5 },
        );
        const bench = frame.point(lampAlong + 1.6, pathAcross + lampSide * 1.3);
        if (random.chance(0.7) && context.placement.claim(rectAround(bench, 1, 0.4))) {
            const at: PropPlacement = {
                position: bench,
                turns: frame.facingAcross(lampSide > 0 ? -1 : 1),
                pose: askew(random, 0.1),
            };
            if (random.chance(0.55)) addParkBench(context, at, random.range(1.5, 2));
            else addBench(context, at, random.range(1.4, 2));
        }
        const poleAcross = pathAcross > 8 ? pathAcross - 3.6 : pathAcross + 3.6;
        const poles = [3, 13].map((along) => frame.point(along, poleAcross));
        if (poles.every((position) => context.placement.claim(rectAround(position, 0.25)))) {
            const [a, b] = poles.map((position) =>
                addUtilityPole(context, {
                    position,
                    turns: frame.axis === 'x' ? 1 : 0,
                    pose: askew(random, 0.03, 0.03),
                }),
            );
            addWires(context, a, b, 0.8);
        }
        if (random.chance(0.4)) {
            const center = frame.point(random.range(4, 12), pathAcross > 8 ? 3.4 : size - 3.4);
            const footprint = rectAround(center, 2, 1.2);
            if (context.placement.claim(footprint)) {
                context.flatten(footprint);
                addSwingSet(context, {
                    position: center,
                    turns: frame.axis === 'x' ? 0 : 1,
                    pose: askew(random, 0.12),
                });
            }
        }
        scatterSlabs(context, random.integer(0, 4));
        litter(context, random.integer(3, 8));
        panelFacades(context);
    },
};

const panelRuins: Archetype = {
    zone: 'field',
    label: 'Unfinished block',
    weight: 2,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const [halfAlong, halfAcross] = [random.range(3.2, 4.4), random.range(2.4, 3.2)];
        const footprint: Rect = frame.rect(
            [middle - halfAlong, middle + halfAlong],
            [middle - halfAcross, middle + halfAcross],
        );
        context.flatten(expandRect(footprint, 0.6));
        context.placement.reserve(expandRect(footprint, 0.4));
        context.mesh.level('concrete', expandRect(footprint, 0.3), 0.03);
        const finish: WallFinish = { lower: 'panelConcrete', upper: 'panelConcrete', wainscotHeight: 0 };
        const corners: Vec2[] = [
            [footprint.x0, footprint.z0],
            [footprint.x1, footprint.z0],
            [footprint.x1, footprint.z1],
            [footprint.x0, footprint.z1],
        ];
        corners.forEach((corner, index) => {
            if (random.chance(0.25)) return;

            const next = corners[(index + 1) % 4];
            const length = Math.hypot(next[0] - corner[0], next[1] - corner[1]);
            const door = random.range(0.8, length - 2.2);
            const height = random.pick([1.4, 2.2, 2.8, 2.8, 4.2, 5.6]);
            const low = corner[1] === next[1] ? Math.min(corner[0], next[0]) : Math.min(corner[1], next[1]);
            buildInteriorWall(context, corner, next, {
                thickness: 0.22,
                ...footInGround(context, corner, next),
                height,
                finish,
                openings: random.chance(0.6) ? [{ start: low + door, end: low + door + 1.2, height: 2.2 }] : [],
            });
            for (let rebar = random.integer(1, 6); rebar > 0; rebar--) {
                const t = random.range(0.05, 0.95);
                const [x, z] = [corner[0] + (next[0] - corner[0]) * t, corner[1] + (next[1] - corner[1]) * t];
                context.mesh.tube(
                    'metalRust',
                    [x, height, z],
                    [x + random.range(-0.15, 0.15), height + random.range(0.4, 0.9), z + random.range(-0.15, 0.15)],
                    0.012,
                    4,
                );
            }
        });
        scatterSlabs(context, random.integer(1, 4));
        litter(context, random.integer(2, 6));
        if (random.chance(0.5)) {
            const position = frame.point(random.pick([2, size - 2]), random.pick([2.5, size - 2.5]));
            if (context.placement.claim(rectAround(position, 0.3)))
                addStreetLamp(
                    context,
                    { position, turns: randomTurns(random), pose: askew(random, Math.PI, 0.1) },
                    { state: 'dead', height: random.range(4, 5.5) },
                );
        }
        panelFacades(context);
    },
};

/** The widest a monument may stand, half its footprint, so a walk round it stays open on every side. */
const monumentReach = 4.4;

/**
 * A lot given over to one enormous thing: a figure as tall as the blocks, a head or a hand the size of a
 * house, standing in the waste ground with a gravel path worn past its feet. It goes down first, in the
 * open middle, and the poles and slabs find what room is left.
 */
const monument: Archetype = {
    zone: 'field',
    label: 'Monument',
    weight: 1.4,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const pathSide = random.chance(0.5) ? 1 : -1;
        const pathAcross = size / 2 + pathSide * random.range(5.2, 5.8);
        const middle: Vec2 = frame.point(size / 2 + random.range(-1, 1), size / 2 - pathSide * random.range(0.4, 1));
        const piece = [0, 1, 2, 3]
            .map((attempt) => pickPiece(context, random, attempt < 3 ? 'monumental' : 'colossal'))
            .find((candidate) => candidate && Math.max(...candidate.half) <= monumentReach);
        if (piece) {
            const turns = frame.facingAcross(pathSide > 0 ? 1 : -1);
            const half: Vec2 = turns % 2 ? [piece.half[1], piece.half[0]] : piece.half;
            const footprint = expandRect(rectAround(middle, half[0], half[1]), 0.4);
            context.flatten(footprint);
            context.placement.reserve(footprint);
            piece.draw({ position: middle, turns });
            context.addSight(middle, Math.max(...piece.half));
        }
        const path = frame.rect([0, size], [pathAcross - 0.7, pathAcross + 0.7]);
        context.flatten(path);
        context.mesh.level('gravel', frame.rect([1.6, size - 1.6], [pathAcross - 0.7, pathAcross + 0.7]), 0.012);
        context.placement.reserve(expandRect(path, 0.3));
        const lamp = frame.point(random.range(3, 13), pathAcross - pathSide * 1.3);
        if (random.chance(0.6) && context.placement.claim(rectAround(lamp, 0.3)))
            addStreetLamp(
                context,
                { position: lamp, turns: frame.facingAcross(pathSide > 0 ? 1 : -1), pose: askew(random, 0.05, 0.04) },
                { state: fixtureState(random, { flickering: 0.3, dead: 0.4 }), height: 5 },
            );
        // A bench by the path, set to look up at it.
        const seat = frame.point(random.range(3, 13), pathAcross - pathSide * 1.4);
        if (random.chance(0.6) && context.placement.claim(rectAround(seat, 1, 0.4)))
            addParkBench(
                context,
                { position: seat, turns: frame.facingAcross(pathSide > 0 ? -1 : 1), pose: askew(random, 0.1) },
                random.range(1.5, 2),
            );
        scatterSlabs(context, random.integer(0, 3));
        litter(context, random.integer(2, 5));
        panelFacades(context);
    },
};

export const fieldArchetypes = { emptyLot, panelRuins, monument } satisfies Record<string, Archetype>;
