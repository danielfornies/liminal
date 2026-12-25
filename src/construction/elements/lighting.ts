import { Color } from 'three';
import { type LampLook, lampsOf } from '../../design/lampLooks';
import { type MaterialKey, materialCatalog } from '../../materials/materialCatalog';
import type { MaterialSpec } from '../../materials/materialSpec';
import type { Axis, Vec2, Vec3 } from '../../types/geometry';
import { type LightBehavior, steadyLight } from '../../types/lights';
import type { LightFixture } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import type { SlotInput } from '../MeshBatcher';
import { band } from './fixings';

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
    addTrofferLens(context, [x, z], [halfX, halfZ], axis);
};

/** The louvre bars across a troffer's lens, and the spring clips that hold its rim at the corners. */
const addTrofferLens = (context: ChunkContext, [x, z]: Vec2, [halfX, halfZ]: Vec2, axis: Axis): void => {
    const { mesh } = context;
    const top = context.ceilingHeight;
    const [long, short] = axis === 'x' ? [halfX, halfZ] : [halfZ, halfX];
    for (const along of [-0.5, -0.25, 0.25, 0.5]) {
        const [barX, barZ] = axis === 'x' ? [0.004, short] : [short, 0.004];
        const [cx, cz] = axis === 'x' ? [x + along * long * 2 * 0.98, z] : [x, z + along * long * 2 * 0.98];
        mesh.box('metalPaint', [cx - barX, top - 0.012, cz - barZ], [cx + barX, top - 0.004, cz + barZ], ['top']);
    }
    const rim = 0.03;
    for (const [dx, dz] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
    ]) {
        const [cx, cz] = [x + dx * (halfX + rim / 2), z + dz * (halfZ + rim / 2)];
        mesh.box('metalDark', [cx - 0.012, top - 0.017, cz - 0.012], [cx + 0.012, top - 0.012, cz + 0.012], ['top']);
    }
};

/** How far a troffer and its rim run either way along its long side. */
export const trofferReach = 0.63;

/** The bare panel of a troffer, for one too far off for its rim and louvres, or its own light, to be told. */
export const addTrofferPanel = (context: ChunkContext, [x, z]: Vec2, axis: Axis, state: FixtureState = 'lit'): void => {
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
};

/** A recessed 0.6 × 1.2 m fluorescent panel, its long side along `axis`. */
export const addTroffer = (context: ChunkContext, at: Vec2, axis: Axis, state: FixtureState = 'lit'): void => {
    addTrofferPanel(context, at, axis, state);
    addTrofferTrim(context, at, axis === 'x' ? [0.6, 0.3] : [0.3, 0.6], axis);
    if (state === 'dead') return;

    const light = { ...fixtureLights.troffer, behavior: behaviorOf(state) };
    context.addLight([at[0], context.ceilingHeight - 0.304, at[1]], light);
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
    for (const side of [-1, 1])
        mesh.box('metalPaint', along(-0.64, side * 0.08, top - 0.07), along(0.64, side * 0.1, top - 0.062), ['top']);
    for (const at of [-0.3, 0.3])
        mesh.box('chrome', along(at - 0.008, -0.045, top - 0.108), along(at + 0.008, 0.045, top - 0.1), ['top']);
    const slot = emissiveSlot(state, 'tube');
    for (const across of [-0.03, 0.03])
        mesh.tube(slot, along(-0.6, across, top - 0.1), along(0.6, across, top - 0.1), 0.016, 8);
    if (state !== 'dead') {
        context.addLight([x, top - 0.4, z], { ...fixtureLights.tube, behavior: behaviorOf(state) });
    }
};

/**
 * The fittings a lamp hangs in: a bulb in a wire `cage`; an opal `globe` under a cap; an `enamel` shade; a
 * `lantern` of glass between corner posts under a roof; a fabric or cast `drum` with a diffuser beneath; a
 * glowing `rod` between two caps; a `halo`, a ring of light hung on three wires; and a `slatted` box of
 * wooden slats round the light. Each zone hangs its own (`design/lampLooks.ts`).
 */
export type LampFitting = 'cage' | 'globe' | 'enamel' | 'lantern' | 'drum' | 'rod' | 'halo' | 'slatted';

type FittingDrawing = { center: Vec3; size: number; frame: MaterialKey; lit: SlotInput };

