import type { ChunkContext } from '../../construction/ChunkContext';
import { addBacklitCeiling, addBacklitPanel, letDaylightIn } from '../../construction/elements/backlit';
import { wallFrame } from '../../construction/elements/levels';
import { addCableAnchor, addPortalGantry, addRakingPier, pierSize } from '../../construction/elements/megaPieces';
import { addSlab } from '../../construction/elements/organic';
import { addPaintedDoor, doorwayOnWall } from '../../construction/elements/paintedDoors';
import { addFlight } from '../../construction/elements/stairs';
import { addCeilingBeams } from '../../construction/elements/vaults';
import { addArmchair, addBed, addLampTable } from '../../construction/props/grandProps';
import { addBookcase, addRockingChair, addSideTable, addTelevision } from '../../construction/props/homeProps';
import { addDesk, addOfficeChair } from '../../construction/props/officeProps';
import { addCableDrum, addCrateStack, addRubble } from '../../construction/props/sculptureProps';
import { addServiceDrum } from '../../construction/props/serviceProps';
import { addSmallThing } from '../../construction/props/smallThings';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import { expandRect, rectAround, rectOf } from '../../shared/rect';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import { pieceOf, placePiece } from '../artworks';
import { stairLookFor } from '../stairLooks';
import type { Archetype } from './archetype';
import { leftBehind } from './brutalist';
import { slungCable } from './megastructureFacades';
import {
    cellWalls,
    coldBulb,
    cornersOf,
    guard,
    guardRim,
    hangingCables,
    highCells,
    openingRandom,
    openOntoStructure,
    overOpening,
    railing,
} from './megastructureParts';
import { addBridge, addChasm } from './megastructureSpaces';
import {
    anyWay,
    askew,
    axisFrame,
    claimFreeSpot,
    footprintOf,
    gridCenters,
    preferredAxis,
    randomTurns,
    solidSides,
} from './recipes';

/** The glasses that let a pale, borrowed day into the structure. */
const paleGlass = ['backlitMilk', 'backlitGlassBlock', 'backlitReeded', 'backlitPanes'] as const;

/**
 * Thin slits of glass high up on the solid walls, lit from behind by a sun that shines somewhere nobody can
 * reach: the structure's one concession to the day.
 */
const highSlits = (context: ChunkContext, strength = 1): number =>
    letDaylightIn(context, context.random, {
        walls: context.random.integer(1, 2),
        glass: context.random.pick(paleGlass),
        layout: 'clerestory',
        frame: 'megaConcrete',
        top: context.ceilingHeight,
        strength,
    });

/** A rubble heap, a reel or a crate stack somewhere free: what the builders did not carry out. */
const siteLitter = (context: ChunkContext, count: number): void => {
    const { random } = context;
    for (let item = 0; item < count; item++) {
        const spot = claimFreeSpot(context, random, [0.8, 0.8], { clearance: 0.6 });
        if (!spot) continue;

        const placement = anyWay(random, spot);
        const kind = random.weighted({ reel: 2, crates: 2, rubble: 1.5, drum: 1.5 });
        if (kind === 'reel') addCableDrum(context, placement, random.range(0.22, 0.32));
        else if (kind === 'crates') addCrateStack(context, placement);
        else if (kind === 'rubble') addRubble(context, placement, random.range(0.22, 0.32), 'megaConcrete');
        else addServiceDrum(context, placement);
    }
};

/**
 * A hall of flights climbing out of the floor in every direction, each ending on a landing in the air, and
 * from many of those another flight going on, one over another, until the haze takes them.
 */
