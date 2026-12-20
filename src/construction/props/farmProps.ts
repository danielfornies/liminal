import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addBacklitPanel, type BacklitGlass } from '../elements/backlit';
import { addLeafClump, addLimb, addLump, type Foliage, wanderingPath } from '../elements/nature';
import type { WireAnchors } from './outdoorProps';

/**
 * What a farm leaves on open ground: hay in ricks and bales, scarecrows, a bus stop where no bus comes, a
 * pylon marching off, a well, a glasshouse full of light, orchard trees, rows of crops and the sheds between.
 */

/** A rick, a cone or a ring of stooks of hay, `radius` across. */
export const addHaystack = (context: ChunkContext, placement: PropPlacement, radius = 1.3): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const style = random.weighted({ cone: 3, loaf: 2, stooks: 2 });
        if (style === 'cone') {
            mesh.lathe(
                'hay',
                [0, 0, 0],
                [
                    [0, 0],
                    [radius, 0],
                    [radius * 1.02, radius * 0.5],
                    [radius * 0.78, radius * 1.05],
                    [radius * 0.35, radius * 1.6],
                    [0.04, radius * 2],
                    [0, radius * 2.02],
                ],
                14,
            );
            mesh.tube('deadwood', [0, radius * 1.9, 0], [0.02, radius * 2.5, 0], 0.025, 4);
        } else if (style === 'loaf') {
            addLump(context, 'hay', [0, radius * 0.7, 0], {
                radii: [radius * 1.6, radius * 0.9, radius * 0.9],
                roughness: 0.1,
                sag: 0.1,
                detail: 2,
            });
            mesh.orientedBox('hay', [0, radius * 1.42, 0], [radius * 3, 0.1, 0.25], [0, 0, 0], 0.04);
        } else {
            const count = random.integer(5, 8);
            for (let stook = 0; stook < count; stook++) {
                const angle = (stook / count) * Math.PI * 2;
                const [x, z] = [Math.cos(angle) * radius * 0.8, Math.sin(angle) * radius * 0.8];
                mesh.cylinder('hay', [x, z], 0.28, [0, 0.9], { topRadius: 0.06, segments: 7 });
                mesh.tube('rope', [x, 0.5, z], [x + 0.01, 0.52, z + 0.01], 0.29, 7);
            }
        }
        context.addCircleCollider([0, 0], radius * (style === 'loaf' ? 1.5 : 1));
    });

/** Bales of hay: a stepped stack of square ones, a round one on its side, or one wrapped in white plastic. */
export const addHayBales = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const style = random.weighted({ stack: 3, round: 2, wrapped: 1.5 });
        if (style === 'stack') {
            for (let row = 0, wide = random.integer(2, 4); wide > 0; row++, wide--) {
                for (let bale = 0; bale < wide; bale++) {
                    const x = (bale - (wide - 1) / 2) * 0.95;
                    const y = row * 0.46;
                    if (random.chance(0.06)) continue;

                    mesh.roundedBox('hay', [x - 0.45, y, -0.25], [x + 0.45, y + 0.44, 0.25], 0.05, 1);
                    for (const z of [-0.08, 0.08])
                        mesh.box('metalRust', [x - 0.46, y + 0.1, z - 0.005], [x + 0.46, y + 0.12, z + 0.005]);
                }
            }
            context.addBoxCollider({ x0: -1.4, z0: -0.3, x1: 1.4, z1: 0.3 });
        } else {
            const wrapped = style === 'wrapped';
            const bales = random.integer(1, 3);
            for (let bale = 0; bale < bales; bale++) {
                const x = bale * 1.35;
                mesh.tube(wrapped ? 'plasticWhite' : 'hay', [x, 0.6, -0.6], [x, 0.6, 0.6], 0.6, 14, true);
                if (!wrapped) mesh.torus('rope', [x, 0.6, 0.6], 0.42, 0.012, { axis: 'z' });
                context.addCircleCollider([x, 0], 0.7);
            }
        }
    });

