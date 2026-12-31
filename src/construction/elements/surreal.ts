import { IcosahedronGeometry, Matrix4 } from 'three';
import { furnitureOf } from '../../design/furnitureLooks';
import type { MaterialKey } from '../../materials/materialCatalog';
import { directionTo, distanceBetween } from '../../shared/geometry';
import { lerp } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import { rectArea } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../edgeFrame';
import type { Quad } from '../quads';
import { addPaintedDoor, addPropDoor, doorwayOnWall, type PaintedDoorway } from './paintedDoors';

/** What fills a door to nowhere, seen from its front: blinding light, a painted day sky, or nothing at all. */
export type DoorwayFill = 'light' | 'sky' | 'empty';

export type NowhereDoorOptions = {
    fill: DoorwayFill;
    width?: number;
    height?: number;
    /** The casing and the leaf. */
    material?: MaterialKey;
    /** Whether the leaf still hangs in the frame, swung open away from the front. */
    leaf?: boolean;
    /** How far open the leaf stands, in radians: anywhere from ajar to wide if left out. */
    stands?: number;
};

/** The door's casing and architraves, `half` wide inside and `height` tall, set `depth` either side of z = 0. */
const addCasing = (context: ChunkContext, material: MaterialKey, [half, height, depth]: Vec3): void => {
    const { mesh } = context;
    const casing = doorCasing;
    for (const x of [-half - casing, half])
        mesh.roundedBox(material, [x, -0.3, -depth], [x + casing, height, depth], 0.012, 1);
    mesh.roundedBox(material, [-half - casing, height, -depth], [half + casing, height + casing, depth], 0.012, 1);
    mesh.box(material, [-half, -0.3, -depth], [half, 0.015, depth]);
    const outer = half + casing + 0.08;
    const head = height + casing + 0.08;
    for (const z of [depth, -depth - 0.02]) {
        mesh.roundedBox(material, [-outer, -0.3, z], [-half - casing, head, z + 0.02], 0.006, 1);
        mesh.roundedBox(material, [half + casing, -0.3, z], [outer, head, z + 0.02], 0.006, 1);
        mesh.roundedBox(material, [-outer, height + casing, z], [outer, head, z + 0.02], 0.006, 1);
    }
    context.addBoxCollider({ x0: -half - casing, z0: -depth, x1: -half, z1: depth });
    context.addBoxCollider({ x0: half, z0: -depth, x1: half + casing, z1: depth });
};

/** Light or sky filling the opening, seen only from the front, and the glow it throws into the room. */
const addDoorwayFill = (context: ChunkContext, fill: Exclude<DoorwayFill, 'empty'>, [half, height]: Vec2): void => {
    const { random } = context;
    const corners: Quad = [
        [-half, 0.015, 0],
        [half, 0.015, 0],
        [half, height, 0],
        [-half, height, 0],
    ];
    // A window's worth of the painted sky, not all of it squeezed in.
    const [u0, v0] = [random.range(0, 0.8), random.range(0, 0.6)];
    const [u1, v1] = [u0 + (half * 2) / 9, v0 + height / 9];
    const uvs: [Vec2, Vec2, Vec2, Vec2] = [
        [u0, v0],
        [u1, v0],
        [u1, v1],
        [u0, v1],
    ];
    context.mesh.quad(fill === 'light' ? 'portalLight' : 'paintedSky', corners, [0, 0, 1], uvs);
    context.addLight([0, height * 0.5, 0.8], {
        color: fill === 'light' ? 0xfff1dc : 0xcfe2ff,
        candela: fill === 'light' ? 8 : 4,
        behavior: steadyLight,
    });
};

