import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp } from '../../shared/math';
import type { Vec2 } from '../../types/geometry';
import type { WallOrder, WallTrim, ZoneDefinition } from '../../types/zones';
import type { ChunkContext } from '../ChunkContext';
import type { WallRun } from '../walls';

/**
 * The mouldings each order runs along its walls: skirtings, rails, string courses, beams and cornices.
 * Round a room's edge walls they sweep round its corners (`wallOrders.ts`); along a wall inside it they run
 * down both faces between its openings (`mouldWallRun`).
 */

/**
 * A moulding's section, `[out, height]` points from the wall round to the wall, and what it is made of.
 * Mouldings `on` all walls run down partitions too; the finer ones, on `edges`, only round the room.
 */
export type Moulding = { outline: Vec2[]; material: MaterialKey; on: 'all' | 'edges' };

/** A plain band `depth` proud of the wall between `heights`, its edges cut square. */
const band = ([bottom, top]: Vec2, depth: number): Vec2[] => [
    [0, bottom],
    [depth, bottom],
    [depth, top],
    [0, top],
];

/**
 * A cornice whose top lies at `top`: a fascia `depth` deep, stepping out over `height` through a bed
 * moulding to a corona and a cap reaching `reach` out from the wall.
 */
const cornice = (top: number, height: number, depth: number, reach: number): Vec2[] => [
    [0, top - height],
    [depth, top - height],
    [depth, top - height * 0.8],
    [depth + 0.008, top - height * 0.78],
    [depth + 0.008, top - height * 0.7],
    [depth, top - height * 0.68],
    [depth, top - height * 0.62],
    [lerp(depth, reach, 0.18), top - height * 0.58],
    [lerp(depth, reach, 0.35), top - height * 0.5],
    [lerp(depth, reach, 0.6), top - height * 0.4],
    [reach - 0.03, top - height * 0.25],
    [reach, top - height * 0.25],
    [reach, top - height * 0.14],
    [reach - 0.012, top - height * 0.12],
    [reach, top - height * 0.1],
    [reach, top - height * 0.06],
    [reach - 0.02, top],
    [0, top],
];

/** A rail at `height`, `depth` proud and `size` tall: a fillet, a rounded nose and a fillet. */
const rail = (height: number, depth: number, size: number): Vec2[] => [
    [0, height - size / 2],
    [depth * 0.45, height - size / 2],
    [depth * 0.6, height - size * 0.4],
    [depth * 0.6, height - size * 0.3],
    [depth, height - size / 5],
    [depth, height + size / 5],
    [depth * 0.82, height + size * 0.32],
    [depth * 0.6, height + size * 0.34],
    [depth * 0.55, height + size / 2],
    [0, height + size / 2],
];

/** A skirting `height` tall and `depth` thick, its top bevelled back to the wall. */
const skirting = (height: number, depth: number): Vec2[] => [
    [0, 0.003],
    [depth, 0.003],
    [depth, height * 0.55],
    [depth * 0.82, height * 0.58],
    [depth * 0.82, height - depth * 1.4],
    [depth, height - depth],
    [depth * 0.4, height],
    [0, height],
];

/** How far the classical entablature reaches below the springing: architrave, frieze and cornice. */
export const entablatureHeight = 0.9;

/** How far the basilica's colossal one does. */
export const colossalEntablatureHeight = 1.7;

/** How tall the concrete halls' downstand beam is, under the springing. */
export const beamHeight = 0.65;

/** The impost band the baths' piers rise to, under the springing. */
export const impostHeight = 0.32;

/** How tall the amber halls' cavetto is, under the springing. */
export const cavettoHeight = 0.95;

/** Ledges across the megastructure's walls every `spacing` metres below the springing, none low down. */
const ledgeHeights = (springing: number, spacing: number): number[] =>
    Array.from(
        { length: Math.floor((springing - 2) / spacing) },
        (_, index) => springing - (index + 1) * spacing,
    ).filter((height) => height > 4);

type MouldingsOf = (zone: ZoneDefinition, springing: number) => Moulding[];

/**
 * A skirting, a gilt dado rail, and the entablature under the springing, `entablature` tall and standing `scale` times as
 * far out as the palace's.
 */
