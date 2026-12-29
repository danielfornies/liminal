import type { ChunkContext } from '../../construction/ChunkContext';
import { addPodium } from '../../construction/elements/podium';
import { scanBounds } from '../../construction/sculpt/scans';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { oppositeSide, type Side, sides } from '../../types/world';
import type { ScanId } from '../scans';
import type { Archetype } from './archetype';
import { axisFrameTowards } from './recipes';

/** The lion: Thorvaldsen's, scanned in his museum. It lies across the way in, its head turned to look down it. */
const lion = 'recumbentLion' satisfies ScanId;

/** The block it lies on: how high it stands over its two steps, and how far it reaches past the lion. */
const block = { height: 0.95, past: 0.14 } as const;

/** The lamps on it, up in the dark, in metres from the middle of the lion's slab, where +z is the way it looks. */
const lamps = [
    // Ahead of it and a little to one side, for its face and its forepaws.
    { from: [1.8, 3.9, 4.6], at: [-0.35, -0.55, -1.95], light: { spread: 0.2, color: 0xfff0d8, candela: 45 } },
    // Behind it and fainter, for the line of its back.
    { from: [-2.6, 6.1, -3.6], at: [-0.3, 0.6, 0], light: { spread: 0.25, color: 0xd6e2f2, candela: 40 } },
] as const satisfies readonly {
    from: Vec3;
    at: Vec3;
    light: { spread: number; color: number; candela: number };
}[];

/** The bare light over its forepaws that glints along the locks of its mane, which the lamps' soft light would leave flat. */
const glint = { at: [1.5, 2.5, 2.1], color: 0xfff0d8, candela: 15 } as const satisfies {
    at: Vec3;
    color: number;
    candela: number;
};

/** The side the lion looks towards: the way in, across from the way on, or else any way in there is. */
const lookedTowards = ({ info, random }: ChunkContext): Side => {
    const ways = random.shuffle(sides.filter((side) => info.edges[side].shape.kind !== 'wall'));
    const { onward } = info;
    const across = onward && oppositeSide[onward];
    return ways.find((side) => side === across) ?? ways.find((side) => side !== onward) ?? onward ?? 's';
};

/**
 * The hall of the lion: a floor of black and white squares under a roof too dark to see, and in the middle of it, raised over
 * your head on a block of black stone, a lion of black marble as large as life, lying with its forepaws over the edge of its
 * slab and its head turned to whoever comes in. The only light is on it, and is faint. A world holds this hall once
 * (`design/onceOnly.ts`).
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
        context.raiseCeiling(8);
        const { size, mesh } = context;
        const stone = 'marbleNoir';
        const middle: Vec2 = [size / 2, size / 2];
        const ahead = lookedTowards(context);
        const frame = axisFrameTowards(ahead);
        const [, [halfLong, , halfDeep]] = scanBounds(lion);
        const [along, across] = [halfDeep + block.past, halfLong + block.past];
        const foot = rectAround(
            middle,
            ...(frame.axis === 'x' ? ([along, across] as const) : ([across, along] as const)),
        );
        const steps = addPodium(
            context,
            {
                kind: 'square',
                rect: { x0: foot.x0 - 0.42, z0: foot.z0 - 0.42, x1: foot.x1 + 0.42, z1: foot.z1 + 0.42 },
                open: sides,
            },
            { steps: 2, rise: 0.15, tread: 0.4, material: stone },
        );
        const top = steps + block.height;
        const course = (past: number, from: number, to: number) =>
            mesh.roundedBox(
                stone,
                [foot.x0 - past, from, foot.z0 - past],
                [foot.x1 + past, to, foot.z1 + past],
                0.015,
                1,
            );
        course(0.09, steps, steps + 0.16);
        course(0, steps + 0.16, top - 0.12);
        course(0.07, top - 0.12, top);
        context.addBoxCollider({ x0: foot.x0 - 0.09, z0: foot.z0 - 0.09, x1: foot.x1 + 0.09, z1: foot.z1 + 0.09 });
        const placement = { position: middle, turns: frame.facingAlong(1), elevation: top, decay: 'whole' } as const;
        context.withFrame(placement, () => {
            mesh.scan(stone, lion);
            for (const { from, at, light } of lamps)
                context.addFloodlight(from, at, { ...light, behavior: steadyLight, hooded: true });
            context.addLight(glint.at, { color: glint.color, candela: glint.candela, behavior: steadyLight });
        });
        context.addSight(middle, across, 'wondrous', { kind: 'animal', species: 'lion' });
    },
};

export const lionHallArchetypes = { lionHall } satisfies Record<string, Archetype>;
