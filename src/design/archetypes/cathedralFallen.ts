import type { ChunkContext } from '../../construction/ChunkContext';
import { addPuddle } from '../../construction/elements/puddles';
import { addRuinArch } from '../../construction/elements/ruins';
import { addClusteredPier } from '../../construction/elements/sacred';
import { addSkylight } from '../../construction/elements/structure';
import { addCrossVaults, addVaultBreak } from '../../construction/elements/vaults';
import { addBoneHeap, addSarcophagus, drawCandle } from '../../construction/props/catacombProps';
import { addGrassTuft, addMossCushion } from '../../construction/props/groundCover';
import {
    addAltar,
    addBrokenPier,
    addChoirStalls,
    addFallenDrum,
    addIvy,
    addRubbleHeap,
    layLedgers,
} from '../../construction/props/sacredProps';
import { rectAround, rectOf } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';
import { rankOf } from './grandKit';
import { type AxisFrame, axisFrame, claimAcrossWays, preferredAxis } from './recipes';

/** Grass and moss come up through a floor the rain gets to, thickest away from its middle. */
const overgrowFloor = (context: ChunkContext, [tufts, cushions]: Vec2): void => {
    const { random, size } = context;
    const anywhere = (): Vec2 => [random.range(1.4, size - 1.4), random.range(1.4, size - 1.4)];
    for (let tuft = 0; tuft < tufts; tuft++)
        addGrassTuft(
            context,
            random,
            anywhere(),
            random.range(0.3, 0.85),
            random.chance(0.3) ? 'dryTuft' : 'grassTuft',
        );
    for (let cushion = 0; cushion < cushions; cushion++)
        addMossCushion(context, random, anywhere(), random.range(0.7, 1.6));
};

/** The roofless choir's measures: how far apart its piers stand across it, and where its arches spring. */
const choir = { half: 3.3, spring: 4.7, top: 11.4 } as const;

/** One arch across the choir at `along`: whole, or the stump of one reaching out from the pier it still has. */
const raiseArch = (context: ChunkContext, frame: AxisFrame, along: number, kept: number, from: 1 | -1): void => {
    const { size } = context;
    const { half, spring } = choir;
    const middle = size / 2;
    for (const side of [1, -1] as const) {
        const pier = frame.point(along, middle + side * half);
        if (
            !context.clearOfStairs(rectAround(pier, 0.9)) ||
            !context.placement.claim(rectAround(pier, 0.8), { borderMargin: 0 })
        )
            return;

        if (kept >= 1 || side === from) addClusteredPier(context, pier, { height: spring, material: 'gothicRuin' });
        else addBrokenPier(context, pier, context.random.range(0.8, 3.4));
    }
    // An arch springs from its frame's -z, so it is turned to start over the pier that still stands.
    const turns = from === -1 ? frame.facingAcross(1) : frame.facingAcross(-1);
    addRuinArch(
        context,
        { position: frame.point(along, middle), turns, decay: 'whole' },
        { span: half * 2 - 0.3, spring, band: 0.55, thickness: 0.7, kept, material: 'gothicRuin' },
    );
};

/**
 * A choir with its roof gone: arches going over it one after another under a white sky, most of them broken off in the air
 * and one or two still whole. The stalls still face each other down both sides, and a candle has been lit on the altar.
 */
const rooflessChoir: Archetype = {
    zone: 'cathedral',
    label: 'Roofless choir',
    weight: 2,
    takesStairs: false,
    worksWalls: true,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(choir.top);
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const toward = random.chance(0.5) ? 1 : -1;
        // Nothing closes the hole, so the arches stand against the place's own clouds.
        addSkylight(context, rectOf(1.3, 1.3, size - 1.3, size - 1.3), {
            shaftHeight: 0.4,
            mullionSpacing: 40,
            sunbeam: false,
            open: true,
        });
        for (const along of [4, 12]) {
            const [x, z] = frame.point(along, middle);
            context.addLight([x, 5, z], { color: 0xdde8ee, candela: 16, fill: true, behavior: steadyLight });
        }
        const altarAt = toward === 1 ? size - 1.9 : 1.9;
        const altar = frame.point(altarAt, middle);
        if (context.placement.claim(rectAround(altar, 1.25))) {
            addAltar(context, { position: altar, turns: frame.facingAlong(-toward as 1 | -1) }, 2.2);
            const [x, z] = frame.point(altarAt, middle + 0.6);
            drawCandle(context, [x, 1.12, z], true, 0.2);
            context.addLight([x, 1.6, z], { color: 0xffb35c, candela: 7, behavior: { kind: 'fire' } });
        }
        const whole = random.integer(0, 3);
        for (const [index, along] of [2.2, 5.9, 9.6, 13.3].entries())
            raiseArch(context, frame, along, index === whole ? 1 : random.range(0.35, 0.85), random.pick([1, -1]));
        for (const along of [4.05, 7.75, 11.45])
            for (const side of [1, -1] as const) {
                const across = middle + side * choir.half;
                if (context.placement.claim(frame.rect([along - 1, along + 1], [across - 0.7, across + 0.7])))
                    addChoirStalls(
                        context,
                        { position: frame.point(along, across), turns: frame.facingAcross(-side as 1 | -1) },
                        1.9,
                    );
            }
        rankOf(context, 2, [0.6, 0.6], (placement) => addFallenDrum(context, placement, random.range(1, 1.7)), 0.6);
        addPuddle(context, frame.point(random.range(5, 11), middle + random.range(-1, 1)), [1.5, 0.9]);
        overgrowFloor(context, [26, 9]);
        layLedgers(context, 3);
    },
};

