import { airportConfig } from '../../design/airportHalls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp } from '../../shared/math';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { flickeringLight, steadyLight } from '../../types/lights';
import type { ChunkContext } from '../ChunkContext';
import { addGlow } from '../elements/lighting';
import { addSlab } from '../elements/organic';
import { addFlight, stepCount } from '../elements/stairs';
import type { MeshBatcher } from '../MeshBatcher';
import { jetliner } from './jetliner/form';

/**
 * The skybridge from a gate to the door of the airliner, as the ground-floor gates of a small airport have them: through a door in the
 * glass into a stair with walls, up that to a round room on a column, where it can turn, and along a tunnel of two lengths, one sliding in
 * the other, to a cab that stands against the plane. It rolls on two wheels under its end, and out of the cab steps go down to the apron.
 * All is in the frame of the stand (`jetliner/stand.ts`): the glass at z −24, and the body of the plane along x 0.
 */

const outside: MaterialKey = 'airframeGrey';
const inside: MaterialKey = 'cabinLining';
const ground: MaterialKey = 'bridgeFloor';
const thick = 0.07;
const high = 2.3;
const { floor } = jetliner;

/** Where the door of the plane is, and with it the middle of the tunnel. */
export type Bridge = { middle: number };

const glassAt = -24;
const stairs = { x: -airportConfig.bridge, half: 1.2, from: glassAt + 2, tread: 0.27 } as const;
const drum = { radius: 1.9, around: 32 } as const;
const inner = { from: stairs.x + 1.45, to: -11.4, half: 1.12 } as const;
const outer = { from: -12, to: -5.7, half: 1.36 } as const;
const cab = { from: -5.7, to: -2.32, half: 1.8 } as const;
/** The way out of the cab to the steps down, and the one out of the foot of the stair, which the crews use. */
const side = { from: -5.2, to: -4.25, high: 2.05 } as const;
const crew = { from: glassAt + 0.45, to: glassAt + 1.45, high: 2.1 } as const;

/** How the room being built holds the bridge: what of it lies there is drawn, and the rest left to the next room. */
type Share = { mesh: MeshBatcher; within: (rect: Rect) => Rect | undefined };

const block = ({ mesh, within }: Share, material: MaterialKey, [x0, y0, z0]: Vec3, [x1, y1, z1]: Vec3): void => {
    const kept = within({ x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1) });
    if (kept) mesh.box(material, [kept.x0, y0, kept.z0], [kept.x1, y1, kept.z1]);
};

/** A piece left out of a wall, to one `way` of the middle and from `low` over the floor: a door, or a window with a pane in it. */
type Gap = { way: 1 | -1; from: number; to: number; low: number; high: number };

/** Windows as far apart as they are wide, either side of a length of tunnel. */
const panes = (from: number, count: number, apart: number): Gap[] =>
    Array.from({ length: count }, (_, index) => from + index * apart).flatMap((at) =>
        ([-1, 1] as const).map((way): Gap => ({ way, from: at, to: at + 0.92, low: 1, high: 1.95 })),
    );

