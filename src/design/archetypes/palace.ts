import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFacePoint } from '../../construction/edgeFrame';
import { addPlatform } from '../../construction/elements/platforms';
import { addColumn } from '../../construction/elements/structure';
import { addCeilingBeams } from '../../construction/elements/vaults';
import { addWallPanel } from '../../construction/elements/wallDecor';
import {
    buildFloorPlan,
    corridorLightPoints,
    layFloorPlan,
    openRooms,
    type PlanStyle,
    roomCentre,
} from '../../construction/floorPlan';
import { addArmchair, addBanquette, addChandelier, addFlushLight, addUrn } from '../../construction/props/grandProps';
import { addStandingMirror } from '../../construction/props/homeProps';
import { addStatue } from '../../construction/props/sculptureProps';
import { buildInteriorWall } from '../../construction/walls';
import { paintingMaterials } from '../../materials/catalog/artMaterials';
import { paintingAspect } from '../../materials/textures/paintingTexture';
import { rectAround } from '../../shared/rect';
import type { Rect } from '../../types/geometry';
import { oppositeSide, type Side } from '../../types/world';
import { addArtwork, linePlinths, paintingSubjects, pieceOf } from '../artworks';
import { furnishAgainstWall } from '../furnishings';
import type { Archetype } from './archetype';
import { addRoomWallPanel, backWallOf } from './planRecipes';
import {
    type AxisFrame,
    askew,
    axisFrame,
    claimAgainstRoomWall,
    claimFreeSpot,
    clearOfEdgeDoors,
    gridCenters,
    isSolidAt,
    nudged,
    preferredAxis,
    randomTurns,
    turnsToward,
} from './recipes';

const fullChunk = (size: number) => ({ x0: 0, z0: 0, x1: size, z1: size });

/** A banquette out in front of a room's back wall, facing into the room. */
const claimBench = (context: ChunkContext, room: Rect, back: Side) =>
    claimAgainstRoomWall(context, room, back, [2.1, 0.7], 1.6, context.random.range(-0.4, 0.4));

/** An urn by the back wall, off to one side. */
const claimUrn = (context: ChunkContext, room: Rect, back: Side) =>
    claimAgainstRoomWall(context, room, back, [0.7, 0.7], 0.5, context.random.pick([-1.8, 1.8]));

/** Tall gilt-framed mirrors down a solid wall, with marble pilasters between them. */
const mirrorWall = (context: ChunkContext, side: Side, top: number): void => {
    const { size } = context;
    for (const along of gridCenters(size, 3.2)) {
        if (!isSolidAt(context, side, along, 1)) continue;

        addWallPanel(context, side, [along - 0.8, along + 0.8], [0.9, top], 'chrome', 'gold');
    }
    for (const along of gridCenters(size, 3.2)
        .map((value) => value + 1.6)
        .filter((value) => value < size - 0.5)) {
        if (!isSolidAt(context, side, along, 0.7)) continue;

        const [x, , z] = wallFacePoint(side, along, 0, 0.3);
        addColumn(context, [x, z], { style: 'round', radius: 0.22, material: 'marbleWhite' });
    }
};

/** Velvet benches down the middle of a gallery, facing the mirrors. */
const banquettes = (context: ChunkContext, frame: AxisFrame): void => {
    const middle = context.size / 2;
    for (const along of gridCenters(context.size, 5.33)) {
        for (const sign of [-1, 1] as const) {
            const across = middle + sign * 2.2;
            const footprint = frame.rect([along - 1.1, along + 1.1], [across - 0.35, across + 0.35]);
            if (context.random.chance(0.6) && context.placement.claim(footprint))
                addBanquette(
                    context,
                    {
                        position: frame.point(along, across + context.random.range(-0.15, 0.15)),
                        turns: frame.facingAcross(sign),
                        pose: askew(context.random, 0.1),
                    },
                    context.random.pick([1.6, 2, 2, 2.2]),
                );
        }
    }
};

const mirrorGallery: Archetype = {
    zone: 'palace',
    label: 'Hall of mirrors',
    weight: 3,
    build: (context) => {
        const { size, ceilingHeight } = context;
        const frame = axisFrame(preferredAxis(context));
        for (const side of frame.acrossSides) mirrorWall(context, side, ceilingHeight - 2.6);
        addCeilingBeams(context, fullChunk(size), ['x', 'z'], {
            spacing: 2,
            width: 0.22,
            depth: 0.45,
            material: 'gold',
        });
        for (const along of gridCenters(size, 5.33))
            addChandelier(context, frame.point(along, size / 2), ceilingHeight - 4, 1.3);
        banquettes(context, frame);
        // A cheval glass someone leant against the light, giving the hall back once more.
        const glass = claimFreeSpot(context, context.random, [0.5, 0.5], { clearance: 0.5, margin: 1.5 });
        if (glass && context.random.chance(0.5))
            addStandingMirror(
                context,
                { position: glass, turns: randomTurns(context.random), pose: askew(context.random, 0.5) },
                context.random.range(0.02, 0.2),
            );
        if (context.random.chance(0.45)) linePlinths(context, context.random, context.random.integer(1, 2));
    },
};

