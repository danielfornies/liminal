import type { ChunkContext } from '../../construction/ChunkContext';
import { addEdgeGuard, addSlab, orientedRect, polar } from '../../construction/elements/organic';
import { addSpiralStair } from '../../construction/elements/stairs';
import { addColumn } from '../../construction/elements/structure';
import {
    addArmchair,
    addBed,
    addChandelier,
    addFlushLight,
    addLampTable,
    addLuggageCart,
    addReceptionDesk,
} from '../../construction/props/grandProps';
import { addPlant } from '../../construction/props/spaProps';
import { expandRect, rectAround, rectCenter } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { oppositeSide } from '../../types/world';
import type { Archetype } from './archetype';
import {
    axisFrame,
    cellularPlan,
    claimAgainstRoomWall,
    gridCenters,
    preferredAxis,
    quarterTurns,
    randomTurns,
    solidSides,
    turnsToSide,
    turnsToward,
} from './recipes';

/** Two armchairs across a lamp table on a rug, if the floor is free. */
const seatingGroup = (context: ChunkContext, center: Vec2): boolean => {
    const area = rectAround(center, 1.3, 0.8);
    if (!context.placement.claim(area)) return false;

    const alongX = context.random.chance(0.5);
    const rug = alongX ? area : rectAround(center, 0.8, 1.3);
    context.mesh.level('velvet', expandRect(rug, -0.05), 0.006);
    addLampTable(context, { position: center, turns: 0 }, context.random.chance(0.8));
    for (const sign of [-1, 1]) {
        const offset: Vec2 = alongX ? [sign * 0.85, 0] : [0, sign * 0.85];
        addArmchair(context, {
            position: [center[0] + offset[0], center[1] + offset[1]],
            turns: turnsToward([-offset[0], -offset[1]]),
        });
    }
    return true;
};

const hotelCorridor: Archetype = {
    zone: 'hotel',
    label: 'Guest corridor',
    weight: 3,
    build: (context) => {
        const { random, size } = context;
        const { rooms, frame } = cellularPlan(context, { corridorWidth: 2, roomLength: [3.4, 4.6] });
        context.mesh.level('velvet', frame.rect([0, size], [size / 2 - 0.6, size / 2 + 0.6]), 0.006);
        for (const along of gridCenters(size, 4)) addFlushLight(context, frame.point(along, size / 2), 6);
        for (const room of rooms) {
            const back = oppositeSide[room.doorSide];
            const bed = claimAgainstRoomWall(context, room.rect, back, [1.7, 2.2], 1.15);
            if (bed) {
                addBed(context, bed, random.pick(['damask', 'velvet', 'hotelCarpet'] as const));
                const stand = claimAgainstRoomWall(context, room.rect, back, [0.7, 0.7], 0.45, 1.35);
                if (stand) addLampTable(context, stand, random.chance(0.85));
            }
            if (random.chance(0.7)) addFlushLight(context, rectCenter(room.rect), 5);
            if (random.chance(0.15)) {
                const cart = claimAgainstRoomWall(context, room.rect, room.doorSide, [1.1, 0.7], 1.3, -1);
                if (cart) addLuggageCart(context, cart);
            }
        }
    },
};

const lobby: Archetype = {
    zone: 'hotel',
    label: 'Lobby',
    weight: 2,
    build: (context) => {
        const { size, random } = context;
        const frame = axisFrame(preferredAxis(context));
        const walls = solidSides(context);
        if (walls.length) {
            const side = random.pick(walls);
            const desk = claimAgainstRoomWall(context, { x0: 0, z0: 0, x1: size, z1: size }, side, [5, 0.8], 2.2);
            if (desk) addReceptionDesk(context, desk, 5);
        }
        for (const along of [size / 4, (size * 3) / 4]) {
            for (const across of [size / 4, (size * 3) / 4]) {
                addColumn(context, frame.point(along, across), {
                    style: 'square',
                    radius: 0.32,
                    material: 'woodPanel',
                });
            }
        }
        addChandelier(context, [size / 2, size / 2], context.ceilingHeight - 1.1, 0.9);
        for (const along of [size / 4, (size * 3) / 4])
            addChandelier(context, frame.point(along, size / 2), context.ceilingHeight - 0.8, 0.5);
        let groups = 0;
        for (let attempt = 0; attempt < 16 && groups < 3; attempt++) {
            const center: Vec2 = [random.range(2.5, size - 2.5), random.range(2.5, size - 2.5)];
            if (seatingGroup(context, center)) groups++;
        }
        for (let attempt = 0; attempt < 8; attempt++) {
            const position: Vec2 = [random.range(1, size - 1), random.range(1, size - 1)];
            if (!context.placement.claim(rectAround(position, 0.6))) continue;

            if (random.chance(0.75)) addPlant(context, { position, turns: 0 }, 1.6);
            else addLuggageCart(context, { position, turns: randomTurns(random) });
        }
    },
};

