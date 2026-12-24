import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFacePoint } from '../../construction/edgeFrame';
import { addGlow } from '../../construction/elements/lighting';
import { addLightCone } from '../../construction/elements/lightVolumes';
import { addRakingPier, pierSize } from '../../construction/elements/megaPieces';
import { addSlab, polar } from '../../construction/elements/organic';
import { addPaintedDoor } from '../../construction/elements/paintedDoors';
import { addSpiralStair } from '../../construction/elements/stairs';
import { signedArea } from '../../construction/MeshBatcher';
import { addSteamVent } from '../../construction/props/sprawlProps';
import { edgeOpeningTop } from '../../construction/walls';
import { expandRect, rectAround, rectOf } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { dressFace, lightsGoingDown, rectFaces, veiledLightAt, wallFaceOf, webOfCables } from './megastructureFacades';
import {
    addWallFlights,
    coldBulb,
    cornersOf,
    endlessDepth,
    guard,
    guardRim,
    hangingCables,
    highCells,
    openingRandom,
    openOntoStructure,
    overOpening,
    windowFace,
} from './megastructureParts';
import { addChasm, chasmRoom } from './megastructureSpaces';
import { axisFrame, footprintOf, preferredAxis, solidSides, turnsToward } from './recipes';

/**
 * A spire hanging from far overhead down to `tip`, at `[x, z]`: a stub `width` across tapering in steps to
 * a needle, like a tower built upside down from the slabs above.
 */
const hangSpire = (context: ChunkContext, [x, z]: Vec2, width: number, from: number, tip: number): void => {
    const { mesh } = context;
    const length = from - tip;
    const pieces = [
        { share: 0.35, half: width / 2 },
        { share: 0.3, half: width * 0.32 },
        { share: 0.22, half: width * 0.18 },
        { share: 0.13, half: width * 0.07 },
    ];
    let top = from;
    for (const { share, half } of pieces) {
        const bottom = top - length * share;
        mesh.box('megaConcrete', [x - half, bottom, z - half], [x + half, top, z + half], ['top']);
        top = bottom;
    }
};

/** A heavy concrete bridge over `deck`, its ends open where it meets the floor, a parapet slit with light along its sides. */
const addHeavyBridge = (context: ChunkContext, deck: Rect, alongX: boolean): void => {
    addSlab(context, cornersOf(deck), 0.03, {
        thickness: 1.6,
        material: 'megaFloor',
        sideMaterial: 'megaConcrete',
        guard,
        openEdges: alongX ? [1, 3] : [0, 2],
    });
};

/**
 * A canyon through the structure: a slot seven or eight metres wide falling out of sight between walls
 * pocked with thousands of small windows, a good many still lit, so it reads as a street of lights seen
 * from far above. One heavy bridge crosses it, a spire hangs into it from overhead, and its roof is cut
 * open onto the structure going on above.
 */
const canyonOfLights: Archetype = {
    zone: 'megastructure',
    label: 'Canyon of lights',
    weight: 1.5,
    build: (context) => {
        const { size, random } = context;
        context.raiseCeiling(random.pick([48, 56, 64]));
        const frame = axisFrame(preferredAxis(context));
        const slot = chasmRoom(context, frame, size / 2 + random.range(-0.6, 0.6), random.range(6.4, 7.6));
        if (slot) {
            const [low, high] = frame.axis === 'x' ? [slot.z0, slot.z1] : [slot.x0, slot.x1];
            const [from, to] = frame.axis === 'x' ? [slot.x0, slot.x1] : [slot.z0, slot.z1];
            const at = random.range(from + 2.2, to - 2.2);
            const deck = frame.rect([at - 1.1, at + 1.1], [low - 0.6, high + 0.6]);
            const bridged = context.placement.isFree(deck, { ignoreDoorways: true });
            const gap: Vec2 = [at - 1.1, at + 1.1];
            addChasm(
                context,
                slot,
                'endless',
                bridged ? { [frame.acrossSides[0]]: [gap], [frame.acrossSides[1]]: [gap] } : {},
                random.range(0.22, 0.34),
            );
            if (bridged) addHeavyBridge(context, deck, frame.axis !== 'x');

            openOntoStructure(context, expandRect(slot, 0.8));
            const hungFrom = context.ceilingHeight + overOpening;
            const spireAlong =
                bridged && Math.abs(at - (from + to) / 2) < 3
                    ? at < (from + to) / 2
                        ? to - 2
                        : from + 2
                    : (from + to) / 2;
            hangSpire(
                context,
                frame.point(spireAlong, (low + high) / 2),
                random.range(2.2, 3.4),
                hungFrom,
                random.range(-14, 6),
            );
            for (let bulb = 0; bulb < 3; bulb++) {
                const [x, z] = frame.point(random.range(from + 0.6, to - 0.6), random.pick([low - 1.6, high + 1.6]));
                coldBulb(context, [x, random.range(3.4, 4.6), z], hungFrom);
            }
        }
        highCells(context);
    },
};

