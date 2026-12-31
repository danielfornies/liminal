import type { ChunkContext } from '../../construction/ChunkContext';
import { addGlow, glowColorOf } from '../../construction/elements/lighting';
import { addPaintedDoor, addPropDoor, doorwayOnWall } from '../../construction/elements/paintedDoors';
import { neonColors } from '../../construction/props/cityProps';
import { type Face, faceBox, facePoint, faceQuad } from '../../construction/props/sprawlProps';
import type { MaterialKey } from '../../materials/materialCatalog';
import { middleOfSpan } from '../../shared/math';
import type { DoorStyle } from '../../types/doors';
import type { Rect, Vec2 } from '../../types/geometry';
import { steadyLight } from '../../types/lights';
import type { Side } from '../../types/world';
import { wingRandom } from '../moods';
import { worldConfig } from '../worldConfig';
import { rectFaces, veiledLightAt } from './megastructureFacades';
import { windowFace } from './megastructureParts';
import type { AxisFrame } from './recipes';

/**
 * The cells people live in, inside the megastructure and the blocks of the neon rain: hatches in deep portals, hooded
 * slits of glass and capsules hung out over the way. **All of it is made of what the place round it is made of**, so
 * nothing here is ever a front door in a rendered wall.
 */

/** Floor to floor in a home, how high its rooms are, and how thick the slab over them. */
export const homeStorey = 2.9;

/** What the homes of one stretch are made of, and how they are shut and lit. */
export type HomeLook = {
    /** What the cells themselves are cast or panelled in, the mass that carries them, and the floor in them. */
    front: MaterialKey;
    mass: MaterialKey;
    floor: MaterialKey;
    door: Extract<DoorStyle, 'blast' | 'security'>;
    /** The light in the seams of a home where somebody is in. */
    seam: MaterialKey;
    /** What keeps anyone from falling off a gallery. */
    guard: 'parapet' | 'rails';
};

/** The look every home of this stretch shares, taken from the finish of the wing it stands in. */
export const homeLookOf = (context: ChunkContext): HomeLook => {
    const { record, zone } = context.info;
    const { wallLower: front, wallUpper: mass, floor } = zone.materials;
    return record.zone === 'megablock'
        ? {
              front,
              mass,
              floor,
              door: 'security',
              seam: wingRandom(context.info, 'homes').pick(neonColors),
              guard: 'rails',
          }
        : { front, mass, floor, door: 'blast', seam: 'lightSeam', guard: 'parapet' };
};

/** Whether somebody seems to be in: a lamp burning that throws light, one that only shows, or nobody. */
export type HomeLight = 'lamp' | 'glow' | 'dark';

/** A hatch's half width and height, and its portal: how wide its jambs are, how tall its lintel and how far it stands out. */
export const hatchSize = { half: 0.45, height: 2.08, jamb: 0.2, lintel: 0.36, reveal: 0.24 } as const;

/** The leaf of a hatch, shut on `face`: a ribbed slab with a seam of light down its latch edge, or pressed steel with a lit hatch in it. */
const drawLeaf = (
    context: ChunkContext,
    face: Face,
    [from, to]: Vec2,
    [bottom, top]: Vec2,
    { door, seam }: HomeLook,
    light: HomeLight,
): void => {
    const lit = light === 'dark' ? 'metalDark' : seam;
    const proud = (material: MaterialKey, along: Vec2, heights: Vec2, out = 0.018) =>
        faceBox(context, material, face, along, heights, [0.05, 0.05 + out], [face.side]);
    faceBox(context, door === 'blast' ? 'megaPanel' : 'metalDark', face, [from, to], [bottom, top], [0, 0.05]);
    if (door === 'blast') {
        for (let y = bottom + 0.34; y < top - 0.25; y += 0.42)
            proud('metalDark', [from + 0.06, to - 0.12], [y, y + 0.08]);
        proud(lit, [to - 0.07, to - 0.045], [bottom + 0.08, top - 0.08], 0.006);
        return;
    }
    for (const y of [0.3, 0.55, 0.8]) proud('metalPaint', [from + 0.08, to - 0.08], [bottom + y, bottom + y + 0.05]);
    const middle = (from + to) / 2 - 0.05;
    proud(
        light === 'dark' ? 'darkWindow' : 'litWindow',
        [middle - 0.13, middle + 0.13],
        [bottom + 1.45, bottom + 1.65],
    );
    proud('metalPaint', [to - 0.12, to - 0.03], [bottom + 1.08, bottom + 1.36], 0.012);
    proud(lit, [to - 0.105, to - 0.045], [bottom + 1.24, bottom + 1.33], 0.02);
};