/** The leaf, left open away from the front on its hinge at the -x jamb, with its knobs. */
const addOpenLeaf = (
    context: ChunkContext,
    material: MaterialKey,
    [half, height, depth]: Vec3,
    swing = context.random.range(0.5, 1.4),
): void => {
    const { mesh } = context;
    const width = half * 2 - 0.02;
    const hinge: Vec2 = [-half + 0.01, -depth];
    const doorway: PaintedDoorway = {
        from: [hinge[0], 0.01, hinge[1]],
        to: [hinge[0] + width, 0.01, hinge[1]],
        height: height - 0.02,
        out: [0, 0, -1],
    };
    addPropDoor(context, doorway, { style: 'panel', stands: swing }, () => {
        const center: Vec3 = [hinge[0] + width / 2, height / 2, hinge[1]];
        mesh.orientedBox(material, center, [width, height - 0.02, 0.045], [0, 0, 0], 0.008);
        for (const out of [-0.04, 0.04])
            mesh.sphere('brass', [hinge[0] + width - 0.08, height * 0.48, hinge[1] + out], 0.03, 8);
    });
};

const doorCasing = 0.1;

/**
 * A cased door standing alone, facing +z. From the front its opening is full of light or sky; walk round
 * it and the same opening shows only the room behind, the leaf swung open into nothing. You can walk
 * through it, and nothing happens.
 */
export const addDoorToNowhere = (context: ChunkContext, placement: PropPlacement, options: NowhereDoorOptions): void =>
    context.withFrame(placement, () => {
        const { random } = context;
        const size: Vec3 = [
            (options.width ?? random.pick([0.8, 0.9, 0.9, 1, 1.2])) / 2,
            options.height ?? random.pick([2, 2.1, 2.1, 2.3, 2.6]),
            0.12,
        ];
        const material = options.material ?? random.pick(['doorFrame', 'doorFrame', 'woodPanel', 'teak'] as const);
        addCasing(context, material, size);
        // A worn mat laid before it, as if someone still came and went.
        if (random.chance(0.25))
            context.mesh.orientedBox(
                random.pick(['fabricDark', 'velvet'] as const),
                [random.range(-0.05, 0.05), 0.008, 0.45],
                [size[0] * 1.6, 0.016, 0.5],
                [0, random.range(-0.15, 0.15), 0],
                0.006,
            );
        if (options.fill !== 'empty') addDoorwayFill(context, options.fill, [size[0], size[1]]);
        if (options.leaf ?? true) addOpenLeaf(context, material, size, options.stands);
    });

/**
 * A little door no taller than a child, set in the wall at `side`, `along` metres down it. Light leaks
 * round its edge and under it, as if someone had left a lamp on on the other side.
 */
export const addTinyDoor = (
    context: ChunkContext,
    side: Side,
    along: number,
    width = context.random.pick([0.4, 0.5, 0.5, 0.62]),
    height = context.random.pick([0.7, 0.85, 0.85, 1.05]),
): void => {
    const { mesh, random } = context;
    const point = (a: number, y: number, depth: number) => wallFacePoint(side, a, y, depth);
    const [a0, a1] = [along - width / 2, along + width / 2];
    const casing = 0.06;
    mesh.box('doorFrame', point(a0 - casing, 0, 0), point(a0, height + casing, 0.05));
    mesh.box('doorFrame', point(a1, 0, 0), point(a1 + casing, height + casing, 0.05));
    mesh.box('doorFrame', point(a0, height, 0), point(a1, height + casing, 0.05));
    const gap = 0.022;
    addPaintedDoor(context, doorwayOnWall(side, [a1, a0 + gap], [0.018, height]), { style: 'panel' }, () => {
        mesh.box('woodPanel', point(a0 + gap, 0.018, 0), point(a1 - 0.004, height - 0.004, 0.035));
        for (const [y0, y1] of [
            [0.08, height * 0.45],
            [height * 0.52, height - 0.08],
        ])
            mesh.box('woodPanel', point(a0 + gap + 0.06, y0, 0.035), point(a1 - 0.06, y1, 0.042));
        mesh.sphere('brass', point(a0 + gap + 0.07, height * 0.48, 0.06), 0.022, 8);
    });
    const normal = wallFaceNormal(side);
    const glowStrip = (alongRange: Vec2, heights: Vec2) =>
        mesh.quad(
            'portalLight',
            [
                point(alongRange[0], heights[0], 0.004),
                point(alongRange[1], heights[0], 0.004),
                point(alongRange[1], heights[1], 0.004),
                point(alongRange[0], heights[1], 0.004),
            ],
            normal,
        );
    glowStrip([a0, a0 + gap], [0, height]);
    glowStrip([a0, a1], [0, 0.018]);
    // A step in front of it, or a letterbox, or a row of tiny hooks.
    const extra = random.weighted({ none: 3, step: 1, hooks: 1, plate: 1 });
    if (extra === 'step') mesh.box('doorFrame', point(a0 - 0.05, 0, 0), point(a1 + 0.05, 0.04, 0.18));
    else if (extra === 'plate')
        mesh.box('brass', point(along - 0.05, height * 0.72, 0.04), point(along + 0.05, height * 0.72 + 0.03, 0.05));
    else if (extra === 'hooks')
        for (const hook of [-0.18, 0, 0.18]) mesh.sphere('brass', point(along + hook, height + 0.13, 0.04), 0.014, 6);
    context.addLight(point(along, 0.12, 0.4), {
        color: random.pick([0xfff1da, 0xfff1da, 0xffe0b0, 0xe8f0ff]),
        candela: 1.4,
        behavior: steadyLight,
    });
};

