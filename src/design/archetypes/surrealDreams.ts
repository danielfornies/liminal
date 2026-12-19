import type { ChunkContext } from '../../construction/ChunkContext';
import { addBacklitCeiling, addBacklitPanel, letDaylightIn } from '../../construction/elements/backlit';
import { addPathWall } from '../../construction/elements/organic';
import { addPool } from '../../construction/elements/pool';
import { addFlight } from '../../construction/elements/stairs';
import { addDoorToNowhere, addPlainChair } from '../../construction/elements/surreal';
import { addArmchair, addBed, addGiltChair, addLampTable } from '../../construction/props/grandProps';
import {
    addBookcase,
    addDiningTable,
    addDresser,
    addFloorLamp,
    addGrandfatherClock,
    addSofa,
    addTelevision,
    addWardrobe,
} from '../../construction/props/homeProps';
import { addDesk, addFilingCabinet, addOfficeChair, addWaterCooler } from '../../construction/props/officeProps';
import { addLounger } from '../../construction/props/spaProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import { expandRect, rectAround, rectOf } from '../../shared/rect';
import type { PropPlacement, QuarterTurns, Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { pieceOf, placePiece } from '../artworks';
import { stairLookFor } from '../stairLooks';
import type { Archetype } from './archetype';
import { leftBehind } from './brutalist';
import { anyWay, askew, axisFrame, claimFreeSpot, gridCenters, preferredAxis, randomTurns } from './recipes';

/** A prop of one of many kinds, drawn at `placement`: the furniture every surreal room draws on. */
type FurnitureKind =
    | 'sofa'
    | 'armchair'
    | 'wardrobe'
    | 'bed'
    | 'dresser'
    | 'bookcase'
    | 'desk'
    | 'table'
    | 'chair'
    | 'clock'
    | 'cabinet'
    | 'lamp'
    | 'television';

const furnitureKinds: readonly FurnitureKind[] = [
    'sofa',
    'armchair',
    'wardrobe',
    'bed',
    'dresser',
    'bookcase',
    'desk',
    'table',
    'chair',
    'clock',
    'cabinet',
    'lamp',
    'television',
];

/** How much floor each kind of furniture wants, half its width and depth. */
const furnitureReach: Record<FurnitureKind, Vec2> = {
    sofa: [1.1, 0.6],
    armchair: [0.55, 0.55],
    wardrobe: [0.7, 0.45],
    bed: [1, 1.1],
    dresser: [0.6, 0.35],
    bookcase: [0.7, 0.3],
    desk: [0.85, 0.5],
    table: [0.9, 0.9],
    chair: [0.35, 0.35],
    clock: [0.3, 0.3],
    cabinet: [0.4, 0.35],
    lamp: [0.3, 0.3],
    television: [0.4, 0.4],
};

const drawFurniture = (context: ChunkContext, kind: FurnitureKind, placement: PropPlacement): void => {
    const { random } = context;
    if (kind === 'sofa') addSofa(context, placement, random.pick(['fabric', 'velvet', 'damask'] as const));
    else if (kind === 'armchair') addArmchair(context, placement);
    else if (kind === 'wardrobe') addWardrobe(context, placement);
    else if (kind === 'bed') addBed(context, placement, random.pick(['damask', 'velvet', 'fabric'] as const));
    else if (kind === 'dresser') addDresser(context, placement);
    else if (kind === 'bookcase') addBookcase(context, placement, random.pick([0.9, 1.2, 1.5]));
    else if (kind === 'desk') addDesk(context, placement, random.pick([1.2, 1.5]));
    else if (kind === 'table') addDiningTable(context, placement, { seats: random.pick([4, 6]) });
    else if (kind === 'chair') (random.chance(0.5) ? addPlainChair : addGiltChair)(context, placement);
    else if (kind === 'clock') addGrandfatherClock(context, placement);
    else if (kind === 'cabinet') addFilingCabinet(context, placement);
    else if (kind === 'lamp') addFloorLamp(context, placement);
    else addTelevision(context, placement, random.chance(0.5));
};

/** Furniture of `kind` set down at a free spot, with `decay` (or none) forced on it. Returns whether it fit. */
const setDown = (
    context: ChunkContext,
    kind: FurnitureKind,
    options: { decay?: boolean; pose?: PropPlacement['pose']; margin?: number } = {},
): boolean => {
    const { random } = context;
    const spot = claimFreeSpot(context, random, furnitureReach[kind], { clearance: 0.7, margin: options.margin });
    if (!spot) return false;

    const placement: PropPlacement = {
        ...anyWay(random, spot),
        pose: options.pose ?? askew(random, 0.3),
        ...(options.decay ? { decay: randomPropDecay(random) } : {}),
    };
    drawFurniture(context, kind, placement);
    return true;
};

/** An animal cast or carved somewhere free in the room, where one fits. */
const beastSomewhere = (context: ChunkContext, odds: number): void => {
    const { random } = context;
    if (!random.chance(odds)) return;

    const piece = pieceOf(context, random, 'animal');
    if (piece) placePiece(context, random, piece, { clearance: 0.7 });
};

/** A room of nothing but doors: standing in rows and clumps, each open on light, a sky or nothing. */
const doorRoom: Archetype = {
    zone: 'hotel',
    label: 'Room of doors',
    weight: 0.7,
    build: (context) => {
        const { size, random } = context;
        const count = random.integer(14, 22);
        for (let door = 0; door < count; door++) {
            const spot = claimFreeSpot(context, random, [0.6, 0.15], { clearance: 0.75, margin: 0.6 });
            if (!spot) continue;

            addDoorToNowhere(
                context,
                { position: spot, turns: randomTurns(random), pose: askew(random, 0.08) },
                {
                    fill: random.weighted({ light: 2, sky: 1.4, empty: 1.4 }),
                    height: random.pick([1.9, 2.1, 2.1, 2.6, 3.2]),
                    width: random.pick([0.7, 0.9, 0.9, 1.2, 1.8]),
                },
            );
        }
        if (random.chance(0.55))
            letDaylightIn(context, random, { walls: 1, layout: 'tall', glass: 'backlitPanesWarm', frame: 'doorFrame' });
        leftBehind(context, random.integer(0, 2));
        context.placement.reserve(rectOf(0, 0, size, size));
    },
};

/** Flights too thin and too many to count, climbing from the floor or hanging down from the dark, going nowhere. */
const stairForest: Archetype = {
    zone: 'brutalist',
    label: 'Stair forest',
    weight: 0.7,
    build: (context) => {
        const { random, ceilingHeight } = context;
        const trees = random.integer(7, 12);
        const treads = random.pick(['concrete', 'boardConcrete', 'polishedConcrete'] as const);
        for (let attempt = 0, placed = 0; attempt < 30 && placed < trees; attempt++) {
            const rise = random.range(1.8, 5);
            const width = random.range(0.8, 1.2);
            const length = Math.ceil(rise / 0.18) * 0.3;
            const turns = randomTurns(random);
            const heading = (turns * Math.PI) / 2;
            const [dx, dz] = [Math.round(Math.cos(heading)), Math.round(Math.sin(heading))];
            const half: Vec2 = dx ? [length / 2, width / 2] : [width / 2, length / 2];
            const center = claimFreeSpot(context, random, half, { margin: 0.6, clearance: 0.7 });
            if (!center) continue;

            placed++;
            const start: Vec2 = [center[0] - (dx * length) / 2, center[1] - (dz * length) / 2];
            // Some hang from the dark instead, drawn as steps only: nothing to stand on, nothing to climb.
            if (random.chance(0.35) && ceilingHeight - rise > 2.8) {
                const steps = Math.round(length / 0.3);
                for (let step = 0; step < steps; step++) {
                    const [x, z] = [start[0] + dx * (step + 0.5) * 0.3, start[1] + dz * (step + 0.5) * 0.3];
                    const y = ceilingHeight - 0.5 - rise + (step / steps) * rise;
                    context.mesh.box(
                        treads,
                        [x - (dx ? 0.15 : width / 2), y - 0.12, z - (dx ? width / 2 : 0.15)],
                        [x + (dx ? 0.15 : width / 2), y, z + (dx ? width / 2 : 0.15)],
                    );
                }
                continue;
            }
            addFlight(context, {
                start,
                heading,
                width,
                from: 0,
                to: rise,
                material: treads,
                sideMaterial: 'boardConcrete',
                finish: stairLookFor(context, { salt: `forest${placed}` }).finish,
                support: { kind: 'solid', base: 0 },
                left: false,
                right: false,
            });
        }
        letDaylightIn(context, random, {
            walls: 1,
            layout: 'clerestory',
            glass: 'backlitGlassBlock',
            frame: 'concrete',
        });
        leftBehind(context, random.integer(0, 2));
    },
};

/** An office that has begun to slide: every desk, chair and cabinet leaning the same way, papers heaped in a corner. */
const listingOffice: Archetype = {
    zone: 'office',
    label: 'Listing office',
    weight: 0.7,
    build: (context) => {
        const { size, random } = context;
        const lean = random.range(0.28, 0.5) * (random.chance(0.5) ? 1 : -1);
        const pose = () => ({
            yaw: random.range(-0.2, 0.2),
            roll: lean + random.range(-0.05, 0.05),
            pitch: random.range(-0.06, 0.06),
        });
        for (const x of gridCenters(size, 4.8)) {
            for (const z of gridCenters(size, 4.8)) {
                if (random.chance(0.2)) continue;

                const at: Vec2 = [x + random.range(-0.3, 0.3), z + random.range(-0.3, 0.3)];
                if (!context.placement.claim(rectAround(at, 1.5))) continue;

                const turns = random.pick([0, 2] as const);
                addDesk(context, { position: at, turns, pose: pose() }, random.pick([1.2, 1.5, 1.8]));
                if (random.chance(0.8))
                    addOfficeChair(context, {
                        position: [at[0], at[1] + (turns ? -0.8 : 0.8)],
                        turns: ((turns + 2) % 4) as QuarterTurns,
                        pose: pose(),
                    });
            }
        }
        for (let cabinet = random.integer(2, 4); cabinet > 0; cabinet--) setDown(context, 'cabinet', { pose: pose() });
        if (random.chance(0.5))
            addWaterCooler(context, {
                ...anyWay(random, claimFreeSpot(context, random, [0.4, 0.4]) ?? [2, 2]),
                pose: pose(),
            });
        if (random.chance(0.5))
            letDaylightIn(context, random, { walls: 1, layout: 'ribbon', glass: 'backlitPanes', frame: 'metalPaint' });
        leftBehind(context, random.integer(1, 3));
    },
};

/** A shore laid on the floor of a hall: sand, a pool for a sea, loungers, and above them a ceiling lit like a fair day. */
const indoorBeach: Archetype = {
    zone: 'spa',
    label: 'Indoor beach',
    takesStairs: false,
    weight: 0.7,
    build: (context) => {
        const { size, random, mesh, ceilingHeight } = context;
        mesh.level('sand', rectOf(0, 0, size, size), 0.012);
        const frame = axisFrame(preferredAxis(context));
        const sea = frame.rect([3.4, size - 3.4], [size / 2 + 1.4, size / 2 + 4.6]);
        addPool(context, sea, {
            depth: random.range(1, 1.4),
            stepsFrom: frame.acrossSides[0],
            underwaterLights: false,
        });
        addBacklitCeiling(context, rectOf(1.6, 1.6, size - 1.6, size - 1.6), ceilingHeight, {
            glass: 'backlitLaylight',
            frame: 'metalPaint',
            strength: 1.5,
        });
        for (let lounger = random.integer(3, 6); lounger > 0; lounger--) {
            const spot = claimFreeSpot(context, random, [0.4, 0.9], { clearance: 0.6 });
            if (spot) addLounger(context, { position: spot, turns: frame.facingAcross(1), pose: askew(random, 0.3) });
        }
        // A parasol is only a pole and a cone of cloth, but it throws no shade here.
        for (let parasol = random.integer(1, 3); parasol > 0; parasol--) {
            const spot = claimFreeSpot(context, random, [1, 1], { clearance: 0.5 });
            if (!spot) continue;

            mesh.tube('metalPaint', [spot[0], 0, spot[1]], [spot[0], 2.3, spot[1]], 0.025, 6);
            mesh.cylinder(random.pick(['velvet', 'fabric'] as const), spot, 1.1, [2.1, 2.3], { segments: 12 });
            context.addCircleCollider(spot, 0.1);
        }
        beastSomewhere(context, 0.6);
        leftBehind(context, random.integer(0, 2));
    },
};

/** A heap of every kind of furniture, none of it whole: each piece come apart a different way. */
const furnitureGraveyard: Archetype = {
    zone: 'furnitureStore',
    label: 'Furniture graveyard',
    weight: 0.8,
    build: (context) => {
        const { random } = context;
        for (let piece = random.integer(10, 16); piece > 0; piece--)
            setDown(context, random.pick(furnitureKinds), { decay: random.chance(0.85), margin: 0.5 });
        if (random.chance(0.4)) letDaylightIn(context, random, { walls: 1, layout: 'squares', glass: 'backlitPaper' });
        leftBehind(context, random.integer(0, 2));
    },
};

/** A pocket in a hall whose walls close to a point: a way in six metres deep and two wide at the mouth, a hand wide at the end. */
const narrowing: Archetype = {
    zone: 'hotel',
    label: 'Narrowing corridor',
    takesStairs: false,
    weight: 0.7,
    build: (context) => {
        const { size, random, ceilingHeight } = context;
        const frame = axisFrame(preferredAxis(context));
        const across = random.range(4, size - 4);
        const mouth = 1.4;
        const deep = size / 2 - 1;
        const wall = {
            height: Math.min(ceilingHeight, 3.2),
            thickness: 0.18,
            material: 'wallpaper',
            wainscot: { material: 'woodPanel', height: 0.9 },
        } as const;
        const [a0, a1] = [frame.point(size / 2 - 0.5, across - mouth), frame.point(size / 2 + deep, across - 0.08)];
        const [b0, b1] = [frame.point(size / 2 - 0.5, across + mouth), frame.point(size / 2 + deep, across + 0.08)];
        addPathWall(context, [a0, a1], wall);
        addPathWall(context, [b0, b1], wall);
        addPathWall(context, [a1, b1], wall);
        context.placement.reserve(
            expandRect(frame.rect([size / 2 - 0.5, size / 2 + deep], [across - mouth, across + mouth]), 0.3),
        );
        const end = frame.point(size / 2 + deep - 0.4, across);
        context.mesh.level(
            'hotelCarpet',
            frame.rect([size / 2 - 0.5, size / 2 + deep], [across - mouth, across + mouth]),
            0.012,
        );
        context.addLight([end[0], 1.2, end[1]], { color: 0xffe2b0, candela: 3, behavior: steadyLight });
        addBacklitPanel(
            context,
            frame.point(size / 2 + deep - 0.05, across + 0.07),
            frame.point(size / 2 + deep - 0.05, across - 0.07),
            [0.1, 2.9],
            { glass: 'backlitMilk', strength: 0.6 },
        );
        letDaylightIn(context, random, { walls: 1, layout: 'tall', glass: 'backlitPanesWarm', frame: 'doorFrame' });
        for (let item = random.integer(0, 1); item > 0; item--)
            setDown(context, random.pick(['lamp', 'clock'] as const));
        leftBehind(context, random.integer(0, 1));
    },
};

/** Floor overhead: a carpeted, skirted ceiling with a whole room's furniture hanging from it, and a bare slab underfoot. */
const floorOverhead: Archetype = {
    zone: 'hotel',
    label: 'Floor overhead',
    weight: 0.7,
    build: (context) => {
        const { size, random, ceilingHeight, mesh } = context;
        const all = rectOf(0, 0, size, size);
        mesh.level(random.pick(['hotelCarpet', 'carpet'] as const), all, ceilingHeight - 0.01, 'down');
        for (const [x, z] of [
            [4, 4],
            [12, 4],
            [4, 12],
            [12, 12],
            [8, 8],
        ] as Vec2[]) {
            if (random.chance(0.25)) continue;

            const kind = random.pick(['sofa', 'armchair', 'bed', 'dresser', 'table', 'lamp'] as const);
            const at: Vec2 = [x + random.range(-0.8, 0.8), z + random.range(-0.8, 0.8)];
            const footprint = rectAround(at, 1.2);
            context.placement.reserve(footprint);
            context.addBoxCollider(footprint, { bottom: ceilingHeight - 1.3, top: ceilingHeight });
            context.withFrame(
                {
                    position: at,
                    turns: randomTurns(random),
                    elevation: ceilingHeight,
                    pose: { roll: Math.PI + random.range(-0.05, 0.05), yaw: random.range(-0.4, 0.4) },
                    decay: 'whole',
                },
                () => drawFurniture(context, kind, { position: [0, 0], turns: 0 }),
            );
        }
        letDaylightIn(context, random, { walls: 1, layout: 'wall', glass: 'backlitMilk' });
        leftBehind(context, random.integer(0, 2));
    },
};

/** One room that is a bedroom, an office and a kitchen at once, each fused with the others where they meet. */
const fusedRoom: Archetype = {
    zone: 'office',
    label: 'Bedroom, office, kitchen',
    weight: 0.7,
    build: (context) => {
        const { random } = context;
        const pieces: FurnitureKind[] = [
            'bed',
            'desk',
            'table',
            'wardrobe',
            'cabinet',
            'sofa',
            'dresser',
            'chair',
            'chair',
            'lamp',
        ];
        for (const kind of random.shuffle(pieces)) setDown(context, kind, { decay: random.chance(0.35), margin: 0.7 });
        // Fused where they meet: a desk's drawers stood against a bed's foot, a chair pushed in under both.
        if (random.chance(0.5))
            addLampTable(
                context,
                anyWay(random, claimFreeSpot(context, random, [0.4, 0.4]) ?? [3, 3]),
                random.chance(0.4),
            );
        letDaylightIn(context, random, { walls: 1, layout: 'ribbon', glass: 'backlitPanes', frame: 'metalPaint' });
        leftBehind(context, random.integer(1, 3));
    },
};

/** A palace room where every piece of furniture stands twice in one place, a little apart, a little different. */
const doubledSalon: Archetype = {
    zone: 'palace',
    label: 'Doubled salon',
    weight: 0.7,
    build: (context) => {
        const { random } = context;
        for (let piece = random.integer(6, 10); piece > 0; piece--) {
            const kind = random.pick(furnitureKinds);
            const spot = claimFreeSpot(context, random, furnitureReach[kind], { clearance: 0.7, margin: 0.8 });
            if (!spot) continue;

            const placement: PropPlacement = {
                ...anyWay(random, spot),
                decay: {
                    kind: 'doubled',
                    seed: random.integer(0, 1_000_000),
                    from: 0,
                    to: 0.2,
                    axis: random.pick([0, 2] as const),
                },
            };
            drawFurniture(context, kind, placement);
        }
        letDaylightIn(context, random, { walls: 2, layout: 'tall', glass: 'backlitLeaded', frame: 'gold' });
        beastSomewhere(context, 0.5);
        leftBehind(context, random.integer(0, 2));
    },
};

export const surrealDreams = {
    doorRoom,
    stairForest,
    listingOffice,
    indoorBeach,
    furnitureGraveyard,
    narrowing,
    floorOverhead,
    fusedRoom,
    doubledSalon,
} satisfies Record<string, Archetype>;
