import { Color } from 'three';
import { seaLockConfig } from '../../design/seaLock';
import { zones } from '../../design/zones';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { QuarterTurns, Rect, Vec2, Vec3 } from '../../types/geometry';
import type { ZoneId } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';
import { addPropDoor, type PaintedDoorway } from '../elements/paintedDoors';

/** The lock on the bed of the sea, and the same lock at the end of the walk it lets out onto (`design/seaLock.ts`). */

const { half, height, doorway, wall, drum, drain, inlets } = seaLockConfig;
const [wide, deep] = half;
const outer = deep + wall;

/** Which way along z an end of the chamber lies. */
type End = 1 | -1;

/** Where the lock lies: on the bed of the sea, whose water fills it, or at the dry end. */
type LockEnd = 'sea' | 'land';

/** The plates and the ribs the chamber is lined with, and its doors made of: the same at both ends. */
const [plate, frame] = ['worksPlateGreen', 'sootyIron'] as const satisfies readonly MaterialKey[];

/** What the drum is made of outside, at each end: what the sea has had for years, and what is still painted. */
const skins = {
    sea: { drum: 'wreckIron', ribs: 'seaRust' },
    land: { drum: 'worksPlateGreen', ribs: 'sootyIron' },
} as const satisfies Record<LockEnd, Record<'drum' | 'ribs', MaterialKey>>;

/** Points round the drum from the foot of a doorway over its top and down to the other foot, and the same points on the doorway. */
const roundDoorway = (z: number): { onDrum: Vec3[]; onFrame: Vec3[] } => {
    const steps = 28;
    const { radius, middle } = drum;
    const [side, top] = [doorway.half, doorway.high];
    const onDrum: Vec3[] = [];
    const onFrame: Vec3[] = [];
    const rise = top - 0;
    const round = 2 * rise + 2 * side;
    for (let step = 0; step <= steps; step++) {
        const along = (step / steps) * round;
        const at: Vec2 =
            along < rise
                ? [-side, along]
                : along < rise + 2 * side
                  ? [-side + along - rise, top]
                  : [side, top - (along - rise - 2 * side)];
        const angle = Math.atan2(at[0], at[1] - middle);
        // The feet of the frame are carried straight down, so the drum closes under the sill.
        onDrum.push([Math.sin(angle) * radius, middle + Math.cos(angle) * radius, z]);
        onFrame.push([at[0], at[1], z]);
    }
    return { onDrum, onFrame };
};

/** One end of the drum: a plate round the doorway, the frame let into it, and the bolts that hold it. */
const addEnd = (context: ChunkContext, end: End, skin: (typeof skins)[LockEnd]): void => {
    const { mesh } = context;
    const [side, top] = [doorway.half, doorway.high];
    const { onDrum, onFrame } = roundDoorway(outer * end);
    mesh.strip(skin.drum, onDrum, onFrame, [0, 0, end]);
    // Under the sill, what shows where the bed falls away from it.
    mesh.quad(
        skin.drum,
        [
            [onDrum[0][0], onDrum[0][1], outer * end],
            [-side, 0, outer * end],
            [side, 0, outer * end],
            [onDrum[onDrum.length - 1][0], onDrum[0][1], outer * end],
        ],
        [0, 0, end],
    );
    const [near, far] = [Math.min(deep * end, outer * end), Math.max(deep * end, outer * end)];
    for (const x of [-1, 1])
        mesh.quad(
            frame,
            [
                [x * side, 0, near],
                [x * side, 0, far],
                [x * side, top, far],
                [x * side, top, near],
            ],
            [-x, 0, 0],
        );
    mesh.quad(
        frame,
        [
            [-side, top, near],
            [side, top, near],
            [side, top, far],
            [-side, top, far],
        ],
        [0, -1, 0],
    );
    mesh.level(frame, { x0: -side, x1: side, z0: near, z1: far }, 0.008);
    // The door comes home against a sill, or the sea outside shows under it.
    const sill = [(outer - 0.06) * end, (outer + 0.052) * end];
    mesh.box(frame, [-side, 0, Math.min(...sill)], [side, 0.05, Math.max(...sill)]);
    // A heavy frame stands proud of the plate, inside and out.
    for (const [face, out, material] of [
        [outer * end, end, skin.ribs],
        [deep * end, -end, frame],
    ] as const) {
        const [z0, z1] = [Math.min(face, face + out * 0.05), Math.max(face, face + out * 0.05)];
        for (const x of [-1, 1])
            mesh.box(
                material,
                [Math.min(x * side, x * (side + 0.11)), 0, z0],
                [Math.max(x * side, x * (side + 0.11)), top, z1],
            );
        mesh.box(material, [-side - 0.11, top, z0], [side + 0.11, top + 0.11, z1]);
    }
    context.withDetail(`lockBolts${end}`, () => {
        for (const x of [-1, 1])
            for (let bolt = 0; bolt < 6; bolt++)
                for (const [face, out] of [
                    [outer * end, end],
                    [deep * end, -end],
                ])
                    mesh.sphere('wornSteel', [x * (side + 0.055), 0.16 + bolt * 0.36, face + out * 0.05], 0.018, 6);
    });
};

