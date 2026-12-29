import type { MaterialKey } from '../../materials/materialCatalog';
import { rodLength } from '../../shared/drives';
import { turnRound } from '../../shared/math';
import { hashUnit, type SeededRandom } from '../../shared/random';
import { minus } from '../../shared/vectors';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { dangling } from '../elements/cables';
import { raisedFrame, stud } from '../elements/fixings';
import { addGlow } from '../elements/lighting';
import { type BladeSection, drawBlade, drawPlate, drawRim, type Hub, roundHub } from '../elements/turnedParts';
import type { MeshBatcher } from '../MeshBatcher';
import { drawPatch, drawTornCable } from './brokenMachine';
import { drawFlange, drawHose, drawMotor, drawPolyps, drawTumour } from './machineOrgans';

/** When a machine is in its turn, and how fast it goes round, in turns a second. */
export type Tempo = { rate: number; phase: number };

/** A bolt's head every `step` radians round a flange lying flat at `height`. */
const boltCircle = (mesh: MeshBatcher, [x, z]: Vec2, radius: number, height: number, count: number): void => {
    for (let bolt = 0; bolt < count; bolt++) {
        const angle = (bolt / count) * turnRound;
        const at: Vec2 = [x + Math.cos(angle) * radius, z + Math.sin(angle) * radius];
        mesh.cylinder('wornSteel', at, 0.045, [height, height + 0.06], { segments: 6 });
    }
};

/** Repairs to the repairs of a press: a pump lashed to a flank of it, and hoses down to its ram, long since perished. */
const growOnPress = (context: ChunkContext, [x, z]: Vec2, crown: number): void =>
    context.withDetail('press-growths', () => {
        const { mesh } = context;
        const [out, up] = [x + 0.02, crown - 0.5];
        drawMotor(mesh, 'machineGreen', 'sootyIron', [out - 0.2, up, -z * 0.5], [out - 0.24, up + 0.1, z * 0.35], 0.24);
        drawPolyps(mesh, ['rustDeep', 'sootyIron'], [-x * 0.4, crown + 1.14, z * 0.8], [-0.2, 1, 0.6], {
            count: 5,
            girth: 0.12,
            spread: 0.32,
            seed: context.random.integer(0, 999),
        });
        for (const side of [-0.7, 0.62])
            drawHose(
                mesh,
                [
                    [x * side, crown, z - 0.05],
                    [x * side * 1.1, crown - 0.9, z + 0.02],
                    [x * side * 0.8, crown - 1.2, z - 0.02],
                    [x * side * 0.6, crown - 0.4, z - 0.06],
                ],
                0.045,
                'rubber',
            );
    });

/**
 * A press as tall as a house: four steel columns under a crown of hydraulic cylinders, and a ram the weight of a
 * lorry that falls on a glowing billet, rests and climbs back. `size` is its bed across and deep. Nothing that
 * moves leaves the bed, which stops anyone walking in. Returns points on its crown for cables.
 */
export const addPress = (
    context: ChunkContext,
    placement: PropPlacement,
    { size: [width, depth], height, tempo }: { size: Vec2; height: number; tempo: Tempo },
): Vec3[] => {
    const anchors: Vec3[] = [];
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const [x, z] = [width / 2, depth / 2];
        const crown = height - 1.5;
        const bed = 1.05;
        const travel = crown - bed - 2.05;
        mesh.box('sootyIron', [-x, 0, -z], [x, 0.7, z], ['bottom']);
        mesh.box('greasyIron', [-x * 0.62, 0.7, -z * 0.7], [x * 0.62, bed, z * 0.7], ['bottom']);
        for (const [cx, cz] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
        ]) {
            const at: Vec2 = [cx * (x - 0.32), cz * (z - 0.32)];
            mesh.cylinder('scoredSteel', at, 0.2, [0.7, crown], { segments: 12, capped: false });
            mesh.cylinder('sootyIron', at, 0.31, [0.7, 1.05], { segments: 10 });
            mesh.cylinder('sootyIron', at, 0.31, [crown - 0.4, crown], { segments: 10 });
        }
        mesh.box('machineGreen', [-x, crown, -z], [x, height - 0.35, z]);
        mesh.box('sootyIron', [-x - 0.08, crown + 0.2, -z - 0.08], [x + 0.08, crown + 0.42, z + 0.08]);
        mesh.driven({ kind: 'slam', travel: [0, -travel, 0], ...tempo }, () => {
            const foot = crown - 0.95;
            mesh.box('machineGreen', [-x + 0.02, foot - 0.62, -z + 0.12], [x - 0.02, foot, z - 0.12]);
            drawPatch(mesh, 'rustDeep', [x * 0.35, foot - 0.3, z - 0.11], [0.7, 0.44], [0, 0, 0.16], 'greasyIron');
            mesh.box('greasyIron', [-x * 0.6, foot - 1.0, -z * 0.68], [x * 0.6, foot - 0.62, z * 0.68]);
            for (const at of [-0.5, 0.5])
                mesh.cylinder('scoredSteel', [x * at, 0], 0.27, [foot, foot + travel + 0.6], { segments: 12 });
        });
        for (const at of [-0.5, 0.5]) {
            mesh.cylinder('sootyIron', [x * at, 0], 0.42, [height - 0.35, height + travel * 0.55], { segments: 14 });
            boltCircle(mesh, [x * at, 0], 0.36, height + travel * 0.55, 6);
            anchors.push(mesh.toChunk([x * at, height + travel * 0.5, 0]));
        }
        addGlow(context, 'moltenSteel', { lightPosition: [0, bed + 0.75, z + 0.3], candela: 16 }, (slot) =>
            mesh.box(slot, [-x * 0.34, bed, -z * 0.36], [x * 0.34, bed + 0.34, z * 0.36], ['bottom']),
        );
        // Pressure lines looping up the side to the crown.
        for (const side of [-0.55, 0, 0.55]) {
            mesh.tube('rustBright', [-x - 0.1, 0.5, side * z], [-x - 0.1, crown + 0.7, side * z], 0.045, 6);
            mesh.cylinder('scoredSteel', [-x - 0.1, side * z], 0.08, [1.4, 1.55], { segments: 8 });
        }
        growOnPress(context, [x, z], crown);
        context.addStriker('press', [0, bed + 0.4, 0], tempo);
        context.addBoxCollider({ x0: -x - 0.15, z0: -z - 0.05, x1: x + 0.05, z1: z + 0.05 });
    });
    return anchors;
};