/** The portal round a hatch, cast in the mass, and where somebody is in a line of light under its lintel. */
const drawPortal = (
    context: ChunkContext,
    face: Face,
    [along, floor]: Vec2,
    { mass, seam }: HomeLook,
    light: HomeLight,
): void => {
    const { half, height, jamb, lintel, reveal } = hatchSize;
    const head = floor + height;
    for (const side of [-1, 1]) {
        const [near, far] = [along + side * half, along + side * (half + jamb)];
        faceBox(
            context,
            mass,
            face,
            [Math.min(near, far), Math.max(near, far)],
            [floor, head + lintel],
            [0, reveal],
            [face.side],
        );
    }
    faceBox(context, mass, face, [along - half, along + half], [head, head + lintel], [0, reveal], [face.side]);
    if (light === 'dark') return;

    const thrown = light === 'lamp' ? { lightPosition: facePoint(face, along, head - 0.25, 0.6), candela: 6 } : {};
    addGlow(context, seam, thrown, (slot) =>
        faceBox(context, slot, face, [along - half + 0.04, along + half - 0.04], [head - 0.03, head], [0.12, 0.17]),
    );
};

/** A hatch in `face` with its middle at `along`, on the floor at `floor`: shut, in a portal as deep as an arm. */
export const addHatch = (
    context: ChunkContext,
    face: Face,
    [along, floor]: Vec2,
    look: HomeLook,
    light: HomeLight,
): void => {
    const span: Vec2 = [along - hatchSize.half, along + hatchSize.half];
    const heights: Vec2 = [floor + 0.01, floor + hatchSize.height];
    addPaintedDoor(context, doorwayOnWall(face.side, span, heights, face.depth), { style: look.door }, () =>
        drawLeaf(context, face, span, heights, look, light),
    );
    drawPortal(context, face, [along, floor], look, light);
};

/** How far a slit's hood stands out over it, and how tall a slit is. */
const slit = { hood: 0.3, cheek: 0.2, tall: 0.55 } as const;

/** A slit of glass in `face` from `sill` up, under a cast hood and barred: dark, or with a light somewhere behind it. */
export const addSlit = (
    context: ChunkContext,
    face: Face,
    [from, to]: Vec2,
    sill: number,
    { mass, door }: HomeLook,
    light: HomeLight,
): void => {
    const head = sill + slit.tall;
    const middle = facePoint(face, (from + to) / 2, head, 0.7);
    const burning = door === 'blast' ? veiledLightAt(middle) : 'litWindow';
    faceQuad(context, light === 'dark' ? 'darkWindow' : burning, face, [from, to], [sill, head], 0.012);
    const cast = (along: Vec2, heights: Vec2, out: number) =>
        faceBox(context, mass, face, along, heights, [0, out], [face.side]);
    cast([from - 0.14, to + 0.14], [head, head + 0.14], slit.hood);
    cast([from - 0.14, to + 0.14], [sill - 0.12, sill], slit.cheek);
    for (const at of [from - 0.14, to]) cast([at, at + 0.14], [sill, head], slit.cheek);
    const panes = Math.max(1, Math.round((to - from) / 0.6));
    for (let bar = 1; bar < panes; bar++) {
        const at = from + ((to - from) * bar) / panes;
        faceBox(context, 'metalDark', face, [at - 0.015, at + 0.015], [sill, head], [0.01, 0.07], [face.side]);
    }
    if (light === 'lamp') context.addLight(middle, { color: glowColorOf(burning), candela: 5, behavior: steadyLight });
};

