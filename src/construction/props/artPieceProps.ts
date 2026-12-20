import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { ellipsoid, roundCone, smoothUnion } from '../sculpt/sdf';
import { drawChairShape } from './sculptureProps';

/**
 * Pieces of modern and surreal sculpture for a gallery's great rooms: mirrored blobs, steel to walk
 * between, a walking figure, stacks, giants' things. Each faces +z in its frame, claims its own floor with
 * colliders, and keeps its finer parts to `withDetail`.
 */

/** A polished blob, a bean or a pair of lobes, reflecting the whole room round it. Unit tall. */
const mirrorBlobSolid = (shape: number) => {
    if (shape === 0)
        return smoothUnion(
            0.25,
            ellipsoid([0, 0.38, 0], [0.55, 0.38, 0.4]),
            ellipsoid([0.35, 0.55, 0.1], [0.4, 0.45, 0.35]),
        );
    if (shape === 1)
        return smoothUnion(
            0.2,
            roundCone([-0.5, 0.3, 0], [0.4, 0.55, 0], 0.3, 0.4),
            roundCone([0.4, 0.55, 0], [0.1, 0.9, 0.1], 0.4, 0.1),
        );
    return smoothUnion(
        0.3,
        ellipsoid([-0.3, 0.4, 0], [0.45, 0.4, 0.45]),
        ellipsoid([0.3, 0.3, 0.1], [0.4, 0.3, 0.4]),
        ellipsoid([0, 0.75, -0.05], [0.3, 0.25, 0.3]),
    );
};

/** A mirror-polished blob of `height`, the room folded into its skin. */
export const addMirrorBlob = (
    context: ChunkContext,
    placement: PropPlacement,
    height: number,
    material: MaterialKey = 'chrome',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const shape = random.integer(0, 2);
        mesh.withFrame({ position: [0, 0], turns: 0, pose: { scale: height } }, () =>
            mesh.sculpture(material, `mirrorBlob:${shape}`, 0.05, () => mirrorBlobSolid(shape)),
        );
        context.addCircleCollider([0, 0], height * 0.5);
    });

/**
 * Two tall sheets of steel swept in a curve, a gap between them just wide enough to walk, the way a
 * ribbon of metal is bent into a spiral or an S. `length` is how far they run.
 */
export const addSteelWalls = (
    context: ChunkContext,
    placement: PropPlacement,
    height: number,
    material: MaterialKey = 'rustedTank',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const length = height * 1.6;
        const [gap, bend, sweep] = [random.range(1.3, 1.8), random.range(0.25, 0.5), random.pick([-1, 1] as const)];
        const steps = 14;
        for (const side of [-1, 1]) {
            let previous: [number, number] | undefined;
            for (let step = 0; step <= steps; step++) {
                const t = step / steps - 0.5;
                const z = t * length;
                const centre = Math.sin(t * Math.PI * 1.6) * length * bend * 0.4 * sweep;
                const lean = Math.cos(t * Math.PI * 1.6) * 0.6 * sweep;
                const x = centre + side * gap * 0.5 * (1 + 0.15 * Math.sin(t * 5));
                if (previous) {
                    const [dx, dz] = [x - previous[0], z - previous[1]];
                    const heading = Math.atan2(dx, dz);
                    mesh.orientedBox(
                        material,
                        [(x + previous[0]) / 2, height * 0.5, (z + previous[1]) / 2],
                        [0.06, height, Math.hypot(dx, dz) + 0.03],
                        [lean * 0.04, heading, 0],
                    );
                    context.addCircleCollider([(x + previous[0]) / 2, (z + previous[1]) / 2], 0.22);
                }
                previous = [x, z];
            }
        }
    });

/** A figure too thin for its height, striding, arms hanging: all long bones and a small head. */
export const addWalkingFigure = (
    context: ChunkContext,
    placement: PropPlacement,
    height: number,
    material: MaterialKey = 'bronze',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const stride = random.range(0.18, 0.3) * height;
        const hip = height * 0.5;
        const shoulder = height * 0.85;
        const base = random.pick(['basalt', 'concrete'] as const);
        mesh.cylinder(base, [0, 0], stride * 1.4, [0, 0.12], { segments: 16 });
        for (const side of [-1, 1]) {
            mesh.taperedTube(
                material,
                [0, hip, side * 0.04],
                [side * stride * 0.0, 0.12, side * stride],
                [0.045, 0.035],
                7,
            );
            mesh.taperedTube(
                material,
                [0, shoulder, side * 0.12],
                [side * stride * -0.1, hip + 0.1, -side * stride * 0.5],
                [0.03, 0.025],
                6,
            );
        }
        mesh.taperedTube(material, [0, hip, 0], [0, shoulder, 0], [0.07, 0.09], 8);
        mesh.sphere(material, [0, height * 0.93, 0], height * 0.03, 10);
        mesh.tube(material, [0, shoulder, 0], [0, height * 0.9, 0], 0.02, 6);
        context.addCircleCollider([0, 0], stride * 1.2);
    });

