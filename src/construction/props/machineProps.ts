import type { MaterialKey } from '../../materials/materialCatalog';
import { rodLength } from '../../shared/drives';
import { turnRound } from '../../shared/math';
import type { SeededRandom } from '../../shared/random';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';
import type { MeshBatcher } from '../MeshBatcher';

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
        mesh.box('hazardYellow', [-x - 0.02, 0.5, -z - 0.02], [x + 0.02, 0.62, z + 0.02], ['top', 'bottom']);
        for (const [cx, cz] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
        ]) {
            const at: Vec2 = [cx * (x - 0.32), cz * (z - 0.32)];
            mesh.cylinder('wornSteel', at, 0.2, [0.7, crown], { segments: 12, capped: false });
            mesh.cylinder('sootyIron', at, 0.31, [0.7, 1.05], { segments: 10 });
            mesh.cylinder('sootyIron', at, 0.31, [crown - 0.4, crown], { segments: 10 });
        }
        mesh.box('machineGreen', [-x, crown, -z], [x, height - 0.35, z]);
        mesh.box('sootyIron', [-x - 0.08, crown + 0.2, -z - 0.08], [x + 0.08, crown + 0.42, z + 0.08]);
        mesh.driven({ kind: 'slam', travel: [0, -travel, 0], ...tempo }, () => {
            const foot = crown - 0.95;
            mesh.box('machineGreen', [-x + 0.02, foot - 0.62, -z + 0.12], [x - 0.02, foot, z - 0.12]);
            mesh.box('hazardYellow', [-x + 0.01, foot - 0.62, -z + 0.11], [x - 0.01, foot - 0.45, z - 0.11]);
            mesh.box('greasyIron', [-x * 0.6, foot - 1.0, -z * 0.68], [x * 0.6, foot - 0.62, z * 0.68]);
            for (const at of [-0.5, 0.5])
                mesh.cylinder('wornSteel', [x * at, 0], 0.27, [foot, foot + travel + 0.6], { segments: 12 });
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
            mesh.cylinder('wornSteel', [-x - 0.1, side * z], 0.08, [1.4, 1.55], { segments: 8 });
        }
        context.addStriker('press', [0, bed + 0.4, 0], tempo);
        context.addBoxCollider({ x0: -x - 0.15, z0: -z - 0.05, x1: x + 0.05, z1: z + 0.05 });
    });
    return anchors;
};

/** A crank's two webs and its pin, turning about `pivot` on a shaft along x. Drawn with the pin straight up. */
const drawCrank = (mesh: MeshBatcher, [px, py]: Vec2, radius: number, tempo: Tempo): void =>
    mesh.driven({ kind: 'turn', pivot: [px, py, 0], axis: [1, 0, 0], ...tempo }, () => {
        for (const side of [-1, 1]) {
            const x = px + side * 0.2;
            mesh.box('sootyIron', [x - 0.07, py - radius * 0.95, -radius * 0.55], [x + 0.07, py, radius * 0.55]);
            mesh.box('sootyIron', [x - 0.07, py, -0.2], [x + 0.07, py + radius + 0.18, 0.2]);
        }
        mesh.tube('wornSteel', [px - 0.27, py + radius, 0], [px + 0.27, py + radius, 0], 0.11, 8, true);
    });

/** A spoked wheel standing across x at `x`, turning about `[x, y, 0]`. */
const drawFlywheel = (mesh: MeshBatcher, [x, y]: Vec2, radius: number, tempo: Tempo): void =>
    mesh.driven({ kind: 'turn', pivot: [x, y, 0], axis: [1, 0, 0], ...tempo }, () => {
        const rim = mesh.segments(26, 12);
        for (let piece = 0; piece < rim; piece++) {
            const angle = ((piece + 0.5) / rim) * turnRound;
            const long = 2 * (radius + 0.02) * Math.tan(Math.PI / rim);
            const at: Vec3 = [x, y + Math.cos(angle) * (radius - 0.14), Math.sin(angle) * (radius - 0.14)];
            mesh.orientedBox(piece % 13 ? 'rustDeep' : 'hazardYellow', at, [0.34, 0.28, long], [angle, 0, 0]);
        }
        for (let spoke = 0; spoke < 6; spoke++) {
            const angle = (spoke / 6) * turnRound;
            const tip: Vec3 = [x, y + Math.cos(angle) * (radius - 0.2), Math.sin(angle) * (radius - 0.2)];
            mesh.tube('sootyIron', [x, y, 0], tip, 0.085, 6);
        }
        mesh.tube('wornSteel', [x - 0.3, y, 0], [x + 0.3, y, 0], 0.3, 12, true);
    });

/** How much floor an engine of `cylinders` on cranks of `radius` takes: along its shaft (x), and across. */
export const engineFootprint = (cylinders: number, radius: number): Vec2 => [cylinders * 1.5 + 1.7, radius * 2 + 1.1];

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
            context.withDetail('engine-heads', () => boltCircle(mesh, [x, 0], bore, top + 0.16, 8));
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
            const long = tip - root;
            mesh.orientedBox(
                material,
                on(root + long / 2, at, middle),
                [long, pitch * 0.42, (z1 - z0) * 0.96],
                [0, 0, at],
            );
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
                mesh.tube('rustBright', [x - 0.13, y, z], [x + 0.13, y, z], radius, 16, true);
                for (let spoke = 0; spoke < 4; spoke++)
                    mesh.orientedBox('sootyIron', [x, y, z], [0.3, radius * 1.96, 0.1], [(spoke * Math.PI) / 4, 0, 0]);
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

