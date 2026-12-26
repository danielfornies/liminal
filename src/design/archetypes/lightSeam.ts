import { wallFacePoint } from '../../construction/edgeFrame';
import { edgeOpeningTop } from '../../construction/walls';
import { steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';
import { axisFrame, preferredAxis } from './recipes';

/** The seam, in metres: half its width, how high up a wall it runs, how far it stands proud of the stone, and its lamps. */
const seam = { half: 0.05, height: 13, proud: 0.02, lamps: [2.6, 8, 13.4] } as const;

/**
 * A bare white hall that has come open along one line, thin and dead straight: over the floor and on up the wall at either
 * end, with a gold light behind it. There is nothing else in the room, and no window.
 */
const lightSeam: Archetype = {
    zone: 'celestial',
    label: 'The seam of light',
    weight: 1.2,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, mesh, info } = context;
        // White, since gilded walls would drown the one line of gold.
        context.finishIn({ wallLower: 'spireMarble', wallUpper: 'spireMarble' });
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        mesh.level('bulbWarm', frame.rect([0, size], [middle - seam.half, middle + seam.half]), 0.012);
        for (const side of [frame.startSide, frame.endSide]) {
            if (info.edges[side].shape.kind === 'open') continue;

            const foot = edgeOpeningTop(context, side);
            const [ax, , az] = wallFacePoint(side, middle - seam.half, 0, -0.02);
            const [bx, , bz] = wallFacePoint(side, middle + seam.half, 0, seam.proud);
            mesh.box(
                'bulbWarm',
                [Math.min(ax, bx), foot, Math.min(az, bz)],
                [Math.max(ax, bx), seam.height, Math.max(az, bz)],
                ['bottom'],
            );
        }
        for (const along of seam.lamps) {
            const [x, z] = frame.point(along, middle);
            context.addLight([x, 1.9, z], { color: 0xffd48a, candela: 9, fill: true, behavior: steadyLight });
        }
        context.addSight([middle, middle], 3, 'wondrous');
    },
};

export const lightSeamArchetypes = { lightSeam } satisfies Record<string, Archetype>;
