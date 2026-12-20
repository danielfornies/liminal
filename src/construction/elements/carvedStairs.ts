import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { SeededRandom } from '../../shared/random';
import { expandRect, rectCenter, rectsOverlap } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import type { Solid } from '../sculpt/sdf';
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
 * The way onto a flight: floor kept clear `apron` metres before its foot, reaching `roomward` metres past
 * the mass beside it, so nothing set down later can shut it in.
 */
const apron = 1.5;
const roomward = 0.9;
/** Headroom over each nosing under a tunnel's roof, and the roof's thickness where it opens onto the landing. */
const tunnelHeadroom = 2.3;
const roofThickness = 0.4;
const bridgeThickness = 0.6;
const tread = 0.3;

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

/** A way to climb that may or may not fit: the ground it takes, the way onto it, and a builder returning its lamps. */
type Climb = { rects: Rect[]; way: Rect; build: () => Vec3[] };

/**
 * A block of mass standing on the floor under `outline` to `top`: walkable there, or too high to climb.
 * Hewn, it is rock with a level top laid over it to stand on.
 */
const addBlock = (
    context: ChunkContext,
    outline: readonly Vec2[],
    top: number,
    { mass, cap, walkable, hewn }: Stone & { cap: MaterialKey; walkable: boolean },
): void => {
    const laid = hewn && walkable;
    const build = () =>
        context.mesh.prism(cap, outline, [0, top], { sides: mass, hidden: laid ? ['bottom', 'top'] : ['bottom'] });
    if (hewn) hewRock(context, [prismOfRock(outline, [-0.4, laid ? top - 0.03 : top])], build);
    else build();
    if (laid) {
        context.mesh.polygon(cap, outline, top, 'up');
        context.hewn.air.push(airOverFloor(outline, top));
    }
    if (walkable) context.addFloorPolygon(outline.map(([x, z]): Vec3 => [x, top, z]));
    context.addPolygonCollider(outline, { bottom: 0, top: walkable ? top - 0.02 : top + 1 });
};

/** The height of a `[distance, height]` line at `distance`, between the points either side of it. */
const heightAlong = (line: readonly Vec2[], distance: number): number => {
    const sorted = [...line].sort((a, b) => a[0] - b[0]);
    const after = sorted.findIndex(([at]) => at >= distance);
    if (after <= 0) return sorted[Math.max(after, 0)][1];

    const [[a, low], [b, high]] = [sorted[after - 1], sorted[after]];
    return b - a > 1e-6 ? low + ((high - low) * (distance - a)) / (b - a) : high;
};

/**
 * A wall of mass `width` thick on the line from `start` along `heading`, rising to the heights of `profile`
 * (`[distance, height]` points, from 0 on) from the floor, or from the line `bottom` traces back to 0.
 * Hewn, it is rock running down into the floor.
 */
const addCheek = (
    context: ChunkContext,
    { start, heading, width }: { start: Vec2; heading: number; width: number },
    profile: readonly Vec2[],
    { mass, hewn }: Stone,
    bottom?: readonly Vec2[],
): void => {
    const length = profile[profile.length - 1][0];
    const under: readonly Vec2[] = bottom ?? [
        [length, 0],
        [0, 0],
    ];
    const build = () =>
        context.mesh.withFrame({ position: start, turns: 0, pose: { yaw: Math.PI / 2 - heading } }, () =>
            context.mesh.extrudeSide(mass, [...profile, ...under], [-width / 2, width / 2]),
        );
    if (hewn) {
        const foot = (distance: number) => (bottom ? heightAlong(bottom, distance) : -0.4);
        const pieces = profile.slice(1).flatMap(([to, high], index): Solid[] => {
            const [from, low] = profile[index];
            if (to - from < 1e-6) return [];

            const ends: Vec2 = [low, high];
            const feet: Vec2 = [foot(from), foot(to)];
            return [
                slabOfRock(
                    polar(start, heading, from),
                    polar(start, heading, to),
                    width / 2,
                    [Math.min(ends[0], feet[0]), Math.min(ends[1], feet[1])],
                    [Math.max(ends[0], feet[0]), Math.max(ends[1], feet[1])],
                ),
            ];
        });
        hewRock(context, pieces, build);
    } else {
        build();
    }
    const top = Math.max(...profile.map(([, height]) => height));
    if (!bottom) context.addPolygonCollider(orientedRect(start, heading, length, width), { bottom: 0, top: top + 1 });
};

/** The heading of a flight along the wall `frame`, towards growing `along` (1) or falling (-1). */
const alongHeading = (frame: ReturnType<typeof wallFrame>, sign: number): number =>
    sign > 0 ? frame.alongAngle : frame.alongAngle + Math.PI;

