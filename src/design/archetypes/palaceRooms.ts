import type { ChunkContext } from '../../construction/ChunkContext';
import { addBacklitCeiling } from '../../construction/elements/backlit';
import { addColumn, addFountain } from '../../construction/elements/structure';
import { addWallPanel } from '../../construction/elements/wallDecor';
import {
    addArmchair,
    addBanquette,
    addBed,
    addChandelier,
    addGiltChair,
    addLampTable,
    addServiceTrolley,
    addUrn,
} from '../../construction/props/grandProps';
import {
    addBookcase,
    addDiningTable,
    addSofa,
    addStandingMirror,
    addWardrobe,
} from '../../construction/props/homeProps';
import { addDesk } from '../../construction/props/officeProps';
import {
    addCanopyFrame,
    addCardTable,
    addConsoleTable,
    addCopperPots,
    addGrandPiano,
    addHarp,
    addKitchenRange,
    addLectern,
    addLibraryLadder,
    addOrangeTree,
    addPew,
    addThrone,
} from '../../construction/props/salonProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import { addArtwork, hangPaintings, linePlinths } from '../artworks';
import type { Archetype } from './archetype';
import { alongSolidWalls, fullRect, maybeDaylight, scatter } from './grandKit';
import {
    askew,
    axisFrame,
    claimAgainstRoomWall,
    claimFreeSpot,
    gridCenters,
    preferredAxis,
    solidSides,
} from './recipes';

/** Chandeliers down the room's length, hung `drop` under the ceiling, unless the day lights it. */
const chandeliersAlong = (
    context: ChunkContext,
    spacing: number,
    drop: number,
    radius: number,
    daylit: boolean,
): void => {
    const frame = axisFrame(preferredAxis(context));
    for (const at of gridCenters(context.size, spacing))
        if (!daylit || context.random.chance(0.3))
            addChandelier(context, frame.point(at, context.size / 2), context.ceilingHeight - drop, radius);
};

/**
 * An orangery: walls of paper and leaded glass lit by the sun behind them, a roof of frosted panes, orange
 * trees in painted tubs down both sides, benches and urns, and in the middle a basin of still water.
 */
const orangery: Archetype = {
    zone: 'palace',
    label: 'Orangery',
    weight: 1.6,
    build: (context) => {
        const { random, size } = context;
        maybeDaylight(context, 1, {
            walls: random.integer(2, 3),
            glass: ['backlitLeaded', 'backlitPaper', 'backlitPanesWarm', 'backlitDappled'],
            layout: random.pick(['tall', 'wall', 'tall']),
            frame: 'gold',
        });
        addBacklitCeiling(context, { x0: 4, z0: 4, x1: size - 4, z1: size - 4 }, context.ceilingHeight, {
            glass: random.pick(['backlitLaylight', 'backlitPanesWarm'] as const),
            frame: 'gold',
            strength: 0.8,
        });
        if (random.chance(0.4)) addFountain(context, [size / 2, size / 2], random.range(1.1, 1.5));
        scatter(
            context,
            random.integer(5, 9),
            [0.5, 0.5],
            (placement) => addOrangeTree(context, placement, random.range(2.2, 3.4)),
            0.6,
        );
        scatter(context, random.integer(1, 3), [1.1, 0.4], (placement) => addBanquette(context, placement, 2));
        scatter(context, random.integer(1, 3), [0.4, 0.4], (placement) =>
            addUrn(context, placement, random.range(1.2, 1.8)),
        );
    },
};

/**
 * A throne hall: a long carpet running to a low dais with the throne on it, columns marching down either
 * side, tapestries on the walls, tall windows of leaded glass, and only a few chandeliers.
 */