/** The plates the chamber is lined with, the ribs between them, and the drum they stand in. */
const addShell = (context: ChunkContext, skin: (typeof skins)[LockEnd]): void => {
    const { mesh } = context;
    const { radius, middle } = drum;
    mesh.tube(skin.drum, [0, middle, -outer], [0, middle, outer], radius, 30);
    for (const z of [-outer + 0.06, -1.15, 0, 1.15, outer - 0.06])
        mesh.torus(skin.ribs, [0, middle, z], radius + 0.012, 0.055, { axis: 'z' });
    for (const x of [-1, 1])
        mesh.quad(
            plate,
            [
                [x * wide, 0, -deep],
                [x * wide, 0, deep],
                [x * wide, height, deep],
                [x * wide, height, -deep],
            ],
            [-x, 0, 0],
        );
    for (const end of [-1, 1]) {
        const z = deep * end;
        const panel = (x0: number, x1: number, y0: number, y1: number) =>
            mesh.quad(
                plate,
                [
                    [x0, y0, z],
                    [x1, y0, z],
                    [x1, y1, z],
                    [x0, y1, z],
                ],
                [0, 0, -end],
            );
        panel(-wide, -doorway.half, 0, height);
        panel(doorway.half, wide, 0, height);
        panel(-doorway.half, doorway.half, doorway.high, height);
    }
    mesh.level('worksPlate', { x0: -wide, x1: wide, z0: -deep, z1: deep }, height, 'down');
    for (const z of [-1.4, 0, 1.4]) {
        for (const x of [-1, 1])
            mesh.box(
                frame,
                [Math.min(x * wide, x * (wide - 0.07)), 0, z - 0.04],
                [Math.max(x * wide, x * (wide - 0.07)), height, z + 0.04],
            );
        mesh.box(frame, [-wide, height - 0.08, z - 0.04], [wide, height, z + 0.04], ['top']);
    }
};

/** The floor, falling a little to the grate in it, over a sump too dark to see the bottom of. */
const addFloor = (context: ChunkContext): void => {
    const { mesh } = context;
    const [x, z] = drain.at;
    const hole = Array.from({ length: 24 }, (_, step): Vec2 => {
        const angle = (step / 24) * Math.PI * 2;
        return [x + Math.cos(angle) * drain.radius, z + Math.sin(angle) * drain.radius];
    });
    mesh.polygon(
        'worksPlate',
        [
            [-wide, -deep],
            [wide, -deep],
            [wide, deep],
            [-wide, deep],
        ],
        0.01,
        'up',
        [hole],
    );
    mesh.disc('oilSlick', drain.at, [0, drain.radius], 0.002);
    mesh.torus('wornSteel', [x, 0.014, z], drain.radius + 0.015, 0.016, { axis: 'y' });
    for (let bar = -4; bar <= 4; bar++) {
        const across = (bar / 4.6) * drain.radius;
        const long = Math.sqrt(drain.radius ** 2 - across ** 2);
        mesh.box('greasyIron', [x + across - 0.007, 0.002, z - long], [x + across + 0.007, 0.016, z + long]);
    }
};

