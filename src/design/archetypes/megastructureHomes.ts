import type { ChunkContext } from '../../construction/ChunkContext';
import { addDescendingShaft, shaftDescent } from '../../construction/elements/descent';
import { addEdgeGuard, addPathGuard, addSlab } from '../../construction/elements/organic';
import {
    addWellStair,
    type WellStairOptions,
    wellStairEntry,
    wellStairTurns,
} from '../../construction/elements/stairs';
import { addPlainChair } from '../../construction/elements/surreal';
import { addCastBunk, addCastCounter, addCastTable } from '../../construction/props/cellProps';
import { type Face, faceBox, facePoint } from '../../construction/props/sprawlProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { middleOfSpan } from '../../shared/math';
import { rectAround, rectCorners } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { oppositeSide, sides } from '../../types/world';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import {
    addCellLamp,
    addGalleries,
    addHatch,
    addHomeTower,
    addOpenHome,
    addSlit,
    type HomeLight,
    type HomeLook,
    hatchSize,
    homeCeiling,
    homeLining,
    homeLookOf,
    homeStorey,
} from './dwellingKit';
import { slungCable } from './megastructureFacades';
import { endlessDepth, railing } from './megastructureParts';
import { addChasm } from './megastructureSpaces';
import { type AxisFrame, axisFrameTowards } from './recipes';

/**
 * Where people live in the megastructure: cells cast in its own concrete, shut by its own hatches and lit along its own
 * seams, stacked up and down out of sight. Whoever lives there has only just gone out.
 */

const wallDepth = worldConfig.wallHalfThickness;

/** The measures of a cell cut open: where it stands along the room, how wide it is, and where the drop before it begins and ends. */
const cutaway = { along: [2.2, 7.4], across: [3.4, 12.6], under: 4.9, pit: [2, 14], far: 13.8 } as const;

type Cell = { along: Vec2; across: Vec2; floor: number; light: HomeLight };

/** A cell nobody can reach, open to the drop: bare concrete, the hatch in its back wall, a bunk or a table cast in it or nothing, and a light left on. */
const layCell = (
    context: ChunkContext,
    frame: AxisFrame,
    { along: [back], across, floor, light }: Cell,
    { seam }: HomeLook,
): void => {
    const { random, mesh } = context;
    const box = (material: MaterialKey, a: Vec2, c: Vec2, y: Vec2) => {
        const rect = frame.rect(a, c);
        mesh.box(material, [rect.x0, floor + y[0], rect.z0], [rect.x1, floor + y[1], rect.z1]);
    };
    box(homeLining, [back, back + 0.06], across, [0, homeCeiling]);
    const { half, height } = hatchSize;
    const hatch = random.range(across[0] + 0.8, across[1] - 0.8);
    box('metalDark', [back + 0.06, back + 0.12], [hatch - half, hatch + half], [0, height]);
    box(light === 'dark' ? 'metalPaint' : seam, [back + 0.12, back + 0.13], [hatch + 0.36, hatch + 0.39], [0.1, 1.98]);
    const thing = hatch > middleOfSpan(across) ? across[0] + 0.55 : across[1] - 0.55;
    const kind = random.weighted({ bunk: 5, table: 3, nothing: 2 });
    if (kind === 'bunk') {
        box(homeLining, [back + 0.1, back + 2.2], [thing - 0.45, thing + 0.45], [0, 0.4]);
        box('rubber', [back + 0.2, back + 2.1], [thing - 0.4, thing + 0.4], [0.4, 0.48]);
    } else if (kind === 'table') {
        box(homeLining, [back + 0.9, back + 1.7], [thing - 0.5, thing + 0.5], [0.64, 0.74]);
        box(homeLining, [back + 1.1, back + 1.5], [thing - 0.2, thing + 0.2], [0, 0.64]);
    }
    if (light === 'dark') return;

    addCellLamp(context, frame.point(back + 1.3, middleOfSpan(across)), floor, light === 'lamp' ? 9 : 0);
};

