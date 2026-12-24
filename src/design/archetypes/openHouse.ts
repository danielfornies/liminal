import type { ChunkContext } from '../../construction/ChunkContext';
import { addRailing } from '../../construction/elements/fittings';
import { addBulb } from '../../construction/elements/lighting';
import { addFlight } from '../../construction/elements/stairs';
import { addPlainChair } from '../../construction/elements/surreal';
import { addClawBath, addSideboard } from '../../construction/props/homeFurniture';
import {
    addDiningTable,
    addDresser,
    addFloorLamp,
    addIronBed,
    addSofa,
    addTelevision,
    addWardrobe,
} from '../../construction/props/homeProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { boundsOf } from '../../shared/geometry';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, QuarterTurns, Vec2 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { askew, forwardOf, randomTurns } from './recipes';

/**
 * The house in its own frame, its open side at z 0 and facing +z: half its length, how deep it is, where its two
 * inner walls stand, the upper floor and the eaves.
 */
const house = { half: 5.1, deep: 5, inner: 1.55, upper: 2.75, eaves: 5.4, ridge: 7.7, brick: 0.22 } as const;
const doorHalf = 0.55;

/** What each room is papered in, upstairs and down, from left to right. */
const papers: readonly (readonly [MaterialKey, MaterialKey, MaterialKey])[] = [
    ['storeMustardTile', 'bedroomWallpaper', 'chintz'],
    ['storeSageTile', 'wallpaper', 'chintzBlue'],
];

/** A stretch of wall from the ground or the upper floor up, brick outside and papered in, solid to whoever walks into it. */
const wall = (
    context: ChunkContext,
    [x0, z0]: Vec2,
    [x1, z1]: Vec2,
    [bottom, top]: Vec2,
    material: MaterialKey,
): void => {
    context.mesh.box(material, [x0, bottom, z0], [x1, top, z1]);
    context.addBoxCollider({ x0, z0, x1, z1 }, { bottom, top });
};

/** The walls of one floor: the back with its paper, the two ends, and two inner walls with a gap at the back to walk through. */
const storey = (context: ChunkContext, level: 0 | 1): void => {
    const { mesh } = context;
    const { half, deep, inner, brick } = house;
    const floor = level ? house.upper : 0;
    const heights: Vec2 = [floor, level ? house.eaves : house.upper - 0.16];
    const back = -deep;
    const bays: Vec2[] = [
        [-half, -inner],
        [-inner, inner],
        [inner, half],
    ];
    for (const [bay, [from, to]] of bays.entries()) {
        const paper = papers[level][bay];
        const isDoor = level === 0 && bay === 1;
        const doorway: Vec2 = [inner - 0.25 - doorHalf * 2, inner - 0.25];
        for (const [a, b] of isDoor ? [[from, doorway[0]] as Vec2, [doorway[1], to] as Vec2] : [[from, to] as Vec2]) {
            wall(context, [a, back - brick], [b, back], heights, 'fieldBrick');
            mesh.box(paper, [a, floor, back], [b, heights[1], back + 0.012], ['bottom', 'top']);
        }
        if (isDoor) wall(context, [doorway[0], back - brick], [doorway[1], back], [2.1, heights[1]], 'fieldBrick');
        else if (level) {
            // A window over each room upstairs, the day grey in it.
            const middle = (from + to) / 2;
            mesh.box('clownWhite', [middle - 0.5, floor + 0.9, back], [middle + 0.5, floor + 2.1, back + 0.03]);
            mesh.box('backlitMilk', [middle - 0.44, floor + 0.96, back], [middle + 0.44, floor + 2.04, back + 0.036]);
            mesh.box('clownWhite', [middle - 0.02, floor + 0.96, back], [middle + 0.02, floor + 2.04, back + 0.045]);
        }
    }
    for (const end of [-1, 1]) {
        const [a, b] = [end * half, end * (half + brick)];
        wall(context, [Math.min(a, b), back - brick], [Math.max(a, b), 0], heights, 'fieldBrick');
        mesh.box(papers[level][end + 1], [a - 0.006, floor, back], [a + 0.006, heights[1], -0.02], ['bottom', 'top']);
        for (const [face, bay] of [
            [end, end + 1],
            [-end, 1],
        ] as const) {
            const x = end * inner + face * 0.05;
            mesh.box(papers[level][bay], [x - 0.02, floor, back + 1.05], [x + 0.02, heights[1], -0.12], ['bottom']);
            mesh.box(papers[level][bay], [x - 0.02, floor + 2.05, back], [x + 0.02, heights[1], back + 1.05]);
        }
        context.addBoxCollider(
            { x0: end * inner - 0.07, z0: back + 1.05, x1: end * inner + 0.07, z1: -0.12 },
            { bottom: floor, top: heights[1] },
        );
    }
};

