import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFacePoint } from '../../construction/edgeFrame';
import { addRoundDuct } from '../../construction/elements/ceilingPlant';
import { addNeonTube } from '../../construction/elements/fittings';
import { addPool } from '../../construction/elements/pool';
import { addColumn } from '../../construction/elements/structure';
import {
    addBeam,
    addDjBooth,
    addLaserFan,
    addMovingHead,
    addPartySmoke,
    addSmokeBank,
    addSpeakerStack,
    addStrobe,
    addWatcher,
    clubBlink,
    laserMaterials,
    watchingPoses,
} from '../../construction/props/clubProps';
import {
    addBanquette,
    addCabana,
    addDanceCage,
    addDancerPodium,
    addFestoon,
    addLedRing,
    addLightFins,
    addMirrorCeiling,
    addMirrorColumn,
    addPen,
    addPerformer,
    banquetteSize,
    danceCageHeight,
} from '../../construction/props/clubStageProps';
import { addPalm } from '../../construction/props/desertProps';
import { addChain } from '../../construction/props/hellProps';
import { expandRect, rectAround, rectOf } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { innerRect, lowerCeiling } from './cityRecipes';
import { dancersIn, headingTo, pressIn } from './clubCrowd';
import { atHeight, boothAtEnd, hangTruss, laneAcross, raiseHall, rigDrop } from './clubRigging';
import { type AxisFrame, axisFrame, claimAgainstRoomWall, preferredAxis, solidSides } from './recipes';

/**
 * The club's great rooms, each after a kind of club there really is: a superclub's hall of podiums, an island
 * club round its pool, a mirrored room, a cellar of cages and a rave in a dead power station. The floors in them
 * are black and polished whatever the wing is done out in, so every light in the room lies in the floor too.
 */

/** Takes `rect` for something standing in the room, true if it was free of furniture, stairs and doorways. */
const claimRoom = (context: ChunkContext, rect: Rect): boolean =>
    context.clearOfStairs(rect) && context.placement.claim(rect);

/** The whole chunk as a room, for standing things against its edge walls. */
const wholeRoom = ({ size }: ChunkContext): Rect => rectOf(0, 0, size, size);

/**
 * The podium hall: a great drum in the middle with three dancing on it under rings of light hung one inside
 * another, four lesser podiums round it at different heights, each with its pole and its dancer, black fins up
 * the walls with light running from one to the next, and the crowd packed in between with its arms up.
 */
const podiums: Archetype = {
    zone: 'club',
    label: 'Podium hall',
    weight: 3,
    build: (context) => {
        const { random, size } = context;
        context.finishIn({ floor: 'clubFloor', ceiling: 'clubBlack', wallLower: 'clubBlack', wallUpper: 'clubBlack' });
        const ceiling = raiseHall(context, [9, 10, 11]);
        const frame = axisFrame(preferredAxis(context));
        const middle: Vec2 = [size / 2, size / 2];
        const poleTop = ceiling - rigDrop;
        boothAtEnd(context, frame);
        if (claimRoom(context, rectAround(middle, 1.8)))
            addDancerPodium(context, middle, { radius: 1.6, height: 1.3, shift: 0, dancers: 3 });
        const lesser: Vec2[] = [
            [4.2, 4.2],
            [4.2, size - 4.2],
            [size - 5.2, 3.6],
            [size - 5.2, size - 3.6],
        ];
        for (const [index, [along, across]] of lesser.entries()) {
            const at = frame.point(along, across);
            if (!claimRoom(context, rectAround(at, 0.95))) continue;

            const yaw = headingTo(at, middle);
            const height = random.range(0.9, 1.7);
            addDancerPodium(context, at, { radius: 0.75, height, shift: index + 1, poleTop, yaw });
            addMovingHead(context, [at[0], poleTop - 0.2, at[1]], [at[0], height, at[1]], { shift: index * 2 });
        }
        for (const [ring, radius] of [3.6, 2.5, 1.4].entries())
            addLedRing(context, [middle[0], ceiling - 1.6 - ring * 0.9, middle[1]], radius, ring * 2);
        for (const across of [4.2, size - 4.2])
            hangTruss(
                context,
                atHeight(frame, 2.4, across, ceiling - rigDrop),
                atHeight(frame, size - 2.4, across, ceiling - rigDrop),
            );
        for (const side of solidSides(context)) addLightFins(context, side, [0.05, ceiling - 1]);
        const floor = innerRect(context, 1.6);
        const lanes = { trails: laneAcross(frame, floor, 2.7), clearing: { centre: middle, radius: 1.9 } };
        pressIn(context, floor, lanes, { most: 12, front: 5, watching: 0.25, focus: middle });
        if (random.chance(0.6)) addPartySmoke(context, innerRect(context, 1.5), 8);
        addSmokeBank(context, innerRect(context, 0.5), [2.2, 4.6]);
    },
};

