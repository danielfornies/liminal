import { causewayLamp, causewayWalk } from '../../design/causeways';
import { rectBetween } from '../../shared/rect';
import type { ChunkInfo } from '../../types/chunk';
import type { Vec2 } from '../../types/geometry';
import type { MeshBatcher } from '../MeshBatcher';

/** A room of a long crossing from afar: its walk, and the walls and the lamp on that. What is seen past them is `rendering/CausewaySides.ts`. */
export const drawFarCauseway = (mesh: MeshBatcher, { edges }: ChunkInfo, size: number): void => {
    const { width, deep, wall } = causewayWalk;
    const isAlongX = [edges.w, edges.e].some(({ shape }) => shape.kind !== 'wall');
    const box = (across: Vec2, [bottom, top]: Vec2, material: 'megaConcrete' | 'megaFloor') => {
        const [from, to]: [Vec2, Vec2] = isAlongX
            ? [
                  [0, size / 2 + across[0]],
                  [size, size / 2 + across[1]],
              ]
            : [
                  [size / 2 + across[0], 0],
                  [size / 2 + across[1], size],
              ];
        const rect = rectBetween(from, to);
        mesh.box(material, [rect.x0, bottom, rect.z0], [rect.x1, top, rect.z1]);
    };
    box([-width / 2, width / 2], [-deep, 0], 'megaFloor');
    for (const way of [-1, 1]) {
        const out = (way * width) / 2;
        box([Math.min(out, out + way * 0.15), Math.max(out, out + way * 0.15)], [-deep, wall], 'megaConcrete');
    }
    const [x, z]: Vec2 = isAlongX ? [size / 2, size / 2 + width / 2 - 0.65] : [size / 2 + width / 2 - 0.65, size / 2];
    mesh.box('whiteBlock', [x - 0.11, causewayLamp - 0.24, z - 0.11], [x + 0.11, causewayLamp - 0.12, z + 0.11]);
};
