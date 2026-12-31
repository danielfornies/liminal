import type { ChunkContext } from '../../construction/ChunkContext';
import { drawCushion } from '../../construction/elements/soft';
import { addMaple, addPaperLantern, addUpsweptRoof, type MapleColour } from '../../construction/props/japaneseProps';
import { polar } from '../../shared/geometry';
import { rectAround, rectContains, rectOf } from '../../shared/rect';
import type { QuarterTurns, Rect, Vec2, Vec3 } from '../../types/geometry';
import { flickeringLight } from '../../types/lights';
import type { Archetype } from './archetype';
import { paveTrails } from './gardenKit';
import { afloat, fallenLeaves, lantern, maple, pond, pondBank, undergrowth } from './japaneseKit';
import { type AxisFrame, axisFrame, layTrails, preferredAxis } from './recipes';

/** The Japanese garden's insides: rooms of cedar, paper and straw mats that are there to look out of. */

/**
 * The house round the pond: its paper outer walls and its glass inner ones, from its middle; how high its floor stands,
 * the heads of its doorways over it and its ceiling over those; and how its roof lies over that.
 */
const house = {
    outer: 6.3,
    inner: 3.5,
    floor: 0.17,
    head: 1.98,
    ceiling: 2.5,
    way: 1.05,
    eaves: 0.85,
    drip: 0.5,
    rise: 1.05,
} as const;

/** What stands between two uprights of an outer wall: boards to the knee, then paper on a lattice, and slats over the head beam. */
const shojiBay = (context: ChunkContext, from: number, to: number): void => {
    const { mesh } = context;
    const { outer: z, floor, head, ceiling } = house;
    mesh.box('cedar', [from, floor, z - 0.02], [to, floor + 0.42, z + 0.02], ['e', 'w', 'bottom']);
    mesh.box('shojiPaper', [from, floor + 0.42, z - 0.006], [to, floor + head, z + 0.006], ['e', 'w', 'bottom', 'top']);
    const columns = Math.round((to - from) / 0.3);
    for (let column = 0; column <= columns; column++) {
        const x = from + ((to - from) * column) / columns;
        const half = column * 2 === columns ? 0.03 : 0.01;
        mesh.box('cedar', [x - half, floor + 0.42, z - 0.022], [x + half, floor + head, z + 0.022], ['bottom', 'top']);
    }
    for (let row = 1; row < 5; row++) {
        const y = floor + 0.42 + ((head - 0.42) * row) / 5;
        mesh.box('cedar', [from, y - 0.01, z - 0.018], [to, y + 0.01, z + 0.018], ['e', 'w']);
    }
    const slats = Math.round((to - from) / 0.14);
    for (let slat = 0; slat < slats; slat++) {
        const x = from + ((to - from) * (slat + 0.5)) / slats;
        mesh.box('cedar', [x - 0.02, floor + head, z - 0.02], [x + 0.02, floor + ceiling, z + 0.02], ['bottom', 'top']);
    }
    context.addSegmentCollider([from, z], [to, z], 0.06);
};

/** One outer wall, along x of the frame at the house's outer line: paper either side of the way in at its middle. */
const paperWall = (context: ChunkContext): void => {
    const { mesh } = context;
    const { outer, floor, head, ceiling, way } = house;
    const bays = 3;
    const bay = (outer - way) / bays;
    for (const side of [-1, 1])
        for (let index = 0; index < bays; index++) {
            const [a, b] = [side * (way + bay * index), side * (way + bay * (index + 1))];
            shojiBay(context, Math.min(a, b), Math.max(a, b));
            mesh.box('cedar', [a - 0.06, 0, outer - 0.06], [a + 0.06, floor + ceiling, outer + 0.06], ['bottom']);
        }
    mesh.box('cedar', [-outer, floor + head - 0.05, outer - 0.05], [outer, floor + head + 0.05, outer + 0.05]);
    mesh.box('cedar', [-outer, floor + ceiling - 0.08, outer - 0.07], [outer, floor + ceiling + 0.1, outer + 0.07]);
};

