import { Vector2 } from 'three';
import {
    Break,
    clamp,
    dot,
    Fn,
    float,
    floor,
    If,
    instancedArray,
    instanceIndex,
    int,
    ivec2,
    ivec3,
    length,
    max,
    min,
    mix,
    packUnorm4x8,
    round,
    select,
    smoothstep,
    sqrt,
    storageTexture3D,
    textureStore,
    uint,
    uniform,
    unpackUnorm4x8,
    uvec4,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import {
    type ComputeNode,
    type Node,
    Storage3DTexture,
    type StorageBufferNode,
    type WebGPURenderer,
} from 'three/webgpu';
import { worldConfig } from '../../design/worldConfig';
import { fieldFalloff } from '../../materials/nodes/fieldFalloff';
import { namedLoop } from '../../materials/nodes/namedLoop';
import { nodeOf } from '../../materials/nodes/nodeOf';
import type { Vec2 } from '../../types/geometry';
import {
    ambientConfig,
    type BakeSource,
    bounceConfig,
    leastLight,
    lightFieldConfig,
    lowestCell,
    luminanceWeights,
    wayBytes,
} from './bake';
import { type PackedBake, packBake, packingCapacity, squaresAcross } from './packing';
import { surfaceConfig } from './surfaces';

const squareCount = squaresAcross * squaresAcross;
const columnCount = lightFieldConfig.cellsPerChunk ** 2;
/** How far a column sees the light a square sends on: the light's reach, from anywhere in the square. */
const squareReach = bounceConfig.reach + surfaceConfig.cell * Math.SQRT1_2;
/** Cells in one chunk's slot of the field. */
const cellCount = columnCount * lightFieldConfig.layers;
const luminance = vec3(...luminanceWeights);

/** What a bake reads and writes on the GPU; `packing.ts` says what each buffer read from the CPU holds. */
const createBuffers = () => ({
    fixtures: instancedArray(packingCapacity.fixtures * 2, 'vec4'),
    patches: instancedArray(packingCapacity.patches * 3, 'vec4'),
    groups: instancedArray(packingCapacity.groups, 'uvec4'),
    squares: instancedArray(squareCount, 'uvec2'),
    walls: instancedArray(packingCapacity.wallWords, 'uint'),
    columns: instancedArray(columnCount, 'vec4'),
    sky: instancedArray(lightFieldConfig.layers, 'float'),
    /** 1 where a square sees a fixture past the walls, square by square, fixture by fixture. */
    squareSight: instancedArray(squareCount * packingCapacity.fixtures, 'uint'),
    /** The light each sending group sends on: where from and 1 if it sends any, its colour, the way it faces. */
    sent: instancedArray(packingCapacity.groups * 3, 'vec4'),
    /** 1 where a column sees a fixture, then a square, past the walls, column by column. */
    columnSight: instancedArray(columnCount * (packingCapacity.fixtures + squareCount), 'uint'),
    /** The light each cell of the field eases from and the light it eases to, then the same of the way it comes from, slot by slot. */
    easing: instancedArray(lightFieldConfig.slots ** 2 * cellCount, 'uvec4'),
});

/** What a bake knows of the chunk it bakes, besides its buffers. */
const createUniforms = () => ({
    /** The chunk's world corner. */
    origin: uniform(new Vector2()),
    /** The height of its lowest layer of cells (see `lowestCell`). */
    lowest: uniform(0),
    fixtureCount: uniform(0, 'uint'),
    wallCorner: uniform(new Vector2()),
    wallCell: uniform(0.5),
    /** Cells of the wall grid across and down. */
    wallSize: uniform(new Vector2(), 'ivec2'),
    /** The texel of the field where the chunk's slot starts, along x and z. */
    slot: uniform(new Vector2(), 'ivec2'),
    /** The layer of the field its lowest cells are held in (see `lowestLayer`). */
    first: uniform(0, 'uint'),
    /** How far the slot has eased to its latest bake, from 0 to 1. */
    eased: uniform(1),
});

type Buffers = ReturnType<typeof createBuffers>;
type Uniforms = ReturnType<typeof createUniforms>;
type Inputs = { buffers: Buffers; uniforms: Uniforms };

/** Whether a wall stands between `from` and `to`, 1 if one does: `isBlocked` on the GPU. */
const blockedBetween = ({ buffers, uniforms }: Inputs, from: Node<'vec2'>, to: Node<'vec2'>): Node<'float'> =>
    Fn(() => {
        const { margin } = lightFieldConfig;
        const delta = to.sub(from).toVar();
        const distance = length(delta).toVar();
        const blocked = float(0).toVar();
        If(distance.greaterThan(margin * 2), () => {
            const step = uniforms.wallCell.mul(0.5).toVar();
            const count = int(floor(distance.sub(margin * 2).div(step))).toVar();
            namedLoop('wallStep', { start: 0, end: count, inclusive: true }, (index) => {
                const at = from.add(delta.mul(float(index).mul(step).add(margin).div(distance)));
                const cell = ivec2(floor(at.sub(uniforms.wallCorner).div(uniforms.wallCell))).toVar();
                const size = uniforms.wallSize;
                const inside = cell.x.greaterThanEqual(0).and(cell.y.greaterThanEqual(0));
                If(inside.and(cell.x.lessThan(size.x)).and(cell.y.lessThan(size.y)), () => {
                    const bit = uint(cell.y.mul(size.x).add(cell.x)).toVar();
                    const word = buffers.walls.element(bit.shiftRight(uint(5)));
                    If(
                        word
                            .shiftRight(bit.bitAnd(uint(31)))
                            .bitAnd(uint(1))
                            .equal(uint(1)),
                        () => {
                            blocked.assign(1);
                            Break();
                        },
                    );
                });
            });
        });
        return blocked;
    })();

/** `lobe` of `bake.ts`: how much of its light a patch sends out at a cosine of `cosine` from the way it faces. */
const lobe = (cosine: Node<'float'>): Node<'float'> => max(cosine.add(bounceConfig.wrap).div(1 + bounceConfig.wrap), 0);

/** The centre of square `square`, counted row by row from the corner of the chunks read. */
const squareCentre = ({ uniforms }: Inputs, square: Node<'uint'>): Node<'vec2'> =>
    uniforms.origin.sub(worldConfig.chunkSize).add(
        vec2(float(square.mod(uint(squaresAcross))), float(square.div(uint(squaresAcross))))
            .add(0.5)
            .mul(surfaceConfig.cell),
    );

/** The centre of column `column` of the chunk's cells, counted row by row. */
const columnCentre = ({ uniforms }: Inputs, column: Node<'uint'>): Node<'vec2'> => {
    const side = uint(lightFieldConfig.cellsPerChunk);
    return uniforms.origin.add(vec2(float(column.mod(side)), float(column.div(side))).add(0.5));
};

/** Which fixtures each square of patches sees: one invocation for each square and fixture. */
const squareSightKernel = (inputs: Inputs): ComputeNode =>
    Fn(() => {
        const { buffers, uniforms } = inputs;
        const square = instanceIndex.div(uniforms.fixtureCount).toVar();
        const fixture = instanceIndex.mod(uniforms.fixtureCount).toVar();
        const seen = uint(0).toVar();
        If(buffers.squares.element(square).y.greaterThan(uint(0)), () => {
            const centre = squareCentre(inputs, square).toVar();
            const light = buffers.fixtures.element(fixture.mul(uint(2))).toVar();
            If(length(light.xz.sub(centre)).lessThan(light.w), () => {
                If(blockedBetween(inputs, centre, light.xz).equal(0), () => {
                    seen.assign(1);
                });
            });
        });
        buffers.squareSight.element(instanceIndex).assign(seen);
    })()
        .compute(1)
        .setName('lightFieldSquareSight');

/** `lightOnPatch` of `bake.ts`: the fixture light falling on patch `patch` of square `square`, times its albedo and share. */
const lightOnPatch = (inputs: Inputs, patch: Node<'uint'>, square: Node<'uint'>): Node<'vec3'> =>
    Fn(() => {
        const { buffers, uniforms } = inputs;
        const position = buffers.patches.element(patch.mul(uint(3))).xyz.toVar();
        const normal = buffers.patches.element(patch.mul(uint(3)).add(uint(1))).xyz.toVar();
        const sight = square.mul(uniforms.fixtureCount).toVar();
        const light = vec3(0).toVar();
        namedLoop('fixture', { start: 0, end: int(uniforms.fixtureCount) }, (index) => {
            const fixture = uint(index).toVar();
            If(buffers.squareSight.element(sight.add(fixture)).equal(uint(1)), () => {
                const at = buffers.fixtures.element(fixture.mul(uint(2))).toVar();
                const toward = at.xyz.sub(position).toVar();
                const distanceSquared = dot(toward, toward).toVar();
                const cosine = dot(toward, normal).div(sqrt(distanceSquared.add(1e-6)));
                const above = clamp(toward.y.negate().div(0.5), 0, 1);
                const weight = fieldFalloff(distanceSquared, at.w)
                    .mul(max(cosine, 0))
                    .mul(mix(float(1), float(bounceConfig.upward), above));
                light.addAssign(buffers.fixtures.element(fixture.mul(uint(2)).add(uint(1))).xyz.mul(weight));
            });
        });
        return light.mul(buffers.patches.element(patch.mul(uint(3)).add(uint(2))).xyz);
    })();

/** The light each group of patches sends on, as `sendFrom` of `bake.ts` does: one invocation for each group. */
const gatherKernel = (inputs: Inputs): ComputeNode =>
    Fn(() => {
        const { buffers } = inputs;
        const { offset, minimum } = bounceConfig;
        const group = buffers.groups.element(instanceIndex).toVar();
        const from = vec3(0).toVar();
        const facing = vec3(0).toVar();
        const color = vec3(0).toVar();
        const total = float(0).toVar();
        namedLoop('patchIndex', { start: int(group.x), end: int(group.x.add(group.y)) }, (index) => {
            const patch = uint(index).toVar();
            const light = lightOnPatch(inputs, patch, group.z).toVar();
            const power = dot(light, luminance).toVar();
            If(power.greaterThanEqual(minimum / 4), () => {
                const normal = buffers.patches.element(patch.mul(uint(3)).add(uint(1))).xyz.toVar();
                from.addAssign(
                    buffers.patches
                        .element(patch.mul(uint(3)))
                        .xyz.add(normal.mul(offset))
                        .mul(power),
                );
                facing.addAssign(normal.mul(power));
                color.addAssign(light);
                total.addAssign(power);
            });
        });
        const sent = instanceIndex.mul(uint(3)).toVar();
        const size = length(facing).toVar();
        buffers.sent
            .element(sent)
            .assign(vec4(from.div(max(total, 1e-9)), select(total.greaterThanEqual(minimum), float(1), float(0))));
        buffers.sent.element(sent.add(uint(1))).assign(vec4(color, 0));
        buffers.sent
            .element(sent.add(uint(2)))
            .assign(vec4(facing.div(select(size.greaterThan(0), size, float(1))), 0));
    })()
        .compute(1)
        .setName('lightFieldGather');

/** Which fixtures, then which squares, each column of cells sees: one invocation for each column and each. */
const columnSightKernel = (inputs: Inputs): ComputeNode =>
    Fn(() => {
        const { buffers, uniforms } = inputs;
        const sources = uniforms.fixtureCount.add(uint(squareCount)).toVar();
        const source = instanceIndex.mod(sources).toVar();
        const centre = columnCentre(inputs, instanceIndex.div(sources)).toVar();
        const target = vec2(0).toVar();
        const reach = float(0).toVar();
        If(source.lessThan(uniforms.fixtureCount), () => {
            const light = buffers.fixtures.element(source.mul(uint(2))).toVar();
            target.assign(light.xz);
            reach.assign(light.w);
        }).Else(() => {
            const square = source.sub(uniforms.fixtureCount).toVar();
            If(buffers.squares.element(square).y.greaterThan(uint(0)), () => {
                target.assign(squareCentre(inputs, square));
                reach.assign(squareReach);
            });
        });
        const seen = uint(0).toVar();
        If(length(target.sub(centre)).lessThan(reach), () => {
            If(blockedBetween(inputs, centre, target).equal(0), () => {
                seen.assign(1);
            });
        });
        buffers.columnSight.element(instanceIndex).assign(seen);
    })()
        .compute(1)
        .setName('lightFieldColumnSight');

/** The light falling on a cell and the way it comes from, as long as it is bright, as `addToColumn` of `bake.ts` gathers both. */
type Gathered = { light: ReturnType<typeof gatheredStart>; way: ReturnType<typeof gatheredStart> };
const gatheredStart = () => vec3(0).toVar();

/** Adds light of `color` that reaches a cell `weight` strong, `toward` it over the square of `distanceSquared` metres. */
const addLight = (
    { light, way }: Gathered,
    color: Node<'vec3'>,
    weight: Node<'float'>,
    toward: Node<'vec3'>,
    distanceSquared: Node<'float'>,
): void => {
    const shed = color.mul(weight).toVar();
    light.addAssign(shed);
    way.subAssign(toward.mul(dot(shed, luminance).div(sqrt(distanceSquared.add(1e-6)))));
};

/**
 * Adds the light the groups of the squares a column sees send on to `position`, `again` as strong, as `bakeColumn` of `bake.ts`
 * does.
 */
const addBounced = (
    inputs: Inputs,
    gathered: Gathered,
    position: Node<'vec3'>,
    sight: Node<'uint'>,
    again: Node<'float'>,
): void => {
    const { buffers, uniforms } = inputs;
    const local = position.xz.sub(uniforms.origin.sub(worldConfig.chunkSize)).div(surfaceConfig.cell).toVar();
    const near = squareReach / surfaceConfig.cell;
    const first = ivec2(max(floor(local.sub(near)), vec2(0))).toVar();
    const last = ivec2(min(floor(local.add(near)), vec2(squaresAcross - 1))).toVar();
    namedLoop('squareDown', { start: first.y, end: last.y, inclusive: true }, (down) => {
        namedLoop('squareAcross', { start: first.x, end: last.x, inclusive: true }, (across) => {
            const square = uint(down.mul(squaresAcross).add(across)).toVar();
            If(buffers.columnSight.element(sight.add(square)).equal(uint(1)), () => {
                const groups = buffers.squares.element(square).toVar();
                namedLoop('group', { start: int(groups.x), end: int(groups.x.add(groups.y)) }, (index) => {
                    const group = uint(index).mul(uint(3)).toVar();
                    const from = buffers.sent.element(group).toVar();
                    If(from.w.greaterThan(0), () => {
                        const toward = position.sub(from.xyz).toVar();
                        const distanceSquared = dot(toward, toward).toVar();
                        const faces = buffers.sent.element(group.add(uint(2))).xyz;
                        const weight = fieldFalloff(distanceSquared, float(bounceConfig.reach)).mul(
                            lobe(dot(faces, toward).div(sqrt(distanceSquared.add(1e-6)))),
                        );
                        const color = buffers.sent.element(group.add(uint(1))).xyz;
                        addLight(gathered, color, weight.mul(again), toward, distanceSquared);
                    });
                });
            });
        });
    });
};

/** The cell of the slot this invocation is for: its place in `easing`, and its texel of the field. */
const cellOf = ({ uniforms }: Inputs, column: Node<'uint'>, layer: Node<'uint'>) => {
    const { slots, cellsPerChunk, layers } = lightFieldConfig;
    const side = uint(cellsPerChunk);
    const slot = uniforms.slot.div(cellsPerChunk);
    return {
        place: uint(slot.x.add(slot.y.mul(slots)))
            .mul(uint(cellCount))
            .add(instanceIndex),
        texel: ivec3(
            uniforms.slot.x.add(int(column.mod(side))),
            int(layer.add(uniforms.first).mod(uint(layers))),
            uniforms.slot.y.add(int(column.div(side))),
        ),
    };
};

/** `light` as one word of `easing`. */
const packCell = (light: Node<'vec4'>): Node<'uint'> => nodeOf<'uint'>(packUnorm4x8(light), 'A packed cell');

/** The light a cell shows, `eased` of the way between the two it holds. */
const easedLight = (held: Node<'uvec2'>, eased: Node<'float'>): Node<'vec4'> =>
    mix(
        nodeOf<'vec4'>(unpackUnorm4x8(held.x), 'An unpacked cell'),
        nodeOf<'vec4'>(unpackUnorm4x8(held.y), 'An unpacked cell'),
        eased,
    );

/** Writes the slot as far as it has eased to its latest bake into `field`: one invocation for each cell. */
const easeKernel = (inputs: Inputs, field: Storage3DTexture): ComputeNode =>
    Fn(() => {
        const { buffers, uniforms } = inputs;
        const column = instanceIndex.mod(uint(columnCount)).toVar();
        const { place, texel } = cellOf(inputs, column, instanceIndex.div(uint(columnCount)));
        const { layers, heldLayers } = lightFieldConfig;
        const held = buffers.easing.element(place).toVar();
        const light = easedLight(held.xy, uniforms.eased).toVar();
        const way = easedLight(held.zw, uniforms.eased).toVar();
        const target = storageTexture3D(field).toWriteOnly();
        const above = ivec3(0, heldLayers, 0);
        textureStore(target, texel, light);
        textureStore(target, texel.add(above), way);
        // The lowest layer held is there again over the highest, since the two halves cannot wrap by themselves.
        If(texel.y.equal(0), () => {
            const again = texel.add(ivec3(0, layers, 0)).toVar();
            textureStore(target, again, light);
            textureStore(target, again.add(above), way);
        });
    })()
        .compute(cellCount)
        .setName('lightFieldEase');

/** Lights every cell of the chunk and sets it as what its slot eases to, from what it shows: one invocation for each cell. */
const cellsKernel = (inputs: Inputs): ComputeNode =>
    Fn(() => {
        const { buffers, uniforms } = inputs;
        const { lightRange, ambientRange } = lightFieldConfig;
        const column = instanceIndex.mod(uint(columnCount)).toVar();
        const layer = instanceIndex.div(uint(columnCount)).toVar();
        const centre = columnCentre(inputs, column).toVar();
        const position = vec3(centre.x, uniforms.lowest.add(float(layer)), centre.y).toVar();
        const sight = column.mul(uniforms.fixtureCount.add(uint(squareCount))).toVar();
        const gathered: Gathered = { light: gatheredStart(), way: gatheredStart() };
        const { light, way } = gathered;
        namedLoop('fixture', { start: 0, end: int(uniforms.fixtureCount) }, (index) => {
            const fixture = uint(index).toVar();
            If(buffers.columnSight.element(sight.add(fixture)).equal(uint(1)), () => {
                const at = buffers.fixtures.element(fixture.mul(uint(2))).toVar();
                const toward = position.sub(at.xyz).toVar();
                const distanceSquared = dot(toward, toward).toVar();
                const color = buffers.fixtures.element(fixture.mul(uint(2)).add(uint(1))).xyz;
                addLight(gathered, color, fieldFalloff(distanceSquared, at.w), toward, distanceSquared);
            });
        });
        const terms = buffers.columns.element(column).toVar();
        addBounced(inputs, gathered, position, sight.add(uniforms.fixtureCount), terms.z);
        const brightness = dot(light, luminance).toVar();
        const lit = smoothstep(ambientConfig.dark, ambientConfig.lit, brightness);
        const ambient = clamp(terms.x.add(terms.y.mul(lit)), ambientConfig.least, ambientRange).mul(
            buffers.sky.element(layer),
        );
        const stored = vec4(sqrt(clamp(light.div(lightRange), 0, 1)), clamp(ambient.div(ambientRange), 0, 1));
        const comesFrom = clamp(way.div(max(brightness, leastLight)), -1, 1);
        const storedWay = vec4(round(comesFrom.mul(wayBytes.span)).add(wayBytes.middle).div(255), 0);
        const held = buffers.easing.element(cellOf(inputs, column, layer).place);
        const before = held.toVar();
        const shown = packCell(easedLight(before.xy, uniforms.eased));
        const shownWay = packCell(easedLight(before.zw, uniforms.eased));
        held.assign(uvec4(shown, packCell(stored), shownWay, packCell(storedWay)));
    })()
        .compute(1)
        .setName('lightFieldCells');

/** Writes `data` to the start of `buffer`, for its next use. */
const fill = <TNodeType>(buffer: StorageBufferNode<TNodeType>, data: Float32Array | Uint32Array): void => {
    if (data.length === 0) return;

    const attribute = buffer.value;
    attribute.array.set(data);
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, data.length);
    attribute.needsUpdate = true;
};