const stairLattice: Archetype = {
    zone: 'megastructure',
    label: 'Stair lattice',
    weight: 1.6,
    build: (context) => {
        const { size, random } = context;
        context.raiseCeiling(random.pick([34, 40]));
        const open = openingRandom(context).chance(0.6);
        if (open) openOntoStructure(context, rectAround([size / 2, size / 2], 3.4));
        const hungFrom = context.ceilingHeight + (open ? overOpening : 0);
        const flights = random.integer(3, 5);
        const treads = random.pick(['megaFloor', 'megaPlate', 'concrete'] as const);
        for (let attempt = 0, placed = 0; attempt < 16 && placed < flights; attempt++) {
            const rise = random.range(2.4, 4);
            const width = random.range(1.3, 2);
            const length = Math.ceil(rise / 0.18) * 0.3;
            const turns = randomTurns(random);
            const heading = (turns * Math.PI) / 2;
            const [dx, dz] = [Math.round(Math.cos(heading)), Math.round(Math.sin(heading))];
            const total = length + 2.2;
            const half: Vec2 = dx ? [total / 2, width / 2 + 0.2] : [width / 2 + 0.2, total / 2];
            const center = claimFreeSpot(context, random, half, { margin: 0.6 });
            if (!center) continue;

            placed++;
            const start: Vec2 = [center[0] - (dx * total) / 2, center[1] - (dz * total) / 2];
            addFlight(context, {
                start,
                heading,
                width,
                from: 0,
                to: rise,
                material: treads,
                sideMaterial: 'megaConcrete',
                finish: stairLookFor(context, { salt: `lattice${placed}` }).finish,
                support: { kind: 'solid', base: 0 },
                left: guard,
                right: guard,
            });
            const top: Vec2 = [start[0] + dx * length, start[1] + dz * length];
            const landing: Vec2 = [top[0] + dx * 1.1, top[1] + dz * 1.1];
            addSlab(context, cornersOf(rectAround(landing, dx ? 1.1 : width / 2, dx ? width / 2 : 1.1)), rise, {
                material: treads,
                sideMaterial: 'megaConcrete',
                thickness: 0.6,
                guard: false,
            });
            // From a landing a second flight goes on above, seen from below as a stair that holds nothing up.
            const onward = heading + random.pick([Math.PI / 2, -Math.PI / 2]);
            const [ox, oz] = [Math.round(Math.cos(onward)), Math.round(Math.sin(onward))];
            const climb = random.range(2, 3.2);
            const reach = Math.ceil(climb / 0.18) * 0.3 + 0.8;
            const second = rectOf(
                Math.min(landing[0], landing[0] + ox * reach) - 0.6,
                Math.min(landing[1], landing[1] + oz * reach) - 0.6,
                Math.max(landing[0], landing[0] + ox * reach) + 0.6,
                Math.max(landing[1], landing[1] + oz * reach) + 0.6,
            );
            const inside = second.x0 > 0.8 && second.z0 > 0.8 && second.x1 < size - 0.8 && second.z1 < size - 0.8;
            if (inside && random.chance(0.6) && context.placement.claim(second)) {
                addFlight(context, {
                    start: [landing[0] + ox * 0.6, landing[1] + oz * 0.6],
                    heading: onward,
                    width: width * 0.8,
                    from: rise,
                    to: rise + climb,
                    material: treads,
                    sideMaterial: 'megaConcrete',
                    support: { kind: 'floating', thickness: 0.5 },
                    left: railing,
                    right: railing,
                });
            }
            coldBulb(context, [landing[0], rise + 2.8, landing[1]], hungFrom);
        }
        hangingCables(context, { x0: 1, z0: 1, x1: size - 1, z1: size - 1 }, random.integer(3, 6), 8, hungFrom);
        if (random.chance(0.5)) highSlits(context, 0.8);
        siteLitter(context, random.integer(0, 2));
        leftBehind(context, random.integer(0, 2));
        cellWalls(context);
    },
};

/**
 * The inside of a cooling tower: ribs leaning in from a ring on the floor to a ring far overhead, and in the
 * crown a round of milky glass with day behind it, a pale pool of light on the bare floor.
 */
