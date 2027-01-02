import { openSpanOf } from '../../construction/edgeFrame';
import {
    addBufferStop,
    addDepotCar,
    addDepotLamps,
    addDepotTrack,
    addDwarfSignal,
    addShedDoor,
    addStagings,
    addWheelSets,
    frameShed,
    openDoorsOf,
    shed,
} from '../../construction/props/depotProps';
import { hash, SeededRandom } from '../../shared/random';
import type { PropPlacement } from '../../types/geometry';
import type { Side } from '../../types/world';
import { carOn, depotConfig, hasPit } from '../metroDepots';
import { metroPlaceAt } from '../metroLines';
import { wearStateOf } from '../wear';
import type { Archetype } from './archetype';
import { isGivenUp, metroWearOf } from './metro';
import { axisFrame, fixtureState } from './recipes';

/**
 * A depot of the metro (`design/metroDepots.ts`): a shed with three tracks down it, and trains on some of them with just room to walk
 * between. One or two have been left open, and can be walked through from end to end. **Nothing in it has a number or a name.**
 */
const metroDepot: Archetype = {
    zone: 'metro',
    label: 'Depot',
    weight: 1,
    takesStairs: false,
    keepsSquare: true,
    worksWalls: true,
    build: (context) => {
        const { info, size, random, mesh, placement } = context;
        context.raiseCeiling(shed.high);
        context.finishIn({
            floor: 'grimeConcrete',
            ceiling: 'panelConcrete',
            wallLower: 'garageTileGreen',
            wallUpper: 'streakedConcrete',
        });
        const place = metroPlaceAt(info.worldSeed, info.coordinates);
        const { startSide, endSide, acrossSides } = axisFrame(place.axis);
        // In the frame of the shed its tracks run along z, and the first of them is the one by the lower side of the room.
        const order = place.axis === 'z' ? 1 : -1;
        const whole: PropPlacement = { position: [size / 2, size / 2], turns: place.axis === 'z' ? 0 : 1 };
        const isCrossing = place.past === 0;
        const needsWay = acrossSides.every((side) => info.edges[side].shape.kind !== 'wall');
        const isDark = isGivenUp(context);
        const wear = wearStateOf(metroWearOf(context));
        const aside = (track: number): number => order * (track - 1) * depotConfig.apart;
        /** Whether a way out at an end of the shed comes out on a track, or so near it that nothing may stand there. */
        const isInTheWay = (side: Side, track: number): boolean => {
            const span = openSpanOf(info.edges[side].shape);
            const at = size / 2 + (track - 1) * depotConfig.apart;
            return !!span && span[0] < at + 1.9 && span[1] > at - 1.9;
        };
        context.withFrame(whole, () => {
            frameShed(
                context,
                acrossSides.map((side) => info.edges[side].shape.kind === 'wall') as [boolean, boolean],
                order,
            );
            // From here on the tracks go by where they lie in the frame, from −x to +x.
            const tracks = [0, 1, 2].map((each) => (order > 0 ? each : 2 - each));
            const walls = order > 0 ? acrossSides : ([...acrossSides].reverse() as [Side, Side]);
            const cars = tracks.map((track) =>
                isCrossing ? undefined : carOn(info, place, track, [startSide, endSide]),
            );
            const open = openDoorsOf(
                cars.map((car) => !!car && (car.isOpen || needsWay)),
                (side, [from, to]) => {
                    const span = openSpanOf(info.edges[walls[side]].shape);
                    return !span || span[1] < size / 2 + from || span[0] > size / 2 + to;
                },
            );
            for (const [index, track] of tracks.entries()) {
                const x = aside(track);
                const isPit = hasPit(info.worldSeed, place, track);
                addDepotTrack(context, x, { isPit, isDark });
                placement.reserve(mesh.toChunkRect({ x0: x - 1.45, z0: -size / 2, x1: x + 1.45, z1: size / 2 }));
                for (const [side, towards] of [
                    [startSide, -1],
                    [endSide, 1],
                ] as const) {
                    if (info.edges[side].shape.kind === 'open') continue;
                    if (isInTheWay(side, track)) addBufferStop(context, [x, towards * 4.6], towards);
                    else addShedDoor(context, [x, towards * (size / 2)], towards);
                }
                const car = cars[index];
                if (car)
                    addDepotCar(context, x, {
                        isJoined: car.isJoined,
                        open: open[index],
                        isThrough: car.isOpen,
                        isLit: car.isLit && !isDark && wear !== 'wrecked',
                        wear,
                        random: new SeededRandom(
                            hash(info.worldSeed, info.coordinates.x, info.coordinates.z, 'depot car', track),
                        ),
                    });
                else if (!isCrossing && !isPit && random.chance(0.35)) addWheelSets(context, x, random.integer(2, 4));
                if (!isCrossing) continue;

                for (const towards of [-1, 1] as const)
                    addDwarfSignal(context, [x + 1.15, towards * 3.1], {
                        towards,
                        isLit: !isDark && random.chance(0.6),
                    });
            }
            addStagings(context, open);
            if (isCrossing)
                for (const z of [-1.5, 1.5])
                    mesh.level('roadPaint', { x0: -size / 2, z0: z - 0.06, x1: size / 2, z1: z + 0.06 }, 0.012);
            addDepotLamps(context, () =>
                fixtureState(random, isDark ? { flickering: 0.06, dead: 0.86 } : { flickering: 0.06, dead: 0.5 }),
            );
        });
        context.addSight([size / 2, size / 2], 1.5, 'sombre');
    },
};

export const metroDepotArchetypes = { metroDepot } satisfies Record<string, Archetype>;
