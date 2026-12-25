import { addBacklitCeiling } from '../../construction/elements/backlit';
import { addGallery, gallerySides } from '../../construction/elements/galleries';
import { addBulb } from '../../construction/elements/lighting';
import { addBarrelVault, addDropCeiling } from '../../construction/elements/vaults';
import { addGalleryBench, addVitrine } from '../../construction/props/galleryProps';
import { addBookcase, addDiningTable } from '../../construction/props/homeProps';
import { addColossalHead, addStatue } from '../../construction/props/sculptureProps';
import { buildInteriorWall } from '../../construction/walls';
import { type PaintingSubject } from '../../materials/textures/paintingTexture';
import { rectAround, rectOf } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { hangAltarpiece, hangPainting } from '../artworks';
import { stairLookFor, stairOf } from '../stairLooks';
import type { Archetype } from './archetype';
import { dressFloor, dressWalls, vastSubjects } from './galleryKit';
import { addSkylightWell } from './galleryVaults';
import { addTier } from './grandKit';
import { alongWall, axisFrame, footprintOf, preferredAxis } from './recipes';

/**
 * A library with a balcony: a double-height room, cases of books along its walls under huge canvases, a
 * balcony with balusters running round it above, and long reading tables with a lamp down the middle.
 */
const museumLibrary: Archetype = {
    zone: 'gallery',
    label: 'Museum library',
    weight: 1.4,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(9.4);
        dressFloor(context, random.pick(['grandParquet', 'galleryDarkOak', 'grandBlackMarbleFloor']));
        dressWalls(context, random.pick(['galleryOxblood', 'galleryGreen', 'galleryCharcoal']), 9.2);
        for (const side of random.shuffle(['n', 's', 'e', 'w'] as const)) {
            for (const along of [4.5, 11.5])
                hangPainting(context, side, along, {
                    subject: random.pick(vastSubjects),
                    width: 3,
                    frame: 'gold',
                    centre: 3.6,
                });
        }
        const height = 5.2;
        const thickness = 0.4;
        const sides = random.shuffle(gallerySides(context, height, thickness, 2.2)).slice(0, random.integer(2, 3));
        const balcony = { style: 'balusters', material: 'woodPanel' } as const;
        const gallery =
            sides.length > 0 &&
            addGallery(context, {
                sides,
                height,
                depth: 2.2,
                thickness,
                floor: 'grandParquet',
                fascia: 'woodPanel',
                underside: 'woodPanel',
                guard: balcony,
                stair: { width: 1.3, ...stairOf(stairLookFor(context)), guard: balcony },
            });
        for (const side of sides)
            alongWall(context, side, 1.3, [1.2, 0.35], (position, turns) =>
                addBookcase(context, { position, turns }, 1.2, 'woodPanel'),
            );
        const well = gallery ? gallery.well : rectOf(2, 2, size - 2, size - 2);
        const middleX = (well.x0 + well.x1) / 2;
        const middleZ = (well.z0 + well.z1) / 2;
        const alongX = well.x1 - well.x0 >= well.z1 - well.z0;
        for (const shift of [-2, 2]) {
            const position: Vec2 = alongX ? [middleX, middleZ + shift] : [middleX + shift, middleZ];
            const placement = { position, turns: alongX ? 0 : 1 } as const;
            if (context.placement.claim(footprintOf(placement, [3.4, 1.6])))
                addDiningTable(context, placement, { seats: 6, material: 'teak' });
        }
        for (const [x, z] of [
            [middleX, middleZ],
            [middleX + 2.6, middleZ - 2.6],
            [middleX - 2.6, middleZ + 2.6],
        ])
            addBulb(context, [x, 7.2, z], { state: 'lit', cableTop: context.ceilingHeight });
        addBacklitCeiling(context, rectOf(2.4, 2.4, size - 2.4, size - 2.4), context.ceilingHeight, {
            glass: 'backlitLaylight',
            frame: 'woodPanel',
            strength: 2,
        });
    },
};

/** What an early panel shows: a saint on a gold ground, or a small scene under painted arches. */
const panelSubjects: readonly PaintingSubject[] = ['goldPanel', 'panelScene', 'panelScene'];

/**
 * A room of early panels: white walls, dark boards, small gilded panels hung in clusters of four to six, and a
 * low wide white platform in the middle with a figure on it among glass cases.
 */
