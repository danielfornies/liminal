import type { ChunkContext } from '../../construction/ChunkContext';
import { addPuddle } from '../../construction/elements/puddles';
import { addCafeChair } from '../../construction/props/cityProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { Vec3 } from '../../types/geometry';
import { sides } from '../../types/world';
import { backFacades } from './alley';
import type { Archetype } from './archetype';
import { randomTurns } from './recipes';
import { claimClear } from './schoolKit';

/** An open umbrella in its own frame, its eight panels drawn from above and below, its stick hanging under it. */
const openUmbrella = (context: ChunkContext, cloth: MaterialKey, radius: number): void => {
    const { mesh } = context;
    const panels = 8;
    const crown: Vec3 = [0, radius * 0.42, 0];
    const rim = (panel: number): Vec3 => {
        const angle = (panel / panels) * Math.PI * 2;
        return [Math.cos(angle) * radius, 0, Math.sin(angle) * radius];
    };
    const shoulder = (panel: number): Vec3 => {
        const [x, , z] = rim(panel);
        return [x * 0.58, radius * 0.3, z * 0.58];
    };
    for (let panel = 0; panel < panels; panel++) {
        const angle = ((panel + 0.5) / panels) * Math.PI * 2;
        const [ox, oz] = [Math.cos(angle), Math.sin(angle)];
        for (const facing of [1, -1]) {
            mesh.triangle(
                cloth,
                [crown, shoulder(panel), shoulder(panel + 1)],
                [ox * 0.25 * facing, 0.97 * facing, oz * 0.25 * facing],
            );
            mesh.quad(
                cloth,
                [shoulder(panel), shoulder(panel + 1), rim(panel + 1), rim(panel)],
                [ox * 0.55 * facing, 0.83 * facing, oz * 0.55 * facing],
            );
        }
    }
    mesh.tube('metalDark', [0, -radius * 0.75, 0], [0, radius * 0.55, 0], 0.012, 3);
};

const cloths = ['awningRed', 'awningCream', 'carOxblood', 'awningRed'] as const satisfies readonly MaterialKey[];

/**
 * A yard between blocks roofed in open umbrellas, hung on wires from wall to wall so close that the sky is only
 * between them. A few have a lamp inside. One hangs lower than the rest, in reach, and one lies on the ground.
 */
const umbrellaRoof: Archetype = {
    zone: 'alley',
    label: 'Roof of umbrellas',
    weight: 1.8,
    build: (context) => {
        const { random, size, mesh, placement } = context;
        const spacing = 1.42;
        const rows = Math.floor((size - 0.8) / spacing);
        const start = (size - (rows - 1) * spacing) / 2;
        const lamps = new Set(random.shuffle(Array.from({ length: rows * rows }, (_, index) => index)).slice(0, 13));
        const low = random.integer(0, rows * rows - 1);
        let lit = 0;
        for (let row = 0; row < rows; row++) {
            const z = start + row * spacing;
            mesh.tube('cable', [0.2, 6.35, z], [size - 0.2, 6.35, z], 0.012, 3);
            for (let column = 0; column < rows; column++) {
                const index = row * rows + column;
                const glows = lamps.has(index);
                const drop = index === low ? 3.05 : random.range(4.9, 5.8);
                const x = start + column * spacing + random.range(-0.16, 0.16);
                const swung = z + random.range(-0.12, 0.12);
                mesh.tube('cable', [x, drop + 0.35, swung], [x, 6.35, z], 0.006, 3);
                mesh.withFrame(
                    {
                        position: [x, swung],
                        turns: 0,
                        pose: {
                            yaw: random.range(0, Math.PI),
                            pitch: random.range(-0.24, 0.24),
                            roll: random.range(-0.24, 0.24),
                        },
                    },
                    () => openUmbrella(context, glows ? 'paperLantern' : random.pick(cloths), random.range(0.72, 0.84)),
                    drop,
                );
                // Two of the lamps light the yard; the rest only glow.
                if (glows && lit++ < 2)
                    context.addLight([x, drop - 0.4, swung], {
                        color: 0xffb870,
                        candela: 24,
                        behavior: { kind: 'pulse', periodSeconds: random.range(6, 10), minimum: 0.8 },
                    });
            }
        }
        const dropped = [random.range(3.5, size - 3.5), random.range(3.5, size - 3.5)] as const;
        if (claimClear(context, rectAround([...dropped], 0.9), 0.3))
            context.withFrame(
                { position: [...dropped], turns: 0, elevation: 0.42, pose: { yaw: random.range(0, 6), roll: 2.05 } },
                () => openUmbrella(context, 'awningRed', 0.8),
            );
        for (let puddle = random.integer(4, 7); puddle > 0; puddle--)
            addPuddle(
                context,
                [random.range(2, size - 2), random.range(2, size - 2)],
                [random.range(0.5, 1.4), random.range(0.4, 0.9)],
            );
        for (let chair = 0; chair < 2; chair++) {
            const position = [random.range(2, size - 2), random.range(2, size - 2)] as const;
            if (placement.claim(rectAround([...position], 0.5), { borderMargin: 0.6 }))
                addCafeChair(context, { position: [...position], turns: randomTurns(random) });
        }
        backFacades(context, sides);
    },
};

export const umbrellaRoofArchetypes = { umbrellaRoof } satisfies Record<string, Archetype>;
