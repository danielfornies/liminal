import { Color, Vector3 } from 'three';
import { lockCutaway, lockHull, lockRoof, seaLockConfig, seaLockGauge, seaLockWarning } from '../../design/seaLock';
import { zones } from '../../design/zones';
import type { MaterialKey } from '../../materials/materialCatalog';
import { smoothstep } from '../../shared/math';
import { hash, SeededRandom, valueNoise } from '../../shared/random';
import type { QuarterTurns, Rect, Vec2, Vec3 } from '../../types/geometry';
import type { ZoneId } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';
import { addPropDoor, type PaintedDoorway } from '../elements/paintedDoors';
import type { MeshBatcher } from '../MeshBatcher';

/** The lock on the bed of the sea, and the same lock at the end of the walk it lets out onto (`design/seaLock.ts`). */

const { half, height, bend, doorway, wall, drum, drain, inlets } = seaLockConfig;
const [wide, deep] = half;
const outer = deep + wall;

/** The ribs its plates are riveted to: how far they stand in from them, and half how wide they are. */
const ribs = { deep: 0.07, half: 0.04 } as const;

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
    const section = lockHull(10);
    const across = (inset: number, side: number, z: number): Vec3[] =>
        section.map(([x, y], index) => {
            // Inwards from the wall is sideways, and round the bend towards its middle.
            const isBent = index > 0;
            const [dx, dy] = isBent ? [x - (wide - bend), y - (height - bend)] : [bend, 0];
            return [side * (x - (dx / bend) * inset), y - (dy / bend) * inset, z];
        });
    for (const side of [-1, 1])
        for (const [z0, z1] of [
            [-deep, -1.4],
            [-1.4, 0],
            [0, 1.4],
            [1.4, deep],
        ])
            mesh.strip(plate, across(0, side, z0), across(0, side, z1), [-side, -0.2, 0]);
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
    const crown = wide - bend;
    mesh.level(plate, { x0: -crown, x1: crown, z0: -deep, z1: deep }, height, 'down');
    for (const z of [-1.4, 0, 1.4]) {
        for (const side of [-1, 1]) {
            const [near, far] = [across(ribs.deep, side, z - ribs.half), across(ribs.deep, side, z + ribs.half)];
            mesh.strip(frame, near, far, [-side, -0.2, 0]);
            mesh.strip(frame, across(0, side, z - ribs.half), near, [0, 0, -1]);
            mesh.strip(frame, across(0, side, z + ribs.half), far, [0, 0, 1]);
        }
        mesh.box(frame, [-crown, height - ribs.deep, z - ribs.half], [crown, height, z + ribs.half], ['top', 'w', 'e']);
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

/** The dead glasses of the lights up the end wall that say how high the water stands (`rendering/sea/LockSigns.ts` lights them). */
const addGauge = ({ mesh }: ChunkContext): void => {
    const { x, from, count, apart } = seaLockGauge;
    const top = from + (count - 1) * apart;
    const face = -deep + 0.045;
    mesh.box(frame, [x - 0.1, from - 0.14, -deep], [x + 0.1, top + 0.14, face], ['n']);
    for (let light = 0; light < count; light++) {
        const y = from + light * apart;
        mesh.box('darkPaint', [x - 0.062, y - 0.05, face], [x + 0.062, y + 0.05, face + 0.006], ['n']);
        // Every other one has its mark, worn to nothing where hands have been.
        if (light % 2 === 1)
            mesh.box('plasticWhite', [x + 0.075, y - 0.004, face], [x + 0.095, y + 0.004, face + 0.002]);
    }
};

/** The glass and the cage of the lamp that turns while the lock works, over the middle of it. */
const addWarningLamp = ({ mesh }: ChunkContext): void => {
    const [x, y, z] = seaLockWarning.at;
    mesh.cylinder(frame, [x, z], 0.15, [height - 0.05, height], { segments: 16 });
    mesh.cylinder('greasyIron', [x, z], 0.12, [y + 0.055, height - 0.05], { segments: 16 });
    for (let bar = 0; bar < 4; bar++) {
        const turn = (bar / 4) * Math.PI * 2 + 0.4;
        const [dx, dz] = [Math.cos(turn), Math.sin(turn)];
        mesh.tube(frame, [x + dx * 0.13, y + 0.06, z + dz * 0.13], [x + dx * 0.1, y - 0.1, z + dz * 0.1], 0.005, 5);
    }
    mesh.torus(frame, [x, y - 0.1, z], 0.1, 0.006, { axis: 'y' });
};

/** The odds at each joint of what grows in a lock that a light shows in it, and that it forks there. */
const growth = { eyes: 0.03, forks: 0.07 } as const;

/** A point laid out flat on a surface put onto it, `lift` metres off it. */
type Onto = (at: Vec2, lift?: number) => Vec3;

/** One length of what grows in a lock: where on a surface it runs from and to, how thick it starts, and how often it forks. */
type Creeper = { from: Vec2; to: Vec2; thick: number; sprouts: number; onto: Onto };

/** The hull on one side, laid out flat: along z, and up the wall, round the bend and in along the ceiling. */
const ontoHull =
    (side: End): Onto =>
    ([z, up], lift = 0) => {
        const straight = height - bend;
        const angle = Math.min(Math.PI / 2, Math.max(0, (up - straight) / bend));
        const over = Math.max(0, up - straight - (bend * Math.PI) / 2);
        const reach = bend - lift;
        const x = wide - bend + Math.cos(angle) * reach - over;
        return [side * x, Math.min(up, straight) + Math.sin(angle) * reach, Math.max(-deep, Math.min(deep, z))];
    };

/** The drum's outside, laid out flat: along z, and round it from its foot on the side of -x. */
const ontoDrum: Onto = ([z, round], lift = 0) => {
    const angle = -Math.PI + 0.75 + round / drum.radius;
    const reach = drum.radius + lift;
    return [Math.sin(angle) * reach, drum.middle + Math.cos(angle) * reach, Math.max(-outer, Math.min(outer, z))];
};

/** Where a strand of it bends, and how thick it is there. */
type Joint = { at: Vec2; radius: number };

/** The angles round a strand its skin is drawn at: over the side of it that shows, and just into what it lies on. */
const skinAngles = [-0.3, 0.55, 1.2, Math.PI - 1.2, Math.PI - 0.55, Math.PI + 0.3];

/** The skin of one strand along its `joints`, closed to a blunt tip. */
const addSkin = (mesh: MeshBatcher, joints: readonly Joint[], onto: Onto): void => {
    const rings = joints.map(({ at, radius }, index) => {
        const middle = new Vector3(...onto(at));
        const out = new Vector3(...onto(at, 0.01)).sub(middle).normalize();
        const [before, after] = [joints[Math.max(0, index - 1)], joints[Math.min(joints.length - 1, index + 1)]];
        const ahead = new Vector3(...onto(after.at)).sub(new Vector3(...onto(before.at)));
        const across = ahead.cross(out).normalize();
        return skinAngles.map((angle) => {
            const normal = across.clone().multiplyScalar(Math.cos(angle)).addScaledVector(out, Math.sin(angle));
            return { normal: normal.toArray(), at: normal.clone().multiplyScalar(radius).add(middle).toArray() };
        });
    });
    const last = joints[joints.length - 1];
    const before = joints[joints.length - 2];
    const beyond = last.radius / Math.max(0.01, Math.hypot(last.at[0] - before.at[0], last.at[1] - before.at[1]));
    const tip = onto([
        last.at[0] + (last.at[0] - before.at[0]) * beyond,
        last.at[1] + (last.at[1] - before.at[1]) * beyond,
    ]);
    for (const [index, ring] of rings.entries()) {
        const next = rings[index + 1] ?? ring.map(({ normal }) => ({ normal, at: tip }));
        for (let facet = 0; facet < ring.length - 1; facet++) {
            const [a, b, c, d] = [ring[facet], ring[facet + 1], next[facet + 1], next[facet]];
            mesh.smoothQuad('blackGrowth', [a.at, b.at, c.at, d.at], [a.normal, b.normal, c.normal, d.normal]);
        }
    }
};

/**
 * What has come up through the drains of these locks and taken hold of them: black, wet and still, thick as a wrist where
 * it starts, with a cold point of light here and there in it. It `creeps` from foot to foot, from the thick of it to its
 * tips, over whatever `onto` lays it on.
 */
const addGrowth = (mesh: MeshBatcher, random: SeededRandom, { from, to, thick, sprouts, onto }: Creeper): void => {
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    const long = Math.hypot(dx, dy);
    const steps = Math.max(5, Math.round(long / Math.max(0.06, thick * 1.8)));
    const joints: Joint[] = [{ at: from, radius: thick }];
    let [aside, drift] = [0, 0];
    for (let step = 1; step <= steps; step++) {
        const along = step / steps;
        drift = drift * 0.86 + random.range(-0.016, 0.016);
        aside += drift;
        const at: Vec2 = [from[0] + dx * along - (dy / long) * aside, from[1] + dy * along + (dx / long) * aside];
        // It is never one thickness for long, as something is that has oozed.
        const radius = thick * (1 - along * 0.92) ** 0.5 * random.range(0.78, 1.22);
        joints.push({ at, radius });
        if (along < 0.6 && random.chance(growth.eyes)) {
            const eye = radius * 0.34 + 0.004;
            // Two rhythms between them all, since each is a draw of its own.
            const animation = { kind: 'pulse', periodSeconds: random.pick([5.5, 7]), minimum: 0.2 } as const;
            const shown = onto(at, radius * 0.9);
            mesh.ellipsoid({ material: 'abyssGlow', animation }, shown, [eye, eye, eye], [0, 1, 0], 0, 7);
        }
        if (sprouts > 0 && along < 0.8 && random.chance(growth.forks)) {
            const turn = Math.atan2(dy, dx) + random.pick([-1, 1]) * random.range(0.16, 0.42);
            const reach = long * (1 - along) * random.range(0.45, 0.85) + 0.1;
            addGrowth(mesh, random, {
                from: at,
                to: [at[0] + Math.cos(turn) * reach, at[1] + Math.sin(turn) * reach],
                thick: radius * 0.8,
                sprouts: sprouts - 1,
                onto,
            });
        }
    }
    addSkin(mesh, joints, onto);
};

/** A caged lamp under the ceiling at `z`, burning cold and not very bright. */
const addLamp = (context: ChunkContext, [x, z]: Vec2): void => {
    const { mesh } = context;
    const y = height - 0.03;
    mesh.cylinder(frame, [x, z], 0.13, [y - 0.03, y + 0.03], { segments: 14 });
    addGlow(context, 'stripLight', { lightPosition: [x, y - 0.32, z], candela: 3.4 }, (slot) =>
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
        mesh.tube(frame, [x + inward * 0.09, y, z], [x + inward * 0.14, y, z], 0.13, 14, true);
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

/** What grows inside the chamber, the same in every one of them: out of the drain, into a corner, and up and over from there. */
const addGrowthWithin = ({ mesh }: ChunkContext): void => {
    const random = new SeededRandom(hash('lock growth'));
    const onFloor: Onto = ([x, z], lift = 0) => [x, 0.012 + lift * 0.4, z];
    const onEnd: Onto = ([x, y], lift = 0) => [Math.max(-wide, x), Math.max(0, y), -deep + lift];
    const [x, z] = drain.at;
    addGrowth(mesh, random, { from: [x, z], to: [-wide + 0.05, -deep + 0.1], thick: 0.03, sprouts: 1, onto: onFloor });
    // Many strands of it side by side, run together into one mass at the foot of the corner.
    for (let strand = 0; strand < 7; strand++) {
        const foot = -deep + 0.04 + strand * 0.07;
        const to: Vec2 = [
            foot + strand * 0.13 + random.range(-0.1, 0.1),
            3.1 - strand * 0.36 + random.range(-0.3, 0.3),
        ];
        addGrowth(mesh, random, { from: [foot, 0], to, thick: 0.062 - strand * 0.005, sprouts: 1, onto: ontoHull(-1) });
    }
    // The corner itself is swollen with it.
    for (let swelling = 0; swelling < 34; swelling++) {
        const up = random.range(0, 1) ** 1.6 * 0.6;
        const size = (1 - up) * random.range(0.05, 0.11);
        const at: Vec3 = [-wide + random.range(0, 0.2) * (1 - up), up, -deep + random.range(0, 0.28) * (1 - up)];
        mesh.ellipsoid('blackGrowth', at, [size, size * random.range(1.1, 1.8), size], [0, 1, 0], 0, 12);
    }
    for (let strand = 0; strand < 4; strand++) {
        const foot = -wide + 0.03 + strand * 0.07;
        const to: Vec2 = [foot + strand * 0.1, 2.2 - strand * 0.5 + random.range(-0.2, 0.2)];
        addGrowth(mesh, random, { from: [foot, 0], to, thick: 0.055 - strand * 0.007, sprouts: 1, onto: onEnd });
    }
};

/** The same thing on the outside of the drum, thicker, up out of the bed where the bank leaves it bare and over the top of it. */
const addGrowthOver = ({ mesh, random }: ChunkContext): void => {
    const thickest = random.range(0.2, outer - 1);
    for (let swelling = 0; swelling < 12; swelling++) {
        const up = random.range(0, 1) ** 1.5 * 2.6;
        const size = (1 - up / 3.6) * random.range(0.16, 0.34);
        const at = ontoDrum([thickest + random.range(-0.8, 0.8), up], -size * 0.35);
        mesh.ellipsoid('blackGrowth', at, [size, size, size * random.range(1, 1.6)], [0, 1, 0], 0, 12);
    }
    for (let strand = random.integer(8, 11); strand > 0; strand--) {
        const from: Vec2 = [thickest + random.range(-0.7, 0.7), 0];
        const to: Vec2 = [from[0] + random.range(-1.3, 1.3), random.range(2, 6.2)];
        addGrowth(mesh, random, { from, to, thick: random.range(0.07, 0.15), sprouts: 1, onto: ontoDrum });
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

/**
 * A line laid up the slope for whoever has to find the lock in the murk: an iron stake at each of `stakes`, those that stand
 * in the chunk, with a small lamp on it in the colour of the place the lock lets out into, and a rope from one to the next.
 */
export const addGuideLights = (context: ChunkContext, stakes: readonly Vec2[], into?: ZoneId): void => {
    const { mesh, random, size } = context;
    const color = new Color(into ? zones[into].mapColor : '#ffc47a').getHex();
    const eyes = stakes
        .filter((stake) => Math.min(...stake) > 0.3 && Math.max(...stake) < size - 0.3)
        .map((stake): Vec3 => {
            const foot = context.groundHeight(stake);
            const lean: Vec2 = [random.range(-0.07, 0.07), random.range(-0.07, 0.07)];
            const eye: Vec3 = [stake[0] + lean[0], foot + 0.78, stake[1] + lean[1]];
            mesh.tube('seaRust', [stake[0], foot - 0.2, stake[1]], eye, 0.022, 7);
            const lamp: Vec3 = [eye[0], eye[1] + 0.09, eye[2]];
            addGlow(
                context,
                'lanternGlow',
                {
                    lightPosition: [lamp[0], lamp[1] + 0.12, lamp[2]],
                    candela: 2.6,
                    behavior: { kind: 'cycle', periodSeconds: 60, colors: [color] },
                },
                (slot) => mesh.ellipsoid(slot, lamp, [0.045, 0.06, 0.045], [0, 1, 0], 0, 9),
            );
            mesh.cylinder('seaRust', [lamp[0], lamp[2]], 0.06, [lamp[1] + 0.055, lamp[1] + 0.085], { segments: 9 });
            return eye;
        });
    for (const [index, to] of eyes.slice(1).entries()) {
        const from = eyes[index];
        const hung = (t: number): Vec3 => [
            from[0] + (to[0] - from[0]) * t,
            from[1] + (to[1] - from[1]) * t - 0.08 - Math.sin(Math.PI * t) * 0.24,
            from[2] + (to[2] - from[2]) * t,
        ];
        for (let part = 0; part < 7; part++) mesh.tube('kelpDark', hung(part / 7), hung((part + 1) / 7), 0.012, 5);
    }
};

/** A bullseye lamp let into each of the drum's sides, by the end that stands clear of the bed, small and yellow in the murk. */
const addBullseyes = ({ mesh }: ChunkContext): void => {
    for (const side of [-1, 1]) {
        const out = (reach: number): Vec3 => [side * reach, drum.middle, 1.7];
        mesh.tube('seaRust', out(drum.radius - 0.05), out(drum.radius + 0.09), 0.17, 16, true);
        mesh.tube('lanternGlow', out(drum.radius + 0.08), out(drum.radius + 0.1), 0.115, 14, true);
    }
};

/** What stops a body: the walls of the drum, and its ends either side of their doorways. */
const addColliders = (context: ChunkContext, end: LockEnd): void => {
    // Lamps are shut in by walls in plan alone, whatever roof is over them, and out in the open water their glow would
    // stand over the drum in columns. There its walls stop a body and no light.
    const stop = (rect: Rect) =>
        end === 'sea' ? context.addBoxCollider(rect, { bottom: -1, top: 2.6 }) : context.addWallCollider(rect);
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

/**
 * The bank over the lock at the bottom of the sea, for whoever walks over it, and the ground cut away where it would lie in the
 * chamber. What stops a body under the top of each part is as wide and as high as the floor on it, so nobody ever sinks through
 * into the lock.
 */
const addRoof = (context: ChunkContext): void => {
    const { half: across, bottom, parts } = lockRoof;
    for (const { from, to, top } of parts) {
        const rect = { x0: -across, x1: across, z0: from, z1: to };
        context.addBoxCollider(rect, { bottom, top });
        context.addFloorRegion(rect, top);
    }
    const { half: cut, from, to } = lockCutaway;
    context.floorHoles.push(context.mesh.toChunkRect({ x0: -cut, x1: cut, z0: from, z1: to }));
};

/** How the rock round the dry end of a lock is cut, in metres: how far it stands proud and hollow, and how near the drum it comes. */
const rockRound = { along: -1.95, proud: 0.38, rough: 0.12, rim: drum.radius - 0.06, rings: 8, spokes: 56 } as const;

/**
 * What the dry end of a lock is let into, with nothing of it showing but its door: a face over `x` and `y`, both from the middle
 * of the lock's floor, and the iron collar where the drum comes out of it. It is rough rock, or a flat wall of `cast` where the
 * room under it was built.
 */
export const addRockRound = (
    context: ChunkContext,
    { position, turns, elevation }: { position: Vec2; turns: QuarterTurns; elevation: number },
    { x: [x0, x1], y: [y0, y1], cast }: { x: Vec2; y: Vec2; cast?: MaterialKey },
): void =>
    context.withFrame({ position, turns, elevation, decay: 'whole' }, () => {
        const { mesh } = context;
        const { along, rim, rings, spokes } = rockRound;
        const { proud, rough } = cast ? { proud: 0, rough: 0 } : rockRound;
        const { middle } = drum;
        const seed = hash('lock rock', context.info.worldSeed);
        const faceAt = ([x, y]: Vec2): number => {
            const eased = smoothstep(rim, rim + 0.7, Math.hypot(x, y - middle));
            return (
                along -
                eased * (valueNoise(x * 0.8, y * 0.8, seed) * proud + valueNoise(x * 2.6, y * 2.6, seed + 1) * rough)
            );
        };
        const normalAt = ([x, y]: Vec2): Vec3 => {
            const step = 0.06;
            const [dx, dy] = [
                (faceAt([x + step, y]) - faceAt([x - step, y])) / (step * 2),
                (faceAt([x, y + step]) - faceAt([x, y - step])) / (step * 2),
            ];
            const long = Math.hypot(dx, dy, 1);
            return [dx / long, dy / long, -1 / long];
        };
        const cornerAngles = [x0, x1].flatMap((x) => [y0, y1].map((y) => Math.atan2(y - middle, x)));
        const angles = [
            ...Array.from({ length: spokes }, (_, spoke) => (spoke / spokes) * Math.PI * 2 - Math.PI + 0.01),
            ...cornerAngles,
        ].sort((a, b) => a - b);
        const spokeAt = (angle: number): Vec2[] => {
            const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
            const reach = Math.min(
                Math.abs(dx) < 1e-6 ? Number.POSITIVE_INFINITY : (dx > 0 ? x1 : x0) / dx,
                Math.abs(dy) < 1e-6 ? Number.POSITIVE_INFINITY : ((dy > 0 ? y1 : y0) - middle) / dy,
            );
            return Array.from({ length: rings + 1 }, (_, ring): Vec2 => {
                const out = rim + (reach - rim) * (ring / rings) ** 1.3;
                return [dx * out, middle + dy * out];
            });
        };
        const lines = angles.map(spokeAt);
        const point = (at: Vec2): Vec3 => [at[0], at[1], faceAt(at)];
        for (const [index, line] of lines.entries()) {
            const next = lines[(index + 1) % lines.length];
            for (let ring = 0; ring < rings; ring++) {
                const [a, b, c, d] = [line[ring], line[ring + 1], next[ring + 1], next[ring]];
                for (const corners of [
                    [a, b, c],
                    [a, c, d],
                ] as const)
                    mesh.smoothTriangle(
                        cast ?? 'abyssRock',
                        [point(corners[0]), point(corners[1]), point(corners[2])],
                        [normalAt(corners[0]), normalAt(corners[1]), normalAt(corners[2])],
                        [0, 0, -1],
                    );
            }
        }
        mesh.torus(frame, [0, middle, along - 0.03], drum.radius + 0.05, 0.1, { axis: 'z' });
    });

/** How much room the lock takes up, along x and z, its doors standing open. */
export const lockSize: Vec2 = [drum.radius * 2, outer * 2];

/**
 * Sets a lock down with its middle at `position`, its way out to sea `turns` quarter turns from +z. Inside, both ends are
 * alike to the last bolt. At the sea's its door out stands open, and the other never opens and lies buried under the bed; at the
 * dry one it is the other way about. `into` is the kind of place it lets out into.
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
        addGauge(context);
        addWarningLamp(context);
        addGrowthWithin(context);
        for (const z of [1.05, -1.25]) addLamp(context, [0, z]);
        addColliders(context, end);
        const doors = {
            sea: hangLockDoor(context, 1, { stands: end === 'sea' ? 1.75 : 0, sealed: end === 'land' }),
            land: hangLockDoor(context, -1, { stands: end === 'land' ? 1.75 : 0, sealed: end === 'sea' }),
        };
        context.addRefuge({ x0: -wide, x1: wide, z0: -outer, z1: outer }, height, doors[end]);
        context.setLock({ end, middle: [0, 0, 0], turns, doors });
        if (end === 'sea') {
            addRoof(context);
            addBeacon(context, into);
            addBullseyes(context);
            addGrowthOver(context);
        }
    });