const coolingTower: Archetype = {
    zone: 'megastructure',
    label: 'Cooling tower',
    takesStairs: false,
    weight: 1.3,
    build: (context) => {
        const { size, random, mesh } = context;
        const top = random.pick([40, 46]);
        context.raiseCeiling(top);
        const middle = size / 2;
        const foot = random.range(6, 6.6);
        const crown = random.range(3.2, 4.2);
        const ribs = random.pick([16, 20, 24]);
        const twist = random.range(0.15, 0.45);
        for (let rib = 0; rib < ribs; rib++) {
            const angle = (rib / ribs) * Math.PI * 2;
            const high = angle + twist;
            const base: [number, number, number] = [
                middle + Math.cos(angle) * foot,
                0,
                middle + Math.sin(angle) * foot,
            ];
            const waist: [number, number, number] = [
                middle + Math.cos(angle + twist / 2) * (crown * 0.8),
                top * 0.55,
                middle + Math.sin(angle + twist / 2) * (crown * 0.8),
            ];
            const peak: [number, number, number] = [
                middle + Math.cos(high) * (crown + 1.6),
                top,
                middle + Math.sin(high) * (crown + 1.6),
            ];
            mesh.tube('megaConcrete', base, waist, 0.22, 6);
            mesh.tube('megaConcrete', waist, peak, 0.22, 6);
            context.addCircleCollider([base[0], base[2]], 0.3);
        }
        for (const [height, radius] of [
            [top * 0.3, foot * 0.78],
            [top * 0.55, crown * 0.85],
            [top * 0.8, crown + 0.7],
        ] as const)
            mesh.torus('metalRust', [middle, height, middle], radius, 0.12, { axis: 'y' });
        const pool = rectAround([middle, middle], crown + 0.6);
        addBacklitCeiling(context, expandRect(pool, 0.4), top, {
            glass: random.pick(['backlitMilk', 'backlitLaylight'] as const),
            frame: 'megaConcrete',
            strength: 1.4,
        });
        mesh.level('megaHazard', rectAround([middle, middle], 1.2), 0.012);
        context.placement.reserve(rectAround([middle, middle], foot + 0.5));
        siteLitter(context, random.integer(0, 2));
        // A beast the builders cast in the structure's own concrete, left standing where the pale light falls.
        const beast = random.chance(0.5) ? pieceOf(context, random, 'animal') : undefined;
        if (beast) placePiece(context, random, beast, { clearance: 0.8 });
        cellWalls(context, 6);
    },
};

/**
 * A hall of conveyors: belts flush with the floor running the length of it, rollers under them, and over
 * the head more of them carrying crates from one dark end to the other. Nothing is moving.
 */