/**
 * A solid flight in a lane between cheeks, from `start` along `heading`, climbing `heights`; hewn, the air
 * over it is kept clear of the rock.
 */
const addLaneFlight = (cut: Cut, start: Vec2, heading: number, [from, to]: Vec2): void => {
    // The lane's own cheeks stand in for a monolith's, and no curtail steps out past them.
    const form = cut.stair.finish?.form;
    const finish: StairFinish | undefined =
        cut.stair.finish && (form === 'curtail' || form === 'monolith')
            ? { ...cut.stair.finish, form: form === 'curtail' ? 'nosed' : 'block' }
            : cut.stair.finish;
    const flight = addFlight(cut.context, {
        start,
        heading,
        width: cut.width,
        from,
        to,
        tread,
        material: cut.stair.material,
        sideMaterial: cut.stair.sideMaterial ?? cut.mass,
        support: { kind: 'solid', base: 0 },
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
    const [low, high] = [along - edge, context.size - edge - along];
    if (low >= 0 && low < 0.8) return edge;
    return high >= 0 && high < 0.8 ? context.size - edge : along;
};

/** A tunnel's roof over the lane, from `start` along `heading` for `run` metres climbing to `level`: its lamp. */
const addTunnelRoof = (cut: Cut, start: Vec2, heading: number, level: number): Vec3 => {
    const { run, rise, width } = cut;
    const top = level + rise + tunnelHeadroom + roofThickness;
    const soffit = (distance: number) => (level * distance) / run + rise + tunnelHeadroom;
    addCheek(
        cut.context,
        { start, heading, width },
        [
            [0, soffit(0)],
            [run, soffit(run)],
        ],
        cut,
        [
            [run, top],
            [0, top],
        ],
    );
    const [x, z] = polar(start, heading, run / 2);
    return [x, soffit(run / 2) - 0.35, z];
};

/**
 * The top of the cheek beside a flight climbing the whole way to the opening, over its `run`: a parapet's
 * height over the steps, or a tunnel's roof; and level beyond, over `landing` metres more.
 */
const flightCheek = (cut: Cut, landing = 0): Vec2[] => {
    const { run, rise, opening } = cut;
    const guarded = opening.level + parapetHeight;
    const beyond: Vec2[] = landing > 0 ? [[run + landing, guarded]] : [];
    if (!cut.tunnel) return [[0, rise + parapetHeight], [run, guarded], ...beyond];
    const roofed = opening.level + rise + tunnelHeadroom + roofThickness;
    const stepDown: Vec2[] = landing > 0 ? [[run, guarded]] : [];
    return [[0, roofed], [run, roofed], ...stepDown, ...beyond];
};

/**
 * A flight against the opening's wall, in a lane beside the landing at its `end`, climbing to it in one go:
 * the cheek beside it runs on along the landing as its parapet.
 */
const straightAlongWall = (cut: Cut, end: 0 | 1): Climb => {
    const { context, opening, width, cheek, run } = cut;
    const frame = wallFrame(opening.side);
    const sign = end === 0 ? 1 : -1;
    const head = cut.heads[end];
    const far = cut.ends[1 - end];
    const foot = head - sign * run;
    const level = opening.level;
    const heading = alongHeading(frame, sign);
    const rects = [frame.rect(span(foot, far), [0, width + cheek])];
    const way = frame.rect(span(foot, foot - sign * apron), [0, width + cheek + roomward]);
    const build = (): Vec3[] => {
        addLaneFlight(cut, frame.point(foot, width / 2), heading, [0, level]);
        addLanding(cut, head, far, atWall(context, far));
        const cheekLine = { start: frame.point(foot, width + cheek / 2), heading, width: cheek };
        addCheek(context, cheekLine, flightCheek(cut, Math.abs(far - head)), cut);
        return cut.tunnel ? [addTunnelRoof(cut, frame.point(foot, width / 2), heading, level)] : [];
    };
    return { rects, way, build };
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
    return { rects, way, build: () => buildDoubled(cut, { away, head, far, turn, back }) };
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
 * A flight against a neighbouring wall, climbing towards the corner it shares with the opening's wall, onto
 * a landing that runs from that corner along the opening's wall to the opening. `atStart` names the corner.
 */
const roundTheCorner = (cut: Cut, atStart: boolean): Climb | undefined => {
    const { context, opening, width, cheek, run } = cut;
    const { size } = context;
    const edge = worldConfig.wallHalfThickness;
    const wall: Side = cornerSide(opening.side, atStart);
    const { shape, level: wallLevel } = context.info.edges[wall];
    if (shape.kind === 'open' || (shape.kind !== 'wall' && wallLevel > 0.05)) return undefined;

    const frame = wallFrame(opening.side);
    const side = wallFrame(wall);
    const level = opening.level;
    // Along the neighbouring wall, the corner and the way away from it.
    const meetsAtStart = cornerSide(wall, true) === opening.side;
    const [corner, away] = meetsAtStart ? [edge, 1] : [size - edge, -1];
    const head = corner + away * (width + cheek);
    const foot = head + away * run;
    // Along the opening's wall, the corner and the landing's far end.
    const [near, far] = atStart ? [edge, cut.ends[1]] : [size - edge, cut.ends[0]];
    const toward = Math.sign(far - near);
    const heading = alongHeading(side, -away);
    const rects = [frame.rect(span(near, far), [0, width + cheek]), side.rect(span(head, foot), [0, width + cheek])];
    const way = side.rect(span(foot, foot + away * apron), [0, width + cheek + roomward]);
    const build = (): Vec3[] => {
        addLaneFlight(cut, side.point(foot, width / 2), heading, [0, level]);
        // The corner the flight arrives in, as deep as the lane and the cheek.
        const arrival = near + toward * width;
        const corner = frame.outline([Math.min(near, arrival), Math.max(near, arrival)], [0, width + cheek]);
        addBlock(context, corner, level, { ...cut, walkable: true });
        addLanding(cut, arrival, far, atWall(context, far));
        addCheek(
            context,
            { start: frame.point(arrival, width + cheek / 2), heading: alongHeading(frame, toward), width: cheek },
            [
                [0, level + parapetHeight],
                [Math.abs(far - arrival), level + parapetHeight],
            ],
            cut,
        );
        addCheek(context, { start: side.point(foot, width + cheek / 2), heading, width: cheek }, flightCheek(cut), cut);
        return cut.tunnel ? [addTunnelRoof(cut, side.point(foot, width / 2), heading, level)] : [];
    };
    return { rects, way, build };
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
        return { rects, way, build: () => buildBridge({ ...cut, hewn: false }, middle, length) };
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
            flightCheek({ ...cut, tunnel: false }),
            cut,
        );
    }
    return [];
};

/** Whether a climb's ground lies inside the chunk, clear of what is built, claimed and kept. */
const fits = (context: ChunkContext, climb: Climb, avoid: readonly Rect[]): boolean => {
    const edge = worldConfig.wallHalfThickness - 0.01;
    const { size } = context;
    return [...climb.rects, climb.way].every(
        (rect) =>
            rect.x0 > edge &&
            rect.z0 > edge &&
            rect.x1 < size - edge &&
            rect.z1 < size - edge &&
            !avoid.some((other) => rectsOverlap(other, rect)) &&
            context.placement.isFree(rect, { borderMargin: 0, ignoreCorners: true }) &&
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
        snapToWall(context, Math.max(bounds[0], span[0] - 0.4 - cheek)),
        snapToWall(context, Math.min(bounds[1], span[1] + 0.4 + cheek)),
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
        if (options.skip?.(opening)) continue;

        const cut = cutFor(context, opening, style, carving, raisedSides);
        const ends = random.shuffle<0 | 1>([0, 1]);
        const corners = random.shuffle([true, false]);
        const bridges = options.bridges ? bridgeAcross(cut) : [];
        const candidates: Climb[] = [
            ...(carving.bridge ? bridges : []),
            ...ends.map((end) => straightAlongWall(cut, end)),
            ...corners.flatMap((atStart) => roundTheCorner(cut, atStart) ?? []),
            ...ends.map((end) => doubledAlongWall(cut, end)),
            ...(carving.bridge ? [] : bridges),
        ];
        // Before any other opening still to reach, the floor its tower would need stays free.
        const others = openings
            .filter((other) => other !== opening && !options.skip?.(other) && !reached.includes(other))
            .map((other) => towerGround(context, other, style));
        const avoid = [...(options.avoid ?? []), ...others];
        const climb = candidates.find((each) => fits(context, each, avoid));
        if (!climb) continue;

        lamps.push(...climb.build());
        if (cut.hewn && !bridges.includes(climb)) hewClimb(context, climb);
        for (const rect of [...climb.rects, climb.way]) {
            context.placement.reserve(rect);
            context.stairwells.push(rect);
        }
        context.solidStairs.push(...climb.rects);
        context.stairFeet[opening.side] = rectCenter(climb.way);
        context.keptClear.push(climb.way);
        reached.push(opening);
    }
    return { reached, lamps };
};
