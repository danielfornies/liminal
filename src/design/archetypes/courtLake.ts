import type { ChunkContext } from '../../construction/ChunkContext';
import { arcPath, offsetPath } from '../../construction/elements/organic';
import { signedArea } from '../../construction/MeshBatcher';
import { addRowBoat } from '../../construction/props/rockProps';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { type Court, courtOf, courtRunsOn } from './courtKit';

/**
 * The courts full of water that nobody is meant to swim in.
 */

/**
 * A lake in the court of the concrete halls, held up to the chest: the way across is cut between its walls, so a walker
 * goes through the water without getting wet. After the terraces in the lake of the Barbican.
 */
const lake = {
    /** How far the walls stand from the building, and half the width of the ways through, all in metres. */
    walk: 3,
    way: 0.95,
    /** The round clearing in the middle of the court, and the small one off the walk in each quarter. */
    clearing: 4.6,
    alcove: { at: 8.2, radius: 2.3, way: 0.8 },
    high: 1.2,
    water: 1.13,
    rim: 0.34,
} as const;

/** The shore of one quarter of the lake, from the corner by the building round to it again, the middle of the court at `size`. */
const shoreOf = (size: number): Vec2[] => {
    const { walk, way, clearing, alcove } = lake;
    const far = size - way;
    const reach = Math.asin(way / clearing);
    const mouth = Math.asin(alcove.way / alcove.radius);
    const round = arcPath([size, size], clearing, -Math.PI / 2 - reach, -Math.PI + reach, 14);
    const seat = arcPath([alcove.at, alcove.at], alcove.radius, Math.PI - mouth, -Math.PI + mouth, 22);
    return [
        [walk, walk],
        [far, walk],
        ...round,
        [walk, far],
        [walk, alcove.at + alcove.way],
        ...seat,
        [walk, alcove.at - alcove.way],
    ];
};

/** The walls round one quarter of the lake and the water in them, brimming. */
const holdWater = (context: ChunkContext, shore: readonly Vec2[]): void => {
    const { mesh } = context;
    const inward = signedArea(shore) > 0 ? 1 : -1;
    const waterline = offsetPath(shore, lake.rim * inward, true);
    mesh.wall('boardConcrete', shore, [0, lake.high], inward === 1 ? -1 : 1, { closed: true });
    mesh.polygon('boardConcrete', shore, lake.high, 'up', [waterline]);
    mesh.wall('concrete', waterline, [lake.water - 0.5, lake.high], inward, { closed: true });
    mesh.polygon('concrete', waterline, lake.water - 0.5, 'up');
    mesh.polygon('mirrorPond', waterline, lake.water, 'up');
    shore.forEach((point, index) => {
        const next = shore[(index + 1) % shore.length];
        context.addSegmentCollider(point, next, 0.04);
    });
};

/** A ring of concrete to sit on in the middle of the clearing, a gap in it on each way in. */
const layBench = (context: ChunkContext, middle: Vec2, toQuarter: (along: number, across: number) => Vec2): void => {
    const { size, mesh } = context;
    const [inner, outer] = [1.75, 2.25];
    const arc = (radius: number): Vec2[] =>
        arcPath([size, size], radius, -Math.PI + 0.5, -Math.PI / 2 - 0.5, 8).map(([u, v]) => toQuarter(u, v));
    const outline = [...arc(outer), ...arc(inner).reverse()];
    mesh.prism('boardConcrete', outline, [0, 0.45], { hidden: ['bottom'] });
    context.addPolygonCollider(outline, { top: 0.45 });
    context.placement.claim(rectAround(middle, 2.3), { ignoreOpenEdges: true });
};

export const lakeCourt: Archetype = {
    zone: 'courtyard',
    label: 'Lake court',
    weight: 1,
    courtOf: ['brutalist'],
    build: (context) => {
        const { size } = context;
        context.finishIn({ floor: 'blockPaving' });
        context.standFronts(14.6);
        context.standAlone();
        const { point, rect, first, middle } = courtOf(context);
        // Each quarter has its seat off a different walk, so the four go round the court like the arms of a wheel.
        const [cornerX, cornerZ] = point(0, 0);
        const isTurned = cornerX > 0 !== cornerZ > 0;
        const place = (u: number, v: number): Vec2 => (isTurned ? point(v, u) : point(u, v));
        holdWater(
            context,
            shoreOf(size).map(([u, v]) => place(u, v)),
        );
        context.placement.reserve(rect([lake.walk, size - lake.way], [lake.walk, size - lake.way]));
        layBench(context, middle, place);
        if (!first) return;

        const berth = place(size - 3.4, 4.9);
        addRowBoat(context, { position: berth, turns: 1, elevation: lake.water - 0.13 });
        context.addSight(berth, 1.7);
    },
};

