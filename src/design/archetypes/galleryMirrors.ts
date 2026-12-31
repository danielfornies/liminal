import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../../construction/edgeFrame';
import { drawMirrored } from '../../construction/elements/mirrorImages';
import { signedArea } from '../../construction/MeshBatcher';
import { addFigure } from '../../construction/props/figures';
import { addGalleryBench, addStanchionRope, addWallLabel } from '../../construction/props/galleryProps';
import { addArmchair, addChandelier } from '../../construction/props/grandProps';
import { addFloorLamp } from '../../construction/props/homeProps';
import {
    addEndlessCabinet,
    drawShard,
    drawWell,
    type EndlessFigure,
    endlessCabinet,
    endlessFigures,
} from '../../construction/props/lightPieces';
import { drawPlinth, paintingFrameTrim } from '../../construction/props/sculptureProps';
import { addEmptyShoes } from '../../construction/props/uselessThings';
import { buildInteriorWall } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp } from '../../shared/math';
import { typedKeys } from '../../shared/objects';
import { SeededRandom } from '../../shared/random';
import { expandRect, rectAround, rectCorners, subtractRects } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';
import { evenLight, longestWall, undisturbed } from './galleryKit';
import {
    type AxisFrame,
    axisFrame,
    claimAcrossWays,
    claimNearMiddle,
    footprintOf,
    preferredAxis,
    turnsToward,
} from './recipes';

/**
 * The gallery's rooms of looking-glass. In each the mirror is wrong about one thing, and is right about all the rest. Where a
 * picture in a glass has to be sharp, or has to disagree, it is built behind it (`elements/mirrorImages.ts`).
 */

/** What the glass has got wrong: its statue has left, has turned its back, or its lamp is out. */
const mistakes = ['gone', 'turned', 'unlit'] as const;
type Mistake = (typeof mistakes)[number];

/** The frame that holds nothing: half its opening's width, how high that is, and how wide the wall round it. */
const emptyFrame = { half: 1.65, top: 3.3, wall: 5, height: 4.3, thick: 0.3 };

/** A gilt frame as big as a wall's opening, standing in it, moulded on both faces, along the current frame's x. */
const drawGreatFrame = ({ mesh }: ChunkContext): void => {
    const { half, top, thick } = emptyFrame;
    const trim = 0.24;
    const proud = thick / 2 + 0.09;
    const bars: [Vec2, Vec2][] = [
        [
            [-half - trim, 0],
            [-half, top + trim],
        ],
        [
            [half, 0],
            [half + trim, top + trim],
        ],
        [
            [-half, top],
            [half, top + trim],
        ],
    ];
    for (const [[x0, y0], [x1, y1]] of bars) {
        mesh.roundedBox('gold', [x0, y0, -proud], [x1, y1, proud], 0.03, 2);
        const inset = 0.07;
        mesh.roundedBox(
            'gold',
            [x0 + inset, y0 + (y0 ? inset : 0), -proud - 0.045],
            [x1 - inset, y1 - inset, proud + 0.045],
            0.02,
            1,
        );
    }
    mesh.box('gold', [-half, 0, -proud], [half, 0.025, proud], ['bottom']);
};

/** What stands before the frame, `beside` its middle and `off` it, turned by `yaw` from facing it. */
const setBefore = [
    { thing: 'chair', beside: -0.75, off: 2.3, yaw: 0.35 },
    { thing: 'statue', beside: 0.95, off: 2.9, yaw: -0.2 },
    { thing: 'lamp', beside: -1.45, off: 3.15, yaw: 0 },
    { thing: 'bench', beside: 0, off: 4.75, yaw: 0 },
] as const;

/**
 * Sets out what stands before the empty frame across the middle of `frame`'s axis, and sets it all out again behind it as a
 * glass would show it, with one mistake on one side or the other.
 */
