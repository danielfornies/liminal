import type { ChunkContext } from '../../construction/ChunkContext';
import { addEdgeGuard, type GuardOptions } from '../../construction/elements/organic';
import { addFlight } from '../../construction/elements/stairs';
import { addArmchair } from '../../construction/props/grandProps';
import { polar } from '../../shared/geometry';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';
import { markTrails, sunThrough, undergrowth } from './forest';
import { scatterTrees } from './openLand';
import { layTrails, turnsToward } from './recipes';

const stair = { width: 2.5, rise: 3.5, landing: 1.25 };
const banister: GuardOptions = { style: 'balusters', material: 'mahogany', height: 1 };

/** The landing the stair ends on, its rail round three sides, and the two newels that begin the stair, a lamp on each. */
const landingAndNewels = (context: ChunkContext, foot: Vec2, top: Vec2, heading: number): void => {
    const { mesh } = context;
    const { rise, landing, width } = stair;
    const middle = polar(top, heading, landing);
    const floor = rectAround(middle, landing);
    mesh.box('woodPanel', [floor.x0, 0, floor.z0], [floor.x1, rise - 0.08, floor.z1], ['bottom', 'top']);
    mesh.box('grandParquet', [floor.x0, rise - 0.08, floor.z0], [floor.x1, rise, floor.z1], ['bottom']);
    context.addFloorRegion(floor, rise);
    const corner = (ahead: number, aside: number): Vec2 =>
        polar(polar(top, heading, ahead), heading + Math.PI / 2, aside * (landing - 0.06));
    const far = landing * 2 - 0.06;
    for (const [a, b] of [
        [corner(0, -1), corner(far, -1)],
        [corner(far, -1), corner(far, 1)],
        [corner(far, 1), corner(0, 1)],
    ])
        addEdgeGuard(context, a, b, [rise, rise], banister);
    for (const side of [-1, 1]) {
        const newel = polar(polar(foot, heading, -0.1), heading + Math.PI / 2, side * (width / 2 + 0.12));
        mesh.box('mahogany', [newel[0] - 0.11, 0, newel[1] - 0.11], [newel[0] + 0.11, 1.25, newel[1] + 0.11]);
        mesh.tube('brass', [newel[0], 1.25, newel[1]], [newel[0], 1.95, newel[1]], 0.03, 6);
        mesh.sphere('globe', [newel[0], 2.1, newel[1]], 0.18, 14);
        context.addCircleCollider(newel, 0.16);
    }
    addArmchair(context, { position: middle, turns: turnsToward(polar([0, 0], heading, 1)), elevation: rise });
    // One light for both lamps and the climb: a second costs a frame more than it shows.
    const partWay = polar(foot, heading, 0.8);
    context.addLight([partWay[0], 2.9, partWay[1]], { color: 0xffc987, candela: 15, behavior: steadyLight });
};

/**
 * A grand staircase standing by itself among the trees, carpeted and polished, its lamps lit and no house round it.
 * It goes up to a landing over the undergrowth, where there is an armchair, looking out.
 */
const stairInTheWoods: Archetype = {
    zone: 'forest',
    label: 'Stair in the woods',
    weight: 1.6,
    build: (context) => {
        const { random, size, placement } = context;
        const heading = (random.integer(0, 3) * Math.PI) / 2;
        const centre: Vec2 = [size / 2, size / 2];
        context.flatten(rectAround(centre, 5.4));
        const foot = polar(centre, heading, -4);
        const hub = polar(foot, heading, -1.4);
        const trails = layTrails(context, hub, 0.8);
        placement.reserve(rectAround(hub, 1.2));
        const { end } = addFlight(context, {
            start: foot,
            heading,
            width: stair.width,
            from: 0,
            to: stair.rise,
            tread: 0.29,
            material: 'grandParquet',
            sideMaterial: 'woodPanel',
            support: { kind: 'solid', base: 0 },
            left: banister,
            right: banister,
            finish: { form: 'runner', trim: 'velvet' },
        });
        landingAndNewels(context, foot, end, heading);
        sunThrough(context, polar(centre, heading, 1), 3, 0.5);
        scatterTrees(context, {
            attempts: 150,
            kinds: { broadleaf: 3, conifer: 1, birch: 1.4 },
            height: [9, 14],
            spacing: 0.45,
        });
        undergrowth(context, { ferns: random.integer(10, 22), deadwood: random.integer(0, 2) });
        markTrails(context, trails);
    },
};

export const stairInTheWoodsArchetypes = { stairInTheWoods } satisfies Record<string, Archetype>;
