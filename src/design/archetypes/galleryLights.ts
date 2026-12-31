import type { ChunkContext } from '../../construction/ChunkContext';
import { addGlow } from '../../construction/elements/lighting';
import { drawConeSide } from '../../construction/elements/lightVolumes';
import { drawShadowOf } from '../../construction/elements/mirrorImages';
import { addPlainChair, drawPlainChair } from '../../construction/elements/surreal';
import { drawFigure, type FigurePose } from '../../construction/props/figures';
import {
    addConeLamp,
    addDarkLamp,
    addFloorSpot,
    addKaleidoscope,
    addScatteredDoor,
} from '../../construction/props/lightPieces';
import { drawPlinth } from '../../construction/props/sculptureProps';
import { addLounger } from '../../construction/props/spaProps';
import { addEmptyShoes } from '../../construction/props/uselessThings';
import { polar } from '../../shared/geometry';
import { SeededRandom } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { flickeringLight, type LightBehavior, steadyLight } from '../../types/lights';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { undisturbed } from './galleryKit';
import {
    type AxisFrame,
    axisFrame,
    axisFrameTowards,
    claimAcrossWays,
    claimNearMiddle,
    footprintOf,
    preferredAxis,
} from './recipes';

/**
 * The gallery's rooms of light. In each the light does one thing that light does not do: it holds a roof up, it stands in
 * pieces, it comes out dark, it throws the shadow of something else.
 */

/** A low light all over a room, without a lamp to be seen that gives it. */
const lightFromNowhere = (context: ChunkContext, candela: number): void => {
    for (const x of [0.25, 0.75])
        for (const z of [0.25, 0.75])
            context.addLight([context.size * x, context.ceilingHeight - 1, context.size * z], {
                color: 0xf4f1ea,
                candela,
                behavior: steadyLight,
            });
};

/** How the hall of columns is measured: a shaft's radius, where it starts and ends, and how deep a beam lies on it. */
const order = { radius: 0.3, base: 0.5, neck: 4.75, beam: 0.62 } as const;

/** The stone of a column without its shaft: its foot on the floor, and its capital under the beam. */
const drawColumnEnds = ({ mesh }: ChunkContext): void => {
    const { radius, base, neck } = order;
    mesh.box('marbleWhite', [-0.48, 0, -0.48], [0.48, 0.18, 0.48], ['bottom']);
    mesh.lathe(
        'marbleWhite',
        [0, 0.18, 0],
        [
            [0.47, 0],
            [0.47, 0.08],
            [0.38, 0.13],
            [0.38, 0.17],
            [0.43, 0.22],
            [0.4, 0.28],
            [radius, base - 0.18],
            [0, base - 0.18],
        ],
        28,
    );
    mesh.lathe(
        'marbleWhite',
        [0, neck, 0],
        [
            [0, 0],
            [radius, 0],
            [radius + 0.05, 0.04],
            [radius, 0.08],
            [radius, 0.14],
            [0.47, 0.3],
            [0.47, 0.32],
        ],
        28,
    );
    mesh.box('marbleWhite', [-0.5, neck + 0.32, -0.5], [0.5, neck + 0.46, 0.5]);
};

/** A shaft of nothing but light from the foot of a column to its capital, and the glow in the air round it. */
const drawLitShaft = (context: ChunkContext, behavior: LightBehavior): void => {
    const { base, neck } = order;
    addGlow(context, 'chasmGlow', { behavior, lightPosition: [0, 2.4, 0], candela: 11 }, (slot) =>
        context.mesh.cylinder(slot, [0, 0], 0.2, [base, neck], { segments: 20, capped: false }),
    );
    const around = (y: number) => (angle: number) => {
        const [x, z] = polar([0, 0], angle, 0.42);
        return [x, y, z] as Vec3;
    };
    drawConeSide(context.mesh, { material: 'beamWhite', animation: behavior }, 20, {
        foot: around(base),
        head: around(neck),
        pictured: [0.6, 1],
    });
};

