import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { archHead, extrudeOutline } from '../elements/facadeSite';
import { raisedFrame, stud } from '../elements/fixings';
import { addLightCone } from '../elements/lightVolumes';
import { addLeafClump, addLimb, addLump, type Foliage, wanderingPath } from '../elements/nature';
import { circlePoints } from '../elements/rotunda';
import { drawDrape } from '../elements/soft';

/**
 * What stands in a cathedral and in the golden spires: pews and stalls, altars and tombs, votive candles
 * and crowns of them, rubble and broken piers, and trees of white marble and gold.
 */

const candleLight = 0xffb35c;
const flame = { material: 'nakedFlame', animation: { kind: 'fire' } } as const;

/** A candle `height` tall with its flame, standing at `at` (the foot of the wax). */
const drawCandle = (context: ChunkContext, [x, y, z]: Vec3, height: number): void => {
    context.mesh.cylinder('candleWax', [x, z], 0.022, [y, y + height], { segments: 6 });
    context.mesh.flame(flame, [x, y + height, z], 0.07, 12);
};

/** A pew's carving, `half` its length: a panelled back, tracery on its ends, a ledge behind it and hymn books left there. */
const drawPewCarving = (context: ChunkContext, wood: MaterialKey, half: number): void => {
    const { mesh, random } = context;
    for (const turns of [1, 3] as const)
        context.withFrame({ position: [0, 0], turns }, () => {
            raisedFrame(mesh, wood, [-0.3, 0.05], [0.3, 0.98], half, { width: 0.045, proud: 0.014 });
            mesh.orientedBox(wood, [0, 0.62, half + 0.006], [0.2, 0.2, 0.014], [0, 0, Math.PI / 4]);
        });
    context.withFrame({ position: [0, 0], turns: 2 }, () => {
        const panels = Math.max(2, Math.round(half / 0.35));
        for (let panel = 0; panel < panels; panel++)
            raisedFrame(
                mesh,
                wood,
                [-half + 0.1 + (panel * (half * 2 - 0.2)) / panels, 0.51],
                [-half + 0.1 + ((panel + 1) * (half * 2 - 0.2)) / panels, 0.8],
                0.32,
            );
        mesh.box(wood, [-half + 0.1, 0.82, 0.32], [half - 0.1, 0.84, 0.44]);
        mesh.box(wood, [-half + 0.1, 0.84, 0.425], [half - 0.1, 0.875, 0.44]);
        for (let book = random.integer(0, 3); book > 0; book--) {
            const x = random.range(-half + 0.25, half - 0.25);
            mesh.box('gothicSoot', [x - 0.055, 0.84, 0.33], [x + 0.055, 0.87, 0.42]);
            mesh.box('marbleWhite', [x - 0.053, 0.845, 0.42], [x + 0.057, 0.865, 0.423]);
        }
    });
};

/** A pew `length` long, its back to -z and its kneeler at +z, ends topped by finials; `wood` may be charred, and nobody sits down in one `drowned`. */
export const addNavePew = (
    context: ChunkContext,
    placement: PropPlacement,
    length = 2.8,
    { wood = 'pewOak', drowned = false }: { wood?: MaterialKey; drowned?: boolean } = {},
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const half = length / 2;
        for (const x of [-half + 0.05, half - 0.05]) {
            mesh.box(wood, [x - 0.05, 0, -0.32], [x + 0.05, 1.0, 0.3]);
            mesh.box(wood, [x - 0.065, 1.0, -0.34], [x + 0.065, 1.1, -0.18]);
        }
        mesh.box(wood, [-half, 0.44, -0.28], [half, 0.48, 0.26]);
        mesh.box(wood, [-half, 0.5, -0.32], [half, 1.0, -0.26]);
        mesh.box(wood, [-half, 1.0, -0.34], [half, 1.05, -0.24]);
        mesh.box(wood, [-half, 0.08, 0.3], [half, 0.12, 0.45]);
        context.addBoxCollider({ x0: -half, z0: -0.34, x1: half, z1: 0.46 });
        const seats = Math.max(2, Math.round(length / 0.9));
        for (let seat = 0; seat < seats && !drowned; seat++)
            context.addSeat([-half + (length * (seat + 0.5)) / seats, 0.46, 0], { span: 0 });
        context.withDetail('pew carving', () => drawPewCarving(context, wood, half));
    });

/** Choir stalls `length` long, facing +z: a raised row of seats under high backs, the posts between them topped by finials. */
export const addChoirStalls = (context: ChunkContext, placement: PropPlacement, length = 4): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const half = length / 2;
        const wood = 'pewOak';
        mesh.box(wood, [-half, 0, -0.55], [half, 0.2, 0.2]);
        mesh.box(wood, [-half, 0.2, -0.5], [half, 0.5, -0.1]);
        mesh.box(wood, [-half, 0.5, -0.55], [half, 2.3, -0.45]);
        mesh.box(wood, [-half - 0.05, 2.3, -0.6], [half + 0.05, 2.45, -0.3]);
        const seats = Math.max(2, Math.round(length / 0.75));
        for (let post = 0; post <= seats; post++) {
            const x = -half + (length * post) / seats;
            mesh.box(wood, [x - 0.04, 0.5, -0.5], [x + 0.04, 0.85, -0.05]);
            mesh.box(wood, [x - 0.05, 0.5, -0.55], [x + 0.05, 2.9, -0.45]);
            mesh.box(wood, [x - 0.07, 2.9, -0.58], [x + 0.07, 3.0, -0.42]);
        }
        mesh.box(wood, [-half, 0, 0.45], [half, 0.9, 0.6]);
        context.addBoxCollider({ x0: -half, z0: -0.6, x1: half, z1: 0.62 });
        for (let seat = 0; seat < seats; seat++)
            context.addSeat([-half + (length * (seat + 0.5)) / seats, 0.5, -0.25], { span: 0 });
    });

