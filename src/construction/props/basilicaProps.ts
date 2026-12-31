import { type ScanId, scans } from '../../design/scans';
import type { MaterialKey } from '../../materials/materialCatalog';
import { cornersRound } from '../../shared/geometry';
import { clamp, lerp } from '../../shared/math';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { fireLight, steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { archHead, extrudeOutline } from '../elements/facadeSite';
import type { MeshBatcher } from '../MeshBatcher';
import { drawCandle } from './catacombProps';

/**
 * What stands in a basilica: a canopy on turning columns, an altarpiece under a burst of golden rays, confessionals, lamps on
 * chains, candlesticks as tall as a man, and gilded sculptures with the plinths they stand on.
 */

/** A column of bronze that winds up like smoke from a block of marble, three turns to its gilt capital at `top`. */
const drawWindingColumn = (mesh: MeshBatcher, at: Vec2, [foot, top]: Vec2, plinth: MaterialKey): void => {
    const [x, z] = at;
    mesh.box(plinth, [x - 0.42, 0, z - 0.42], [x + 0.42, foot - 0.14, z + 0.42]);
    mesh.box('basilicaGold', [x - 0.46, foot - 0.14, z - 0.46], [x + 0.46, foot, z + 0.46]);
    mesh.withFrame({ position: at, turns: 0 }, () => drawWindingShaft(mesh, [foot, top]));
};

/** The column itself, between `foot` and `top` over the current frame's origin. */
const drawWindingShaft = (mesh: MeshBatcher, [foot, top]: Vec2): void => {
    const [x, z] = [0, 0];
    mesh.torus('basilicaGold', [x, foot + 0.08, z], 0.3, 0.08, { axis: 'y' });
    const steps = mesh.segments(44, 22);
    const [low, high] = [foot + 0.12, top - 0.5];
    const at = (step: number): Vec3 => {
        const share = clamp(step / steps, 0, 1);
        const angle = share * Math.PI * 6;
        // It keeps to its axis at either end, so the base and the capital sit square on it.
        const sway = 0.085 * Math.sin(share * Math.PI) ** 0.5;
        return [x + Math.cos(angle) * sway, lerp(low, high, share), z + Math.sin(angle) * sway];
    };
    // Each length runs on a little into the next, or the bends would open between them.
    for (let step = 0; step < steps; step++) mesh.tube('brass', at(step - 0.35), at(step + 1.35), 0.22, 10);
    for (const share of [0.33, 0.66]) {
        const [cx, y, cz] = at(Math.round(steps * share));
        mesh.torus('basilicaGold', [cx, y, cz], 0.23, 0.045, { axis: 'y' });
    }
    mesh.lathe(
        'basilicaGold',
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
                mesh.box('basilicaGold', [-far, level, side * near], [far, level + 0.1, side * far]);
                mesh.box('basilicaGold', [side * near, level, -far], [side * far, level + 0.1, far]);
            }
        const scallops = Math.round((out * 2) / 0.42);
        for (let scallop = 0; scallop < scallops; scallop++) {
            const along = -out + ((scallop + 0.5) * out * 2) / scallops;
            for (const side of [-1, 1]) {
                mesh.cylinder('basilicaGold', [along, side * out], 0.035, [eaves - 0.52, eaves - 0.44], {
                    segments: 6,
                });
                mesh.cylinder('basilicaGold', [side * out, along], 0.035, [eaves - 0.52, eaves - 0.44], {
                    segments: 6,
                });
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
        for (const [sx, sz] of cornersRound)
            for (let step = 0; step < 9; step++) {
                const [a, b] = [rib(step / 9), rib((step + 1) / 9)];
                mesh.tube('basilicaGold', [sx * a[0], a[1], sz * a[0]], [sx * b[0], b[1], sz * b[0]], 0.13, 7);
            }
        mesh.sphere('basilicaGold', [0, height - 0.24, 0], 0.36, 14);
    });

/** How wide, how deep and how tall a confessional is. */
export const confessionalSize = { width: 2.5, depth: 1.15, height: 3.3 } as const;

/** The dark of a niche of a confessional from `x0` to `x1`, an arched frame round it, a step to kneel on and a grille beside. */
const drawKneelingNiche = (mesh: MeshBatcher, [x0, x1]: Vec2, front: number): void => {
    const [half, middle] = [(x1 - x0) / 2, (x0 + x1) / 2];
    const head = archHead('round', [x0, x1], 2.35 - half, 8);
    extrudeOutline(mesh, 'inkBlack', [[x0, 0.18], ...head, [x1, 0.18]], [front, front + 0.012]);
    mesh.box('grandLeather', [x0 + 0.05, 0.1, front], [x1 - 0.05, 0.26, front + 0.2]);
    mesh.torus('basilicaGold', [middle, 2.35 - half, front + 0.02], half + 0.03, 0.025, { axis: 'z', arc: Math.PI });
    for (const x of [x0 - 0.03, x1 + 0.03])
        mesh.box('basilicaGold', [x - 0.02, 0.18, front], [x + 0.02, 2.35 - half, front + 0.04]);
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
            mesh.box('basilicaGold', [x - 0.075, 2.44, front], [x + 0.075, 2.62, front + 0.11]);
        }
        for (const side of [-1, 1]) drawKneelingNiche(mesh, side < 0 ? [-half + 0.2, -0.6] : [0.6, half - 0.2], front);

        const curtain: MaterialKey = 'velvet';
        const folds = 9;
        for (let fold = 0; fold < folds; fold++) {
            const x = -0.36 + (0.72 * (fold + 0.5)) / folds;
            mesh.cylinder(curtain, [x, front + 0.02], 0.052, [isOccupied ? 0.42 : 0.2, 2.2], { segments: 7 });
        }
        mesh.tube('basilicaGold', [-0.42, 2.22, front + 0.05], [0.42, 2.22, front + 0.05], 0.018, 6);
        mesh.box('basilicaGold', [-half - 0.1, 2.62, -depth / 2], [half + 0.1, 2.7, front + 0.14]);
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
        mesh.sphere('basilicaGold', [0, 3.02, front + 0.02], 0.14, 10);
        mesh.box('basilicaGold', [-0.05, 2.86, front - 0.03], [0.05, 2.92, front + 0.07]);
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
                mesh.box('basilicaGold', [-0.56, level, near], [0.56, level + 0.04, far]);
                mesh.box('basilicaGold', [near, level, -0.56], [far, level + 0.04, 0.56]);
            }
            for (const edge of [-0.56, 0.52]) {
                mesh.box('basilicaGold', [edge, low, near], [edge + 0.04, high, far]);
                mesh.box('basilicaGold', [near, low, edge], [far, high, edge + 0.04]);
            }
        }
        context.addBoxCollider(rectAround([0, 0], 0.82), { top: height });
    });