/** A capsule hung out of `face` over the way, on a slab of the mass, with one long slit in its front and, where somebody is in, a line of light along its foot. */
const hangCapsule = (
    context: ChunkContext,
    face: Face,
    [from, to]: Vec2,
    floor: number,
    look: HomeLook,
    light: HomeLight,
): void => {
    const depth = context.random.range(0.4, 1.15);
    const top = floor + homeStorey - 0.2;
    faceBox(context, look.mass, face, [from - 0.1, to + 0.1], [floor - 0.14, floor + 0.06], [0, depth + 0.12]);
    faceBox(context, look.front, face, [from, to], [floor + 0.06, top], [0, depth], [face.side, 'bottom']);
    const front: Face = { side: face.side, depth: face.depth + depth };
    addSlit(context, front, [from + 0.35, to - 0.35], floor + 1.15, look, light);
    if (light !== 'dark')
        faceBox(context, look.seam, front, [from, to], [floor - 0.17, floor - 0.14], [0.03, 0.08], ['top']);
};

/**
 * The front of one home over `along` of `face`, between two fins of the mass: a hatch and a slit beside it at the foot,
 * and on the floors over them capsules hung out over the way, each as far as it likes.
 */
export const addHomeFront = (
    context: ChunkContext,
    face: Face,
    [from, to]: Vec2,
    { look, light, storeys = 2 }: { look: HomeLook; light: HomeLight; storeys?: number },
): void => {
    const { random } = context;
    for (const fin of [from, to - 0.16])
        faceBox(context, look.mass, face, [fin, fin + 0.16], [0, storeys * homeStorey], [0, 0.26], [face.side]);
    const hatchFirst = random.chance(0.5);
    const at = hatchFirst ? from + 0.95 : to - 0.95;
    addHatch(context, face, [at, 0], look, light);
    const beside: Vec2 = hatchFirst ? [at + 1, to - 0.5] : [from + 0.5, at - 1];
    if (beside[1] - beside[0] > 0.5) addSlit(context, face, beside, 1.3, look, light === 'lamp' ? 'glow' : light);
    for (let storey = 1; storey < storeys; storey++) {
        const awake = random.chance(light === 'dark' ? 0.1 : 0.5) ? 'glow' : 'dark';
        hangCapsule(context, face, [from + 0.3, to - 0.3], storey * homeStorey, look, awake);
    }
};

/** A tower of the structure standing on `rect` from `base` to the roof, its faces pocked with small windows but on the sides `bare`. */
export const addHomeTower = (
    context: ChunkContext,
    rect: Rect,
    base: number,
    { look, lit, bare = [] }: { look: HomeLook; lit: number; bare?: readonly Side[] },
): void => {
    const top = context.ceilingHeight;
    context.mesh.box(look.mass, [rect.x0, base, rect.z0], [rect.x1, top, rect.z1], ['top']);
    const facing = ['n', 's', 'w', 'e'] as const;
    for (const [index, face] of rectFaces(rect, 'out').entries())
        if (!bare.includes(facing[index])) windowFace(context, face, [top - 1, base + 1.4], lit);
};

/**
 * Galleries one over another up `face` between two floors, each behind a parapet or a rail, hatches along it and slits
 * beside them, `lit` of them still burning: the storeys of a block that nobody can reach from here.
 */
export const addGalleries = (
    context: ChunkContext,
    face: Face,
    [from, to]: Vec2,
    [bottom, top]: Vec2,
    { look, lit }: { look: HomeLook; lit: number },
): void => {
    const { random } = context;
    const homes = Math.max(1, Math.round((to - from) / 3.3));
    const width = (to - from) / homes;
    for (let floor = bottom; floor + homeStorey <= top + 0.01; floor += homeStorey) {
        faceBox(context, look.mass, face, [from, to], [floor - 0.2, floor], [0, 1.1], [face.side]);
        if (look.guard === 'parapet') faceBox(context, look.mass, face, [from, to], [floor, floor + 0.9], [0.98, 1.1]);
        else
            for (const height of [0.5, 1])
                faceBox(context, 'metalDark', face, [from, to], [floor + height - 0.03, floor + height], [1.04, 1.08]);
        if (random.chance(0.4))
            faceBox(context, look.seam, face, [from, to], [floor - 0.17, floor - 0.13], [1.1, 1.13], [face.side]);
        for (let home = 0; home < homes; home++) {
            const start = from + home * width;
            const light = random.chance(lit) ? 'glow' : 'dark';
            const at = start + 0.8;
            const span: Vec2 = [at - hatchSize.half, at + hatchSize.half];
            drawPortal(context, face, [at, floor], look, light);
            faceQuad(context, 'metalDark', face, span, [floor, floor + hatchSize.height], 0.03);
            addSlit(context, face, [start + 1.75, start + width - 0.4], floor + 1.3, look, light);
        }
    }
};