/** Machinery on the top of a platform at `rect`: a plant house, vents breathing steam, masts with a lamp at the top. */
const platformPlant = (context: ChunkContext, rect: Rect): void => {
    const { random, mesh } = context;
    const [cx, cz] = [(rect.x0 + rect.x1) / 2, (rect.z0 + rect.z1) / 2];
    const house = rectAround([cx + random.range(-0.4, 0.4), cz + random.range(-0.4, 0.4)], random.range(0.9, 1.2));
    mesh.box('megaConcrete', [house.x0, 0, house.z0], [house.x1, 2.4, house.z1], ['bottom']);
    mesh.box('megaPanel', [house.x0 - 0.15, 2.4, house.z0 - 0.15], [house.x1 + 0.15, 2.7, house.z1 + 0.15]);
    mesh.box('lightSeam', [house.x0 - 0.01, 1.9, house.z0 - 0.01], [house.x1 + 0.01, 1.96, house.z1 + 0.01]);
    context.addBoxCollider(house);
    const corners: Vec2[] = [
        [rect.x0 + 0.7, rect.z0 + 0.7],
        [rect.x1 - 0.7, rect.z0 + 0.7],
        [rect.x1 - 0.7, rect.z1 - 0.7],
        [rect.x0 + 0.7, rect.z1 - 0.7],
    ];
    const [vents, masts] = [random.shuffle(corners).slice(0, 2), corners.filter((_, index) => index % 2 === 0)];
    for (const spot of vents) addSteamVent(context, spot);
    for (const [x, z] of masts) {
        if (vents.some(([vx, vz]) => vx === x && vz === z)) continue;

        const height = random.range(4, 7.5);
        mesh.tube('metalDark', [x, 0, z], [x, height, z], 0.07, 6);
        mesh.tube('metalDark', [x - 0.5, height - 1, z], [x + 0.5, height - 1, z], 0.03, 4);
        context.addCircleCollider([x, z], 0.12);
        coldBulb(context, [x, height + 0.1, z], undefined, { candela: 4, neverDead: true });
    }
};

/**
 * A square shaft falling out of sight, a ring of floor round it, and standing up out of the depths in the
 * middle a tower whose top is a platform level with the floor, reached by one heavy bridge: a plant house,
 * vents breathing steam and masts lit at the top, as if something still ran down there. Flights of steps
 * zigzag down the shaft's walls into the haze, and its walls are pocked with windows the whole way down.
 */
