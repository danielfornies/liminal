import type { ChunkContext } from '../../construction/ChunkContext';
import { addBacklitCeiling } from '../../construction/elements/backlit';
import { addFountain } from '../../construction/elements/structure';
import { addDropCeiling } from '../../construction/elements/vaults';
import { addWallPanel } from '../../construction/elements/wallDecor';
import {
    addBanquette,
    addChandelier,
    addFlushLight,
    addLampTable,
    addLuggageCart,
    addReceptionDesk,
    addUrn,
} from '../../construction/props/grandProps';
import { addGrandfatherClock } from '../../construction/props/homeProps';
import { addConsoleTable, addOrangeTree, addWickerChair } from '../../construction/props/salonProps';
import { addPlant } from '../../construction/props/spaProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import { rectAround, rectOf } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { oppositeSide, type Side, sides } from '../../types/world';
import type { Archetype } from './archetype';
import { alongSolidWalls, maybeDaylight, rankOf } from './grandKit';
import { addCeilingGlobe } from './planRecipes';
import { askew, claimFreeSpot, gridCenters, solidSides, turnsToward } from './recipes';

/** A tall panel of lift doors, a pair in brushed steel and brass, with the indicator above it, in the wall at `side`. */
const liftDoors = (context: ChunkContext, side: 'n' | 'e' | 's' | 'w', centre: number): boolean => {
    const door = addWallPanel(context, side, [centre - 0.55, centre + 0.55], [0, 2.3], 'chrome', 'brass', {
        style: 'metal',
        motion: 'slide',
    });
    if (door) addWallPanel(context, side, [centre - 0.15, centre + 0.15], [2.5, 2.65], 'brass', 'brass');
    return door;
};

/** A point `along` the edge wall at `side` and `depth` out from it into the chunk, and the way a prop there faces. */
const nearWall = (size: number, side: Side, along: number, depth: number): { position: Vec2; heading: Vec2 } => {
    const near: Record<Side, { position: Vec2; heading: Vec2 }> = {
        n: { position: [along, depth], heading: [0, 1] },
        s: { position: [along, size - depth], heading: [0, -1] },
        w: { position: [depth, along], heading: [1, 0] },
        e: { position: [size - depth, along], heading: [-1, 0] },
    };
    return near[side];
};

/** The floor `depth` deep against the wall at `side`, from `from` to `to` along it. */
const wallStrip = (size: number, side: Side, [from, to]: Vec2, depth: number): Rect => {
    const strips: Record<Side, Rect> = {
        n: rectOf(from, 0, to, depth),
        s: rectOf(from, size - depth, to, size),
        w: rectOf(0, from, depth, to),
        e: rectOf(size - depth, from, size, to),
    };
    return strips[side];
};

/**
 * A lift lobby: a landing three metres deep under a lowered ceiling along one wall, a bank of two to four lifts
 * in steel and brass with call plates between them and the stair door at its end, and across from it a
 * console under a mirror, a banquette for the waiting and a green plant.
 */
const liftLobby: Archetype = {
    zone: 'hotel',
    label: 'Lift lobby',
    weight: 1.1,
    build: (context) => {
        const { random, size } = context;
        const solid = solidSides(context);
        const stretches = sides.flatMap((side): { side: Side; span: Vec2 }[] => {
            const { shape } = context.info.edges[side];
            if (shape.kind === 'open') return [];
            if (shape.kind === 'wall') return [{ side, span: [0.5, size - 0.5] }];

            const spans: Vec2[] = [
                [0.5, shape.start - 0.5],
                [shape.end + 0.5, size - 0.5],
            ];
            return spans.map((span) => ({ side, span }));
        });
        const fitting = stretches.filter(({ span }) => span[1] - span[0] >= 2 * 2.4 + 1.9);
        const bank = fitting.length > 0 ? random.pick(fitting) : undefined;
        const bankSide = bank?.side;
        if (bank && bankSide) {
            const lifts = random.integer(2, Math.min(4, Math.floor((bank.span[1] - bank.span[0] - 1.9) / 2.4)));
            const length = lifts * 2.4 + 1.9;
            const start = random.range(bank.span[0], bank.span[1] - length);
            const landing = wallStrip(size, bankSide, [start, start + length], 3.2);
            const landingCeiling = context.ceilingHeight - 0.45;
            addDropCeiling(context, landing, landingCeiling);
            context.placement.reserve(landing);
            for (let lift = 0; lift < lifts; lift++) {
                const at = start + 1.2 + lift * 2.4;
                liftDoors(context, bankSide, at);
                if (lift < lifts - 1)
                    addWallPanel(context, bankSide, [at + 1.14, at + 1.26], [0.95, 1.25], 'brass', 'metalDark');
                addCeilingGlobe(
                    context,
                    nearWall(size, bankSide, at, 1.6).position,
                    landingCeiling,
                    random.chance(0.15) ? 'dead' : 'lit',
                );
            }
            addWallPanel(
                context,
                bankSide,
                [start + length - 1.15, start + length - 0.25],
                [0, 2.1],
                'woodPanel',
                'doorFrame',
                { style: 'panel' },
            );
            const facing = oppositeSide[bankSide];
            const middle = start + length / 2;
            if (solid.includes(facing)) {
                const console = nearWall(size, facing, middle, 0.4);
                const turns = turnsToward(console.heading);
                if (context.placement.claim(rectAround(console.position, 0.8, 0.8)))
                    addConsoleTable(context, { position: console.position, turns }, 1.4);
                addWallPanel(context, facing, [middle - 0.6, middle + 0.6], [0.9, 2.2], 'chrome', 'brass');
            }
            const bench = nearWall(size, bankSide, middle, 5.4);
            const wide = bankSide === 'n' || bankSide === 's';
            if (context.placement.claim(rectAround(bench.position, wide ? 1.3 : 0.5, wide ? 0.5 : 1.3)))
                addBanquette(
                    context,
                    { position: bench.position, turns: turnsToward([-bench.heading[0], -bench.heading[1]]) },
                    2.4,
                );
        }
        alongSolidWalls(context, 4.5, [1.4, 0.5], (position, turns) => {
            const roll = random.next();
            if (roll < 0.35) addPlant(context, { position, turns }, random.range(1.3, 1.9));
            else if (roll < 0.55) addGrandfatherClock(context, { position, turns });
            else if (roll < 0.7) addUrn(context, { position, turns }, random.range(1.2, 1.6));
        });
        addChandelier(context, [size / 2, size / 2], context.ceilingHeight - 0.9, 0.5);
    },
};