/** One wall of glass, along x of the frame at the house's inner line, slid open at its middle if `isOpen`. */
const glassWall = (context: ChunkContext, isOpen: boolean): void => {
    const { mesh } = context;
    const { inner, floor, ceiling } = house;
    const top = floor + ceiling;
    const slid = 0.65;
    const uprights = [-inner, -2.55, -1.6, -slid, slid, 1.6, 2.55, inner];
    uprights.forEach((x, index) => {
        mesh.box('pavilionTimber', [x - 0.04, 0, inner - 0.04], [x + 0.04, top, inner + 0.04], ['bottom']);
        const next = uprights[index + 1];
        if (next === undefined || (isOpen && x === -slid)) return;

        const [low, high] = [
            [x, floor + 0.05, inner],
            [next, top - 0.05, inner],
        ] as const;
        mesh.quad(
            'clearPane',
            [low, [high[0], low[1], inner], high, [low[0], high[1], inner]].map(([a, b, c]): Vec3 => [a, b, c]) as [
                Vec3,
                Vec3,
                Vec3,
                Vec3,
            ],
            [0, 0, 1],
        );
        context.addSegmentCollider([x, inner], [next, inner], 0.05);
    });
    for (const y of [floor + 0.02, top - 0.04])
        mesh.box('pavilionTimber', [-inner, y - 0.05, inner - 0.05], [inner, y + 0.05, inner + 0.05]);
};

/** One side of the roof over the house, tiled down to the garden outside and down to the pond within, hips at its ends. */
const roofSide = (context: ChunkContext): void => {
    const { mesh } = context;
    const { outer, inner, floor, ceiling, eaves, drip, rise } = house;
    const low = floor + ceiling + 0.06;
    const [out, within, ridge] = [outer + eaves, inner - drip, (outer + inner) / 2];
    const height = (z: number): number =>
        low + rise * (z > ridge ? (out - z) / (out - ridge) : (z - within) / (ridge - within));
    const slope = (near: number, far: number, facing: number): void => {
        const corners = (drop: number): [Vec3, Vec3, Vec3, Vec3] => [
            [-near, height(near) - drop, near],
            [near, height(near) - drop, near],
            [far, height(far) - drop, far],
            [-far, height(far) - drop, far],
        ];
        mesh.quad('pavilionTile', corners(0), [0, 1, facing * 0.4]);
        mesh.quad('cedarBoards', corners(0.08), [0, -1, -facing * 0.4]);
    };
    slope(out, ridge, 1);
    slope(within, ridge, -1);
    for (const [edge, facing] of [
        [out, 1],
        [within, -1],
    ]) {
        const rolls = Math.round((edge * 2) / 0.36);
        for (let roll = 0; roll < rolls; roll++) {
            const x = -edge + ((roll + 0.5) * edge * 2) / rolls;
            const top = facing > 0 ? Math.max(Math.abs(x), ridge) : ridge;
            mesh.tube('pavilionTile', [x, height(edge) + 0.02, edge], [x, height(top) + 0.02, top], 0.045, 4);
        }
        mesh.box('cedar', [-edge, low - 0.12, edge - 0.03], [edge, low + 0.01, edge + 0.03]);
    }
    mesh.tube('pavilionTile', [-ridge, low + rise + 0.03, ridge], [ridge, low + rise + 0.03, ridge], 0.1, 7);
    mesh.tube('pavilionTile', [ridge, low + rise, ridge], [out + 0.1, low + 0.05, out + 0.1], 0.08, 6);
};

