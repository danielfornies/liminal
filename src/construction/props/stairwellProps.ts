import type { MaterialKey } from '../../materials/materialCatalog';
import { polar } from '../../shared/geometry';
import { rectAround } from '../../shared/rect';
import { onCircle } from '../../shared/vectors';
import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addFall } from '../elements/fallingWater';
import { addBulb } from '../elements/lighting';

/**
 * What stands or hangs in the well of a stair, going the whole way from its floor to its roof, each at the point of the
 * floor it is given.
 */

const pendulum = { reach: 1.15, tip: 0.14, ring: 1.75, pegs: 32 };

/** A brass bob on a wire from the roof, swinging over a ring of pegs behind a rail. It knocks one down now and then. */
export const addPegPendulum = (context: ChunkContext, [x, z]: Vec2): void => {
    const { mesh, random } = context;
    const pivot = context.ceilingHeight - 0.4;
    const line = random.range(0, Math.PI);
    const { reach, tip, ring, pegs } = pendulum;
    mesh.disc('deskOak', [x, z], [ring - 0.28, ring - 0.2], 0.008);
    for (let peg = 0; peg < pegs; peg++) {
        const angle = line + ((peg + 0.5) / pegs) * Math.PI * 2;
        const foot = polar([x, z], angle, reach - 0.04);
        const isDown = peg % (pegs / 2) < 5;
        const end = isDown ? polar(foot, angle + 0.4, 0.13) : foot;
        mesh.tube(
            'brass',
            [foot[0], isDown ? 0.02 : 0, foot[1]],
            [end[0], isDown ? 0.02 : 0.13, end[1]],
            0.012,
            6,
            true,
        );
    }
    mesh.torus('brass', [x, 0.92, z], ring, 0.028);
    for (let post = 0; post < 8; post++)
        mesh.cylinder('metalDark', polar([x, z], (post / 8) * Math.PI * 2, ring), 0.02, [0, 0.92], { segments: 8 });
    context.addCircleCollider([x, z], ring + 0.03, { top: 0.95 });
    mesh.driven(
        {
            kind: 'rock',
            pivot: [x, pivot, z],
            axis: [-Math.sin(line), 0, Math.cos(line)],
            angle: Math.asin(reach / (pivot - tip)),
            rate: 1 / (2 * Math.PI * Math.sqrt((pivot - tip) / 9.81)),
            phase: random.next(),
        },
        () => {
            mesh.sphere('brass', [x, tip + 0.36, z], 0.26, 18);
            mesh.cylinder('brass', [x, z], 0.01, [tip, tip + 0.13], { topRadius: 0.06, segments: 10 });
            mesh.tube('metalDark', [x, tip + 0.6, z], [x, pivot, z], 0.008, 4);
        },
    );
    mesh.cylinder('metalDark', [x, z], 0.16, [pivot, context.ceilingHeight], { segments: 12 });
};

/** A dart folded from a page, `length` long, its nose towards `heading` and `climb` radians up. */
const paperPlane = ({ mesh }: ChunkContext, at: Vec3, heading: number, climb: number, length: number): void => {
    const forward = onCircle(heading, Math.cos(climb), Math.sin(climb));
    const across: Vec3 = [-Math.sin(heading), 0, Math.cos(heading)];
    const point = (along: number, side: number, up: number): Vec3 => [
        at[0] + (forward[0] * along + across[0] * side) * length,
        at[1] + (forward[1] * along + up) * length,
        at[2] + (forward[2] * along + across[2] * side) * length,
    ];
    const nose = point(0.5, 0, 0);
    const keel = point(-0.5, 0, -0.16);
    for (const side of [-1, 1]) {
        const root = point(-0.5, side * 0.04, 0.02);
        const wing = point(-0.5, side * 0.36, 0.08);
        for (const [corners, normal] of [
            [
                [nose, root, wing],
                [0, 1, 0],
            ],
            [
                [nose, root, keel],
                [across[0] * side, 0, across[2] * side],
            ],
        ] as const satisfies readonly (readonly [[Vec3, Vec3, Vec3], Vec3])[]) {
            mesh.triangle('plasticWhite', [...corners], normal);
            mesh.triangle('plasticWhite', [...corners], [-normal[0], -normal[1], -normal[2]]);
        }
    }
};

/** Paper planes thrown from the bottom of the well, going round and up it in one flight, all stopped where they are. */
export const addStoppedPlanes = (context: ChunkContext, [x, z]: Vec2): void => {
    const { random } = context;
    const top = context.ceilingHeight - 0.9;
    const start = random.range(0, Math.PI * 2);
    for (let height = 1.9, step = 0; height < top; height += 0.16, step++) {
        const angle = start + step * 0.34;
        const at = polar([x, z], angle, 1.5 + Math.sin(step * 0.21) * 0.7 + random.range(-0.25, 0.25));
        if (context.isSolidWithin(rectAround(at, 0.35), [height - 0.4, height + 0.4])) continue;

        paperPlane(
            context,
            [at[0], height, at[1]],
            angle + Math.PI / 2,
            random.range(0.12, 0.4),
            random.range(0.38, 0.5),
        );
    }
};