/** An altar of stone `width` wide under a white cloth, a cross and two candles on it, facing +z. */
export const addAltar = (context: ChunkContext, placement: PropPlacement, width = 2.4): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const half = width / 2;
        mesh.box('gothicStone', [-half - 0.2, 0, -0.65], [half + 0.2, 0.14, 0.65]);
        mesh.box('gothicStone', [-half, 0.14, -0.45], [half, 1.0, 0.45]);
        mesh.box('gothicVault', [-half - 0.06, 1.0, -0.5], [half + 0.06, 1.08, 0.5]);
        mesh.box('grandIvory', [-half + 0.05, 0.62, 0.45], [half - 0.05, 1.0, 0.49]);
        mesh.box('brass', [-0.025, 1.08, -0.02], [0.025, 1.5, 0.02]);
        mesh.box('brass', [-0.14, 1.34, -0.02], [0.14, 1.38, 0.02]);
        for (const x of [-half + 0.35, half - 0.35]) {
            mesh.cylinder('brass', [x, 0], 0.05, [1.08, 1.14], { segments: 8 });
            drawCandle(context, [x, 1.14, 0], 0.32);
        }
        context.addLight([0, 1.7, 0.6], { color: candleLight, candela: 5, behavior: { kind: 'fire' } });
        context.addBoxCollider({ x0: -half - 0.2, z0: -0.65, x1: half + 0.2, z1: 0.65 });
        context.withDetail('altar', () => {
            const arches = Math.max(3, Math.round(width / 0.5));
            for (let arch = 0; arch < arches; arch++) {
                const [x0, x1] = [-half + (arch * width) / arches, -half + ((arch + 1) * width) / arches];
                raisedFrame(mesh, 'gothicStone', [x0 + 0.02, 0.16], [x1 - 0.02, 0.62], 0.45, {
                    width: 0.05,
                    proud: 0.03,
                });
            }
            mesh.box('brass', [-half + 0.05, 0.62, 0.49], [half - 0.05, 0.632, 0.494], ['n']);
            for (const [x, y] of [
                [0.022, 0.14],
                [0.1, 0.022],
            ])
                mesh.box('brass', [-x, 0.82 - y, 0.49], [x, 0.82 + y, 0.4945], ['n']);
            for (const x of [-half + 0.3, half - 0.3])
                mesh.orientedBox('brass', [x, 0.82, 0.491], [0.1, 0.1, 0.006], [0, 0, Math.PI / 4]);
            for (let tassel = 0; tassel < width * 10; tassel++) {
                const x = -half + 0.08 + tassel * 0.1;
                if (x < half - 0.07) mesh.box('brass', [x, 0.585, 0.478], [x + 0.035, 0.62, 0.488], ['n']);
            }
            mesh.box('gothicVault', [-half - 0.03, 0.94, -0.47], [half + 0.03, 1.0, 0.44]);
            mesh.box('brass', [-0.09, 1.08, -0.07], [0.09, 1.1, 0.07]);
            mesh.box('brass', [-0.06, 1.1, -0.05], [0.06, 1.13, 0.05]);
            mesh.orientedBox('brass', [0.38, 1.13, 0.12], [0.34, 0.025, 0.24], [0.35, -0.25, 0]);
            mesh.orientedBox('marbleWhite', [0.38, 1.15, 0.12], [0.31, 0.02, 0.22], [0.35, -0.25, 0]);
        });
    });

/** The colours of the vestments, one to each season of the church's year. */
const vestments = ['grandVelvetGreen', 'velvet', 'grandIvory', 'grandVelvetBlue', 'fabricDark'] as const;

/**
 * A vestment press `width` wide against the wall behind it, facing +z: a broad oak chest of shallow drawers a robe
 * lies flat in, one of them left out with the cloth over its edge, under a panelled back with a cross on it.
 */
export const addVestmentPress = (context: ChunkContext, placement: PropPlacement, width = 2.2): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = width / 2;
        const drawers = 6;
        const [foot, top] = [0.12, 1.02];
        const pitch = (top - foot) / drawers;
        mesh.box('pewOak', [-half, 0, -0.42], [half, top, 0.38], ['bottom']);
        mesh.box('pewOak', [-half - 0.05, top, -0.42], [half + 0.05, top + 0.05, 0.44]);
        mesh.box('pewOak', [-half, top + 0.05, -0.42], [half, 1.95, -0.36]);
        mesh.box('pewOak', [-half - 0.05, 1.95, -0.42], [half + 0.05, 2.04, -0.28]);
        mesh.box('brass', [-0.02, 1.3, -0.36], [0.02, 1.8, -0.33]);
        mesh.box('brass', [-0.13, 1.6, -0.36], [0.13, 1.64, -0.33]);
        const pulled = random.chance(0.6) ? random.integer(1, drawers - 1) : -1;
        const cloth = random.pick(vestments);
        for (let drawer = 0; drawer < drawers; drawer++) {
            const y = foot + drawer * pitch;
            const out = drawer === pulled ? random.range(0.18, 0.32) : 0;
            mesh.box('pewOak', [-half + 0.05, y + 0.015, 0.36], [half - 0.05, y + pitch - 0.015, 0.4 + out]);
            for (const x of [-half * 0.5, half * 0.5])
                mesh.box(
                    'brass',
                    [x - 0.06, y + pitch / 2 - 0.01, 0.4 + out],
                    [x + 0.06, y + pitch / 2 + 0.01, 0.425 + out],
                );
            if (out)
                drawDrape(mesh, cloth, {
                    top: { x0: -half * 0.45, z0: 0.3, x1: half * 0.2, z1: 0.41 + out },
                    height: y + pitch + 0.01,
                    hang: { s: random.range(0.2, 0.42) },
                    shoulder: 0.03,
                    folds: 0.03,
                });
        }
        context.addBoxCollider({ x0: -half - 0.05, z0: -0.42, x1: half + 0.05, z1: 0.46 });
    });