/** A white arch outlined in neon on the solid wall at `side`, `along` it, throwing `candela` of light, or none. */
const neonArch = (
    context: ChunkContext,
    side: Side,
    along: number,
    material: 'neonPink' | 'neonCyan',
    candela: number,
): void => {
    const [half, springing] = [1.35, 2.7];
    if (!context.mountOnWall(side, [along - half - 0.1, along + half + 0.1], [0, springing + half + 0.1])) return;

    const curve = Array.from({ length: 11 }, (_, index): Vec3 => {
        const angle = Math.PI * (1 - index / 10);
        return wallFacePoint(side, along + Math.cos(angle) * half, springing + Math.sin(angle) * half, 0.04);
    });
    const outline = [
        wallFacePoint(side, along - half, 0.1, 0.04),
        ...curve,
        wallFacePoint(side, along + half, 0.1, 0.04),
    ];
    const face = wallFacePoint(side, along, 2, 0);
    const out = wallFacePoint(side, along, 2, 0.8);
    addNeonTube(context, outline, { material, behavior: { kind: 'buzz' }, candela }, [
        out[0] - face[0],
        0,
        out[2] - face[2],
    ]);
};

/** The roof cut open over `rect` onto the last of the dusk, a few stars out in it. */
const openToDusk = (context: ChunkContext, rect: Rect): void => {
    const { mesh, random } = context;
    const [low, high] = [context.ceilingHeight, context.ceilingHeight + 0.8];
    context.ceilingHoles.push(rect);
    const rim = context.info.zone.materials.ceiling;
    const { x0, z0, x1, z1 } = rect;
    mesh.box(rim, [x0 - 0.1, low, z0], [x0, high, z1]);
    mesh.box(rim, [x1, low, z0], [x1 + 0.1, high, z1]);
    mesh.box(rim, [x0, low, z0 - 0.1], [x1, high, z0]);
    mesh.box(rim, [x0, low, z1], [x1, high, z1 + 0.1]);
    mesh.level('islandDusk', rect, high, 'down');
    for (let star = 0; star < 70; star++) {
        const [x, z] = [random.range(x0 + 0.1, x1 - 0.1), random.range(z0 + 0.1, z1 - 0.1)];
        mesh.level('islandStar', rectAround([x, z], random.range(0.006, 0.016)), high - 0.01, 'down');
    }
};

/** A palm in each corner of the island club where the floor is free, lit from its foot in a colour of its own. */
const cornerPalms = (context: ChunkContext): void => {
    const { size } = context;
    const palms = [1.7, size - 1.7].flatMap((along) => [1.7, size - 1.7].map((across) => [along, across] as Vec2));
    for (const [index, at] of palms.entries()) {
        if (!claimRoom(context, rectAround(at, 0.5))) continue;

        addPalm(context, { position: at, turns: 0, decay: 'whole' }, 3.9);
        context.addCircleCollider(at, 0.3);
        const inward = headingTo(at, [size / 2, size / 2]);
        context.addLight([at[0] + Math.sin(inward) * 0.6, 0.5, at[1] + Math.cos(inward) * 0.6], {
            color: [0xff3fa8, 0xff8a3a, 0x30d8ff, 0xa050ff][index % 4],
            candela: 13,
            behavior: { kind: 'pulse', periodSeconds: 5 + index, minimum: 0.6 },
        });
    }
};

