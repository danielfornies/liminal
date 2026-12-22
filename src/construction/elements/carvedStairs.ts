import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { boundsOf } from '../../shared/geometry';
import type { SeededRandom } from '../../shared/random';
import { expandRect, rectCenter, rectsOverlap, subtractRects } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import type { Solid } from '../sculpt/sdf';
import {
    apron,
    type Course,
    type CourseOptions,
    type CoursePiece,
    coursesFrom,
    easyPitch,
    type Portal,
    steepPitch,
} from './carvedCourse';
import { airOverFlight, airOverFloor, boxOfRock, hewRock, prismOfRock, slabOfRock } from './hewn';
import { cornerSide, type LevelStyle, type RaisedOpening, raisedOpenings, towerGround, wallFrame } from './levels';
import { addSlab, orientedRect, polar } from './organic';
import { addFlight, flightLength, type StairFinish } from './stairs';

/**
 * Stairs cut into the building rather than set before it. Each climbs to a raised opening through a mass
 * of the room's own walls: a lane between the wall and a solid cheek, or out in the room under a bridge,
 * to a landing that is mass all the way down. Heights are from the floor plane.
 */

/** How a room cuts its stairs. */
export type Carving = {
    /** The mass they are cut from: its faces, cheeks and parapets. */
    mass: MaterialKey;
    /**
     * Beside a flight against a wall: a `raking` cheek a parapet's height over the steps, or a `tunnel`,
     * the flight climbing through the mass under a roof that follows it.
     */
    cheek: 'raking' | 'tunnel';
    /** Whether a flight out in the room, rising to a bridge across to the opening, comes first where one may. */
    bridge: boolean;
    /**
     * Whether the stairs are hewn from the rock of a cave, their landings, cheeks and roofs melded into it
     * (see `hewn.ts`), rather than built. A bridge is built either way.
     */
    hewn: boolean;
    random: SeededRandom;
};

/** How high a cheek or parapet stands over the steps or the landing beside it. */
const parapetHeight = 1;
/**
 * The way onto a flight, or out of a passage under it, is kept clear this far past the mass beside it, so
 * nothing set down later can shut it in.
 */
const roomward = 0.9;
/** Headroom over each nosing under a tunnel's roof, and the roof's thickness where it opens onto the landing. */
const tunnelHeadroom = 2.3;
const roofThickness = 0.4;
const bridgeThickness = 0.6;
/** How far a level floor laps over whatever meets it. */
const floorLap = 0.01;
/** How wide the piers stand between a tunnel's openings. */
const pierWidth = 0.42;
const tread = easyPitch.tread;

/** One opening's climb and the mass round it, as the cases below lay it out. */
type Cut = {
    context: ChunkContext;
    opening: RaisedOpening;
    /** The lane a flight climbs in, and the cheek beside it. */
    width: number;
    cheek: number;
    /** How far a flight climbing to the opening in one go runs, and how high each of its steps rises. */
    run: number;
    rise: number;
    /** Where the opening's wall may carry mass, along it. */
    bounds: Vec2;
    /**
     * Along the opening's wall: where a flight beside the opening arrives, at the jamb of either end, and
     * where the landing before the opening ends beyond either end.
     */
    heads: Vec2;
    ends: Vec2;
    mass: MaterialKey;
    cap: MaterialKey;
    stair: LevelStyle['stair'];
    tunnel: boolean;
    hewn: boolean;
};

/** What a cheek or block is cut from, and whether it is hewn from a cave's rock. */
type Stone = Pick<Cut, 'mass' | 'hewn'>;

/** A way cut through a climb's mass to the doorway in the wall at `side`, and the floor kept clear before it. */
type Passage = { side: Side; rect: Rect };

/**
 * A way to climb that may or may not fit: the ground it takes, the way onto it, the passages through it, the
 * raised openings it reaches and a builder returning its lamps.
 */
type Climb = { rects: Rect[]; way: Rect; passages: Passage[]; serves: RaisedOpening[]; build: () => Vec3[] };

/**
 * A block of mass under `outline` from the floor, or from `base`, to `top`: walkable there, or too high to climb.
 * Hewn, it is rock with a level top laid over it to stand on.
 */