const conveyorHall: Archetype = {
    zone: 'megastructure',
    label: 'Conveyor hall',
    weight: 1.7,
    build: (context) => {
        const { size, random, mesh, ceilingHeight } = context;
        const frame = axisFrame(preferredAxis(context));
        const lanes = random.pick([[4.2], [3.4, 12.6], [4.2, 8, 11.8]]);
        for (const across of lanes) {
            const belt = frame.rect([0.3, size - 0.3], [across - 0.55, across + 0.55]);
            mesh.level('megaBelt', belt, 0.03);
            for (const edge of [-1, 1]) {
                const [a, b] = [frame.point(0.3, across + edge * 0.6), frame.point(size - 0.3, across + edge * 0.6)];
                mesh.tube('metalDark', [a[0], 0.045, a[1]], [b[0], 0.045, b[1]], 0.045, 6);
            }
            for (let along = 1; along < size - 0.5; along += 1.6) {
                const [x, z] = frame.point(along, across);
                mesh.torus('metalDark', [x, 0.03, z], 0.5, 0.012, { axis: frame.axis === 'x' ? 'z' : 'x' });
            }
            // Cargo left standing on the belt, no more than a crate high.
            if (random.chance(0.6)) {
                const [x, z] = frame.point(random.range(2, size - 2), across);
                mesh.box('woodPanel', [x - 0.3, 0.03, z - 0.3], [x + 0.3, 0.45, z + 0.3]);
            }
        }
        const gantryHeight = Math.min(ceilingHeight - 1, 4.4);
        const [left, right] = [Math.max(1.2, lanes[0] - 1.9), Math.min(size - 1.2, lanes[lanes.length - 1] + 1.9)];
        for (const along of [3.4, 8, size - 3.4]) {
            const feet = [left, right].map((across) => rectAround(frame.point(along, across), 0.35));
            if (!feet.every((foot) => context.placement.isFree(foot))) continue;

            for (const foot of feet) context.placement.reserve(foot);
            addPortalGantry(
                context,
                { position: frame.point(along, (left + right) / 2), turns: frame.axis === 'x' ? 1 : 0 },
                right - left,
                gantryHeight,
            );
        }
        for (let stack = random.integer(2, 4); stack > 0; stack--) {
            const spot = claimFreeSpot(context, random, [0.7, 0.7], { clearance: 0.5 });
            if (spot) addCrateStack(context, anyWay(random, spot));
        }
        // Overhead the belts climb in the dark on tie rods, laden with crates.
        const high = ceilingHeight - random.range(2.4, 3.2);
        const overhead = lanes.length > 1 ? 6 : random.pick([8, 11.5]);
        const [a, b] = [frame.point(0.1, overhead), frame.point(size - 0.1, overhead)];
        mesh.box(
            'metalDark',
            [Math.min(a[0], b[0]) - 0.4, high, Math.min(a[1], b[1]) - 0.4],
            [Math.max(a[0], b[0]) + 0.4, high + 0.18, Math.max(a[1], b[1]) + 0.4],
        );
        for (let along = 1.5; along < size - 1; along += random.range(1.8, 3)) {
            const [x, z] = frame.point(along, overhead);
            mesh.box('woodPanel', [x - 0.25, high + 0.18, z - 0.25], [x + 0.25, high + 0.6, z + 0.25]);
            mesh.tube('metalDark', [x, high, z], [x, ceilingHeight, z], 0.02, 4);
        }
        // A hopper or two, big enough to need walking round.
        for (let hopper = random.integer(0, 2); hopper > 0; hopper--) {
            const spot = claimFreeSpot(context, random, [1, 1], { clearance: 0.6 });
            if (!spot) continue;

            mesh.box('megaRivetedPlate', [spot[0] - 0.9, 0.9, spot[1] - 0.9], [spot[0] + 0.9, 2.2, spot[1] + 0.9]);
            for (const [dx, dz] of [
                [-0.8, -0.8],
                [0.8, -0.8],
                [-0.8, 0.8],
                [0.8, 0.8],
            ])
                mesh.box(
                    'metalDark',
                    [spot[0] + dx - 0.08, 0, spot[1] + dz - 0.08],
                    [spot[0] + dx + 0.08, 0.9, spot[1] + dz + 0.08],
                );
            context.addBoxCollider(rectAround(spot, 0.95));
        }
        if (random.chance(0.45))
            letDaylightIn(context, random, {
                walls: 1,
                layout: 'ribbon',
                glass: 'backlitReeded',
                frame: 'megaConcrete',
                top: 3.4,
            });
        for (let along = 3; along < size - 1; along += random.range(5, 7)) {
            const [x, z] = frame.point(along, size / 2);
            coldBulb(context, [x, 3.6, z], ceilingHeight);
        }
        siteLitter(context, random.integer(0, 2));
        leftBehind(context, random.integer(0, 2));
        cellWalls(context, 5);
    },
};

/**
 * A gallery of slabs hung one under another from a ceiling out of sight, thin slits of glass up in the
 * walls where a sun that cannot be reached shows pale through, and a long light on the bare floor.
 */
const slabGallery: Archetype = {
    zone: 'megastructure',
    label: 'Slab gallery',
    weight: 1.6,
    build: (context) => {
        const { size, random, mesh } = context;
        const top = random.pick([30, 34]);
        context.raiseCeiling(top);
        const frame = axisFrame(preferredAxis(context));
        const layers = random.integer(2, 4);
        for (let layer = 0; layer < layers; layer++) {
            const y = top - 1.2 - layer * random.range(2.2, 3.2);
            if (y < 4.6) break;

            const across: Vec2 = layer % 2 ? [0, size / 2 - 1.6] : [size / 2 + 1.6, size];
            const slab = frame.rect([random.range(0, 2), size - random.range(0, 2)], across);
            mesh.box('megaConcrete', [slab.x0, y, slab.z0], [slab.x1, y + 0.9, slab.z1]);
            for (const along of [3, size - 3]) {
                const [x, z] = frame.point(along, (across[0] + across[1]) / 2);
                mesh.tube('metalDark', [x, y + 0.9, z], [x, top, z], 0.04, 5);
            }
        }
        // The piers that carry the slabs, in two ranks leaning away from the way through between them.
        for (const side of [-1, 1] as const)
            for (const along of [2.6, 6.2, size - 6.2, size - 2.6]) {
                const placement: PropPlacement = {
                    position: frame.point(along, size / 2 + side * 5.2),
                    turns: frame.facingAcross(side === 1 ? -1 : 1),
                };
                if (context.placement.claim(footprintOf(placement, pierSize), { ignoreOpenEdges: true }))
                    addRakingPier(context, placement, top - 1.6);
            }
        const slits = highSlits(context, 1.3);
        if (!slits)
            addBacklitCeiling(context, rectOf(4, 4, size - 4, size - 4), top, {
                glass: 'backlitMilk',
                frame: 'megaConcrete',
            });
        for (let trestle = random.integer(1, 3); trestle > 0; trestle--) {
            const spot = claimFreeSpot(context, random, [0.5, 0.4], { clearance: 0.6 });
            if (!spot) continue;

            addSmallThing(
                context,
                { position: spot, turns: randomTurns(random) },
                random.pick(['hardHat', 'thermos', 'lunchbox'] as const),
                random,
            );
        }
        siteLitter(context, random.integer(0, 2));
        // Daylight, where it falls, lets the cold lamps stay dark; only a bulb or two is kept.
        if (!slits) coldBulb(context, [size / 2, 4, size / 2], top);
        addCeilingBeams(context, { x0: 0, z0: 0, x1: size, z1: size }, [frame.axis === 'x' ? 'z' : 'x'], {
            spacing: 4,
            width: 0.8,
            depth: 1.6,
            material: 'megaConcrete',
        });
        cellWalls(context, 5.4);
    },
};

