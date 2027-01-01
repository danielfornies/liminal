import type { ChunkContext } from '../../construction/ChunkContext';
import { addFalseDoor, hangRoomDoor } from '../../construction/elements/doors';
import { addHomeWindows } from '../../construction/elements/homeWindow';
import { addPathWall } from '../../construction/elements/organic';
import { addDrift } from '../../construction/elements/puddles';
import { addSkyWindow } from '../../construction/elements/surreal';
import { addArmchair, addFlushLight, addLampTable } from '../../construction/props/grandProps';
import { addToilet } from '../../construction/props/guestProps';
import {
    addBookcase,
    addCoatStand,
    addDiningTable,
    addFloorLamp,
    addSofa,
    addTelephoneTable,
    addTelevision,
} from '../../construction/props/homeProps';
import { addWasteBin } from '../../construction/props/officeProps';
import { drawPainting } from '../../construction/props/sculptureProps';
import { addWashstand } from '../../construction/props/serviceProps';
import { addSmallThing, addVase } from '../../construction/props/smallThings';
import { addPlant } from '../../construction/props/spaProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { type PaintingSubject, paintingAspect } from '../../materials/textures/paintingTexture';
import { middleOfSpan } from '../../shared/math';
import { hash, SeededRandom } from '../../shared/random';
import { rectOf } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Side } from '../../types/world';
import { subjectsOfTone } from '../artworks';
import { isOnTheDay, isStreetHome } from '../homeWindows';
import { bedroomConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { addGarden, gardenWindow } from './houseGarden';

/**
 * The plan, in chunk metres: the bedroom's door opens in the middle of the south edge of the hall, which
 * runs north into the entrance hall, the front door at its west end. The bathroom lies west of the hall,
 * the kitchen east of it, and the living room across the north of the house, open to the entrance hall.
 * The house ends at its east wall; the rest of the chunk lies sealed beyond it. Walls are named by the
 * line they run along.
 */
const plan = {
    /** The house's east wall, at this x. */
    east: 9.6,
    /** The living room's south wall, at this z. */
    living: 7.4,
    /** The entrance hall's south wall, over the bathroom, at this z. */
    entrance: 9.6,
    /** The wall between the bathroom and the hall, at this x. */
    bath: 3.6,
    /** The wall between the hall and the kitchen, at this x. */
    kitchen: 5.6,
} as const;
const wallHalf = 0.07;
const doorHeight = 2.1;
/** Where the walls inside the house leave a way through, along the wall. */
const openings = {
    living: [1.6, 3.6] as Vec2,
    bath: [10.3, 11.3] as Vec2,
    kitchen: [10.5, 11.5] as Vec2,
};
/** The front door, in the west edge wall of the entrance hall: how far along it its middle lies. */
const frontDoor = {
    side: bedroomConfig.frontDoor.side,
    along: middleOfSpan(bedroomConfig.frontDoor.span),
};
/** The house's windows, each on an edge wall: along it, and sill to head. */
const windows: { side: Side; span: Vec2; heights: Vec2 }[] = [
    { side: 'n', span: [1.2, 3], heights: [0.85, 2.15] },
    { side: 'n', span: [6.4, 8.2], heights: [0.85, 2.15] },
    { side: 's', span: [6.4, 8], heights: [1.05, 2] },
    { side: 'w', span: [13.6, 14.6], heights: [1.45, 2.05] },
];
/** Where each window is, in chunk coordinates at the wall: the birds outside are heard from the nearest. */
export const houseWindows: Vec2[] = windows.map(({ side, span }) => {
    const middle = middleOfSpan(span);
    return side === 'n' ? [middle, 0] : side === 's' ? [middle, 16] : side === 'w' ? [0, middle] : [16, middle];
});

/**
 * Whether this is the house at night, as the player comes back to it from the dream, and leaves it by a hallway, rather than by day, as
 * they wake in it, and leave it where it stands on a street.
 */
const isNight = ({ info: { record } }: ChunkContext): boolean => record.zone !== 'house' && !isOnTheDay(record);

/** Whether a light the player left on when they set off is still on: until they come back, and go up to bed. */
const isLeftOn = (context: ChunkContext): boolean => context.info.record.zone === 'bedroom' && !context.info.returned;

/** Lets daylight into a room of the house over `rect`, by day; where the home stands on a street it comes in by the windows alone. */
const letDaylightIn = (context: ChunkContext, rect: Rect): void => {
    if (context.info.record.zone === 'house') context.addDaylight(rect, context.ceilingHeight);
};

/** A wall inside the house, papered like the bedroom, along `path`. */
const addHouseWall = (context: ChunkContext, path: Vec2[]): void =>
    addPathWall(context, path, {
        height: context.ceilingHeight,
        thickness: wallHalf * 2,
        material: 'bedroomWallpaper',
        wainscot: { material: 'doorFrame', height: context.info.zone.wainscotHeight },
    });

/** A stretch of a wall inside the house that runs along `axis` at `at`, papered between two `heights`: under or over a hole in it. */
const fillWall = (context: ChunkContext, axis: 'x' | 'z', at: number, [start, end]: Vec2, [y0, y1]: Vec2): void =>
    axis === 'x'
        ? context.mesh.box('bedroomWallpaper', [start, y0, at - wallHalf], [end, y1, at + wallHalf])
        : context.mesh.box('bedroomWallpaper', [at - wallHalf, y0, start], [at + wallHalf, y1, end]);

/**
 * The lining of a way through a wall inside the house, running along `axis` at `at`: a jamb at each end
 * of `span` and a head at `height`, with the wall above it filled in to the ceiling.
 */
const lineOpening = (context: ChunkContext, axis: 'x' | 'z', at: number, [start, end]: Vec2, height: number) => {
    const { mesh, ceilingHeight } = context;
    const box = (material: MaterialKey, [a0, a1]: Vec2, [y0, y1]: Vec2, depth: number) =>
        axis === 'x'
            ? mesh.box(material, [a0, y0, at - depth], [a1, y1, at + depth])
            : mesh.box(material, [at - depth, y0, a0], [at + depth, y1, a1]);
    fillWall(context, axis, at, [start, end], [height, ceilingHeight]);
    const lining = wallHalf + 0.012;
    box('doorFrame', [start, start + 0.025], [0, height], lining);
    box('doorFrame', [end - 0.025, end], [0, height], lining);
    box('doorFrame', [start, end], [height - 0.025, height], lining);
};

/** Tiles skinning a wall face up to `top`, between `from` and `to` on the floor plan. */
const tileFace = (context: ChunkContext, from: Vec2, to: Vec2, top: number, material: MaterialKey) =>
    context.mesh.box(material, [from[0], 0, from[1]], [to[0], top, to[1]], ['bottom']);

/** A bath against the wall behind it, its long side along x: a rolled rim round a deep tub, and a tap. */
const addBathtub = (context: ChunkContext, [x0, z0, x1, z1]: [number, number, number, number]): void => {
    const { mesh } = context;
    const [rim, top] = [0.07, 0.56];
    mesh.box('porcelain', [x0, 0, z0], [x1, 0.12, z1], ['bottom']);
    mesh.box('porcelain', [x0, 0, z0], [x0 + rim, top, z1], ['bottom']);
    mesh.box('porcelain', [x1 - rim, 0, z0], [x1, top, z1], ['bottom']);
    mesh.box('porcelain', [x0 + rim, 0, z0], [x1 - rim, top, z0 + rim], ['bottom']);
    mesh.box('porcelain', [x0 + rim, 0, z1 - rim], [x1 - rim, top, z1], ['bottom']);
    mesh.tube('brass', [x0 + 0.22, top - 0.02, z1 - 0.03], [x0 + 0.22, top + 0.2, z1 - 0.03], 0.018, 8);
    mesh.tube('brass', [x0 + 0.22, top + 0.2, z1 - 0.03], [x0 + 0.22, top + 0.2, z1 - 0.16], 0.016, 8, true);
    context.addBoxCollider({ x0, z0, x1, z1 }, { top });
};

/** A run of kitchen units along the east wall, from `z0` to `z1`: cupboards, a sink, a hob, and wall cupboards. */
const addKitchenUnits = (context: ChunkContext, wall: number, [z0, z1]: Vec2): void => {
    const { mesh } = context;
    const front = wall - 0.6;
    mesh.box('darkPaint', [front + 0.05, 0, z0], [wall, 0.1, z1], ['bottom']);
    mesh.box('woodPanel', [front, 0.1, z0], [wall, 0.86, z1]);
    mesh.box('marbleWhite', [front - 0.03, 0.86, z0 - 0.02], [wall, 0.9, z1 + 0.02]);
    tileFace(context, [wall - 0.012, z0], [wall, z1], 1.45, 'serviceWall');
    for (let z = z0 + 0.6; z < z1 - 0.1; z += 0.6)
        mesh.box('darkPaint', [front - 0.004, 0.13, z - 0.004], [front, 0.83, z + 0.004]);
    for (let z = z0 + 0.3; z < z1; z += 0.6)
        mesh.box('brass', [front - 0.025, 0.74, z - 0.06], [front, 0.76, z + 0.06]);
    // The sink, under the tap.
    const sink = z0 + 1.6;
    mesh.box('metalPaint', [front + 0.06, 0.9, sink], [wall - 0.12, 0.905, sink + 0.7]);
    mesh.box('metalDark', [front + 0.1, 0.905, sink + 0.05], [wall - 0.16, 0.907, sink + 0.65]);
    mesh.tube('brass', [wall - 0.08, 0.9, sink + 0.35], [wall - 0.08, 1.18, sink + 0.35], 0.016, 8);
    mesh.tube('brass', [wall - 0.08, 1.18, sink + 0.35], [front + 0.3, 1.18, sink + 0.35], 0.014, 8, true);
    // The hob, with its hood above.
    const hob = z1 - 1.5;
    mesh.box('darkPaint', [front + 0.06, 0.9, hob], [wall - 0.08, 0.906, hob + 0.6]);
    for (const [dx, dz] of [
        [0.16, 0.15],
        [0.16, 0.45],
        [0.38, 0.15],
        [0.38, 0.45],
    ])
        mesh.cylinder('metalDark', [front + dx, hob + dz], 0.075, [0.906, 0.915], { segments: 14 });
    mesh.box('metalPaint', [wall - 0.5, 1.6, hob - 0.05], [wall, 1.75, hob + 0.65]);
    mesh.box('woodPanel', [wall - 0.34, 1.45, z0], [wall, 2.15, hob - 0.15]);
    mesh.box('woodPanel', [wall - 0.34, 1.45, hob + 0.75], [wall, 2.15, z1]);
    context.addBoxCollider({ x0: front - 0.03, z0: z0 - 0.02, x1: wall, z1: z1 + 0.02 });
};

/** A tall fridge standing against the east wall, its door towards -x. */
const addFridge = (context: ChunkContext, wall: number, [z0, z1]: Vec2): void => {
    const { mesh } = context;
    const front = wall - 0.68;
    mesh.roundedBox('plasticWhite', [front, 0, z0], [wall, 1.85, z1], 0.03, 2);
    mesh.box('darkPaint', [front - 0.003, 1.22, z0 + 0.02], [front, 1.235, z1 - 0.02]);
    mesh.tube('metalDark', [front - 0.04, 0.95, z0 + 0.08], [front - 0.04, 1.15, z0 + 0.08], 0.012, 6);
    mesh.tube('metalDark', [front - 0.04, 1.3, z0 + 0.08], [front - 0.04, 1.5, z0 + 0.08], 0.012, 6);
    context.addBoxCollider({ x0: front, z0, x1: wall, z1 });
};

/** A low coffee table on four legs, centred at `position`, `size` across in x and z. */
const addCoffeeTable = (context: ChunkContext, [x, z]: Vec2, [width, depth]: Vec2): void => {
    const { mesh } = context;
    const [hx, hz, top] = [width / 2, depth / 2, 0.4];
    mesh.roundedBox('teak', [x - hx, top - 0.04, z - hz], [x + hx, top, z + hz], 0.01, 1);
    for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
            const [lx, lz] = [x + sx * (hx - 0.06), z + sz * (hz - 0.06)];
            mesh.box('teak', [lx - 0.02, 0, lz - 0.02], [lx + 0.02, top - 0.04, lz + 0.02], ['bottom']);
        }
    context.addBoxCollider({ x0: x - hx, z0: z - hz, x1: x + hx, z1: z + hz }, { top });
};

