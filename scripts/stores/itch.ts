/**
 * Checks that the built game, `dist/`, is within what itch.io takes of a game played in the browser
 * (https://itch.io/docs/creators/html5#zip-file-requirements), and says how much room is left:
 *
 *     node scripts/stores/itch.ts
 */
import { readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const folder = resolve(import.meta.dirname, '../../dist');
const megabyte = 1_000_000;

const files = readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .map((path) => ({ name: relative(folder, path), bytes: statSync(path).size }));

const measures = [
    { of: 'files', is: files.length, most: 1000 },
    { of: 'MB in all', is: files.reduce((sum, { bytes }) => sum + bytes, 0) / megabyte, most: 500 },
    { of: 'MB in the largest file', is: Math.max(...files.map(({ bytes }) => bytes)) / megabyte, most: 200 },
    { of: 'characters in the longest path', is: Math.max(...files.map(({ name }) => name.length)), most: 240 },
];
for (const { of, is, most } of measures) console.log(`${is > most ? '✗' : '✓'} ${Math.ceil(is)} of ${most} ${of}`);
if (!files.some(({ name }) => name === 'index.html')) throw new Error('There is no index.html');
if (measures.some(({ is, most }) => is > most)) process.exitCode = 1;
