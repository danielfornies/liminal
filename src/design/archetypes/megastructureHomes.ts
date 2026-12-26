import type { ChunkContext } from '../../construction/ChunkContext';
import { addDescendingShaft, shaftDescent } from '../../construction/elements/descent';
import { glowColorOf } from '../../construction/elements/lighting';
import { addEdgeGuard, addPathGuard, addSlab } from '../../construction/elements/organic';
import {
    addWellStair,
    type WellStairOptions,
    wellStairEntry,
    wellStairTurns,
} from '../../construction/elements/stairs';
import { addArmchair, addBed } from '../../construction/props/grandProps';
import { addDiningTable, addFloorLamp } from '../../construction/props/homeProps';
import { addKitchenette } from '../../construction/props/officeProps';
import type { Face } from '../../construction/props/sprawlProps';
import { addWashingLine } from '../../construction/props/streetProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround, rectCorners } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { oppositeSide, sides } from '../../types/world';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import {
    addFrontDoor,
    addGalleries,
    addHomeBulb,
    addHomeTower,
    addHomeWindow,
    addOpenHome,
    type HomeLight,
    type HomePaint,
    homeCeiling,
    homePaintOf,
    homeStorey,
} from './dwellingKit';
import { type Face as MegaFace, rectFaces } from './megastructureFacades';
import { endlessDepth, railing } from './megastructureParts';
import { addChasm } from './megastructureSpaces';
import { type AxisFrame, axisFrameTowards } from './recipes';

/**
 * Where people live in the megastructure: flats and front doors that are small, papered and lit, hung on
 * concrete that goes on up and down out of sight. Whoever lives there has only just gone out.
 */

const wallDepth = worldConfig.wallHalfThickness;

/** The measures of a flat cut open: where it stands along the room, how wide it is, and where the drop before it begins and ends. */
const cutaway = { along: [2.2, 7.4], across: [3.4, 12.6], under: 4.9, pit: [2, 14], far: 13.8 } as const;

const wallPapers = ['wallpaper', 'bedroomWallpaperWorn', 'renderSage', 'renderRose', 'plaster'] as const;

type Cell = { along: Vec2; across: Vec2; floor: number; paper: MaterialKey; light: HomeLight };

/** A room nobody can reach, open to the drop: its papered back wall, a door in it, the shape of a bed or a table, and a lamp left on. */
const layCell = (context: ChunkContext, frame: AxisFrame, { along, across, floor, paper, light }: Cell): void => {
    const { random, mesh } = context;
    const box = (material: MaterialKey, a: Vec2, c: Vec2, y: Vec2) => {
        const rect = frame.rect(a, c);
        mesh.box(material, [rect.x0, floor + y[0], rect.z0], [rect.x1, floor + y[1], rect.z1]);
    };
    box(paper, [along[0], along[0] + 0.06], across, [0, homeCeiling]);
    const door = random.range(across[0] + 0.8, across[1] - 0.8);
    box('doorFrame', [along[0] + 0.06, along[0] + 0.1], [door - 0.42, door + 0.42], [0, 2.05]);
    const thing = door > (across[0] + across[1]) / 2 ? across[0] + 1.1 : across[1] - 1.1;
    if (random.chance(0.5)) {
        box('linen', [along[0] + 0.1, along[0] + 2], [thing - 0.45, thing + 0.45], [0.2, 0.5]);
        box('woodPanel', [along[0] + 0.06, along[0] + 0.12], [thing - 0.5, thing + 0.5], [0, 0.95]);
    } else {
        box('woodPanel', [along[0] + 0.7, along[0] + 1.5], [thing - 0.6, thing + 0.6], [0.7, 0.74]);
        box('woodPanel', [along[0] + 1, along[0] + 1.2], [thing - 0.1, thing + 0.1], [0, 0.7]);
    }
    if (light === 'dark') return;

    addHomeBulb(context, frame.point(along[0] + 1.3, (across[0] + across[1]) / 2), floor, light === 'lamp' ? 9 : 0);
};

