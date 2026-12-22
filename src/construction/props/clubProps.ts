import { worldConfig } from '../../design/worldConfig';
import { type MaterialKey, materialCatalog } from '../../materials/materialCatalog';
import { lerp } from '../../shared/math';
import { rectOf } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import type { LightBehavior } from '../../types/lights';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../edgeFrame';
import { addNeonTube } from '../elements/fittings';
import { addGlow } from '../elements/lighting';
import { wayAlong } from '../elements/wayOn';
import type { SlotInput } from '../MeshBatcher';
import type { Quad } from '../quads';
import { addFigure, type FigureCrowd, type FigurePose, type FigureStyle } from './figures';

/**
 * The club's lights and sound rigs, its dancers, its DJ's table and its ropes. The lights that move do so
 * by stepping: a row of fixtures blinking out of phase seems to chase, a fan of beams each a step behind
 * the last seems to sweep, and a cycle through colours seems to wander. Every distinct step is a slot of its
 * own, so the rigs below share a few periods and phases, and a chunk stays at a handful of draws.
 */

/** The colours the club's lights step through. */
export const clubColors = [0xff2fd0, 0x30e0ff, 0xffd030, 0x40ff70, 0xa040ff, 0xff4050] as const;

/** A cycle through the club's colours, begun `shift` colours along, a colour every `periodSeconds`. */
export const clubCycle = (shift: number, periodSeconds: number): LightBehavior => ({
    kind: 'cycle',
    periodSeconds,
    colors: [...clubColors.slice(shift % clubColors.length), ...clubColors.slice(0, shift % clubColors.length)],
});

/** A light that is on for `duty` of each `periodSeconds`, `step` of `steps` of the way round it. */
export const clubBlink = (step: number, steps: number, periodSeconds: number, duty: number): LightBehavior => ({
    kind: 'blink',
    periodSeconds,
    duty,
    phase: (step % steps) / steps,
});

export const laserMaterials = ['laserGreen', 'laserRed', 'laserViolet', 'laserCyan'] as const;
export type LaserMaterial = (typeof laserMaterials)[number];

/** The glowing point each colour of laser burns where it lands, and in its projector's lens. */
const laserSpots = {
    laserGreen: 'laserGreenSpot',
    laserRed: 'laserRedSpot',
    laserViolet: 'laserVioletSpot',
    laserCyan: 'laserCyanSpot',
} as const satisfies Record<LaserMaterial, MaterialKey>;

const subtract = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
];
const normalised = (v: Vec3): Vec3 => {
    const length = Math.hypot(...v) || 1;
    return [v[0] / length, v[1] / length, v[2] / length];
};

/**
 * A beam of light through the haze: a slim prism, `radii` wide at its two ends, glowing in `slot` (a volume
 * material), fading to `fade` (0 to 1) of its strength at the far end.
 */
export const addBeam = (
    context: ChunkContext,
    from: Vec3,
    to: Vec3,
    radii: Vec2,
    slot: SlotInput,
    options: { fade?: number; sides?: number } = {},
): void => {
    const sides = options.sides ?? 4;
    const fade = options.fade ?? 0.9;
    const axis = normalised(subtract(to, from));
    const helper: Vec3 = Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const first = normalised(cross(axis, helper));
    const second = cross(axis, first);
    const around = (step: number): Vec3 => {
        const angle = (step / sides) * Math.PI * 2;
        return [
            first[0] * Math.cos(angle) + second[0] * Math.sin(angle),
            first[1] * Math.cos(angle) + second[1] * Math.sin(angle),
            first[2] * Math.cos(angle) + second[2] * Math.sin(angle),
        ];
    };
    const ring = (centre: Vec3, radius: number, step: number): Vec3 => {
        const out = around(step);
        return [centre[0] + out[0] * radius, centre[1] + out[1] * radius, centre[2] + out[2] * radius];
    };
    for (let side = 0; side < sides; side++) {
        const quad: Quad = [
            ring(from, radii[0], side),
            ring(from, radii[0], side + 1),
            ring(to, radii[1], side + 1),
            ring(to, radii[1], side),
        ];
        const normals: Quad = [around(side), around(side + 1), around(side + 1), around(side)];
        context.mesh.smoothQuad(slot, quad, normals, [
            [0.5, 1],
            [0.5, 1],
            [0.5, fade],
            [0.5, fade],
        ]);
    }
};