/** A pair of shoes left by the door, toes the way `turns` faces. */
const addShoes = (context: ChunkContext, position: Vec2, turns: 0 | 1 | 2 | 3, material: MaterialKey): void =>
    context.withFrame({ position, turns }, () => {
        for (const x of [-0.07, 0.07])
            context.mesh.roundedBox(material, [x - 0.045, 0, -0.13], [x + 0.045, 0.09, 0.13], 0.035, 2);
    });

/**
 * A painting hung on the wall whose face is at `position`, looking the way `turns` faces: of `subject`, or,
 * where the dream left a tone for this painting, the `echo`th, of something in that tone, narrowed to clear
 * the ceiling.
 */
const hangPainting = (
    context: ChunkContext,
    position: Vec2,
    turns: 0 | 1 | 2 | 3,
    { subject, echo }: { subject: PaintingSubject; echo: number },
    width: number,
    bottom: number,
) => {
    const tone = context.info.echo?.tones[echo];
    const random = new SeededRandom(hash(context.info.worldSeed, 'echoed painting', echo));
    const hung = tone ? random.pick(subjectsOfTone(tone)) : subject;
    const fits = tone ? Math.min(width, (context.ceilingHeight - bottom - 0.25) * paintingAspect[hung]) : width;
    context.withFrame({ position, turns }, () => drawPainting(context.mesh, hung, fits, bottom, 'woodPanel'));
};