/**
 * The painted frame of a window over `span` metres of a wall, between `heights`: architraves, a sill, bars between
 * its `panes` and a rail across them, `rail` of the way up. `point` is where a spot along the wall, up it and out
 * of it lies.
 */
export const drawWindowFrame = (
    mesh: ChunkContext['mesh'],
    point: (along: number, height: number, depth: number) => Vec3,
    { span: [a0, a1], heights: [y0, y1], panes, rail }: { span: Vec2; heights: Vec2; panes: number; rail: number },
): void => {
    const bar = 0.05;
    const piece = (along: Vec2, vertical: Vec2, depth: number) =>
        mesh.box('doorFrame', point(along[0], vertical[0], 0), point(along[1], vertical[1], depth));
    piece([a0 - 0.1, a0], [y0 - 0.1, y1 + 0.1], 0.1);
    piece([a1, a1 + 0.1], [y0 - 0.1, y1 + 0.1], 0.1);
    piece([a0, a1], [y1, y1 + 0.1], 0.1);
    piece([a0 - 0.16, a1 + 0.16], [y0 - 0.1, y0], 0.2);
    for (let pane = 1; pane < panes; pane++) {
        const along = a0 + ((a1 - a0) * pane) / panes;
        piece([along - bar / 2, along + bar / 2], [y0, y1], 0.05);
    }
    const across = lerp(y0, y1, rail);
    piece([a0, a1], [across - bar / 2, across + bar / 2], 0.05);
};

/** What a window onto a painted sky shows at each hour, and the light that falls in by it, for a square metre of it. */
const windowSkies = {
    day: { sky: 'paintedSky', light: 0xd6e6ff, candela: 2 },
    night: { sky: 'paintedNight', light: 0xb4c4e4, candela: 0.8 },
} as const;

/**
 * A window in the bare wall at `side` onto a bright afternoon sky, deep underground or in the dead of
 * night, or onto a moonlit one: a painted sky behind glazing bars, its light falling into the room.
 * @param span Metres along the wall.
 * @param heights Sill and head, in metres above the floor.
 */
export const addSkyWindow = (
    context: ChunkContext,
    side: Side,
    span: Vec2,
    heights: Vec2,
    hour: keyof typeof windowSkies = 'day',
): void => {
    const { sky, light, candela } = windowSkies[hour];
    const { mesh, random } = context;
    const [a0, a1] = span;
    const [y0, y1] = heights;
    const point = (along: number, height: number, depth = 0.008) => wallFacePoint(side, along, height, depth);
    const scale = 1 / 7;
    const [u0, v0] = [random.range(0, 0.6), random.range(0, 0.5)];
    const [u1, v1] = [u0 + (a1 - a0) * scale, v0 + (y1 - y0) * scale];
    mesh.quad(sky, [point(a0, y0), point(a1, y0), point(a1, y1), point(a0, y1)], wallFaceNormal(side), [
        [u0, v0],
        [u1, v0],
        [u1, v1],
        [u0, v1],
    ]);
    const panes = Math.max(2, Math.round((a1 - a0) / random.pick([0.6, 0.8, 0.8, 1.1])));
    drawWindowFrame(mesh, point, { span, heights, panes, rail: random.range(0.5, 0.72) });
    const area = (a1 - a0) * (y1 - y0);
    context.addLight(point((a0 + a1) / 2, (y0 + y1) / 2, 1.2), {
        color: light,
        candela: area * candela,
        behavior: steadyLight,
    });
};