/** How far along `direction` from `origin` one gets before reaching the chunk's walls, floor or ceiling. */
const reachInRoom = (context: ChunkContext, origin: Vec3, direction: Vec3, limit: number): number => {
    const inner = worldConfig.wallHalfThickness + 0.03;
    const { size } = context;
    const walled = (side: Side) => context.info.edges[side].shape.kind !== 'open';
    const bounds: [number, number][] = [
        [walled('w') ? inner : Number.NEGATIVE_INFINITY, walled('e') ? size - inner : Number.POSITIVE_INFINITY],
        [0.04, context.ceilingHeight - 0.04],
        [walled('n') ? inner : Number.NEGATIVE_INFINITY, walled('s') ? size - inner : Number.POSITIVE_INFINITY],
    ];
    let reach = limit;
    for (let axis = 0; axis < 3; axis++) {
        const step = direction[axis];
        if (Math.abs(step) < 1e-4) continue;

        const wall = bounds[axis][step > 0 ? 1 : 0];
        reach = Math.min(reach, (wall - origin[axis]) / step);
    }
    return Math.max(0.3, reach);
};

export type LaserFan = {
    origin: Vec3;
    material: LaserMaterial;
    beams: number;
    /** Radians from the first beam to the last. */
    spread: number;
    /** The way the middle beam points on the floor plane, in radians (0 along +z, π/2 along +x). */
    heading: number;
    /** Radians below horizontal of the middle beam. */
    tilt: number;
    /** A fan in a vertical plane sweeps up and down along its heading, one in a horizontal plane sideways. */
    plane: 'vertical' | 'horizontal';
    /** Beams in step with one another: the fan is lit one beam of `steps` at a time, so it seems to sweep. */
    steps?: number;
    periodSeconds?: number;
    reach?: number;
};

/**
 * A fan of lasers from a projector at `origin`: each beam is lit in turn, a step behind the one beside it,
 * so a point of light seems to sweep across the haze. They stop at the walls and the floor, burning a point
 * of their colour there, and the haze glares round them, widening as they go. Their colour washes over
 * what stands where they land, the walls, the floor and the dancers among them.
 */
export const addLaserFan = (context: ChunkContext, fan: LaserFan): void => {
    const steps = fan.steps ?? 6;
    const period = fan.periodSeconds ?? 1.8;
    const [ox, oy, oz] = fan.origin;
    const landing: Vec3 = [0, 0, 0];
    for (let beam = 0; beam < fan.beams; beam++) {
        const spread = (fan.beams > 1 ? beam / (fan.beams - 1) - 0.5 : 0) * fan.spread;
        const direction: Vec3 =
            fan.plane === 'vertical'
                ? [
                      Math.sin(fan.heading) * Math.cos(fan.tilt + spread),
                      -Math.sin(fan.tilt + spread),
                      Math.cos(fan.heading) * Math.cos(fan.tilt + spread),
                  ]
                : [
                      Math.sin(fan.heading + spread) * Math.cos(fan.tilt),
                      -Math.sin(fan.tilt),
                      Math.cos(fan.heading + spread) * Math.cos(fan.tilt),
                  ];
        const reach = reachInRoom(context, fan.origin, direction, fan.reach ?? 22);
        const to: Vec3 = [ox + direction[0] * reach, oy + direction[1] * reach, oz + direction[2] * reach];
        for (let axis = 0; axis < 3; axis++) landing[axis] += to[axis] / fan.beams;
        const animation = clubBlink(beam, steps, period, Math.min(0.85, 1.7 / steps));
        addBeam(
            context,
            fan.origin,
            to,
            [0.03, 0.03 + reach * 0.004],
            { material: fan.material, animation },
            { fade: 0.8 },
        );
        context.mesh.sphere({ material: laserSpots[fan.material], animation }, to, 0.035, 6);
    }
    context.mesh.box('metalDark', [ox - 0.12, oy - 0.08, oz - 0.12], [ox + 0.12, oy + 0.08, oz + 0.12]);
    context.mesh.sphere(laserSpots[fan.material], [ox, oy, oz], 0.1, 8);
    context.addLight([lerp(ox, landing[0], 0.75), lerp(oy, landing[1], 0.75), lerp(oz, landing[2], 0.75)], {
        color: Number.parseInt(materialCatalog[fan.material].color.slice(1), 16),
        candela: 12,
        behavior: { kind: 'pulse', periodSeconds: period, minimum: 0.45 },
    });
};

/**
 * A square truss between `from` and `to` along one axis, `0.3` m each way, with the lamps' pipe drawn
 * through its middle: four chords and a zigzag of braces down each face.
 */