/** A sculpture scanned in a museum, cast in gold, `height` tall, its feet at the current frame's origin and facing +z. */
export const drawGilded = (mesh: MeshBatcher, scan: ScanId, height: number, isFar = false): void =>
    mesh.withFrame({ position: [0, 0], turns: 0, pose: { scale: height / scans[scan].height } }, () =>
        mesh.scan('basilicaGold', scan, isFar),
    );

/** A lamp that burns before an altar day and night: a pierced golden bowl on three chains from `top`, a red glass in it. */
export const addSanctuaryLamp = ({ mesh }: ChunkContext, [x, top, z]: Vec3, bottom: number): void => {
    const rim = bottom + 0.42;
    const gather = Math.min(top, rim + 1.1);
    if (top > gather) mesh.tube('basilicaGold', [x, gather, z], [x, top, z], 0.014, 5);
    mesh.sphere('basilicaGold', [x, gather, z], 0.05, 8);
    for (let chain = 0; chain < 3; chain++) {
        const angle = (chain / 3) * Math.PI * 2;
        mesh.tube(
            'basilicaGold',
            [x + Math.cos(angle) * 0.24, rim, z + Math.sin(angle) * 0.24],
            [x, gather, z],
            0.009,
            4,
        );
    }
    mesh.lathe(
        'basilicaGold',
        [x, bottom, z],
        [
            [0, -0.16],
            [0.035, -0.14],
            [0.02, -0.08],
            [0.09, 0],
            [0.2, 0.12],
            [0.23, 0.26],
            [0.17, 0.33],
            [0.26, 0.42],
            [0.22, 0.42],
            [0.12, 0.34],
        ],
        14,
    );
    mesh.cylinder('candleFlame', [x, z], 0.07, [rim - 0.04, rim + 0.1], { segments: 8 });
    mesh.cylinder('warningRed', [x, z], 0.085, [rim - 0.06, rim + 0.03], { segments: 8 });
};

