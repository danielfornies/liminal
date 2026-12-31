import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import { headingTo, polar } from '../../shared/geometry';
import { middleOfSpan } from '../../shared/math';
import type { SeededRandom } from '../../shared/random';
import { rectAround, rectsOverlap } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addBalcony, type LevelStyle, type RaisedOpening, wallFrame } from './levels';
import { addPathWall, addSlab, arcPath, wallRailOf } from './organic';
import { addSpiralStair } from './stairs';

/**
 * How a spiral up to a raised opening stands: free round a slim newel, wound round a thick core of the
 * room's own mass that rises to its ceiling, or round a newel inside a round drum of it, through a door at
 * its foot.
 */
export type SpiralForm = 'newel' | 'core' | 'drum';

export type SpiralClimbOptions = {
    form: SpiralForm;
    /** What a core or a drum is made of, and their steps with it. */
    mass: MaterialKey;
    style: LevelStyle;
    /** The stretch of the opening's wall its balcony may take. */
    bounds: Vec2;
    /** Ground kept for something else, which the spiral and its balcony stay out of. */
    avoid: readonly Rect[];
    random: SeededRandom;
};

/**
 * Metres climbed in each full turn: enough that whoever climbs the turn below the landing walks under it upright, their
 * shoulders as well as their head.
 */
const risePerTurn: Vec2 = [3.25, 3.75];
const landingThickness = 0.22;
const drumThickness = 0.2;
/** The arc before the first step where a drum opens at its foot, in radians, and how tall that door is. */
const doorArc = 0.9;
const doorHeight = 2.2;
/** The most of the drum's round each flat of its wall takes, in radians. */
const drumStep = 0.14;

const fullTurn = Math.PI * 2;
/** `angle` brought into `[0, 2π)`. */
const unwound = (angle: number): number => ((angle % fullTurn) + fullTurn) % fullTurn;

/** The radius of the post or core, of the stair's outer edge, and of the outside of all it stands in. */
const radiiOf = (form: SpiralForm, width: number) => {
    const inner = form === 'core' ? 0.6 : 0.09;
    const wall = form === 'drum' ? drumThickness : 0;
    return { inner, outer: inner + width, reach: inner + width + wall };
};

/**
 * Where the stair starts and how far it turns to end at `end`, turning `turning` (1 or -1): a sweep climbing
 * `level` at a rise per turn in range, chosen so the stair is entered facing `heading` where any is.
 */
const sweepOf = (level: number, end: number, turning: 1 | -1, heading: number, random: SeededRandom) => {
    const [fewest, most] = [level / risePerTurn[1], level / risePerTurn[0]];
    const facing = (turns: number) => Math.cos(end - turning * (turns * fullTurn + doorArc / 2) - heading);
    const choices = Array.from({ length: 24 }, (_, index) => fewest + ((most - fewest) * index) / 23);
    const inward = choices.filter((turns) => facing(turns) > 0.6);
    const turns = inward.length
        ? random.pick(inward)
        : choices.reduce((best, each) => (facing(each) > facing(best) ? each : best));
    return { start: end - turning * turns * fullTurn, sweep: turning * turns * fullTurn };
};

/**
 * A round drum wall about the stair, to the rail's height over the balcony: lower where the landing crosses
 * it, and open at its foot just before the first step.
 */
const addDrum = (
    context: ChunkContext,
    center: Vec2,
    radii: ReturnType<typeof radiiOf>,
    {
        start,
        end,
        turning,
        level,
        mass,
    }: { start: number; end: number; turning: 1 | -1; level: number; mass: MaterialKey },
): void => {
    const top = level + 1.1;
    const thickness = radii.reach - radii.outer;
    // Every break in the wall, measured from the head of the stair the way it turns: the landing and the door.
    const foot = unwound(turning * (start - end) - doorArc);
    const breaks = [0, Math.PI / 2, foot, unwound(foot + doorArc + 0.1)].sort((a, b) => a - b);
    breaks.forEach((from, index) => {
        const to = breaks[index + 1] ?? fullTurn;
        if (to - from < 1e-3) return;

        const middle = (from + to) / 2;
        const bottom = unwound(middle - foot) <= doorArc + 0.1 ? doorHeight : 0;
        const height = middle < Math.PI / 2 ? level - landingThickness : top;
        if (height - bottom < 0.05) return;

        const angles = [end + turning * from, end + turning * to].sort((a, b) => a - b);
        const arc = (radius: number) =>
            arcPath(center, radius, angles[0], angles[1], Math.max(2, Math.ceil((to - from) / drumStep)));
        addPathWall(context, arc(radii.outer + thickness / 2), {
            bottom,
            height,
            thickness,
            material: mass,
            smooth: true,
        });
        if (!bottom) return;

        const [inside, outside] = [radii.outer, radii.reach].map((radius) =>
            arc(radius).map(([x, z]): Vec3 => [x, bottom, z]),
        );
        context.mesh.strip(mass, inside, outside, [0, -1, 0]);
    });
};

