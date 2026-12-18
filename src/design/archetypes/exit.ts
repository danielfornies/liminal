import type { ChunkContext } from '../../construction/ChunkContext';
import { addNeonTube } from '../../construction/elements/fittings';
import { addGlow } from '../../construction/elements/lighting';
import { addLightCone } from '../../construction/elements/lightVolumes';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';
import { axisFrame, preferredAxis } from './recipes';

/** Strokes of each letter in a unit box, `[0, 1]` across and up. */
const letters: Record<string, Vec2[][]> = {
    E: [
        [
            [1, 1],
            [0, 1],
            [0, 0],
            [1, 0],
        ],
        [
            [0, 0.5],
            [0.8, 0.5],
        ],
    ],
    X: [
        [
            [0, 1],
            [1, 0],
        ],
        [
            [1, 1],
            [0, 0],
        ],
    ],
    I: [
        [
            [0.5, 1],
            [0.5, 0],
        ],
    ],
    T: [
        [
            [0, 1],
            [1, 1],
        ],
        [
            [0.5, 1],
            [0.5, 0],
        ],
    ],
};

/**
 * Writes `word` in green neon on the plane `z` of the current frame, centred on x = 0, reading left to right
 * when seen from the side `z` lies on.
 */
const neonWord = (context: ChunkContext, word: string, z: number, bottom: number, height: number): void => {
    const facing = z >= 0 ? 1 : -1;
    const width = height * 0.75;
    const gap = height * 0.4;
    const total = word.length * width + (word.length - 1) * gap;
    [...word].forEach((letter, index) => {
        const left = -total / 2 + index * (width + gap);
        for (const stroke of letters[letter] ?? []) {
            const points = stroke.map(([u, v]): Vec3 => [facing * (left + u * width), bottom + v * height, z]);
            addNeonTube(context, points, { material: 'signalGreen', radius: 0.011 });
        }
    });
};

/**
 * The way out: a door frame standing alone in an otherwise empty room, its doorway full of white light,
 * EXIT glowing green above it on both faces. Walking into the light ends the game.
 */
const exitDoor: Archetype = {
    zone: 'spa',
    label: 'Exit',
    weight: 0,
    build: (context) => {
        const { size, ceilingHeight } = context;
        const frame = axisFrame(preferredAxis(context));
        const center: Vec2 = [size / 2, size / 2];
        context.flatten(rectAround(center, 3));
        context.placement.reserve(rectAround(center, 2.2));
        const [halfWidth, doorTop] = [0.6, 2.15];
        const signTop = Math.min(2.72, ceilingHeight - 0.06);
        context.withFrame({ position: center, turns: frame.facingAlong(1), elevation: 0 }, () => {
            const { mesh } = context;
            for (const x of [-halfWidth - 0.12, halfWidth]) {
                mesh.box('doorFrame', [x, 0, -0.1], [x + 0.12, doorTop + 0.12, 0.1]);
                context.addBoxCollider({ x0: x, z0: -0.1, x1: x + 0.12, z1: 0.1 });
            }
            mesh.box('doorFrame', [-halfWidth - 0.12, doorTop, -0.1], [halfWidth + 0.12, doorTop + 0.12, 0.1]);
            addGlow(context, 'neonWhite', { behavior: steadyLight, lightPosition: [0, 1.3, 0], candela: 22 }, (slot) =>
                mesh.box(slot, [-halfWidth, 0, -0.015], [halfWidth, doorTop, 0.015]),
            );
            const signBottom = doorTop + 0.16;
            mesh.box('darkPaint', [-0.52, signBottom, -0.05], [0.52, signTop, 0.05]);
            const letterHeight = Math.min(0.24, signTop - signBottom - 0.08);
            for (const z of [-0.065, 0.065]) neonWord(context, 'EXIT', z, signBottom + 0.04, letterHeight);
            context.addLight([0, signBottom + 0.1, 0], { color: 0x19ff8c, candela: 3, behavior: steadyLight });
        });
        const coneTop = context.isOutdoor ? 3.4 : ceilingHeight - 0.05;
        addLightCone(context, [center[0], coneTop, center[1]], 1.6, { material: 'coolCone', candela: 8 });
        context.setExit(center, 0.45);
    },
};

export const exitArchetypes = { exitDoor } satisfies Record<string, Archetype>;