/** A length of tunnel along x with its floor at the plane's, its walls ribbed outside and lined inside, open at both ends. */
const drawTunnel = (
    share: Share,
    { from, to, half }: { from: number; to: number; half: number },
    middle: number,
    { isRibbed, gaps = [] }: { isRibbed: boolean; gaps?: readonly Gap[] },
): void => {
    const top = floor + high;
    block(share, outside, [from, floor - 0.34, middle - half], [to, floor - 0.02, middle + half]);
    block(share, ground, [from, floor - 0.02, middle - half], [to, floor, middle + half]);
    block(share, outside, [from, top + 0.02, middle - half], [to, top + 0.2, middle + half]);
    block(share, inside, [from, top, middle - half], [to, top + 0.02, middle + half]);
    for (const way of [-1, 1]) {
        const wall = (along: Vec2, [low, up]: Vec2): void => {
            const [face, back] = [middle + way * half, middle + way * (half - thick)];
            block(share, outside, [along[0], low, face], [along[1], up, middle + way * (half - thick / 2)]);
            block(share, inside, [along[0], low, middle + way * (half - thick / 2)], [along[1], up, back]);
        };
        let start = from;
        for (const gap of gaps) {
            if (gap.way !== way) continue;

            wall([start, gap.from], [floor, top]);
            wall([gap.from, gap.to], [floor + gap.high, top]);
            if (gap.low) {
                const [low, up] = [floor + gap.low, floor + gap.high];
                wall([gap.from, gap.to], [floor, low]);
                const at = middle + way * (half - thick / 2);
                block(share, 'glass', [gap.from, low, at - 0.005], [gap.to, up, at + 0.005]);
                for (const y of [low, up])
                    block(
                        share,
                        'metalDark',
                        [gap.from - 0.03, y - 0.03, middle + way * (half + 0.015)],
                        [gap.to + 0.03, y + 0.03, middle + way * (half - thick - 0.015)],
                    );
                for (const x of [gap.from, gap.to])
                    block(
                        share,
                        'metalDark',
                        [x - 0.03, low, middle + way * (half + 0.015)],
                        [x + 0.03, up, middle + way * (half - thick - 0.015)],
                    );
            }
            start = gap.to;
        }
        wall([start, to], [floor, top]);
        const isGap = (x: number, wide: number): boolean =>
            gaps.some((gap) => gap.way === way && x + wide > gap.from - 0.05 && x < gap.to + 0.05);
        block(
            share,
            'rubber',
            [from, floor, middle + way * (half - thick - 0.015)],
            [to, floor + 0.14, middle + way * (half - thick)],
        );
        if (!isRibbed) continue;

        for (let x = from + 0.15; x < to - 0.1; x += 0.3) {
            if (isGap(x, 0.13)) continue;

            block(
                share,
                outside,
                [x, floor - 0.1, middle + way * half],
                [x + 0.13, top + 0.1, middle + way * (half + 0.035)],
            );
        }
        for (let x = from + 1.2; x < to - 0.3; x += 1.2)
            if (!isGap(x, 0.02))
                block(
                    share,
                    'airframeSeam',
                    [x, floor + 0.14, middle + way * (half - thick - 0.004)],
                    [x + 0.02, top, middle + way * (half - thick)],
                );
    }
};

/** The outline of the stair's side: how high its floor and its roof are, so far from the glass. */
const stairLine = (middle: number): { z: number; top: number }[] => {
    const head = stairs.from + stepCount(floor) * stairs.tread;
    return [
        { z: glassAt, top: 2.75 },
        { z: stairs.from - 0.3, top: 2.75 },
        { z: head - 0.3, top: floor + high + 0.1 },
        { z: middle - 1.4, top: floor + high + 0.1 },
    ];
};