/**
 * Where a spiral stands: in front of the balcony, landing on its front, or against the wall beside the
 * balcony's end, landing on that end. `along` is its middle along the wall, `hand` the way the landing lies
 * from it along the wall.
 */
type SpiralSpot = { kind: 'front' | 'end'; along: number; hand: 1 | -1 };

type Frame = ReturnType<typeof wallFrame>;
/** A point or a way in a wall's frame: along the wall (`u`), and into the room (`v`). */
type Uv = Vec2;

/**
 * A spot laid out: the spiral's middle, the ray its last step ends on (`arrive`), the ray on past its
 * landing towards what it meets (`onward`), the way it is best entered (`entry`), the balcony along the
 * wall, and the ground it all takes.
 */
const layOut = (spot: SpiralSpot, opening: RaisedOpening, reach: number, depth: number) => {
    const { kind, along, hand } = spot;
    const { span } = opening;
    if (kind === 'front') {
        const landing: Vec2 = hand === 1 ? [along - reach, along] : [along, along + reach];
        return {
            middle: [along, depth + reach] as Uv,
            arrive: [-hand, 0] as Uv,
            onward: [0, -1] as Uv,
            entry: [0, 1] as Uv,
            balcony: {
                along: [Math.min(span[0] - 0.6, landing[0] - 0.3), Math.max(span[1] + 0.6, landing[1] + 0.3)] as Vec2,
                depth,
                gaps: [landing],
                openEnds: [false, false] as [boolean, boolean],
            },
            footprint: [
                [along - reach, along + reach],
                [depth, depth + reach * 2],
            ] as [Vec2, Vec2],
        };
    }
    return {
        middle: [along, reach] as Uv,
        arrive: [0, -1] as Uv,
        onward: [-hand, 0] as Uv,
        entry: [hand, 0] as Uv,
        balcony: {
            along: (hand === 1 ? [span[0] - 0.6, along - reach] : [along + reach, span[1] + 0.6]) as Vec2,
            depth: Math.max(depth, reach),
            gaps: [],
            openEnds: (hand === 1 ? [false, true] : [true, false]) as [boolean, boolean],
        },
        footprint: [
            [along - reach, along + reach],
            [0, reach * 2],
        ] as [Vec2, Vec2],
    };
};

/** The spots to try, nearest the opening first, in front of the balcony or against the wall beside it. */
const spotsFor = (opening: RaisedOpening, reach: number, random: SeededRandom): SpiralSpot[] => {
    const { span } = opening;
    const middle = middleOfSpan(span);
    const hands = random.shuffle([1, -1] as const);
    const ends = [0, 0.6, 1.2, 2.4].flatMap((extra) =>
        hands.map(
            (hand): SpiralSpot => ({
                kind: 'end',
                along: hand === 1 ? span[1] + 0.6 + reach + extra : span[0] - 0.6 - reach - extra,
                hand,
            }),
        ),
    );
    const fronts = [0, 1, -1, 2, -2, 3, -3, 4, -4].flatMap((step) =>
        hands.map((hand): SpiralSpot => ({ kind: 'front', along: middle + step * 1.2 + hand * reach * 0.5, hand })),
    );
    return random.chance(0.5) ? [...fronts, ...ends] : [...ends, ...fronts];
};

/** The angle on the floor plane of the way `[u, v]` in `frame`. */
const angleOf = (frame: Frame, [u, v]: Uv): number => {
    const [a, b] = [frame.point(0, 0), frame.point(u, v)];
    return headingTo(a, b);
};

/**
 * A spot laid out and aimed: its middle, the angles its stair starts and ends at and the way it turns, and
 * its foot, the floor before its first step where it is entered, which a room built round it leaves open.
 */
const aim = (frame: Frame, laid: ReturnType<typeof layOut>, level: number, reach: number, random: SeededRandom) => {
    const center = frame.point(...laid.middle);
    const end = angleOf(frame, laid.arrive);
    const turning: 1 | -1 = unwound(angleOf(frame, laid.onward) - end) < Math.PI ? 1 : -1;
    const { start, sweep } = sweepOf(level, end, turning, angleOf(frame, laid.entry), random);
    const foot = rectAround(polar(center, start - (turning * doorArc) / 2, reach), 0.9);
    return { ...laid, center, end, turning, start, sweep, foot, ground: frame.rect(...laid.footprint) };
};

