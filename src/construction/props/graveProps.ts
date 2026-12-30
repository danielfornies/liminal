import type { MaterialKey } from '../../materials/materialCatalog';
import { hashUnit, type SeededRandom } from '../../shared/random';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { raisedFrame, stud } from '../elements/fixings';
import { addGlow } from '../elements/lighting';
import { addLeafClump, addLimb, addLump } from '../elements/nature';
import { addPaintedDoor, addPropDoor, doorwayOnFace, type PaintedDoorway } from '../elements/paintedDoors';
import type { MeshBatcher } from '../MeshBatcher';
import { drawCandle } from './catacombProps';
import { addStatue } from './sculptureProps';

/** What a mat of moss weighs in a room, whatever it is drawn with. */
const mossWeight = 30;

/** Moss grown over stone lying level at `center`, as wide and thick as `reach`: a low mat with a ragged edge, no two alike. */
const drawMossMat = (mesh: MeshBatcher, [x, y, z]: Vec3, [wide, thick, deep]: Vec3): void => {
    const sides = 13;
    const rim = Array.from({ length: sides }, (_, side) => {
        const turn = (side / sides) * Math.PI * 2;
        const ragged = 0.62 + hashUnit(Math.round(x * 1000), Math.round(z * 1000), side) * 0.5;
        return [Math.cos(turn) * ragged, Math.sin(turn) * ragged] as const;
    });
    const at = (side: number, share: number, height: number): Vec3 => {
        const [across, along] = rim[side % sides];
        return [x + across * wide * share, y + thick * height, z + along * deep * share];
    };
    const leaning = (side: number): Vec3 => {
        const [across, along] = rim[side % sides];
        return [across * 0.6, 0.8, along * 0.6];
    };
    mesh.weighing(mossWeight, () => {
        for (let side = 0; side < sides; side++) {
            const [inner, outer] = [at(side, 0.7, 0.8), at(side, 1, 0)];
            const [nextInner, nextOuter] = [at(side + 1, 0.7, 0.8), at(side + 1, 1, 0)];
            const [here, next] = [leaning(side), leaning(side + 1)];
            mesh.smoothQuad('moss', [inner, outer, nextOuter, nextInner], [[0, 1, 0], here, next, [0, 1, 0]]);
            mesh.triangle('moss', [[x, y + thick, z], inner, nextInner], [0, 1, 0]);
        }
    });
};

/** The shapes the tops of headstones were cut in, each in its age. */
export type StoneShape = 'round' | 'gothic' | 'shoulder' | 'square' | 'cross' | 'slab';

/** The outline of a headstone `width` across and `height` tall, in (across, up), drawn in one piece. */
const stoneOutline = (shape: StoneShape, width: number, height: number): Vec2[] => {
    const half = width / 2;
    switch (shape) {
        case 'round': {
            const arc = Array.from({ length: 9 }, (_, step): Vec2 => {
                const angle = (step / 8) * Math.PI;
                return [Math.cos(angle) * half, height - half + Math.sin(angle) * half];
            });
            return [[-half, 0], [half, 0], ...arc];
        }
        case 'gothic':
            return [
                [-half, 0],
                [half, 0],
                [half, height - width * 0.7],
                [0, height],
                [-half, height - width * 0.7],
            ];
        case 'shoulder':
            return [
                [-half, 0],
                [half, 0],
                [half, height * 0.8],
                [half * 0.45, height * 0.95],
                [0, height],
                [-half * 0.45, height * 0.95],
                [-half, height * 0.8],
            ];
        case 'cross': {
            const [shaft, arm] = [width * 0.14, height * 0.62];
            return [
                [-shaft, 0],
                [shaft, 0],
                [shaft, arm],
                [half, arm],
                [half, arm + width * 0.26],
                [shaft, arm + width * 0.26],
                [shaft, height],
                [-shaft, height],
                [-shaft, arm + width * 0.26],
                [-half, arm + width * 0.26],
                [-half, arm],
                [-shaft, arm],
            ];
        }
        case 'slab':
        case 'square':
            return [
                [-half, 0],
                [half, 0],
                [half, height * 0.96],
                [half * 0.9, height],
                [-half * 0.9, height],
                [-half, height * 0.96],
            ];
    }
};

/** A headstone drawn in the current frame: reading face to +z, its foot sunk a hand into the ground. */
const drawHeadstone = (
    context: ChunkContext,
    shape: StoneShape,
    width: number,
    height: number,
    thickness: number,
): void => {
    const { mesh } = context;
    mesh.box(
        'graveStone',
        [-width / 2 - 0.05, -0.05, -thickness / 2 - 0.05],
        [width / 2 + 0.05, 0.08, thickness / 2 + 0.05],
    );
    // Settled as the ground gave under it, by where it stands, so the room's own stream is left alone.
    const [x, , z] = mesh.toChunk([0, 0, 0]);
    const { worldSeed, coordinates } = context.info;
    const settle = (axis: string) =>
        hashUnit(worldSeed, coordinates.x, coordinates.z, Math.round(x * 100), Math.round(z * 100), axis);
    const pose = { pitch: (settle('pitch') - 0.5) * 0.12, roll: (settle('roll') - 0.5) * 0.08 };
    mesh.withFrame({ position: [0, 0], turns: 0, pose }, () => {
        // The outline is drawn across z and thick along x, so turn a quarter to face the stone to +z.
        mesh.withFrame(
            { position: [0, 0], turns: 3 },
            () => mesh.extrudeSide('graveStone', stoneOutline(shape, width, height), [-thickness / 2, thickness / 2]),
            0.06,
        );
        context.withDetail('epitaph', () => drawEpitaph(context, shape, width, height, thickness / 2));
    });
};

/**
 * What time has left on a headstone's face, `front` out from its middle: lines of lettering worn to broken
 * strokes, and lichen spreading from its top.
 */