/** The head of a scarecrow: a stuffed sack, a pumpkin, a turnip, or a bucket. */
const scarecrowHead = (context: ChunkContext, y: number): void => {
    const { mesh, random } = context;
    const head = random.weighted({ sack: 3, pumpkin: 1.5, bucket: 1, bare: 0.6 });
    if (head === 'sack') mesh.ellipsoid('linen', [0, y + 0.14, 0], [0.13, 0.16, 0.13], [0, 1, 0], 0, 8);
    else if (head === 'pumpkin') mesh.ellipsoid('pumpkin', [0, y + 0.14, 0], [0.19, 0.15, 0.19], [0, 1, 0], 0, 8);
    else if (head === 'bucket')
        mesh.cylinder('metalRust', [0, 0], 0.14, [y, y + 0.28], { topRadius: 0.17, segments: 10 });
    else mesh.tube('deadwood', [0, y, 0], [0, y + 0.1, 0], 0.03, 5);
    if (head !== 'bucket' && random.chance(0.75)) {
        mesh.cylinder('deadwood', [0, 0], 0.3, [y + 0.27, y + 0.29], { segments: 12 });
        mesh.cylinder('deadwood', [0, 0], 0.15, [y + 0.28, y + 0.46], { topRadius: 0.13, segments: 10 });
    }
};

/** A scarecrow on its post: a coat on a crossbar, straw at the cuffs, a head of some kind, one arm sometimes gone. */
export const addScarecrow = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const coat: MaterialKey = random.pick(['tartan', 'fabricDark', 'tartanBlue', 'ticking', 'chintz'] as const);
        const shoulders = random.range(1.35, 1.6);
        mesh.tube('deadwood', [0, -0.4, 0], [0, shoulders + 0.12, 0], 0.035, 6);
        const droop = random.range(0, 0.35);
        const arms = random.chance(0.15) ? [1] : [-1, 1];
        for (const side of arms) {
            const tip: Vec3 = [side * 0.8, shoulders - droop * (side > 0 ? 1 : 0.4), 0];
            mesh.tube('deadwood', [0, shoulders - 0.02, 0], tip, 0.03, 5);
            mesh.roundedBox(
                coat,
                [Math.min(0, side * 0.7) - 0.02, shoulders - 0.2, -0.08],
                [Math.max(0, side * 0.7) + 0.02, shoulders - 0.02, 0.08],
                0.03,
                1,
            );
            for (let wisp = 0; wisp < 4; wisp++)
                mesh.tube(
                    'hay',
                    tip,
                    [
                        tip[0] + side * 0.12 + random.range(-0.05, 0.05),
                        tip[1] - random.range(0.1, 0.25),
                        random.range(-0.06, 0.06),
                    ],
                    0.008,
                    3,
                );
        }
        mesh.roundedBox(coat, [-0.2, shoulders - 0.62, -0.12], [0.2, shoulders, 0.12], 0.05, 1);
        scarecrowHead(context, shoulders);
        if (random.chance(0.25))
            mesh.ellipsoid('rubber', [0.74, shoulders + 0.08, 0], [0.07, 0.06, 0.1], [0, 1, 0], 0, 6);
        context.addCircleCollider([0, 0], 0.15);
    });

