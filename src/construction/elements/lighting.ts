import type { Axis, Vec2 } from '../../types/geometry';
import type { LightFixture } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import type { SlotInput } from '../MeshBatcher';

/** A fixture's condition. Dead fixtures stay dark and give no light. */
export type FixtureState = 'lit' | 'flickering' | 'dead';

/** The light each kind of fixture gives off. */
export const fixtureLights = {
    troffer: { color: 0xfff1d8, candela: 9 },
    tube: { color: 0xeefcff, candela: 7 },
    pendant: { color: 0xffe6c4, candela: 14 },
    window: { color: 0xe6f6ff, candela: 10 },
} as const satisfies Record<string, Pick<LightFixture, 'color' | 'candela'>>;

const emissiveSlot = (state: FixtureState, lit: 'troffer' | 'tube'): SlotInput => {
    if (state === 'dead') return lit === 'troffer' ? 'trofferDead' : 'metalPaint';
    return state === 'flickering' ? { material: lit, animation: 'flicker' } : lit;
};

/** A recessed 0.6 × 1.2 m fluorescent panel, its long side along `axis`. */
export const addTroffer = (context: ChunkContext, [x, z]: Vec2, axis: Axis, state: FixtureState = 'lit'): void => {
    const [halfX, halfZ] = axis === 'x' ? [0.6, 0.3] : [0.3, 0.6];
    const y = context.ceilingHeight - 0.004;
    const uvs: [Vec2, Vec2, Vec2, Vec2] =
        axis === 'x'
            ? [
                  [0, 0],
                  [1, 0],
                  [1, 1],
                  [0, 1],
              ]
            : [
                  [0, 0],
                  [0, 1],
                  [1, 1],
                  [1, 0],
              ];
    context.mesh.quad(
        emissiveSlot(state, 'troffer'),
        [
            [x - halfX, y, z - halfZ],
            [x - halfX, y, z + halfZ],
            [x + halfX, y, z + halfZ],
            [x + halfX, y, z - halfZ],
        ],
        [0, -1, 0],
        uvs,
    );
    if (state !== 'dead') {
        context.addLight([x, y - 0.3, z], { ...fixtureLights.troffer, flickers: state === 'flickering' });
    }
};

/** A surface-mounted fluorescent tube in a steel housing. */
export const addTubeLight = (context: ChunkContext, [x, z]: Vec2, axis: Axis, state: FixtureState = 'lit'): void => {
    const top = context.ceilingHeight;
    const [halfX, halfZ] = axis === 'x' ? [0.65, 0.08] : [0.08, 0.65];
    context.mesh.box('metalPaint', [x - halfX, top - 0.09, z - halfZ], [x + halfX, top, z + halfZ], ['top']);
    const [tubeX, tubeZ] = axis === 'x' ? [0.6, 0.03] : [0.03, 0.6];
    context.mesh.box(
        emissiveSlot(state, 'tube'),
        [x - tubeX, top - 0.14, z - tubeZ],
        [x + tubeX, top - 0.09, z + tubeZ],
        ['top'],
    );
    if (state !== 'dead') {
        context.addLight([x, top - 0.4, z], { ...fixtureLights.tube, flickers: state === 'flickering' });
    }
};

/** A glowing opal globe hanging on a rod. */
export const addPendant = (context: ChunkContext, [x, z]: Vec2, globeHeight: number): void => {
    const radius = 0.3;
    context.mesh.tube('metalDark', [x, globeHeight + radius, z], [x, context.ceilingHeight, z], 0.015, 6);
    context.mesh.cylinder('metalDark', [x, z], 0.08, [globeHeight + radius - 0.02, globeHeight + radius + 0.08]);
    context.mesh.sphere('globe', [x, globeHeight, z], radius, 20);
    context.addLight([x, globeHeight - 0.2, z], { ...fixtureLights.pendant, flickers: false });
};

/** The builder for a kind of ceiling fixture. */
export const ceilingFixture = (kind: 'troffer' | 'tube') => (kind === 'troffer' ? addTroffer : addTubeLight);