const addBlock = (
    context: ChunkContext,
    outline: readonly Vec2[],
    top: number,
    { mass, cap, walkable, hewn, base = 0 }: Stone & { cap: MaterialKey; walkable: boolean; base?: number },
): void => {
    const laid = hewn && walkable;
    const build = () => {
        context.mesh.prism(cap, outline, [base, top], { sides: mass, hidden: laid ? ['bottom', 'top'] : ['bottom'] });
        if (base > 0) context.mesh.polygon(mass, outline, base, 'down');
    };
    if (hewn) hewRock(context, [prismOfRock(outline, [-0.4, laid ? top - 0.03 : top])], build);
    else build();
    if (laid) {
        context.mesh.polygon(cap, outline, top, 'up');
        context.hewn.air.push(airOverFloor(outline, top));
    }
    if (walkable) {
        // Lapping over the steps it meets by a hair, so nobody finds the seam between the two.
        const floor = cornersOf(expandRect(boundsOf(outline), floorLap));
        context.addFloorPolygon(floor.map(([x, z]): Vec3 => [x, top, z]));
    }
    context.addPolygonCollider(outline, { bottom: base, top: walkable ? top - 0.02 : top + 1 });
};

/** The line a wall of mass stands on. */
type MassLine = { start: Vec2; heading: number; width: number };

/** Mass between two lines of `[distance, height]` points along `line`, drawn as one outline seen from the side. */
const drawAlong = (context: ChunkContext, { start, heading, width }: MassLine, outline: Vec2[], mass: MaterialKey) =>
    context.mesh.withFrame({ position: start, turns: 0, pose: { yaw: Math.PI / 2 - heading } }, () =>
        context.mesh.extrudeSide(mass, outline, [-width / 2, width / 2]),
    );

/** How far a cheek's coping and plinth stand out past its faces, and how high each is. */
const trim = { proud: 0.04, coping: 0.09, plinth: 0.24 };

/** The coping along the top of a cheek and the plinth along its foot, wherever it stands on the floor. */
const trimCheek = (
    context: ChunkContext,
    line: MassLine,
    profile: readonly Vec2[],
    standing: readonly (readonly [Vec2, number])[],
    mass: MaterialKey,
): void => {
    const proud = { ...line, width: line.width + trim.proud * 2 };
    const over = profile.map(([distance, height]): Vec2 => [distance, height + trim.coping]);
    drawAlong(context, proud, [...over, ...[...profile].reverse()], mass);
    for (const [[from, to], base] of standing) {
        if (base > 0) continue;

        const outline: Vec2[] = [
            [from, trim.plinth],
            [to, trim.plinth],
            [to, 0],
            [from, 0],
        ];
        drawAlong(context, proud, outline, mass);
    }
};

/**
 * A wall of mass on `line`, rising to the heights of `profile` (`[distance, height]` points, from 0 on) from
 * the floor, or over a portal from its head, as `bases` lists the heights it stands on, stretch by stretch.
 * Hewn, it is rock running down into the floor.
 */
const addCheek = (
    context: ChunkContext,
    line: MassLine,
    profile: readonly Vec2[],
    { mass, hewn }: Stone,
    bases?: readonly (readonly [Vec2, number])[],
): void => {
    const { start, heading, width } = line;
    const length = profile[profile.length - 1][0];
    const standing = bases ?? [[[0, length], 0] as const];
    const under = standing.flatMap(([[from, to], base]): Vec2[] => [
        [from, base],
        [to, base],
    ]);
    const build = () => drawAlong(context, line, [...profile, ...under.reverse()], mass);
    if (!hewn) trimCheek(context, line, profile, standing, mass);
    if (hewn) {
        const pieces = profile.slice(1).flatMap(([to, high], index): Solid[] => {
            const [from, low] = profile[index];
            if (to - from < 1e-6) return [];

            const ends: [Vec2, Vec2] = [polar(start, heading, from), polar(start, heading, to)];
            return [slabOfRock(...ends, width / 2, [-0.4, -0.4], [low, high])];
        });
        hewRock(context, pieces, build);
    } else {
        build();
    }
    const top = Math.max(...profile.map(([, height]) => height));
    for (const [[from, to], base] of standing)
        context.addPolygonCollider(orientedRect(polar(start, heading, from), heading, to - from, width), {
            bottom: base,
            top: top + 1,
        });
};

/** Mass over the lane on `line`, from the sloping `soffit` up to `top`. */
const addRoof = (
    context: ChunkContext,
    line: MassLine,
    soffit: readonly [Vec2, Vec2],
    top: number,
    { mass, hewn }: Stone,
): void => {
    const { start, heading, width } = line;
    const [[near, low], [far, high]] = soffit;
    const build = () => drawAlong(context, line, [...soffit, [far, top], [near, top]], mass);
    if (!hewn) {
        build();
        return;
    }
    const ends: [Vec2, Vec2] = [polar(start, heading, near), polar(start, heading, far)];
    hewRock(context, [slabOfRock(...ends, width / 2, [low, high], [top, top])], build);
};

