import type { ChunkContext } from '../../construction/ChunkContext';
import { addNeonTube } from '../../construction/elements/fittings';
import { addGlow } from '../../construction/elements/lighting';
import { addSlab } from '../../construction/elements/organic';
import { signedArea } from '../../construction/MeshBatcher';
import { neonColors } from '../../construction/props/cityProps';
import { addLightColumn, addSkyBridge } from '../../construction/props/sprawlProps';
import { expandRect, rectCorners, rectOf } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { type Face, rectFaces } from './megastructureFacades';
import { endlessDepth, guardRim, windowFace } from './megastructureParts';
import { axisFrame, preferredAxis } from './recipes';

/** Roofs of lower blocks standing in the gulf at `rect`, far down, each with a lamp or a sign glowing on it. */
const lowerRoofs = (context: ChunkContext, gulf: Rect): void => {
    const { random, mesh } = context;
    for (let block = random.integer(3, 5); block > 0; block--) {
        const [width, depth] = [random.range(2.4, 4.6), random.range(2.4, 4.6)];
        const x = random.range(gulf.x0 + 0.3, gulf.x1 - width - 0.3);
        const z = random.range(gulf.z0 + 0.3, gulf.z1 - depth - 0.3);
        const top = -random.range(12, 34);
        const roof = rectOf(x, z, x + width, z + depth);
        mesh.box('blockConcrete', [roof.x0, -endlessDepth - 10, roof.z0], [roof.x1, top, roof.z1], ['bottom']);
        for (const face of rectFaces(roof, 'out')) windowFace(context, face, [top - 1.4, top - 22], 0.3, 0.6);
        const sign = random.pick(neonColors);
        const [cx, cz] = [(roof.x0 + roof.x1) / 2, (roof.z0 + roof.z1) / 2];
        addGlow(context, sign, { lightPosition: [cx, top + 1.2, cz], candela: 0 }, (slot) =>
            mesh.box(slot, [cx - 0.8, top, cz - 0.05], [cx + 0.8, top + 0.9, cz + 0.05]),
        );
    }
};

/** Neon down `face` of the gulf: a line of light along its lip and tubes running down it into the rain. */
const gulfNeon = (context: ChunkContext, face: Face): void => {
    const { random } = context;
    const color = random.pick(neonColors);
    addNeonTube(context, [face.at(0.3, -0.6, 0.08), face.at(face.length - 0.3, -0.6, 0.08)], { material: color });
    for (let along = random.range(0.8, 2.5); along < face.length - 0.5; along += random.range(2.4, 5)) {
        if (random.chance(0.4)) continue;

        const top = -random.range(2, 6);
        addNeonTube(context, [face.at(along, top, 0.08), face.at(along, top - random.range(6, 18), 0.08)], {
            material: random.pick(neonColors),
        });
    }
};

/**
 * The street gives out over a gulf between blocks: a footbridge crosses it, the blocks' windows go down
 * storey after storey into the rain until the haze closes over them, lower roofs with their signs glow
 * far below, and neon runs down the walls of the drop. Higher up, the blocks' own bridges cross the gap.
 */
const skyBridge: Archetype = {
    zone: 'megablock',
    label: 'Sky bridge',
    takesStairs: false,
    weight: 1.3,
    build: (context) => {
        const { size, random, mesh } = context;
        const frame = axisFrame(preferredAxis(context));
        const ring = random.range(2.6, 3);
        const gulf = rectOf(ring, ring, size - ring, size - ring);
        context.floorHoles.push(gulf);
        context.placement.reserve(expandRect(gulf, 0.3));
        const outline = rectCorners(gulf);
        mesh.wall('blockConcrete', outline, [-endlessDepth, 0], signedArea(outline) > 0 ? 1 : -1, { closed: true });
        const faces = rectFaces(gulf, 'in');
        for (const face of faces) windowFace(context, face, [-1.4, -40], random.range(0.18, 0.3), 0.6);
        for (const face of random.shuffle(faces).slice(0, 2)) gulfNeon(context, face);
        lowerRoofs(context, gulf);

        const at = size / 2 + random.range(-2, 2);
        const deck = frame.rect([ring - 0.4, size - ring + 0.4], [at - 1.1, at + 1.1]);
        const gap: Vec2 = [at - 1.1, at + 1.1];
        guardRim(context, gulf, 0, { [frame.startSide]: [gap], [frame.endSide]: [gap] });
        addSlab(context, rectCorners(deck), 0.03, {
            thickness: 0.9,
            material: 'blockPaving',
            sideMaterial: 'blockConcrete',
            guard: { style: 'railing', material: 'metalDark', height: 1.1 },
            openEdges: frame.axis === 'x' ? [1, 3] : [0, 2],
        });
        const color = random.pick(neonColors);
        for (const across of [at - 1.08, at + 1.08]) {
            const [a, b] = [frame.point(ring, across), frame.point(size - ring, across)];
            addNeonTube(
                context,
                [
                    [a[0], 0.12, a[1]],
                    [b[0], 0.12, b[1]],
                ],
                { material: color },
            );
        }
        for (let crossing = random.integer(1, 2); crossing > 0; crossing--)
            addSkyBridge(context, frame.axis === 'x' ? 'z' : 'x', random.range(4, size - 4), random.range(12, 28));
        addLightColumn(context, [ring / 2, ring / 2], 'holoCyan');
        addLightColumn(context, [size - ring / 2, size - ring / 2], 'holoMagenta');
    },
};

export const megablockHeights = { skyBridge } satisfies Record<string, Archetype>;
