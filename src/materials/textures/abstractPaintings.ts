import { blobPath, fillEllipse, fillPolygon, type Painter, type Point } from './paintingKit';

const primaries = ['#c8281e', '#1c3a8a', '#e8c42a'] as const;
const bright = [
    ['#e8e0d0', '#c8281e', '#1c3a8a', '#e8c42a', '#101010'],
    ['#10141e', '#e8d8b0', '#d8402a', '#3a7a8a', '#e8a02a'],
    ['#f0e8d8', '#2a6a5a', '#d84a6a', '#f0b428', '#1a1a2a'],
    ['#2a1a4a', '#f06a4a', '#f4d878', '#58b8a8', '#f0e8f0'],
] as const;

/** Heavy black rules cutting a white ground into unequal cells, a few of them filled with a flat colour. */
export const paintGridBlocks: Painter = (context, random, width, height) => {
    context.fillStyle = '#ece8dc';
    context.fillRect(0, 0, width, height);
    const verticals = [0, ...Array.from({ length: random.integer(2, 4) }, () => random.range(0.1, 0.9)).sort(), 1];
    const horizontals = [0, ...Array.from({ length: random.integer(2, 4) }, () => random.range(0.1, 0.9)).sort(), 1];
    for (let column = 0; column < verticals.length - 1; column++)
        for (let row = 0; row < horizontals.length - 1; row++) {
            if (!random.chance(0.28)) continue;
            context.fillStyle = random.pick(primaries);
            context.fillRect(
                verticals[column] * width,
                horizontals[row] * height,
                (verticals[column + 1] - verticals[column]) * width,
                (horizontals[row + 1] - horizontals[row]) * height,
            );
        }
    context.fillStyle = '#101010';
    const rule = width * 0.014;
    for (const at of verticals.slice(1, -1)) context.fillRect(at * width - rule / 2, 0, rule, height);
    for (const at of horizontals.slice(1, -1)) context.fillRect(0, at * height - rule / 2, width, rule);
};

/** Rings within rings in loud colour, one great target or several smaller ones touching. */
export const paintTargets: Painter = (context, random, width, height) => {
    const palette = random.pick(bright);
    context.fillStyle = palette[0];
    context.fillRect(0, 0, width, height);
    const centres: Point[] = random.chance(0.5)
        ? [[width / 2, height / 2]]
        : [
              [width * 0.28, height * 0.3],
              [width * 0.7, height * 0.35],
              [width * 0.45, height * 0.74],
          ];
    for (const [index, [x, y]] of centres.entries()) {
        const radius =
            centres.length === 1 ? Math.min(width, height) * 0.46 : Math.min(width, height) * (0.26 - index * 0.02);
        const rings = random.integer(4, 7);
        for (let ring = rings; ring > 0; ring--) {
            context.fillStyle = palette[1 + ((ring + index) % 4)];
            context.beginPath();
            context.arc(x, y, (radius * ring) / rings, 0, Math.PI * 2);
            context.fill();
        }
    }
};

/** Parallel bands rippling across the picture so that the eye cannot hold them still. */
export const paintOpWaves: Painter = (context, random, width, height) => {
    const [first, second] = random.pick([
        ['#f4f0e8', '#101014'],
        ['#f0e8d0', '#c8281e'],
        ['#101828', '#e8e0c8'],
        ['#1c3a8a', '#f4f0e8'],
    ] as const);
    context.fillStyle = first;
    context.fillRect(0, 0, width, height);
    const bands = random.integer(14, 22);
    const [length, depth, squeeze, phase] = [
        random.range(0.012, 0.02),
        random.range(0.35, 0.7),
        random.range(0.5, 1.5),
        random.range(0, 6),
    ];
    const edge = (band: number, x: number) => {
        const t = band / bands;
        const bulge = Math.sin(x * length * 8 + phase) * Math.sin(t * Math.PI * squeeze * 2 + phase) * depth;
        return height * (t + bulge / bands);
    };
    context.fillStyle = second;
    for (let band = -1; band < bands; band += 2) {
        context.beginPath();
        for (let x = 0; x <= width; x += 3) context[x === 0 ? 'moveTo' : 'lineTo'](x, edge(band, x));
        for (let x = width; x >= 0; x -= 3) context.lineTo(x, edge(band + 1, x));
        context.fill();
    }
};