const drawEpitaph = (context: ChunkContext, shape: StoneShape, width: number, height: number, front: number) => {
    const { mesh, random } = context;
    const face = front + 0.0015;
    if (shape !== 'cross') {
        const rows = random.integer(2, 5);
        const span = width * 0.32;
        for (let row = 0; row < rows; row++) {
            const y = 0.06 + height * (0.62 - row * 0.09);
            const wide = span * (row === 0 ? 1 : random.range(0.5, 0.9));
            for (let at = -wide; at < wide; ) {
                const word = Math.min(random.range(0.03, 0.09), wide - at);
                if (random.chance(0.8)) mesh.box('inkBlack', [at, y, front], [at + word, y + 0.014, face]);
                at += word + 0.02;
            }
        }
    }
    for (let patch = random.integer(1, 4); patch > 0; patch--)
        mesh.ellipsoid(
            'moss',
            [random.range(-width, width) * 0.35, 0.06 + height * random.range(0.55, 0.9), face],
            [random.range(0.02, 0.06), random.range(0.015, 0.04), 0.003],
            [0, 1, 0],
            0,
            6,
        );
};

type GraveOptions = {
    shape: StoneShape;
    width: number;
    height: number;
    mound: boolean;
    kerb: boolean;
    wreath: boolean;
};

/**
 * A grave: the stone at its head, reading to +z, and the long mound before it, green with moss. A few have a
 * low kerb round them or a wreath gone brown on the stone.
 */
export const addGrave = (context: ChunkContext, placement: PropPlacement, options: GraveOptions): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const { shape, width, height } = options;
        const thickness = shape === 'cross' ? 0.14 : random.range(0.1, 0.16);
        drawHeadstone(context, shape, width, height, thickness);
        if (options.mound)
            context.withDetail('mound', () =>
                addLump(context, 'moss', [0, 0, 1.05], {
                    radii: [0.42, 0.13, 0.98],
                    roughness: 0.15,
                    sag: 0.4,
                    detail: 2,
                }),
            );
        if (options.kerb) {
            for (const x of [-0.5, 0.5]) mesh.box('graveStone', [x - 0.04, 0, 0.3], [x + 0.04, 0.12, 1.95]);
            mesh.box('graveStone', [-0.5, 0, 1.91], [0.5, 0.12, 1.99]);
        }
        if (options.wreath) {
            mesh.torus('deadwood', [0, 0.5, thickness / 2 + 0.04], 0.14, 0.025, { axis: 'z' });
            mesh.torus('foliageDark', [0, 0.5, thickness / 2 + 0.05], 0.12, 0.022, { axis: 'z' });
        }
        context.addBoxCollider({ x0: -width / 2, z0: -thickness / 2 - 0.05, x1: width / 2, z1: thickness / 2 + 0.05 });
    });

/** A pale upright stone of a burial ground laid out by the thousand: every one the same, plumb, three lines cut in its face. */
export const addPlainStone = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const [width, height, thickness] = [0.42, 0.9, 0.1];
        // The outline is drawn across z and thick along x, so turn a quarter to face the stone to +z.
        mesh.withFrame({ position: [0, 0], turns: 3 }, () =>
            mesh.extrudeSide('graveMarble', stoneOutline('round', width, height), [-thickness / 2, thickness / 2]),
        );
        const face = thickness / 2;
        for (const [line, half] of [0.1, 0.14, 0.07].entries())
            mesh.box('inkBlack', [-half, 0.6 - line * 0.07, face], [half, 0.62 - line * 0.07, face + 0.001], ['n']);
        context.addBoxCollider({ x0: -width / 2, z0: -0.08, x1: width / 2, z1: 0.08 });
    });

/** A flat ledger slab over a grave, its lettering worn away, lichen across it. */
export const addLedgerSlab = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.roundedBox('graveStone', [-0.45, 0, -0.1], [0.45, 0.14, 1.9], 0.02, 1);
        mesh.roundedBox('graveStone', [-0.4, 0.14, 0], [0.4, 0.2, 1.8], 0.02, 1);
        drawMossMat(mesh, [random.range(-0.2, 0.2), 0.2, random.range(0.3, 1.5)], [0.2, 0.025, 0.28]);
        context.addBoxCollider({ x0: -0.45, z0: -0.1, x1: 0.45, z1: 1.9 });
    });

/** A great cross on a stepped plinth, a family's monument, taller than a man. */
export const addCrossMonument = (context: ChunkContext, placement: PropPlacement, height = 2.6): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        for (const [reach, top] of [
            [0.8, 0.18],
            [0.6, 0.4],
            [0.4, 0.62],
        ] as const)
            mesh.box('graveStone', [-reach, 0, -reach], [reach, top, reach], reach === 0.8 ? [] : ['bottom']);
        mesh.withFrame(
            { position: [0, 0], turns: 3 },
            () => mesh.extrudeSide('graveStone', stoneOutline('cross', 1.1, height), [-0.16, 0.16]),
            0.62,
        );
        context.addBoxCollider({ x0: -0.8, z0: -0.8, x1: 0.8, z1: 0.8 });
    });

/** An obelisk on a plinth, tapering to a point, for a family that wished to be remembered. */
export const addObelisk = (context: ChunkContext, placement: PropPlacement, height = 3): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.box('graveStone', [-0.55, 0, -0.55], [0.55, 0.35, 0.55]);
        mesh.box('graveStone', [-0.42, 0.35, -0.42], [0.42, 0.6, 0.42], ['bottom']);
        mesh.cylinder('graveStone', [0, 0], 0.34, [0.6, height - 0.3], { segments: 4, topRadius: 0.16 });
        mesh.cylinder('graveStone', [0, 0], 0.16, [height - 0.3, height], { segments: 4, topRadius: 0.0 });
        context.addBoxCollider({ x0: -0.55, z0: -0.55, x1: 0.55, z1: 0.55 });
    });

