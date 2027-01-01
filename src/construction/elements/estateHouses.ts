import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { plateOutline } from '../props/estateStreetProps';
import { drapeOver } from '../props/estateTrees';
import { extrudeOutline } from './facadeSite';
import { drawAerial, drawFrontDoor, drawSlope, drawWindow, groundFloor, type RoofTiles, upperFloor } from './villas';

/**
 * The houses of the estate on the hill that are not its villas (`villas.ts`): a pink cottage, a house behind a round terrace of
 * brick, one with its roof for a garden, and a row of three. The front of each looks to +z, and nobody can get in.
 */

/** A roof of two slopes whose ridge runs along z, over walls from `-half` to `half` that end at `top`. */
export type Gable = {
    half: number;
    /** Where its walls stand, along z. */
    along: Vec2;
    top: number;
    /** Rise over run. */
    pitch: number;
    /** How far it reaches out past its walls. */
    overhang: number;
    /** How far down from the ridge its ends are cut back into a little hip, in metres. */
    clip: number;
    walls: MaterialKey;
    tiles?: RoofTiles;
};

/** The little hip an end of a gable at `z` is cut back into, `cut` out to either side of its ridge. */
const drawClippedEnd = (
    context: ChunkContext,
    { cut, ridge, pitch }: { cut: number; ridge: number; pitch: number },
    z: number,
    inward: 1 | -1,
): void => {
    const { mesh } = context;
    const low = ridge - cut * pitch;
    const steep = Math.hypot(1, pitch);
    drawSlope(context, [
        [-cut, low, z],
        [cut, low, z],
        [0.01, ridge, z + inward * cut],
        [-0.01, ridge, z + inward * cut],
    ]);
    mesh.triangle(
        'plasterWall',
        [
            [-cut, low - 0.08, z],
            [cut, low - 0.08, z],
            [0, ridge - 0.08, z + inward * cut],
        ],
        [0, -1 / steep, (inward * pitch) / steep],
    );
    mesh.tube('terracotta', [-cut, low - 0.03, z], [cut, low - 0.03, z], 0.06, 6);
    for (const x of [-cut, cut]) mesh.tube('terracotta', [x, low, z], [0, ridge, z + inward * cut], 0.07, 6);
};

/** Draws a gable and the walls under it, and returns how high its ridge is. */
export const drawGable = (
    context: ChunkContext,
    { half, along, top, pitch, overhang, clip, walls, tiles = 'pantile' }: Gable,
): number => {
    const { mesh } = context;
    const edging = tiles === 'slate' ? 'metalDark' : 'terracotta';
    const reach = half + overhang;
    const ridge = top + 0.1 + half * pitch;
    const heightAt = (x: number) => ridge - Math.abs(x) * pitch;
    const [back, front] = [along[0] - overhang, along[1] + overhang];
    const cut = clip / pitch;
    const steep = Math.hypot(1, pitch);
    for (const side of [-1, 1]) {
        const at = (x: number, z: number, under = 0): Vec3 => [side * x, heightAt(x) - under, z];
        drawSlope(context, [at(reach, front), at(reach, back), at(cut, back), at(cut, front)], { tiles });
        if (cut)
            drawSlope(context, [at(cut, front), at(cut, back), at(0, back + cut), at(0, front - cut)], {
                below: (reach - cut) * steep,
                tiles,
            });
        // The boards seen from under the eaves, and a lip of tiles all round.
        const under: Vec3 = [-side * pitch, -1, 0];
        const length = Math.hypot(...under);
        mesh.quad(
            'plasterWall',
            [at(reach, front, 0.09), at(reach, back, 0.09), at(cut, back, 0.09), at(cut, front, 0.09)],
            [under[0] / length, under[1] / length, 0],
        );
        mesh.tube(edging, at(reach, back, 0.04), at(reach, front, 0.04), 0.06, 6);
        for (const z of [back, front]) mesh.tube(edging, at(reach, z, 0.03), at(cut, z, 0.03), 0.07, 6);
    }
    if (cut) {
        drawClippedEnd(context, { cut, ridge, pitch }, front, -1);
        drawClippedEnd(context, { cut, ridge, pitch }, back, 1);
    }
    mesh.tube(edging, [0, ridge, back + cut], [0, ridge, front - cut], 0.1, 6);
    // Over the walls a hip has already climbed as far as it reaches out, so they end in a short level edge under it.
    const crest = Math.max(0, cut - overhang);
    const outline: Vec2[] = [
        [-half, top - 0.02],
        [half, top - 0.02],
        [half, heightAt(half) - 0.06],
        [crest, heightAt(crest) - 0.06],
        ...(crest ? [[-crest, heightAt(crest) - 0.06] as Vec2] : []),
        [-half, heightAt(half) - 0.06],
    ];
    extrudeOutline(mesh, walls, outline, along);
    return ridge;
};