const classicalMouldings = (
    { materials, wainscotHeight }: ZoneDefinition,
    top: number,
    { entablature, scale }: { entablature: number; scale: number },
): Moulding[] => {
    const bottom = top - entablature;
    const [step, crown] = [0.22 * scale, 0.42 * scale];
    const gilt = scale > 1 ? 'basilicaGold' : 'gold';
    return [
        { outline: skirting(0.24 * scale, 0.04 * scale), material: materials.wallLower, on: 'all' },
        ...(wainscotHeight > 0.5
            ? [{ outline: rail(wainscotHeight, 0.07, 0.09), material: gilt, on: 'edges' } as const]
            : []),
        {
            // The architrave, the frieze set back from it and the cornice stepping out over both.
            outline: [
                [0, bottom],
                [0.24 * scale, bottom],
                [0.24 * scale, bottom + step],
                [0.2 * scale, bottom + step],
                [0.2 * scale, top - crown],
                ...cornice(top, crown, 0.24 * scale, 0.52 * scale).slice(1),
            ],
            material: scale > 1 ? 'basilicaLeaf' : materials.wallLower,
            on: 'all',
        },
        { outline: rail(bottom + step, 0.24 * scale + 0.02, 0.04 * scale), material: gilt, on: 'edges' },
        // The colossal one is gilded from end to end, but for a frieze of the lower wall's marble.
        ...(scale > 1
            ? [
                  {
                      outline: band([bottom + step + 0.06, top - crown - 0.04], 0.2 * scale + 0.02),
                      material: materials.wallLower,
                      on: 'edges',
                  } as const,
              ]
            : []),
    ];
};

/** Each order's mouldings, for a wall in `zone`'s finish rising plumb to `springing`. */
const orderMouldings = {
    classical: (zone, top) => classicalMouldings(zone, top, { entablature: entablatureHeight, scale: 1 }),
    colossal: (zone, top) => classicalMouldings(zone, top, { entablature: colossalEntablatureHeight, scale: 1.9 }),
    panelled: ({ materials, wainscotHeight }, top) => [
        { outline: skirting(0.18, 0.025), material: 'walnut', on: 'all' },
        ...(wainscotHeight > 0.5
            ? [{ outline: rail(wainscotHeight, 0.045, 0.07), material: 'walnut', on: 'edges' } as const]
            : []),
        ...(top - wainscotHeight > 1.6
            ? [{ outline: rail(top - 0.4, 0.03, 0.04), material: 'walnut', on: 'edges' } as const]
            : []),
        {
            // A small cornice: a fascia, and a bed moulding sloping out to a square cap.
            outline: [
                [0, top - 0.16],
                [0.04, top - 0.16],
                [0.04, top - 0.09],
                [0.12, top - 0.03],
                [0.12, top],
                [0, top],
            ],
            material: materials.ceiling,
            on: 'all',
        },
    ],
    stepped: ({ materials }, top) => {
        // A torus roll under a cavetto flaring out to a square fillet, as if cut from one block.
        const curve = Array.from({ length: 6 }, (_, index): Vec2 => {
            const angle = (index / 5) * (Math.PI / 2);
            return [0.62 - 0.5 * Math.cos(angle), top - 0.72 + 0.5 * Math.sin(angle)];
        });
        return [
            { outline: band([0.003, 0.55], 0.1), material: materials.wallLower, on: 'all' },
            {
                outline: [
                    [0, top - cavettoHeight],
                    [0.1, top - cavettoHeight],
                    [0.15, top - 0.89],
                    [0.15, top - 0.78],
                    [0.12, top - 0.72],
                    ...curve,
                    [0.62, top],
                    [0, top],
                ],
                material: materials.wallLower,
                on: 'all',
            },
        ];
    },
    fins: ({ materials }, top) => [
        // A shadow gap along the foot, and the joints between one pour and the next.
        { outline: band([0.003, 0.07], 0.004), material: 'darkPaint', on: 'all' },
        ...[1.2, 2.4]
            .filter((height) => height < top - beamHeight - 0.2)
            .map(
                (height) =>
                    ({
                        outline: band([height - 0.012, height + 0.012], 0.003),
                        material: 'darkPaint',
                        on: 'edges',
                    }) as const,
            ),
        // The downstand beam the lean springs from.
        { outline: band([top - beamHeight, top], 0.32), material: materials.wallUpper, on: 'all' },
    ],
    buttressed: ({ materials }, top) => [
        { outline: band([0.003, 0.4], 0.025), material: 'megaHazard', on: 'all' },
        ...ledgeHeights(top, 5).map((height) => ({
            outline: [[0, height - 0.9], ...cornice(height, 0.5, 0.12, 0.55).slice(1)] satisfies Vec2[],
            material: materials.wallUpper,
            on: 'all' as const,
        })),
    ],
    ribbed: ({ materials }, top) => [
        { outline: band([0.003, 0.32], 0.08), material: materials.wallLower, on: 'all' },
        { outline: band([top - 0.14, top], 0.1), material: 'sewerConcrete', on: 'all' },
    ],
    thermae: ({ materials }, top) => [
        { outline: band([0.003, 0.42], 0.05), material: materials.wallLower, on: 'all' },
        { outline: band([top - impostHeight, top - impostHeight + 0.12], 0.05), material: 'columnTile', on: 'edges' },
        { outline: cornice(top, impostHeight - 0.12, 0.06, 0.18), material: materials.wallUpper, on: 'all' },
    ],
    gothic: ({ materials }, top) => [
        { outline: skirting(0.3, 0.07), material: materials.wallLower, on: 'all' },
        { outline: band([3.1, 3.28], 0.09), material: materials.wallLower, on: 'edges' },
        { outline: cornice(top, 0.5, 0.1, 0.3), material: materials.wallUpper, on: 'all' },
    ],
    aureate: ({ materials }, top) => [
        { outline: skirting(0.3, 0.07), material: materials.wallLower, on: 'all' },
        { outline: rail(3.1, 0.07, 0.08), material: 'spireGold', on: 'edges' },
        { outline: cornice(top, 0.5, 0.1, 0.3), material: 'spireGold', on: 'all' },
    ],
} as const satisfies Record<WallOrder, MouldingsOf>;

