import type { ChunkContext } from '../../construction/ChunkContext';
import { addGlow } from '../../construction/elements/lighting';
import { arcPath } from '../../construction/elements/organic';
import { edgeOpeningTop } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { distanceBetween, headingTo, polar } from '../../shared/geometry';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import type { Archetype } from './archetype';
import { type AxisFrame, axisFrame, preferredAxis } from './recipes';
import { claimClear } from './schoolKit';

const neons = ['neonPink', 'neonCyan', 'neonAmber', 'neonGreen', 'neonViolet'] as const;
const blinking = (phase: number, periodSeconds = 1.6): LightBehavior => ({
    kind: 'blink',
    periodSeconds,
    duty: 0.6,
    phase,
});

/** A pop bumper as tall as a table: a skirt, a ring that lights when something would have hit it, a starred cap. */
const bumper = (context: ChunkContext, position: Vec2, look: MaterialKey, phase: number): void => {
    const { mesh } = context;
    const [x, z] = position;
    mesh.lathe(
        'plasticWhite',
        [x, 0, z],
        [
            [1.05, 0],
            [1.02, 0.1],
            [0.62, 0.22],
            [0.58, 0.82],
        ],
        24,
    );
    mesh.torus('chrome', [x, 0.5, z], 0.86, 0.045);
    addGlow(context, look, { behavior: blinking(phase), lightPosition: [x, 1.7, z], candela: 4 }, (slot) => {
        mesh.cylinder(slot, position, 0.72, [0.82, 0.95], { segments: 24, capped: false });
        mesh.disc(slot, position, [0.66, 0.8], 1.155);
    });
    mesh.cylinder('plasticWhite', position, 1, [0.95, 1.15], { segments: 24, topRadius: 0.94 });
    const points = 10;
    const star = Array.from(
        { length: points },
        (_, point): Vec2 => polar(position, (point / points) * Math.PI * 2, point % 2 ? 0.26 : 0.58),
    );
    mesh.polygon('paintRed', star, 1.16);
    context.addCircleCollider(position, 0.95, { top: 1.15 });
};

/** A tapering paddle lying from its round pivot at `from` to its narrow end at `to`, a rubber band round it. */
const flipper = (context: ChunkContext, from: Vec2, to: Vec2): void => {
    const { mesh } = context;
    const heading = headingTo(from, to);
    const outline = (fat: number): Vec2[] => [
        ...arcPath(from, 0.42 + fat, heading + Math.PI / 2, heading + Math.PI * 1.5, 8),
        ...arcPath(to, 0.2 + fat, heading - Math.PI / 2, heading + Math.PI / 2, 6),
    ];
    mesh.prism('plasticWhite', outline(0), [0.12, 0.62], { hidden: ['bottom'], smooth: true });
    mesh.prism('paintRed', outline(0.05), [0.24, 0.48], { smooth: true });
    mesh.cylinder('chrome', from, 0.16, [0.62, 0.7], { segments: 12 });
    context.addPolygonCollider(outline(0.05), { top: 0.62 });
};

/** A three-sided slingshot: a lit plastic on posts, a rubber stretched round them. */
const slingshot = (context: ChunkContext, corners: readonly Vec2[], look: MaterialKey, phase: number): void => {
    const { mesh } = context;
    for (const [index, corner] of corners.entries()) {
        const next = corners[(index + 1) % corners.length];
        mesh.cylinder('chrome', corner, 0.09, [0, 0.66], { segments: 10 });
        mesh.tube('rubber', [corner[0], 0.36, corner[1]], [next[0], 0.36, next[1]], 0.06, 6);
    }
    addGlow(context, look, { behavior: blinking(phase, 2.2) }, (slot) => mesh.prism(slot, corners, [0.5, 0.56]));
    mesh.prism('plasticWhite', corners, [0.56, 0.6], { hidden: ['bottom'] });
    context.addPolygonCollider(corners, { top: 0.6 });
};