/**
 * A conservatory: a roof of leaded or warm glass lit from above, the walls glass too, orange trees in tubs,
 * wicker chairs round little tables, now and then a basin of still water. No lamps; the sun is all it has.
 */
const conservatory: Archetype = {
    zone: 'hotel',
    label: 'Conservatory',
    weight: 1.2,
    build: (context) => {
        const { random, size } = context;
        context.raiseCeiling(random.pick([4.6, 5.4]));
        const glass = random.pick(['backlitLeaded', 'backlitPanesWarm', 'backlitDappled'] as const);
        addBacklitCeiling(context, { x0: 3, z0: 3, x1: size - 3, z1: size - 3 }, context.ceilingHeight, {
            glass,
            frame: 'brass',
            strength: 1.1,
        });
        maybeDaylight(context, 0.8, {
            walls: 1,
            glass: ['backlitPanesWarm', 'backlitDappled'],
            layout: 'tall',
            frame: 'brass',
        });
        if (random.chance(0.4)) addFountain(context, [size / 2, size / 2], random.range(1.2, 1.7));
        rankOf(
            context,
            random.integer(3, 6),
            [0.45, 0.45],
            (placement) => addOrangeTree(context, placement, random.range(1.8, 2.8)),
            0.6,
        );
        for (let group = 0; group < random.integer(2, 4); group++) {
            const centre = claimFreeSpot(context, random, [1.2, 1.2], { clearance: 0.4, margin: 1.4 });
            if (!centre) break;

            addLampTable(context, { position: centre, turns: 0 }, false);
            for (const sign of [-1, 1] as const)
                if (random.chance(0.8))
                    addWickerChair(context, {
                        position: [centre[0] + sign * 0.9, centre[1]],
                        turns: sign > 0 ? 3 : 1,
                        pose: askew(random, 0.4),
                    });
        }
        rankOf(
            context,
            random.integer(2, 4),
            [0.4, 0.4],
            (placement) => addPlant(context, placement, random.range(1.4, 2.2)),
            0.5,
        );
    },
};

/**
 * Reception without end: desks standing in a ring and in rows, each with its bell and ledger, a rank of
 * luggage carts between, every piece come apart in its own way as if the clerk had never
 * finished a sentence.
 */
const receptionEchoes: Archetype = {
    zone: 'hotel',
    label: 'Reception of echoes',
    weight: 0.7,
    build: (context) => {
        const { random, size } = context;
        const middle = size / 2;
        for (let desk = 0; desk < 5; desk++) {
            const angle = (desk / 5) * Math.PI * 2;
            const position: Vec2 = [middle + Math.sin(angle) * 5.2, middle + Math.cos(angle) * 5.2];
            if (!context.placement.claim(rectAround(position, 2.4))) continue;

            addReceptionDesk(
                context,
                { position, turns: turnsToward([-Math.sin(angle), -Math.cos(angle)]), decay: randomPropDecay(random) },
                3.6,
            );
        }
        rankOf(context, random.integer(3, 6), [0.6, 0.45], (placement) =>
            addLuggageCart(context, { ...placement, decay: randomPropDecay(random) }),
        );
        addChandelier(context, [middle, middle], context.ceilingHeight - 1.0, 1.0);
        for (const at of gridCenters(size, 5.4)) addFlushLight(context, [at, at], 5);
        context.addSight([middle, middle], 3, 'wondrous');
        rankOf(context, 2, [0.5, 0.5], (placement) =>
            addUrn(context, { ...placement, decay: randomPropDecay(random) }, 1.4),
        );
    },
};

export const hotelRoomArchetypes = {
    hotelLiftLobby: liftLobby,
    conservatory,
    receptionEchoes,
} satisfies Record<string, Archetype>;