/** The stair with its walls, from the glass up to the round room, and the door the crews use in the side of its foot. */
const drawStairCase = ({ mesh }: Share, middle: number): void => {
    const line = stairLine(middle);
    const wall = (x: number, material: MaterialKey, towards: 1 | -1, hasDoor: boolean): void => {
        const piece = (from: number, to: number, low: number): void => {
            const at = (z: number): number => {
                const index = Math.max(0, line.findIndex((point, each) => each > 0 && z <= point.z + 1e-6) - 1);
                const [a, b] = [line[index], line[index + 1]];
                return lerp(a.top, b.top, (z - a.z) / (b.z - a.z));
            };
            mesh.quad(
                material,
                [
                    [x, low, from],
                    [x, low, to],
                    [x, at(to), to],
                    [x, at(from), from],
                ],
                [towards, 0, 0],
            );
        };
        if (hasDoor) {
            piece(line[0].z, crew.from, 0);
            piece(crew.from, crew.to, crew.high);
            piece(crew.to, line[1].z, 0);
        } else piece(line[0].z, line[1].z, 0);
        piece(line[1].z, line[2].z, 0);
        piece(line[2].z, line[3].z, 0);
    };
    for (const way of [-1, 1] as const) {
        const hasDoor = way > 0;
        wall(stairs.x + way * stairs.half, outside, way, hasDoor);
        wall(stairs.x + way * (stairs.half - thick), inside, way > 0 ? -1 : 1, hasDoor);
        for (let z = glassAt + 1.7; z < middle - 1.9; z += 0.3) {
            const top = z < stairs.from ? 2.7 : Math.min(floor + high, 2.7 + (z - stairs.from) * 0.55);
            const x = stairs.x + way * stairs.half;
            mesh.box(outside, [Math.min(x, x + way * 0.035), 0.1, z], [Math.max(x, x + way * 0.035), top, z + 0.13]);
        }
        // A rail to hold, at either side of the steps.
        const x = stairs.x + way * (stairs.half - thick - 0.07);
        const head = stairs.from + stepCount(floor) * stairs.tread;
        mesh.tube('metalPaint', [x, 0.95, stairs.from - 0.1], [x, floor + 0.95, head], 0.022, 8);
    }
    for (const [lift, material, facing] of [
        [0, inside, -1],
        [0.14, outside, 1],
    ] as const)
        for (let index = 0; index + 1 < line.length; index++) {
            const [a, b] = [line[index], line[index + 1]];
            const [x0, x1] = [stairs.x - stairs.half, stairs.x + stairs.half];
            const slope = (b.top - a.top) / (b.z - a.z);
            mesh.quad(
                material,
                [
                    [x0, a.top + lift, a.z],
                    [x1, a.top + lift, a.z],
                    [x1, b.top + lift, b.z],
                    [x0, b.top + lift, b.z],
                ],
                [0, facing, -slope * facing],
            );
        }
    for (const x of [stairs.x - stairs.half, stairs.x + stairs.half])
        mesh.box(outside, [x - 0.04, 2.72, glassAt], [x + 0.04, 2.92, stairs.from - 0.3]);
    // The leaf of the crews' door stands open against the wall.
    const x = stairs.x + stairs.half;
    mesh.orientedBox(
        'metalPaint',
        [x + 0.42, crew.high / 2, crew.from - 0.1],
        [0.96, crew.high - 0.04, 0.045],
        [0, 0.2, 0],
        0.005,
    );
    for (const z of [crew.from, crew.to])
        mesh.box('metalDark', [x - 0.1, 0, z - 0.03], [x + 0.03, crew.high, z + 0.03]);
    mesh.box('metalDark', [x - 0.1, crew.high - 0.03, crew.from], [x + 0.03, crew.high + 0.03, crew.to]);
    mesh.box(ground, [stairs.x - stairs.half, 0.004, glassAt], [stairs.x + stairs.half, 0.016, stairs.from]);
    const head = stairs.from + stepCount(floor) * stairs.tread;
    mesh.box(ground, [stairs.x - stairs.half, floor - 0.3, head - 0.02], [stairs.x + stairs.half, floor, middle - 1.3]);
    mesh.box(outside, [stairs.x - stairs.half, 0, middle - 1.46], [stairs.x + stairs.half, floor - 0.3, middle - 1.4]);
};

/** Whether the wall of the round room is left open `turn` round it, towards the stair or the tunnel. */
const isWayOut = (turn: number): boolean => {
    const [x, z] = [Math.cos(turn) * drum.radius, Math.sin(turn) * drum.radius];
    return (x > 0 && Math.abs(z) < inner.half - 0.05) || (z < 0 && Math.abs(x) < stairs.half - 0.05);
};