/**
 * The island club: white walls and white arches outlined in neon, open to the dusk over a pool lit turquoise,
 * dancers on two drums standing in the water, palms lit from below, linen-hung daybeds, bulbs strung across from
 * wall to wall, a DJ at the head of the pool and people round it with a glass in their hand.
 */
const island: Archetype = {
    zone: 'club',
    label: 'Island pool club',
    weight: 3,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random, size } = context;
        context.finishIn({
            floor: 'storeTerrazzo',
            ceiling: 'schoolPlasterWhite',
            wallLower: 'schoolPlasterWhite',
            wallUpper: 'schoolPlasterWhite',
        });
        const frame = axisFrame(preferredAxis(context));
        const pool = frame.rect([4.6, size - 5], [5.4, size - 5.4]);
        openToDusk(context, frame.rect([2.6, size - 2.6], [3.4, size - 3.4]));
        addPool(context, pool, {
            depth: 1.15,
            stepsFrom: frame.startSide,
            finish: { tile: 'zelligePool', coping: 'schoolPlasterWhite', water: 'coldWater' },
            surround: 'storeTerrazzo',
        });
        for (const [island, along] of [7.6, 9.9].entries()) {
            const at = frame.point(along, size / 2 + (island ? 0.9 : -0.9));
            context.mesh.cylinder('schoolPlasterWhite', at, 0.62, [-1.15, 0.42], { segments: 24 });
            context.mesh.cylinder('neonPink', at, 0.63, [0.3, 0.35], { segments: 24, capped: false });
            context.addCircleCollider(at, 0.65, { bottom: -1.2, top: 0.42 });
            addPerformer(context, at, 0.42, random.range(0, Math.PI * 2));
        }
        const booth = frame.rect([size - 3.5, size - 1.7], [6, 10]);
        if (claimRoom(context, booth))
            addDjBooth(context, { position: frame.point(size - 2.5, size / 2), turns: frame.facingAlong(-1) });
        cornerPalms(context);
        for (const [index, side] of solidSides(context).entries())
            for (const along of [4.6, 8, 11.4])
                neonArch(context, side, along, index % 2 ? 'neonCyan' : 'neonPink', along === 8 ? 16 : 0);
        const cushions = random.pick(['magentaCloth', 'velvet'] as const);
        for (const side of random.shuffle([...sides]))
            for (const offset of [-3.2, 0, 3.2]) {
                const cabana = claimAgainstRoomWall(context, wholeRoom(context), side, [2.3, 2], 1.05, offset);
                if (cabana && context.isClear(rectAround(cabana.position, 1))) addCabana(context, cabana, cushions);
            }
        const strung = context.ceilingHeight - 0.5;
        for (const along of [3.4, 6.4, 9.4, 12.4])
            addFestoon(
                context,
                atHeight(frame, along, 0.3, strung),
                atHeight(frame, along + random.range(-0.8, 0.8), size - 0.3, strung),
                0.8,
            );
        const focus = frame.point(size - 2.5, size / 2);
        dancersIn(context, innerRect(context, 1), 15, { focus, crowd: 'packed', watching: 0.4, strange: 0 });
        if (random.chance(0.35)) addPartySmoke(context, expandRect(pool, 1), 6);
    },
};

/**
 * The mirrored room: low, dark and warm, its ceiling all mirror in a line of pink light, so the dancers on their
 * podiums dance upside down overhead. Columns faced in glass, horseshoes of velvet round lamplit tables along the
 * walls, and hardly any smoke.
 */