/**
 * Water let fall the whole height of a well, from the mouth of a pipe in its roof into a round basin in its floor, with
 * one lamp behind it for the light to come through.
 */
export const addWaterDrop = (
    context: ChunkContext,
    [x, z]: Vec2,
    make: {
        pipe: MaterialKey;
        basin: MaterialKey;
        water: MaterialKey;
        surface: MaterialKey;
        half: number;
        color: number;
    },
): void => {
    const { mesh, ceilingHeight } = context;
    const { half, basin, pipe } = make;
    const rim = half * 2 + 0.5;
    const mouth = ceilingHeight - 0.9;
    mesh.cylinder(pipe, [x, z], half + 0.06, [mouth, ceilingHeight], { segments: 16, capped: false });
    mesh.torus(pipe, [x, mouth, z], half + 0.07, 0.045);
    mesh.lathe(
        basin,
        [x, 0, z],
        [
            [rim + 0.16, 0],
            [rim + 0.16, 0.34],
            [rim, 0.34],
            [rim, 0.05],
        ],
        32,
    );
    mesh.disc(make.surface, [x, z], [0, rim], 0.22);
    addFall(context, [x, mouth, z], half, 0.2, make.water);
    context.addCircleCollider([x, z], rim + 0.16);
    context.addEmitter('fountain', [x, 0.5, z]);
    context.addLight([x, 1.5, z], { color: make.color, candela: 13, behavior: steadyLight });
};

/** Telephone handsets let down from the roof on their cords, all of them at the height of an ear. */
export const addHandsets = (context: ChunkContext, [x, z]: Vec2): void => {
    const { mesh, random, ceilingHeight } = context;
    const count = 13;
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let each = 0; each < count; each++) {
        const at = polar([x, z], each * golden, 0.95 * Math.sqrt((each + 0.3) / count));
        const height = 1.42 + random.range(-0.03, 0.03);
        mesh.tube('rubber', [at[0], height + 0.24, at[1]], [at[0], ceilingHeight, at[1]], 0.009, 5);
        mesh.withFrame(
            { position: at, turns: 0, pose: { yaw: random.range(0, Math.PI * 2) } },
            () => {
                mesh.roundedBox('plasticBeige', [-0.022, 0, 0.012], [0.022, 0.24, 0.045], 0.012, 1);
                for (const end of [0.02, 0.22])
                    mesh.tube('plasticBeige', [0, end, 0.03], [0, end, -0.025], 0.032, 10, true);
            },
            height,
        );
    }
    context.addCircleCollider([x, z], 0.85);
};

/** One bulb on a flex let down the whole height of a well, to burn at the height of a knee. */
export const addLowBulb = (context: ChunkContext, [x, z]: Vec2): void => {
    addBulb(context, [x, 0.62, z], { cableTop: context.ceilingHeight, candela: 15 });
    context.addCircleCollider([x, z], 0.12);
};

/** A claw as wide as a car let down on its cable from the roof, open, over a ring marked on the floor. It turns slowly. */
export const addGreatClaw = (context: ChunkContext, [x, z]: Vec2): void => {
    const { mesh, random, ceilingHeight } = context;
    const hub = 4.1;
    mesh.disc('stripLight', [x, z], [1.5, 1.56], 0.01);
    mesh.driven({ kind: 'turn', pivot: [x, hub, z], axis: [0, 1, 0], rate: 1 / 24, phase: random.next() }, () => {
        mesh.tube('metalDark', [x, hub, z], [x, ceilingHeight, z], 0.035, 8);
        mesh.cylinder('chrome', [x, z], 0.42, [hub - 0.25, hub + 0.2], { segments: 20, topRadius: 0.2 });
        for (let prong = 0; prong < 3; prong++) {
            const angle = (prong / 3) * Math.PI * 2;
            const joint = (reach: number, height: number): Vec3 => {
                const [px, pz] = polar([x, z], angle, reach);
                return [px, height, pz];
            };
            const joints = [
                joint(0.3, hub - 0.1),
                joint(1.35, hub - 0.45),
                joint(1.3, hub - 1.35),
                joint(0.7, hub - 1.75),
            ];
            const girths = [0.09, 0.085, 0.065, 0.02];
            for (let part = 0; part < 3; part++)
                mesh.taperedTube('chrome', joints[part], joints[part + 1], [girths[part], girths[part + 1]], 10);
            for (const knuckle of joints.slice(1, 3)) mesh.sphere('plasticRed', knuckle, 0.12, 12);
        }
    });
    context.addLight([x, 2.6, z], { color: 0xffd9f2, candela: 14, behavior: steadyLight });
};