/** The round room on its column. */
const drawDrum = ({ mesh }: Share, middle: number): void => {
    const top = floor + high + 0.1;
    for (let step = 0; step < drum.around; step++) {
        const [a, b] = [step, step + 1].map((at) => (at / drum.around) * Math.PI * 2);
        const turn = (a + b) / 2;
        const shape = (radius: number, [low, up]: Vec2): [Vec3, Vec3, Vec3, Vec3] => [
            [stairs.x + Math.cos(a) * radius, low, middle + Math.sin(a) * radius],
            [stairs.x + Math.cos(b) * radius, low, middle + Math.sin(b) * radius],
            [stairs.x + Math.cos(b) * radius, up, middle + Math.sin(b) * radius],
            [stairs.x + Math.cos(a) * radius, up, middle + Math.sin(a) * radius],
        ];
        const out: Vec3 = [Math.cos(turn), 0, Math.sin(turn)];
        mesh.quad(outside, shape(drum.radius, [floor - 0.36, floor]), out);
        mesh.quad(outside, shape(drum.radius, [top, top + 0.22]), out);
        if (isWayOut(turn)) continue;

        mesh.quad(outside, shape(drum.radius, [floor, top]), out);
        mesh.quad(inside, shape(drum.radius - thick, [floor, top]), [-out[0], 0, -out[2]]);
    }
    const at: Vec2 = [stairs.x, middle];
    const radii: Vec2 = [0, drum.radius];
    mesh.disc(ground, at, radii, floor + 0.001);
    mesh.disc(outside, at, radii, floor - 0.36, 'down');
    mesh.disc(inside, at, radii, top, 'down');
    mesh.disc(outside, at, radii, top + 0.22);
    mesh.cylinder('panelConcrete', at, 0.9, [0, 0.3], { segments: 24 });
    mesh.cylinder('metalPaint', at, 0.42, [0.3, floor - 0.36], { segments: 24 });
};

/** The legs near the far end: a yoke under the tunnel, two screws to raise it by, and the wheels it is driven on. */
const wheels = { at: -7.3, half: 1.55, radius: 0.48 } as const;

const drawLegs = (share: Share, middle: number): void => {
    const { mesh, within } = share;
    const { at, half, radius } = wheels;
    if (!within({ x0: at - 0.1, z0: middle - 0.1, x1: at + 0.1, z1: middle + 0.1 })) return;

    mesh.box(
        'metalPaint',
        [at - 0.16, floor - 0.66, middle - half - 0.1],
        [at + 0.16, floor - 0.36, middle + half + 0.1],
    );
    for (const way of [-1, 1]) {
        const z = middle + way * half;
        mesh.box('metalPaint', [at - 0.15, 1.5, z - 0.15], [at + 0.15, floor + 1.5, z + 0.15]);
        mesh.cylinder('chrome', [at, z], 0.085, [0.85, 1.5], { segments: 14 });
        mesh.box('plasticYellow', [at - 0.17, 1.4, z - 0.17], [at + 0.17, 1.52, z + 0.17]);
    }
    mesh.box('metalPaint', [at - 0.2, 0.66, middle - half - 0.25], [at + 0.2, 0.9, middle + half + 0.25]);
    for (const way of [-1, 1]) {
        const z = middle + way * (half - 0.45);
        mesh.tube('rubber', [at, radius, z - 0.17], [at, radius, z + 0.17], radius, 26, true);
        mesh.tube('metalPaint', [at, radius, z - 0.18], [at, radius, z + 0.18], radius * 0.55, 16, true);
        mesh.box('metalDark', [at - 0.07, radius - 0.07, z + way * 0.18], [at + 0.07, 0.7, z + way * 0.28]);
    }
};

