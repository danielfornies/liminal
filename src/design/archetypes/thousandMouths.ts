import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf, wallFacePoint } from '../../construction/edgeFrame';
import { addFall } from '../../construction/elements/fallingWater';
import { addPool } from '../../construction/elements/pool';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectOf } from '../../shared/rect';
import type { Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { axisFrame, preferredAxis } from './recipes';

const height = 13;
/** How far in from the walls the water starts, and how far the pipes that pour into it reach. */
const [margin, reach] = [2.4, 3.1];

/** A pipe's mouth in a wall: where along it, how high, how wide, and how far it stands out. */
type Mouth = { along: number; up: number; radius: number; out: number };

/** Mouths fitted into the wall at `side`, the widest first, each as near its neighbours as it will go, and none in a doorway. */
const fitted = (context: ChunkContext, side: Side): Mouth[] => {
    const { random, size } = context;
    const span = openSpanOf(context.info.edges[side].shape);
    const mouths: Mouth[] = [];
    for (const [radius, wanted] of [
        [1.25, 3],
        [0.8, 7],
        [0.48, 16],
        [0.26, 30],
        [0.14, 34],
    ])
        for (let attempt = 0, laid = 0; attempt < wanted * 14 && laid < wanted; attempt++) {
            const wide = radius * random.range(0.85, 1.1);
            const along = random.range(0.6 + wide, size - 0.6 - wide);
            const up = random.range(wide + 0.15, height - 0.4 - wide);
            if (span && up - wide < 4.4 && along + wide > span[0] - 0.4 && along - wide < span[1] + 0.4) continue;
            if (mouths.some((other) => Math.hypot(other.along - along, other.up - up) < other.radius + wide + 0.07))
                continue;

            // Below head height none stands far enough out to catch a shoulder.
            const low = up - wide < 2.5;
            mouths.push({ along, up, radius: wide, out: low ? random.range(0.05, 0.16) : random.range(0.1, 0.7) });
            laid++;
        }
    return mouths;
};

/** The pipe itself: iron, brick or clay, a collar round its lip and the dark across its end, or somebody's lamp a long way down. */
const drawMouth = (context: ChunkContext, side: Side, { along, up, radius, out }: Mouth, isLit: boolean): void => {
    const { mesh, random } = context;
    const at = (depth: number, lift = 0): Vec3 => wallFacePoint(side, along, up + lift, depth);
    const segments = radius > 1 ? 22 : radius > 0.4 ? 16 : 9;
    const skin = random.pick(['metalRust', 'metalRust', 'sewerConcrete', 'terracotta', 'metalDark'] as const);
    mesh.tube(skin, at(0), at(out), radius, segments);
    if (radius > 0.2) mesh.tube(skin, at(Math.max(0, out - 0.1)), at(out + 0.02), radius * 1.09, segments);
    if (radius > 0.4) {
        const axis = side === 'n' || side === 's' ? 'z' : 'x';
        mesh.torus(skin, at(out + 0.01), radius * 0.99, radius * 0.07, { axis });
    }
    const [ax, , az] = at(0);
    const [bx, , bz] = at(1);
    const outward: Vec3 = [bx - ax, 0, bz - az];
    const drawEnd = (material: MaterialKey, depth: number, wide: number, sides: number) => {
        const rim = (step: number): Vec3 => {
            const turn = (step / sides) * Math.PI * 2;
            return wallFacePoint(side, along + Math.cos(turn) * wide, up + Math.sin(turn) * wide, depth);
        };
        for (let step = 0; step < sides; step++)
            mesh.triangle(material, [at(depth), rim(step), rim(step + 1)], outward);
    };
    mesh.weighing(segments * 4, () => drawEnd('darkPaint', out - 0.03, radius * 0.93, segments));
    if (isLit) mesh.weighing(40, () => drawEnd('sewerLamp', out - 0.022, radius * 0.34, 10));
    if (radius > 0.4) {
        const foot = at(0.012, -radius * 0.8);
        const stain = wallFacePoint(side, along + radius * 0.3, Math.max(0.1, up - radius * random.range(2, 4)), 0.02);
        mesh.box('sewerSlime', foot, stain);
    }
};

/**
 * A hall of nothing but the ends of pipes: every wall of it mouths, some you could walk into and some no wider than a
 * finger, from the floor up to the dark, most of them dry. A few reach out over your head and pour.
 */
const thousandMouths: Archetype = {
    zone: 'sewer',
    label: 'The thousand mouths',
    weight: 2,
    takesStairs: false,
    build: (context) => {
        const { random, size, mesh } = context;
        context.raiseCeiling(height);
        const frame = axisFrame(preferredAxis(context));
        addPool(context, rectOf(margin, margin, size - margin, size - margin), {
            depth: 0.5,
            copingWidth: 0.3,
            underwaterLights: false,
            finish: { coping: 'sewerConcrete', tile: 'sewerSlime', water: 'sewerWater' },
        });
        const middle = size / 2;
        for (const deck of [
            frame.rect([margin - 0.4, size - margin + 0.4], [middle - 0.8, middle + 0.8]),
            frame.rect([middle - 0.8, middle + 0.8], [margin - 0.4, size - margin + 0.4]),
        ]) {
            mesh.box('sewerConcrete', [deck.x0, -0.5, deck.z0], [deck.x1, 0, deck.z1], ['bottom']);
            context.addFloorRegion(deck, 0);
        }
        mesh.withoutRefinement(() => {
            for (const side of sides) {
                const mouths = fitted(context, side);
                const pouring = mouths.filter(
                    ({ up, radius, along }) =>
                        radius > 0.36 &&
                        up - radius > 2.7 &&
                        up < 9 &&
                        Math.abs(along - middle) > 1.7 &&
                        along > 3.4 &&
                        along < size - 3.4,
                );
                const chosen = random.shuffle(pouring).slice(0, 1);
                for (const mouth of chosen) mouth.out = reach;
                const lamps = random
                    .shuffle(mouths.filter((mouth) => mouth.radius > 0.36 && mouth.up < 8 && !chosen.includes(mouth)))
                    .slice(0, 2);
                for (const mouth of mouths) drawMouth(context, side, mouth, lamps.includes(mouth));
                for (const { along, up, radius } of chosen)
                    addFall(context, wallFacePoint(side, along, up - radius * 0.55, reach + 0.05), radius * 0.32);
            }
        });
        context.addLight([middle, 5, middle], { color: 0xffb060, candela: 48, behavior: steadyLight });
        context.addSight([middle, middle], 3, 'dreadful');
    },
};

export const thousandMouthsArchetypes = { thousandMouths } satisfies Record<string, Archetype>;
