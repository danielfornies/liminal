import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFacePoint } from '../../construction/edgeFrame';
import { addPodium } from '../../construction/elements/podium';
import { scanBounds } from '../../construction/sculpt/scans';
import { expandRect, rectAround } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { oppositeSide, type Side, sides } from '../../types/world';
import { greatHallRooms, hallPlaceOf } from '../greatHall';
import type { ScanId } from '../scans';
import type { Archetype } from './archetype';
import { courtRunsOn } from './courtKit';
import { axisFrameTowards } from './recipes';

/** The lion: Thorvaldsen's, scanned in his museum. It lies along the way in, looking down it. */
const lion = 'recumbentLion' satisfies ScanId;

/**
 * How high a hall is, up into the dark, how many steps go up to its lion, and how many times as strong its lamps are, for the lion
 * to be made out from the door: the greatest, over nine chunks, one over four or two, and one of a single chunk.
 */
const halls = {
    great: { height: 14, steps: 6, brighter: 5 },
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
    { from: [1.9, 3.4, 5.2], at: [1.03, 2.05, 2.68], light: { spread: 0.2, color: 0xfff0d8, candela: 45 } },
    // Behind it and fainter, for the line of its back.
    { from: [-2.4, 6.1, -4], at: [-0.96, 2.8, -1.78], light: { spread: 0.25, color: 0xd6e2f2, candela: 40 } },
] as const satisfies readonly {
    from: Vec3;
    at: Vec3;
    light: { spread: number; color: number; candela: number };
}[];

/**
 * The bare lights that lie on its polish: before it, for its face and the locks of its mane, and behind it, for its back. The
 * first is as strong as the floor bears without a glare. A lamp only shines as far off from the player as it is strong (`reachOf` in
 * `rendering/FixtureLights.ts`), so from the door of the greatest hall the steps go up into the dark, and the lion comes out of it
 * as one walks up to it.
 */
const glints = [
    { at: [-1.1, 3.7, 4.4], color: 0xfff0d8, candela: 36 },
    { at: [2.6, 4.2, -4], color: 0xd6e2f2, candela: 15 },
] as const satisfies readonly { at: Vec3; color: number; candela: number }[];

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

/** The side the lion of a hall of one chunk looks towards: across from the way on, or else any way in there is. */
const lookedTowards = ({ info, random }: ChunkContext): Side => {
    const ways = random.shuffle(sides.filter((side) => info.edges[side].shape.kind !== 'wall'));
    const { onward } = info;
    const across = onward && oppositeSide[onward];
    return ways.find((side) => side === across) ?? ways.find((side) => side !== onward) ?? onward ?? 's';
};

/** The hall as one chunk of it sees it: its middle, in chunk coordinates, the side its lion looks towards, and how large it is. */
const hallFrom = (context: ChunkContext): { middle: Vec2; looks: Side; hall: (typeof halls)[keyof typeof halls] } => {
    const { size, info } = context;
    const { looks, cell } = hallPlaceOf(info.record.variant);
    const runs = sides.filter((side) => courtRunsOn(context, side));
    if (cell) {
        const [x, z] = cell.map((at) => (greatHallRooms / 2 - at) * size);
        return { middle: [x, z], looks, hall: halls.great };
    }
    if (!runs.length) return { middle: [size / 2, size / 2], looks: lookedTowards(context), hall: halls.narrow };

    const across = middleBetween(size, runs.includes('w'), runs.includes('e'));
    return { middle: [across, middleBetween(size, runs.includes('n'), runs.includes('s'))], looks, hall: halls.wide };
};

/**
 * The hall of the lion: a floor of black and white squares under a roof too dark to see, and in the middle of it, raised over
 * your head on a block of black stone, a lion of black marble as large as life, lying with its forepaws over the edge of its
 * slab and looking straight at whoever comes in. The only light is on it, and is faint.
 *
 * It lies over nine chunks in a square, the lion in the middle of the middle one. Where so many will not go, it lies over four or
 * two, the lion where they meet, or in one. A world holds this hall once (`design/onceOnly.ts`).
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
        lightDoors(context);
        const { size, mesh } = context;
        const stone = 'marbleNoir';
        const { middle, looks, hall } = hallFrom(context);
        context.raiseCeiling(hall.height);
        if (middle.some((at) => at < 0 || at > size)) return;

        const frame = axisFrameTowards(looks);
        const [, [halfAcross, , halfAlong]] = scanBounds(lion);
        const [along, across] = [halfAlong + block.past, halfAcross + block.past];
        const foot = rectAround(
            middle,
            ...(frame.axis === 'x' ? ([along, across] as const) : ([across, along] as const)),
        );
        // Where the lion lies between chunks, each lays its own part of the steps, and the first the block over them in one piece.
        const isOurs = ([x, , z]: Vec3) => x >= 0 && x < size && z >= 0 && z < size;
        const ownPart = ({ x0, z0, x1, z1 }: Rect): Rect => ({
            x0: Math.max(x0, 0),
            z0: Math.max(z0, 0),
            x1: Math.min(x1, size),
            z1: Math.min(z1, size),
        });
        const whole = expandRect(foot, 0.42);
        const isCut: Record<Side, boolean> = {
            n: whole.z0 < 0,
            s: whole.z1 > size,
            w: whole.x0 < 0,
            e: whole.x1 > size,
        };
        const steps = addPodium(
            context,
            { kind: 'square', rect: ownPart(whole), open: sides.filter((side) => !isCut[side]) },
            { steps: hall.steps, rise: 0.15, tread: 0.4, material: stone },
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
                    candela: light.candela * hall.brighter,
                    behavior: steadyLight,
                    hooded: true,
                });
        for (const { at, ...glint } of glints)
            if (isOurs(inHall(at))) context.addLight(inHall(at), { ...glint, behavior: steadyLight });
        if (isCut.w || isCut.n) return;

        course(0.09, steps, steps + 0.16);
        course(0, steps + 0.16, top - 0.12);
        course(0.07, top - 0.12, top);
        context.withFrame(placement, () => mesh.scan('marbleJet', lion));
        context.addSight(middle, along, 'wondrous', { kind: 'animal', species: 'lion' });
    },
};

export const lionHallArchetypes = { lionHall } satisfies Record<string, Archetype>;
