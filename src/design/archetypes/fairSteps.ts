import type { ChunkContext } from '../../construction/ChunkContext';
import type { RaisedOpening } from '../../construction/elements/levels';
import { addGlow } from '../../construction/elements/lighting';
import { addSlide } from '../../construction/elements/slides';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2, Vec3 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { solidForms, stairLookFor } from '../stairLooks';
import type { Archetype } from './archetype';
import { raisedCeiling } from './levels';
import { type FlightGround, headDepth, layHead, layOnlyFlight, laySteps } from './straightFlight';

/** The steps up the middle, a slide's wall, how far the foot of a slide hangs over the floor, and how far apart the bulbs are. */
const lane = { steps: 2, wall: 0.08, foot: 0.22, bulbs: 0.55 } as const;

const laneColours = ['fairRed', 'fairCream', 'fairTeal', 'fairYellow'] as const satisfies readonly MaterialKey[];

/** Two slides down either side of the steps, each its own colour, with boards under the outermost and bulbs along its rim. */
const laySlides = (context: ChunkContext, { level }: RaisedOpening, ground: FlightGround): void => {
    const { mesh } = context;
    const { frame, middle, width, run } = ground;
    const wide = (width - lane.steps) / 4;
    const at = (across: number, depth: number, y: number): Vec3 => {
        const [x, z] = frame.point(across, depth);
        return [x, y, z];
    };
    for (const [index, slot] of [-2, -1, 1, 2].entries()) {
        const side = Math.sign(slot);
        addSlide(context, {
            top: frame.point(middle + side * (lane.steps / 2 + (Math.abs(slot) - 0.5) * wide), headDepth),
            heading: frame.heading,
            length: run,
            from: level,
            to: lane.foot,
            width: wide - lane.wall * 2,
            material: laneColours[index],
            sideMaterial: 'fairCream',
        });
    }
    for (const side of [-1, 1]) {
        const edge = middle + side * (width / 2);
        const out = frame.point(edge + side, 0);
        const back = frame.point(edge, 0);
        const boards: [Vec3, Vec3, Vec3] = [
            at(edge - side * 0.02, headDepth, 0),
            at(edge - side * 0.02, headDepth, level - 0.1),
            at(edge - side * 0.02, headDepth + run, 0.02),
        ];
        mesh.triangle('fairCanvasRed', boards, [out[0] - back[0], 0, out[1] - back[1]]);
        addGlow(context, 'fairSignAmber', { behavior: steadyLight }, (slot) => {
            for (let depth = lane.bulbs / 2; depth < run; depth += lane.bulbs) {
                const y = level + ((lane.foot - level) * depth) / run + 0.48;
                mesh.sphere(slot, at(edge - side * 0.04, headDepth + depth, y), 0.032, 6);
            }
        });
    }
};

/**
 * The way up is a flight of steps, and the way down is any of the four slides beside it. The bulbs are still on, and there is
 * nobody waiting.
 */
export const slideSteps: Archetype = {
    zone: 'fairHall',
    label: 'Steps up, slides down',
    weight: 0,
    connector: 2.6,
    takesStairs: false,
    build: (context) => {
        const flight = layOnlyFlight(context, [7.6, 6.8, 6]);
        if (!flight) return;

        const { opening, ground } = flight;
        const { frame, middle, width, run } = ground;
        context.raiseCeiling(raisedCeiling(context, 3.2));
        const { finish, guard } = stairLookFor(context, { allowed: solidForms });
        const open: Vec2 = [middle - width / 2, middle + width / 2];
        layHead(context, opening, ground, { stone: 'floorboards', guard, open });
        const look = { material: 'floorboards', finish, guard } as const;
        laySteps(context, opening, { ...ground, width: lane.steps }, { stone: 'floorboards', look });
        laySlides(context, opening, ground);
        for (const share of [0.12, 0.55, 1]) {
            const [x, z] = frame.point(middle, headDepth + run * (1 - share));
            context.addLight([x, opening.level * share + 2.3, z], {
                color: 0xffc98a,
                candela: 30,
                behavior: steadyLight,
            });
        }
        context.addSight(frame.point(middle, headDepth + run / 2), 3, 'nostalgic');
    },
};