/** A stone urn on a column, draped with a cloth of carved stone. */
export const addGraveUrn = (context: ChunkContext, placement: PropPlacement, height = 1.3): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.box('graveStone', [-0.3, 0, -0.3], [0.3, 0.16, 0.3]);
        mesh.cylinder('graveStone', [0, 0], 0.17, [0.16, height - 0.55], { segments: 8 });
        mesh.lathe(
            'graveMarble',
            [0, height - 0.55, 0],
            [
                [0.01, 0],
                [0.16, 0.02],
                [0.2, 0.16],
                [0.24, 0.3],
                [0.2, 0.44],
                [0.14, 0.5],
                [0.18, 0.55],
                [0.01, 0.55],
            ],
            10,
        );
        context.addCircleCollider([0, 0], 0.32);
        context.withDetail('urn', () => {
            mesh.box('graveStone', [-0.24, 0.16, -0.24], [0.24, 0.22, 0.24]);
            mesh.cylinder('graveStone', [0, 0], 0.21, [height - 0.61, height - 0.55], { segments: 12 });
            mesh.cylinder('graveStone', [0, 0], 0.2, [0.22, 0.27], { segments: 12 });
            mesh.cylinder('graveMarble', [0, 0], 0.252, [height - 0.27, height - 0.24], { segments: 14 });
            mesh.lathe(
                'graveMarble',
                [0, height, 0],
                [
                    [0.17, 0],
                    [0.1, 0.05],
                    [0.03, 0.09],
                    [0.055, 0.14],
                    [0.03, 0.2],
                    [0, 0.25],
                ],
                10,
            );
        });
    });

/** A weeping figure on a plinth, face hidden in its hands or head bowed, wings folded down its back. */
export const addGraveAngel = (context: ChunkContext, placement: PropPlacement, scale = 1.25): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const plinthHeight = random.range(0.7, 1.1);
        addStatue(
            context,
            { position: [0, 0], turns: 0 },
            {
                pose: random.pick(['coveringEyes', 'mourning', 'praying', 'kneeling'] as const),
                material: 'graveMarble',
                plinth: 'graveStone',
                plinthHeight,
                scale,
                manner: 'winged',
            },
        );
        // A bough of it has come off the plinth now and then, and green runs from the eyes.
        drawMossMat(mesh, [0, plinthHeight, 0.38], [0.25, 0.05, 0.12]);
    });

/** A rail of iron bars along `from`–`to` on the floor of the chunk, spear-tipped, stopping a body at its line. */
export const addIronFence = (context: ChunkContext, from: Vec2, to: Vec2, height = 1.15): void => {
    const { mesh, random } = context;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (length < 0.3) return;

    const [ux, uz] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
    const bars = Math.max(2, Math.round(length / 0.16));
    const ground = (at: Vec2) => context.groundHeight(at);
    for (let bar = 0; bar <= bars; bar++) {
        const at: Vec2 = [from[0] + (ux * (length * bar)) / bars, from[1] + (uz * (length * bar)) / bars];
        const base = ground(at) - 0.05;
        const top = base + height + (bar % 4 === 0 ? 0.12 : 0);
        mesh.tube('metalDark', [at[0], base, at[1]], [at[0], top, at[1]], bar % 4 === 0 ? 0.02 : 0.011, 4);
        mesh.taperedTube('metalDark', [at[0], top, at[1]], [at[0], top + 0.1, at[1]], [0.018, 0], 4);
    }
    for (const rail of [0.2, height - 0.15])
        mesh.tube(
            'metalDark',
            [from[0], ground(from) + rail, from[1]],
            [to[0], ground(to) + rail + (random.chance(0.1) ? -0.04 : 0), to[1]],
            0.016,
            4,
        );
    context.addSegmentCollider(from, to, 0.05);
};

/**
 * The growth of a clipped yew: small tufts over the whole of its smooth body, whose radius at each height
 * `girth` tells, so its outline is leaves and no longer a turned cone.
 */
const drawYewGrowth = (context: ChunkContext, height: number, girth: (y: number) => number): void => {
    const rings = Math.max(4, Math.round(height / 0.36));
    for (let ring = 0; ring < rings; ring++) {
        const y = 0.16 + ((ring + 0.3) / rings) * (height - 0.25);
        const reach = girth(y);
        const tufts = Math.max(1, Math.round(reach * 9));
        for (let tuft = 0; tuft < tufts; tuft++) {
            const angle = ((tuft + (ring % 2) / 2) / tufts) * Math.PI * 2 + context.random.range(-0.2, 0.2);
            const size = 0.1 + reach * 0.26;
            const out = Math.max(0, reach - size * 0.55);
            addLeafClump(
                context,
                'yewHedge',
                [Math.cos(angle) * out, y, Math.sin(angle) * out],
                { radii: [size, size * 1.1, size] },
                [0, y - 0.1, 0],
            );
        }
    }
};

/** A clipped yew, dark and dense, in a cone or a stack of rounds, or left to grow into a great shaggy heap. */
export const addYew = (
    context: ChunkContext,
    placement: PropPlacement,
    options: { height: number; kind: 'cone' | 'stacked' | 'ancient' },
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const { height } = options;
        const foot = context.lowestGround(0.6);
        if (options.kind === 'cone') {
            mesh.lathe(
                'yewHedge',
                [0, foot, 0],
                [
                    [0.01, 0.05],
                    [0.62, 0.1],
                    [0.55, height * 0.35],
                    [0.38, height * 0.65],
                    [0.16, height * 0.9],
                    [0.01, height],
                ],
                10,
            );
            context.withDetail(
                'yew growth',
                () => drawYewGrowth(context, height, (y) => 0.64 * Math.max(0.12, 1 - (y / height) ** 1.5)),
                true,
            );
            context.addCircleCollider([0, 0], 0.5);
            return;
        }
        if (options.kind === 'stacked') {
            const tiers = 3;
            for (let tier = 0; tier < tiers; tier++) {
                const [y0, y1] = [(tier * height) / tiers, ((tier + 1) * height) / tiers];
                const radius = 0.62 - tier * 0.14;
                mesh.lathe(
                    'yewHedge',
                    [0, foot + y0, 0],
                    [
                        [0.01, 0.0],
                        [radius, 0.06],
                        [radius + 0.05, (y1 - y0) * 0.5],
                        [radius * 0.6, y1 - y0 - 0.05],
                        [0.01, y1 - y0],
                    ],
                    10,
                );
            }
            context.withDetail(
                'yew growth',
                () =>
                    drawYewGrowth(context, height, (y) => {
                        const tier = Math.min(tiers - 1, Math.floor((y / height) * tiers));
                        const up = (y / height) * tiers - tier;
                        return (0.67 - tier * 0.14) * (0.55 + 0.45 * Math.sin(Math.min(1, up * 1.1) * Math.PI));
                    }),
                true,
            );
            context.addCircleCollider([0, 0], 0.55);
            return;
        }
        // An ancient yew: a fluted, hollow trunk and a few broad low masses of leaf.
        const girth = random.range(0.4, 0.55);
        addLimb(
            context,
            'bark',
            [
                [0, context.lowestGround(girth * 1.5), 0],
                [0.05, height * 0.25, 0.03],
                [-0.05, height * 0.55, -0.02],
                [0, height * 0.75, 0],
            ],
            { radii: [girth, girth * 0.55], gnarl: 0.3, flare: 0.5, sides: 9, rings: 6, caps: { end: true } },
        );
        for (let mass = 0; mass < 3; mass++) {
            const angle = (mass / 3) * Math.PI * 2 + random.range(0, 1);
            const at: Vec3 = [Math.cos(angle) * 0.9, height * (0.5 + mass * 0.12), Math.sin(angle) * 0.9];
            addLeafClump(context, 'foliageDark', at, { radii: [1.3, 0.85, 1.3], roughness: 0.2, facets: 0 }, [
                0,
                height * 0.5,
                0,
            ]);
        }
        context.addCircleCollider([0, 0], girth + 0.1);
    });

