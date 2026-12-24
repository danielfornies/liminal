import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { MeshBatcher } from '../MeshBatcher';
import { drawBar, drawBlock, type HeadFrame, headFrame } from './cubistFigures';
import { cross, type FigurePose, lerp3, minus, plus, skeletonOf, times, unit } from './figures';

/**
 * Robots as a cubist would have welded them from what a works threw out: a body seen from two sides at once, no
 * limb the length or the girth of its fellow, plates that miss each other, a head split down its middle with an
 * eye on either half at a height of its own. Somebody's idea of a person, by a machine that had only been told.
 */

/** How much taller than life they are welded. */
const drawnOut = 1.12;

/** What a robot is made of: its plates, the iron that shows between them, and the one eye still lit. */
export type RobotMetals = { plate: MaterialKey; iron: MaterialKey; eye: MaterialKey };

/** A joint between two bones: a drum on its side, six flats round it and a pin through it. */
const drawJoint = (mesh: MeshBatcher, iron: MaterialKey, [x, y, z]: Vec3, radius: number): void => {
    mesh.tube(iron, [x - radius * 0.9, y, z], [x + radius * 0.9, y, z], radius, 6, true);
    mesh.tube('wornSteel', [x - radius * 1.15, y, z], [x + radius * 1.15, y, z], radius * 0.38, 5, true);
};

/** A piston beside a bone: a sleeve, and a bright rod running out of it. */
const drawPiston = (mesh: MeshBatcher, iron: MaterialKey, from: Vec3, to: Vec3, girth: number): void => {
    mesh.tube(iron, from, lerp3(from, to, 0.55), girth, 6);
    mesh.tube('wornSteel', lerp3(from, to, 0.5), to, girth * 0.5, 5);
};

/** The legs: one a pillar plated like a boiler, the other two thin struts and a piston, on feet like pressing irons. */
const drawLeg = (mesh: MeshBatcher, { plate, iron }: RobotMetals, leg: readonly Vec3[], heavy: boolean): void => {
    const [hip, knee, ankle] = leg;
    const girth: Vec2 = heavy ? [0.115, 0.13] : [0.05, 0.055];
    const calf: Vec2 = heavy ? [0.15, 0.17] : [0.045, 0.05];
    drawBar(mesh, plate, hip, knee, [girth, times2(girth, 0.8)], heavy ? 1 : -1);
    drawBar(mesh, heavy ? plate : iron, knee, ankle, [times2(calf, 0.7), calf], heavy ? -1 : 1);
    drawJoint(mesh, iron, knee, heavy ? 0.1 : 0.075);
    if (!heavy) drawPiston(mesh, iron, plus(hip, [0.05, -0.06, -0.09]), plus(ankle, [0.04, 0.1, -0.08]), 0.028);
    const foot = heavy ? 0.13 : 0.085;
    const sole = (y: number, scale: number): Vec3[] => [
        [ankle[0] - foot * scale, y, ankle[2] - 0.1],
        [ankle[0] + foot * scale, y, ankle[2] - 0.1],
        [ankle[0] + foot * 0.8 * scale, y, ankle[2] + 0.24 * scale],
        [ankle[0] - foot * 0.5 * scale, y, ankle[2] + 0.29 * scale],
    ];
    drawBlock(mesh, plate, [sole(Math.max(0, ankle[1] - 0.09), 1), sole(ankle[1] + 0.03, 0.62)]);
};

const times2 = ([x, y]: Vec2, by: number): Vec2 => [x * by, y * by];