/** A wire ramp carrying the ball overhead: two chrome rails on hoops from one side of the table to the other. */
const wireRamp = (context: ChunkContext, frame: AxisFrame): void => {
    const { mesh, size } = context;
    const steps = 16;
    const at = (step: number): { middle: Vec2; height: number } => {
        const t = step / steps;
        const angle = Math.PI * (0.06 + 0.88 * t);
        return {
            middle: frame.point(4.6 + Math.sin(angle) * 5.6, size / 2 + Math.cos(angle) * 6),
            height: 4.1 - t * 1.2,
        };
    };
    for (let step = 0; step < steps; step++) {
        const [a, b] = [at(step), at(step + 1)];
        const length = distanceBetween(a.middle, b.middle);
        const [nx, nz] = [-(b.middle[1] - a.middle[1]) / length, (b.middle[0] - a.middle[0]) / length];
        for (const [sideways, lift] of [
            [-0.34, 0],
            [0.34, 0],
            [-0.5, 0.42],
            [0.5, 0.42],
        ]) {
            const point = ({ middle, height }: typeof a): Vec3 => [
                middle[0] + nx * sideways,
                height + lift,
                middle[1] + nz * sideways,
            ];
            mesh.tube('chrome', point(a), point(b), 0.04, 6);
        }
        if (step % 4 === 0)
            mesh.tube(
                'chrome',
                [a.middle[0], a.height, a.middle[1]],
                [a.middle[0], context.ceilingHeight, a.middle[1]],
                0.02,
                5,
            );
    }
};

/** Which bars of a seven-bar figure are lit: top, upper right, lower right, bottom, lower left, upper left, middle. */
const figures = [
    '1111110',
    '0110000',
    '1101101',
    '1111001',
    '0110011',
    '1011011',
    '1011111',
    '1110000',
    '1111111',
    '1111011',
];

/** The back glass over the head of the table: its score in figures a metre high, stuck, and lamps running round it. */
const scoreboard = (context: ChunkContext, frame: AxisFrame, bottom: number): void => {
    const { mesh, random, size } = context;
    context.withFrame({ position: frame.point(0.16, size / 2), turns: frame.facingAlong(1), elevation: bottom }, () => {
        const [half, height] = [6.4, 2.3];
        mesh.box('darkPaint', [-half, 0, 0], [half, height, 0.34], ['n']);
        for (const y of [0, height - 0.08]) mesh.box('chrome', [-half, y, 0.3], [half, y + 0.08, 0.4], ['n']);
        const bar = (x: number, y: number, wide: number, tall: number) =>
            mesh.box('neonAmber', [x, y, 0.34], [x + wide, y + tall, 0.36], ['n']);
        for (let place = 0; place < 7; place++) {
            const x = -4.9 + place * 1.42;
            const lit = figures[place === 6 ? 0 : random.integer(0, 9)];
            const bars = [
                [0.08, 1.7, 0.7, 0.1],
                [0.8, 1.05, 0.1, 0.62],
                [0.8, 0.4, 0.1, 0.62],
                [0.08, 0.28, 0.7, 0.1],
                [-0.04, 0.4, 0.1, 0.62],
                [-0.04, 1.05, 0.1, 0.62],
                [0.08, 0.99, 0.7, 0.1],
            ] as const;
            for (const [index, [dx, y, wide, tall]] of bars.entries())
                if (lit[index] === '1') bar(x + dx, y, wide, tall);
        }
        for (let chase = 0; chase < 3; chase++)
            addGlow(
                context,
                'bulbWarm',
                { behavior: { ...blinking(chase / 3, 0.9), duty: 0.34 } as LightBehavior },
                (slot) => {
                    for (let lamp = chase; lamp < 34; lamp += 3) {
                        const x = -half + 0.2 + (lamp / 33) * (2 * half - 0.4);
                        for (const y of [0.13, height - 0.17]) mesh.sphere(slot, [x, y, 0.38], 0.06, 5);
                    }
                },
            );
        context.addLight([0, 0.9, 1.6], { color: 0xffb030, candela: 9, behavior: { kind: 'buzz' } });
    });
};

