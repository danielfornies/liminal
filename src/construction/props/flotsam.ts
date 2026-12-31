import { claimFreeSpot } from '../../design/archetypes/recipes';
import { carriedBy } from '../../design/seaCurrents';
import type { MaterialKey } from '../../materials/materialCatalog';
import { type Scum, scumCells, scums } from '../../materials/wallSheets';
import { floatConfig } from '../../shared/drives';
import type { SeededRandom } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import { onCircle } from '../../shared/vectors';
import type { Current } from '../../types/chunk';
import type { Vec2, Vec3 } from '../../types/geometry';
import { flickeringLight } from '../../types/lights';
import type { ZoneId } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { sheetCorners } from '../elements/hangingParts';
import { addFallenExamChair } from './classroomProps';
import { addSmallThing, type SmallThing } from './smallThings';

/**
 * What the sea has picked up in the rooms it came through and not put down again: papers, planks, weed, and whatever
 * was lying about there. It bobs where it is, or, where the room drains, goes to and fro along the pull.
 */

/** How flotsam goes about on the water of a room: how high that stands, and how it drains, where it does. */
type Water = { surface: number; current?: Current };

const flotsamConfig = {
    /** How many small things float in a room, and how many mats of weed and froth. */
    small: [5, 9],
    scum: [2, 5],
    /** The odds of a spill of papers, and of something as large as a door, which needs water this deep. */
    papers: 0.6,
    large: { odds: 0.75, deep: 0.45 },
    /** Half how wide a mat of weed is, in metres, and how many, how wide, close the water over where duckweed has it. */
    mat: [0.4, 1.05],
    carpet: { count: [16, 24], half: [0.9, 1.6] },
    /** How often a room holds one of the {@link scenes}, and how many lanterns or spills of paper make one up. */
    scene: 0.36,
    lanterns: [6, 10],
    spills: [6, 9],
    /** How far each way they go round, in metres, in still water, and at the most and the least where it runs. */
    strays: { still: [0.05, 0.22], carried: [2.6, 0.3] },
    /** Turns of their drift a second in still water, and the share of the current's pace they go round at where it runs. */
    rate: [0.012, 0.024],
    carriedAt: 0.75,
    /** How near a wall or a thing standing in the water the middle of a small one comes, in metres. */
    clearance: 0.32,
} as const;

/** What floats anywhere people have been. */
const anywhere: readonly SmallThing[] = ['bottle', 'shoppingBag', 'newspaper', 'cap', 'takeawayCup', 'can', 'umbrella'];

/** What each place had lying about that floats. */
const ofPlace: Partial<Record<ZoneId, readonly SmallThing[]>> = {
    hotel: ['cushion', 'towelFolded', 'flipFlops', 'hat', 'magazine', 'handbag', 'tray'],
    flats: ['cushion', 'flipFlops', 'toolbox', 'magazine', 'jacket'],
    houses: ['cushion', 'book', 'scarf', 'flipFlops', 'jacket'],
    office: ['folder', 'papers', 'clipboard', 'parcel', 'penCup'],
    school: ['notebook', 'openBook', 'backpack', 'folder', 'lunchbox'],
    service: ['hardHat', 'rag', 'paintTin', 'parcel', 'gloves'],
    parking: ['parcel', 'hardHat', 'tote', 'gloves'],
    metro: ['hardHat', 'newspaper', 'tote', 'hat', 'handbag'],
    gallery: ['tote', 'magazine', 'parcel'],
    club: ['jacket', 'tumbler', 'sunglasses'],
    furnitureStore: ['cushion', 'blanket', 'parcel', 'tote'],
    works: ['hardHat', 'gloves', 'rag', 'paintTin'],
    cathedral: ['book', 'candle', 'openBook'],
};

/** Things that lie on their side in the water rather than stand up in it. */
const rolls: ReadonlySet<SmallThing> = new Set<SmallThing>(['bottle', 'can', 'takeawayCup', 'tumbler', 'paintTin']);

/** How long the way round is for something afloat, in reaches each way (`floatConfig.wide`). */
const roundPerReach = 2 * Math.PI * Math.sqrt((1 + floatConfig.wide ** 2) / 2);