/**
 * A beam the length of the hall over the row of columns at `across`, in lengths from over one column to over the next. Those
 * that meet over the `failing` column lean on it, and have come down with it.
 */
const layBeam = (context: ChunkContext, frame: AxisFrame, across: number, failing: Vec2 | undefined): void => {
    const { mesh, size } = context;
    const { neck, beam } = order;
    const [top, sag] = [neck + 0.46, 0.16];
    const joints = [0.2, 2.7, 6.2, 9.8, 13.3, size - 0.2];
    const heightAt = (along: number) => (failing && failing[0] === along && failing[1] === across ? top - sag : top);
    joints.slice(1).forEach((to, index) => {
        const from = joints[index];
        const [a, b] = [from + 0.006, to - 0.006];
        const outline = [
            [a, heightAt(from)],
            [b, heightAt(to)],
            [b, heightAt(to) + beam],
            [a, heightAt(from) + beam],
        ] as const;
        const at = ([along, y]: readonly [number, number], beside: number): Vec3 => {
            const [x, z] = frame.point(along, across + beside);
            return [x, y, z];
        };
        const wide = 0.42;
        for (const face of [-1, 1]) {
            const [nx, nz] = frame.point(0, face);
            const [ox, oz] = frame.point(0, 0);
            mesh.quad('marbleWhite', outline.map((corner) => at(corner, face * wide)) as [Vec3, Vec3, Vec3, Vec3], [
                nx - ox,
                0,
                nz - oz,
            ]);
        }
        outline.forEach((corner, edge) => {
            const next = outline[(edge + 1) % 4];
            const [ex, ez] = frame.point(next[1] - corner[1], 0);
            const [ox, oz] = frame.point(0, 0);
            mesh.quad(
                'marbleWhite',
                [at(corner, -wide), at(next, -wide), at(next, wide), at(corner, wide)],
                [ex - ox, corner[0] - next[0], ez - oz],
            );
        });
    });
};

/**
 * Columns of light: a hall of marble columns, some of which are only light between a stone foot and a stone capital, and
 * hold their beams up as well as the rest. One of them is failing, and the beam over it has come down a little.
 */
const columnsOfLight: Archetype = {
    zone: 'gallery',
    label: 'Columns of light',
    weight: 1.3,
    takesStairs: false,
    build: undisturbed((context) => {
        const { random, mesh } = context;
        context.raiseCeiling(6.4);
        context.finishIn({
            floor: 'galleryGranite',
            wallLower: 'galleryCharcoal',
            wallUpper: 'galleryCharcoal',
            ceiling: 'galleryBlack',
        });
        const frame = axisFrame(preferredAxis(context));
        const { neck } = order;
        const seats = [2.7, 6.2, 9.8, 13.3].flatMap((along) => [4.3, 11.7].map((across): Vec2 => [along, across]));
        const standing = seats.filter((seat) =>
            claimAcrossWays(context, rectAround(frame.point(...seat), 0.55), { round: 0.4 }),
        );
        const shuffled = random.shuffle([...standing]);
        const lit = new Set(shuffled.slice(0, Math.ceil(standing.length * 0.55)));
        const failing = shuffled.find(([along]) => along > 3 && along < 13 && lit.has(shuffled[0])) ?? shuffled[0];
        lit.add(failing);
        for (const seat of standing) {
            const isFailing = seat === failing;
            context.withFrame({ position: frame.point(...seat), turns: frame.facingAlong(1), decay: 'whole' }, () => {
                drawColumnEnds(context);
                if (lit.has(seat)) drawLitShaft(context, isFailing ? flickeringLight : steadyLight);
                else
                    mesh.cylinder('marbleWhite', [0, 0], order.radius, [order.base, neck], {
                        topRadius: order.radius * 0.88,
                        segments: 28,
                        capped: false,
                    });
                context.addBoxCollider(rectAround([0, 0], 0.48));
            });
        }
        for (const across of [4.3, 11.7]) layBeam(context, frame, across, failing);
    }),
};