/** A rail of vestments on an oak stand, `length` along x: robes hung over it in the colours of the year, a gap or two between. */
export const addVestmentRail = (context: ChunkContext, placement: PropPlacement, length = 1.8): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const half = length / 2;
        for (const x of [-half, half]) {
            mesh.box('pewOak', [x - 0.035, 0, -0.035], [x + 0.035, 1.72, 0.035]);
            mesh.box('pewOak', [x - 0.045, 0, -0.28], [x + 0.045, 0.07, 0.28]);
        }
        mesh.tube('brass', [-half, 1.68, 0], [half, 1.68, 0], 0.018, 8);
        for (let x = -half + 0.32; x < half - 0.2; x += 0.5) {
            if (random.chance(0.2)) continue;

            const robe = random.pick(vestments);
            const wide = random.range(0.17, 0.22);
            drawDrape(mesh, robe, {
                top: { x0: x - wide, z0: -0.03, x1: x + wide, z1: 0.03 },
                height: 1.71,
                hang: { n: random.range(1.1, 1.35), s: random.range(1.1, 1.35) },
                shoulder: 0.05,
                folds: 0.05,
            });
            if (random.chance(0.6)) mesh.box('brass', [x - 0.015, 0.75, 0.115], [x + 0.015, 1.6, 0.122]);
        }
        context.addBoxCollider({ x0: -half - 0.05, z0: -0.2, x1: half + 0.05, z1: 0.2 });
    });

/** A standing iron candelabrum of five candles, `height` tall. */
export const addCandelabrum = (context: ChunkContext, placement: PropPlacement, height = 1.7): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.lathe(
            'wroughtIron',
            [0, 0, 0],
            [
                [0, 0],
                [0.2, 0],
                [0.14, 0.08],
                [0.04, 0.3],
                [0.05, height - 0.3],
                [0.02, height - 0.2],
                [0, height - 0.2],
            ],
            8,
        );
        mesh.torus('wroughtIron', [0, height - 0.2, 0], 0.26, 0.015, { axis: 'y' });
        for (let candle = 0; candle < 5; candle++) {
            const angle = (candle / 5) * Math.PI * 2;
            drawCandle(context, [Math.cos(angle) * 0.26, height - 0.2, Math.sin(angle) * 0.26], 0.28);
        }
        context.addLight([0, height + 0.3, 0], { color: candleLight, candela: 5, behavior: { kind: 'fire' } });
        context.addCircleCollider([0, 0], 0.22);
    });

/** A candle afloat: a stub of wax in a saucer of dark wood, on water at `level`. */
export const addFloatingCandle = (context: ChunkContext, [x, z]: Vec2, level: number): void => {
    context.mesh.cylinder('pewOak', [x, z], 0.1, [level - 0.02, level + 0.035], { segments: 10, topRadius: 0.13 });
    drawCandle(context, [x, level + 0.035, z], 0.09);
};

/** A great candle standing on the floor by itself, a metre and more of wax as thick as an arm, on a round of stone. */
export const addPaschalCandle = (context: ChunkContext, at: Vec2, height = 1.3): void => {
    const { mesh } = context;
    mesh.cylinder('gothicStone', at, 0.36, [0, 0.1], { segments: 20 });
    mesh.cylinder('candleWax', at, 0.075, [0.1, height], { segments: 12 });
    mesh.flame(flame, [at[0], height, at[1]], 0.15, 16);
    context.addLight([at[0], height + 0.35, at[1]], { color: candleLight, candela: 15, behavior: { kind: 'fire' } });
    context.addCircleCollider(at, 0.36, { top: height });
};

/** A rack of votive candles on an iron frame, three tiers of them, each in its own cup, facing +z. */
export const addVotiveRack = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (const x of [-0.6, 0.6]) mesh.box('wroughtIron', [x - 0.03, 0, -0.2], [x + 0.03, 1.5, 0.2]);
        for (const [tier, height] of [0.75, 1.05, 1.35].entries()) {
            mesh.box('wroughtIron', [-0.62, height - 0.02, -0.22], [0.62, height, 0.22]);
            const cups = 7 - tier;
            for (let cup = 0; cup < cups; cup++) {
                const x = -0.5 + (cup * 1.0) / (cups - 1);
                for (const z of [-0.1, 0.1]) {
                    mesh.cylinder('brass', [x, z], 0.04, [height, height + 0.05], { segments: 6 });
                    if (random.chance(0.6)) drawCandle(context, [x, height + 0.05, z], random.range(0.04, 0.12));
                }
            }
        }
        context.addLight([0, 1.6, 0.5], { color: candleLight, candela: 6, behavior: { kind: 'fire' } });
        context.addBoxCollider({ x0: -0.65, z0: -0.25, x1: 0.65, z1: 0.25 });
    });

/** A crown of candles: an iron hoop hung on three chains from the vault, its candles burning, `bottom` metres above the floor. */
export const addCandleCrown = (context: ChunkContext, [x, z]: Vec2, bottom: number, radius = 0.7): void => {
    const { mesh } = context;
    const top = context.ceilingHeight;
    mesh.torus('wroughtIron', [x, bottom, z], radius, 0.03, { axis: 'y' });
    for (let chain = 0; chain < 3; chain++) {
        const angle = (chain / 3) * Math.PI * 2;
        mesh.tube(
            'wroughtIron',
            [x + Math.cos(angle) * radius, bottom, z + Math.sin(angle) * radius],
            [x, top - 0.1, z],
            0.012,
            4,
        );
    }
    for (let candle = 0; candle < 8; candle++) {
        const angle = (candle / 8) * Math.PI * 2;
        drawCandle(context, [x + Math.cos(angle) * radius, bottom + 0.03, z + Math.sin(angle) * radius], 0.2);
    }
    context.addLight([x, bottom + 0.6, z], { color: candleLight, candela: 11, behavior: { kind: 'fire' } });
};