/** The heading of a flight along the wall `frame`, towards growing `along` (1) or falling (-1). */
const alongHeading = (frame: ReturnType<typeof wallFrame>, sign: number): number =>
    sign > 0 ? frame.alongAngle : frame.alongAngle + Math.PI;

/**
 * A solid flight in a lane between cheeks, from `start` along `heading`, climbing `heights`; hewn, the air
 * over it is kept clear of the rock. Part of a longer flight takes its share of the `steps`, over a portal from
 * its head at `base` up.
 */
const addLaneFlight = (
    cut: Cut,
    start: Vec2,
    heading: number,
    [from, to]: Vec2,
    { steps, base = 0, depth = tread }: { steps?: number; base?: number; depth?: number } = {},
): void => {
    // The lane's own cheeks stand in for a monolith's and for closed strings, and no curtail steps out past them.
    const form = cut.stair.finish?.form;
    const finish: StairFinish | undefined =
        cut.stair.finish && (form === 'curtail' || form === 'monolith' || form === 'boxed')
            ? { ...cut.stair.finish, form: form === 'monolith' ? 'block' : 'nosed' }
            : cut.stair.finish;
    const flight = addFlight(cut.context, {
        start,
        heading,
        width: cut.width,
        from,
        to,
        tread: depth,
        steps,
        material: cut.stair.material,
        sideMaterial: cut.stair.sideMaterial ?? cut.mass,
        support: { kind: 'solid', base },
        left: false,
        right: false,
        finish,
    });
    if (cut.hewn) cut.context.hewn.air.push(airOverFlight(start, flight.end, cut.width, [from, to], cut.rise));
};

/**
 * The landing along the opening's wall in the lane, from `head`, where a flight arrives, to `far`: walkable
 * mass, with a parapet closing its far end unless the wall at the corner does.
 */
const addLanding = (cut: Cut, head: number, far: number, wallAtFar: boolean): void => {
    const { context, opening, width, cheek, mass, cap } = cut;
    const frame = wallFrame(opening.side);
    const sign = Math.sign(far - head);
    const end = wallAtFar ? far : far - sign * cheek;
    addBlock(context, frame.outline([Math.min(head, end), Math.max(head, end)], [0, width]), opening.level, {
        mass,
        cap,
        walkable: true,
        hewn: cut.hewn,
    });
    if (!wallAtFar)
        addBlock(
            context,
            frame.outline([Math.min(end, far), Math.max(end, far)], [0, width]),
            opening.level + parapetHeight,
            { mass, cap: mass, walkable: false, hewn: cut.hewn },
        );
    const [from, to] = [frame.point(head, width), frame.point(end, width)];
    context.addRail(from, to, opening.level, parapetHeight);
};

/** Whether `along` meets the inner face of an end wall of the opening's wall. */
const atWall = (context: ChunkContext, along: number): boolean => {
    const edge = worldConfig.wallHalfThickness;
    return Math.abs(along - edge) < 0.02 || Math.abs(along - (context.size - edge)) < 0.02;
};

/** `along` moved onto the inner face of the end wall it lies within a stride of. */
const snapToWall = (context: ChunkContext, along: number): number => {
    const edge = worldConfig.wallHalfThickness;
    if (along < edge + 0.8) return edge;
    return along > context.size - edge - 0.8 ? context.size - edge : along;
};

/** A flight's climb: how far it runs, how high each step rises, and the floors it joins. */
type Climbed = { run: number; rise: number; heights: Vec2 };

/** A tunnel's roof over the lane, from `start` along `heading` over the flight's `climb`: its lamp. */
const addTunnelRoof = (cut: Cut, start: Vec2, heading: number, { run, rise, heights }: Climbed): Vec3 => {
    const [low, high] = heights;
    const top = high + rise + tunnelHeadroom + roofThickness;
    const soffit = (distance: number) => low + ((high - low) * distance) / run + rise + tunnelHeadroom;
    addRoof(
        cut.context,
        { start, heading, width: cut.width },
        [
            [0, soffit(0)],
            [run, soffit(run)],
        ],
        top,
        cut,
    );
    const [x, z] = polar(start, heading, run / 2);
    return [x, soffit(run / 2) - 0.35, z];
};

/** The top of the cheek beside a flight: a parapet's height over the steps, or level with a tunnel's roof. */
const flightCheek = ({ run, rise, heights: [low, high] }: Climbed, tunnel: boolean): Vec2[] => {
    const roofed = high + rise + tunnelHeadroom + roofThickness;
    return tunnel
        ? [
              [0, roofed],
              [run, roofed],
          ]
        : [
              [0, low + rise + parapetHeight],
              [run, high + parapetHeight],
          ];
};