/** One lift car standing in the hall, its door open on `facing` and its back lit by a pane of milk glass. */
const addCar = (context: ChunkContext, at: Vec2, facing: 'x+' | 'x-' | 'z+' | 'z-', lit: boolean): void => {
    const { mesh, random } = context;
    const half = 1.5;
    const height = 2.7;
    const wall = 0.12;
    const open = 0.65;
    const [fx, fz] = { 'x+': [1, 0], 'x-': [-1, 0], 'z+': [0, 1], 'z-': [0, -1] }[facing];
    const rect = rectAround(at, half);
    mesh.level('megaPlate', rect, 0.02);
    mesh.box('metalPaint', [rect.x0 - 0.1, height, rect.z0 - 0.1], [rect.x1 + 0.1, height + 0.3, rect.z1 + 0.1]);
    const sidesOf: { rect: Rect; face: boolean }[] = [
        { rect: { x0: rect.x0, z0: rect.z0, x1: rect.x1, z1: rect.z0 + wall }, face: fz === -1 },
        { rect: { x0: rect.x0, z0: rect.z1 - wall, x1: rect.x1, z1: rect.z1 }, face: fz === 1 },
        { rect: { x0: rect.x0, z0: rect.z0, x1: rect.x0 + wall, z1: rect.z1 }, face: fx === -1 },
        { rect: { x0: rect.x1 - wall, z0: rect.z0, x1: rect.x1, z1: rect.z1 }, face: fx === 1 },
    ];
    for (const { rect: side, face } of sidesOf) {
        const long = side.x1 - side.x0 > side.z1 - side.z0;
        const [low, high] = long ? [side.x0, side.x1] : [side.z0, side.z1];
        const middle = (low + high) / 2;
        const pieces: [number, number][] = face
            ? [
                  [low, middle - open],
                  [middle + open, high],
              ]
            : [[low, high]];
        for (const [from, to] of pieces) {
            const piece = long ? { ...side, x0: from, x1: to } : { ...side, z0: from, z1: to };
            mesh.box('megaRivetedPlate', [piece.x0, 0, piece.z0], [piece.x1, height, piece.z1]);
            context.addBoxCollider(piece);
        }
        if (face)
            mesh.box(
                'metalPaint',
                long ? [middle - open, height - 0.3, side.z0] : [side.x0, height - 0.3, middle - open],
                long ? [middle + open, height, side.z1] : [side.x1, height, middle + open],
            );
    }
    if (lit) {
        const [x, z] = [at[0] - fx * (half - wall - 0.02), at[1] - fz * (half - wall - 0.02)];
        const side: Vec2 = [-fz, fx];
        addBacklitPanel(
            context,
            [x + side[0] * 0.9, z + side[1] * 0.9],
            [x - side[0] * 0.9, z - side[1] * 0.9],
            [0.4, 2.2],
            { glass: random.pick(['backlitMilk', 'backlitPaper'] as const), frame: 'metalPaint', strength: 0.7 },
        );
    }
};

