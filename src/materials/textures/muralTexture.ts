import { hash, SeededRandom } from '../../shared/random';
import { writeRgb } from './colors';
import { TexelCanvas, type TextureSet } from './TexelCanvas';

const muralColors = {
    deep: '#163a5f',
    sea: '#2f8f9d',
    sky: '#86c7c2',
    sun: '#e9b44c',
    ember: '#d9822b',
    cream: '#efe6cf',
    red: '#b8432f',
    white: '#f4f1e8',
} as const;

type Painter = (context: CanvasRenderingContext2D, random: SeededRandom, width: number, height: number) => void;

const paintSky: Painter = (context, _random, width, height) => {
    const gradient = context.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, muralColors.deep);
    gradient.addColorStop(0.65, muralColors.sky);
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
};

const paintSun: Painter = (context, random, width, height) => {
    const x = width * random.range(0.25, 0.75);
    const y = height * random.range(0.28, 0.4);
    const radius = height * random.range(0.2, 0.28);
    context.save();
    context.translate(x, y);
    context.fillStyle = muralColors.cream;
    for (let ray = 0; ray < 18; ray++) {
        context.rotate((Math.PI * 2) / 18);
        context.beginPath();
        context.moveTo(-radius * 0.08, 0);
        context.lineTo(0, -radius * 2.4);
        context.lineTo(radius * 0.08, 0);
        context.fill();
    }
    [muralColors.ember, muralColors.sun, muralColors.ember, muralColors.sun].forEach((color, ring) => {
        context.fillStyle = color;
        context.beginPath();
        context.arc(0, 0, radius * (1 - ring * 0.22), 0, Math.PI * 2);
        context.fill();
    });
    context.restore();
};

const paintWaves: Painter = (context, random, width, height) => {
    const bands = [muralColors.sea, muralColors.white, muralColors.deep, muralColors.sea, muralColors.deep];
    bands.forEach((color, band) => {
        const top = height * (0.62 + band * 0.08);
        const amplitude = height * 0.025;
        const phase = random.range(0, Math.PI * 2);
        context.fillStyle = color;
        context.beginPath();
        context.moveTo(0, height);
        for (let x = 0; x <= width; x += 8) {
            context.lineTo(x, top + Math.sin((x / width) * Math.PI * 6 + phase) * amplitude);
        }
        context.lineTo(width, height);
        context.fill();
    });
};

const paintSwimmers: Painter = (context, random, width, height) => {
    const count = random.integer(2, 4);
    for (let swimmer = 0; swimmer < count; swimmer++) {
        const x = width * (0.15 + (0.7 * swimmer) / Math.max(1, count - 1));
        const y = height * random.range(0.55, 0.7);
        context.save();
        context.translate(x, y);
        context.rotate(random.range(-0.5, 0.5));
        context.fillStyle = random.pick([muralColors.cream, muralColors.red]);
        context.beginPath();
        context.ellipse(0, 0, height * 0.11, height * 0.028, 0, 0, Math.PI * 2);
        context.fill();
        context.beginPath();
        context.arc(height * 0.13, -height * 0.01, height * 0.028, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = context.fillStyle;
        context.lineWidth = height * 0.018;
        context.beginPath();
        context.arc(height * 0.02, -height * 0.02, height * 0.09, Math.PI * 1.1, Math.PI * 1.75);
        context.stroke();
        context.restore();
    }
};

const paintBirds: Painter = (context, random, width, height) => {
    context.strokeStyle = muralColors.white;
    context.lineWidth = height * 0.01;
    for (let bird = 0; bird < 5; bird++) {
        const x = width * random.range(0.1, 0.9);
        const y = height * random.range(0.08, 0.3);
        const span = height * random.range(0.03, 0.06);
        context.beginPath();
        context.moveTo(x - span, y);
        context.quadraticCurveTo(x - span / 2, y - span * 0.6, x, y);
        context.quadraticCurveTo(x + span / 2, y - span * 0.6, x + span, y);
        context.stroke();
    }
};

const paintBanner: Painter = (context, random, width, height) => {
    context.save();
    context.translate(width * random.range(0.1, 0.9), height * 0.5);
    context.rotate(random.range(-0.9, -0.5));
    context.fillStyle = muralColors.red;
    context.globalAlpha = 0.85;
    context.fillRect(-width, -height * 0.035, width * 2, height * 0.07);
    context.restore();
};

const composition = (seed: number, columns: number, rows: number): Uint8ClampedArray => {
    const canvas = document.createElement('canvas');
    canvas.width = columns;
    canvas.height = rows;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('2D canvas unavailable');

    const random = new SeededRandom(seed);
    for (const paint of [paintSky, paintBanner, paintSun, paintBirds, paintWaves, paintSwimmers]) {
        paint(context, random, columns, rows);
    }
    return context.getImageData(0, 0, columns, rows).data;
};

/** A Soviet-modernist smalt mosaic: a seeded composition, re-laid as glossy, slightly irregular tiles. */
export const muralTexture = (seed: number, columns = 1024, rows = 512, tilePixels = 8): TextureSet => {
    const pixels = composition(seed, columns, rows);
    const canvas = new TexelCanvas(columns, rows).paint((texel, { x, y }) => {
        const tileX = Math.floor(x / tilePixels);
        const tileY = Math.floor(y / tilePixels);
        const tileHash = hash(seed, tileX, tileY);
        const grout = 0.8 + ((tileHash >>> 4) & 7) * 0.12;
        const localX = x - tileX * tilePixels + 0.5;
        const localY = y - tileY * tilePixels + 0.5;
        const edge = Math.min(localX, tilePixels - localX, localY, tilePixels - localY);
        const sampleX = Math.min(columns - 1, tileX * tilePixels + tilePixels / 2);
        const sampleY = rows - 1 - Math.min(rows - 1, tileY * tilePixels + tilePixels / 2);
        const index = (sampleY * columns + sampleX) * 4;
        const shade = edge < grout ? 0 : 0.88 + (tileHash & 15) / 60;
        if (shade === 0) writeRgb(texel.color, [0.72, 0.7, 0.65]);
        else writeRgb(texel.color, [pixels[index] / 255, pixels[index + 1] / 255, pixels[index + 2] / 255], shade);
        texel.relief = shade === 0 ? 0 : 0.7 + ((tileHash >>> 8) & 15) / 50;
        texel.roughness = shade === 0 ? 0.9 : 0.22 + ((tileHash >>> 12) & 15) / 80;
    });
    return canvas.toTextureSet(3);
};