/** The trunk: a boiler front pushed off its back plate, ribs of iron in the gap, and pipes standing out of one shoulder. */
const drawTrunk = (mesh: MeshBatcher, { plate, iron }: RobotMetals, pelvis: Vec3, neck: Vec3, hand: number): void => {
    const section = (up: number, wide: number, front: number, back: number, skew: number): Vec3[] => {
        const [x, y, z] = lerp3(pelvis, neck, up);
        return [
            [x - wide * hand + skew, y, z + front * 0.55],
            [x + skew + 0.03 * hand, y + 0.02, z + front],
            [x + wide * hand + skew, y + 0.05, z + front * 0.4],
            [x + wide * 0.9 * hand + skew, y + 0.03, z - back],
            [x - wide * 0.8 * hand + skew, y, z - back],
        ];
    };
    drawBlock(mesh, iron, [section(-0.08, 0.14, 0.09, 0.1, 0), section(0.3, 0.09, 0.07, 0.07, 0.01)]);
    for (const up of [0.24, 0.34])
        drawBlock(mesh, plate, [section(up, 0.12, 0.1, 0.09, 0), section(up + 0.05, 0.13, 0.11, 0.1, 0)]);
    drawBlock(mesh, plate, [
        section(0.44, 0.13, 0.14, 0.09, 0.02 * hand),
        section(0.74, 0.25, 0.22, 0.12, 0.03 * hand),
        section(1, 0.21, 0.08, 0.12, 0),
    ]);
    // A second chest, seen from its side, welded across the first.
    const [x, y, z] = lerp3(pelvis, neck, 0.72);
    drawBlock(mesh, iron, [
        [
            [x - 0.24 * hand, y - 0.13, z + 0.1],
            [x - 0.06 * hand, y - 0.16, z + 0.25],
            [x - 0.05 * hand, y + 0.12, z + 0.2],
            [x - 0.27 * hand, y + 0.1, z + 0.04],
        ],
        [
            [x - 0.26 * hand, y - 0.1, z + 0.14],
            [x - 0.05 * hand, y - 0.13, z + 0.3],
            [x - 0.05 * hand, y + 0.07, z + 0.24],
            [x - 0.25 * hand, y + 0.07, z + 0.1],
        ],
    ]);
    for (const [index, reach] of [0.34, 0.22].entries()) {
        const at: Vec3 = [neck[0] + (0.13 + index * 0.08) * hand, neck[1] - 0.05, neck[2] - 0.13];
        mesh.tube(iron, at, plus(at, [0.02 * hand, reach, -0.03]), 0.035, 6);
        mesh.tube(
            plate,
            plus(at, [0.02 * hand, reach - 0.04, -0.03]),
            plus(at, [0.02 * hand, reach, -0.03]),
            0.046,
            6,
            true,
        );
    }
};