/** A bus shelter with a bench and a timetable, beside a pole whose sign no longer says where it goes. */
export const addBusStop = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = random.range(1.1, 1.5);
        const frame: MaterialKey = random.pick(['metalPaint', 'metalPaint', 'metalDark', 'plasticYellow'] as const);
        for (const x of [-half, half]) mesh.box(frame, [x - 0.04, 0, -0.58], [x + 0.04, 2.35, -0.5]);
        mesh.roundedBox(frame, [-half - 0.15, 2.35, -0.7], [half + 0.15, 2.43, 0.35], 0.02, 1);
        const glass = random.pick([1, 1, 0.5, 0] as const);
        if (glass) mesh.box('glass', [-half + 0.04, 0.3, -0.56], [half - 0.04, 2.3 * glass + 0.3 * (1 - glass), -0.54]);
        if (random.chance(0.4)) mesh.box('plasticWhite', [-0.4, 1.3, -0.53], [0.4, 1.9, -0.52]);
        const seat = 0.46;
        mesh.box('metalPaint', [-half + 0.1, seat - 0.04, -0.5], [half - 0.1, seat, -0.1]);
        mesh.box(frame, [-half + 0.1, 0, -0.45], [-half + 0.14, seat, -0.15]);
        mesh.box(frame, [half - 0.14, 0, -0.45], [half - 0.1, seat, -0.15]);
        const poleAt = half + random.range(0.6, 1);
        mesh.cylinder('metalDark', [poleAt, 0.3], 0.03, [0, 2.7], { segments: 8 });
        mesh.cylinder('signEnamel', [poleAt, 0.3], 0.22, [2.6, 2.63], { segments: 16 });
        context.addSurface({ x0: -half + 0.15, z0: -0.45, x1: half - 0.15, z1: -0.12 }, seat, 'seat');
        context.addBoxCollider({ x0: -half - 0.1, z0: -0.7, x1: half + 0.1, z1: -0.05 });
        context.addCircleCollider([poleAt, 0.3], 0.06);
        context.addSeat([0, seat, -0.3], { span: Math.max(0, half - 0.5), backless: false });
    });

/**
 * A lattice pylon: four legs drawn in as they rise, X-braced between rings, with three crossarms of
 * insulators. Returns the tips of the insulators on its first arm, for wires.
 */
export const addPylon = (context: ChunkContext, placement: PropPlacement, height = 15): WireAnchors => {
    const anchors: WireAnchors = [];
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const base = random.range(1.3, 1.9);
        const steel: MaterialKey = random.pick(['metalPaint', 'metalPaint', 'metalRust'] as const);
        const waist = height * 0.62;
        const halfAt = (y: number) =>
            y < waist ? base - ((base - 0.4) * y) / waist : 0.4 - ((y - waist) / (height - waist)) * 0.15;
        const levels = Math.round(height / 2.4);
        for (const [sx, sz] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
        ]) {
            mesh.tube(steel, [sx * base, 0, sz * base], [sx * halfAt(waist), waist, sz * halfAt(waist)], 0.05, 5);
            mesh.tube(
                steel,
                [sx * halfAt(waist), waist, sz * halfAt(waist)],
                [sx * halfAt(height), height, sz * halfAt(height)],
                0.04,
                5,
            );
            mesh.cylinder('concrete', [sx * base, sz * base], 0.18, [-0.1, 0.25], { segments: 8 });
            context.addCircleCollider([sx * base, sz * base], 0.12);
        }
        for (let level = 0; level < levels; level++) {
            const [y0, y1] = [(level / levels) * height, ((level + 1) / levels) * height];
            const [a, b] = [halfAt(y0), halfAt(y1)];
            for (const [dx, dz, ex, ez] of [
                [1, 0, 0, 1],
                [-1, 0, 0, 1],
                [0, 1, 1, 0],
                [0, -1, 1, 0],
            ]) {
                mesh.tube(
                    steel,
                    [dx * a - ex * a, y0, dz * a - ez * a],
                    [dx * b + ex * b, y1, dz * b + ez * b],
                    0.014,
                    4,
                );
                mesh.tube(
                    steel,
                    [dx * a + ex * a, y0, dz * a + ez * a],
                    [dx * b - ex * b, y1, dz * b - ez * b],
                    0.014,
                    4,
                );
            }
        }
        for (const [arm, reach] of [
            [0.93, 2.4],
            [0.8, 2.9],
            [0.67, 3.4],
        ].map(([t, r]) => [height * t, r])) {
            const half = halfAt(arm);
            mesh.box(steel, [-reach, arm - 0.05, -0.04], [reach, arm + 0.05, 0.04]);
            for (const side of [-1, 1]) {
                mesh.tube(steel, [side * half, arm - 0.05, 0], [side * reach, arm - 0.05, 0], 0.03, 4);
                mesh.tube(
                    'plasticWhite',
                    [side * (reach - 0.1), arm - 0.05, 0],
                    [side * (reach - 0.1), arm - 0.9, 0],
                    0.035,
                    6,
                );
                if (arm === height * 0.93) anchors.push(mesh.toChunk([side * (reach - 0.1), arm - 0.9, 0]));
            }
        }
        mesh.tube(steel, [0, height, 0], [0, height + 1.2, 0], 0.02, 4);
        mesh.box('plasticYellow', [-base - 0.1, 2.6, -0.02], [-base + 0.4, 3, 0.02]);
    });
    return anchors;
};

