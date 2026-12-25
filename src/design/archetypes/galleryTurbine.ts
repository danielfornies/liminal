import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../../construction/edgeFrame';
import { addBacklitCeiling, addBacklitWindow } from '../../construction/elements/backlit';
import { addRailing } from '../../construction/elements/fittings';
import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Side } from '../../types/world';
import type { Archetype } from './archetype';
import { addRoofTruss, dressFloor, dressWalls, solidSpans } from './galleryKit';
import { addHugePiece } from './galleryPieces';
import { type AxisFrame, axisFrame, preferredAxis } from './recipes';

/** The metres a turbine hall rises: far above any door, so its far end is lost in the haze. */
const turbineHeights = [16, 18, 20] as const;

/** Glazed light boxes projecting from the edge wall at `side` at two or three levels, as a hall's offices once looked out over it. */
const addLightBoxes = (context: ChunkContext, side: Side): void => {
    const { random, ceilingHeight } = context;
    const span = solidSpans(context, side, 0.6).sort((a, b) => b[1] - b[0] - (a[1] - a[0]))[0];
    if (!span || span[1] - span[0] < 4) return;

    const reach = 1.4;
    const levels = [3.8, 8, 12.2].filter((level) => level + 3 < ceilingHeight - 1.5).slice(0, random.integer(2, 3));
    for (const [index, level] of levels.entries()) {
        const from = span[0] + (index % 2) * 0.8;
        const to = Math.min(span[1], from + random.range(5, 10));
        const frameBox = (along: Vec2, up: Vec2, depth: Vec2) =>
            context.mesh.box(
                'metalDark',
                wallFacePoint(side, along[0], up[0], depth[0]),
                wallFacePoint(side, along[1], up[1], depth[1]),
                [side],
            );
        frameBox([from, to], [level - 0.15, level], [0, reach]);
        frameBox([from, to], [level + 2.9, level + 3.05], [0, reach]);
        frameBox([from, from + 0.12], [level, level + 2.9], [0, reach]);
        frameBox([to - 0.12, to], [level, level + 2.9], [0, reach]);
        const point = (along: number, up: number): Vec3 => wallFacePoint(side, along, up, reach);
        context.mesh.quad(
            'backlitPanes',
            [
                point(from + 0.12, level),
                point(to - 0.12, level),
                point(to - 0.12, level + 2.9),
                point(from + 0.12, level + 2.9),
            ],
            wallFaceNormal(side),
        );
        for (let mullion = from + 1.6; mullion < to - 0.5; mullion += 1.6)
            frameBox([mullion - 0.03, mullion + 0.03], [level, level + 2.9], [reach - 0.03, reach + 0.01]);
        const [x, , z] = wallFacePoint(side, (from + to) / 2, 0, reach + 1.5);
        context.addLight([x, level + 1.5, z], { color: 0xdfeee8, candela: 120, behavior: steadyLight });
    }
};

/**
 * A ledge a body's height up the wall of `across`, in from the side, and a long gentle ramp sloping down from
 * its end to the floor, a rail along its edge. Nothing is built where a door or something else is in the way. Returns
 * whether it stands.
 */
const addDockAndRamp = (context: ChunkContext, frame: AxisFrame, low: boolean): boolean => {
    const { size } = context;
    if (context.info.edges[frame.acrossSides[low ? 0 : 1]].shape.kind !== 'wall') return false;

    const height = 0.9;
    const depth = 3.2;
    const [ledgeEnd, rampEnd] = [7.4, 15.4];
    const edge = (across: number) => (low ? 0.3 + across : size - 0.3 - across);
    const footprint = frame.rect([0.3, rampEnd], [low ? 0.3 : size - 0.3 - depth, low ? 0.3 + depth : size - 0.3]);
    if (!context.placement.claim(footprint, { borderMargin: 0, ignoreOpenEdges: true, ignoreCorners: true }))
        return false;

    const [a, b] = [frame.point(0.3, edge(0)), frame.point(ledgeEnd, edge(depth))];
    context.mesh.box(
        'polishedConcrete',
        [Math.min(a[0], b[0]), 0, Math.min(a[1], b[1])],
        [Math.max(a[0], b[0]), height, Math.max(a[1], b[1])],
        ['bottom'],
    );
    context.addFloorRegion(
        frame.rect([0.3, ledgeEnd], [Math.min(edge(0), edge(depth)), Math.max(edge(0), edge(depth))]),
        height,
    );
    const corner = (along: number, up: number, across: number): Vec3 => {
        const [x, z] = frame.point(along, edge(across));
        return [x, up, z];
    };
    context.addFloorPolygon([
        corner(ledgeEnd, height, 0),
        corner(ledgeEnd, height, depth),
        corner(rampEnd, 0, depth),
        corner(rampEnd, 0, 0),
    ]);
    context.mesh.quad(
        'polishedConcrete',
        [
            corner(ledgeEnd, height, 0),
            corner(ledgeEnd, height, depth),
            corner(rampEnd, 0, depth),
            corner(rampEnd, 0, 0),
        ],
        [0, 1, 0],
    );
    const railAcross = depth - 0.05;
    const railStart = frame.point(0.4, edge(railAcross));
    const railBend = frame.point(ledgeEnd, edge(railAcross));
    addRailing(context, railStart, railBend, height, { collides: true });
    const [fx, fz] = frame.point(0.4, edge(0));
    const [gx, gz] = frame.point(0.4, edge(railAcross));
    addRailing(context, [fx, fz], [gx, gz], height, { collides: true });
    const rampSide = frame.point(rampEnd, edge(depth));
    context.addSegmentCollider(frame.point(ledgeEnd, edge(depth)), rampSide, 0.05, { top: 1.2 });
    return true;
};

