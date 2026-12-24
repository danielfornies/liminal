import { CylinderGeometry, Matrix4, Quaternion, Vector3 } from 'three';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addRockingChair, addTrunk } from '../props/homeProps';
import { addSmallThing, type SmallThing } from '../props/smallThings';
import { addMapSheet, addSnowshoes } from '../props/winterProps';
import { addGabledRoof } from './farmBuildings';
import { addIcicles } from './ice';
import { addGlow } from './lighting';
import { addPropDoor, doorwayOnFace } from './paintedDoors';
import { addSnowBlanket, addSnowdrift } from './snowpack';

/**
 * A trapper's cabin of round logs, small enough for one winter: a door left open on a room with a stove, a bunk and
 * a table, kept by someone who has only just gone out, or left years ago to the snow, or burnt down to its chimney.
 */

/** The size of a cabin on the ground, along its ridge and across it. */
export const cabinSize: Vec2 = [6.4, 4.8];

const [half, deep] = [cabinSize[0] / 2 - 0.2, cabinSize[1] / 2 - 0.2];
const logRadius = 0.13;
const course = 0.245;
const courses = 10;
const eaves = courses * course;
const ridge = eaves + 1.55;
const doorway = { from: -0.95, to: 0.05, low: -1, high: 2.02 };

const fire = { kind: 'fire' } as const satisfies LightBehavior;
const lengthOfGrain = 2.2;

/** A round log from `from` to `to`, its grain running along it. */
const addLog = (context: ChunkContext, material: MaterialKey, from: Vec3, to: Vec3, radius = logRadius): void => {
    const start = new Vector3(...from);
    const along = new Vector3(...to).sub(start);
    const length = along.length();
    const matrix = new Matrix4().compose(
        start.clone().addScaledVector(along, 0.5),
        new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), along.normalize()),
        new Vector3(1, 1, 1),
    );
    const shape = new CylinderGeometry(radius * 0.96, radius, length, context.mesh.segments(8, 6));
    const uv = shape.getAttribute('uv');
    for (let index = 0; index < uv.count; index++)
        uv.setXY(index, (uv.getY(index) * length) / lengthOfGrain, uv.getX(index) * 2);
    context.mesh.geometry(material, shape, matrix);
};

type Opening = { from: number; to: number; low: number; high: number };
/** A wall along x at `at` across, or along z at `at` along the ridge; `out` is the way its outside faces. */
type LogWall = { axis: 'x' | 'z'; at: number; reach: number; out: 1 | -1; openings: readonly Opening[] };

const cabinWalls: readonly LogWall[] = [
    { axis: 'x', at: deep, reach: half, out: 1, openings: [doorway, { from: 1.15, to: 2.05, low: 1, high: 1.72 }] },
    { axis: 'x', at: -deep, reach: half, out: -1, openings: [{ from: -1.6, to: -0.8, low: 1.05, high: 1.7 }] },
    { axis: 'z', at: -half, reach: deep, out: -1, openings: [] },
    { axis: 'z', at: half, reach: deep, out: 1, openings: [{ from: -0.4, to: 0.4, low: 1, high: 1.72 }] },
];

/** What is left between `-reach` and `reach` where `openings` cut it at heights `low` to `high`. */
const solidSpans = (reach: number, openings: readonly Opening[], low: number, high: number): Vec2[] => {
    let from = -reach;
    const spans: Vec2[] = [];
    for (const opening of openings
        .filter((each) => each.high > low && each.low < high)
        .sort((a, b) => a.from - b.from)) {
        spans.push([from, opening.from]);
        from = opening.to;
    }
    return [...spans, [from, reach]];
};

