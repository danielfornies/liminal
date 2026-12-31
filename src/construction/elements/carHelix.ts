import { polar } from '../../shared/geometry';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { Quad } from '../quads';
import { facing, normalOf } from './ramps';
import { deck } from './yardFronts';

/** The round ramp the cars climbed: its drum, how far its band reaches out, and how many pieces to a turn. */
const helix = { drum: 1.5, reach: 4.1, pieces: 28, thickness: 0.32, mouth: 0.38 } as const;

export type CarHelix = {
    center: Vec2;
    /** The way to the building's decks, where every turn lets on to a bridge. */
    startAngle: number;
    /** How far it is from the middle of the drum to where those decks begin. */
    toDecks: number;
};

/** A face of the ramp, turned to be seen from `toward`. */
const face = (
    context: ChunkContext,
    material: 'concrete' | 'streakedConcrete' | 'sodium',
    corners: Quad,
    toward: Vec3,
): void => context.mesh.quad(material, corners, facing(normalOf(corners), toward));

/** One piece of the band: its road, its underside, and its parapet unless this is where it lets on to a bridge. */
const layPiece = (context: ChunkContext, { center, startAngle }: CarHelix, piece: number): void => {
    const { drum, reach, pieces, thickness } = helix;
    const angle = (step: number) => startAngle + (step / pieces) * Math.PI * 2;
    const at = (step: number, radius: number, lift: number): Vec3 => {
        const [x, z] = polar(center, angle(step), radius);
        return [x, deck.storey + (step / pieces) * deck.storey + lift, z];
    };
    const [a, b] = [piece, piece + 1];
    face(context, 'concrete', [at(a, drum, 0), at(a, reach, 0), at(b, reach, 0), at(b, drum, 0)], [0, 1, 0]);
    const under = -thickness;
    face(
        context,
        'concrete',
        [at(a, drum, under), at(a, reach, under), at(b, reach, under), at(b, drum, under)],
        [0, -1, 0],
    );
    const [mx, , mz] = at(a + 0.5, reach, 0);
    const out: Vec3 = [mx - center[0], 0, mz - center[1]];
    const around = (piece + 0.5) % pieces;
    const isMouth = Math.min(around, pieces - around) * ((Math.PI * 2) / pieces) < helix.mouth;
    const high = isMouth ? 0 : deck.parapet;
    for (const [radius, toward] of [
        [reach, out],
        [reach - 0.16, [-out[0], 0, -out[2]] satisfies Vec3],
    ] as const) {
        const low = radius === reach ? under : 0;
        face(
            context,
            'streakedConcrete',
            [at(a, radius, low), at(b, radius, low), at(b, radius, high), at(a, radius, high)],
            toward,
        );
    }
    if (!isMouth)
        face(
            context,
            'concrete',
            [at(a, reach - 0.16, high), at(a, reach, high), at(b, reach, high), at(b, reach - 0.16, high)],
            [0, 1, 0],
        );
    // One line of light along its lip, all the way up: what draws the corkscrew from across the deck.
    const lip = under - 0.035;
    face(
        context,
        'sodium',
        [at(a, reach, lip - 0.05), at(b, reach, lip - 0.05), at(b, reach, lip + 0.035), at(a, reach, lip + 0.035)],
        out,
    );
    // A lamp under every quarter turn, so the coil is drawn in light from below.
    if (piece % (pieces / 4) === 3) {
        const [x, y, z] = at(a + 0.5, (drum + reach) / 2 + 0.4, under - 0.03);
        context.mesh.orientedBox('sodium', [x, y, z], [1.3, 0.05, 0.14], [0, Math.PI / 2 - angle(a + 0.5), 0]);
    }
};

/** The short deck from the ramp across to the building at one level, a parapet to either side. */
const layBridge = ({ mesh }: ChunkContext, { center, startAngle, toDecks }: CarHelix, floor: number): void => {
    const { drum, reach, thickness } = helix;
    const [from, to] = [(drum + reach) / 2 + 0.6, toDecks + 0.1];
    const [cos, sin] = [Math.cos(startAngle), Math.sin(startAngle)];
    const place = (along: number, across: number, y: number): Vec3 => [
        center[0] + cos * along - sin * across,
        y,
        center[1] + sin * along + cos * across,
    ];
    const span = (along: number, across: number, y: number, size: Vec3, material: 'concrete' | 'streakedConcrete') =>
        mesh.orientedBox(material, place(along, across, y), size, [0, -startAngle, 0]);
    span((from + to) / 2, 0, floor - thickness / 2 - 0.004, [to - from, thickness, 3], 'concrete');
    const rail = to - reach + 0.1;
    for (const across of [-1.5, 1.5])
        span(to - rail / 2, across, floor + deck.parapet / 2, [rail, deck.parapet, 0.16], 'streakedConcrete');
};

/**
 * The car park's own helix, standing clear of its walls: a concrete drum, a band of road winding up round it from the
 * first deck to the roof, and a bridge across at every level. Nothing of it comes low enough to meet.
 */
export const addCarHelix = (context: ChunkContext, options: CarHelix): void => {
    const { center } = options;
    const top = (deck.levels + 1) * deck.storey;
    context.mesh.cylinder('garageConcrete', center, helix.drum, [0, top + 1.4], { segments: 20 });
    context.addCircleCollider(center, helix.drum);
    for (let piece = 0; piece < helix.pieces * deck.levels; piece++) layPiece(context, options, piece);
    for (let level = 1; level <= deck.levels + 1; level++) layBridge(context, options, level * deck.storey);
};
