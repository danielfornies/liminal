import type { ChunkContext } from '../../construction/ChunkContext';
import { addLightCone } from '../../construction/elements/lightVolumes';
import { polar } from '../../construction/elements/organic';
import { addAnimal, animalExtent } from '../../construction/props/animals';
import { addBench } from '../../construction/props/spaProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { claimClear } from './schoolKit';

const tank = { radius: 4.3, foot: 0.7, height: 11 };

/** A creature swimming round the tank `reach` from its middle, `length` metres long, nose along its way. */
const swimmer = (
    context: ChunkContext,
    centre: Vec2,
    at: { angle: number; reach: number; height: number; way: 1 | -1 },
    look: { species: 'whale' | 'carp'; length: number; material: MaterialKey },
): void => {
    const [x, z] = polar(centre, at.angle, at.reach);
    const { species, length, material } = look;
    addAnimal(
        context,
        {
            position: [x, z],
            turns: 0,
            elevation: at.height,
            pose: { yaw: -at.angle + (at.way > 0 ? 0 : Math.PI) },
            decay: 'whole',
        },
        {
            species,
            pose: 'lying',
            material,
            modelled: true,
            plinthHeight: 0,
            scale: length / animalExtent(species, 'lying').length,
        },
    );
};

/** What lives in the tank: a white whale too big for it going slowly round, and carp in a long ring the other way. */
const residents = (context: ChunkContext, centre: Vec2): void => {
    const { mesh, random } = context;
    const round = (rate: number, draw: () => void) =>
        mesh.driven(
            { kind: 'turn', pivot: [centre[0], 0, centre[1]], axis: [0, 1, 0], rate, phase: random.next() },
            draw,
        );
    round(0.014, () =>
        swimmer(
            context,
            centre,
            { angle: 0, reach: 1.7, height: 4.6, way: 1 },
            { species: 'whale', length: 5, material: 'plasticWhite' },
        ),
    );
    round(-0.03, () => {
        for (let fish = 0; fish < 11; fish++)
            swimmer(
                context,
                centre,
                {
                    angle: fish * 0.4 + random.range(-0.1, 0.1),
                    reach: random.range(3.1, 3.7),
                    height: 2 + fish * 0.24 + random.range(-0.3, 0.3),
                    way: -1,
                },
                { species: 'carp', length: random.range(0.45, 0.8), material: fish % 3 ? 'gold' : 'plasticWhite' },
            );
    });
};

/** The tank: a glass drum on a tiled foot, ribbed in steel, weed on its bed and a lounger somebody sank there. */
const glassDrum = (context: ChunkContext, centre: Vec2): void => {
    const { mesh, random, ceilingHeight } = context;
    const [x, z] = centre;
    const { radius, foot } = tank;
    mesh.lathe(
        'nightTile',
        [x, 0, z],
        [
            [radius + 0.35, 0],
            [radius + 0.35, foot - 0.08],
            [radius + 0.2, foot],
            [radius, foot],
        ],
        40,
    );
    mesh.disc('sand', centre, [0, radius], foot + 0.02);
    // No pane is drawn: glass this large costs a third of the frame, and the lit water shows where it stands.
    for (let rib = 0; rib < 8; rib++) {
        const [a, b] = polar(centre, (rib / 8) * Math.PI * 2 + 0.2, radius);
        mesh.tube('metalDark', [a, foot, b], [a, ceilingHeight, b], 0.05, 6);
    }
    for (const height of [foot + 0.04, 4.4, 8.1]) mesh.torus('metalDark', [x, height, z], radius, 0.06);
    for (let weed = 0; weed < 34; weed++) {
        const [a, b] = polar(centre, random.range(0, Math.PI * 2), random.range(1.2, radius - 0.35));
        const tall = random.range(0.7, 3.2);
        const lean = random.range(-0.3, 0.3);
        const wide = random.range(0.05, 0.1);
        const turn = random.range(0, Math.PI);
        const [dx, dz] = [Math.cos(turn) * wide, Math.sin(turn) * wide];
        for (const facing of [1, -1])
            mesh.triangle(
                'enamelGreen',
                [
                    [a - dx, foot, b - dz],
                    [a + dx, foot, b + dz],
                    [a + lean, foot + tall, b + lean],
                ],
                [-dz * facing, 0, dx * facing],
            );
    }
    addLightCone(context, [x, ceilingHeight, z], radius * 0.94, {
        material: 'shaftBlue',
        topRadius: radius * 0.8,
        bottom: foot,
        candela: 40,
    });
    mesh.disc('poolLightDim', centre, [0, radius * 0.7], ceilingHeight - 0.04, 'down');
    context.addCircleCollider(centre, radius + 0.36);
};

/**
 * A dark round walk about a tank as tall as the hall, lit from its surface far overhead: carp go by at eye height,
 * and behind them, taking its time, a white whale with hardly room to turn. Benches face the glass.
 */
const aquarium: Archetype = {
    zone: 'nightPools',
    label: 'Aquarium',
    weight: 1.6,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size } = context;
        context.raiseCeiling(tank.height);
        const centre: Vec2 = [size / 2, size / 2];
        context.placement.reserve(rectAround(centre, tank.radius + 0.4));
        glassDrum(context, centre);
        residents(context, centre);
        for (let quarter = 0; quarter < 4; quarter++) {
            const angle = Math.PI / 4 + (quarter * Math.PI) / 2;
            const position = polar(centre, angle, 8.3);
            if (claimClear(context, rectAround(position, 0.85), 0.1))
                addBench(context, { position, turns: 0, pose: { yaw: -angle - Math.PI / 2 } }, 1.6);
            const [x, z] = polar(centre, angle, 5.6);
            context.addLight([x, 3, z], {
                color: 0x5fb4ff,
                candela: 9,
                behavior: { kind: 'pulse', periodSeconds: 7 + quarter, minimum: 0.55 },
            });
        }
    },
};

export const aquariumArchetypes = { aquarium } satisfies Record<string, Archetype>;