/** The marks up a wall that say how deep the water stands, a long one every half metre. */
const addDepthMarks = (context: ChunkContext, z: number): void => {
    const { mesh } = context;
    const x = wide - 0.012;
    mesh.box('plasticWhite', [x, 0.1, z - 0.07], [wide - 0.002, 2.3, z + 0.07]);
    for (let mark = 1; mark <= 22; mark++) {
        const long = mark % 5 === 0 ? 0.13 : 0.06;
        mesh.box(
            mark % 5 === 0 ? 'paintRed' : 'darkPaint',
            [x - 0.002, mark * 0.1 - 0.005, z + 0.07 - long],
            [x, mark * 0.1 + 0.005, z + 0.07],
        );
    }
};

/** A caged lamp under the ceiling at `z`, burning a tired yellow. */
const addLamp = (context: ChunkContext, [x, z]: Vec2): void => {
    const { mesh } = context;
    const y = height - 0.03;
    mesh.cylinder(frame, [x, z], 0.13, [y - 0.03, y + 0.03], { segments: 14 });
    addGlow(context, 'lanternGlow', { lightPosition: [x, y - 0.32, z], candela: 5.5 }, (slot) =>
        mesh.ellipsoid(slot, [x, y - 0.1, z], [0.075, 0.095, 0.075], [0, 1, 0], 0, 12),
    );
    for (let bar = 0; bar < 4; bar++) {
        const turn = (bar / 4) * Math.PI;
        const [dx, dz] = [Math.cos(turn) * 0.1, Math.sin(turn) * 0.1];
        mesh.tube(frame, [x - dx, y - 0.02, z - dz], [x - dx * 0.8, y - 0.21, z - dz * 0.8], 0.005, 5);
        mesh.tube(frame, [x + dx, y - 0.02, z + dz], [x + dx * 0.8, y - 0.21, z + dz * 0.8], 0.005, 5);
        mesh.tube(frame, [x - dx * 0.8, y - 0.21, z - dz * 0.8], [x + dx * 0.8, y - 0.21, z + dz * 0.8], 0.005, 5);
    }
    mesh.torus(frame, [x, y - 0.11, z], 0.1, 0.005, { axis: 'y' });
};

/** The pipes that fill the chamber, bent down to a flared mouth each, a wheel on one of them, and a rail to hold on to. */
const addPipes = (context: ChunkContext): void => {
    const { mesh } = context;
    for (const [x, y, z] of inlets) {
        const inward = -Math.sign(x);
        const mouth: Vec3 = [x + inward * 0.26, y, z];
        mesh.tube('rustDeep', [x, y, z], mouth, 0.085, 12);
        mesh.taperedTube('rustDeep', mouth, [mouth[0] + inward * 0.1, y - 0.05, z], [0.085, 0.13], 14);
        mesh.tube(frame, [x + inward * 0.03, y, z], [x + inward * 0.06, y, z], 0.13, 14, true);
        mesh.tube('rustDeep', [x + inward * 0.11, y, z], [x + inward * 0.11, height, z], 0.05, 10);
    }
    const [x, z] = [-wide + 0.1, -1.05];
    mesh.tube('rustDeep', [x, 0, z], [x, height, z], 0.055, 12);
    mesh.tube(frame, [x, 1.24, z], [x + 0.12, 1.24, z], 0.018, 8);
    mesh.torus('paintRed', [x + 0.12, 1.24, z], 0.13, 0.014, { axis: 'x' });
    for (const turn of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
        const [dy, dz] = [Math.cos(turn) * 0.13, Math.sin(turn) * 0.13];
        mesh.tube('paintRed', [x + 0.12, 1.24 - dy, z - dz], [x + 0.12, 1.24 + dy, z + dz], 0.008, 5);
    }
    for (const side of [-1, 1]) {
        const rail = side * (wide - 0.1);
        mesh.tube('wornSteel', [rail, 0.98, -0.6], [rail, 0.98, 1.7], 0.018, 8, true);
        for (const at of [-0.5, 0.55, 1.6]) mesh.tube('wornSteel', [rail, 0.98, at], [side * wide, 0.94, at], 0.012, 6);
    }
};