const throneHall: Archetype = {
    zone: 'palace',
    label: 'Throne hall',
    weight: 1.5,
    build: (context) => {
        const { random, size, mesh } = context;
        const daylit = maybeDaylight(context, 0.7, {
            walls: 2,
            glass: ['backlitLeaded', 'backlitPanesWarm'],
            layout: 'tall',
            frame: 'gold',
        });
        const frame = axisFrame(preferredAxis(context));
        const end = random.chance(0.5);
        const dais = end
            ? frame.rect([size - 5, size - 0.3], [4.5, size - 4.5])
            : frame.rect([0.3, 5], [4.5, size - 4.5]);
        context.mesh.box('marbleWhite', [dais.x0, 0, dais.z0], [dais.x1, 0.4, dais.z1], ['bottom']);
        context.addFloorRegion(dais, 0.4);
        context.placement.reserve(dais);
        const throneAt = frame.point(end ? size - 2.5 : 2.5, size / 2);
        addThrone(context, { position: throneAt, turns: frame.facingAlong(end ? -1 : 1), elevation: 0.4 });
        mesh.level('velvet', frame.rect([2, size - 2], [size / 2 - 1.1, size / 2 + 1.1]), 0.008);
        for (let at = 3; at < size - 2; at += 3.2)
            for (const by of [3.2, size - 3.2]) {
                const centre = frame.point(at, by);
                if (context.placement.claim(rectAround(centre, 0.5)))
                    addColumn(context, centre, {
                        style: 'round',
                        radius: 0.3,
                        material: random.pick(['marbleWhite', 'grandRoseMarble'] as const),
                    });
            }
        for (const side of solidSides(context))
            for (let along = 3.2; along < size - 2; along += 4.8)
                addWallPanel(
                    context,
                    side,
                    [along - 1.1, along + 1.1],
                    [1.8, context.ceilingHeight - 1.8],
                    random.pick(['grandTapestry', 'grandTapestryBlue'] as const),
                    'gold',
                );
        chandeliersAlong(context, 5.33, 4, 1.2, daylit);
        scatter(context, random.integer(0, 2), [0.5, 0.5], (placement) => addGiltChair(context, placement));
    },
};

/**
 * A chapel: rows of pews facing an altar table at one end, a lectern at its side, and tall leaded windows
 * down the walls so bright the room needs no other light.
 */
const chapel: Archetype = {
    zone: 'palace',
    label: 'Chapel',
    weight: 1.3,
    build: (context) => {
        const { random, size } = context;
        maybeDaylight(context, 1, {
            walls: 2,
            glass: ['backlitLeaded', 'backlitLeaded', 'backlitPanesWarm'],
            layout: 'tall',
            frame: 'marbleWhite',
            strength: 1.3,
        });
        const frame = axisFrame(preferredAxis(context));
        const toEnd = random.chance(0.5) ? 1 : -1;
        const altarAt = toEnd === 1 ? size - 2.2 : 2.2;
        const altar = frame.point(altarAt, size / 2);
        if (context.placement.claim(rectAround(altar, 1.4))) {
            addConsoleTable(context, { position: altar, turns: frame.facingAlong(-toEnd as 1 | -1) }, 2.4);
            addLectern(context, {
                position: frame.point(altarAt + (toEnd === 1 ? -0.2 : 0.2), size / 2 + 2.5),
                turns: frame.facingAlong(-toEnd as 1 | -1),
            });
        }
        const rows = Math.floor((size - 8) / 1.7);
        for (let row = 0; row < rows; row++) {
            const along = toEnd === 1 ? 2.5 + row * 1.7 : size - 2.5 - row * 1.7;
            for (const by of [size / 2 - 2.6, size / 2 + 2.6]) {
                const position = frame.point(along, by);
                if (context.placement.claim(frame.rect([along - 0.5, along + 0.5], [by - 1.1, by + 1.1])))
                    addPew(
                        context,
                        { position, turns: frame.facingAlong(toEnd === 1 ? 1 : -1), pose: askew(random, 0.02) },
                        2,
                    );
            }
        }
        scatter(context, random.integer(0, 2), [0.4, 0.4], (placement) => addUrn(context, placement, 1.4));
    },
};

/**
 * A library two bookcases high along every wall, a rolling ladder at each, reading tables under a high
 * clerestory of frosted glass, leather armchairs and now and then a desk with a lamp.
 */
const library: Archetype = {
    zone: 'palace',
    label: 'Library',
    weight: 1.6,
    build: (context) => {
        const { random } = context;
        const daylit = maybeDaylight(context, 0.8, {
            walls: 2,
            glass: ['backlitMilk', 'backlitReeded', 'backlitPanesWarm'],
            layout: 'clerestory',
            frame: 'grandEbony',
        });
        const wood = random.pick(['grandOak', 'grandEbony', 'woodPanel'] as const);
        alongSolidWalls(context, 1.7, [1.6, 0.45], (position, turns) => {
            addBookcase(context, { position, turns }, 1.6, wood);
            addBookcase(context, { position, turns, elevation: 2.1 }, 1.6, wood);
        });
        alongSolidWalls(context, 8, [1, 0.5], (position, turns) => {
            if (random.chance(0.5)) addLibraryLadder(context, { position, turns }, 3.8);
        });
        scatter(
            context,
            random.integer(1, 3),
            [1.1, 0.8],
            (placement) => addDesk(context, { ...placement, turns: random.pick([0, 1, 2, 3]) }, 1.8, 0.9),
            0.7,
        );
        scatter(context, random.integer(2, 4), [0.5, 0.5], (placement) =>
            addArmchair(context, placement, random.pick(['grandLeather', 'grandVelvetGreen'] as const)),
        );
        scatter(context, random.integer(0, 2), [0.5, 0.5], (placement) => addLampTable(context, placement, !daylit));
        chandeliersAlong(context, 8, 3.5, 0.9, daylit);
    },
};

