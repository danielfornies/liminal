import type { SeededRandom } from '../../shared/random';
import { hashUnit } from '../../shared/random';
import { type GlassRoom, glassRooms } from '../wallSheets';
import { type Canvas2D, fillEllipse, fillPolygon, glow, silhouette, vertical } from './paintingKit';
import { inCells, paintedCanvas, soften } from './sheetKit';
import { TexelCanvas, type TextureSet } from './TexelCanvas';

type Room = (context: Canvas2D, random: SeededRandom, width: number, height: number) => void;

const wash = (context: Canvas2D, width: number, height: number, top: string, foot: string): void => {
    context.fillStyle = vertical(context, height, [
        [0, top],
        [1, foot],
    ]);
    context.fillRect(0, 0, width, height);
};

/** What stands in each room, painted plainly: the glass blurs it to shapes and colours. */
const rooms: Record<GlassRoom, Room> = {
    office: (context, random, width, height) => {
        wash(context, width, height, '#e9efdc', '#b8bfa4');
        context.fillStyle = '#fbfff0';
        for (const x of [70, 260, 430]) context.fillRect(x, 14, 90, 16);
        context.fillStyle = '#6a5a44';
        for (const x of [40, 300]) context.fillRect(x, 176, 170, 80);
        context.fillStyle = '#2c3a40';
        for (const x of [96, 372]) context.fillRect(x, 128, 60, 46);
        silhouette(context, 246 + random.range(-16, 16), height + 20, 214, '#2a2c30');
    },
    pool: (context, random, width, height) => {
        wash(context, width, height, '#7fd0d6', '#1f8f9e');
        for (let ripple = 0; ripple < 40; ripple++)
            fillEllipse(
                context,
                [random.range(0, width), random.range(height * 0.35, height)],
                [random.range(16, 52), random.range(2, 5)],
                'rgba(230, 255, 250, 0.7)',
            );
        context.fillStyle = '#c9ecec';
        for (const x of [60, 190, 330, 460]) context.fillRect(x, 0, 16, 110);
    },
    hotel: (context, _random, width, height) => {
        wash(context, width, height, '#6a3826', '#3c1c16');
        glow(context, [150, 96], 210, [255, 196, 110], 1);
        fillPolygon(
            context,
            [
                [112, 110],
                [188, 110],
                [168, 62],
                [132, 62],
            ],
            '#ffe9b8',
        );
        context.fillStyle = '#8c2e2a';
        context.fillRect(270, 150, 220, 110);
        context.fillStyle = '#e8d8bc';
        context.fillRect(400, 138, 80, 34);
        context.fillStyle = '#2a1410';
        context.fillRect(146, 110, 8, 146);
    },
    classroom: (context, _random, width, height) => {
        wash(context, width, height, '#f0ecd0', '#d8b878');
        context.fillStyle = '#2f5a46';
        context.fillRect(110, 46, 290, 92);
        for (const [index, color] of ['#d23a2e', '#2f7fbf', '#e8a020', '#3a9a58', '#d23a2e'].entries()) {
            context.fillStyle = color;
            context.fillRect(20 + index * 104, 192, 54, 64);
        }
        context.fillStyle = '#fffdf0';
        context.fillRect(0, 0, width, 14);
    },
    workshop: (context, random, width, height) => {
        wash(context, width, height, '#5a4a30', '#2c241a');
        glow(context, [330, 70], 200, [255, 170, 70], 0.95);
        context.fillStyle = '#16140f';
        for (const [x, top, wide] of [
            [30, 90, 90],
            [140, 150, 120],
            [420, 60, 60],
        ])
            context.fillRect(x, top, wide, height - top);
        context.lineWidth = 18;
        context.strokeStyle = '#7c4a26';
        context.beginPath();
        context.moveTo(0, 40);
        context.lineTo(300, 40);
        context.lineTo(300, 200);
        context.stroke();
        fillEllipse(context, [330, 70], [16, 16], '#fff0c8');
        random.next();
    },
    club: (context, random, width, height) => {
        wash(context, width, height, '#5a0f3a', '#24081c');
        glow(context, [130, 40], 190, [255, 40, 90], 1);
        glow(context, [400, 60], 180, [90, 60, 255], 0.9);
        for (let dancer = 0; dancer < 9; dancer++)
            silhouette(
                context,
                24 + dancer * 58 + random.range(-10, 10),
                height + random.range(20, 50),
                random.range(170, 214),
                '#0c0510',
            );
    },
    greenhouse: (context, random, width, height) => {
        wash(context, width, height, '#e4f2cc', '#7fae62');
        for (let leaf = 0; leaf < 70; leaf++)
            fillEllipse(
                context,
                [random.range(0, width), random.range(height * 0.25, height)],
                [random.range(14, 46), random.range(7, 14)],
                random.pick(['#2f6a34', '#4c8a3a', '#1f4f2c', '#8ab04a']),
                random.range(-1.3, 1.3),
            );
    },
    corridor: (context, _random, width, height) => {
        wash(context, width, height, '#c8c4a8', '#8a8468');
        for (const [size, color] of [
            [0.8, '#b4ae90'],
            [0.55, '#c8c2a2'],
            [0.32, '#e6e0c0'],
            [0.16, '#fffbe4'],
        ] as const) {
            context.fillStyle = color;
            context.fillRect(
                width / 2 - (width * size) / 2,
                height / 2 - (height * size) / 2,
                width * size,
                height * size,
            );
        }
        silhouette(context, 226, 196, 92, '#3a3830');
    },
};

