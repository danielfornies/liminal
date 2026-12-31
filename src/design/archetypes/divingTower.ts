import type { ChunkContext } from '../../construction/ChunkContext';
import { addPool } from '../../construction/elements/pool';
import { addSkylight } from '../../construction/elements/structure';
import { yawTo } from '../../shared/geometry';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Archetype } from './archetype';
import { dreamFinishOf } from './dreamRecipes';
import { axisFrame, preferredAxis } from './recipes';

const height = 27;
const boards = { count: 11, first: 3.4, rise: 2 };

/**
 * The tower: one round white mast by the water, and boards standing out from it one above the next, each turned a
 * little further, so that together they climb like a stair nobody could take. Its ladder starts out of reach.
 */
const tower = (context: ChunkContext, foot: Vec2, heading: number): void => {
    const { mesh, random } = context;
    const [x, z] = foot;
    mesh.cylinder('plasticWhite', foot, 0.48, [0, height], { segments: 24, capped: false });
    mesh.cylinder('plasticWhite', foot, 0.75, [0, 0.18], { segments: 24 });
    context.addCircleCollider(foot, 0.76);
    const hand = random.pick([-1, 1]);
    const accent = random.pick(['paintRed', 'paintBlue', 'plasticYellow'] as const);
    for (let board = 0; board < boards.count; board++) {
        const level = boards.first + board * boards.rise;
        mesh.withFrame(
            { position: foot, turns: 0, pose: { yaw: heading + hand * board * 0.42 } },
            () => {
                mesh.box('plasticWhite', [-0.62, -0.16, 0], [0.62, 0, 3.1]);
                mesh.box(accent, [-0.3, 0, 0.5], [0.3, 0.05, 3.7]);
                mesh.torus('chrome', [0, 0.95, 0], 0.68, 0.025, { axis: 'y' });
                for (const side of [-0.58, 0.58]) {
                    mesh.tube('chrome', [side, 0.95, 0.4], [side, 0.95, 2.6], 0.025, 6);
                    for (const along of [0.9, 1.75, 2.6])
                        mesh.tube('chrome', [side, 0, along], [side, 0.95, along], 0.02, 5);
                }
            },
            level,
        );
    }
    const [rx, rz] = [Math.sin(heading + Math.PI) * 0.62, Math.cos(heading + Math.PI) * 0.62];
    const [sx, sz] = [rz * 0.35, -rx * 0.35];
    for (const side of [-1, 1])
        mesh.tube(
            'chrome',
            [x + rx + sx * side, 2.7, z + rz + sz * side],
            [x + rx + sx * side, height - 1.6, z + rz + sz * side],
            0.025,
            5,
        );
    for (let rung = 2.8; rung < height - 1.7; rung += 0.34)
        mesh.tube('chrome', [x + rx - sx, rung, z + rz - sz], [x + rx + sx, rung, z + rz + sz], 0.016, 4);
};

/**
 * The diving well: a white tiled shaft with a small deep pool at the bottom and a tower of boards winding up out of
 * it, one over the next, past any height a person would jump from, to a square of day.
 */
const divingWell: Archetype = {
    zone: 'poolrooms',
    label: 'Diving well',
    weight: 1.6,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size } = context;
        context.raiseCeiling(height);
        const frame = axisFrame(preferredAxis(context));
        const middle = size / 2;
        addPool(context, frame.rect([middle - 2.6, middle + 4], [middle - 3.4, middle + 3.4]), {
            depth: 3.4,
            copingWidth: 0.5,
            ladders: [{ side: frame.endSide, along: middle }],
            finish: dreamFinishOf(context),
        });
        const foot = frame.point(middle - 4.4, middle);
        const water = frame.point(middle, middle);
        context.placement.reserve(rectAround(foot, 0.9));
        context.mesh.withoutRefinement(() => tower(context, foot, yawTo(foot, water)));
        addSkylight(context, rectAround([middle, middle], 3), { mullionSpacing: 1.5 });
        // Light all the way up the well, so that its height can be read.
        for (const [level, candela] of [
            [5.5, 26],
            [13, 22],
            [21, 18],
        ])
            context.addLight([middle, level, middle], { color: 0xeaf6ff, candela, behavior: steadyLight, fill: true });
    },
};

export const divingWellArchetypes = { divingWell } satisfies Record<string, Archetype>;