/** The timber brackets a verge rests on, up both sides of a gable at `z`. */
const drawVergeBrackets = ({ mesh }: ChunkContext, { half, top, pitch, overhang }: Gable, z: number): void => {
    for (const side of [-1, 1])
        for (const share of [0.99, 0.72, 0.45]) {
            const x = side * half * share;
            const y = top + half * pitch * (1 - share) - 0.04;
            mesh.box('walnut', [x - 0.05, y - 0.12, z], [x + 0.05, y, z + overhang - 0.03], ['n']);
            mesh.box('walnut', [x - 0.05, y - 0.6, z], [x + 0.05, y - 0.12, z + 0.07], ['n']);
            mesh.orientedBox('walnut', [x, y - 0.33, z + overhang * 0.42], [0.07, 0.6, 0.07], [0.72, 0, 0]);
        }
};

/** A hood of tiles over a door at `x`, held out on two scrolls of black iron. */
const drawPorchHood = (context: ChunkContext, x: number, z: number): void => {
    const { mesh } = context;
    const [half, out] = [1, 0.95];
    drawSlope(context, [
        [x - half, 2.42, z + out],
        [x + half, 2.42, z + out],
        [x + half, 2.86, z],
        [x - half, 2.86, z],
    ]);
    mesh.box('walnut', [x - half, 2.34, z], [x + half, 2.4, z + out - 0.02], ['n']);
    mesh.tube('terracotta', [x - half, 2.41, z + out], [x + half, 2.41, z + out], 0.05, 6);
    for (const side of [-1, 1]) {
        const at = x + side * (half - 0.12);
        mesh.tube('railIron', [at, 1.62, z + 0.03], [at, 2.34, z + 0.03], 0.018, 5);
        mesh.tube('railIron', [at, 1.62, z + 0.03], [at, 2.33, z + out - 0.15], 0.018, 5);
        mesh.torus('railIron', [at, 2.15, z + 0.23], 0.14, 0.014, { axis: 'x' });
        mesh.torus('railIron', [at, 1.9, z + 0.12], 0.08, 0.012, { axis: 'x' });
    }
};

/** The ground plan of the pink cottage. */
export const cottageSize: Vec2 = [7.6, 8.2];

/**
 * A pink cottage of one floor, its gable to the street with the point of it clipped: timber brackets under the verge, a band
 * of oxblood round it, a round window high up, and a hood of tiles over the door.
 */