/** How each pane bends what lies behind it, a cell's pixels sideways: ribs of reeded glass, or blocks set in mortar. */
const reeded = (x: number): { shift: number; shade: number } => {
    const across = ((x % 16) / 16) * 2 - 1;
    return { shift: across * 18, shade: 0.86 + 0.2 * (1 - across * across) };
};

const blocks = (x: number, y: number): { shift: number; shade: number } => {
    const [across, up] = [((x % 64) / 64) * 2 - 1, ((y % 64) / 64) * 2 - 1];
    const edge = Math.max(Math.abs(across), Math.abs(up));
    return { shift: across * -24, shade: edge > 0.93 ? 0.3 : 0.84 + 0.24 * (1 - edge) };
};

/** The rooms seen through glass that lets their light through and none of their edges. */
export const glassRoomTexture = (seed: number): Pick<TextureSet, 'map'> => {
    const [columns, rows] = [1024, 1024];
    const [width, height] = [512, 256];
    const context = paintedCanvas(seed, columns, rows, (canvas, random) => {
        const painters = glassRooms.map((room) => (cell: Canvas2D, wide: number, tall: number) => {
            rooms[room](cell, random, wide, tall);
        });
        inCells(canvas, { x: 0, y: 0, width, height, columns: 2 }, painters);
        soften(canvas, 14);
    });
    const pixels = context.getImageData(0, 0, columns, rows).data;
    return {
        map: new TexelCanvas(columns, rows, true)
            .paint((texel, { x, y }) => {
                const row = rows - 1 - y;
                const cell = Math.floor(row / height) * 2 + Math.floor(x / width);
                const { shift, shade } =
                    cell % 3 === 0 ? reeded(x) : cell % 3 === 1 ? blocks(x, row) : { shift: 0, shade: 1 };
                const left = Math.floor(x / width) * width;
                const column = Math.max(left + 6, Math.min(left + width - 7, Math.round(x + shift)));
                const top = Math.floor(row / height) * height;
                const line = Math.max(top + 6, Math.min(top + height - 7, row));
                const grain = 0.97 + hashUnit(seed, x, row) * 0.05;
                for (let channel = 0; channel < 3; channel++)
                    texel.color[channel] = (pixels[(line * columns + column) * 4 + channel] / 255) * shade * grain;
            })
            .colorImage(),
    };
};
