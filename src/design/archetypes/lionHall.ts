import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFacePoint } from '../../construction/edgeFrame';
import { addPodium } from '../../construction/elements/podium';
import { scanBounds } from '../../construction/sculpt/scans';
import { expandRect, rectAround } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { oppositeSide, type Side, sides } from '../../types/world';
import type { ScanId } from '../scans';
import type { Archetype } from './archetype';
import { courtRunsOn } from './courtKit';
import { axisFrameTowards } from './recipes';

/** The lion: Thorvaldsen's, scanned in his museum. It lies along the way in, looking down it. */
const lion = 'recumbentLion' satisfies ScanId;

/**
 * How high a hall over several chunks is, up into the dark, how many steps go up to its lion, and how many times as strong its
 * lamps are, for the lion to be made out from the door; and a hall of one.
 */
const hall = {
    wide: { height: 11, steps: 4, brighter: 3 },
    narrow: { height: 8, steps: 2, brighter: 1 },
} as const;

/** The block it lies on: how high it stands over its steps, and how far it reaches past the lion. */
const block = { height: 0.95, past: 0.14 } as const;

/**
 * The lamps on it, up in the dark, in metres from the middle of the lion's slab, where +z is the way it looks. Each is aimed at a
 * point halfway to the lion, for its spill, which hangs there, to leave no hot spot on the stone.
 */
const lamps = [
    // Ahead of it and a little to one side, for its face and its forepaws.
    { from: [1.9, 3.4, 5.2], at: [0.78, 1.65, 1.96], light: { spread: 0.2, color: 0xfff0d8, candela: 45 } },
    // Behind it and fainter, for the line of its back.
    { from: [-2.4, 6.1, -4], at: [-0.96, 2.8, -1.78], light: { spread: 0.25, color: 0xd6e2f2, candela: 40 } },
] as const satisfies readonly {
    from: Vec3;
    at: Vec3;
    light: { spread: number; color: number; candela: number };
}[];

/** The bare light over its forepaws that glints along the locks of its mane, which the lamps' soft light would leave flat. */
const glint = { at: [0.4, 2.2, 2.4], color: 0xfff0d8, candela: 7 } as const satisfies {
    at: Vec3;
    color: number;
    candela: number;
};

/** What comes in over each door from the room beyond it, barely enough to find the door by: how high and how far in it hangs, in metres. */
const overDoors = { height: 2.6, out: 0.7, color: 0xffd9a8, candela: 0.4 } as const;

const lightDoors = (context: ChunkContext): void => {
    const { height, out, color, candela } = overDoors;
    for (const side of sides) {
        const { shape } = context.info.edges[side];
        if (shape.kind !== 'door') continue;

        const at = wallFacePoint(side, (shape.start + shape.end) / 2, height, out);
        context.addLight(at, { color, candela, behavior: steadyLight });
    }
};

/** Where the middle of the hall lies along one axis of a chunk of it: by the side the hall runs on past, or in the chunk's own middle. */
const middleBetween = (size: number, runsBack: boolean, runsOn: boolean): number =>
    runsBack === runsOn ? size / 2 : runsOn ? size : 0;

/**
 * The side the lion looks towards: the way in. The chunks of a wide hall are told it by the room's `variant`, which counts
 * along `sides`. In a hall of one chunk it is across from the way on, or else any way in there is.
 */
const lookedTowards = ({ info, random }: ChunkContext, isWide: boolean): Side => {
    if (isWide) return sides[info.record.variant % sides.length];

    const ways = random.shuffle(sides.filter((side) => info.edges[side].shape.kind !== 'wall'));
    const { onward } = info;
    const across = onward && oppositeSide[onward];
    return ways.find((side) => side === across) ?? ways.find((side) => side !== onward) ?? onward ?? 's';
};

