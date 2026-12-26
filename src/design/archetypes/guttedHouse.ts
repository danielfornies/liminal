import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFacePoint } from '../../construction/edgeFrame';
import { addLockedDoor } from '../../construction/elements/doors';
import { alongToFaceX, drawInWallFrame } from '../../construction/elements/facadeSite';
import { addBulb } from '../../construction/elements/lighting';
import { addFire } from '../../construction/elements/plumes';
import { addFireplace } from '../../construction/props/homeFurniture';
import { edgeOpeningTop } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { toPlan } from '../../shared/vectors';
import type { Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { addGardenWindow, addJoistEnds, housePapers, isBesideWay, paperEdge } from './emptyHouseKit';
import { climbHall, storey } from './levels';
import { axisFrame } from './recipes';

/**
 * The house with its floors taken out: one room from the cellar door to the roof, and on its walls all the rooms there were,
 * four to a floor, each in its own paper, with a fireplace where it was and a door that opened on to a landing.
 */

/** Up each storey: the top of the skirting, the picture rail, and how far under the next floor the plaster stops. */
const lines = { skirting: 0.14, rail: 2.95, bare: 0.32 } as const;

/** Half the bare strip where a wall between two rooms stood. */
const scarHalf = 0.13;

/** The chimney breast: half its width, and how far it stands out. */
const breast = { half: 0.95, out: 0.34 } as const;

/** The plan every floor of the house had: four rooms, their walls crossing at `cross`, and the floors over the ground, as heights. */
type Plan = {
    cross: Vec2;
    levels: readonly number[];
    paperOf: (floor: number, isEast: boolean, isSouth: boolean) => MaterialKey;
};

const planOf = (context: ChunkContext): Plan => {
    const { random, size, ceilingHeight } = context;
    const papers = random.shuffle([...housePapers]);
    const floors = Math.max(1, Math.ceil((ceilingHeight - 1.5) / storey));
    return {
        cross: [random.range(0.38, 0.62) * size, random.range(0.38, 0.62) * size],
        levels: Array.from({ length: floors }, (_, floor) => floor * storey),
        // Two on for each floor, so no room has the paper of the one beside it or the one under it.
        paperOf: (floor, isEast, isSouth) =>
            papers[(floor * 2 + (isSouth ? (isEast ? 2 : 3) : isEast ? 1 : 0)) % papers.length],
    };
};

/** The two rooms along the wall at `side`, as stretches of it, and the paper of each on a floor of the house. */
const roomsAlong = (context: ChunkContext, side: Side, { cross, paperOf }: Plan) => {
    const isAlongX = side === 'n' || side === 's';
    const at = cross[isAlongX ? 0 : 1];
    const isFarSide = side === 's' || side === 'e';
    return [
        { span: [0.13, at - scarHalf] as Vec2, isFar: false },
        { span: [at + scarHalf, context.size - 0.13] as Vec2, isFar: true },
    ].map(({ span, isFar }) => ({
        span,
        paper: (floor: number) => (isAlongX ? paperOf(floor, isFar, isFarSide) : paperOf(floor, isFarSide, isFar)),
    }));
};

/** What is left on the wall at `side` of the rooms that were on every floor: skirting, paper, rail and frieze. */
const leaveRooms = (context: ChunkContext, side: Side, plan: Plan): void => {
    const head = edgeOpeningTop(context, side);
    for (const { span, paper } of roomsAlong(context, side, plan))
        for (const [floor, level] of plan.levels.entries()) {
            const top = Math.min(level + storey - lines.bare, context.ceilingHeight);
            const hang = (material: MaterialKey, from: number, to: number) => {
                // Cut at the head of a way through, so the paper goes on over it.
                const cuts = [from, ...(head > from && head < to ? [head] : []), to];
                for (let index = 1; index < cuts.length; index++)
                    if (cuts[index] - cuts[index - 1] > 0.02)
                        paperEdge(context, side, span, material, [cuts[index - 1], cuts[index]]);
            };
            const rail = Math.min(level + lines.rail, top);
            if (floor) hang('creamPaint', level, level + lines.skirting);
            hang(paper(floor), level + lines.skirting, rail);
            hang('creamPaint', rail, top);
        }
};

/** Somewhere along a wall that every floor of the house can have a chimney: on solid wall, clear of the stairs all the way up. */
const chimneySpot = (context: ChunkContext, plan: Plan): { side: Side; at: number } | undefined => {
    const spots = sides.flatMap((side) =>
        roomsAlong(context, side, plan).map(({ span: [from, to] }) => ({ side, at: (from + to) / 2 })),
    );
    return context.random.shuffle(spots).find(({ side, at }) => {
        const floor = stretchBefore(side, [at - breast.half, at + breast.half], 1.1);
        return (
            isBesideWay(context, side, at, breast.half + 0.4) &&
            context.isClear(floor) &&
            context.placement.claim(floor, { borderMargin: 0 })
        );
    });
};

/** The floor `deep` metres out from `[from, to]` along the wall at `side`. */
const stretchBefore = (side: Side, [from, to]: Vec2, deep: number): Rect => {
    const [a, b] = [toPlan(wallFacePoint(side, from, 0)), toPlan(wallFacePoint(side, to, 0, deep))];
    return {
        x0: Math.min(a[0], b[0]),
        z0: Math.min(a[1], b[1]),
        x1: Math.max(a[0], b[0]),
        z1: Math.max(a[1], b[1]),
    };
};

/** The chimney, a fireplace on it for every floor there was. The fire in one of them, where nobody can get to it, is lit. */
const raiseChimney = (context: ChunkContext, plan: Plan): void => {
    const spot = chimneySpot(context, plan);
    if (!spot) return;

    const { side, at } = spot;
    const { mesh, random, ceilingHeight } = context;
    const middle = alongToFaceX(side, at);
    context.mountOnWall(side, [at - 1.2, at + 1.2], [0, ceilingHeight]);
    context.addWallCollider(stretchBefore(side, [at - breast.half, at + breast.half], breast.out));
    const room = roomsAlong(context, side, plan).find(({ span }) => at > span[0] && at < span[1]);
    drawInWallFrame(mesh, side, 0, () => {
        const face = (material: MaterialKey, [from, to]: Vec2, proud: number) =>
            mesh.box(
                material,
                [middle - breast.half - proud, from, 0],
                [middle + breast.half + proud, to, breast.out + proud],
                ['n'],
            );
        face('fieldBrick', [0, ceilingHeight], 0);
        for (const [floor, level] of plan.levels.entries())
            face(
                room?.paper(floor) ?? 'creamPaint',
                [level, Math.min(level + storey - lines.bare, ceilingHeight)],
                0.008,
            );
    });
    const isLow = side === 'n' || side === 'w';
    const turns = axisFrame(side === 'n' || side === 's' ? 'x' : 'z').facingAcross(isLow ? 1 : -1);
    const position = toPlan(wallFacePoint(side, at, 0, breast.out + 0.11));
    const lit = plan.levels.length > 1 ? random.integer(1, plan.levels.length - 1) : 0;
    for (const [floor, level] of plan.levels.entries()) {
        const hang = () => addFireplace(context, { position, turns, elevation: level });
        if (floor) context.outOfReach(hang);
        else hang();
        if (floor !== lit) continue;

        const [x, y, z] = wallFacePoint(side, at, level + 0.12, breast.out + 0.18);
        addFire(
            context,
            [x, y, z],
            { mouth: 0.12, opens: 0.2, height: 0.55, lean: [0, 0] },
            { behavior: { kind: 'fire' }, candela: 30 },
        );
    }
    context.addSight(position, 1.8, 'tender');
};

/** A door for each floor that is gone, shut, on what was its landing. */
const leaveDoors = (context: ChunkContext, plan: Plan): void => {
    const { random } = context;
    for (const elevation of plan.levels.slice(1)) {
        const spots = sides.flatMap((side) =>
            roomsAlong(context, side, plan).map(({ span: [from, to] }) => ({
                side,
                at: random.chance(0.5) ? from + 0.8 : to - 0.8,
            })),
        );
        const spot = random
            .shuffle(spots)
            .find(
                ({ side, at }) =>
                    isBesideWay(context, side, at, 0.9) &&
                    context.isWallFree(side, [at - 0.7, at + 0.7], [elevation, elevation + 2.4]) &&
                    context.isClear(stretchBefore(side, [at - 0.7, at + 0.7], 0.8)),
            );
        if (spot) addLockedDoor(context, spot.side, spot.at, { style: 'panel', paint: 'creamPaint', elevation });
    }
};

/** The one window of a floor that still lets the day in, on a different wall from the one under it where it can be. */
const lightFloor = (context: ChunkContext, plan: Plan, floor: number, level: number): void => {
    const turned = sides.map((_, index) => sides[(index + floor) % sides.length]);
    turned.some((side) =>
        roomsAlong(context, side, plan).some(({ span: [from, to] }) =>
            addGardenWindow(context, side, (from + to) / 2, 1.5, level),
        ),
    );
};

/** The stairs of the house, going up past every room that was on them. */
export const houseStairs: Archetype = {
    zone: 'houses',
    label: 'The house with its floors out',
    weight: 0,
    connector: 3,
    build: (context) => {
        const { size } = context;
        context.finishIn({ wallLower: 'fieldBrick', wallUpper: 'fieldBrick' });
        climbHall(context);
        const plan = planOf(context);
        for (const side of sides) {
            if (context.info.edges[side].shape.kind !== 'open') leaveRooms(context, side, plan);
        }
        const joists = context.random.pick([['n', 's'] as const, ['w', 'e'] as const]);
        for (const level of plan.levels.slice(1)) for (const side of joists) addJoistEnds(context, side, level);
        raiseChimney(context, plan);
        leaveDoors(context, plan);
        for (const [floor, level] of plan.levels.entries()) lightFloor(context, plan, floor, level);
        const middle: Vec2 = [size / 2, size / 2];
        // The lamp of the front room, still on its flex from the bedroom ceiling. A higher house has the lamps of its landings.
        if (plan.levels.length <= 2)
            addBulb(context, [middle[0], 2.7, middle[1]], { candela: 14, cableTop: context.ceilingHeight });
        context.addSight(middle, 3, 'wondrous');
    },
};