/** One storey of the tower the cell belongs to: its slab, its walls, and two cells side by side open to the drop. */
const layStorey = (
    context: ChunkContext,
    frame: AxisFrame,
    look: HomeLook,
    { floor, along: [back, front] }: { floor: number; along: Vec2 },
    lights: [HomeLight, HomeLight],
): void => {
    const { random, mesh } = context;
    const [from, to] = cutaway.across;
    const middle = random.range(6.9, 9.1);
    const box = (a: Vec2, c: Vec2, y: Vec2) => {
        const rect = frame.rect(a, c);
        mesh.box(look.mass, [rect.x0, floor + y[0], rect.z0], [rect.x1, floor + y[1], rect.z1]);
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
        layCell(context, frame, { along: [back, front], across, floor, light: lights[index] }, look);
};

/** What is in it: a counter cast along one wall, a bunk along the other, and one block to sit on, turned to where the wall was. */
const furnishCell = (context: ChunkContext, frame: AxisFrame): void => {
    const [near, front] = cutaway.along;
    const [from, to] = cutaway.across;
    addCastCounter(
        context,
        { position: frame.point(near + 2.2, from + 0.5), turns: frame.facingAcross(1), elevation: 0 },
        2.6,
    );
    addCastBunk(context, {
        position: frame.point(near + 2.2, to - 0.66),
        turns: frame.facingAcross(-1),
        elevation: 0,
    });
    addPlainChair(context, { position: frame.point(front - 1.4, 8.6), turns: frame.facingAlong(1), elevation: 0 });
    addCellLamp(context, frame.point(near + 2.4, (from + to) / 2));
};

/** The cells over and under the one that can be walked into: most of them dark, a few with a light left on. */
const layTower = (context: ChunkContext, frame: AxisFrame, look: HomeLook): void => {
    const { random, mesh, ceilingHeight } = context;
    const [near, front] = cutaway.along;
    const back = frame.rect([near, near + 0.2], [...cutaway.across]);
    mesh.box(look.mass, [back.x0, homeStorey, back.z0], [back.x1, ceilingHeight, back.z1], ['top', 'bottom']);
    const lampAt = random.shuffle([1, 2, 3, 4]).slice(0, 2);
    for (let storey = 1; (storey + 1) * homeStorey < ceilingHeight; storey++)
        layStorey(context, frame, look, { floor: storey * homeStorey, along: [near + 0.2, front] }, [
            lampAt.includes(storey) ? 'lamp' : 'dark',
            random.chance(0.3) ? 'glow' : 'dark',
        ]);
    for (let storey = 1; storey < 9; storey++)
        layStorey(context, frame, look, { floor: -storey * homeStorey, along: [cutaway.under, front] }, [
            random.chance(0.3) ? 'glow' : 'dark',
            storey === 1 || storey === 3 ? 'lamp' : 'dark',
        ]);
};

/**
 * A tower of cells with its front wall gone, storey over storey, up into the haze and down into a drop with no floor:
 * bunks and lights left on in rooms cut in half. The one on this floor has its hatch open. There is a counter in it, a
 * bunk, and one seat a step from the edge.
 */
const flatOverTheDrop: Archetype = {
    zone: 'megastructure',
    label: 'Cells with a wall gone',
    weight: 1.6,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random } = context;
        context.standAlone();
        context.raiseCeiling(44);
        const frame = axisFrameTowards(random.pick(sides));
        const look = homeLookOf(context);
        const [near, front] = cutaway.along;
        const [from, to] = cutaway.across;
        const { under, pit, far } = cutaway;
        addChasm(context, frame.rect([under, far], [...pit]), 'endless', { [frame.startSide]: [[from, to]] }, 0.1);
        addEdgeGuard(context, frame.point(front, from), frame.point(front, to), 0, { style: 'none' });
        addSlab(context, rectCorners(frame.rect([near, front], [from, to])), 0.03, {
            thickness: 0.33,
            material: look.floor,
            sideMaterial: look.mass,
            guard: false,
        });
        addOpenHome(context, frame, {
            along: [near, front],
            across: [from, to],
            door: random.range(6.6, 8.4),
            look,
            backed: false,
        });
        furnishCell(context, frame);
        layTower(context, frame, look);
        context.addSight(frame.point(front, 8), 4, 'tender');
    },
};

/** The well's measures: its pit and the home beside it, along the room and across it, and how wide its stair is. */
const well = { pit: [2.2, 9.6], across: [2.3, 13.7], home: [11.1, 14.4], rooms: [4.6, 11.4], stair: 1.4 } as const;

/** A home at every turn of the well's stair: its hatch in the wall the stair comes down towards, and its slits over the flight that goes on. */
const homesDown = (context: ChunkContext, pit: Rect, stair: WellStairOptions, look: HomeLook): void => {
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
        addHatch(context, face, [along(stair.width / 2), height], look, light);
        for (const from of [stair.width + 0.35, stair.width + 2.3]) {
            const span = [along(from), along(from + 1.2)].sort((a, b) => a - b) as Vec2;
            addSlit(context, face, span, height + 1.3, look, random.chance(0.45) ? 'glow' : 'dark');
        }
    }
};