const setOutTwice = (context: ChunkContext, frame: AxisFrame): void => {
    const { random, mesh } = context;
    const middle = context.size / 2;
    const mistake: Mistake = random.pick(mistakes);
    const wrong = random.pick([-1, 1] as const);
    const pose = random.pick(['reaching', 'standing', 'pointing'] as const);
    const stone = random.pick(['marbleStatuary', 'bronze'] as const);
    const cover = random.pick(['velvet', 'grandVelvetGreen', 'grandVelvetBlue'] as const);
    const seed = random.integer(1, 1e9);
    const draw = (thing: (typeof setBefore)[number]['thing'], isWrong: boolean): void => {
        const here: PropPlacement = { position: [0, 0], turns: 0 };
        if (thing === 'chair') addArmchair(context, here, cover);
        else if (thing === 'bench') addGalleryBench(context, here, 2.4);
        else if (thing === 'lamp') addFloorLamp(context, here, !(isWrong && mistake === 'unlit'));
        else {
            const plinth = drawPlinth(mesh, 'marbleBlack', 0.36, 0.42, 'plain');
            context.addBoxCollider(rectAround([0, 0], 0.38));
            if (isWrong && mistake === 'gone') return;

            addFigure(
                context,
                {
                    position: [0, 0],
                    turns: isWrong && mistake === 'turned' ? 2 : 0,
                    elevation: plinth,
                    decay: 'whole',
                },
                { pose, material: stone, build: 'average', outfit: {} },
            );
        }
    };
    for (const side of [-1, 1] as const) {
        const turns = frame.facingAlong(side === 1 ? -1 : 1);
        const rug = frame.rect(side === 1 ? [middle + 1.1, middle + 3.7] : [middle - 3.7, middle - 1.1], [
            middle - 1.9,
            middle + 1.7,
        ]);
        context.placement.reserve(expandRect(rug, 0.4));
        mesh.level('gallerySalonRed', rug, 0.012);
        setBefore.forEach(({ thing, beside, off, yaw }, index) => {
            const position = frame.point(middle + side * off, middle + beside);
            const place = { position, turns, decay: 'whole', pose: { yaw: side * yaw } } as const;
            if (thing === 'bench' && !context.placement.claim(footprintOf(place, [2.4, 0.7]), { ignoreWays: true }))
                return;

            context.withRandom(new SeededRandom(seed + index), () =>
                context.withFrame(place, () => {
                    if (side === 1) drawMirrored(mesh, () => draw(thing, wrong === side));
                    else draw(thing, wrong === side);
                }),
            );
        });
    }
};

/**
 * The mirror with nothing in it: a great gilt frame in a wall of its own, an armchair, a statue, a lamp and a bench before
 * it, and all of them again in the glass, the wrong way round. There is no glass. It can be walked through, and on the other
 * side something is not as it is on this one.
 */
const emptyMirror: Archetype = {
    zone: 'gallery',
    label: 'The mirror with nothing in it',
    weight: 1.4,
    takesStairs: false,
    keepsSquare: true,
    build: undisturbed((context) => {
        const { random, size } = context;
        context.wallIn(random.pick(['galleryGreen', 'galleryOxblood', 'galleryBlue', 'galleryOchre']));
        evenLight(context, 0.28);
        const middle = size / 2;
        const { half, top, wall, height, thick } = emptyFrame;
        const wallOf = (frame: AxisFrame) =>
            frame.rect([middle - thick / 2, middle + thick / 2], [middle - wall, middle + wall]);
        const preferred = preferredAxis(context);
        const frame = [axisFrame(preferred), axisFrame(preferred === 'x' ? 'z' : 'x')].find((frame) =>
            claimAcrossWays(context, wallOf(frame), { round: 0.8 }),
        );
        if (!frame) return;

        const shade = context.info.zone.materials.wallUpper;
        buildInteriorWall(context, frame.point(middle, middle - wall), frame.point(middle, middle + wall), {
            thickness: thick,
            height,
            openings: [{ start: middle - half, end: middle + half, height: top }],
            finish: { lower: shade, upper: shade, wainscotHeight: 0 },
        });
        context.withFrame({ position: frame.point(middle, middle), turns: frame.facingAlong(1), decay: 'whole' }, () =>
            drawGreatFrame(context),
        );
        for (const beside of [-half - 0.12, half + 0.12])
            context.addBoxCollider(rectAround(frame.point(middle, middle + beside), 0.24));

        setOutTwice(context, frame);
    }),
};

/** The four sides of a border `wide` round `rect`, each its own rect, none over another. */
const rimOf = (rect: Rect, wide: number): Rect[] => subtractRects(expandRect(rect, wide), [rect]);