/** A well: a stone ring with a roofed windlass, a bare ring with a flat lid, or a cast-iron pump on a slab. */
export const addWell = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const style = random.weighted({ roofed: 3, ring: 2, pump: 1.5 });
        const stone: MaterialKey = random.pick(['sandstone', 'concrete', 'mossStone'] as const);
        if (style === 'pump') {
            mesh.box('concrete', [-0.4, 0, -0.4], [0.4, 0.12, 0.4]);
            mesh.cylinder('metalDark', [0, 0], 0.09, [0.12, 1], { topRadius: 0.06, segments: 8 });
            mesh.tube('metalDark', [0, 0.95, 0], [0.45, 0.88, 0], 0.03, 5);
            mesh.tube('metalDark', [0, 1, 0], [-0.5, 1.28, 0], 0.016, 4);
            mesh.sphere('metalDark', [0, 1.02, 0], 0.09, 8);
            context.addCircleCollider([0, 0], 0.4);
            return;
        }
        mesh.ring(stone, [0, 0], 0.7, [0, 0.9], 'outward');
        mesh.ring(stone, [0, 0], 0.5, [-1.2, 0.9], 'inward');
        mesh.disc(stone, [0, 0], [0.5, 0.7], 0.9);
        if (style === 'roofed') {
            for (const x of [-0.75, 0.75]) mesh.box('deadwood', [x - 0.05, 0, -0.05], [x + 0.05, 2.2, 0.05]);
            mesh.tube('deadwood', [-0.75, 1.9, 0], [0.75, 1.9, 0], 0.045, 6);
            mesh.tube('rope', [0.2, 1.9, 0], [0.2, 0.9 + random.range(0.1, 0.9), 0], 0.012, 4);
            mesh.cylinder('deadwood', [0, 0], 0.1, [1.01, 1.2], { segments: 6 });
            for (const side of [-1, 1])
                mesh.orientedBox('deadwood', [0, 2.45, side * 0.4], [1.8, 0.04, 0.9], [side * 0.55, 0, 0]);
        } else mesh.cylinder('deadwood', [0, 0], 0.55, [0.9, 0.95], { segments: 12 });
        context.addCircleCollider([0, 0], 0.72);
    });

/**
 * A glasshouse `length` along x: an iron frame glazed with milky panes that glow with the sun behind them
 * from the outside, a gabled roof, a door at one end, staging and pots inside. The day it lets in is real.
 */