/** A bulb in a wire cage under a collar. */
const addCage = (context: ChunkContext, { center: [x, y, z], size, frame, lit }: FittingDrawing): number => {
    const cage = size * 0.83;
    context.mesh.cylinder(frame, [x, z], size * 0.55, [y + size * 0.9, y + size * 1.55], { segments: 8 });
    for (let rib = 0; rib < 4; rib++) {
        const angle = (rib / 4) * Math.PI * 2;
        const [dx, dz] = [Math.cos(angle) * cage, Math.sin(angle) * cage];
        const waist = y - size * 0.45;
        context.mesh.tube(frame, [x + dx * 0.6, y + size, z + dz * 0.6], [x + dx, waist, z + dz], size * 0.055, 3);
        context.mesh.tube(frame, [x + dx, waist, z + dz], [x, y - size * 1.33, z], size * 0.055, 3);
    }
    context.mesh.sphere(lit, [x, y - size * 0.22, z], size * 0.5, 8);
    const waist = y - size * 0.45;
    band(context.mesh, frame, [x, waist, z], cage, size * 0.06);
    band(context.mesh, frame, [x, y + size * 0.95, z], size * 0.56, size * 0.1);
    context.mesh.cylinder(frame, [x, z], size * 0.3, [y + size * 1.55, y + size * 1.68], { segments: 6 });
    return y + size * 1.68;
};

/** An opal globe under a turned cap. */
const addGlobe = (context: ChunkContext, { center: [x, y, z], size, frame, lit }: FittingDrawing): number => {
    const cap: Vec2[] = [
        [0.3, 0],
        [0.34, 0.06],
        [0.3, 0.26],
        [0.12, 0.36],
        [0, 0.37],
    ];
    context.mesh.lathe(
        frame,
        [x, y + size * 0.85, z],
        cap.map(([radius, height]): Vec2 => [radius * size, height * size]),
        16,
    );
    context.mesh.sphere(lit, [x, y, z], size, 20);
    band(context.mesh, frame, [x, y + size * 0.88, z], size * 0.35, size * 0.08);
    context.mesh.cylinder(frame, [x, z], size * 0.1, [y + size * 1.22, y + size * 1.3], { segments: 8 });
    return y + size * 1.3;
};

/** A cone of enamel over the light, its inside showing from below. */
const addEnamelShade = (context: ChunkContext, { center: [x, y, z], size, frame, lit }: FittingDrawing): number => {
    const outline: Vec2[] = [
        [1.3, 0],
        [1.25, 0.1],
        [0.9, 0.45],
        [0.45, 0.8],
        [0.25, 1],
        [0.12, 1.15],
        [0, 1.2],
    ];
    const base: Vec3 = [x, y - size * 0.25, z];
    const outer = outline.map(([radius, height]): Vec2 => [radius * size, height * size]);
    context.mesh.lathe(frame, base, outer, 16);
    context.mesh.lathe(
        'enamelCream',
        base,
        outer.map(([radius, height]): Vec2 => [radius * 0.97, height - 0.01]).reverse(),
        16,
    );
    context.mesh.sphere(lit, [x, y, z], size * 0.45, 10);
    band(context.mesh, frame, [x, base[1] + size * 0.02, z], size * 1.31, size * 0.08);
    context.mesh.cylinder(frame, [x, z], size * 0.14, [y + size * 0.95, y + size * 1.1], { segments: 8 });
    context.mesh.cylinder(frame, [x, z], size * 0.09, [y + size * 1.1, y + size * 1.16], { segments: 8 });
    return y + size * 1.16;
};

/** A lantern: glass lit from within between four corner posts, on a plate, under an eight-sided roof. */
const addLantern = (context: ChunkContext, { center: [x, y, z], size, frame, lit }: FittingDrawing): number => {
    const { mesh } = context;
    const [half, low, high] = [size * 0.45, y - size * 0.7, y + size * 0.7];
    mesh.box(lit, [x - half, low, z - half], [x + half, high, z + half]);
    mesh.box(frame, [x - size * 0.55, y - size * 0.85, z - size * 0.55], [x + size * 0.55, low, z + size * 0.55]);
    const post = size * 0.06;
    for (const [dx, dz] of [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
    ]) {
        const [px, pz] = [x + dx * half, z + dz * half];
        mesh.box(frame, [px - post, low, pz - post], [px + post, high + size * 0.1, pz + post]);
    }
    mesh.lathe(
        frame,
        [x, high + size * 0.1, z],
        [
            [size * 0.8, 0],
            [size * 0.12, size * 0.55],
            [0, size * 0.6],
        ],
        8,
    );
    mesh.sphere(frame, [x, high + size * 0.75, z], size * 0.1, 6);
    const bar = size * 0.025;
    mesh.box(frame, [x - half - bar, y - bar, z - half - bar], [x + half + bar, y + bar, z + half + bar]);
    for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
    ])
        mesh.box(
            frame,
            [x + dx * (half + bar) - bar * (1 - Math.abs(dx)), low, z + dz * (half + bar) - bar * (1 - Math.abs(dz))],
            [x + dx * (half - bar) + bar * (1 - Math.abs(dx)), high, z + dz * (half - bar) + bar * (1 - Math.abs(dz))],
        );
    mesh.tube(frame, [x, high + size * 0.85, z], [x, high + size * 1.05, z], size * 0.03, 4, true);
    return high + size * 1.05;
};