/** Boxes stacked askew, each a different weight and finish, as though a warehouse had been sorted by a poet. */
export const addBoxStack = (context: ChunkContext, placement: PropPlacement, height: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const finishes = ['concrete', 'plasticWhite', 'galleryBlack', 'plasticRed', 'chrome', 'teak'] as const;
        const mono = random.chance(0.5) ? random.pick(finishes) : undefined;
        let top = 0;
        let size = height * random.range(0.28, 0.36);
        const reach = size;
        while (top + size * 0.6 < height) {
            const [offsetX, offsetZ] = [random.range(-0.25, 0.25) * size, random.range(-0.25, 0.25) * size];
            const flat = random.range(0.5, 1) * size;
            mesh.orientedBox(
                mono ?? random.pick(finishes),
                [offsetX, top + flat / 2, offsetZ],
                [size, flat, size * random.range(0.8, 1.2)],
                [0, random.range(-0.7, 0.7), 0],
                0.02,
            );
            top += flat;
            size *= random.range(0.7, 0.95);
        }
        context.addBoxCollider({ x0: -reach * 0.62, z0: -reach * 0.62, x1: reach * 0.62, z1: reach * 0.62 });
    });

/** A great apple, a light bulb or a chair too large to sit on, set on the floor with a little shadow of plinth. */
export const addGiantObject = (
    context: ChunkContext,
    placement: PropPlacement,
    kind: 'apple' | 'bulb' | 'chair',
    height: number,
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        if (kind === 'apple') {
            const radius = height * 0.4;
            const material = random.pick(['plasticRed', 'plasticYellow', 'jade'] as const);
            mesh.ellipsoid(material, [0, radius * 0.9, 0], [radius, radius * 0.9, radius], [0, 1, 0], 0, 22);
            mesh.tube('teak', [0, radius * 1.7, 0], [radius * 0.12, height * 0.97, 0], radius * 0.05, 8);
            mesh.ellipsoid(
                'jade',
                [radius * 0.3, height * 0.93, 0],
                [radius * 0.28, radius * 0.04, radius * 0.14],
                [0, 1, 0],
                0.4,
                10,
            );
            context.addCircleCollider([0, 0], radius);
        } else if (kind === 'bulb') {
            const radius = height * 0.3;
            mesh.sphere('plasticWhite', [0, height - radius, 0], radius, 22);
            mesh.taperedTube(
                'plasticWhite',
                [0, height - radius * 1.7, 0],
                [0, height * 0.35, 0],
                [radius * 0.55, radius * 0.35],
                16,
            );
            mesh.cylinder('brass', [0, 0.15], radius * 0.35, [height * 0.18, height * 0.38], { segments: 16 });
            mesh.cylinder('metalDark', [0, 0.15], radius * 0.28, [0, height * 0.18], { segments: 16 });
            context.addCircleCollider([0, 0], radius * 0.8);
        } else {
            const scale = height / 0.95;
            mesh.withFrame(
                { position: [0, 0], turns: 0, pose: { scale } },
                () => drawChairShape(mesh, 'teak', false, 'slats'),
                0,
            );
            context.addBoxCollider({ x0: -0.3 * scale, z0: -0.3 * scale, x1: 0.3 * scale, z1: 0.3 * scale });
        }
    });

/** A beast on stilts: a heavy body held high on six or eight impossibly thin legs, a long neck and a head. */
export const addLongLegged = (
    context: ChunkContext,
    placement: PropPlacement,
    height: number,
    material: MaterialKey = 'bronze',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const body = height * 0.7;
        const reach = height * 0.32;
        mesh.ellipsoid(material, [0, body, 0], [reach, height * 0.1, reach * 0.55], [0, 1, 0], 0, 16);
        const legs = random.pick([4, 6] as const);
        for (let leg = 0; leg < legs; leg++) {
            const along = (leg % (legs / 2)) / (legs / 2 - 1 || 1) - 0.5;
            const side = leg < legs / 2 ? -1 : 1;
            const hip: [number, number, number] = [along * reach * 1.4, body - 0.05, side * reach * 0.35];
            const foot: [number, number, number] = [
                hip[0] + random.range(-0.5, 0.5) * 0.5,
                0.02,
                side * reach * random.range(0.6, 0.9),
            ];
            mesh.taperedTube(material, hip, foot, [0.04, 0.02], 6);
        }
        const head: [number, number, number] = [reach * 1.05, height * 0.98, 0];
        mesh.taperedTube(material, [reach * 0.8, body + 0.05, 0], head, [0.09, 0.05], 8);
        mesh.ellipsoid(material, head, [0.12, 0.08, 0.08], [0, 1, 0], -0.4, 10);
        context.addCircleCollider([0, 0], reach * 0.7);
    });

