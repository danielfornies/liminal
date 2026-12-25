import type { ChunkContext } from '../../construction/ChunkContext';
import { addDescendingShaft } from '../../construction/elements/descent';
import { addFall, addFallRing, addFoam } from '../../construction/elements/fallingWater';
import { addBulb } from '../../construction/elements/lighting';
import { addEdgeGuard, addPathGuard, addSlab, arcPath, polar } from '../../construction/elements/organic';
import {
    addDome,
    addDomeRibs,
    addRoundRoom,
    circlePoints,
    openCeilingOverCircle,
} from '../../construction/elements/rotunda';
import { addSpiralStair } from '../../construction/elements/stairs';
import { sideAngle } from '../../construction/elements/windingShaft';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { wingRandom } from '../moods';
import type { Archetype } from './archetype';
import { fixtureState } from './recipes';

/** The drop shaft's measures: the room round it, the brick shaft, the open eye its stair leaves, and the eye of the dome. */
const drop = { room: 7.6, shaft: 5.2, eye: 3.7, oculus: 1.75, rise: 3, collar: 1.3 } as const;

/** How far the stair falls in one whole turn, and how far short of the doorway at its foot it ends, as an angle. */
const [fallPerTurn, footGap] = [12, 0.5];

/** The level brick the stair sets out from, as an angle. */
const landing = 0.42;

const rust = { style: 'railing', material: 'metalRust', height: 1.05 } as const;

/** What comes down the middle of the shaft, all the way to the floor at `foot`. */
type Falling = (context: ChunkContext, center: Vec2, foot: number) => void;

/** The rings of weirs an overflow steps down by: how wide each is, and what share of the drop its top lies down. */
const weirs = [
    { radius: 1.05, down: 0.12 },
    { radius: 1.75, down: 0.36 },
    { radius: 2.4, down: 0.6 },
    { radius: 3, down: 0.84 },
] as const;

const falling = {
    /** Water off the whole rim of the eye overhead, with the light of the street coming down inside it, dry. */
    curtain: (context, center, foot) => {
        const { mesh, ceilingHeight } = context;
        const radius = drop.oculus - 0.06;
        addFallRing(context, center, radius, [foot, ceilingHeight + drop.rise - 0.1], 'sewerFall');
        mesh.disc('metalDark', center, [radius - 0.16, radius + 0.22], foot + 0.012);
        for (let y = 2.4; y > foot + 1; y -= 5)
            context.addLight([center[0], y, center[1]], { color: 0xb4d2ea, candela: 26, behavior: steadyLight });
        context.addLight([center[0], foot + 1.5, center[1]], { color: 0xb4d2ea, candela: 14, behavior: steadyLight });
    },
    /** A rope of water through a grating in the street on to a round tower of weirs, over the edge of each to the next. */
    weirs: (context, center, foot) => {
        const { mesh, ceilingHeight } = context;
        const mouth = ceilingHeight + drop.rise + drop.collar - 0.1;
        addFall(context, [center[0], mouth, center[1]], 0.5, foot * weirs[0].down);
        context.addLight([center[0] + 1.2, 1.7, center[1] + 0.8], {
            color: 0xb4d2ea,
            candela: 30,
            behavior: steadyLight,
        });
        for (const [index, { radius, down }] of weirs.entries()) {
            const top = foot * down;
            const next = weirs[index + 1];
            mesh.cylinder('sewerConcrete', center, radius, [foot, top], { segments: 32 });
            context.addCircleCollider(center, radius, { bottom: foot, top });
            addFoam(context, center, [radius, radius], top + 0.012, 'sewerFall');
            addFallRing(context, center, radius + 0.05, [next ? foot * next.down : foot, top], 'sewerFall');
        }
    },
    /** No water for years: one flex let down from the roof to the floor, and a lamp on it every few steps of the stair. */
    lamps: (context, center, foot) => {
        const { random, mesh, ceilingHeight } = context;
        mesh.tube(
            'rubber',
            [center[0], foot + 1.5, center[1]],
            [center[0], ceilingHeight + drop.rise, center[1]],
            0.014,
            5,
        );
        const spacing = 2.4;
        for (let y = foot + 1.5; y < ceilingHeight; y += spacing)
            addBulb(context, [center[0], y, center[1]], {
                material: 'sewerLamp',
                candela: 15,
                state: y < foot + 2 ? 'lit' : fixtureState(random, { flickering: 0.1, dead: 0.25 }),
            });
    },
} satisfies Record<string, Falling>;