const panelRoom: Archetype = {
    zone: 'gallery',
    label: 'Room of early panels',
    weight: 1.2,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(5);
        dressFloor(context, random.pick(['galleryDarkOak', 'galleryDarkOak', 'grandBlackMarbleFloor']));
        dressWalls(context, random.pick(['galleryWhite', 'galleryWhite', 'galleryGrey']), undefined, undefined);
        // One low white platform, as wide as it can be, a carved figure standing at one end and a stone head
        // laid on its side at the other.
        const centre: Vec2 = [size / 2, size / 2];
        const height = 0.3;
        const platform = [3.2, 2.6]
            .map((half) => rectAround(centre, half))
            .find((rect) => addTier(context, rect, height, 'galleryWhite', 0.5));
        if (platform) {
            const reach = (platform.x1 - platform.x0) / 2 - 1.1;
            addStatue(
                context,
                {
                    position: [centre[0] - reach, centre[1]],
                    turns: random.pick([0, 1, 2, 3] as const),
                    elevation: height,
                },
                {
                    pose: random.pick(['standing', 'armsOpen'] as const),
                    material: random.pick(['marbleStatuary', 'limestone'] as const),
                    plinth: 'galleryWhite',
                    plinthHeight: 0.1,
                    scale: 1.1,
                },
            );
            addColossalHead(
                context,
                {
                    position: [centre[0] + reach, centre[1]],
                    turns: random.pick([0, 1, 2, 3] as const),
                    elevation: height,
                },
                { height: random.range(0.7, 0.9), material: 'limestone', attitude: 'onSide' },
            );
        }
        for (const side of ['n', 's', 'e', 'w'] as const) {
            // An altarpiece in the middle of the wall where it fits, a row of loose panels where it does not.
            if (
                random.chance(0.6) &&
                hangAltarpiece(context, side, size / 2, { panelWidth: random.range(0.55, 0.7) }) >= 3
            )
                continue;

            const cluster = random.integer(4, 6);
            let along = 2.6;
            for (let panel = 0; panel < cluster && along < size - 2; panel++) {
                const subject = random.pick(panelSubjects);
                const width = random.range(0.7, 1.1);
                const hung = hangPainting(context, side, along + width / 2, {
                    subject,
                    width,
                    frame: subject === 'goldPanel' && random.chance(0.4) ? 'gothic' : 'gold',
                    centre: random.chance(0.5) ? 1.65 : 1.95 + random.range(0, 0.3),
                });
                along += width + (hung ? random.range(0.25, 0.5) : 0.6);
            }
        }
        for (const spot of [rectOf(1.4, 5, 2.4, 7), rectOf(size - 2.4, 9, size - 1.4, 11)]) {
            const placement = {
                position: [(spot.x0 + spot.x1) / 2, (spot.z0 + spot.z1) / 2] as Vec2,
                turns: 1,
            } as const;
            if (context.placement.claim(spot)) addVitrine(context, placement, 1.2);
        }
        addBacklitCeiling(context, rectOf(2.4, 2.4, size - 2.4, size - 2.4), context.ceilingHeight, {
            glass: 'backlitPanesWarm',
            frame: 'galleryWhite',
            strength: 2,
        });
    },
};

/** The doorways through a pier wall: two bays, each 2.6 m wide, between piers. */
const pierBays = (): Array<{ start: number; end: number; height: number }> =>
    [3, 8.2].map((middle) => ({ start: middle - 1.3, end: middle + 1.3, height: 3.8 }));

/**
 * A stone hall: honey limestone, two walls of thick piers pierced by deep doorways, a barrel vault with a glazed
 * slot down its crown between them, a grey terrazzo floor and sculpture along the axis.
 */
const stoneHall: Archetype = {
    zone: 'gallery',
    label: 'Stone hall',
    weight: 1.2,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const springing = 4.6;
        const inset = 4;
        const radius = size / 2 - inset;
        context.raiseCeiling(springing + radius + 1);
        dressFloor(context, 'hallTerrazzo');
        dressWalls(context, 'limestone', springing + 0.2);
        for (const across of [inset, size - inset]) {
            for (const [from, to] of [
                [2.4, 4.1],
                [6.7, 9.3],
                [11.9, 13.6],
            ])
                context.placement.reserve(frame.rect([from, to], [across - 0.55, across + 0.55]));
            buildInteriorWall(context, frame.point(2.4, across), frame.point(size - 2.4, across), {
                thickness: 1.1,
                height: springing,
                openings: pierBays(),
                finish: { lower: 'limestone', upper: 'limestone', wainscotHeight: 0 },
            });
            addDropCeiling(
                context,
                across < size / 2 ? frame.rect([0, size], [0, inset]) : frame.rect([0, size], [size - inset, size]),
                springing + 0.2,
            );
        }
        const slot = 1.4;
        const pieces: Vec2[] = [
            [0, 3],
            [3, size - 3],
            [size - 3, size],
        ];
        for (const [index, piece] of pieces.entries()) {
            addBarrelVault(context, frame.rect(piece, [inset, size - inset]), frame.axis, {
                springHeight: springing,
                material: 'limestone',
                slot: index === 1 ? slot : undefined,
            });
        }
        addSkylightWell(
            context,
            frame,
            [3, size - 3],
            slot,
            springing + Math.sqrt(radius * radius - slot * slot) - 0.1,
        );
        const middle = size / 2;
        for (const along of [4.2, 8, 11.8]) {
            const at = frame.point(along, middle);
            if (!context.placement.claim({ x0: at[0] - 0.9, z0: at[1] - 0.9, x1: at[0] + 0.9, z1: at[1] + 0.9 }))
                continue;

            addStatue(
                context,
                { position: at, turns: frame.facingAlong(1) },
                {
                    pose: random.pick(['standing', 'reaching', 'armsOpen'] as const),
                    material: random.pick(['marbleStatuary', 'marbleStatuary', 'bronze'] as const),
                    plinth: 'limestone',
                    plinthHeight: 0.9,
                    scale: 1.4,
                },
            );
        }
        for (const across of [1.2, size - 1.2]) {
            const bench = {
                position: frame.point(size / 2, across),
                turns: frame.facingAcross(across < size / 2 ? 1 : -1),
            };
            if (context.placement.claim(footprintOf(bench, [2.4, 0.8]))) addGalleryBench(context, bench, 2.4);
        }
    },
};

export const galleryExtraArchetypes = { museumLibrary, panelRoom, stoneHall } satisfies Record<string, Archetype>;
