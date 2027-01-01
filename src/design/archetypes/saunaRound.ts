import type { ChunkContext } from '../../construction/ChunkContext';
import { addGlow } from '../../construction/elements/lighting';
import { addPathWall, arcPath } from '../../construction/elements/organic';
import { addRoundTier } from '../../construction/elements/rotunda';
import { addSaunaStove, addWoodenTub } from '../../construction/props/saunaProps';
import { polar } from '../../shared/geometry';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { fireLight } from '../../types/lights';
import type { Archetype } from './archetype';
import { randomTurns } from './recipes';
import { claimClear } from './schoolKit';

/** Half the width of the ways that cross the theatre to its fire. */
const way = 1.15;
const tiers = { first: 3.1, pitch: 0.9, rise: 0.3, count: 4 };
const quarters = [0, 1, 2, 3].map((quarter) => Math.PI / 4 + (quarter * Math.PI) / 2);

/** The great stove in the middle: four fires in a round stone hearth heaped with stones, a copper hood over it. */
const greatStove = (context: ChunkContext, centre: Vec2): void => {
    const { mesh, random } = context;
    const [x, z] = centre;
    mesh.lathe(
        'stoveStone',
        [x, 0, z],
        [
            [1.35, 0],
            [1.35, 0.22],
            [1.15, 0.24],
            [1.1, 1],
            [1.22, 1.04],
            [1.22, 1.16],
            [0.9, 1.16],
        ],
        20,
    );
    for (let ring = 0; ring < 4; ring++) {
        const radius = 0.92 - ring * 0.26;
        const count = Math.max(1, Math.round(radius * 13));
        for (let stone = 0; stone < count; stone++) {
            const [a, b] = polar(centre, (stone / count) * Math.PI * 2 + ring, radius);
            mesh.sphere('stoveStone', [a, 1.2 + ring * 0.13, b], random.range(0.13, 0.21), 6);
        }
    }
    for (let side = 0; side < 4; side++)
        context.withFrame({ position: centre, turns: side as 0 | 1 | 2 | 3 }, () => {
            mesh.box('metalDark', [-0.42, 0.28, 1.05], [0.42, 0.86, 1.19], ['n', 'bottom']);
            addGlow(context, 'ember', { behavior: fireLight }, (slot) =>
                mesh.box(slot, [-0.33, 0.34, 1.19], [0.33, 0.78, 1.195], ['n']),
            );
            for (const bar of [-0.22, 0, 0.22])
                mesh.box('metalDark', [bar - 0.012, 0.34, 1.196], [bar + 0.012, 0.78, 1.21], ['n']);
        });
    const top = context.ceilingHeight;
    mesh.lathe(
        'copper',
        [x, 0, z],
        [
            [1.62, 2.55],
            [1.66, 2.62],
            [1.62, 2.7],
            [0.75, 3.7],
            [0.42, 4.2],
            [0.42, top],
        ],
        20,
    );
    // The hood's inside, seen from the seats and lit by the fires.
    mesh.lathe(
        'metalDark',
        [x, 0, z],
        [
            [0.4, 4.1],
            [0.72, 3.66],
            [1.58, 2.56],
        ],
        20,
    );
    context.addCircleCollider(centre, 1.36);
    context.addEmitter('stove', [x, 0.7, z]);
    context.addSteam(rectAround(centre, 0.75), 1.35, 0.5);
    // One light for all four fires: lights are what this room would cost most in.
    context.addLight([x, 1.9, z], { color: 0xff6a2a, candela: 20, behavior: fireLight });
};

/** The seats: rings of slatted steps in four quarters, a warm line under each nosing and a high back round the last. */
const roundSeats = (context: ChunkContext, centre: Vec2): void => {
    const { mesh } = context;
    const outer = tiers.first + tiers.count * tiers.pitch;
    for (const middle of quarters) {
        for (let tier = 0; tier < tiers.count; tier++) {
            const inner = tiers.first + tier * tiers.pitch;
            const height = (tier + 1) * tiers.rise;
            addRoundTier(context, centre, [inner, inner + tiers.pitch], middle, {
                way,
                height,
                material: 'saunaBench',
                riser: 'saunaWood',
            });
            const half = Math.PI / 4 - Math.asin(way / inner);
            const line = (radius: number, y: number): Vec3[] =>
                arcPath(centre, radius, middle - half + 0.04, middle + half - 0.04, 10).map(([a, b]) => [a, y, b]);
            const toFire: Vec3 = [-Math.cos(middle), 0, -Math.sin(middle)];
            mesh.strip('ledAmber', line(inner - 0.006, height - 0.05), line(inner - 0.006, height - 0.02), toFire);
        }
        const half = Math.PI / 4 - Math.asin(way / outer);
        const back = arcPath(centre, outer - 0.05, middle - half, middle + half, 10);
        const top = tiers.count * tiers.rise;
        addPathWall(context, back, { height: top + 1.15, thickness: 0.1, material: 'saunaWood', smooth: true });
    }
};

/**
 * A sauna in the round, tall as a barn: four quarters of slatted steps climbing away from one great stove under a
 * copper hood, two ways crossing between them to the fire, a way round behind the last row, and rafters that
 * gather from every wall to the chimney.
 */
const roundSauna: Archetype = {
    zone: 'sauna',
    label: 'Sauna in the round',
    weight: 1.6,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, mesh, random } = context;
        context.raiseCeiling(6.4);
        const centre: Vec2 = [size / 2, size / 2];
        const top = context.ceilingHeight;
        context.placement.reserve(rectAround(centre, 1.7));
        roundSeats(context, centre);
        greatStove(context, centre);
        for (let rafter = 0; rafter < 16; rafter++) {
            const angle = ((rafter + 0.5) / 16) * Math.PI * 2;
            const reach = 7.7 / Math.max(Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle)));
            const [a, b] = [polar(centre, angle, reach), polar(centre, angle, 0.5)];
            mesh.tube('saunaBench', [a[0], 3.5, a[1]], [b[0], top - 0.25, b[1]], 0.09, 4);
        }
        for (const radius of [2.4, 4.8])
            mesh.torus('saunaBench', [centre[0], top - 0.36 - radius * 0.31, centre[1]], radius, 0.06);
        for (const middle of quarters) {
            const corner = polar(centre, middle, 8.9);
            if (!claimClear(context, rectAround(corner, 0.7), 0.1)) continue;

            if (random.chance(0.35)) addSaunaStove(context, { position: corner, turns: randomTurns(random) });
            else addWoodenTub(context, { position: corner, turns: 0 });
        }
    },
};

export const saunaRoundArchetypes = { roundSauna } satisfies Record<string, Archetype>;