/** A stretch of floor plan and the height its mass starts at: the floor, or the head of a portal through it. */
type Standing = { rect: Rect; base: number };

/** `rect` cut where the course's portals pass under it. */
const overPortals = (rect: Rect, portals: readonly Standing[]): Standing[] =>
    portals
        .reduce<Standing[]>(
            (pieces, portal) =>
                pieces.flatMap((piece) => {
                    if (!rectsOverlap(piece.rect, portal.rect)) return [piece];
                    const { rect: a } = piece;
                    const { rect: b } = portal;
                    const shared: Rect = {
                        x0: Math.max(a.x0, b.x0),
                        z0: Math.max(a.z0, b.z0),
                        x1: Math.min(a.x1, b.x1),
                        z1: Math.min(a.z1, b.z1),
                    };
                    const rest = subtractRects(a, [b]).map((each): Standing => ({ rect: each, base: piece.base }));
                    return [...rest, { rect: shared, base: Math.max(piece.base, portal.base) }];
                }),
            [{ rect, base: 0 }],
        )
        .filter(({ rect: { x0, z0, x1, z1 } }) => x1 - x0 > 1e-3 && z1 - z0 > 1e-3);

const cornersOf = ({ x0, z0, x1, z1 }: Rect): Vec2[] => [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
];

/** The ground a piece of the course takes, its cheek with it. */
const groundOf = (cut: Cut, piece: CoursePiece): Rect => {
    const depth = cut.width + cut.cheek;
    const frame = wallFrame(piece.side);
    if (piece.kind !== 'corner') return frame.rect(span(...piece.along), [0, depth]);

    const edge = worldConfig.wallHalfThickness;
    const { size } = cut.context;
    return frame.rect(piece.atStart ? [edge, edge + depth] : [size - edge - depth, size - edge], [0, depth]);
};

/** The corner the course turns in on the level: the lane's floor either way and a pier where its cheeks meet. */
const addCorner = (cut: Cut, piece: CoursePiece & { kind: 'corner' }, portals: readonly Standing[]): void => {
    const { context, width, cheek, mass, cap, hewn } = cut;
    const { size } = context;
    const edge = worldConfig.wallHalfThickness;
    const frame = wallFrame(piece.side);
    const from = (near: number, far: number): Vec2 =>
        piece.atStart ? [edge + near, edge + far] : [size - edge - far, size - edge - near];
    const depth = width + cheek;
    const { height } = piece;
    for (const lane of [frame.rect(from(0, depth), [0, width]), frame.rect(from(0, width), [width, depth])])
        for (const { rect, base } of overPortals(lane, portals))
            addBlock(context, cornersOf(rect), height, { mass, cap, walkable: true, hewn, base });
    for (const { rect, base } of overPortals(frame.rect(from(width, depth), [width, depth]), portals))
        addBlock(context, cornersOf(rect), height + parapetHeight + 0.12, {
            mass,
            cap: mass,
            walkable: false,
            hewn,
            base,
        });
};

/** Runs of a flight's steps, counted from its foot, that stand on the floor or over a portal. */
const runsOf = (piece: CoursePiece & { kind: 'flight' }, portals: readonly Portal[]) => {
    const [head, foot] = piece.along;
    const runs: { from: number; to: number; base: number }[] = [];
    for (let step = 0; step < piece.steps; step++) {
        const [low, high] = span(
            foot + ((head - foot) * step) / piece.steps,
            foot + ((head - foot) * (step + 1)) / piece.steps,
        );
        const over = portals.filter(
            ({ side, along }) => side === piece.side && low < along[1] - 1e-6 && high > along[0] + 1e-6,
        );
        const base = Math.max(0, ...over.map((portal) => portal.head));
        const last = runs[runs.length - 1];
        if (last && last.base === base) last.to = step + 1;
        else runs.push({ from: step, to: step + 1, base });
    }
    return runs;
};

/**
 * The openings a tunnel looks out into the room by, over the parapet beside its steps: piers of the mass with
 * the roof's own edge over them.
 */
const addLoggia = ({ context, mass }: Cut, line: MassLine, climb: Climbed): void => {
    const { run, rise, heights } = climb;
    const [low, high] = heights;
    const slope = (high - low) / run;
    const soffit = (distance: number) => low + slope * distance + rise + tunnelHeadroom;
    const roof = high + rise + tunnelHeadroom + roofThickness;
    const parapet =
        ([, from]: Vec2, [, to]: Vec2) =>
        (distance: number) =>
            from + ((to - from) * distance) / run;
    const [foot, head] = flightCheek(climb, false);
    const sill = parapet(foot, head);
    addRoof(
        context,
        line,
        [
            [0, soffit(0)],
            [run, soffit(run)],
        ],
        roof,
        { mass, hewn: false },
    );
    const bays = Math.max(2, Math.round(run / 1.7));
    for (let pier = 0; pier <= bays; pier++) {
        const middle = pierWidth / 2 + ((run - pierWidth) * pier) / bays;
        const [near, far] = [middle - pierWidth / 2, middle + pierWidth / 2];
        const outline: Vec2[] = [
            [near, sill(near)],
            [far, sill(far)],
            [far, soffit(far)],
            [near, soffit(near)],
        ];
        drawAlong(context, line, outline, mass);
    }
};