/**
 * The door that is there from one place: lengths of neon hang all over a black hall, each on its own wires and at a tilt of its
 * own. A pair of shoes stands at one end, and to whoever stands in them they are a door, standing open at the other.
 */
const doorFromOnePlace: Archetype = {
    zone: 'gallery',
    label: 'The door that is there from one place',
    weight: 1.4,
    takesStairs: false,
    build: undisturbed((context) => {
        const { random, size } = context;
        context.finishIn({
            floor: 'galleryBlackGlass',
            wallLower: 'galleryCharcoal',
            wallUpper: 'galleryCharcoal',
            ceiling: 'galleryBlack',
        });
        const along = axisFrame(preferredAxis(context));
        const frame = axisFrameTowards(random.pick([along.startSide, along.endSide]));
        const from = 2.1;
        context.withFrame(
            { position: frame.point(from, size / 2), turns: frame.facingAlong(1), decay: 'whole' },
            () => {
                addEmptyShoes(
                    context,
                    { position: [0, 0], turns: 0 },
                    { material: random.pick(['bootLeather', 'linen', 'lacquerRed'] as const), boots: false },
                );
                addScatteredDoor(context, {
                    eye: worldConfig.eyeHeight,
                    far: 11.6,
                    width: 2.9,
                    height: 4.7,
                    light: random.pick(['neonWhite', 'neonPink', 'neonCyan', 'neonAmber'] as const),
                });
            },
        );
    }),
};

/** The row of lamps: where each hangs along the room, how high its mouth is and how wide its light. */
const lampRow = { places: [2.6, 5.3, 8, 10.7, 13.4], mouth: 3.1, radius: 1.12 } as const;

/**
 * The lamp that shines dark: five lamps in a row in a white room, a chair under each. Four throw light. The other is switched
 * on as well, and throws a cone of dark, with a pool of it on the floor, and what can be seen of a chair.
 */
const lampThatShinesDark: Archetype = {
    zone: 'gallery',
    label: 'The lamp that shines dark',
    weight: 1.4,
    takesStairs: false,
    build: undisturbed((context) => {
        const { random, size } = context;
        context.wallIn('galleryWhite');
        const frame = axisFrame(preferredAxis(context));
        lightFromNowhere(context, 10);
        const { places, mouth, radius } = lampRow;
        const row = [size / 2, 5.4, 10.6, 4.2, 11.8].find((across) =>
            places.every((along) => context.isUnoccupied(rectAround(frame.point(along, across), 0.6))),
        );
        if (row === undefined) return;

        const dark = random.integer(1, places.length - 2);
        const seed = random.integer(1, 1e9);
        const facing = random.pick([-1, 1] as const);
        places.forEach((along, place) => {
            const at = frame.point(along, row);
            if (place === dark) addDarkLamp(context, at, mouth, radius);
            else addConeLamp(context, at, mouth, radius);
            // In the dark one, a chair stands half out of it.
            const chair: PropPlacement = {
                position: frame.point(along, row + (place === dark ? facing * 0.98 : 0)),
                turns: frame.facingAcross(facing),
                decay: 'whole',
            };
            if (context.placement.claim(footprintOf(chair, [0.7, 0.7]), { ignoreWays: true }))
                context.withRandom(new SeededRandom(seed), () => addPlainChair(context, chair, 'teak'));
        });
    }),
};

/** What stands on a plinth, and what its shadow is of. */
type Shadowed = { thing: ThingName; shadow: ThingName };

