import type { ChunkContext } from '../../construction/ChunkContext';
import { growThroughGap, rimOf } from '../../construction/elements/hangingGrowth';
import { addArchRib, addClusteredPier, addPointedArcade } from '../../construction/elements/sacred';
import { addSkylight } from '../../construction/elements/structure';
import { addGrassTuft, addMossCushion } from '../../construction/props/groundCover';
import {
    addAltar,
    addBrokenPier,
    addFallenDrum,
    addIvy,
    addNavePew,
    addRubbleHeap,
    layLedgers,
} from '../../construction/props/sacredProps';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { ruinRandom } from '../churchRuin';
import type { Archetype } from './archetype';
import { rankOf } from './grandKit';
import { axisFrame, claimAcrossWays, preferredAxis } from './recipes';

/** How a pier of a ruin stands: whole, or broken off at some height, or gone to its stump of plinth. */
type Ruin = { kind: 'whole' } | { kind: 'broken'; height: number } | { kind: 'gone' };

/**
 * A ruined nave: the roof fallen and the sky showing through the vault, its arcades standing here and
 * there on whole piers and elsewhere broken off at the knee, a heap of masonry and fallen drums where the
 * roof came down, moss and grass in the cracks of the floor, ivy up the piers that stand, pews left askew.
 */
const ruinedNave: Archetype = {
    zone: 'cathedral',
    label: 'Ruined nave',
    weight: 1.6,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const half = 3.2;
        const stone = 'gothicRuin';
        addSkylight(context, frame.rect([3.6, 12.4], [5, 11]), { shaftHeight: 0.5, mullionSpacing: 40 });
        const gap = frame.rect([3.6, 12.4], [5, 11]);
        context.withRandom(ruinRandom(context, 'gap'), () =>
            growThroughGap(context, rimOf(gap, context.ceilingHeight + 0.2), { count: 26, lengths: [9, 18] }),
        );
        const alongs = [2, 6, 10, 14];
        const states = [-1, 1].map((side) =>
            alongs.map((along): Ruin => {
                const roll = random.next();
                const underHole = along > 3.6 && along < 12.4;
                if (roll < (underHole ? 0.15 : 0.45)) return { kind: 'whole' };
                return roll < 0.85 ? { kind: 'broken', height: random.range(1.2, 9) } : { kind: 'gone' };
            }),
        );
        for (const [row, side] of [-1, 1].entries())
            for (const [index, along] of alongs.entries()) {
                const state = states[row][index];
                const center = frame.point(along, middle + side * half);
                if (state.kind === 'gone' || !context.placement.claim(rectAround(center, 0.85), { borderMargin: 0 }))
                    continue;

                if (state.kind === 'broken') addBrokenPier(context, center, state.height);
                else {
                    addClusteredPier(context, center, { height: 15, material: stone });
                    addIvy(context, [center[0], random.range(1.5, 5), center[1]], random.range(0.7, 1.1));
                }
            }
        for (const [row, side] of [-1, 1].entries())
            for (let index = 0; index < 3; index++)
                if (states[row][index].kind === 'whole' && states[row][index + 1].kind === 'whole')
                    addPointedArcade(
                        context,
                        frame.point(alongs[index], middle + side * half),
                        frame.point(alongs[index + 1], middle + side * half),
                        { bays: 1, springHeight: 6.2, wallTop: 11, pierHeight: 15, material: stone },
                    );
        for (const [index, along] of alongs.entries())
            if (states[0][index].kind === 'whole' && states[1][index].kind === 'whole')
                addArchRib(context, [frame.point(along, middle - half), frame.point(along, middle + half)], 14.4, {
                    material: stone,
                });
        // The vault lies where it fell, in one heap under the hole it left.
        const fallen = frame.point(random.range(6.5, 9.5), middle);
        if (claimAcrossWays(context, rectAround(fallen, 1.5))) addRubbleHeap(context, fallen, 1.7);
        rankOf(
            context,
            random.integer(2, 3),
            [0.6, 0.6],
            (placement) => addFallenDrum(context, placement, random.range(1, 1.8)),
            0.6,
        );
        rankOf(context, random.integer(2, 4), [1.4, 0.5], (placement) => addNavePew(context, placement, 2.4), 0.5);
        for (let patch = 0; patch < 6; patch++)
            addMossCushion(
                context,
                random,
                [random.range(2, size - 2), random.range(2, size - 2)],
                random.range(0.8, 1.6),
            );
        for (let tuft = 0; tuft < 14; tuft++)
            addGrassTuft(
                context,
                random,
                [random.range(1.5, size - 1.5), random.range(1.5, size - 1.5)],
                random.range(0.3, 0.7),
                'grassTuft',
            );
        layLedgers(context, random.integer(2, 4));
    },
};