/** Where what the dream left in the house draws from: the same in every world walked the same way. */
const echoRandom = (context: ChunkContext, what: string): SeededRandom =>
    new SeededRandom(hash(context.info.worldSeed, 'echo', what));

/** The faces of the walls, where rooms meet them: the edge walls', and the walls inside the house. */
const faces = {
    edge: 0.12,
    south: 16 - 0.12,
    east: plan.east - wallHalf,
    livingSouth: plan.living - wallHalf,
    entranceSouth: plan.entrance - wallHalf,
    bathNorth: plan.entrance + wallHalf,
    bathEast: plan.bath - wallHalf,
    hallWest: plan.bath + wallHalf,
    hallEast: plan.kitchen - wallHalf,
    kitchenWest: plan.kitchen + wallHalf,
};

/** The walls inside the house, the ways through them, and the windows in its edge walls. */
const addHouseWalls = (context: ChunkContext): void => {
    const eastWall: Vec2[][] = context.info.echo?.estranged
        ? [
              [
                  [plan.east, 0],
                  [plan.east, gardenWindow.span[0]],
              ],
              [
                  [plan.east, gardenWindow.span[1]],
                  [plan.east, 16],
              ],
          ]
        : [
              [
                  [plan.east, 0],
                  [plan.east, 16],
              ],
          ];
    const walls: Vec2[][] = [
        ...eastWall,
        [
            [0, plan.living],
            [openings.living[0], plan.living],
        ],
        [
            [openings.living[1], plan.living],
            [plan.east, plan.living],
        ],
        [
            [0, plan.entrance],
            [plan.bath, plan.entrance],
            [plan.bath, openings.bath[0]],
        ],
        [
            [plan.bath, openings.bath[1]],
            [plan.bath, 16],
        ],
        [
            [plan.kitchen, plan.living],
            [plan.kitchen, openings.kitchen[0]],
        ],
        [
            [plan.kitchen, openings.kitchen[1]],
            [plan.kitchen, 16],
        ],
    ];
    for (const path of walls) addHouseWall(context, path);
    lineOpening(context, 'x', plan.living, openings.living, 2.2);
    lineOpening(context, 'z', plan.bath, openings.bath, doorHeight);
    lineOpening(context, 'z', plan.kitchen, openings.kitchen, doorHeight);
    if (context.info.echo?.estranged) {
        const { span, heights } = gardenWindow;
        // Not held against the house, so that nothing else in it changes for the garden.
        context.mesh.withoutHolding(() => {
            fillWall(context, 'z', plan.east, span, [0, heights[0]]);
            fillWall(context, 'z', plan.east, span, [heights[1], context.ceilingHeight]);
            const skirting = wallHalf + 0.004;
            const top = context.info.zone.wainscotHeight ?? 0;
            context.mesh.box('doorFrame', [plan.east - skirting, 0, span[0]], [plan.east, top, span[1]]);
            addGarden(context, plan.east, wallHalf);
        });
    }
    const hour = isNight(context) ? 'night' : 'day';
    if (isStreetHome(context.info.record)) addHomeWindows(context, hour);
    else for (const { side, span, heights } of windows) addSkyWindow(context, side, span, heights, hour);
};

