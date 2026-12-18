import { Color } from 'three';
import { type MaterialKey, materialCatalog } from '../../materials/materialCatalog';
import type { MaterialSpec } from '../../materials/materialSpec';
import type { Axis, Vec2, Vec3 } from '../../types/geometry';
import { type LightBehavior, steadyLight } from '../../types/lights';
import type { LightFixture } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import type { SlotInput } from '../MeshBatcher';

/** A fixture's condition. Dead fixtures stay dark and give no light. */
export type FixtureState = 'lit' | 'flickering' | 'dead';

const flicker = { kind: 'flicker' } as const satisfies LightBehavior;

/** The behaviour of a lit or flickering fixture. */
export const behaviorOf = (state: Exclude<FixtureState, 'dead'>): LightBehavior =>
    state === 'flickering' ? flicker : steadyLight;

/** The colour a glowing material gives off, as an sRGB hex, for the light that goes with it. */
export const glowColorOf = (key: MaterialKey): number => {
    const spec: MaterialSpec = materialCatalog[key];
    return 'color' in spec && spec.color ? new Color(spec.color).getHex() : 0xffffff;
};

/**
 * Glowing geometry and the point light it gives, animated together. `draw` receives the slot to draw the
 * glowing parts with; the light sits at `lightPosition`.
 */
export const addGlow = (
    context: ChunkContext,
    material: MaterialKey,
    options: { behavior?: LightBehavior; lightPosition?: Vec3; candela?: number },
    draw: (slot: SlotInput) => void,
): void => {
    const behavior = options.behavior ?? steadyLight;
    draw({ material, animation: behavior });
    if (options.lightPosition && options.candela) {
        context.addLight(options.lightPosition, { color: glowColorOf(material), candela: options.candela, behavior });
    }
};

/** The light each kind of fixture gives off. */
export const fixtureLights = {
    troffer: { color: 0xfff1d8, candela: 9 },
    tube: { color: 0xeefcff, candela: 7 },
    pendant: { color: 0xffe6c4, candela: 14 },
    window: { color: 0xe6f6ff, candela: 10 },
} as const satisfies Record<string, Pick<LightFixture, 'color' | 'candela'>>;

const emissiveSlot = (state: FixtureState, lit: 'troffer' | 'tube'): SlotInput => {
    if (state === 'dead') return lit === 'troffer' ? 'trofferDead' : 'metalPaint';
    return { material: lit, animation: behaviorOf(state) };
};

/** A troffer's steel rim around its `halves`-sized panel, and the bar across its middle. */
const addTrofferTrim = (context: ChunkContext, [x, z]: Vec2, [halfX, halfZ]: Vec2, axis: Axis): void => {
    const top = context.ceilingHeight;
    const rim = 0.03;
    const strip = (x0: number, z0: number, x1: number, z1: number) =>
        context.mesh.box('metalPaint', [x0, top - 0.012, z0], [x1, top, z1], ['top']);
    strip(x - halfX - rim, z - halfZ - rim, x + halfX + rim, z - halfZ);
    strip(x - halfX - rim, z + halfZ, x + halfX + rim, z + halfZ + rim);
    strip(x - halfX - rim, z - halfZ, x - halfX, z + halfZ);
    strip(x + halfX, z - halfZ, x + halfX + rim, z + halfZ);
    const [barX, barZ] = axis === 'x' ? [halfX, 0.006] : [0.006, halfZ];
    context.mesh.box('metalPaint', [x - barX, top - 0.014, z - barZ], [x + barX, top - 0.004, z + barZ], ['top']);
};

/** How far a troffer and its rim run either way along its long side. */
export const trofferReach = 0.63;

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
    addTrofferTrim(context, [x, z], [halfX, halfZ], axis);
    if (state !== 'dead') {
        context.addLight([x, y - 0.3, z], { ...fixtureLights.troffer, behavior: behaviorOf(state) });
    }
};

/** How far a tube light's housing runs either way along it. */
export const tubeReach = 0.67;