/** The crypt's vaults spring this high, and the ground over them is this high up. */
const crypt = { spring: 2.7, ground: 6.7 } as const;

/**
 * A crypt whose vault has come in: a ragged hole in it with the day falling through onto a hill of masonry, water standing
 * round its foot. Out of that light it is as dark as it ever was, and the lids of the coffins there have been moved.
 */
const fallenCrypt: Archetype = {
    zone: 'cathedral',
    label: 'Fallen crypt',
    weight: 2,
    takesStairs: false,
    worksWalls: true,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(crypt.ground);
        const heart: Vec2 = [random.range(6.4, 9.6), random.range(6.4, 9.6)];
        const [turn, reach] = [random.range(0, Math.PI * 2), random.range(2.7, 3.3)];
        /** Whether the vault is gone over a point, `margin` metres further out than it is. */
        const isUnderHole = ([x, z]: Vec2, margin = 0): boolean => {
            const angle = Math.atan2(z - heart[1], x - heart[0]);
            const ragged = 0.5 * Math.sin(angle * 3 + turn) + 0.28 * Math.sin(angle * 7 - turn * 2);
            return Math.hypot(x - heart[0], z - heart[1]) < reach + ragged + margin;
        };
        const vault = {
            spring: crypt.spring,
            material: 'gothicVaultSoot',
            rib: 'gothicRuin',
            fallen: isUnderHole,
        } as const;
        const { piers } = addCrossVaults(context, { ...vault, fallen: (point) => isUnderHole(point) });
        addVaultBreak(context, { ...vault, fallen: (point) => isUnderHole(point) }, crypt.ground, 'gothicRuin');
        for (const height of [2.6, 5.8])
            context.addLight([heart[0], height, heart[1]], {
                color: 0xdde8ee,
                candela: 26,
                fill: true,
                behavior: steadyLight,
            });
        const open = rectAround(heart, reach + 0.85);
        addSkylight(context, open, { shaftHeight: 0.3, mullionSpacing: 40 });
        // The heap comes first: a pier it fell on is under it.
        if (claimAcrossWays(context, rectAround(heart, 1.35), { round: 0.8 }))
            addRubbleHeap(context, heart, 1.6, 'gothicRuin');
        for (const pier of piers) {
            if (!context.placement.claim(rectAround(pier, 0.7), { ignoreWays: true })) continue;

            if (isUnderHole(pier, 0.3)) addBrokenPier(context, pier, random.range(0.7, 1.7), 0.46);
            else addClusteredPier(context, pier, { height: crypt.spring, radius: 0.46, material: 'gothicRuin' });
        }
        addPuddle(context, [heart[0] + 1.6, heart[1] + 0.8], [1.8, 1.1]);
        for (let vine = 0; vine < 4; vine++) {
            const angle = turn + vine * 1.7;
            const out = reach + 0.35;
            addIvy(
                context,
                [heart[0] + Math.cos(angle) * out, crypt.spring + 2.2, heart[1] + Math.sin(angle) * out],
                random.range(0.5, 0.8),
            );
        }
        rankOf(
            context,
            random.integer(3, 4),
            [0.62, 1.4],
            (placement) => addSarcophagus(context, placement, 'ajar'),
            0.9,
        );
        for (const corner of [
            [2.4, 2.4],
            [size - 2.4, 2.4],
            [size - 2.4, size - 2.4],
            [2.4, size - 2.4],
        ] satisfies Vec2[])
            if (random.chance(0.5) && context.placement.claim(rectAround(corner, 0.5), { ignoreCorners: true }))
                addBoneHeap(context, { position: corner, turns: 0 }, 0.45);
        overgrowFloor(context, [8, 7]);
        layLedgers(context, random.integer(2, 4));
    },
};

export const cathedralFallenArchetypes = { rooflessChoir, fallenCrypt } satisfies Record<string, Archetype>;