export const addTruss = (context: ChunkContext, from: Vec3, to: Vec3): void => {
    const { mesh } = context;
    const alongX = Math.abs(to[0] - from[0]) > Math.abs(to[2] - from[2]);
    const point = (along: number, across: number, up: number): Vec3 =>
        alongX ? [along, from[1] + up, from[2] + across] : [from[0] + across, from[1] + up, along];
    const [start, end] = alongX ? [from[0], to[0]].sort((a, b) => a - b) : [from[2], to[2]].sort((a, b) => a - b);
    const half = 0.15;
    const corners: Vec2[] = [
        [-half, -half],
        [half, -half],
        [half, half],
        [-half, half],
    ];
    for (const [across, up] of corners)
        mesh.tube('clubTruss', point(start, across, up), point(end, across, up), 0.022, 5);
    const bays = Math.max(1, Math.round((end - start) / 0.5));
    for (let side = 0; side < 4; side++) {
        const [a, b] = [corners[side], corners[(side + 1) % 4]];
        for (let bay = 0; bay < bays; bay++) {
            const [near, far] = [start + ((end - start) * bay) / bays, start + ((end - start) * (bay + 1)) / bays];
            const flip = bay % 2 === 0;
            mesh.tube('clubTruss', point(flip ? near : far, a[0], a[1]), point(flip ? far : near, b[0], b[1]), 0.01, 4);
        }
    }
};

/**
 * A moving head hung at `position`, its beam cast to `target` and a pool of light where it lands, both
 * stepping through the club's colours `shift` along.
 */
export const addMovingHead = (
    context: ChunkContext,
    position: Vec3,
    target: Vec3,
    options: { shift: number; periodSeconds?: number },
): void => {
    const { mesh } = context;
    const [x, y, z] = position;
    const behavior = clubCycle(options.shift, options.periodSeconds ?? 1.4);
    mesh.box('clubTruss', [x - 0.08, y - 0.1, z - 0.08], [x + 0.08, y - 0.02, z + 0.08]);
    mesh.cylinder('clubSpeaker', [x, z], 0.1, [y - 0.32, y - 0.1], { segments: 8 });
    const lens: Vec3 = [x, y - 0.34, z];
    addBeam(
        context,
        lens,
        target,
        [0.05, 0.42],
        { material: 'beamWhite', animation: behavior },
        { sides: 6, fade: 0.45 },
    );
    addGlow(context, 'discoTile', { behavior }, (slot) => {
        context.mesh.disc(slot, [target[0], target[2]], [0, 0.55], target[1] + 0.008);
    });
    context.addLight([target[0], target[1] + 1.6, target[2]], {
        color: clubColors[options.shift % clubColors.length],
        candela: 9,
        behavior,
    });
};

/**
 * A lit dance floor over `rect`: square tiles with dark joints between them, each stepping through the
 * club's colours on its own beat, so the floor throbs in patches.
 */
export const addDiscoFloor = (context: ChunkContext, rect: Rect, tile = 0.85): void => {
    const gap = 0.05;
    const columns = Math.max(1, Math.floor((rect.x1 - rect.x0) / tile));
    const rows = Math.max(1, Math.floor((rect.z1 - rect.z0) / tile));
    const [offsetX, offsetZ] = [
        rect.x0 + (rect.x1 - rect.x0 - columns * tile) / 2,
        rect.z0 + (rect.z1 - rect.z0 - rows * tile) / 2,
    ];
    for (let column = 0; column < columns; column++)
        for (let row = 0; row < rows; row++) {
            const behavior = clubCycle(column + row * 2, (column * 3 + row) % 3 === 0 ? 1.2 : 0.8);
            const x0 = offsetX + column * tile + gap;
            const z0 = offsetZ + row * tile + gap;
            context.mesh.level(
                { material: 'discoTile', animation: behavior },
                rectOf(x0, z0, x0 + tile - gap * 2, z0 + tile - gap * 2),
                0.006,
            );
        }
    context.mesh.level('clubSpeaker', rectOf(offsetX, offsetZ, offsetX + columns * tile, offsetZ + rows * tile), 0.004);
    // A few lamps tint the room in the floor's colours.
    for (let lamp = 0; lamp < 3; lamp++) {
        const at: Vec2 = [
            offsetX + (columns * tile * (lamp + 0.5)) / 3,
            offsetZ + rows * tile * (lamp % 2 === 0 ? 0.35 : 0.65),
        ];
        context.addLight([at[0], 0.7, at[1]], {
            color: clubColors[lamp * 2],
            candela: 8,
            behavior: clubCycle(lamp * 2, 1),
        });
    }
};

