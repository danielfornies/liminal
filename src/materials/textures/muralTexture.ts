import { hash, SeededRandom } from '../../shared/random';
import { writeRgb } from './colors';
import { type Canvas2D, fillEllipse, fillPolygon, type Painter, type Point } from './paintingKit';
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

const paintDepths: Painter = (context, random, width, height) => {
    const gradient = context.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, muralColors.sky);
    gradient.addColorStop(0.35, muralColors.sea);
    gradient.addColorStop(1, muralColors.deep);
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
    context.fillStyle = muralColors.white;
    context.globalAlpha = 0.16;
    for (let shaft = 0; shaft < 6; shaft++) {
        const x = width * random.range(0, 1);
        const spread = width * random.range(0.02, 0.06);
        fillPolygon(
            context,
            [
                [x, 0],
                [x + spread, 0],
                [x + spread * 2 - height * 0.4, height],
                [x - height * 0.4, height],
            ],
            muralColors.white,
        );
    }
    context.globalAlpha = 1;
};

/** Weed and coral standing up from the sea bed. */
const paintReef: Painter = (context, random, width, height) => {
    context.lineCap = 'round';
    for (let stalk = 0; stalk < 26; stalk++) {
        const x = width * random.range(0, 1);
        const reach = height * random.range(0.12, 0.42);
        const lean = random.range(-0.3, 0.3) * reach;
        context.strokeStyle = random.pick([muralColors.red, muralColors.ember, '#3d8a5a', '#1f5c50', muralColors.sun]);
        context.lineWidth = height * random.range(0.018, 0.035);
        for (const branch of random.chance(0.5) ? [-1, 0, 1] : [0]) {
            context.beginPath();
            context.moveTo(x, height);
            context.quadraticCurveTo(
                x + lean,
                height - reach * 0.5,
                x + lean * 0.4 + branch * reach * 0.35,
                height - reach * (branch ? 0.75 : 1),
            );
            context.stroke();
        }
    }
    context.fillStyle = muralColors.cream;
    context.fillRect(0, height * 0.96, width, height * 0.04);
};

const paintShoal: Painter = (context, random, width, height) => {
    const colors = [muralColors.sun, muralColors.white, muralColors.red, muralColors.ember];
    for (let fish = 0; fish < 13; fish++) {
        const [x, y] = [width * random.range(0.05, 0.95), height * random.range(0.12, 0.7)];
        const length = height * random.range(0.1, 0.24);
        const facing = fish % 4 ? 1 : -1;
        const color = random.pick(colors);
        fillEllipse(context, [x, y], [length * 0.5, length * 0.22], color);
        fillPolygon(
            context,
            [
                [x - facing * length * 0.35, y],
                [x - facing * length * 0.75, y - length * 0.24],
                [x - facing * length * 0.75, y + length * 0.24],
            ],
            color,
        );
        context.fillStyle = muralColors.deep;
        context.fillRect(x - length * 0.05, y - length * 0.2, length * 0.09, length * 0.4);
        fillEllipse(context, [x + facing * length * 0.32, y - length * 0.04], [4, 4], muralColors.deep);
    }
};

/** An octopus sunk in the middle of the picture, its arms curling out across it. */
const paintOctopus: Painter = (context, random, width, height) => {
    const [x, y] = [width * random.range(0.35, 0.65), height * 0.45];
    context.strokeStyle = muralColors.red;
    context.lineCap = 'round';
    for (let arm = 0; arm < 8; arm++) {
        const side = arm < 4 ? -1 : 1;
        const reach = height * (0.28 + (arm % 4) * 0.13);
        context.lineWidth = height * 0.045;
        context.beginPath();
        context.moveTo(x + side * height * 0.05, y + height * 0.08);
        context.bezierCurveTo(
            x + side * reach,
            y + height * (0.4 - (arm % 4) * 0.12),
            x + side * reach * 1.3,
            y + height * 0.1,
            x + side * reach * 1.1,
            y + height * (0.34 - (arm % 4) * 0.13),
        );
        context.stroke();
    }
    fillEllipse(context, [x, y - height * 0.06], [height * 0.13, height * 0.18], muralColors.red);
    for (const side of [-1, 1]) {
        fillEllipse(context, [x + side * height * 0.055, y], [height * 0.032, height * 0.036], muralColors.cream);
        fillEllipse(context, [x + side * height * 0.055, y], [height * 0.014, height * 0.02], muralColors.deep);
    }
};