/** A flight of the course in its lane and the cheek beside it, a tunnel's roof over it: its lamp, if roofed. */
const addCourseFlight = (
    cut: Cut,
    piece: CoursePiece & { kind: 'flight' },
    { portals, tread }: Pick<Course, 'portals' | 'tread'>,
): Vec3[] => {
    const { context, width, cheek, mass } = cut;
    const frame = wallFrame(piece.side);
    const foot = piece.along[1];
    const heading = alongHeading(frame, -piece.toward);
    const [low, high] = piece.heights;
    const rise = (high - low) / piece.steps;
    const start = frame.point(foot, width / 2);
    const runs = runsOf(piece, portals);
    for (const { from, to, base } of runs) {
        const at = polar(start, heading, from * tread);
        const heights: Vec2 = [low + from * rise, low + to * rise];
        addLaneFlight(cut, at, heading, heights, { steps: to - from, base, depth: tread });
        if (base > 0) context.mesh.polygon(mass, orientedRect(at, heading, (to - from) * tread, width), base, 'down');
    }
    const climb = { run: piece.steps * tread, rise, heights: piece.heights };
    const roofed = cut.tunnel && piece.steps >= 8;
    const bases = runs.map(({ from, to, base }): [Vec2, number] => [[from * tread, to * tread], base]);
    const line = { start: frame.point(foot, width + cheek / 2), heading, width: cheek };
    const open = roofed && !cut.hewn;
    addCheek(context, line, flightCheek(climb, roofed && !open), cut, bases);
    if (open) addLoggia(cut, line, climb);
    return roofed ? [addTunnelRoof(cut, start, heading, climb)] : [];
};

/** A level stretch of the course: walkable mass and its cheek standing on as a parapet. */
const addCourseLevel = (cut: Cut, piece: CoursePiece & { kind: 'level' }, portals: readonly Standing[]): void => {
    const { context, width, cheek, mass, cap, hewn } = cut;
    const frame = wallFrame(piece.side);
    const along = span(...piece.along);
    for (const { rect, base } of overPortals(frame.rect(along, [0, width]), portals))
        addBlock(context, cornersOf(rect), piece.height, { mass, cap, walkable: true, hewn, base });
    for (const { rect, base } of overPortals(frame.rect(along, [width, width + cheek]), portals))
        addBlock(context, cornersOf(rect), piece.height + parapetHeight, {
            mass,
            cap: mass,
            walkable: false,
            hewn,
            base,
        });
    context.addRail(frame.point(along[0], width), frame.point(along[1], width), piece.height, parapetHeight);
};

/**
 * A stair winding down round the room's walls from the opening, as `course` lays it: flights in a lane
 * between the wall and a cheek of mass, turning on the level in the corners, over portals cut through to the
 * doorways it passes.
 */
const windingRound = (cut: Cut, course: Course): Climb => {
    const { context, opening, width, cheek } = cut;
    const depth = width + cheek;
    const own = wallFrame(opening.side);
    const [first] = course.pieces;
    const setsOff = first.kind === 'corner' ? (first.atStart ? -1 : 1) : first.toward;
    const edge = worldConfig.wallHalfThickness;
    const head =
        first.kind === 'corner' ? (first.atStart ? edge + depth : context.size - edge - depth) : first.along[0];
    const far = cut.ends[setsOff === 1 ? 0 : 1];
    const passages = course.portals.map(
        ({ side, along, head: base }): Standing => ({
            rect: wallFrame(side).rect(along, [0, depth]),
            base,
        }),
    );
    const ground = [own.rect(span(head, far), [0, depth]), ...course.pieces.map((piece) => groundOf(cut, piece))];
    const foot = course.foot;
    const wayOn = span(foot.along, foot.along + foot.toward * apron);
    return {
        rects: ground.flatMap((rect) =>
            overPortals(rect, passages).flatMap((each) => (each.base === 0 ? [each.rect] : [])),
        ),
        way: wallFrame(foot.side).rect(wayOn, [0, depth + roomward]),
        passages: course.portals.map(({ side, along }) => ({
            side,
            rect: wallFrame(side).rect(along, [0, depth + roomward]),
        })),
        serves: course.serves,
        build: () => {
            addLanding(cut, head, far, atWall(context, far));
            const parapet = {
                start: own.point(head, width + cheek / 2),
                heading: alongHeading(own, -setsOff),
                width: cheek,
            };
            const top = opening.level + parapetHeight;
            const reach = Math.abs(far - head);
            addCheek(
                context,
                parapet,
                [
                    [0, top],
                    [reach, top],
                ],
                cut,
            );
            return course.pieces.flatMap((piece) => {
                if (piece.kind === 'flight') return addCourseFlight(cut, piece, course);
                if (piece.kind === 'level') addCourseLevel(cut, piece, passages);
                else addCorner(cut, piece, passages);
                return [];
            });
        },
    };
};

