import type { ChunkContext } from '../../construction/ChunkContext';
import { addGlow } from '../../construction/elements/lighting';
import { addPaintedDoor, addPropDoor, doorwayOnWall } from '../../construction/elements/paintedDoors';
import { type Face, faceBox, facePoint, faceQuad } from '../../construction/props/sprawlProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { Rect, Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { wingRandom } from '../moods';
import { worldConfig } from '../worldConfig';
import { rectFaces } from './megastructureFacades';
import { windowFace } from './megastructureParts';
import type { AxisFrame } from './recipes';

/** The front doors, lit windows and little flats people have set into the megastructure. */

/** Floor to floor in a home, how high its rooms are, and how thick the slab over them. */
export const homeStorey = 2.9;

/** What the homes of one stretch are painted: the same render on every front, and one colour for every door. */
export type HomePaint = { render: MaterialKey; door: MaterialKey };

/** The paint every home of this stretch of the structure wears. */
export const homePaintOf = (context: ChunkContext): HomePaint => {
    const random = wingRandom(context.info, 'homes');
    return {
        render: random.pick(['renderRose', 'renderSage', 'renderOchre', 'plaster'] as const),
        door: random.pick(['paintGreen', 'paintBlue', 'plasticRed', 'darkPaint'] as const),
    };
};

/** Whether somebody seems to be in: a lamp burning that throws light, one that only shows, or nobody. */
export type HomeLight = 'lamp' | 'glow' | 'dark';

const doorSize = { half: 0.45, height: 2.08 } as const;

/** A lamp in a tin hood over a front door at `along`. */
const doorLamp = (context: ChunkContext, face: Face, along: number, floor: number, light: HomeLight): void => {
    const y = floor + 2.42;
    faceBox(context, 'metalDark', face, [along - 0.13, along + 0.13], [y, y + 0.05], [0, 0.24], [face.side]);
    const bulb: Vec2 = [along - 0.07, along + 0.07];
    if (light === 'dark') {
        faceBox(context, 'deadBulb', face, bulb, [y - 0.1, y], [0.05, 0.17], ['top']);
        return;
    }
    const lit = light === 'lamp' ? { lightPosition: facePoint(face, along, y - 0.2, 0.45), candela: 6 } : {};
    addGlow(context, 'bulbWarm', lit, (slot) =>
        faceBox(context, slot, face, bulb, [y - 0.1, y], [0.05, 0.17], ['top']),
    );
};

/** A front door in `face` with its middle at `along`, on the floor at `floor`: painted, shut, a mat before it and a lamp over it. */
export const addFrontDoor = (
    context: ChunkContext,
    face: Face,
    [along, floor]: Vec2,
    { paint, light }: { paint: MaterialKey; light: HomeLight },
): void => {
    const { half, height } = doorSize;
    const span: Vec2 = [along - half, along + half];
    const head = floor + height;
    for (const jamb of [
        [span[0] - 0.1, span[0]],
        [span[1], span[1] + 0.1],
    ] as Vec2[])
        faceBox(context, 'doorFrame', face, jamb, [floor, head + 0.1], [0, 0.08], [face.side]);
    faceBox(context, 'doorFrame', face, span, [head, head + 0.1], [0, 0.08], [face.side]);
    const knob = facePoint(face, span[1] - 0.09, floor + 1, 0.09);
    addPaintedDoor(context, doorwayOnWall(face.side, span, [floor, head], face.depth), { style: 'oak' }, () => {
        faceBox(context, paint, face, span, [floor + 0.01, head], [0, 0.045], [face.side]);
        for (const [low, high] of [
            [0.2, 0.92],
            [1.12, 1.92],
        ])
            faceBox(
                context,
                paint,
                face,
                [span[0] + 0.12, span[1] - 0.12],
                [floor + low, floor + high],
                [0.045, 0.06],
                [face.side],
            );
        faceBox(context, 'brass', face, [along - 0.13, along + 0.13], [floor + 1, floor + 1.05], [0.045, 0.07]);
        context.mesh.sphere('brass', knob, 0.032, 6);
    });
    faceBox(context, 'rubber', face, [along - 0.36, along + 0.36], [floor, floor + 0.024], [0.12, 0.56], ['bottom']);
    doorLamp(context, face, along, floor, light);
};