/** The pool a dead chandelier hangs over: half its width, its kerb, and how far down its water stands. */
const litPool = { half: 3, kerb: 0.38, high: 0.4, water: 0.1 };

/**
 * The reflection that stayed lit: a chandelier hangs dead over a black pool, and in the water, upside down under its own
 * ceiling, it burns, and lights the room from below.
 */
const litReflection: Archetype = {
    zone: 'gallery',
    label: 'The reflection that stayed lit',
    weight: 1.4,
    takesStairs: false,
    holdsOddities: false,
    build: undisturbed((context) => {
        const { random, mesh, ceilingHeight, size } = context;
        const wall = random.pick(['galleryBlue', 'galleryCharcoal', 'galleryOxblood', 'galleryGreen'] as const);
        context.finishIn({ wallLower: wall, wallUpper: wall, floor: 'galleryDarkOak' });
        const { half, kerb, high, water } = litPool;
        const at = claimNearMiddle(context, half + kerb, 1.1);
        if (!at) {
            addChandelier(context, [size / 2, size / 2], 2.5, 1.1);
            return;
        }
        const pool = rectAround(at, half);
        context.floorHoles.push(pool);
        // The room in the water: its walls going down, and its ceiling at the bottom of them.
        const under = -ceilingHeight - 2 * water;
        const outer = rectCorners(pool);
        mesh.wall(wall, outer, [under, 0], signedArea(outer) > 0 ? 1 : -1, { closed: true });
        mesh.polygon('galleryCeiling', outer, under, 'up');
        mesh.level('wetFilm', pool, -water);
        for (const edge of rimOf(pool, kerb))
            mesh.roundedBox('marbleBlack', [edge.x0, 0, edge.z0], [edge.x1, high, edge.z1], 0.02, 1);
        context.addBoxCollider(expandRect(pool, kerb));

        const [bottom, radius] = [2.5, 1.25];
        addChandelier(context, at, bottom, radius, ceilingHeight, false);
        context.withFrame(
            { position: at, turns: 0, elevation: -2 * water, decay: 'whole', pose: { pitch: Math.PI } },
            () => addChandelier(context, [0, 0], bottom, radius, ceilingHeight),
        );
        context.addLight([at[0], -1.4, at[1]], { color: 0xffd59a, candela: 46, behavior: steadyLight });
        context.addLight([at[0], 1.2, at[1]], { color: 0xffd59a, candela: 9, behavior: steadyLight });
        context.addSight(at, half, 'wondrous');
    }),
};

/** A shard's place in a burst that has stopped: how far out of the frame it has come, where, and how big it is. */
const burstShard = (random: SeededRandom, [wide, tall]: Vec2, centre: number, along: number) => {
    const out = 0.12 + along ** 1.5 * 8.4;
    const spread = 1 + out * 0.24;
    const [across, up] = [random.range(-0.5, 0.5) * wide, random.range(-0.5, 0.5) * tall];
    return {
        across: across * spread,
        up: centre + up * spread + Math.min(out, 5) * 0.26,
        out,
        size: lerp(0.6, 0.24, along) * random.range(0.6, 1.35),
        tumble: Math.min(1.5, 0.1 + out * 0.35),
    };
};

/** What is left of a looking-glass in its frame, before a wall at the frame's back: teeth all round, and the black behind. */
const drawBrokenGlass = (context: ChunkContext, [wide, tall]: Vec2, bottom: number): void => {
    const { mesh, random } = context;
    const trim = paintingFrameTrim('gold', wide);
    const [half, top] = [wide / 2, bottom + tall];
    mesh.box('galleryBlack', [-half, bottom, 0], [half, top, 0.02], ['n']);
    for (const [from, to] of [
        [
            [-half - trim, bottom - trim],
            [-half, top + trim],
        ],
        [
            [half, bottom - trim],
            [half + trim, top + trim],
        ],
        [
            [-half, top],
            [half, top + trim],
        ],
        [
            [-half, bottom - trim],
            [half, bottom],
        ],
    ] as [Vec2, Vec2][])
        mesh.roundedBox('gold', [...from, 0], [...to, 0.11], 0.02, 2);
    const rim: Vec2[] = [
        [-half, bottom],
        [half, bottom],
        [half, top],
        [-half, top],
    ];
    const middle: Vec2 = [0, (bottom + top) / 2];
    rim.forEach((from, index) => {
        const to = rim[(index + 1) % 4];
        const teeth = Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / 0.42);
        for (let tooth = 0; tooth < teeth; tooth++) {
            if (random.chance(0.2)) continue;

            const at = (share: number): Vec2 => [lerp(from[0], to[0], share), lerp(from[1], to[1], share)];
            const [a, b] = [at(tooth / teeth), at((tooth + 1) / teeth)];
            const root = at((tooth + random.range(0.2, 0.8)) / teeth);
            const reach = random.range(0.12, 0.42);
            const tip: Vec2 = [lerp(root[0], middle[0], reach), lerp(root[1], middle[1], reach)];
            mesh.triangle(
                'mirrorSilver',
                [a, b, tip].map(([x, y]): Vec3 => [x, y, 0.045]) as [Vec3, Vec3, Vec3],
                [0, 0, 1],
            );
        }
    });
};

