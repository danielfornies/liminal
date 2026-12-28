import { worldConfig } from '../design/worldConfig';
import { distanceBetween } from '../shared/geometry';
import type { Vec2, Vec3 } from '../types/geometry';
import { hasRoomRound, roughGround } from './footholds';
import { isWellClear } from './WayFinder';
import type { WorldPhysics } from './WorldPhysics';

export const fallenConfig = {
    /** Seconds under the water at the foot of a crack before the eyes fall shut. */
    seconds: 0.8,
    /** Metres between the places on firm ground that are kept in mind, and how many are. */
    apart: 0.5,
    kept: 12,
    /** How far from where they went over they are set down, so that nobody who still pushes on goes straight in again. */
    back: 1.5,
    /** How far round the crack firm ground is looked for, where none is remembered. */
    searches: 12,
} as const;

const across = (a: Vec3, b: Vec3): number => distanceBetween([a[0], a[2]], [b[0], b[2]]);

/**
 * Nobody climbs out of a crack whose water lies far below its rim. This remembers the firm ground they came by, and once
 * they have gone in names the place to set them down: a few steps back from the edge.
 */
export class FallenIn {
    /** The firm places come by, the last of them last. */
    private firm: Vec3[] = [];
    private under = 0;

    constructor(private readonly ground: WorldPhysics) {}

    /** Where to set down a body with its feet at `feet`, once it has gone under at the foot of a crack. */
    update(deltaSeconds: number, feet: Vec3): Vec3 | undefined {
        const floor = this.ground.floorAt([feet[0], feet[2]], feet[1]);
        if (!floor.sunk) {
            this.under = 0;
            this.remember(feet, floor.height, floor.water || !!floor.downhill);
            return undefined;
        }
        if (feet[1] < floor.surface) this.under += deltaSeconds;
        if (this.under < fallenConfig.seconds) return undefined;

        this.under = 0;
        const place = this.placeBack(feet);
        this.firm = place ? [place] : [];
        return place;
    }

    private remember(feet: Vec3, floor: number, isLoose: boolean): void {
        const last = this.firm.at(-1);
        if (isLoose || Math.abs(feet[1] - floor) > 0.05 || (last && across(last, feet) < fallenConfig.apart)) return;
        if (!isWellClear((point, height) => this.ground.floorAt(point, height), feet)) return;

        this.firm = [...this.firm, [...feet] satisfies Vec3].slice(-fallenConfig.kept);
    }

    /** The last firm place a few steps back from where they went over, or the nearest there is. */
    private placeBack(feet: Vec3): Vec3 | undefined {
        const back = this.firm.findLast((place) => across(place, feet) > fallenConfig.back);
        return back ?? this.firm[0] ?? this.placeRound(feet);
    }

    /** The nearest open floor round a crack that nobody was seen to fall into, as in a dream left while falling. */
    private placeRound([x, , z]: Vec3): Vec3 | undefined {
        for (let radius = 1; radius < fallenConfig.searches; radius += 0.5)
            for (let index = 0; index < 16; index++) {
                const angle = (index / 16) * Math.PI * 2;
                const point: Vec2 = [x + Math.cos(angle) * radius, z + Math.sin(angle) * radius];
                const { height, sunk } = this.ground.floorAt(point);
                const place: Vec3 = [point[0], height, point[1]];
                if (!sunk && hasRoomRound(this.ground, place, worldConfig.bodyHeight, roughGround)) return place;
            }
        return undefined;
    }
}