/** How much of a thing lies under the water, and half how wide it is, in metres. */
type Afloat = { draught?: number; half?: number };

/** How far each way along `angle` a thing `half` as wide as it is goes round `position` and meets nothing, in metres. */
const clearRound = (context: ChunkContext, [x, z]: Vec2, angle: number, half: number): number => {
    const [most, least] = flotsamConfig.strays.carried;
    const [cosine, sine] = [Math.cos(angle), Math.sin(angle)];
    const edge = half + 0.3;
    for (let reach = most; reach > least; reach *= 0.78) {
        const meets = Array.from({ length: 14 }, (_, step) => (step / 14) * Math.PI * 2).some((round) => {
            const [down, aside] = [Math.sin(round) * reach, Math.cos(round) * reach * floatConfig.wide];
            const at: Vec2 = [x + cosine * down - sine * aside, z + sine * down + cosine * aside];
            const isOut = at.some((each) => each < edge || each > context.size - edge);
            return isOut || !context.isUnoccupied(rectAround(at, half));
        });
        if (!meets) return reach;
    }
    return least;
};

/** Draws `draw` afloat at `position`, its waterline at the floor of its own frame and `draught` metres of it under that. */
const afloat = (
    context: ChunkContext,
    position: Vec2,
    water: Water,
    random: SeededRandom,
    draw: () => void,
    { draught = 0, half = flotsamConfig.clearance }: Afloat = {},
): void => {
    const { strays, rate, carriedAt } = flotsamConfig;
    const pull: Vec2 = water.current ? carriedBy(water.current, position) : [0, 0];
    const speed = Math.hypot(...pull);
    const angle = speed > 0 ? Math.atan2(pull[1], pull[0]) : random.range(0, Math.PI * 2);
    const still = random.range(...strays.still);
    const turnsStill = random.range(...rate);
    const reach = speed > 0 ? clearRound(context, position, angle, half) : still;
    const travel = onCircle(angle, reach, 0);
    context.mesh.driven(
        {
            kind: 'float',
            pivot: [position[0], water.surface, position[1]],
            travel,
            draught,
            rate: speed > 0 ? Math.min(0.06, (speed * carriedAt) / (reach * roundPerReach)) : turnsStill,
            phase: random.next(),
        },
        () =>
            context.withFrame(
                {
                    position,
                    turns: 0,
                    elevation: water.surface,
                    pose: { yaw: random.range(0, Math.PI * 2) },
                    decay: 'whole',
                },
                draw,
            ),
    );
};

const anyScum: Record<Scum, number> = { duckweed: 1, blanket: 2.5, wrack: 2.5, froth: 2 };

/** What each place's water grows or gathers, and how often; elsewhere all of it. */
const scumOf: Partial<Record<ZoneId, Partial<Record<Scum, number>>>> = {
    sewer: { froth: 4, blanket: 1 },
    parking: { froth: 3, wrack: 1 },
    works: { froth: 3, wrack: 1 },
    winterGarden: { duckweed: 5, blanket: 2 },
};

/** A mat of weed or froth, flat on the water: of `kind`, or whatever gathers in such a place. */
const drawScum = (context: ChunkContext, random: SeededRandom, kind?: Scum): void => {
    const [least, most] = kind ? flotsamConfig.carpet.half : flotsamConfig.mat;
    const half = random.range(least, most);
    const gathered = kind ?? random.weighted(scumOf[context.info.record.zone] ?? anyScum);
    const cell = scumCells[scums.indexOf(gathered)];
    context.mesh.quad(
        'pondScum',
        [
            [-half, 0.005, half],
            [half, 0.005, half],
            [half, 0.005, -half],
            [-half, 0.005, -half],
        ],
        [0, 1, 0],
        sheetCorners(cell),
    );
};