/** One storey of the tower the flat belongs to: its slab, its walls, and two rooms side by side open to the drop. */
const layStorey = (
    context: ChunkContext,
    frame: AxisFrame,
    { floor, along: [back, front] }: { floor: number; along: Vec2 },
    lights: [HomeLight, HomeLight],
): void => {
    const { random, mesh } = context;
    const [from, to] = cutaway.across;
    const middle = random.range(6.9, 9.1);
    const box = (a: Vec2, c: Vec2, y: Vec2) => {
        const rect = frame.rect(a, c);
        mesh.box('megaConcrete', [rect.x0, floor + y[0], rect.z0], [rect.x1, floor + y[1], rect.z1]);
    };
    box([back, front], [from, to], [homeStorey - 0.3, homeStorey]);
    for (const at of [from, middle - 0.08, to - 0.16])
        box([back, front - (at === from ? 0 : random.range(0, 0.9))], [at, at + 0.16], [0, homeStorey - 0.3]);
    for (const [index, across] of (
        [
            [from + 0.16, middle - 0.08],
            [middle + 0.08, to - 0.16],
        ] as Vec2[]
    ).entries())
        layCell(context, frame, {
            along: [back, front],
            across,
            floor,
            paper: random.pick(wallPapers),
            light: lights[index],
        });
};

/** What is in it: a kitchen along one wall, a bed along the other, and an armchair turned to where the wall was, a lamp beside it. */
const furnishFlat = (context: ChunkContext, frame: AxisFrame): void => {
    const [near, front] = cutaway.along;
    const [from, to] = cutaway.across;
    addKitchenette(
        context,
        { position: frame.point(near + 2.2, from + 0.5), turns: frame.facingAcross(1), elevation: 0 },
        2.6,
    );
    addBed(
        context,
        { position: frame.point(near + 1.9, to - 1.3), turns: frame.facingAcross(-1), elevation: 0 },
        'fabric',
    );
    addArmchair(context, { position: frame.point(front - 1.4, 8.6), turns: frame.facingAlong(1), elevation: 0 });
    addFloorLamp(context, { position: frame.point(front - 1.3, 9.6), turns: frame.facingAlong(1), elevation: 0 });
    addHomeBulb(context, frame.point(near + 2.4, from + 2.2));
};

/** The flats over and under the one that can be walked into: most of them dark, a few with a lamp left on. */
const layTower = (context: ChunkContext, frame: AxisFrame): void => {
    const { random, mesh, ceilingHeight } = context;
    const [near, front] = cutaway.along;
    const back = frame.rect([near, near + 0.2], [...cutaway.across]);
    mesh.box('megaConcrete', [back.x0, homeStorey, back.z0], [back.x1, ceilingHeight, back.z1], ['top', 'bottom']);
    const lampAt = random.shuffle([1, 2, 3, 4]).slice(0, 2);
    for (let storey = 1; (storey + 1) * homeStorey < ceilingHeight; storey++)
        layStorey(context, frame, { floor: storey * homeStorey, along: [near + 0.2, front] }, [
            lampAt.includes(storey) ? 'lamp' : 'dark',
            random.chance(0.3) ? 'glow' : 'dark',
        ]);
    for (let storey = 1; storey < 9; storey++)
        layStorey(context, frame, { floor: -storey * homeStorey, along: [cutaway.under, front] }, [
            random.chance(0.3) ? 'glow' : 'dark',
            storey === 1 || storey === 3 ? 'lamp' : 'dark',
        ]);
};

/**
 * A tower of flats with its front wall gone, storey over storey, up into the haze and down into a drop with no floor:
 * wallpaper, beds and lamps left on in rooms cut in half. The one on this floor has its door open. There is a kitchen
 * in it, and an armchair a step from the edge.
 */
const flatOverTheDrop: Archetype = {
    zone: 'megastructure',
    label: 'Flat with a wall gone',
    weight: 1.6,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random } = context;
        context.standAlone();
        context.raiseCeiling(44);
        const frame = axisFrameTowards(random.pick(sides));
        const paint = homePaintOf(context);
        const [near, front] = cutaway.along;
        const [from, to] = cutaway.across;
        const { under, pit, far } = cutaway;
        addChasm(context, frame.rect([under, far], [...pit]), 'endless', { [frame.startSide]: [[from, to]] }, 0.1);
        addEdgeGuard(context, frame.point(front, from), frame.point(front, to), 0, { style: 'none' });
        addSlab(context, rectCorners(frame.rect([near, front], [from, to])), 0.03, {
            thickness: 0.33,
            material: 'floorboards',
            sideMaterial: 'megaConcrete',
            guard: false,
        });
        addOpenHome(context, frame, {
            along: [near, front],
            across: [from, to],
            door: random.range(6.6, 8.4),
            paint,
            lining: 'wallpaper',
            backed: false,
        });
        furnishFlat(context, frame);
        layTower(context, frame);
        context.addSight(frame.point(front, 8), 4, 'tender');
    },
};