/** An iron post with a glass lantern hung from a crook, a candle burning in it if it is lit. */
export const addGraveLantern = (context: ChunkContext, placement: PropPlacement, lit: boolean): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.taperedTube('metalDark', [0, 0, 0], [0, 2.2, 0], [0.05, 0.028], 6);
        mesh.torus('metalDark', [0.2, 2.1, 0], 0.2, 0.012, { axis: 'z', arc: Math.PI });
        mesh.tube('metalDark', [0, 2.2, 0], [0.4, 2.2, 0], 0.014, 4);
        mesh.cylinder('metalDark', [0.4, 0], 0.07, [1.78, 1.8], { segments: 6 });
        mesh.cylinder('metalDark', [0.4, 0], 0.09, [2.02, 2.1], { segments: 6, topRadius: 0.02 });
        if (!lit) {
            mesh.cylinder('glass', [0.4, 0], 0.06, [1.8, 2.02], { segments: 6 });
        } else {
            addGlow(
                context,
                'lanternGlow',
                { behavior: { kind: 'flicker' }, lightPosition: [0.4, 1.9, 0], candela: 6 },
                (slot) => mesh.cylinder(slot, [0.4, 0], 0.05, [1.82, 2.0], { segments: 6 }),
            );
        }
        context.addCircleCollider([0, 0], 0.1);
    });

/** A timber lych-gate, the path running through it along z: posts, a bench either side, and a pitched roof of slate. */
export const addLychGate = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const [half, deep, eaves, rise] = [1.55, 1.3, 2.6, 1.05];
        for (const x of [-half, half]) {
            for (const z of [-deep, deep]) {
                mesh.roundedBox('oakBeam', [x - 0.09, 0, z - 0.09], [x + 0.09, eaves, z + 0.09], 0.01, 1);
                context.addCircleCollider([x, z], 0.14);
            }
            mesh.box('oakBeam', [x - 0.08, eaves - 0.5, -deep], [x + 0.08, eaves - 0.42, deep]);
            mesh.box(
                'oakBeam',
                [x - 0.3 * Math.sign(x), 0.42, -deep + 0.3],
                [x - 0.03 * Math.sign(x), 0.48, deep - 0.3],
            );
        }
        for (const z of [-deep, deep]) {
            mesh.box('oakBeam', [-half - 0.1, eaves - 0.12, z - 0.07], [half + 0.1, eaves, z + 0.07]);
            mesh.tube('oakBeam', [-half, eaves, z], [0, eaves + rise, z], 0.06, 5);
            mesh.tube('oakBeam', [half, eaves, z], [0, eaves + rise, z], 0.06, 5);
            mesh.triangle(
                'oakBeam',
                [
                    [-half * 0.85, eaves + 0.05, z],
                    [half * 0.85, eaves + 0.05, z],
                    [0, eaves + rise - 0.1, z],
                ],
                [0, 0, Math.sign(z)],
            );
        }
        const overhang = 0.3;
        for (const side of [-1, 1]) {
            const slope: Vec3 = [-side * rise, half + overhang, 0];
            const length = Math.hypot(slope[0], slope[1]);
            const normal: Vec3 = [(side * (half + overhang)) / length, rise / length, 0];
            mesh.quad(
                'slate',
                [
                    [side * (half + overhang), eaves - 0.12, -deep - overhang],
                    [side * (half + overhang), eaves - 0.12, deep + overhang],
                    [0, eaves + rise + 0.04, deep + overhang],
                    [0, eaves + rise + 0.04, -deep - overhang],
                ],
                normal,
            );
            mesh.quad(
                'oakBeam',
                [
                    [side * (half + overhang), eaves - 0.12, -deep - overhang],
                    [side * (half + overhang), eaves - 0.12, deep + overhang],
                    [0, eaves + rise + 0.04, deep + overhang],
                    [0, eaves + rise + 0.04, -deep - overhang],
                ],
                [-normal[0], -normal[1], 0],
            );
        }
        context.withDetail('lych gate', () => {
            for (const x of [-half, half])
                for (const z of [-deep, deep]) {
                    const [inX, inZ] = [-Math.sign(x), -Math.sign(z)];
                    mesh.tube('oakBeam', [x, eaves - 0.75, z], [x + inX * 0.6, eaves - 0.1, z], 0.045, 5);
                    mesh.tube('oakBeam', [x, eaves - 0.95, z], [x, eaves - 0.45, z + inZ * 0.5], 0.04, 5);
                    mesh.box('graveStone', [x - 0.16, 0, z - 0.16], [x + 0.16, 0.14, z + 0.16], ['bottom']);
                }
            for (let rafter = 0; rafter < 5; rafter++) {
                const z = -deep + ((rafter + 0.5) * deep * 2) / 5;
                for (const side of [-1, 1])
                    mesh.tube('oakBeam', [side * (half + 0.2), eaves - 0.12, z], [0, eaves + rise - 0.03, z], 0.035, 4);
            }
            mesh.box('slate', [-0.09, eaves + rise + 0.0, -deep - 0.32], [0.09, eaves + rise + 0.09, deep + 0.32]);
            for (const z of [-deep - 0.28, deep + 0.28]) stud(mesh, 'oakBeam', [0, eaves + rise - 0.12, z], 0.12);
        });
    });