/** The living room, across the north of the house: a sofa before the television, books, and the morning. */
const furnishLivingRoom = (context: ChunkContext): void => {
    context.mesh.box('bedroomRug', [2.9, 0, 2.1], [6.5, 0.012, 5.5], ['bottom']);
    addTelevision(context, { position: [4.7, faces.edge + 0.3], turns: 0 }, false);
    addSofa(context, { position: [4.7, 4.75], turns: 2 }, 'fabric', 2.2);
    addCoffeeTable(context, [4.7, 3.05], [1.1, 0.6]);
    addArmchair(context, { position: [7.3, 3.2], turns: 3 }, 'velvet');
    addLampTable(context, { position: [6.25, 4.95], turns: 2 }, true, isLeftOn(context) && isNight(context));
    addBookcase(context, { position: [faces.east - 0.16, 5.6], turns: 3 }, 1.2);
    addFloorLamp(context, { position: [9.05, 0.6], turns: 3 }, false);
    addPlant(context, { position: [0.6, 0.65], turns: 0 }, 1.2);
    // A home on a street has its widest window in that wall.
    const [position, turns] = isStreetHome(context.info.record)
        ? ([[faces.east, 3.2], 3] as const)
        : ([[faces.edge, 4], 1] as const);
    hangPainting(context, [...position], turns, { subject: 'shore', echo: 0 }, 1.1, 1.25);
    if (context.info.echo?.pace === 'lingering')
        addSmallThing(
            context,
            { position: [4.9, 3], turns: 1, elevation: 0.4 },
            'openBook',
            echoRandom(context, 'book'),
        );
    letDaylightIn(context, rectOf(0.6, 0.6, 9, faces.livingSouth - 0.5));
};