const addWallLogs = (context: ChunkContext, wall: LogWall): void => {
    const { mesh, random } = context;
    const point = (along: number, y: number, off = 0): Vec3 =>
        wall.axis === 'x' ? [along, y, wall.at + off] : [wall.at + off, y, along];
    const notched = wall.axis === 'x' ? 0 : course / 2;
    for (let index = 0; index < courses; index++) {
        const y = 0.1 + index * course + notched;
        for (const [from, to] of solidSpans(wall.reach, wall.openings, y - 0.06, y + 0.06)) {
            if (to - from < 0.05) continue;

            const past = () => random.range(0.16, 0.26);
            addLog(
                context,
                'cabinLog',
                point(from === -wall.reach ? from - past() : from, y),
                point(to === wall.reach ? to + past() : to, y),
                logRadius * random.range(0.95, 1.05),
            );
        }
        // Moss and clay packed between this log and the next.
        for (const [from, to] of solidSpans(wall.reach, wall.openings, y + 0.08, y + 0.17))
            if (to - from > 0.05) mesh.box('cabinChink', point(from, y + 0.04, -0.07), point(to, y + 0.21, 0.07));
    }
    for (const [from, to] of solidSpans(wall.reach, wall.openings, -0.5, 0.5)) {
        const [a, b] = [point(from, 0, -0.14), point(to, 0, 0.14)];
        context.addBoxCollider({ x0: a[0], z0: a[2], x1: b[0], z1: b[2] });
    }
    for (const opening of wall.openings) {
        const post = (along: number) =>
            mesh.box(
                'deadwood',
                point(along - 0.035, Math.max(0, opening.low), -0.15),
                point(along + 0.035, opening.high, 0.15),
            );
        post(opening.from);
        post(opening.to);
        for (const y of [opening.high, ...(opening.low > 0 ? [opening.low] : [])])
            mesh.box(
                'deadwood',
                point(opening.from - 0.07, y - 0.035, -0.17),
                point(opening.to + 0.07, y + 0.035, 0.17),
            );
    }
};

/** Panes with a cross of bars; from outside a lit one glows, and from within it is only glass. */
const addPanes = (context: ChunkContext, wall: LogWall, lit: boolean): void => {
    const { mesh, random } = context;
    for (const { from, to, low, high } of wall.openings) {
        if (low < 0) continue;

        const at = (along: number, y: number, off = 0): Vec3 =>
            wall.axis === 'x' ? [along, y, wall.at + off] : [wall.at + off, y, along];
        const middle = (from + to) / 2;
        mesh.box('deadwood', at(middle - 0.015, low, -0.02), at(middle + 0.015, high, 0.02));
        mesh.box('deadwood', at(from, (low + high) / 2 - 0.015, -0.02), at(to, (low + high) / 2 + 0.015, 0.02));
        const pane = [at(from, low), at(to, low), at(to, high), at(from, high)] as const;
        const out: Vec3 = wall.axis === 'x' ? [0, 0, wall.out] : [wall.out, 0, 0];
        if (lit) mesh.quad({ material: 'lampWindow', animation: fire }, [...pane], out);
        else mesh.quad('frostedGlass', [...pane], out);
        mesh.quad('frostedGlass', [...pane], [-out[0], 0, -out[2]]);
        if (random.chance(0.6)) {
            // Snow lodged on the sill.
            const [a, b] = [at(from, low + 0.03, wall.out * 0.16), at(to, low + 0.03, wall.out * 0.16)];
            mesh.ellipsoid(
                'winterSnow',
                [(a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2],
                wall.axis === 'x' ? [(to - from) / 2, 0.06, 0.09] : [0.09, 0.06, (to - from) / 2],
            );
        }
    }
};

const addGables = (context: ChunkContext): void => {
    for (const side of [-1, 1]) {
        const x = side * half;
        const outline: Vec2[] = [
            [-deep - 0.1, eaves],
            [deep + 0.1, eaves],
            [0, ridge - 0.05],
        ];
        context.mesh.extrudeSide('plankOld', outline, [x - 0.06, x + 0.06]);
    }
};

/** Snow a foot thick on both slopes of the roof, but where `bare`, and icicles along the eaves it melts over. */
const addRoofSnow = (context: ChunkContext, depth: number, bare?: 1 | -1): void => {
    const over = 0.45;
    const pitch = (ridge - eaves) / deep;
    for (const side of [-1, 1] as const) {
        const [y, z] = [eaves - pitch * over + 0.05, side * (deep + over)];
        if (side !== bare)
            addSnowBlanket(
                context,
                {
                    a: [-half - 0.3, ridge + 0.07, side * 0.01],
                    b: [half + 0.3, ridge + 0.07, side * 0.01],
                    c: [half + 0.3, y, z],
                    d: [-half - 0.3, y, z],
                },
                depth,
            );
        addIcicles(
            context,
            [-half - 0.2, y - 0.02, z - side * 0.03],
            [half + 0.2, y - 0.02, z - side * 0.03],
            0.55,
            3.5,
        );
    }
};

/** A box stove on legs, its pipe going up through the roof, the fire showing in its door while it is `lit`. */
export const addCampStove = (
    context: ChunkContext,
    placement: PropPlacement,
    lit: boolean,
    pipeTop = ridge + 0.7,
): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        for (const x of [-0.24, 0.24])
            for (const z of [-0.3, 0.3])
                mesh.taperedTube('stoveIron', [x, 0, z], [x * 0.9, 0.24, z * 0.9], [0.018, 0.03], 5);
        mesh.roundedBox('stoveIron', [-0.29, 0.22, -0.38], [0.29, 0.72, 0.38], 0.04, 2);
        mesh.box('stoveIron', [-0.33, 0.72, -0.42], [0.33, 0.755, 0.42]);
        for (const z of [-0.16, 0.2]) mesh.disc('charBlack', [0, z], [0.09, 0.105], 0.757);
        mesh.box('stoveIron', [-0.17, 0.32, 0.38], [0.17, 0.62, 0.405]);
        mesh.tube('metalRust', [0.12, 0.47, 0.42], [0.12, 0.47, 0.47], 0.014, 5, true);
        for (const x of [-0.09, -0.03, 0.03]) {
            if (lit)
                addGlow(context, 'stoveFire', { behavior: fire }, (slot) =>
                    mesh.box(slot, [x - 0.018, 0.4, 0.404], [x + 0.018, 0.55, 0.408]),
                );
            else mesh.box('charBlack', [x - 0.018, 0.4, 0.404], [x + 0.018, 0.55, 0.408]);
        }
        if (lit) context.addLight([0, 0.5, 0.75], { color: 0xff8a3c, candela: 7, behavior: fire });
        mesh.cylinder('stoveIron', [0, -0.2], 0.075, [0.75, pipeTop], { segments: 10 });
        for (const y of [1.4, 2.1]) mesh.cylinder('metalRust', [0, -0.2], 0.083, [y, y + 0.03], { segments: 10 });
        mesh.cylinder('metalRust', [0, -0.2], 0.17, [pipeTop + 0.05, pipeTop + 0.16], {
            segments: 10,
            topRadius: 0.02,
        });
        context.addBoxCollider({ x0: -0.35, z0: -0.44, x1: 0.35, z1: 0.44 });
    });

