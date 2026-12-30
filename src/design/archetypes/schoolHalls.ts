import type { ChunkContext } from '../../construction/ChunkContext';
import { addBulb } from '../../construction/elements/lighting';
import { addSkylight } from '../../construction/elements/structure';
import { addGrassTuft } from '../../construction/props/groundCover';
import { addTabletChair } from '../../construction/props/lectureProps';
import { addParkBench } from '../../construction/props/outdoorProps';
import { addLectern } from '../../construction/props/salonProps';
import {
    addBasketballHoop,
    addCampusTree,
    addClassroomBoard,
    addClimbingRope,
    addLabBench,
    addProjectionScreen,
} from '../../construction/props/schoolProps';
import { addStatue } from '../../construction/props/sculptureProps';
import { rectAround, rectOf, subtractRects } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { fullRect, maybeDaylight, rankOf } from './grandKit';
import {
    type AxisFrame,
    axisFrame,
    axisFrameTowards,
    ceilingLightGrid,
    fixtureState,
    preferredAxis,
    turnsToward,
} from './recipes';
import { claimClear, hangOnWall } from './schoolKit';

/** Troffers over a hall, dead or flickering now and then, and left off where the day already lights it. */
const hallLights = (context: ChunkContext, spacing: number, deadOdds: number): void =>
    ceilingLightGrid(context, {
        kind: 'troffer',
        spacing,
        axis: preferredAxis(context),
        odds: { flickering: 0.08, dead: deadOdds },
    });

/** Where the sports hall's ropes hang, along it and across it. */
const ropes = [2.4, 4.2, 6, 10, 11.8, 13.6] as const;

/**
 * A sports hall: a sprung maple floor ruled with the lines of a court, a hoop on a backboard at either end, and thirty-six
 * climbing ropes hung in line both ways from a ceiling too far up, in the light of a clerestory of frosted glass.
 */
const sportsHall: Archetype = {
    zone: 'school',
    label: 'Sports hall',
    weight: 1.6,
    takesStairs: false,
    build: (context) => {
        context.standAlone();
        const { random, size, mesh } = context;
        context.raiseCeiling(9.5);
        const daylit = maybeDaylight(context, 1, {
            walls: 3,
            glass: ['backlitMilk', 'backlitPanes'],
            layout: 'clerestory',
            frame: 'metalPaint',
            top: 9.2,
        });
        const frame = axisFrame(preferredAxis(context));
        const line = (along: Vec2, across: Vec2, material: 'plasticWhite' | 'paintBlue' | 'paintYellow') =>
            mesh.level(material, frame.rect(along, across), 0.011);
        mesh.level('officeParquet', fullRect(context), 0.008);
        const [court, wide] = [[1.2, size - 1.2] as Vec2, [2.4, size - 2.4] as Vec2];
        const [middle, markings] = [size / 2, random.pick(['plasticWhite', 'paintYellow', 'paintBlue'] as const)];
        for (const edge of [court[0], court[1] - 0.06]) line([edge, edge + 0.06], wide, markings);
        for (const edge of [wide[0], wide[1] - 0.06]) line(court, [edge, edge + 0.06], markings);
        line([middle - 0.03, middle + 0.03], wide, markings);
        mesh.disc(markings, frame.point(middle, middle), [1.7, 1.76], 0.011);
        for (const [from, to] of [
            [court[0], court[0] + 3.4],
            [court[1] - 3.4, court[1]],
        ] satisfies Vec2[]) {
            line([from, to], [middle - 1.2, middle - 1.14], 'paintBlue');
            line([from, to], [middle + 1.14, middle + 1.2], 'paintBlue');
            line(
                [from === court[0] ? to - 0.06 : from, from === court[0] ? to : from + 0.06],
                [middle - 1.2, middle + 1.2],
                'paintBlue',
            );
        }
        for (const side of [frame.startSide, frame.endSide]) {
            const hoop = hangOnWall(context, side, middle, 1.9, [2.9, 4]);
            if (hoop) addBasketballHoop(context, hoop);
        }
        for (const along of ropes)
            for (const across of ropes) {
                const position = frame.point(along, across);
                if (claimClear(context, rectAround(position, 0.12), 0.1, { ignoreCorners: true }))
                    addClimbingRope(context, { position, turns: 0 });
            }
        hallLights(context, 8, daylit ? 0.5 : 0);
    },
};

/** Tiers of the fan: how many, how deep each is and how high each rises over the last. */
const fan = { tiers: 9, depth: 1.0, rise: 0.27, nearest: 3.4, halfAngle: 0.6, wedges: 12 } as const;

/** The angle of the `wedge`th slice of the fan, from its low side. */
const fanAngle = (wedge: number): number => -fan.halfAngle + (wedge * 2 * fan.halfAngle) / fan.wedges;

/**
 * Lays curved tiers fanning out from the lecturer's floor at `frame`'s start: walkable terrazzo wedges, each
 * tier a step higher than the one in front of it, and a row of seats on every tier broken by three aisles.
 */