/** A candlestick of gold standing on the floor on three scrolled feet, `height` to its pan, a great candle burning on it. */
export const addGreatCandlestick = (context: ChunkContext, placement: PropPlacement, height = 1.75): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        for (let foot = 0; foot < 3; foot++) {
            const angle = (foot / 3) * Math.PI * 2;
            const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
            mesh.tube('basilicaGold', [cos * 0.08, 0.26, sin * 0.08], [cos * 0.27, 0.06, sin * 0.27], 0.045, 7);
            mesh.sphere('basilicaGold', [cos * 0.29, 0.06, sin * 0.29], 0.06, 8);
        }
        const share = (part: number) => part * height;
        mesh.lathe(
            'basilicaGold',
            [0, 0, 0],
            [
                [0.13, 0.2],
                [0.15, 0.28],
                [0.06, 0.36],
                [0.1, share(0.3)],
                [0.05, share(0.36)],
                [0.045, share(0.5)],
                [0.11, share(0.58)],
                [0.05, share(0.66)],
                [0.04, share(0.88)],
                [0.09, share(0.93)],
                [0.19, share(1)],
                [0, share(1)],
            ],
            12,
        );
        drawCandle(context, [0, height, 0], 'glows', 0.42);
        context.addCircleCollider([0, 0], 0.3);
    });

/** How far the altarpiece reaches either side of its middle, how deep it is, and how high its columns and its rays stand. */
export const altarpieceSize = { half: 4.4, back: 0.75, front: 0.95, foot: 1.7, columns: 6.6, top: 12.4 } as const;

/** A burst of golden rays round an oval of light at `center`, in a ring of gilded cloud, on the plane at that z. */
const drawGlory = (context: ChunkContext, [x, y, z]: Vec3): void => {
    const { mesh } = context;
    const rays = 48;
    for (let ray = 0; ray < rays; ray++) {
        const angle = ((ray + 0.5) / rays) * Math.PI * 2;
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        // Long and short by turns, and longest straight up and to either side.
        const far = [4.3, 2.6, 3.4, 2.3][ray % 4] * (sin < -0.35 ? 0.62 : 1);
        const near = 1.1;
        const half = ray % 2 ? 0.07 : 0.13;
        const material: MaterialKey = ray % 4 === 1 ? 'spireGlow' : 'basilicaGold';
        const at = (out: number, aside: number, proud: number): Vec3 => [
            x + cos * out - sin * aside,
            y + sin * out + cos * aside,
            z + proud,
        ];
        const ridge = [at(near, 0, 0.16), at(far, 0, 0.03)] as const;
        for (const side of [-1, 1] as const)
            mesh.quad(
                material,
                side < 0
                    ? [at(near, -half, 0), at(far, -half * 0.25, 0), ridge[1], ridge[0]]
                    : [ridge[0], ridge[1], at(far, half * 0.25, 0), at(near, half, 0)],
                [side * -sin * 0.6, side * cos * 0.6, 0.8],
            );
    }
    mesh.ellipsoid('backlitPanesWarm', [x, y, z + 0.06], [1.12, 1.12, 0.05], [0, 1, 0], 0, 28);
    mesh.withFrame({ position: [x, z + 0.1], turns: 0 }, () =>
        mesh.torus('basilicaGold', [0, y, 0], 1.18, 0.13, { axis: 'z' }),
    );
    const puffs = 22;
    for (let puff = 0; puff < puffs; puff++) {
        const angle = (puff / puffs) * Math.PI * 2;
        // Heaped underneath, and thinning towards the top.
        const heap = 1 - 0.55 * Math.max(0, Math.sin(angle));
        const out = 1.48 + 0.18 * Math.sin(puff * 2.7) + heap * 0.14;
        const size = (0.31 + 0.11 * Math.sin(puff * 5.1)) * heap;
        mesh.ellipsoid(
            'basilicaGold',
            [x + Math.cos(angle) * out, y + Math.sin(angle) * out, z + 0.12],
            [size * 1.25, size, size * 0.8],
            [0, 1, 0],
            puff,
            10,
        );
    }
    context.addLight([x, y, z + 1.4], { color: 0xffdc96, candela: 15, behavior: steadyLight });
};

