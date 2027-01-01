import type { ChunkContext } from '../../construction/ChunkContext';
import { addChimera, type Chimera, chimeraFootprint, drawChimera } from '../../construction/props/chimeras';
import { addWallLabel } from '../../construction/props/galleryProps';
import { addLanternTide } from '../../construction/props/patternPieces';
import { addMirrorThroat, addRunningArches, addWhirl } from '../../construction/props/tunnelPieces';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';
import { blackOut, lightFromNowhere, paperWalls, undisturbed } from './galleryKit';
import { axisFrame, axisFrameTowards, claimAcrossWays, preferredAxis, turnsToward } from './recipes';

/**
 * The gallery's tunnels of light, each of them inside a room of light that has nothing to do with it, and its chimeras,
 * sculptures made of other sculptures (`props/chimeras.ts`), which the light runs over as it goes by.
 */

/** The colours a tunnel runs through from one end to the other. */
const runs = [
    ['neonCyan', 'ledBar', 'neonViolet', 'neonPink'],
    ['neonAmber', 'neonRed', 'neonPink', 'neonViolet'],
    ['neonGreen', 'neonCyan', 'neonWhite', 'neonAmber'],
] as const satisfies readonly (readonly MaterialKey[])[];

/** The same, burning low, for where there are hundreds of lengths of it. */
const lowRuns = [
    ['holoCyan', 'rackBlue', 'holoMagenta'],
    ['holoAmber', 'fairSignRed', 'holoMagenta'],
    ['rackGreen', 'coolantGlow', 'rackBlue'],
] as const satisfies readonly (readonly MaterialKey[])[];

const stones = ['marbleStatuary', 'marbleStatuary', 'bronze'] as const satisfies readonly MaterialKey[];

/**
 * The throat of glass: under a tide of lanterns, a tunnel of bent looking-glass lying across a black hall, open at both ends.
 * Its light runs through it, and over itself, and over whatever part of the lanterns it has caught.
 */
const mirrorThroat: Archetype = {
    zone: 'gallery',
    label: 'The throat of glass',
    weight: 1.3,
    takesStairs: false,
    build: undisturbed((context) => {
        const { random, size } = context;
        blackOut(context);
        const [run, tide] = random.shuffle([...runs]);
        const frame = axisFrame(preferredAxis(context));
        const [from, to] = [2.9, size - 2.9];
        context.placement.reserve(frame.rect([from - 0.6, to + 0.6], [size / 2 - 2.9, size / 2 + 2.9]));
        context.withFrame({ position: frame.point(from, size / 2), turns: frame.facingAlong(1), decay: 'whole' }, () =>
            addMirrorThroat(context, to - from, run),
        );
        addLanternTide(context, { pitch: 1.12, low: 4.6, high: 5.6, colours: tide });
    }),
};

/**
 * The whirl: frames of light turning about the way through the room, large ones one way and small ones, inside them, the
 * other, over a floor of black glass and between walls of looking-glass, so that nothing in the room is standing still but the
 * way through.
 */
const lightWhirl: Archetype = {
    zone: 'gallery',
    label: 'The whirl',
    weight: 1.3,
    takesStairs: false,
    build: undisturbed((context) => {
        const { random, size, ceilingHeight } = context;
        blackOut(context);
        paperWalls(context, 'mirrorSilver', ceilingHeight - 0.1);
        const axis = axisFrame(preferredAxis(context));
        const frame = axisFrameTowards(random.pick([axis.startSide, axis.endSide]));
        const [outer, inner] = random.shuffle([...lowRuns]);
        const turning = random.pick([-1, 1] as const);
        const corners = random.pick([3, 4, 5]);
        const height = 1.9;
        context.withFrame({ position: frame.point(1.2, size / 2), turns: frame.facingAlong(1), decay: 'whole' }, () => {
            const length = size - 2.4;
            addWhirl(context, length, height, {
                corners,
                reach: [3.7, 3.2],
                frames: 26,
                twist: 0.11,
                rate: turning / 44,
                colours: outer,
            });
            addWhirl(context, length, height, {
                corners: corners === 3 ? 4 : 3,
                reach: [2.7, 1.9],
                frames: 30,
                twist: -0.085,
                rate: -turning / 30,
                colours: inner,
            });
            for (const [index, share] of [0.12, 0.38, 0.62, 0.88].entries())
                context.addLight([index % 2 ? 1.6 : -1.6, 2.4, length * share], {
                    color: [0x6ad0ff, 0xff5fb0, 0xffb050, 0x9a6bff][index],
                    candela: 2.5,
                    behavior: { kind: 'pulse', periodSeconds: 4 + index * 1.3, minimum: 0.15 },
                });
        });
    }),
};

/** The chimeras that may stand where two tunnels meet, how large, and how high over the floor their feet are. */
const met = { manyArms: 1.3, sharkYouth: 1.35, faceBall: 1.7, horseLegs: 1.45 } as const satisfies Partial<
    Record<Chimera, number>
>;

/**
 * Where the tunnels meet: two tunnels of running light cross in the middle of a black hall, and there, in the open space
 * between their four mouths, a chimera goes slowly round, with every light in the room running up to it.
 */