export const addGreenhouse = (
    context: ChunkContext,
    placement: PropPlacement,
    length: number,
    glass: BacklitGlass = 'backlitMilk',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [half, deep] = [length / 2, 1.3];
        const frame: MaterialKey = random.pick(['greenhouseFrame', 'metalPaint', 'plasticWhite'] as const);
        const eave = 1.9;
        mesh.box('concrete', [-half - 0.08, 0, -deep - 0.08], [half + 0.08, 0.2, deep + 0.08]);
        for (const x of [-half, half])
            for (const z of [-deep, deep]) mesh.box(frame, [x - 0.04, 0.2, z - 0.04], [x + 0.04, eave, z + 0.04]);
        const bays = Math.max(2, Math.round(length / 1.2));
        for (let bay = 0; bay <= bays; bay++) {
            const x = -half + (bay / bays) * length;
            for (const z of [-deep, deep]) mesh.box(frame, [x - 0.025, 0.2, z - 0.025], [x + 0.025, eave, z + 0.025]);
        }
        const options = { glass, strength: 0.8 };
        addBacklitPanel(context, [-half, -deep - 0.01], [half, -deep - 0.01], [0.25, eave], options);
        addBacklitPanel(context, [half, deep + 0.01], [0.5, deep + 0.01], [0.25, eave], options);
        addBacklitPanel(context, [-0.5, deep + 0.01], [-half, deep + 0.01], [0.25, eave], options);
        addBacklitPanel(context, [-half - 0.01, deep], [-half - 0.01, -deep], [0.25, eave], options);
        for (const z of [-deep, deep]) mesh.box(frame, [-half, eave, z - 0.03], [half, eave + 0.04, z + 0.03]);
        // The roof: two slopes of old glass, one or two panes slipped out of their bars.
        const ridge = eave + 0.8;
        for (const side of [-1, 1]) {
            mesh.orientedBox(
                'glass',
                [0, (eave + ridge) / 2, side * deep * 0.5],
                [length, 0.015, Math.hypot(deep, 0.8)],
                [side * Math.atan2(0.8, deep), 0, 0],
            );
            for (let bay = 0; bay <= bays; bay++) {
                const x = -half + (bay / bays) * length;
                mesh.tube(frame, [x, eave, side * deep], [x, ridge, 0], 0.02, 4);
            }
        }
        mesh.tube(frame, [-half, ridge, 0], [half, ridge, 0], 0.03, 5);
        for (const x of [-half + 0.7, 0, half - 0.7]) {
            mesh.roundedBox('woodPanel', [x - 0.55, 0.7, -deep + 0.1], [x + 0.55, 0.76, -deep + 0.55], 0.01, 1);
            for (let pot = 0; pot < 3; pot++) {
                const px = x - 0.3 + pot * 0.3;
                mesh.cylinder('terracotta', [px, -deep + 0.32], 0.09, [0.76, 0.9], { topRadius: 0.11, segments: 8 });
                mesh.ellipsoid(
                    random.chance(0.8) ? 'cropGreen' : 'fruitRed',
                    [px, 1.02, -deep + 0.32],
                    [0.11, 0.14, 0.11],
                    [0, 1, 0],
                    0,
                    6,
                );
            }
        }
        context.addBoxCollider({ x0: -half, z0: -deep - 0.05, x1: half, z1: -deep + 0.05 });
        context.addBoxCollider({ x0: -half, z0: deep - 0.05, x1: -0.5, z1: deep + 0.05 });
        context.addBoxCollider({ x0: 0.5, z0: deep - 0.05, x1: half, z1: deep + 0.05 });
        context.addBoxCollider({ x0: -half - 0.05, z0: -deep, x1: -half + 0.05, z1: deep });
        context.addBoxCollider({ x0: half - 0.05, z0: -deep, x1: half + 0.05, z1: deep });
    });

export type FruitKind = 'apple' | 'pear' | 'plum' | 'bare';

