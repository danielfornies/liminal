import type { ChunkContext } from '../../construction/ChunkContext';
import { addCableWeb } from '../../construction/elements/cables';
import { addCableDrum } from '../../construction/props/sculptureProps';
import { addControlDesk, addReactorWall, addSwitchgear } from '../../construction/props/worksProps';
import { addTransformer } from '../../construction/props/yardProps';
import { rectOf } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { finishHall, lampSpots, layAisles, layGrates, standMachines } from './industryKit';
import { anyWay, claimAgainstRoomWall } from './recipes';

/** The first spot along any wall, solid ones first, with room for something `size` against it. */
const againstAnyWall = (context: ChunkContext, size: Vec2, depth: number) => {
    const { random, size: chunk, info } = context;
    const room = rectOf(0, 0, chunk, chunk);
    const order = random
        .shuffle<Side>([...sides])
        .sort((a, b) => Number(info.edges[b].shape.kind === 'wall') - Number(info.edges[a].shape.kind === 'wall'));
    for (const side of order) {
        if (info.edges[side].shape.kind === 'open') continue;

        for (const offset of [0, 3, -3, 4.5, -4.5]) {
            const placement = claimAgainstRoomWall(context, room, side, size, depth, offset);
            if (placement) return placement;
        }
    }
    return null;
};

/**
 * The control room, kept running by no one: a wall of dials round a map of a core that is mostly red, desks of keys
 * and buttons in rows before it, and cabinets humming along the other walls.
 */
const controlRoom: Archetype = {
    zone: 'works',
    label: 'Control room',
    weight: 1.2,
    build: (context) => {
        const { random, size } = context;
        context.finishIn({ wallLower: 'worksPlateGreen', wallUpper: 'worksPlateGreen' });
        const wall = againstAnyWall(context, [7.6, 0.8], 0);
        const anchors: Vec3[] = [];
        if (wall) {
            addReactorWall(context, wall, 7.4);
            anchors.push([wall.position[0], 4.4, wall.position[1]]);
        }
        const aisles = layAisles(context, [size / 2 + random.range(-1, 1), size / 2 + random.range(-1, 1)]);
        for (let row = 0; row < 2; row++) {
            const cabinets = againstAnyWall(context, [4.6, 1.3], 0);
            if (cabinets) anchors.push(...addSwitchgear(context, cabinets, 5, row === 0));
        }
        standMachines(context, 5, [3.4, 1.9], (placement) => {
            // Every desk faces the map, whichever wall it hangs on.
            const turns = wall && placement.turns % 2 === wall.turns % 2 ? wall.turns : placement.turns;
            addControlDesk(context, { ...placement, turns }, 3.2);
        });
        layGrates(context, aisles);
        finishHall(context, anchors, { lamps: lampSpots(context, 2), lampHeight: 6, cables: 50, litter: 1 });
    },
};

/** The hall the current comes through: transformers and switchgear arcing in the dark, under more cable than air. */
const switchHall: Archetype = {
    zone: 'works',
    label: 'Switch hall',
    weight: 1.3,
    build: (context) => {
        const { random, size } = context;
        const aisles = layAisles(context, [size / 2 + random.range(-1.5, 1.5), size / 2 + random.range(-1.5, 1.5)]);
        const anchors = standMachines(context, 3, [3.7, 2.5], (placement, index) =>
            addTransformer(context, placement, index < 2),
        );
        for (let row = 0; row < 3; row++) {
            const cabinets = againstAnyWall(context, [4.6, 1.3], 0);
            if (cabinets) anchors.push(...addSwitchgear(context, cabinets, 5, row === 0));
        }
        standMachines(context, 3, [1.4, 1.4], ({ position }) => addCableDrum(context, anyWay(random, position), 0.6));
        layGrates(context, aisles);
        addCableWeb(context, anchors, 40, { lowest: 2.9 });
        finishHall(context, anchors, { lamps: lampSpots(context, 2), cables: 40, litter: 1 });
    },
};

export const worksRoomArchetypes = { controlRoom, switchHall } satisfies Record<string, Archetype>;