/** Yielded by work handed to the graphics card that is all it should be handed in one frame. */
export type CardShare = 'card';

/**
 * Bakes a chunk's light field on the GPU, as `bakeChunk` of `bake.ts` does on the CPU, for the
 * field texture: which fixtures and squares each place sees past the walls, the light each group of
 * patches sends on, then every cell. Four compute passes, each over everything at once, a chunk at a time, in three shares
 * for as many frames: in one, they would hold up the picture drawn after them.
 */
export class ComputeBake {
    /** The field all lit surfaces sample, `slots` chunks of cells a side, written by the bake. */
    readonly field: Storage3DTexture;
    private readonly inputs: Inputs = { buffers: createBuffers(), uniforms: createUniforms() };
    private readonly kernels: {
        squareSight: ComputeNode;
        gather: ComputeNode;
        columnSight: ComputeNode;
        cells: ComputeNode;
        ease: ComputeNode;
    };

    constructor(private readonly renderer: WebGPURenderer) {
        const { slots, cellsPerChunk, heldLayers } = lightFieldConfig;
        const width = slots * cellsPerChunk;
        this.field = new Storage3DTexture(width, heldLayers * 2, width);
        this.kernels = {
            squareSight: squareSightKernel(this.inputs),
            gather: gatherKernel(this.inputs),
            columnSight: columnSightKernel(this.inputs),
            cells: cellsKernel(this.inputs),
            ease: easeKernel(this.inputs, this.field),
        };
    }