/**
 * The entrance hall, the front door at its west end, with a mat, shoes, coats and the telephone. Someone who
 * ran through the dream comes home to shoes kicked off and a jacket dropped; someone who walked past its
 * knocking doors, to letters pushed under the door, lying on the mat; and someone who fled the great wave, to sand on it.
 */
const furnishEntrance = (context: ChunkContext): void => {
    const { along } = frontDoor;
    const { echo } = context.info;
    // Before the dream it hangs on the edge, and opens on it. By day there is only the morning's light behind it.
    const door = { style: 'panel', hingeAtStart: false } as const;
    if (context.info.returned) addFalseDoor(context, frontDoor.side, along, { ...door, behind: 'dark', sealed: true });
    else if (context.info.record.zone === 'house')
        addFalseDoor(context, frontDoor.side, along, { ...door, behind: 'morning' });
    context.mesh.box('fabricDark', [faces.edge + 0.02, 0, along - 0.4], [0.8, 0.008, along + 0.4], ['bottom']);
    if (echo?.pace === 'rushing') {
        addShoes(context, [1.1, 8.35], 1, 'rubber');
        addShoes(context, [1.75, 7.7], 3, 'fabricDark');
        addSmallThing(context, { position: [2.1, 8.5], turns: 1 }, 'jacket', echoRandom(context, 'jacket'));
    } else {
        addShoes(context, [1.25, 7.75], 2, 'rubber');
        addShoes(context, [1.5, 7.8], 2, 'fabricDark');
    }
    if (echo?.sea === 'sand') {
        // Trodden in off the mat.
        addDrift(context, [0.62, along], [0.55, 0.5], 'beachSand', 0.01);
        addDrift(context, [1.35, along + 0.15], [0.4, 0.24], 'beachSand', 0.004);
    }
    if (echo?.knocks === 'passed') {
        const letters = { position: [0.45, along - 0.1] satisfies Vec2, turns: 1 as const, elevation: 0.008 };
        addSmallThing(context, letters, 'papers', echoRandom(context, 'letters'));
    }
    const left = echo?.estranged ? 'nothing' : 'dreamerCoat';
    addCoatStand(context, { position: [1.55, faces.entranceSouth - 0.35], turns: 0 }, { left });
    addTelephoneTable(context, { position: [3, faces.entranceSouth - 0.18], turns: 2 }, { plain: true });
    hangPainting(context, [3, faces.entranceSouth], 2, { subject: 'window', echo: 2 }, 0.55, 1.3);
    letDaylightIn(context, rectOf(0.4, plan.living + 0.3, 5.3, faces.entranceSouth - 0.2));
};