/** The well's measures: its pit and the home beside it, along the room and across it, and how wide its stair is. */
const well = { pit: [2.2, 9.6], across: [2.3, 13.7], home: [11.1, 14.4], rooms: [4.6, 11.4], stair: 1.4 } as const;

/** A home at every turn of the well's stair: its front door in the wall the stair comes down towards, and its windows over the flight that goes on. */
const homesDown = (context: ChunkContext, pit: Rect, stair: WellStairOptions, paint: MaterialKey): void => {
    const { size, random } = context;
    const faces: { face: Face; along: (metres: number) => number }[] = [
        { face: { side: 'n', depth: pit.z0 - wallDepth }, along: (metres) => pit.x0 + metres },
        { face: { side: 'e', depth: size - pit.x1 - wallDepth }, along: (metres) => pit.z0 + metres },
        { face: { side: 's', depth: size - pit.z1 - wallDepth }, along: (metres) => pit.x1 - metres },
        { face: { side: 'w', depth: pit.x0 - wallDepth }, along: (metres) => pit.z1 - metres },
    ];
    for (const [turn, { wall, height }] of wellStairTurns(pit, stair).entries()) {
        const { face, along } = faces[wall];
        const light = turn % 2 === 0 ? 'lamp' : 'glow';
        addFrontDoor(context, face, [along(stair.width / 2), height], { paint, light });
        for (const from of [stair.width + 0.35, stair.width + 2.3]) {
            const span = [along(from), along(from + 1.2)].sort((a, b) => a - b) as Vec2;
            addHomeWindow(context, face, span, [height + 0.9, height + 2.05], random.chance(0.45) ? 'glow' : 'dark');
        }
    }
};

/** The block over the well: a gallery to every storey, up out of reach and out of sight. */
const galleriesUp = (context: ChunkContext, frame: AxisFrame, paint: HomePaint): void => {
    const { mesh, size, ceilingHeight } = context;
    const [near, far] = well.home;
    const block = frame.rect([near, far], [...well.rooms]);
    addHomeTower(context, block, homeStorey, { lit: 0.12, bare: [frame.startSide] });
    mesh.level('megaConcrete', block, homeStorey - 0.01, 'down');
    const front: Face = { side: frame.endSide, depth: size - near - wallDepth };
    addGalleries(context, front, [...well.rooms], [homeStorey, ceilingHeight], { paint, lit: 0.28 });
};

/**
 * A well as deep as a building with front doors all the way down it, one at every turn of the stair, and washing hung
 * from wall to wall. Beside it the galleries of a block go up out of sight, and on the floor between the two one door
 * has been left open on a room with a table laid for two.
 */
const frontDoorWell: Archetype = {
    zone: 'megastructure',
    label: 'Well of front doors',
    takesStairs: false,
    weight: 0,
    descender: { weight: 2.5, drops: [9, 22.5] },
    build: (context) => {
        const { random } = context;
        context.standAlone();
        context.raiseCeiling(44);
        const down = shaftDescent(context)?.side ?? random.pick(sides);
        const frame = axisFrameTowards(oppositeSide[down]);
        const paint = homePaintOf(context);
        const pit = frame.rect([...well.pit], [...well.across]);
        const stair = {
            width: well.stair,
            material: 'megaPaleConcrete',
            finish: { form: 'nosed', trim: 'metalDark', turn: 'landing', soffit: 'raked' },
            guard: railing,
        } as const;
        const { depth, firstWall } = addDescendingShaft(context, pit, {
            fallback: random.pick([18, 22]),
            wall: paint.render,
            floor: 'cobbleStreet',
            stair,
        });
        const steps = { ...stair, from: 0, to: -depth, firstWall };
        addWellStair(context, pit, steps);
        addPathGuard(context, rectCorners(pit), 0, {
            closed: true,
            ...railing,
            gaps: [wellStairEntry(pit, firstWall, well.stair)],
        });
        homesDown(context, pit, steps, paint.door);
        const [near, far] = well.pit;
        for (let line = 0; line < 3; line++) {
            const across = random.range(5.5, 10.5);
            addWashingLine(
                context,
                frame.point(near + 0.05, across),
                frame.point(far - 0.05, across + 1),
                -1.2 - line * 2.6,
            );
        }
        galleriesUp(context, frame, paint);
        addOpenHome(context, frame, {
            along: [...well.home],
            across: [...well.rooms],
            door: random.range(6, 7.5),
            paint,
            lining: 'wallpaper',
            backed: true,
        });
        const room = frame.rect([...well.home], [...well.rooms]);
        context.placement.reserve(room);
        context.mesh.level('floorboards', room, 0.012);
        const table = frame.point(12.8, 9.4);
        addDiningTable(context, { position: table, turns: frame.facingAcross(1), elevation: 0 }, { seats: 2 });
        addHomeBulb(context, table);
        context.addSight([8, 8], 4, 'tender');
    },
};