const grandStair: Archetype = {
    zone: 'palace',
    label: 'Grand staircase',
    takesStairs: false,
    weight: 1,
    build: (context) => {
        const { size, ceilingHeight, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const height = random.pick([1.36, 1.7]);
        const landing = frame.rect([middle - 2.6, middle + 2.6], [middle - 2.8, middle + 2.8]);
        addPlatform(context, landing, {
            height,
            material: 'marbleWhite',
            sideMaterial: 'marbleChecker',
            stairs: [
                { side: frame.startSide, width: 3 },
                { side: frame.endSide, width: 3 },
            ],
            railing: { material: 'gold', postSpacing: 0.4, height: 0.95 },
        });
        context.mesh.level(
            'velvet',
            frame.rect([middle - 2.4, middle + 2.4], [middle - 1.4, middle + 1.4]),
            height + 0.006,
        );
        const statues = random.chance(0.5);
        const pose = random.pick(['standing', 'mourning', 'reaching', 'coveringEyes', 'praying'] as const);
        const stone = random.pick(['marbleWhite', 'bronze', 'plasterCast'] as const);
        for (const along of [middle - 1.6, middle + 1.6]) {
            for (const across of [middle - 2.1, middle + 2.1]) {
                const position = frame.point(along, across);
                if (statues && random.chance(0.85))
                    addStatue(
                        context,
                        { position, turns: frame.facingAlong(along < middle ? -1 : 1), elevation: height },
                        {
                            pose,
                            material: stone,
                            plinth: 'marbleChecker',
                            plinthHeight: 0.6,
                        },
                    );
                else
                    addUrn(
                        context,
                        { position, turns: randomTurns(random), elevation: height },
                        random.range(1.2, 1.6),
                    );
            }
        }
        if (random.chance(0.35)) addArtwork(context, random, 'large');
        addChandelier(context, [middle, middle], ceilingHeight - 4.2, 1.6);
        for (const along of [1.6, size - 1.6]) {
            for (const across of [middle - 4.6, middle + 4.6]) {
                addColumn(context, frame.point(along, across), {
                    style: 'round',
                    radius: 0.4,
                    material: 'marbleWhite',
                });
            }
        }
        addCeilingBeams(context, fullChunk(size), ['x', 'z'], {
            spacing: 4,
            width: 0.4,
            depth: 0.7,
            material: 'palaceWall',
        });
    },
};

/**
 * An urn either side of a doorway, `offset` across from the middle of the room at `along`; or, now and then,
 * a pair of busts looking into the room on side `sign`.
 */
const flankDoorway = (context: ChunkContext, frame: AxisFrame, along: number, offset: number, sign: 1 | -1): void => {
    const { random } = context;
    const middle = context.size / 2;
    const busts = random.chance(0.4);
    for (const across of [middle + offset, middle - offset]) {
        const spot = frame.point(along, across);
        if (!context.placement.claim(rectAround(spot, 0.36))) continue;
        const bust = busts && pieceOf(context, random, 'bust');
        if (bust) bust.draw({ position: spot, turns: frame.facingAlong(sign) });
        else addUrn(context, { position: spot, turns: turnsToward([0, 1]) }, random.range(1.3, 1.7));
    }
};

const enfilade: Archetype = {
    zone: 'palace',
    label: 'Enfilade',
    takesStairs: false,
    weight: 2,
    build: (context) => {
        const { size, ceilingHeight, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        const doorway = random.range(2.2, 3);
        // Its walls run from one edge wall to the other: clear of the doors in them, or not at all.
        const walls: number[] = [];
        for (const third of [size / 3, (size * 2) / 3]) {
            const at = clearOfEdgeDoors(context, frame.acrossSides, third, 0.2, [walls.at(-1) ?? 0, size], 3);
            if (at !== null) walls.push(at);
        }
        const rooms = [0, ...walls, size];
        for (const along of rooms.slice(1, -1)) {
            buildInteriorWall(context, frame.point(along, 0), frame.point(along, size), {
                thickness: 0.4,
                openings: [{ start: middle - doorway / 2, end: middle + doorway / 2, height: 5 }],
            });
            for (const sign of [-1, 1] as const)
                flankDoorway(context, frame, along + sign * 0.6, doorway / 2 + 0.5, sign);
        }
        for (let room = 0; room < rooms.length - 1; room++) {
            const along = (rooms[room] + rooms[room + 1]) / 2;
            addChandelier(context, frame.point(along, middle), ceilingHeight - 3.6, 1.1);
            const across = random.pick([middle - 4.8, middle + 4.8]);
            const footprint = frame.rect([along - 1.1, along + 1.1], [across - 0.35, across + 0.35]);
            if (context.placement.claim(footprint))
                addBanquette(
                    context,
                    {
                        position: frame.point(along, across),
                        turns: frame.facingAcross(across < middle ? 1 : -1),
                        pose: askew(random, 0.12),
                    },
                    2,
                );
            else if (random.chance(0.5)) {
                const chair = claimFreeSpot(context, random, [0.5, 0.5], { clearance: 0.5, margin: 1.5 });
                if (chair)
                    addArmchair(context, { position: chair, turns: randomTurns(random), pose: askew(random, 0.6) });
            }
        }
        for (const side of frame.acrossSides) {
            for (let room = 0; room < rooms.length - 1; room++) {
                const along = (rooms[room] + rooms[room + 1]) / 2;
                if (isSolidAt(context, side, along, 1.4))
                    addWallPanel(context, side, [along - 1.1, along + 1.1], [1, ceilingHeight - 2.8], 'chrome', 'gold');
            }
        }
    },
};

/** State apartments: a galerie down the wing, suites off it whose doors line up from room to room. */
const apartmentsPlan: PlanStyle = {
    layouts: { spine: 1 },
    corridorWidth: [3, 3.8],
    roomWidth: [4.5, 6.5],
    roomDepth: 7,
    hall: 0.2,
    door: { width: 1.8, height: 3.9 },
    locked: 0.1,
    connecting: 1,
    alignConnecting: true,
};

/**
 * A wing of state apartments: a galerie hung with chandeliers, and off it suites of rooms nine metres
 * high, every doorway on one axis so the eye runs through room after room after room, a mirror at the end
 * of each, giving the rooms back again.
 */
const stateApartments: Archetype = {
    zone: 'palace',
    label: 'State apartments',
    weight: 2,
    build: (context) => {
        const { ceilingHeight, random } = context;
        const plan = layFloorPlan(context, apartmentsPlan);
        buildFloorPlan(context, plan, { casing: 'gold' });
        let chandeliers = 0;
        for (const { point } of corridorLightPoints(plan, 6.5)) {
            if (chandeliers >= 3) break;
            addChandelier(context, point, ceilingHeight - 3.2, 0.6);
            chandeliers++;
        }
        if (random.chance(0.6)) linePlinths(context, random, random.integer(1, 2));
        for (const room of random.shuffle(openRooms(plan))) {
            if (chandeliers < 7) addChandelier(context, roomCentre(room), ceilingHeight - 3.6, 0.7);
            else addFlushLight(context, roomCentre(room), 8);
            chandeliers++;
            const back = backWallOf(room);
            if (random.chance(0.6))
                addRoomWallPanel(context, room, back, 1.8, [0.9, ceilingHeight - 3], 'chrome', 'gold');
            else {
                const subject = random.pick(paintingSubjects);
                const width = random.range(1.6, 2.6);
                const bottom = random.range(1.6, 2.4);
                addRoomWallPanel(
                    context,
                    room,
                    back,
                    width,
                    [bottom, bottom + width / paintingAspect[subject]],
                    paintingMaterials[subject],
                    'gold',
                );
            }
            const bench = claimBench(context, room.rect, back);
            if (bench) addBanquette(context, nudged(random, bench, 0.1, 0.1), random.pick([1.6, 2, 2.4]));
            if (random.chance(0.5)) {
                const urn = claimUrn(context, room.rect, back);
                if (urn) addUrn(context, urn, random.range(1.3, 1.7));
            }
            if (random.chance(0.35)) {
                const chair = claimFreeSpot(context, random, [0.5, 0.5], { clearance: 0.5, margin: 1.5 });
                if (chair)
                    addArmchair(context, { position: chair, turns: randomTurns(random), pose: askew(random, 0.6) });
            }
            if (random.chance(0.4))
                furnishAgainstWall(context, random, room.rect, oppositeSide[back], 'palace', random.range(-1.5, 1.5));
        }
    },
};

export const palaceArchetypes = {
    mirrorGallery,
    grandStair,
    enfilade,
    stateApartments,
} satisfies Record<string, Archetype>;