/** The carving of an effigy's tomb: arched heads to its side panels, and the figure's arms, folds, sword and shield. */
const drawEffigyCarving = ({ mesh }: ChunkContext): void => {
    for (const side of [-1, 1]) {
        for (let panel = 0; panel < 4; panel++) {
            const z = -0.8 + panel * 0.53;
            for (const lean of [-1, 1])
                mesh.orientedBox(
                    'gothicStone',
                    [side * 0.54, 0.7, z + lean * 0.09],
                    [0.03, 0.24, 0.035],
                    [-lean * 0.75, 0, 0],
                );
            mesh.box('gothicStone', [side * 0.52, 0.25, z - 0.012], [side * 0.553, 0.64, z + 0.012]);
        }
        for (const z of [-1.085, -0.535, -0.005, 0.525, 1.055])
            mesh.box('gothicStone', [side * 0.5, 0.12, z - 0.045], [side * 0.57, 0.85, z + 0.045]);
        mesh.taperedTube('gothicVault', [side * 0.19, 1.08, -0.52], [side * 0.2, 1.08, -0.2], [0.055, 0.05], 7);
        mesh.taperedTube('gothicVault', [side * 0.2, 1.08, -0.2], [side * 0.025, 1.17, -0.32], [0.045, 0.03], 7);
        mesh.taperedTube('gothicVault', [side * 0.09, 1.05, 0.2], [side * 0.08, 1.02, 0.78], [0.085, 0.05], 7);
        mesh.ellipsoid('gothicVault', [side * 0.08, 1.06, 0.84], [0.045, 0.09, 0.06], [0, 1, 0], 0, 6);
    }
    mesh.box('gothicStone', [-0.6, 0.12, -1.18], [0.6, 0.17, 1.18]);
    mesh.roundedBox('gothicVault', [-0.24, 0.95, -1.05], [0.24, 1.01, -0.64], 0.025, 1);
    mesh.ellipsoid('gothicVault', [0, 1.2, -0.36], [0.03, 0.09, 0.04], [0, 1, 0.5], 0, 6);
    mesh.box('gothicVault', [-0.022, 1.12, -0.12], [0.022, 1.14, 0.72]);
    mesh.box('gothicVault', [-0.12, 1.115, -0.1], [0.12, 1.145, -0.06]);
};

/** A tomb chest of stone with a figure lying on its lid, hands together, its head to -z. */
export const addEffigyTomb = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.box('gothicStone', [-0.6, 0, -1.2], [0.6, 0.12, 1.2]);
        mesh.box('gothicStone', [-0.52, 0.12, -1.12], [0.52, 0.85, 1.12]);
        for (const side of [-1, 1])
            for (let panel = 0; panel < 4; panel++) {
                const z = -0.8 + panel * 0.53;
                mesh.box('gothicSoot', [side * 0.52 - 0.01 * side, 0.25, z - 0.17], [side * 0.54, 0.75, z + 0.17]);
            }
        mesh.box('gothicVault', [-0.57, 0.85, -1.17], [0.57, 0.95, 1.17]);
        mesh.ellipsoid('gothicVault', [0, 1.05, -0.8], [0.12, 0.1, 0.14]);
        mesh.ellipsoid('gothicVault', [0, 1.04, -0.05], [0.2, 0.09, 0.62]);
        mesh.ellipsoid('gothicVault', [0, 1.1, -0.4], [0.1, 0.05, 0.1]);
        mesh.box('gothicVault', [-0.12, 0.96, 0.62], [0.12, 1.02, 0.95]);
        mesh.ellipsoid('gothicVault', [0.32, 1.0, 0.85], [0.1, 0.07, 0.2]);
        context.addBoxCollider({ x0: -0.62, z0: -1.22, x1: 0.62, z1: 1.22 }, { top: 1.1 });
        context.withDetail('effigy', () => drawEffigyCarving(context));
    });

/** A font: a stone basin of water on a stem, octagonal, with a base of steps. */
export const addFont = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.cylinder('gothicStone', [0, 0], 0.62, [0, 0.14], { segments: 8 });
        mesh.lathe(
            'gothicStone',
            [0, 0.14, 0],
            [
                [0, 0],
                [0.3, 0],
                [0.2, 0.15],
                [0.16, 0.5],
                [0.28, 0.6],
                [0.5, 0.74],
                [0.52, 0.86],
                [0.44, 0.86],
                [0.4, 0.78],
                [0, 0.78],
            ],
            8,
        );
        mesh.disc('water', [0, 0], [0, 0.4], 0.9);
        context.addCircleCollider([0, 0], 0.6, { top: 1.1 });
        context.withDetail('font', () => {
            for (let side = 0; side < 8; side++)
                mesh.withFrame({ position: [0, 0], turns: 0, pose: { yaw: ((side + 0.5) * Math.PI) / 4 } }, () => {
                    mesh.box('gothicStone', [-0.03, 0.3, 0.13], [0.03, 0.64, 0.2]);
                });
            mesh.cylinder('gothicStone', [0, 0], 0.48, [0.14, 0.2], { segments: 8 });
            mesh.cylinder('gothicStone', [0, 0], 0.535, [0.95, 0.985], { segments: 8, capped: false });
            mesh.cylinder('gothicStone', [0, 0], 0.525, [0.89, 0.91], { segments: 8, capped: false });
        });
    });