/** A rectangle of bricks laid flat on the floor, two courses deep, with nothing built of them. */
export const addBrickPile = (context: ChunkContext, placement: PropPlacement, length: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const [rows, columns] = [Math.max(3, Math.round(length / 0.25)), Math.max(4, Math.round(length / 0.12))];
        const [brickLength, brickWidth] = [length / columns, (length * 0.5) / rows];
        const material = random.pick(['brickRed', 'concrete'] as const);
        for (let course = 0; course < 2; course++)
            for (let row = 0; row < rows; row++)
                for (let column = 0; column < columns; column++) {
                    const [x, z] = [-length / 2 + (column + 0.5) * brickLength, -length / 4 + (row + 0.5) * brickWidth];
                    mesh.box(
                        material,
                        [x - brickLength * 0.48, course * 0.07, z - brickWidth * 0.48],
                        [x + brickLength * 0.48, course * 0.07 + 0.065, z + brickWidth * 0.48],
                    );
                }
        context.addBoxCollider({ x0: -length / 2, z0: -length / 4, x1: length / 2, z1: length / 4 });
    });

/** Stones as tall as a person standing in a ring, one or two with a lintel laid across the gap. */
export const addStandingStones = (
    context: ChunkContext,
    placement: PropPlacement,
    diameter: number,
    material: MaterialKey = 'limestone',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const stones = random.integer(7, 9);
        const radius = diameter / 2;
        const heights: number[] = [];
        for (let stone = 0; stone < stones; stone++) {
            const angle = (stone / stones) * Math.PI * 2;
            const tall = random.range(1.6, 2.6);
            heights.push(tall);
            const [x, z] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
            mesh.orientedBox(
                material,
                [x, tall / 2, z],
                [random.range(0.5, 0.8), tall, random.range(0.3, 0.5)],
                [random.range(-0.04, 0.04), -angle + random.range(-0.15, 0.15), random.range(-0.04, 0.04)],
                0.06,
            );
            context.addCircleCollider([x, z], 0.35);
        }
        if (random.chance(0.6)) {
            const [a, b] = [0, 1];
            const [ax, az] = [
                Math.cos((a / stones) * Math.PI * 2) * radius,
                Math.sin((a / stones) * Math.PI * 2) * radius,
            ];
            const [bx, bz] = [
                Math.cos((b / stones) * Math.PI * 2) * radius,
                Math.sin((b / stones) * Math.PI * 2) * radius,
            ];
            const top = Math.min(heights[a], heights[b]);
            mesh.orientedBox(
                material,
                [(ax + bx) / 2, top + 0.15, (az + bz) / 2],
                [Math.hypot(ax - bx, az - bz) + 0.5, 0.3, 0.45],
                [0, Math.atan2(-(bz - az), bx - ax), 0],
                0.05,
            );
        }
    });

/** A totem of stacked carved blocks and discs, wings and beaks jutting from its sides. */
export const addTotem = (context: ChunkContext, placement: PropPlacement, height: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const wood = random.pick(['teak', 'terracotta', 'plasterCast'] as const);
        const paint = random.pick(['plasticRed', 'galleryBlack', 'plasticYellow'] as const);
        mesh.cylinder('basalt', [0, 0], 0.4, [0, 0.12], { segments: 14 });
        let y = 0.12;
        let index = 0;
        while (y < height - 0.4) {
            const piece = random.pick(['block', 'disc', 'face', 'wings'] as const);
            const tall = random.range(0.3, 0.55);
            const colour = index % 3 === 1 ? paint : wood;
            if (piece === 'block') mesh.roundedBox(colour, [-0.22, y, -0.22], [0.22, y + tall, 0.22], 0.03, 1);
            else if (piece === 'disc') mesh.cylinder(colour, [0, 0.3], 0.3, [y, y + tall * 0.5], { segments: 14 });
            else if (piece === 'face') {
                mesh.roundedBox(colour, [-0.25, y, -0.25], [0.25, y + tall, 0.25], 0.04, 1);
                mesh.tube('galleryBlack', [-0.12, y + tall * 0.7, 0.26], [0.12, y + tall * 0.7, 0.26], 0.03, 6);
                mesh.taperedTube(
                    'galleryBlack',
                    [0, y + tall * 0.55, 0.26],
                    [0, y + tall * 0.25, 0.4],
                    [0.05, 0.02],
                    6,
                );
            } else {
                mesh.roundedBox(colour, [-0.16, y, -0.16], [0.16, y + tall, 0.16], 0.03, 1);
                mesh.orientedBox(paint, [-0.5, y + tall * 0.6, 0], [0.7, 0.04, 0.3], [0, 0, 0.25]);
                mesh.orientedBox(paint, [0.5, y + tall * 0.6, 0], [0.7, 0.04, 0.3], [0, 0, -0.25]);
            }
            y += tall;
            index++;
        }
        context.addCircleCollider([0, 0], 0.45);
    });