/** Where the front was: the bricks of every wall and floor left in teeth, as if it had been pulled off by hand. */
const tornEdge = (context: ChunkContext): void => {
    const { mesh, random } = context;
    const { half, upper, eaves, brick } = house;
    for (const end of [-1, 1])
        for (let y = 0; y < eaves; y += 0.15) {
            const out = random.range(0.02, 0.34);
            const [a, b] = [end * (half - 0.01), end * (half + brick)];
            mesh.box('fieldBrick', [Math.min(a, b), y, -0.01], [Math.max(a, b), y + 0.15, out]);
        }
    for (let x = -half; x < half; x += 0.3)
        mesh.box('plankOld', [x, upper - 0.14, -0.02], [x + 0.2, upper - 0.03, random.range(0.02, 0.26)]);
};

/** The upper floor, left open over the stair, and the roof with its chimney. */
const floorsAndRoof = (context: ChunkContext): void => {
    const { mesh } = context;
    const { half, deep, inner, upper, eaves, ridge, brick } = house;
    const well = { x0: -inner + 0.1, x1: -0.35, z0: -deep + 0.95, z1: -0.1 };
    for (const [x0, x1, z0, z1] of [
        [-half, well.x0, -deep, 0],
        [well.x1, half, -deep, 0],
        [well.x0, well.x1, -deep, well.z0],
    ]) {
        mesh.box('floorboards', [x0, upper - 0.16, z0], [x1, upper, z1]);
        context.addFloorRegion({ x0, z0, x1, z1 }, upper);
        context.addBoxCollider({ x0, z0, x1, z1 }, { bottom: upper - 0.16, top: upper - 0.02 });
    }
    mesh.level('floorboards', { x0: -half, z0: -deep, x1: half, z1: 0 }, 0.03);
    mesh.box('plaster', [-half, eaves, -deep], [half, eaves + 0.08, 0]);
    const [middle, over] = [-deep / 2, 0.3];
    for (const way of [-1, 1]) {
        const edge = middle + way * (deep / 2 + over);
        const lean = (ridge - eaves) / (deep / 2 + over);
        const length = Math.hypot(1, lean);
        mesh.prism(
            'slate',
            [
                [-half - over, middle],
                [half + over, middle],
                [half + over, edge],
                [-half - over, edge],
            ],
            [eaves + 0.05, eaves + 0.06],
        );
        for (const [lift, sign] of [
            [0.1, 1],
            [0, -1],
        ])
            mesh.quad(
                'slate',
                [
                    [-half - over, ridge + lift, middle],
                    [half + over, ridge + lift, middle],
                    [half + over, eaves + lift, edge],
                    [-half - over, eaves + lift, edge],
                ],
                [0, sign / length, (sign * way * lean) / length],
            );
        for (const facing of [-1, 1])
            mesh.triangle(
                'fieldBrick',
                [
                    [way * (half + brick), eaves, -deep - brick],
                    [way * (half + brick), eaves, 0],
                    [way * (half + brick), ridge, middle],
                ],
                [facing, 0, 0],
            );
    }
    mesh.box('fieldBrick', [half - 1.3, eaves + 0.6, middle - 0.9], [half - 0.6, ridge + 1.1, middle - 0.3]);
    mesh.cylinder('terracotta', [half - 0.95, middle - 0.6], 0.13, [ridge + 1.1, ridge + 1.5], { segments: 8 });
};