/** The altarpiece's columns, either side of its middle. */
const altarpieceColumns = [2.05, 3.85] as const;

/**
 * An altarpiece that fills the end of a hall, facing +z: on a high base of marble four winding columns, a golden figure
 * between each pair and a golden priest and his sons fighting off snakes in the middle, and over the broken pediment a burst of
 * golden rays with daylight at the heart of it, whatever is behind the wall.
 */
export const addAltarpiece = (
    context: ChunkContext,
    placement: PropPlacement,
    figures: readonly [ScanId, ScanId],
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const { half, back, front, foot, columns, top } = altarpieceSize;
        const { wallLower } = context.info.zone.materials;
        const marble: MaterialKey = 'basilicaMarble';
        mesh.box(marble, [-half, 0, -back], [half, 0.24, front]);
        mesh.box(wallLower, [-half + 0.08, 0.24, -back + 0.08], [half - 0.08, foot - 0.2, front - 0.12]);
        mesh.box(marble, [-half, foot - 0.2, -back], [half, foot - 0.06, front]);
        mesh.box('basilicaGold', [-half - 0.03, foot - 0.06, -back - 0.03], [half + 0.03, foot, front + 0.03]);
        // Panels of gold down the face of the base, one under each column and wider ones between.
        for (const [x0, x1] of [
            [-3.25, -2.65],
            [-1.4, 1.4],
            [2.65, 3.25],
        ]) {
            mesh.box('basilicaLeaf', [x0, 0.44, front - 0.12], [x1, foot - 0.4, front - 0.09]);
            for (const y of [0.4, foot - 0.44])
                mesh.box('basilicaGold', [x0 - 0.05, y, front - 0.12], [x1 + 0.05, y + 0.05, front - 0.06]);
            for (const x of [x0 - 0.05, x1])
                mesh.box('basilicaGold', [x, 0.44, front - 0.12], [x + 0.05, foot - 0.4, front - 0.06]);
        }
        // The back: gold leaf in a marble frame, sunk to a round-headed niche behind the group.
        mesh.box('basilicaLeaf', [-half + 0.2, foot, -back + 0.1], [half - 0.2, columns, -back + 0.3]);
        for (const [x, wide, spring] of [
            [-2.95, 0.72, 4.3],
            [0, 1.42, 4.6],
            [2.95, 0.72, 4.3],
        ]) {
            extrudeOutline(
                mesh,
                wallLower,
                [[x - wide, foot], ...archHead('round', [x - wide, x + wide], spring, 12), [x + wide, foot]],
                [-back + 0.3, -back + 0.33],
            );
            mesh.torus('basilicaGold', [x, spring, -back + 0.36], wide + 0.04, 0.06, { axis: 'z', arc: Math.PI });
            for (const side of [-1, 1])
                mesh.box(
                    'basilicaGold',
                    [x + side * (wide + 0.04) - 0.055, foot, -back + 0.3],
                    [x + side * (wide + 0.04) + 0.055, spring, -back + 0.41],
                );
        }
        for (const side of [-1, 1])
            for (const x of altarpieceColumns)
                mesh.withFrame({ position: [side * x, 0.3], turns: 0 }, () => drawWindingShaft(mesh, [foot, columns]));
        mesh.withFrame({ position: [0, 0.05], turns: 0 }, () => drawGilded(mesh, 'laocoon', 3), foot);
        for (const [index, side] of [-1, 1].entries())
            mesh.withFrame(
                { position: [side * 2.95, 0.1], turns: 0, pose: { yaw: -side * 0.22 } },
                () => drawGilded(mesh, figures[index], 2.75, true),
                foot,
            );
        // The entablature steps out over each pair of columns and back between them.
        for (const [x0, x1, out] of [
            [-half - 0.05, -1.55, front - 0.05],
            [-1.55, 1.55, front - 0.55],
            [1.55, half + 0.05, front - 0.05],
        ]) {
            mesh.box(marble, [x0, columns, -back], [x1, columns + 0.2, out - 0.1]);
            mesh.box('basilicaLeaf', [x0 + 0.03, columns + 0.2, -back], [x1 - 0.03, columns + 0.56, out - 0.14]);
            mesh.box(marble, [x0 - 0.06, columns + 0.56, -back], [x1 + 0.06, columns + 0.72, out + 0.06]);
            mesh.box('basilicaGold', [x0 - 0.1, columns + 0.72, -back], [x1 + 0.1, columns + 0.82, out + 0.12]);
        }
        const crown = columns + 0.82;
        for (const side of [-1, 1]) {
            // Half a curved pediment, broken off where the light comes up.
            const curve = Array.from({ length: 9 }, (_, step): Vec2 => {
                const share = step / 8;
                return [side * (half - share * 2.5), crown + 1.35 * Math.sin((share * Math.PI) / 2)];
            });
            for (let step = 0; step < 8; step++) {
                const [[ax, ay], [bx, by]] = [curve[step], curve[step + 1]];
                mesh.tube('basilicaGold', [ax, ay + 0.06, 0.45], [bx, by + 0.06, 0.45], 0.13, 8);
                mesh.tube(marble, [ax, ay + 0.02, 0.1], [bx, by + 0.02, 0.1], 0.2, 8);
            }
            mesh.torus('basilicaGold', [side * (half - 2.5), crown + 1.1, 0.45], 0.26, 0.1, { axis: 'z' });
            for (const x of [half - 0.3, 2.05])
                mesh.lathe(
                    'basilicaGold',
                    [side * x, crown + (x > 3 ? 0.16 : 1.4), 0.3],
                    [
                        [0.16, 0],
                        [0.08, 0.1],
                        [0.24, 0.42],
                        [0.2, 0.6],
                        [0.1, 0.66],
                        [0.15, 0.74],
                        [0.05, 1],
                        [0, 1.05],
                    ],
                    12,
                );
        }
        drawGlory(context, [0, top - 2.6, 0.1]);
        // Light on the group, from nothing in particular.
        context.addLight([0, foot + 2.6, 2.6], { color: 0xffdca6, candela: 13, behavior: steadyLight });
        context.addBoxCollider({ x0: -half, z0: -back, x1: half, z1: front }, { top: crown });
    });

