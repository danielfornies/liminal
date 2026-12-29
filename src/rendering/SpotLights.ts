import { Color, type Vector3, type Vector4 } from 'three';
import { packWindow } from '../materials/nodes/stainedLight';
import { type SharedUniforms, spotCount, spotGround, vectorsOf } from '../materials/sharedUniforms';
import { lightColor, lightLevel } from '../shared/lightBehavior';
import { smoothstep } from '../shared/math';
import type { Vec2, Vec3 } from '../types/geometry';
import { lustreFigures, type Spot } from '../types/lights';
import type { SwingOf } from './FixtureLights';
import { isBurning, type PackedSpot, spotKinds, squaresUnder } from './spotGround';
import { swungPoint } from './weather/swing';

/** A spot and the light seed of the chunk it belongs to, so it flickers in step with its lamp. */
export type SeededSpot = { spot: Spot; seed: number };

/** Spots fade out between these distances from the eye, before they are swapped for nearer ones. */
const fade = { from: 46, to: 30 };

/** How many metres the player walks before the map of the ground round them moves on. */
const mapStep = 8;

/** How much of its heart's light a bare floodlight spills to every side of its beam. */
const floodlightSpill = 0.05;

/** The kinds no lamp lights, which burn on when the power fails. */
const unpowered: ReadonlySet<Spot['kind']> = new Set(['shaft', 'window', 'lava']);

/** The point of a spot that counts for its distance from the eye. */
const anchorOf = (spot: Spot, eye: Vector3): [number, number, number] => {
    switch (spot.kind) {
        case 'shaft':
            return [(spot.rect.x0 + spot.rect.x1) / 2, (spot.top + spot.bottom) / 2, (spot.rect.z0 + spot.rect.z1) / 2];
        case 'cone':
            return [spot.apex[0], (spot.apex[1] + spot.bottom) / 2, spot.apex[2]];
        case 'fan': {
            const ahead = spot.reach * 0.4;
            const [x, y, z] = spot.center;
            return [x + spot.axis[0] * ahead, y + spot.axis[1] * ahead, z + spot.axis[2] * ahead];
        }
        case 'flood': {
            const ahead = spot.reach * 0.4;
            const [x, y, z] = spot.apex;
            return [x + spot.axis[0] * ahead, y + spot.axis[1] * ahead, z + spot.axis[2] * ahead];
        }
        case 'lustre':
            return spot.apex;
        case 'window': {
            const { base, facing, height } = spot.window;
            return [base[0] + facing[0] * 6, base[1] + height * 0.3, base[2] + facing[1] * 6];
        }
        case 'pool':
        case 'lava':
            return [
                Math.min(Math.max(eye.x, spot.rect.x0), spot.rect.x1),
                spot.kind === 'pool' ? spot.water : spot.surface,
                Math.min(Math.max(eye.z, spot.rect.z0), spot.rect.z1),
            ];
    }
};

/**
 * Where a cone's apex is now. The shader's cone shines straight down, so a swinging lamp's cone is moved to
 * land where its tilted beam would: under the point of the floor beneath it, swung with the lamp.
 */
const coneApexOf = (spot: Extract<Spot, { kind: 'cone' }>, swing: SwingOf): Vec3 => {
    const { apex, hang } = spot;
    if (!hang) return apex;

    const tilt = swing(hang);
    const [x, , z] = swungPoint([apex[0], spot.bottom, apex[2]], hang.pivot, tilt);
    return [x, swungPoint(apex, hang.pivot, tilt)[1], z];
};

/**
 * Hands the shader the spots nearest the eye, a fixed number of them (see `spotCount`), packed four
 * vectors each, with their lamps' flicker and the daylight applied to their strength.
 */
export class SpotLights {
    private readonly vectors: Vector4[];
    private readonly squares: Vector4[];
    /** The squares of the ground under each spot, from the corner of the map they were found for. */
    private readonly found = new WeakMap<Spot, { corner: Vec2; squares: readonly number[] }>();
    private readonly color = new Color();

    constructor(private readonly shared: SharedUniforms) {
        this.vectors = vectorsOf(shared.u_spots);
        this.squares = vectorsOf(shared.u_spotSquares);
    }

    /**
     * Packs the spots nearest `eye`, swinging those whose lamps hang as `swing` says; `power`, from 0 to 1, dims
     * those lamps light by where they stand, as when the power fails.
     */
    update(
        eye: Vector3,
        spots: SeededSpot[],
        seconds: number,
        swing: SwingOf,
        power: (position: Vec3) => number = () => 1,
    ): void {
        const count = this.vectors.length / 4;
        const ranked = spots
            .map((entry) => {
                const anchor = anchorOf(entry.spot, eye);
                const [x, y, z] = anchor;
                const range = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
                return { entry, anchor, range, weight: smoothstep(fade.from, fade.to, range) };
            })
            .filter(({ weight }) => weight > 0)
            .sort((a, b) => a.range - b.range)
            .slice(0, count);
        for (let index = 0; index < count; index++) {
            const candidate = ranked[index];
            if (candidate)
                this.pack(
                    index,
                    candidate.entry,
                    candidate.weight * (unpowered.has(candidate.entry.spot.kind) ? 1 : power(candidate.anchor)),
                    seconds,
                    swing,
                );
            else this.vectors[index * 4 + 2].set(0, 0, 0, -1);
        }
        this.lay(
            eye,
            ranked.map(({ entry }) => entry.spot),
        );
    }