/** The things there are to throw a shadow, each drawn standing on 0 and facing +z. */
const things = {
    nothing: () => {},
    ball: ({ mesh }: ChunkContext) => mesh.sphere('marbleBlack', [0, 0.24, 0], 0.24, 24),
    block: ({ mesh }: ChunkContext) => mesh.box('marbleBlack', [-0.22, 0, -0.22], [0.22, 0.44, 0.22]),
    chair: (context: ChunkContext) => scaled(context, 0.8, () => drawPlainChair(context, 'teak')),
    sitter: (context: ChunkContext) => {
        scaled(context, 0.8, () => drawPlainChair(context, 'teak'));
        figure('seated', 0.8)(context);
    },
    standing: (context: ChunkContext) => figure('standing', 0.62)(context),
    reaching: (context: ChunkContext) => figure('reaching', 0.62)(context),
    dancing: (context: ChunkContext) => figure('dancingUp', 0.62)(context),
    mourning: (context: ChunkContext) => figure('mourning', 0.62)(context),
} as const satisfies Record<string, (context: ChunkContext) => void>;
type ThingName = 'nothing' | 'ball' | 'block' | 'chair' | 'sitter' | 'standing' | 'reaching' | 'dancing' | 'mourning';

const scaled = ({ mesh }: ChunkContext, scale: number, draw: () => void): void =>
    mesh.withFrame({ position: [0, 0], turns: 0, pose: { scale } }, draw);

const figure =
    (pose: FigurePose, scale: number) =>
    (context: ChunkContext): void =>
        scaled(context, scale, () =>
            drawFigure(context.mesh, pose, 'bronze', 'classical', undefined, 'average', 'packed'),
        );

const mismatches: readonly Shadowed[] = [
    { thing: 'chair', shadow: 'sitter' },
    { thing: 'ball', shadow: 'block' },
    { thing: 'standing', shadow: 'reaching' },
    { thing: 'nothing', shadow: 'mourning' },
    { thing: 'block', shadow: 'ball' },
    { thing: 'mourning', shadow: 'dancing' },
    { thing: 'dancing', shadow: 'chair' },
];

/** The screen the shadows fall on, and how far before it the plinths stand and the lamps beyond them. */
const screen = { long: 10.4, high: 5, thick: 0.3, plinth: 1.5, lamp: 3.5, lampHeight: 0.32, pitch: 2.55 } as const;

/** One lamp, one plinth and one shadow, before the screen at the current frame's z 0; the shadow is not the plinth's own. */
const drawShadowPlay = (context: ChunkContext, { thing, shadow }: Shadowed, seed: number): void => {
    const { mesh } = context;
    const [height, half] = [0.72, 0.27];
    const lamp: Vec3 = [0, screen.lampHeight, screen.lamp];
    const onPlinth = (name: ThingName) =>
        context.withFrame({ position: [0, screen.plinth], turns: 0, elevation: height, decay: 'whole' }, () =>
            context.withRandom(new SeededRandom(seed), () => context.withoutSeats(() => things[name](context))),
        );
    mesh.withFrame({ position: [0, screen.plinth], turns: 0 }, () =>
        drawPlinth(mesh, 'galleryWhite', half, height, 'plain'),
    );
    context.addBoxCollider(rectAround([0, screen.plinth], half));
    onPlinth(thing);
    drawShadowOf(mesh, 'paintedShadow', lamp, () => {
        mesh.box('galleryWhite', [-half, 0, screen.plinth - half], [half, height, screen.plinth + half]);
        onPlinth(shadow);
    });
    addFloorSpot(context, { position: [0, screen.lamp + 0.18], turns: 2 }, [0, 1.9, screen.lamp + 0.18], 26);
};

/**
 * The shadows of other things: plinths before a long white screen, a lamp on the floor to each, and on the screen a shadow for
 * every one of them that belongs to something else. The empty chair's has somebody in it, and on the back of the screen, where
 * there is nothing at all to throw one, there is one more.
 */