const buildFan = (context: ChunkContext, frame: AxisFrame): void => {
    const { random, size, mesh } = context;
    const pivot: Vec2 = [0.4, size / 2];
    const [originX, originZ] = frame.point(0, 0);
    const at = (radius: number, angle: number, height: number): Vec3 => {
        const [x, z] = frame.point(pivot[0] + radius * Math.cos(angle), pivot[1] + radius * Math.sin(angle));
        return [x, height, z];
    };
    // A horizontal direction on the floor plane, given as one along and one across the frame.
    const direction = (along: number, across: number): Vec3 => {
        const [x, z] = frame.point(along, across);
        return [x - originX, 0, z - originZ];
    };
    const inwards = (angle: number): Vec3 => direction(-Math.cos(angle), -Math.sin(angle));
    const outwards = (angle: number): Vec3 => direction(Math.cos(angle), Math.sin(angle));
    const reach = fan.nearest + fan.tiers * fan.depth;
    const spread = reach * Math.sin(fan.halfAngle);
    context.placement.reserve(
        frame.rect([0.4 + fan.nearest * Math.cos(fan.halfAngle), 0.4 + reach], [size / 2 - spread, size / 2 + spread]),
    );
    for (let tier = 0; tier < fan.tiers; tier++) {
        const [inner, outer] = [fan.nearest + tier * fan.depth, fan.nearest + (tier + 1) * fan.depth];
        const [height, below] = [(tier + 1) * fan.rise, tier * fan.rise];
        for (let wedge = 0; wedge < fan.wedges; wedge++) {
            const [from, to] = [fanAngle(wedge), fanAngle(wedge + 1)];
            const top = [
                at(inner, from, height),
                at(inner, to, height),
                at(outer, to, height),
                at(outer, from, height),
            ];
            mesh.quad('schoolTerrazzo', [top[0], top[1], top[2], top[3]], [0, 1, 0]);
            context.addFloorPolygon(top);
            const face = (radius: number, low: number, normal: Vec3) =>
                mesh.quad(
                    'boardConcrete',
                    [at(radius, from, low), at(radius, to, low), at(radius, to, height), at(radius, from, height)],
                    normal,
                );
            face(inner, below, inwards((from + to) / 2));
            if (tier === fan.tiers - 1) face(outer, 0, outwards((from + to) / 2));
            for (const [angle, sign] of [
                [from, -1],
                [to, 1],
            ] as const) {
                if ((sign < 0 ? wedge : fan.wedges - 1 - wedge) !== 0) continue;

                const [x, , z] = direction(-Math.sin(angle) * sign, Math.cos(angle) * sign);
                mesh.quad(
                    'boardConcrete',
                    [at(inner, angle, 0), at(outer, angle, 0), at(outer, angle, height), at(inner, angle, height)],
                    [x, 0, z],
                );
            }
        }
        const row = outer - 0.3;
        const seatAngle = 1.65 / row;
        for (
            let angle = -fan.halfAngle + seatAngle / 2 + 0.03;
            angle + seatAngle / 2 < fan.halfAngle;
            angle += seatAngle + 0.02
        ) {
            if ([-0.3, 0, 0.3].some((aisle) => Math.abs(angle - aisle) < seatAngle / 2 + 0.5 / row)) continue;
            if (!random.chance(0.95)) continue;

            const [x, , z] = at(row, angle, 0);
            const [dx, , dz] = inwards(angle);
            for (const place of [-1, 0, 1])
                addTabletChair(context, {
                    position: [x + dz * place * 0.56, z - dx * place * 0.56],
                    turns: 0,
                    pose: { yaw: Math.atan2(dx, dz) },
                    elevation: height,
                });
        }
    }
};

/**
 * A lecture amphitheatre: curved tiers fanning out from the lecturer's floor, a row of seats on every
 * tier broken by three aisles, a wall of sliding boards and a pulled-down screen at the front, a lectern and
 * a demonstration bench below them.
 */
const lectureAmphitheatre: Archetype = {
    zone: 'school',
    label: 'Lecture amphitheatre',
    weight: 1.5,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(6.6);
        const frame = axisFrameTowards(random.pick(sides));
        buildFan(context, frame);
        for (const offset of [-4.4, 4.4]) {
            const board = hangOnWall(context, frame.startSide, size / 2 + offset, 3.4, [0.9, 1.95]);
            if (board) addClassroomBoard(context, board, 3.4, random.chance(0.6) ? 'chalk' : 'white');
        }
        const screen = hangOnWall(context, frame.startSide, size / 2, 3.6, [0.95, 3.1]);
        if (screen) addProjectionScreen(context, screen, 3.4);
        const lectern = frame.point(2.2, size / 2 - 2.4);
        if (claimClear(context, rectAround(lectern, 0.5), 0.1))
            addLectern(context, { position: lectern, turns: frame.facingAlong(1) });
        const bench = frame.point(1.9, size / 2 + 1.8);
        if (claimClear(context, rectAround(bench, 0.6, 1.8), 0.1))
            addLabBench(context, { position: bench, turns: frame.axis === 'x' ? 1 : 0 }, 3.2);
        hallLights(context, 4, 0.25);
    },
};

