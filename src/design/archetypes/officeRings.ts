import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFacePoint } from '../../construction/edgeFrame';
import { addGlow } from '../../construction/elements/lighting';
import { polar } from '../../construction/elements/organic';
import { circlePoints } from '../../construction/elements/rotunda';
import { addCrtMonitor, addDesk, addOfficeChair } from '../../construction/props/officeProps';
import { edgeOpeningTop } from '../../construction/walls';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { claimClear } from './schoolKit';

const booth = { radius: 2, floor: 3.5, top: 6 };

/** The watcher's box on its stem: glass all round, a lit ceiling, a desk and a chair turned to the room, nobody in it. */
const watchersBox = (context: ChunkContext, centre: Vec2): void => {
    const { mesh, random } = context;
    const [x, z] = centre;
    const { radius, floor, top } = booth;
    mesh.lathe(
        'metalPaint',
        [x, 0, z],
        [
            [0.95, 0],
            [0.95, 0.12],
            [0.5, 0.3],
            [0.42, 2.2],
            [0.6, 2.7],
            [1.9, floor - 0.12],
            [2.06, floor - 0.08],
            [2.06, floor + 0.05],
            [0, floor + 0.05],
        ],
        24,
    );
    mesh.ring('officePanelling', centre, radius, [floor, floor + 0.75], 'outward');
    mesh.ring('officePanelling', centre, radius - 0.03, [floor, floor + 0.75], 'inward');
    mesh.torus('chrome', [x, floor + 0.76, z], radius - 0.01, 0.03);
    mesh.ring('glass', centre, radius - 0.01, [floor + 0.78, top - 0.1], 'outward');
    for (const [a, b] of circlePoints(centre, radius - 0.01, 12))
        mesh.tube('chrome', [a, floor + 0.7, b], [a, top - 0.05, b], 0.025, 6);
    mesh.lathe(
        'metalPaint',
        [x, 0, z],
        [
            [2.2, top - 0.1],
            [2.2, top + 0.1],
            [0.5, top + 0.35],
            [0.12, top + 0.6],
            [0.12, context.ceilingHeight],
        ],
        24,
    );
    addGlow(context, 'globe', { behavior: steadyLight, lightPosition: [x, top - 0.5, z], candela: 9 }, (slot) =>
        mesh.disc(slot, centre, [0, 0.8], top - 0.11, 'down'),
    );
    mesh.disc('metalPaint', centre, [0.8, 2.2], top - 0.1, 'down');
    const yaw = random.range(0, Math.PI * 2);
    const facing = (reach: number) => polar(centre, Math.PI / 2 - yaw, reach);
    const pose = { yaw };
    // The box's own furniture stands out of reach, so it neither stops nor seats anyone.
    context.outOfReach(() => {
        addDesk(
            context,
            { position: facing(0.75), turns: 0, elevation: floor + 0.05, pose: { yaw: yaw + Math.PI } },
            1.4,
        );
        addOfficeChair(context, { position: facing(-0.1), turns: 0, elevation: floor + 0.05, pose }, 'executive');
    });
    context.addCircleCollider(centre, 0.96);
};

/** Desks in rings about the box, every screen turned so that the box looks over the shoulder of whoever sat there. */
const ringsOfDesks = (context: ChunkContext, centre: Vec2): void => {
    const { random } = context;
    for (const [ring, radius] of [3, 4.9, 6.8].entries()) {
        const count = Math.floor((radius * Math.PI * 2) / 1.85);
        for (let desk = 0; desk < count; desk++) {
            const angle = ((desk + ring * 0.5) / count) * Math.PI * 2;
            const position = polar(centre, angle, radius);
            const offsets = position.map((value, axis) => Math.abs(value - centre[axis]));
            if (Math.min(...offsets) < 1.35) continue;

            const area = rectAround(position, 0.8);
            if (!context.isClear(area) || !context.clearOfStairs(area)) continue;

            // A desk's user sits at its +z: here on the side of the box.
            const yaw = Math.atan2(centre[0] - position[0], centre[1] - position[1]);
            addDesk(context, { position, turns: 0, pose: { yaw } }, 1.4, 0.7, { screen: true });
            addCrtMonitor(context, { position, turns: 0, pose: { yaw } }, random.chance(0.45));
            if (random.chance(0.9))
                addOfficeChair(
                    context,
                    {
                        position: polar(centre, angle, radius - 0.72),
                        turns: 0,
                        pose: { yaw: yaw + Math.PI + random.range(-0.5, 0.5) },
                    },
                    ring === 0 ? 'task' : 'visitor',
                );
        }
    }
};

