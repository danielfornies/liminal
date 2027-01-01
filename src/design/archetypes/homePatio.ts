import type { ChunkContext } from '../../construction/ChunkContext';
import { addClayPot, addPottedOlive, addTerraceBench } from '../../construction/props/conventProps';
import { middleOfSpan } from '../../shared/math';
import { expandRect } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { worldConfig } from '../worldConfig';
import type { AxisFrame } from './recipes';

/**
 * The patio before the front door of a home on a street (`design/homeWindows.ts`): a few metres of clay tiles in the sun between
 * the house and its garden wall, a bench under the window, an olive in a pot, and the gate.
 */

/** How far the patio reaches along the house, either side of the middle of the door. */
export const patioReach = 3.3;

/** Where a patio lies: the `door` along its street, the garden `wall` across it, and which way the street lies from the house. */
type PatioPlace = { door: Vec2; wall: number; towards: 1 | -1 };

/** Lays the patio in the strip between the wall of the house and that of the garden, whose own gate lets into it. */
export const layPatio = (context: ChunkContext, frame: AxisFrame, { door, wall, towards }: PatioPlace): void => {
    const { mesh, size } = context;
    const middle = middleOfSpan(door);
    const house = towards === 1 ? worldConfig.wallHalfThickness : size - worldConfig.wallHalfThickness;
    /** A point so far along the house from the middle of the door, and so far out from its wall. */
    const at = (along: number, out: number): Vec2 => frame.point(middle + along, house + towards * out);
    const deep = Math.abs(wall - house);
    const strip: Vec2 = [Math.min(house, wall), Math.max(house, wall)];
    const along: Vec2 = [middle - patioReach, middle + patioReach];

    mesh.level('terracotta', frame.rect(along, strip), 0.012);
    mesh.box('fabricDark', atHeight(at(-0.42, 0.12), 0.012), atHeight(at(0.42, 0.62), 0.03), ['bottom']);
    const facing = frame.facingAcross(towards);
    addTerraceBench(context, { position: at(-2.15, 0.52), turns: facing, elevation: 0.012 }, 1.5);
    addPottedOlive(context, { position: at(2.55, deep - 0.75), turns: 0, elevation: 0.012 }, 2.3);
    addClayPot(context, { position: at(1.25, 0.42), turns: 0, elevation: 0.012 }, { leaves: 'azalea', size: 0.24 });
    addClayPot(context, { position: at(1.78, 0.36), turns: 0, elevation: 0.012 }, { size: 0.19, tall: 0.34 });
    addClayPot(context, { position: at(-2.9, deep - 0.5), turns: 0, elevation: 0.012 }, { size: 0.27, tall: 0.6 });
    // Nothing else is stood on it, and nothing grows through its tiles.
    const patio = expandRect(frame.rect(along, strip), 0.1);
    context.keptClear.push(patio);
    context.placement.reserve(patio);
};

const atHeight = ([x, z]: Vec2, height: number): Vec3 => [x, height, z];