/** A claw of three hooked plates round a palm, big enough to have been a crane's. */
const drawClaw = (mesh: MeshBatcher, { plate, iron }: RobotMetals, wrist: Vec3, along: Vec3, size: number): void => {
    const side = unit(cross(Math.abs(along[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1], along));
    const front = cross(along, side);
    drawBar(mesh, iron, wrist, plus(wrist, times(along, size * 0.5)), [
        [size * 0.35, size * 0.35],
        [size * 0.5, size * 0.42],
    ]);
    for (let hook = 0; hook < 3; hook++) {
        const angle = (hook / 3) * Math.PI * 2 + 0.4;
        const out = plus(times(side, Math.cos(angle)), times(front, Math.sin(angle)));
        const at = (ahead: number, apart: number): Vec3 =>
            plus(wrist, plus(times(along, size * ahead), times(out, size * apart)));
        const [root, knuckle, tip] = [at(0.45, 0.4), at(0.95, 0.72), at(1.6, 0.2)];
        const wide = size * 0.17;
        drawBar(mesh, plate, root, knuckle, [
            [wide, wide],
            [wide * 1.1, wide * 0.8],
        ]);
        drawBar(mesh, plate, knuckle, tip, [
            [wide, wide * 0.8],
            [wide * 0.2, wide * 0.2],
        ]);
    }
};

/** The arms: one as thin as a crowbar ending in two tines, the other a crane's, with a claw at the end of it. */
const drawArm = (mesh: MeshBatcher, metals: RobotMetals, arm: readonly Vec3[], heavy: boolean): void => {
    const { plate, iron } = metals;
    const [shoulder, elbow, wrist] = arm;
    const along = unit(minus(wrist, elbow));
    const girth: Vec2 = heavy ? [0.1, 0.11] : [0.036, 0.04];
    drawJoint(mesh, iron, shoulder, heavy ? 0.115 : 0.07);
    drawBar(mesh, heavy ? iron : plate, shoulder, elbow, [girth, times2(girth, 0.75)]);
    drawJoint(mesh, iron, elbow, heavy ? 0.085 : 0.055);
    drawBar(mesh, plate, elbow, wrist, [times2(girth, 0.8), times2(girth, heavy ? 1.25 : 0.7)], -1);
    if (heavy) {
        drawPiston(mesh, iron, plus(shoulder, [0, 0.02, 0.11]), plus(elbow, [0, 0.02, 0.09]), 0.03);
        drawClaw(mesh, metals, wrist, along, 0.15);
        return;
    }
    for (const spread of [-0.035, 0.035]) {
        const root = plus(wrist, [spread, 0, 0]);
        drawBar(mesh, iron, root, plus(root, times(along, 0.2)), [
            [0.014, 0.018],
            [0.006, 0.007],
        ]);
    }
};

/**
 * The head, split down its middle: one half a box with a lamp for an eye, the other slid down past it and turned in
 * profile, a hooked plate for a nose and a grille where it might have spoken.
 */
const drawHead = (mesh: MeshBatcher, { plate, iron, eye }: RobotMetals, at: HeadFrame): void => {
    const slab = (x0: number, x1: number, y: number, front: number, back: number): Vec3[] => [
        at(x0, y, front * 0.85),
        at(x1, y, front),
        at(x1, y, -back),
        at(x0, y, -back * 0.8),
    ];
    drawBlock(mesh, plate, [
        slab(0.006, 0.12, -0.08, 0.1, 0.09),
        slab(0.006, 0.14, 0.1, 0.13, 0.12),
        slab(0.006, 0.09, 0.2, 0.06, 0.1),
    ]);
    drawBlock(mesh, iron, [
        slab(-0.1, -0.006, -0.17, 0.12, 0.05),
        slab(-0.125, -0.006, -0.02, 0.1, 0.11),
        slab(-0.09, -0.006, 0.12, 0.05, 0.09),
    ]);
    drawBlock(mesh, plate, [
        [at(-0.03, 0.06, 0.06), at(0.01, 0.06, 0.09), at(-0.01, 0.05, 0.13)],
        [at(-0.035, -0.05, 0.08), at(0.012, -0.045, 0.1), at(-0.012, -0.075, 0.22)],
        [at(-0.03, -0.09, 0.08), at(0.008, -0.09, 0.09), at(-0.01, -0.1, 0.12)],
    ]);
    const lens = (x: number, y: number, z: number, radius: number, stuff: MaterialKey, proud: number): void => {
        mesh.tube(iron, at(x, y, z), at(x, y, z + proud), radius, 8, true);
        mesh.tube(stuff, at(x, y, z + proud * 0.6), at(x, y, z + proud * 1.12), radius * 0.66, 8, true);
    };
    lens(0.072, 0.06, 0.1, 0.05, eye, 0.05);
    lens(-0.066, -0.035, 0.08, 0.028, 'greasyIron', 0.045);
    for (let bar = 0; bar < 4; bar++) {
        const x = -0.1 + bar * 0.024;
        mesh.tube('wornSteel', at(x, -0.15, 0.115), at(x, -0.09, 0.118), 0.006, 4);
    }
    mesh.tube(iron, at(0.1, 0.17, -0.02), at(0.13, 0.31, -0.05), 0.008, 4);
    mesh.tube(iron, at(-0.08, 0.1, -0.02), at(-0.13, 0.19, -0.03), 0.007, 4);
};

/**
 * A robot welded in planes in `pose`, a little over life size in its frame, its feet at the origin and facing +z.
 * `hand` turns it left for right. Under two thousand triangles, whatever its size.
 */
export const drawCubistRobot = (mesh: MeshBatcher, metals: RobotMetals, pose: FigurePose, hand: 1 | -1 = 1): void => {
    const flip = ([x, y, z]: Vec3): Vec3 => [x * hand, y, z];
    const body = skeletonOf(pose, drawnOut);
    const [pelvis, neck, head] = [body.pelvis, body.neck, body.head].map(flip);
    for (const [index, leg] of body.legs.entries()) drawLeg(mesh, metals, leg.map(flip), index === 0);
    drawTrunk(mesh, metals, pelvis, neck, hand);
    for (const [index, arm] of body.arms.entries()) drawArm(mesh, metals, arm.map(flip), index === 1);
    const crown = flip(body.crown);
    drawPiston(mesh, metals.iron, lerp3(neck, pelvis, 0.08), minus(head, times(unit(crown), 0.08)), 0.05);
    drawHead(mesh, metals, headFrame(head, crown, hand));
};