/**
 * A painted sky across the ceiling over `rect`, framed by a thin moulding: a fair afternoon overhead in a
 * room with no way out to it. It lights the room a little, as an overcast day would.
 */
export const addPaintedSky = (context: ChunkContext, rect: Rect, height = context.ceilingHeight): void => {
    const { mesh } = context;
    mesh.level('paintedSky', rect, height - 0.008, 'down');
    const trim = 0.09;
    // Shallower than a light's housing, so where one crosses it their undersides never share a plane.
    const bottom = height - 0.06;
    mesh.box('doorFrame', [rect.x0 - trim, bottom, rect.z0 - trim], [rect.x1 + trim, height, rect.z0], ['top']);
    mesh.box('doorFrame', [rect.x0 - trim, bottom, rect.z1], [rect.x1 + trim, height, rect.z1 + trim], ['top']);
    mesh.box('doorFrame', [rect.x0 - trim, bottom, rect.z0], [rect.x0, height, rect.z1], ['top']);
    mesh.box('doorFrame', [rect.x1, bottom, rect.z0], [rect.x1 + trim, height, rect.z1], ['top']);
    const columns = Math.max(1, Math.round((rect.x1 - rect.x0) / 4));
    const rows = Math.max(1, Math.round((rect.z1 - rect.z0) / 4));
    const area = rectArea(rect);
    for (let column = 0; column < columns; column++) {
        for (let row = 0; row < rows; row++) {
            const x = lerp(rect.x0, rect.x1, (column + 0.5) / columns);
            const z = lerp(rect.z0, rect.z1, (row + 0.5) / rows);
            context.addLight([x, height - 0.6, z], {
                color: 0xd8e8ff,
                candela: (area / (columns * rows)) * 0.35,
                behavior: steadyLight,
                fill: true,
            });
        }
    }
};

/**
 * A boulder hanging in the air over `center`, flat on top and dragged to a blunt point beneath, as if
 * torn out of a cliff. Nothing holds it up.
 */
export const addFloatingRock = (
    context: ChunkContext,
    center: Vec3,
    radius: number,
    material: MaterialKey = 'sandstone',
): void => {
    const geometry = new IcosahedronGeometry(1, 2);
    const seed = context.random.integer(0, 2 ** 30);
    const position = geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
        const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
        // Hashed on the vertex itself, so the copies of a shared corner move together and faces stay closed.
        const key = [x, y, z].map((value) => Math.round(value * 1e4));
        const bump = 0.84 + 0.3 * hashUnit(seed, ...key);
        const stretch = y > 0 ? 0.5 : 1 - y * 0.7;
        position.setXYZ(i, x * bump * radius, y * bump * stretch * radius, z * bump * radius);
    }
    geometry.computeVertexNormals();
    context.mesh.geometry(material, geometry, new Matrix4().makeTranslation(...center), 'planar');
    // Now and then a few small stones hang near it, drawn along with it.
    if (context.random.chance(0.4))
        for (let stone = context.random.integer(1, 3); stone > 0; stone--) {
            const away = context.random.range(0, Math.PI * 2);
            const reach = radius * context.random.range(1.2, 1.9);
            context.mesh.ellipsoid(
                material,
                [
                    center[0] + Math.cos(away) * reach,
                    center[1] + context.random.range(-0.6, 0.4) * radius,
                    center[2] + Math.sin(away) * reach,
                ],
                [radius * 0.14, radius * 0.1, radius * 0.12],
                [0, 1, 0],
                away,
                7,
            );
        }
};

/**
 * A heavy curtain hanging in folds from a rod between `from` and `to`, from `heights[1]` down to just off
 * the floor at `heights[0]`. It hides nothing: there is only more room behind it.
 */
