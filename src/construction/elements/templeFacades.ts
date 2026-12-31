import { finishedZone } from '../../design/finishes';
import { zones } from '../../design/zones';
import type { MaterialKey } from '../../materials/materialCatalog';
import { clamp, lerp, middleOfSpan } from '../../shared/math';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Bay, FacadeBuilder, FacadeSite } from './facadeSite';

/**
 * The amber halls from outside, standing in the dunes: a wall as high as a cliff in the stone they are cut from inside,
 * leaning back as it rises, with nothing on it but tall blind slots and, over a way in no bigger than any other, the
 * doorway of something much larger.
 */

/** How far the wall stands out at its foot, and at its top under the cornice. */
const batter = { foot: 0.62, top: 0.12 } as const;
/** The cornice: how tall, and how far it flares. */
const cornice = { tall: 1.25, flare: 0.55 } as const;

const stoneOf = ({ context, side }: FacadeSite): MaterialKey => {
    const { zone, finish } = context.info.edges[side].neighbor;
    return finishedZone(zones[zone], finish).materials.wallUpper;
};

/** How far the leaning face stands out of the wall at height `y`. */
const faceAt = (site: FacadeSite, foot: number, y: number): number => {
    const share = clamp((y - foot) / (site.top - cornice.tall - foot), 0, 1);
    return lerp(batter.foot, batter.top, share);
};

/** A piece of the leaning face, closed at its sides where it stands proud of a slot. */
const leanFace = (site: FacadeSite, foot: number, [x0, x1]: Vec2, [y0, y1]: Vec2, stone: MaterialKey): void => {
    if (x1 - x0 < 0.02 || y1 - y0 < 0.02) return;

    const [z0, z1] = [faceAt(site, foot, y0), faceAt(site, foot, y1)];
    const { mesh } = site;
    mesh.quad(
        stone,
        [
            [x0, y0, z0],
            [x1, y0, z0],
            [x1, y1, z1],
            [x0, y1, z1],
        ],
        [0, 0.04, 1],
    );
    for (const [x, hand] of [
        [x0, -1],
        [x1, 1],
    ] as const)
        mesh.quad(
            stone,
            [
                [x, y0, 0],
                [x, y0, z0],
                [x, y1, z1],
                [x, y1, 0],
            ],
            [hand, 0, 0],
        );
};

/** The top of the wall: a rounded string and a cornice flaring out over it, as a papyrus does. */
const layCornice = (site: FacadeSite, stone: MaterialKey): void => {
    const { mesh, top } = site;
    const [x0, x1] = [0, 16];
    const low = top - cornice.tall;
    const steps = 5;
    mesh.tube(stone, [x0, low, batter.top], [x1, low, batter.top], 0.13, 8);
    const at = (step: number): [number, number] => {
        const share = step / steps;
        return [low + share * (cornice.tall - 0.22), batter.top + cornice.flare * share * share];
    };
    for (let step = 0; step < steps; step++) {
        const [[y0, z0], [y1, z1]] = [at(step), at(step + 1)];
        const face: [Vec3, Vec3, Vec3, Vec3] = [
            [x0, y0, z0],
            [x1, y0, z0],
            [x1, y1, z1],
            [x0, y1, z1],
        ];
        mesh.quad(stone, face, [0, z0 - z1, y1 - y0]);
    }
    mesh.box(stone, [x0, top - 0.22, -0.1], [x1, top, batter.top + cornice.flare + 0.04]);
};

/** The doorway of something larger: three frames of stone, one inside the other, round a blank of shadow over the way in. */
const frameDoorway = (
    site: FacadeSite,
    { span, heights }: NonNullable<Bay['passage']>,
    foot: number,
    stone: MaterialKey,
): Vec2 => {
    const { mesh, top } = site;
    const middle = middleOfSpan(span);
    const half = Math.max(1.7, (span[1] - span[0]) / 2 + 0.35);
    const head = Math.min(top - 3.4, heights[1] + 6.4);
    const frames = 3;
    for (let frame = 0; frame < frames; frame++) {
        const [inner, outer] = [half + frame * 0.42, half + (frame + 1) * 0.42];
        const [low, high] = [head + frame * 0.5, head + (frame + 1) * 0.5];
        const out = 0.42 + frame * 0.2;
        for (const hand of [-1, 1])
            mesh.box(stone, [middle + hand * inner, foot, 0], [middle + hand * outer, high, out]);
        mesh.box(stone, [middle - inner, low, 0], [middle + inner, high, out]);
    }
    mesh.box('darkPaint', [middle - half, heights[1] + 0.55, 0], [middle + half, head, 0.03], ['n']);
    // The lintel over the way in, and the jambs down either side of it.
    mesh.box(stone, [middle - half, heights[1] + site.casing.rise, 0], [middle + half, heights[1] + 0.55, 0.3], ['n']);
    for (const [a, b] of [
        [middle - half, span[0] - site.casing.reach],
        [span[1] + site.casing.reach, middle + half],
    ])
        if (b - a > 0.02) mesh.box(stone, [a, foot, 0], [b, heights[1] + 0.55, 0.3], ['n']);
    const reach = half + frames * 0.42;
    return [middle - reach, middle + reach];
};

const drawTempleBay = (site: FacadeSite, { span, base, passage }: Bay): number => {
    const stone = stoneOf(site);
    const foot = base - 0.6;
    const under = site.top - cornice.tall;
    if (passage) {
        const [from, to] = frameDoorway(site, passage, foot, stone);
        const crown = Math.min(under, Math.min(site.top - 3.4, passage.heights[1] + 6.4) + 1.5);
        leanFace(site, foot, [span[0], Math.max(span[0], from)], [foot, under], stone);
        leanFace(site, foot, [Math.min(span[1], to), span[1]], [foot, under], stone);
        leanFace(site, foot, [Math.max(span[0], from), Math.min(span[1], to)], [crown, under], stone);
        return batter.foot;
    }
    const middle = middleOfSpan(span);
    const [half, low, high] = [0.38, foot + 3.1, under - 1.1];
    leanFace(site, foot, [span[0], middle - half], [foot, under], stone);
    leanFace(site, foot, [middle + half, span[1]], [foot, under], stone);
    leanFace(site, foot, [middle - half, middle + half], [foot, low], stone);
    leanFace(site, foot, [middle - half, middle + half], [high, under], stone);
    site.mesh.box(stone, [middle - half, low - 0.02, 0], [middle + half, low, faceAt(site, foot, low)], ['n']);
    site.mesh.box('darkPaint', [middle - half, low, 0], [middle + half, high, 0.03], ['n']);
    return batter.foot;
};

export const templeFacade: FacadeBuilder = {
    bayWidths: [2.6, 3.4],
    even: true,
    gatewayReach: 2.2,
    drawBay: drawTempleBay,
    drawOver: (site) => {
        const stone = stoneOf(site);
        layCornice(site, stone);
        for (const [index, end] of (['start', 'end'] as const).entries()) {
            const met = site.endOf(end);
            // Beside a lower stretch of the building, the side of this one shows over it.
            const x = index ? 16 : 0;
            if (met.kind === 'corner' || met.over < -0.1)
                site.mesh.box(
                    stone,
                    [x - 0.1, met.kind === 'corner' ? -1 : site.top + met.over, -2.6],
                    [x + 0.1, site.top, batter.top],
                );
        }
    },
};