/** The mats of one side, three deep in running bond, and the cedar ceiling over them on its battens. */
const matsAndCeiling = (context: ChunkContext): void => {
    const { mesh } = context;
    const { outer, inner, floor, ceiling } = house;
    const [x0, x1, rows] = [-outer, inner, 3];
    const deep = (outer - inner) / rows;
    const long = (x1 - x0) / 5;
    for (let row = 0; row < rows; row++)
        for (let mat = 0; mat <= 5; mat++) {
            const start = x0 + (mat - (row % 2) * 0.5) * long;
            const [a, b] = [Math.max(x0, start), Math.min(x1, start + long)];
            if (b - a < 0.05) continue;

            const [near, far] = [inner + row * deep, inner + (row + 1) * deep];
            const [from, to] = [(a - start) / long, (b - start) / long];
            const y = floor + 0.002;
            mesh.quad(
                'tatami',
                [
                    [a, y, near],
                    [b, y, near],
                    [b, y, far],
                    [a, y, far],
                ],
                [0, 1, 0],
                [
                    [0, from],
                    [0, to],
                    [1, to],
                    [1, from],
                ],
            );
        }
    const over: Rect = rectOf(x0, inner, x1, outer);
    mesh.level('cedarBoards', over, floor + ceiling, 'down');
    const battens = 11;
    for (let batten = 0; batten < battens; batten++) {
        const x = x0 + ((batten + 0.5) * (x1 - x0)) / battens;
        mesh.box('cedar', [x - 0.025, floor + ceiling - 0.05, inner], [x + 0.025, floor + ceiling, outer], ['top']);
    }
    // The step up from the garden outside, and the narrow deck along the glass inside.
    mesh.box('cedarBoards', [-outer - 0.3, 0, outer], [outer, floor, outer + 0.3], ['bottom']);
    mesh.box('cedarBoards', [-inner, 0, inner - 0.35], [inner - 0.35, floor, inner], ['bottom']);
};

/** Red cushions on the mats before the glass, one a little askew, where somebody was sitting to look at the leaves. */
const cushions = (context: ChunkContext): void => {
    const { mesh, random } = context;
    const { inner, floor } = house;
    for (const x of random.pick([
        [-0.9, 0.9],
        [-2.1, -0.95, 1.6],
        [0.2, 1.4],
    ])) {
        const at: Vec3 = [x, floor + 0.065, inner + random.range(0.75, 1)];
        drawCushion(mesh, 'cushionRed', at, [0.58, 0.13, 0.58], [0, random.range(-0.35, 0.35), 0]);
        context.withFrame({ position: [at[0], at[2]], turns: 2 }, () => context.addSeat([0, floor + 0.13, 0]));
    }
};

/** A lamp of paper on a cedar frame, standing on the mats at `at`. */
const floorLamp = (context: ChunkContext, [x, z]: Vec2): void => {
    const { mesh } = context;
    const { floor } = house;
    mesh.box('paperLantern', [x - 0.11, floor + 0.08, z - 0.11], [x + 0.11, floor + 0.52, z + 0.11]);
    for (const [dx, dz] of [
        [-0.12, -0.12],
        [0.12, -0.12],
        [0.12, 0.12],
        [-0.12, 0.12],
    ])
        mesh.box('cedar', [x + dx - 0.012, floor, z + dz - 0.012], [x + dx + 0.012, floor + 0.56, z + dz + 0.012]);
    context.addCircleCollider([x, z], 0.17, { top: floor + 0.56 });
    context.addLight([x, floor + 0.7, z], { color: 0xffa860, candela: 4, behavior: flickeringLight });
};

/** The floor of the house, a step up: the ring round the pond and the decks along both sides of it. */
const houseFloor = (context: ChunkContext, middle: number): void => {
    const { outer, inner, floor } = house;
    const [far, near] = [outer + 0.3, inner - 0.35];
    const [a, b, c, d] = [middle - far, middle - near, middle + near, middle + far];
    for (const rect of [rectOf(a, a, d, b), rectOf(a, c, d, d), rectOf(a, b, b, c), rectOf(c, b, d, c)]) {
        context.addFloorRegion(rect, floor);
        context.placement.reserve(rect);
    }
};

/**
 * The house round the pond: straw mats and red cushions under a low cedar ceiling, paper walls behind you that glow where
 * the sun is on them, and in front a wall of glass with the whole garden inside it, maples letting go over the water.
 */