/** A bunk of peeled poles along z, head to −z, wool blankets on it, `made` or thrown back. */
const addBunk = (context: ChunkContext, placement: PropPlacement, made: boolean): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (const x of [-0.42, 0.42])
            for (const z of [-0.98, 0.98])
                mesh.tube('deadwood', [x, 0, z], [x, z < 0 ? 0.92 : 0.66, z], 0.045, 7, true);
        for (const x of [-0.42, 0.42]) mesh.tube('deadwood', [x, 0.36, -1], [x, 0.36, 1], 0.04, 6);
        for (const [z, y] of [
            [-0.98, 0.8],
            [-0.98, 0.58],
            [0.98, 0.56],
        ])
            mesh.tube('deadwood', [-0.44, y, z], [0.44, y, z], 0.032, 6);
        mesh.roundedBox('tentCanvas', [-0.4, 0.36, -0.95], [0.4, 0.5, 0.95], 0.05, 2);
        mesh.roundedBox('linen', [-0.28, 0.5, -0.9], [0.28, 0.6, -0.58], 0.045, 2);
        if (made) {
            mesh.roundedBox('woolRed', [-0.43, 0.42, -0.45], [0.43, 0.535, 0.96], 0.03, 2);
            mesh.box('charBlack', [-0.435, 0.44, 0.5], [0.435, 0.538, 0.58]);
        } else
            for (let fold = 0; fold < 5; fold++)
                mesh.ellipsoid(
                    'woolRed',
                    [random.range(-0.15, 0.2), 0.54, 0.25 + fold * 0.14],
                    [random.range(0.28, 0.4), random.range(0.04, 0.09), random.range(0.1, 0.16)],
                    [random.range(-0.2, 0.2), 1, random.range(-0.2, 0.2)],
                    random.range(-0.4, 0.4),
                );
        mesh.ellipsoid('furPale', [0, 0.55, 0.72], [0.4, 0.05, 0.28]);
        context.addSeat([0.4, 0.5, 0.1], { backless: true });
        context.addBoxCollider({ x0: -0.46, z0: -1.02, x1: 0.46, z1: 1.02 });
    });