/** The block over the well: a gallery to every storey, up out of reach and out of sight. */
const galleriesUp = (context: ChunkContext, frame: AxisFrame, look: HomeLook): void => {
    const { mesh, size, ceilingHeight } = context;
    const [near, far] = well.home;
    const block = frame.rect([near, far], [...well.rooms]);
    addHomeTower(context, block, homeStorey, { look, lit: 0.12, bare: [frame.startSide] });
    mesh.level(look.mass, block, homeStorey - 0.01, 'down');
    const front: Face = { side: frame.endSide, depth: size - near - wallDepth };
    addGalleries(context, front, [...well.rooms], [homeStorey, ceilingHeight], { look, lit: 0.28 });
};

/**
 * A well as deep as a building with hatches all the way down it, one at every turn of the stair, and cables slung from
 * wall to wall. Beside it the galleries of a block go up out of sight, and on the floor between the two one hatch has
 * been left open on a cell with a table laid for two.
 */
const frontDoorWell: Archetype = {
    zone: 'megastructure',
    label: 'Well of hatches',
    takesStairs: false,
    weight: 0,
    descender: { weight: 2.5, drops: [9, 22.5] },
    build: (context) => {
        const { random } = context;
        context.standAlone();
        context.raiseCeiling(44);
        const down = shaftDescent(context)?.side ?? random.pick(sides);
        const frame = axisFrameTowards(oppositeSide[down]);
        const look = homeLookOf(context);
        const pit = frame.rect([...well.pit], [...well.across]);
        const stair = {
            width: well.stair,
            material: 'megaPaleConcrete',
            finish: { form: 'nosed', trim: 'metalDark', turn: 'landing', soffit: 'raked' },
            guard: railing,
        } as const;
        const { depth, firstWall } = addDescendingShaft(context, pit, {
            fallback: random.pick([18, 22]),
            wall: look.mass,
            floor: look.floor,
            stair,
        });
        const steps = { ...stair, from: 0, to: -depth, firstWall };
        addWellStair(context, pit, steps);
        addPathGuard(context, rectCorners(pit), 0, {
            closed: true,
            ...railing,
            gaps: [wellStairEntry(pit, firstWall, well.stair)],
        });
        homesDown(context, pit, steps, look);
        const [near, far] = well.pit;
        for (let line = 0; line < 3; line++) {
            const across = random.range(5.5, 10.5);
            const [start, end] = [frame.point(near + 0.05, across), frame.point(far - 0.05, across + 1)];
            const hung = -1.2 - line * 2.6;
            slungCable(context, [start[0], hung, start[1]], [end[0], hung - 0.6, end[1]], 0.7, 0.04);
        }
        galleriesUp(context, frame, look);
        addOpenHome(context, frame, {
            along: [...well.home],
            across: [...well.rooms],
            door: random.range(6, 7.5),
            look,
            backed: true,
        });
        const room = frame.rect([...well.home], [...well.rooms]);
        context.placement.reserve(room);
        const table = frame.point(12.8, 9.4);
        addCastTable(context, { position: table, turns: frame.facingAcross(1), elevation: 0 });
        addCellLamp(context, table);
        context.addSight([8, 8], 4, 'tender');
    },
};

/** The measures of the pillar and what stands round it, from the middle of the room: the pillar's own half, the walk round it and the drop. */
const pillar = { half: 2, walk: 3.4, drop: 6.3, catwalk: 0.75 } as const;

const walkDeck = { thickness: 0.3, material: 'megaPlate', sideMaterial: 'metalDark', guard: false } as const;

const podSkins = ['megaRivetedPlate', 'megaPanel', 'megaPaleConcrete', 'megaFluted'] as const;

