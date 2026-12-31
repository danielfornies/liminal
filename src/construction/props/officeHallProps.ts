import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp } from '../../shared/math';
import { expandRect } from '../../shared/rect';
import { onCircle } from '../../shared/vectors';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';

/** What the office floors that are each one thing are made of: filing drawers, post tubes, desks on desks. */

/** One filing drawer, front on: how wide, and how high. */
export const drawerFace: Vec2 = [0.48, 0.32];

/** The plinth a block of cabinets stands on. */
export const cabinetPlinth = 0.1;

/**
 * A block of steel cabinets over the whole of `rect` and `high`, `front` painted up every face of it from a plinth, with a
 * steel lid: however many doors and drawers there are, they cost what a wall does.
 */
export const addCabinetBlock = (context: ChunkContext, rect: Rect, high: number, front: MaterialKey): void => {
    context.withFrame({ position: [rect.x0, rect.z0], turns: 0, decay: 'whole' }, () => {
        const { mesh } = context;
        const [wide, deep] = [rect.x1 - rect.x0, rect.z1 - rect.z0];
        mesh.withFrame(
            { position: [0, 0], turns: 0 },
            () => mesh.box(front, [0, 0, 0], [wide, high, deep], ['top', 'bottom']),
            cabinetPlinth,
        );
        mesh.box('metalDark', [0.04, 0, 0.04], [wide - 0.04, cabinetPlinth, deep - 0.04], ['top', 'bottom']);
        const top = cabinetPlinth + high;
        mesh.box('metalPaint', [-0.02, top, -0.02], [wide + 0.02, top + 0.05, deep + 0.02], ['bottom']);
    });
    context.addBoxCollider(rect);
};

/** A block of filing drawers over the whole of `rect`, `rows` of them up every face. */
export const addDrawerBlock = (context: ChunkContext, rect: Rect, rows: number): void =>
    addCabinetBlock(context, rect, rows * drawerFace[1], 'drawerWall');

/**
 * One drawer drawn right out of a block, `length` along +z from the face at the origin and `row` rows up, a run of
 * manila folders standing in it from end to end.
 */
export const addOpenDrawer = (context: ChunkContext, placement: PropPlacement, row: number, length: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const [half, high] = [drawerFace[0] / 2 - 0.02, drawerFace[1] - 0.04];
        const foot = cabinetPlinth + row * drawerFace[1] + 0.02;
        mesh.box('metalPaint', [-half, foot, 0], [half, foot + 0.02, length]);
        for (const side of [-1, 1])
            mesh.box('metalPaint', [side * half - 0.01, foot, 0], [side * half + 0.01, foot + high * 0.7, length]);
        mesh.withFrame(
            { position: [-drawerFace[0] / 2, length], turns: 0 },
            () => mesh.box('drawerWall', [0, 0, 0], [drawerFace[0], drawerFace[1], 0.03]),
            foot - 0.02,
        );
        for (let z = 0.06; z < length - 0.05; z += 0.045)
            mesh.orientedBox(
                'cardboard',
                [0, foot + 0.02 + high * 0.42, z],
                [half * 1.86, high * (0.8 + random.range(0, 0.1)), 0.006],
                [random.range(-0.08, 0.08), 0, 0],
            );
    });

/** The post tubes: how thick, how high over the floor they run, and how high their mouths hang. */
const post = { radius: 0.055, run: 3.55, mouth: 1.42, ring: 0.78 } as const;

/** One tube out of the ceiling at `reach` from the middle, in along `angle`, and down to its mouth over the table. */
const drawPostTube = ({ mesh, ceilingHeight }: ChunkContext, angle: number, reach: number): void => {
    const at = (out: number, y: number): Vec3 => onCircle(angle, out, y);
    const { radius, run, mouth, ring } = post;
    const ends: Vec3[] = [
        at(reach, ceilingHeight),
        at(reach, run + 0.22),
        at(reach - 0.07, run + 0.07),
        at(reach - 0.22, run),
        at(ring + 0.3, run),
        at(ring + 0.09, run - 0.09),
        at(ring, run - 0.3),
        at(ring, mouth),
    ];
    for (let end = 1; end < ends.length; end++) mesh.tube('brass', ends[end - 1], ends[end], radius, 9);
    mesh.taperedTube('brass', at(ring, mouth), at(ring, mouth - 0.08), [radius, radius * 1.5], 9);
    // A collar where it leaves the ceiling, and one at a joint along its run.
    mesh.cylinder(
        'metalDark',
        [at(reach, 0)[0], at(reach, 0)[2]],
        radius * 1.7,
        [ceilingHeight - 0.03, ceilingHeight],
        {
            segments: 9,
        },
    );
    const joint = lerp(ring, reach, 0.55);
    mesh.tube('metalDark', at(joint, run), at(joint + 0.1, run), radius * 1.2, 9);
};