/** A home that can be walked into: where it stands in its frame, where across its front the hatch is, and what it is made of. */
export type OpenHome = {
    along: Vec2;
    across: Vec2;
    door: number;
    look: HomeLook;
    /** Whether the wall across from the door stands. */
    backed: boolean;
};

/** How high the rooms of a home are, under the slab of the storey over them. */
export const homeCeiling = homeStorey - 0.3;

/** What the inside of a home is lined with. */
export const homeLining: MaterialKey = 'megaPaleConcrete';

const wallThickness = 0.2;

/** The front of an open home: a cast wall, a slit lit in it, and its hatch standing open into the room. */
const openFront = (context: ChunkContext, frame: AxisFrame, { along: [near], across, door, look }: OpenHome): void => {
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
        mesh.box(look.front, [rect.x0, y[0], rect.z0], [rect.x1, y[1], rect.z1]);
        if (y[0] === 0) context.addWallCollider(rect);
    }
    const { wallHalfThickness } = worldConfig;
    const outside: Face = { side: frame.endSide, depth: size - near - wallHalfThickness };
    const inside: Face = { side: frame.startSide, depth: inner - wallHalfThickness };
    const beside: Vec2 =
        across[1] - door > door - across[0] ? [door + 1, across[1] - 0.6] : [across[0] + 0.6, door - 1];
    const middle = middleOfSpan(beside);
    const half = Math.min(0.8, (beside[1] - beside[0]) / 2);
    addSlit(context, outside, [middle - half, middle + half], 1.3, look, 'glow');
    addSlit(context, inside, [middle - half, middle + half], 1.3, look, 'dark');
    drawPortal(context, outside, [door, 0], look, 'lamp');
    const span: Vec2 = [door - hatchSize.half, door + hatchSize.half];
    const leaf: Face = { side: frame.startSide, depth: inside.depth - 0.12 };
    addPropDoor(context, doorwayOnWall(leaf.side, span, [0, 2.1], leaf.depth), { style: look.door, stands: 1.3 }, () =>
        drawLeaf(context, leaf, span, [0.01, 2.1], look, 'glow'),
    );
};

/** The walls and the ceiling of a home that can be walked into, its hatch standing open; the floor and what is in it are the room's own. */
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
        context.addWallCollider(stand(home.look.front, a, c));
        stand(homeLining, ...inside);
    };
    const [skin, thick] = [0.012, 0.16];
    const deep: Vec2 = [near + wallThickness, far];
    wall(deep, [from, from + thick], [deep, [from + thick, from + thick + skin]]);
    wall(deep, [to - thick, to], [deep, [to - thick - skin, to - thick]]);
    if (home.backed)
        wall(
            [far - thick, far],
            [from + thick, to - thick],
            [
                [far - thick - skin, far - thick],
                [from + thick, to - thick],
            ],
        );
    const slab = frame.rect([near, far], [from, to]);
    mesh.box(home.look.mass, [slab.x0, homeCeiling, slab.z0], [slab.x1, homeStorey, slab.z1]);
};

/** A strip of cold light let into the ceiling of a home, its middle at `[x, z]`; with no `candela` it shows and lights nothing. */
export const addCellLamp = (context: ChunkContext, [x, z]: Vec2, floor = 0, candela = 10): void => {
    const ceiling = floor + homeCeiling;
    addGlow(context, 'coldLight', { lightPosition: [x, ceiling - 0.6, z], candela }, (slot) =>
        context.mesh.box(slot, [x - 0.6, ceiling - 0.04, z - 0.03], [x + 0.6, ceiling, z + 0.03], ['top']),
    );
};