export const addCurtain = (
    context: ChunkContext,
    from: Vec2,
    to: Vec2,
    heights: Vec2,
    material: MaterialKey = 'velvet',
): void => {
    const length = distanceBetween(from, to);
    const [dx, dz] = directionTo(from, to);
    const folds = Math.max(4, Math.round(length / context.random.range(0.24, 0.4)));
    const depth = context.random.range(0.05, 0.11);
    const steps = folds * 6;
    const path = Array.from({ length: steps + 1 }, (_, step): Vec2 => {
        const t = step / steps;
        const wave = Math.sin(t * folds * Math.PI * 2) * depth;
        return [from[0] + dx * length * t - dz * wave, from[1] + dz * length * t + dx * wave];
    });
    context.mesh.wall(material, path, heights, 1, { smooth: true });
    context.mesh.wall(material, path, heights, -1, { smooth: true });
    const rod = heights[1] + 0.04;
    context.mesh.tube(
        'brass',
        [from[0] - dx * 0.1, rod, from[1] - dz * 0.1],
        [to[0] + dx * 0.1, rod, to[1] + dz * 0.1],
        0.022,
        8,
        true,
    );
    context.addSegmentCollider(from, to, 0.14, { bottom: heights[0], top: heights[1] });
};

/** The back of a plain chair between its posts, in one of its styles, a slat or a rail gone from it now and then. */
const drawChairBack = (
    context: ChunkContext,
    material: MaterialKey,
    back: 'board' | 'slats' | 'ladder' | 'spindles',
    postTop: number,
): void => {
    const { mesh, random } = context;
    if (back === 'board') {
        mesh.roundedBox(material, [-0.22, postTop - 0.17, -0.235], [0.22, postTop - 0.01, -0.195], 0.012, 1);
        if (random.chance(0.7)) mesh.box(material, [-0.18, 0.56, -0.225], [0.18, 0.6, -0.2]);
    } else if (back === 'slats') {
        mesh.box(material, [-0.19, postTop - 0.06, -0.23], [0.19, postTop, -0.19]);
        for (const x of [-0.12, 0, 0.12]) {
            if (random.chance(0.15)) continue;
            mesh.box(material, [x - 0.025, 0.52, -0.22], [x + 0.025, postTop - 0.06, -0.2]);
        }
    } else if (back === 'ladder') {
        for (const y of [postTop - 0.08, postTop - 0.22, postTop - 0.36]) {
            if (random.chance(0.12)) continue;
            mesh.box(material, [-0.19, y, -0.225], [0.19, y + 0.05, -0.2]);
        }
    } else {
        mesh.box(material, [-0.19, postTop - 0.05, -0.23], [0.19, postTop, -0.19]);
        for (const x of [-0.12, -0.04, 0.04, 0.12])
            if (random.chance(0.9)) mesh.tube(material, [x, 0.5, -0.21], [x, postTop - 0.05, -0.21], 0.012, 4);
    }
};

/** The seat of a chair at `top`, offered to sit on and to leave things on. */
const offerChairSeat = (context: ChunkContext, top: number): void => {
    context.addSeat([0, top, 0.02]);
    context.addSurface({ x0: -0.18, z0: -0.15, x1: 0.18, z1: 0.19 }, top, 'seat');
};

/**
 * The wood of one joiner's chair, facing +z, differing from the next in its legs (square, turned, splayed),
 * its back (a board, slats, rails), how much of it is left (a missing rung, a slat gone), its height and
 * whether a cushion was ever tied to its seat, unless `shape` settles its legs and back.
 */