/**
 * What the hall has on its walls and overhead, by how many metres from the bedroom door it lies, the bathroom on the
 * left: the hallway the dream begins in has it all in the same places (`homeHallway.ts`).
 */
export const houseHall = {
    bathroomDoor: 16 - middleOfSpan(openings.bath),
    kitchenDoor: 16 - middleOfSpan(openings.kitchen),
    painting: { along: 2.3, subject: 'house' satisfies PaintingSubject, width: 0.7, bottom: 1.35 },
    light: 3.1,
    /** How bright its light is, left on at night. */
    candela: 5.5,
} as const;

/** The hall from the bedroom door, a runner down it. */
const furnishHall = (context: ChunkContext): void => {
    context.mesh.box('bedroomRug', [4.15, 0, 10.2], [5.05, 0.01, 15.4], ['bottom']);
    const { along, subject, width, bottom } = houseHall.painting;
    hangPainting(context, [faces.hallEast, 16 - along], 3, { subject, echo: 1 }, width, bottom);
    addFlushLight(context, [4.6, 16 - houseHall.light], isLeftOn(context) ? houseHall.candela : 0);
    // The bedside lamp, through the open bedroom door: all that shows the way to bed.
    if (context.info.returned)
        context.addLight([4.6, 1.3, 15.3], { color: 0xffd9a0, candela: 5, behavior: steadyLight });
    const rect = rectOf(faces.hallWest + 0.1, faces.entranceSouth + 0.2, faces.hallEast - 0.1, faces.south - 0.3);
    letDaylightIn(context, rect);
};