/** The cab against the plane: its panes, the desk it is driven from, and the folds of rubber pressed to the body round the door. */
const drawCab = (share: Share, middle: number): void => {
    const { mesh, within } = share;
    if (!within({ x0: -4.1, z0: middle - 0.1, x1: -3.9, z1: middle + 0.1 })) return;

    drawTunnel(share, cab, middle, {
        isRibbed: false,
        gaps: [
            { way: -1, from: side.from, to: side.to, low: 0, high: side.high },
            { way: -1, from: -3.95, to: -2.7, low: 1, high: 1.95 },
            { way: 1, from: -4.6, to: -2.7, low: 1, high: 1.95 },
        ],
    });
    const top = floor + high;
    // Where the cab is wider than the tunnel, and where it is wider than the door of the plane.
    for (const [x, open] of [
        [cab.from, [-outer.half + thick, outer.half - thick]],
        [cab.to, [-1.5, 0.68]],
    ] as const)
        for (const [from, to] of [
            [-cab.half, open[0]],
            [open[1], cab.half],
        ]) {
            mesh.box(outside, [x - 0.035, floor, middle + from], [x, top, middle + to]);
            mesh.box(inside, [x, floor, middle + from], [x + 0.035, top, middle + to]);
        }
    mesh.box(outside, [cab.to - 0.035, floor + 2.06, middle - 1.5], [cab.to + 0.035, top, middle + 0.68]);
    mesh.box('metalPaint', [-3.5, floor, middle + 1.25], [-2.5, floor + 0.95, middle + 1.72]);
    mesh.orientedBox('metalDark', [-3, floor + 1, middle + 1.44], [0.9, 0.04, 0.42], [-0.35, 0, 0], 0.005);
    for (const [index, x] of [-3.3, -3.15, -3, -2.85].entries())
        mesh.sphere(index === 2 ? 'signalGreen' : 'metalPaint', [x, floor + 1.04, middle + 1.42], 0.018, 8);
    // The hood: pleats of black rubber, each reaching a little further over the round of the body than the last.
    for (let fold = 0; fold < 5; fold++) {
        const [x0, x1] = [cab.to + fold * 0.09, cab.to + fold * 0.09 + 0.06];
        for (const z of [middle - 1.56, middle + 0.72])
            mesh.box(
                'rubber',
                [x0, floor - 0.12, z - 0.06 - fold * 0.008],
                [x1, floor + 2.16, z + 0.06 + fold * 0.008],
            );
    }
    for (let fold = 0; fold < 12; fold++) {
        const x = cab.to + fold * 0.09;
        mesh.box(
            'rubber',
            [x, floor + 2.06 - (fold % 2) * 0.02, middle - 1.62],
            [x + 0.08, floor + 2.2 + (fold % 2) * 0.02, middle + 0.78],
        );
    }
};

/** The bridge as it is seen, as much of it as lies in the room being drawn, the one by the gate or the one by the nose. */
export const drawSkybridge = (share: Share, { middle }: Bridge, isNear: boolean): void => {
    const isByGate =
        share.within({ x0: stairs.x - 0.1, z0: glassAt + 1, x1: stairs.x + 0.1, z1: glassAt + 1.2 }) !== undefined;
    if (isByGate) {
        drawStairCase(share, middle);
        drawDrum(share, middle);
    }
    drawTunnel(share, inner, middle, { isRibbed: isNear, gaps: isNear ? panes(-17.2, 3, 2) : [] });
    drawTunnel(share, outer, middle, { isRibbed: isNear, gaps: isNear ? panes(-10.6, 2, 2) : [] });
    drawLegs(share, middle);
    drawCab(share, middle);
};