/** Each plain trim's mouldings, for a zone without an order. */
const trimMouldings = {
    timber: ({ materials }, top) => [
        { outline: skirting(0.14, 0.02), material: materials.wallLower, on: 'all' },
        { outline: rail(top - 0.35, 0.02, 0.04), material: materials.wallLower, on: 'edges' },
        {
            outline: [
                [0, top - 0.1],
                [0.025, top - 0.1],
                [0.07, top - 0.03],
                [0.07, top],
                [0, top],
            ],
            material: materials.ceiling,
            on: 'all',
        },
    ],
    skirting: ({ materials }) => [{ outline: skirting(0.1, 0.014), material: materials.wallLower, on: 'all' }],
    shadowGap: () => [{ outline: band([0.003, 0.045], 0.004), material: 'darkPaint', on: 'all' }],
    tiledBase: ({ materials }) => [{ outline: band([0.003, 0.12], 0.012), material: materials.wallLower, on: 'all' }],
    kerb: ({ materials }) => [{ outline: band([0.003, 0.18], 0.05), material: materials.wallLower, on: 'all' }],
    vinylBase: () => [{ outline: band([0.003, 0.1], 0.01), material: 'darkPaint', on: 'all' }],
} as const satisfies Record<WallTrim, MouldingsOf>;

/**
 * The mouldings a wall of the chunk's zone takes, rising plumb to `springing`: none outdoors, those of
 * its order if it has one, else its plain trim.
 */
export const mouldingsOf = (context: ChunkContext, springing: number): Moulding[] => {
    if (context.isOutdoor) return [];

    const { order, trim } = context.info.zone.form ?? {};
    if (order) return orderMouldings[order](context.info.zone, springing);

    return trim ? trimMouldings[trim](context.info.zone, springing) : [];
};

/** The lowest and highest point of `outline`. */
export const heightsOf = (outline: readonly Vec2[]): Vec2 => [
    Math.min(...outline.map(([, height]) => height)),
    Math.max(...outline.map(([, height]) => height)),
];

/**
 * The stretches of `run` that stand solid between `heights`: all of it but its openings reaching that
 * high, each widened by `pad` and by its jambs' rounding.
 */
const solidAlong = (run: WallRun, [low, high]: Vec2, pad: number): Vec2[] => {
    let pieces: Vec2[] = [run.along];
    for (const opening of run.openings) {
        const top = opening.arch?.crown ?? opening.height;
        if ((opening.bottom ?? 0) >= high || top <= low) continue;

        const reach = pad + (run.jambs?.radius ?? 0);
        const [cut0, cut1] = [opening.start - reach, opening.end + reach];
        pieces = pieces.flatMap(([a, b]): Vec2[] => {
            if (cut1 <= a || cut0 >= b) return [[a, b]];

            const left: Vec2[] = cut0 > a ? [[a, cut0]] : [];
            const right: Vec2[] = cut1 < b ? [[cut1, b]] : [];
            return [...left, ...right];
        });
    }
    return pieces.filter(([a, b]) => b - a > 0.05);
};

/**
 * The frame of each face of a wall run: where it stands, its quarter turns so that +z points out of the
 * face, and whether +x runs against the run's own coordinate.
 */
const faceFrame = (run: WallRun, face: 0 | 1) => {
    const across = run.across[face];
    if (run.axis === 'x')
        return face === 1
            ? { position: [0, across] as Vec2, turns: 0 as const, reversed: false }
            : { position: [0, across] as Vec2, turns: 2 as const, reversed: true };
    return face === 1
        ? { position: [across, 0] as Vec2, turns: 1 as const, reversed: true }
        : { position: [across, 0] as Vec2, turns: 3 as const, reversed: false };
};

/**
 * Runs the zone's mouldings `on` all walls down both faces of `run`, a wall inside the room, between its
 * openings and as high as it stands, stopping `pad` short of each opening for its casing.
 */
export const mouldWallRun = (context: ChunkContext, run: WallRun, pad: number): void => {
    for (const { outline, material, on } of mouldingsOf(context, run.height)) {
        const heights = heightsOf(outline);
        if (on === 'edges' || heights[1] > run.height + 0.01) continue;

        const pieces = solidAlong(run, heights, pad);
        for (const face of [0, 1] as const) {
            const { position, turns, reversed } = faceFrame(run, face);
            context.mesh.withFrame({ position, turns }, () => {
                for (const [a, b] of pieces) context.mesh.extrudeSide(material, outline, reversed ? [-b, -a] : [a, b]);
            });
        }
    }
};