/** The dome of brick over the shaft, ribbed in concrete round an eye with a grating over it. */
const roofShaft = (context: ChunkContext, center: Vec2, opensOnStreet: boolean): void => {
    const { mesh, ceilingHeight } = context;
    const { ceiling } = context.info.zone.materials;
    const { room, oculus, rise, collar } = drop;
    const collarTop = ceilingHeight + rise + collar;
    const dome: Vec2 = [ceilingHeight, rise];
    openCeilingOverCircle(context, room + 0.2, ceilingHeight, ceiling);
    addDome(context, center, room - 0.2, dome, { oculus, collarTop, rings: 8, material: ceiling });
    addDomeRibs(context, center, room - 0.2, dome, { oculus, meridians: 12, hoops: 1, material: 'sewerConcrete' });
    mesh.disc(opensOnStreet ? 'streetGlow' : 'darkPaint', center, [0, oculus], collarTop, 'down');
    if (!opensOnStreet) return;

    for (let bar = -4; bar <= 4; bar++) {
        const x = center[0] + bar * 0.38;
        const reach = Math.sqrt(oculus ** 2 - (x - center[0]) ** 2);
        mesh.box(
            'metalDark',
            [x - 0.025, collarTop - 0.1, center[1] - reach],
            [x + 0.025, collarTop - 0.02, center[1] + reach],
            ['top'],
        );
    }
};

/** A stair of brick winding down the wall of the shaft to the doorway at its foot, an iron rail on its open side. */
const windDown = (context: ChunkContext, center: Vec2, depth: number, below: number | undefined): void => {
    const { random } = context;
    const { shaft, eye } = drop;
    const direction = random.pick([1, -1]);
    const sweep = direction * (depth / fallPerTurn) * Math.PI * 2;
    const foot = below === undefined ? random.range(0, Math.PI * 2) : below - direction * footGap;
    const head = foot - sweep;
    const back = head - direction * landing;
    const outer = shaft - 0.04;
    addSlab(context, [...arcPath(center, shaft + 0.02, back, head, 6), ...arcPath(center, eye, head, back, 4)], 0, {
        thickness: 0.35,
        material: 'sewerConcrete',
        guard: false,
    });
    addPathGuard(context, arcPath(center, eye + 0.06, back, head, 4), 0, rust);
    addEdgeGuard(context, polar(center, back, eye + 0.06), polar(center, back, shaft + 0.06), 0, rust);
    addSpiralStair(context, {
        center,
        inner: eye,
        outer,
        startAngle: head,
        sweep,
        from: 0,
        to: -depth,
        material: 'sewerConcrete',
        guard: rust,
        wall: { radius: shaft },
    });
    const start = Math.min(back, head);
    const round = start + landing;
    addPathGuard(context, arcPath(center, shaft + 0.08, round, start + Math.PI * 2, 44), 0, rust);
};

/**
 * A drop shaft: a round brick well under a brick dome, as deep as the sewers below it, a stair winding down against its
 * wall and one thing coming down the open middle. A stretch of sewer has the same thing in all of its shafts.
 */
export const sewerCascade: Archetype = {
    zone: 'sewer',
    label: 'Drop shaft',
    weight: 0,
    takesStairs: false,
    descender: { weight: 2, drops: [4.5, 13.5] },
    build: (context) => {
        const { random, size, ceilingHeight } = context;
        const center: Vec2 = [size / 2, size / 2];
        const { shaft, room } = drop;
        const { depth, descent } = addDescendingShaft(context, rectAround(center, shaft), {
            fallback: random.pick([6, 9]),
            wall: 'sewerBrick',
            floor: 'sewerConcrete',
            round: circlePoints(center, shaft, 48),
        });
        windDown(context, center, depth, descent && sideAngle[descent.side]);
        addRoundRoom(context, {
            radius: room,
            height: ceilingHeight,
            wainscot: { material: context.info.zone.materials.wallLower, height: 1.1 },
        });
        const thing = wingRandom(context.info, 'drop shaft').weighted({ curtain: 3, weirs: 2, lamps: 1.4 });
        roofShaft(context, center, thing !== 'lamps');
        falling[thing](context, center, -depth);
        if (thing !== 'lamps') context.addEmitter('fountain', [center[0], 0.4, center[1]]);
        context.addSight(center, drop.eye, 'wondrous');
    },
};