/** The bridge with its floors, its walls, its lamps and its steps, in the two rooms of the stand it runs through. */
export const addSkybridge = (context: ChunkContext, within: Share['within'], bridge: Bridge): void => {
    const { mesh, random } = context;
    const { middle } = bridge;
    drawSkybridge({ mesh, within }, bridge, true);

    const top = floor + high;
    const solid = (rect: Rect, [low, up]: Vec2): void => {
        const kept = within(rect);
        if (kept) context.addBoxCollider(kept, { bottom: low, top: up });
    };
    const laid = (rect: Rect): void => {
        const kept = within(rect);
        if (kept) context.addFloorRegion(kept, floor);
    };
    for (const { from, to, half } of [inner, outer, cab]) {
        laid({ x0: from - 0.1, z0: middle - half + thick, x1: to + 0.05, z1: middle + half - thick });
        solid({ x0: from, z0: middle - half, x1: to, z1: middle + half }, [floor - 0.34, floor - 0.02]);
        solid({ x0: from, z0: middle + half - thick, x1: to, z1: middle + half }, [floor - 0.02, top]);
        const sill = { z0: middle - half, z1: middle - half + thick };
        if (half !== cab.half) solid({ x0: from, x1: to, ...sill }, [floor - 0.02, top]);
        else {
            solid({ x0: from, x1: side.from, ...sill }, [floor - 0.02, top]);
            solid({ x0: side.to, x1: to, ...sill }, [floor - 0.02, top]);
        }
    }
    for (const [x, from, to] of [
        [outer.from, inner.half - thick, outer.half],
        [cab.from, outer.half - thick, cab.half],
    ])
        for (const way of [-1, 1]) {
            const ends = [middle + way * from, middle + way * to];
            solid({ x0: x - 0.04, z0: Math.min(...ends), x1: x + 0.04, z1: Math.max(...ends) }, [floor - 0.02, top]);
        }
    solid({ x0: cab.to - 0.04, z0: middle - cab.half, x1: cab.to + 0.04, z1: middle - 0.46 }, [floor - 0.02, top]);
    solid({ x0: cab.to - 0.04, z0: middle + 0.46, x1: cab.to + 0.04, z1: middle + cab.half }, [floor - 0.02, top]);
    solid({ x0: -3.5, z0: middle + 1.25, x1: -2.5, z1: middle + 1.72 }, [floor, floor + 1]);

    const lamp = (
        x: number,
        z: number,
        isAlongX: boolean,
        { high: up, candela }: { high: number; candela: number },
    ): void => {
        const isDead = random.chance(0.22);
        const behavior = random.chance(0.1) ? flickeringLight : steadyLight;
        const half: Vec2 = isAlongX ? [0.6, 0.05] : [0.05, 0.6];
        if (!within({ x0: x - 0.1, z0: z - 0.1, x1: x + 0.1, z1: z + 0.1 })) return;
        if (isDead) mesh.box('screen', [x - half[0], up - 0.04, z - half[1]], [x + half[0], up, z + half[1]]);
        else
            addGlow(context, 'tube', { behavior, lightPosition: [x, up - 0.3, z], candela }, (slot) =>
                mesh.box(slot, [x - half[0], up - 0.04, z - half[1]], [x + half[0], up, z + half[1]]),
            );
    };
    for (const x of [-17.4, -14.2, -11, -9.2, -6.6]) lamp(x, middle, true, { high: top - 0.005, candela: 1.5 });
    lamp(-4, middle - 0.5, true, { high: top - 0.005, candela: 2 });
    lamp(stairs.x, glassAt + 1, false, { high: 2.74, candela: 2 });
    lamp(stairs.x, middle, false, { high: top + 0.09, candela: 2 });

    const [border, half] = [-8, outer.half - thick];
    if (within({ x0: border - 0.5, z0: middle - half, x1: border + 0.5, z1: middle + half }))
        context.addRaisedWay([border, middle - half], [border, middle + half], floor);

    if (within({ x0: stairs.x - 0.1, z0: glassAt + 1, x1: stairs.x + 0.1, z1: glassAt + 1.2 }))
        addStairCase(context, middle);
    if (within({ x0: -4.9, z0: middle - 3, x1: -4.7, z1: middle - 2.9 })) addCrewSteps(context, middle);
    solid({ x0: wheels.at - 0.5, z0: middle - 1.85, x1: wheels.at + 0.5, z1: middle + 1.85 }, [0, 1.5]);
};