/** A spade stuck upright in a heap of the earth it dug, a few clods about. */
export const addSpadeAndSpoil = (context: ChunkContext, placement: PropPlacement, length = 2.4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.ellipsoid('plotSoil', [0, 0, 0], [length / 2, 0.38, 0.55], [0, 1, 0], 0, 7);
        for (let clod = 0; clod < 5; clod++)
            mesh.ellipsoid(
                'plotSoil',
                [random.range(-length / 2, length / 2), 0.04, random.range(0.45, 0.85)],
                [0.09, 0.05, 0.08],
                [0, 1, 0],
                0,
                4,
            );
        const lean = random.range(-0.2, 0.2);
        mesh.tube('deadwood', [0.15, 0.28, 0.1], [0.15 + lean, 1.2, 0.1], 0.02, 5, true);
        mesh.box('deadwood', [0.15 + lean - 0.06, 1.2, 0.07], [0.15 + lean + 0.06, 1.24, 0.13]);
        mesh.box('metalRust', [0.15 - 0.09, 0.2, 0.09], [0.15 + 0.09, 0.62, 0.11]);
        context.addCircleCollider([0, 0], length / 2 - 0.2);
    });

type RoofRise = { eaves: number; rise: number };

/** A pitched roof over `width` (x) by `depth` (z) at `eaves` height, its ridge along z, two faces and the gable ends. */
const drawGable = (
    mesh: MeshBatcher,
    [width, depth]: Vec2,
    { eaves, rise }: RoofRise,
    outside: MaterialKey,
    inside: MaterialKey,
    centre = 0,
): void => {
    const [half, run] = [width / 2 + 0.15, depth / 2 + 0.15];
    for (const side of [-1, 1]) {
        const length = Math.hypot(half, rise);
        const normal: Vec3 = [(side * rise) / length, half / length, 0];
        const corners: [Vec3, Vec3, Vec3, Vec3] = [
            [centre + side * half, eaves, -run],
            [centre + side * half, eaves, run],
            [centre, eaves + rise, run],
            [centre, eaves + rise, -run],
        ];
        mesh.quad(outside, corners, normal);
        mesh.quad(inside, corners, [-normal[0], -normal[1], 0]);
    }
    for (const z of [-run + 0.15, run - 0.15])
        mesh.triangle(
            outside,
            [
                [centre - width / 2, eaves, z],
                [centre + width / 2, eaves, z],
                [centre, eaves + rise * 0.93, z],
            ],
            [0, 0, Math.sign(z)],
        );
};

/** One gate chapel's masonry about `x`: a plinth, quoins up its corners, and tall blind lancets down both flanks. */
const drawChapelMasonry = (context: ChunkContext, x: number, [width, depth]: Vec2, eaves: number): void => {
    const { mesh } = context;
    const [halfW, halfD] = [width / 2, depth / 2];
    for (const side of [-1, 1]) {
        const flank = x + side * halfW;
        mesh.box('graveMarble', [flank - 0.05, 0, -halfD - 0.05], [flank + 0.05, 0.4, halfD + 0.05], ['bottom']);
        for (const front of [-1, 1])
            for (let quoin = 0; quoin < 7; quoin++) {
                const reach = quoin % 2 ? 0.26 : 0.42;
                const [z, low] = [front * halfD, 0.44 + quoin * 0.42];
                mesh.box(
                    'graveMarble',
                    [flank - (side > 0 ? reach : 0.02), low, z - (front > 0 ? 0.3 : 0.02)],
                    [flank + (side > 0 ? 0.02 : reach), low + 0.38, z + (front > 0 ? 0.02 : 0.3)],
                );
            }
        for (const z of [-1.2, 0, 1.2]) {
            const [near, far] = [flank - 0.03, flank + 0.03];
            mesh.box('inkBlack', [near, 1.1, z - 0.18], [far, 2.6, z + 0.18]);
            for (const edge of [-0.24, 0.24])
                mesh.box('graveMarble', [flank - 0.06, 1.0, z + edge - 0.06], [flank + 0.06, 2.6, z + edge + 0.06]);
            mesh.box('graveMarble', [flank - 0.09, 0.94, z - 0.36], [flank + 0.09, 1.06, z + 0.36]);
            for (const lean of [-1, 1])
                mesh.orientedBox(
                    'graveMarble',
                    [flank, 2.74, z + lean * 0.13],
                    [0.12, 0.42, 0.1],
                    [-lean * 0.75, 0, 0],
                );
        }
    }
    mesh.box('graveMarble', [x - 0.05, eaves + 1.86, -halfD - 0.1], [x + 0.05, eaves + 1.98, halfD + 0.1]);
};

/**
 * The gate of a cemetery, the way running through it along z: two small chapels of stone, one for each faith,
 * their gables to the road, joined over the carriage way by a heavy lintel, and a door of oak in the front of each.
 */
