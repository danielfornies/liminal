import type { ChunkContext } from '../../construction/ChunkContext';
import { addHomeWindows, hangCurtain } from '../../construction/elements/homeWindow';
import { addPathWall } from '../../construction/elements/organic';
import { addPlainChair, addSkyWindow } from '../../construction/elements/surreal';
import { addAnimal, animalExtent, animalPoses } from '../../construction/props/animals';
import { addBed, addFlushLight, addLampTable } from '../../construction/props/grandProps';
import { addBookcase, addWardrobe } from '../../construction/props/homeProps';
import { drawPainting } from '../../construction/props/sculptureProps';
import { addSmallThing } from '../../construction/props/smallThings';
import type { PaintingSubject } from '../../materials/textures/paintingTexture';
import { yawAlong } from '../../shared/geometry';
import { hash, SeededRandom } from '../../shared/random';
import { rectOf } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import { isOnTheDay, isStreetHome, windowsOf } from '../homeWindows';
import { bedroomConfig } from '../worldConfig';
import type { Archetype } from './archetype';

/**
 * The room, in the chunk's north-west corner: the chunk's north and west walls are two of its own, and
 * the door in the north wall (see `bedroomConfig`) is its only way out. The rest of the chunk lies sealed
 * behind its other two walls. Metres, chunk coordinates.
 */
const room = { x1: 5.6, z1: 4.8 };
const wallThickness = 0.16;
/** The bed, its headboard against the south wall, and where the sleeper's eye rests on its east pillow. */
const bed = { center: [2.6, 3.6] as Vec2, pillow: [2.98, 0.78, 4.25] as const };
/** Where the player stands once out of bed, beside it on the side nearer the door. */
const standing: Vec2 = [3.95, 3];
/** The bedside table on the sleeper's side, with the lamp and the alarm clock. */
const nightstand: Vec2 = [bed.center[0] + 1.3, room.z1 - 0.42];
/** The other bedside table, with no lamp on it: in the real bedroom, what the dreamer stared at waits there. */
const otherBedside: Vec2 = [bed.center[0] - 1.3, room.z1 - 0.42];
/** How high a bedside table's top stands. */
const bedsideTop = 0.645;
/** Where the alarm clock stands on it, in chunk coordinates: its ticking comes from here in the real bedroom. */
export const alarmClock: Vec2 = [nightstand[0] - 0.2, nightstand[1] - 0.04];

/** A plain wooden writing desk against a wall, its knee-hole at +z, with a few books and a mug on it. */
const addWritingDesk = (context: ChunkContext, position: Vec2): void =>
    context.withFrame({ position, turns: 0 }, () => {
        const { mesh } = context;
        const [halfWidth, halfDepth, top] = [0.55, 0.28, 0.74];
        mesh.roundedBox('teak', [-halfWidth, top, -halfDepth], [halfWidth, top + 0.035, halfDepth], 0.01, 1);
        for (const x of [-halfWidth + 0.03, halfWidth - 0.07])
            for (const z of [-halfDepth + 0.03, halfDepth - 0.07])
                mesh.box('teak', [x, 0, z], [x + 0.04, top, z + 0.04], ['bottom', 'top']);
        mesh.box('teak', [-halfWidth + 0.03, top - 0.12, -halfDepth + 0.03], [halfWidth - 0.03, top, halfDepth - 0.04]);
        mesh.sphere('brass', [0, top - 0.06, halfDepth - 0.03], 0.015, 6);
        const books: [number, number, 'velvet' | 'fabricDark' | 'plasticBeige'][] = [
            [0.05, 0.035, 'velvet'],
            [0.085, 0.03, 'fabricDark'],
            [0.115, 0.04, 'plasticBeige'],
        ];
        for (const [y, thickness, cover] of books)
            mesh.box(cover, [-0.42, top + y - 0.015, -0.2], [-0.16, top + y - 0.015 + thickness, -0.02]);
        mesh.cylinder('plasticWhite', [0.3, -0.05], 0.04, [top + 0.035, top + 0.13], { segments: 10 });
        context.addBoxCollider({ x0: -halfWidth, z0: -halfDepth, x1: halfWidth, z1: halfDepth });
    });

/** The subject of the painting the dreamer stared at longest, where that is what they kept from the dream. */
const keptPainting = (context: ChunkContext): PaintingSubject | undefined => {
    const kept = context.info.echo?.kept;
    return kept?.kind === 'painting' ? kept.subject : undefined;
};

/**
 * What the dreamer stared at longest, waiting on the other bedside table of the real bedroom, ordinary and
 * the size of a real one: a small thing left behind as it was, an animal as a porcelain figurine. A painting
 * hangs over the bed instead (`keptPainting`).
 */
const keepFromTheDream = (context: ChunkContext): void => {
    const kept = context.info.echo?.kept;
    const placement = { position: otherBedside, turns: 0 as const, elevation: bedsideTop };
    const random = new SeededRandom(hash(context.info.worldSeed, 'kept from the dream'));
    if (kept?.kind === 'thing') addSmallThing(context, placement, kept.id, random);
    if (kept?.kind !== 'animal') return;

    const pose = animalPoses[kept.species][0];
    const { height, length } = animalExtent(kept.species, pose);
    const scale = Math.min(0.22 / height, 0.3 / length);
    addAnimal(context, { ...placement, turns: 1 }, { species: kept.species, pose, material: 'porcelain', scale });
};