/** A broken subject seen from every side at once, in ochre, grey and umber, hung on black lines. */
export const paintFacets: Painter = (context, random, width, height) => {
    const palette = random.pick([
        ['#c8a060', '#8a6a3a', '#4a3a2a', '#9a9a94', '#d8d0b8'],
        ['#6a7a8a', '#2a3a4a', '#b8b0a0', '#8a6a4a', '#d0c8b0'],
        ['#a8643a', '#4a3a30', '#c8b890', '#6a6a5a', '#e0d0a8'],
    ]);
    context.fillStyle = '#d8d0b8';
    context.fillRect(0, 0, width, height);
    const [cx, cy] = [width * random.range(0.4, 0.6), height * random.range(0.4, 0.6)];
    for (let facet = 0; facet < 70; facet++) {
        const spread = facet < 20 ? 0.6 : 0.25;
        const [x, y] = [cx + random.range(-width, width) * spread, cy + random.range(-height, height) * spread];
        const size = random.range(width * 0.06, width * (facet < 20 ? 0.35 : 0.2));
        const turn = random.range(0, Math.PI);
        const points: Point[] = Array.from({ length: random.integer(3, 4) }, (_, corner): Point => {
            const angle = turn + (corner / 4) * Math.PI * 2 + random.range(-0.5, 0.5);
            return [
                x + Math.cos(angle) * size * random.range(0.4, 1),
                y + Math.sin(angle) * size * random.range(0.4, 1),
            ];
        });
        fillPolygon(context, points, random.pick(palette));
        if (random.chance(0.4)) {
            context.strokeStyle = '#18140e';
            context.lineWidth = random.range(1.5, 4);
            context.beginPath();
            context.moveTo(...points[0]);
            context.lineTo(...points[2]);
            context.stroke();
        }
    }
    context.strokeStyle = '#18140e';
    context.lineWidth = 3;
    for (let line = 0; line < 6; line++) {
        context.beginPath();
        context.moveTo(random.range(0, width), 0);
        context.lineTo(random.range(0, width), height);
        context.stroke();
    }
};

/** Bars, discs and a cross tilted against one another and left floating on a white ground. */
export const paintFloatingShapes: Painter = (context, random, width, height) => {
    context.fillStyle = '#ece8dc';
    context.fillRect(0, 0, width, height);
    const palette = ['#101010', '#c8281e', '#1c3a8a', '#e8c42a', '#101010'];
    const tilt = random.range(-0.6, 0.6);
    for (let shape = 0; shape < random.integer(6, 10); shape++) {
        const [x, y] = [width * random.range(0.12, 0.88), height * random.range(0.12, 0.88)];
        const size = Math.min(width, height) * random.range(0.1, 0.34);
        context.save();
        context.translate(x, y);
        context.rotate(tilt + random.range(-0.3, 0.3));
        context.fillStyle = random.pick(palette);
        const kind = random.pick(['bar', 'bar', 'square', 'disc', 'cross', 'line'] as const);
        if (kind === 'bar') context.fillRect(-size, -size * 0.1, size * 2, size * 0.2);
        else if (kind === 'square') context.fillRect(-size * 0.5, -size * 0.5, size, size * random.range(0.5, 1));
        else if (kind === 'disc') {
            context.beginPath();
            context.arc(0, 0, size * 0.4, 0, Math.PI * 2);
            context.fill();
        } else if (kind === 'cross') {
            context.fillRect(-size * 0.6, -size * 0.08, size * 1.2, size * 0.16);
            context.fillRect(-size * 0.08, -size * 0.6, size * 0.16, size * 1.2);
        } else context.fillRect(-size * 1.2, -1.5, size * 2.4, 3);
        context.restore();
    }
};

/** Poured paint, swirled and layered in pools with a thin skin of white between them. */
export const paintPours: Painter = (context, random, width, height) => {
    const palette = random.pick(bright);
    context.fillStyle = palette[0];
    context.fillRect(0, 0, width, height);
    for (let pool = 0; pool < random.integer(6, 9); pool++) {
        const [x, y] = [width * random.range(0.1, 0.9), height * random.range(0.1, 0.9)];
        const size = Math.min(width, height) * random.range(0.18, 0.4);
        context.fillStyle = '#f4f0e6';
        blobPath(context, random, [x, y], [size * 1.06, size * 0.9], 0.3, 9);
        context.fill();
        context.fillStyle = random.pick(palette.slice(1));
        blobPath(context, random, [x, y], [size, size * 0.85], 0.3, 9);
        context.fill();
        context.fillStyle = random.pick(palette.slice(1));
        blobPath(context, random, [x + size * 0.1, y], [size * 0.55, size * 0.4], 0.35, 7);
        context.fill();
    }
    context.lineCap = 'round';
    for (let run = 0; run < 5; run++) {
        context.strokeStyle = random.pick(palette.slice(1));
        context.lineWidth = random.range(3, 8);
        context.beginPath();
        const [x, y] = [random.range(0, width), random.range(0, height)];
        context.moveTo(x, y);
        context.bezierCurveTo(
            x + random.range(-120, 120),
            y + random.range(-60, 60),
            x + random.range(-120, 120),
            y + random.range(-60, 60),
            x + random.range(-160, 160),
            y + random.range(-80, 80),
        );
        context.stroke();
    }
};