export const viewingRoom: Archetype = {
    zone: 'japaneseGarden',
    label: 'House round the pond',
    weight: 2.2,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, random, placement, mesh } = context;
        const middle = size / 2;
        const centre: Vec2 = [middle, middle];
        houseFloor(context, middle);
        const slid = random.integer(0, 1);
        const lit = random.integer(0, 3);
        for (let turn = 0; turn < 4; turn++)
            context.withFrame({ position: centre, turns: turn as QuarterTurns, elevation: 0, decay: 'whole' }, () => {
                matsAndCeiling(context);
                paperWall(context);
                glassWall(context, turn % 2 === slid);
                roofSide(context);
                cushions(context);
                if (turn === lit || turn === (lit + 2) % 4) floorLamp(context, [-house.outer + 0.5, house.outer - 0.5]);
            });
        // The way round the house outside its walls, from any opening to any way in.
        const edge = middle - house.outer - 0.3;
        for (const strip of [
            rectOf(0, 0, size, edge),
            rectOf(0, size - edge, size, size),
            rectOf(0, edge, edge, size - edge),
            rectOf(size - edge, edge, size, size - edge),
        ]) {
            placement.reserveWay(strip);
            mesh.level('gardenSand', strip, 0.012);
        }
        const radius = 2.15;
        pond(context, centre, radius);
        const ways = slid ? [0, Math.PI] : [Math.PI / 2, -Math.PI / 2];
        for (const way of ways) placement.reserveWay(rectAround(polar(centre, way, 2.75), 0.55));
        pondBank(context, centre, radius, ways);
        // Low ones that hang over the water at the height of your eyes, and one to show over the roofs.
        const first = random.integer(0, 3);
        const trees: [MapleColour, number][] = [
            ['mapleRed', 3.1],
            ['mapleGold', 2.9],
            ['mapleRed', 5.2],
        ];
        trees.forEach(([colour, height], index) => {
            const angle = Math.PI / 4 + (first + index) * (Math.PI / 2);
            addMaple(context, polar(centre, angle, 3.6), height, colour);
            fallenLeaves(context, polar(centre, angle, 1.2), { reach: 0.8, colour, height: afloat, drifts: 2 });
        });
        lantern(context, polar(centre, Math.PI / 4 + (first + 3) * (Math.PI / 2), 3.9));
        undergrowth(context, 14);
        context.addSight(centre, 3, 'wondrous');
    },
};

/** The hall of dark boards: half its floor along and across, how far apart its posts are and how high its eaves. */
const hall = { half: [5.4, 3.1], bay: 2.16, eaves: 2.75 } as const satisfies { half: Vec2; bay: number; eaves: number };