/** A wall of LED cells on the edge wall at `side`, stepping through colours in patches. */
export const addLedWall = (context: ChunkContext, side: Side, along: Vec2, heights: Vec2, cell = 0.5): boolean => {
    if (!context.mountOnWall(side, along, heights)) return false;

    const columns = Math.max(1, Math.floor((along[1] - along[0]) / cell));
    const rows = Math.max(1, Math.floor((heights[1] - heights[0]) / cell));
    const [width, height] = [(along[1] - along[0]) / columns, (heights[1] - heights[0]) / rows];
    const material: MaterialKey = 'ledPanel';
    for (let column = 0; column < columns; column++)
        for (let row = 0; row < rows; row++) {
            const behavior = clubCycle((column * 2 + row * 3) % 6, (column + row) % 2 === 0 ? 1.6 : 1);
            const a = along[0] + column * width + 0.02;
            const b = along[0] + (column + 1) * width - 0.02;
            const bottom = heights[0] + row * height + 0.02;
            const top = heights[0] + (row + 1) * height - 0.02;
            context.mesh.quad(
                { material, animation: behavior },
                [
                    wallFacePoint(side, a, bottom, 0.02),
                    wallFacePoint(side, b, bottom, 0.02),
                    wallFacePoint(side, b, top, 0.02),
                    wallFacePoint(side, a, top, 0.02),
                ],
                wallFaceNormal(side),
                [
                    [0, 0],
                    [1, 0],
                    [1, 1],
                    [0, 1],
                ],
            );
        }
    context.mesh.box(
        'clubSpeaker',
        wallFacePoint(side, along[0] - 0.05, heights[0] - 0.05, 0),
        wallFacePoint(side, along[1] + 0.05, heights[1] + 0.05, 0.015),
        [side],
    );
    const middle = wallFacePoint(side, (along[0] + along[1]) / 2, (heights[0] + heights[1]) / 2, 1.2);
    context.addLight(middle, { color: 0x6a50ff, candela: 14, behavior: clubCycle(1, 1.3) });
    return true;
};

/** A flashing lamp in a housing: a row of them with their blinks staggered chases down a corridor. */
export const addStrobe = (
    context: ChunkContext,
    [x, y, z]: Vec3,
    behavior: LightBehavior,
    options: { reach?: number; lit?: boolean } = {},
): void => {
    const reach = options.reach ?? 0.24;
    context.mesh.box('metalDark', [x - reach - 0.04, y - 0.05, z - 0.1], [x + reach + 0.04, y + 0.03, z + 0.1]);
    addGlow(
        context,
        'strobeLamp',
        { behavior, lightPosition: options.lit === false ? undefined : [x, y - 0.4, z], candela: 24 },
        (slot) => context.mesh.box(slot, [x - reach, y - 0.07, z - 0.07], [x + reach, y - 0.05, z + 0.07]),
    );
};

/**
 * A neon outline hung on the edge wall at `side`: a ring, a bolt or an arrow, buzzing now and then. An arrow
 * points the way on, and is a ring where it could not.
 */
export const addClubSign = (
    context: ChunkContext,
    side: Side,
    along: number,
    height: number,
    material: MaterialKey,
    asked: 'ring' | 'bolt' | 'arrow',
): void => {
    const spans: Vec2 = [along - 0.8, along + 0.8];
    if (!context.mountOnWall(side, spans, [height - 0.7, height + 0.7])) return;

    const at = (a: number, h: number): Vec3 => wallFacePoint(side, along + a, height + h, 0.05);
    const [start, ahead] = [at(0, 0), at(1, 0)];
    const way = wayAlong(context, start, [ahead[0] - start[0], 0, ahead[2] - start[2]]);
    const shape = asked === 'arrow' && !way ? 'ring' : asked;
    const reach = 0.7 * (way ?? 1);
    const barb = 0.25 * (way ?? 1);
    const outline: Vec3[] =
        shape === 'ring'
            ? Array.from({ length: 16 }, (_, index) => {
                  const angle = (index / 16) * Math.PI * 2;
                  return at(Math.cos(angle) * 0.55, Math.sin(angle) * 0.55);
              })
            : shape === 'bolt'
              ? [at(0.2, 0.6), at(-0.3, 0.05), at(0.1, 0.05), at(-0.2, -0.6)]
              : [at(-reach, 0), at(reach, 0), at(barb, 0.4), at(reach, 0), at(barb, -0.4)];
    const [nx, , nz] = wallFaceNormal(side);
    addNeonTube(context, outline, { material, closed: shape === 'ring', behavior: { kind: 'buzz' }, candela: 5 }, [
        nx * 0.5,
        0,
        nz * 0.5,
    ]);
};