/**
 * A field of lift cars standing on the bare floor in rows, doors open on the lanes between them, some
 * lit inside by a milky pane at their backs as if a window were behind it, most of them empty and dark.
 */
const shaftField: Archetype = {
    zone: 'megastructure',
    label: 'Lift cars',
    weight: 1.3,
    build: (context) => {
        const { size, random, mesh } = context;
        context.raiseCeiling(random.pick([10, 14]));
        const spots = gridCenters(size, 8).map((coordinate) => coordinate);
        const facings = ['x+', 'x-', 'z+', 'z-'] as const;
        for (const x of spots) {
            for (const z of spots) {
                if (random.chance(0.15)) continue;

                const footprint = rectAround([x, z], 1.7);
                if (!context.placement.claim(footprint)) continue;

                // Doors face the middle lane, so every car can be walked into from the open floor.
                const facing =
                    facings[(x < size / 2 ? 0 : 1) + (z < size / 2 ? 0 : 2) === 0 ? 0 : x < size / 2 ? 0 : 1];
                addCar(context, [x, z], random.chance(0.3) ? random.pick(facings) : facing, random.chance(0.45));
            }
        }
        for (const side of solidSides(context)) {
            // Landing doors in the walls, shut, one above another to the ceiling.
            for (let along = 2; along < size - 2.5; along += 3.4)
                if (random.chance(0.6)) {
                    const x = side === 'w' ? 0.06 : side === 'e' ? size - 0.06 : along;
                    const z = side === 'n' ? 0.06 : side === 's' ? size - 0.06 : along;
                    const horizontal = side === 'n' || side === 's';
                    const doorway = doorwayOnWall(side, [along - 0.8, along + 0.8], [0.1, 2.5]);
                    addPaintedDoor(context, doorway, { style: 'metal', motion: 'slide' }, () =>
                        mesh.box(
                            'metalPaint',
                            [x - (horizontal ? 0.8 : 0.04), 0.1, z - (horizontal ? 0.04 : 0.8)],
                            [x + (horizontal ? 0.8 : 0.04), 2.5, z + (horizontal ? 0.04 : 0.8)],
                        ),
                    );
                }
        }
        hangingCables(context, { x0: 1, z0: 1, x1: size - 1, z1: size - 1 }, random.integer(3, 6), 6);
        if (random.chance(0.4)) highSlits(context, 0.9);
        coldBulb(context, [size / 2, 3.6, size / 2], context.ceilingHeight);
        siteLitter(context, random.integer(0, 1));
        cellWalls(context, 4.2);
    },
};

/**
 * A hall hung with cables so thick that the floor under them is a forest of black stems, ropes slung wall to
 * wall high overhead, a few drums to coil them on, and lamps hung low in the thick of it, one that always
 * burns and others that may not.
 */
const cableForest: Archetype = {
    zone: 'megastructure',
    label: 'Cable forest',
    weight: 1.4,
    build: (context) => {
        context.raiseCeiling(context.random.pick([12, 16]));
        const { size, random, mesh, ceilingHeight } = context;
        const keep = [rectOf(0, size / 2 - 1.2, size, size / 2 + 1.2), rectOf(size / 2 - 1.2, 0, size / 2 + 1.2, size)];
        for (const rect of keep) context.placement.reserve(rect);
        for (let cable = random.integer(24, 40); cable > 0; cable--) {
            const [x, z] = [random.range(0.8, size - 0.8), random.range(0.8, size - 0.8)];
            if (keep.some((rect) => x > rect.x0 && x < rect.x1 && z > rect.z0 && z < rect.z1)) continue;

            const radius = random.range(0.04, 0.16);
            mesh.tube(
                'cable',
                [x, context.ceilingHeight, z],
                [x + random.range(-0.3, 0.3), random.range(2.4, 5), z],
                radius,
                5,
            );
        }
        for (const x of [4, size - 4])
            for (const z of [4, size - 4]) {
                const placement: PropPlacement = { position: [x, z], turns: z < size / 2 ? 0 : 2 };
                if (context.placement.claim(rectAround([x, z], 1.1))) addCableAnchor(context, placement, ceilingHeight);
            }
        for (let rope = random.integer(3, 6); rope > 0; rope--) {
            const y = ceilingHeight - random.range(1, 4);
            slungCable(
                context,
                [0.2, y, random.range(1, size - 1)],
                [size - 0.2, y + random.range(-1, 1), random.range(1, size - 1)],
                random.range(1, 3),
                0.06,
            );
        }
        siteLitter(context, random.integer(1, 3));
        if (random.chance(0.6)) highSlits(context, 0.9);
        const quarter = (): number => random.pick([0.25, 0.75]) * size + random.range(-1.5, 1.5);
        coldBulb(context, [quarter(), random.range(2.8, 3.4), quarter()], ceilingHeight, {
            candela: 11,
            neverDead: true,
        });
        for (let bulb = random.integer(1, 2); bulb > 0; bulb--)
            coldBulb(context, [quarter(), random.range(3, 6), quarter()], ceilingHeight);
        cellWalls(context, 5);
    },
};

