import type { ChunkContext } from '../../construction/ChunkContext';
import { stud } from '../../construction/elements/fixings';
import { polar } from '../../construction/elements/organic';
import { openCeilingOverCircle } from '../../construction/elements/rotunda';
import { type BladeSection, drawBlade, type Hub, roundHub } from '../../construction/elements/turnedParts';
import { lerp } from '../../shared/math';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { claimClear } from './schoolKit';

const shaft = { radius: 6.6, foot: 4.6, fan: 9, top: 17 };
const blades = 7;
/** Turns a second: slow enough to follow one blade round. */
const rate = 0.06;

/** Pitched steeply at the hub, nearly flat at the tip, which is cut back at its corner. */
const bladeSections: readonly BladeSection[] = [
    { reach: 0.8, chord: 1.15, pitch: 0.74 },
    { reach: 1.6, chord: 1.75, pitch: 0.54 },
    { reach: 2.8, chord: 2.2, pitch: 0.38 },
    { reach: 4.4, chord: 2.45, pitch: 0.27 },
    { reach: shaft.radius - 0.5, chord: 2.5, pitch: 0.2 },
    { reach: shaft.radius - 0.32, chord: 2.2, pitch: 0.19 },
];

/** One blade of the fan at `angle`, seen from beneath: hollow plate on a tapering spar, ribs across it, and the shoe it is bolted by. */
const drawGreatBlade = ({ mesh }: ChunkContext, hub: Hub, angle: number): void =>
    mesh.weighing(8, () => {
        drawBlade(mesh, 'metalDark', hub, angle, bladeSections, { back: 'metalRust', camber: 0.09, strips: 4 });
        mesh.taperedTube(
            'metalDark',
            roundHub(hub, angle, 0.6, -0.02),
            roundHub(hub, angle, 5.2, 0.08),
            [0.2, 0.05],
            8,
        );
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        const beside = (reach: number, share: number): Vec3 => {
            const next = bladeSections.findIndex((section) => section.reach > reach);
            const [from, to] = [bladeSections[next - 1], bladeSections[next]];
            const t = (reach - from.reach) / (to.reach - from.reach);
            const [chord, pitch] = [lerp(from.chord, to.chord, t), lerp(from.pitch, to.pitch, t)];
            const [px, py, pz] = roundHub(hub, angle, reach);
            const [onwards, up] = [chord * share * Math.cos(pitch), chord * share * Math.sin(pitch)];
            return [px - sin * onwards, py + up + chord * 0.07 * (1 - 4 * share * share), pz + cos * onwards];
        };
        for (const reach of [1.9, 3.3, 4.8])
            for (const [from, to] of [
                [-0.46, 0],
                [0, 0.46],
            ])
                mesh.tube('metalDark', beside(reach, from), beside(reach, to), 0.035, 4);
        const [px, py, pz] = roundHub(hub, angle, 1.05, -0.03);
        mesh.orientedBox('metalDark', [px, py, pz], [0.7, 0.16, 0.5], [0, -angle, 0]);
        for (const [along, aside] of [
            [-0.2, -0.16],
            [0.2, -0.16],
            [-0.2, 0.16],
            [0.2, 0.16],
        ])
            stud(mesh, 'metalRust', [px + cos * along - sin * aside, py - 0.09, pz + sin * along + cos * aside], 0.08);
    });

/** The fan itself, as wide as the room: seven pitched blades on a hub, held by a cross of girders over it. */
const greatFan = (context: ChunkContext, centre: Vec2): void => {
    const { mesh, random } = context;
    const [x, z] = centre;
    const { fan, radius } = shaft;
    mesh.driven({ kind: 'turn', pivot: [x, fan, z], axis: [0, 1, 0], rate, phase: random.next() }, () => {
        mesh.lathe(
            'metalRust',
            [x, fan - 0.7, z],
            [
                [0, 0],
                [0.7, 0.12],
                [0.95, 0.45],
                [0.95, 1.1],
                [0, 1.1],
            ],
            20,
        );
        const hub: Hub = { center: [x, fan, z], axis: 'y' };
        for (let blade = 0; blade < blades; blade++) drawGreatBlade(context, hub, (blade / blades) * Math.PI * 2);
        mesh.withoutHolding(() => {
            for (let bolt = 0; bolt < 14; bolt++)
                stud(mesh, 'metalDark', roundHub(hub, (bolt / 14) * Math.PI * 2, 0.78, -0.42), 0.09);
        });
    });
    for (const [dx, dz] of [
        [1, 0],
        [0, 1],
    ])
        mesh.box(
            'metalDark',
            [x - dx * radius - 0.16 * dz, fan + 0.7, z - dz * radius - 0.16 * dx],
            [x + dx * radius + 0.16 * dz, fan + 1.15, z + dz * radius + 0.16 * dx],
        );
    mesh.cylinder('metalDark', centre, 0.55, [fan + 0.5, fan + 2.1], { segments: 14 });
};