/** What of the stair, and the round room at its head, can be walked on and into. */
const addStairCase = (context: ChunkContext, middle: number): void => {
    const { x, half, from, tread } = stairs;
    const head = from + stepCount(floor) * tread;
    addFlight(context, {
        start: [x, from],
        heading: Math.PI / 2,
        width: (half - thick) * 2,
        from: 0,
        to: floor,
        tread,
        material: ground,
        sideMaterial: outside,
        left: false,
        right: false,
    });
    const roof = floor + high;
    context.addFloorRegion({ x0: x - half + thick, z0: head - 0.05, x1: x + half - thick, z1: middle }, floor);
    context.addFloorRegion({ x0: x - 1.6, z0: middle - 1.6, x1: x + 1.75, z1: middle + 1.6 }, floor);
    context.addBoxCollider(
        { x0: x - half, z0: head, x1: x + half, z1: middle - 1.4 },
        { bottom: 0, top: floor - 0.02 },
    );
    for (const way of [-1, 1]) {
        const ends = [x + way * half, x + way * (half - thick)];
        const wall = (z0: number, z1: number, [low, up]: Vec2): void =>
            context.addBoxCollider({ x0: Math.min(...ends), z0, x1: Math.max(...ends), z1 }, { bottom: low, top: up });
        if (way > 0) {
            wall(glassAt + 0.02, crew.from, [0, 2.9]);
            wall(crew.from, crew.to, [crew.high, 2.9]);
            wall(crew.to, from, [0, 2.9]);
        } else wall(glassAt + 0.02, from, [0, 2.9]);
        wall(from, middle - 1.45, [0, roof]);
    }
    for (let step = 0; step < drum.around; step++) {
        const [a, b] = [step, step + 1].map((at) => (at / drum.around) * Math.PI * 2);
        if (isWayOut((a + b) / 2)) continue;
        const at = (turn: number): Vec2 => [
            x + Math.cos(turn) * (drum.radius - 0.05),
            middle + Math.sin(turn) * (drum.radius - 0.05),
        ];
        context.addSegmentCollider(at(a), at(b), 0.06, { bottom: floor - 0.3, top: roof });
    }
    context.addCircleCollider([x, middle], 0.9, { bottom: 0, top: floor - 0.36 });
    context.placement.reserve(
        context.mesh.toChunkRect({ x0: x - 2, z0: glassAt + 0.02, x1: x + half + 1.1, z1: middle + 2 }),
    );
};

/** The steel steps from the cab down to the apron, for whoever drove it. Its door has been left open. */
const addCrewSteps = (context: ChunkContext, middle: number): void => {
    const { mesh } = context;
    const [x, edge] = [(side.from + side.to) / 2, middle - cab.half];
    const [deep, wide, tread] = [1.05, 0.95, 0.24];
    const run = stepCount(floor) * tread;
    const landing = edge - deep;
    addFlight(context, {
        start: [x, landing - run],
        heading: Math.PI / 2,
        width: wide,
        from: 0,
        to: floor,
        tread,
        material: 'metalPaint',
        sideMaterial: 'metalPaint',
        support: { kind: 'floating' },
        left: { style: 'railing', material: 'metalPaint', height: 1 },
        right: { style: 'railing', material: 'metalPaint', height: 1 },
    });
    addSlab(
        context,
        [
            [x - wide / 2, landing],
            [x + wide / 2, landing],
            [x + wide / 2, edge + 0.08],
            [x - wide / 2, edge + 0.08],
        ],
        floor,
        {
            thickness: 0.1,
            material: 'metalPaint',
            openEdges: [0, 2],
            guard: { style: 'railing', material: 'metalPaint', height: 1 },
        },
    );
    for (const way of [-1, 1]) {
        const at = x + way * (wide / 2 - 0.05);
        mesh.tube('metalPaint', [at, floor - 0.1, landing + 0.1], [at, floor - 0.34, edge + 0.3], 0.035, 8);
        mesh.tube('metalPaint', [at, 0, landing - 0.05], [at, floor - 0.1, landing - 0.05], 0.045, 8);
    }
    mesh.orientedBox(
        'metalPaint',
        [side.from - 0.4, floor + side.high / 2, edge - 0.17],
        [0.92, side.high - 0.05, 0.045],
        [0, 0.28, 0],
        0.005,
    );
    context.placement.reserve(mesh.toChunkRect({ x0: x - 0.6, z0: landing - run - 0.4, x1: x + 0.6, z1: edge }));
};
