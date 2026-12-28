import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../../construction/edgeFrame';
import { polar } from '../../construction/elements/organic';
import { addRoomNumber } from '../../construction/elements/roomNumbers';
import { addArmchair, addChandelier, addLampTable, addUrn } from '../../construction/props/grandProps';
import { addPlant } from '../../construction/props/spaProps';
import { edgeOpeningTop } from '../../construction/walls';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { claimClear } from './schoolKit';

const storey = 3.05;
const wellHeight = 25;
/** How far a gallery stands out from the wall. */
const ledge = 0.95;

/** A guest-room door up on the wall, its number in brass and a globe beside it; the odd one stands open on a lit room. */
const upperDoor = (context: ChunkContext, side: Side, at: number, floor: number, fine: boolean): void => {
    const { mesh, random } = context;
    const box = (material: Parameters<typeof mesh.box>[0], along: Vec2, heights: Vec2, depth: Vec2) =>
        mesh.box(
            material,
            wallFacePoint(side, at + along[0], floor + heights[0], depth[0]),
            wallFacePoint(side, at + along[1], floor + heights[1], depth[1]),
            // The face against the wall is never seen, nor, from far below, the tops.
            fine ? [side] : [side, 'top'],
        );
    if (random.chance(0.14)) box('lampWindow', [-0.47, 0.47], [0, 2.1], [0, 0.03]);
    else box('woodPanel', [-0.47, 0.47], [0, 2.1], [0, 0.03]);
    if (!fine) box('doorFrame', [-0.58, 0.58], [0, 2.26], [0, 0.015]);
    else {
        box('doorFrame', [-0.58, -0.47], [0, 2.1], [0, 0.07]);
        box('doorFrame', [0.47, 0.58], [0, 2.1], [0, 0.07]);
        box('doorFrame', [-0.58, 0.58], [2.1, 2.26], [0, 0.09]);
        addRoomNumber(
            context,
            { centre: wallFacePoint(side, at, floor + 1.6, 0.03), normal: wallFaceNormal(side) },
            {
                axis: side === 'n' || side === 's' ? 'x' : 'z',
                along: at,
                isOdd: side === 'n' || side === 'w',
                elevation: floor,
            },
        );
        box('doorFrame', [-0.32, 0.32], [0.2, 0.85], [0.03, 0.045]);
        box('doorFrame', [-0.32, 0.32], [1.05, 1.42], [0.03, 0.045]);
        box('brass', [0.34, 0.42], [0.98, 1.06], [0.03, 0.1]);
        box('brass', [0.78, 0.84], [1.62, 1.78], [0, 0.12]);
    }
    mesh.sphere('globe', wallFacePoint(side, at + 0.81, floor + 1.88, 0.13), 0.09, fine ? 8 : 4);
};

/** One storey's gallery along one wall: a narrow floor on brackets, a brass rail, and the doors that open onto it. */
const upperGallery = (context: ChunkContext, side: Side, floor: number, fine: boolean): void => {
    const { mesh, size } = context;
    const [from, to] = [0.16, size - 0.16];
    const strip = (material: Parameters<typeof mesh.box>[0], heights: Vec2, depth: Vec2) =>
        mesh.box(
            material,
            wallFacePoint(side, from, floor + heights[0], depth[0]),
            wallFacePoint(side, to, floor + heights[1], depth[1]),
        );
    strip('woodPanel', [-0.22, 0], [0, ledge]);
    strip('gold', [-0.16, -0.1], [ledge, ledge + 0.02]);
    strip('brass', [0.96, 1.01], [ledge - 0.08, ledge - 0.02]);
    if (fine) strip('brass', [0.1, 0.13], [ledge - 0.07, ledge - 0.03]);
    const posts = fine ? 40 : 8;
    for (let post = 0; post <= posts; post++) {
        const at = from + ledge + ((to - from - 2 * ledge) * post) / posts;
        const half = post % 8 === 0 || !fine ? 0.025 : 0.009;
        mesh.box(
            'brass',
            wallFacePoint(side, at - half, floor, ledge - 0.05 - half),
            wallFacePoint(side, at + half, floor + 0.96, ledge - 0.05 + half),
            ['top', 'bottom'],
        );
    }
    for (let door = 0; door < 5; door++) upperDoor(context, side, 2.1 + door * 2.95, floor, fine);
};

