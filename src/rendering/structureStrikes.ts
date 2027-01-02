import { type CausewayLine, causewayLamp } from '../design/causeways';
import { worldConfig } from '../design/worldConfig';
import { clamp, lerp } from '../shared/math';
import { anyWithin } from '../shared/random';
import type { Vec2, Vec3 } from '../types/geometry';
import { structureBeyondConfig } from './structureBeyond';
import type { BoltWay } from './weather/Lightning';

/**
 * Where lightning strikes among the endless structure (`structureBeyond.ts`). The structure is only ever worked out a ray at a time on
 * the GPU, so this works out the same aerials again, by the same rolls, for a bolt to end on one that is really seen there.
 */
const strikeConfig = {
    /** How many bays off along a canyon an aerial may be struck, and how many storeys under and over the eye's. */
    bays: [1, 4],
    storeys: [-1, 2],
    /** How far over an aerial its bolt comes out of the murk, and how far to the side of it, in metres. */
    falls: { from: [90, 170], aside: 26 },
    /** The share of bolts that leap from an aerial to the towers across the canyon instead, and how far down or up they land. */
    leaps: 0.38,
    lands: [-14, 12],
    /** How far off a lamp of a long crossing must be to be struck before whoever is out on it. */
    lampsFrom: 30,
    /** How many bays off a bank of lamps is still heard to be switched. */
    heard: 3,
} as const;

const { span, storey, tower, mast, aerial, deck, district } = structureBeyondConfig;
const { fround } = Math;

/** A share as `fract` has it on the GPU, in its own precision. */
const fraction = (value: number): number => fround(fround(value) - Math.floor(fround(value)));

/** `hash13` of `materials/volumeMaterial.ts`, as the GPU works it out. */
const rollAt = (point: Vec3): number => {
    const [x, y, z] = point.map((value) => fraction(fround(value) * fround(0.1031)));
    const offset = 31.32;
    const mixed = fround(x * fround(z + offset) + y * fround(y + offset) + z * fround(x + offset));
    const [a, b, c] = [x, y, z].map((value) => fround(value + mixed));
    return fraction(fround(a + b) * c);
};

/** Whether a row of bays stands empty from end to end, by its number along `x` or `z`. */
const isCanyon = (row: number, start: number): boolean => fraction(row * 0.381966 + start) <= tower.canyons;

/** How many bays into its district a row lies, by its number along `x` or `z`. */
const inDistrict = (row: number, start: number): number =>
    (((row + start) % district.bays) + district.bays) % district.bays;

const districtOf = ([x, z]: Vec2): Vec2 => [inDistrict(x, district.starts[0]), inDistrict(z, district.starts[1])];

/** Whether a column of bays is left empty for a long crossing, as `isInLane` of `structureBeyond.ts` has it. */
const isInLane = ([x, z]: Vec2, { axis, across, along }: CausewayLine): boolean => {
    const [on, off] = axis === 'x' ? [x, z] : [z, x];
    const [from, to] = along.map((at) => Math.floor(at / span));
    return Math.abs(off - Math.floor(across / span)) < 1.5 && on >= from && on <= to;
};

/** Whether the column of bays at `[x, z]` holds a tower, for an eye that looks out from the column `well`. */
const holdsTower = ([x, z]: Vec2, well: Vec2, lane?: CausewayLine): boolean => {
    if (lane && isInLane([x, z], lane)) return false;

    const place = districtOf([x, z]);
    if (x === well[0] || z === well[1] || Math.min(...place) < district.gulf) return false;

    const isMass = Math.max(...place) < district.gulf + district.mass;
    return isMass || (!isCanyon(x, 0.13) && !isCanyon(z, 0.57));
};

/** A bank of the great lamps in the lid: where it is, and how bright the hour is as it comes on or goes out. */
export type LampBank = { at: Vec3; turnsAt: number };

/** The banks over the canyons round `eye`, near enough to be heard as they are switched, but for those that burn all night or never again. */
export const lampBanksRound = (eye: Vec3, lane?: CausewayLine): LampBank[] => {
    const { lid } = structureBeyondConfig;
    const well: Vec2 = [Math.floor(eye[0] / span), Math.floor(eye[2] / span)];
    const banks: LampBank[] = [];
    for (let offX = -strikeConfig.heard; offX <= strikeConfig.heard; offX++)
        for (let offZ = -strikeConfig.heard; offZ <= strikeConfig.heard; offZ++) {
            const bay: Vec2 = [well[0] + offX, well[1] + offZ];
            if (holdsTower(bay, well, lane)) continue;

            const isGulf = Math.min(...districtOf(bay)) < district.gulf;
            const roll = rollAt([bay[0], 8.8, bay[1]]) / (isGulf ? lid.left : lid.kept);
            if (roll < lid.watch || roll >= 1) continue;
            banks.push({
                at: [(bay[0] + 0.5) * span, lid.height, (bay[1] + 0.5) * span],
                turnsAt: lerp(lid.turns[0], lid.turns[1], fraction(roll * 41.7)) + lid.over / 2,
            });
        }
    return banks;
};