/** The measures of the pillar and what stands round it, from the middle of the room: the pillar's own half, the walk round it and the drop. */
const pillar = { half: 2, walk: 3.4, drop: 6.3, catwalk: 0.75 } as const;

const walkDeck = { thickness: 0.3, material: 'megaPlate', sideMaterial: 'metalDark', guard: false } as const;

const boxSkins = ['corrugatedRust', 'corrugatedGreen', 'corrugatedGrey', 'renderOchre'] as const;

/** A home the size of a container bolted to the pillar's `face`: struts under it, a lit or a dark window, and a pipe back in to the concrete. */
const boltHome = (
    context: ChunkContext,
    face: MegaFace,
    [along, floor]: Vec2,
    skin: MaterialKey,
    near: boolean,
): void => {
    const { random, mesh } = context;
    const [width, depth, height] = [random.range(2, 3), random.range(1.5, 2.3), 2.4];
    const [from, to] = [along - width / 2, along + width / 2];
    mesh.box(skin, face.at(from, floor, 0), face.at(to, floor + height, depth));
    mesh.box(
        'metalDark',
        face.at(from - 0.08, floor + height, 0),
        face.at(to + 0.08, floor + height + 0.1, depth + 0.15),
    );
    for (const at of [from + 0.15, to - 0.15])
        mesh.tube('metalDark', face.at(at, floor - 1.5, 0), face.at(at, floor, depth - 0.1), 0.05, 5);
    const lit = near || random.chance(0.45);
    const middle = random.range(from + 0.7, to - 0.7);
    if (near)
        context.addLight(face.at(middle, floor + 1.3, depth + 0.9), {
            color: glowColorOf('litWindow'),
            candela: 9,
            behavior: { kind: 'steady' },
        });
    mesh.box(
        lit ? 'litWindow' : 'darkWindow',
        face.at(middle - 0.45, floor + 0.9, depth),
        face.at(middle + 0.45, floor + 1.8, depth + 0.02),
    );
    for (const at of [middle - 0.49, middle - 0.02, middle + 0.45])
        mesh.box('metalDark', face.at(at, floor + 0.86, depth), face.at(at + 0.04, floor + 1.84, depth + 0.05));
    mesh.tube(
        'metalRust',
        face.at(to - 0.3, floor + height, 0.4),
        face.at(to - 0.3, floor + height + 1.4, 0.05),
        0.06,
        5,
    );
};

/** Homes up and down the pillar on all its sides, the nearest on each throwing their light on the walk or into the drop. */
const boltHomes = (context: ChunkContext, rect: Rect): void => {
    const { random, ceilingHeight } = context;
    for (const [side, face] of rectFaces(rect, 'out').entries()) {
        const skin = random.pick(boxSkins);
        const hang = (floor: number, near: boolean) =>
            boltHome(context, face, [random.range(1, face.length - 1), floor], skin, near);
        const up = random.range(3.3, 4.6);
        for (let floor = up; floor < ceilingHeight - 5; floor += random.range(3, 5.5)) hang(floor, floor === up);
        const down = random.range(-5, -3.6);
        for (let floor = down; floor > -36; floor -= random.range(3, 6)) hang(floor, floor === down && side % 2 === 0);
    }
};

