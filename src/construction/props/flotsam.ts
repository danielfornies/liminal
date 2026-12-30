import { claimFreeSpot } from '../../design/archetypes/recipes';
import { carriedBy } from '../../design/seaCurrents';
import type { MaterialKey } from '../../materials/materialCatalog';
import { type Scum, scumCells, scums } from '../../materials/wallSheets';
import type { SeededRandom } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { Current } from '../../types/chunk';
import type { Vec2, Vec3 } from '../../types/geometry';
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
    /** How far each way they go, in metres, in still water and where it drains. */
    strays: { still: [0.05, 0.22], drained: [0.35, 0.7] },
    /** Turns of their drift a second. */
    rate: [0.012, 0.024],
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

/** Draws `draw` afloat at `position`, its waterline at the floor of its own frame. */
const afloat = (context: ChunkContext, position: Vec2, water: Water, random: SeededRandom, draw: () => void): void => {
    const { strays, rate } = flotsamConfig;
    const pull: Vec2 = water.current ? carriedBy(water.current, position) : [0, 0];
    const speed = Math.hypot(...pull);
    const angle = speed > 0 ? Math.atan2(pull[1], pull[0]) : random.range(0, Math.PI * 2);
    const [least, most] = speed > 0 ? strays.drained : strays.still;
    const reach = random.range(least, most);
    const travel: Vec3 = [Math.cos(angle) * reach, 0, Math.sin(angle) * reach];
    context.mesh.driven(
        {
            kind: 'float',
            pivot: [position[0], water.surface, position[1]],
            travel,
            rate: random.range(...rate),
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

/** A mat of weed or froth, flat on the water. */
const drawScum = (context: ChunkContext, random: SeededRandom): void => {
    const half = random.range(0.4, 1.05);
    const cell = scumCells[scums.indexOf(random.weighted(scumOf[context.info.record.zone] ?? anyScum))];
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

type Large = { half: Vec2; draw: (context: ChunkContext, random: SeededRandom) => void };

const board =
    (material: MaterialKey, [width, thick, long]: Vec3): Large['draw'] =>
    ({ mesh }) =>
        mesh.orientedBox(material, [0, 0, 0], [width, thick, long], [0, 0, 0]);

/** What is large enough to have to be walked round. */
const larges: Partial<Record<ZoneId | 'anywhere', readonly Large[]>> = {
    anywhere: [
        { half: [0.42, 1], draw: board('deskOak', [0.82, 0.05, 1.98]) },
        { half: [0.12, 0.9], draw: board('plankOld', [0.2, 0.05, 1.7]) },
        {
            half: [0.35, 0.45],
            draw: (context) =>
                context.withFrame({ position: [0, 0], turns: 0, elevation: -0.32, decay: 'whole' }, () =>
                    addFallenExamChair(context, { position: [0, 0], turns: 0 }),
                ),
        },
    ],
    hotel: [
        {
            half: [0.48, 0.98],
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

/** Sets adrift in a finished room what the sea carried into it. */
export const setAdrift = (context: ChunkContext, water: Water, random: SeededRandom): void => {
    const { small, scum, papers, large } = flotsamConfig;
    const { zone } = context.info.record;
    if (water.surface >= large.deep && random.chance(large.odds)) {
        const { half, draw } = random.pick([...(larges.anywhere ?? []), ...(larges[zone] ?? [])]);
        const reach = Math.max(...half);
        const position = claimFreeSpot(context, random, [reach, reach], { clearance: 0.5, underOpenings: true });
        if (position) afloat(context, position, water, random, () => draw(context, random));
    }
    const float = (draw: () => void) => {
        const position = openWater(context, water, random);
        if (position) afloat(context, position, water, random, draw);
    };
    for (let mat = random.integer(...scum); mat > 0; mat--) float(() => drawScum(context, random));
    if (random.chance(papers)) float(() => drawPapers(context, random));
    const things = [...anywhere, ...(ofPlace[zone] ?? []), ...(ofPlace[zone] ?? [])];
    for (let left = random.integer(...small); left > 0; left--) {
        const thing = random.pick(things);
        const pose = rolls.has(thing) ? { pitch: Math.PI / 2 } : { roll: random.range(-0.12, 0.12) };
        float(() => addSmallThing(context, { position: [0, 0], turns: 0, elevation: -0.03, pose }, thing, random));
    }
};
