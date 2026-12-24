import type { ChunkContext } from '../../construction/ChunkContext';
import { addGlow } from '../../construction/elements/lighting';
import { addMausoleum } from '../../construction/props/graveProps';
import { drawMourner, type MournerPose } from '../../construction/props/mourners';
import { expandRect, rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2 } from '../../types/geometry';
import { sides } from '../../types/world';
import type { Archetype } from './archetype';
import { deadTrees, layRow, plantYews } from './cemeteryKit';
import { type AxisFrame, axisFrameTowards, layTrails } from './recipes';

/** How tall the mourners stand against the living, and how far either side of the way their two files are. */
const [stature, file] = [1.45, 1.75];

/** One of the mourners, head and shoulders over you, and maybe a lamp set down at the hem. */
const addMourner = (context: ChunkContext, placement: PropPlacement, pose: MournerPose, lamp: boolean): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.withFrame(
            { position: [0, 0], turns: 0, pose: { scale: stature, pitch: 0.04 } },
            () => drawMourner(mesh, 'graveMarble', pose),
            -0.04,
        );
        context.addCircleCollider([0, 0], 0.5);
        if (!lamp) return;

        mesh.cylinder('metalDark', [0, 0.8], 0.09, [0, 0.03], { segments: 6 });
        mesh.cylinder('metalDark', [0, 0.8], 0.09, [0.25, 0.32], { segments: 6, topRadius: 0.02 });
        addGlow(
            context,
            'lanternGlow',
            { behavior: { kind: 'flicker' }, lightPosition: [0, 0.6, 1], candela: 5 },
            (slot) => mesh.cylinder(slot, [0, 0.8], 0.06, [0.03, 0.25], { segments: 6 }),
        );
    });

/** Where the two files stand along a way towards `frame`'s far side, two by two. */
const ranksOf = (frame: AxisFrame, across: number): { position: Vec2; side: -1 | 1; rank: number }[] =>
    [1.6, 3.6, 5.6, 7.6, 9.6].flatMap((along, rank) =>
        ([-1, 1] as const).map((side) => ({ position: frame.point(along, across + side * file), side, rank })),
    );

/** The size of the tomb they are going to, and how far down the chunk its middle is. */
const tomb = { width: 3.4, depth: 3.8, along: 13.1 } as const;

/**
 * A funeral in stone: ten mourners in cowls, a head and shoulders taller than the living, walking two by two to a tomb that
 * stands open with a light in it. The way on is between them. One has stopped and turned, and is pointing at whoever
 * comes behind.
 */
const veiledProcession: Archetype = {
    zone: 'cemetery',
    label: 'Veiled procession',
    weight: 1.8,
    holdsOddities: false,
    build: (context) => {
        const { random, size, placement } = context;
        const hub: Vec2 = [size / 2 + random.range(-0.5, 0.5), size / 2 + random.range(-0.5, 0.5)];
        layTrails(context, hub, 0.75);
        placement.reserve(rectAround(hub, 1));
        const across = size / 2;
        const room = (position: Vec2): boolean => placement.isFree(rectAround(position, 0.55), { borderMargin: 0.3 });
        const tombRect = (frame: AxisFrame) =>
            frame.rect(
                [tomb.along - tomb.depth / 2 - 1, tomb.along + tomb.depth / 2],
                [across - tomb.width / 2 - 0.3, across + tomb.width / 2 + 0.3],
            );
        // Towards whichever side has the most room for them, a tomb counting for four.
        const ways = random.shuffle([...sides]).map((side) => {
            const frame = axisFrameTowards(side);
            const ranks = ranksOf(frame, across).filter(({ position }) => room(position));
            const open = placement.isFree(tombRect(frame), { borderMargin: 0.2 });
            return { frame, ranks, open, worth: ranks.length + (open ? 4 : 0) };
        });
        const { frame, ranks, open } = ways.reduce((best, way) => (way.worth > best.worth ? way : best));
        const turns = frame.facingAlong(1);
        if (open) {
            const rect = tombRect(frame);
            placement.claim(rect, { borderMargin: 0.2 });
            context.flatten(expandRect(rect, 0.3));
            addMausoleum(
                context,
                { position: frame.point(tomb.along, across), turns: frame.facingAlong(-1) },
                { width: tomb.width, depth: tomb.depth, enterable: true, lit: true, stone: 'graveStone' },
            );
        }
        const back = random.integer(0, Math.max(0, ranks.length - 1));
        for (const [index, { position, side, rank }] of ranks.entries()) {
            if (!placement.claim(rectAround(position, 0.55), { borderMargin: 0.3 })) continue;

            const turned = index === back;
            const yaw = turned ? Math.PI + side * 0.2 : random.range(-0.08, 0.08);
            const pose = turned ? 'pointing' : random.pick<MournerPose>(['joined', 'joined', 'hiding']);
            addMourner(context, { position, turns, pose: { yaw } }, pose, rank === (side > 0 ? 1 : 3));
        }
        for (const edge of [1.3, size - 1.3])
            layRow(context, {
                from: frame.point(1.1, edge),
                to: frame.point(size - 1.1, edge),
                gap: 1.6,
                turns: frame.facingAcross(edge < 2 ? 1 : -1),
                era: 'old',
                ruin: 0.25,
                skip: 0.3,
            });
        plantYews(context, random.integer(1, 3), { cone: 1, stacked: 0.4, ancient: 1.6 });
        deadTrees(context, random.integer(1, 2));
        context.addSight(hub, 3, 'sombre');
    },
};

export const veiledProcessionArchetypes = { veiledProcession } satisfies Record<string, Archetype>;