/** The home on the walk itself, hung out over the drop, its door open: a bed in it, and a lamp. */
const layHut = (context: ChunkContext, frame: AxisFrame, paint: HomePaint): void => {
    const middle = context.size / 2;
    const [near, far] = [middle - pillar.half, middle + pillar.half];
    const across: Vec2 = [middle + pillar.half, middle + pillar.half + 3];
    addSlab(
        context,
        rectCorners(frame.rect([middle - pillar.walk, far], [middle + pillar.walk, across[1]])),
        0.03,
        walkDeck,
    );
    context.mesh.level('floorboards', frame.rect([near, far], across), 0.045);
    addOpenHome(context, frame, {
        along: [near, far],
        across,
        door: across[0] + 0.85,
        paint: { ...paint, render: 'corrugatedGreen' },
        lining: 'bedroomWallpaperWorn',
        backed: true,
    });
    addBed(
        context,
        { position: frame.point(far - 1.3, across[1] - 1.15), turns: frame.facingAlong(-1), elevation: 0.03 },
        'fabric',
    );
    addHomeBulb(context, frame.point(near + 1.6, across[0] + 1.2));
};

/** The walk round the pillar and the two catwalks to it, of tread plate, railed wherever nothing meets them. */
const layWalk = (context: ChunkContext, frame: AxisFrame): void => {
    const middle = context.size / 2;
    const { half, walk, drop, catwalk } = pillar;
    const [near, far] = [middle - walk, middle + walk];
    for (const [a, c] of [
        [
            [near, far],
            [near, middle - half],
        ],
        [
            [near, far],
            [middle + half, far],
        ],
        [
            [near, middle - half],
            [middle - half, middle + half],
        ],
        [
            [middle + half, far],
            [middle - half, middle + half],
        ],
        [
            [middle - drop - 0.3, near],
            [middle - catwalk, middle + catwalk],
        ],
        [
            [far, middle + drop + 0.3],
            [middle - catwalk, middle + catwalk],
        ],
    ] as [Vec2, Vec2][])
        addSlab(context, rectCorners(frame.rect(a, c)), 0.03, walkDeck);
    const hut = middle + half + 3;
    const rail = (from: Vec2, to: Vec2) =>
        addEdgeGuard(context, frame.point(...from), frame.point(...to), 0.03, railing);
    rail([near, near], [far, near]);
    rail([near, near], [near, middle - catwalk]);
    rail([near, middle + catwalk], [near, far]);
    rail([far, near], [far, middle - catwalk]);
    rail([far, middle + catwalk], [far, far]);
    rail([middle + half, far], [far, far]);
    rail([near, far], [near, hut]);
    rail([near, hut], [middle - half, hut]);
    for (const sign of [-1, 1]) {
        const across = middle + sign * catwalk;
        rail([middle - drop, across], [near, across]);
        rail([far, across], [middle + drop, across]);
    }
};

/**
 * One pillar of the structure, four metres thick, going up through the roof and down through a drop with no floor, and
 * homes bolted to it like limpets, above and below, some with a light on. Two catwalks reach the walk round it, where
 * one of the homes has its door open.
 */
const pillarHomes: Archetype = {
    zone: 'megastructure',
    label: 'Homes on a pillar',
    weight: 1.4,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, mesh } = context;
        context.standAlone();
        context.raiseCeiling(44);
        const middle = size / 2;
        const frame = axisFrameTowards(context.random.pick(sides));
        const paint = homePaintOf(context);
        const { half, drop, catwalk } = pillar;
        const gap: Vec2 = [middle - catwalk, middle + catwalk];
        addChasm(
            context,
            rectAround([middle, middle], drop),
            'endless',
            { [frame.startSide]: [gap], [frame.endSide]: [gap] },
            0.1,
        );
        const shaft = rectAround([middle, middle], half);
        mesh.box(
            'megaConcrete',
            [shaft.x0, -endlessDepth, shaft.z0],
            [shaft.x1, context.ceilingHeight, shaft.z1],
            ['top', 'bottom'],
        );
        context.addBoxCollider(shaft);
        layWalk(context, frame);
        boltHomes(context, shaft);
        layHut(context, frame, paint);
        context.addSight([middle, middle], 4, 'tender');
    },
};

export const megastructureHomes = {
    flatOverTheDrop,
    frontDoorWell,
    pillarHomes,
} satisfies Record<string, Archetype>;
