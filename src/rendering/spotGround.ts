import type { Vector4 } from 'three';
import { lustreMargin, poolThrow, windowReach } from '../materials/nodes/spots';
import { spotGround } from '../materials/sharedUniforms';

/** What each kind of spot is to the shader, in the last place of its light's vector (`nodes/spots.ts`). */
export const spotKinds = { shaft: 0, cone: 1, pool: 2, fan: 3, flood: 4, window: 5, lava: 6, lustre: 7 } as const;

/** A spot as the shader reads it: see `SpotLights`. */
export type PackedSpot = { first: Vector4; second: Vector4; light: Vector4; fourth: Vector4 };

/**
 * Where a spot's light may fall, seen from above: nowhere farther than `reach` from the rect `[x0, z0, x1, z1]`, and
 * within `cellReach` of a point only where `reaches` says so, however high or low there.
 */
type Footprint = {
    rect: [number, number, number, number];
    reach: number;
    reaches: (x: number, z: number) => boolean;
};

/** How far a square's corners lie from its middle, in metres, and a little more, so rounding never leaves a spot out. */
const cellReach = (spotGround.cellMeters / 2) * Math.SQRT2 + 0.1;

/** Within `reach` of the rect `[x0, z0, x1, z1]`. */
const nearRect = (rect: Footprint['rect'], reach: number): Footprint => {
    const [x0, z0, x1, z1] = rect;
    const reaches = (x: number, z: number) =>
        Math.hypot(Math.max(x0 - x, x - x1, 0), Math.max(z0 - z, z - z1, 0)) <= reach + cellReach;
    return { rect, reach, reaches };
};

/**
 * Within `reach` of `apex`, on the side it is aimed at along the unit `axis`; and, where nothing spills past the beam,
 * within a cone of slope `slope` round it.
 */
const withinBeam = (
    [apexX, apexZ]: [number, number],
    axis: Vector4,
    reach: number,
    slope: number | undefined,
): Footprint => {
    const level = Math.hypot(axis.x, axis.z);
    const climbs = Math.abs(axis.y);
    const least = slope === undefined ? 0 : 1 / Math.hypot(1, slope) - 1e-3;
    const reaches = (x: number, z: number): boolean => {
        const [dx, dz] = [x - apexX, z - apexZ];
        const distance = Math.hypot(dx, dz);
        const nearest = distance - cellReach;
        if (nearest <= 0) return true;

        if (nearest > reach) return false;

        const apart = Math.abs(Math.atan2(axis.x * dz - axis.z * dx, axis.x * dx + axis.z * dz));
        // How far along the beam a metre towards the square goes at most, for whichever of its points lies best.
        const towards = level * Math.cos(Math.max(0, apart - Math.asin(cellReach / distance)));
        const along =
            towards > 0
                ? Math.hypot(towards, climbs)
                : (towards * nearest + climbs * Math.sqrt(reach * reach - nearest * nearest)) / reach;
        return along >= least;
    };
    return { rect: [apexX, apexZ, apexX, apexZ], reach, reaches };
};

/** Out in front of a great window, as wide as it is and slanting as its light does. */
const beforeWindow = (first: Vector4, second: Vector4): Footprint => {
    const { x: middleX, z: middleZ, w: width } = first;
    const { x: facingX, y: facingZ, z: slant } = second;
    const half = width / 2 + 0.3;
    const reaches = (x: number, z: number): boolean => {
        const [dx, dz] = [x - middleX, z - middleZ];
        const out = dx * facingX + dz * facingZ;
        const across = Math.abs(dx * facingZ - dz * facingX - out * slant);
        const isInFront = out >= -cellReach && out <= windowReach + cellReach;
        return isInFront && across <= half + cellReach * Math.hypot(1, slant);
    };
    const reach = windowReach * Math.hypot(1, slant) + half;
    return { rect: [middleX, middleZ, middleX, middleZ], reach, reaches };
};

/** Within `reach` of a candelabra at `apex`, between the walls `within` of its room. */
const roundLustre = ({ x: apexX, z: apexZ, w: reach }: Vector4, within: Vector4): Footprint => {
    const { reaches: isNear } = nearRect([apexX, apexZ, apexX, apexZ], reach);
    const { reaches: isWithin } = nearRect([within.x, within.y, within.z, within.w], lustreMargin);
    return {
        rect: [apexX, apexZ, apexX, apexZ],
        reach,
        reaches: (x, z) => isNear(x, z) && isWithin(x, z),
    };
};

/** Where the light of `spot` may fall, seen from above: never less than where the shader lets it (`nodes/spots.ts`). */
const footprintOf = ({ first, second, light, fourth }: PackedSpot): Footprint => {
    switch (light.w) {
        case spotKinds.shaft: {
            const fall = second.x - second.y + 3;
            const [slidesX, slidesZ] = [second.z * fall, second.w * fall];
            const blur = fall * 0.012 + 0.1;
            return nearRect(
                [
                    Math.min(first.x, first.x + slidesX),
                    Math.min(first.y, first.y + slidesZ),
                    Math.max(first.z, first.z + slidesX),
                    Math.max(first.w, first.w + slidesZ),
                ],
                blur * Math.SQRT2,
            );
        }
        case spotKinds.cone: {
            const drop = Math.max(0, first.y - first.w + 0.3);
            return nearRect([first.x, first.z, first.x, first.z], Math.min(second.z, second.x * drop));
        }
        case spotKinds.pool:
        case spotKinds.lava:
            return nearRect([first.x, first.y, first.z, first.w], poolThrow);
        case spotKinds.fan:
            return withinBeam(
                [first.x - second.x * second.w, first.z - second.z * second.w],
                second,
                fourth.x + second.w,
                first.w / second.w,
            );
        case spotKinds.flood:
            return withinBeam([first.x, first.z], second, second.w, fourth.z > 0 ? undefined : fourth.x);
        case spotKinds.window:
            return beforeWindow(first, second);
        case spotKinds.lustre:
            return roundLustre(first, fourth);
        default:
            throw new Error(`No spot is of kind ${light.w}`);
    }
};

/** Whether `spot` gives any light at all: a dark pool still throws the room's, and dark fans still shade it. */
export const isBurning = ({ light }: PackedSpot): boolean =>
    light.w === spotKinds.pool || light.w === spotKinds.fan || light.x + light.y + light.z > 0;

/** The squares of the ground, from the corner `[x, z]` of the map, that any of the light of `spot` may fall on. */
export const squaresUnder = (spot: PackedSpot, [cornerX, cornerZ]: readonly [number, number]): number[] => {
    const { across, cellMeters } = spotGround;
    const { rect, reach, reaches } = footprintOf(spot);
    const squareAt = (meters: number) => Math.min(Math.max(Math.floor(meters / cellMeters), 0), across - 1);
    const [x0, z0, x1, z1] = rect;
    const [left, right] = [squareAt(x0 - reach - cornerX), squareAt(x1 + reach - cornerX)];
    const [front, back] = [squareAt(z0 - reach - cornerZ), squareAt(z1 + reach - cornerZ)];
    const squares: number[] = [];
    for (let row = front; row <= back; row++)
        for (let column = left; column <= right; column++)
            if (reaches(cornerX + (column + 0.5) * cellMeters, cornerZ + (row + 0.5) * cellMeters))
                squares.push(row * across + column);
    return squares;
};