const shaftPlatform: Archetype = {
    zone: 'megastructure',
    label: 'Shaft platform',
    takesStairs: false,
    weight: 1.3,
    build: (context) => {
        const { size, random, mesh } = context;
        context.raiseCeiling(random.pick([44, 50, 56]));
        const ring = random.range(2.4, 2.8);
        const hole = rectOf(ring, ring, size - ring, size - ring);
        const half = random.range(2.4, 2.9);
        const platform = rectAround([size / 2, size / 2], half);
        const side = random.pick(sides);
        const alongX = side === 'w' || side === 'e';
        const gap: Vec2 = [size / 2 - 1, size / 2 + 1];
        const reach: Rect = {
            n: rectOf(size / 2 - 1, hole.z0 - 0.4, size / 2 + 1, platform.z0 + 0.3),
            s: rectOf(size / 2 - 1, platform.z1 - 0.3, size / 2 + 1, hole.z1 + 0.4),
            w: rectOf(hole.x0 - 0.4, size / 2 - 1, platform.x0 + 0.3, size / 2 + 1),
            e: rectOf(platform.x1 - 0.3, size / 2 - 1, hole.x1 + 0.4, size / 2 + 1),
        }[side];

        context.floorHoles.push(hole);
        context.placement.reserve(expandRect(hole, 0.3));
        const outline = cornersOf(hole);
        mesh.wall('megaPanel', outline, [-endlessDepth, 0], signedArea(outline) > 0 ? 1 : -1, { closed: true });
        rectFaces(hole, 'in').forEach((face, index) => {
            windowFace(context, face, [-1.6, -34], random.range(0.2, 0.32));
            lightsGoingDown(context, face, [-35, 6 - endlessDepth], `shaft${index}`);
        });
        guardRim(context, hole, 0, { [side]: [gap] });
        addSlab(context, cornersOf(platform), 0, {
            thickness: endlessDepth,
            material: 'megaFloor',
            sideMaterial: 'megaPanel',
            guard: false,
        });
        rectFaces(platform, 'out').forEach((face, index) => {
            windowFace(context, face, [-1.4, -30], 0.24);
            lightsGoingDown(context, face, [-31, 6 - endlessDepth], `platform${index}`);
        });
        const across = { n: 's', s: 'n', w: 'e', e: 'w' } as const satisfies Record<Side, Side>;
        guardRim(context, platform, 0, { [across[side]]: [gap] });
        addHeavyBridge(context, reach, alongX);
        platformPlant(context, platform);
        addWallFlights(context, random.pick(rectFaces(hole, 'in')), [-2, -90], 'megaConcrete');

        if (openingRandom(context).chance(0.6)) openOntoStructure(context, expandRect(platform, 2));

        addLightCone(context, [size / 2, context.ceilingHeight, size / 2], half * 1.2, {
            material: 'wellShaft',
            topRadius: half * 0.9,
            candela: 20,
        });
        for (const [x, z] of [
            [ring / 2, ring / 2],
            [size - ring / 2, size - ring / 2],
        ] as const)
            coldBulb(context, [x, random.range(3.4, 4.4), z], context.ceilingHeight);
        hangingCables(context, expandRect(hole, -0.8), random.integer(3, 5), -10);
        highCells(context);
    },
};

/**
 * The face of the wall at `side` from `bottom` up, built out in blocks that reach further into the room the
 * higher they stand, so the walls close in overhead round the light.
 */
const overhangingWall = (context: ChunkContext, side: Side, bottom: number): void => {
    const { random, mesh, size, ceilingHeight } = context;
    const top = ceilingHeight - 1;
    for (let y = bottom + random.range(0, 1.5); y + 2 < top; ) {
        const height = random.range(2.2, 5.5);
        const reach = 0.4 + ((y - bottom) / (top - bottom)) ** 1.6 * random.range(3.2, 4.6);
        let along = random.range(0, 1.6);
        while (along < size - 1.2) {
            const end = Math.min(size, along + random.range(1.8, 6));
            if (random.chance(0.78)) {
                const depth = reach * random.range(0.55, 1);
                mesh.box('megaConcrete', wallFacePoint(side, along, y, 0), wallFacePoint(side, end, y + height, depth));
                if (random.chance(0.22))
                    mesh.box(
                        veiledLightAt(wallFacePoint(side, along, y, depth)),
                        wallFacePoint(side, along + 0.4, y + 0.5, depth),
                        wallFacePoint(side, along + 1.1, y + 1.6, depth + 0.02),
                    );
            }
            along = end + random.range(0, 0.9);
        }
        y += height + random.range(0, 0.6);
    }
};

/** A low kerb of concrete along an arc round `centre`, between the two `radii` and the two `angles`, wide enough to sit on. */
const addKerb = (context: ChunkContext, centre: Vec2, radii: Vec2, angles: Vec2): void => {
    const pieces = 5;
    const [inner, outer] = radii;
    for (let piece = 0; piece < pieces; piece++) {
        const [a, b] = [piece, piece + 1].map((step) => angles[0] + ((angles[1] - angles[0]) * step) / pieces);
        const outline = [
            polar(centre, a, inner),
            polar(centre, b, inner),
            polar(centre, b, outer),
            polar(centre, a, outer),
        ];
        context.mesh.prism('megaPaleConcrete', outline, [0, 0.46]);
        context.addPolygonCollider(outline, { top: 0.44 });
        const middle = (a + b) / 2;
        const seat = polar(centre, middle, (inner + outer) / 2);
        if (piece % 2 === 0)
            context.withFrame({ position: seat, turns: 0, pose: { yaw: Math.PI / 2 - middle } }, () =>
                context.addSeat([0, 0.46, 0], { span: 0.3, backless: true }),
            );
    }
};