const drawJoineryChair = (
    context: ChunkContext,
    material: MaterialKey,
    shape?: { legs: 'square' | 'round' | 'splayed'; back: 'board' | 'slats' | 'ladder' | 'spindles' },
): void => {
    const { mesh, random } = context;
    const legs = shape?.legs ?? random.pick(['square', 'square', 'round', 'splayed'] as const);
    const back = shape?.back ?? random.pick(['board', 'board', 'slats', 'ladder', 'spindles'] as const);
    const postTop = random.range(0.88, 1.0);
    const rung = random.pick([0.16, 0.16, 0.24]);
    for (const [x, z] of [
        [-0.19, -0.19],
        [0.19, -0.19],
        [-0.19, 0.19],
        [0.19, 0.19],
    ]) {
        if (legs === 'square') mesh.box(material, [x - 0.02, 0, z - 0.02], [x + 0.02, 0.44, z + 0.02]);
        else if (legs === 'round') mesh.tube(material, [x, 0, z], [x, 0.44, z], 0.022, 5);
        else mesh.taperedTube(material, [x * 1.15, 0, z * 1.15], [x, 0.44, z], [0.015, 0.024], 5);
    }
    // Rungs between the legs, one now and then fallen out.
    if (random.chance(0.88)) mesh.box(material, [-0.17, rung, -0.19], [0.17, rung + 0.03, -0.17]);
    if (random.chance(0.8)) mesh.box(material, [-0.17, rung, 0.17], [0.17, rung + 0.03, 0.19]);
    if (random.chance(0.15)) mesh.box(material, [-0.19, rung + 0.05, -0.17], [-0.17, rung + 0.08, 0.17]);
    const seat = random.range(0.035, 0.05);
    if (random.chance(0.2)) mesh.cylinder(material, [0, 0], 0.26, [0.47 - seat, 0.47], { segments: 10 });
    else mesh.roundedBox(material, [-0.23, 0.47 - seat, -0.23], [0.23, 0.47, 0.23], 0.012, 1);
    let top = 0.47;
    if (random.chance(0.22)) {
        top = 0.5;
        mesh.roundedBox(random.pick(['velvet', 'fabricDark'] as const), [-0.2, 0.47, -0.19], [0.2, top, 0.2], 0.012, 1);
    }
    for (const x of [-0.19, 0.19]) mesh.box(material, [x - 0.02, 0.47, -0.23], [x + 0.02, postTop, -0.19]);
    drawChairBack(context, material, back, postTop);
    // A carver now and then, with arms.
    if (random.chance(0.12))
        for (const x of [-0.21, 0.21]) {
            mesh.box(material, [x - 0.02, 0.62, -0.19], [x + 0.02, 0.65, 0.17]);
            mesh.box(material, [x - 0.015, 0.47, 0.15], [x + 0.015, 0.62, 0.18]);
        }
    offerChairSeat(context, top);
};

/** The four corners of a chair's seat, `reach` out from its middle. */
const chairCorners = (reach: number): Vec2[] => [
    [-reach, -reach],
    [reach, -reach],
    [-reach, reach],
    [reach, reach],
];

/** Gilt legs splayed out under a velvet seat, an upholstered back under a gilt crest. */
const drawGiltChair = (context: ChunkContext): void => {
    const { mesh } = context;
    for (const [x, z] of chairCorners(0.19))
        mesh.taperedTube('gold', [x * 1.2, 0, z * 1.2], [x, 0.44, z], [0.014, 0.026], 6);
    mesh.roundedBox('gold', [-0.23, 0.42, -0.23], [0.23, 0.45, 0.23], 0.01, 1);
    mesh.roundedBox('velvet', [-0.21, 0.45, -0.21], [0.21, 0.5, 0.21], 0.02, 1);
    for (const x of [-0.19, 0.19]) mesh.box('gold', [x - 0.018, 0.45, -0.23], [x + 0.018, 0.98, -0.195]);
    mesh.roundedBox('velvet', [-0.16, 0.6, -0.225], [0.16, 0.92, -0.2], 0.03, 1);
    mesh.roundedBox('gold', [-0.21, 0.95, -0.235], [0.21, 1, -0.19], 0.012, 1);
    offerChairSeat(context, 0.5);
};

/** A moulded shell seat and back on a frame of steel tube, the kind that stacks. */
const drawStackingChair = (context: ChunkContext): void => {
    const { mesh, random } = context;
    const frame = random.pick(['chrome', 'metalDark'] as const);
    const shell = random.pick(['plasticWhite', 'plasticBeige', 'plasticRed', 'fairTeal'] as const);
    for (const [x, z] of chairCorners(0.19)) mesh.tube(frame, [x * 1.06, 0, z * 1.1], [x, 0.43, z], 0.011, 5);
    mesh.roundedBox(shell, [-0.22, 0.43, -0.21], [0.22, 0.47, 0.22], 0.02, 1);
    for (const x of [-0.18, 0.18]) mesh.tube(frame, [x, 0.43, -0.2], [x, 0.85, -0.24], 0.011, 5);
    mesh.orientedBox(shell, [0, 0.74, -0.235], [0.42, 0.2, 0.03], [-0.12, 0, 0], 0.015);
    offerChairSeat(context, 0.47);
};

