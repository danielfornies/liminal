import type { MaterialKey } from '../../materials/materialCatalog';
import { turnRound } from '../../shared/math';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addLump } from '../elements/nature';
import { addPuddle } from '../elements/puddles';
import { soilAt } from '../terrain';
import { drawBlock } from './cubistFigures';
import { drawJunk } from './junkProps';

/** The kinds of waste a yard is given over to, one to a yard: what one works threw out, and went on throwing out. */
export const yardWastes = ['slag', 'drums', 'plates'] as const;
export type YardWaste = (typeof yardWastes)[number];

/** A heap tipped out hot and gone hard: clinker in facets, `radius` across, its seams still glowing where it is new. */
const addSlagHeap = (context: ChunkContext, placement: PropPlacement, radius: number): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        const around = 9;
        const height = radius * random.range(0.62, 0.85);
        const peak: Vec2 = [random.range(-0.2, 0.2) * radius, random.range(-0.2, 0.2) * radius];
        const ring = (share: number, up: number): Vec3[] =>
            Array.from({ length: around }, (_, index) => {
                const angle = ((index + (up > 0 ? 0.5 : 0)) / around) * turnRound;
                const out = radius * share * random.range(0.78, 1.12);
                const y = up * height * (up > 0 ? random.range(0.8, 1.15) : 1) - (up > 0 ? 0 : 0.15);
                return [peak[0] * up + Math.cos(angle) * out, y, peak[1] * up + Math.sin(angle) * out];
            });
        drawBlock(mesh, 'clinker', [ring(1, 0), ring(0.72, 0.42), ring(0.38, 0.8), ring(0.1, 1)]);
        for (let clinker = Math.round(radius * 9); clinker > 0; clinker--) {
            const angle = random.range(0, turnRound);
            const out = random.range(0.35, 1.1);
            const size = random.range(0.12, 0.34);
            mesh.orientedBox(
                random.pick(['sootyIron', 'sootyIron', 'rustDeep'] as const),
                [
                    Math.cos(angle) * out * radius,
                    Math.max(0.02, height * (0.9 - out * 0.86)),
                    Math.sin(angle) * out * radius,
                ],
                [size, size * 0.6, size * random.range(0.6, 1.1)],
                [random.range(-0.6, 0.6), angle, random.range(-0.6, 0.6)],
            );
        }
        if (random.chance(0.4))
            for (let seam = 0; seam < 5; seam++) {
                const angle = random.range(0, turnRound);
                const at = (out: number, turn: number): Vec3 => [
                    peak[0] * (1 - out) + Math.cos(angle + turn) * out * radius,
                    height * (1 - out * 0.98) + 0.05,
                    peak[1] * (1 - out) + Math.sin(angle + turn) * out * radius,
                ];
                mesh.tube('furnaceMouth', at(0.3, 0), at(0.48, random.range(-0.3, 0.3)), 0.025, 4);
            }
        context.addCircleCollider([0, 0], radius * 0.72);
    });

/** How loose clinker lies about a yard: how many places are looked at for a lump, how big they come, and from how near they show. */
const strewn = { tries: 300, size: [0.03, 0.12], seenWithin: 16 } as const;

/** Lumps of clinker lying loose wherever the ground is made of it, and a few that have rolled out over the ash. */
export const strewClinker = (context: ChunkContext): void =>
    context.withDetail('loose clinker', () =>
        context.mesh.within(strewn.seenWithin, () => {
            const { random, size, terrain } = context;
            for (let each = 0; each < strewn.tries; each++) {
                const point: Vec2 = [random.range(0.1, size - 0.1), random.range(0.1, size - 0.1)];
                // Small ones by far the most.
                const across = strewn.size[0] + (strewn.size[1] - strewn.size[0]) * random.next() ** 3;
                if (!random.chance(soilAt(terrain, point) === 'clinker' ? 0.7 : 0.04)) continue;

                const sunk = across * random.range(0, 0.35);
                addLump(context, 'looseClinker', [point[0], context.groundHeight(point) + sunk, point[1]], {
                    radii: [across * random.range(0.9, 1.5), across * random.range(0.6, 0.9), across],
                    roughness: 0.4,
                    facets: 2,
                    detail: across > 0.075 ? 1 : 0,
                    spin: random.range(0, turnRound),
                });
            }
        }),
    );

/** Drums of something, stacked in ranks by whoever still cared, burst since, and what was in them run out over the ground. */
const addDrumDump = (context: ChunkContext, placement: PropPlacement): void => {
    const { random } = context;
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const y = 0;
        for (let row = 0; row < 2; row++)
            for (let along = 0; along < 3; along++) {
                const position: Vec2 = [(along - 1) * 0.66 + random.range(-0.05, 0.05), (row - 0.5) * 0.66 - 0.3];
                const pose = {
                    yaw: random.range(0, turnRound),
                    pitch: random.range(-0.05, 0.05),
                    roll: random.range(-0.05, 0.05),
                };
                drawJunk(context, { position, turns: 0, pose }, 'barrel', y);
                if (row === 0 && random.chance(0.75))
                    drawJunk(context, { position, turns: 0, pose }, 'barrel', y + 0.87);
            }
        for (const x of [-0.75, 0.35])
            drawJunk(
                context,
                {
                    position: [x + random.range(-0.2, 0.2), 0.85],
                    turns: 0,
                    pose: { yaw: random.range(-0.5, 0.5), pitch: Math.PI / 2 },
                },
                'barrel',
                y + 0.27,
            );
        context.addBoxCollider({ x0: -1.05, z0: -1, x1: 1.05, z1: 0.4 });
        addPuddle(context, [0.1, 0.8], [1.5, 0.9], { material: 'oilSlick', height: 0.012 });
        addPuddle(context, [0.4, 1.7], [0.6, 1.1], { material: 'oilSlick', height: 0.014 });
    });
};

/** Plates cut off something great and dropped where they were cut, on end and leaning on one another like a card house. */
const addPlateStack = (context: ChunkContext, placement: PropPlacement, paint: MaterialKey): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        for (let plate = 0; plate < 7; plate++) {
            const [wide, high] = [random.range(1.3, 2.3), random.range(1.1, 2.1)];
            const lean = 0.3 + plate * 0.09;
            const z = -0.85 + plate * 0.24;
            const metal = plate % 3 === 1 ? paint : random.pick(['rustDeep', 'rustBright', 'sootyIron'] as const);
            mesh.orientedBox(
                metal,
                [random.range(-0.18, 0.18), (high / 2) * Math.cos(lean) - 0.04, z - (high / 2) * Math.sin(lean) * 0.5],
                [wide, high, 0.035],
                [-lean, random.range(-0.12, 0.12), random.range(-0.07, 0.07)],
            );
        }
        for (const x of [-0.7, 0.55]) mesh.box('rustDeep', [x - 0.09, 0, -1.1], [x + 0.09, 0.16, 1.1], ['bottom']);
        context.addBoxCollider({ x0: -1.1, z0: -1.1, x1: 1.1, z1: 0.9 });
    });

/** One dump of a yard's `waste`, on a floor 2.6 m square. */
export const addWaste = (
    context: ChunkContext,
    placement: PropPlacement,
    waste: YardWaste,
    paint: MaterialKey,
): void => {
    switch (waste) {
        case 'slag':
            return addSlagHeap(context, placement, context.random.range(1.15, 1.45));
        case 'drums':
            return addDrumDump(context, placement);
        case 'plates':
            return addPlateStack(context, placement, paint);
    }
};