/**
 * A well so deep that looking up is the point of it: walls of stacked blocks that reach further in the
 * higher they climb until they nearly close overhead, an opening at the top onto the structure going on
 * above with pale light falling through it, and a black spire hanging down out of the light almost to the
 * floor.
 */
const spireWell: Archetype = {
    zone: 'megastructure',
    label: 'Spire well',
    weight: 1.2,
    build: (context) => {
        const { size, random, mesh } = context;
        context.raiseCeiling(random.pick([58, 64, 72]));
        const centre: Vec2 = [size / 2 + random.range(-1, 1), size / 2 + random.range(-1, 1)];
        openOntoStructure(context, rectAround(centre, random.range(3, 3.6)));
        for (const side of sides) {
            const bottom = Math.max(5, edgeOpeningTop(context, side) + 0.8);
            overhangingWall(context, side, bottom);
            // Only low down, before the blocks reach out over it.
            dressFace(context, wallFaceOf(context, side), [bottom, bottom + 16], { part: `well:${side}` });
        }
        const hungFrom = context.ceilingHeight + overOpening;
        const spireAt: Vec2 = [centre[0] + random.range(-1.2, 1.2), centre[1] + random.range(-1.2, 1.2)];
        hangSpire(context, spireAt, random.range(2.2, 3), hungFrom, random.range(9, 15));
        addLightCone(context, [centre[0], context.ceilingHeight, centre[1]], 3.2, {
            material: 'wellShaft',
            topRadius: 2.4,
            candela: 22,
        });
        mesh.disc('wellPatch', centre, [0, 2.6], 0.012);
        // Round the light a kerb to sit on, broken where the ways come in, and piers leaning away from it.
        for (let quarter = 0; quarter < 4; quarter++) {
            const [from, to] = [quarter * (Math.PI / 2) + 0.42, (quarter + 1) * (Math.PI / 2) - 0.42];
            addKerb(context, centre, [3.5, 4], [from, to]);
            const [dx, dz] = polar([0, 0], (from + to) / 2, 1);
            const position: Vec2 = [size / 2 + Math.sign(dx) * 5.1, size / 2 + Math.sign(dz) * 5.1];
            const placement: PropPlacement = { position, turns: turnsToward([0, -Math.sign(dz)]) };
            if (context.placement.claim(footprintOf(placement, pierSize)))
                addRakingPier(context, placement, random.range(9, 14), 'megaPaleConcrete');
        }
        for (let block = random.integer(3, 5); block > 0; block--) {
            const [x, z] = polar(centre, random.range(0, Math.PI * 2), random.range(3.6, 6));
            const y = context.ceilingHeight - random.range(4, 16);
            const half = random.range(0.8, 2);
            mesh.box('megaPaleConcrete', [x - half, y - half * 1.4, z - half], [x + half, y, z + half]);
            mesh.tube('cable', [x, y, z], [x, context.ceilingHeight, z], 0.06, 5);
        }
        for (let bulb = random.integer(1, 2); bulb > 0; bulb--)
            coldBulb(context, [random.range(2, size - 2), random.range(3, 4.4), random.range(2, size - 2)], hungFrom);
    },
};

/** Blocks tumbled out of the wall at `side` above `bottom`, set at every angle, as if the wall had shattered and hung. */
const shatteredWall = (context: ChunkContext, side: Side, bottom: number): void => {
    const { random, mesh, size, ceilingHeight } = context;
    for (let block = random.integer(10, 16); block > 0; block--) {
        const along = random.range(1, size - 1);
        const y = random.range(bottom, ceilingHeight - 2);
        const extent: Vec3 = [random.range(1.4, 4), random.range(1.2, 3.4), random.range(1.4, 4)];
        const center = wallFacePoint(side, along, y, random.range(0.2, 1.2));
        const tilt: Vec3 = [random.range(-0.6, 0.6), random.range(-0.8, 0.8), random.range(-0.6, 0.6)];
        mesh.orientedBox(random.chance(0.6) ? 'megaPaleConcrete' : 'megaConcrete', center, extent, tilt);
    }
};