const mirrorRoom: Archetype = {
    zone: 'club',
    label: 'Mirrored room',
    weight: 2.8,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        context.finishIn({
            floor: 'clubFloor',
            ceiling: 'clubBlack',
            wallLower: 'clubVelvet',
            wallUpper: 'clubVelvet',
        });
        const height = lowerCeiling(context, 4.2);
        const frame = axisFrame(preferredAxis(context));
        const middle: Vec2 = [size / 2, size / 2];
        addMirrorCeiling(context, innerRect(context, 1.9), height, { kind: 'pulse', periodSeconds: 6, minimum: 0.65 });
        for (const along of [4.4, size - 4.4])
            for (const across of [4.4, size - 4.4]) {
                const at = frame.point(along, across);
                if (claimRoom(context, rectAround(at, 0.5))) addMirrorColumn(context, at, 0.32, height);
            }
        for (const [index, along] of [5.4, 8, 10.6].entries()) {
            const at = frame.point(along, size / 2 + [-1.6, 1.4, -1.6][index]);
            if (!claimRoom(context, rectAround(at, 0.9))) continue;

            const podium = { radius: 0.7, height: 0.6, shift: [0, 5, 4][index], poleTop: height - 0.02 };
            addDancerPodium(context, at, { ...podium, yaw: random.range(0, Math.PI * 2) });
            context.addDownlight([at[0], height - 0.1, at[1]], 1.1, 0.6, {
                color: 0xffc890,
                candela: 26,
                behavior: { kind: 'steady' },
            });
        }
        const velvet = random.pick(['velvet', 'clubVelvet'] as const);
        for (const side of random.shuffle([...sides]))
            for (const offset of [-3.4, 0, 3.4]) {
                const [width, deep] = banquetteSize;
                const booth = claimAgainstRoomWall(context, wholeRoom(context), side, [width, deep], 1.25, offset);
                if (booth) addBanquette(context, booth, velvet);
            }
        for (let lamp = 0; lamp < 4; lamp++) {
            const angle = ((lamp + 0.5) / 4) * Math.PI * 2;
            context.addLight([middle[0] + Math.cos(angle) * 4.6, 2.6, middle[1] + Math.sin(angle) * 4.6], {
                color: [0xff2f8a, 0xff7a3a, 0xc03aff, 0xff3050][lamp],
                candela: 20,
                behavior: { kind: 'pulse', periodSeconds: 4 + lamp, minimum: 0.55 },
            });
        }
        dancersIn(context, innerRect(context, 1.4), 13, { focus: middle, crowd: 'packed', watching: 0.55, strange: 0 });
        if (random.chance(0.3)) addSmokeBank(context, innerRect(context, 1), [1.1]);
    },
};

/** Whoever is shut in a pen `width` wide and `depth` deep: up against the wire, looking out through it. */
const fillPen = (context: ChunkContext, width: number, depth: number): void => {
    const { random } = context;
    const people = random.integer(3, 4);
    for (let person = 0; person < people; person++) {
        const x = -width / 2 + (width * (person + 0.5)) / people + random.range(-0.1, 0.1);
        const position: Vec2 = [x, depth / 2 - random.range(0.5, 0.95)];
        const placement = { position, turns: 0, pose: { yaw: random.range(-0.35, 0.35) } } as const;
        addWatcher(context, placement, random.pick(watchingPoses), 'packed');
    }
};

/** Pens of people down the hall's walls, its long ones first, wherever no doorway or stair takes the floor. */
const pensAlongWalls = (context: ChunkContext, frame: AxisFrame): void => {
    const { random } = context;
    const pen = { width: 3, depth: 2, height: 2.7 };
    let pens = 0;
    for (const side of [...frame.acrossSides, frame.endSide, frame.startSide]) {
        if (context.info.edges[side].shape.kind === 'open') continue;

        for (const offset of [-4.7, -1.6, 1.5, 4.6]) {
            if (pens === 8) break;

            const at = claimAgainstRoomWall(context, wholeRoom(context), side, [pen.width, pen.depth], 1.05, offset);
            if (!at || !context.clearOfStairs(rectAround(at.position, pen.width / 2))) continue;

            const light = random.chance(0.3) ? ({ kind: 'flicker' } as const) : ({ kind: 'buzz' } as const);
            addPen(context, at, { ...pen, light }, () => fillPen(context, pen.width, pen.depth));
            pens++;
        }
    }
};

/**
 * The cages: a rusted works with pens of chain-link down its walls and people shut in them, up against the wire
 * and looking out, under red lamps. Cages hang on chains over the floor with somebody dancing in each, ducts cross
 * the roof, a work lamp fails and catches again, and a strobe goes off somewhere behind it all.
 */