/** A gallery along one wall at `top`, guarded on its room side except where `entry` (a range across it) meets it. */
const addGallery = (context: ChunkContext, corners: Vec2[], top: number, entry: [Vec2, Vec2]): void => {
    const guard = { style: 'glass', material: 'brass' } as const;
    addSlab(context, corners, top, {
        thickness: 0.45,
        material: 'hotelCarpet',
        sideMaterial: 'woodPanel',
        underside: 'hotelCeiling',
        guard,
        openEdges: [3],
    });
    addEdgeGuard(context, corners[3], entry[0], top, guard);
    addEdgeGuard(context, entry[1], corners[0], top, guard);
};

/**
 * A lobby two storeys high, where a spiral stair winds round a brass post up to a bridge and a gallery
 * along one wall, armchairs waiting at the top for no one.
 */
const spiralGallery: Archetype = {
    zone: 'hotel',
    label: 'Spiral gallery',
    weight: 1.5,
    build: (context) => {
        const { size, random } = context;
        context.raiseCeiling(8.2);
        const walls = solidSides(context);
        const turns = walls.length ? turnsToSide(random.pick(walls)) : random.integer(0, 3);
        const at = quarterTurns(size, turns);
        const turn = (turns * Math.PI) / 2;
        const center = at([6.2, 8]);
        const [inner, outer, top] = [0.2, 1.9, 4.32];
        const sweep = Math.PI * 2.5;
        const end = addSpiralStair(context, {
            center,
            inner,
            outer,
            startAngle: -Math.PI / 2 + turn - sweep,
            sweep,
            from: 0,
            to: top,
            material: 'woodPanel',
            post: 'brass',
            guard: { style: 'railing', material: 'brass' },
        });
        context.placement.reserve(rectAround(center, outer + 0.5));
        const bridgeStart = polar(center, end, (inner + outer) / 2);
        addSlab(context, orientedRect(bridgeStart, turn, 5.8, outer - inner), top, {
            thickness: 0.45,
            material: 'hotelCarpet',
            sideMaterial: 'woodPanel',
            underside: 'hotelCeiling',
            guard: { style: 'glass', material: 'brass' },
            openEdges: [1, 3],
        });
        addGallery(context, [at([12, 1.5]), at([15.8, 1.5]), at([15.8, 14.5]), at([12, 14.5])], top, [
            at([12, 7.85]),
            at([12, 6.05]),
        ]);
        for (const along of [3.5, 11.5]) {
            addArmchair(context, {
                position: at([14.6, along]),
                turns: turnsToward(polar([0, 0], turn + Math.PI, 1)),
                elevation: top,
            });
        }
        addChandelier(context, at([9.5, 11.5]), context.ceilingHeight - 3, 1.1);
        addChandelier(context, at([9, 3.6]), context.ceilingHeight - 2.4, 0.7);
        let groups = 0;
        for (let attempt = 0; attempt < 16 && groups < 2; attempt++) {
            if (seatingGroup(context, [random.range(2.5, size - 2.5), random.range(2.5, size - 2.5)])) groups++;
        }
    },
};

export const hotelArchetypes = { hotelCorridor, lobby, spiralGallery } satisfies Record<string, Archetype>;
