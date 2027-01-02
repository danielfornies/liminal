import type { ChunkContext } from '../../construction/ChunkContext';
import { wallFrame } from '../../construction/elements/levels';
import { drawBalustrade, drawGrille, mallHall, mallLookOf } from '../../construction/elements/mallHall';
import { addEdgeGuard } from '../../construction/elements/organic';
import { addFlight, flightLength } from '../../construction/elements/stairs';
import { addFoodCourtTable, addTrayReturn } from '../../construction/props/arcadeProps';
import { addStreetBin } from '../../construction/props/cityProps';
import {
    addCoinHorse,
    addMallFountain,
    addPhotoBooth,
    addStall,
    mallFountainRadius,
    photoBoothSize,
    stallSize,
} from '../../construction/props/mallProps';
import { addGlassBalustrade } from '../../construction/props/modernMetroProps';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { WearState } from '../wear';
import type { Archetype } from './archetype';
import { concourse, mallLamps, mallStateOf, mallStream, placePlanter } from './mallKit';
import { type AxisFrame, alongHeading, fixtureState, footprintOf } from './recipes';

/**
 * A shopping mall on a grey afternoon (`design/mallHalls.ts`): one long floor under glass between two storeys of shops, and at every court
 * something that people used to meet at. **No name, number, word or price stands anywhere in it.**
 */

/** A length of the concourse with nothing on it but planters to sit round, and a bin. */
const mallWalk = concourse('The long walk between the shops', 5, (context, frame) => {
    const { random, size, placement } = context;
    const middle = size / 2;
    const isPair = random.chance(0.45);
    if (isPair)
        for (const along of [3.9, size - 3.9]) placePlanter(context, frame, frame.point(along, middle), [2.2, 1.1]);
    else placePlanter(context, frame, frame.point(middle, middle), [4.4, 1.3]);
    const bin = frame.point(isPair ? middle : 2.2, middle);
    if (placement.claim(rectAround(bin, 0.35), { borderMargin: 0.3 }))
        addStreetBin(context, { position: bin, turns: 0 });
});

/** Stalls down the middle of the floor, rented by the week to people who are not coming back for what is under the sheets. */
const mallStalls = concourse('Stalls under sheets', 1.7, (context, frame) => {
    const { size } = context;
    const stock = mallStream(context, 'stalls');
    for (const along of [3, 8, 13]) {
        if (stock.chance(0.14)) continue;

        const at: PropPlacement = {
            position: frame.point(along, size / 2 + stock.range(-0.5, 0.5)),
            turns: frame.axis === 'x' ? 0 : 1,
            pose: { yaw: stock.range(-0.06, 0.06) },
        };
        if (context.placement.claim(footprintOf(at, stallSize), { borderMargin: 0.4 })) addStall(context, at, stock);
    }
});

/** Horses to be ridden for a coin, in a row where whoever was shopping could see them, and a booth to have one's picture taken in. */
const mallRides = concourse('Horses for a coin', 1.1, (context, frame) => {
    const { size, placement } = context;
    const stock = mallStream(context, 'rides');
    const middle = size / 2;
    for (const along of [5.6, 8, 10.4]) {
        const horse: PropPlacement = {
            position: frame.point(along, middle + 0.6),
            turns: frame.facingAcross(1),
            pose: { yaw: -Math.PI / 2 },
        };
        if (placement.claim(rectAround(horse.position, 0.95), { borderMargin: 0.3 }))
            addCoinHorse(context, horse, stock);
    }
    const booth: PropPlacement = { position: frame.point(2.4, middle), turns: frame.facingAlong(-1) };
    if (placement.claim(footprintOf(booth, photoBoothSize), { borderMargin: 0.5 }))
        addPhotoBooth(
            context,
            booth,
            stock.chance({ kept: 0.9, tired: 0.6, left: 0.35, wrecked: 0.2 }[mallStateOf(context)]),
        );
    context.addSight(frame.point(middle, middle), 2, 'nostalgic');
});

/** The fountain everybody said they would meet at, dry, with the coins still in it. */
const mallFountain = concourse('The fountain', 1.6, (context, frame) => {
    const { size, placement } = context;
    const middle: Vec2 = [size / 2, size / 2];
    placement.claim(rectAround(middle, mallFountainRadius + 0.1), { borderMargin: 0 });
    addMallFountain(
        context,
        { position: middle, turns: 0 },
        {
            cladding: mallLookOf(context).band,
            coins: { kept: 140, tired: 90, left: 40, wrecked: 6 }[mallStateOf(context)],
            random: mallStream(context, 'coins'),
        },
    );
    for (const along of [2.4, size - 2.4]) placePlanter(context, frame, frame.point(along, size / 2), [1.6, 1]);
    context.addSight(middle, 3, 'nostalgic');
});

/** Tables with their stools bolted to them, for hundreds, before a row of counters whose boards are lit and have nothing on them. */
const mallFoodCourt = concourse(
    'The food court',
    2,
    (context, frame) => {
        const { size, placement } = context;
        for (const along of [2.1, 5, 8, 11, 13.9])
            for (const across of [5.7, 8, 10.3]) {
                const at = frame.point(along, across);
                if (placement.claim(rectAround(at, 0.95), { borderMargin: 0.2 }))
                    addFoodCourtTable(context, { position: at, turns: 0 });
            }
        const trays: PropPlacement = { position: frame.point(size / 3, 4), turns: frame.facingAcross(1) };
        if (placement.claim(rectAround(trays.position, 0.5), { borderMargin: 0.3 })) addTrayReturn(context, trays);
        context.addSight([size / 2, size / 2], 3, 'sombre');
    },
    { counters: true },
);

