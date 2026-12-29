import type { ChunkContext } from '../../construction/ChunkContext';
import { addPodium } from '../../construction/elements/podium';
import { addMarbleLion, lionSlab } from '../../construction/props/marbleLion';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { oppositeSide, type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { axisFrameTowards } from './recipes';

/** The block the lion lies on: how high it stands over its two steps, and how far it reaches past the lion's slab. */
const block = { height: 0.95, past: 0.14 } as const;

/** The lamps on it, up in the dark: how far ahead of it and to its side each hangs, how high, and what it throws. */
const lamps = [
    { from: [5, 1.9], height: 5.4, target: 'chest', light: { spread: 0.27, color: 0xfff0d8, candela: 46 } },
    { from: [-3.6, -2.6], height: 7.4, target: 'back', light: { spread: 0.25, color: 0xd6e2f2, candela: 30 } },
] as const satisfies readonly {
    from: Vec2;
    height: number;
    target: 'chest' | 'back';
    light: { spread: number; color: number; candela: number };
}[];

/** The side the lion looks towards: the way in, across from the way on, or else any way in there is. */
const lookedTowards = ({ info, random }: ChunkContext): Side => {
    const ways = random.shuffle(sides.filter((side) => info.edges[side].shape.kind !== 'wall'));
    const { onward } = info;
    const across = onward && oppositeSide[onward];
    return ways.find((side) => side === across) ?? ways.find((side) => side !== onward) ?? onward ?? 's';
};

/**
 * The hall of the lion: a floor of black and white squares under a roof too dark to see, and in the middle of it, raised over
 * your head on a block of black stone, a lion of black marble as large as life, lying with its forepaws ahead of it and
 * its head up. The one light is on it, and is faint. A world holds this hall once (`design/onceOnly.ts`).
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
        const [across, along] = [lionSlab.half[0] + block.past, lionSlab.half[1] + block.past];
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
        addMarbleLion(context, { position: middle, turns: frame.facingAlong(1), elevation: top }, stone);

        // One lamp from ahead of it, to one side, for its face and its forepaws, and a fainter one behind for the line of its back.
        const chest = frame.point(size / 2 + 0.25, size / 2);
        const back = frame.point(size / 2 - 0.35, size / 2);
        for (const { from, height, target, light } of lamps) {
            const [x, z] = frame.point(size / 2 + from[0], size / 2 + from[1]);
            const [atX, atZ] = target === 'chest' ? chest : back;
            context.addFloodlight([x, height, z], [atX, top + 0.6, atZ], {
                ...light,
                behavior: steadyLight,
                hooded: true,
            });
        }
        context.addSight(middle, along, 'wondrous', { kind: 'animal', species: 'lion' });
    },
};

export const lionHallArchetypes = { lionHall } satisfies Record<string, Archetype>;