/**
 * A helix of brass wire turning slowly in the air, hung from the ceiling on a single line and wide at its
 * lowest turn. Needs a ceiling at least 4 m up.
 */
export const addHangingSpiral = (context: ChunkContext, placement: PropPlacement, diameter: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const ceiling = context.ceilingHeight;
        const bottom = Math.max(2.3, ceiling - random.range(2.2, 3));
        const turns = random.range(3, 4.5);
        const steps = Math.round(turns * 16);
        const material = random.pick(['brass', 'chrome', 'plasticRed'] as const);
        mesh.tube('metalDark', [0, ceiling, 0], [0, ceiling - 0.9, 0], 0.01, 5);
        let previous: [number, number, number] | undefined;
        for (let step = 0; step <= steps; step++) {
            const t = step / steps;
            const angle = t * turns * Math.PI * 2;
            const radius = (diameter / 2) * (0.08 + 0.92 * t);
            const point: [number, number, number] = [
                Math.cos(angle) * radius,
                ceiling - 0.9 - t * (ceiling - 0.9 - bottom),
                Math.sin(angle) * radius,
            ];
            if (previous) mesh.tube(material, previous, point, 0.018 + 0.012 * t, 5);
            previous = point;
        }
    });

/** A low round white plinth `radius` across and `height` tall, a thin shadow gap at its foot; returns its top. */
export const drawRoundPlinth = (
    mesh: ChunkContext['mesh'],
    radius: number,
    height: number,
    material: MaterialKey = 'galleryWhite',
): number => {
    mesh.cylinder('galleryBlack', [0, 0], radius - 0.03, [0, 0.04], { segments: 28 });
    mesh.cylinder(material, [0, 0], radius, [0.04, height], { segments: 28 });
    return height;
};

/** A low round white plinth to stand a piece on: lift the piece by the height this returns, by `elevation`. */
export const addRoundPlinth = (
    context: ChunkContext,
    placement: PropPlacement,
    radius: number,
    height = 0.18,
): number => {
    context.withFrame(placement, () => {
        drawRoundPlinth(context.mesh, radius, height);
        context.addCircleCollider([0, 0], radius);
    });
    return height;
};

/**
 * A round tower of old radios and television sets stacked in tiers, their dials still lit amber and their
 * screens a cold blue: a column of voices that have gone quiet, meant for a dark room.
 */
export const addRadioTower = (context: ChunkContext, placement: PropPlacement, height: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const tiers = Math.max(4, Math.round(height / 0.34));
        const radius = height * 0.17;
        mesh.cylinder('metalDark', [0, 0], radius * 0.8, [0, height], { segments: 16 });
        const finishes = ['teak', 'plasticBeige', 'metalDark', 'woodPanel', 'plasticWhite'] as const;
        for (let tier = 0; tier < tiers; tier++) {
            const t = tier / tiers;
            const ring = radius * (1 - 0.18 * Math.sin(t * Math.PI * 0.9));
            const count = Math.max(8, Math.round(ring * 9));
            const [bottom, tall] = [t * height, height / tiers];
            const offset = random.range(0, Math.PI);
            for (let item = 0; item < count; item++) {
                const angle = offset + ((item + (tier % 2) * 0.5) / count) * Math.PI * 2;
                const wide = ((ring * Math.PI * 2) / count) * 0.92;
                const depth = random.range(0.16, 0.24);
                const x = Math.cos(angle) * (ring - depth * 0.3);
                const z = Math.sin(angle) * (ring - depth * 0.3);
                const turn = -angle + Math.PI / 2;
                mesh.orientedBox(
                    random.pick(finishes),
                    [x, bottom + tall * 0.5, z],
                    [wide, tall * random.range(0.8, 0.97), depth],
                    [0, turn, 0],
                    0.012,
                );
                const [fx, fz] = [Math.cos(angle) * (ring + depth * 0.2), Math.sin(angle) * (ring + depth * 0.2)];
                if (!random.chance(0.78)) continue;

                mesh.orientedBox(
                    random.chance(0.3) ? 'screenGlow' : 'litWindow',
                    [fx, bottom + tall * 0.5, fz],
                    [wide * 0.55, tall * 0.2, 0.01],
                    [0, turn, 0],
                );
            }
        }
        context.addCircleCollider([0, 0], radius * 1.2);
    });

