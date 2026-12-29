import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { archHead, extrudeOutline } from '../elements/facadeSite';
import type { MeshBatcher } from '../MeshBatcher';

/** What stands in a basilica: a canopy on turning columns, confessionals and the plinths of its golden saints. */

/** A column of bronze that winds up like smoke from a block of marble, three turns to its gilt capital at `top`. */
const drawWindingColumn = (mesh: MeshBatcher, [x, z]: Vec2, [foot, top]: Vec2, plinth: MaterialKey): void => {
    mesh.box(plinth, [x - 0.42, 0, z - 0.42], [x + 0.42, foot - 0.14, z + 0.42]);
    mesh.box('gold', [x - 0.46, foot - 0.14, z - 0.46], [x + 0.46, foot, z + 0.46]);
    mesh.torus('gold', [x, foot + 0.08, z], 0.3, 0.08, { axis: 'y' });
    const steps = mesh.segments(44, 22);
    const [low, high] = [foot + 0.12, top - 0.5];
    const at = (step: number): Vec3 => {
        const share = Math.min(1, Math.max(0, step / steps));
        const angle = share * Math.PI * 6;
        // It keeps to its axis at either end, so the base and the capital sit square on it.
        const sway = 0.085 * Math.sin(share * Math.PI) ** 0.5;
        return [x + Math.cos(angle) * sway, low + (high - low) * share, z + Math.sin(angle) * sway];
    };
    // Each length runs on a little into the next, or the bends would open between them.
    for (let step = 0; step < steps; step++) mesh.tube('brass', at(step - 0.35), at(step + 1.35), 0.22, 10);
    for (const share of [0.33, 0.66]) {
        const [cx, y, cz] = at(Math.round(steps * share));
        mesh.torus('gold', [cx, y, cz], 0.23, 0.045, { axis: 'y' });
    }
    mesh.lathe(
        'gold',
        [x, high, z],
        [
            [0.2, 0],
            [0.24, 0.06],
            [0.22, 0.12],
            [0.36, 0.42],
            [0.42, 0.44],
            [0.42, 0.5],
            [0, 0.5],
        ],
        12,
    );
};

/**
 * A canopy with nothing under it: four winding columns `reach` from its middle, a gilt cornice hung with a scalloped
 * valance, and four ribs that rise over it in a double curve to a golden ball `height` up.
 */
export const addCanopy = (context: ChunkContext, placement: PropPlacement, reach: number, height: number): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const [foot, eaves] = [1.3, height * 0.64];
        for (const x of [-reach, reach])
            for (const z of [-reach, reach]) {
                drawWindingColumn(mesh, [x, z], [foot, eaves], context.info.zone.materials.wallLower);
                context.addBoxCollider(rectAround([x, z], 0.46), { top: eaves });
            }
        const out = reach + 0.5;
        const beams: [Vec3, Vec3][] = [
            [
                [-out, eaves, -out],
                [out, eaves + 0.5, -reach + 0.3],
            ],
            [
                [-out, eaves, reach - 0.3],
                [out, eaves + 0.5, out],
            ],
            [
                [-out, eaves, -reach + 0.3],
                [-reach + 0.3, eaves + 0.5, reach - 0.3],
            ],
            [
                [reach - 0.3, eaves, -reach + 0.3],
                [out, eaves + 0.5, reach - 0.3],
            ],
        ];
        for (const [low, high] of beams) mesh.box('brass', low, high);
        for (const [level, reached] of [
            [eaves + 0.5, 0.1],
            [eaves - 0.05, 0.05],
        ])
            for (const side of [-1, 1]) {
                const [near, far] = [out - 0.1, out + reached];
                mesh.box('gold', [-far, level, side * near], [far, level + 0.1, side * far]);
                mesh.box('gold', [side * near, level, -far], [side * far, level + 0.1, far]);
            }
        const scallops = Math.round((out * 2) / 0.42);
        for (let scallop = 0; scallop < scallops; scallop++) {
            const along = -out + ((scallop + 0.5) * out * 2) / scallops;
            for (const side of [-1, 1]) {
                mesh.cylinder('gold', [along, side * out], 0.035, [eaves - 0.52, eaves - 0.44], { segments: 6 });
                mesh.cylinder('gold', [side * out, along], 0.035, [eaves - 0.52, eaves - 0.44], { segments: 6 });
                mesh.box(
                    'velvet',
                    [along - 0.17, eaves - 0.44, side * out - 0.02],
                    [along + 0.17, eaves, side * out + 0.02],
                );
                mesh.box(
                    'velvet',
                    [side * out - 0.02, eaves - 0.44, along - 0.17],
                    [side * out + 0.02, eaves, along + 0.17],
                );
            }
        }
        const crown = height - 0.5;
        const rib = (share: number): Vec2 => [
            (reach + 0.1) * (1 - share) ** 1.5 * (1 + 0.35 * Math.sin(share * Math.PI)) + 0.16 * share,
            eaves + 0.55 + (crown - eaves - 0.55) * share,
        ];
        for (const [sx, sz] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
        ])
            for (let step = 0; step < 9; step++) {
                const [a, b] = [rib(step / 9), rib((step + 1) / 9)];
                mesh.tube('gold', [sx * a[0], a[1], sz * a[0]], [sx * b[0], b[1], sz * b[0]], 0.13, 7);
            }
        mesh.sphere('gold', [0, height - 0.24, 0], 0.36, 14);
    });

/** How wide, how deep and how tall a confessional is. */
export const confessionalSize = { width: 2.5, depth: 1.15, height: 3.3 } as const;