/** The outline of one web of a crank, `[z, y]` from the shaft: an eye round the pin, and a fan of iron to balance it. */
const crankWeb = (radius: number): Vec2[] => {
    const arc = (from: number, to: number, points: number, reach: number, height: number): Vec2[] =>
        Array.from({ length: points }, (_, point) => {
            const angle = from + ((to - from) * point) / (points - 1);
            return [Math.cos(angle) * reach, height + Math.sin(angle) * reach];
        });
    const lean = 0.45;
    return [
        ...arc(-0.2, Math.PI + 0.2, 7, 0.2, radius),
        [-0.24, 0.12],
        ...arc(Math.PI + lean, turnRound - lean, 8, radius * 0.95, 0),
        [0.24, 0.12],
    ];
};

/** A crank's two webs and its pin, turning about `pivot` on a shaft along x. Drawn with the pin straight up. */
const drawCrank = (mesh: MeshBatcher, [px, py]: Vec2, radius: number, tempo: Tempo): void =>
    mesh.driven({ kind: 'turn', pivot: [px, py, 0], axis: [1, 0, 0], ...tempo }, () => {
        const web = crankWeb(radius).map(([z, y]): Vec2 => [z, y + py]);
        mesh.weighing(mesh.furnitureBoxTriangles * 4, () => {
            for (const side of [-1, 1]) {
                const x = px + side * 0.2;
                mesh.extrudeSide('sootyIron', web, [x - 0.07, x + 0.07]);
                mesh.tube('wornSteel', [x - 0.09, py, 0], [x + 0.09, py, 0], 0.19, 10, true);
            }
        });
        mesh.tube('wornSteel', [px - 0.27, py + radius, 0], [px + 0.27, py + radius, 0], 0.11, 8, true);
    });

/** A spoked wheel standing across x at `x`, turning about `[x, y, 0]`. */
const drawFlywheel = (mesh: MeshBatcher, [x, y]: Vec2, radius: number, tempo: Tempo): void =>
    mesh.driven({ kind: 'turn', pivot: [x, y, 0], axis: [1, 0, 0], ...tempo }, () => {
        const hub: Hub = { center: [x, y, 0], axis: 'x' };
        mesh.weighing(mesh.segments(26, 12) * 12 + 72, () => {
            // A heavy rim, hollowed down either flank.
            const [tread, bore] = [radius, radius - 0.28];
            drawRim(
                mesh,
                'rustDeep',
                hub,
                [
                    [tread, -0.17],
                    [tread, 0.17],
                    [tread - 0.06, 0.17],
                    [tread - 0.09, 0.12],
                    [bore + 0.05, 0.12],
                    [bore, 0.17],
                    [bore, -0.17],
                    [bore + 0.05, -0.12],
                    [tread - 0.09, -0.12],
                    [tread - 0.06, -0.17],
                    [tread, -0.17],
                ],
                26,
            );
            // Two marks of brighter rust, by which its turning shows.
            for (const angle of [0, Math.PI])
                mesh.orientedBox('rustBright', roundHub(hub, angle, radius - 0.12), [0.36, 0.27, 0.3], [angle, 0, 0]);
            for (let spoke = 0; spoke < 6; spoke++) {
                const angle = ((spoke + 0.5) / 6) * turnRound;
                const [foot, tip] = [roundHub(hub, angle, 0.24), roundHub(hub, angle, bore + 0.03)];
                mesh.taperedTube('sootyIron', foot, tip, [0.12, 0.075], 7);
                if (mesh.showsFineParts)
                    for (const side of [-0.24, 0.24])
                        stud(mesh, 'wornSteel', roundHub(hub, angle - 0.5, 0.24, side), 0.039);
            }
            mesh.tube('sootyIron', [x - 0.22, y, 0], [x + 0.22, y, 0], 0.31, 14, true);
        });
        mesh.tube('wornSteel', [x - 0.3, y, 0], [x + 0.3, y, 0], 0.17, 12, true);
    });

/** How much floor an engine of `cylinders` on cranks of `radius` takes: along its shaft (x), and across. */
export const engineFootprint = (cylinders: number, radius: number): Vec2 => [cylinders * 1.5 + 1.7, radius * 2 + 1.1];

/**
 * What has become of the head of a cylinder `bore` thick, its middle at `x`, its `side` half way up and its `top`: it is fed
 * from the next one where it `isFed`, since what fed it is gone, and now and then one has grown over.
 */
const tendHead = (context: ChunkContext, [x, side, top]: Vec3, bore: number, isFed: boolean): void =>
    context.withDetail('engine-heads', () => {
        const { mesh } = context;
        boltCircle(mesh, [x, 0], bore, top + 0.16, 8);
        if (isFed)
            drawHose(
                mesh,
                [
                    [x - 1.5, top + 0.1, bore * 0.7],
                    [x - 0.8, top + 0.75 * context.random.range(0.5, 1), bore * 0.9],
                    [x, top + 0.1, bore * 0.6],
                ],
                0.05,
                'rubber',
            );
        if (context.random.chance(0.4))
            drawPolyps(mesh, ['rustDeep', 'sootyIron'], [x, side, bore * 0.9], [0.2, 0.5, 1], {
                count: 5,
                girth: 0.1,
                spread: 0.26,
                seed: context.random.integer(0, 999),
            });
    });

/**
 * An engine standing open: its crankshaft low down along x, a crank, rod and piston rod to each of its
 * `cylinders`, all going round in turn, and a flywheel at one end. The cylinders stand on an entablature
 * overhead, so the rods are seen the whole way up. Returns points on its cylinder heads for cables.
 */
