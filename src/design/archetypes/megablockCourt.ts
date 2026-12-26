import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { addPuddle } from '../../construction/elements/puddles';
import { addWashingLine } from '../../construction/props/streetProps';
import { clamp } from '../../shared/math';
import { subtractRects } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { addFrontDoor, addGalleries, addHomeWindow, type HomePaint, homePaintOf, homeStorey } from './dwellingKit';
import { bandRect, faceOfRect, plainWindows, soffitLamp, wall } from './megablockKit';
import { mouthAcross } from './recipes';

/** The inside of a block of the neon rain: the one place in it where nothing is for sale. */

/** How deep the block is round its court, how high it stands, how high the ways through it are and how narrow they get. */
const block = { depth: 3.7, top: 32, way: homeStorey, narrow: 2.2 } as const;

/** Where the block is cut through, at the ground, from the opening at `side` to the court: straight in, and along inside it where the opening lies beside the court. */
const wayIn = (context: ChunkContext, side: Side): Rect[] => {
    const { size } = context;
    const { shape } = context.info.edges[side];
    const span = openSpanOf(shape);
    if (!span) return [];

    const { depth, narrow } = block;
    const mouth: Vec2 =
        shape.kind === 'open'
            ? mouthAcross(context, side)
            : [Math.max(0, span[0] - 0.3), Math.min(size, span[1] + 0.3)];
    const ways = [bandRect(side, mouth, depth, size)];
    const [near, far] = [depth, size - depth];
    if (Math.min(mouth[1], far) - Math.max(mouth[0], near) >= narrow) return ways;

    const inner = clamp((mouth[0] + mouth[1]) / 2, near + narrow, far - narrow);
    ways.push(bandRect(side, [Math.min(mouth[0], inner), Math.max(mouth[1], inner)], depth, size));
    return ways;
};

/** The stretch of the court's front at `side` that no way comes out through. */
const solidFronts = (side: Side, ways: readonly Rect[], size: number): Vec2[] => {
    const lengthwise = side === 'n' || side === 's';
    const front = bandRect(side, [block.depth, size - block.depth], block.depth, size);
    return subtractRects(front, ways)
        .filter((rect) => {
            const reaches = { n: rect.z1, s: size - rect.z0, w: rect.x1, e: size - rect.x0 }[side];
            return reaches > block.depth - 0.01;
        })
        .map((rect): Vec2 => (lengthwise ? [rect.x0, rect.x1] : [rect.z0, rect.z1]))
        .filter(([from, to]) => to - from > 1.5);
};

/** The block's own mass: its foot cut through by the ways, and its storeys whole over them, windows on every side that looks out. */
const raiseBlock = (context: ChunkContext, ways: readonly Rect[]): void => {
    const { mesh, size, random } = context;
    const { depth, top, way } = block;
    const bands = [
        bandRect('n', [0, size], depth, size),
        bandRect('s', [0, size], depth, size),
        bandRect('w', [depth, size - depth], depth, size),
        bandRect('e', [depth, size - depth], depth, size),
    ];
    for (const band of bands) {
        for (const solid of subtractRects(band, ways)) {
            mesh.box('blockPanel', [solid.x0, 0, solid.z0], [solid.x1, way, solid.z1], ['top', 'bottom']);
            context.addBoxCollider(solid);
        }
        mesh.box('blockConcrete', [band.x0, way, band.z0], [band.x1, top, band.z1]);
        context.placement.reserve(band);
    }
    for (const side of sides) {
        if (context.info.edges[side].shape.kind !== 'open') continue;

        const outward = faceOfRect(bandRect(side, [0, size], depth, size), side, size);
        plainWindows(context, outward, [0.5, size - 0.5], [4, top - 1], random.range(0.08, 0.2));
    }
};

/** One side of the court: front doors and a window on the ground wherever no way comes in, and galleries over them to the top. */
const courtFront = (context: ChunkContext, side: Side, ways: readonly Rect[], paint: HomePaint): void => {
    const { size } = context;
    const face = { side, depth: block.depth - wall };
    addGalleries(context, face, [block.depth, size - block.depth], [homeStorey, block.top], { paint, lit: 0.22 });
    for (const [index, [from, to]] of solidFronts(side, ways, size).entries()) {
        const middle = (from + to) / 2;
        const roomy = to - from > 3;
        const door = roomy ? from + 0.8 : middle;
        addFrontDoor(context, face, [door, 0], { paint: paint.door, light: index === 0 ? 'lamp' : 'dark' });
        if (roomy)
            addHomeWindow(
                context,
                face,
                [door + 1.1, Math.min(to - 0.4, door + 2.9)],
                [0.95, 2.15],
                index === 0 ? 'glow' : 'dark',
            );
    }
};

/**
 * The court inside one of the blocks, come into under its flats: front doors all round it and galleries over them, eleven
 * storeys up to a square of rain, washing hung out across it, and not one sign. The city is only a noise in here.
 */
const blockCourt: Archetype = {
    zone: 'megablock',
    label: 'Court inside a block',
    weight: 3.4,
    blockPlace: 'stacked',
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        context.standAlone();
        const paint = homePaintOf(context);
        const ways = sides.map((side) => wayIn(context, side));
        const all = ways.flat();
        raiseBlock(context, all);
        for (const side of sides) courtFront(context, side, all, paint);
        for (const way of all) soffitLamp(context, [(way.x0 + way.x1) / 2, (way.z0 + way.z1) / 2], block.way, 5);
        const [near, far] = [block.depth, size - block.depth];
        for (let line = 0; line < 4; line++) {
            const across = random.range(near + 1.5, far - 1.5);
            const height = homeStorey * (line + 2) + 0.95;
            const [from, to]: [Vec2, Vec2] =
                line % 2
                    ? [
                          [near + 1.1, across],
                          [far - 1.1, across],
                      ]
                    : [
                          [across, near + 1.1],
                          [across, far - 1.1],
                      ];
            addWashingLine(context, from, to, height);
        }
        addPuddle(context, [size / 2 + random.range(-1.5, 1.5), size / 2 + random.range(-1.5, 1.5)], [1.6, 1.1]);
        context.addSight([size / 2, size / 2], 4, 'tender');
    },
};

export const megablockCourt = { blockCourt } satisfies Record<string, Archetype>;
