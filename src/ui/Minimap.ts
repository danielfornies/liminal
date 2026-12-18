import { openSpanOf } from '../construction/edgeFrame';
import { archetypes } from '../design/archetypes';
import { worldConfig } from '../design/worldConfig';
import { zones } from '../design/zones';
import type { Vec2 } from '../types/geometry';
import type { ChunkCoordinates, Side } from '../types/world';
import { chunkAt, neighborOf } from '../world/chunkKeys';
import type { WorldLayout } from '../world/WorldLayout';
import { element } from './dom';

export type MinimapView = {
    position: Vec2;
    yaw: number;
    targetEdge?: { chunk: ChunkCoordinates; side: Side };
    /** Shows every chunk, discovered or not, as the architect sees the world. */
    revealAll?: boolean;
};

const radiusInChunks = 5;
const cellPixels = 30;
const ink = 'rgba(24, 19, 14, 0.85)';
const paper = '#efe7d6';
const labelFont = "9px 'IBM Plex Mono', ui-monospace, 'SF Mono', Menlo, monospace";

/**
 * A top-down plan of the chunks around the player that they have stood in: zones, archetypes and the openings of their
 * edges, faded like a remembered map and dissolving into the dark at its edges. Ground not yet walked stays
 * dark, except to the architect.
 */
export class Minimap {
    private readonly canvas = element('canvas');
    private readonly root = element('div', { className: 'minimap' }, [
        this.canvas,
        element('div', { className: 'grain' }),
    ]);
    private readonly context: CanvasRenderingContext2D;

    constructor(
        parent: HTMLElement,
        private readonly layout: WorldLayout,
    ) {
        const size = (radiusInChunks * 2 + 1) * cellPixels;
        this.canvas.width = size * devicePixelRatio;
        this.canvas.height = size * devicePixelRatio;
        this.canvas.style.width = `${size}px`;
        this.canvas.style.height = `${size}px`;
        const context = this.canvas.getContext('2d');
        if (!context) throw new Error('2D canvas unavailable');

        this.context = context;
        parent.append(this.root);
    }

    set visible(visible: boolean) {
        this.root.classList.toggle('visible', visible);
    }

    get visible(): boolean {
        return this.root.classList.contains('visible');
    }

    draw(view: MinimapView): void {
        if (!this.visible) return;

        const { context } = this;
        const chunkSize = worldConfig.chunkSize;
        const center = chunkAt(view.position[0], view.position[1], chunkSize);
        context.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
        context.clearRect(0, 0, this.canvas.width, this.canvas.height);
        const origin = (coordinates: ChunkCoordinates): Vec2 => [
            (coordinates.x - center.x + radiusInChunks) * cellPixels,
            (coordinates.z - center.z + radiusInChunks) * cellPixels,
        ];
        for (let dx = -radiusInChunks; dx <= radiusInChunks; dx++) {
            for (let dz = -radiusInChunks; dz <= radiusInChunks; dz++) {
                const coordinates = { x: center.x + dx, z: center.z + dz };
                this.drawChunk(coordinates, origin(coordinates), dx === 0 && dz === 0, view.revealAll ?? false);
            }
        }
        if (view.targetEdge) this.drawEdge(view.targetEdge.side, origin(view.targetEdge.chunk), '#ff5a3c', 3);
        this.drawPlayer(view, center);
    }

    private drawChunk(coordinates: ChunkCoordinates, [x, y]: Vec2, isCurrent: boolean, revealAll: boolean): void {
        const { context } = this;
        const known = (chunk: ChunkCoordinates) => revealAll || this.layout.isDiscovered(chunk);
        if (known(coordinates)) {
            const record = this.layout.chunk(coordinates);
            context.globalAlpha = !revealAll || this.layout.isCommitted(coordinates) ? 0.9 : 0.35;
            context.fillStyle = zones[record.zone].mapColor;
            context.fillRect(x, y, cellPixels, cellPixels);
            context.globalAlpha = 1;
            context.fillStyle = 'rgba(24, 19, 14, 0.5)';
            context.font = labelFont;
            context.fillText(archetypes[record.archetype].label.slice(0, 4), x + 3, y + 11);
        }
        // Each chunk draws its north and west edges; an edge shows once either chunk beside it is known.
        const edges = this.layout.edgesOf(coordinates);
        for (const side of ['n', 'w'] as const) {
            if (known(coordinates) || known(neighborOf(coordinates, side)))
                this.drawEdge(side, [x, y], ink, 1.5, openSpanOf(edges[side].shape));
        }
        if (isCurrent) {
            context.strokeStyle = paper;
            context.lineWidth = 1;
            context.setLineDash([3, 3]);
            context.strokeRect(x + 2, y + 2, cellPixels - 4, cellPixels - 4);
            context.setLineDash([]);
        }
    }

    /** Draws an edge, leaving a gap where it is open. */
    private drawEdge(side: Side, [x, y]: Vec2, color: string, width: number, gap: Vec2 | null = null): void {
        const { context } = this;
        const scale = cellPixels / worldConfig.chunkSize;
        const along: Vec2[] = gap
            ? [
                  [0, gap[0] * scale],
                  [gap[1] * scale, cellPixels],
              ]
            : [[0, cellPixels]];
        context.strokeStyle = color;
        context.lineWidth = width;
        context.beginPath();
        for (const [from, to] of along) {
            if (to - from < 0.5) continue;

            const horizontal = side === 'n' || side === 's';
            const fixed = side === 's' ? y + cellPixels : side === 'e' ? x + cellPixels : horizontal ? y : x;
            if (horizontal) {
                context.moveTo(x + from, fixed);
                context.lineTo(x + to, fixed);
            } else {
                context.moveTo(fixed, y + from);
                context.lineTo(fixed, y + to);
            }
        }
        context.stroke();
    }

    private drawPlayer(view: MinimapView, center: ChunkCoordinates): void {
        const { context } = this;
        const scale = cellPixels / worldConfig.chunkSize;
        const x = (view.position[0] - (center.x - radiusInChunks) * worldConfig.chunkSize) * scale;
        const y = (view.position[1] - (center.z - radiusInChunks) * worldConfig.chunkSize) * scale;
        context.save();
        context.translate(x, y);
        context.rotate(-view.yaw);
        context.fillStyle = paper;
        context.shadowColor = 'rgba(255, 235, 205, 0.9)';
        context.shadowBlur = 8;
        context.beginPath();
        context.moveTo(0, -7);
        context.lineTo(4.5, 5);
        context.lineTo(-4.5, 5);
        context.closePath();
        context.fill();
        context.shadowBlur = 0;
        context.strokeStyle = ink;
        context.lineWidth = 1;
        context.stroke();
        context.restore();
    }
}