const tunnelCrossing: Archetype = {
    zone: 'gallery',
    label: 'Where the tunnels meet',
    weight: 1.4,
    takesStairs: false,
    keepsSquare: true,
    build: undisturbed((context) => {
        const { random, mesh, size } = context;
        blackOut(context);
        const middle: Vec2 = [size / 2, size / 2];
        const kind = random.pick(['manyArms', 'sharkYouth', 'faceBall', 'horseLegs'] as const);
        const scale = met[kind];
        const stone = random.pick(stones);
        const colours = random.pick(lowRuns);
        const stands = claimAcrossWays(context, rectAround(middle, 0.95), { round: 0.9 });
        for (const turns of [0, 1, 2, 3] as const)
            context.withFrame({ position: middle, turns, decay: 'whole' }, () =>
                addRunningArches(context, [2.9, size / 2 - 0.9], { wide: 1.45, tall: 3.1 }, colours, true),
            );
        if (!stands) return;

        mesh.cylinder('marbleBlack', middle, 0.95, [0, 0.3], { segments: 40 });
        mesh.torus('chrome', [middle[0], 0.3, middle[1]], 0.95, 0.02, { axis: 'y' });
        context.addCircleCollider(middle, 0.95);
        const place: PropPlacement = { position: middle, turns: 0, elevation: 0.3, decay: 'whole', pose: { scale } };
        const pivot: Vec3 = [middle[0], 0, middle[1]];
        mesh.driven({ kind: 'turn', pivot, axis: [0, 1, 0], rate: 1 / 60, phase: random.next() }, () =>
            context.withFrame(place, () => drawChimera(context, kind, stone)),
        );
        context.addDownlight([middle[0], context.ceilingHeight - 0.2, middle[1]], 1.8, 0.3, {
            color: 0xfff0dc,
            candela: 170,
            behavior: steadyLight,
        });
        context.addSight(middle, 1.4, 'wondrous');
    }),
};

/** Where the chimeras stand in their hall, along it and across it, besides the one in the middle. */
const stands = [
    [3.3, 3.5],
    [3.3, 12.5],
    [12.7, 3.5],
    [12.7, 12.5],
] as const satisfies readonly Vec2[];

/**
 * The hall of chimeras: five sculptures on plinths, each made of several that a museum had, with labels, good light and no
 * remark. A lamp of its own colour burns behind each, and comes and goes.
 */
const chimeraHall: Archetype = {
    zone: 'gallery',
    label: 'The hall of chimeras',
    weight: 1.5,
    takesStairs: false,
    build: undisturbed((context) => {
        const { random, size, ceilingHeight } = context;
        context.finishIn({
            floor: 'galleryBlackGlass',
            wallLower: 'galleryCharcoal',
            wallUpper: 'galleryCharcoal',
            ceiling: 'galleryBlack',
        });
        const small = random.shuffle([
            'openHeads',
            'turnAbout',
            'halves',
            'horseLegs',
            'sharkYouth',
            'faceBall',
        ] as const);
        const great = random.pick(['stack', 'manyArms'] as const);
        const colours = random.shuffle([0x4fb8ff, 0xff4f9a, 0xffa040, 0x8f5fff]);
        lightFromNowhere(context, 7);
        const show = (kind: Chimera, at: Vec2, scale: number): boolean => {
            const reach = chimeraFootprint(kind) * scale;
            if (!claimAcrossWays(context, rectAround(at, reach + 0.05), { round: 0.7 })) return false;

            const turns = turnsToward([size / 2 - at[0] || 1, (size / 2 - at[1]) * 0.99]);
            addChimera(context, { position: at, turns }, kind, random.pick(stones), scale);
            return true;
        };
        const middle: Vec2 = [size / 2, size / 2];
        show(great, middle, great === 'stack' ? 1.15 : 1.5);
        stands.forEach((at, index) => {
            const kind = small[index];
            const isBust = kind === 'openHeads' || kind === 'turnAbout';
            const [x, z] = at;
            if (!show(kind, [x, z], isBust ? 2.1 : 1.3)) return;

            const out: Vec2 = [Math.sign(x - size / 2), Math.sign(z - size / 2)];
            context.addLight([x + out[0] * 1.3, 1.5, z + out[1] * 1.3], {
                color: colours[index],
                candela: 26,
                behavior: { kind: 'pulse', periodSeconds: 6 + index * 1.7, minimum: 0.2 },
            });
            context.addDownlight([x, ceilingHeight - 0.4, z], 1.2, 0.5, {
                color: 0xfff2e0,
                candela: 115,
                behavior: steadyLight,
            });
        });
        context.addDownlight([middle[0], ceilingHeight - 0.2, middle[1]], 1.9, 0.5, {
            color: 0xfff2e0,
            candela: 150,
            behavior: steadyLight,
        });
        labelSomeWall(context);
    }),
};

/** One label for all of it, on whichever wall has room. */
const labelSomeWall = (context: ChunkContext): void => {
    for (const side of context.random.shuffle(['n', 's', 'w', 'e'] as const))
        if (addWallLabel(context, side, 2.4)) return;
};

export const galleryTunnelArchetypes = {
    mirrorThroat,
    lightWhirl,
    tunnelCrossing,
    chimeraHall,
} satisfies Record<string, Archetype>;