export const addEngine = (
    context: ChunkContext,
    placement: PropPlacement,
    { cylinders, radius, tempo }: { cylinders: number; radius: number; tempo: Tempo },
): Vec3[] => {
    const anchors: Vec3[] = [];
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const [length, deep] = engineFootprint(cylinders, radius);
        const [x0, x1, half] = [-length / 2, length / 2, deep / 2];
        const shaft = radius + 0.45;
        const deck = shaft + radius + rodLength(radius) - radius * 0.4;
        const bore = radius * 0.95;
        mesh.box('sootyIron', [x0, 0, -half], [x1, 0.25, half], ['bottom']);
        mesh.tube('wornSteel', [x0 + 0.2, shaft, 0], [x1 - 0.1, shaft, 0], 0.13, 10, true);
        mesh.box('machineGreen', [x0 + 1.4, deck, -half], [x1, deck + 0.35, half]);
        for (let index = 0; index < cylinders; index++) {
            const x = x0 + 1.4 + 0.75 + index * 1.5;
            const own = { rate: tempo.rate, phase: tempo.phase + index / cylinders };
            drawCrank(mesh, [x, shaft], radius, own);
            mesh.driven({ kind: 'rod', pivot: [x, shaft, 0], axis: [1, 0, 0], radius, ...own }, () => {
                const [pin, head] = [shaft + radius, shaft + radius + rodLength(radius)];
                mesh.tube('wornSteel', [x, pin, 0], [x, head, 0], 0.085, 8);
                mesh.tube('sootyIron', [x - 0.11, pin, 0], [x + 0.11, pin, 0], 0.2, 10, true);
                mesh.tube('sootyIron', [x - 0.1, head, 0], [x + 0.1, head, 0], 0.15, 10, true);
            });
            mesh.driven({ kind: 'piston', up: [0, 1, 0], radius, ...own }, () => {
                const head = shaft + radius + rodLength(radius);
                mesh.box('greasyIron', [x - 0.24, head - 0.16, -0.3], [x + 0.24, head + 0.16, 0.3]);
                mesh.cylinder('wornSteel', [x, 0], 0.12, [head, head + radius * 2.4], { segments: 10 });
            });
            const top = deck + 0.35 + radius * 3.2;
            mesh.cylinder('machineGreen', [x, 0], bore, [deck + 0.35, top], { segments: 16 });
            mesh.cylinder('sootyIron', [x, 0], bore + 0.1, [top, top + 0.16], { segments: 16 });
            mesh.cylinder('sootyIron', [x, 0], bore + 0.1, [deck + 0.35, deck + 0.5], { segments: 16, capped: false });
            tendHead(context, [x, deck + 0.35 + radius * 2, top], bore, index > 0);
            anchors.push(mesh.toChunk([x, top + 0.2, 0]));
            for (const side of [-1, 1]) {
                const z = side * (half - 0.1);
                mesh.box('sootyIron', [x - 0.75 - 0.09, 0.25, z - 0.09], [x - 0.75 + 0.09, deck, z + 0.09]);
                mesh.tube('sootyIron', [x - 0.75, 0.3, z], [x, deck, z], 0.045, 5);
            }
            // Bearings the shaft runs in, between the cranks.
            mesh.box('greasyIron', [x - 0.75 - 0.12, 0.25, -0.24], [x - 0.75 + 0.12, shaft + 0.22, 0.24]);
        }
        for (const side of [-1, 1]) {
            const z = side * (half - 0.1);
            mesh.box('sootyIron', [x1 - 0.18, 0.25, z - 0.09], [x1, deck, z + 0.09]);
        }
        drawFlywheel(mesh, [x0 + 0.55, shaft + 0.35], shaft + 0.2, tempo);
        mesh.tube('rustBright', [x0 + 1.4, deck + 1.2, half * 0.8], [x1, deck + 1.2, half * 0.8], 0.11, 8, true);
        context.addEmitter('engine', [0, shaft, 0]);
        context.addBoxCollider({ x0, z0: -half, x1, z1: half });
    });
    return anchors;
};

/** A gear standing in the plane of a wall: its middle on that plane, its teeth, and which way and how fast it goes. */
export type Gear = { center: Vec2; teeth: number; rate: number; set: number };

/** The width of one tooth and its gap at the pitch line, in metres: gears of one `pitch` mesh. */
export const gearRadius = (teeth: number, pitch: number): number => (teeth * pitch) / turnRound;

/**
 * The gear of `teeth` that `driver` turns, sitting at `angle` from it: as fast as their teeth ask, the other way,
 * and set so its teeth fall between the driver's.
 */
export const drivenGear = (driver: Gear, teeth: number, angle: number, pitch: number): Gear => {
    const reach = gearRadius(driver.teeth, pitch) + gearRadius(teeth, pitch);
    const teethPast = ((angle - driver.set) * driver.teeth) / turnRound;
    return {
        center: [driver.center[0] + Math.cos(angle) * reach, driver.center[1] + Math.sin(angle) * reach],
        teeth,
        rate: (-driver.rate * driver.teeth) / teeth,
        set: angle + Math.PI - ((0.5 - teethPast) * turnRound) / teeth,
    };
};

/**
 * One tooth of a gear about `[x, y]`, standing at `angle` between the radii `[root, tip]` and narrowing towards its tip as
 * a cut tooth does. At the pitch line it is less than half a pitch across, so that it clears the gap it runs in.
 */
const drawTooth = (
    mesh: MeshBatcher,
    material: MaterialKey,
    [x, y]: Vec2,
    angle: number,
    [root, tip]: Vec2,
    pitch: number,
    [z0, z1]: Vec2,
): void => {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const inset = (z1 - z0) * 0.02;
    const corner = (reach: number, aside: number, z: number): Vec3 => [
        x + cos * reach - sin * aside,
        y + sin * reach + cos * aside,
        z,
    ];
    const [foot, crest] = [pitch * 0.29, pitch * 0.14];
    const low = root - pitch * 0.04;
    const [back, front] = [z0 + inset, z1 - inset];
    for (const [z, facing] of [
        [back, -1],
        [front, 1],
    ])
        mesh.quad(
            material,
            [corner(low, -foot, z), corner(low, foot, z), corner(tip, crest, z), corner(tip, -crest, z)],
            [0, 0, facing],
        );
    const slant = Math.hypot(tip - low, foot - crest);
    const [rise, lean] = [(foot - crest) / slant, (tip - low) / slant];
    for (const side of [-1, 1])
        mesh.quad(
            material,
            [
                corner(low, side * foot, back),
                corner(low, side * foot, front),
                corner(tip, side * crest, front),
                corner(tip, side * crest, back),
            ],
            [cos * rise - sin * lean * side, sin * rise + cos * lean * side, 0],
        );
    mesh.quad(
        material,
        [corner(tip, -crest, back), corner(tip, crest, back), corner(tip, crest, front), corner(tip, -crest, front)],
        [cos, sin, 0],
    );
};