/** A pulpit: a hexagonal pew of carved oak on a stem of stone, a sounding board over it, steps up at its side. */
export const addPulpit = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const hexagon = circlePoints([0, 0], 0.75, 6);
        mesh.lathe(
            'gothicStone',
            [0, 0, 0],
            [
                [0, 0],
                [0.5, 0],
                [0.3, 0.2],
                [0.22, 1.2],
                [0.5, 1.5],
                [0, 1.5],
            ],
            10,
        );
        mesh.prism('pewOak', hexagon, [1.5, 2.45], { hidden: ['top'] });
        mesh.polygon('pewOak', hexagon, 1.58, 'up');
        mesh.prism('pewOak', circlePoints([0, 0], 0.85, 6), [3.2, 3.35]);
        mesh.tube('pewOak', [0, 3.35, 0], [0, 3.9, 0], 0.03, 5);
        mesh.tube('pewOak', [0.45, 2.45, -0.45], [0.45, 3.2, -0.45], 0.03, 5);
        mesh.tube('pewOak', [-0.45, 2.45, -0.45], [-0.45, 3.2, -0.45], 0.03, 5);
        for (let step = 0; step < 5; step++)
            mesh.box('gothicStone', [0.7, 0, 0.1 + step * 0.3], [1.3, 0.3 * (5 - step), 0.4 + step * 0.3], ['bottom']);
        context.addCircleCollider([0, 0], 0.78);
        context.addBoxCollider({ x0: 0.7, z0: 0.1, x1: 1.3, z1: 1.6 }, { top: 1.5 });
    });

/** A grave slab let into the floor, `length` long, its face cut with a cross. */
export const addLedgerStone = (context: ChunkContext, placement: PropPlacement, length = 2): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const half = length / 2;
        mesh.level('ledger', { x0: -0.5, z0: -half, x1: 0.5, z1: half }, 0.014);
        mesh.level('gothicSoot', { x0: -0.02, z0: -half + 0.2, x1: 0.02, z1: half - 0.2 }, 0.017);
        mesh.level('gothicSoot', { x0: -0.2, z0: -half + 0.5, x1: 0.2, z1: -half + 0.54 }, 0.017);
        context.withDetail('ledger', () => {
            const cut = (x0: number, z0: number, x1: number, z1: number) =>
                mesh.level('gothicSoot', { x0, z0, x1, z1 }, 0.017);
            for (const x of [-0.45, 0.435]) cut(x, -half + 0.06, x + 0.015, half - 0.06);
            for (const z of [-half + 0.06, half - 0.075]) cut(-0.45, z, 0.45, z + 0.015);
            for (let line = 0; line < 5; line++) {
                const reach = context.random.range(0.14, 0.34);
                const z = half * 0.1 + line * 0.09;
                cut(-reach, z, -0.04, z + 0.03);
                cut(0.04, z, reach, z + 0.03);
            }
        });
    });

/** A reredos: a screen of stone standing behind an altar, pointed niches with gilt figures in them and a row of gilt crockets along its top. */
export const addReredos = (context: ChunkContext, placement: PropPlacement, width = 6, height = 6.5): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const half = width / 2;
        mesh.box('gothicStone', [-half, 0, -0.35], [half, 1.4, 0.2]);
        mesh.box('gothicVault', [-half - 0.1, 1.4, -0.4], [half + 0.1, 1.5, 0.28]);
        mesh.box('gothicStone', [-half, 1.5, -0.35], [half, height, -0.1]);
        const niches = Math.max(3, Math.round(width / 1.2));
        for (let niche = 0; niche < niches; niche++) {
            const middle = -half + ((niche + 0.5) * width) / niches;
            const wide = width / niches / 2 - 0.2;
            const head = archHead('pointed', [middle - wide, middle + wide], height - 1.9, 8);
            extrudeOutline(
                mesh,
                'gothicSoot',
                [[middle - wide, 1.9], ...head, [middle + wide, 1.9]],
                [-0.1, -0.05 + 0.01],
            );
            mesh.box('brass', [middle - 0.12, 1.9, -0.12], [middle + 0.12, 3.5, -0.04]);
            mesh.sphere('brass', [middle, 3.65, -0.08], 0.14, 8);
        }
        for (let spike = 0; spike <= niches * 2; spike++) {
            const x = -half + (width * spike) / (niches * 2);
            mesh.box('brass', [x - 0.04, height, -0.3], [x + 0.04, height + 0.35, -0.16]);
        }
        context.addBoxCollider({ x0: -half, z0: -0.4, x1: half, z1: 0.28 });
    });

/** A well: a ring of stone wall under a timber beam and a bucket, the water far below, `radius` across. */
export const addWell = (context: ChunkContext, [x, z]: Vec2, radius = 0.9): void => {
    const { mesh } = context;
    mesh.ring('gothicStone', [x, z], radius, [0, 0.95], 'outward');
    mesh.ring('gothicSoot', [x, z], radius - 0.25, [0.4, 0.95], 'inward');
    mesh.disc('gothicStone', [x, z], [radius - 0.25, radius], 0.95);
    mesh.disc('water', [x, z], [0, radius - 0.25], 0.45);
    for (const side of [-1, 1])
        mesh.box(
            'pewOak',
            [x + side * (radius - 0.1) - 0.05, 0.95, z - 0.05],
            [x + side * (radius - 0.1) + 0.05, 2.5, z + 0.05],
        );
    mesh.box('pewOak', [x - radius, 2.5, z - 0.06], [x + radius, 2.62, z + 0.06]);
    mesh.cylinder('pewOak', [x, z], 0.09, [2.3, 2.4], { segments: 8 });
    mesh.cylinder('wroughtIron', [x, z], 0.15, [1.5, 1.8], { segments: 8, topRadius: 0.2 });
    context.withDetail(`well ${x.toFixed(2)} ${z.toFixed(2)}`, () => {
        for (const [y, out] of [
            [0.02, 0.05],
            [0.3, 0.012],
            [0.58, 0.012],
            [0.86, 0.045],
        ]) {
            mesh.ring('gothicStone', [x, z], radius + out, [y, y + 0.1], 'outward');
            mesh.disc('gothicStone', [x, z], [y > 0.8 ? radius - 0.25 : radius - 0.01, radius + out], y + 0.1);
        }
        mesh.tube('pewOak', [x - radius + 0.1, 2.35, z], [x + radius - 0.1, 2.35, z], 0.07, 8);
        for (let turn = 0; turn < 5; turn++)
            mesh.tube('rope', [x - 0.1 + turn * 0.04, 2.35, z], [x - 0.07 + turn * 0.04, 2.35, z], 0.085, 8, true);
        mesh.tube('rope', [x, 2.3, z], [x, 2.0, z], 0.012, 5);
        for (const side of [-1, 1]) mesh.tube('wroughtIron', [x + side * 0.19, 1.79, z], [x, 2.0, z], 0.008, 4);
        const crank = x + radius - 0.02;
        mesh.tube('wroughtIron', [crank - 0.1, 2.35, z], [crank + 0.08, 2.35, z], 0.016, 5);
        mesh.tube('wroughtIron', [crank + 0.08, 2.35, z], [crank + 0.08, 2.12, z + 0.08], 0.014, 5);
        mesh.tube('pewOak', [crank + 0.07, 2.12, z + 0.08], [crank + 0.2, 2.12, z + 0.08], 0.02, 6);
    });
    context.addCircleCollider([x, z], radius + 0.05, { top: 1 });
    context.placement.reserve(rectAround([x, z], radius + 0.6));
};