/** A plank table against the wall behind it, with what a last evening left on it, and a stump to sit on. */
const addCabinTable = (context: ChunkContext, placement: PropPlacement, lit: boolean): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (const x of [-0.52, 0.52])
            for (const z of [-0.26, 0.26]) mesh.box('deadwood', [x - 0.03, 0, z - 0.03], [x + 0.03, 0.72, z + 0.03]);
        for (const z of [-0.22, 0, 0.22]) mesh.box('plankOld', [-0.6, 0.72, z - 0.108], [0.6, 0.755, z + 0.108]);
        const evenings: readonly SmallThing[][] = [
            ['openBook', 'mug', 'cards'],
            ['bowl', 'thermos', 'gloves'],
            ['can', 'mug', 'notebook'],
        ];
        random.pick(evenings).forEach((thing, index) =>
            addSmallThing(
                context,
                {
                    position: [-0.38 + index * 0.27, random.range(-0.08, 0.16)],
                    turns: 0,
                    elevation: 0.756,
                    pose: { yaw: random.range(-1, 1) },
                },
                thing,
                random,
            ),
        );
        // An oil lamp at the end of the table.
        mesh.cylinder('brass', [0.45, -0.12], 0.07, [0.755, 0.83], { segments: 10, topRadius: 0.035 });
        if (lit)
            addGlow(context, 'lanternGlow', { behavior: fire, lightPosition: [0.45, 1.15, 0], candela: 5 }, (slot) =>
                mesh.taperedTube(slot, [0.45, 0.85, -0.12], [0.45, 0.93, -0.12], [0.018, 0.004], 6),
            );
        mesh.cylinder('glass', [0.45, -0.12], 0.045, [0.83, 1.02], { segments: 10, topRadius: 0.03, capped: false });
        context.addBoxCollider({ x0: -0.62, z0: -0.34, x1: 0.62, z1: 0.34 });
    });

/** Two shelves on the wall behind, of tins and jars and whatever is worth keeping dry. */
const addLarder = (context: ChunkContext, placement: PropPlacement, full: boolean): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        for (const y of [1.25, 1.62]) {
            mesh.box('plankOld', [-0.6, y, 0], [0.6, y + 0.03, 0.24]);
            for (const x of [-0.45, 0.45])
                mesh.orientedBox('deadwood', [x, y - 0.09, 0.1], [0.03, 0.03, 0.26], [0.75, 0, 0]);
            for (let x = -0.5; x < 0.52; x += random.range(0.12, 0.24)) {
                if (!random.chance(full ? 0.85 : 0.25)) continue;

                const thing = random.weighted({ can: 5, bottle: 1.6, candle: 1, mug: 1, clock: 0.3, book: 0.7 });
                addSmallThing(
                    context,
                    {
                        position: [x, random.range(0.09, 0.14)],
                        turns: 0,
                        elevation: y + 0.03,
                        pose: { yaw: random.range(-3, 3) },
                    },
                    thing,
                    random,
                );
            }
        }
    });

const addDoorLeaf = (context: ChunkContext, hung: boolean): void => {
    const { mesh, random } = context;
    const leaf = () => {
        for (let board = 0; board < 5; board++)
            mesh.box('plankOld', [board * 0.19, 0.03, -0.025], [board * 0.19 + 0.183, 1.96, 0.025]);
        for (const y of [0.35, 1.55]) mesh.box('deadwood', [0.02, y, 0.025], [0.93, y + 0.12, 0.055]);
        mesh.orientedBox('deadwood', [0.48, 1, 0.04], [1.35, 0.1, 0.03], [0, 0, 0.88]);
        mesh.box('stoveIron', [0.82, 0.98, 0.05], [0.86, 1.14, 0.09]);
    };
    if (hung) {
        const front = deep + 0.17;
        addPropDoor(
            context,
            doorwayOnFace([doorway.from, doorway.from + 0.95], [0.03, 1.96], front),
            { style: 'plank', stands: random.range(1.9, 2.7) },
            () => mesh.withFrame({ position: [doorway.from, front], turns: 0 }, leaf),
        );
    } else
        mesh.withFrame(
            {
                position: [doorway.from - 1.4, deep + 1.2],
                turns: 0,
                pose: { yaw: random.range(-0.4, 0.4), pitch: -1.5 },
            },
            leaf,
            0.1,
        );
};