/** The lift's cage up the middle of the well, its gate shut, and its lit car stopped between floors far overhead. */
const liftCage = (context: ChunkContext, centre: Vec2, floors: readonly number[]): void => {
    const { mesh, random, ceilingHeight } = context;
    const [x, z] = centre;
    const half = 1.05;
    for (const a of [-half, half])
        for (const b of [-half, half])
            mesh.box(
                'brass',
                [x + a - 0.05, 0, z + b - 0.05],
                [x + a + 0.05, ceilingHeight, z + b + 0.05],
                ['top', 'bottom'],
            );
    const hoop = (y: number, thick: number) => {
        for (const sign of [-half, half]) {
            mesh.box('brass', [x - half, y, z + sign - 0.03], [x + half, y + thick, z + sign + 0.03], ['e', 'w']);
            mesh.box('brass', [x + sign - 0.03, y, z - half], [x + sign + 0.03, y + thick, z + half], ['n', 's']);
        }
    };
    for (const floor of [0, ...floors]) {
        hoop(floor + 0.02, 0.14);
        hoop(floor + 1.05, 0.05);
        hoop(floor + 2.2, 0.08);
    }
    for (let bar = 1; bar < 12; bar++) {
        const at = -half + (bar / 12) * 2 * half;
        for (const sign of [-half, half]) {
            mesh.box(
                'brass',
                [x + at - 0.008, 0, z + sign - 0.008],
                [x + at + 0.008, 6.5, z + sign + 0.008],
                ['top', 'bottom'],
            );
            mesh.box(
                'brass',
                [x + sign - 0.008, 0, z + at - 0.008],
                [x + sign + 0.008, 6.5, z + at + 0.008],
                ['top', 'bottom'],
            );
        }
    }
    const car = random.range(11, 17);
    mesh.box('woodPanel', [x - 0.9, car, z - 0.9], [x + 0.9, car + 0.9, z + 0.9]);
    mesh.box('lampWindow', [x - 0.86, car + 0.9, z - 0.86], [x + 0.86, car + 2.1, z + 0.86], ['top', 'bottom']);
    mesh.box('gold', [x - 0.95, car + 2.1, z - 0.95], [x + 0.95, car + 2.3, z + 0.95]);
    for (const cable of [-0.12, 0.12])
        mesh.tube('metalDark', [x + cable, car + 2.3, z], [x + cable, ceilingHeight, z], 0.015, 4);
    context.addBoxCollider(rectAround(centre, half + 0.05));
};

/**
 * The hotel's well: a small lobby at the foot of storey on storey of galleries, every one with the same numbered
 * doors, rising past the chandeliers until the lamps are only specks, and a caged lift that stopped on the way up.
 */
const wellOfDoors: Archetype = {
    zone: 'hotel',
    label: 'Well of doors',
    weight: 1.5,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, random, mesh } = context;
        context.raiseCeiling(wellHeight);
        const centre: Vec2 = [size / 2, size / 2];
        const first = Math.max(3.5, ...sides.map((side) => edgeOpeningTop(context, side) + 0.5));
        const floors: number[] = [];
        for (let floor = first; floor + storey < wellHeight; floor += storey) floors.push(floor);
        mesh.withoutRefinement(() => {
            for (const [index, floor] of floors.entries())
                for (const side of sides) upperGallery(context, side, floor, index < 2);
        });
        claimClear(context, rectAround(centre, 1.3), 0);
        liftCage(context, centre, floors);
        for (const [quarter, bottom] of random.shuffle([5.2, 11]).entries()) {
            const position = polar(centre, Math.PI / 4 + quarter * Math.PI, 4);
            mesh.withoutRefinement(() => addChandelier(context, position, bottom, 0.68));
        }
        context.addLight([centre[0], 9, centre[1] + 3], {
            color: 0xffd9a0,
            candela: 26,
            behavior: steadyLight,
            fill: true,
        });
        for (let quarter = 0; quarter < 4; quarter++) {
            const angle = Math.PI / 4 + (quarter * Math.PI) / 2;
            const table = polar(centre, angle, 5);
            if (claimClear(context, rectAround(table, 0.45), 0.1)) addLampTable(context, { position: table, turns: 0 });
            for (const swing of [-0.28, 0.28]) {
                const position = polar(centre, angle + swing, 5);
                if (!claimClear(context, rectAround(position, 0.45), 0.1)) continue;

                const yaw = Math.atan2(centre[0] - position[0], centre[1] - position[1]);
                addArmchair(context, { position, turns: 0, pose: { yaw } });
            }
            const corner = polar(centre, angle, 9.3);
            if (!claimClear(context, rectAround(corner, 0.45), 0.1)) continue;

            if (random.chance(0.5)) addPlant(context, { position: corner, turns: 0 }, 1.9);
            else addUrn(context, { position: corner, turns: 0 }, 1.6);
        }
    },
};

export const hotelWellArchetypes = { wellOfDoors } satisfies Record<string, Archetype>;