/**
 * A portrait gallery: a long hall with a luminous strip down the middle of its roof, paintings in gilt
 * frames hung three high on both walls, busts on plinths and velvet benches to sit before them.
 */
const portraitGallery: Archetype = {
    zone: 'palace',
    label: 'Portrait gallery',
    weight: 1.6,
    build: (context) => {
        const { random, size } = context;
        const frame = axisFrame(preferredAxis(context));
        const strip = frame.rect([1, size - 1], [size / 2 - 2, size / 2 + 2]);
        addBacklitCeiling(context, strip, context.ceilingHeight, {
            glass: 'backlitLaylight',
            frame: 'gold',
            strength: 1,
        });
        hangPaintings(context, random, { count: random.integer(6, 10), frame: 'gold', width: [1, 2.2], centre: 2.8 });
        hangPaintings(context, random, { count: random.integer(3, 5), frame: 'gold', width: [0.6, 1], centre: 4.8 });
        linePlinths(context, random, random.integer(2, 4));
        for (const sign of [-1, 1] as const)
            if (
                context.placement.claim(
                    frame.rect(
                        [size / 2 - 2, size / 2 + 2],
                        [size / 2 + sign * 4.6 - 0.5, size / 2 + sign * 4.6 + 0.5],
                    ),
                )
            )
                addBanquette(
                    context,
                    {
                        position: frame.point(size / 2, size / 2 + sign * 4.6),
                        turns: frame.facingAcross(-sign as 1 | -1),
                    },
                    2.4,
                );
        if (random.chance(0.4)) addArtwork(context, random, 'large');
    },
};

/**
 * A music salon: a concert grand with its lid up, a harp beside it, rows of gilt chairs set out for an
 * audience that left, music stands and a pair of chandeliers.
 */
const musicSalon: Archetype = {
    zone: 'palace',
    label: 'Music salon',
    weight: 1.4,
    build: (context) => {
        const { random, size } = context;
        const daylit = maybeDaylight(context, 0.4, {
            walls: 1,
            glass: 'backlitPanesWarm',
            layout: 'tall',
            frame: 'gold',
        });
        const frame = axisFrame(preferredAxis(context));
        const stage = frame.point(3.2, size / 2);
        if (context.placement.claim(rectAround(stage, 1.6, 2.2)))
            addGrandPiano(context, { position: stage, turns: frame.facingAlong(1) });
        const harp = frame.point(3.4, size / 2 + 2.7);
        if (context.placement.claim(rectAround(harp, 0.5)))
            addHarp(context, { position: harp, turns: frame.facingAlong(1) });
        for (let row = 0; row < 3; row++)
            for (let seat = -3; seat <= 3; seat++) {
                if (seat === 0 || random.chance(0.12)) continue;

                const position = frame.point(7 + row * 1.7, size / 2 + seat * 0.75);
                if (context.placement.claim(rectAround(position, 0.3)))
                    addGiltChair(
                        context,
                        { position, turns: frame.facingAlong(-1), pose: askew(random, 0.08) },
                        row === 3 && random.chance(0.1),
                    );
            }
        chandeliersAlong(context, 8, 3.6, 1.1, daylit);
        scatter(context, random.integer(0, 2), [0.5, 0.5], (placement) => addUrn(context, placement, 1.5));
    },
};

/**
 * A palace kitchen: a range the width of a cart along one wall, copper pots on every hook, scrubbed
 * tables down the middle, high reeded windows and sacks of flour. Nobody has cooked in it for years.
 */
