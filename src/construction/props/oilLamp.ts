import type { Vec3 } from '../../types/geometry';
import { fireLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addGlow, type FixtureState } from '../elements/lighting';

/** How far the lantern hangs out from its wall, in metres. */
export const oilLampReach = 0.32;

/** The light of one, in candela: enough to read a door by, and gone a few steps on. A lamp short of oil gives half of it. */
const lampCandela = { lit: 2.3, flickering: 1.1 } as const;

/**
 * An oil lamp on a wall that faces +z, its flame at `[x, y]`: a tin lantern hung from an iron arm, a brass font of oil in the bottom of it and
 * a wick in a glass chimney. **All the light there is comes from its flame.** A dead one has burnt dry, and its glass is black.
 */
export const addOilLamp = (context: ChunkContext, [x, y, wall]: Vec3, state: FixtureState): void => {
    const { mesh } = context;
    const z = wall + oilLampReach;
    const [foot, head] = [y - 0.11, y + 0.17];
    const top = head + 0.1;

    mesh.box('metalDark', [x - 0.03, y + 0.02, wall], [x + 0.03, top + 0.12, wall + 0.015], ['n']);
    mesh.tube('metalDark', [x, top + 0.08, wall], [x, top + 0.08, z + 0.02], 0.011, 5);
    mesh.tube('metalDark', [x, y + 0.05, wall], [x, top + 0.08, z - 0.1], 0.008, 4);
    mesh.tube('metalDark', [x, top, z], [x, top + 0.08, z], 0.005, 4);

    mesh.cylinder('metalRust', [x, z], 0.085, [foot - 0.025, foot], { segments: 8, capped: true });
    mesh.cylinder('brass', [x, z], 0.055, [foot, foot + 0.06], { segments: 10, topRadius: 0.03 });
    mesh.cylinder('metalRust', [x, z], 0.1, [head, top], { segments: 8, topRadius: 0.03, capped: true });
    for (const [dx, dz] of [
        [-0.055, -0.055],
        [0.055, -0.055],
        [0.055, 0.055],
        [-0.055, 0.055],
    ])
        mesh.tube('metalRust', [x + dx, foot, z + dz], [x + dx, head, z + dz], 0.005, 4);

    if (state === 'dead') {
        mesh.cylinder('inkBlack', [x, z], 0.03, [foot + 0.06, head - 0.03], {
            segments: 8,
            topRadius: 0.022,
            capped: false,
        });
        return;
    }
    addGlow(
        context,
        'nakedFlame',
        { behavior: fireLight, lightPosition: [x, y, z], candela: lampCandela[state] },
        (slot) => mesh.flame(slot, [x, foot + 0.065, z], state === 'lit' ? 0.085 : 0.05, 30),
    );
};