/** The dark of a niche of a confessional from `x0` to `x1`, an arched frame round it, a step to kneel on and a grille beside. */
const drawKneelingNiche = (mesh: MeshBatcher, [x0, x1]: Vec2, front: number): void => {
    const [half, middle] = [(x1 - x0) / 2, (x0 + x1) / 2];
    const head = archHead('round', [x0, x1], 2.35 - half, 8);
    extrudeOutline(mesh, 'inkBlack', [[x0, 0.18], ...head, [x1, 0.18]], [front, front + 0.012]);
    mesh.box('grandLeather', [x0 + 0.05, 0.1, front], [x1 - 0.05, 0.26, front + 0.2]);
    mesh.torus('gold', [middle, 2.35 - half, front + 0.02], half + 0.03, 0.025, { axis: 'z', arc: Math.PI });
    for (const x of [x0 - 0.03, x1 + 0.03])
        mesh.box('gold', [x - 0.02, 0.18, front], [x + 0.02, 2.35 - half, front + 0.04]);
};

/**
 * A confessional of dark oak and gilt, facing +z: a curtain drawn over the seat in the middle and a dark niche to kneel in
 * at either side, under a broken pediment. `isOccupied` has a light on behind the curtain, and a small red lamp over it.
 */
export const addConfessional = (context: ChunkContext, placement: PropPlacement, isOccupied: boolean): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const { width, depth, height } = confessionalSize;
        const [half, front] = [width / 2, depth / 2 - 0.12];
        const wood: MaterialKey = 'oakDoor';
        mesh.box(wood, [-half, 0, -depth / 2], [half, 2.75, front]);
        mesh.box(wood, [-half - 0.08, 0, -depth / 2], [half + 0.08, 0.1, front + 0.26]);
        for (const x of [-half + 0.06, -0.47, 0.47, half - 0.06]) {
            mesh.box(wood, [x - 0.06, 0.1, front], [x + 0.06, 2.62, front + 0.09]);
            mesh.box('gold', [x - 0.075, 2.44, front], [x + 0.075, 2.62, front + 0.11]);
        }
        for (const side of [-1, 1]) drawKneelingNiche(mesh, side < 0 ? [-half + 0.2, -0.6] : [0.6, half - 0.2], front);

        const curtain: MaterialKey = 'velvet';
        const folds = 9;
        for (let fold = 0; fold < folds; fold++) {
            const x = -0.36 + (0.72 * (fold + 0.5)) / folds;
            mesh.cylinder(curtain, [x, front + 0.02], 0.052, [isOccupied ? 0.42 : 0.2, 2.2], { segments: 7 });
        }
        mesh.tube('gold', [-0.42, 2.22, front + 0.05], [0.42, 2.22, front + 0.05], 0.018, 6);
        mesh.box('gold', [-half - 0.1, 2.62, -depth / 2], [half + 0.1, 2.7, front + 0.14]);
        mesh.box(wood, [-half - 0.14, 2.7, -depth / 2], [half + 0.14, 2.86, front + 0.18]);
        for (const side of [-1, 1])
            extrudeOutline(
                mesh,
                wood,
                [
                    [side * (half + 0.14), 2.86],
                    [side * 0.34, height],
                    [side * 0.34, height - 0.12],
                    [side * (half - 0.2), 2.86],
                ],
                [front - 0.1, front + 0.16],
            );
        mesh.sphere('gold', [0, 3.02, front + 0.02], 0.14, 10);
        mesh.box('gold', [-0.05, 2.86, front - 0.03], [0.05, 2.92, front + 0.07]);
        if (isOccupied) {
            // The curtain stops short of the floor, and the light comes out under it.
            mesh.box('candleFlame', [-0.36, 0.13, front + 0.005], [0.36, 0.42, front + 0.015]);
            mesh.sphere('warningRed', [0, 2.38, front + 0.09], 0.045, 8);
            context.addLight([0, 0.4, front + 0.5], {
                color: 0xffb768,
                candela: 9,
                behavior: steadyLight,
            });
        }
        context.addBoxCollider(
            { x0: -half - 0.08, z0: -depth / 2, x1: half + 0.08, z1: front + 0.26 },
            { top: height },
        );
    });

/** A plinth `height` tall for a saint twice life size: porphyry between a moulded foot and cap, a gilt frame on every face. */
export const addSaintPlinth = (
    context: ChunkContext,
    placement: PropPlacement,
    height: number,
    stone: MaterialKey,
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.box('basilicaMarble', [-0.82, 0, -0.82], [0.82, 0.16, 0.82]);
        mesh.box('basilicaMarble', [-0.76, 0.16, -0.76], [0.76, 0.26, 0.76]);
        mesh.box(stone, [-0.68, 0.26, -0.68], [0.68, height - 0.16, 0.68]);
        mesh.box('basilicaMarble', [-0.78, height - 0.16, -0.78], [0.78, height, 0.78]);
        const [low, high] = [0.36, height - 0.26];
        for (const side of [-1, 1]) {
            const [near, far] = [side * 0.68, side * 0.7];
            for (const level of [low, high - 0.04]) {
                mesh.box('gold', [-0.56, level, near], [0.56, level + 0.04, far]);
                mesh.box('gold', [near, level, -0.56], [far, level + 0.04, 0.56]);
            }
            for (const edge of [-0.56, 0.52]) {
                mesh.box('gold', [edge, low, near], [edge + 0.04, high, far]);
                mesh.box('gold', [near, low, edge], [far, high, edge + 0.04]);
            }
        }
        context.addBoxCollider(rectAround([0, 0], 0.82), { top: height });
    });
