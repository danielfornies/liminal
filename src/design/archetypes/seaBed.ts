import type { ChunkContext } from '../../construction/ChunkContext';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { bedDepth, seaProfiles } from '../coastLand';
import type { Archetype } from './archetype';
import { layCoastRoad } from './coastRoad';
import { depthAt, headingDown } from './seaGround';
import { growSeaLife, hangStoppedShoal } from './seaLife';
import { isLostStretch, layRelic, layWheelHearts } from './seaRelics';
import { layLampsOut, layTale } from './seaTales';
import { addLastThing, layGreatThing, layWildBed, strewSeaThings } from './seaThings';

const [never, forever] = [-1e6, 1e6];

/** The back of a beach and the strip the tide washes, with what it left there. */
const seaBeach: Archetype = {
    zone: 'sea',
    label: 'Beach',
    weight: 1,
    relief: 0.3,
    offshore: { shelf: [never, 2], deep: [never, 2] },
    landsEnd: 'beach',
    build: (context) => {
        const isLit = layLampsOut(context);
        const road = layCoastRoad(context);
        // Nothing stands between the way down and the lamps.
        if (isLit) return;

        const tale = layTale(context);
        strewSeaThings(context, road || tale ? 1 : context.random.integer(1, 3));
    },
};

/** Where the waves break: water to the knees, then over the head. */
const seaShallows: Archetype = {
    zone: 'sea',
    label: 'Shallows',
    weight: 1,
    relief: 0.25,
    offshore: { shelf: [2, 28], deep: [2, 28] },
    build: (context) => {
        const tale = layLampsOut(context) || layTale(context);
        if (!tale) {
            layWheelHearts(context);
            layRelic(context, 0.3);
        }
        layWildBed(context);
        strewSeaThings(context, tale ? 0 : context.random.integer(0, 2));
        growSeaLife(context, 16);
    },
};

/**
 * Lays what a room of the bed is remembered by: the lamps that lead out of a cove, or else its stretch's tale, or else, by
 * what lies on the stretch, at `great` odds one of the great things or at `lost` odds something its shore lost. Much of the
 * bed is empty: what lies there is come upon.
 */
const layBedStory = (context: ChunkContext, great: number, lost: number): void => {
    if (layLampsOut(context) || layTale(context)) return;

    layWheelHearts(context);
    hangStoppedShoal(context);
    if (isLostStretch(context)) layRelic(context, lost);
    else layGreatThing(context, great);
};

/** The drowned part of the shore, under water that still has the day in it. */
const seaBed: Archetype = {
    zone: 'sea',
    label: 'Sea bed',
    weight: 1,
    relief: 0.8,
    offshore: { shelf: [28, 62], deep: [28, 62] },
    build: (context) => {
        layBedStory(context, 0.5, 0.6);
        layWildBed(context);
        growSeaLife(context, 22);
    },
};

/** Where the light gives out, and only the great things are left. */
const seaDim: Archetype = {
    zone: 'sea',
    label: 'The dim',
    weight: 1,
    relief: 0.9,
    offshore: { shelf: [62, 86], deep: [62, 100] },
    build: (context) => {
        layBedStory(context, 0.5, 0.5);
        layWildBed(context);
        growSeaLife(context, 18);
    },
};

/** The last of the bed before it falls away: bare, but for now and then one thing that stands looking out. */
const seaLip: Archetype = {
    zone: 'sea',
    label: 'The lip',
    weight: 1,
    relief: 'own',
    offshore: { shelf: [86, 112], deep: [262, 288] },
    build: (context) => {
        const { random, size } = context;
        const profile = context.info.ground?.coast?.profile ?? 'deep';
        const brink = bedDepth(seaProfiles[profile].lip, profile);
        if (!random.chance(0.45)) return;

        for (let attempt = 0; attempt < 12; attempt++) {
            const at: Vec2 = [random.range(3, size - 3), random.range(3, size - 3)];
            const short = brink - depthAt(context, at);
            if (short < 0.7 || short > 4.1 || !context.placement.claim(rectAround(at, 1))) continue;

            addLastThing(context, at, headingDown(context));
            return;
        }
    },
};

/** Past the lip: nothing under the eye but the dark. */
const seaAbyss: Archetype = {
    zone: 'sea',
    label: 'The abyss',
    weight: 1,
    relief: 'own',
    offshore: { shelf: [112, forever], deep: [288, forever] },
    build: () => {},
};

/** The coast, from the back of the beach to the abyss: each room lies as far out as its `offshore` says. */
export const seaBedArchetypes = { seaBeach, seaShallows, seaBed, seaDim, seaLip, seaAbyss };
