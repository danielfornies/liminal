import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { openSpanOf, wallFaceNormal, wallFacePoint } from '../edgeFrame';
import type { MeshBatcher } from '../MeshBatcher';
import { type EdgeOwner, edgeOpeningHeight, edgeOpeningLevel, edgeWallHeight } from '../walls';
import { barrelRise, glasshouseBay, glasshouseSill } from './glasshouse';

/**
 * How a glasshouse is drawn on a chunk too far off to build, in metres: how far its brick stands before its glass, the evening in its panes and the
 * iron over it, a few ribs of the many it has, each thick enough to be seen. The brick is darker than the real one, which
 * stands dark before the light in the house.
 */
const farGlasshouse = {
    brick: 'yellowBrick',
    proud: 0.12,
    /** How far the evening stands out before the glass, and how high the trees along its foot go. */
    evening: 0.06,
    treetops: 3.1,
    ribs: 4,
    lengths: 6,
    purlins: [0.25, 0.5, 0.75],
    thick: 0.11,
} as const;

/**
 * The front of the glasshouse past the closed or doored edge at `side`, before its wall of glass: the brick between its
 * tall arched windows, in the bays it is built in. Without it the glass is one bare sheet, white under the moon.
 */
export const drawFarGlasshouse = (owner: EdgeOwner, mesh: MeshBatcher, side: Side, inset: number): void => {
    const { info, size } = owner;
    const { shape, neighbor } = info.edges[side];
    if (!owner.isOutdoor || neighbor.zone !== 'winterGarden' || shape.kind === 'open') return;

    const normal = wallFaceNormal(side);
    const at = ([along, y]: Vec2): Vec3 => wallFacePoint(side, along, y, farGlasshouse.proud - inset);
    const brick = ([from, to]: Vec2, [low, high]: Vec2): void => {
        if (high - low > 0.05)
            mesh.quad(farGlasshouse.brick, [at([from, low]), at([to, low]), at([to, high]), at([from, high])], normal);
    };
    const shine = (material: MaterialKey, [from, to]: Vec2, [low, high]: Vec2): void => {
        const pane = (along: number, y: number): Vec3 => wallFacePoint(side, along, y, farGlasshouse.evening - inset);
        mesh.quad(material, [pane(from, low), pane(to, low), pane(to, high), pane(from, high)], normal);
    };
    const span = openSpanOf(shape);
    const over = edgeOpeningLevel(owner, side) + edgeOpeningHeight(owner, side) + glasshouseBay.lintel;
    const isOver = (from: number, to: number): boolean => !!span && to > span[0] && from < span[1];
    const ground = Math.min(...[0, size].map((along) => owner.groundHeight(cornerOf(side, along)))) - 0.5;
    const top = edgeWallHeight(owner, side);
    const crown = top - glasshouseBay.head;
    brick([0, size], [crown, top]);
    const bays = Math.round(size / glasshouseBay.wide);
    const wide = size / bays;
    for (let index = 0; index <= bays; index++) {
        const place = index * wide;
        const pier: Vec2 = [Math.max(0, place - glasshouseBay.pier), Math.min(size, place + glasshouseBay.pier)];
        brick(pier, [isOver(...pier) ? over : ground, crown]);
        if (index === bays) continue;

        const window: Vec2 = [place + glasshouseBay.pier, place + wide - glasshouseBay.pier];
        const foot = isOver(...window) ? over : glasshouseSill;
        if (foot === glasshouseSill) brick(window, [ground, foot]);
        const treetops = Math.max(foot, farGlasshouse.treetops);
        if (foot < treetops) shine('farTreetops', window, [foot, treetops]);
        shine('farEvening', window, [treetops, crown]);
        const half = (window[1] - window[0]) / 2;
        const springs = crown - half;
        for (const way of [-1, 1]) {
            const middle = window[0] + half;
            const shoulder: Vec2 = [middle + way * half * Math.SQRT1_2, springs + half * Math.SQRT1_2];
            const [edge, corner]: [Vec2, Vec2] = [
                [middle + way * half, springs],
                [middle + way * half, crown],
            ];
            mesh.quad(farGlasshouse.brick, [at(corner), at(edge), at(shoulder), at([middle, crown])], normal);
        }
    }
};

/** The floor point `along` the wall at `side`. */
const cornerOf = (side: Side, along: number): Vec2 => {
    const [x, , z] = wallFacePoint(side, along, 0, 0);
    return [x, z];
};

/** The arched iron over a glasshouse, up from its eaves, against the sky. */
export const raiseFarGlazing = ({ info, size, ceilingHeight }: EdgeOwner, mesh: MeshBatcher): void => {
    if (info.record.zone !== 'winterGarden') return;

    const { ribs, lengths, purlins, thick } = farGlasshouse;
    const over = (share: number, z: number): Vec3 => [
        share * size,
        ceilingHeight + barrelRise * Math.sin(Math.PI * share),
        z,
    ];
    for (let rib = 0; rib < ribs; rib++) {
        const z = 0.3 + ((size - 0.6) * rib) / (ribs - 1);
        for (let length = 0; length < lengths; length++)
            mesh.tube('gardenIron', over(length / lengths, z), over((length + 1) / lengths, z), thick, 3);
    }
    for (const share of purlins) mesh.tube('gardenIron', over(share, 0.3), over(share, size - 0.3), thick * 0.7, 3);
};