/** Where a bench stands on each arm of the quad's cross of paths: out from the middle, and to one side of the path. */
const quadBenches: { arm: Vec2; side: Vec2 }[] = [
    { arm: [1, 0], side: [0, 1] },
    { arm: [-1, 0], side: [0, -1] },
    { arm: [0, 1], side: [-1, 0] },
    { arm: [0, -1], side: [1, 0] },
];

/** The roof of the covered walk round a quad: a flat slab at the zone's own ceiling height over everything but the lawn. */
const roofWalk = (context: ChunkContext, lawn: Rect): void => {
    const { size, mesh } = context;
    const soffit = context.info.zone.ceilingHeight;
    for (const strip of subtractRects(rectOf(0, 0, size, size), [lawn]))
        mesh.box('schoolCeiling', [strip.x0, soffit, strip.z0], [strip.x1, soffit + 0.25, strip.z1]);
};

/**
 * A campus quad: a lawn under the open sky with paths crossing at a bronze founder on a stepped plinth, trees
 * and a bench on each arm, the building's windows high on the walls all round it and a low covered walk
 * along the foot of them.
 */
const campusQuad: Archetype = {
    zone: 'school',
    label: 'Campus quad',
    weight: 1,
    takesStairs: false,
    build: (context) => {
        const { random, size, mesh } = context;
        context.raiseCeiling(6.5);
        maybeDaylight(context, 1, {
            walls: 4,
            glass: ['backlitPanes', 'backlitMilk'],
            layout: 'clerestory',
            frame: 'metalPaint',
            top: 6.2,
        });
        const middle = size / 2;
        const lawn = rectOf(3, 3, size - 3, size - 3);
        roofWalk(context, lawn);
        addSkylight(context, lawn, { mullionSpacing: 40, shaftHeight: 1.2 });
        mesh.level('grass', lawn, 0.01);
        for (const kerb of [
            rectOf(lawn.x0 - 0.12, lawn.z0 - 0.12, lawn.x1 + 0.12, lawn.z0),
            rectOf(lawn.x0 - 0.12, lawn.z1, lawn.x1 + 0.12, lawn.z1 + 0.12),
            rectOf(lawn.x0 - 0.12, lawn.z0, lawn.x0, lawn.z1),
            rectOf(lawn.x1, lawn.z0, lawn.x1 + 0.12, lawn.z1),
        ])
            mesh.box('concrete', [kerb.x0, 0, kerb.z0], [kerb.x1, 0.1, kerb.z1], ['bottom']);
        for (const path of [
            rectOf(lawn.x0, middle - 1, lawn.x1, middle + 1),
            rectOf(middle - 1, lawn.z0, middle + 1, lawn.z1),
        ]) {
            mesh.level('blockPaving', path, 0.02);
            context.placement.reserve(path);
        }
        mesh.disc('blockPaving', [middle, middle], [0, 2.4], 0.02);
        context.placement.reserve(rectAround([middle, middle], 2.4));
        addStatue(
            context,
            { position: [middle, middle], turns: random.pick([0, 1, 2, 3]), elevation: 0.02 },
            {
                pose: random.pick(['standing', 'reaching', 'armsOpen'] as const),
                material: 'bronze',
                plinth: 'limestone',
                plinthStyle: 'stepped',
                plinthHeight: 1.4,
                scale: 1.25,
            },
        );
        for (const { arm, side } of quadBenches) {
            const position: Vec2 = [middle + arm[0] * 4.2 + side[0] * 2.1, middle + arm[1] * 4.2 + side[1] * 2.1];
            if (random.chance(0.75) && context.placement.claim(rectAround(position, 1, 1), { borderMargin: 0.1 }))
                addParkBench(context, { position, turns: turnsToward([-side[0], -side[1]]) }, 1.8);
        }
        rankOf(
            context,
            random.integer(3, 5),
            [0.4, 0.4],
            (placement) => addCampusTree(context, placement, random.range(4.6, 6.2)),
            0.9,
        );
        for (let tuft = 0; tuft < 10; tuft++) {
            const at: Vec2 = [random.range(lawn.x0 + 0.4, lawn.x1 - 0.4), random.range(lawn.z0 + 0.4, lawn.z1 - 0.4)];
            addGrassTuft(context, random, at, random.range(0.2, 0.4), 'grassTuft');
        }
        // A bulb over the walk at each way in. Where there is a whole wall, its windows light the walk.
        const bulbs: [Side, Vec2][] = [
            ['n', [middle, 1.5]],
            ['s', [middle, size - 1.5]],
            ['w', [1.5, middle]],
            ['e', [size - 1.5, middle]],
        ];
        for (const [side, [x, z]] of bulbs) {
            const state = fixtureState(random, { flickering: 0.1, dead: 0.2 }, context.blackoutAt([x, z]));
            if (context.info.edges[side].shape.kind === 'wall') continue;

            addBulb(context, [x, 3.0, z], { cableTop: context.info.zone.ceilingHeight, state });
        }
    },
};

export const schoolHallArchetypes = {
    sportsHall,
    lectureAmphitheatre,
    campusQuad,
} satisfies Record<string, Archetype>;