/**
 * The hall of the lion: a floor of black and white squares under a roof too dark to see, and in the middle of it, raised over
 * your head on a block of black stone, a lion of black marble as large as life, lying with its forepaws over the edge of its
 * slab and looking straight at whoever comes in. The only light is on it, and is faint.
 *
 * It lies over four chunks in a square or two in a row, the lion where they meet, or in one chunk where not even two will do. A
 * world holds this hall once (`design/onceOnly.ts`).
 */
const lionHall: Archetype = {
    zone: 'palace',
    label: 'Hall of the lion',
    weight: 0,
    takesStairs: false,
    holdsOddities: false,
    worksWalls: true,
    build: (context) => {
        context.standAlone();
        context.finishIn({
            floor: 'marbleChecker',
            ceiling: 'clubBlack',
            wallLower: 'clubBlack',
            wallUpper: 'clubBlack',
        });
        const { size, mesh } = context;
        lightDoors(context);
        const stone = 'marbleNoir';
        const runs = sides.filter((side) => courtRunsOn(context, side));
        const [runsBack, runsUp] = [runs.includes('w'), runs.includes('n')];
        const isWide = runs.length > 0;
        const { height, steps: stepCount, brighter } = isWide ? hall.wide : hall.narrow;
        context.raiseCeiling(height);
        const middle: Vec2 = [
            middleBetween(size, runsBack, runs.includes('e')),
            middleBetween(size, runsUp, runs.includes('s')),
        ];
        const ahead = lookedTowards(context, isWide);
        const frame = axisFrameTowards(ahead);
        const [, [halfAcross, , halfAlong]] = scanBounds(lion);
        const [along, across] = [halfAlong + block.past, halfAcross + block.past];
        const foot = rectAround(
            middle,
            ...(frame.axis === 'x' ? ([along, across] as const) : ([across, along] as const)),
        );
        // Each chunk lays its own part of the steps, and the block over them stands in one piece in the first.
        const isOurs = ([x, , z]: Vec3) => x >= 0 && x < size && z >= 0 && z < size;
        const ownPart = ({ x0, z0, x1, z1 }: Rect): Rect => ({
            x0: Math.max(x0, 0),
            z0: Math.max(z0, 0),
            x1: Math.min(x1, size),
            z1: Math.min(z1, size),
        });
        const steps = addPodium(
            context,
            {
                kind: 'square',
                rect: ownPart(expandRect(foot, 0.42)),
                open: sides.filter((side) => !runs.includes(side)),
            },
            { steps: stepCount, rise: 0.15, tread: 0.4, material: stone },
        );
        const top = steps + block.height;
        context.addBoxCollider(ownPart(expandRect(foot, 0.09)));
        const course = (past: number, from: number, to: number) =>
            mesh.roundedBox(
                stone,
                [foot.x0 - past, from, foot.z0 - past],
                [foot.x1 + past, to, foot.z1 + past],
                0.015,
                1,
            );
        const placement = { position: middle, turns: frame.facingAlong(1), elevation: top, decay: 'whole' } as const;
        const inHall = (point: Vec3): Vec3 => {
            let placed = point;
            context.withFrame(placement, () => {
                placed = mesh.toChunk(point);
            });
            return placed;
        };
        // Lit in chunk coordinates: a floodlight's spill goes astray in a turned frame.
        for (const { from, at, light } of lamps)
            if (isOurs(inHall(at)))
                context.addFloodlight(inHall(from), inHall(at), {
                    ...light,
                    candela: light.candela * brighter,
                    behavior: steadyLight,
                    hooded: true,
                });
        const { at: overPaws, ...glow } = glint;
        if (isOurs(inHall(overPaws))) context.addLight(inHall(overPaws), { ...glow, behavior: steadyLight });
        if (runsBack || runsUp) return;

        course(0.09, steps, steps + 0.16);
        course(0, steps + 0.16, top - 0.12);
        course(0.07, top - 0.12, top);
        context.withFrame(placement, () => mesh.scan(stone, lion));
        context.addSight(middle, along, 'wondrous', { kind: 'animal', species: 'lion' });
    },
};

export const lionHallArchetypes = { lionHall } satisfies Record<string, Archetype>;