/** A shell on the sleeper's own bedside table, before the clock, for someone the great wave let go (`design/highWater.ts`). */
const keepFromTheSea = (context: ChunkContext): void => {
    if (context.info.echo?.sea !== 'shell') return;

    const [x, z] = alarmClock;
    const random = new SeededRandom(hash(context.info.worldSeed, 'kept from the sea'));
    addSmallThing(
        context,
        { position: [x + 0.02, z - 0.13], turns: 0, elevation: bedsideTop, pose: { yaw: 0.6 } },
        'seashell',
        random,
    );
};

/**
 * The player's bedroom, where every game starts: the same room in every world, as it was when they fell
 * asleep. A made double bed with the lamp beside it still on (the ceiling light off) and the alarm clock glowing, a window onto
 * the night, a desk, a wardrobe, a few shelves of books, slippers waiting by the bed, and a shut door.
 * Out through that door lies the rest of the house; the way back to this bed is the way to wake.
 *
 * Built in the `realBedroom` zone, it is the same room as it really is, once the player has slept off the dream in it
 * and woken: broad daylight through the window, the lamp switched off, and the clock ticking, and something the
 * dreamer could not stop looking at in the dream, here, ordinary (`keepFromTheDream`).
 */
const bedroom: Archetype = {
    zone: 'bedroom',
    label: 'Bedroom',
    // It never grows on its own: the world holds it at the origin. Previews of the zone still find it.
    weight: 1,
    sameInEveryWorld: true,
    build: (context) => {
        const { mesh, ceilingHeight } = context;
        const half = wallThickness / 2;
        addPathWall(
            context,
            [
                [room.x1 + half, 0],
                [room.x1 + half, room.z1 + half],
                [0, room.z1 + half],
            ],
            {
                height: ceilingHeight,
                thickness: wallThickness,
                material: 'bedroomWallpaper',
                wainscot: { material: 'doorFrame', height: context.info.zone.wainscotHeight },
            },
        );
        const real = context.info.record.zone === 'realBedroom';
        const { record } = context.info;
        const { window } = bedroomConfig;
        if (isStreetHome(record)) {
            addHomeWindows(context, real ? 'day' : 'night');
            // Drawn for the night, and not quite to: a strip of the street shows between them.
            for (const curtained of windowsOf(record)) {
                const [start, end] = curtained.span;
                const parted = isOnTheDay(record) ? [start + 0.62, end - 0.5] : [start + 0.3, end - 0.3];
                hangCurtain(context, curtained, [start - 0.14, parted[0]], 'linen');
                hangCurtain(context, curtained, [parted[1], end + 0.14], 'linen');
            }
        } else addSkyWindow(context, window.side, [...window.span], [...window.heights], real ? 'day' : 'night');
        if (real) {
            context.addLight([0.9, 1.6, 2.15], { color: 0xfff1dc, candela: 12, behavior: steadyLight });
            context.addDaylight(rectOf(0.3, 0.3, room.x1 - 0.2, room.z1 - 0.2), ceilingHeight);
        }
        mesh.box('bedroomRug', [1.25, 0, 1.55], [3.95, 0.012, 4.45], ['bottom']);

        addBed(context, { position: bed.center, turns: 2 }, 'quilt');
        addLampTable(context, { position: otherBedside, turns: 0 }, false);
        if (real) {
            keepFromTheDream(context);
            keepFromTheSea(context);
        }
        addLampTable(context, { position: nightstand, turns: 0 }, true, !real && !isOnTheDay(record));
        // The alarm clock, its red figures turned towards the pillow.
        const [clockX, clockZ] = alarmClock;
        mesh.roundedBox(
            'darkPaint',
            [clockX - 0.04, 0.645, clockZ - 0.07],
            [clockX + 0.04, 0.73, clockZ + 0.07],
            0.012,
            1,
        );
        mesh.box('signalRed', [clockX - 0.046, 0.665, clockZ - 0.05], [clockX - 0.04, 0.705, clockZ + 0.05]);
        context.withFrame({ position: [bed.center[0], room.z1], turns: 2 }, () =>
            drawPainting(mesh, keptPainting(context) ?? 'house', 0.9, 1.45, 'woodPanel'),
        );
        for (const z of [3.18, 3.34]) mesh.roundedBox('fabricDark', [3.52, 0, z], [3.79, 0.05, z + 0.1], 0.02, 1);

        addWardrobe(context, { position: [room.x1 - 0.33, 3.9], turns: 3 });
        addBookcase(context, { position: [room.x1 - 0.16, 2.2], turns: 3 }, 1);
        addWritingDesk(context, [2, 0.12 + 0.3]);
        addPlainChair(context, { position: [2.05, 1.05], turns: 2, pose: { yaw: 0.25 } });
        // The ceiling light is off: only the bedside lamp and the window light the room.
        addFlushLight(context, [2.8, 2.4], 0);

        const [doorStart, doorEnd] = bedroomConfig.door.span;
        const door: Vec2 = [(doorStart + doorEnd) / 2, 0];
        context.setSpawn(standing, yawAlong([door[0] - standing[0], door[1] - standing[1]]), {
            pillow: [...bed.pillow],
            facing: 0,
        });
    },
};

export const bedroomArchetypes = { bedroom } satisfies Record<string, Archetype>;