/** The house lived in, a room at a time, and every lamp of it lit. */
const furnish = (context: ChunkContext): void => {
    const { random } = context;
    const { half, deep, inner, upper } = house;
    const [left, right, back] = [-(half + inner) / 2, (half + inner) / 2, -deep];
    const put = (position: Vec2, turns: QuarterTurns, elevation = 0): PropPlacement => ({
        position,
        turns,
        elevation,
        pose: askew(random, 0.05),
    });
    addDiningTable(context, put([left, -2.1], 0));
    addDresser(context, put([left - 0.3, back + 0.35], 2));
    addSofa(context, put([right + 0.2, back + 0.6], 2));
    addTelevision(context, put([right, -1], 0), true);
    addIronBed(context, put([right + 0.3, -2.9], 0, upper));
    addWardrobe(context, put([half - 0.45, -1], 3, upper));
    addClawBath(context, put([left, -2.4], 1, upper));
    addSideboard(context, put([left - 0.4, back + 0.35], 2, upper));
    addFloorLamp(context, put([0.9, -1.2], 0, upper));
    for (const [x, floor, candela] of [
        [left, 0, 7],
        [right, 0, 5],
        [left, upper, 5],
        [right, upper, 6],
    ])
        addBulb(context, [x, floor + 2.1, -2.3], { candela, cableTop: floor + 2.6 });
};

/**
 * The back of a house with its whole wall gone, so all its rooms stand open to the garden, papered and furnished and
 * every lamp lit; and out on the grass white chairs set in rows to face it, as if something were about to start.
 */
const openHouse: Archetype = {
    zone: 'backyards',
    label: 'The house with no back',
    weight: 1.7,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, random, mesh, placement } = context;
        const turns = randomTurns(random);
        const [ahead, aside] = forwardOf(turns);
        const front = 1.6 + house.deep - size / 2;
        const place = (x: number, z: number): Vec2 => [
            size / 2 + x * aside + (front + z) * ahead,
            size / 2 - x * ahead + (front + z) * aside,
        ];
        const ground = boundsOf([place(-house.half - 0.5, -house.deep - 0.5), place(house.half + 0.5, 0.7)]);
        context.flatten(ground);
        placement.reserve(ground);
        context.withFrame({ position: place(0, 0), turns, decay: 'whole' }, () => {
            mesh.withoutRefinement(() => {
                for (const level of [0, 1] as const) storey(context, level);
                tornEdge(context);
                floorsAndRoof(context);
            });
            addFlight(context, {
                start: [-0.95, -0.35],
                heading: -Math.PI / 2,
                width: 0.95,
                from: 0,
                to: house.upper,
                tread: 0.24,
                material: 'floorboards',
                sideMaterial: 'clownWhite',
                left: false,
                right: {},
            });
            for (const [from, to] of [
                [-house.half, -house.inner],
                [-0.35, house.half],
            ])
                addRailing(context, [from + 0.1, -0.12], [to - 0.1, -0.12], house.upper, { height: 0.95 });
            furnish(context);
        });
        // The chairs, all of a kind in straight rows with a way up the middle, every one of them empty.
        for (let row = 0; row < 3; row++)
            for (const seat of [-3.6, -2.5, -1.4, 1.4, 2.5, 3.6]) {
                const at = place(seat, 3.2 + row * 1.5);
                if (placement.claim(rectAround(at, 0.36)))
                    addPlainChair(context, { position: at, turns }, 'bleachedWood');
            }
        context.addSight(place(0, 0), 3, 'nostalgic');
    },
};

export const openHouseArchetypes = { openHouse } satisfies Record<string, Archetype>;