const cages: Archetype = {
    zone: 'club',
    label: 'The cages',
    weight: 3,
    build: (context) => {
        const { random, size } = context;
        context.finishIn({
            floor: 'clubSlab',
            ceiling: 'clubSlab',
            wallLower: 'corrugatedRust',
            wallUpper: 'clubBrick',
        });
        const ceiling = raiseHall(context, [7.5, 8.5]);
        const frame = axisFrame(preferredAxis(context));
        pensAlongWalls(context, frame);
        const hung: Vec2[] = [
            [5, 5.4],
            [8, 10.4],
            [11, 5.6],
        ];
        for (const [index, [along, across]] of hung.entries()) {
            const at = frame.point(along, across);
            if (!context.clearOfStairs(rectAround(at, 0.9))) continue;

            const bottom = Math.min(random.range(2.5, 3.2), ceiling - danceCageHeight - 0.8);
            addDanceCage(context, at, bottom, [2, 5, 0][index]);
        }
        for (const across of [3.6, size - 3.6])
            addRoundDuct(context, { axis: frame.axis, across, span: [0.6, size - 0.6] }, 0.32);
        for (const [index, along] of [4.5, 11.5].entries())
            addStrobe(context, atHeight(frame, along, size / 2, ceiling - 0.9), clubBlink(index, 2, 3.4, 0.06));
        for (const [index, across] of [2.6, size - 2.6].entries())
            context.addLight(atHeight(frame, size / 2 + (index ? 3 : -3), across, 3.6), {
                color: 0xff8a30,
                candela: 30,
                behavior: { kind: index ? 'buzz' : 'flicker' },
            });
        const floor = innerRect(context, 3.2);
        const lanes = { trails: laneAcross(frame, floor) };
        pressIn(context, floor, lanes, { most: 20, front: 8, watching: 0.35 });
        addSmokeBank(context, innerRect(context, 0.5), [1.2, 2.9]);
        if (random.chance(0.5)) addPartySmoke(context, innerRect(context, 2), 7);
    },
};

/** A tall window on the solid wall at `side`, its steel shutter ajar on a cold night. */
const shutteredWindow = (context: ChunkContext, side: Side, along: number, heights: Vec2, flash?: number): void => {
    const half = 0.6;
    if (!context.mountOnWall(side, [along - half - 0.1, along + half + 0.1], heights)) return;

    const { mesh } = context;
    const [low, high] = heights;
    const behavior = flash === undefined ? undefined : clubBlink(flash, 4, 2.4, 0.08);
    const pane = behavior ? { material: 'strobeLamp' as const, animation: behavior } : 'shutterLight';
    mesh.box(
        'clubTruss',
        wallFacePoint(side, along - half - 0.08, low - 0.08),
        wallFacePoint(side, along + half + 0.08, high + 0.08, 0.03),
    );
    const slats = Math.round((high - low) / 0.42);
    for (let slat = 0; slat < slats; slat++) {
        const y = low + ((high - low) * slat) / slats;
        mesh.box(
            pane,
            wallFacePoint(side, along - half, y + 0.27, 0.03),
            wallFacePoint(side, along + half, y + 0.36, 0.045),
        );
    }
    const at = wallFacePoint(side, along, low + 1, 1);
    if (behavior) context.addLight(at, { color: 0xffffff, candela: 34, behavior });
    else context.addLight(at, { color: 0x9fc4ea, candela: 8, behavior: { kind: 'steady' } });
};

/** A cluster of loudspeakers hung on chains over `[x, z]`, its foot at `bottom`, facing `target`. */
const hungSpeakers = (context: ChunkContext, position: Vec2, bottom: number, target: Vec2): void => {
    const tiers = 3;
    const yaw = headingTo(position, target);
    addSpeakerStack(context, { position, turns: 0, elevation: bottom, pose: { yaw }, decay: 'whole' }, tiers, 1.3);
    const top = bottom + tiers * 0.75;
    for (const side of [-0.45, 0.45]) {
        const at: Vec3 = [
            position[0] + Math.cos(yaw) * side,
            context.ceilingHeight,
            position[1] - Math.sin(yaw) * side,
        ];
        addChain(context, at, context.ceilingHeight - top);
    }
};