/**
 * One of the chamber's doors, a slab of plate under ribs with a wheel on both its faces, hung on the outside of the end
 * it closes so that it opens away from whoever is in there. Returns its key.
 */
const hangLockDoor = (context: ChunkContext, end: End, look: { stands: number; sealed: boolean }): string => {
    const { mesh } = context;
    const face = (outer + 0.055) * end;
    const reach = doorway.half + 0.09;
    const at: PaintedDoorway = {
        from: [-reach, 0.01, face],
        to: [reach, 0.01, face],
        height: doorway.high + 0.08,
        out: [0, 0, end],
    };
    addPropDoor(
        context,
        at,
        { style: 'blast', stands: look.stands, widest: 1.75, ...(look.sealed ? { sealed: true } : {}) },
        () => {
            const [z0, z1] = [Math.min(face, face + end * 0.09), Math.max(face, face + end * 0.09)];
            mesh.roundedBox(plate, [-reach, 0.01, z0], [reach, doorway.high + 0.09, z1], 0.03, 2);
            for (const [plane, out] of [
                [face, -end],
                [face + end * 0.09, end],
            ]) {
                const rib = (from: Vec3, to: Vec3) =>
                    mesh.box(
                        frame,
                        [Math.min(from[0], to[0]), Math.min(from[1], to[1]), Math.min(plane, plane + out * 0.03)],
                        [Math.max(from[0], to[0]), Math.max(from[1], to[1]), Math.max(plane, plane + out * 0.03)],
                    );
                // Those on the inside have to clear the frame as the door comes home.
                const inset = out === end ? 0.05 : 0.16;
                for (const y of [0.34, 0.8, 1.52, 1.86])
                    rib([-reach + inset, y - 0.03, 0], [reach - inset, y + 0.03, 0]);
                const wheel: Vec3 = [0.08, 1.16, plane + out * 0.1];
                mesh.tube('wornSteel', [wheel[0], wheel[1], plane], wheel, 0.022, 8);
                mesh.torus('wornSteel', wheel, 0.17, 0.014, { axis: 'z' });
                for (const turn of [0.2, 0.2 + Math.PI / 3, 0.2 + (2 * Math.PI) / 3]) {
                    const [dx, dy] = [Math.cos(turn) * 0.17, Math.sin(turn) * 0.17];
                    mesh.tube(
                        'wornSteel',
                        [wheel[0] - dx, wheel[1] - dy, wheel[2]],
                        [wheel[0] + dx, wheel[1] + dy, wheel[2]],
                        0.008,
                        5,
                    );
                }
            }
        },
    );
    return context.lastDoorKey ?? '';
};

/** The lamp over the way in, in the colour its place `into` has on the map, on a stalk that shows it from up the slope. */
const addBeacon = (context: ChunkContext, into: ZoneId | undefined): void => {
    const { mesh } = context;
    const top = drum.middle + drum.radius;
    const at: Vec3 = [0, top + 0.95, outer - 0.35];
    mesh.tube('seaRust', [0, top - 0.1, at[2]], [0, at[1] - 0.12, at[2]], 0.04, 8);
    mesh.cylinder('seaRust', [0, at[2]], 0.17, [at[1] - 0.16, at[1] - 0.12], { segments: 14 });
    const color = new Color(into ? zones[into].mapColor : '#ffc47a').getHex();
    addGlow(
        context,
        'lanternGlow',
        {
            lightPosition: [at[0], at[1] + 0.05, at[2] + 0.35],
            candela: 30,
            behavior: { kind: 'cycle', periodSeconds: 60, colors: [color] },
        },
        (slot) => mesh.ellipsoid(slot, at, [0.13, 0.17, 0.13], [0, 1, 0], 0, 14),
    );
    for (let bar = 0; bar < 6; bar++) {
        const turn = (bar / 6) * Math.PI * 2;
        const [x, z] = [Math.cos(turn) * 0.16, at[2] + Math.sin(turn) * 0.16];
        mesh.tube('seaRust', [x, at[1] - 0.12, z], [x * 0.5, at[1] + 0.24, at[2] + (z - at[2]) * 0.5], 0.009, 5);
    }
};