/** How a cabin has been left: with its lamp lit, only just empty, or for good. */
export type CabinState = 'kept' | 'empty' | 'lost';

/** A cabin to walk into, its ridge along x and its door in the wall to +z. */
export const addCabin = (context: ChunkContext, placement: PropPlacement, state: CabinState): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const lit = state === 'kept';
        const lost = state === 'lost';
        mesh.box('deadwood', [-half - 0.05, -0.4, -deep - 0.05], [half + 0.05, 0.005, deep + 0.05]);
        mesh.level('plankOld', { x0: -half, z0: -deep, x1: half, z1: deep }, 0.02);
        for (const wall of cabinWalls) {
            addWallLogs(context, wall);
            addPanes(context, wall, lit);
        }
        addGables(context);
        addGabledRoof(
            context,
            { half: half + 0.1, deep, eaves, ridge },
            random.pick(['corrugatedRust', 'plankOld'] as const),
            lost ? 0.3 : 0,
        );
        addRoofSnow(context, lost ? 0.2 : random.range(0.26, 0.42), lost ? random.pick([1, -1] as const) : undefined);
        for (const x of [-1.6, 1.6])
            addLog(context, 'cabinLog', [x, eaves + 0.05, -deep], [x, eaves + 0.05, deep], 0.09);
        addDoorLeaf(context, !lost || random.chance(0.4));

        addCampStove(context, { position: [half - 0.75, -deep + 0.75], turns: 3 }, lit);
        addBunk(context, { position: [-half + 0.7, -deep + 1.3], turns: 0 }, lit || random.chance(0.4));
        addCabinTable(context, { position: [1.6, deep - 0.5], turns: 2 }, lit);
        addLarder(context, { position: [0.5, -deep + 0.13], turns: 0 }, !lost);
        if (!lost && random.chance(0.6))
            addRockingChair(context, {
                position: [0.65, -0.55],
                turns: 0,
                pose: { yaw: random.range(0.6, 1.2) },
                decay: 'whole',
            });
        addTrunk(context, { position: [-half + 0.65, deep - 0.55], turns: 1 });
        addMapSheet(context, [half - 0.15, 1.75, 1.2], [-1, 0, 0]);
        addSnowshoes(context, { position: [-half + 0.16, 0.9], turns: 1, elevation: 0.75 }, 'hung');
        mesh.ellipsoid('furPale', [0.2, 0.025, 0.4], [0.85, 0.018, 0.6], [0, 1, 0], random.range(-0.4, 0.4));
        context.addSight([0, 0], 2.4);
        if (lit) {
            addGlow(context, 'lanternGlow', { behavior: fire, lightPosition: [0.1, 1.95, 0.2], candela: 6 }, (slot) =>
                mesh.cylinder(slot, [0.1, 0.2], 0.05, [2, 2.14], { segments: 8 }),
            );
            mesh.tube('stoveIron', [0.1, 2.14, 0.2], [0.1, ridge - 0.2, 0.2], 0.008, 4);
            mesh.cylinder('stoveIron', [0.1, 0.2], 0.09, [2.14, 2.2], { segments: 8, topRadius: 0.03 });
            for (const y of [1.98]) mesh.cylinder('stoveIron', [0.1, 0.2], 0.07, [y, y + 0.02], { segments: 8 });
            // What the lamp throws out over the step.
            context.addLight([-0.45, 1.5, deep + 1.1], { color: 0xffb35c, candela: 3.5, behavior: fire });
        }
        if (lost) addSnowdrift(context, [-0.4, deep - 1.1], { width: 1.1, reach: 2.4, height: 0.35, yaw: Math.PI });
        addSnowdrift(context, [half + 0.35, -0.4], { width: 2.3, reach: 2, height: 0.85, yaw: Math.PI / 2 });
        addSnowdrift(context, [0.8, -deep - 0.35], { width: 3, reach: 1.8, height: 0.75, yaw: Math.PI });
        addSnowdrift(context, [2, deep + 0.3], { width: 1.1, reach: 1.2, height: 0.4, yaw: 0 });
    });

