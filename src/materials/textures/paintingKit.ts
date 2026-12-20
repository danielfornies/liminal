import type { SeededRandom } from '../../shared/random';

export type Canvas2D = OffscreenCanvasRenderingContext2D;

/** One painter of a scene: fills the whole canvas, drawing only from the random it is handed. */
export type Painter = (context: Canvas2D, random: SeededRandom, width: number, height: number) => void;

export type Point = readonly [number, number];

export const vertical = (context: Canvas2D, height: number, stops: [number, string][]) => {
    const gradient = context.createLinearGradient(0, 0, 0, height);
    for (const [at, color] of stops) gradient.addColorStop(at, color);
    return gradient;
};

export const fillPolygon = (context: Canvas2D, points: readonly Point[], color: string | CanvasGradient) => {
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(...points[0]);
    for (const point of points.slice(1)) context.lineTo(...point);
    context.closePath();
    context.fill();
};

export const fillEllipse = (
    context: Canvas2D,
    [x, y]: Point,
    [radiusX, radiusY]: Point,
    color: string | CanvasGradient,
    turn = 0,
) => {
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(x, y, radiusX, radiusY, turn, 0, Math.PI * 2);
    context.fill();
};

/** A soft pool of light or shadow, `colour` fading to nothing over `radius`. */
export const glow = (
    context: Canvas2D,
    [x, y]: Point,
    radius: number,
    colour: [number, number, number],
    alpha: number,
) => {
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, `rgba(${colour.join(',')}, ${alpha})`);
    gradient.addColorStop(1, `rgba(${colour.join(',')}, 0)`);
    context.fillStyle = gradient;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
};

/** Darkens the corners, as old varnish and a deep frame do. */
export const vignette = (context: Canvas2D, width: number, height: number, strength: number) => {
    const shade = context.createRadialGradient(width / 2, height / 2, width * 0.25, width / 2, height / 2, width * 0.8);
    shade.addColorStop(0, 'rgba(10, 6, 2, 0)');
    shade.addColorStop(1, `rgba(10, 6, 2, ${strength})`);
    context.fillStyle = shade;
    context.fillRect(0, 0, width, height);
};

/** A person seen from behind or in shadow: shoulders, a head, nothing else. */
export const silhouette = (context: Canvas2D, x: number, foot: number, height: number, color: string) => {
    const head = height * 0.075;
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(x, foot - height + head, head * 0.85, head, 0, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.moveTo(x - height * 0.13, foot - height * 0.78);
    context.quadraticCurveTo(x, foot - height * 0.86, x + height * 0.13, foot - height * 0.78);
    context.lineTo(x + height * 0.1, foot - height * 0.42);
    context.lineTo(x + height * 0.07, foot);
    context.lineTo(x - height * 0.07, foot);
    context.lineTo(x - height * 0.1, foot - height * 0.42);
    context.closePath();
    context.fill();
};

/** A closed, lumpy outline round `centre`: `lumps` bulges of up to `wobble` of the radius. */
export const blobPath = (
    context: Canvas2D,
    random: SeededRandom,
    [x, y]: Point,
    [radiusX, radiusY]: Point,
    wobble: number,
    lumps = 7,
) => {
    const radii = Array.from({ length: lumps }, () => 1 + random.range(-wobble, wobble));
    const at = (index: number): Point => {
        const angle = (index / lumps) * Math.PI * 2;
        const radius = radii[index % lumps];
        return [x + Math.cos(angle) * radiusX * radius, y + Math.sin(angle) * radiusY * radius];
    };
    context.beginPath();
    const start = at(0);
    context.moveTo((start[0] + at(lumps - 1)[0]) / 2, (start[1] + at(lumps - 1)[1]) / 2);
    for (let index = 0; index < lumps; index++) {
        const [cx, cy] = at(index);
        const [nx, ny] = at(index + 1);
        context.quadraticCurveTo(cx, cy, (cx + nx) / 2, (cy + ny) / 2);
    }
    context.closePath();
};

/** A figure of paint: a head, a body that tapers to `foot`, and a cloth hanging from the shoulders. */
export const figure = (
    context: Canvas2D,
    x: number,
    foot: number,
    height: number,
    colours: { skin: string; cloth: string; hair?: string },
    lean = 0,
) => {
    const head = height * 0.065;
    const shoulder = foot - height * 0.8;
    const top = x + lean * height;
    fillPolygon(
        context,
        [
            [top - height * 0.11, shoulder],
            [top + height * 0.11, shoulder],
            [x + height * 0.14, foot],
            [x - height * 0.14, foot],
        ],
        colours.cloth,
    );
    fillEllipse(context, [top, shoulder - head * 0.9], [head * 0.9, head], colours.skin);
    if (colours.hair) fillEllipse(context, [top, shoulder - head * 1.5], [head, head * 0.6], colours.hair);
};
