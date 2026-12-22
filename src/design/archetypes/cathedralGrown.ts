import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf, wallFacePoint } from '../../construction/edgeFrame';
import { alongToFaceX, drawInWallFrame } from '../../construction/elements/facadeSite';
import { addStoneTree, drawStarVault, type StarVault, starVaultHeight } from '../../construction/elements/gaudi';
import { addStainedWindow, widestTracery } from '../../construction/elements/stainedWindow';
import {
    type CubistFace,
    cubistPoses,
    drawBoneStrut,
    drawCubistFigure,
    drawCubistGiant,
} from '../../construction/props/cubistFigures';
import {
    bodyDrum,
    crowdShapes,
    drawBodyDrum,
    drawBodyInColumn,
    drawCrowdInRock,
    drawWallGiant,
    giantPoses,
} from '../../construction/props/rockFigures';
import { addCandelabrum, addLedgerStone, addNavePew } from '../../construction/props/sacredProps';
import { addColossalHead } from '../../construction/props/sculptureProps';
import { edgeOpeningTop } from '../../construction/walls';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { SeededRandom } from '../../shared/random';
import { rectAround, rectOf } from '../../shared/rect';
import type { WindowDesign, WindowPalette } from '../../shared/windowDesign';
import type { Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { scatter } from './grandKit';
import { axisFrame, claimFreeSpot, preferredAxis } from './recipes';

/** The stone a wing's grown rooms are of: honey-coloured, or ashen where the wing is black with smoke. */
const grownStoneOf = (context: ChunkContext): MaterialKey =>
    context.info.zone.materials.wallLower === 'gothicSoot' ? 'grownStoneAsh' : 'grownStone';

/** The same stone cut with a saw, for the figures all planes and edges. */
const sawnStoneOf = (context: ChunkContext): MaterialKey =>
    grownStoneOf(context) === 'grownStoneAsh' ? 'sawnStoneAsh' : 'sawnStone';

/**
 * The glass of each side, as in the Sagrada Família: the sunrise walls cool, in blues and greens, and the sunset
 * walls burning, so two lights meet in the middle of the floor.
 */
const glassOfSide = { n: 'jewel', e: 'tide', s: 'ember', w: 'sunset' } as const satisfies Record<Side, WindowPalette>;

type WindowWall = { style: WindowDesign['style']; stone: MaterialKey; widest: number; sill: number; top: number };

/**
 * One great window in the middle of each edge wall, as wide and tall as the wall lets it be, over the way through
 * where there is one.
 */
const glazeWalls = (context: ChunkContext, { style, stone, widest, sill, top }: WindowWall): void => {
    const middle = context.size / 2;
    for (const side of sides) {
        const { shape } = context.info.edges[side];
        if (shape.kind === 'open') continue;

        const foot = shape.kind === 'wall' ? sill : Math.max(sill, edgeOpeningTop(context, side) + 1);
        const height = top - foot;
        const width = Math.min(widest, style === 'tracery' ? widestTracery(height) : height * 1.2);
        if (height < 4 || !context.mountOnWall(side, [middle - width / 2 - 0.4, middle + width / 2 + 0.4], [foot, top]))
            continue;

        const lights = style === 'tracery' ? 4 : Math.max(3, Math.round(width / 1.3));
        drawInWallFrame(context.mesh, side, 0, () =>
            addStainedWindow(
                context,
                { style, width, height, lights },
                { palette: glassOfSide[side], stone, sill: foot, x: middle },
            ),
        );
    }
};

/** Whether the edge wall at `side` is solid `half` metres either side of `along`, a door's casing clear of it. */
const isSolidAlong = (context: ChunkContext, side: Side, along: number, half: number): boolean => {
    const span = openSpanOf(context.info.edges[side].shape);
    return !span || along + half + 0.5 < span[0] || along - half - 0.5 > span[1];
};

/**
 * Something carved out of the edge wall at `side`, `width` by `depth` on the floor and `height` up it, drawn at
 * `scale` in the wall's own frame. Says whether the wall and the floor had room for it.
 */
const carveOnWall = (
    context: ChunkContext,
    side: Side,
    along: number,
    { width, depth, height, scale }: { width: number; depth: number; height: number; scale: number },
    draw: () => void,
): boolean => {
    const { size } = context;
    const half = width / 2;
    const [from, to] = [along - half, along + half];
    const floor = {
        n: rectOf(from, 0, to, depth),
        s: rectOf(from, size - depth, to, size),
        w: rectOf(0, from, depth, to),
        e: rectOf(size - depth, from, size, to),
    }[side];
    if (!isSolidAlong(context, side, along, half) || !context.isWallFree(side, [from, to], [0, height])) return false;
    if (!context.clearOfStairs(floor) || !context.placement.claim(floor, { borderMargin: 0, ignoreCorners: true }))
        return false;

    context.mountOnWall(side, [from, to], [0, height]);
    const x = alongToFaceX(side, along);
    drawInWallFrame(context.mesh, side, 0, () =>
        context.mesh.withFrame({ position: [x, 0], turns: 0, pose: { scale } }, draw),
    );
    const lamp = wallFacePoint(side, along - half * 0.7, 0.5, depth + 2.2);
    const face = wallFacePoint(side, along + half * 0.15, height * 0.55, -0.5);
    // Raked from low at one hand, so every fold and face stands out of the rock. It is aimed behind the face, so the
    // light that bounces back starts from the rock and not from somebody's chest.
    context.addFloodlight(lamp, face, { spread: 0.62, color: 0xffb872, candela: 70, behavior: steadyLight });
    context.addBoxCollider(floor, { top: height });
    return true;
};

/** The faces of a room's cut figures: most of them two faces in one, some a helm or a hollow. */
const cutFace = (random: SeededRandom): CubistFace => random.weighted({ twofold: 3, helm: 1.2, hollow: 1 });

/** How a room's giants are made: `grown`, robed and still half rock, or `cut` in hard planes. */
type Hewing = 'grown' | 'cut';

/** Giants standing out of the walls at `alongs`, on every side with room for them, up to `most`, a warm light at their feet. */
const standGiants = (
    context: ChunkContext,
    stone: MaterialKey,
    alongs: readonly number[],
    { most, hewing }: { most: number; hewing: Hewing },
): void => {
    const { random } = context;
    const poses = random.shuffle([...giantPoses]);
    const cuts = random.shuffle([...cubistPoses].filter((pose) => pose !== 'armsOpen'));
    const places = random.shuffle(sides.flatMap((side) => alongs.map((along) => ({ side, along }))));
    let stood = 0;
    for (const { side, along } of places) {
        if (stood >= most) return;

        const scale = random.range(2.3, 2.8);
        const face = cutFace(random);
        const hand = random.pick([1, -1] as const);
        const draw = () =>
            hewing === 'cut'
                ? drawCubistGiant(context.mesh, sawnStoneOf(context), cuts[stood % cuts.length], { face, hand })
                : drawWallGiant(context.mesh, stone, poses[stood % poses.length]);
        const size = { width: 1.4 * scale, depth: 0.46 * scale, height: 2.75 * scale, scale };
        if (carveOnWall(context, side, along, size, draw)) stood++;
    }
};

/** The columns of the stone forest stand on one grid through every chunk of it, so it runs on from room to room. */
const forestGrid: readonly Vec2[] = [
    [4, 4],
    [12, 4],
    [4, 12],
    [12, 12],
];

/**
 * A forest of stone: columns grown as trees, their flutes twisting both ways, that branch from glowing knots and bear
 * up a vault folded into stars, each star round an eye of light. Tiers of coloured windows climb the walls between
 * robed giants still half in the rock, blue glass to one side and crimson to the other. People have grown into the
 * feet of some of the trees, and where the world frays the knots are eyes.
 */
const stoneForest: Archetype = {
    zone: 'cathedral',
    label: 'Forest of stone',
    weight: 2,
    takesStairs: false,
    holdsOddities: false,
    worksWalls: true,
    build: (context) => {
        const { random, size, mesh } = context;
        const stone = grownStoneOf(context);
        context.wallIn(stone);
        const heights: Vec2 = [context.ceilingHeight - 0.8, context.ceilingHeight - 6.4];
        const vaults = [0, 8, 16].flatMap((x) =>
            [0, 8, 16].map((z): StarVault => ({ center: [x, z], half: 4, eye: 0.7, heights })),
        );
        const glow = random.pick(['honeyLight', 'honeyLight', 'leafLight'] as const);
        for (const vault of vaults)
            drawStarVault(context, vault, {
                stone,
                glass: { panes: glow, eye: 'honeyLight', odds: [0.75, 0.05] },
                spokes: 32,
                rings: 5,
                fold: 0.5,
            });
        const vaultAt = (point: Vec2): number => {
            const [x, z] = [Math.round(point[0] / 8) * 8, Math.round(point[1] / 8) * 8];
            return starVaultHeight({ center: [x, z], half: 4, eye: 0.7, heights }, point) - 0.3;
        };
        const eyes = random.chance(0.15 + context.fraying * 0.6);
        const poses = random.shuffle(['mourning', 'reaching', 'praying'] as const);
        const taken = random.integer(1, 2);
        for (const [index, center] of random.shuffle([...forestGrid]).entries()) {
            const radius = random.range(0.62, 0.72);
            const stood = addStoneTree(context, center, {
                stone,
                glow,
                color: glow === 'leafLight' ? 0xe0f08a : 0xffb45a,
                radius,
                knot: random.range(8.2, 9.4),
                vaultAt,
                spread: 3,
                eyes,
            });
            if (!stood || index >= taken) continue;

            // Turned to the middle of the room, where the light falls.
            const yaw = Math.atan2(size / 2 - center[0], size / 2 - center[1]);
            const scale = 1.5;
            mesh.withFrame({ position: center, turns: 0, pose: { yaw, scale } }, () =>
                drawBodyInColumn(mesh, stone, poses[index], 0.46),
            );
            context.addCircleCollider(center, 1.2, { top: 3 });
        }
        context.addLight([size / 2, heights[1] - 2, size / 2], { color: 0xffc070, candela: 60, behavior: steadyLight });
        glazeWalls(context, { style: 'tiers', stone, widest: 8.6, sill: 2.6, top: heights[1] - 0.2 });
        standGiants(context, stone, [2.1, size - 2.1], { most: 3, hewing: random.pick(['grown', 'cut'] as const) });
        context.ceilingHoles.push(rectOf(0, 0, size, size));
    },
};

/**
 * The crown of stone: eight columns leaning in from a ring towards one enormous eye, bearing up a single vault that
 * climbs steeply to it, scaled with small triangles of amber light. In the light under the eye someone in stone
 * hangs in the air, arms open, over a wheel of paving.
 */
const stoneCrown: Archetype = {
    zone: 'cathedral',
    label: 'Crown of stone',
    weight: 1.3,
    takesStairs: false,
    // Its ring of leaning columns can leave no floor for anything strange.
    holdsOddities: false,
    worksWalls: true,
    build: (context) => {
        const { random, size, mesh } = context;
        context.raiseCeiling(27);
        const stone = grownStoneOf(context);
        context.wallIn(stone);
        const middle: Vec2 = [size / 2, size / 2];
        const vault: StarVault = { center: middle, half: size / 2, eye: 1.5, heights: [26, 13.5] };
        drawStarVault(context, vault, {
            stone,
            glass: { panes: 'honeyLight', eye: 'honeyLight', odds: [0.95, 0.12] },
            spokes: 48,
            rings: 11,
            fold: 0.55,
        });
        const vaultAt = (point: Vec2) => starVaultHeight(vault, point) - 0.35;
        for (let column = 0; column < 8; column++) {
            const angle = ((column + 0.5) / 8) * Math.PI * 2;
            const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
            const at: Vec2 = [middle[0] + cos * 5.7, middle[1] + sin * 5.7];
            addStoneTree(context, at, {
                stone,
                glow: 'honeyLight',
                color: 0xffa040,
                radius: 0.5,
                knot: 8.6,
                lean: [-cos * 1.1, -sin * 1.1],
                vaultAt,
                spread: 2.2,
            });
        }
        context.addLight([middle[0], 21, middle[1]], { color: 0xffa844, candela: 60, behavior: steadyLight });
        context.addFloodlight([middle[0], 25, middle[1]], [middle[0], 0, middle[1]], {
            spread: 0.12,
            color: 0xffc068,
            candela: 200,
            behavior: steadyLight,
        });
        mesh.disc('ledger', middle, [0, 3.2], 0.012);
        mesh.disc('gothicSoot', middle, [2.8, 3.2], 0.015);
        mesh.disc('gothicSoot', middle, [0.9, 1.1], 0.015);
        const scale = random.range(1.5, 1.8);
        const pose = random.pick(['armsOpen', 'armsOpen', 'reaching'] as const);
        mesh.withFrame(
            { position: middle, turns: random.pick([0, 1, 2, 3] as const), pose: { scale, pitch: -0.12 } },
            () => drawCubistFigure(mesh, sawnStoneOf(context), pose, { face: 'twofold' }),
            random.range(3.2, 4.4),
        );
        context.addSight(middle, 1, 'wondrous');
        glazeWalls(context, { style: 'tiers', stone, widest: 7.6, sill: 3, top: 12.8 });
        context.ceilingHoles.push(rectOf(0, 0, size, size));
    },
};

/**
 * A hall of the Nativity: a crowd comes out of the wall in one mass of stone that drips from it like wax, and
 * giants stand by the ways in, while a pillar of bodies winding round one another climbs from the floor to the vault. Great
 * windows burn over the ways in, and candles stand about the floor.
 */
const nativityHall: Archetype = {
    zone: 'cathedral',
    label: 'Hall of the Nativity',
    weight: 1.4,
    takesStairs: false,
    build: (context) => {
        const { random, size, mesh } = context;
        const stone = grownStoneOf(context);
        const middle: Vec2 = [size / 2, size / 2];
        const scale = 2.2;
        if (context.placement.claim(rectAround(middle, 4))) {
            mesh.cylinder(stone, middle, 1.95, [0, 0.22], { segments: 28 });
            const drums = Math.ceil(context.ceilingHeight / (bodyDrum * scale));
            for (let drum = 0; drum < drums; drum++) {
                // Each drum is turned on from the one below and a little slighter, so the winding never repeats.
                const slighter = scale * (1 - drum * 0.09);
                mesh.withFrame(
                    { position: middle, turns: 0, pose: { yaw: drum * 1.9, scale: slighter } },
                    () => drawBodyDrum(mesh, stone, drum > 0),
                    drum * bodyDrum * scale * 0.9,
                );
            }
            context.addCircleCollider(middle, 1.9);
            context.addSight(middle, 1.8, 'wondrous');
        }
        const shape = random.integer(0, crowdShapes - 1);
        const crowd = random.range(1.6, 1.8);
        const crowdSize = { width: 3.3 * crowd, depth: 0.5 * crowd, height: 3.7 * crowd, scale: crowd };
        random
            .shuffle(sides.flatMap((side) => [size / 2, 4, size - 4].map((along) => ({ side, along }))))
            .some(({ side, along }) =>
                carveOnWall(context, side, along, crowdSize, () => drawCrowdInRock(mesh, stone, shape)),
            );
        standGiants(context, stone, [2.2, size - 2.2], { most: 2, hewing: 'grown' });
        scatter(context, random.integer(3, 5), [0.5, 0.5], (placement) => addCandelabrum(context, placement), 0.7);
    },
};

/**
 * A hall of the Passion, the Nativity's opposite: everything in it is cut in hard planes. Bones of stone lean in from
 * the walls to prop the vault, giants stand out of the rock before the shards they were sawn from, and in the middle
 * somebody is bound to a broken column, while a company of people with two faces, helms or none at all stands turned
 * to them.
 */
const passionHall: Archetype = {
    zone: 'cathedral',
    label: 'Hall of the Passion',
    weight: 1.6,
    takesStairs: false,
    build: (context) => {
        const { random, size, mesh } = context;
        const stone = sawnStoneOf(context);
        const middle: Vec2 = [size / 2, size / 2];
        for (const side of [-1, 1])
            for (const along of [3.4, 12.6]) {
                const foot: Vec2 = [middle[0] + side * 4.6, along];
                if (!context.placement.claim(rectAround(foot, 0.9))) continue;

                const head: Vec2 = [middle[0] + side * 2.4, along + (along < middle[1] ? 1.4 : -1.4)];
                drawBoneStrut(mesh, stone, [foot[0], 0, foot[1]], [head[0], context.ceilingHeight - 1, head[1]], 0.42);
                context.addCircleCollider(foot, 0.65, { top: 6 });
            }
        if (context.placement.claim(rectAround(middle, 2.4))) {
            mesh.cylinder(stone, middle, 1.2, [0, 0.3], { segments: 6 });
            // The column has broken, and its upper drum has slid without falling.
            drawBoneStrut(mesh, stone, [middle[0], 0.3, middle[1] - 0.3], [middle[0], 4.3, middle[1] - 0.3], 0.34);
            drawBoneStrut(mesh, stone, [middle[0] + 0.3, 4.3, middle[1] - 0.2], [middle[0] + 0.5, 7, middle[1]], 0.3);
            mesh.withFrame(
                { position: [middle[0], middle[1] + 0.2], turns: 0, pose: { scale: 1.45 } },
                () => drawCubistFigure(mesh, stone, 'standing', { face: 'twofold' }),
                0.3,
            );
            context.addCircleCollider(middle, 1.25);
            context.addSight(middle, 1.3, 'sombre');
            const lamp: Vec2 = [middle[0] + 1.6, middle[1] + 3];
            context.addFloodlight([lamp[0], 5.5, lamp[1]], [middle[0], 2.4, middle[1] - 0.3], {
                spread: 0.42,
                color: 0xffd2a0,
                candela: 46,
                behavior: steadyLight,
            });
        }
        const company = random.integer(5, 7);
        const turned = random.range(0, Math.PI * 2);
        for (let member = 0; member < company; member++) {
            const angle = turned + (member / company) * Math.PI * 1.5;
            const out = random.range(3, 4.4);
            const at: Vec2 = [middle[0] + Math.sin(angle) * out, middle[1] + Math.cos(angle) * out];
            const [face, hand] = [cutFace(random), random.pick([1, -1] as const)];
            const [pose, scale] = [random.pick(cubistPoses), random.range(1.05, 1.3)];
            if (!context.placement.claim(rectAround(at, 0.9))) continue;

            const yaw = Math.atan2(middle[0] - at[0], middle[1] - at[1]);
            mesh.withFrame({ position: at, turns: 0, pose: { yaw, scale } }, () =>
                drawCubistFigure(mesh, stone, pose, { face, hand }),
            );
            context.addCircleCollider(at, 0.42 * scale);
        }
        standGiants(context, stone, [2.2, size / 2, size - 2.2], { most: 4, hewing: 'cut' });
    },
};

/**
 * A chapel that is all window: a wall of four lancets under a wheel of tracery on every side without a wide way
 * through, and hardly anything else. One person in stone kneels where the colours meet; now and then it is
 * the head of a giant instead, sunk to the lips in the paving, looking up into the glass.
 */
const glassChapel: Archetype = {
    zone: 'cathedral',
    label: 'Chapel of glass',
    weight: 1.6,
    takesStairs: false,
    worksWalls: true,
    build: (context) => {
        const { random, size, mesh } = context;
        const frame = axisFrame(preferredAxis(context));
        glazeWalls(context, { style: 'tracery', stone: 'gothicStone', widest: 11.5, sill: 1.6, top: 15.5 });
        const spot = claimFreeSpot(context, random, [1.6, 1.6], { clearance: 1 });
        if (spot && random.chance(0.35)) {
            addColossalHead(
                context,
                { position: spot, turns: frame.facingAlong(1), decay: 'whole' },
                { height: 3, material: grownStoneOf(context), attitude: 'sunken' },
            );
            context.addSight(spot, 1.6, 'wondrous');
        } else if (spot) {
            mesh.cylinder('gothicStone', spot, 1.1, [0, 0.16], { segments: 28 });
            mesh.withFrame(
                { position: spot, turns: frame.facingAlong(1), pose: { scale: 1.25 } },
                () =>
                    drawCubistFigure(mesh, 'marbleStatuary', random.pick(['kneeling', 'praying'] as const), {
                        face: random.pick(['twofold', 'hollow'] as const),
                    }),
                0.16,
            );
            context.addCircleCollider(spot, 1.1);
            context.addSight(spot, 1.1, 'sombre');
        }
        scatter(context, random.integer(1, 2), [1.2, 0.5], (placement) => addNavePew(context, placement, 2.4), 0.8);
        for (let slab = random.integer(1, 3); slab > 0; slab--)
            addLedgerStone(context, {
                position: [random.range(3, size - 3), random.range(3, size - 3)],
                turns: random.pick([0, 1] as const),
            });
    },
};

export const cathedralGrownArchetypes = {
    stoneForest,
    stoneCrown,
    nativityHall,
    passionHall,
    glassChapel,
} satisfies Record<string, Archetype>;