/** A chair hung out over its own runners on one bent steel tube, its seat and back of dark cloth. */
const drawCantileverChair = (context: ChunkContext): void => {
    const { mesh } = context;
    const tube = (from: Vec3, to: Vec3) => mesh.tube('chrome', from, to, 0.013, 6);
    for (const x of [-0.2, 0.2]) {
        tube([x, 0.013, -0.2], [x, 0.013, 0.22]);
        tube([x, 0.013, 0.22], [x, 0.43, 0.22]);
        tube([x, 0.43, 0.22], [x, 0.43, -0.2]);
        tube([x, 0.43, -0.2], [x, 0.85, -0.24]);
    }
    tube([-0.2, 0.013, -0.2], [0.2, 0.013, -0.2]);
    mesh.roundedBox('fabricDark', [-0.21, 0.43, -0.2], [0.21, 0.47, 0.22], 0.015, 1);
    mesh.orientedBox('fabricDark', [0, 0.7, -0.225], [0.4, 0.24, 0.03], [-0.1, 0, 0], 0.012);
    offerChairSeat(context, 0.47);
};

/** A block of cast concrete to sit on, a slab of panel standing behind it for a back. */
const drawBlockChair = (context: ChunkContext): void => {
    const { mesh } = context;
    mesh.box('megaConcrete', [-0.22, 0, -0.22], [0.22, 0.46, 0.22]);
    mesh.box('megaPanel', [-0.22, 0.46, -0.24], [0.22, 0.9, -0.18]);
    offerChairSeat(context, 0.46);
};

/** The kinds of chair, each drawn facing +z, its wood `material` where it is made of wood. */
const chairs = {
    joinery: (context, material) => drawJoineryChair(context, material),
    rustic: (context, material) => drawJoineryChair(context, material, { legs: 'round', back: 'ladder' }),
    gilt: drawGiltChair,
    stacking: drawStackingChair,
    cantilever: drawCantileverChair,
    block: drawBlockChair,
} satisfies Record<string, (context: ChunkContext, material: MaterialKey) => void>;

/** A kind of chair: which a zone sets round its tables is in `design/furnitureLooks.ts`. */
export type ChairKind = keyof typeof chairs;

/** One chair of the zone's own kind, facing +z. Offers the seat; leaves the collider to the caller. */
export const drawPlainChair = (context: ChunkContext, material: MaterialKey): void =>
    chairs[context.random.weighted(furnitureOf(context.info.record.zone).chair)](context, material);

/** A plain chair of the zone's own kind, facing +z, each one a little different from the last. */
export const addPlainChair = (context: ChunkContext, placement: PropPlacement, material: MaterialKey = 'teak'): void =>
    context.withFrame(placement, () => {
        drawPlainChair(context, material);
        context.addCircleCollider([0, 0], 0.27);
    });

/**
 * A plain chair knocked over, on its side or flat on its back, where it fell. It offers no seat, and its
 * collider stands in the upright frame, where it covers the floor the chair lies on.
 */
export const addToppledChair = (
    context: ChunkContext,
    placement: PropPlacement,
    material: MaterialKey = 'teak',
): void =>
    context.withFrame(placement, () => {
        const { mesh, random } = context;
        const side = random.chance(0.5) ? 1 : -1;
        context.withoutSeats(() => {
            if (random.chance(0.5)) {
                mesh.withFrame(
                    { position: [0, 0], turns: 0, pose: { roll: (side * Math.PI) / 2, yaw: random.range(-0.2, 0.2) } },
                    () => drawPlainChair(context, material),
                    0.25,
                );
                context.addCircleCollider([-side * 0.42, 0], 0.5);
            } else {
                mesh.withFrame(
                    { position: [0, 0], turns: 0, pose: { pitch: -Math.PI / 2, roll: random.range(-0.2, 0.2) } },
                    () => drawPlainChair(context, material),
                    0.25,
                );
                context.addCircleCollider([0, -0.42], 0.5);
            }
        });
    });

