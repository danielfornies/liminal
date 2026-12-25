import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFacePoint } from '../../construction/edgeFrame';
import { addFalseDoor } from '../../construction/elements/doors';
import { addPathWall, offsetPath } from '../../construction/elements/organic';
import { addFlushLight } from '../../construction/props/grandProps';
import { drawPainting } from '../../construction/props/sculptureProps';
import type { QuarterTurns, Vec2 } from '../../types/geometry';
import { oppositeSide, type Side } from '../../types/world';
import { hallwayConfig } from '../hallways';
import type { Archetype } from './archetype';
import { houseHall } from './house';

/** Where the hallway crosses a side of the chunk. */
type Mouth = { side: Side; along: number };

/** A straight stretch of the hallway between `ends`, the way it runs, and how much of each end a corner takes. */
type Stretch = { from: Vec2; to: Vec2; corners: [boolean, boolean] };

const wallThickness = 0.14;
const half = hallwayConfig.width / 2;
/** The runner's half width, and how far short of a door it stops. */
const runner = { half: 0.45, short: 0.6 };
/** Quarter turns that face something out from a wall on each side. */
const facingFrom = { n: 0, w: 1, s: 2, e: 3 } as const satisfies Record<Side, QuarterTurns>;

/**
 * What a room of the hallway has on its walls, by how far it lies from home: a door or two that never open and
 * the painting from the hall of the house, then fewer, then bare walls and boards under a weaker light.
 */
const fittings = [
    { doors: 2, paintings: 1, runner: true, candela: houseHall.candela },
    { doors: 1, paintings: 1, runner: true, candela: 4.5 },
    { doors: 0, paintings: 0, runner: false, candela: 3.2 },
] as const;

const isAcross = (side: Side): boolean => side === 'w' || side === 'e';

/** The middle of the hallway where it crosses an edge, at the edge itself. */
const pointAt = (context: ChunkContext, { side, along }: Mouth): Vec2 => {
    const edge = side === 'n' || side === 'w' ? 0 : context.size;
    return isAcross(side) ? [edge, along] : [along, edge];
};

/** The middle line of the hallway between two of its mouths, turning only square corners. */
const lineBetween = (context: ChunkContext, from: Mouth, to: Mouth): Vec2[] => {
    const [a, b] = [pointAt(context, from), pointAt(context, to)];
    if (isAcross(from.side) !== isAcross(to.side)) return [a, isAcross(from.side) ? [b[0], a[1]] : [a[0], b[1]], b];
    if (Math.abs(from.along - to.along) < 0.05) return [a, b];

    const middle = context.size / 2;
    return isAcross(from.side) ? [a, [middle, a[1]], [middle, b[1]], b] : [a, [a[0], middle], [b[0], middle], b];
};

/** The walls either side of the hallway along `line`, papered and skirted as the house's are. */
const raiseWalls = (context: ChunkContext, line: readonly Vec2[]): void => {
    const { wallUpper, wallLower } = context.info.zone.materials;
    for (const hand of [1, -1])
        addPathWall(context, offsetPath(line, hand * (half + wallThickness / 2)), {
            height: context.ceilingHeight,
            thickness: wallThickness,
            material: wallUpper,
            wainscot: { material: wallLower, height: context.info.zone.wainscotHeight ?? 0 },
        });
};

const stretchesOf = (line: readonly Vec2[]): Stretch[] =>
    line.slice(1).map((to, index) => ({
        from: line[index],
        to,
        corners: [index > 0, index < line.length - 2],
    }));

/** How long a stretch is, and the point `along` it from its start. */
const measure = ({ from, to }: Stretch): { length: number; at: (along: number) => Vec2 } => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [dx, dz] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
    return { length, at: (along) => [from[0] + dx * along, from[1] + dz * along] };
};

/** The two sides a stretch has a wall on. */
const wallsOf = ({ from, to }: Stretch): [Side, Side] => (from[0] === to[0] ? ['w', 'e'] : ['n', 's']);