/** What is left of a fallen beam at `spot`: a low heap of embers, thick in the middle and strewn at its edge. */
const addEmbers = (context: ChunkContext, [x, z]: Vec2): void =>
    context.mesh.withoutHolding(() => {
        for (let lump = 0; lump < 14; lump++) {
            const angle = lump * 2.4;
            const out = Math.sqrt(lump / 14);
            const size = 0.15 - out * 0.09;
            context.mesh.ellipsoid(
                { material: 'ember', animation: { kind: 'fire' } },
                [x + Math.cos(angle) * out * 0.46, 0.01, z + Math.sin(angle) * out * 0.33],
                [size * 1.3, size * 0.55, size],
                [0, 1, 0],
                angle * 1.7,
                6,
            );
        }
    });

/** A charred roof beam fallen to the floor where there is room for it, so that it never bars the way between two doors. */
const dropBeam = (context: ChunkContext): void => {
    const { random, size } = context;
    for (let attempt = 0; attempt < 5; attempt++) {
        const at: Vec2 = [random.range(3, size - 3), random.range(3, size - 3)];
        const yaw = random.range(0, Math.PI);
        const length = random.range(3.5, 5);
        const [dx, dz] = [(Math.cos(yaw) * length) / 2, (-Math.sin(yaw) * length) / 2];
        const lying = rectAround(at, Math.abs(dx) + 0.3, Math.abs(dz) + 0.3);
        if (!context.placement.claim(lying, { borderMargin: 0.9 })) continue;

        context.mesh.orientedBox('charredWood', [at[0], 0.3, at[1]], [length, 0.4, 0.4], [0, yaw, 0]);
        context.addSegmentCollider([at[0] - dx, at[1] - dz], [at[0] + dx, at[1] + dz], 0.22, { top: 0.6 });
        return;
    }
};

/**
 * A burnt chapel: the pews charred to black ribs, the altar scorched, a roof beam fallen across the
 * floor. It has no windows left: a rent in the burnt roof lets in one shaft of day,
 * and embers smoulder all the way up the aisle.
 */
const burntChapel: Archetype = {
    zone: 'cathedral',
    label: 'Burnt chapel',
    weight: 0.9,
    build: (context) => {
        const { random, size, mesh } = context;
        context.raiseCeiling(15);
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const toward = random.chance(0.5) ? 1 : -1;
        addSkylight(context, frame.rect([5, 11], [5, 10]), { shaftHeight: 0.5, mullionSpacing: 40 });
        const rent = frame.rect([5, 11], [5, 10]);
        context.withRandom(ruinRandom(context, 'gap'), () =>
            growThroughGap(context, rimOf(rent, context.ceilingHeight + 0.2), { count: 18, lengths: [4, 10] }),
        );
        const altar = frame.point(toward === 1 ? size - 2.2 : 2.2, middle);
        if (context.placement.claim(rectAround(altar, 1.5)))
            addAltar(context, { position: altar, turns: frame.facingAlong(-toward as 1 | -1) }, 2.4);
        for (let along = 3; along < size - 5; along += 1.2)
            for (const side of [-1, 1]) {
                if (random.chance(0.25)) continue;

                const across = middle + side * 2.6;
                if (context.placement.claim(frame.rect([along - 0.5, along + 0.5], [across - 1.1, across + 1.1])))
                    addNavePew(
                        context,
                        { position: frame.point(along, across), turns: frame.facingAlong(toward) },
                        2.2,
                        { wood: 'charredWood' },
                    );
            }
        for (let beam = 0; beam < 3; beam++) dropBeam(context);
        for (let rafter = 2; rafter < size - 1; rafter += 2.4)
            if (random.chance(0.6))
                mesh.box(
                    'charredWood',
                    [rafter - 0.15, context.ceilingHeight - 0.5, 0.2],
                    [rafter + 0.15, context.ceilingHeight - 0.1, size - 0.2],
                );
        // The aisle still smoulders from the doors to the altar, so the ribs of the pews stand black against it.
        for (const along of [4.4, 8, 11.6]) {
            const [x, z] = frame.point(along, middle + random.range(-0.3, 0.3));
            addEmbers(context, [x, z]);
            context.addLight([x, 0.6, z], { color: 0xff7a30, candela: 16, behavior: { kind: 'fire' } });
        }
    },
};

export const cathedralRuinArchetypes = { ruinedNave, burntChapel } satisfies Record<string, Archetype>;