/** The shaft's walls: rusted plate in rings, bolted hoops, a caged ladder that starts too high, and day at the top. */
const shaftWalls = (context: ChunkContext, centre: Vec2): void => {
    const { mesh, random } = context;
    const { radius, foot, top } = shaft;
    mesh.ring('metalRust', centre, radius, [foot, shaft.fan - 1.2], 'inward');
    mesh.ring('metalPaint', centre, radius, [shaft.fan - 1.2, top], 'inward');
    for (const height of [foot + 0.08, shaft.fan - 1.2, shaft.fan + 1.6, 13.6])
        mesh.torus('metalDark', [centre[0], height, centre[1]], radius - 0.06, 0.09);
    mesh.disc('sky', centre, [0, radius], top, 'down');
    const angle = random.range(0, Math.PI * 2);
    const rail = (turn: number, reach: number) => polar(centre, angle + turn, reach);
    const [a, b] = [rail(-0.04, radius - 0.2), rail(0.04, radius - 0.2)];
    for (const [px, pz] of [a, b]) mesh.tube('hazardYellow', [px, foot + 0.5, pz], [px, shaft.fan - 1, pz], 0.03, 5);
    for (let rung = foot + 0.7; rung < shaft.fan - 1; rung += 0.32)
        mesh.tube('hazardYellow', [a[0], rung, a[1]], [b[0], rung, b[1]], 0.018, 4);
};

/** A fat air duct standing in a corner and bending into the wall over the doors, its grille breathing at head height. */
const cornerDuct = (context: ChunkContext, centre: Vec2, angle: number): void => {
    const { mesh } = context;
    const position = polar(centre, angle, 8.9);
    if (!claimClear(context, rectAround(position, 0.75), 0.1)) return;

    mesh.cylinder('metalPaint', position, 0.7, [0, shaft.foot - 0.05], { segments: 18, capped: false });
    for (const height of [0.06, 1.5, 3, shaft.foot - 0.15])
        mesh.torus('metalDark', [position[0], height, position[1]], 0.71, 0.05);
    const [gx, gz] = polar(position, angle + Math.PI, 0.66);
    mesh.withFrame(
        { position: [gx, gz], turns: 0, pose: { yaw: Math.atan2(-Math.cos(angle), -Math.sin(angle)) } },
        () => {
            mesh.box('metalDark', [-0.4, 0.5, 0], [0.4, 1.3, 0.09], ['n']);
            for (let slat = 0; slat < 7; slat++)
                mesh.box('metalPaint', [-0.36, 0.56 + slat * 0.1, 0.09], [0.36, 0.6 + slat * 0.1, 0.12], ['n']);
        },
    );
    context.addCircleCollider(position, 0.72);
};

/**
 * The foot of the building's great air shaft: a low plant room open overhead into a round well of rusted plate,
 * a fan as wide as the room turning slowly in it, and the day far above breathing in and out as its blades pass.
 */
const greatFanShaft: Archetype = {
    zone: 'service',
    label: 'The great fan',
    weight: 1.6,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, mesh } = context;
        context.raiseCeiling(shaft.foot);
        context.fitsItsCeiling = true;
        const centre: Vec2 = [size / 2, size / 2];
        openCeilingOverCircle(context, shaft.radius, context.ceilingHeight);
        shaftWalls(context, centre);
        greatFan(context, centre);
        for (let quarter = 0; quarter < 4; quarter++)
            cornerDuct(context, centre, Math.PI / 4 + (quarter * Math.PI) / 2);
        // The grating under the shaft: hazard yellow round its rim, bars across the dark.
        mesh.disc('rubber', centre, [0, 3.2], 0.006);
        mesh.disc('hazardYellow', centre, [3.2, 3.42], 0.008);
        for (let bar = -12; bar <= 12; bar++) {
            const along = bar * 0.25;
            const half = Math.sqrt(3.2 * 3.2 - along * along);
            mesh.box(
                'chrome',
                [centre[0] + along - 0.02, 0.006, centre[1] - half],
                [centre[0] + along + 0.02, 0.014, centre[1] + half],
                ['bottom'],
            );
        }
        const breath = { kind: 'pulse', periodSeconds: 1 / (rate * blades), minimum: 0.45 } as const;
        context.addLight([centre[0], shaft.fan - 1.6, centre[1]], { color: 0xdfeaf2, candela: 34, behavior: breath });
        context.addLight([centre[0], 2.6, centre[1]], { color: 0xcfdde6, candela: 9, behavior: breath, fill: true });
    },
};

export const fanShaftArchetypes = { greatFanShaft } satisfies Record<string, Archetype>;