/** The escalators in the middle of a court: how wide each is, how deep their treads are, and where the bridge they go up to lies along the floor. */
const escalators = { width: 1, apart: 1.24, tread: 0.3, bridge: [11.3, 13.7] } as const;

/** The share of the glass along the escalators that has been broken. */
const brokenSides: Record<WearState, number> = { kept: 0, tired: 0, left: 0.15, wrecked: 0.5 };

/** The two escalators up to the bridge, side by side. Both have stopped, so they both go up. */
const layEscalators = (context: ChunkContext, frame: AxisFrame): void => {
    const { random, size } = context;
    const { width, apart, tread, bridge } = escalators;
    const { storey } = mallHall;
    const run = flightLength(storey, tread);
    const foot = bridge[0] - run;
    for (const hand of [-1, 1])
        addFlight(context, {
            start: frame.point(foot, size / 2 + (hand * apart) / 2),
            heading: alongHeading(frame),
            width,
            from: 0,
            to: storey,
            tread,
            material: 'metalDark',
            sideMaterial: mallLookOf(context).fascia,
            finish: { form: 'combed', trim: 'metalPaint' },
            support: { kind: 'solid', base: 0 },
            left: false,
            right: false,
        });
    const glass = mallStream(context, 'escalators');
    for (const aside of [-apart, 0, apart]) {
        const [low, high] = [frame.point(foot, size / 2 + aside), frame.point(bridge[0], size / 2 + aside)];
        addEdgeGuard(context, low, high, [0, storey], { style: 'none' });
        addGlassBalustrade(
            context,
            { foot: [low[0], 0, low[1]], head: [high[0], storey, high[1]] },
            {
                lamps: fixtureState(random, mallLamps(context)),
                broken: brokenSides[mallStateOf(context)],
                random: glass,
            },
        );
    }
    context.placement.claim(frame.rect([foot - 1.1, bridge[0]], [size / 2 - apart - 0.1, size / 2 + apart + 0.1]), {
        borderMargin: 0,
    });
};

/**
 * Lays the floors upstairs that can be walked on here: both galleries, as far as the grilles that were let down across them, and the bridge the
 * escalators come up to.
 */
const openGalleries = (context: ChunkContext, frame: AxisFrame): void => {
    const { mesh, size, info } = context;
    const { front, gallery, storey, soffit } = mallHall;
    const { bridge, apart } = escalators;
    const look = mallLookOf(context);
    const [near, far] = [gallery - 0.04, size - gallery + 0.04];
    for (const side of frame.acrossSides) {
        const wall = wallFrame(side);
        context.addFloorRegion(wall.rect([0.2, size - 0.2], [front, gallery]), storey);
        context.addSegmentCollider(wall.point(0, front - 0.05), wall.point(size, front - 0.05), 0.08, {
            bottom: storey - 0.3,
            top: storey + 3.2,
        });
        for (const along of [0.16, size - 0.16]) {
            const at = (out: number, up: number): Vec3 => {
                const [x, z] = wall.point(along, out);
                return [x, up, z];
            };
            drawGrille(mesh, at, [front, gallery - 0.05], [storey + 0.02, storey + 2.7]);
            mesh.tube('metalPaint', at(front, storey + 2.78), at(gallery - 0.05, storey + 2.78), 0.13, 10, true);
            context.addSegmentCollider(wall.point(along, front), wall.point(along, gallery), 0.05, {
                bottom: storey - 0.3,
                top: storey + 3,
            });
        }
        for (const [from, to] of [
            [0, bridge[0]],
            [bridge[1], size],
        ])
            addEdgeGuard(context, wall.point(from, gallery - 0.04), wall.point(to, gallery - 0.04), storey, {
                style: 'none',
            });
    }
    const deck = frame.rect([...bridge], [gallery, size - gallery]);
    mesh.level(info.zone.materials.floor, deck, storey);
    mesh.level('ceilingTile', deck, soffit, 'down');
    context.addFloorRegion(frame.rect([...bridge], [gallery - 0.1, size - gallery + 0.1]), storey);
    for (const [along, out] of [
        [bridge[0], -1],
        [bridge[1], 1],
    ]) {
        const edge = frame.rect(
            [Math.min(along, along - out * 0.07), Math.max(along, along - out * 0.07)],
            [gallery, size - gallery],
        );
        mesh.box(look.fascia, [edge.x0, soffit - 0.06, edge.z0], [edge.x1, storey + 0.06, edge.z1]);
    }
    const guard = (along: number, from: number, to: number): void => {
        const [a, b] = [frame.point(along, from), frame.point(along, to)];
        drawBalustrade(mesh, a, b, storey, look.rail);
        addEdgeGuard(context, a, b, storey, { style: 'none' });
    };
    guard(bridge[1] - 0.04, near, far);
    guard(bridge[0] + 0.04, near, size / 2 - apart);
    guard(bridge[0] + 0.04, size / 2 + apart, far);
};

/** A court with its escalators stopped, and a bridge over it from one gallery to the other. Upstairs the grilles are down. */
const mallEscalators: Archetype = concourse('Escalators to the upper floor', 3, (context, frame) => {
    const { size } = context;
    layEscalators(context, frame);
    openGalleries(context, frame);
    context.addSight([size / 2, size / 2], 3, 'sombre');
});

export const mallArchetypes = {
    mallWalk,
    mallStalls,
    mallRides,
    mallFountain,
    mallFoodCourt,
    mallEscalators,
} satisfies Record<string, Archetype>;