/** What a big gear is cast with, its hub and its rim given by their radii: the boss its spokes run into, and a raised lip. */
const finishGear = (
    mesh: MeshBatcher,
    material: MaterialKey,
    [x, y]: Vec2,
    { hub, bore, root }: { hub: number; bore: number; root: number },
    [z0, z1]: Vec2,
): void => {
    // The boss its spokes are cast into, and the lip of its rim.
    const [cast, lip]: Hub[] = [z0 + (z1 - z0) * 0.5, z1].map((z) => ({ center: [x, y, z], axis: 'z' }));
    const half = (z1 - z0) * 0.42;
    drawRim(
        mesh,
        material,
        cast,
        [
            [hub * 1.02, -half],
            [hub * 1.75, -half],
            [hub * 1.75, half],
            [hub * 1.02, half],
        ],
        10,
    );
    const edge = bore + (root - bore) * 0.35;
    drawRim(
        mesh,
        material,
        lip,
        [
            [edge, 0],
            [edge - 0.02, 0.03],
            [bore, 0.03],
            [bore, 0],
        ],
        20,
    );
};

/** Draws a gear facing +z between `deep`, spoked if it is big, in `material`, turning about its middle. */
export const drawGear = (
    mesh: MeshBatcher,
    { center: [x, y], teeth, rate, set }: Gear,
    pitch: number,
    [z0, z1]: Vec2,
    material: MaterialKey,
): void =>
    mesh.driven({ kind: 'turn', pivot: [x, y, 0], axis: [0, 0, 1], rate, phase: 0 }, () => {
        const radius = gearRadius(teeth, pitch);
        const [root, tip, middle] = [radius - pitch * 0.3, radius + pitch * 0.24, (z0 + z1) / 2];
        const on = (r: number, angle: number, z: number): Vec3 => [x + Math.cos(angle) * r, y + Math.sin(angle) * r, z];
        const step = turnRound / teeth;
        const inner = radius > 0.8 ? root - Math.max(0.16, radius * 0.16) : 0;
        for (let tooth = 0; tooth < teeth; tooth++) {
            const at = set + tooth * step;
            const [from, to] = [at - step / 2, at + step / 2];
            for (const [z, facing] of [
                [z0, -1],
                [z1, 1],
            ]) {
                const [a, b] = [on(root, from, z), on(root, to, z)];
                if (inner) mesh.quad(material, [on(inner, from, z), a, b, on(inner, to, z)], [0, 0, facing]);
                else mesh.triangle(material, [[x, y, z], a, b], [0, 0, facing]);
            }
            const outward: Vec3 = [Math.cos(at), Math.sin(at), 0];
            mesh.quad(material, [on(root, from, z0), on(root, to, z0), on(root, to, z1), on(root, from, z1)], outward);
            if (inner)
                mesh.quad(
                    material,
                    [on(inner, from, z0), on(inner, to, z0), on(inner, to, z1), on(inner, from, z1)],
                    [-outward[0], -outward[1], 0],
                );
            mesh.weighing(12, () => drawTooth(mesh, material, [x, y], at, [root, tip], pitch, [z0, z1]));
        }
        const spokes = inner ? Math.max(4, Math.round(radius * 3)) : 0;
        for (let spoke = 0; spoke < spokes; spoke++) {
            const angle = (spoke / spokes) * turnRound;
            mesh.orientedBox(
                material,
                on(inner / 2, angle, middle),
                [inner, Math.max(0.12, radius * 0.1), (z1 - z0) * 0.5],
                [0, 0, angle],
            );
        }
        const hub = Math.max(0.12, radius * 0.17);
        mesh.tube('wornSteel', [x, y, z0 - 0.1], [x, y, z1 + 0.12], hub, 10, true);
        if (inner) mesh.withoutHolding(() => finishGear(mesh, material, [x, y], { hub, bore: inner, root }, [z0, z1]));
    });

/** The pitch every great gear of the works is cut to, in metres: any two of them mesh. */
export const gearPitch = 0.3;

/**
 * A train of up to `most` gears filling the space between `[-half, half]` and `[low, high]`, all driven by the first,
 * which has a number of teeth between `first`. Cut finer than {@link gearPitch}, the same train fits a smaller machine.
 */
export const gearTrain = (
    random: SeededRandom,
    half: number,
    [low, high]: Vec2,
    { most, first = [34, 42], pitch = gearPitch }: { most: number; first?: Vec2; pitch?: number },
): Gear[] => {
    const teeth = random.integer(...first);
    const start = gearRadius(teeth, pitch);
    const train: Gear[] = [
        {
            center: [random.range(-half + start, half - start), low + start + pitch / 3],
            teeth,
            rate: random.range(0.05, 0.08) * random.pick([-1, 1]),
            set: 0,
        },
    ];
    for (let attempt = 0; attempt < 90 && train.length < most; attempt++) {
        const driver = random.pick(train);
        const next = drivenGear(driver, random.integer(9, first[1] - 2), random.range(0, turnRound), pitch);
        const radius = gearRadius(next.teeth, pitch) + pitch / 3;
        const [x, y] = next.center;
        const inside = Math.abs(x) + radius < half && y - radius > low && y + radius < high;
        const apart = train.every(
            (gear) =>
                gear === driver ||
                Math.hypot(gear.center[0] - x, gear.center[1] - y) > gearRadius(gear.teeth, pitch) + radius + pitch / 3,
        );
        if (inside && apart) train.push(next);
    }
    return train;
};

/** A flat-belt pulley: a rim crowned to keep its belt on, open between three bars through its hub. */
const drawPulley = (mesh: MeshBatcher, hub: Hub, radius: number): void => {
    const bore = radius - 0.06;
    drawRim(
        mesh,
        'rustBright',
        hub,
        [
            [radius - 0.012, -0.13],
            [radius, 0],
            [radius - 0.012, 0.13],
            [bore, 0.13],
            [bore, -0.13],
            [radius - 0.012, -0.13],
        ],
        14,
    );
    const [x, y, z] = hub.center;
    for (let bar = 0; bar < 3; bar++)
        mesh.orientedBox('sootyIron', [x, y, z], [0.07, bore * 1.98, 0.09], [(bar * Math.PI) / 3 + 0.2, 0, 0]);
    mesh.tube('sootyIron', [x - 0.16, y, z], [x + 0.16, y, z], 0.13, 8, true);
};