/** A fruit tree of an orchard, pruned low and wide: a short gnarled trunk, a few limbs, leaves and fruit, or none. */
export const addFruitTree = (context: ChunkContext, placement: PropPlacement, kind: FruitKind = 'apple'): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const height = random.range(2.2, 3.2);
        const fork: Vec3 = [random.range(-0.15, 0.15), height * 0.5, random.range(-0.15, 0.15)];
        addLimb(context, 'bark', wanderingPath(context, [0, -0.2, 0], fork, { steps: 2, wander: 0.08 }), {
            radii: [0.17, 0.11],
            flare: 0.4,
            gnarl: 0.18,
            sides: 7,
            rings: 4,
        });
        const [leaf, fruit]: [Foliage, MaterialKey] =
            kind === 'pear'
                ? ['foliageOlive', 'fruitYellow']
                : kind === 'plum'
                  ? ['foliageDark', 'plumVelvet']
                  : ['cropGreen', 'fruitRed'];
        const limbs = random.integer(4, 5);
        for (let limb = 0; limb < limbs; limb++) {
            const angle = (limb / limbs) * Math.PI * 2 + random.range(-0.3, 0.3);
            const reach = random.range(0.9, 1.5);
            const tip: Vec3 = [
                fork[0] + Math.cos(angle) * reach,
                height * random.range(0.85, 1.05),
                fork[2] + Math.sin(angle) * reach,
            ];
            addLimb(context, 'bark', [fork, [(fork[0] + tip[0]) / 2, fork[1] + 0.1, (fork[2] + tip[2]) / 2], tip], {
                radii: [0.07, 0.02],
                sides: 5,
                rings: 4,
                gnarl: 0.12,
            });
            if (kind === 'bare') continue;

            addLeafClump(context, leaf, tip, {
                radii: [0.6, 0.35, 0.6],
                roughness: 0.3,
                sag: 0.3,
                spin: random.range(0, 3),
            });
            for (let each = random.integer(0, 4); each > 0; each--)
                mesh.sphere(
                    fruit,
                    [
                        tip[0] + random.range(-0.45, 0.45),
                        tip[1] - random.range(0.2, 0.5),
                        tip[2] + random.range(-0.45, 0.45),
                    ],
                    0.055,
                    5,
                );
        }
        if (random.chance(0.35)) mesh.sphere(fruit, [random.range(-0.6, 0.6), 0.03, random.range(-0.6, 0.6)], 0.055, 5);
        context.addCircleCollider([0, 0], 0.2);
    });

export type CropKind = 'cabbage' | 'corn' | 'wheat' | 'sunflower' | 'beans' | 'pumpkin';

/** A bed of ploughed soil `length` along x and `width` across, with rows of one crop, some of it gone to seed. */
export const addCropBed = (
    context: ChunkContext,
    placement: PropPlacement,
    length: number,
    width: number,
    crop: CropKind,
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        mesh.box('plotSoil', [-length / 2, 0, -width / 2], [length / 2, 0.07, width / 2], ['bottom']);
        const rows = Math.max(1, Math.round(width / 0.55));
        for (let row = 0; row < rows; row++) {
            const z = -width / 2 + ((row + 0.5) / rows) * width;
            for (
                let x = -length / 2 + 0.25;
                x < length / 2 - 0.1;
                x += crop === 'wheat' ? 0.12 : crop === 'corn' ? 0.35 : 0.45
            ) {
                if (random.chance(0.1)) continue;

                const at: Vec3 = [x + random.range(-0.05, 0.05), 0.07, z + random.range(-0.05, 0.05)];
                if (crop === 'cabbage')
                    mesh.ellipsoid(
                        random.chance(0.15) ? 'fruitRed' : 'cropGreen',
                        [at[0], 0.2, at[2]],
                        [0.2, 0.15, 0.2],
                        [0, 1, 0],
                        x,
                        6,
                    );
                else if (crop === 'pumpkin')
                    mesh.ellipsoid('pumpkin', [at[0], 0.2, at[2]], [0.2, 0.16, 0.2], [0, 1, 0], 0, 6);
                else if (crop === 'wheat')
                    mesh.tube(
                        'cropGold',
                        at,
                        [at[0] + random.range(-0.05, 0.05), 0.95 + random.range(-0.1, 0.1), at[2]],
                        0.012,
                        3,
                    );
                else if (crop === 'corn') {
                    const top = random.range(1.6, 2.2);
                    mesh.tube('cropGreen', at, [at[0], top, at[2]], 0.02, 4);
                    mesh.ellipsoid(
                        'cropGreen',
                        [at[0] + 0.15, top * 0.6, at[2]],
                        [0.25, 0.015, 0.05],
                        [0, 1, 0],
                        0.4,
                        4,
                    );
                    mesh.ellipsoid('cropGold', [at[0], top * 0.7, at[2] + 0.04], [0.025, 0.1, 0.025], [0, 1, 0], 0, 4);
                } else if (crop === 'sunflower') {
                    const top = random.range(1.5, 2.3);
                    mesh.tube('cropGreen', at, [at[0], top, at[2]], 0.025, 4);
                    mesh.disc('fruitYellow', [at[0], at[2]], [0.07, 0.17], top);
                    mesh.disc('deadwood', [at[0], at[2]], [0, 0.07], top + 0.01);
                } else {
                    mesh.tube('cropGreen', at, [at[0], 0.8, at[2]], 0.01, 3);
                    mesh.tube('deadwood', [at[0] + 0.1, 0.07, at[2]], [at[0], 1.4, at[2]], 0.012, 3);
                }
            }
        }
    });