/** Loose sheets spread on the water, each lying its own way. */
const drawPapers = ({ mesh }: ChunkContext, random: SeededRandom): void => {
    for (let sheet = random.integer(7, 14); sheet > 0; sheet--)
        mesh.orientedBox(
            'plasticWhite',
            [random.range(-0.8, 0.8), 0.003 + sheet * 0.0006, random.range(-0.8, 0.8)],
            [0.21, 0.001, 0.297],
            [0, random.range(0, Math.PI), 0],
        );
};

/** Something large: half its size, how far it reaches under the water, in metres, and how it is drawn. */
type Large = { half: Vec2; draught: number; draw: (context: ChunkContext, random: SeededRandom) => void };

const board =
    (material: MaterialKey, [width, thick, long]: Vec3): Large['draw'] =>
    ({ mesh }) =>
        mesh.orientedBox(material, [0, 0, 0], [width, thick, long], [0, 0, 0]);

/** What is large enough to have to be walked round. */
const larges: Partial<Record<ZoneId | 'anywhere', readonly Large[]>> = {
    anywhere: [
        { half: [0.42, 1], draught: 0.025, draw: board('deskOak', [0.82, 0.05, 1.98]) },
        { half: [0.12, 0.9], draught: 0.025, draw: board('plankOld', [0.2, 0.05, 1.7]) },
        {
            half: [0.35, 0.45],
            draught: 0.32,
            draw: (context) =>
                context.withFrame({ position: [0, 0], turns: 0, elevation: -0.32, decay: 'whole' }, () =>
                    addFallenExamChair(context, { position: [0, 0], turns: 0 }),
                ),
        },
    ],
    hotel: [
        {
            half: [0.48, 0.98],
            draught: 0.12,
            draw: ({ mesh }) => {
                mesh.roundedBox('mattressTicking', [-0.45, -0.12, -0.95], [0.45, 0.08, 0.95], 0.05);
                mesh.level('mattressStripe', { x0: -0.2, z0: -0.94, x1: 0.2, z1: 0.94 }, 0.082);
            },
        },
    ],
};

/** A point of open water with nothing standing round it, nearer the way the room drains by, where it does. */
const openWater = (context: ChunkContext, { current }: Water, random: SeededRandom): Vec2 | undefined => {
    const { size } = context;
    const spots: Vec2[] = [];
    for (let attempt = 0; attempt < 40 && spots.length < (current ? 2 : 1); attempt++) {
        const at: Vec2 = [random.range(0.7, size - 0.7), random.range(0.7, size - 0.7)];
        if (context.isUnoccupied(rectAround(at, flotsamConfig.clearance))) spots.push(at);
    }
    if (!current) return spots[0];

    const away = ([x, z]: Vec2) => Math.hypot(x - current.to[0], z - current.to[1]);
    return spots.sort((a, b) => away(a) - away(b))[0];
};

/** A paper lantern on a little board, as they are set on a river for the dead, still lit. */
const drawLantern = ({ mesh }: ChunkContext): void => {
    mesh.box('pavilionTimber', [-0.11, -0.012, -0.11], [0.11, 0.012, 0.11]);
    mesh.box('paperLantern', [-0.07, 0.014, -0.07], [0.07, 0.2, 0.07]);
    for (const x of [-0.072, 0.072])
        for (const z of [-0.072, 0.072]) mesh.tube('pavilionTimber', [x, 0, z], [x, 0.215, z], 0.006, 4);
};

/** A bed as it was made this morning, riding low. */
const drawBed = ({ mesh }: ChunkContext): void => {
    mesh.roundedBox('mattressTicking', [-0.48, -0.16, -0.98], [0.48, 0.07, 0.98], 0.05);
    mesh.roundedBox('linen', [-0.5, 0.03, -0.42], [0.5, 0.1, 0.99], 0.03);
    mesh.roundedBox('linen', [-0.32, 0.07, -0.92], [0.32, 0.19, -0.55], 0.055);
};

/** Puts something afloat somewhere on open water. */
type Float = (draw: () => void, draught?: number) => Vec2 | undefined;

