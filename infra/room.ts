/**
 * Measures a built game against what the Static Web App's free plan holds, and says how much room is left:
 *
 *     node infra/room.ts dist
 *
 * Azure refuses a larger one with no more than `BadRequest`, after the whole upload, so `deploy.sh` asks here first.
 */
import { readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

/** 250 MB as Azure counts them, by plain file size. */
const mostBytes = 250 * 1024 * 1024;
/** With less than this left, it is time to make some. */
const littleBytes = 5_000_000;
const megabyte = 1_000_000;

const folder = resolve(process.argv[2] ?? 'dist');
const sizes = new Map<string, number>();
for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;

    const path = join(entry.parentPath, entry.name);
    const [part] = relative(folder, path).split(sep);
    sizes.set(part, (sizes.get(part) ?? 0) + statSync(path).size);
}
const bytes = [...sizes.values()].reduce((sum, size) => sum + size, 0);
const left = mostBytes - bytes;
const inMegabytes = (size: number): string => (size / megabyte).toFixed(1);

console.log(
    `The site is ${inMegabytes(bytes)} MB of the ${inMegabytes(mostBytes)} it may be: ${inMegabytes(left)} left.`,
);
for (const [part, size] of [...sizes].sort(([, a], [, b]) => b - a)) console.log(`${inMegabytes(size)} MB ${part}`);
if (left < littleBytes) console.error(left < 0 ? 'It does not fit.' : 'There is little room left.');
if (left < 0) process.exitCode = 1;