type Plan = ReturnType<typeof aim>;

/** The first spot for a spiral up to `opening` whose ground, foot and balcony are clear and kept free. */
const findSpot = (
    context: ChunkContext,
    opening: RaisedOpening,
    options: SpiralClimbOptions,
    reach: number,
): Plan | undefined => {
    const { bounds, avoid, style, random } = options;
    const frame = wallFrame(opening.side);
    const edge = worldConfig.wallHalfThickness - 0.01;
    const inside = (rect: Rect) =>
        rect.x0 > edge && rect.z0 > edge && rect.x1 < context.size - edge && rect.z1 < context.size - edge;
    return spotsFor(opening, reach, random)
        .map((spot) => aim(frame, layOut(spot, opening, reach, style.depth), opening.level, reach, random))
        .find(({ balcony, ground, foot }) => {
            const kept = [ground, foot, frame.rect(balcony.along, [0, balcony.depth])].every(
                (rect) => !avoid.some((other) => rectsOverlap(other, rect)),
            );
            return (
                inside(ground) &&
                inside(foot) &&
                kept &&
                balcony.along[0] >= bounds[0] - 1e-6 &&
                balcony.along[1] <= bounds[1] + 1e-6 &&
                balcony.along[1] - balcony.along[0] > 0.5 &&
                context.placement.isFree(ground, { borderMargin: 0 }) &&
                context.isClear(ground) &&
                context.isClear(foot)
            );
        });
};

/**
 * The quarter of slab the last step arrives on, from the spiral's middle out to its edge, between the ray
 * it arrives by and the way on to the balcony: open on those two edges, guarded on the others.
 */
const addLanding = (
    context: ChunkContext,
    frame: Frame,
    { middle, arrive, onward }: Plan,
    reach: number,
    { level, style, sides }: { level: number; style: LevelStyle; sides: MaterialKey },
): void => {
    const corner = (a: number, b: number) =>
        frame.point(
            middle[0] + reach * (a * arrive[0] + b * onward[0]),
            middle[1] + reach * (a * arrive[1] + b * onward[1]),
        );
    addSlab(context, [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)], level, {
        thickness: landingThickness,
        material: style.floor,
        sideMaterial: sides,
        guard: style.guard,
        openEdges: [0, 2],
    });
};

/**
 * Reaches `opening` by a spiral, in the form `options.form` asks: a balcony along its wall, and a stair
 * winding up to a landing that meets the balcony, standing in front of it or against the wall beside its end.
 * Returns false, having built nothing, where no spot is clear.
 */
export const reachBySpiral = (context: ChunkContext, opening: RaisedOpening, options: SpiralClimbOptions): boolean => {
    const { side, level } = opening;
    const { style, form, mass } = options;
    const frame = wallFrame(side);
    const radii = radiiOf(form, style.stair.width);
    const { reach } = radii;
    const plan = findSpot(context, opening, options, reach);
    if (!plan) return false;

    const { center, start, sweep, end, turning, balcony, ground, foot } = plan;
    const newel = form === 'newel';
    addSpiralStair(context, {
        center,
        inner: radii.inner,
        outer: radii.outer,
        startAngle: start,
        sweep,
        from: 0,
        to: level,
        material: newel ? style.stair.material : mass,
        finish: newel ? style.stair.finish : undefined,
        guard: style.guard,
        ...(form === 'drum' ? { wall: { radius: radii.outer, rail: wallRailOf(style.guard) } } : {}),
        post: newel ? (style.stair.finish?.trim ?? style.fascia) : mass,
    });
    if (form === 'core')
        context.mesh.cylinder(mass, center, radii.inner, [level + 1.1, context.ceilingHeight], { segments: 20 });
    if (form === 'drum') addDrum(context, center, radii, { start, end, turning, level, mass });

    addLanding(context, frame, plan, reach, { level, style, sides: newel ? style.fascia : mass });
    addBalcony(context, side, balcony.along, level, { ...style, depth: balcony.depth }, balcony);
    // Nothing may stand on the spiral's floor, before its foot, or under the balcony. A room built round it
    // takes the spiral as no way through, and leaves its foot open.
    context.placement.reserve(ground);
    context.placement.reserve(foot);
    context.placement.reserve(frame.rect(balcony.along, [0, balcony.depth + 0.3]));
    context.stairwells.push(frame.rect(balcony.along, [0, balcony.depth]), ground, foot);
    context.solidStairs.push(ground);
    return true;
};