export const addGateChapels = (context: ChunkContext, placement: PropPlacement, options: { gap: number }): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const [width, depth, eaves, rise, bridge] = [3.4, 4.8, 3.5, 1.9, 3.1];
        const half = options.gap / 2;
        for (const side of [-1, 1]) {
            const [near, far] = [side * half, side * (half + width)];
            const [x0, x1] = [Math.min(near, far), Math.max(near, far)];
            mesh.box('graveStone', [x0, 0, -depth / 2], [x1, eaves, depth / 2], ['bottom']);
            mesh.box('graveMarble', [x0 - 0.06, eaves - 0.12, -depth / 2 - 0.06], [x1 + 0.06, eaves, depth / 2 + 0.06]);
            drawGable(mesh, [width, depth], { eaves, rise }, 'slate', 'cryptStone', side * (half + width / 2));
            context.addBoxCollider({ x0, z0: -depth / 2, x1, z1: depth / 2 });
            const door = side * (half + width / 2);
            for (const front of [-1, 1]) {
                const z = front * (depth / 2);
                const doorway = {
                    from: [door - 0.55, 0, z] as Vec3,
                    to: [door + 0.55, 0, z] as Vec3,
                    height: 2.1,
                    out: [0, 0, front] as Vec3,
                };
                addPaintedDoor(context, doorway, { style: 'oak' }, () =>
                    mesh.box('oakBeam', [door - 0.55, 0, z - 0.05 * front], [door + 0.55, 2.1, z + 0.02 * front]),
                );
                mesh.box('graveMarble', [door - 0.7, 2.1, z - 0.08 * front], [door + 0.7, 2.22, z + 0.06 * front]);
            }
        }
        mesh.box('graveStone', [-half, bridge, -depth / 2 + 0.5], [half, eaves + 0.3, depth / 2 - 0.5], ['bottom']);
        mesh.box('graveMarble', [-half, eaves + 0.3, -depth / 2 + 0.4], [half, eaves + 0.5, depth / 2 - 0.4]);
        context.withDetail('gate chapels', () => {
            for (const side of [-1, 1]) drawChapelMasonry(context, side * (half + width / 2), [width, depth], eaves);
        });
    });

/** The dressing of a mausoleum's front: columns with a base and a capital, a cornice of dentils, quoins and a name over the door. */
const drawMausoleumFront = (
    context: ChunkContext,
    stone: MaterialKey,
    { halfW, halfD, height, door }: { halfW: number; halfD: number; height: number; door: number },
): void => {
    const { mesh } = context;
    for (const side of [-1, 1]) {
        const [x, z] = [side * (door / 2 + 0.55), halfD + 0.3];
        mesh.box('graveMarble', [x - 0.22, 0, z - 0.22], [x + 0.22, 0.1, z + 0.22], ['bottom']);
        mesh.cylinder('graveMarble', [x, z], 0.2, [0.1, 0.18], { segments: 14 });
        mesh.cylinder('graveMarble', [x, z], 0.162, [0.18, 2.5], { segments: 16, capped: false });
        mesh.cylinder('graveMarble', [x, z], 0.165, [2.46, 2.58], { segments: 14, topRadius: 0.21 });
        mesh.box('graveMarble', [x - 0.22, 2.58, z - 0.22], [x + 0.22, 2.65, z + 0.22]);
        for (let quoin = 0; quoin < 7; quoin++) {
            const reach = quoin % 2 ? 0.2 : 0.32;
            const [x0, x1] = side < 0 ? [-halfW - 0.02, -halfW + reach] : [halfW - reach, halfW + 0.02];
            mesh.box(stone, [x0, 0.05 + quoin * 0.41, halfD - 0.3], [x1, 0.43 + quoin * 0.41, halfD + 0.02]);
        }
        mesh.box(stone, [side * (door / 2), 0, halfD], [side * (door / 2 + 0.14), 2.42, halfD + 0.05], ['n']);
    }
    const dentils = Math.round(halfW / 0.13);
    for (let dentil = 0; dentil < dentils; dentil++) {
        const x = -halfW + ((dentil + 0.5) * halfW * 2) / dentils;
        mesh.box(stone, [x - 0.04, height - 0.09, halfD], [x + 0.04, height, halfD + 0.08], ['n', 'top']);
    }
    mesh.box('graveMarble', [-0.5, 2.44, halfD], [0.5, 2.63, halfD + 0.03], ['n']);
    for (let letter = 0; letter < 7; letter++)
        mesh.box(
            'inkBlack',
            [-0.35 + letter * 0.105, 2.49, halfD + 0.03],
            [-0.29 + letter * 0.105, 2.58, halfD + 0.032],
            ['n'],
        );
};

/**
 * A small stone house for the dead, its front to +z: a pitched roof over walls a hand thick, a doorway behind
 * an iron grille and two pillars. With `enterable` the grille hangs open on a floor of flags, a tomb inside and
 * a candle that may still burn; otherwise it is shut across the door.
 */
