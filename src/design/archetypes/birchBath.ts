import type { ChunkContext } from '../../construction/ChunkContext';
import { addLeafClump } from '../../construction/elements/nature';
import { polar } from '../../construction/elements/organic';
import { addBucket, addSaunaStove, addVihta, addWoodenTub } from '../../construction/props/saunaProps';
import { addBench } from '../../construction/props/spaProps';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { askew, layTrails, randomTurns, turnsToward } from './recipes';

/** A birch that was here before the floor was: up through a collar in the boards and out through the ceiling. */
const addIndoorBirch = (context: ChunkContext, [x, z]: Vec2, girth: number): void => {
    const { mesh, random } = context;
    const top = context.ceilingHeight;
    const lean: Vec2 = [random.range(-0.3, 0.3), random.range(-0.3, 0.3)];
    const at = (y: number): Vec3 => [x + (lean[0] * y) / top, y, z + (lean[1] * y) / top];
    mesh.torus('saunaBench', [x, 0.03, z], girth + 0.07, 0.035);
    mesh.torus('saunaBench', [at(top)[0], top - 0.03, at(top)[2]], girth + 0.05, 0.035);
    for (let length = 0; length < 4; length++)
        mesh.taperedTube(
            'birchWall',
            at((length / 4) * top - 0.05),
            at(((length + 1) / 4) * top),
            [girth * (1.12 - length * 0.1), girth * (1.02 - length * 0.1)],
            10,
        );
    for (let bough = random.integer(1, 2); bough > 0; bough--) {
        const angle = random.range(0, Math.PI * 2);
        const from = at(random.range(2.5, top - 1));
        const [ex, ez] = polar([from[0], from[2]], angle, random.range(0.7, 1.2));
        const end: Vec3 = [ex, Math.min(top - 0.4, from[1] + random.range(0.4, 0.8)), ez];
        mesh.taperedTube('birchWall', from, end, [0.045, 0.014], 5);
        addLeafClump(context, 'birchLeaf', end, { radii: [0.5, 0.32, 0.5] });
    }
    context.addCircleCollider([x, z], girth + 0.05);
};

/**
 * A sauna built round a birch wood without felling any of it: the white trunks come up through the boards and go out
 * through the ceiling, the leaves hang in the steam, and between the trees stand tubs to sit in and a stove still hot.
 */
const birchBath: Archetype = {
    zone: 'sauna',
    label: 'Birches in the steam',
    weight: 1.7,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random, size, placement } = context;
        context.raiseCeiling(5.6);
        const hub: Vec2 = [size / 2 + random.range(-1, 1), size / 2 + random.range(-1, 1)];
        layTrails(context, hub, 0.85);
        const spots = (count: number, radius: number, draw: (at: Vec2) => void): void => {
            for (let attempt = 0, made = 0; attempt < count * 10 && made < count; attempt++) {
                const at: Vec2 = [random.range(1.2, size - 1.2), random.range(1.2, size - 1.2)];
                if (!placement.claim(rectAround(at, radius), { borderMargin: 0.3 })) continue;

                draw(at);
                made++;
            }
        };
        const toHub = (at: Vec2) => turnsToward([hub[0] - at[0], hub[1] - at[1]]);
        spots(2, 0.95, (at) => addSaunaStove(context, { position: at, turns: toHub(at) }));
        spots(3, 1, (at) => addWoodenTub(context, { position: at, turns: 0 }));
        spots(3, 0.85, (at) => addBench(context, { position: at, turns: toHub(at), pose: askew(random, 0.3) }, 1.5));
        spots(24, 0.42, (at) => addIndoorBirch(context, at, random.range(0.09, 0.17)));
        spots(3, 0.3, (at) => addBucket(context, { position: at, turns: randomTurns(random) }));
        spots(2, 0.3, (at) => addVihta(context, { position: at, turns: randomTurns(random) }, false));
        context.addLight([hub[0], 2.9, hub[1]], { color: 0xffb070, candela: 7, behavior: { kind: 'steady' } });
        context.addSight(hub, 2.5, 'tender');
    },
};

export const birchBathArchetypes = { birchBath } satisfies Record<string, Archetype>;