/**
 * A ram standing in a collar in the floor: a cylinder `radius` thick that rises and sinks without end, its head
 * from nearly level with the collar up to `reach` over it. The collar stops anyone standing on it.
 */
export const addRam = (
    context: ChunkContext,
    [x, z]: Vec2,
    { radius, reach, tempo }: { radius: number; reach: number; tempo: Tempo },
): void => {
    const { mesh } = context;
    const collar = 0.8;
    mesh.cylinder('sootyIron', [x, z], radius + 0.28, [0, collar], { segments: 16 });
    mesh.cylinder('hazardYellow', [x, z], radius + 0.3, [collar - 0.24, collar - 0.08], {
        segments: 16,
        capped: false,
    });
    context.withDetail('ram-collars', () => boltCircle(mesh, [x, z], radius + 0.15, collar, 10));
    const middle = collar + 0.4 + reach / 2;
    mesh.driven({ kind: 'slide', travel: [0, reach / 2, 0], ...tempo }, () => {
        mesh.cylinder('wornSteel', [x, z], radius, [-reach / 2 + 0.2, middle - 0.35], { segments: 16, capped: false });
        mesh.cylinder('greasyIron', [x, z], radius + 0.09, [middle - 0.35, middle], { segments: 16 });
    });
    // Its shaft passes through the floor's plane while it is down: hidden in the collar, which is solid to look at.
    context.addEmitter('ram', [x, collar, z]);
    context.addCircleCollider([x, z], radius + 0.3);
};

/** A hydraulic ram hanging from the ceiling at `top` and reaching down to `[lowest, highest]` over the floor. */
export const addHangingRam = (
    context: ChunkContext,
    [x, z]: Vec2,
    { radius, top, heights: [lowest, highest], tempo }: { radius: number; top: number; heights: Vec2; tempo: Tempo },
): void => {
    const { mesh } = context;
    const stroke = highest - lowest;
    mesh.cylinder('machineGreen', [x, z], radius * 1.45, [highest + 0.5, top], { segments: 14 });
    mesh.cylinder('hazardYellow', [x, z], radius * 1.55, [highest + 0.5, highest + 0.75], { segments: 14 });
    mesh.driven({ kind: 'slide', travel: [0, stroke / 2, 0], ...tempo }, () => {
        const foot = lowest + stroke / 2;
        mesh.cylinder('wornSteel', [x, z], radius, [foot, highest + stroke + 0.4], { segments: 14 });
        mesh.cylinder('greasyIron', [x, z], radius * 1.3, [foot, foot + 0.3], { segments: 14 });
    });
};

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
        }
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
                mesh.box('hazardYellow', [-half, height + 0.1, z - 0.13], [half, height + 0.8, z + 0.13]);
                mesh.box('sootyIron', [-half, height + 0.8, z - 0.2], [half, height + 0.86, z + 0.2]);
            }
            for (const end of [-1, 1])
                mesh.box('sootyIron', [end * half, height, -1.1], [end * (half - 0.35), height + 0.5, 1.1]);
            mesh.box('machineGreen', [load - 0.7, height + 0.3, -0.85], [load + 0.7, height + 1.3, 0.85]);
            const low = height - 2.1;
            for (const x of [-0.16, 0.16])
                mesh.tube('greasyIron', [load + x, height + 0.4, 0], [load + x, low + 0.5, 0], 0.025, 4);
            mesh.box('hazardYellow', [load - 0.28, low, -0.14], [load + 0.28, low + 0.55, 0.14]);
            mesh.torus('greasyIron', [load, low - 0.24, 0], 0.2, 0.055, { axis: 'z', arc: Math.PI * 1.5 });
        });
    });

/** A great fan facing +z in its housing, `radius` across, standing `center` up a wall: its blades turn before the dark. */
export const drawGreatFan = (mesh: MeshBatcher, [x, y]: Vec2, radius: number, tempo: Tempo): void => {
    const rim = mesh.segments(20, 10);
    for (let piece = 0; piece < rim; piece++) {
        const angle = ((piece + 0.5) / rim) * turnRound;
        const long = 2 * (radius + 0.12) * Math.tan(Math.PI / rim);
        const at: Vec3 = [x + Math.cos(angle) * (radius + 0.06), y + Math.sin(angle) * (radius + 0.06), 0.25];
        mesh.orientedBox('sootyIron', at, [0.14, long, 0.5], [0, 0, angle]);
    }
    mesh.orientedBox('greasyIron', [x, y, 0.02], [radius * 1.96, radius * 1.96, 0.03], [0, 0, 0]);
    mesh.driven({ kind: 'turn', pivot: [x, y, 0], axis: [0, 0, 1], ...tempo }, () => {
        for (let blade = 0; blade < 7; blade++) {
            const angle = (blade / 7) * turnRound;
            const middle = radius * 0.55;
            mesh.orientedBox(
                'wornSteel',
                [x + Math.cos(angle) * middle, y + Math.sin(angle) * middle, 0.24],
                [radius * 0.82, radius * 0.3, 0.03],
                [0.55, 0, angle],
            );
        }
        mesh.tube('sootyIron', [x, y, 0.08], [x, y, 0.42], radius * 0.18, 12, true);
    });
    for (const z of [-0.33, 0, 0.33])
        mesh.tube('sootyIron', [x - radius, y + z * radius, 0.5], [x + radius, y + z * radius, 0.5], 0.03, 5);
};