/**
 * Where the building's post comes in: `count` brass tubes out of the ceiling in a ring `reach` across the room, running in
 * like the rays of a star, and all turning down over one round table. One canister has come.
 */
export const addPostTubes = (context: ChunkContext, center: Vec2, count: number, reach: number): void =>
    context.withFrame({ position: center, turns: 0, decay: 'whole' }, () => {
        const { mesh } = context;
        for (let tube = 0; tube < count; tube++) drawPostTube(context, ((tube + 0.5) / count) * Math.PI * 2, reach);
        mesh.torus('metalDark', [0, post.mouth + 0.3, 0], post.ring, 0.025, { axis: 'y' });
        mesh.cylinder('deskWalnut', [0, 0], 1.05, [0.78, 0.84], { segments: 40 });
        mesh.cylinder('metalDark', [0, 0], 0.16, [0, 0.78], { segments: 14, topRadius: 0.1 });
        mesh.cylinder('metalDark', [0, 0], 0.5, [0, 0.04], { segments: 24 });
        mesh.tube('brass', [-0.13, 0.885, 0.62], [0.09, 0.885, 0.7], 0.045, 12, true);
        context.addCircleCollider([0, 0], 1.05, { top: 0.84 });
    });

/** A desk as an office buys them by the hundred: a top, two panel ends and a modesty panel, its user's side at +z. */
const drawPlainDesk = ({ mesh }: ChunkContext, top: MaterialKey): void => {
    mesh.box(top, [-0.75, 0.72, -0.375], [0.75, plainDeskHigh, 0.375]);
    for (const x of [-0.73, 0.7]) mesh.box('metalPaint', [x, 0, -0.34], [x + 0.03, 0.72, 0.34]);
    mesh.box('metalPaint', [-0.7, 0.25, -0.3], [0.7, 0.72, -0.28]);
};

/** How high a plain desk is. */
export const plainDeskHigh = 0.755;

/**
 * Every desk of a floor stood on every other: four to a storey, end to side round an empty middle, each storey turned a
 * little further than the one it stands on, so that the whole of it twists as it climbs.
 */
export const addDeskTower = (context: ChunkContext, center: Vec2, storeys: number, twist: number): void => {
    const { mesh } = context;
    context.withFrame({ position: center, turns: 0, decay: 'whole' }, () => {
        for (let storey = 0; storey < storeys; storey++)
            for (let desk = 0; desk < 4; desk++) {
                const yaw = storey * twist + (desk * Math.PI) / 2;
                const [out, along] = [0.75, 0.375];
                const position: Vec2 = [
                    Math.cos(yaw) * along + Math.sin(yaw) * out,
                    -Math.sin(yaw) * along + Math.cos(yaw) * out,
                ];
                mesh.withFrame(
                    { position, turns: 0, pose: { yaw } },
                    () => drawPlainDesk(context, 'deskOak'),
                    storey * plainDeskHigh,
                );
            }
        context.addCircleCollider([0, 0], 1.6);
    });
};

/** A vending machine's front: how wide, and how high. */
const vendingFace: Vec2 = [0.94, 1.9];

/** How far apart vending machines stand in a rank. */
export const vendingPitch = vendingFace[0] + 0.03;

/**
 * A vending machine that is the same as every other, facing +z: stocked alike, lit from inside, its painted front the light
 * of the room it stands in.
 */
export const addVendingTwin = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const [half, foot, top, deep] = [vendingFace[0] / 2, 0.06, 0.06 + vendingFace[1], 0.4];
        mesh.box('serverBlack', [-half, foot, -deep], [half, top, deep], ['s', 'bottom']);
        mesh.box('metalDark', [-half + 0.03, 0, -deep + 0.03], [half - 0.03, foot, deep - 0.05], ['top', 'bottom']);
        mesh.quad(
            'vendingFront',
            [
                [-half, foot, deep],
                [half, foot, deep],
                [half, top, deep],
                [-half, top, deep],
            ],
            [0, 0, 1],
            [
                [0, 0],
                [1, 0],
                [1, 1],
                [0, 1],
            ],
        );
        context.addBoxCollider({ x0: -half, z0: -deep, x1: half, z1: deep });
    });

