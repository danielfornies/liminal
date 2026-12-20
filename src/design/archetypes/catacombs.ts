import { buildFloorPlan, layFloorPlan, openRooms, type PlanStyle } from '../../construction/floorPlan';
import { addBoneHeap, addSkullShelf } from '../../construction/props/catacombProps';
import { rectAround } from '../../shared/rect';
import type { Archetype } from './archetype';
import { catacombHallArchetypes } from './catacombHalls';
import { corridorWallPoints, furnishChamber, hangLedges, strewRubble } from './catacombKit';
import { askew, turnsToward } from './recipes';

/** Galleries a body and a half wide, burial chambers off them, and no door but a grille now and then. */
const galleryPlan: PlanStyle = {
    layouts: { spine: 3, ring: 1.4, warren: 0.5 },
    corridorWidth: [1.5, 2],
    roomWidth: [2.5, 4.2],
    roomDepth: 4.6,
    hall: 0.1,
    door: { width: 1.05, height: 2.2 },
    locked: 0.12,
    connecting: 0.2,
    core: { rooms: 1, sealed: 1.4 },
};

/** Galleries narrower than two can walk abreast, branching again and again, and no room in them but alcoves. */
const mazePlan: PlanStyle = {
    layouts: { warren: 1 },
    corridorWidth: [1.1, 1.4],
    roomWidth: [2, 3.2],
    roomDepth: 3.6,
    hall: 0,
    door: { width: 0.95, height: 2.1 },
    locked: 0.3,
    connecting: 0.25,
};

/**
 * Galleries cut in the soft rock, their walls niche on niche from floor to vault: some sealed with a slab
 * scratched with a name, some open on bones. Burial chambers lead off them, tombs in their middle, and a
 * candle left on a ledge here and there, most of them out.
 */
const burialGallery: Archetype = {
    zone: 'catacombs',
    label: 'Burial galleries',
    weight: 3,
    build: (context) => {
        const plan = layFloorPlan(context, galleryPlan);
        buildFloorPlan(context, plan, { leaf: 'metalDark', casing: 'cryptStone', leafOpen: 0.7 });
        const points = corridorWallPoints(plan, 3.6);
        hangLedges(context, points, 1.6, 0.6);
        strewRubble(context, points, 0.25);
        for (const room of openRooms(plan)) furnishChamber(context, room);
    },
};

/**
 * A maze of galleries so narrow the walls brush both shoulders, turning on themselves and ending in a
 * heap of bones or a bricked-up niche. Few of its candles are lit, so you feel along the wall.
 */
const boneMaze: Archetype = {
    zone: 'catacombs',
    label: 'Maze of galleries',
    holdsOddities: false,
    weight: 2,
    build: (context) => {
        const { random } = context;
        const plan = layFloorPlan(context, mazePlan);
        buildFloorPlan(context, plan, { leaf: 'plankOld', casing: 'cryptStone', leafOpen: 0.5 });
        const points = corridorWallPoints(plan, 3);
        hangLedges(context, points, 2.4, 0.5);
        strewRubble(context, points, 0.35);
        for (const point of random.shuffle([...points]).slice(0, 4)) {
            const placement = { ...point, pose: askew(random, 0.1) };
            if (context.placement.claim(rectAround(point.position, 0.9, 0.4), { borderMargin: 0.1 }))
                addSkullShelf(context, placement, random.range(1, 1.6), random.range(0.9, 1.2));
        }
        for (const room of openRooms(plan)) furnishChamber(context, room);
        for (const alcove of plan.alcoves) {
            const position: [number, number] = [(alcove.x0 + alcove.x1) / 2, (alcove.z0 + alcove.z1) / 2];
            if (random.chance(0.6) && context.placement.claim(rectAround(position, 0.4)))
                addBoneHeap(context, { position, turns: turnsToward([1, 0]) }, random.range(0.3, 0.5));
        }
    },
};

export const catacombsArchetypes = { burialGallery, boneMaze, ...catacombHallArchetypes } satisfies Record<
    string,
    Archetype
>;