export const addMausoleum = (
    context: ChunkContext,
    placement: PropPlacement,
    options: { width: number; depth: number; enterable: boolean; lit: boolean; stone?: MaterialKey },
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const { width, depth } = options;
        const stone = options.stone ?? 'graveStone';
        const [halfW, halfD, wall, height, door] = [width / 2, depth / 2, 0.36, 3, 1.25];
        mesh.box('cryptFlags', [-halfW, 0, -halfD], [halfW, 0.04, halfD], ['bottom']);
        mesh.box(stone, [-halfW, 0, -halfD], [halfW, height, -halfD + wall], ['bottom']);
        for (const side of [-1, 1]) {
            mesh.box(stone, [side * halfW, 0, -halfD], [side * (halfW - wall), height, halfD], ['bottom']);
            mesh.box(stone, [side * halfW, 0, halfD - wall], [side * (door / 2), height, halfD], ['bottom']);
        }
        mesh.box(stone, [-door / 2, 2.35, halfD - wall], [door / 2, height, halfD], ['bottom']);
        mesh.box(stone, [-halfW - 0.1, height, -halfD - 0.1], [halfW + 0.1, height + 0.12, halfD + 0.1]);
        drawGable(mesh, [width, depth], { eaves: height + 0.12, rise: 1.15 }, stone, 'cryptStone');
        for (const side of [-1, 1]) {
            mesh.cylinder('graveMarble', [side * (door / 2 + 0.55), halfD + 0.3], 0.16, [0, 2.65], { segments: 8 });
            context.addCircleCollider([side * (door / 2 + 0.55), halfD + 0.3], 0.18);
        }
        mesh.box(stone, [-door / 2 - 0.8, 2.65, halfD + 0.1], [door / 2 + 0.8, 2.85, halfD + 0.5]);
        context.addBoxCollider({ x0: -halfW, z0: -halfD, x1: halfW, z1: -halfD + wall });
        for (const side of [-1, 1]) {
            context.addBoxCollider({
                x0: Math.min(side * halfW, side * (halfW - wall)),
                z0: -halfD,
                x1: Math.max(side * halfW, side * (halfW - wall)),
                z1: halfD,
            });
            context.addBoxCollider({
                x0: Math.min(side * halfW, side * (door / 2)),
                z0: halfD - wall,
                x1: Math.max(side * halfW, side * (door / 2)),
                z1: halfD,
            });
        }
        const drawGrille = (z: number, foot: number) => {
            for (let bar = 0; bar < 9; bar++) {
                const x = -door / 2 + 0.08 + (bar / 8) * (door - 0.16);
                mesh.tube('metalDark', [x, foot, z], [x, 2.3, z], 0.012, 4);
            }
            for (const y of options.enterable ? [0.2, 1.2, 2.26] : [1.2])
                mesh.tube('metalDark', [-door / 2 + 0.02, y, z], [door / 2 - 0.02, y, z], 0.014, 4);
        };
        if (options.enterable) {
            // The grille swung back into the tomb against the jamb.
            const z = halfD - wall + 0.03;
            const doorway: PaintedDoorway = {
                from: [door / 2 - 0.03, 0.06, z],
                to: [-door / 2 + 0.03, 0.06, z],
                height: 2.24,
                out: [0, 0, -1],
            };
            addPropDoor(context, doorway, { style: 'gate', stands: 1.6 }, () => drawGrille(z, 0.06));
        } else {
            const doorway = doorwayOnFace([-door / 2, door / 2], [0, 2.3], halfD - 0.12);
            addPaintedDoor(context, doorway, { style: 'gate' }, () => drawGrille(halfD - 0.12, 0));
            context.addBoxCollider({ x0: -door / 2, z0: halfD - wall, x1: door / 2, z1: halfD });
        }
        mesh.box('cryptFlags', [-door / 2 - 0.2, 0, halfD], [door / 2 + 0.2, 0.12, halfD + 0.7]);
        if (options.enterable) {
            const rowLength = Math.min(depth - 1.4, 2.4);
            mesh.roundedBox(
                'graveStone',
                [-0.4, 0.04, -rowLength / 2 - 0.2],
                [0.4, 0.72, rowLength / 2 - 0.2],
                0.02,
                1,
            );
            mesh.roundedBox(
                'graveMarble',
                [-0.45, 0.72, -rowLength / 2 - 0.25],
                [0.45, 0.82, rowLength / 2 - 0.15],
                0.02,
                1,
            );
            if (random.chance(0.6)) drawCandle(context, [0, 0.82, -rowLength / 2 + 0.2], options.lit, 0.16);
            for (const side of [-1, 1])
                if (random.chance(0.5))
                    mesh.box(
                        'graveStone',
                        [side * (halfW - wall - 0.1), 0.04, -halfD + wall + 0.1],
                        [side * (halfW - wall - 0.4), 0.3, -halfD + wall + 0.45],
                    );
        }
        context.withDetail('mausoleum', () => drawMausoleumFront(context, stone, { halfW, halfD, height, door }));
    });

/** One tomb of a circle, `width` across at its front, its face to +z at `reach` from the middle: a door between battered jambs. */
const drawRoundTomb = (
    context: ChunkContext,
    { width, reach, height, ajar }: { width: number; reach: number; height: number; ajar: boolean },
): void => {
    const { mesh } = context;
    const [half, door, lintel] = [width / 2, 0.5, 2.15];
    for (const side of [-1, 1]) {
        const [x0, x1] = side < 0 ? [-half, -door] : [door, half];
        mesh.box('graveStone', [x0, -0.3, reach - 0.5], [x1, height, reach], ['bottom']);
        // Jambs that lean in as they rise, as at the gate of an Egyptian temple.
        for (let course = 0; course < 4; course++) {
            const [low, high] = [course, course + 1].map((step) => (step * lintel) / 4);
            const inner = door - 0.02 - course * 0.03;
            const outer = door + 0.3 - course * 0.045;
            const [a, b] = side < 0 ? [-outer, -inner] : [inner, outer];
            mesh.box('graveMarble', [a, low, reach], [b, high, reach + 0.16 - course * 0.02], ['n']);
        }
    }
    mesh.box('graveStone', [-door, lintel, reach - 0.5], [door, height, reach]);
    mesh.box('graveMarble', [-door - 0.34, lintel, reach - 0.02], [door + 0.34, lintel + 0.3, reach + 0.2]);
    mesh.box('graveStone', [-half - 0.08, height, reach - 0.6], [half + 0.08, height + 0.26, reach + 0.24]);
    mesh.box('graveMarble', [-half - 0.1, height + 0.26, reach - 0.62], [half + 0.1, height + 0.36, reach + 0.32]);
    mesh.box('inkBlack', [-door, 0, reach - 0.5], [door, lintel, reach - 0.46], ['bottom', 'top']);
    const doorway = doorwayOnFace([-door + 0.04, door - 0.04], [0, lintel - 0.02], reach - 0.22);
    const drawLeaf = (): void => {
        mesh.box('graveStone', [-door + 0.04, 0, reach - 0.3], [door - 0.04, lintel - 0.02, reach - 0.22], ['bottom']);
        for (const y of [0.35, 1.25])
            mesh.box('graveMarble', [-0.3, y, reach - 0.22], [0.3, y + 0.62, reach - 0.19], ['n']);
    };
    if (!ajar) addPaintedDoor(context, doorway, { style: 'gate' }, drawLeaf);
    else
        addGlow(
            context,
            'lanternGlow',
            { behavior: { kind: 'flicker' }, lightPosition: [0, 1.1, reach + 0.3], candela: 7 },
            (slot) => mesh.box(slot, [-0.05, 0, reach - 0.4], [0.05, lintel - 0.04, reach - 0.38], ['bottom']),
        );
    if (ajar)
        for (const side of [-1, 1])
            mesh.box(
                'graveStone',
                [side < 0 ? -door : 0.06, 0, reach - 0.3],
                [side < 0 ? -0.06 : door, lintel, reach - 0.22],
                ['bottom'],
            );
};

/**
 * A circle of tombs, their doors all facing out, `radius` across from its middle to their fronts, under one cornice,
 * with turf over the dead and room on it for a tree. The leaves of the tomb numbered `ajar` stand a hand apart, and
 * something burns in there.
 */