/** The walls to the left and to the right of someone walking a stretch from its start. */
const handsOf = ({ from, to }: Stretch): [Side, Side] => {
    if (from[0] === to[0]) return to[1] < from[1] ? ['w', 'e'] : ['e', 'w'];
    return to[0] < from[0] ? ['s', 'n'] : ['n', 's'];
};

/** Lays the runner down the hallway, round its corners, short of any door. */
const layRunner = (context: ChunkContext, stretches: readonly Stretch[], doorAt: (point: Vec2) => boolean): void => {
    for (const stretch of stretches) {
        const { length, at } = measure(stretch);
        const [atStart, atEnd] = stretch.corners;
        // Each stretch carries its own far corner, so no two lie over each other.
        const start = at(atStart ? runner.half : doorAt(stretch.from) ? runner.short : 0);
        const end = at(length + (atEnd ? runner.half : doorAt(stretch.to) ? -runner.short : 0));
        const wide: Vec2 = stretch.from[0] === stretch.to[0] ? [runner.half, 0] : [0, runner.half];
        context.mesh.box(
            'bedroomRug',
            [Math.min(start[0], end[0]) - wide[0], 0, Math.min(start[1], end[1]) - wide[1]],
            [Math.max(start[0], end[0]) + wide[0], 0.01, Math.max(start[1], end[1]) + wide[1]],
            ['bottom'],
        );
    }
};

/** A door like the house's own on the hallway's wall at `side`, beside `point` of its middle line. It never opens. */
const hangShutDoor = (context: ChunkContext, side: Side, point: Vec2): void => {
    const across = isAcross(side) ? point[0] : point[1];
    const [edgeFace] = wallFacePoint('w', 0, 0);
    const inset = (side === 'n' || side === 'w' ? across : context.size - across) - half - edgeFace;
    addFalseDoor(context, side, isAcross(side) ? point[1] : point[0], {
        style: 'panel',
        behind: 'dark',
        sealed: true,
        inset,
    });
};

/** The painting from the hall of the house, on the hallway's wall at `side`, beside `point` of its middle line. */
const hangHousePainting = (context: ChunkContext, side: Side, [x, z]: Vec2): void => {
    const out = side === 'n' || side === 'w' ? -half : half;
    const position: Vec2 = isAcross(side) ? [x + out, z] : [x, z + out];
    const { subject, width, bottom } = houseHall.painting;
    context.withFrame({ position, turns: facingFrom[side] }, () =>
        drawPainting(context.mesh, subject, width, bottom, 'woodPanel', 0),
    );
};

/** Free places on the walls of the hallway, handed out so that nothing hangs over anything else. */
const wallPlaces = (context: ChunkContext, stretches: readonly Stretch[]) => {
    const taken: { wall: string; along: number }[] = [];
    const clearance = 1.5;
    return {
        take: (wall: string, along: number) => taken.push({ wall, along }),
        next: (): { side: Side; point: Vec2 } | undefined => {
            const { random } = context;
            for (let attempt = 0; attempt < 24; attempt++) {
                const index = random.integer(0, stretches.length - 1);
                const { length, at } = measure(stretches[index]);
                if (length < clearance * 2) continue;

                const side = random.pick(wallsOf(stretches[index]));
                const along = random.range(clearance, length - clearance);
                const wall = `${index}${side}`;
                if (taken.some((place) => place.wall === wall && Math.abs(place.along - along) < clearance)) continue;

                taken.push({ wall, along });
                return { side, point: at(along) };
            }
            return undefined;
        },
    };
};