/** A stack of speaker cabinets, `tiers` high, facing +z, black with a ringed cone in each. */
export const addSpeakerStack = (context: ChunkContext, placement: PropPlacement, tiers = 3, width = 0.9): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const half = width / 2;
        for (let tier = 0; tier < tiers; tier++) {
            const [y0, y1] = [tier * 0.75, (tier + 1) * 0.75 - 0.01];
            mesh.roundedBox('clubSpeaker', [-half, y0, -0.4], [half, y1, 0.4], 0.02, 1);
            mesh.box('clubSpeakerCone', [-half + 0.05, y0 + 0.05, 0.4], [half - 0.05, y1 - 0.05, 0.415]);
            mesh.torus('metalDark', [0, (y0 + y1) / 2, 0.42], Math.min(0.3, half - 0.12), 0.025, { axis: 'z' });
            mesh.ellipsoid('clubSpeakerCone', [0, (y0 + y1) / 2, 0.43], [0.12, 0.12, 0.05], [0, 0, 1], 0, 8);
        }
        context.addBoxCollider({ x0: -half, z0: -0.4, x1: half, z1: 0.4 });
    });

/** A rope of velvet slung between brass posts from `from` to `to`, a post every metre and a half or so. */
export const addVelvetRope = (context: ChunkContext, from: Vec2, to: Vec2): void => {
    const { mesh } = context;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const posts = Math.max(2, Math.round(length / 1.5) + 1);
    const point = (t: number): Vec2 => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
    for (let post = 0; post < posts; post++) {
        const [x, z] = point(post / (posts - 1));
        mesh.cylinder('brass', [x, z], 0.15, [0, 0.03], { segments: 10 });
        mesh.cylinder('brass', [x, z], 0.022, [0.03, 0.95], { segments: 6 });
        mesh.sphere('brass', [x, 0.98, z], 0.05, 8);
        context.addCircleCollider([x, z], 0.12);
        if (post === posts - 1) continue;

        const [nx, nz] = point((post + 1) / (posts - 1));
        const sag = 0.16;
        const steps = 4;
        for (let step = 0; step < steps; step++) {
            const [t0, t1] = [step / steps, (step + 1) / steps];
            const drop = (t: number) => 0.88 - sag * Math.sin(Math.PI * t);
            mesh.tube(
                'clubRope',
                [x + (nx - x) * t0, drop(t0), z + (nz - z) * t0],
                [x + (nx - x) * t1, drop(t1), z + (nz - z) * t1],
                0.025,
                5,
            );
        }
    }
    context.addSegmentCollider(from, to, 0.08);
};

/** A DJ's table facing +z: a mixer between two decks, a laptop, a lamp, and a row of LEDs along its front. */
export const addDjBooth = (context: ChunkContext, placement: PropPlacement, width = 2.6): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const half = width / 2;
        mesh.roundedBox('clubSpeaker', [-half, 0, -0.45], [half, 1.02, 0.45], 0.02, 1);
        mesh.box('metalDark', [-half - 0.04, 1.02, -0.5], [half + 0.04, 1.06, 0.5]);
        addGlow(context, 'ledStrip', { behavior: clubCycle(0, 1.6) }, (slot) =>
            mesh.box(slot, [-half + 0.1, 0.8, 0.45], [half - 0.1, 0.84, 0.462]),
        );
        mesh.box('metalPaint', [-0.28, 1.06, -0.2], [0.28, 1.12, 0.22]);
        for (const knob of [-0.18, -0.06, 0.06, 0.18])
            mesh.cylinder('chrome', [knob, -0.02], 0.018, [1.12, 1.15], { segments: 6 });
        for (const side of [-1, 1]) {
            const x = side * 0.72;
            mesh.box('metalDark', [x - 0.3, 1.06, -0.25], [x + 0.3, 1.12, 0.27]);
            mesh.cylinder('rubber', [x - 0.04, 0.02], 0.2, [1.12, 1.135], { segments: 14 });
            mesh.cylinder('chrome', [x - 0.04, 0.02], 0.02, [1.135, 1.15], { segments: 6 });
        }
        mesh.box('plasticWhite', [half - 0.65, 1.06, -0.2], [half - 0.2, 1.08, 0.15]);
        mesh.box('screen', [half - 0.64, 1.09, -0.22], [half - 0.21, 1.4, -0.2]);
        context.addSurface({ x0: -half, z0: -0.45, x1: half, z1: 0.45 }, 1.06, 'counter');
        context.addBoxCollider({ x0: -half - 0.04, z0: -0.5, x1: half + 0.04, z1: 0.5 });
    });

/**
 * A mirror ball hung from the ceiling over `[x, z]`, and a ring of spots wheeling on the floor round it, each
 * lit for a moment in turn; with a `burst`, that many beams thrown off it through the haze.
 */