const otherShadows: Archetype = {
    zone: 'gallery',
    label: 'The shadows of other things',
    weight: 1.4,
    takesStairs: false,
    keepsSquare: true,
    build: undisturbed((context) => {
        const { random, mesh, size } = context;
        context.wallIn(random.pick(['galleryGrey', 'galleryCharcoal', 'galleryBlue']));
        lightFromNowhere(context, 4);
        const { long, high, thick, pitch, lamp } = screen;
        const preferred = preferredAxis(context);
        const reach: Vec2 = [size / 2 - long / 2, size / 2 + long / 2];
        const across = 5;
        const depth: Vec2 = [across - thick, across + lamp + 0.5];
        const frames = [preferred, preferred === 'x' ? 'z' : 'x'] as const;
        const place = frames
            .flatMap((axis) => [1, -1].map((sign) => ({ frame: axisFrame(axis), sign })))
            .map(({ frame, sign }) => ({
                frame,
                sign,
                rect: sign === 1 ? frame.rect(reach, depth) : frame.rect(reach, [size - depth[1], size - depth[0]]),
            }))
            .find(({ rect }) => claimAcrossWays(context, rect, { round: 0.7 }));
        if (!place) return;

        const { frame, sign } = place;
        const wallAt = sign === 1 ? across : size - across;
        const placement: PropPlacement = {
            position: frame.point(size / 2, wallAt),
            turns: frame.facingAcross(sign === 1 ? 1 : -1),
            decay: 'whole',
        };
        const plays = random.shuffle([...mismatches]);
        const chair = mismatches[0];
        const shown = random.shuffle([chair, ...plays.filter((play) => play !== chair).slice(0, 3)]);
        const seed = random.integer(1, 1e9);
        context.withFrame(placement, () => {
            mesh.box('galleryWhite', [-long / 2, 0, -thick], [long / 2, high, 0], ['bottom']);
            context.addBoxCollider({ x0: -long / 2, z0: -thick, x1: long / 2, z1: 0 });
            shown.forEach((play, index) => {
                const x = (index - (shown.length - 1) / 2) * pitch;
                context.withFrame({ position: [x, 0], turns: 0 }, () => drawShadowPlay(context, play, seed + index));
            });
            // Round the back, the shadow of whoever has just come round.
            context.withFrame({ position: [random.range(-2, 2), -thick], turns: 2 }, () => {
                drawShadowOf(mesh, 'paintedShadow', [-1.2, 0.5, 6], () =>
                    mesh.withFrame({ position: [0, 1.4], turns: 0 }, () => figure('standing', 1)(context)),
                );
                context.addLight([-1.2, 1.5, 2.2], { color: 0xfff2dc, candela: 14, behavior: steadyLight });
            });
        });
    }),
};

/**
 * The kaleidoscope: a round of coloured light let into the ceiling of a dark hall, turning through patterns it has not made
 * before and will not make again, and loungers under it for as long as anybody likes. It is in the floor as well.
 */
const kaleidoscopeRoom: Archetype = {
    zone: 'gallery',
    label: 'The kaleidoscope',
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
        const at: Vec2 = claimNearMiddle(context, 0.2, 0.2) ?? [size / 2, size / 2];
        addKaleidoscope(context, [size / 2, size / 2], 5.1);
        const seed = random.integer(1, 1e9);
        for (const turns of [0, 1, 2, 3] as const) {
            const [x, z] = polar(at, [0.5, 0, 1.5, 1][turns] * Math.PI, 2.5);
            const place: PropPlacement = { position: [x, z], turns: ((turns + 2) % 4) as PropPlacement['turns'] };
            if (context.placement.claim(footprintOf(place, [0.9, 2]), { ignoreWays: true }))
                context.withRandom(new SeededRandom(seed), () => addLounger(context, place));
        }
        context.addSight([size / 2, size / 2], 4, 'wondrous');
    }),
};

export const galleryLightArchetypes = {
    columnsOfLight,
    doorFromOnePlace,
    lampThatShinesDark,
    otherShadows,
    kaleidoscopeRoom,
} satisfies Record<string, Archetype>;
