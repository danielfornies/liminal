import { polar } from '../../shared/geometry';
import { middleOfSpan } from '../../shared/math';
import type { Vec2 } from '../../types/geometry';
import type { Bay, FacadeSite } from './facadeSite';
import { addFall } from './fallingWater';
import { runningOn } from './windowedFront';

/**
 * The walls round the two courts that have ground to them rather than windows: a showroom's own walls, left standing out of
 * doors, and the retaining walls of a storm channel with the backs of the city over them.
 */

/** The way in through either wall: a surround standing out round it, `high` over its head. */
const drawSurround = (
    { mesh, casing }: FacadeSite,
    { span, heights }: NonNullable<Bay['passage']>,
    material: 'signOrange' | 'concrete',
    high: number,
): void => {
    const [x0, x1] = [span[0] - casing.reach, span[1] + casing.reach];
    const head = heights[1] + casing.rise;
    for (const [a, b] of [
        [x0 - 0.3, x0],
        [x1, x1 + 0.3],
    ])
        mesh.box(material, [a, heights[0] - 0.3, 0], [b, head, 0.3], ['n']);
    mesh.box(material, [x0 - 0.3, head, 0], [x1 + 0.3, head + high, 0.32], ['n']);
};

/** The lettering of a department sign, worn down to the blocks its letters stood in. */
const letter = ({ mesh, random }: FacadeSite, [x0, x1]: Vec2, [low, high]: Vec2, out: number): void => {
    for (let x = x0; x < x1 - 0.2; ) {
        const wide = random.pick([0.22, 0.34, 0.34, 0.46]);
        if (random.chance(0.82))
            mesh.box('plasticWhite', [x, low, out], [Math.min(x1, x + wide), high, out + 0.02], ['n']);
        x += wide + 0.1;
    }
};

/**
 * One bay of the showroom turned out of doors: its skirting and its painted wall as they are indoors, the store's orange band
 * high up with the lettering worn off it, and the grey tin of the box it all came out of above.
 */
export const drawDepartmentBay = (site: FacadeSite, { span, base, street, passage }: Bay): number => {
    const { mesh, top, random } = site;
    const band: Vec2 = [street + 5.6, street + 6.9];
    const run = runningOn(site, span);
    site.slab('baseboard', { span: run, heights: [base - 0.5, street + 0.16] }, [0, 0.09]);
    site.slab('showroomWall', { span: run, heights: [street + 0.16, band[0]] }, [0, 0.05]);
    mesh.box('signOrange', [run[0], band[0], 0], [run[1], band[1], 0.16], ['n']);
    site.slab('corrugatedGrey', { span: run, heights: [band[1], top] }, [0, 0.07]);
    mesh.box('metalDark', [run[0], top - 0.12, 0], [run[1], top + 0.1, 0.2], ['n']);
    if (passage) drawSurround(site, passage, 'signOrange', 0.55);
    if (random.chance(0.5)) letter(site, [span[0] + 0.5, span[1] - 0.5], [band[0] + 0.4, band[1] - 0.4], 0.16);
    return 0.09;
};

/** Where an outfall comes out of the channel's wall: its middle over the walk, and how big it is. */
const outfall = { height: 4.6, mouth: 1, collar: 1.3 } as const;

const circle = ([x, y]: Vec2, radius: number): Vec2[] =>
    Array.from({ length: 16 }, (_, index): Vec2 => {
        const angle = (index / 16) * Math.PI * 2;
        return polar([x, y], angle, radius);
    });

/** A great pipe's end high in the wall, the long stain under it, and now and then water still coming out. */
const drawOutfall = (site: FacadeSite, middle: number, street: number): void => {
    const { height, mouth, collar } = outfall;
    const at = street + height;
    site.shape('concrete', circle([middle, at], collar), [0.05, 0.55]);
    site.shape('darkPaint', circle([middle, at], mouth), [0.55, 0.56]);
    site.shape(
        'sewerSlime',
        [
            [middle - 0.75, at - collar + 0.12],
            [middle - 0.3, street],
            [middle + 0.2, street],
            [middle + 0.75, at - collar + 0.12],
        ],
        [0.05, 0.062],
    );
    if (site.random.chance(0.4)) addFall(site.context, [middle, at - mouth + 0.12, 0.66], 0.17, street);
};

/** The windows in the backs of the buildings over the wall, small, few and mostly dark. */
const drawBacks = (site: FacadeSite, [x0, x1]: Vec2, from: number): void => {
    const { mesh, top, random } = site;
    const middle = (x0 + x1) / 2;
    for (let sill = from + 1; sill + 1.3 < top; sill += 2.6) {
        if (!random.chance(0.6)) continue;

        const pane = random.chance(0.12) ? 'litWindow' : 'darkWindow';
        mesh.box(pane, [middle - 0.45, sill, 0.05], [middle + 0.45, sill + 1.2, 0.08], ['n']);
        mesh.box('concrete', [middle - 0.55, sill - 0.12, 0.05], [middle + 0.55, sill, 0.18], ['n']);
    }
};

/** How high over the walk the water last stood: over the doors, and over anyone's head. */
const floodLine = 3.5;

/**
 * One bay of the channel's side: cast concrete twice as high as a tunnel, a buttress between it and the next, an outfall in
 * every other one, and over the coping the backs of the city, turned away. Up to the flood line it is black with what the last storm left.
 */
export const drawChannelBay = (site: FacadeSite, { span, base, street, passage }: Bay): number => {
    const { mesh, top, random } = site;
    const coping = street + 7.4;
    const run = runningOn(site, span);
    site.slab('boardConcrete', { span: run, heights: [base - 0.5, coping] }, [0, 0.05]);
    site.slab('streakedDark', { span: run, heights: [base - 0.5, street + floodLine] }, [0.05, 0.058]);
    site.slab('sewerSlime', { span: run, heights: [street + floodLine - 0.16, street + floodLine] }, [0.058, 0.066]);
    mesh.box('concrete', [run[0], coping, 0], [run[1], coping + 0.35, 0.42], ['n']);
    site.slab('brickDark', { span: run, heights: [coping + 0.35, top] }, [0, 0.03]);
    drawBacks(site, span, coping);
    site.slab('concrete', { span: [span[0] - 0.22, span[0] + 0.22], heights: [street, coping] }, [0, 0.42]);
    if (passage) drawSurround(site, passage, 'concrete', 0.5);
    else if (random.chance(0.36)) drawOutfall(site, middleOfSpan(span), street);
    return 0.42;
};
