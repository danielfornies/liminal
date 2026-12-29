import type { ChunkContext } from '../../construction/ChunkContext';
import { addBacklitCeiling } from '../../construction/elements/backlit';
import { addEdgeGuard, addSlab } from '../../construction/elements/organic';
import { addFlight } from '../../construction/elements/stairs';
import { addColumn } from '../../construction/elements/structure';
import { addCeilingBeams } from '../../construction/elements/vaults';
import { throwStar } from '../../construction/props/candelabraProps';
import { addChandelier, addUrn } from '../../construction/props/grandProps';
import { addStatue } from '../../construction/props/sculptureProps';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { addArtwork } from '../artworks';
import { solidForms, stairLookFor, stairOf } from '../stairLooks';
import type { Archetype } from './archetype';
import { fullRect } from './grandKit';
import { type AxisFrame, alongHeading, axisFrame, preferredAxis, randomTurns } from './recipes';

/** The height of the half landing and of the gallery above, in metres. */
const landingHeight = 2.1;
const galleryHeight = 4.2;
const tread = 0.28;

/** The heading of a flight that runs `across` the hall (1 or -1) or `along` it, as an angle on the floor plane. */
const headingOf = (frame: AxisFrame, along: -1 | 0 | 1, across: -1 | 0 | 1): number => {
    const [x0, z0] = frame.point(0, 0);
    const [x1, z1] = frame.point(along, across);
    return Math.atan2(z1 - z0, x1 - x0);
};

/**
 * The gallery that crosses the hall over the foot of the stair and runs back along both side walls to
 * meet the two returns: a U of slab, guarded all round but where each return arrives.
 */
const addGalleryU = (context: ChunkContext, frame: AxisFrame, landing: Vec2, look: ReturnType<typeof stairLookFor>) => {
    const [front, back] = landing;
    const size = context.size;
    const [left, right] = [size / 2 - 5.36, size / 2 + 5.36];
    const corners: Vec2[] = [
        [front - 3.4, 1],
        [front - 3.4, size - 1],
        [back, size - 1],
        [back, right],
        [front, right],
        [front - 1.76, right],
        [front - 1.76, left],
        [front, left],
        [back, left],
        [back, 1],
    ];
    addSlab(
        context,
        corners.map(([along, across]) => frame.point(along, across)),
        galleryHeight,
        {
            thickness: 0.4,
            material: 'marbleWhite',
            sideMaterial: 'marbleWhite',
            underside: 'palaceWall',
            guard: look.guard,
            openEdges: [3, 7],
        },
    );
};

/**
 * An imperial stair: one broad flight to a half landing, which splits into two returns, each climbing
 * beside its wall to a gallery that crosses the hall above the stair's foot.
 */
const buildImperialStair = (context: ChunkContext, frame: AxisFrame): void => {
    const { size } = context;
    const look = stairLookFor(context, { allowed: solidForms });
    const finish = stairOf(look);
    const middle = size / 2;
    const foot = 3;
    const heading = alongHeading(frame);
    const flight = addFlight(context, {
        ...finish,
        start: frame.point(foot, middle),
        heading,
        width: 4,
        from: 0,
        to: landingHeight,
        tread,
        left: look.guard,
        right: look.guard,
    });
    const landingStart = foot + flight.length;
    const landingEnd = landingStart + 3;
    const landing = frame.rect([landingStart, landingEnd], [middle - 2, middle + 2]);
    const material = finish.material;
    context.mesh.box(
        finish.sideMaterial ?? material,
        [landing.x0, 0, landing.z0],
        [landing.x1, landingHeight, landing.z1],
        ['top', 'bottom'],
    );
    context.mesh.level(material, landing, landingHeight);
    context.addFloorRegion(landing, landingHeight);
    context.placement.reserve(landing);
    const backEdge = [frame.point(landingEnd, middle - 2), frame.point(landingEnd, middle + 2)] as const;
    addEdgeGuard(context, backEdge[0], backEdge[1], landingHeight, look.guard);
    const at = (landingStart + landingEnd) / 2;
    for (const sign of [-1, 1] as const)
        addFlight(context, {
            ...finish,
            start: frame.point(at, middle + sign * 2),
            heading: headingOf(frame, 0, sign),
            width: 3,
            from: landingHeight,
            to: galleryHeight,
            tread,
            support: { kind: 'solid', base: 0 },
            left: look.guard,
            right: look.guard,
        });
    addGalleryU(context, frame, [landingStart, landingEnd], look);
    dressStair(context, frame, [landingStart, landingEnd]);
};

/** Newel statues at the foot of the broad flight, urns at the corners of the landing and columns in the hall behind. */
const dressStair = (context: ChunkContext, frame: AxisFrame, [landingStart, landingEnd]: Vec2): void => {
    const { random, size } = context;
    const middle = size / 2;
    const pose = random.pick(['standing', 'mourning', 'reaching', 'praying'] as const);
    const stone = random.pick(['marbleWhite', 'bronze', 'plasterCast'] as const);
    for (const sign of [-1, 1] as const) {
        const position = frame.point(2.4, middle + sign * 3);
        if (context.placement.claim(rectAround(position, 0.6)))
            addStatue(
                context,
                { position, turns: frame.facingAlong(-1) },
                { pose, material: stone, plinth: 'marbleChecker', plinthHeight: 0.8 },
            );
        addUrn(
            context,
            {
                position: frame.point(landingEnd - 0.6, middle + sign * 1.5),
                turns: randomTurns(random),
                elevation: landingHeight,
            },
            random.range(1.2, 1.5),
        );
    }
    for (const along of [landingEnd + 2.4, size - 1.6])
        for (const sign of [-1, 1] as const) {
            const position = frame.point(along, middle + sign * 5.6);
            if (context.placement.claim(rectAround(position, 0.6)))
                addColumn(context, position, { style: 'round', radius: 0.4, material: 'marbleWhite' });
        }
    if (random.chance(0.35)) addArtwork(context, random, 'large');
    const overLanding = frame.point((landingStart + landingEnd) / 2 - 0.5, middle);
    addChandelier(context, overLanding, context.ceilingHeight - 5, 1.6);
    throwStar(context, overLanding, context.ceilingHeight - 4.4, 1.6);
};

/**
 * A grand staircase hall: an imperial stair of one broad flight and two returns up to a gallery, under a
 * painted ceiling with a lantern over the well.
 */
export const grandStair: Archetype = {
    zone: 'palace',
    label: 'Grand staircase',
    takesStairs: false,
    weight: 1,
    build: (context) => {
        const { size } = context;
        const frame = axisFrame(preferredAxis(context));
        context.raiseCeiling(9.6);
        buildImperialStair(context, frame);
        addBacklitCeiling(context, frame.rect([4.5, size - 4.5], [4.5, size - 4.5]), context.ceilingHeight, {
            glass: 'backlitLaylight',
            frame: 'gold',
            strength: 3,
        });
        addCeilingBeams(context, fullRect(context), ['x', 'z'], {
            spacing: 4,
            width: 0.4,
            depth: 0.7,
            material: 'palaceWall',
        });
    },
};