/** Water lilies on a still pond, reeds behind them. */
const paintPond: Painter = (context, random, width, height) => {
    context.fillStyle = '#e8dcb4';
    context.fillRect(0, 0, width, height);
    fillEllipse(
        context,
        [width * random.range(0.3, 0.7), height * 0.3],
        [height * 0.2, height * 0.2],
        muralColors.ember,
    );
    context.fillStyle = '#3f8f86';
    context.fillRect(0, height * 0.62, width, height);
    context.lineCap = 'round';
    for (let reed = 0; reed < 46; reed++) {
        const x = width * random.range(0, 1);
        const top = height * random.range(0.08, 0.45);
        context.strokeStyle = random.pick(['#2f6a4a', '#4c8a50', '#1f4f40']);
        context.lineWidth = height * 0.014;
        context.beginPath();
        context.moveTo(x, height * 0.7);
        context.quadraticCurveTo(x, top + height * 0.2, x + random.range(-0.06, 0.06) * height, top);
        context.stroke();
    }
    for (let pad = 0; pad < 18; pad++) {
        const at: Point = [width * random.range(0, 1), height * random.range(0.72, 0.96)];
        const size = height * random.range(0.05, 0.1);
        fillEllipse(context, at, [size, size * 0.36], random.pick(['#1f5c50', '#2f7a58']));
        if (random.chance(0.35))
            for (const lean of [-1, 0, 1])
                fillEllipse(
                    context,
                    [at[0] + lean * size * 0.28, at[1] - size * 0.35],
                    [size * 0.16, size * 0.38],
                    lean ? '#e8a8b0' : muralColors.white,
                    lean * 0.5,
                );
    }
};

/** A heron on one leg: a long neck in an S, a grey wing and a bill like a blade. */
const paintHerons: Painter = (context, random, width, height) => {
    for (const place of [0.2, 0.52, 0.8]) {
        const x = width * (place + random.range(-0.05, 0.05));
        const facing = random.pick([-1, 1]);
        const size = height * random.range(0.62, 0.8);
        const foot = height * 0.82;
        const at = (dx: number, dy: number): Point => [x + dx * facing * size, foot - dy * size];
        context.strokeStyle = muralColors.deep;
        context.lineWidth = size * 0.016;
        context.beginPath();
        context.moveTo(...at(0, 0));
        context.lineTo(...at(0, 0.42));
        context.moveTo(...at(0.02, 0.42));
        context.lineTo(...at(0.1, 0.28));
        context.lineTo(...at(0.02, 0.2));
        context.stroke();
        fillEllipse(context, at(-0.05, 0.5), [size * 0.22, size * 0.1], muralColors.white, facing * 0.35);
        fillEllipse(context, at(-0.1, 0.49), [size * 0.2, size * 0.06], '#6d8fa3', facing * 0.45);
        context.strokeStyle = muralColors.white;
        context.lineWidth = size * 0.05;
        context.beginPath();
        context.moveTo(...at(0.1, 0.56));
        context.bezierCurveTo(...at(0.32, 0.66), ...at(0, 0.76), ...at(0.14, 0.9));
        context.stroke();
        fillEllipse(context, at(0.15, 0.91), [size * 0.05, size * 0.033], muralColors.white);
        fillPolygon(context, [at(0.18, 0.93), at(0.36, 0.88), at(0.18, 0.89)], muralColors.ember);
    }
};

/** Divers in a row caught one after the next as they fall, from the board to the water. */
const paintDivers: Painter = (context, _random, width, height) => {
    context.fillStyle = muralColors.cream;
    context.fillRect(0, 0, width, height);
    [muralColors.sky, muralColors.sea, muralColors.deep].forEach((color, band) => {
        context.fillStyle = color;
        context.fillRect(0, height * (0.72 + band * 0.1), width, height);
    });
    fillEllipse(context, [width * 0.82, height * 0.3], [height * 0.22, height * 0.22], muralColors.sun);
    context.fillStyle = muralColors.red;
    context.fillRect(0, height * 0.37, width * 0.13, height * 0.035);
    const places = [
        [0.1, 0.16, -1.35],
        [0.24, 0.16, -0.55],
        [0.4, 0.2, 0.2],
        [0.54, 0.36, 0.8],
        [0.64, 0.6, 1.3],
    ] as const;
    for (const [index, [x, y, turn]] of places.entries()) {
        context.save();
        context.translate(width * x, height * y);
        context.rotate(turn);
        const color = index % 2 ? muralColors.deep : muralColors.red;
        const size = height * 0.4;
        fillEllipse(context, [0, 0], [size * 0.26, size * 0.115], '#a8623a');
        fillEllipse(context, [-size * 0.06, 0], [size * 0.17, size * 0.12], color);
        fillEllipse(context, [size * 0.32, 0], [size * 0.09, size * 0.085], '#a8623a');
        for (const [from, length] of [
            [0.2, 0.4],
            [-0.52, 0.32],
        ]) {
            context.fillStyle = '#a8623a';
            context.fillRect(size * from, -size * 0.04, size * length, size * 0.08);
        }
        context.restore();
    }
};