/** A field of tiny separate dots that blend, from far enough away, into a sky and a sun and a sea. */
export const paintDots: Painter = (context, random, width, height) => {
    const palettes = [
        {
            sky: [
                [0.1, 0.35, 0.8],
                [0.95, 0.6, 0.35],
            ],
            ground: [0.12, 0.3, 0.55],
            sun: [1, 0.85, 0.3],
        },
        {
            sky: [
                [0.25, 0.2, 0.55],
                [0.95, 0.45, 0.4],
            ],
            ground: [0.1, 0.4, 0.4],
            sun: [1, 0.9, 0.6],
        },
        {
            sky: [
                [0.15, 0.5, 0.45],
                [0.9, 0.85, 0.5],
            ],
            ground: [0.45, 0.22, 0.3],
            sun: [0.95, 0.4, 0.3],
        },
    ] as const;
    const palette = random.pick(palettes);
    const horizon = height * random.range(0.5, 0.62);
    const sun: Point = [width * random.range(0.3, 0.7), horizon * random.range(0.5, 0.8)];
    context.fillStyle = '#efe8d4';
    context.fillRect(0, 0, width, height);
    const count = Math.round((width * height) / 26);
    for (let dot = 0; dot < count; dot++) {
        const [x, y] = [random.range(0, width), random.range(0, height)];
        let colour: readonly number[];
        if (y < horizon) {
            const t = y / horizon;
            colour = palette.sky[0].map((from, channel) => from + (palette.sky[1][channel] - from) * t * t);
            if (Math.hypot(x - sun[0], y - sun[1]) < width * 0.08) colour = palette.sun;
        } else {
            const wave = Math.sin(x / 18 + (y - horizon) / 5);
            colour = palette.ground.map((value) =>
                Math.max(0, Math.min(1, value + wave * 0.12 + (random.next() - 0.5) * 0.2)),
            );
        }
        const [red, green, blue] = colour.map((value) =>
            Math.round(Math.max(0, Math.min(1, value + (random.next() - 0.5) * 0.12)) * 255),
        );
        context.fillStyle = `rgb(${red}, ${green}, ${blue})`;
        context.beginPath();
        context.arc(x, y, random.range(1.6, 3.2), 0, Math.PI * 2);
        context.fill();
    }
};

/** Stacked chevrons in hard colour, a zigzag of bands cut clean from edge to edge. */
export const paintChevrons: Painter = (context, random, width, height) => {
    const palette = random.pick(bright);
    const bands = random.integer(7, 13);
    const depth = height * random.range(0.1, 0.3);
    const tip = width * random.range(0.35, 0.65);
    for (let band = -3; band < bands; band++) {
        const top = (band / bands) * height;
        const thick = height / bands;
        fillPolygon(
            context,
            [
                [0, top],
                [tip, top + depth],
                [width, top],
                [width, top + thick],
                [tip, top + thick + depth],
                [0, top + thick],
            ],
            palette[(band + 3) % palette.length],
        );
    }
    context.fillStyle = palette[0];
    context.fillRect(0, 0, width, 0);
};

/** Soft-edged amoebae and thin looping lines on a flat ground: shapes from the bottom of a pond. */
export const paintBiomorphs: Painter = (context, random, width, height) => {
    const palette = random.pick(bright);
    context.fillStyle = palette[random.pick([0, 0, 4])];
    context.fillRect(0, 0, width, height);
    for (let blob = 0; blob < random.integer(4, 7); blob++) {
        const size = Math.min(width, height) * random.range(0.1, 0.24);
        const colour = random.pick(palette.slice(1));
        context.fillStyle = colour;
        blobPath(
            context,
            random,
            [width * random.range(0.1, 0.9), height * random.range(0.1, 0.9)],
            [size * random.range(0.8, 1.5), size],
            0.3,
            6,
        );
        context.fill();
    }
    context.strokeStyle = '#101010';
    context.lineWidth = random.range(2, 3.5);
    context.lineCap = 'round';
    for (let line = 0; line < random.integer(3, 5); line++) {
        context.beginPath();
        context.moveTo(random.range(0, width), random.range(0, height));
        for (let turn = 0; turn < 3; turn++)
            context.bezierCurveTo(
                random.range(0, width),
                random.range(0, height),
                random.range(0, width),
                random.range(0, height),
                random.range(0, width),
                random.range(0, height),
            );
        context.stroke();
    }
    context.fillStyle = '#101010';
    for (let dot = 0; dot < random.integer(5, 9); dot++)
        fillEllipse(
            context,
            [random.range(0, width), random.range(0, height)],
            [random.range(3, 8), random.range(3, 8)],
            '#101010',
        );
};
