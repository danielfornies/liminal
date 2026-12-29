import type { ChunkContext } from '../../construction/ChunkContext';
import { polar } from '../../construction/elements/organic';
import { drawRim, type Hub } from '../../construction/elements/turnedParts';
import type { MeshBatcher } from '../../construction/MeshBatcher';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { blossomTrees, drawPaths, flowerBeds, layPaths } from './heavenFields';

/** A balloon's outline from its mouth to its crown, as shares of its radius: how wide, how high. */
const envelope: readonly Vec2[] = [
    [0.14, 0],
    [0.3, 0.3],
    [0.62, 0.85],
    [0.88, 1.35],
    [1, 1.85],
    [0.94, 2.3],
    [0.74, 2.65],
    [0.42, 2.88],
    [0, 2.96],
];
const colours: readonly (readonly [MaterialKey, MaterialKey, MaterialKey])[] = [
    ['fairRed', 'fairCream', 'fairYellow'],
    ['fairTeal', 'fairCream', 'fairBlue'],
    ['fairPlum', 'fairYellow', 'fairRed'],
    ['fairBlue', 'fairYellow', 'fairCream'],
];

type Balloon = { position: Vec2; height: number; radius: number; colour: number; gores: number };

/** The envelope, sewn of tapering strips of cloth, three colours in turn, a band of one of them round its widest. */
const cloth = (context: ChunkContext, { position, height, radius, colour, gores }: Balloon): void => {
    const { mesh } = context;
    const palette = colours[colour % colours.length];
    const at = (row: number, gore: number, swell = 1): Vec3 => {
        const [wide, up] = envelope[row];
        const [x, z] = polar(position, (gore / gores) * Math.PI * 2, wide * radius * swell);
        return [x, height + up * radius, z];
    };
    const normal = (row: number, gore: number): Vec3 => {
        const [below, above] = [envelope[Math.max(0, row - 1)], envelope[Math.min(envelope.length - 1, row + 1)]];
        const [run, rise] = [above[0] - below[0], above[1] - below[1]];
        const length = Math.hypot(run, rise);
        const angle = (gore / gores) * Math.PI * 2;
        return [(Math.cos(angle) * rise) / length, -run / length, (Math.sin(angle) * rise) / length];
    };
    for (let row = 0; row + 1 < envelope.length; row++)
        for (let gore = 0; gore < gores; gore++) {
            const material = row === 3 ? palette[2] : palette[Math.floor((gore / gores) * 12) % 2];
            // Each strip bellies out between its seams.
            const middle = gore + 0.5;
            for (const [from, to, swells] of [
                [gore, middle, [1, 1.025]],
                [middle, gore + 1, [1.025, 1]],
            ] as const)
                mesh.smoothQuad(
                    material,
                    [
                        at(row, from, swells[0]),
                        at(row, to, swells[1]),
                        at(row + 1, to, swells[1]),
                        at(row + 1, from, swells[0]),
                    ],
                    [normal(row, from), normal(row, to), normal(row + 1, to), normal(row + 1, from)],
                );
        }
};

/** What makes a basket of a box: the cane woven round it in bands, stakes at its corners, runners under it, a step in its side, and the coil of its burner. */
const finishBasket = (mesh: MeshBatcher, [x, foot, z]: Vec3, [half, tall]: Vec2): void => {
    const out = half + 0.055;
    for (const share of [0.08, 0.3, 0.52, 0.74]) {
        const [low, high] = [foot + tall * share, foot + tall * (share + 0.13)];
        for (const side of [-1, 1]) {
            mesh.box(
                'grandWickerPale',
                [x - out, low, z + side * half],
                [x + out, high, z + side * out],
                [side > 0 ? 'n' : 's'],
            );
            mesh.box(
                'grandWickerPale',
                [x + side * half, low, z - half],
                [x + side * out, high, z + half],
                [side > 0 ? 'w' : 'e', 'n', 's'],
            );
        }
    }
    for (const cornerX of [-1, 1])
        for (const cornerZ of [-1, 1])
            mesh.tube(
                'grandLeather',
                [x + cornerX * out, foot, z + cornerZ * out],
                [x + cornerX * out, foot + tall, z + cornerZ * out],
                0.045,
                6,
            );
    for (const side of [-1, 1])
        mesh.box(
            'oakBeam',
            [x + side * 0.4 - 0.04, foot - 0.06, z - out],
            [x + side * 0.4 + 0.04, foot, z + out],
            ['top'],
        );
    mesh.box('inkBlack', [x - 0.13, foot + 0.36, z + out], [x + 0.13, foot + 0.48, z + out + 0.004], ['n']);
    const coil: Hub = { center: [x, foot + 2.3, z], axis: 'y' };
    drawRim(
        mesh,
        'brass',
        coil,
        [
            [0.24, -0.04],
            [0.27, 0.1],
            [0.24, 0.1],
            [0.2, 0],
        ],
        12,
    );
};