/** A drum of fabric or cast stuff, a diffuser across its foot lit by what is inside. */
const addDrum = (context: ChunkContext, { center: [x, y, z], size, frame, lit }: FittingDrawing): number => {
    const { mesh } = context;
    const [radius, low, high] = [size * 1.1, y - size * 0.45, y + size * 0.45];
    mesh.ring(frame, [x, z], radius, [low, high], 'outward');
    mesh.ring(frame, [x, z], radius - 0.005, [low, high], 'inward');
    mesh.disc(frame, [x, z], [0, radius], high, 'up');
    mesh.disc(lit, [x, z], [0, radius - 0.01], y - size * 0.3, 'down');
    band(context.mesh, frame, [x, low, z], radius + 0.002, size * 0.08);
    band(context.mesh, frame, [x, high, z], radius + 0.002, size * 0.06);
    mesh.cylinder(frame, [x, z], size * 0.16, [high, high + size * 0.12], { segments: 8 });
    return high + size * 0.12;
};

/** A rod of light standing between two caps. */
const addRod = (context: ChunkContext, { center: [x, y, z], size, frame, lit }: FittingDrawing): number => {
    const { mesh } = context;
    const half = size * 1.5;
    mesh.cylinder(lit, [x, z], size * 0.2, [y - half, y + half], { segments: 10 });
    mesh.cylinder(frame, [x, z], size * 0.28, [y + half, y + half + size * 0.15], { segments: 10 });
    mesh.cylinder(frame, [x, z], size * 0.28, [y - half - size * 0.15, y - half], { segments: 10 });
    mesh.cylinder(frame, [x, z], size * 0.34, [y + half + size * 0.15, y + half + size * 0.2], { segments: 10 });
    mesh.cylinder(frame, [x, z], size * 0.34, [y - half - size * 0.2, y - half - size * 0.15], { segments: 10 });
    mesh.cylinder(frame, [x, z], size * 0.1, [y - half - size * 0.3, y - half - size * 0.2], { segments: 6 });
    return y + half + size * 0.4;
};

/** A ring of light lying level, hung on three wires that meet above its middle. */
const addHalo = (context: ChunkContext, { center: [x, y, z], size, frame, lit }: FittingDrawing): number => {
    const radius = size * 1.6;
    context.mesh.torus(lit, [x, y, z], radius, size * 0.1, { axis: 'y' });
    const apex: Vec3 = [x, y + radius, z];
    for (let wire = 0; wire < 3; wire++) {
        const angle = (wire / 3) * Math.PI * 2;
        const joint: Vec3 = [x + Math.cos(angle) * radius, y, z + Math.sin(angle) * radius];
        context.mesh.tube(frame, joint, apex, 0.006, 3);
        context.mesh.cylinder(frame, [joint[0], joint[2]], size * 0.07, [y + size * 0.08, y + size * 0.2], {
            segments: 6,
        });
    }
    context.mesh.sphere(frame, apex, size * 0.1, 6);
    return apex[1] + size * 0.1;
};

/** A box of wooden slats round the light, as a sauna hangs it, under a lid. */
const addSlattedShade = (context: ChunkContext, { center: [x, y, z], size, frame, lit }: FittingDrawing): number => {
    const { mesh } = context;
    const [low, high] = [y - size * 0.75, y + size * 0.75];
    mesh.box(
        lit,
        [x - size * 0.45, y - size * 0.6, z - size * 0.45],
        [x + size * 0.45, y + size * 0.6, z + size * 0.45],
    );
    const [out, width, depth] = [size * 0.6, size * 0.06, size * 0.03];
    for (const across of [-0.4, 0, 0.4]) {
        const along = across * size;
        for (const [cx, cz, wide] of [
            [x + along, z + out, 'x'],
            [x + along, z - out, 'x'],
            [x + out, z + along, 'z'],
            [x - out, z + along, 'z'],
        ] as const) {
            const [hx, hz] = wide === 'x' ? [width, depth] : [depth, width];
            mesh.box(frame, [cx - hx, low, cz - hz], [cx + hx, high, cz + hz]);
        }
    }
    mesh.box(frame, [x - size * 0.68, high, z - size * 0.68], [x + size * 0.68, high + size * 0.1, z + size * 0.68]);
    mesh.box(frame, [x - size * 0.68, low - size * 0.08, z - size * 0.68], [x + size * 0.68, low, z + size * 0.68]);
    for (const [dx, dz] of [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
    ])
        mesh.box(
            frame,
            [x + dx * out - size * 0.05, low, z + dz * out - size * 0.05],
            [x + dx * out + size * 0.05, high, z + dz * out + size * 0.05],
        );
    mesh.cylinder(frame, [x, z], size * 0.14, [high + size * 0.1, high + size * 0.2], { segments: 8 });
    return high + size * 0.2;
};