/** Bullseye lamps let into the drum's sides, one at each end of either, small and yellow in the murk. */
const addBullseyes = ({ mesh }: ChunkContext): void => {
    for (const side of [-1, 1])
        for (const z of [-1.7, 1.7]) {
            const out = (reach: number): Vec3 => [side * reach, drum.middle, z];
            mesh.tube('seaRust', out(drum.radius - 0.05), out(drum.radius + 0.09), 0.17, 16, true);
            mesh.tube('lanternGlow', out(drum.radius + 0.08), out(drum.radius + 0.1), 0.115, 14, true);
        }
};

/** What stops a body: the walls of the drum, and its ends either side of their doorways. */
const addColliders = (context: ChunkContext, end: LockEnd): void => {
    // Lamps are shut in by walls in plan alone, whatever roof is over them, and out in the open water their glow would
    // stand over the drum in columns. There its walls stop a body and no light.
    const stop = (rect: Rect) =>
        end === 'sea' ? context.addBoxCollider(rect, { bottom: -1, top: 1.9 }) : context.addWallCollider(rect);
    const between = (one: number, other: number): Vec2 => [Math.min(one, other), Math.max(one, other)];
    for (const side of [-1, 1]) {
        const [x0, x1] = between(side * wide, side * drum.radius);
        stop({ x0, x1, z0: -outer, z1: outer });
        const [jamb, rim] = between(side * doorway.half, side * drum.radius);
        for (const way of [-1, 1]) {
            const [z0, z1] = between(deep * way, outer * way);
            stop({ x0: jamb, x1: rim, z0, z1 });
        }
    }
    context.addFloorRegion({ x0: -wide, x1: wide, z0: -deep, z1: deep }, 0);
    for (const way of [-1, 1]) {
        const [z0, z1] = between(deep * way, (outer + 0.2) * way);
        context.addFloorRegion({ x0: -doorway.half, x1: doorway.half, z0, z1 }, 0);
    }
};

/** How much room the lock takes up, along x and z, its doors standing open. */
export const lockSize: Vec2 = [drum.radius * 2, outer * 2];

/**
 * Sets a lock down with its middle at `position`, its way out to sea `turns` quarter turns from +z. Inside, both ends are
 * alike to the last bolt. At the sea's its door out stands open and the other never opens; at the dry one it is the other
 * way about. `into` is the kind of place it lets out into.
 */
export const addSeaLock = (
    context: ChunkContext,
    { position, turns, elevation = 0 }: { position: Vec2; turns: QuarterTurns; elevation?: number },
    end: LockEnd,
    into?: ZoneId,
): void =>
    context.withFrame({ position, turns, elevation, decay: 'whole' }, () => {
        const skin = skins[end];
        addShell(context, skin);
        for (const side of [1, -1] as const) addEnd(context, side, skin);
        addFloor(context);
        addPipes(context);
        addDepthMarks(context, 1.62);
        for (const z of [1.05, -1.25]) addLamp(context, [0, z]);
        addColliders(context, end);
        const doors = {
            sea: hangLockDoor(context, 1, { stands: end === 'sea' ? 1.75 : 0, sealed: end === 'land' }),
            land: hangLockDoor(context, -1, { stands: end === 'land' ? 1.75 : 0, sealed: end === 'sea' }),
        };
        context.addRefuge({ x0: -wide, x1: wide, z0: -outer, z1: outer }, height, doors[end]);
        context.setLock({ end, middle: [0, 0, 0], turns, doors });
        if (end === 'sea') {
            addBeacon(context, into);
            addBullseyes(context);
        }
    });