/** A dolphin arched in mid-leap about `[dolphin, y]`, on a mural `height` tall. */
const paintDolphin = (context: Canvas2D, [dolphin, y]: Point, height: number): void => {
    context.strokeStyle = muralColors.deep;
    context.lineCap = 'round';
    context.lineWidth = height * 0.085;
    context.beginPath();
    context.arc(dolphin, y + height * 0.1, height * 0.2, Math.PI * 1.15, Math.PI * 1.8);
    context.stroke();
    const tail = dolphin - height * 0.21;
    fillPolygon(
        context,
        [
            [tail, y],
            [tail - height * 0.09, y + height * 0.09],
            [tail + height * 0.06, y + height * 0.09],
        ],
        muralColors.deep,
    );
    const snout = dolphin + height * 0.17;
    fillPolygon(
        context,
        [
            [snout - height * 0.02, y - height * 0.06],
            [snout + height * 0.06, y + height * 0.06],
            [snout - height * 0.05, y + height * 0.04],
        ],
        muralColors.deep,
    );
    fillPolygon(
        context,
        [
            [dolphin - height * 0.05, y - height * 0.12],
            [dolphin - height * 0.05, y - height * 0.23],
            [dolphin + height * 0.05, y - height * 0.12],
        ],
        muralColors.deep,
    );
    fillEllipse(context, [snout - height * 0.045, y - height * 0.03], [6, 6], muralColors.white);
};

/** A Roman floor stood up on the wall: a sea beast in a ring of plait, dolphins either side. */
const paintMedallion: Painter = (context, _random, width, height) => {
    context.fillStyle = muralColors.cream;
    context.fillRect(0, 0, width, height);
    context.strokeStyle = '#2a2f33';
    context.lineWidth = 16;
    context.strokeRect(24, 24, width - 48, height - 48);
    context.strokeStyle = muralColors.red;
    context.lineWidth = 8;
    context.strokeRect(48, 48, width - 96, height - 96);
    const [x, y] = [width / 2, height / 2];
    for (const [radius, color] of [
        [0.4, '#2a2f33'],
        [0.37, muralColors.sun],
        [0.33, '#2a2f33'],
        [0.31, muralColors.white],
    ] as const)
        fillEllipse(context, [x, y], [height * radius, height * radius], color);
    for (let ray = 0; ray < 24; ray++) {
        const angle = (ray / 24) * Math.PI * 2;
        const at = (turn: number, reach: number): Point => [
            x + Math.cos(angle + turn) * height * reach,
            y + Math.sin(angle + turn) * height * reach,
        ];
        fillPolygon(context, [at(-0.12, 0.31), at(0, 0.22), at(0.12, 0.31)], muralColors.sea);
    }
    fillEllipse(context, [x, y], [height * 0.13, height * 0.15], '#b98a5c');
    for (let lock = 0; lock < 14; lock++) {
        const angle = (lock / 14) * Math.PI * 2;
        const at: Point = [x + Math.cos(angle) * height * 0.16, y + Math.sin(angle) * height * 0.18];
        fillEllipse(context, at, [height * 0.05, height * 0.022], '#3d6a5c', angle + 0.5);
    }
    for (const side of [-1, 1]) {
        fillEllipse(context, [x + side * height * 0.05, y - height * 0.03], [8, 6], '#2a2f33');
        paintDolphin(context, [x + side * height * 0.64, y], height);
    }
    context.fillStyle = '#2a2f33';
    context.fillRect(x - height * 0.045, y + height * 0.06, height * 0.09, 6);
};

const scenes: Record<MuralScene, readonly Painter[]> = {
    sunrise: [paintSky, paintBanner, paintSun, paintBirds, paintWaves, paintSwimmers],
    reef: [paintDepths, paintReef, paintShoal, paintOctopus],
    herons: [paintPond, paintHerons],
    divers: [paintDivers],
    medallion: [paintMedallion],
};

/** What a mural shows, from its ground to what stands before it. */
export type MuralScene = 'sunrise' | 'reef' | 'herons' | 'divers' | 'medallion';

const composition = (scene: MuralScene, seed: number, columns: number, rows: number): Uint8ClampedArray => {
    const context = new OffscreenCanvas(columns, rows).getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('2D canvas unavailable');

    const random = new SeededRandom(seed);
    for (const paint of scenes[scene]) paint(context, random, columns, rows);
    return context.getImageData(0, 0, columns, rows).data;
};

/** Lays a painted picture again in glossy, slightly irregular tiles of smalt `tilePixels` across. */
export const layAsSmalt = (
    seed: number,
    pixels: Uint8ClampedArray,
    columns: number,
    rows: number,
    tilePixels: number,
): TextureSet => {
    const canvas = new TexelCanvas(columns, rows).paint((texel, { fx, fy }) => {
        const tileX = Math.floor(fx / tilePixels);
        const tileY = Math.floor(fy / tilePixels);
        const tileHash = hash(seed, tileX, tileY);
        const grout = 0.8 + ((tileHash >>> 4) & 7) * 0.12;
        const localX = fx - tileX * tilePixels + 0.5;
        const localY = fy - tileY * tilePixels + 0.5;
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

/** A smalt mosaic as the baths of the last century had: a seeded composition of `scene`, laid in tiles. */
export const muralTexture = (seed: number, scene: MuralScene = 'sunrise', columns = 1024, rows = 512): TextureSet =>
    layAsSmalt(seed, composition(scene, seed, columns, rows), columns, rows, 8);