/** A window in `face`, framed and barred across: dark glass, or lamplight behind curtains drawn most of the way back. */
export const addHomeWindow = (
    context: ChunkContext,
    face: Face,
    [from, to]: Vec2,
    [sill, head]: Vec2,
    light: HomeLight,
): void => {
    const { random } = context;
    const middle = (from + to) / 2;
    faceQuad(context, light === 'dark' ? 'darkWindow' : 'litWindow', face, [from, to], [sill, head], 0.012);
    for (const [along, heights] of [
        [
            [from - 0.07, from],
            [sill, head],
        ],
        [
            [to, to + 0.07],
            [sill, head],
        ],
        [
            [from - 0.07, to + 0.07],
            [head, head + 0.07],
        ],
        [
            [middle - 0.025, middle + 0.025],
            [sill, head],
        ],
        [
            [from, to],
            [head - 0.42, head - 0.38],
        ],
    ] as [Vec2, Vec2][])
        faceBox(context, 'doorFrame', face, along, heights, [0, 0.06], [face.side]);
    faceBox(context, 'megaConcrete', face, [from - 0.12, to + 0.12], [sill - 0.08, sill], [0, 0.16], [face.side]);
    const cloth = random.pick(['linen', 'chintzBlue', 'tickingRed'] as const);
    const drawn = (to - from) * random.range(0.14, 0.34);
    if (light === 'dark' && random.chance(0.5)) return;

    for (const along of [
        [from, from + drawn],
        [to - drawn, to],
    ] as Vec2[])
        faceQuad(context, cloth, face, along, [sill, head], 0.018);
    if (light === 'lamp')
        context.addLight(facePoint(face, middle, (sill + head) / 2, 0.7), {
            color: 0xffc98a,
            candela: 5,
            behavior: { kind: 'steady' },
        });
};

/** The rendered front of one home over `along` of `face`: its door and a window on the ground, and windows on the floors over them. */
export const addHomeFront = (
    context: ChunkContext,
    face: Face,
    [from, to]: Vec2,
    { paint, light, storeys = 2 }: { paint: HomePaint; light: HomeLight; storeys?: number },
): void => {
    const { random } = context;
    const top = storeys * homeStorey;
    const doorFirst = random.chance(0.5);
    const door = doorFirst ? from + 0.85 : to - 0.85;
    const [near, far] = doorFirst ? [door + 0.95, to - 0.45] : [from + 0.45, door - 0.95];
    faceQuad(context, paint.render, face, [from, to], [0, top], 0.004);
    faceBox(context, 'megaConcrete', face, [from, to], [0, 0.22], [0, 0.03], [face.side, 'bottom']);
    addFrontDoor(context, face, [door, 0], { paint: paint.door, light });
    addHomeWindow(context, face, [near, far], [0.95, 2.2], light === 'lamp' ? 'glow' : light);
    for (let storey = 1; storey < storeys; storey++) {
        const floor = storey * homeStorey;
        faceBox(context, 'megaConcrete', face, [from, to], [floor - 0.2, floor], [0, 0.07], [face.side]);
        const awake = random.chance(light === 'dark' ? 0.08 : 0.4) ? 'glow' : 'dark';
        addHomeWindow(context, face, [near, far], [floor + 0.9, floor + 2.15], awake);
        addHomeWindow(context, face, [door - 0.35, door + 0.35], [floor + 1.2, floor + 2.15], 'dark');
    }
};

/** A tower of the structure standing on `rect` from `base` to the roof, its faces pocked with small windows but on the sides `bare`. */
export const addHomeTower = (
    context: ChunkContext,
    rect: Rect,
    base: number,
    { lit, bare = [] }: { lit: number; bare?: readonly Side[] },
): void => {
    const top = context.ceilingHeight;
    context.mesh.box('megaConcrete', [rect.x0, base, rect.z0], [rect.x1, top, rect.z1], ['top']);
    const facing = ['n', 's', 'w', 'e'] as const;
    for (const [index, face] of rectFaces(rect, 'out').entries())
        if (!bare.includes(facing[index])) windowFace(context, face, [top - 1, base + 1.4], lit);
};

/**
 * Galleries one over another up `face` between two floors, each with a rail, front doors along it and windows beside
 * them, `lit` of them still burning: the storeys of a block that nobody can reach from here.
 */
export const addGalleries = (
    context: ChunkContext,
    face: Face,
    [from, to]: Vec2,
    [bottom, top]: Vec2,
    { paint, lit }: { paint: HomePaint; lit: number },
): void => {
    const { random } = context;
    const homes = Math.max(1, Math.round((to - from) / 3.3));
    const width = (to - from) / homes;
    faceQuad(context, paint.render, face, [from, to], [bottom, top], 0.004);
    for (let floor = bottom; floor + homeStorey <= top + 0.01; floor += homeStorey) {
        faceBox(context, 'megaConcrete', face, [from, to], [floor - 0.2, floor], [0, 1.1], [face.side]);
        for (const height of [0.5, 1])
            faceBox(context, 'metalDark', face, [from, to], [floor + height - 0.03, floor + height], [1.04, 1.08]);
        for (let home = 0; home < homes; home++) {
            const start = from + home * width;
            const light = random.chance(lit) ? 'glow' : 'dark';
            const door: Vec2 = [start + 0.35, start + 1.25];
            faceBox(
                context,
                'doorFrame',
                face,
                [door[0] - 0.08, door[1] + 0.08],
                [floor, floor + 2.14],
                [0, 0.05],
                [face.side],
            );
            faceQuad(context, paint.door, face, door, [floor, floor + 2.05], 0.056);
            addHomeWindow(context, face, [start + 1.65, start + width - 0.4], [floor + 0.95, floor + 2.1], light);
        }
    }
};

