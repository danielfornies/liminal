import type { MaterialKey } from '../../materials/materialCatalog';
import { clamp } from '../../shared/math';
import { hash, SeededRandom } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { MeshBatcher } from '../MeshBatcher';
import { type EdgeOwner, edgeWallHeight } from '../walls';
import { drawIvy } from './facadeIvy';
import {
    type Bay,
    drainpipe,
    drawInWallFrame,
    extrudeOutline,
    type FacadeBuilder,
    type FacadeSite,
} from './facadeSite';
import { addPaintedDoor, doorwayOnFace } from './paintedDoors';
import { drawRoof, drawWindow } from './suburbFacades';

/**
 * The farm buildings that shut open country in: barns and cottages of every height under their pitched roofs,
 * with hayloft doors under hoist beams, lean-tos, ivy and here and there a lit window. The downs build mostly
 * in stone, the corn in boards and corrugated iron.
 */

const stone = ['mossStone', 'fieldStone', 'fieldRender'] as const satisfies readonly MaterialKey[];

const boards = ['plankOld', 'plankOld', 'corrugatedRust'] as const satisfies readonly MaterialKey[];

const roofs = ['slate', 'corrugatedRust'] as const satisfies readonly MaterialKey[];

/** A facing for one building: the zone's own way of building three times in four. */
const facingOf = (site: FacadeSite): MaterialKey => {
    const corn = site.context.info.record.zone === 'cornfield';
    return site.random.pick(site.random.chance(0.75) === corn ? boards : stone);
};

/** The loft door high in a barn's face, boarded, its hoist beam and hook out over it. */
const drawHayloft = (site: FacadeSite, middle: number, sill: number): void => {
    const { mesh } = site;
    const patch = { span: [middle - 0.8, middle + 0.8] as Vec2, heights: [sill, sill + 2] as Vec2 };
    if (!site.isClearOfOpening(patch)) return;

    mesh.box('darkPaint', [middle - 0.62, sill, 0.05], [middle + 0.62, sill + 1.35, 0.065], ['n']);
    mesh.box('plankOld', [middle - 0.6, sill, 0.065], [middle - 0.04, sill + 1.33, 0.11], ['n']);
    mesh.box('oakBeam', [middle - 0.72, sill - 0.12, 0.05], [middle + 0.72, sill, 0.18], ['n']);
    if (!site.mount(patch)) return;

    mesh.box('oakBeam', [middle - 0.08, sill + 1.6, 0.05], [middle + 0.08, sill + 1.76, 0.8]);
    mesh.tube('metalRust', [middle, sill + 1.6, 0.72], [middle, sill + 1.05, 0.72], 0.012, 4);
    mesh.box('metalRust', [middle - 0.06, sill + 0.94, 0.68], [middle + 0.06, sill + 1.05, 0.76]);
};

/** A barn's doors, taller than a person, one leaf of them answering a hand. */
const drawBarnDoor = (site: FacadeSite, middle: number, street: number): void => {
    const { mesh, context } = site;
    const head = street + 2.5;
    if (!site.isClearOfOpening({ span: [middle - 1.2, middle + 1.2], heights: [street, head + 0.3] })) return;

    const doorway = doorwayOnFace([middle - 0.95, middle + 0.95], [street, head], 0.05);
    addPaintedDoor(context, doorway, { style: 'plank' }, () => {
        mesh.box('plankOld', [middle - 0.95, street, 0.05], [middle + 0.95, head, 0.09], ['n', 'bottom']);
        mesh.box('darkPaint', [middle - 0.015, street, 0.09], [middle + 0.015, head, 0.094], ['n']);
        for (const y of [street + 0.4, head - 0.45])
            mesh.box('metalDark', [middle - 0.92, y, 0.09], [middle + 0.92, y + 0.07, 0.105], ['n']);
    });
    mesh.box('oakBeam', [middle - 1.15, head, 0.05], [middle + 1.15, head + 0.2, 0.16], ['n']);
};