/**
 * A chasm full of pale fog, a grid of narrow catwalks laid over it three wide each way, and under them a glow
 * that is the only floor the fog has, or no floor at all, only the structure going on down. Often the roof
 * over it is open as well.
 */
const catwalkGrid: Archetype = {
    zone: 'megastructure',
    label: 'Catwalk grid',
    takesStairs: false,
    weight: 1.4,
    build: (context) => {
        const { size, random } = context;
        context.raiseCeiling(random.pick([30, 36]));
        const inset = 2.6;
        const pit = rectOf(inset, inset, size - inset, size - inset);
        const half = 0.7;
        const lines = random.pick([[size / 2], [size / 3 + 0.4, (size * 2) / 3 - 0.4]]);
        const gaps = { n: [] as Vec2[], s: [] as Vec2[], w: [] as Vec2[], e: [] as Vec2[] };
        for (const line of lines)
            for (const side of ['n', 's', 'w', 'e'] as const) gaps[side].push([line - half, line + half]);
        const depth = random.pick([14, 20]);
        const opening = openingRandom(context);
        const open = opening.chance(0.6);
        if (open) openOntoStructure(context, pit);
        addChasm(context, pit, opening.chance(0.5) ? 'endless' : depth, gaps);
        for (const line of lines) {
            addBridge(context, rectOf(line - half, pit.z0 - 0.9, line + half, pit.z1 + 0.9), [
                [
                    [line - half + 0.05, pit.z0],
                    [line - half + 0.05, pit.z1],
                ],
                [
                    [line + half - 0.05, pit.z0],
                    [line + half - 0.05, pit.z1],
                ],
            ]);
            addBridge(context, rectOf(pit.x0 - 0.9, line - half, pit.x1 + 0.9, line + half), [
                [
                    [pit.x0, line - half + 0.05],
                    [pit.x1, line - half + 0.05],
                ],
                [
                    [pit.x0, line + half - 0.05],
                    [pit.x1, line + half - 0.05],
                ],
            ]);
        }
        guardRim(context, pit, 0, gaps);
        if (random.chance(0.5)) highSlits(context, 0.8);
        for (const [x, z] of [
            [pit.x0 - 1, pit.z0 - 1],
            [pit.x1 + 1, pit.z1 + 1],
        ] as Vec2[])
            coldBulb(context, [x, 3.4, z], context.ceilingHeight);
        hangingCables(
            context,
            expandRect(pit, -1),
            random.integer(3, 6),
            9,
            context.ceilingHeight + (open ? overOpening : 0),
        );
        highCells(context);
    },
};

