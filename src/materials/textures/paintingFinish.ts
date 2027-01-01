import type { SeededRandom } from '../../shared/random';
import type { Canvas2D } from './paintingKit';

/** How a composed picture is turned into paint: `oil` for the old masters, `light` for dream scenes, `crisp` for none. */
export type PaintingFinish = 'oil' | 'light' | 'crisp';

type Brush = {
    /** Strokes' width in texels at the broad pass. */
    size: number;
    /** Share of the canvas the broad strokes cover, over and over. */
    coverage: number;
    /** Blur of the underpaint beneath, in texels. */
    soften: number;
    /** How strongly the corners darken. */
    chiaroscuro: number;
    /** The strength of the warm varnish. */
    varnish: number;
};

const brushes = {
    oil: { size: 4, coverage: 1.8, soften: 1.8, chiaroscuro: 0.55, varnish: 0.5 },
    light: { size: 4, coverage: 0.8, soften: 1, chiaroscuro: 0.2, varnish: 0.14 },
} as const satisfies Record<Exclude<PaintingFinish, 'crisp'>, Brush>;

/**
 * Repaints the picture in `source` stroke by stroke: a softened underpaint, broad strokes that follow the
 * edges they cross, finer ones where there is detail, each a little off in hue and value; then a falloff of
 * light from `light` and a warm glaze. Returns the finished canvas.
 */
export const painterlyFinish = (
    source: Canvas2D,
    random: SeededRandom,
    width: number,
    height: number,
    finish: Exclude<PaintingFinish, 'crisp'>,
    light: [number, number] = [0.45, 0.35],
): Canvas2D => {
    const brush = brushes[finish];
    const destination = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
    if (!destination) throw new Error('2D canvas unavailable');

    const { data } = source.getImageData(0, 0, width, height);
    const luminance = new Float32Array(width * height);
    for (let texel = 0; texel < luminance.length; texel++)
        luminance[texel] = (data[texel * 4] * 0.3 + data[texel * 4 + 1] * 0.59 + data[texel * 4 + 2] * 0.11) / 255;
    destination.filter = `blur(${brush.soften}px)`;
    destination.drawImage(source.canvas, 0, 0);
    destination.filter = 'none';
    destination.lineCap = 'round';

    const at = (x: number, y: number) =>
        luminance[Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x))];
    const [swirl, tilt] = [random.range(0.008, 0.016), random.range(-0.7, 0.2)];
    const stroke = (size: number, detailOnly: boolean) => {
        const x = random.range(0, width);
        const y = random.range(0, height);
        const [column, row] = [Math.floor(x), Math.floor(y)];
        const reach = Math.max(2, Math.round(size * 0.6));
        const gradientX = at(column + reach, row) - at(column - reach, row);
        const gradientY = at(column, row + reach) - at(column, row - reach);
        const edge = Math.hypot(gradientX, gradientY);
        if (detailOnly && edge < 0.06) return;

        const flow = tilt + Math.sin(x * swirl + Math.sin(y * swirl * 1.7) * 2) * 0.9;
        const angle = edge > 0.03 ? Math.atan2(gradientY, gradientX) + Math.PI / 2 : flow;
        const length = size * random.range(1.3, 2.6);
        const pixel = (row * width + column) * 4;
        const value = random.range(-9, 9);
        const [red, green, blue] = [
            data[pixel] * 0.93 + 6 + value + random.range(-5, 5),
            data[pixel + 1] * 0.9 + 3 + value,
            data[pixel + 2] * 0.82 + value + random.range(-5, 5),
        ];
        destination.strokeStyle = `rgb(${Math.round(red)}, ${Math.round(green)}, ${Math.round(blue)})`;
        destination.lineWidth = size * random.range(0.6, 1);
        const [dx, dy] = [Math.cos(angle) * length * 0.5, Math.sin(angle) * length * 0.5];
        destination.beginPath();
        destination.moveTo(x - dx, y - dy);
        destination.lineTo(x + dx, y + dy);
        destination.stroke();
    };
    const broad = Math.round((width * height * brush.coverage) / (brush.size * brush.size * 1.6));
    for (let count = 0; count < broad; count++) stroke(brush.size, false);
    const fine = Math.round(broad * 1.5);
    for (let count = 0; count < fine; count++) stroke(brush.size * 0.5, true);

    // Light falls off from `light`, and a warm varnish yellows everything.
    const [lx, ly] = [light[0] * width, light[1] * height];
    const falloff = destination.createRadialGradient(lx, ly, width * 0.1, lx, ly, width * 0.85);
    falloff.addColorStop(0, 'rgba(0, 0, 0, 0)');
    falloff.addColorStop(1, `rgba(14, 8, 2, ${brush.chiaroscuro})`);
    destination.fillStyle = falloff;
    destination.fillRect(0, 0, width, height);
    destination.globalCompositeOperation = 'multiply';
    destination.fillStyle = `rgba(236, 196, 132, ${brush.varnish})`;
    destination.fillRect(0, 0, width, height);
    destination.globalCompositeOperation = 'source-over';
    return destination;
};