/** A pod bolted to the pillar's `face`: struts under it, ribs round it, a hooded slit in its front, and a pipe back in to the concrete. */
const boltPod = (
    context: ChunkContext,
    { side, depth: out }: Face,
    [along, floor]: Vec2,
    { skin, look, near }: { skin: MaterialKey; look: HomeLook; near: boolean },
): void => {
    const { random, mesh } = context;
    const [width, depth, height] = [random.range(2, 3), random.range(1.5, 2.3), 2.4];
    const [from, to] = [along - width / 2, along + width / 2];
    const face: Face = { side, depth: out };
    const front: Face = { side, depth: out + depth };
    faceBox(context, skin, face, [from, to], [floor, floor + height], [0, depth], [side]);
    for (const at of [from - 0.06, to - 0.08])
        faceBox(context, 'metalDark', face, [at, at + 0.14], [floor - 0.06, floor + height + 0.06], [0, depth + 0.06]);
    for (const at of [from + 0.15, to - 0.15])
        mesh.tube('metalDark', facePoint(face, at, floor - 1.5, 0), facePoint(face, at, floor, depth - 0.1), 0.05, 5);
    const light = near ? 'lamp' : random.chance(0.45) ? 'glow' : 'dark';
    addSlit(context, front, [from + 0.4, to - 0.4], floor + 1, look, light);
    if (light !== 'dark')
        faceBox(context, look.seam, front, [from + 0.1, to - 0.1], [floor - 0.03, floor], [-0.12, -0.06], ['top']);
    mesh.tube(
        'metalRust',
        facePoint(face, to - 0.3, floor + height, 0.4),
        facePoint(face, to - 0.3, floor + height + 1.4, 0.05),
        0.06,
        5,
    );
};

/** Pods up and down the pillar on all its sides, the nearest on each throwing their light on the walk or into the drop. */
const boltPods = (context: ChunkContext, rect: Rect, look: HomeLook): void => {
    const { random, ceilingHeight, size } = context;
    const { x0, x1, z0, z1 } = rect;
    // The face of the pillar that looks north is a front hung from the south wall, and so on round.
    const faces: { face: Face; along: Vec2 }[] = [
        { face: { side: 's', depth: size - z0 - wallDepth }, along: [x0, x1] },
        { face: { side: 'n', depth: z1 - wallDepth }, along: [x0, x1] },
        { face: { side: 'e', depth: size - x0 - wallDepth }, along: [z0, z1] },
        { face: { side: 'w', depth: x1 - wallDepth }, along: [z0, z1] },
    ];
    for (const [index, { face, along }] of faces.entries()) {
        const skin = random.pick(podSkins);
        const hang = (floor: number, near: boolean) =>
            boltPod(context, face, [random.range(along[0] + 1, along[1] - 1), floor], { skin, look, near });
        const up = random.range(3.3, 4.6);
        for (let floor = up; floor < ceilingHeight - 5; floor += random.range(3, 5.5)) hang(floor, floor === up);
        const down = random.range(-5, -3.6);
        for (let floor = down; floor > -36; floor -= random.range(3, 6)) hang(floor, floor === down && index % 2 === 0);
    }
};

/** The pod on the walk itself, hung out over the drop, its hatch open: a bunk in it, and a light. */
const layHut = (context: ChunkContext, frame: AxisFrame, look: HomeLook): void => {
    const middle = context.size / 2;
    const [near, far] = [middle - pillar.half, middle + pillar.half];
    const across: Vec2 = [middle + pillar.half, middle + pillar.half + 3];
    addSlab(
        context,
        rectCorners(frame.rect([middle - pillar.walk, far], [middle + pillar.walk, across[1]])),
        0.03,
        walkDeck,
    );
    addOpenHome(context, frame, {
        along: [near, far],
        across,
        door: across[0] + 0.85,
        look: { ...look, front: 'megaRivetedPlate' },
        backed: true,
    });
    addCastBunk(context, {
        position: frame.point(far - 0.66, across[1] - 1.3),
        turns: frame.facingAlong(-1),
        elevation: 0.03,
    });
    addCellLamp(context, frame.point(near + 1.6, across[0] + 1.2));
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
 * pods bolted to it like limpets, above and below, some with a light on. Two catwalks reach the walk round it, where
 * one of them has its hatch open.
 */
const pillarHomes: Archetype = {
    zone: 'megastructure',
    label: 'Pods on a pillar',
    weight: 1.4,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, mesh } = context;
        context.standAlone();
        context.raiseCeiling(44);
        const middle = size / 2;
        const frame = axisFrameTowards(context.random.pick(sides));
        const look = homeLookOf(context);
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
            look.mass,
            [shaft.x0, -endlessDepth, shaft.z0],
            [shaft.x1, context.ceilingHeight, shaft.z1],
            ['top', 'bottom'],
        );
        context.addBoxCollider(shaft);
        layWalk(context, frame);
        boltPods(context, shaft, look);
        layHut(context, frame, look);
        context.addSight([middle, middle], 4, 'tender');
    },
};

export const megastructureHomes = {
    flatOverTheDrop,
    frontDoorWell,
    pillarHomes,
} satisfies Record<string, Archetype>;