/**
 * A flight doubling back on itself against the opening's wall, beside the landing at its `end`: up the outer
 * lane away from the landing to a half landing, and back up the lane against the wall, a spine of mass
 * between the two rising as the inner flight does and running on as the landing's parapet.
 */
const doubledAlongWall = (cut: Cut, end: 0 | 1): Climb => {
    const { context, opening, width, cheek } = cut;
    const frame = wallFrame(opening.side);
    const half = flightLength(opening.level / 2, tread);
    // The way the tower runs from the landing.
    const away = end === 0 ? -1 : 1;
    const head = cut.heads[end];
    const far = cut.ends[1 - end];
    const turn = head + away * half;
    // The half landing runs on to the end wall where that is near, else a parapet closes it.
    const wall = away > 0 ? context.size - worldConfig.wallHalfThickness : worldConfig.wallHalfThickness;
    const short = (wall - (turn + away * width)) * away;
    const back = short >= 0 && short < cheek + 0.8 ? wall : turn + away * (width + cheek);
    const outer = width * 2 + cheek * 2;
    const rects = [
        frame.rect(span(back, far), [0, width + cheek]),
        frame.rect(span(back, head), [width + cheek, outer]),
    ];
    const way = frame.rect(span(head, head - away * apron), [width + cheek, outer + roomward]);
    return {
        rects,
        way,
        passages: [],
        serves: [opening],
        build: () => buildDoubled(cut, { away, head, far, turn, back }),
    };
};

/** The ends of `a` and `b`, lowest first. */
const span = (a: number, b: number): Vec2 => [Math.min(a, b), Math.max(a, b)];

/**
 * The flights, half landing, spine and cheek of {@link doubledAlongWall}, along the opening's wall: the
 * tower running `away` from the landing's `head` to its `back`, turning at `turn`, the landing on to `far`.
 */
const buildDoubled = (
    cut: Cut,
    { away, head, far, turn, back }: { away: number; head: number; far: number; turn: number; back: number },
): Vec3[] => {
    const { context, opening, width, cheek, rise } = cut;
    const { level } = opening;
    const frame = wallFrame(opening.side);
    const lanes = width * 2 + cheek;
    const half = Math.abs(turn - head);
    const wallBehind = atWall(context, back);
    const turnEnd = wallBehind ? back : back - away * cheek;
    addLaneFlight(cut, frame.point(head, width + cheek + width / 2), alongHeading(frame, away), [0, level / 2]);
    addBlock(context, frame.outline(span(turn, turnEnd), [0, lanes]), level / 2, { ...cut, walkable: true });
    if (!wallBehind) {
        const end = frame.outline(span(turnEnd, back), [0, lanes]);
        addBlock(context, end, level / 2 + parapetHeight, { ...cut, cap: cut.mass, walkable: false });
    }
    addLaneFlight(cut, frame.point(turn, width / 2), alongHeading(frame, -away), [level / 2, level]);
    addLanding(cut, head, far, atWall(context, far));
    const spine = { start: frame.point(turn, width + cheek / 2), heading: alongHeading(frame, -away), width: cheek };
    const landing = Math.abs(far - head);
    const spineTop: Vec2[] = [
        [0, level / 2 + rise + parapetHeight],
        [half, level + parapetHeight],
        [half + landing, level + parapetHeight],
    ];
    addCheek(context, spine, spineTop, cut);
    const outside = { start: frame.point(head, lanes + cheek / 2), heading: alongHeading(frame, away), width: cheek };
    const outsideTop: Vec2[] = [
        [0, rise + parapetHeight],
        [half, level / 2 + parapetHeight],
        [Math.abs(back - head), level / 2 + parapetHeight],
    ];
    addCheek(context, outside, outsideTop, cut);
    return [];
};