/** Hangs what a room of the hallway has on its walls, and its lights: `recalled` marks the one that begins as the house's hall. */
const fitOut = (context: ChunkContext, line: readonly Vec2[], step: number, recalled: boolean): void => {
    const { info, size } = context;
    const fitting = fittings[Math.min(step, fittings.length - 1)];
    const stretches = stretchesOf(line);
    const doorAt = ([x, z]: Vec2) =>
        (info.hallway?.mouths ?? []).some(
            ({ side }) =>
                info.edges[side].shape.kind !== 'open' &&
                (isAcross(side) ? x : z) === (side === 'n' || side === 'w' ? 0 : size),
        );
    if (fitting.runner) layRunner(context, stretches, doorAt);
    const places = wallPlaces(context, stretches);
    let { doors, paintings }: { doors: number; paintings: number } = fitting;
    if (recalled) {
        const { at } = measure(stretches[0]);
        const [left, right] = handsOf(stretches[0]);
        const { bathroomDoor, kitchenDoor, painting } = houseHall;
        hangShutDoor(context, left, at(bathroomDoor));
        hangShutDoor(context, right, at(kitchenDoor));
        hangHousePainting(context, right, at(painting.along));
        [doors, paintings] = [0, 0];
    }
    for (; doors > 0; doors--) {
        const place = places.next();
        if (place) hangShutDoor(context, place.side, place.point);
    }
    for (; paintings > 0; paintings--) {
        const place = places.next();
        if (place) hangHousePainting(context, place.side, place.point);
    }
    stretches.forEach((stretch, index) => {
        const { length, at } = measure(stretch);
        if (recalled && index === 0) {
            addFlushLight(context, at(houseHall.light), fitting.candela);
            return;
        }
        const count = Math.round(length / 6.5);
        for (let light = 0; light < count; light++)
            addFlushLight(context, at(((light + 0.5) / count) * length), fitting.candela);
    });
};

/**
 * The last room of the hallway home, up to where the exit stands: walls, runner and lights, the same as any
 * other room of it. Returns where its door goes, or nothing where the room is no part of a hallway.
 */
export const layHallwayToExit = (
    context: ChunkContext,
): { center: Vec2; turns: QuarterTurns; through: Vec2 } | undefined => {
    const { hallway } = context.info;
    const mouth = hallway?.mouths[0];
    if (!hallway || !mouth) return undefined;

    const from = pointAt(context, mouth);
    const inwards = mouth.side === 'n' || mouth.side === 'w' ? 1 : -1;
    const through: Vec2 = isAcross(mouth.side) ? [inwards, 0] : [0, inwards];
    const center: Vec2 = [
        from[0] + through[0] * hallwayConfig.exitDepth,
        from[1] + through[1] * hallwayConfig.exitDepth,
    ];
    raiseWalls(context, [from, [center[0] + through[0] * 1.2, center[1] + through[1] * 1.2]]);
    fitOut(context, [from, center], hallway.step, false);
    return { center, turns: facingFrom[oppositeSide[mouth.side]], through };
};

/**
 * The hallway of the player's own home, as the dream has it: the hall that lies beyond the bedroom door in the
 * waking house, with its paper, its runner and its painting, but too long, and turning where no house could. The
 * further from home, the less is left on its walls, until they are bare. It leads out of the house to the first
 * room of the dream, and from the last one home to the exit, its paper browned with age.
 */
const homeHallway: Archetype = {
    zone: 'bedroom',
    label: 'Hallway',
    // It never grows by the rules: the layout lays it from the bedroom and to the exit.
    weight: 0,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { hallway } = context.info;
        if (!hallway) return;

        // The one that recalls the house's hall is laid from its door at home, whichever side that is on.
        const recalled = hallway.leads === 'out' && hallway.step === 0;
        const isFirst = ({ side }: Mouth) => (recalled ? context.info.edges[side].shape.kind === 'door' : side === 's');
        const [from, to] = [...hallway.mouths].sort((a, b) => Number(isFirst(b)) - Number(isFirst(a)));
        if (!from || !to) return;

        const line = lineBetween(context, from, to);
        raiseWalls(context, line);
        fitOut(context, line, hallway.step, recalled);
    },
};

export const homeHallwayArchetypes = { homeHallway } satisfies Record<string, Archetype>;