/**
 * The mirror that stopped breaking: a great looking-glass has burst out of its frame into the room, from behind, and got no
 * further. Its pieces hang in the air the length of the hall, each with a piece of the room in it.
 */
const heldBreak: Archetype = {
    zone: 'gallery',
    label: 'The mirror that stopped breaking',
    weight: 1.4,
    takesStairs: false,
    keepsSquare: true,
    build: undisturbed((context) => {
        const { random, mesh } = context;
        context.wallIn(random.pick(['galleryOxblood', 'galleryOchre', 'galleryBlue']));
        evenLight(context, 0.5);
        const glass: Vec2 = [2.7, 3.3];
        const wall = longestWall(context, glass[0] + 1) ?? longestWall(context, 1.2);
        if (!wall) return;

        const { side, span } = wall;
        const wide = Math.min(glass[0], span[1] - span[0] - 0.7);
        const along = Math.min(span[1] - wide / 2 - 0.5, Math.max(span[0] + wide / 2 + 0.5, context.size / 2));
        const [x, , z] = wallFacePoint(side, along, 0, 0);
        const [nx, , nz] = wallFaceNormal(side);
        const placement: PropPlacement = { position: [x, z], turns: turnsToward([nx, nz]), decay: 'whole' };
        const roped = 2.5;
        const front = footprintOf({ ...placement, position: [x + (nx * roped) / 2, z + (nz * roped) / 2] }, [
            wide + 0.9,
            roped,
        ]);
        const isRoped = context.placement.claim(front, { ignoreWays: true, borderMargin: 0, ignoreCorners: true });
        context.mountOnWall(side, [along - wide / 2 - 0.3, along + wide / 2 + 0.3], [0.3, 5]);
        addWallLabel(context, side, along + wide / 2 + 0.75);
        context.withFrame(placement, () => {
            drawBrokenGlass(context, [wide, glass[1]], 0.75);
            const pieces = 230;
            for (let piece = 0; piece < pieces; piece++) {
                const { across, up, out, size, tumble } = burstShard(random, [wide, glass[1]], 2.4, piece / pieces);
                const turned = [0, 1, 2].map(() => random.range(-tumble, tumble));
                // Past the rope nothing hangs lower than a raised hand.
                if (out > roped - 0.3 && up < 2.35) continue;
                if (up < 0.25 || up > context.ceilingHeight - 0.35 || (!isRoped && up < 2.35)) continue;

                mesh.withFrame(
                    {
                        position: [across, out],
                        turns: 0,
                        pose: { pitch: turned[0], yaw: turned[1], roll: turned[2] },
                    },
                    () => drawShard(mesh, random, size),
                    up,
                );
            }
            if (!isRoped) return;

            const half = wide / 2 + 0.4;
            addStanchionRope(context, [-half, 0.35], [-half, roped - 0.12]);
            addStanchionRope(context, [-half, roped - 0.12], [half, roped - 0.12]);
            addStanchionRope(context, [half, roped - 0.12], [half, 0.35]);
            context.addBoxCollider({ x0: -half, z0: 0, x1: half, z1: roped - 0.1 }, { top: 1 });
        });
        context.addSight([x + nx * 2, z + nz * 2], 2, 'wondrous');
    }),
};

/** The lights a dark room of endless things burns in. */
const endlessLights = [
    'neonWhite',
    'neonCyan',
    'neonPink',
    'neonAmber',
    'neonViolet',
    'neonGreen',
] as const satisfies MaterialKey[];

