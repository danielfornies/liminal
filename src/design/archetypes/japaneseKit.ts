import type { ChunkContext } from '../../construction/ChunkContext';
import { addRockPool, ragged } from '../../construction/elements/rock';
import { addFernClump } from '../../construction/props/gardenProps';
import {
    addClippedBush,
    addMaple,
    addMossMound,
    addSetStone,
    type MapleColour,
} from '../../construction/props/japaneseProps';
import { addStoneLantern } from '../../construction/props/spaProps';
import { addReeds } from '../../construction/props/woodlandProps';
import { polar } from '../../shared/geometry';
import { clamp } from '../../shared/math';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { worldConfig } from '../worldConfig';
import { plantThickly } from './gardenKit';
import { anyWay } from './recipes';

/** What the rooms of the Japanese garden share: its ponds and their banks, its maples and what they let fall, and its moss. */

/** How deep a garden pond is: waded, not swum. */
export const pondDepth = 0.38;

/** A still pond along a ragged shore, `radius` across the middle of it. */
export const pond = (context: ChunkContext, centre: Vec2, radius: number): Vec2[] => {
    const shore = ragged(context, centre, [radius, radius], { rough: 0.05, corners: 26 });
    addRockPool(context, shore, { depth: pondDepth, rim: 'cragRock', water: 'mirrorPond', bed: 'peat' });
    return shore;
};

/** Rocks along the water's edge, reeds and azaleas between them, leaving free whatever lies within `ways` of an angle. */
export const pondBank = (context: ChunkContext, centre: Vec2, radius: number, ways: readonly number[]): void => {
    const { random } = context;
    const steps = Math.round(radius * 5);
    for (let step = 0; step < steps; step++) {
        const angle = (step / steps) * Math.PI * 2 + random.range(-0.06, 0.06);
        const atWay = ways.some(
            (way) => Math.abs(Math.atan2(Math.sin(angle - way), Math.cos(angle - way))) < 1.3 / radius,
        );
        if (atWay) continue;

        const at = polar(centre, angle, radius + random.range(-0.15, 0.1));
        const kind = random.weighted({ stone: 5, reeds: 3, azalea: 3 });
        if (kind === 'reeds') addReeds(context, anyWay(random, at));
        else if (kind === 'azalea')
            addClippedBush(context, at, random.range(0.4, 0.7), random.pick(['azalea', 'azaleaPale']));
        else addSetStone(context, at, [random.range(0.25, 0.5), random.range(0.25, 0.55), random.range(0.22, 0.4)]);
    }
};

/** Pads of water lily lying on a pond, a flower on one here and there. */
export const lilyPads = ({ mesh, random }: ChunkContext, centre: Vec2, reach: Vec2, count: number): void => {
    for (let pad = 0; pad < count; pad++) {
        const [x, z] = polar(centre, random.range(0, Math.PI * 2), random.range(...reach));
        const radius = random.range(0.14, 0.3);
        mesh.cylinder(random.pick(['lilyPad', 'lilyPadPale'] as const), [x, z], radius, [-0.115, -0.085], {
            segments: 9,
        });
        if (!random.chance(0.2)) continue;

        for (let petal = 0; petal < 7; petal++) {
            const [px, pz] = polar([x, z], (petal / 7) * Math.PI * 2, 0.07);
            mesh.ellipsoid('lilyPink', [px, -0.03, pz], [0.05, 0.02, 0.03], [px - x, 0.08, pz - z], 0, 4);
        }
    }
};

/** What comes down in these gardens. */
type Fallen = MapleColour | 'cherry';

/** How high leaves lie that have come down on a pond. */
export const afloat = worldConfig.waterLevel + 0.008;

/** Leaves or petals come down round `at`: whole drifts of them, laid flat on the ground or on the water at `height`. */
export const fallenLeaves = (
    { mesh, random }: ChunkContext,
    [x, z]: Vec2,
    { reach, colour, height = 0.02, drifts = 9 }: { reach: number; colour: Fallen; height?: number; drifts?: number },
): void => {
    for (let drift = 0; drift < drifts; drift++) {
        const [px, pz] = polar([x, z], random.range(0, Math.PI * 2), reach * Math.sqrt(random.next()));
        const [half, turn] = [random.range(0.5, 0.95), random.range(0, Math.PI * 2)];
        const corner = (step: number): Vec3 => {
            const [cx, cz] = polar([px, pz], turn + (step * Math.PI) / 2, half);
            return [clamp(cx, 0.2, 15.8), height + drift * 0.001, clamp(cz, 0.2, 15.8)];
        };
        mesh.quad(
            colour,
            [corner(0), corner(1), corner(2), corner(3)],
            [0, 1, 0],
            [
                [0, 0],
                [1, 0],
                [1, 1],
                [0, 1],
            ],
        );
    }
};

/** A maple at `at` if it has the room, with what it has let fall. */
export const maple = (context: ChunkContext, at: Vec2, height: number, colour: MapleColour): void => {
    if (!context.placement.claim(rectAround(at, 0.45), { borderMargin: 0.2, ignoreOpenEdges: true })) return;

    addMaple(context, at, height, colour);
    fallenLeaves(context, at, { reach: height * 0.5, colour });
};

/** The four corners of a room, `inset` from its walls, starting anywhere. */
export const cornersFrom = ({ random, size }: ChunkContext, inset: number): Vec2[] => {
    const corners: Vec2[] = [
        [inset, inset],
        [size - inset, inset],
        [size - inset, size - inset],
        [inset, size - inset],
    ];
    const first = random.integer(0, 3);
    return corners.map((_, index) => corners[(first + index) % 4]);
};

/** A lantern at `at` if it has the room. */
export const lantern = (context: ChunkContext, at: Vec2): void => {
    if (context.placement.claim(rectAround(at, 0.3), { ignoreOpenEdges: true }))
        addStoneLantern(context, { position: at, turns: 0 });
};

/** What fills the ground the paths leave: moss heaped in mounds, clipped azaleas and ferns. */
export const undergrowth = (context: ChunkContext, azaleas = 20): void => {
    const { random } = context;
    plantThickly(context, [
        {
            attempts: azaleas,
            radius: 0.62,
            grow: ({ position }) =>
                addClippedBush(
                    context,
                    position,
                    random.range(0.55, 0.85),
                    random.pick(['azalea', 'azalea', 'azaleaPale']),
                ),
        },
        {
            attempts: 24,
            radius: 0.6,
            soft: true,
            grow: ({ position }) => addMossMound(context, position, random.range(0.6, 0.95), random.range(0.12, 0.26)),
        },
        { attempts: 34, radius: 0.2, soft: true, grow: (at) => addFernClump(context, at, random.range(0.35, 0.6)) },
    ]);
};