/** What a room is remembered by, over and above what drifts in all of them. */
const scenes = {
    /** Lanterns somebody has lit and let go. Nobody is there. */
    lanterns: (context, random, water, float) => {
        const lit = Array.from({ length: random.integer(...flotsamConfig.lanterns) }, () =>
            float(() => drawLantern(context), 0.012),
        ).flatMap((at) => (at ? [at] : []));
        // One light to every few of them is all a room can spare.
        for (const [x, z] of lit.filter((_, index) => index % 3 === 0))
            context.addLight([x, water.surface + 0.45, z], {
                color: 0xff9a4a,
                candela: 2.6,
                behavior: flickeringLight,
            });
    },
    /** Every sheet of paper there was, all over the water. */
    papers: (context, random, _, float) => {
        for (let spill = random.integer(...flotsamConfig.spills); spill > 0; spill--)
            float(() => drawPapers(context, random));
    },
    /** Duckweed from wall to wall, so that it could be a floor. */
    carpet: (context, random, _, float) => {
        for (let mat = random.integer(...flotsamConfig.carpet.count); mat > 0; mat--)
            float(() => drawScum(context, random, 'duckweed'));
    },
    /** A bed in the middle of it all. */
    bed: (context, random, water) => {
        const position = claimFreeSpot(context, random, [1, 1], { clearance: 0.5, underOpenings: true });
        if (position) afloat(context, position, water, random, () => drawBed(context), { draught: 0.16, half: 1 });
    },
} as const satisfies Record<string, (context: ChunkContext, random: SeededRandom, water: Water, float: Float) => void>;

type Scene = keyof typeof scenes;

/** The scenes that suit each place, and how often; elsewhere the `usual` ones. */
const usual: Partial<Record<Scene, number>> = { lanterns: 1, papers: 1, carpet: 1 };
const scenesOf: Partial<Record<ZoneId, Partial<Record<Scene, number>>>> = {
    hotel: { bed: 2.5, lanterns: 1, carpet: 1 },
    flats: { bed: 1.5, papers: 1, carpet: 1 },
    houses: { bed: 2, carpet: 1.5 },
    office: { papers: 4, carpet: 0.6 },
    school: { papers: 3, lanterns: 1, carpet: 0.6 },
    cathedral: { lanterns: 4, carpet: 1 },
    catacombs: { lanterns: 4 },
    cave: { lanterns: 1 },
    winterGarden: { carpet: 4, lanterns: 1 },
    metro: { papers: 1.5, lanterns: 1 },
    furnitureStore: { bed: 3, papers: 1 },
};

/** Sets adrift in a finished room what the sea carried into it. */
export const setAdrift = (context: ChunkContext, water: Water, random: SeededRandom): void => {
    const { small, scum, papers, large, scene } = flotsamConfig;
    const { zone } = context.info.record;
    if (water.surface >= large.deep && random.chance(large.odds)) {
        const { half, draught, draw } = random.pick([...(larges.anywhere ?? []), ...(larges[zone] ?? [])]);
        const reach = Math.max(...half);
        const position = claimFreeSpot(context, random, [reach, reach], { clearance: 0.5, underOpenings: true });
        if (position) afloat(context, position, water, random, () => draw(context, random), { draught, half: reach });
    }
    const float: Float = (draw, draught) => {
        const position = openWater(context, water, random);
        if (position) afloat(context, position, water, random, draw, { draught });
        return position;
    };
    if (random.chance(scene)) scenes[random.weighted(scenesOf[zone] ?? usual)](context, random, water, float);
    for (let mat = random.integer(...scum); mat > 0; mat--) float(() => drawScum(context, random));
    if (random.chance(papers)) float(() => drawPapers(context, random));
    const things = [...anywhere, ...(ofPlace[zone] ?? []), ...(ofPlace[zone] ?? [])];
    for (let left = random.integer(...small); left > 0; left--) {
        const thing = random.pick(things);
        const pose = rolls.has(thing) ? { pitch: Math.PI / 2 } : { roll: random.range(-0.12, 0.12) };
        const draw = () =>
            addSmallThing(context, { position: [0, 0], turns: 0, elevation: -0.03, pose }, thing, random);
        float(draw, rolls.has(thing) ? 0.065 : 0.03);
    }
};