/**
 * A creature of impossible size standing on eight thin legs, each bent at two joints and rising over its
 * own height before it comes down, its body hung beneath the arch, for a vast hall. `span` is how far it
 * reaches across.
 */
export const addGiantSpider = (
    context: ChunkContext,
    placement: PropPlacement,
    height: number,
    material: MaterialKey = 'metalDark',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const reach = height * 1.1;
        const body = height * 0.55;
        mesh.ellipsoid(material, [0, body, 0], [height * 0.13, height * 0.1, height * 0.2], [0, 1, 0], 0, 18);
        mesh.ellipsoid(
            material,
            [0, body + height * 0.02, -height * 0.18],
            [height * 0.07, height * 0.06, height * 0.08],
            [0, 1, 0],
            0,
            12,
        );
        for (let leg = 0; leg < 8; leg++) {
            const side = leg < 4 ? -1 : 1;
            const spread = ((leg % 4) / 3 - 0.5) * 2.2;
            const angle = Math.PI / 2 + spread * 0.7;
            const out = side * Math.sin(angle);
            const hip: [number, number, number] = [side * height * 0.09, body, spread * height * 0.1];
            const knee: [number, number, number] = [
                hip[0] + side * reach * 0.38,
                height * random.range(0.95, 1.05),
                hip[2] + spread * reach * 0.22,
            ];
            const foot: [number, number, number] = [
                knee[0] + out * reach * 0.3 + side * reach * 0.12,
                0.03,
                knee[2] + spread * reach * 0.2,
            ];
            mesh.taperedTube(material, hip, knee, [0.06, 0.04], 6);
            mesh.taperedTube(material, knee, foot, [0.04, 0.012], 6);
            mesh.sphere(material, knee, 0.06, 7);
            context.addCircleCollider([foot[0], foot[2]], 0.12);
        }
        context.addCircleCollider([0, 0], height * 0.2);
    });

/**
 * A tailor's dress form on a stand, the torso covered all over with small repeated forms, rows of tiny
 * cones, as a thing grows spines. It stands on a low round white plinth.
 */
export const addDressForm = (context: ChunkContext, placement: PropPlacement, height: number): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const radius = height * 0.3;
        const plinth = drawRoundPlinth(mesh, radius * 1.1, 0.2);
        const [hip, shoulder] = [plinth + height * 0.45, plinth + height * 0.82];
        mesh.tube('metalDark', [0, plinth, 0], [0, hip - height * 0.12, 0], 0.025, 6);
        const scale = height * 0.5;
        mesh.withFrame(
            { position: [0, 0], turns: 0, pose: { scale } },
            () => {
                mesh.sculpture('plasterCast', 'dressForm', 0.03, () =>
                    smoothUnion(
                        0.12,
                        roundCone([0, 0.0, 0], [0, 0.35, 0], 0.17, 0.12),
                        roundCone([0, 0.35, 0], [0, 0.7, 0], 0.12, 0.16),
                        ellipsoid([0, 0.78, 0], [0.07, 0.05, 0.05]),
                    ),
                );
            },
            plinth + height * 0.18,
        );
        const form = random.pick(['plasticRed', 'galleryBlack', 'brass', 'plasticYellow'] as const);
        context.withDetail(
            'spines',
            () => {
                for (let row = 0; row < 11; row++) {
                    const y = hip - height * 0.14 + (row / 10) * (shoulder - hip + height * 0.2);
                    const waist = 0.5 + 0.5 * Math.abs(Math.cos((row / 10) * Math.PI));
                    const ring = height * (0.115 + 0.03 * waist);
                    const count = 14;
                    for (let spike = 0; spike < count; spike++) {
                        const angle = ((spike + (row % 2) * 0.5) / count) * Math.PI * 2;
                        const base: [number, number, number] = [Math.cos(angle) * ring, y, Math.sin(angle) * ring];
                        mesh.taperedTube(form, base, [base[0] * 1.35, y + 0.025, base[2] * 1.35], [0.018, 0.002], 5);
                    }
                }
            },
            true,
        );
        context.addCircleCollider([0, 0], radius * 1.1);
    });
