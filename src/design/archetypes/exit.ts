import type { ChunkContext } from '../../construction/ChunkContext';
import { addNeonTube } from '../../construction/elements/fittings';
import { addGlow } from '../../construction/elements/lighting';
import { addLightCone } from '../../construction/elements/lightVolumes';
import { rectAround } from '../../shared/rect';
import type { QuarterTurns, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { hallwayConfig } from '../hallways';
import type { Archetype } from './archetype';
import { layHallwayToExit } from './homeHallway';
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

/** Half the width of the exit's doorway between its jambs, and its height. */
const [halfWidth, doorTop] = [0.6, 2.15];
/** How wide its jambs are. */
const jamb = 0.12;

/** Where the exit's door stands: its middle, how it is turned, and one of the two ways one walks into it. */
type ExitPlace = { center: Vec2; turns: QuarterTurns; through: Vec2 };

/**
 * The exit's door frame, EXIT glowing green above it on both faces, its doorway full of light from afar and
 * giving onto the real bedroom near by. Walking in ends the dream.
 */
const standExitDoor = (context: ChunkContext, { center, turns, through }: ExitPlace): void => {
    const signTop = Math.min(2.72, context.ceilingHeight - 0.06);
    context.withFrame({ position: center, turns, elevation: 0 }, () => {
        const { mesh } = context;
        for (const x of [-halfWidth - jamb, halfWidth]) {
            mesh.box('doorFrame', [x, 0, -0.1], [x + jamb, doorTop + jamb, 0.1]);
            context.addBoxCollider({ x0: x, z0: -0.1, x1: x + jamb, z1: 0.1 });
        }
        mesh.box('doorFrame', [-halfWidth - jamb, doorTop, -0.1], [halfWidth + jamb, doorTop + jamb, 0.1]);
        addGlow(
            context,
            'bedroomDoorway',
            { behavior: steadyLight, lightPosition: [0, 1.3, 0], candela: 12 },
            (slot) => {
                for (const facing of [1, -1] as const) {
                    // Metres right of the doorway's middle and up from its sill, as the shader reads them.
                    const corners: [Vec2, Vec2, Vec2, Vec2] = [
                        [-halfWidth, 0],
                        [halfWidth, 0],
                        [halfWidth, doorTop],
                        [-halfWidth, doorTop],
                    ];
                    const at = ([right, up]: Vec2): Vec3 => [facing * right, up, facing * 0.015];
                    const [a, b, c, d] = corners;
                    mesh.quad(slot, [at(a), at(b), at(c), at(d)], [0, 0, facing], corners);
                }
            },
        );
        const signBottom = doorTop + 0.16;
        mesh.box('darkPaint', [-0.52, signBottom, -0.05], [0.52, signTop, 0.05]);
        const letterHeight = Math.min(0.24, signTop - signBottom - 0.08);
        for (const z of [-0.065, 0.065]) neonWord(context, 'EXIT', z, signBottom + 0.04, letterHeight);
        context.addLight([0, signBottom + 0.1, 0], { color: 0x19ff8c, candela: 3, behavior: steadyLight });
    });
    context.setExit(center, 0.45, through);
};

/** The end of the hallway home: a wall across it, the exit's door the only way on. */
const closeHallway = (context: ChunkContext, { center, turns }: ExitPlace): void =>
    context.withFrame({ position: center, turns, elevation: 0 }, () => {
        const { mesh, ceilingHeight } = context;
        const { wallUpper, wallLower } = context.info.zone.materials;
        const skirting = context.info.zone.wainscotHeight ?? 0;
        const [inner, outer] = [halfWidth + jamb, hallwayConfig.width / 2];
        mesh.box(wallUpper, [-outer, doorTop + jamb, -0.04], [outer, ceilingHeight, 0.04]);
        for (const [x0, x1] of [
            [-outer, -inner],
            [inner, outer],
        ]) {
            mesh.box(wallUpper, [x0, 0, -0.04], [x1, doorTop + jamb, 0.04]);
            mesh.box(wallLower, [x0, 0, 0.04], [x1, skirting, 0.044]);
            context.addBoxCollider({ x0, z0: -0.04, x1, z1: 0.04 });
        }
        // Nobody walks on into the dark behind the light.
        context.addBoxCollider({ x0: -outer, z0: -1.1, x1: outer, z1: -1 });
    });

/**
 * The way out. At the end of the hallway home it closes the hallway off, its light the first thing seen of it.
 * In a world laid before there were hallways it stands alone in the middle of an otherwise empty room, whichever
 * face one looks through the same.
 */
const exitDoor: Archetype = {
    zone: 'spa',
    label: 'Exit',
    weight: 0,
    build: (context) => {
        const hallway = layHallwayToExit(context);
        if (hallway) {
            closeHallway(context, hallway);
            standExitDoor(context, hallway);
            return;
        }
        const { size, ceilingHeight } = context;
        const frame = axisFrame(preferredAxis(context));
        const center: Vec2 = [size / 2, size / 2];
        context.flatten(rectAround(center, 3));
        context.placement.reserve(rectAround(center, 2.2));
        standExitDoor(context, { center, turns: frame.facingAlong(1), through: frame.point(1, 0) });
        const coneTop = context.isOutdoor ? 3.4 : ceilingHeight - 0.05;
        addLightCone(context, [center[0], coneTop, center[1]], 1.6, { material: 'coolCone', candela: 3 });
    },
};

export const exitArchetypes = { exitDoor } satisfies Record<string, Archetype>;