    /** Lays each of the packed `spots` on the map of the ground round `eye`, where any of its light may fall. */
    private lay(eye: Vector3, spots: readonly Spot[]): void {
        const { across, cellMeters } = spotGround;
        const cornerAt = (at: number) => Math.floor(at / mapStep) * mapStep - (across * cellMeters) / 2;
        const corner: Vec2 = [cornerAt(eye.x), cornerAt(eye.z)];
        for (const eight of this.squares) eight.set(0, 0, 0, 0);
        let all = 0;
        spots.forEach((spot, index) => {
            const packed = this.packedAt(index);
            if (!isBurning(packed)) return;

            all += 2 ** index;
            for (const square of this.squaresOf(spot, packed, corner)) {
                const eight = this.squares[square >> 3];
                const place = (square >> 1) & 3;
                const bit = 2 ** (index + (square & 1) * spotCount);
                eight.setComponent(place, eight.getComponent(place) + bit);
            }
        });
        this.shared.u_spotGround.value.set(corner[0], corner[1], all);
    }

    private packedAt(index: number): PackedSpot {
        const [first, second, light, fourth] = this.vectors.slice(index * 4, index * 4 + 4);
        return { first, second, light, fourth };
    }

    /** The squares under `spot`, found again only when the map has moved on or its lamp swings. */
    private squaresOf(spot: Spot, packed: PackedSpot, corner: Vec2): readonly number[] {
        const known = this.found.get(spot);
        const swings = spot.kind === 'cone' && !!spot.hang;
        if (known && !swings && known.corner[0] === corner[0] && known.corner[1] === corner[1]) return known.squares;

        const squares = squaresUnder(packed, corner);
        this.found.set(spot, { corner, squares });
        return squares;
    }

    private pack(index: number, { spot, seed }: SeededSpot, weight: number, seconds: number, swing: SwingOf): void {
        const { first, second, light, fourth } = this.packedAt(index);
        const color = this.color;
        switch (spot.kind) {
            case 'shaft': {
                const { rect, shear, grid } = spot;
                const daylight = spot.daylight ? this.shared.u_daylight.value : 1;
                first.set(rect.x0, rect.z0, rect.x1, rect.z1);
                second.set(spot.top, spot.bottom, shear[0], shear[1]);
                fourth.set(grid[0], grid[1], spot.barHeight, 0);
                color.setHex(spot.color).multiplyScalar(spot.level * daylight * weight);
                break;
            }
            case 'cone': {
                const [x, y, z] = coneApexOf(spot, swing);
                const drop = Math.max(0.3, y - spot.bottom);
                const slope = spot.radius / drop;
                first.set(x, y, z, spot.bottom);
                second.set(slope, slope * 0.55, Math.hypot(drop, spot.radius) * 1.6, 0);
                color
                    .setHex(lightColor(spot.behavior, spot.color, seconds, seed))
                    .multiplyScalar(spot.candela * lightLevel(spot.behavior, seconds, seed) * weight);
                break;
            }
            case 'fan': {
                const [x, y, z] = spot.center;
                first.set(x, y, z, spot.radius);
                second.set(spot.axis[0], spot.axis[1], spot.axis[2], spot.depth);
                fourth.set(spot.reach, spot.phase, 0, 0);
                color.setHex(spot.color).multiplyScalar(spot.candela * weight);
                break;
            }
            case 'flood': {
                const [x, y, z] = spot.apex;
                first.set(x, y, z, 0);
                second.set(spot.axis[0], spot.axis[1], spot.axis[2], spot.reach);
                fourth.set(spot.spread * 1.35, spot.spread * 0.6, spot.hooded ? 0 : floodlightSpill, 0);
                color
                    .setHex(lightColor(spot.behavior, spot.color, seconds, seed))
                    .multiplyScalar(spot.candela * lightLevel(spot.behavior, seconds, seed) * weight);
                break;
            }
            case 'window': {
                const { base, facing, slant, width } = spot.window;
                first.set(...base, width);
                second.set(facing[0], facing[1], slant.along, slant.down);
                fourth.set(...packWindow(spot.window));
                color.setScalar(spot.level * this.shared.u_daylight.value * weight);
                break;
            }
            case 'lustre': {
                const { apex, within } = spot;
                first.set(...apex, spot.reach);
                second.set(lustreFigures.indexOf(spot.figure), spot.arms, spot.turn, 0);
                fourth.set(within.x0, within.z0, within.x1, within.z1);
                color
                    .setHex(lightColor(spot.behavior, spot.color, seconds, seed))
                    .multiplyScalar(spot.candela * lightLevel(spot.behavior, seconds, seed) * weight);
                break;
            }
            case 'lava': {
                const { rect } = spot;
                first.set(rect.x0, rect.z0, rect.x1, rect.z1);
                second.set(spot.surface, 0, 0, 0);
                color.setHex(spot.color).multiplyScalar(spot.candela * weight);
                break;
            }
            case 'pool': {
                const { rect } = spot;
                first.set(rect.x0, rect.z0, rect.x1, rect.z1);
                // The fade goes apart too: a pool whose lamps are dark still throws the room's light up.
                second.set(spot.water, spot.lamps, weight, 0);
                color
                    .setHex(spot.color)
                    .multiplyScalar(spot.candela * lightLevel(spot.behavior, seconds, seed) * weight);
                break;
            }
        }
        light.set(color.r, color.g, color.b, spotKinds[spot.kind]);
    }
}