/** A little allotment shed with a water butt beside it: boards, tin, or old doors nailed together. */
export const addPlotShed = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [half, deep] = [random.range(0.8, 1.2), random.range(0.7, 1)];
        const wall: MaterialKey = random.pick([
            'woodPanel',
            'corrugatedGreen',
            'corrugatedRust',
            'deadwood',
            'fairBoards',
        ] as const);
        mesh.box(wall, [-half, 0, -deep], [half, 1.9, deep], ['bottom', 'top']);
        for (const side of [-1, 1])
            mesh.orientedBox(
                random.pick(['corrugatedRust', 'metalRust', 'rubber'] as const),
                [0, 2.12, side * deep * 0.5],
                [half * 2 + 0.3, 0.04, deep + 0.5],
                [side * 0.25, 0, 0],
            );
        mesh.box('darkPaint', [-0.35, 0, deep], [0.35, 1.7, deep + 0.03]);
        mesh.box('glass', [half - 0.02, 0.9, -0.3], [half + 0.02, 1.4, 0.3]);
        if (random.chance(0.6)) {
            const x = half + 0.5;
            mesh.cylinder('plasticRed', [x, 0], 0.28, [0, 0.8], { segments: 10 });
            mesh.cylinder('metalDark', [x, 0], 0.29, [0.8, 0.84], { segments: 10 });
            context.addCircleCollider([x, 0], 0.3);
        }
        context.addBoxCollider({ x0: -half, z0: -deep, x1: half, z1: deep });
    });

/** A field gate standing on its own between two posts, one hinge gone, leaning open on the grass. */
export const addFieldGate = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const width = random.range(2.2, 3.2);
        for (const x of [0, width]) {
            mesh.box('deadwood', [x - 0.09, -0.4, -0.09], [x + 0.09, 1.5, 0.09]);
            context.addCircleCollider([x, 0], 0.1);
        }
        const open = random.range(-0.5, 0.9);
        mesh.withFrame({ position: [0.09, 0], turns: 0, pose: { yaw: open } }, () => {
            for (const y of [0.3, 0.55, 0.8, 1.05, 1.3])
                mesh.box('metalRust', [0, y, -0.02], [width - 0.2, y + 0.05, 0.02]);
            mesh.tube('metalRust', [0, 0.3, 0], [width - 0.2, 1.3, 0], 0.015, 4);
            mesh.box('metalRust', [0, 0.3, -0.02], [0.04, 1.35, 0.02]);
            mesh.box('metalRust', [width - 0.24, 0.3, -0.02], [width - 0.2, 1.35, 0.02]);
        });
    });