export const addTombCircle = (
    context: ChunkContext,
    placement: PropPlacement,
    { radius, tombs, ajar }: { radius: number; tombs: number; ajar: number },
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const height = 2.9;
        const width = 2 * radius * Math.tan(Math.PI / tombs);
        for (let tomb = 0; tomb < tombs; tomb++)
            context.withFrame({ position: [0, 0], turns: 0, pose: { yaw: (tomb / tombs) * Math.PI * 2 } }, () =>
                drawRoundTomb(context, { width, reach: radius, height, ajar: tomb === ajar }),
            );
        mesh.ellipsoid('grass', [0, height, 0], [radius - 0.25, 1.1, radius - 0.25], [0, 1, 0], 0, 28);
        context.addCircleCollider([0, 0], radius + 0.12);
    });

/** A pew of old oak, ten feet long, its end carved with a poppyhead and the seat sagging. */
export const addPew = (context: ChunkContext, placement: PropPlacement, length = 2.6): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        mesh.box('oakBeam', [-half, 0.4, -0.22], [half, 0.46, 0.22]);
        mesh.box('oakBeam', [-half, 0.46, -0.24], [half, 1.0, -0.2]);
        for (const x of [-half, half])
            mesh.roundedBox('oakBeam', [x - 0.05, 0, -0.26], [x + 0.05, 1.05, 0.26], 0.01, 1);
        if (random.chance(0.4)) mesh.box('oakBeam', [-half * 0.5, 0.2, -0.05], [half * 0.5, 0.24, 0.05]);
        context.addBoxCollider({ x0: -half, z0: -0.26, x1: half, z1: 0.26 });
        context.addSurface({ x0: -half, z0: -0.22, x1: half, z1: 0.22 }, 0.46, 'seat');
        context.addSeat([0, 0.46, 0], { span: half - 0.3, backless: false });
        context.withDetail('pew', () => {
            mesh.box('oakBeam', [-half, 1.0, -0.27], [half, 1.04, -0.18]);
            mesh.box('oakBeam', [-half + 0.05, 0.78, -0.36], [half - 0.05, 0.8, -0.24]);
            for (const turns of [1, 3] as const)
                context.withFrame({ position: [0, 0], turns }, () =>
                    raisedFrame(mesh, 'oakBeam', [-0.25, 0.04], [0.25, 1.02], half + 0.05),
                );
            context.withFrame({ position: [0, 0], turns: 2 }, () => {
                const panels = Math.max(2, Math.round(length / 0.7));
                for (let panel = 0; panel < panels; panel++)
                    raisedFrame(
                        mesh,
                        'oakBeam',
                        [-half + 0.05 + (panel * (length - 0.1)) / panels, 0.48],
                        [-half + 0.05 + ((panel + 1) * (length - 0.1)) / panels, 0.76],
                        0.24,
                    );
            });
        });
    });

/** A cracked altar slab on two stone legs, bare but for a stub of candle that nobody lit in years. */
export const addRuinedAltar = (context: ChunkContext, placement: PropPlacement, lit: boolean): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (const x of [-0.8, 0.8]) mesh.box('abbeyStone', [x - 0.15, 0, -0.35], [x + 0.15, 0.85, 0.35]);
        mesh.orientedBox(
            'abbeyStone',
            [0, 0.92, 0],
            [2.1, 0.14, 0.9],
            [0, random.range(-0.03, 0.03), random.range(-0.02, 0.02)],
        );
        drawCandle(context, [random.range(-0.5, 0.5), 0.99, 0], lit, random.range(0.05, 0.14));
        context.addBoxCollider({ x0: -1.05, z0: -0.45, x1: 1.05, z1: 0.45 });
    });

/** Rafters of a roof that has lost its slates, bare A-frames of black timber along `length`, some of them down. */
export const addBareRafters = (
    context: ChunkContext,
    placement: PropPlacement,
    options: { length: number; width: number; eaves: number; rise: number },
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const spacing = 1.1;
        const count = Math.floor(options.length / spacing);
        for (let frame = 0; frame <= count; frame++) {
            if (random.chance(0.3)) continue;

            const z = -options.length / 2 + (frame * options.length) / count;
            const broken = random.chance(0.35);
            for (const side of [-1, 1]) {
                const top: Vec3 = [
                    broken ? side * options.width * 0.12 : 0,
                    options.eaves + options.rise * (broken ? 0.7 : 1),
                    z,
                ];
                mesh.tube('deadwood', [(side * options.width) / 2, options.eaves, z], top, 0.06, 5, true);
            }
            if (!broken)
                mesh.tube(
                    'deadwood',
                    [-options.width / 2, options.eaves, z],
                    [options.width / 2, options.eaves, z],
                    0.05,
                    5,
                    true,
                );
        }
        mesh.tube(
            'deadwood',
            [0, options.eaves + options.rise, -options.length / 2],
            [0, options.eaves + options.rise, (options.length / 2) * random.range(0.5, 1)],
            0.05,
            5,
            true,
        );
    });

/** Draws a bare flat stone of a floor, worn, lettered once, set in the grass: a grave slab in a nave. */
export const addFloorSlab = (context: ChunkContext, placement: PropPlacement, random: SeededRandom): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.roundedBox('graveStone', [-0.45, -0.04, -0.9], [0.45, 0.05, 0.9], 0.01, 1);
        drawMossMat(mesh, [random.range(-0.2, 0.2), 0.05, random.range(-0.5, 0.5)], [0.2, 0.02, 0.3]);
    });

/** A lavabo, the washing fountain of a cloister garth, its basin cracked and dry: a drum, a stem and a wide bowl on top. */
export const addLavabo = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.cylinder('abbeyStone', [0, 0], 0.8, [0, 0.4], { segments: 10 });
        mesh.cylinder('abbeyStone', [0, 0], 0.3, [0.4, 0.95], { segments: 8 });
        mesh.cylinder('abbeyStone', [0, 0], 0.62, [0.95, 1.12], { segments: 10 });
        drawMossMat(mesh, [0.2, 1.12, 0.1], [0.25, 0.04, 0.2]);
        context.addCircleCollider([0, 0], 0.85);
    });