export const addCottage = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const [x, z] = [cottageSize[0] / 2, cottageSize[1] / 2];
        const top = 2.95;
        mesh.box('estateRose', [-x, -0.2, -z], [x, top, z], ['top', 'bottom']);
        mesh.box('estateStone', [-x - 0.03, -0.2, -z - 0.03], [x + 0.03, 0.35, z + 0.03], ['bottom']);
        mesh.box('galleryOxblood', [-x - 0.03, top - 0.1, -z - 0.03], [x + 0.03, top + 0.06, z + 0.03]);
        const gable: Gable = {
            half: x,
            along: [-z, z],
            top,
            pitch: 0.66,
            overhang: 0.6,
            clip: 0.85,
            walls: 'estateRose',
        };
        const ridge = drawGable(context, gable);
        drawVergeBrackets(context, gable, z);
        const oculus: Vec2 = [0, top + 0.98];
        extrudeOutline(mesh, 'galleryOxblood', plateOutline(oculus, 0.48, 24), [z, z + 0.05]);
        extrudeOutline(mesh, 'plasticWhite', plateOutline(oculus, 0.36, 24), [z + 0.05, z + 0.07]);
        extrudeOutline(mesh, 'darkWindow', plateOutline(oculus, 0.3, 24), [z + 0.07, z + 0.08]);
        drawFrontDoor(context, 1.7, z, false);
        drawPorchHood(context, 1.7, z);
        for (const at of [-2.1, -0.35]) drawWindow(context, z, [at - 0.4, at + 0.4], [0.95, 2.2]);
        for (const turns of [1, 2, 3] as const)
            mesh.withFrame({ position: [0, 0], turns }, () => {
                const out = turns === 2 ? z : x;
                for (const at of [-2.2, 1.6]) drawWindow(context, out, [at - 0.45, at + 0.45], [0.95, 2.15]);
            });
        mesh.box('estateRose', [-2.2, ridge - 1.6, -2.3], [-1.6, ridge + 0.5, -1.7], ['bottom']);
        mesh.box('terracotta', [-2.3, ridge + 0.5, -2.4], [-1.5, ridge + 0.58, -1.6]);
        context.addBoxCollider({ x0: -x, z0: -z, x1: x, z1: z });
    });

/** A round terrace of brick at the corner of a house, `radius` from `center`, a rail of iron about its edge. */
const drawRoundTerrace = (context: ChunkContext, center: Vec2, radius: number, height: number): void => {
    const { mesh } = context;
    mesh.ring('brickRed', center, radius, [-0.2, height - 0.08], 'outward');
    mesh.cylinder('limestone', center, radius + 0.08, [height - 0.08, height], { segments: 40 });
    const posts = 22;
    const at = (step: number, y: number): Vec3 => {
        const angle = (step / posts) * Math.PI - 0.12;
        return [center[0] + Math.cos(angle) * (radius - 0.06), y, center[1] + Math.sin(angle) * (radius - 0.06)];
    };
    for (let step = 0; step <= posts + 1; step++) {
        mesh.tube('railIron', at(step, height), at(step, height + 0.92), 0.012, 5);
        if (step > posts) continue;

        for (const y of [height + 0.08, height + 0.92]) mesh.tube('railIron', at(step, y), at(step + 1, y), 0.02, 5);
    }
    context.addCircleCollider(center, radius);
};

/** The ground a terraced house takes, its round terrace included. */
export const terraceHouseSize: Vec2 = [10.6, 9.4];

/**
 * The house with the round terrace, in metres: how high its ground floor is raised and where the walls of its low half and
 * its tall one end, then its sides and where the two halves meet, and its back and front.
 */
const terraced = {
    raised: 0.95,
    low: 3.65,
    tall: 5.95,
    left: -5,
    middle: -0.3,
    right: 5,
    back: -4.2,
    front: 1.6,
} as const;
const terracedRoof = { pitch: 0.36, overhang: 0.75, clip: 0, walls: 'estateCream' } as const;
const [terracedDown, terracedUp]: readonly [Vec2, Vec2] = [
    [terraced.raised + 0.8, terraced.raised + 2.05],
    [terraced.low + 0.55, terraced.low + 1.75],
];