/** Storey on storey of offices looking in through the walls: panes in a steel frame, a few still lit behind their blinds. */
const officesLookingIn = (context: ChunkContext, side: Side, from: number): void => {
    const { mesh, random, size, ceilingHeight } = context;
    const pitch = (size - 1.6) / 9;
    for (let sill = from; sill + 1.5 < ceilingHeight; sill += 2.3) {
        mesh.box('metalPaint', wallFacePoint(side, 0.7, sill - 0.14, 0), wallFacePoint(side, size - 0.7, sill, 0.14));
        mesh.box(
            'metalPaint',
            wallFacePoint(side, 0.7, sill + 1.4, 0),
            wallFacePoint(side, size - 0.7, sill + 1.5, 0.1),
        );
        for (let bay = 0; bay <= 9; bay++) {
            const at = 0.8 + bay * pitch;
            mesh.box(
                'metalPaint',
                wallFacePoint(side, at - 0.05, sill, 0),
                wallFacePoint(side, at + 0.05, sill + 1.4, 0.1),
            );
            if (bay === 9) break;

            const lit = random.chance(0.3);
            const pane = (low: number, high: number, depth: number): [Vec3, Vec3] => [
                wallFacePoint(side, at + 0.05, low, 0),
                wallFacePoint(side, at + pitch - 0.05, high, depth),
            ];
            mesh.box(lit ? 'litWindow' : 'screen', ...pane(sill, sill + 1.4, 0.02));
            const drop = random.pick([0, 0.25, 0.5, 0.9, 1.3]);
            if (drop) mesh.box('plasticBeige', ...pane(sill + 1.4 - drop, sill + 1.4, 0.05), ['top']);
        }
    }
};

/**
 * An office in rings: desks in circles round a glass box on a stem, whose empty chair looks down over every
 * shoulder, lamps hung in the same circles, and storeys of other offices looking in from above.
 */
const watchedOffice: Archetype = {
    zone: 'office',
    label: 'Office in rings',
    weight: 1.6,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, mesh } = context;
        context.raiseCeiling(10.4);
        const centre: Vec2 = [size / 2, size / 2];
        claimClear(context, rectAround(centre, 1), 0);
        const from = Math.max(3.4, ...sides.map((side) => edgeOpeningTop(context, side) + 0.6));
        for (const side of sides) officesLookingIn(context, side, from);
        // So many desks at once: none of them is drawn finer than the plain make.
        mesh.withoutRefinement(() => {
            watchersBox(context, centre);
            ringsOfDesks(context, centre);
        });
        for (const [radius, height] of [
            [3.9, 4.2],
            [6.1, 5.2],
        ]) {
            addGlow(context, 'stripLight', {}, (slot) =>
                mesh.disc(slot, centre, [radius - 0.05, radius + 0.05], height, 'down'),
            );
            mesh.ring('metalPaint', centre, radius + 0.08, [height - 0.02, height + 0.1], 'outward');
            mesh.ring('metalPaint', centre, radius - 0.08, [height - 0.02, height + 0.1], 'inward');
            for (let wire = 0; wire < 8; wire++) {
                const [a, b] = polar(centre, (wire / 8) * Math.PI * 2 + 0.2, radius);
                mesh.tube('metalDark', [a, height + 0.1, b], [a, context.ceilingHeight, b], 0.008, 3);
            }
            for (let lamp = 0; lamp < 4; lamp++) {
                const [a, b] = polar(centre, ((lamp + (radius > 5 ? 0.5 : 0)) / 4) * Math.PI * 2, radius);
                context.addLight([a, height - 0.2, b], { color: 0xfff1d8, candela: 9, behavior: steadyLight });
            }
        }
    },
};

export const officeRingArchetypes = { watchedOffice } satisfies Record<string, Archetype>;