/** The field painted on the floor: arrows to shoot for, numbered rounds and a long fan of stripes to the flippers. */
const paintField = (context: ChunkContext, frame: AxisFrame): void => {
    const { mesh, size, random } = context;
    const middle = size / 2;
    const paints = random.shuffle<MaterialKey>(['paintRed', 'paintBlue', 'roomSetMustard', 'enamelGreen']);
    for (let ring = 0; ring < 5; ring++)
        mesh.disc(
            ring % 2 ? 'plasticWhite' : paints[ring >> 1],
            frame.point(6.1, middle),
            [ring * 0.9, ring * 0.9 + 0.86],
            0.004,
        );
    for (let stripe = -4; stripe <= 4; stripe++) {
        const across = middle + stripe * 0.82;
        const [tip, tail] = [10.6 - Math.abs(stripe) * 0.16, 12.8];
        mesh.polygon(
            paints[Math.abs(stripe) % 4],
            [
                frame.point(tip, across),
                frame.point(tip + 0.6, across + 0.32),
                frame.point(tail, middle + stripe * 0.4 + 0.12),
                frame.point(tail, middle + stripe * 0.4 - 0.12),
                frame.point(tip + 0.6, across - 0.32),
            ],
            0.005,
        );
    }
    for (const [index, look] of neons.entries())
        addGlow(context, look, { behavior: blinking(index / 5, 2.5) }, (slot) => {
            for (const sign of [-1, 1])
                mesh.disc(
                    slot,
                    frame.point(3 + index * 1.7, middle + sign * (5.2 + (index % 2) * 0.5)),
                    [0, 0.24],
                    0.008,
                );
        });
};

/**
 * A pinball table to walk about on: bumpers as high as your waist lighting in turn, flippers longer than a door,
 * a wire ramp sweeping overhead, a score stuck on the back glass, and the steel ball, taller than you, at rest.
 */
const pinballTable: Archetype = {
    zone: 'arcade',
    label: 'Pinball table',
    weight: 1.6,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random, size, mesh } = context;
        const frame = axisFrame(preferredAxis(context));
        const above = Math.max(3.4, edgeOpeningTop(context, frame.startSide) + 0.3);
        context.raiseCeiling(above + 2.9);
        const middle = size / 2;
        paintField(context, frame);
        scoreboard(context, frame, above);
        wireRamp(context, frame);
        const looks = random.shuffle([...neons]);
        for (const [index, [along, across]] of [
            [4.3, -1.7],
            [4.5, 1.9],
            [7.4, 0.1],
        ].entries()) {
            const position = frame.point(along, middle + across);
            if (claimClear(context, rectAround(position, 1.1), 0)) bumper(context, position, looks[index], index / 3);
        }
        for (const sign of [-1, 1]) {
            const [from, to] = [frame.point(12.4, middle + sign * 3.3), frame.point(13.4, middle + sign * 0.95)];
            const span = frame.rect([11.9, 13.8], [middle + sign * 2.3 - 1.6, middle + sign * 2.3 + 1.6]);
            if (claimClear(context, span, 0)) flipper(context, from, to);
            const corners = [
                frame.point(8.9, middle + sign * 5.1),
                frame.point(11.2, middle + sign * 5.1),
                frame.point(11.5, middle + sign * 3.9),
            ];
            const area = frame.rect([8.8, 11.6], [middle + sign * 4.5 - 0.75, middle + sign * 4.5 + 0.75]);
            if (claimClear(context, area, 0)) slingshot(context, corners, looks[3], sign > 0 ? 0 : 0.5);
        }
        const radius = 1.15;
        for (const [along, across] of random.shuffle([
            [10.2, 0.6],
            [10, -1.4],
            [2.2, 5],
        ])) {
            const ball = frame.point(along, middle + across);
            if (!claimClear(context, rectAround(ball, radius), 0)) continue;

            mesh.sphere('chrome', [ball[0], radius, ball[1]], radius, 24);
            context.addCircleCollider(ball, radius * 0.92, { top: radius * 2 });
            break;
        }
    },
};

export const pinballArchetypes = { pinballTable } satisfies Record<string, Archetype>;