export const addMirrorBall = (
    context: ChunkContext,
    [x, z]: Vec2,
    radius = 0.55,
    spots = 12,
    options: { burst?: number } = {},
): void => {
    const { mesh } = context;
    const top = context.ceilingHeight;
    const y = top - 1.4 - radius;
    mesh.tube('metalDark', [x, y + radius, z], [x, top, z], 0.01, 4);
    mesh.cylinder('metalDark', [x, z], 0.14, [top - 0.3, top], { segments: 8 });
    mesh.sphere('clubMirrorBall', [x, y, z], radius, 14);
    for (let spot = 0; spot < spots; spot++) {
        const angle = (spot / spots) * Math.PI * 2;
        const ring = spot % 2 === 0 ? 3.1 : 5;
        const [sx, sz] = [x + Math.cos(angle) * ring, z + Math.sin(angle) * ring];
        const behavior = clubBlink(spot, spots / 2, 2.4, 0.3);
        addGlow(context, 'strobeLamp', { behavior }, (slot) => mesh.disc(slot, [sx, sz], [0, 0.14], 0.009));
    }
    context.addLight([x, y - 0.5, z], {
        color: 0xc8d0ff,
        candela: 12,
        behavior: { kind: 'pulse', periodSeconds: 3, minimum: 0.4 },
    });
    if (options.burst) addBallBurst(context, [x, y, z], radius, options.burst);
};

/** A mirror ball's burst: beams thrown off it every way, each catching the light for a moment in turn. */
const addBallBurst = (context: ChunkContext, centre: Vec3, radius: number, beams: number): void => {
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let beam = 0; beam < beams; beam++) {
        // Spread over the lower part of a sphere, from straight down to a little above level.
        const down = -0.95 + (beam / Math.max(1, beams - 1)) * 1.2;
        const ring = Math.sqrt(1 - down * down);
        const direction: Vec3 = [Math.cos(beam * golden) * ring, down, Math.sin(beam * golden) * ring];
        const from: Vec3 = [
            centre[0] + direction[0] * radius,
            centre[1] + direction[1] * radius,
            centre[2] + direction[2] * radius,
        ];
        const reach = reachInRoom(context, from, direction, 18);
        const to: Vec3 = [
            from[0] + direction[0] * reach,
            from[1] + direction[1] * reach,
            from[2] + direction[2] * reach,
        ];
        const animation = clubBlink(beam, 6, 1.6, 0.45);
        addBeam(context, from, to, [0.02, 0.16], { material: 'beamGlare', animation }, { fade: 0.35 });
    }
};

/**
 * A bank of four lamps in a black housing facing +z, hung at head height or on a truss: they flash full in
 * the eyes of whoever faces them, so the room whites out and leaves its shapes burnt on the dark.
 */
export const addBlinder = (context: ChunkContext, placement: PropPlacement, behavior: LightBehavior): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        mesh.roundedBox('clubSpeaker', [-0.48, -0.26, -0.16], [0.48, 0.26, 0.04], 0.02, 1);
        for (const [x, y] of [
            [-0.23, 0.12],
            [0.23, 0.12],
            [-0.23, -0.12],
            [0.23, -0.12],
        ] as Vec2[]) {
            mesh.tube('metalDark', [x, y, 0.02], [x, y, 0.09], 0.105, 10);
            addGlow(context, 'blinderLamp', { behavior }, (slot) =>
                mesh.tube(slot, [x, y, 0.06], [x, y, 0.07], 0.085, 10, true),
            );
        }
        context.addLight([0, 0, 1.2], { color: 0xfff0d8, candela: 40, behavior });
    });

/**
 * A jet of CO2 fired up from `base` to `height`: a column of white cloud widening as it climbs, there in a
 * burst `step` of `steps` round the period and gone again, the light inside it flashing with it.
 */
export const addCo2Jet = (context: ChunkContext, base: Vec3, height: number, step: number, steps: number): void => {
    const [x, y, z] = base;
    const animation = clubBlink(step, steps, 5.2, 0.16);
    context.mesh.box('metalDark', [x - 0.1, y, z - 0.1], [x + 0.1, y + 0.18, z + 0.1]);
    const rise = Math.min(height, context.ceilingHeight - y - 0.2);
    const stages: [number, number, number, number][] = [
        [0.18, 0.06, 0.32, 0.25],
        [0.5, 0.25, 0.6, 0.6],
        [0.85, 0.6, 0.95, 0.85],
    ];
    let from = y + 0.18;
    for (const [share, near, far, fade] of stages) {
        const to = y + rise * share;
        addBeam(
            context,
            [x, from, z],
            [x, to, z],
            [near, far],
            { material: 'co2Plume', animation },
            { sides: 6, fade },
        );
        from = to;
    }
    context.addLight([x, y + rise * 0.4, z], { color: 0xdfe8ff, candela: 26, behavior: animation });
};