/** The bathroom, tiled to shoulder height: a bath, a basin under a mirror, a toilet. */
const furnishBathroom = (context: ChunkContext): void => {
    const { edge, south, bathNorth, bathEast } = faces;
    const tiles = 1.3;
    context.mesh.box('spaFloor', [edge, 0, bathNorth], [bathEast, 0.005, south], ['bottom']);
    tileFace(context, [edge, bathNorth], [edge + 0.01, south], tiles, 'spaWall');
    tileFace(context, [edge, bathNorth], [bathEast, bathNorth + 0.01], tiles, 'spaWall');
    tileFace(context, [edge, south - 0.01], [bathEast, south], tiles, 'spaWall');
    tileFace(context, [bathEast - 0.01, bathNorth], [bathEast, openings.bath[0] - 0.04], tiles, 'spaWall');
    tileFace(context, [bathEast - 0.01, openings.bath[1] + 0.04], [bathEast, south], tiles, 'spaWall');
    addBathtub(context, [edge + 0.02, south - 0.78, 1.85, south]);
    addWashstand(context, { position: [edge + 0.01, 11.6], turns: 1 }, 1);
    context.mesh.box('glass', [edge + 0.01, 1.2, 11.25], [edge + 0.03, 1.85, 11.95]);
    addToilet(context, { position: [edge + 0.01, 12.95], turns: 1 });
    addFlushLight(context, [1.8, 12.6], 0);
    letDaylightIn(context, rectOf(0.4, bathNorth + 0.2, bathEast - 0.2, south - 0.2));
};

/**
 * The kitchen: units down its east wall, the fridge in the corner, and a table laid for breakfast, with
 * fresh flowers on it for someone who opened the dream's knocking doors.
 */
const furnishKitchen = (context: ChunkContext): void => {
    const { east, south, kitchenWest, livingSouth } = faces;
    context.mesh.box('serviceFloor', [kitchenWest, 0, livingSouth + 2 * wallHalf], [east, 0.005, south], ['bottom']);
    addKitchenUnits(context, east, [9.8, 14.9]);
    addFridge(context, east, [15.05, south - 0.02]);
    addWasteBin(context, { position: [8.55, 15.55], turns: 2 });
    addDiningTable(context, { position: [7.4, 8.85], turns: 0 }, { seats: 4 });
    if (context.info.echo?.knocks === 'opened')
        addVase(context, { position: [7.4, 8.85], turns: 0, elevation: 0.76 }, 'fresh', echoRandom(context, 'flowers'));
    letDaylightIn(context, rectOf(kitchenWest + 0.2, livingSouth + 0.4, east - 0.2, south - 0.3));
};

/**
 * The rest of the player's home, beyond the bedroom door: a hall, a bathroom, a kitchen with a table laid
 * for breakfast, a living room, and the front door.
 *
 * Built in the `bedroom` zone it is the house at night, which the player crosses to answer the knock at its front
 * door: dark but for a light left on in the hall and a lamp in the living room, the dream waiting outside. Once they are
 * back from it (`ChunkInfo.returned`) it is still night, and even those are out: the only light in the house is the lamp
 * by the bed, through the open bedroom door, and the front door is locked behind them. Where it stands on a street
 * (`design/homeWindows.ts`) they set off from it by day, the street in its windows.
 *
 * Built in the `house` zone it is the same house by day, once they have slept and woken. What the dream left
 * (`ChunkInfo.echo`) shows in it: its paintings take the tones of what held the eye longest, and small things tell how
 * the dream was walked. Its front door opens on the light of the morning and nothing else: where the player
 * lives is not told, and going out into it ends the game.
 */
const house: Archetype = {
    zone: 'house',
    label: 'House',
    // It never grows on its own: the layout puts it beyond the bedroom door.
    weight: 1,
    takesStairs: false,
    sameInEveryWorld: true,
    build: (context) => {
        addHouseWalls(context);
        furnishLivingRoom(context);
        furnishEntrance(context);
        furnishHall(context);
        furnishBathroom(context);
        furnishKitchen(context);
        // Hung last, once the bathroom is furnished, so the leaf knows how far it can swing.
        hangRoomDoor(
            context,
            { axis: 'z', at: plan.bath, span: openings.bath, height: doorHeight, half: wallHalf, into: -1 },
            { style: 'panel', initial: 0.35, hingeAtStart: false },
        );
    },
};

export const houseArchetypes = { house } satisfies Record<string, Archetype>;