/** A heap of fallen masonry `radius` across, rough blocks piled over one another. */
export const addRubbleHeap = (
    context: ChunkContext,
    [x, z]: Vec2,
    radius: number,
    stone: MaterialKey = 'gothicRuin',
): void => {
    const { random } = context;
    const blocks = Math.round(radius * 4) + 2;
    for (let block = 0; block < blocks; block++) {
        const angle = random.range(0, Math.PI * 2);
        const reach = Math.sqrt(random.range(0, 1)) * radius * 0.75;
        const size = random.range(0.3, 0.7) * (1.2 - reach / radius);
        addLump(
            context,
            stone,
            [x + Math.cos(angle) * reach, size * 0.5 + (1 - reach / radius) * 0.5, z + Math.sin(angle) * reach],
            { radii: [size, size * 0.7, size * random.range(0.8, 1.2)], facets: 4, cut: 0.35, detail: 1, spin: angle },
        );
    }
    context.addCircleCollider([x, z], radius * 0.85, { top: 1.4 });
    context.placement.reserve(rectAround([x, z], radius + 0.4));
};

/** A pier broken off at `height`, its core showing and its shafts splintered, rubble round its foot. */
export const addBrokenPier = (context: ChunkContext, [x, z]: Vec2, height: number, radius = 0.55): void => {
    const { mesh, random } = context;
    mesh.cylinder('gothicRuin', [x, z], radius * 1.22, [0, 0.3], { segments: 12 });
    mesh.cylinder('gothicRuin', [x, z], radius * 1.1, [0.3, 0.55], { segments: 12 });
    mesh.cylinder('gothicRuin', [x, z], radius * 0.64, [0.55, height], { segments: 12 });
    for (let shaft = 0; shaft < 8; shaft++) {
        const angle = (shaft / 8) * Math.PI * 2;
        const broken = height * random.range(0.5, 1);
        mesh.cylinder(
            'gothicRuin',
            [x + Math.cos(angle) * radius * 0.8, z + Math.sin(angle) * radius * 0.8],
            radius * 0.21,
            [0.55, Math.max(0.8, broken)],
            { segments: 8 },
        );
    }
    addLump(context, 'gothicRuin', [x, height, z], { radii: [radius * 0.7, 0.25, radius * 0.7], facets: 4, detail: 1 });
    context.addCircleCollider([x, z], radius * 1.2, { top: height });
    context.placement.reserve(rectAround([x, z], radius * 1.5));
};

/** A drum of a fallen column lying on its side, `length` long. */
export const addFallenDrum = (context: ChunkContext, placement: PropPlacement, length = 1.4): void =>
    context.withFrame(placement, () => {
        const radius = 0.5;
        context.mesh.tube('gothicRuin', [-length / 2, radius, 0], [length / 2, radius, 0], radius, 12, true);
        context.mesh.torus('gothicRuin', [-length / 2, radius, 0], radius, 0.04, { axis: 'x' });
        context.addBoxCollider({ x0: -length / 2, z0: -radius, x1: length / 2, z1: radius }, { top: radius * 2 });
    });

/** A mass of ivy at `at`, a clump of dark leaves clinging to the stone. */
export const addIvy = (context: ChunkContext, at: Vec3, size: number): void =>
    addLeafClump(context, 'foliageDark', at, { radii: [size, size * 0.8, size * 0.5], roughness: 0.3, detail: 1 });

/** A column of light as wide as `radius`, from the floor up to `top`, glowing gold with no lamp behind it. */
export const addLightColumn = (context: ChunkContext, [x, z]: Vec2, radius: number, top: number): void =>
    addLightCone(context, [x, top, z], radius, { material: 'spireLight', topRadius: radius * 0.7, candela: 10 });

/**
 * A tree of the spires: a trunk of white marble forking into gilt limbs that arch up into the vault, each
 * ending in a mass of gold leaf. `height` is where the crowns top out.
 */
export const addGoldenTree = (context: ChunkContext, [x, z]: Vec2, height: number): void => {
    const { random } = context;
    const fork = height * random.range(0.34, 0.44);
    addLimb(
        context,
        'spireMarble',
        [
            [x, 0, z],
            [x + random.range(-0.1, 0.1), fork * 0.5, z],
            [x, fork, z],
        ],
        {
            radii: [0.5, 0.3],
            sides: 10,
            flare: 0.6,
            gnarl: 0.03,
            caps: { start: true },
        },
    );
    const limbs = random.integer(4, 5);
    for (let limb = 0; limb < limbs; limb++) {
        const angle = (limb / limbs) * Math.PI * 2 + random.range(-0.3, 0.3);
        const reach = random.range(2.6, 3.6);
        const path = wanderingPath(
            context,
            [x, fork, z],
            [Math.cos(angle) * reach, height - fork, Math.sin(angle) * reach],
            {
                steps: 3,
                wander: 0.5,
                rise: 0.3,
            },
        );
        addLimb(context, 'spireGold', path, { radii: [0.2, 0.06], sides: 6, gnarl: 0.05, caps: { end: true } });
        const tip = path[path.length - 1];
        addLeafClump(context, 'leafGold', tip, { radii: [1.5, 1.0, 1.5], roughness: 0.35, detail: 1 }, [x, height, z]);
    }
    context.addCircleCollider([x, z], 0.55, { top: fork });
    context.placement.reserve(rectAround([x, z], 0.9));
};