/**
 * Line shafts under the roof of a hall, along x in the current frame from `[from, to]`: two of them one over the other,
 * their pulleys turning, flat belts running from each to the next. Hung over 4 m up, out of anyone's reach.
 */
export const drawLineShafts = (
    mesh: MeshBatcher,
    random: SeededRandom,
    [from, to]: Vec2,
    [low, high]: Vec2,
    tempo: Tempo,
): void => {
    const apart = random.range(1.2, 2.2);
    const shafts = [
        { y: low, z: 0 },
        { y: high, z: apart },
    ];
    for (const { y, z } of shafts) {
        mesh.tube('wornSteel', [from, y, z], [to, y, z], 0.07, 8);
        for (let x = from + 0.8; x < to; x += 3.4) {
            mesh.box('sootyIron', [x - 0.1, y - 0.2, z - 0.16], [x + 0.1, y + 0.2, z + 0.16]);
            mesh.box('sootyIron', [x - 0.05, y + 0.2, z - 0.05], [x + 0.05, high + 2.4, z + 0.05]);
        }
    }
    for (let x = from + 1.9; x < to - 0.4; x += random.range(2.2, 3.6)) {
        const radii = [random.range(0.35, 0.8), random.range(0.35, 0.8)];
        shafts.forEach(({ y, z }, index) => {
            const radius = radii[index];
            // Pulleys joined by one belt turn at the rate their sizes ask.
            const rate = (tempo.rate * radii[0]) / radius;
            mesh.driven({ kind: 'turn', pivot: [x, y, z], axis: [1, 0, 0], rate, phase: tempo.phase }, () => {
                mesh.weighing(112, () => drawPulley(mesh, { center: [x, y, z], axis: 'x' }, radius));
            });
        });
        const [rise, run] = [high - low, apart];
        const long = Math.hypot(rise, run);
        for (const side of [-1, 1]) {
            // The belt leaves each pulley square to the line between the shafts.
            const off = (radius: number): Vec2 => [(side * radius * run) / long, (-side * radius * rise) / long];
            const [[y0, z0], [y1, z1]] = [off(radii[0]), off(radii[1])];
            const [a, b]: Vec2[] = [
                [low + y0, z0],
                [high + y1, apart + z1],
            ];
            const slant = Math.atan2(b[1] - a[1], b[0] - a[0]);
            mesh.orientedBox(
                'megaBelt',
                [x, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
                [0.2, Math.hypot(b[0] - a[0], b[1] - a[1]), 0.03],
                [slant, 0, 0],
            );
        }
    }
};

/** What has gone wrong with a ram: a gaiter torn round its foot, a shaft split and strapped, or one thing grown into it. */
const ramFaults = ['gaiter', 'strapped', 'overgrown'] as const;

/** The outline of a gaiter slumped in folds round a shaft `radius` thick: its tightest fold still clears the shaft. */
const gaiterOf = (radius: number): Vec2[] => {
    const [tight, wide] = [radius + 0.04, radius + 0.2];
    return [
        [wide, 0],
        [tight, 0.09],
        [wide - 0.02, 0.13],
        [tight, 0.21],
        [wide - 0.05, 0.26],
        [tight, 0.36],
        [tight - 0.02, 0.36],
    ];
};

/** The gland a ram `radius` thick leaks from at `[x, z]`, what has run down from it, and the hose that feeds it. */
const drawGland = (context: ChunkContext, [x, z]: Vec2, radius: number, collar: number): void => {
    const { mesh, random } = context;
    boltCircle(mesh, [x, z], radius + 0.15, collar, random.integer(5, 9));
    mesh.cylinder('oilSlick', [x, z], radius + 0.09, [collar, collar + 0.05], { segments: 12 });
    const side = random.range(0, turnRound);
    const at = (out: number, y: number, turn = 0): Vec3 => [
        x + Math.cos(side + turn) * (radius + out),
        y,
        z + Math.sin(side + turn) * (radius + out),
    ];
    drawFlange(mesh, 'rustDeep', at(0.3, 0.42), minus(at(1, 0), at(0, 0)), 0.13, 5);
    drawHose(mesh, [at(0.3, 0.42), at(0.52, 0.4), at(0.5, 0.08, 0.5), at(0.42, 0.05, 1.2)], 0.055, 'rubber');
    for (let run = 0; run < 3; run++) {
        const [turn, long] = [random.range(1, 5.4), random.range(0.25, 0.7)];
        mesh.tube('oilSlick', at(0.272, collar, turn), at(0.272, collar - long, turn), random.range(0.02, 0.045), 4);
    }
};

/** The shaft of a ram along y, `radius` thick, over `[foot, top]`, with a head on it that no longer sits square. */
const drawShaft = (
    context: ChunkContext,
    radius: number,
    [foot, top]: Vec2,
    fault: (typeof ramFaults)[number],
): void => {
    const { mesh, random } = context;
    mesh.cylinder('scoredSteel', [0, 0], radius, [foot, top - 0.3], { segments: 14, capped: false });
    mesh.withFrame(
        { position: [0, 0], turns: 0, pose: { pitch: random.range(-0.09, 0.09), roll: random.range(-0.09, 0.09) } },
        () => {
            mesh.cylinder('greasyIron', [0, 0], radius + 0.1, [-0.36, -0.06], { segments: 9 });
            mesh.cylinder('rustDeep', [0, 0], radius + 0.04, [-0.06, 0.04], { segments: 9 });
            mesh.cylinder('sootyIron', [0.04, 0], radius * 0.45, [0.04, 0.17], { segments: 7 });
            for (let bolt = 0; bolt < 4; bolt++) {
                const angle = random.range(0, turnRound);
                stud(
                    mesh,
                    'rustBright',
                    [Math.cos(angle) * radius * 0.78, 0.05, Math.sin(angle) * radius * 0.78],
                    0.08,
                );
            }
        },
        top,
    );
    if (fault === 'strapped')
        for (const [share, tilt] of [
            [0.86, 0.1],
            [0.72, -0.14],
            [0.55, 0.06],
        ]) {
            const y = foot + (top - foot) * share;
            const angle = random.range(0, turnRound);
            mesh.tube('rustDeep', [0, y - 0.07, 0], [tilt * 0.14, y + 0.07, 0], radius + 0.025, 12);
            mesh.box(
                'greasyIron',
                [Math.cos(angle) * radius - 0.07, y - 0.1, Math.sin(angle) * radius - 0.07],
                [Math.cos(angle) * radius + 0.07, y + 0.1, Math.sin(angle) * radius + 0.07],
            );
        }
    else if (fault === 'overgrown') {
        const angle = random.range(0, turnRound);
        const out: Vec3 = [Math.cos(angle), 0.5, Math.sin(angle)];
        const y = top - random.range(0.75, 1.05);
        drawTumour(
            mesh,
            'machineGreen',
            [out[0] * radius, y, out[2] * radius],
            [radius * 0.62, radius * 0.85, radius * 0.5],
            out,
        );
        drawPolyps(mesh, ['rustDeep', 'sootyIron'], [out[0] * radius, y + 0.3, out[2] * radius], out, {
            count: 4,
            girth: 0.085,
            spread: radius * 0.6,
            seed: random.integer(0, 999),
        });
    }
};

/**
 * A ram standing in a collar in the floor, `radius` thick, with too much on it: it hauls itself up in fits and starts
 * from nearly level with the collar to `reach` over it, strains there, and drops. None stands plumb any more, none is
 * whole, and one in seven has seized where it stood. The collar stops anyone standing on it.
 */
export const addRam = (
    context: ChunkContext,
    [x, z]: Vec2,
    { radius, reach, tempo }: { radius: number; reach: number; tempo: Tempo },
): void => {
    const { mesh } = context;
    const collar = 0.8;
    mesh.cylinder('sootyIron', [x, z], radius + 0.28, [0, collar], { topRadius: radius + 0.24, segments: 13 });
    const seized = hashUnit(x, z, reach) < 1 / 7;
    const head = collar + 0.42;
    context.withDetail(`ram:${x.toFixed(2)}:${z.toFixed(2)}`, () => {
        const { random } = context;
        const fault = random.pick(ramFaults);
        drawGland(context, [x, z], radius, collar);
        const lean = seized ? 0.11 : 0.05;
        const pose = { pitch: random.range(-lean, lean), roll: random.range(-lean, lean) };
        mesh.withFrame({ position: [x, z], turns: 0, pose }, () => {
            const stands = seized ? reach * random.range(0.3, 0.8) : 0;
            const shaft = () => drawShaft(context, radius, [0.2 - reach, head], fault);
            if (seized) mesh.withFrame({ position: [0, 0], turns: 0 }, shaft, stands);
            else mesh.driven({ kind: 'labour', travel: [0, reach, 0], ...tempo }, shaft);
            // What kept the dirt out of it, fallen about its foot.
            if (fault === 'gaiter') mesh.lathe('greasyIron', [0.02, collar, 0], gaiterOf(radius), 12, [1.03, 0.98]);
        });
    });
    context.addCircleCollider([x, z], radius + 0.3);
    if (seized) return;

    context.addBeat([x, collar, z], tempo);
    // Its shaft passes through the floor's plane while it is down: hidden in the collar, which is solid to look at.
    context.addEmitter('ram', [x, collar, z]);
};

/** A hydraulic ram hanging from the ceiling at `top` and reaching down to `[lowest, highest]` over the floor. */
export const addHangingRam = (
    context: ChunkContext,
    [x, z]: Vec2,
    { radius, top, heights: [lowest, highest], tempo }: { radius: number; top: number; heights: Vec2; tempo: Tempo },
): void => {
    const { mesh } = context;
    const stroke = highest - lowest;
    mesh.cylinder('machineGreen', [x, z], radius * 1.45, [highest + 0.5, top], { segments: 12 });
    context.withDetail(`hanging-ram:${x.toFixed(2)}:${z.toFixed(2)}`, () => {
        const { random } = context;
        const mouth = highest + 0.62;
        drawFlange(mesh, 'rustDeep', [x, mouth, z], [random.range(-0.06, 0.06), 1, 0], radius * 1.62, 7);
        const angle = random.range(0, turnRound);
        const out: Vec3 = [Math.cos(angle), -0.3, Math.sin(angle)];
        const flank: Vec3 = [x + out[0] * radius * 1.4, mouth + random.range(0.6, 1.4), z + out[2] * radius * 1.4];
        if (random.chance(0.5))
            drawTumour(mesh, 'sootyIron', flank, [radius * 0.6, radius, radius * 0.55], [out[0] * 0.3, 1, 0]);
        const loose: Vec3 = [flank[0], mouth, flank[2]];
        const long = random.range(0.7, 1.7);
        dangling(
            mesh,
            loose,
            long,
            () =>
                drawTornCable(
                    mesh,
                    [loose, [loose[0] + 0.1, mouth - long * 0.5, loose[2]], [loose[0], mouth - long, loose[2] + 0.08]],
                    0.035,
                ),
            'hawser',
        );
        const shaft = highest + stroke + 0.4;
        mesh.driven({ kind: 'labour', travel: [0, stroke, 0], ...tempo }, () => {
            mesh.cylinder('scoredSteel', [x, z], radius, [lowest + 0.2, shaft], { segments: 13, capped: false });
            // Its foot has worn crooked and lost half its lip.
            mesh.withFrame(
                { position: [x, z], turns: 0, pose: { pitch: random.range(-0.1, 0.1), roll: random.range(-0.1, 0.1) } },
                () => {
                    mesh.cylinder('sootyIron', [0, 0], radius * 1.22, [0, 0.26], { segments: 9 });
                    mesh.cylinder('oilSlick', [0.03, 0], radius * 0.7, [-0.07, 0], { segments: 8 });
                },
                lowest + 0.07,
            );
        });
    });
    context.addBeat([x, highest + 0.5, z], tempo);
};

/** A canopy of plate over an opening at `mouth` that is `lintel` high and `throat` to either side, looking `out` along x. */
const drawCanopy = (mesh: MeshBatcher, mouth: number, out: number, [lintel, throat]: Vec2): void => {
    const [eave, lip]: Vec3[] = [
        [mouth, lintel + 0.24, throat + 0.1],
        [mouth + out * 0.3, lintel + 0.06, throat + 0.16],
    ];
    const mirrored = ([x, y, z]: Vec3): Vec3 => [x, y, -z];
    drawPlate(mesh, 'rustDeep', [
        [mirrored(eave), eave],
        [mirrored(lip), lip],
    ]);
    for (const side of [-1, 1])
        mesh.triangle(
            'rustDeep',
            [
                [eave[0], eave[1], side * eave[2]],
                [lip[0], lip[1], side * lip[2]],
                [eave[0], lip[1], side * eave[2]],
            ],
            [0, 0, side],
        );
};

/**
 * What finishes the hood at one end of a line, a bare box of plate along x from its `back` to its `mouth`, `half` as wide
 * and `top` high: straps of angle iron round it, a canopy over its `throat` (how high that opens, and half how wide), a
 * hatch on its flank, and collars round a `flue` that thick.
 */
export const dressHood = (
    mesh: MeshBatcher,
    {
        back,
        mouth,
        half,
        top,
        throat: [lintel, throat],
        foot = 0,
        flue,
    }: { back: number; mouth: number; half: number; top: number; throat: Vec2; foot?: number; flue?: number },
): void =>
    mesh.withoutHolding(() => {
        const [long, out] = [Math.abs(back - mouth), Math.sign(mouth - back)];
        const proud = 0.025;
        for (const share of [0.12, 0.88]) {
            const x = back + (mouth - back) * share;
            for (const side of [-1, 1])
                mesh.box(
                    'sootyIron',
                    [x - 0.04, foot, side * half],
                    [x + 0.04, top, side * (half + proud)],
                    [side > 0 ? 'n' : 's', 'bottom'],
                );
            mesh.box('sootyIron', [x - 0.04, top, -half - proud], [x + 0.04, top + proud, half + proud], ['bottom']);
            if (mesh.showsFineParts)
                for (const height of [0.12, 0.37, 0.63, 0.88])
                    stud(mesh, 'wornSteel', [x, foot + (top - foot) * height, half + proud], 0.03);
        }
        drawCanopy(mesh, mouth, out, [lintel, throat]);
        const [middle, wide, sill] = [
            back + (mouth - back) * 0.5,
            Math.min(0.24, long * 0.2),
            foot + (top - foot) * 0.3,
        ];
        raisedFrame(mesh, 'sootyIron', [middle - wide, sill], [middle + wide, sill + 0.6], half, {
            width: 0.06,
            proud,
        });
        mesh.box(
            'wornSteel',
            [middle + wide - 0.09, sill + 0.24, half + proud],
            [middle + wide - 0.05, sill + 0.4, half + 0.06],
            ['n'],
        );
        if (flue)
            for (const [height, wider] of [
                [0.05, 0.09],
                [0.72, 0.035],
            ])
                mesh.cylinder('rustDeep', [middle, 0], flue + wider, [top + height - 0.05, top + height + 0.05], {
                    segments: 10,
                });
    });

/**
 * A line of billets glowing along a belt from one hood to the other, along x in its frame, `length` from end to end
 * and `height` up. Each end is shut in a hood, so where the billets come from is not seen.
 */
export const addBilletLine = (
    context: ChunkContext,
    placement: PropPlacement,
    { length, height = 1, count, rate }: { length: number; height?: number; count: number; rate: number },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh } = context;
        const half = length / 2;
        mesh.box('megaBelt', [-half, height - 0.12, -0.42], [half, height, 0.42]);
        for (const z of [-0.5, 0.5])
            mesh.box('sootyIron', [-half, height - 0.22, z - 0.06], [half, height + 0.1, z + 0.06]);
        for (let x = -half + 0.5; x < half; x += 1.6)
            for (const z of [-0.45, 0.45]) mesh.box('sootyIron', [x - 0.05, 0, z - 0.05], [x + 0.05, height, z + 0.05]);
        for (const end of [-1, 1]) {
            const [a, b] = [end * half, end * (half - 1.1)];
            mesh.box('worksPlate', [a, 0, -0.75], [b, height + 1.25, 0.75], ['bottom']);
            mesh.box('greasyIron', [b - end * 0.02, height - 0.1, -0.5], [b + end * 0.02, height + 0.75, 0.5]);
            mesh.cylinder('sootyIron', [end * (half - 0.55), 0], 0.24, [height + 1.25, height + 2.6], { segments: 10 });
            dressHood(mesh, {
                back: a,
                mouth: b,
                half: 0.75,
                top: height + 1.25,
                throat: [height + 0.75, 0.5],
                flue: 0.24,
            });
        }
        mesh.withoutHolding(() => {
            for (let x = -half + 1.3; x < half - 1.1; x += 0.8)
                mesh.tube('sootyIron', [x, height - 0.17, -0.44], [x, height - 0.17, 0.44], 0.05, 6);
        });
        context.addEmitter('conveyor', [0, height, 0]);
        const travel = length - 1.4;
        for (let billet = 0; billet < count; billet++)
            mesh.driven({ kind: 'convey', travel: [travel, 0, 0], rate, phase: billet / count }, () => {
                const x = -half + 0.7;
                mesh.box('moltenSteel', [x - 0.42, height, -0.16], [x + 0.42, height + 0.26, 0.16]);
            });
        const lamps = Math.max(1, Math.round(length / 5));
        for (let lamp = 0; lamp < lamps; lamp++)
            context.addLight([-half + ((lamp + 0.5) / lamps) * length, height + 0.9, 0], {
                color: 0xff8a2a,
                candela: 16,
                behavior: { kind: 'pulse', periodSeconds: 1 / (rate * count), minimum: 0.55 },
            });
        context.addBoxCollider({ x0: -half, z0: -0.78, x1: half, z1: 0.78 });
    });

