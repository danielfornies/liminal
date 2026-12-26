import { addGabledRoof } from '../../construction/elements/farmBuildings';
import { type Landform, shapeGround } from '../../construction/elements/relief';
import { addGrassTuft } from '../../construction/props/groundCover';
import { smoothstep } from '../../shared/math';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { bankLift } from '../groundBanks';
import type { Archetype } from './archetype';
import { layTrails, nearMiddle } from './recipes';

/** The swamp where it is not all mud and dead trees: a stand of reeds, the one dry place in it, and a roof. */

/**
 * The reeds, in metres: how far apart their clumps stand, how tall, how broad for that, how deep in the mud they root,
 * and how far off the water they thin out, where others hide them.
 */
const reeds = { spacing: 0.56, height: [2.1, 2.9], breadth: 0.42, root: 0.3, front: 1.1 } as const;

/** A bed of dead reeds taller than anyone, and lanes of black water through it. Nothing to see but the next bend. */
const reedBed: Archetype = {
    zone: 'swamp',
    label: 'The reeds',
    weight: 2,
    holdsOddities: false,
    build: (context) => {
        const { random, size, placement } = context;
        const { worldSeed, coordinates, ground } = context.info;
        layTrails(context, nearMiddle(context, 3), 0.75, 0.4, true);
        for (let x = reeds.spacing / 2; x < size; x += reeds.spacing)
            for (let z = reeds.spacing / 2; z < size; z += reeds.spacing) {
                const point: Vec2 = [x + random.range(-0.2, 0.2), z + random.range(-0.2, 0.2)];
                const isDry = (reach: number) =>
                    placement.isFree(rectAround(point, reach), { borderMargin: 0, ignoreOpenEdges: true });
                if (!isDry(0.1)) continue;

                // Reeds want their feet wet: they grow short up a bank.
                const [worldX, worldZ] = [coordinates.x * size + point[0], coordinates.z * size + point[1]];
                const up = bankLift(worldSeed, ground?.banks ?? [], [worldX, worldZ]);
                const height = random.range(...reeds.height) * (1 - 0.7 * smoothstep(0.2, 1, up));
                addGrassTuft(context, random, point, height, 'reedTuft', {
                    cards: isDry(reeds.front) ? 1 : 2,
                    width: height * reeds.breadth,
                    raised: -reeds.root,
                });
            }
    },
};

/** The dry place: how far it is to its shore, how high it stands over the mud, and how far up the mud on it has dried. */
const knoll = { radius: 6.6, height: 1.9, dry: 4.3 } as const;

/** The one dry place in the swamp: a low back of cracked earth and dead grass, with nothing at all on it. */
const dryPlace: Archetype = {
    zone: 'swamp',
    label: 'The dry place',
    weight: 1,
    holdsOddities: false,
    build: (context) => {
        const { random } = context;
        const center = nearMiddle(context, 0.8);
        const rise: Landform = ([x, z]) =>
            knoll.height * (1 - smoothstep(1.5, knoll.radius, Math.hypot(x - center[0], z - center[1])));
        shapeGround(context, [rise], [0.2, 1.4]);
        const shore = Array.from({ length: 24 }, (_, step): Vec2 => {
            const angle = (step / 24) * Math.PI * 2;
            const out = knoll.dry * random.range(0.86, 1.1);
            return [center[0] + Math.cos(angle) * out, center[1] + Math.sin(angle) * out];
        });
        context.bareGround({ soil: 'driedMud', outline: shore });
        for (let tuft = 0; tuft < 170; tuft++) {
            const angle = random.range(0, Math.PI * 2);
            // Thickest along its shore, so that the dried ground frays out into the wet.
            const out = knoll.dry * (tuft % 2 ? random.range(0.88, 1.16) : Math.sqrt(random.range(0.06, 1)));
            const point: Vec2 = [center[0] + Math.cos(angle) * out, center[1] + Math.sin(angle) * out];
            addGrassTuft(context, random, point, random.range(0.3, 0.7), 'reedTuft', { raised: -0.06 });
        }
        context.addSight(center, 1.5, 'tender');
    },
};

/** What still shows of the house, in metres: half its length and depth, its eaves in the mud, its ridge, and its chimney. */
const roof = { half: 4.2, deep: 2.9, eaves: -0.35, ridge: 2.5, stack: 0.38 } as const;

/** A farmhouse the swamp has had down to the eaves. In what was a window under its roof there is still a light. */
const sunkHouse: Archetype = {
    zone: 'swamp',
    label: 'The house under the mud',
    weight: 0.7,
    holdsOddities: false,
    build: (context) => {
        const { random, mesh, placement } = context;
        const center = nearMiddle(context, 0.6);
        const yaw = random.range(0, Math.PI * 2);
        placement.reserve(rectAround(center, roof.half * 0.86));
        layTrails(context, [center[0] + Math.sin(yaw) * 5.2, center[1] + Math.cos(yaw) * 5.2], 0.8);
        // It went down at one end first.
        const pose = { yaw, roll: random.pick([-1, 1]) * random.range(0.07, 0.12), pitch: random.range(-0.04, 0.04) };
        context.withFrame({ position: center, turns: 0, pose, decay: 'whole' }, () => {
            const { half, deep, eaves, ridge, stack } = roof;
            addGabledRoof(context, { half, deep, eaves, ridge }, 'slate', 0);
            for (const side of [-1, 1]) {
                const x = side * (half - 0.35);
                const gable: Vec2[] = [
                    [-deep, eaves - 1],
                    [deep, eaves - 1],
                    [deep, eaves],
                    [0, ridge],
                    [-deep, eaves],
                ];
                mesh.extrudeSide('mossStone', gable, side < 0 ? [x, x + 0.25] : [x - 0.25, x]);
            }
            mesh.box('fieldBrick', [half - 1.5, ridge - 0.6, -stack], [half - 1.5 + stack * 2, ridge + 1.05, stack]);
            const window = -half + 0.35;
            mesh.box('deadwood', [window - 0.05, 0.72, -0.4], [window, 1.5, 0.4]);
            mesh.box('bulbWarm', [window - 0.06, 0.79, -0.33], [window - 0.05, 1.43, 0.33]);
            mesh.box('deadwood', [window - 0.08, 0.76, -0.02], [window - 0.05, 1.46, 0.02]);
            mesh.box('deadwood', [window - 0.08, 1.09, -0.36], [window - 0.05, 1.13, 0.36]);
            context.addLight([window - 0.7, 1.1, 0], { color: 0xffc27a, candela: 5, behavior: { kind: 'fire' } });
            context.addSegmentCollider([-half + 1.6, 0], [half - 1.6, 0], deep * 0.86);
        });
        context.addSight(center, 3, 'dreadful');
    },
};

export const swampWildArchetypes = { reedBed, dryPlace, sunkHouse } satisfies Record<string, Archetype>;