/** The hall's posts, beams, paper ends and roof, in the frame it lies along x of. */
const hallFrame = (context: ChunkContext): void => {
    const { mesh } = context;
    const [hx, hz] = hall.half;
    const posts = Math.round((hx * 2) / hall.bay);
    for (const z of [-hz, hz]) {
        for (let post = 0; post <= posts; post++) {
            const x = -hx + (hx * 2 * post) / posts;
            mesh.box('stonePath', [x - 0.16, 0, z - 0.16], [x + 0.16, 0.08, z + 0.16], ['bottom']);
            mesh.box('cedar', [x - 0.08, 0.08, z - 0.08], [x + 0.08, hall.eaves, z + 0.08], ['bottom', 'top']);
            context.addCircleCollider([x, z], 0.14);
        }
        for (const [low, high] of [
            [2.05, 2.15],
            [hall.eaves - 0.2, hall.eaves],
        ])
            mesh.box('cedar', [-hx, low, z - 0.06], [hx, high, z + 0.06]);
        const slats = 60;
        for (let slat = 0; slat < slats; slat++) {
            const x = -hx + ((slat + 0.5) * hx * 2) / slats;
            mesh.box(
                'cedar',
                [x - 0.018, 2.15, z - 0.018],
                [x + 0.018, hall.eaves - 0.2, z + 0.018],
                ['bottom', 'top'],
            );
        }
    }
    for (const x of [-hx, hx]) {
        mesh.box('cedar', [x - 0.06, hall.eaves - 0.2, -hz], [x + 0.06, hall.eaves, hz]);
        // Paper screens slid to the middle of each end, a way in either side of them.
        mesh.box('shojiPaper', [x - 0.006, 0.36, -1.1], [x + 0.006, 2.05, 1.1], ['bottom', 'top']);
        mesh.box('cedar', [x - 0.02, 0.02, -1.1], [x + 0.02, 0.36, 1.1], ['bottom']);
        for (let bar = 0; bar <= 8; bar++) {
            const z = -1.1 + (2.2 * bar) / 8;
            const half = bar % 4 ? 0.01 : 0.03;
            mesh.box('cedar', [x - 0.022, 0.36, z - half], [x + 0.022, 2.05, z + half], ['bottom']);
        }
        for (const y of [0.7, 1.04, 1.38, 1.72])
            mesh.box('cedar', [x - 0.018, y - 0.01, -1.1], [x + 0.018, y + 0.01, 1.1]);
        mesh.box('cedar', [x - 0.04, 2.05, -hz], [x + 0.04, 2.15, hz]);
        context.addSegmentCollider([x, -1.1], [x, 1.1], 0.06);
    }
    mesh.level('cedarBoards', rectOf(-hx, -hz, hx, hz), hall.eaves, 'down');
    for (let beam = 0; beam <= posts * 3; beam++) {
        const x = -hx + (hx * 2 * beam) / (posts * 3);
        mesh.box('cedar', [x - 0.035, hall.eaves - 0.09, -hz], [x + 0.035, hall.eaves, hz], ['top']);
    }
    addUpsweptRoof(context, {
        half: [hx + 1, hz + 1],
        eaves: hall.eaves + 0.02,
        ridge: hall.eaves + 2.1,
        ridgeHalf: hx - hz + 0.9,
        sweep: 0.4,
        wood: 'cedar',
    });
    for (const x of [-hx + hall.bay * 1.5, hx - hall.bay * 1.5])
        addPaperLantern(context, [x, hall.eaves - 0.06, 0], 0.2);
};

/** Maples shoulder to shoulder down both long sides of the hall, close enough to lean in under its eaves. */
const mapleScreen = (context: ChunkContext, frame: AxisFrame): void => {
    const { random } = context;
    for (const side of [-1, 1])
        for (const along of [1.6, 4.8, 8, 11.2, 14.4])
            maple(
                context,
                frame.point(along + random.range(-0.4, 0.4), 8 + side * random.range(5.6, 6.6)),
                random.range(4.6, 6),
                random.chance(0.7) ? 'mapleRed' : 'mapleGold',
            );
};

/**
 * The hall of dark boards: a cedar hall open down both sides, its floor rubbed so black and so smooth for so long that the
 * maples outside stand on their heads in it, and you walk out over them.
 */
export const boardHall: Archetype = {
    zone: 'japaneseGarden',
    label: 'Hall of dark boards',
    weight: 2.2,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, mesh, placement } = context;
        const centre: Vec2 = [size / 2, size / 2];
        const frame = axisFrame(preferredAxis(context));
        const [hx, hz] = hall.half;
        const boards = frame.rect([8 - hx - 0.4, 8 + hx + 0.4], [8 - hz - 0.4, 8 + hz + 0.4]);
        paveTrails(context, layTrails(context, centre, 0.9, 0.4, true), {
            paving: 'gardenSand',
            isCleared: (at) => rectContains(boards, at),
        });
        mesh.box('cedar', [boards.x0, 0, boards.z0], [boards.x1, 0.05, boards.z1], ['bottom', 'top']);
        mesh.level('lacquerBoards', boards, 0.05);
        context.addFloorRegion(boards, 0.05);
        placement.reserve(boards);
        context.withFrame(
            { position: centre, turns: frame.axis === 'x' ? 0 : 1, elevation: 0.05, decay: 'whole' },
            () => hallFrame(context),
        );
        mapleScreen(context, frame);
        undergrowth(context, 12);
        context.addSight(centre, 3.4, 'wondrous');
    },
};