/** The block a crane's hook hangs from, `at` its middle: two cheeks of plate, the sheaves turning its ropes between them, and its shank. */
const drawHookBlock = (mesh: MeshBatcher, [x, y, z]: Vec3): void => {
    const cheek: Vec2[] = [
        [-0.16, -0.3],
        [0.16, -0.3],
        [0.3, 0.02],
        [0.2, 0.28],
        [-0.2, 0.28],
        [-0.3, 0.02],
    ];
    mesh.withFrame(
        { position: [x, z], turns: 1 },
        () => {
            for (const side of [-1, 1]) mesh.extrudeSide('rustDeep', cheek, [side * 0.13 - 0.02, side * 0.13 + 0.02]);
            for (const across of [-0.16, 0.16])
                mesh.tube('greasyIron', [-0.11, 0.06, across], [0.11, 0.06, across], 0.17, 10, true);
            mesh.tube('greasyIron', [-0.19, 0.06, 0], [0.19, 0.06, 0], 0.05, 6, true);
            mesh.tube('greasyIron', [0, -0.42, 0], [0, -0.22, 0], 0.07, 6);
        },
        y,
    );
};

/** The ironwork of a crane: flanges and stiffeners to its girders, the wheels it runs on, and the drum its ropes wind round. */
const finishCrane = (mesh: MeshBatcher, half: number, height: number, load: number): void =>
    mesh.withoutHolding(() => {
        for (const z of [-0.6, 0.6]) {
            mesh.box('sootyIron', [-half, height + 0.04, z - 0.2], [half, height + 0.1, z + 0.2], ['w', 'e']);
            const out = Math.sign(z);
            for (let x = -half + 0.9; x < half - 0.5; x += 1.5)
                mesh.box(
                    'rustDeep',
                    [x - 0.02, height + 0.1, z + out * 0.13],
                    [x + 0.02, height + 0.8, z + out * 0.19],
                    ['top', 'bottom', out > 0 ? 'n' : 's'],
                );
        }
        for (const end of [-1, 1])
            for (const z of [-0.85, 0.85]) {
                const x = end * (half - 0.17);
                mesh.tube('greasyIron', [x - 0.06, height + 0.02, z], [x + 0.06, height + 0.02, z], 0.2, 12, true);
            }
        const drum = height + 1.3;
        mesh.tube('greasyIron', [load - 0.55, drum, 0], [load + 0.55, drum, 0], 0.3, 12, true);
        for (const x of [-0.55, 0.55])
            mesh.tube('rustDeep', [load + x - 0.03, drum, 0], [load + x + 0.03, drum, 0], 0.38, 12, true);
    });