/** What a fire left of a cabin: black stubs of its walls, the stove where it stood and the chimney of stone over it. */
export const addBurntCabin = (context: ChunkContext, placement: PropPlacement): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        for (const wall of cabinWalls) {
            const point = (along: number, y: number): Vec3 =>
                wall.axis === 'x' ? [along, y, wall.at] : [wall.at, y, along];
            const gone = random.range(-wall.reach * 0.6, wall.reach * 0.6);
            const standing = random.integer(2, 5);
            for (let index = 0; index < standing; index++) {
                const y = 0.1 + index * course;
                const gap = 0.7 + index * random.range(0.35, 0.6);
                for (const [from, to] of [
                    [-wall.reach - 0.15, gone - gap],
                    [gone + gap, wall.reach + 0.15],
                ])
                    if (to - from > 0.25)
                        addLog(context, 'charBlack', point(from, y), point(to, y), logRadius * (0.95 - index * 0.05));
            }
            for (const [from, to] of [
                [-wall.reach, gone - 0.75],
                [gone + 0.75, wall.reach],
            ]) {
                if (to - from < 0.2) continue;

                const [a, b] = [point(from, 0), point(to, 0)];
                context.addBoxCollider({ x0: a[0] - 0.12, z0: a[2] - 0.12, x1: b[0] + 0.12, z1: b[2] + 0.12 });
            }
        }
        for (let fallen = random.integer(3, 5); fallen > 0; fallen--) {
            const [x, z, turn] = [random.range(-1.8, 1.2), random.range(-1.2, 1.2), random.range(0, Math.PI)];
            const [dx, dz] = [Math.cos(turn) * random.range(0.8, 1.7), Math.sin(turn) * random.range(0.6, 1.1)];
            addLog(context, 'charBlack', [x - dx, 0.08, z - dz], [x + dx, random.range(0.1, 0.7), z + dz], 0.09);
        }
        // The chimney, still standing.
        const at: Vec2 = [half - 0.45, 0];
        for (let ring = 0; ring < 17; ring++) {
            const wide = 0.62 - Math.min(ring, 7) * 0.035;
            const y = ring * 0.26;
            mesh.withFrame({ position: at, turns: 0, pose: { yaw: random.range(-0.05, 0.05) } }, () => {
                for (const side of [-1, 1]) {
                    const cut = random.range(-0.15, 0.15);
                    const open = ring < 4 ? 0.34 : 0;
                    if (side > 0 || ring >= 4)
                        mesh.roundedBox(
                            'frostRock',
                            [side > 0 ? 0 : -wide, y, -wide],
                            [side > 0 ? wide : 0, y + 0.255, wide],
                            0.05,
                            1,
                        );
                    else {
                        mesh.roundedBox('frostRock', [-wide, y, -wide], [0, y + 0.255, -open + cut * 0.2], 0.05, 1);
                        mesh.roundedBox('frostRock', [-wide, y, open + cut * 0.2], [0, y + 0.255, wide], 0.05, 1);
                    }
                }
            });
        }
        mesh.box('charBlack', [at[0] - 0.05, 0.02, -0.34], [at[0] + 0.02, 1.02, 0.34]);
        context.addBoxCollider({ x0: at[0] - 0.62, z0: -0.62, x1: at[0] + 0.62, z1: 0.62 });
        addCampStove(
            context,
            { position: [-half + 0.8, -deep + 0.8], turns: 0, pose: { roll: 0.12, yaw: 0.3 } },
            false,
            1.35,
        );
        addSnowdrift(context, [0, -deep + 0.4], { width: 2.4, reach: 1.9, height: 0.55, yaw: 0.3 });
        context.addSight([0, 0], 2.4);
    });