/** A door standing at `[x, z]` on a landing at `floor`, turned to face along `facing`, under a sign burning red. */
const redDoor = (context: ChunkContext, [x, z]: Vec2, facing: number, floor: number): void => {
    const { mesh } = context;
    const [fx, fz] = [Math.cos(facing), Math.sin(facing)];
    const point = (out: number, y: number): Vec3 => [x - fx * out, floor + y, z - fz * out];
    const turned: Vec3 = [0, -facing, 0];
    mesh.orientedBox('megaConcrete', point(0, 1.35), [0.5, 2.7, 1.8], turned);
    const jamb = (aside: number): Vec3 => {
        const [px, py, pz] = point(0.26, 0);
        return [px - fz * aside, py, pz + fx * aside];
    };
    const doorway = { from: jamb(-0.55), to: jamb(0.55), height: 2.3, out: [-fx, 0, -fz] as Vec3 };
    addPaintedDoor(context, doorway, { style: 'metal' }, () =>
        mesh.orientedBox('darkPaint', point(0.26, 1.15), [0.04, 2.3, 1.1], turned),
    );
    addGlow(context, 'warningRed', { lightPosition: point(1, 2.9), candela: 9 }, (slot) =>
        mesh.orientedBox(slot, point(0.27, 2.85), [0.06, 0.55, 0.9], turned),
    );
};

/**
 * A stair of slabs winding round nothing at `centre`, up `top` metres into the dark, to a landing held by
 * nothing and a door under a red sign; false where the floor has no room for it.
 */
const floatingStair = (context: ChunkContext, centre: Vec2, top: number): boolean => {
    const { random } = context;
    const outer = 2.6;
    if (!context.placement.claim(rectAround(centre, outer + 1.6))) return false;

    const turning = random.chance(0.5) ? 1 : -1;
    const end = addSpiralStair(context, {
        center: centre,
        inner: 0.9,
        outer,
        startAngle: random.range(0, Math.PI * 2),
        sweep: turning * Math.PI * random.range(3.2, 3.6),
        from: 0,
        to: top,
        material: 'megaConcrete',
        thickness: 0.5,
        guard: { style: 'none' },
    });
    const landing = (distance: number, sideways: number): Vec2 =>
        polar(polar(centre, end, distance), end + (turning * Math.PI) / 2, sideways);
    const outline = [landing(0.9, -0.1), landing(outer + 1.4, -0.1), landing(outer + 1.4, 2.2), landing(0.9, 2.2)];
    addSlab(context, outline, top, {
        thickness: 0.6,
        material: 'megaConcrete',
        guard: { style: 'none' },
        openEdges: [0],
    });
    redDoor(context, landing(outer + 1.35, 1.05), end, top);
    return true;
};

/**
 * A hall whose walls have shattered into blocks hanging at every angle, and in the middle of it a stair of
 * slabs floating free of one another, winding up into the dark to a landing and a door under a sign that
 * burns red. Nothing is behind the door. Dark slabs drift in the air round it, held by nothing.
 */
const slabStair: Archetype = {
    zone: 'megastructure',
    label: 'Slab stair',
    weight: 1.1,
    build: (context) => {
        const { size, random, mesh } = context;
        context.raiseCeiling(random.pick([30, 34, 38]));
        const open = openingRandom(context).chance(0.7);
        const hungFrom = context.ceilingHeight + (open ? overOpening : 0);
        const solid = solidSides(context);
        for (const side of sides)
            shatteredWall(context, side, solid.includes(side) ? 4.5 : edgeOpeningTop(context, side) + 3);
        const centre: Vec2 = [size / 2 + random.range(-1, 1), size / 2 + random.range(-1, 1)];
        if (open) openOntoStructure(context, rectAround(centre, 3.4));
        floatingStair(context, centre, random.range(8.5, 11));
        for (let slab = random.integer(5, 8); slab > 0; slab--) {
            const [x, z] = [random.range(2, size - 2), random.range(2, size - 2)];
            const y = random.range(6, context.ceilingHeight - 4);
            mesh.orientedBox(
                'megaConcrete',
                [x, y, z],
                [random.range(2, 4.5), 0.45, random.range(1.4, 3)],
                [random.range(-0.15, 0.15), random.range(0, Math.PI), random.range(-0.15, 0.15)],
            );
        }
        coldBulb(context, [centre[0] + 3.4, 3.6, centre[1]], hungFrom);
        hangingCables(context, rectOf(1, 1, size - 1, size - 1), random.integer(2, 3), 12, hungFrom);
        webOfCables(context, [9, context.ceilingHeight - 3], 5);
    },
};

export const megastructureVistas = {
    canyonOfLights,
    shaftPlatform,
    spireWell,
    slabStair,
} satisfies Record<string, Archetype>;