/** A tree in blossom, white unless `foliage` says pink, its trunk gilt and low and wide-set, `height` tall. */
export const addBlossomTree = (
    context: ChunkContext,
    [x, z]: Vec2,
    height: number,
    foliage: Extract<Foliage, 'blossom' | 'blossomPink'> = 'blossom',
): void => {
    const { random } = context;
    addLimb(
        context,
        'spireGoldDeep',
        [
            [x, context.lowestGround(0.42, [x, z]), z],
            [x + 0.1, height * 0.5, z],
            [x, height * 0.8, z],
        ],
        {
            radii: [0.28, 0.12],
            sides: 8,
            flare: 0.5,
            caps: { start: true },
        },
    );
    for (let clump = 0; clump < 4; clump++) {
        const angle = (clump / 4) * Math.PI * 2 + random.range(-0.4, 0.4);
        const reach = random.range(0.8, 1.5);
        addLeafClump(
            context,
            foliage,
            [x + Math.cos(angle) * reach, height * random.range(0.8, 1), z + Math.sin(angle) * reach],
            { radii: [1.3, 0.85, 1.3], roughness: 0.3, detail: 1 },
            [x, height * 0.9, z],
        );
    }
    context.addCircleCollider([x, z], 0.35, { top: height * 0.8 });
    context.placement.reserve(rectAround([x, z], 0.8));
};

/** A reliquary: a gilt casket with a gabled lid and jewelled bands on a plinth of white marble, glowing faintly, along z. */
export const addReliquary = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.box('spireMarble', [-0.7, 0, -1.1], [0.7, 0.2, 1.1]);
        mesh.box('spireMarble', [-0.55, 0.2, -0.95], [0.55, 1.0, 0.95]);
        mesh.box('spireGold', [-0.62, 1.0, -1.02], [0.62, 1.06, 1.02]);
        mesh.box('spireGold', [-0.4, 1.06, -0.8], [0.4, 1.5, 0.8]);
        mesh.extrudeSide(
            'spireGold',
            [
                [-0.82, 1.5],
                [0, 1.5],
                [-0.41, 1.9],
            ],
            [-0.45, 0.45],
        );
        for (const z of [-0.5, 0, 0.5]) {
            mesh.box('spireGoldDeep', [-0.42, 1.2, z - 0.03], [0.42, 1.26, z + 0.03]);
            mesh.box('spireGlow', [-0.41, 1.3, z - 0.06], [-0.4, 1.42, z + 0.06]);
            mesh.box('spireGlow', [0.4, 1.3, z - 0.06], [0.41, 1.42, z + 0.06]);
        }
        context.addLight([0, 2.4, 0], { color: 0xffe3a0, candela: 14, behavior: { kind: 'steady' } });
        context.addBoxCollider({ x0: -0.7, z0: -1.1, x1: 0.7, z1: 1.1 });
        context.withDetail('reliquary', () => {
            for (const turns of [1, 3] as const)
                context.withFrame({ position: [0, 0], turns }, () => {
                    raisedFrame(mesh, 'spireGold', [-0.88, 0.27], [0.88, 0.93], 0.55, { width: 0.025 });
                    for (const x of [-0.75, -0.25, 0.25, 0.75]) {
                        mesh.cylinder('spireGold', [x, 0.42], 0.022, [1.06, 1.46], { segments: 8 });
                        mesh.box('spireGold', [x - 0.035, 1.44, 0.38], [x + 0.035, 1.49, 0.46]);
                    }
                    for (let gem = 0; gem < 9; gem++) stud(mesh, 'signalRed', [-0.72 + gem * 0.18, 1.11, 0.402], 0.024);
                });
            mesh.box('spireGold', [-0.42, 1.48, -0.84], [0.42, 1.52, 0.84]);
        });
    });

/** A screen of gilt lattice `width` wide and `height` tall: slender posts, roundels between rails and a row of finials. */
export const addGildedScreen = (context: ChunkContext, placement: PropPlacement, width: number, height = 3.2): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const half = width / 2;
        const bays = Math.max(2, Math.round(width / 0.7));
        for (const rail of [0.15, height * 0.5, height - 0.15])
            mesh.box('spireGold', [-half, rail - 0.04, -0.04], [half, rail + 0.04, 0.04]);
        for (let post = 0; post <= bays; post++) {
            const x = -half + (width * post) / bays;
            mesh.box('spireGold', [x - 0.025, 0, -0.025], [x + 0.025, height, 0.025]);
            mesh.box('spireGold', [x - 0.04, height, -0.04], [x + 0.04, height + 0.25, 0.04]);
        }
        for (let bay = 0; bay < bays; bay++) {
            const x = -half + ((bay + 0.5) * width) / bays;
            mesh.torus('spireGold', [x, height * 0.75, 0], width / bays / 2 - 0.06, 0.018, { axis: 'z' });
            mesh.torus('spireGold', [x, height * 0.3, 0], width / bays / 2 - 0.1, 0.014, { axis: 'z' });
        }
        context.addBoxCollider({ x0: -half, z0: -0.08, x1: half, z1: 0.08 });
    });

