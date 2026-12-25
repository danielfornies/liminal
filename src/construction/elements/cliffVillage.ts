import type { MaterialKey } from '../../materials/materialCatalog';
import type { PropPlacement, Rect, Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { addLadder } from '../props/rockProps';

/** The ground a village takes: across its front, back into the cliff and up to the top of its tower. */
export const villageSize = { width: 6.6, depth: 3.4, height: 7.2 } as const;

/** One house of the village: where it stands and how high its roof is. */
type House = Rect & { height: number };

const half = villageSize.width / 2;

/** The houses on the ground, the middle one left out: that one is open (`openHouse`). */
const lowerHouses: readonly House[] = [
    { x0: -half, x1: -1.1, z0: -1.7, z1: 0, height: 2.5 },
    { x0: 1.1, x1: half, z0: -1.7, z1: -0.1, height: 2.2 },
];
const openHouse: House = { x0: -1.1, x1: 1.1, z0: -1.7, z1: -0.3, height: 2.9 };
/** The houses behind, built up from the roofs of the first, and the tower at their end. */
const upperHouses: readonly House[] = [
    { x0: -half, x1: -0.7, z0: -villageSize.depth, z1: -1.7, height: 5 },
    { x0: -0.7, x1: 1.5, z0: -villageSize.depth, z1: -1.7, height: 4.5 },
    { x0: 1.5, x1: half, z0: -villageSize.depth, z1: -1.55, height: villageSize.height },
];

/** A doorway wide at the shoulders and narrow at the feet, as the cliff houses have them, onto the dark. */
const addShoulderedDoor = ({ mesh }: ChunkContext, x: number, foot: number, z: number): void => {
    mesh.box('darkPaint', [x - 0.24, foot, z], [x + 0.24, foot + 0.6, z + 0.012], ['n']);
    mesh.box('darkPaint', [x - 0.4, foot + 0.6, z], [x + 0.4, foot + 1.25, z + 0.012], ['n']);
};

/** The ends of the roof beams, standing out of a house's front under its parapet. */
const addBeamEnds = (context: ChunkContext, { x0, x1, z1, height }: House): void =>
    context.withDetail('villageBeams', () => {
        for (let x = x0 + 0.35; x < x1 - 0.2; x += 0.55)
            context.mesh.box('plankOld', [x, height - 0.42, z1], [x + 0.11, height - 0.31, z1 + 0.32], ['n']);
    });

/** The one house anyone can go into: a bare room as deep as a cupboard, behind a door in its front. */
const addOpenHouse = (context: ChunkContext, wall: MaterialKey, floor: MaterialKey): void => {
    const { mesh } = context;
    const { x0, x1, z0, z1, height } = openHouse;
    const [door, lintel, thick] = [0.5, 2.1, 0.22];
    for (const [a, b] of [
        [x0, -door],
        [door, x1],
    ]) {
        mesh.box(wall, [a, -0.6, z1 - thick], [b, height, z1], ['bottom']);
        context.addBoxCollider({ x0: a, z0: z1 - thick, x1: b, z1 });
    }
    mesh.box(wall, [-door, lintel, z1 - thick], [door, height, z1]);
    mesh.box(wall, [x0, height - 0.3, z0], [x1, height, z1 - thick]);
    mesh.level(floor, { x0, z0, x1, z1: z1 + 0.3 }, 0.02);
};

/**
 * A village under a cliff, built as the people of Mesa Verde built theirs: small houses of mud and stone on one another's
 * roofs, ladders between them, a tower at the end. The front faces +z from z 0. Every window is dark but one.
 */
export const addCliffVillage = (
    context: ChunkContext,
    placement: PropPlacement,
    { wall, floor }: { wall: MaterialKey; floor: MaterialKey },
): void =>
    context.withFrame({ ...placement, decay: 'whole' }, () => {
        const { mesh, random } = context;
        for (const house of [...lowerHouses, ...upperHouses]) {
            mesh.box(wall, [house.x0, -0.6, house.z0], [house.x1, house.height, house.z1], ['bottom', 'n']);
            context.addBoxCollider({ x0: house.x0, z0: house.z0, x1: house.x1, z1: house.z1 });
            addBeamEnds(context, house);
        }
        addOpenHouse(context, wall, floor);
        addBeamEnds(context, openHouse);

        addShoulderedDoor(context, -2.55, 0.4, lowerHouses[0].z1);
        addShoulderedDoor(context, 2.3, 0.3, lowerHouses[1].z1);
        addShoulderedDoor(context, -1.6, 2.75, upperHouses[0].z1);
        const windows: Vec2[] = [
            [-2.8, 3.7],
            [0.1, 3.6],
            [0.9, 3.6],
            [2.4, 3.3],
            [2.4, 4.7],
            [2.4, 6.1],
        ];
        const lit = random.integer(0, windows.length - 1);
        windows.forEach(([x, y], index) => {
            const z = x > 1.5 ? upperHouses[2].z1 : upperHouses[0].z1;
            const material = index === lit ? 'litWindow' : 'darkPaint';
            mesh.box(material, [x - 0.15, y, z], [x + 0.15, y + 0.36, z + 0.012], ['n']);
        });
        addLadder(context, { position: [-1.5, 0.32], turns: 0 }, 3.1);
        addLadder(context, { position: [0.5, -1.05], turns: 0, elevation: openHouse.height }, 2.2);
    });
