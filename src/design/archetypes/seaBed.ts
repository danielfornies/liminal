import type { ChunkContext } from '../../construction/ChunkContext';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { layCoastRoad } from './coastRoad';
import { depthAt } from './seaGround';
import { addLastThing, layWildBed, strewSeaThings } from './seaThings';

const [never, forever] = [-1e6, 1e6];

/** The way down into the deep from the middle of a room, as a heading about the vertical that faces it. */
const headingDown = (context: ChunkContext): number => {
    const { size } = context;
    const at = (x: number, z: number) => depthAt(context, [x * size, z * size]);
    const [x, z] = [at(1, 0.5) - at(0, 0.5), at(0.5, 1) - at(0.5, 0)];
    return Math.atan2(x, z);
};

/** The back of a beach and the strip the tide washes, with what it left there. */
const seaBeach: Archetype = {
    zone: 'sea',
    label: 'Beach',
    weight: 1,
    relief: 0.3,
    offshore: [never, 2],
    build: (context) => {
        const left = context.random.integer(3, 7);
        strewSeaThings(context, layCoastRoad(context) ? left - 2 : left);
    },
};

/** Where the waves break: water to the knees, then over the head. */
const seaShallows: Archetype = {
    zone: 'sea',
    label: 'Shallows',
    weight: 1,
    relief: 0.25,
    offshore: [2, 28],
    build: (context) => {
        layWildBed(context);
        strewSeaThings(context, context.random.integer(1, 4));
    },
};

/** The drowned part of the shore, under water that still has the day in it. */
const seaBed: Archetype = {
    zone: 'sea',
    label: 'Sea bed',
    weight: 1,
    relief: 0.8,
    offshore: [28, 62],
    build: (context) => {
        layWildBed(context);
        // Most of the bed is empty: what lies there is come upon.
        strewSeaThings(context, Number(context.random.weighted({ 0: 4, 1: 5, 2: 3, 3: 1 })));
    },
};

/** Where the light gives out, and only the great things are left. */
const seaDim: Archetype = {
    zone: 'sea',
    label: 'The dim',
    weight: 1,
    relief: 0.9,
    offshore: [62, 86],
    build: (context) => {
        layWildBed(context);
        strewSeaThings(context, Number(context.random.weighted({ 0: 5, 1: 4, 2: 1 })));
    },
};

/** The last of the bed before it falls away: bare, but for now and then one thing that stands looking out. */
const seaLip: Archetype = {
    zone: 'sea',
    label: 'The lip',
    weight: 1,
    relief: 'own',
    offshore: [86, 112],
    build: (context) => {
        const { random, size } = context;
        if (!random.chance(0.45)) return;

        for (let attempt = 0; attempt < 12; attempt++) {
            const at: Vec2 = [random.range(3, size - 3), random.range(3, size - 3)];
            const depth = depthAt(context, at);
            if (depth < 12 || depth > 15.4 || !context.placement.claim(rectAround(at, 1))) continue;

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
    offshore: [112, forever],
    build: () => {},
};

/** The coast, from the back of the beach to the abyss: each room lies as far out as its `offshore` says. */
export const seaBedArchetypes = { seaBeach, seaShallows, seaBed, seaDim, seaLip, seaAbyss };