const palaceKitchen: Archetype = {
    zone: 'palace',
    label: 'Palace kitchen',
    weight: 1,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick([5.5, 6.5]));
        const daylit = maybeDaylight(context, 0.6, {
            walls: 1,
            glass: ['backlitReeded', 'backlitMilk'],
            layout: 'clerestory',
            frame: 'metalDark',
        });
        const room = fullRect(context);
        const sides = solidSides(context);
        if (sides.length) {
            const range = claimAgainstRoomWall(
                context,
                room,
                random.pick(sides),
                [1.8, 1.0],
                0.45,
                random.range(-3, 3),
            );
            if (range) addKitchenRange(context, range);
        }
        const frame = axisFrame(preferredAxis(context));
        for (const by of [size / 2 - 2.2, size / 2 + 2.2]) {
            const position = frame.point(size / 2, by);
            if (context.placement.claim(frame.rect([size / 2 - 3, size / 2 + 3], [by - 0.7, by + 0.7])))
                addDiningTable(
                    context,
                    { position, turns: frame.axis === 'x' ? 0 : 1 },
                    { seats: 8, material: 'grandOak', chairs: false },
                );
        }
        alongSolidWalls(context, 2.6, [1, 0.6], (position, turns) => {
            if (random.chance(0.4)) addCopperPots(context, { position, turns });
        });
        scatter(context, random.integer(1, 3), [0.6, 0.45], (placement) => addServiceTrolley(context, placement));
        if (!daylit)
            for (const at of gridCenters(size, 5.4)) addChandelier(context, [at, at], context.ceilingHeight - 1.6, 0.5);
    },
};

/**
 * A state bedroom: a four-poster on a dais behind curtains, a chaise and a wardrobe, a dressing table with a
 * standing glass, a card table by the window where the court played at its waking.
 */
const stateBedroom: Archetype = {
    zone: 'palace',
    label: 'State bedroom',
    weight: 1.2,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick([5.5, 6.5]));
        const daylit = maybeDaylight(context, 0.6, {
            walls: 1,
            glass: ['backlitPaper', 'backlitPanesWarm'],
            layout: 'tall',
            frame: 'gold',
        });
        const frame = axisFrame(preferredAxis(context));
        const bedAt = frame.point(3.2, size / 2);
        const dais = frame.rect([1.2, 5.2], [size / 2 - 2, size / 2 + 2]);
        if (context.placement.claim(dais)) {
            context.mesh.box('marbleWhite', [dais.x0, 0, dais.z0], [dais.x1, 0.3, dais.z1], ['bottom']);
            context.addFloorRegion(dais, 0.3);
            const turns = frame.facingAlong(1);
            addCanopyFrame(context, { position: bedAt, turns, elevation: 0.3 });
            addBed(context, { position: bedAt, turns, elevation: 0.3 }, 'velvet');
        }
        scatter(context, 1, [1.1, 0.5], (placement) => addSofa(context, placement, 'grandSilkRose', 1.8));
        alongSolidWalls(context, 3.2, [1.4, 0.6], (position, turns) => {
            const roll = random.next();
            if (roll < 0.25) addWardrobe(context, { position, turns }, 'grandOak');
            else if (roll < 0.5) addConsoleTable(context, { position, turns }, 1.2);
            else if (roll < 0.62) addStandingMirror(context, { position, turns });
        });
        scatter(context, random.integer(0, 1), [0.7, 0.7], (placement) => addCardTable(context, placement));
        if (!daylit) addChandelier(context, [size / 2, size / 2], context.ceilingHeight - 2.6, 0.9);
    },
};

/**
 * Gilded ring: forty chairs set in rings round a vacant middle, the throne, a lamp table and a mirror
 * among them, every one come apart in its own way.
 */
const gildedRing: Archetype = {
    zone: 'palace',
    label: 'Gilded ring',
    weight: 0.7,
    build: (context) => {
        const { random, size } = context;
        const middle: Vec2 = [size / 2, size / 2];
        for (const [ring, count] of [
            [3.4, 6],
            [5.2, 8],
        ] as const)
            for (let seat = 0; seat < count; seat++) {
                const angle = (seat / count) * Math.PI * 2 + ring;
                const position: Vec2 = [middle[0] + Math.sin(angle) * ring, middle[1] + Math.cos(angle) * ring];
                if (!context.placement.claim(rectAround(position, 0.4))) continue;

                addGiltChair(context, {
                    position,
                    turns: 0,
                    pose: { yaw: angle + Math.PI },
                    decay: random.chance(0.25) ? randomPropDecay(random) : 'whole',
                });
            }
        if (context.placement.claim(rectAround(middle, 1.2)))
            addThrone(context, { position: middle, turns: 0, decay: randomPropDecay(random) });
        addChandelier(context, middle, context.ceilingHeight - 3.6, 1.4);
        scatter(context, 2, [0.5, 0.5], (placement) =>
            addStandingMirror(context, { ...placement, decay: randomPropDecay(random) }),
        );
        void claimFreeSpot;
    },
};

export const palaceRoomArchetypes = {
    orangery,
    throneHall,
    chapel,
    library,
    portraitGallery,
    musicSalon,
    palaceKitchen,
    stateBedroom,
    gildedRing,
} satisfies Record<string, Archetype>;