/** A home that can be walked into: where it stands in its frame, where across its front the door is, and what its walls are lined with. */
export type OpenHome = {
    along: Vec2;
    across: Vec2;
    door: number;
    paint: HomePaint;
    lining: MaterialKey;
    /** Whether the wall across from the door stands. */
    backed: boolean;
};

/** How high the rooms of a home are, under the slab of the storey over them. */
export const homeCeiling = homeStorey - 0.3;

const wallThickness = 0.2;

/** The front of an open home: a rendered wall, a window lit in it, a lamp, and its door standing open into the room. */
const openFront = (context: ChunkContext, frame: AxisFrame, { along: [near], across, door, paint }: OpenHome): void => {
    const { mesh, size } = context;
    const inner = near + wallThickness;
    for (const [c, y] of [
        [
            [across[0], door - 0.5],
            [0, homeCeiling],
        ],
        [
            [door + 0.5, across[1]],
            [0, homeCeiling],
        ],
        [
            [door - 0.5, door + 0.5],
            [2.12, homeCeiling],
        ],
    ] as [Vec2, Vec2][]) {
        const rect = frame.rect([near, inner], c);
        mesh.box(paint.render, [rect.x0, y[0], rect.z0], [rect.x1, y[1], rect.z1]);
        if (y[0] === 0) context.addWallCollider(rect);
    }
    const { wallHalfThickness } = worldConfig;
    const outside: Face = { side: frame.endSide, depth: size - near - wallHalfThickness };
    const inside: Face = { side: frame.startSide, depth: inner - wallHalfThickness };
    const beside: Vec2 =
        across[1] - door > door - across[0] ? [door + 1, across[1] - 0.6] : [across[0] + 0.6, door - 1];
    const middle = (beside[0] + beside[1]) / 2;
    const half = Math.min(0.8, (beside[1] - beside[0]) / 2);
    addHomeWindow(context, outside, [middle - half, middle + half], [0.95, 2.1], 'glow');
    addHomeWindow(context, inside, [middle - half, middle + half], [0.95, 2.1], 'dark');
    doorLamp(context, outside, door, 0, 'lamp');
    const span: Vec2 = [door - 0.45, door + 0.45];
    const leaf: Face = { side: frame.startSide, depth: inside.depth - 0.12 };
    addPropDoor(context, doorwayOnWall(leaf.side, span, [0, 2.1], leaf.depth), { style: 'oak', stands: 1.3 }, () =>
        faceBox(context, paint.door, leaf, span, [0.01, 2.1], [0, 0.045]),
    );
};

/** The walls and the ceiling of a home that can be walked into, its door standing open; the floor and what is in it are the room's own. */
export const addOpenHome = (context: ChunkContext, frame: AxisFrame, home: OpenHome): void => {
    const { mesh } = context;
    const [near, far] = home.along;
    const [from, to] = home.across;
    openFront(context, frame, home);
    const stand = (material: MaterialKey, a: Vec2, c: Vec2) => {
        const rect = frame.rect(a, c);
        mesh.box(material, [rect.x0, 0, rect.z0], [rect.x1, homeCeiling, rect.z1], ['top', 'bottom']);
        return rect;
    };
    const wall = (a: Vec2, c: Vec2, inside: [Vec2, Vec2]) => {
        context.addWallCollider(stand(home.paint.render, a, c));
        stand(home.lining, ...inside);
    };
    const [paper, thick] = [0.012, 0.16];
    const deep: Vec2 = [near + wallThickness, far];
    wall(deep, [from, from + thick], [deep, [from + thick, from + thick + paper]]);
    wall(deep, [to - thick, to], [deep, [to - thick - paper, to - thick]]);
    if (home.backed)
        wall(
            [far - thick, far],
            [from + thick, to - thick],
            [
                [far - thick - paper, far - thick],
                [from + thick, to - thick],
            ],
        );
    const slab = frame.rect([near, far], [from, to]);
    mesh.box('megaConcrete', [slab.x0, homeCeiling, slab.z0], [slab.x1, homeStorey, slab.z1]);
};

/** A bare bulb hung on its cable from the ceiling of a home, at `[x, z]`. */
export const addHomeBulb = (context: ChunkContext, [x, z]: Vec2, floor = 0, candela = 10): void => {
    context.mesh.tube('cable', [x, floor + 2.18, z], [x, floor + homeCeiling, z], 0.01, 4);
    addGlow(context, 'bulbWarm', { lightPosition: [x, floor + 1.9, z], candela }, (slot) =>
        context.mesh.sphere(slot, [x, floor + 2.1, z], 0.08, 8),
    );
};