/**
 * A ceiling of LED dots over `rect` at `height`, in rows across `axis`, each row a few colours along from
 * the last, so waves of colour roll across overhead.
 */
export const addLedDots = (
    context: ChunkContext,
    rect: Rect,
    height: number,
    axis: 'x' | 'z',
    spacing: Vec2 = [0.55, 0.22],
): void => {
    const [rowGap, dotGap] = spacing;
    const [rowFrom, rowTo] = axis === 'x' ? [rect.z0, rect.z1] : [rect.x0, rect.x1];
    const [dotFrom, dotTo] = axis === 'x' ? [rect.x0, rect.x1] : [rect.z0, rect.z1];
    const half = 0.025;
    const rows = Math.floor((rowTo - rowFrom) / rowGap);
    for (let row = 0; row <= rows; row++) {
        const across = rowFrom + row * rowGap;
        const slot = { material: 'ledDot' as const, animation: clubCycle(row % 6, 0.9) };
        for (let along = dotFrom + ((row % 2) * dotGap) / 2; along <= dotTo; along += dotGap) {
            const [x, z] = axis === 'x' ? [along, across] : [across, along];
            context.mesh.quad(
                slot,
                [
                    [x - half, height, z - half],
                    [x + half, height, z - half],
                    [x + half, height, z + half],
                    [x - half, height, z + half],
                ],
                [0, -1, 0],
            );
        }
    }
    for (let lamp = 0; lamp < 2; lamp++)
        context.addLight([rect.x0 + (rect.x1 - rect.x0) * (0.3 + lamp * 0.4), height - 1.2, (rect.z0 + rect.z1) / 2], {
            color: clubColors[lamp * 4],
            candela: 10,
            behavior: clubCycle(lamp * 3, 0.9),
        });
};

/**
 * Bars of light set into the ceiling over `rect` at `height` in chevrons pointing along `axis`, chasing one
 * row after the next down it.
 */
export const addLightBars = (context: ChunkContext, rect: Rect, height: number, axis: 'x' | 'z', gap = 1.1): void => {
    const [from, to] = axis === 'x' ? [rect.x0, rect.x1] : [rect.z0, rect.z1];
    const [left, right] = axis === 'x' ? [rect.z0, rect.z1] : [rect.x0, rect.x1];
    const middle = (left + right) / 2;
    const point = (along: number, across: number): Vec3 =>
        axis === 'x' ? [along, height, across] : [across, height, along];
    const rows = Math.floor((to - from) / gap);
    for (let row = 0; row < rows; row++) {
        const along = from + (row + 0.5) * gap;
        const slot = { material: 'ledBar' as const, animation: clubBlink(row, 8, 1.2, 0.4) };
        for (const side of [-1, 1]) {
            const outer = middle + side * (right - left) * 0.42;
            context.mesh.tube(slot, point(along - 0.6, outer), point(along, middle + side * 0.25), 0.025, 5);
        }
    }
};

/** Clouds of smoke: slabs of glowing air at several heights over `rect`, seen best from below or above. */
export const addSmokeBank = (context: ChunkContext, rect: Rect, heights: readonly number[]): void => {
    const centre: Vec2 = [(rect.x0 + rect.x1) / 2, (rect.z0 + rect.z1) / 2];
    const radii: Vec2 = [(rect.x1 - rect.x0) / 2, (rect.z1 - rect.z0) / 2];
    const segments = 12;
    heights.forEach((height, layer) => {
        for (let segment = 0; segment < segments; segment++) {
            const rim = (index: number): Vec3 => {
                const angle = ((index + layer * 0.5) / segments) * Math.PI * 2;
                return [centre[0] + Math.cos(angle) * radii[0], height, centre[1] + Math.sin(angle) * radii[1]];
            };
            context.mesh.smoothTriangle(
                'clubSmoke',
                [[centre[0], height, centre[1]], rim(segment), rim(segment + 1)],
                [
                    [0, 1, 0],
                    [0, 1, 0],
                    [0, 1, 0],
                ],
                [0, 1, 0],
                [
                    [0.5, 1],
                    [0.02, 1],
                    [0.02, 1],
                ],
            );
        }
    });
};

/**
 * A smoke machine's billows rolling over the floor of `rect`: `billows` low domes of smoke, each lit in the
 * club's colours as they change, so the light seems to catch in the smoke and wander through it.
 */