/** Fabric partitions round three sides of `rect`, open towards +z in the frame, at the height of a person sitting. */
export const addCubicle = (context: ChunkContext, placement: PropPlacement, [wide, deep]: Vec2, high = 1.5): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const [x, z] = [wide / 2, deep / 2];
        const panels: Rect[] = [
            { x0: -x, z0: -z, x1: x, z1: -z + 0.06 },
            { x0: -x, z0: -z, x1: -x + 0.06, z1: z },
            { x0: x - 0.06, z0: -z, x1: x, z1: z },
        ];
        for (const panel of panels) {
            mesh.box('officeFabricPanel', [panel.x0, 0.08, panel.z0], [panel.x1, high, panel.z1], ['bottom', 'top']);
            const rail = expandRect(panel, 0.008);
            mesh.box('metalDark', [rail.x0, high, rail.z0], [rail.x1, high + 0.03, rail.z1], ['bottom']);
            mesh.box('metalDark', [rail.x0, 0, rail.z0], [rail.x1, 0.08, rail.z1], ['bottom']);
            context.addBoxCollider(panel, { top: high });
        }
        mesh.withoutHolding(() => {
            // Posts where the panels join, a joint half way along each, and the feet the open ends stand on.
            for (const side of [-1, 1]) {
                const inner = side * (x - 0.03);
                for (const at of [-z + 0.03, z])
                    mesh.box(
                        'metalDark',
                        [inner - 0.042, 0, at - 0.042],
                        [inner + 0.042, high + 0.045, at + 0.042],
                        ['bottom'],
                    );
                mesh.box('metalDark', [inner - 0.036, 0.08, -0.008], [inner + 0.036, high, 0.008], ['top', 'bottom']);
                mesh.box('metalDark', [inner - 0.16, 0, z - 0.03], [inner + 0.16, 0.025, z + 0.03], ['bottom']);
            }
            mesh.box('metalDark', [-0.008, 0.08, -z - 0.006], [0.008, high, -z + 0.066], ['top', 'bottom']);
        });
    });

/** How high a glass booth is inside. */
const boothHigh = 2.3;

/**
 * A booth of glass no bigger than a lift, `wide` each way and open towards +z: a dark steel frame, one clear pane to a side,
 * and its whole ceiling a lamp.
 */
export const addGlassBooth = (context: ChunkContext, placement: PropPlacement, wide: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const half = wide / 2;
        const walls: [Vec2, Vec2, Vec3][] = [
            [
                [-half, -half],
                [half, -half],
                [0, 0, -1],
            ],
            [
                [-half, -half],
                [-half, half],
                [-1, 0, 0],
            ],
            [
                [half, -half],
                [half, half],
                [1, 0, 0],
            ],
        ];
        for (const [[x0, z0], [x1, z1], normal] of walls) {
            mesh.quad(
                'glass',
                [
                    [x0, 0, z0],
                    [x1, 0, z1],
                    [x1, boothHigh, z1],
                    [x0, boothHigh, z0],
                ],
                normal,
            );
            mesh.box('metalDark', [x0 - 0.02, 0, z0 - 0.02], [x1 + 0.02, 0.06, z1 + 0.02], ['bottom']);
            context.addBoxCollider({ x0: x0 - 0.02, z0: z0 - 0.02, x1: x1 + 0.02, z1: z1 + 0.02 });
        }
        for (const x of [-half, half])
            for (const z of [-half, half])
                mesh.box('metalDark', [x - 0.03, 0, z - 0.03], [x + 0.03, boothHigh, z + 0.03], ['bottom', 'top']);
        mesh.box('metalDark', [-half - 0.03, boothHigh, -half - 0.03], [half + 0.03, boothHigh + 0.14, half + 0.03]);
        mesh.quad(
            'backlitMilk',
            [
                [-half + 0.08, boothHigh - 0.004, -half + 0.08],
                [half - 0.08, boothHigh - 0.004, -half + 0.08],
                [half - 0.08, boothHigh - 0.004, half - 0.08],
                [-half + 0.08, boothHigh - 0.004, half - 0.08],
            ],
            [0, -1, 0],
        );
        mesh.level('officeCarpetTilesRust', { x0: -half, z0: -half, x1: half, z1: half }, 0.006);
        context.addLight([0, boothHigh - 0.4, 0], { color: 0xfff6e4, candela: 3.4, behavior: steadyLight });
    });