/** Its tall half, the gable to the street, and the stack of stone up the front of it. */
const drawTallHalf = (context: ChunkContext): void => {
    const { mesh } = context;
    const { raised, tall, left, middle, back, front } = terraced;
    const [half, z] = [(middle - left) / 2, front + 0.7];
    mesh.box('brickRed', [left, -0.2, back - 0.3], [middle, raised, z], ['top', 'bottom']);
    mesh.box('estateCream', [left, raised, back - 0.3], [middle, tall, z], ['top', 'bottom']);
    mesh.withFrame({ position: [(left + middle) / 2, 0], turns: 0 }, () => {
        const ridge = drawGable(context, { ...terracedRoof, half, along: [back - 0.3, z], top: tall });
        for (const heights of [terracedDown, terracedUp]) drawWindow(context, z, [-1.35, -0.45], heights, 'walnut');
        mesh.box('estateStone', [0.95, -0.2, z], [1.75, ridge + 0.55, z + 0.5], ['n', 'bottom']);
        mesh.cylinder('metalDark', [1.35, z + 0.25], 0.17, [ridge + 0.55, ridge + 1], { segments: 12 });
        mesh.cylinder('metalDark', [1.35, z + 0.25], 0.28, [ridge + 1.05, ridge + 1.2], {
            segments: 12,
            topRadius: 0.04,
        });
    });
};

/**
 * A cream house of low gables with wide eaves, its ground floor raised over a cellar of brick: brown shutters, a stack of stone up
 * its front under a black cowl, and a round terrace of brick before its living room.
 */
export const addTerraceHouse = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const { raised, low, left, middle, right, back, front } = terraced;
        mesh.box('brickRed', [middle, -0.2, back], [right, raised, front], ['top', 'bottom', 'w']);
        mesh.box('estateCream', [middle, raised, back], [right, low, front], ['top', 'bottom', 'w']);
        const wide = (right - middle) / 2;
        mesh.withFrame({ position: [(middle + right) / 2, (back + front) / 2], turns: 1 }, () =>
            drawGable(context, { ...terracedRoof, half: (front - back) / 2, along: [-wide, wide], top: low }),
        );
        drawTallHalf(context);
        drawRoundTerrace(context, [2.2, front + 0.05], 2.75, raised);
        for (const at of [1.3, 3.5]) drawWindow(context, front, [at - 0.65, at + 0.65], [raised + 0.02, raised + 2.15]);
        for (const [turns, out, across] of [
            [1, right, 1.3],
            [3, -left, -1.3],
        ] as const)
            mesh.withFrame({ position: [0, 0], turns }, () =>
                drawWindow(context, out, [across - 0.45, across + 0.45], terracedDown, 'walnut'),
            );
        mesh.withFrame({ position: [0, 0], turns: 2 }, () => {
            for (const at of [-3.4, -1.4]) drawWindow(context, -back, [at - 0.45, at + 0.45], terracedDown, 'walnut');
            for (const heights of [terracedDown, terracedUp])
                drawWindow(context, -back + 0.3, [2.1, 3], heights, 'walnut');
        });
        context.addBoxCollider({ x0: left, z0: back - 0.3, x1: middle, z1: front + 1.2 });
        context.addBoxCollider({ x0: middle, z0: back, x1: right, z1: front });
    });

/** A rail of thin iron bars round `[x0, z0]` to `[x1, z1]` on a floor `y` high, open along none of its sides. */
const drawRailRound = ({ mesh }: ChunkContext, [x0, z0]: Vec2, [x1, z1]: Vec2, y: number, height: number): void => {
    const corners: Vec2[] = [
        [x0, z0],
        [x1, z0],
        [x1, z1],
        [x0, z1],
    ];
    corners.forEach(([ax, az], index) => {
        const [bx, bz] = corners[(index + 1) % 4];
        for (const up of [0.08, height]) mesh.tube('railIron', [ax, y + up, az], [bx, y + up, bz], 0.018, 5);
        const bars = Math.max(2, Math.round(Math.hypot(bx - ax, bz - az) / 0.32));
        for (let bar = 0; bar < bars; bar++) {
            const [x, z] = [ax + ((bx - ax) * bar) / bars, az + ((bz - az) * bar) / bars];
            mesh.tube('railIron', [x, y, z], [x, y + height, z], 0.01, 4);
        }
    });
};

/** The ground plan of the house with a garden for a roof, its balcony included. */
export const flatHouseSize: Vec2 = [7.4, 9.2];