/**
 * A flight out in the room, square to the opening's wall, between cheeks of mass, rising onto a bridge
 * that crosses the floor to the opening with a parapet along each side. Bodies walk under the bridge.
 * Returns the bridges that may fit, shortest first, so the flight leaves the most floor behind its foot.
 */
const bridgeAcross = (cut: Cut): Climb[] => {
    const { context, opening, width, cheek, run } = cut;
    const level = opening.level;
    if (level - bridgeThickness < worldConfig.bodyHeight + 0.6) return [];

    const frame = wallFrame(opening.side);
    const middle = (opening.span[0] + opening.span[1]) / 2;
    const half = width / 2 + cheek;
    if (middle - half < cut.bounds[0] || middle + half > cut.bounds[1]) return [];

    const deepest = context.size - worldConfig.wallHalfThickness * 2 - run - apron;
    const lengths: number[] = [];
    for (let length = 3; length <= deepest; length += 0.75) lengths.push(length);
    return lengths.map((length): Climb => {
        const foot = length + run;
        const rects = [frame.rect([middle - half, middle + half], [0, foot])];
        const way = frame.rect([middle - half - roomward, middle + half + roomward], [foot, foot + apron]);
        return {
            rects,
            way,
            passages: [],
            serves: [opening],
            build: () => buildBridge({ ...cut, hewn: false }, middle, length),
        };
    });
};

/** The flight, its cheeks and the bridge of {@link bridgeAcross}, the bridge `length` long from the wall. */
const buildBridge = (cut: Cut, middle: number, length: number): Vec3[] => {
    const { context, opening, width, cheek, run, mass } = cut;
    const { level } = opening;
    const frame = wallFrame(opening.side);
    const foot = length + run;
    const heading = frame.heading + Math.PI;
    addLaneFlight(cut, frame.point(middle, foot), heading, [0, level]);
    addSlab(context, frame.outline([middle - width / 2, middle + width / 2], [0, length]), level, {
        thickness: bridgeThickness,
        material: cut.cap,
        sideMaterial: mass,
        guard: false,
    });
    for (const sign of [-1, 1]) {
        const line = middle + sign * (width / 2 + cheek / 2);
        const outline = frame.outline([line - cheek / 2, line + cheek / 2], [0, length]);
        context.mesh.prism(mass, outline, [level - bridgeThickness, level + parapetHeight]);
        context.addPolygonCollider(outline, { bottom: level - bridgeThickness, top: level + parapetHeight + 1 });
        const rail = middle + sign * (width / 2);
        context.addRail(frame.point(rail, 0), frame.point(rail, length), level, parapetHeight);
        addCheek(
            context,
            { start: frame.point(line, foot), heading, width: cheek },
            flightCheek({ run, rise: cut.rise, heights: [0, level] }, false),
            cut,
        );
    }
    return [];
};

/** Whether a climb's ground lies inside the chunk, clear of what is built, claimed and kept. */
const fits = (context: ChunkContext, climb: Climb, avoid: readonly Rect[]): boolean => {
    const edge = worldConfig.wallHalfThickness - 0.01;
    const { size } = context;
    const passableDoorways = climb.passages.map(({ side }) => side);
    return [...climb.rects, climb.way, ...climb.passages.map((passage) => passage.rect)].every(
        (rect) =>
            rect.x0 > edge &&
            rect.z0 > edge &&
            rect.x1 < size - edge &&
            rect.z1 < size - edge &&
            !avoid.some((other) => rectsOverlap(other, rect)) &&
            context.placement.isFree(rect, { borderMargin: 0, ignoreCorners: true, passableDoorways }) &&
            context.isClear(rect),
    );
};

/** How `opening` is cut: its lane and cheek, its flight, and where along its wall the landing reaches. */
const cutFor = (
    context: ChunkContext,
    opening: RaisedOpening,
    style: LevelStyle,
    carving: Carving,
    raisedSides: ReadonlySet<Side>,
): Cut => {
    const { side, level, span } = opening;
    const width = style.stair.width;
    const cheek = Math.min(0.9, Math.max(0.35, style.depth - width));
    // Keep clear of the corners where another raised opening's landing runs along the wall beside this one.
    const margin = (atStart: boolean) =>
        raisedSides.has(cornerSide(side, atStart))
            ? Math.max(style.depth, width + cheek) + 0.2
            : worldConfig.wallHalfThickness;
    const bounds: Vec2 = [margin(true), context.size - margin(false)];
    const heads: Vec2 = [Math.max(bounds[0], span[0] - 0.3), Math.min(bounds[1], span[1] + 0.3)];
    // A landing ending a stride short of a corner runs on to its wall rather than leave a slit.
    const ends: Vec2 = [
        snapToWall(context, Math.min(span[0] - 0.3, Math.max(bounds[0], span[0] - 0.4 - cheek))),
        snapToWall(context, Math.max(span[1] + 0.3, Math.min(bounds[1], span[1] + 0.4 + cheek))),
    ];
    const run = flightLength(level, tread);
    const rise = level / Math.round(run / tread);
    const roofed = level + rise + tunnelHeadroom + roofThickness;
    return {
        context,
        opening,
        width,
        cheek,
        run,
        rise,
        bounds,
        heads,
        ends,
        mass: carving.mass,
        cap: style.floor,
        stair: style.stair,
        tunnel: carving.cheek === 'tunnel' && roofed + 0.3 < context.ceilingHeight,
        hewn: carving.hewn,
    };
};