/**
 * A crane on rails across the hall high overhead, along x in its frame: its girder crawls to and fro by `travel`
 * along z with a hook block, or a wreck hanging in chains, swaying under it. `span` is its reach, `height` its rails'.
 */
export const addGantryCrane = (
    context: ChunkContext,
    placement: PropPlacement,
    { span, height, travel, tempo }: { span: number; height: number; travel: number; tempo: Tempo },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const half = span / 2;
        const load = random.range(-half * 0.5, half * 0.5);
        context.addEmitter('hoist', [load, height, 0]);
        mesh.driven({ kind: 'slide', travel: [0, 0, travel], ...tempo }, () => {
            for (const z of [-0.6, 0.6]) {
                mesh.box('rustDeep', [-half, height + 0.1, z - 0.13], [half, height + 0.8, z + 0.13]);
                mesh.box('sootyIron', [-half, height + 0.8, z - 0.2], [half, height + 0.86, z + 0.2]);
            }
            for (const end of [-1, 1])
                mesh.box('sootyIron', [end * half, height, -1.1], [end * (half - 0.35), height + 0.5, 1.1]);
            mesh.box('machineGreen', [load - 0.7, height + 0.3, -0.85], [load + 0.7, height + 1.3, 0.85]);
            finishCrane(mesh, half, height, load);
            const low = height - 2.1;
            for (const x of [-0.16, 0.16])
                mesh.tube('greasyIron', [load + x, height + 0.4, 0], [load + x, low + 0.5, 0], 0.025, 4);
            mesh.weighing(mesh.furnitureBoxTriangles, () => drawHookBlock(mesh, [load, low + 0.28, 0]));
            mesh.torus('greasyIron', [load, low - 0.24, 0], 0.2, 0.055, {
                axis: 'z',
                arc: Math.PI * 1.5,
                turn: -Math.PI,
            });
        });
    });