/** A tall white house of three floors with a flat roof: a rail round it, washing lines, and a balcony that vines have taken. */
export const addFlatHouse = (context: ChunkContext, placement: PropPlacement, walls: MaterialKey): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const [x, back, front] = [flatHouseSize[0] / 2, -4.4, 3.4];
        const floors = [0, groundFloor, groundFloor + upperFloor];
        const top = groundFloor + upperFloor * 2;
        mesh.box(walls, [-x, -0.2, back], [x, top + 0.35, front], ['top', 'bottom']);
        mesh.box('estateStone', [-x - 0.03, -0.2, back - 0.03], [x + 0.03, 0.9, front + 0.03], ['bottom']);
        mesh.box('terracotta', [-x - 0.08, top + 0.35, back - 0.08], [x + 0.08, top + 0.43, front + 0.08]);
        drawRailRound(context, [-x + 0.1, back + 0.1], [x - 0.1, front - 0.1], top + 0.43, 0.75);
        // The head of the stairs, and the lines between it and the rail.
        mesh.box(walls, [-x + 0.3, top + 0.4, back + 0.3], [-x + 3, top + 2.7, back + 3.2], ['bottom']);
        mesh.box('terracotta', [-x + 0.2, top + 2.7, back + 0.2], [-x + 3.1, top + 2.78, back + 3.3]);
        for (const z of [back + 1, back + 1.7, back + 2.4])
            mesh.tube('rubber', [-x + 3, top + 2.2, z], [x - 0.1, top + 1.18, z], 0.006, 4);
        drawAerial(mesh, [-x + 1.4, top + 2.7, back + 1], top + 4.6);
        const out = front + 1.15;
        mesh.box('plasterWall', [-x + 0.3, groundFloor - 0.14, front], [x - 0.3, groundFloor + 0.04, out], ['n']);
        drawRailRound(context, [-x + 0.36, front + 0.02], [x - 0.36, out - 0.06], groundFloor + 0.04, 0.9);
        mesh.withFrame({ position: [0, out - 0.05], turns: 0 }, () =>
            drapeOver(context, [-x + 0.5, x - 1.9], { top: groundFloor + 0.9, leaves: 'leaf' }),
        );
        drawFrontDoor(context, x - 1.5, front + 0.03, false);
        mesh.box('estateBlind', [-x + 0.7, 0.03, front], [-x + 3.6, 2.35, front + 0.06], ['n']);
        for (const floor of floors.slice(1))
            for (const at of [-1.8, 1.7])
                drawWindow(context, front, [at - 0.55, at + 0.55], [floor + (floor > 3 ? 0.9 : 0.08), floor + 2.15]);
        for (const turns of [1, 2, 3] as const)
            mesh.withFrame({ position: [0, 0], turns }, () => {
                const face = turns === 2 ? -back : x;
                for (const floor of floors)
                    for (const at of [-2, 1.4])
                        drawWindow(context, face, [at - 0.4, at + 0.4], [floor + 1, floor + 2.1]);
            });
        context.addBoxCollider({ x0: -x, z0: back, x1: x, z1: front });
    });

/** How wide a house of a row is and how deep, and how many stand in one. */
const rowHouse: Vec2 = [4.5, 7];
const rowCount = 3;
export const rowHousesSize: Vec2 = [rowHouse[0] * rowCount, rowHouse[1] + 1.6];

/** An awning let down over a window from `x0` to `x1`, its edge cut in scallops. */
const drawAwning = ({ mesh }: ChunkContext, z: number, [x0, x1]: Vec2, y: number): void => {
    const [out, drop] = [1, 0.42];
    const length = Math.hypot(out, drop);
    for (const [face, under] of [
        [1, 0],
        [-1, 0.012],
    ])
        mesh.quad(
            'awningTeal',
            [
                [x0, y - drop - under, z + out],
                [x1, y - drop - under, z + out],
                [x1, y - under, z],
                [x0, y - under, z],
            ],
            [0, (face * out) / length, (face * drop) / length],
        );
    const scallops = Math.round((x1 - x0) / 0.2);
    const wide = (x1 - x0) / scallops;
    for (let scallop = 0; scallop < scallops; scallop++) {
        const middle: Vec2 = [x0 + (scallop + 0.5) * wide, y - drop];
        const edge = Array.from({ length: 7 }, (_, step): Vec2 => {
            const angle = Math.PI + (step / 6) * Math.PI;
            return [middle[0] + (Math.cos(angle) * wide) / 2, middle[1] + Math.sin(angle) * 0.13];
        });
        extrudeOutline(mesh, 'awningTeal', edge, [z + out - 0.006, z + out + 0.006]);
    }
    mesh.tube('plasticWhite', [x0, y, z + 0.04], [x1, y, z + 0.04], 0.035, 6);
};

