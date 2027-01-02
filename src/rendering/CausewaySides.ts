import { BufferAttribute, BufferGeometry, type Material, Mesh, type Scene, type Vector3 } from 'three';
import type { CausewayLine } from '../design/causeways';
import { endlessView } from '../design/endlessRooms';
import { worldConfig } from '../design/worldConfig';
import type { Vec2, Vec3 } from '../types/geometry';

/** How high over the walk the view overhead stands, in metres: over anything that stands on it. */
const roofHeight = 26;

/** How near the end of a crossing its own gate and the view round that stand there, and nothing is drawn across it, in metres. */
const endFrom = worldConfig.chunkSize * (worldConfig.loadRadius - 0.5);

/**
 * The open sides of a long crossing (`design/causeways.ts`), from end to end at once: what is seen past its walls, for as far as it goes, is the endless
 * structure and never the halls that lie beside it, built or not. Each end is closed by the same view from far off, and so is what is overhead, so that
 * all of it is as sharp.
 */
export class CausewaySides {
    private readonly sides: Mesh;
    private readonly roof: Mesh;
    private readonly ends: [Mesh, Mesh];
    private line?: CausewayLine;

    constructor(scene: Scene, material: Material) {
        const pane = () => {
            const mesh = new Mesh(new BufferGeometry(), material);
            mesh.visible = false;
            mesh.name = 'causeway sides';
            scene.add(mesh);
            return mesh;
        };
        this.sides = pane();
        this.roof = pane();
        this.ends = [pane(), pane()];
    }

    /** Stands them along `line`, for an eye at `eye` that is out on it or comes out of the passage at its end, or nowhere. */
    update(line: CausewayLine | undefined, eye: Vector3): void {
        this.sides.visible = !!line;
        this.roof.visible = !!line;
        if (line && line !== this.line) this.lay(line);
        for (const [index, end] of this.ends.entries())
            end.visible = !!line && Math.abs((line.axis === 'x' ? eye.x : eye.z) - line.along[index]) > endFrom;
    }

    private lay(line: CausewayLine): void {
        this.line = line;
        const { across, along } = line;
        const out = worldConfig.chunkSize / 2 - endlessView.inset;
        const [from, to] = along;
        this.sides.geometry.dispose();
        this.sides.geometry = panesOf(line, [
            { a: [from, across - out], b: [to, across - out], faces: [0, 1] },
            { a: [from, across + out], b: [to, across + out], faces: [0, -1] },
        ]);
        this.roof.geometry.dispose();
        this.roof.geometry = roofOf(line, out);
        for (const [index, end] of this.ends.entries()) {
            const at = index ? to - endlessView.inset : from + endlessView.inset;
            end.geometry.dispose();
            end.geometry = panesOf(line, [
                { a: [at, across - out], b: [at, across + out], faces: [index ? -1 : 1, 0] },
            ]);
        }
    }
}

/** One level pane high over a crossing, seen from under it. */
const roofOf = ({ axis, across, along, height }: CausewayLine, out: number): BufferGeometry => {
    const y = height + roofHeight;
    const [from, to] = along;
    const corners = [
        [from, across - out],
        [to, across - out],
        [to, across + out],
        [from, across + out],
    ].flatMap(([on, off]) => (axis === 'x' ? [on, y, off] : [off, y, on]));
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(corners), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array([0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0]), 3));
    geometry.setIndex(axis === 'x' ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
    return geometry;
};

/** Upright panes between points told along a crossing and across it, each facing one way. */
const panesOf = (
    { axis, height }: CausewayLine,
    panes: readonly { a: Vec2; b: Vec2; faces: Vec2 }[],
): BufferGeometry => {
    const { reach } = endlessView;
    const placed = ([on, off]: Vec2, y: number): Vec3 => (axis === 'x' ? [on, y, off] : [off, y, on]);
    const corners = panes.flatMap(({ a, b }) => [
        placed(a, height - reach),
        placed(b, height - reach),
        placed(b, height + reach),
        placed(a, height + reach),
    ]);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(corners.flat()), 3));
    const normals = panes.flatMap(({ faces }) => Array.from({ length: 4 }, () => placed(faces, 0)));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals.flat()), 3));
    geometry.setIndex(
        panes.flatMap(({ a, b, faces }, index) => {
            // Wound so that each is seen from the walk.
            const [alongPane, normal] = [placed([b[0] - a[0], b[1] - a[1]], 0), placed(faces, 0)];
            const isFront = alongPane[2] * normal[0] - alongPane[0] * normal[2] > 0;
            const first = index * 4;
            return (isFront ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]).map((corner) => first + corner);
        }),
    );
    return geometry;
};