/** White balloons somebody let go of, gathered under the roof of a well, every string hanging down to the height of a hand. */
export const addLostBalloons = (context: ChunkContext, [x, z]: Vec2): void => {
    const { mesh, random, ceilingHeight } = context;
    const count = 34;
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let each = 0; each < count; each++) {
        const share = Math.sqrt((each + 0.5) / count);
        const [bx, bz] = polar([x, z], each * golden, share * 1.5);
        const y = ceilingHeight - 0.28 - (1 - share) * 0.9 * random.next();
        mesh.ellipsoid('plasticWhite', [bx, y, bz], [0.21, 0.27, 0.21], [0, 1, 0], 0, 12);
        const hand = polar([x, z], each * golden, share * 0.75);
        mesh.tube('plasticWhite', [bx, y - 0.27, bz], [hand[0], random.range(1.1, 1.5), hand[1]], 0.0035, 3);
    }
    context.addLight([x, ceilingHeight - 2.4, z], { color: 0xffe2c4, candela: 12, behavior: steadyLight });
};

/** Lamps in shades of one kind, hung one below another in a ring that winds down a well, every one of them lit. */
export const addLampSpiral = (context: ChunkContext, [x, z]: Vec2): void => {
    const { mesh, random, ceilingHeight } = context;
    const shade = random.pick(['brass', 'roomSetNavy', 'roomSetMustard'] as const);
    const count = Math.min(44, Math.floor((ceilingHeight - 2.8) / 0.22));
    for (let lamp = 0; lamp < count; lamp++) {
        const [lx, lz] = polar([x, z], lamp * 0.52, 1.25);
        const y = 2.2 + lamp * ((ceilingHeight - 2.8) / count);
        mesh.tube('rubber', [lx, y + 0.24, lz], [lx, ceilingHeight, lz], 0.004, 3);
        mesh.cylinder(shade, [lx, lz], 0.27, [y, y + 0.24], { topRadius: 0.07, segments: 16, capped: false });
        mesh.sphere('bulbWarm', [lx, y + 0.07, lz], 0.04, 8);
    }
    context.addLight([x, 2.6, z], { color: 0xffcf94, candela: 16, behavior: steadyLight });
};

/** A mirror ball taller than a person that has come down the well it hung in. Its wire is slack, and it is still turning. */
export const addFallenMirrorBall = (context: ChunkContext, [x, z]: Vec2): void => {
    const { mesh, random, ceilingHeight } = context;
    const radius = 1.05;
    mesh.driven({ kind: 'turn', pivot: [x, 0, z], axis: [0, 1, 0], rate: 1 / 40, phase: random.next() }, () =>
        mesh.sphere('clubMirrorBall', [x, radius, z], radius, 28),
    );
    const bends: Vec3[] = [
        [x, radius * 2, z],
        [x + 0.35, radius * 2 + 0.7, z + 0.1],
        [x - 0.15, radius * 2 + 1.7, z - 0.2],
        [x, ceilingHeight, z],
    ];
    for (let bend = 1; bend < bends.length; bend++) mesh.tube('metalDark', bends[bend - 1], bends[bend], 0.018, 6);
    context.addCircleCollider([x, z], radius);
    context.addLight([x + 1.5, 2.4, z + 1.2], {
        color: 0xc8d0ff,
        candela: 16,
        behavior: { kind: 'pulse', periodSeconds: 5, minimum: 0.55 },
    });
};

/** A crane's hook as tall as a child on a chain from the roof, swinging a little though nothing has moved it. */
export const addGreatHook = (context: ChunkContext, [x, z]: Vec2): void => {
    const { mesh, random, ceilingHeight } = context;
    const eye = 2.9;
    const line = random.range(0, Math.PI);
    mesh.driven(
        {
            kind: 'rock',
            pivot: [x, ceilingHeight, z],
            axis: [Math.cos(line), 0, Math.sin(line)],
            angle: 0.045,
            rate: 1 / (2 * Math.PI * Math.sqrt((ceilingHeight - eye) / 9.81)),
            phase: random.next(),
        },
        () => {
            for (let link = 0; eye + 0.2 + link * 0.27 < ceilingHeight; link++)
                mesh.torus('metalRust', [x, eye + 0.2 + link * 0.27, z], 0.16, 0.042, { axis: link % 2 ? 'x' : 'z' });
            mesh.cylinder('hazardYellow', [x, z], 0.24, [eye - 0.35, eye + 0.1], { segments: 14 });
            mesh.torus('metalDark', [x, eye - 0.78, z], 0.36, 0.1, {
                axis: 'z',
                arc: Math.PI * 1.4,
                turn: -Math.PI * 0.95,
            });
            mesh.sphere('beaconRed', [x, eye - 0.36, z], 0.07, 8);
        },
    );
    context.addLight([x, eye - 0.9, z], {
        color: 0xff5a3c,
        candela: 11,
        behavior: { kind: 'pulse', periodSeconds: 3.4, minimum: 0.25 },
    });
};
