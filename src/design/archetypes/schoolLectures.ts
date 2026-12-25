import type { ChunkContext } from '../../construction/ChunkContext';
import { addTabletChair } from '../../construction/props/lectureProps';
import { addLectern } from '../../construction/props/salonProps';
import { addClassroomBoard, addProjectionScreen } from '../../construction/props/schoolProps';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { sides } from '../../types/world';
import type { Archetype } from './archetype';
import { type AxisFrame, axisFrameTowards, twinsIn } from './recipes';
import { claimClear, hangOnWall } from './schoolKit';

/** The projector left running over the top row: its housing on two rods, its lens alight, and what the screen gives back to the room. */
const projectOnto = (context: ChunkContext, frame: AxisFrame): void => {
    const { mesh, size } = context;
    const [x, z] = frame.point(size - 2.2, size / 2);
    mesh.box('metalDark', [x - 0.3, 5.2, z - 0.3], [x + 0.3, 5.5, z + 0.3]);
    for (const side of [-0.2, 0.2])
        mesh.tube('metalDark', [x + side, 5.5, z + side], [x + side, context.ceilingHeight, z + side], 0.012, 4);
    const [lensX, lensZ] = frame.point(size - 2.52, size / 2);
    mesh.box('backlitMilk', [lensX - 0.07, 5.28, lensZ - 0.07], [lensX + 0.07, 5.42, lensZ + 0.07]);
    const [screenX, screenZ] = frame.point(0.9, size / 2);
    context.addLight([screenX, 2.6, screenZ], { color: 0xeaf2ff, candela: 13, behavior: steadyLight });
    const [backX, backZ] = frame.point(4.5, size / 2);
    context.addLight([backX, 3.6, backZ], { color: 0xdfeaff, candela: 7, behavior: steadyLight, fill: true });
};

/**
 * A large raked lecture theatre: straight rows of tablet-arm chairs on stepped tiers rising from the lecturer's
 * floor to the back wall, every one the same red, a step to every row down two aisles with a lit nosing, and a wall of
 * timber panelling behind the top row. The house lights are down. A projector over the top row has been left running, with
 * nothing in it, and the white of its screen is the light of the room.
 */
const lectureTheatre: Archetype = {
    zone: 'school',
    label: 'Lecture theatre',
    weight: 1.6,
    takesStairs: false,
    build: (context) => {
        const { random, size, mesh } = context;
        const alike = twinsIn(context, 0.6);
        context.raiseCeiling(6.8);
        const frame = axisFrameTowards(random.pick(sides));
        const [floorDepth, pitch, rise, rows] = [3.4, 0.96, 0.24, 11];
        const [left, right] = [2.4, size - 2.4];
        // Side aisles at floor level, and a walkway behind the top row, join every door of the room; the
        // rows themselves are reached by the steps of the two aisles between the blocks of seats.
        const aisles: Vec2[] = [
            [5.2, 6.2],
            [9.8, 10.8],
        ];
        context.placement.reserve(frame.rect([floorDepth, size - 1.5], [left, right]));
        for (let row = 0; row < rows; row++) {
            const [from, to] = [floorDepth + row * pitch, floorDepth + (row + 1) * pitch];
            const height = (row + 1) * rise;
            const tier = frame.rect([from, to], [left, right]);
            mesh.box('schoolTerrazzo', [tier.x0, 0, tier.z0], [tier.x1, height, tier.z1], ['bottom']);
            context.addFloorRegion(tier, height);
            for (const [a, b] of aisles) {
                const nosing = frame.rect([from, from + 0.04], [a + 0.1, b - 0.1]);
                mesh.box('ledAmber', [nosing.x0, height, nosing.z0], [nosing.x1, height + 0.012, nosing.z1]);
            }
            for (let seat = 0; seat < 20; seat++) {
                const across = left + 0.35 + seat * 0.575;
                if (across > right - 0.3 || aisles.some(([a, b]) => across > a - 0.25 && across < b + 0.25)) continue;
                const chair = { position: frame.point(from + 0.6, across), turns: frame.facingAlong(-1) };
                alike(() => addTabletChair(context, { ...chair, elevation: height }, 'velvet'));
            }
        }
        const back = frame.rect([size - 0.15, size], [0.2, size - 0.2]);
        mesh.box('woodPanel', [back.x0, 0, back.z0], [back.x1, 2.8, back.z1]);
        for (const offset of [-5.4, 5.4]) {
            const board = hangOnWall(context, frame.startSide, size / 2 + offset, 3.2, [0.9, 1.95]);
            if (board) addClassroomBoard(context, board, 3.2, random.chance(0.5) ? 'chalk' : 'white');
        }
        const screen = hangOnWall(context, frame.startSide, size / 2, 5.2, [1.6, 4.9]);
        if (screen) addProjectionScreen(context, screen, 5, 'backlitMilk');
        projectOnto(context, frame);
        const lectern = frame.point(1.7, size / 2 - 3.2);
        if (claimClear(context, rectAround(lectern, 0.5), 0.1))
            addLectern(context, { position: lectern, turns: frame.facingAlong(1) });
    },
};

export const schoolLectureArchetypes = { lectureTheatre } satisfies Record<string, Archetype>;