const fittingDrawers = {
    cage: addCage,
    globe: addGlobe,
    enamel: addEnamelShade,
    lantern: addLantern,
    drum: addDrum,
    rod: addRod,
    halo: addHalo,
    slatted: addSlattedShade,
} as const satisfies Record<LampFitting, (context: ChunkContext, drawing: FittingDrawing) => number>;

/**
 * A lamp's fitting round its light at `center`, about `size` in radius, its lit part drawn with `lit`.
 * Returns the height of its top, where the cable it hangs from meets it.
 */
const addFitting = (context: ChunkContext, look: LampLook, center: Vec3, size: number, lit: SlotInput): number =>
    fittingDrawers[look.fitting](context, { center, size, frame: look.frame, lit });

/**
 * A pendant hung from the ceiling to `globeHeight`, in its zone's fitting: an opal globe in the baths, a
 * lantern in the grand halls, a ring of light in the megastructure. It swings a little from its ceiling rose.
 */
export const addPendant = (context: ChunkContext, [x, z]: Vec2, globeHeight: number): void => {
    const look = lampsOf(context.info.record.zone).pendant;
    const top = context.ceilingHeight;
    const { mesh } = context;
    const hook = top - 0.06;
    mesh.lathe(
        look.frame,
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
    mesh.lathe(
        look.frame,
        [x, top - 0.1, z],
        [
            [0, 0],
            [0.03, 0],
            [0.045, 0.02],
            [0.035, 0.04],
            [0.028, 0.044],
            [0.0, 0.044],
        ],
        10,
    );
    const glow = look.glow ?? 'globe';
    const color = look.glow ? glowColorOf(look.glow) : fixtureLights.pendant.color;
    context.hanging({ pivot: [x, hook, z], length: hook - globeHeight }, () => {
        const reach = addFitting(context, look, [x, globeHeight, z], 0.3, glow);
        mesh.tube('metalDark', [x, reach, z], [x, hook, z], 0.012, 6);
        context.addLight([x, globeHeight - 0.2, z], {
            color,
            candela: fixtureLights.pendant.candela,
            behavior: steadyLight,
        });
    });
};

/** The builder for a kind of ceiling fixture. */
export const ceilingFixture = (kind: 'troffer' | 'tube') => (kind === 'troffer' ? addTroffer : addTubeLight);

export type BulbOptions = {
    material?: MaterialKey;
    candela?: number;
    state?: FixtureState;
    /**
     * Hangs the bulb from a cable up to this height, swinging in the wind; without it the bulb is fixed where
     * it is.
     */
    cableTop?: number;
};

/**
 * A small lamp on a cable or fixed where it is, in its zone's fitting: the light of stairwells, balconies
 * and passages, a caged bulb in the back-of-house and a little lantern in the palace.
 */
export const addBulb = (context: ChunkContext, [x, y, z]: Vec3, options: BulbOptions = {}): void => {
    const state = options.state ?? 'lit';
    const look = lampsOf(context.info.record.zone).bulb;
    const material = options.material ?? look.glow ?? 'bulbWarm';
    const draw = (lit: SlotInput) => {
        const reach = addFitting(context, look, [x, y, z], 0.09, lit);
        if (options.cableTop !== undefined && options.cableTop > reach)
            context.mesh.tube('metalDark', [x, reach, z], [x, options.cableTop, z], 0.008, 4);
    };
    const light = () => {
        if (state === 'dead') {
            draw('glass');
            return;
        }
        addGlow(
            context,
            material,
            { behavior: behaviorOf(state), lightPosition: [x, y - 0.2, z], candela: options.candela ?? 6 },
            draw,
        );
    };
    const { cableTop } = options;
    if (cableTop === undefined) light();
    else context.hanging({ pivot: [x, cableTop, z], length: cableTop - y }, light);
};