/** An aerial over the drop: its tip, and which way the canyon goes on past it to the towers on the far side. */
export type Aerial = { tip: Vec3; across: Vec2 };

/** The aerial in the empty bay `[x, y, z]` at the end of a mast that runs along `x` or along `z`, if there is one. */
const aerialIn = ([x, y, z]: Vec3, well: Vec2, alongX: boolean, lane?: CausewayLine): Aerial | undefined => {
    const way = fraction((alongX ? z : x) * 0.5) > 0.25 ? 1 : -1;
    const root: Vec2 = alongX ? [x - way, z] : [x, z - way];
    if (holdsTower([x, z], well, lane) || !holdsTower(root, well, lane)) return undefined;

    const roll = rollAt([root[0], y * 3.1 + (alongX ? 17.9 : 33.1), root[1]]);
    if (roll >= mast.chance) return undefined;

    const first = roll / mast.chance;
    const [reached, height] = [
        lerp(mast.reach[0], mast.reach[1], fraction(first * 57.31)),
        lerp(mast.height[0], mast.height[1], fraction(first * 131.7)),
    ];
    const end = (way > 0 ? 0 : span) + way * reached;
    const line = span / 2 + (fraction((alongX ? z : x) * 0.618034 + (alongX ? 0.31 : 0.74)) - 0.5) * mast.strays;
    const top = Math.min(height + aerial.up, storey - 1) + y * storey - deck.thickness;
    return {
        tip: [x * span + (alongX ? end : line), top, z * span + (alongX ? line : end)],
        across: alongX ? [way, 0] : [0, way],
    };
};

/** The aerials that stand in the canyons before an eye at `eye`, in a room that looks out. */
export const aerialsRound = (eye: Vec3, lane?: CausewayLine): Aerial[] => {
    const well: Vec2 = [Math.floor(eye[0] / span), Math.floor(eye[2] / span)];
    const level = Math.floor((eye[1] + deck.thickness) / storey);
    const [nearest, furthest] = strikeConfig.bays;
    const [under, over] = strikeConfig.storeys;
    const found: Aerial[] = [];
    for (let off = nearest; off <= furthest; off++)
        for (const way of [1, -1])
            for (let y = level + under; y <= level + over; y++)
                for (const alongX of [true, false]) {
                    const bay: Vec3 = alongX ? [well[0], y, well[1] + off * way] : [well[0] + off * way, y, well[1]];
                    const standing = aerialIn(bay, well, alongX, lane);
                    if (standing) found.push(standing);
                }
    return found;
};

/** Whether an eye is out on a long crossing. */
const isOnLane = ([x, y, z]: Vec3, { axis, across, along, height }: CausewayLine): boolean => {
    const [on, off] = axis === 'x' ? [x, z] : [z, x];
    return Math.abs(off - across) < 3 && on > along[0] && on < along[1] && Math.abs(y - height) < 4;
};

/** From a long crossing, a bolt falls on one of its own lamps, some way on or some way back. */
const strikeAhead = (eye: Vec3, { axis, across, along, height }: CausewayLine): BoltWay | undefined => {
    const size = worldConfig.chunkSize;
    const on = eye[axis === 'x' ? 0 : 2];
    const lamps = Array.from(
        { length: Math.round((along[1] - along[0]) / size) },
        (_, index) => along[0] + (index + 0.5) * size,
    );
    const far = lamps.filter((at) => Math.abs(at - on) > strikeConfig.lampsFrom);
    const at = far[Math.floor(Math.random() * far.length)];
    if (at === undefined) return undefined;

    const { from, aside } = strikeConfig.falls;
    const pointAt = (way: number, off: number, up: number): Vec3 =>
        axis === 'x' ? [way, height + up, across + off] : [across + off, height + up, way];
    return { from: pointAt(at, anyWithin([-aside, aside]), anyWithin(from)), to: pointAt(at, 0, causewayLamp) };
};

/** A way for a bolt to go round `eye`: out of the murk overhead into an aerial, or from one to the towers across from it. */
export const strikeAmongTowers = (eye: Vec3, lane?: CausewayLine): BoltWay | undefined => {
    if (lane && isOnLane(eye, lane)) return strikeAhead(eye, lane);

    const standing = aerialsRound(eye, lane);
    const struck = standing[Math.floor(Math.random() * standing.length)];
    if (!struck) return undefined;

    const { tip, across } = struck;
    const { falls, leaps, lands } = strikeConfig;
    const [x, y, z] = tip;
    if (Math.random() < leaps) {
        // Into the middle of the far tower: what of it lies behind its wall is never seen.
        const far = (at: number, way: number) =>
            way ? (Math.floor(at / span) + way + 0.5) * span : at + anyWithin([-9, 9]);
        return { from: tip, to: [far(x, across[0]), y + anyWithin(lands), far(z, across[1])] };
    }
    const aside = () => anyWithin([-falls.aside, falls.aside]);
    const [side, along] = [clamp(aside(), -12, 12), aside()];
    const from: Vec3 = [x + (across[0] ? side : along), y + anyWithin(falls.from), z + (across[1] ? side : along)];
    return { from, to: tip };
};