/** A pool ladder standing in the middle of the water with its treads the wrong way: up, past every roof, to where it bends over nothing. */
const raiseLadder = ({ mesh }: ChunkContext, [x, z]: Vec2): void => {
    const [half, top, bend] = [0.25, 17, 0.32];
    for (const side of [-half, half]) {
        const over = arcPath([0, 0], bend, Math.PI, 0, 8).map(([a, b]): Vec3 => [x + side, top - b, z + bend + a]);
        mesh.tube('chrome', [x + side, -0.51, z], [x + side, top, z], 0.022, 6);
        for (let step = 0; step + 1 < over.length; step++) mesh.tube('chrome', over[step], over[step + 1], 0.022, 6);
        mesh.tube('chrome', over[over.length - 1], [x + side, top - 0.6, z + bend * 2], 0.022, 6);
    }
    for (let y = 0.3; y < top - 0.2; y += 0.3)
        mesh.box('chrome', [x - half, y - 0.012, z - 0.05], [x + half, y + 0.012, z + 0.05]);
};

/** How far the steps into the water of the sky court start from the walls, how deep each tread is, and how low each lies. */
const wading = { from: 2.4, tread: 0.42, depths: [0.17, 0.34, 0.51] } as const;

/** One quarter of a sheet of water as wide as the court, steps down into it along the building's sides and none between quarters. */
const floodCourt = (context: ChunkContext, { rect, inward }: Court): void => {
    const { mesh, size } = context;
    const { from, tread, depths } = wading;
    const pool = rect([from, size], [from, size]);
    context.floorHoles.push(pool);
    const last = size - 0.03;
    for (const [index, side] of inward.entries())
        if (courtRunsOn(context, side)) context.hollowThrough.add(side);
        else {
            const end = index ? rect([from, size], [last, size]) : rect([last, size], [from, size]);
            mesh.box('dreamWall', [end.x0, -depths[2], end.z0], [end.x1, 0, end.z1], ['bottom']);
        }
    for (const [step, depth] of depths.entries()) {
        const [edge, next] = [from + step * tread, from + (step + 1) * tread];
        const above = step ? depths[step - 1] : 0;
        const isFloor = step === depths.length - 1;
        const treads = isFloor
            ? [rect([edge, size], [edge, size])]
            : [rect([edge, size], [edge, next]), rect([edge, next], [next, size])];
        for (const [index, flat] of treads.entries()) {
            const input = isFloor ? 'dreamPoolTile' : 'dreamFloor';
            mesh.level(input, flat, -depth);
            context.addFloorRegion(flat, -depth, true);
            if (index) continue;

            for (const riser of [rect([edge, size], [edge - 0.03, edge]), rect([edge - 0.03, edge], [edge, size])])
                mesh.box('dreamFloor', [riser.x0, -depth, riser.z0], [riser.x1, -above, riser.z1], ['top', 'bottom']);
        }
    }
    mesh.level('dreamWater', pool, worldConfig.waterLevel);
};

/** White tile on every side and the sky for a ceiling, knee-deep water from one side to the other, and a ladder up out of it. */
export const skyCourt: Archetype = {
    zone: 'courtyard',
    label: 'Sky court',
    weight: 1,
    courtOf: ['poolrooms'],
    build: (context) => {
        const { size, mesh } = context;
        context.finishIn({ floor: 'dreamFloor', wallLower: 'dreamWall', wallUpper: 'dreamWall' });
        context.standFronts(13.2);
        context.standAlone();
        const court = courtOf(context);
        const { point, first } = court;
        floodCourt(context, court);
        if (!first) return;

        const foot = point(size - 0.4, size - 0.4);
        raiseLadder(context, foot);
        context.placement.claim(rectAround(foot, 0.5), { ignoreOpenEdges: true });
        context.addCircleCollider(foot, 0.3);
        context.addSight(foot, 1.5);
    },
};