/** A wicker basket under a balloon, its frame, its burner and the ropes up to the cloth. */
const basket = (context: ChunkContext, { position, height, radius }: Balloon, foot: number, lit: boolean): void => {
    const { mesh } = context;
    const [x, z] = position;
    const [half, tall] = [0.62, 1.02];
    mesh.box('grandWickerPale', [x - half, foot, z - half], [x + half, foot + 0.08, z + half]);
    for (const side of [-1, 1]) {
        mesh.box(
            'grandWickerPale',
            [x - half, foot, z + side * half - 0.04],
            [x + half, foot + tall, z + side * half + 0.04],
        );
        mesh.box(
            'grandWickerPale',
            [x + side * half - 0.04, foot, z - half],
            [x + side * half + 0.04, foot + tall, z + half],
        );
        mesh.tube(
            'grandLeather',
            [x - half - 0.03, foot + tall, z + side * half],
            [x + half + 0.03, foot + tall, z + side * half],
            0.06,
            8,
        );
        mesh.tube(
            'grandLeather',
            [x + side * half, foot + tall, z - half - 0.03],
            [x + side * half, foot + tall, z + half + 0.03],
            0.06,
            8,
        );
    }
    for (let corner = 0; corner < 4; corner++) {
        const angle = Math.PI / 4 + (corner * Math.PI) / 2;
        const [ax, az] = polar(position, angle, half * 1.38);
        const [bx, bz] = polar(position, angle, 0.34);
        mesh.tube('brass', [ax, foot + tall, az], [bx, foot + 2.15, bz], 0.02, 5);
        for (const swing of [-0.5, 0, 0.5]) {
            const [cx, cz] = polar(position, angle + swing, envelope[1][0] * radius);
            mesh.tube('rope', [ax, foot + tall, az], [cx, height + envelope[1][1] * radius, cz], 0.012, 3);
        }
    }
    mesh.cylinder('brass', position, 0.2, [foot + 2.1, foot + 2.3], { segments: 12 });
    mesh.withoutHolding(() => finishBasket(mesh, [x, foot, z], [half, tall]));
    if (lit) mesh.flame('heavenFlame', [x, foot + 2.3, z], 0.9, 40);
};

/** The one that has come down: tied at four pegs, its cloth swaying a little over the flowers, sandbags along its rim. */
const tethered = (context: ChunkContext, position: Vec2): void => {
    const { mesh, random } = context;
    const ground = context.groundHeight(position);
    const balloon: Balloon = { position, height: ground + 3.2, radius: 3.3, colour: random.integer(0, 3), gores: 24 };
    mesh.driven(
        {
            kind: 'rock',
            pivot: [position[0], ground, position[1]],
            axis: [0.6, 0, 0.8],
            angle: 0.02,
            rate: 0.09,
            phase: random.next(),
        },
        () => {
            cloth(context, balloon);
            basket(context, balloon, ground + 0.04, true);
        },
    );
    for (let peg = 0; peg < 4; peg++) {
        const [x, z] = polar(position, (peg * Math.PI) / 2 + 0.3, 2.2);
        mesh.tube('rope', [position[0], ground + 1, position[1]], [x, ground + 0.15, z], 0.014, 4);
        mesh.tube('oakBeam', [x, ground - 0.1, z], [x, ground + 0.28, z], 0.035, 6);
    }
    for (let bag = 0; bag < 6; bag++) {
        const [x, z] = polar(position, (bag / 6) * Math.PI * 2 + 0.5, 0.9);
        mesh.ellipsoid('grandCanvas', [x, ground + 0.16, z], [0.16, 0.2, 0.14], [0, 1, 0], bag, 8);
    }
    context.addCircleCollider(position, 0.98);
};

/** The rest of them, let go: drifting one over another up the sky. */
const aloft = (context: ChunkContext, count: number): void => {
    const { random, size, mesh } = context;
    for (let balloon = 0; balloon < count; balloon++) {
        const position: Vec2 = [random.range(3, size - 3), random.range(3, size - 3)];
        const height = 13 + balloon * 8.5 + random.range(0, 3);
        const place: Balloon = { position, height, radius: random.range(2.2, 3), colour: balloon + 1, gores: 12 };
        mesh.driven({ kind: 'slide', travel: [0, 0.7, 0], rate: 0.03, phase: random.next() }, () => {
            cloth(context, place);
            basket(context, place, height - 3.1, balloon % 2 === 0);
        });
    }
};

/**
 * A hill where balloons are let go: one still tied down among the flowers, its burner breathing under a cloth as big
 * as a house, and the others already over your head, one above another until they are only colours.
 */
const balloonField: Archetype = {
    zone: 'meadow',
    label: 'Where the balloons go up',
    weight: 0.07,
    build: (context) => {
        const { random, size, placement, mesh } = context;
        const hub: Vec2 = [size / 2 + random.range(-1, 1), size / 2 + random.range(-1, 1)];
        const paths = layPaths(context, hub);
        drawPaths(context, paths, hub);
        for (let attempt = 0; attempt < 24; attempt++) {
            const position = polar(hub, random.range(0, Math.PI * 2), random.range(2.8, 4.6));
            if (!placement.claim(rectAround(position, 1.25), { borderMargin: 2 })) continue;

            mesh.withoutRefinement(() => tethered(context, position));
            context.addSight(position, 1.6, 'wondrous');
            break;
        }
        mesh.withoutRefinement(() => aloft(context, random.integer(3, 4)));
        blossomTrees(context, random.integer(1, 2));
        flowerBeds(context, random.integer(6, 9));
    },
};

export const balloonFieldArchetypes = { balloonField } satisfies Record<string, Archetype>;