/** The blade of a great fan `radius` across: narrow and steep at its root, broad and flatter at its tip. */
const fanBlade = (radius: number): BladeSection[] => [
    { reach: radius * 0.15, chord: radius * 0.24, pitch: 0.62 },
    { reach: radius * 0.58, chord: radius * 0.38, pitch: 0.44 },
    { reach: radius * 0.96, chord: radius * 0.42, pitch: 0.28 },
];

/** The casing a great fan turns in: a drum that flares at its mouth, bolted to the wall through a flange. */
const drawFanCasing = (mesh: MeshBatcher, hub: Hub, radius: number): void => {
    mesh.weighing(mesh.segments(20, 10) * 12, () =>
        drawRim(
            mesh,
            'sootyIron',
            hub,
            [
                [radius + 0.24, 0.05],
                [radius + 0.13, 0.05],
                [radius + 0.13, 0.5],
                [radius + 0.08, 0.5],
                [radius - 0.01, 0.38],
                [radius - 0.01, 0.02],
            ],
            20,
        ),
    );
    if (mesh.showsFineParts)
        mesh.withoutHolding(() => {
            for (let bolt = 0; bolt < 10; bolt++)
                stud(mesh, 'wornSteel', roundHub(hub, ((bolt + 0.5) / 10) * turnRound, radius + 0.185, 0.06), 0.039);
        });
};

/** A great fan facing +z in its housing, `radius` across, standing `center` up a wall: its blades turn before the dark. */
export const drawGreatFan = (mesh: MeshBatcher, [x, y]: Vec2, radius: number, tempo: Tempo): void => {
    const hub: Hub = { center: [x, y, 0], axis: 'z' };
    drawFanCasing(mesh, hub, radius);
    mesh.orientedBox('greasyIron', [x, y, 0.02], [radius * 1.96, radius * 1.96, 0.03], [0, 0, 0]);
    mesh.driven({ kind: 'turn', pivot: [x, y, 0], axis: [0, 0, 1], ...tempo }, () => {
        mesh.weighing(84, () => {
            for (let blade = 0; blade < 7; blade++)
                drawBlade(mesh, 'wornSteel', hub, (blade / 7) * turnRound, fanBlade(radius), { along: 0.22 });
        });
        mesh.weighing(48, () =>
            drawRim(
                mesh,
                'sootyIron',
                hub,
                [
                    [radius * 0.18, 0.08],
                    [radius * 0.18, 0.34],
                    [radius * 0.12, 0.43],
                    [0, 0.46],
                ],
                12,
            ),
        );
    });
    mesh.withoutHolding(() => {
        const [ring, wire] = [radius * 0.56, 0.035];
        drawRim(
            mesh,
            'sootyIron',
            hub,
            [
                [ring + wire, 0.48],
                [ring + wire, 0.52],
                [ring - wire, 0.52],
            ],
            16,
        );
    });
    for (const z of [-0.33, 0, 0.33])
        mesh.tube('sootyIron', [x - radius, y + z * radius, 0.5], [x + radius, y + z * radius, 0.5], 0.03, 5);
};
