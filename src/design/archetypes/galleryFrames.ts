import type { ChunkContext } from '../../construction/ChunkContext';
import { addGlow } from '../../construction/elements/lighting';
import type { MaterialKey } from '../../materials/materialCatalog';
import { steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';
import { type AxisFrame, axisFrame, preferredAxis } from './recipes';

const frames = { count: 8, half: 2.7, deep: 0.34, centre: 1.75, wide: 0.5 };

/** One frame taller than anyone, rolled by `roll` about the line that is walked, its lower edge sunk in the floor. */
const standingFrame = (
    context: ChunkContext,
    frame: AxisFrame,
    along: number,
    roll: number,
    material: MaterialKey,
): void => {
    const { mesh, size } = context;
    const { half, deep, centre, wide } = frames;
    const position = frame.point(along, size / 2);
    context.withFrame({ position, turns: frame.facingAlong(1) }, () => {
        mesh.withFrame(
            { position: [0, 0], turns: 0, pose: { roll } },
            () => {
                const bar = (from: number, to: number, depth: number, look: MaterialKey) => {
                    for (const sign of [-1, 1]) {
                        mesh.box(look, [sign * from, -to, -depth], [sign * to, to, depth]);
                        mesh.box(look, [-from, sign * from, -depth], [from, sign * to, depth], ['e', 'w']);
                    }
                };
                bar(half, half + wide * 0.35, deep * 0.6, material);
                bar(half + wide * 0.35, half + wide * 0.75, deep * 0.36, material);
                bar(half + wide * 0.75, half + wide, deep * 0.75, material);
                addGlow(context, 'ledAmber', { behavior: steadyLight }, (slot) => {
                    for (const sign of [-1, 1]) {
                        mesh.box(slot, [sign * (half - 0.012), -half, -0.03], [sign * half, half, 0.03]);
                        mesh.box(slot, [-half, sign * (half - 0.012), -0.03], [half, sign * half, 0.03]);
                    }
                });
            },
            centre,
        );
        // What a walker meets of its two uprights, from the floor to over their head.
        for (const sign of [-1, 1]) {
            const middle = sign * (half + wide / 2);
            const at = (height: number) => (middle - Math.sin(roll) * (height - centre)) / Math.cos(roll);
            context.addSegmentCollider([at(0), 0], [at(2), 0], wide / 2, { top: 2.4 });
        }
    });
};

/**
 * The hall of frames: eight empty frames twice a person's height standing one behind the next, each turned a little
 * further than the last, lit from within, so that whoever walks through them becomes the picture.
 */
const frameTunnel: Archetype = {
    zone: 'gallery',
    label: 'Hall of frames',
    weight: 1.6,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(6.6);
        const frame = axisFrame(preferredAxis(context));
        const turn = random.pick([-1, 1]) * random.range(0.045, 0.058);
        const gilt = random.weighted({ gilt: 3, mixed: 2 });
        for (let step = 0; step < frames.count; step++) {
            const along = 1.7 + (step * (size - 3.4)) / (frames.count - 1);
            const material =
                gilt === 'gilt' ? 'gold' : random.pick(['gold', 'darkPaint', 'bronze', 'plasticWhite'] as const);
            standingFrame(context, frame, along, step * turn, material);
        }
        context.placement.reserve(frame.rect([0.6, size - 0.6], [size / 2 - 3.6, size / 2 + 3.6]));
        for (const along of [size * 0.22, size * 0.5, size * 0.78]) {
            const [x, z] = frame.point(along, size / 2);
            context.addDownlight([x, context.ceilingHeight - 0.05, z], 1.8, 0, {
                color: 0xfff0d8,
                candela: 90,
                behavior: steadyLight,
            });
        }
    },
};

export const galleryFrameArchetypes = { frameTunnel } satisfies Record<string, Archetype>;