    /**
     * Bakes `source` for the slot whose first texel is `slot` along x and z, which `ease` then brings in from
     * what it shows, `eased` of the way to its bake before by then. It yields where the graphics card has had its share of a frame.
     * Answers false, baking nothing, when the source holds more than the bake has room for (see `packingCapacity`).
     */
    *bake(source: BakeSource, slot: Vec2, eased: () => number): Generator<CardShare, boolean> {
        const packed = packBake(source);
        if (!packed) return false;

        this.load(source, packed);
        const { squareSight, gather, columnSight, cells } = this.kernels;
        this.run([squareSight, squareCount * packed.fixtureCount], [gather, packed.groupCount]);
        yield 'card';
        this.run([columnSight, columnCount * (packed.fixtureCount + squareCount)]);
        yield 'card';
        // Other slots have eased on meanwhile, by the same uniforms, and so has this one.
        this.inputs.uniforms.slot.value.set(...slot);
        this.inputs.uniforms.eased.value = eased();
        this.run([cells, cellCount]);
        return true;
    }

    /** Runs each kernel over so many invocations, one after another. */
    private run(...passes: readonly [ComputeNode, number][]): void {
        // three.js declares `setCount`, but r188 has only the field.
        for (const [kernel, count] of passes) kernel.count = count;
        const wanted = passes.filter(([, count]) => count > 0).map(([kernel]) => kernel);
        if (wanted.length) this.renderer.compute(wanted);
    }

    /** Shows the slot at `slot`, its lowest cells in layer `first`, as far as `eased` of the way to its latest bake. */
    ease(slot: Vec2, first: number, eased: number): void {
        this.inputs.uniforms.slot.value.set(...slot);
        this.inputs.uniforms.first.value = first;
        this.inputs.uniforms.eased.value = eased;
        this.renderer.compute(this.kernels.ease);
    }

    private load(source: BakeSource, packed: PackedBake): void {
        const { buffers, uniforms } = this.inputs;
        fill(buffers.fixtures, packed.fixtures);
        fill(buffers.patches, packed.patches);
        fill(buffers.groups, packed.groups);
        fill(buffers.squares, packed.squares);
        fill(buffers.walls, packed.walls);
        fill(buffers.columns, packed.columns);
        fill(buffers.sky, packed.sky);
        uniforms.origin.value.set(...source.origin);
        uniforms.lowest.value = lowestCell(source.floor);
        uniforms.fixtureCount.value = packed.fixtureCount;
        uniforms.wallCorner.value.set(...source.occupancy.origin);
        uniforms.wallCell.value = source.occupancy.cell;
        uniforms.wallSize.value.set(source.occupancy.columns, source.occupancy.rows);
    }
}