/**
 * Leaves a hewn climb standing in the cave's rock: its ground uncleared and stopped by its own colliders,
 * and the way onto its foot cut open to a passage's height.
 */
const hewClimb = (context: ChunkContext, { rects, way }: Climb): void => {
    const { hewn } = context;
    hewn.stairwells.push(...rects, way);
    hewn.ground.push(...rects);
    hewn.air.push(boxOfRock(expandRect(way, 0.3), [-0.6, 3.2]));
};

export type CarveOptions = {
    /**
     * Whether the room is built round its climb, so a flight may stand out in it and a bridge cross it. A
     * room laid out on its own floor plan would be cut in two.
     */
    bridges?: boolean;
    /** False where a stair winding round the room's walls would close the walk along them. */
    winding?: boolean;
    /** Leaves out openings something else reaches. */
    skip?: (opening: RaisedOpening) => boolean;
    /** Ground the room keeps for something of its own. */
    avoid?: readonly Rect[];
};

/**
 * Reaches each raised opening it can, highest first, by a stair cut into the mass of the room: a bridge
 * across the room where `carving` asks for one and the room allows it, else a flight along the opening's own
 * wall in one go, a flight along a neighbouring wall round the corner, a flight doubling back along the
 * opening's wall, or where no wall has room, as before a wide opening, a bridge after all.
 * Returns the openings it reached and where lamps belong in the tunnels it cut.
 */
export const carveClimbs = (
    context: ChunkContext,
    style: LevelStyle,
    carving: Carving,
    options: CarveOptions = {},
): { reached: RaisedOpening[]; lamps: Vec3[] } => {
    const { random } = carving;
    const openings = raisedOpenings(context);
    const raisedSides = new Set(openings.map((opening) => opening.side));
    const reached: RaisedOpening[] = [];
    const lamps: Vec3[] = [];
    for (const opening of openings) {
        if (options.skip?.(opening) || reached.includes(opening)) continue;

        const cut = cutFor(context, opening, style, carving, raisedSides);
        const ends = random.shuffle<0 | 1>([0, 1]);
        const bridges = options.bridges ? bridgeAcross(cut) : [];
        const asked: Omit<CourseOptions, 'pitch'> = {
            heads: [opening.span[0] - 0.3, opening.span[1] + 0.3],
            depth: cut.width + cut.cheek,
            portals: !cut.hewn,
            openings: openings.filter((other) => !reached.includes(other) && !options.skip?.(other)),
        };
        const pitches = options.winding === false ? [] : [easyPitch, steepPitch];
        const courses = pitches.flatMap((pitch) => coursesFrom(context, opening, { ...asked, pitch }));
        const candidates: Climb[] = [
            ...(carving.bridge ? bridges : []),
            ...courses.map((course) => windingRound(cut, course)),
            ...ends.map((end) => doubledAlongWall(cut, end)),
            ...(carving.bridge ? [] : bridges),
        ];
        const climb = candidates.find((each) => {
            // Before any other opening still to reach, the floor its tower would need stays free.
            const others = openings
                .filter((other) => !each.serves.includes(other) && !options.skip?.(other) && !reached.includes(other))
                .map((other) => towerGround(context, other, style));
            return fits(context, each, [...(options.avoid ?? []), ...others]);
        });
        if (!climb) continue;

        lamps.push(...climb.build());
        if (cut.hewn && !bridges.includes(climb)) hewClimb(context, climb);
        const passages = climb.passages.map(({ rect }) => rect);
        for (const rect of [...climb.rects, climb.way, ...passages]) {
            context.placement.reserve(rect);
            context.stairwells.push(rect);
        }
        context.solidStairs.push(...climb.rects);
        context.keptClear.push(climb.way, ...passages);
        for (const { side } of climb.serves) context.stairFeet[side] = rectCenter(climb.way);
        reached.push(...climb.serves);
    }
    return { reached, lamps };
};