/**
 * The well with no end: a pane let into the middle of a black floor, and under it square after square of light going down for
 * ever, and over it the same squares going up. It holds. Somebody is standing on the underside of it.
 */
const endlessWell: Archetype = {
    zone: 'gallery',
    label: 'The well with no end',
    weight: 1.3,
    takesStairs: false,
    build: undisturbed((context) => {
        const { random, mesh, ceilingHeight, size } = context;
        context.finishIn({
            floor: 'galleryBlackGlass',
            wallLower: 'galleryCharcoal',
            wallUpper: 'galleryCharcoal',
            ceiling: 'galleryBlack',
        });
        const half = 1.9;
        const at: Vec2 = claimNearMiddle(context, half + 0.2) ?? [size / 2, size / 2];
        const light = random.pick(endlessLights);
        const mouth = rectAround(at, half);
        context.floorHoles.push(mouth);
        context.ceilingHoles.push(mouth);
        const shape = { half, layers: 15, shrink: 0.86 };
        drawWell(context, [at[0], -0.03, at[1]], true, light, { ...shape, depth: 7.2 });
        drawWell(context, [at[0], ceilingHeight, at[1]], false, light, { ...shape, depth: 4.6 });
        mesh.level('clearPane', mouth, 0);
        for (const edge of rimOf(mouth, 0.05)) mesh.box('chrome', [edge.x0, -0.02, edge.z0], [edge.x1, 0.006, edge.z1]);
        context.addFloorRegion(mouth, 0);
        const stood = random.range(0, Math.PI * 2);
        context.withFrame(
            {
                position: [at[0] + Math.cos(stood) * 0.55, at[1] + Math.sin(stood) * 0.55],
                turns: 0,
                elevation: -0.012,
                pose: { pitch: Math.PI, yaw: stood },
            },
            () =>
                addEmptyShoes(
                    context,
                    { position: [0, 0], turns: 0 },
                    { material: random.pick(['lacquerRed', 'linen', 'grandLeather'] as const), boots: false },
                ),
        );
        for (const y of [-0.5, ceilingHeight - 0.6])
            context.addLight([at[0], y, at[1]], { color: 0xdfe8ff, candela: 14, behavior: steadyLight });
        context.addSight(at, half, 'wondrous');
    }),
};

/**
 * For ever, in forty centimetres: six black cabinets in a dark hall, no deeper than wardrobes, in each of them a doorway, a
 * ring or a house drawn in light and going back out of sight, and on the back of each a looking-glass.
 */
const shallowForever: Archetype = {
    zone: 'gallery',
    label: 'For ever, in forty centimetres',
    weight: 1.3,
    takesStairs: false,
    build: undisturbed((context) => {
        const { random, size } = context;
        context.finishIn({
            floor: 'galleryBlackGlass',
            wallLower: 'galleryCharcoal',
            wallUpper: 'galleryCharcoal',
            ceiling: 'galleryBlack',
        });
        const frame = axisFrame(preferredAxis(context));
        const lights = random.shuffle([...endlessLights]);
        const others = typedKeys(endlessFigures).filter((figure) => figure !== 'door');
        const figures: EndlessFigure[] = random.shuffle(['door', ...random.shuffle(others).slice(0, 5)]);
        [3.4, 8, 12.6].forEach((along, pair) =>
            ([-1, 1] as const).forEach((sign, place) => {
                const index = pair * 2 + place;
                const placement: PropPlacement = {
                    position: frame.point(along, size / 2 + sign * 3.5),
                    turns: frame.facingAcross(sign === 1 ? -1 : 1),
                    pose: { yaw: random.range(-0.16, 0.16) },
                };
                const { width, depth } = endlessCabinet;
                if (!claimAcrossWays(context, footprintOf(placement, [width + 0.2, depth + 0.4]), { round: 0.6 }))
                    return;

                addEndlessCabinet(
                    context,
                    placement,
                    figures[index],
                    lights[index],
                    index === 4 ? { kind: 'buzz' } : steadyLight,
                );
            }),
        );
    }),
};

export const galleryMirrorArchetypes = {
    emptyMirror,
    litReflection,
    heldBreak,
    endlessWell,
    shallowForever,
} satisfies Record<string, Archetype>;