/** A framed window onto the painted sky in a wall flat's face at `front`, and the light it lets in. */
const addFlatWindow = (context: ChunkContext, front: number, height: number): void => {
    const { mesh } = context;

    const [x0, x1, y0, y1] = [-0.7, 0.7, 1, Math.min(height - 0.35, 2.2)];
    const glass = front + 0.003;
    const [u0, v0] = [context.random.range(0, 0.6), context.random.range(0, 0.5)];
    mesh.quad(
        'paintedSky',
        [
            [x0, y0, glass],
            [x1, y0, glass],
            [x1, y1, glass],
            [x0, y1, glass],
        ],
        [0, 0, 1],
        [
            [u0, v0],
            [u0 + 0.2, v0],
            [u0 + 0.2, v0 + (y1 - y0) / 7],
            [u0, v0 + (y1 - y0) / 7],
        ],
    );
    for (const [a, b] of [
        [
            [x0 - 0.08, y0 - 0.08],
            [x0, y1 + 0.08],
        ],
        [
            [x1, y0 - 0.08],
            [x1 + 0.08, y1 + 0.08],
        ],
        [
            [x0, y1],
            [x1, y1 + 0.08],
        ],
        [
            [-0.025, y0],
            [0.025, y1],
        ],
        [
            [x0, (y0 + y1) / 2 - 0.025],
            [x1, (y0 + y1) / 2 + 0.025],
        ],
    ] as [Vec2, Vec2][])
        mesh.box('doorFrame', [a[0], a[1], front], [b[0], b[1], front + 0.06]);
    mesh.box('doorFrame', [x0 - 0.14, y0 - 0.1, front], [x1 + 0.14, y0, front + 0.16]);
    context.addLight([0, (y0 + y1) / 2, 1], { color: 0xd6e6ff, candela: 5, behavior: steadyLight });
};

export type WallFlatOptions = {
    length: number;
    height: number;
    /** The papered face, at +z. */
    face?: MaterialKey;
    back?: MaterialKey;
    /** A framed window in the papered face, onto a sky that is not the one outside. */
    window?: boolean;
};

/**
 * One wall of a room with the room taken away: papered and skirted on its face (+z), bare behind, and
 * sometimes with a window in it onto a different sky.
 */
export const addWallFlat = (context: ChunkContext, placement: PropPlacement, options: WallFlatOptions): void =>
    context.withFrame(placement, () => {
        const { mesh } = context;
        const half = options.length / 2;
        const { height } = options;
        const thickness = 0.075;
        mesh.box(options.back ?? 'plaster', [-half, -0.3, -thickness], [half, height, thickness]);
        const front = thickness + 0.003;
        mesh.quad(
            options.face ?? context.random.pick(['wallpaper', 'wallpaper', 'damask', 'plasterWall'] as const),
            [
                [-half, 0.12, front],
                [half, 0.12, front],
                [half, height, front],
                [-half, height, front],
            ],
            [0, 0, 1],
        );
        mesh.box('doorFrame', [-half, -0.3, thickness], [half, 0.13, thickness + 0.02]);
        // A picture rail, a light switch, a socket with its flex dangling: the small marks of a lived-in wall.
        const { random } = context;
        if (random.chance(0.4))
            mesh.box('doorFrame', [-half, height - 0.25, thickness], [half, height - 0.22, thickness + 0.02]);
        if (random.chance(0.45)) {
            const x = random.range(-half + 0.4, half - 0.4);
            mesh.box('plasterWall', [x - 0.04, 1.15, front], [x + 0.04, 1.27, front + 0.012]);
        }
        if (random.chance(0.3)) {
            const x = random.range(-half + 0.4, half - 0.4);
            mesh.box('metalDark', [x - 0.04, 0.3, front], [x + 0.04, 0.38, front + 0.015]);
            mesh.tube('rubber', [x, 0.3, front + 0.01], [x + random.range(-0.2, 0.2), 0.02, front + 0.04], 0.006, 3);
        }
        context.addBoxCollider({ x0: -half, z0: -thickness, x1: half, z1: thickness + 0.02 });
        if (options.window) addFlatWindow(context, front, height);
    });
