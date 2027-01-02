import { Group, Quaternion, Vector3 } from 'three';
import { describe, expect, test } from 'vitest';
import { huntingWolves, wolfLegs } from '../../construction/props/huntingWolf';
import { leaning } from '../../construction/props/jointed';
import { lurkingConfig } from '../../design/lurkingWolf';
import { wolfBreeds } from '../../design/wolfBreeds';
import { typedKeys } from '../../shared/objects';
import type { WolfBreed } from '../../types/chunk';
import type { Vec2 } from '../../types/geometry';
import { pawsFrom } from '../BeastFigure';
import type { BeastPose } from '../beastPose';
import { type PieceStance, wolfStance } from '../wolfGait';
import { gaitMetres, treadBegun, treadOn, type WolfPlace, type WolfTread } from '../wolfTread';

const frame = 1 / 60;
const still: BeastPose = {
    walked: 0,
    headYaw: 0,
    headPitch: 0,
    gape: 0,
    leap: 0,
    coil: 0,
    rear: 0,
    low: 0,
    bend: 0,
};

/** Hills a wolf goes over in the forest and the snow, some of them steep. */
const grounds: Record<string, (at: Vec2) => number> = {
    level: () => 0,
    uphill: ([, z]) => z * 0.45,
    downhill: ([, z]) => z * -0.45,
    'along a hillside': ([x]) => x * 0.4,
    'rolling hills': ([x, z]) => Math.sin(x * 0.9) * 0.3 + Math.sin(z * 0.8 + 1) * 0.35,
};

type Moment = { place: WolfPlace; tilt: number; tread: WolfTread; pose: BeastPose };

/** A wolf going over `ground` at `speed`, turning by `turns` radians a second, moment by moment. */
const goes = (
    ground: (at: Vec2) => number,
    {
        breed = 'watchful',
        speed = 1,
        turns = 0,
        size = 1,
        seconds = 6,
    }: { breed?: WolfBreed; speed?: number; turns?: number; size?: number; seconds?: number },
): Moment[] => {
    let place: WolfPlace = { breed, feet: [0, ground([0, 0]), 0], turn: 0, size, walked: 0 };
    let tread = treadBegun(place, ground);
    const moments: Moment[] = [];
    for (let time = 0; time < seconds; time += frame) {
        const turn = place.turn + turns * frame;
        const [x, z] = [place.feet[0] + Math.sin(turn) * speed * frame, place.feet[2] + Math.cos(turn) * speed * frame];
        const half = 0.45 * size;
        const [ahead, across] = [Math.sin(turn) * half, Math.cos(turn) * half];
        const fall = ground([x - ahead, z - across]) - ground([x + ahead, z + across]);
        const tilt = Math.atan2(fall, half * 2);
        const walked = place.walked + gaitMetres(speed * frame, { turned: turns * frame, speed, tilt, size });
        const next: WolfPlace = { breed, feet: [x, ground([x, z]), z], turn, size, walked };
        tread = treadOn(tread, place, next, speed, ground);
        place = next;
        moments.push({ place, tilt, tread, pose: { ...still, walked } });
    }
    return moments;
};

/** Where a wolf is drawn, and its pieces in it. */
const drawn = ({ place, tilt, tread, pose }: Moment) => {
    const beast = new Group();
    beast.rotation.order = 'YXZ';
    beast.position.set(...place.feet);
    beast.rotation.set(tilt, place.turn, 0);
    beast.scale.setScalar(place.size ?? 1);
    beast.updateMatrixWorld(true);
    const pieces = wolfStance(pose, place.breed, pawsFrom(beast, tilt, tread.paws));
    const pieceAt = (name: Parameters<typeof pieces.get>[0]): PieceStance => {
        const stance = pieces.get(name);
        if (!stance) throw new Error(`The wolf has no ${name}`);
        return stance;
    };
    /** Where the sole of `leg` is drawn, in the world. */
    const soleOf = (leg: (typeof wolfLegs)[number]): Vector3 => {
        const { at, pitch, splay = 0 } = pieceAt(`shank:${leg}`);
        const { legs, frame } = huntingWolves[place.breed];
        const { lower } = legs[leg];
        const foot = frame.feet[leg];
        const turn = leaning(0, splay).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), pitch));
        return new Vector3(foot[0] - lower[0], foot[1] - lower[1], foot[2] - lower[2])
            .applyQuaternion(turn)
            .add(new Vector3(...at))
            .applyMatrix4(beast.matrixWorld);
    };
    return { pieceAt, soleOf };
};

const ways = Object.entries(grounds).flatMap(([name, ground]) =>
    [
        ...typedKeys(wolfBreeds).flatMap((breed) => {
            const own = { breed, size: wolfBreeds[breed].size };
            return [
                { how: `the ${breed} one creeping`, speed: 0.8, ...own },
                { how: `the ${breed} one at its fastest`, speed: 1.75, ...own },
                { how: `the ${breed} one turning`, speed: 0.8, turns: 1.2, ...own },
            ];
        }),
        {
            how: 'the one from the tunnel, running',
            speed: lurkingConfig.comes.running,
            breed: lurkingConfig.breed,
            size: lurkingConfig.size,
        },
    ].map(({ how, ...way }) => ({ name, how, moments: goes(ground, way), ground, size: way.size })),
);

describe('the paws of the wolf on the ground', () => {
    test.each(ways)('stay where they come down, $name, $how', ({ moments }) => {
        for (const [index, { tread }] of moments.entries()) {
            const before = moments[index - 1]?.tread;
            for (const leg of wolfLegs) {
                const [was, is] = [before?.paws[leg], tread.paws[leg]];
                if (!was || was.lifted || is.lifted || was.stride !== is.stride) continue;

                expect(is.at).toEqual(was.at);
            }
        }
    });

    test.each(ways)('are drawn on it, $name, $how: neither over it nor under it', ({ moments, ground, size }) => {
        for (const moment of moments) {
            const { soleOf } = drawn(moment);
            for (const leg of wolfLegs) {
                const { x, y, z } = soleOf(leg);
                const over = (y - ground([x, z])) / size;
                expect(over).toBeGreaterThan(-0.025);
                if (!moment.tread.paws[leg].lifted) expect(over).toBeLessThan(0.025);
            }
        }
    });

    test.each(ways)('come down one after another, $name, $how, two of them at least bearing it', ({ moments }) => {
        const falls = wolfLegs.map((leg) => new Set(moments.map(({ tread }) => tread.paws[leg].stride)).size);
        for (const count of falls) expect(count).toBeGreaterThan(4);
        for (const { tread } of moments)
            expect(tread.paws.filter(({ lifted }) => !lifted).length).toBeGreaterThanOrEqual(2);
    });

    test.each(ways)('bear a body that neither drops nor jolts, $name, $how', ({ moments }) => {
        const heights = moments.map((moment) => drawn(moment).pieceAt('body').at[1]);
        for (const [index, height] of heights.entries()) {
            expect(height).toBeGreaterThan(-0.3);
            if (index) expect(Math.abs(height - heights[index - 1])).toBeLessThan(0.02);
        }
    });

    test('stay as they are while it is stopped, one of them still in the air', () => {
        const [last] = goes(grounds['rolling hills'], { seconds: 2.03 }).slice(-1);
        const after = treadOn(last.tread, last.place, last.place, 0, grounds.level);
        expect(after.paws).toEqual(last.tread.paws);
    });
});