/** A row of white hives on legs, lids askew, a few with a frame pulled out and left leaning. */
export const addBeehives = (context: ChunkContext, placement: PropPlacement, count = 4): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        context.addEmitter('beehives', [((count - 1) * 0.9) / 2, 0.6, 0]);
        const body: MaterialKey = random.pick(['plasticWhite', 'fairBlue', 'fairYellow', 'fairCream'] as const);
        for (let hive = 0; hive < count; hive++) {
            const x = hive * 0.9;
            const stories = random.integer(1, 3);
            for (const dx of [-0.2, 0.2]) mesh.box('deadwood', [x + dx - 0.03, 0, -0.2], [x + dx + 0.03, 0.35, 0.2]);
            for (let story = 0; story < stories; story++)
                mesh.roundedBox(
                    body,
                    [x - 0.26, 0.35 + story * 0.24, -0.22],
                    [x + 0.26, 0.35 + (story + 1) * 0.24 - 0.01, 0.22],
                    0.01,
                    1,
                );
            const top = 0.35 + stories * 0.24;
            mesh.orientedBox(
                'metalPaint',
                [x + random.range(-0.04, 0.04), top + 0.03, 0],
                [0.62, 0.04, 0.5],
                [0, random.range(-0.1, 0.1), random.range(-0.05, 0.05)],
            );
            context.addBoxCollider({ x0: x - 0.28, z0: -0.24, x1: x + 0.28, z1: 0.24 });
        }
    });

/** A cattle trough: a long steel tub on blocks, a skin of green water in it, or dry and rusted through. */
export const addTrough = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = random.range(0.8, 1.3);
        mesh.box('metalRust', [-half, 0.15, -0.3], [half, 0.7, -0.27]);
        mesh.box('metalRust', [-half, 0.15, 0.27], [half, 0.7, 0.3]);
        mesh.box('metalRust', [-half, 0.15, -0.3], [-half + 0.03, 0.7, 0.3]);
        mesh.box('metalRust', [half - 0.03, 0.15, -0.3], [half, 0.7, 0.3]);
        mesh.box('metalRust', [-half, 0.12, -0.3], [half, 0.15, 0.3]);
        if (random.chance(0.6)) mesh.box('streamWater', [-half + 0.03, 0.55, -0.27], [half - 0.03, 0.56, 0.27]);
        for (const x of [-half + 0.2, half - 0.2]) mesh.box('concrete', [x - 0.12, 0, -0.25], [x + 0.12, 0.12, 0.25]);
        context.addBoxCollider({ x0: -half, z0: -0.3, x1: half, z1: 0.3 });
    });

/** A wheelbarrow tipped on its nose against a post, or lying with its wheel in the air. */
export const addWheelbarrow = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const colour: MaterialKey = random.pick(['metalRust', 'plasticYellow', 'fairGreen', 'metalDark'] as const);
        mesh.withFrame({ position: [0, 0], turns: 0, pose: { pitch: random.range(0.5, 1.1) } }, () => {
            mesh.roundedBox(colour, [-0.32, 0.3, -0.5], [0.32, 0.55, 0.2], 0.05, 1);
            for (const x of [-0.25, 0.25]) mesh.tube('deadwood', [x, 0.35, -0.2], [x, 0.4, -1.1], 0.022, 5);
            mesh.torus('rubber', [0, 0.2, 0.35], 0.2, 0.05, { axis: 'x' });
        });
        context.addCircleCollider([0, -0.3], 0.5);
    });

/** A few pumpkins and squashes lying in the weeds where the vines gave out. */
export const addPumpkins = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (let gourd = random.integer(2, 6); gourd > 0; gourd--) {
            const size = random.range(0.14, 0.32);
            const at: Vec2 = [random.range(-0.7, 0.7), random.range(-0.7, 0.7)];
            mesh.ellipsoid(
                random.weighted<MaterialKey>({ pumpkin: 4, fruitYellow: 1, cropGreen: 1 }),
                [at[0], size * 0.7, at[1]],
                [size, size * 0.8, size],
                [0, 1, 0],
                random.range(0, 3),
                7,
            );
            mesh.tube('deadwood', [at[0], size * 1.4, at[1]], [at[0] + 0.02, size * 1.6, at[1]], 0.015, 4);
        }
        mesh.tube('cropGreen', [-0.8, 0.03, 0], [0.8, 0.03, random.range(-0.4, 0.4)], 0.012, 4);
    });