/** A low sloping roof on brackets along the foot of a wall, over whatever was left there. */
const drawLeanTo = (site: FacadeSite, [x0, x1]: Vec2, street: number): void => {
    const { mesh, random } = site;
    const patch = { span: [x0, x1] as Vec2, heights: [street + 2.3, street + 2.95] as Vec2 };
    if (!site.isClearOfOpening(patch) || !site.isFreeInFront(patch.span, 0.95) || !site.mount(patch)) return;

    const roof = random.pick(roofs);
    mesh.orientedBox(roof, [(x0 + x1) / 2, street + 2.62, 0.48], [x1 - x0, 0.07, 1], [0.42, 0, 0]);
    for (const x of [x0 + 0.15, x1 - 0.15])
        mesh.tube('oakBeam', [x, street + 1.75, 0.06], [x, street + 2.42, 0.8], 0.045, 4);
};

/** A cottage's face: a plank door and small windows, one now and then lit. */
const drawCottageFront = (site: FacadeSite, bay: Bay, eaves: number): void => {
    const [x0, x1] = bay.span;
    const width = x1 - x0;
    const left = site.random.chance(0.5);
    const doorAt = left ? x0 + width * 0.27 : x1 - width * 0.27;
    const windowAt = left ? x1 - width * 0.3 : x0 + width * 0.3;
    drawBarnDoor(site, doorAt, bay.street);
    drawWindow(site, [windowAt - 0.55, windowAt + 0.55], [bay.street + 1, 0.95]);
    if (eaves - bay.street > 4.1)
        for (const at of [doorAt, windowAt]) drawWindow(site, [at - 0.4, at + 0.4], [bay.street + 3, 0.85]);
};

const drawFarmBay = (site: FacadeSite, bay: Bay): number => {
    const { mesh, random } = site;
    const [x0, x1] = bay.span;
    const wall = facingOf(site);
    const roof = random.pick(roofs);
    // Never below the wall behind, so that no flat top shows; now and then a great barn over its neighbours.
    const eaves = Math.max(3.6, site.top + (random.chance(0.2) ? random.range(1.1, 1.9) : random.range(0, 0.7)));
    site.slab(wall, { span: bay.span, heights: [bay.base - 0.5, eaves] }, [0, 0.05]);
    mesh.box('oakBeam', [x0, eaves - 0.14, 0], [x1, eaves, 0.18], ['n']);
    const back = clamp(site.backRoom - 0.3, 0.14, 2.4);
    drawRoof(site, bay.span, eaves, { wall, roof, chimney: 'mossStone', gables: 0.7, back });
    const middle = (x0 + x1) / 2;
    if (random.chance(0.45)) drawCottageFront(site, bay, eaves);
    else {
        drawBarnDoor(site, middle, bay.street);
        drawHayloft(site, middle, bay.street + 3.2);
    }
    // A small window up under the eaves of the tallest, so their faces are not bare above.
    if (eaves - bay.street > 6 && random.chance(0.6))
        for (let sill = bay.street + 5.3; sill + 1 < eaves; sill += 2.9)
            drawWindow(site, [middle - 0.35, middle + 0.35], [sill, 0.7]);
    if (random.chance(0.3)) drawLeanTo(site, [x0 + 0.15, Math.min(x1 - 0.15, x0 + 2.4)], bay.street);
    if (random.chance(0.45)) drawIvy(site, bay, 0.05);
    return 0.05;
};

/** A huddle of barns and cottages, no two the same height or make. */
export const farmFacade: FacadeBuilder = {
    bayWidths: [4, 6.6],
    drawBay: drawFarmBay,
    drawJoint: (site, x, [left, right], face) => {
        if (site.random.chance(0.35)) drainpipe(site, x, Math.max(left.street, right.street), face);
    },
};

/** The farm's roofs as a far chunk shows them: two gables over its wall. */
export const drawFarmOutline = (owner: EdgeOwner, mesh: MeshBatcher, side: Side): void => {
    const { info, size } = owner;
    const random = new SeededRandom(hash(info.worldSeed, info.coordinates.x, info.coordinates.z, 'farmAfar', side));
    const top = edgeWallHeight(owner, side);
    drawInWallFrame(mesh, side, 0, () => {
        for (const [x0, x1] of [
            [0, size / 2],
            [size / 2, size],
        ]) {
            const peak = top + random.range(1, 2.4);
            extrudeOutline(
                mesh,
                'slate',
                [
                    [x0 + 0.2, top],
                    [x1 - 0.2, top],
                    [(x0 + x1) / 2, peak],
                ],
                [-0.14, 0.14],
            );
        }
    });
};