/** A row of `count` narrow houses under one roof, each a door, a balcony and the colour it was last painted, every blind down where it `isShut`. */
export const addRowHouses = (
    context: ChunkContext,
    placement: PropPlacement,
    { count = rowCount, isShut = false }: { count?: number; isShut?: boolean } = {},
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const [wide, deep] = rowHouse;
        const [whole, z] = [wide * count, deep / 2];
        const top = groundFloor + upperFloor;
        mesh.withFrame({ position: [0, 0], turns: 1 }, () =>
            drawGable(context, {
                half: z,
                along: [-whole / 2, whole / 2],
                top,
                pitch: 0.44,
                overhang: 0.4,
                clip: 0,
                walls: 'estateRose',
            }),
        );
        for (let house = 0; house < count; house++) {
            const walls =
                house === 1 ? 'estateCream' : random.pick(['estateRose', 'estateRose', 'renderOchre'] as const);
            const start = -whole / 2 + house * wide;
            mesh.box(walls, [start, -0.2, -z], [start + wide, top, z], ['top', 'bottom']);
            mesh.box('estateStone', [start, -0.2, z], [start + wide, 0.7, z + 0.03], ['n', 'bottom']);
            mesh.box('metalPaint', [start - 0.04, 0, z], [start + 0.04, top - 0.05, z + 0.08], ['n']);
            // Every ridge has its own stack, and the wall between two houses shows over the tiles.
            mesh.box('brickRed', [start + 0.5, top + 0.6, -0.9], [start + 1.1, top + 2.3, -0.4], ['bottom']);
            mesh.box('terracotta', [start + 0.42, top + 2.3, -0.98], [start + 1.18, top + 2.38, -0.32]);
            const middle = start + wide / 2;
            drawFrontDoor(context, middle + 1.1, z + 0.03, true);
            drawWindow(context, z + 0.03, [middle - 1.6, middle - 0.4], [0.95, 2.15], undefined, isShut);
            if (random.chance(0.5)) drawAwning(context, z + 0.03, [middle - 1.75, middle - 0.15], 2.52);
            const out = z + 0.75;
            mesh.box(
                'plasterWall',
                [middle - 1.8, groundFloor - 0.02, z],
                [middle - 0.1, groundFloor + 0.12, out],
                ['n'],
            );
            drawRailRound(context, [middle - 1.74, z + 0.03], [middle - 0.16, out - 0.05], groundFloor + 0.12, 0.9);
            drawWindow(
                context,
                z,
                [middle - 1.5, middle - 0.4],
                [groundFloor + 0.16, groundFloor + 2.2],
                undefined,
                isShut,
            );
            drawWindow(
                context,
                z,
                [middle + 0.7, middle + 1.6],
                [groundFloor + 0.95, groundFloor + 2.2],
                undefined,
                isShut,
            );
        }
        mesh.withFrame({ position: [0, 0], turns: 2 }, () => {
            for (let x = -whole / 2 + 1.2; x < whole / 2; x += 2.25)
                for (const floor of [0, groundFloor])
                    drawWindow(context, z, [x - 0.45, x + 0.45], [floor + 0.95, floor + 2.15], undefined, isShut);
        });
        context.addBoxCollider({ x0: -whole / 2, z0: -z, x1: whole / 2, z1: z });
    });