export const addPartySmoke = (context: ChunkContext, rect: Rect, billows: number): void => {
    const { random } = context;
    const sides = 9;
    const rings = 3;
    for (let billow = 0; billow < billows; billow++) {
        const radius = random.range(1, 2.2);
        const [x, z] = [
            random.range(rect.x0 + radius, Math.max(rect.x0 + radius, rect.x1 - radius)),
            random.range(rect.z0 + radius, Math.max(rect.z0 + radius, rect.z1 - radius)),
        ];
        const height = radius * random.range(0.3, 0.5);
        const spin = random.range(0, Math.PI * 2);
        const slot = { material: 'partySmoke', animation: clubCycle(billow % 3, 1.6 + (billow % 3) * 0.35) } as const;
        const point = (ring: number, side: number): [Vec3, Vec3] => {
            const polar = (ring / rings) * (Math.PI / 2);
            const azimuth = spin + (side / sides) * Math.PI * 2;
            const out: Vec3 = [
                Math.cos(polar) * Math.cos(azimuth),
                Math.sin(polar),
                Math.cos(polar) * Math.sin(azimuth),
            ];
            return [[x + out[0] * radius, out[1] * height, z + out[2] * radius], out];
        };
        for (let ring = 0; ring < rings; ring++)
            for (let side = 0; side < sides; side++) {
                const corners = [
                    point(ring, side),
                    point(ring, side + 1),
                    point(ring + 1, side + 1),
                    point(ring + 1, side),
                ];
                const quad: Quad = [corners[0][0], corners[1][0], corners[2][0], corners[3][0]];
                const normals: Quad = [corners[0][1], corners[1][1], corners[2][1], corners[3][1]];
                const [low, high] = [ring ? 0.3 + (ring / rings) * 0.5 : 0.04, 0.3 + ((ring + 1) / rings) * 0.5];
                context.mesh.smoothQuad(slot, quad, normals, [
                    [0.5, low],
                    [0.5, low],
                    [0.5, high],
                    [0.5, high],
                ]);
            }
    }
};

/**
 * A dancer frozen mid-move, cast in black lacquer unless in another `material`: a pose from the floor's few,
 * turned any way, meshed as finely as its `crowd` affords, and cast in a `style` of the dream's where the
 * crowd has lost itself.
 */
export const addDancer = (
    context: ChunkContext,
    placement: PropPlacement,
    pose: FigurePose,
    {
        crowd = 'loose',
        style,
        material = 'clubStatue',
    }: { crowd?: FigureCrowd; style?: FigureStyle; material?: MaterialKey } = {},
): void => addFigure(context, placement, { pose, material, outfit: {}, crowd, build: 'average', style });

/** Poses of those who stand and watch: arms folded, a word in the next one's ear, a finger, a phone held up, a glass. */
export const watchingPoses = [
    'armsCrossed',
    'whispering',
    'pointing',
    'filming',
    'drinking',
] as const satisfies readonly FigurePose[];

type WatchingPose = (typeof watchingPoses)[number];

/** What someone watching holds: a phone, its screen lit on their side and its lamp on yours, or a glass. */
const drawWatchersThing = ({ mesh }: ChunkContext, pose: WatchingPose): void => {
    if (pose === 'filming') {
        mesh.box('clubSpeaker', [-0.075, 1.5, 0.415], [0.075, 1.58, 0.425]);
        mesh.box('screenGlow', [-0.07, 1.505, 0.411], [0.07, 1.575, 0.415]);
        mesh.box('neonWhite', [-0.066, 1.558, 0.425], [-0.054, 1.57, 0.428]);
    }
    if (pose === 'drinking')
        mesh.cylinder('glass', [0.16, 0.34], 0.034, [1.27, 1.41], { segments: 6, topRadius: 0.04 });
};

/** Someone standing at the edge of the way in black lacquer, watching whoever comes down it, facing +z. */
export const addWatcher = (
    context: ChunkContext,
    placement: PropPlacement,
    pose: WatchingPose,
    crowd: FigureCrowd = 'packed',
): void => {
    addDancer(context, placement, pose, { crowd });
    context.withFrame(placement, () => drawWatchersThing(context, pose));
};

/** The styles a dancer is cast in where the crowd has lost itself: arms fanned out, heads stacked, none at all. */
export const hystericalStyles = [
    'manyArmed',
    'stackedHeads',
    'headless',
    'eggHead',
    'elongated',
    'melting',
] as const satisfies readonly FigureStyle[];

export const dancingPoses = [
    'dancingUp',
    'dancingSway',
    'dancingTwist',
    'dancingHands',
] as const satisfies readonly FigurePose[];