/** An altar of porphyry framed in gold, `width` wide, six candles burning along it, facing +z. */
export const addHighAltar = (context: ChunkContext, placement: PropPlacement, width: number): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const half = width / 2;
        const { wallLower } = context.info.zone.materials;
        mesh.box('basilicaMarble', [-half - 0.35, 0, -0.75], [half + 0.35, 0.15, 0.85]);
        mesh.box(wallLower, [-half, 0.15, -0.42], [half, 0.98, 0.42]);
        mesh.box('basilicaGold', [-half - 0.08, 0.98, -0.5], [half + 0.08, 1.06, 0.5]);
        mesh.box('basilicaGold', [-half - 0.04, 0.15, -0.46], [half + 0.04, 0.24, 0.46]);
        const panels = Math.max(3, Math.round(width / 0.8));
        for (let panel = 0; panel < panels; panel++) {
            const [x0, x1] = [-half + (panel * width) / panels + 0.07, -half + ((panel + 1) * width) / panels - 0.07];
            mesh.box('basilicaLeaf', [x0, 0.34, 0.42], [x1, 0.88, 0.44]);
            for (const y of [0.32, 0.86]) mesh.box('basilicaGold', [x0, y, 0.42], [x1, y + 0.03, 0.465]);
            for (const x of [x0, x1 - 0.03]) mesh.box('basilicaGold', [x, 0.34, 0.42], [x + 0.03, 0.88, 0.465]);
        }
        for (let candle = 0; candle < 6; candle++) {
            const x = (candle < 3 ? -1 : 1) * (half - 0.22 - (candle % 3) * 0.42);
            mesh.lathe(
                'basilicaGold',
                [x, 1.06, -0.2],
                [
                    [0.11, 0],
                    [0.04, 0.08],
                    [0.06, 0.24],
                    [0.025, 0.32],
                    [0.03, 0.56],
                    [0.09, 0.62],
                    [0, 0.62],
                ],
                10,
            );
            drawCandle(context, [x, 1.68, -0.2], 'glows', 0.3);
        }
        context.addLight([0, 2.4, 0.6], { color: 0xffc070, candela: 7, behavior: fireLight });
        context.addBoxCollider({ x0: -half - 0.35, z0: -0.75, x1: half + 0.35, z1: 0.85 }, { top: 1.1 });
    });