/** What the little room inside the wall holds: a bed, a sitting room, or a desk left mid-work. */
const furnishAlcove = (context: ChunkContext, rect: Rect, forced: boolean): void => {
    const { random } = context;
    const [cx, cz] = [(rect.x0 + rect.x1) / 2, (rect.z0 + rect.z1) / 2];
    const decay = forced ? { decay: randomPropDecay(random) } : {};
    const at = (position: Vec2, turns: PropPlacement['turns']): PropPlacement => ({ position, turns, ...decay });
    const kind = random.weighted({ bedroom: 3, sitting: 2, study: 1.5 });
    if (kind === 'bedroom') {
        addBed(context, at([cx, rect.z0 + 1.1], 0), random.pick(['damask', 'velvet', 'fabric'] as const));
        addLampTable(context, at([cx + 1.1, rect.z0 + 0.4], 0), random.chance(0.4));
    } else if (kind === 'sitting') {
        addArmchair(context, { ...at([cx - 0.6, cz], 1), pose: askew(random, 0.3) });
        addSideTable(context, at([cx - 0.6, cz + 1], 0));
        addTelevision(context, at([rect.x1 - 0.4, cz], 3), random.chance(0.6));
    } else {
        addDesk(context, at([cx, rect.z0 + 0.6], 0), 1.2);
        addOfficeChair(context, { ...at([cx, rect.z0 + 1.4], 2), pose: { yaw: random.range(-0.8, 0.8) } });
        if (random.chance(0.5)) addBookcase(context, at([rect.x1 - 0.35, cz + 0.4], 3));
    }
    if (random.chance(0.35)) addRockingChair(context, at([rect.x0 + 0.6, rect.z1 - 0.6], 1));
};

/**
 * A wall as thick as a building runs along one side of an enormous hall, and in the foot of it, as if it had
 * been forgotten when the concrete went in, a small furnished room with a pane of sun-lit glass in its back.
 */
const roomInTheWall: Archetype = {
    zone: 'megastructure',
    label: 'Room in the wall',
    weight: 1.1,
    build: (context) => {
        const { size, random, mesh } = context;
        const depth = 5.6;
        // The mass is poured along a solid wall where no stair already climbs to a raised opening.
        const side = random
            .shuffle(solidSides(context))
            .find((each) => context.clearOfStairs(wallFrame(each).rect([3.2, size - 3.2], [0, depth + 0.4])));
        if (!side) {
            stairLattice.build(context);
            return;
        }
        const top = random.pick([30, 36]);
        context.raiseCeiling(top);
        const point = (along: number, across: number): Vec2 =>
            ({ n: [along, across], s: [along, size - across], w: [across, along], e: [size - across, along] })[
                side
            ] as Vec2;
        const rect = ([a0, a1]: Vec2, [c0, c1]: Vec2): Rect => {
            const [p, q] = [point(a0, c0), point(a1, c1)];
            return rectOf(Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1]));
        };
        const outward = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] }[side] as Vec2;
        const recess = 2.8;
        const at = random.range(5, size - 5);
        const room = 3.6;
        const [r0, r1] = [at - room / 2, at + room / 2];
        const slab = (from: number, to: number, bottom: number, upper: number, across: Vec2) => {
            const block = rect([from, to], across);
            mesh.box('megaConcrete', [block.x0, bottom, block.z0], [block.x1, upper, block.z1]);
            if (bottom === 0) context.addBoxCollider(block);
        };
        slab(3.2, r0, 0, top, [0, depth]);
        slab(r1, size - 3.2, 0, top, [0, depth]);
        slab(r0, r1, 0, top, [0, depth - recess]);
        slab(r0, r1, 2.9, top, [depth - recess, depth]);
        const alcove = rect([r0, r1], [depth - recess, depth]);
        mesh.level(random.pick(['hotelCarpet', 'carpet', 'woodPanel'] as const), alcove, 0.02);
        mesh.level('plaster', alcove, 2.88, 'down');
        const from = point(r0 + 0.8, depth - recess + 0.02);
        const length = room - 1.6;
        const heading: Vec2 = [-outward[1], outward[0]];
        addBacklitPanel(context, from, [from[0] + heading[0] * length, from[1] + heading[1] * length], [0.9, 2.3], {
            glass: random.pick(['backlitPaper', 'backlitMilk', 'backlitLeaded'] as const),
            frame: 'woodPanel',
            sill: 0.1,
            strength: 0.8,
        });
        context.placement.reserve(rect([3, size - 3], [0, depth + 0.4]));
        const inner = rect([r0 + 0.3, r1 - 0.3], [depth - recess + 0.3, depth - 0.3]);
        furnishAlcove(context, inner, random.chance(0.3));
        highSlits(context, 0.8);
        siteLitter(context, random.integer(0, 2));
        cellWalls(context, 5);
    },
};

export const megastructureHalls = {
    stairLattice,
    coolingTower,
    conveyorHall,
    slabGallery,
    shaftField,
    cableForest,
    catwalkGrid,
    roomInTheWall,
} satisfies Record<string, Archetype>;