/** Hard white beams down through the smoke from a truss hung `rig` up along the hall, struck one after another. */
const whiteBeams = (context: ChunkContext, frame: AxisFrame, rig: number): void => {
    const { random, size } = context;
    const [from, to] = [atHeight(frame, 2.4, size / 2, rig), atHeight(frame, size - 2.4, size / 2, rig)];
    hangTruss(context, from, to);
    const beams = 8;
    for (let beam = 0; beam < beams; beam++) {
        const along = 3 + ((size - 6) * beam) / (beams - 1);
        const lens = atHeight(frame, along, size / 2, rig - 0.3);
        const across = size / 2 + (beam % 2 ? 1 : -1) * random.range(1, 4.6);
        const target = atHeight(frame, along + random.range(-1, 1), across, 0.05);
        const animation = clubBlink(beam % 4, 4, 1.875, 0.3);
        context.mesh.cylinder('clubSpeaker', [lens[0], lens[2]], 0.12, [lens[1], lens[1] + 0.3], { segments: 8 });
        addBeam(context, lens, target, [0.06, 0.5], { material: 'beamGlare', animation }, { sides: 6, fade: 0.35 });
        if (beam % 2 === 0)
            context.addLight([target[0], 1.6, target[2]], { color: 0xe8f0ff, candela: 18, behavior: animation });
    }
};

/**
 * The power station: a turbine hall gone over to techno. Four colossal piers of raw concrete run up out of the
 * smoke into the dark, tall windows stand shuttered on a cold night, speakers hang on chains at the corners of the
 * floor, and nothing lights the crowd but hard white beams and the strobes going off behind the shutters.
 */
const powerStation: Archetype = {
    zone: 'club',
    label: 'Power station',
    weight: 2.8,
    build: (context) => {
        const { random, size } = context;
        context.finishIn({ floor: 'clubSlab', ceiling: 'clubSlab', wallLower: 'clubSlab', wallUpper: 'clubSlab' });
        const ceiling = raiseHall(context, [13, 14, 15]);
        const frame = axisFrame(preferredAxis(context));
        const middle: Vec2 = [size / 2, size / 2];
        boothAtEnd(context, frame);
        for (const along of [3.8, size - 3.8])
            for (const across of [3.8, size - 3.8]) {
                const at = frame.point(along, across);
                if (claimRoom(context, rectAround(at, 1)))
                    addColumn(context, at, { style: 'square', radius: 0.8, material: 'clubSlab' });
            }
        for (const side of solidSides(context))
            for (const [index, along] of [4, 8, 12].entries())
                shutteredWindow(context, side, along, [3.4, ceiling - 2], index === 1 ? undefined : index + 1);
        for (const [along, across] of [
            [5.6, 5.6],
            [5.6, size - 5.6],
            [size - 5.6, 5.6],
            [size - 5.6, size - 5.6],
        ])
            hungSpeakers(context, frame.point(along, across), 3.4, middle);
        whiteBeams(context, frame, 7.4);
        addLaserFan(context, {
            origin: atHeight(frame, size - 2.6, size / 2, 3.6),
            material: random.pick(laserMaterials),
            beams: 9,
            spread: 1.5,
            heading: headingTo(frame.point(size - 2.6, size / 2), frame.point(0, size / 2)),
            tilt: 0.06,
            plane: 'horizontal',
            periodSeconds: 2.6,
        });
        const floor = frame.rect([2.6, size - 4.8], [2.6, size - 2.6]);
        const focus = frame.point(size - 3.2, size / 2);
        pressIn(context, floor, { trails: laneAcross(frame, floor) }, { most: 50, front: 14, watching: 0.3, focus });
        context.addLight([middle[0], 2.8, middle[1]], {
            color: random.pick([0xff2030, 0xff3a1a, 0x3a5aff]),
            candela: 40,
            behavior: { kind: 'pulse', periodSeconds: 0.9375, minimum: 0.3 },
        });
        addSmokeBank(context, innerRect(context, 0.5), [1.3, 2.4, 3.8, 5.6]);
        addPartySmoke(context, innerRect(context, 1.5), 12);
    },
};

export const clubVenueArchetypes = {
    clubPodiums: podiums,
    clubIsland: island,
    clubMirrorRoom: mirrorRoom,
    clubCages: cages,
    clubPowerStation: powerStation,
} satisfies Record<string, Archetype>;