/** A surface-mounted fluorescent tube in a steel housing. */
export const addTubeLight = (context: ChunkContext, [x, z]: Vec2, axis: Axis, state: FixtureState = 'lit'): void => {
    const top = context.ceilingHeight;
    const { mesh } = context;
    const along = (offset: number, across = 0, y = 0): Vec3 =>
        axis === 'x' ? [x + offset, y, z + across] : [x + across, y, z + offset];
    const [halfX, halfZ] = axis === 'x' ? [0.65, 0.08] : [0.08, 0.65];
    mesh.roundedBox('metalPaint', [x - halfX, top - 0.07, z - halfZ], [x + halfX, top + 0.02, z + halfZ], 0.02);
    for (const end of [-0.64, 0.64]) {
        const [a, b] = [along(end - 0.025, -0.045, top - 0.13), along(end + 0.025, 0.045, top - 0.07)];
        mesh.box('plasticWhite', a, b, ['top']);
    }
    const slot = emissiveSlot(state, 'tube');
    for (const across of [-0.03, 0.03])
        mesh.tube(slot, along(-0.6, across, top - 0.1), along(0.6, across, top - 0.1), 0.016, 8);
    if (state !== 'dead') {
        context.addLight([x, top - 0.4, z], { ...fixtureLights.tube, behavior: behaviorOf(state) });
    }
};

/** A glowing opal globe hanging on a rod. */
export const addPendant = (context: ChunkContext, [x, z]: Vec2, globeHeight: number): void => {
    const radius = 0.3;
    const { mesh } = context;
    const top = context.ceilingHeight;
    mesh.lathe(
        'metalDark',
        [x, top - 0.06, z],
        [
            [0, 0],
            [0.04, 0],
            [0.1, 0.03],
            [0.11, 0.06],
            [0, 0.06],
        ],
        16,
    );
    mesh.tube('metalDark', [x, globeHeight + radius + 0.12, z], [x, top - 0.06, z], 0.012, 6);
    mesh.lathe(
        'metalDark',
        [x, globeHeight + radius - 0.06, z],
        [
            [0.09, 0],
            [0.1, 0.02],
            [0.09, 0.08],
            [0.05, 0.12],
            [0.02, 0.18],
            [0, 0.19],
        ],
        16,
    );
    mesh.sphere('globe', [x, globeHeight, z], radius, 24);
    context.addLight([x, globeHeight - 0.2, z], { ...fixtureLights.pendant, behavior: steadyLight });
};

/** The builder for a kind of ceiling fixture. */
export const ceilingFixture = (kind: 'troffer' | 'tube') => (kind === 'troffer' ? addTroffer : addTubeLight);

export type BulbOptions = {
    material?: MaterialKey;
    candela?: number;
    state?: FixtureState;
    /** Hangs the bulb from a cable up to this height; without it the bulb is fixed where it is. */
    cableTop?: number;
};

/** A bare bulb in a wire cage, hanging on a cable or fixed to a wall: the light of stairwells and shafts. */
export const addBareBulb = (context: ChunkContext, [x, y, z]: Vec3, options: BulbOptions = {}): void => {
    const state = options.state ?? 'lit';
    const material = options.material ?? 'bulbWarm';
    if (options.cableTop !== undefined)
        context.mesh.tube('metalDark', [x, y + 0.12, z], [x, options.cableTop, z], 0.008, 4);
    context.mesh.cylinder('metalDark', [x, z], 0.05, [y + 0.08, y + 0.14], { segments: 8 });
    for (let rib = 0; rib < 4; rib++) {
        const angle = (rib / 4) * Math.PI * 2;
        const [dx, dz] = [Math.cos(angle) * 0.075, Math.sin(angle) * 0.075];
        context.mesh.tube('metalDark', [x + dx * 0.6, y + 0.09, z + dz * 0.6], [x + dx, y - 0.04, z + dz], 0.005, 3);
        context.mesh.tube('metalDark', [x + dx, y - 0.04, z + dz], [x, y - 0.12, z], 0.005, 3);
    }
    if (state === 'dead') {
        context.mesh.sphere('glass', [x, y - 0.02, z], 0.045, 8);
        return;
    }
    addGlow(
        context,
        material,
        { behavior: behaviorOf(state), lightPosition: [x, y - 0.2, z], candela: options.candela ?? 6 },
        (slot) => context.mesh.sphere(slot, [x, y - 0.02, z], 0.045, 8),
    );
};