/** The one work that takes the hall: a disc of light as high as the hall's middle, a crack the length of the floor, or a huge piece. */
const addGreatWork = (context: ChunkContext, frame: AxisFrame): void => {
    const { random, size } = context;
    const ceiling = context.ceilingHeight;
    const middle = size / 2;
    const work = random.weighted({ sun: 2.5, crack: 2, huge: 1.5 });
    if (work === 'sun') {
        const height = ceiling * 0.5;
        const radius = Math.min(8, ceiling * 0.32);
        const segments = 40;
        for (const sign of [-1, 1] as const) {
            const rim = (step: number): Vec3 => {
                const angle = (step / segments) * Math.PI * 2;
                const [x, z] = frame.point(middle + sign * 0.02, middle + Math.cos(angle) * radius);
                return [x, height + Math.sin(angle) * radius, z];
            };
            const [cx, cz] = frame.point(middle + sign * 0.02, middle);
            const centre: Vec3 = [cx, height, cz];
            for (let step = 0; step < segments; step++)
                context.mesh.quad(
                    'amberGlow',
                    sign > 0 ? [centre, rim(step), rim(step + 1), centre] : [centre, rim(step + 1), rim(step), centre],
                    frame.axis === 'x' ? [sign, 0, 0] : [0, 0, sign],
                );
        }
        for (const sign of [-1, 1]) {
            const [x, z] = frame.point(middle + sign * 2, middle);
            context.addLight([x, height, z], { color: 0xffb060, candela: 220, behavior: steadyLight });
        }
    } else if (work === 'crack') {
        let across = middle + random.range(-1, 1);
        let previous = frame.point(0.3, across);
        for (let along = 1.3; along <= size - 0.3; along += 1) {
            across += random.range(-0.9, 0.9);
            const next = frame.point(along, across);
            const width = 0.14 + 0.14 * Math.sin((along / size) * Math.PI);
            const side: Vec2 = frame.axis === 'x' ? [0, width] : [width, 0];
            context.mesh.quad(
                'galleryBlack',
                [
                    [previous[0] - side[0], 0.008, previous[1] - side[1]],
                    [previous[0] + side[0], 0.008, previous[1] + side[1]],
                    [next[0] + side[0], 0.008, next[1] + side[1]],
                    [next[0] - side[0], 0.008, next[1] - side[1]],
                ],
                [0, 1, 0],
            );
            previous = next;
        }
    } else {
        addHugePiece(context, random.pick(['modern', 'surreal'] as const));
        addHugePiece(context, 'surreal');
    }
};

/**
 * A turbine hall: a hall of raw concrete and steel as high as a block of flats on a polished floor that gives it
 * back, steel trusses across its roof, a long strip of glass down the middle, tall narrow windows high in the
 * walls, glazed light boxes jutting from one long wall at two or three levels, a ledge with a long ramp down from
 * it, a bridge crossing high overhead, and one gigantic work taking the floor.
 */
const turbineHall: Archetype = {
    zone: 'gallery',
    label: 'Turbine hall',
    weight: 1.8,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick(turbineHeights));
        const ceiling = context.ceilingHeight;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        dressFloor(context, 'galleryTurbineFloor');
        dressWalls(context, random.pick(['galleryRawConcrete', 'boardConcrete', 'galleryCharcoal']));
        for (const along of [2, 6, 10, 14]) addRoofTruss(context, frame, along, ceiling, 2.2);
        addBacklitCeiling(context, frame.rect([0.4, size - 0.4], [middle - 2.6, middle + 2.6]), ceiling, {
            glass: 'backlitPanes',
            frame: 'metalDark',
            strength: 7,
        });
        const [boxSide, rampSide] = random.shuffle([...frame.acrossSides]);
        for (const side of frame.acrossSides)
            for (const along of [2, 8, 13.5])
                addBacklitWindow(context, side, [along, along + 0.9], [ceiling - 9, ceiling - 2.5], {
                    glass: 'backlitPanes',
                    frame: 'metalDark',
                    strength: 3,
                });
        addLightBoxes(context, boxSide);
        const low = rampSide === frame.acrossSides[0];
        if (!addDockAndRamp(context, frame, low)) addDockAndRamp(context, frame, !low);
        const bridge = ceiling - 5;
        const [a, b] = [frame.point(middle - 0.6, 0.4), frame.point(middle + 0.6, size - 0.4)];
        context.mesh.box(
            'metalDark',
            [Math.min(a[0], b[0]), bridge - 0.3, Math.min(a[1], b[1])],
            [Math.max(a[0], b[0]), bridge, Math.max(a[1], b[1])],
        );
        addGreatWork(context, frame);
    },
};

export const galleryTurbineArchetypes = { turbineHall } satisfies Record<string, Archetype>;
