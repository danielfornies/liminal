import { escapeStairConfig } from '../../design/escapeStair';
import { expandRect } from '../../shared/rect';
import type { StairPlace } from '../../types/chunk';
import type { PropPlacement, QuarterTurns, Rect, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';
import { addSlab } from '../elements/organic';
import { addFlight } from '../elements/stairs';
import {
    addBrickHut,
    type BrickHut,
    hangWayOutDoor,
    type WayOutDoorway,
    wayOutProud,
    wayOutReveal,
} from './wayOutProps';

/** The emergency stair out of the metro (`design/escapeStair.ts`), and the brick hut it comes up in. Its doors face +z. */

const { flight, lane, spine, half, rise, headroom, wall, doorway } = escapeStairConfig;
const [wide, deep] = half;
const front = deep + wall;
const top = rise + headroom;

/** Where the landings end and the flights begin, along z, and how far to the side the middle of a flight is. */
const edge = (flight.steps * flight.tread) / 2;
const aside = (lane + spine) / 2;

/** How far in front of its middle its doors hang, and how far it reaches behind and to either side, its own walls included. */
export const stairFace = front + wayOutProud;
export const stairReach: Vec2 = [wide + wall, front];
/** How high it stands from its foot to the top of its ceiling. */
export const stairHeight = top + 0.1;

/** The doorway at its foot, before the first flight, and the one at its head, at the end of the last. */
const doorways = {
    foot: { aside: -doorway.aside, half: doorway.half, high: doorway.high },
    head: { aside: doorway.aside, half: doorway.half, high: doorway.high },
} as const satisfies Record<StairPlace['end'], WayOutDoorway>;
const floorOf = { foot: 0, head: rise } as const satisfies Record<StairPlace['end'], number>;

export const stairDoorAside = doorway.aside;

const finish = { tiles: 'metroTile', steps: 'grimeConcrete', trim: 'hazardYellow', iron: 'metalDark' } as const;

/** Its walls in tile, the one between the flights, and what shuts off the hollow under it and the drop beside its head. */
const addShaft = (context: ChunkContext): void => {
    const { mesh } = context;
    const tiled = ({ x0, x1, z0, z1 }: Rect, [bottom, high]: Vec2 = [0, top]) =>
        mesh.box(finish.tiles, [x0, bottom, z0], [x1, high, z1], bottom > 0 ? [] : ['top', 'bottom']);
    const standing = (rect: Rect) => {
        tiled(rect);
        context.addWallCollider(rect);
    };
    const partial = (rect: Rect, [bottom, high]: Vec2) => {
        tiled(rect, [bottom, high]);
        context.addBoxCollider(rect, { bottom, top: high });
    };
    standing({ x0: -wide - wall, x1: -wide, z0: -front, z1: front });
    standing({ x0: wide, x1: wide + wall, z0: -front, z1: front });
    standing({ x0: -wide, x1: wide, z0: -front, z1: -deep });
    standing({ x0: -spine / 2, x1: spine / 2, z0: -edge, z1: edge });
    partial({ x0: spine / 2, x1: wide, z0: edge - 0.12, z1: edge }, [0, flight.climb * 2 - 0.2]);
    partial({ x0: -wide, x1: -spine / 2, z0: edge - 0.12, z1: edge }, [rise - 0.2, top]);

    const [near, far] = [doorway.aside - doorway.half, doorway.aside + doorway.half];
    const inFront = (x0: number, x1: number): Rect => ({ x0, x1, z0: deep, z1: front });
    standing(inFront(-wide, -far));
    standing(inFront(-near, near));
    standing(inFront(far, wide));
    partial(inFront(-far, -near), [doorway.high, top]);
    partial(inFront(near, far), [0, rise]);
    partial(inFront(near, far), [rise + doorway.high, top]);
    mesh.box('creamPaint', [-wide, top, -deep], [wide, stairHeight, deep], ['top']);
    mesh.level(finish.steps, { x0: -wide, x1: wide, z0: -deep, z1: deep }, 0);
    context.addFloorRegion({ x0: -wide, x1: wide, z0: -deep, z1: deep }, 0);
};

/** Its four flights and the landings between them, and a rail up the wall between. */
const addFlights = (context: ChunkContext): void => {
    const { mesh } = context;
    const { climb, steps, tread } = flight;
    for (let each = 0; each < 4; each++) {
        const isAway = each % 2 === 0;
        const [from, to] = [each * climb, (each + 1) * climb];
        const side = isAway ? -1 : 1;
        const start = -side * edge;
        addFlight(context, {
            start: [side * aside, start],
            heading: isAway ? -Math.PI / 2 : Math.PI / 2,
            width: lane,
            from,
            to,
            steps,
            tread,
            material: finish.steps,
            support: each === 0 ? { kind: 'solid', base: 0 } : { kind: 'floating', thickness: 0.3 },
            left: false,
            right: false,
            finish: { form: 'nosed', trim: finish.trim, soffit: 'raked' },
        });
        const [z0, z1] = isAway ? [-deep, -edge] : [edge, deep];
        addSlab(
            context,
            [
                [-wide, z0],
                [wide, z0],
                [wide, z1],
                [-wide, z1],
            ],
            to,
            { material: finish.steps, thickness: 0.2, guard: false },
        );
        const x = side * (spine / 2 + 0.07);
        // `side` is also which way along z the flight goes.
        const rail = (along: number): Vec3 => [
            x,
            from + 0.92 + (climb * along) / (steps * tread),
            start + side * along,
        ];
        const length = steps * tread;
        mesh.tube('wornSteel', rail(0.1), rail(length - 0.1), 0.02, 8, true);
        for (const along of [0.4, length / 2, length - 0.4]) {
            const [, high, z] = rail(along);
            mesh.tube(finish.iron, [x, high, z], [side * (spine / 2), high - 0.05, z], 0.01, 5);
        }
    }
};

/** A round lamp in a cage on the wall at the end of each landing. Between them the flights are dark. */
const addLandingLamps = (context: ChunkContext): void => {
    const { mesh } = context;
    for (let landing = 0; landing <= 4; landing++) {
        const out = landing % 2 ? 1 : -1;
        const [x, y, z] = [0, landing * flight.climb + 2.22, -out * deep];
        mesh.cylinder(finish.iron, [x, z + out * 0.03], 0.15, [y - 0.02, y + 0.02], { segments: 16 });
        addGlow(
            context,
            'bulbWarm',
            { behavior: steadyLight, lightPosition: [x, y - 0.05, z + out * 0.4], candela: 1.7 },
            (slot) => mesh.ellipsoid(slot, [x, y, z + out * 0.08], [0.11, 0.11, 0.07], [0, 1, 0]),
        );
        mesh.torus(finish.iron, [x, y, z + out * 0.1], 0.12, 0.009, { axis: 'z' });
        for (const turn of [0, Math.PI / 2])
            mesh.tube(
                finish.iron,
                [x - Math.cos(turn) * 0.12, y - Math.sin(turn) * 0.12, z + out * 0.15],
                [x + Math.cos(turn) * 0.12, y + Math.sin(turn) * 0.12, z + out * 0.15],
                0.007,
                5,
            );
    }
};

/** One of its doors in its iron lining, and the floor through it. Only the one at the end it is at opens. */
const hangDoor = (context: ChunkContext, at: StairPlace['end'], end: StairPlace['end']): string => {
    const { mesh } = context;
    const way = doorways[at];
    const foot = floorOf[at];
    for (const side of [-1, 1]) {
        const jamb = [way.aside + side * way.half, way.aside + side * (way.half + wayOutReveal)].sort((a, b) => a - b);
        mesh.box(finish.iron, [jamb[0], foot, front], [jamb[1], foot + way.high + wayOutReveal, stairFace], ['bottom']);
        context.addBoxCollider(
            { x0: jamb[0], x1: jamb[1], z0: front, z1: stairFace },
            { bottom: foot, top: foot + way.high },
        );
    }
    const [x0, x1] = [way.aside - way.half, way.aside + way.half];
    mesh.box(finish.iron, [x0, foot + way.high, front], [x1, foot + way.high + wayOutReveal, stairFace]);
    mesh.box('chrome', [x0, foot - 0.05, deep], [x1, foot + 0.006, stairFace], ['bottom']);
    context.addFloorRegion({ x0, x1, z0: deep, z1: stairFace + (at === end ? 0.2 : 0) }, foot);
    return hangWayOutDoor(context, way, { foot, face: stairFace, isSealed: at !== end });
};

/**
 * Sets the stair down with its foot at the height of the current frame and its middle at `position`. Whatever it stands in goes round
 * it. Inside, both of its ends are alike to the last screw: **change nothing in one of them alone**. Its doors look `turns` quarter
 * turns from +z in the room, whatever frame the stair stands in.
 */
export const addEscapeStair = (
    context: ChunkContext,
    { position, elevation = 0 }: Pick<PropPlacement, 'position' | 'elevation'>,
    { end, turns }: { end: StairPlace['end']; turns: QuarterTurns },
): void =>
    context.withFrame({ position, turns: 0, elevation, decay: 'whole' }, () => {
        addShaft(context);
        addFlights(context);
        addLandingLamps(context);
        const doors = { foot: hangDoor(context, 'foot', end), head: hangDoor(context, 'head', end) };
        context.addRefuge({ x0: -stairReach[0], x1: stairReach[0], z0: -front, z1: stairFace }, top, doors[end]);
        context.setStair({ end, middle: [0, 0, 0], turns, doors });
    });

/** The hut round the head of the stair, and the step up into it. */
const hut: BrickHut = {
    half: stairReach[0] + 0.24,
    back: front + 0.24,
    face: stairFace,
    high: 2.95,
    within: stairReach,
    doorway: doorways.head,
    slats: -1,
};
const hutStep = 0.09;

/** How much room the hut of a stair takes up, along x and z, its door shut. */
export const stairHutSize: Vec2 = [hut.half * 2, hut.back * 2];

/** The hut a stair comes up in, the ground under it opened for the rest of it to go down. */
export const addStairHut = (context: ChunkContext, placement: PropPlacement): void => {
    const ground = context.groundHeight(placement.position);
    context.withFrame({ ...placement, elevation: ground + hutStep, decay: 'whole' }, () => {
        const shaft = { x0: -wide, x1: wide, z0: -deep, z1: deep };
        context.floorHoles.push(context.mesh.toChunkRect(expandRect(shaft, wall / 2)));
        addBrickHut(context, hut);
        addEscapeStair(context, { position: [0, 0], elevation: -rise }, { end: 'head', turns: placement.turns });
        context.addSight([doorway.aside, hut.face], 1.8, 'wondrous');
    });
};