/** A golden altar: a block of white marble banded in gold, two slender candlesticks of gold, facing +z. */
export const addGoldenAltar = (context: ChunkContext, placement: PropPlacement, width = 2.2): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const half = width / 2;
        mesh.box('spireMarble', [-half - 0.15, 0, -0.6], [half + 0.15, 0.16, 0.6]);
        mesh.box('spireMarble', [-half, 0.16, -0.4], [half, 1.02, 0.4]);
        mesh.box('spireGold', [-half - 0.04, 1.02, -0.45], [half + 0.04, 1.08, 0.45]);
        mesh.box('spireGold', [-half - 0.01, 0.5, -0.41], [half + 0.01, 0.58, 0.41]);
        for (const x of [-half + 0.25, half - 0.25]) {
            mesh.lathe(
                'spireGold',
                [x, 1.08, 0],
                [
                    [0, 0],
                    [0.08, 0],
                    [0.03, 0.2],
                    [0.04, 0.9],
                    [0.08, 1.0],
                    [0, 1.0],
                ],
                8,
            );
            mesh.box('spireGlow', [x - 0.015, 2.08, -0.015], [x + 0.015, 2.14, 0.015]);
        }
        context.addBoxCollider({ x0: -half - 0.15, z0: -0.6, x1: half + 0.15, z1: 0.6 });
        context.withDetail('golden altar', () => {
            const panels = Math.max(3, Math.round(width / 0.5));
            for (const turns of [0, 2] as const)
                context.withFrame({ position: [0, 0], turns }, () => {
                    for (let panel = 0; panel < panels; panel++) {
                        const [x0, x1] = [-half + (panel * width) / panels, -half + ((panel + 1) * width) / panels];
                        raisedFrame(mesh, 'spireGold', [x0 + 0.05, 0.21], [x1 - 0.05, 0.46], 0.4, { width: 0.018 });
                        raisedFrame(mesh, 'spireGold', [x0 + 0.05, 0.62], [x1 - 0.05, 0.97], 0.4, { width: 0.018 });
                        mesh.orientedBox(
                            'spireGold',
                            [(x0 + x1) / 2, 0.795, 0.402],
                            [0.11, 0.11, 0.014],
                            [0, 0, Math.PI / 4],
                        );
                    }
                });
            mesh.box('spireGold', [-half - 0.02, 0.16, -0.42], [half + 0.02, 0.19, 0.42]);
        });
    });

/**
 * A parclose: an oak screen of turned spindles `width` wide, closing the front of a chapel but for a gap
 * `gap` wide in the middle. Facing +z.
 */
export const addParclose = (context: ChunkContext, placement: PropPlacement, width = 4, gap = 1.4): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const leaf = (width - gap) / 2;
        for (const side of [-1, 1]) {
            const [near, far] = [gap / 2, gap / 2 + leaf].map((value) => value * side).sort((a, b) => a - b);
            mesh.box('pewOak', [near, 0, -0.06], [far, 0.5, 0.06]);
            mesh.box('pewOak', [near, 1.55, -0.07], [far, 1.65, 0.07]);
            for (let spindle = 0; spindle <= Math.round(leaf / 0.16); spindle++) {
                const x = near + (spindle * (far - near)) / Math.round(leaf / 0.16);
                mesh.box('pewOak', [x - 0.02, 0.5, -0.02], [x + 0.02, 1.55, 0.02]);
            }
            context.addBoxCollider({ x0: near, z0: -0.08, x1: far, z1: 0.08 });
        }
        for (const x of [-width / 2, -gap / 2, gap / 2, width / 2])
            mesh.box('pewOak', [x - 0.07, 0, -0.07], [x + 0.07, 1.9, 0.07]);
    });

/** A bell on a stand of oak: two posts and a beam, the bronze bell hung from it by a yoke, a rope hanging from its wheel. */
export const addBellFrame = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        for (const x of [-0.9, 0.9]) {
            mesh.box('pewOak', [x - 0.1, 0, -0.5], [x + 0.1, 2.6, -0.3]);
            mesh.box('pewOak', [x - 0.1, 0, 0.3], [x + 0.1, 2.6, 0.5]);
            mesh.orientedBox('pewOak', [x, 1.0, 0], [0.12, 1.8, 0.1], [0.5, 0, 0]);
        }
        mesh.box('pewOak', [-1.0, 2.6, -0.1], [1.0, 2.8, 0.1]);
        mesh.lathe(
            'brass',
            [0, 1.0, 0],
            [
                [0.5, 0],
                [0.48, 0.1],
                [0.36, 0.5],
                [0.28, 0.9],
                [0.12, 1.2],
                [0.12, 1.6],
                [0, 1.6],
            ],
            14,
        );
        mesh.tube('wroughtIron', [0.9, 1.4, 0.4], [0.9, 0.2, 0.6], 0.015, 4);
        context.addBoxCollider({ x0: -1.0, z0: -0.52, x1: 1.0, z1: 0.52 });
        context.withDetail('bell', () => {
            for (const [radius, y] of [
                [0.505, 1.03],
                [0.4, 1.46],
                [0.375, 1.52],
                [0.29, 1.88],
            ])
                mesh.cylinder('brass', [0, 0], radius, [y, y + 0.03], { segments: 18, capped: false });
            mesh.tube('wroughtIron', [0, 1.9, 0], [0, 0.98, 0], 0.022, 5);
            mesh.sphere('wroughtIron', [0, 0.97, 0], 0.075, 8);
            for (const x of [-0.17, 0.17]) mesh.box('wroughtIron', [x - 0.02, 2.4, -0.12], [x + 0.02, 2.82, 0.12]);
            for (const x of [-0.9, 0.9]) {
                mesh.box('pewOak', [x - 0.13, 0, -0.62], [x + 0.13, 0.14, 0.62]);
                mesh.box('pewOak', [x - 0.09, 2.45, -0.5], [x + 0.09, 2.6, 0.5]);
                for (const z of [-0.4, 0.4])
                    for (const y of [0.3, 2.5]) stud(mesh, 'wroughtIron', [x, y, z * 1.26], 0.05);
            }
            mesh.torus('pewOak', [0.72, 2.7, 0], 0.55, 0.025, { axis: 'x' });
            for (let spoke = 0; spoke < 4; spoke++)
                mesh.orientedBox('pewOak', [0.72, 2.7, 0], [0.03, 1.08, 0.04], [(spoke * Math.PI) / 4, 0, 0]);
        });
    });
