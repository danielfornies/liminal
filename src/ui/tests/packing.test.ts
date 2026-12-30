import { packed, unpacked } from '../packing';

describe('packing', () => {
    test('gives back every file it was handed, by name', () => {
        const files = new Map([
            ['spaHall', new Uint8Array([1, 2, 3])],
            ['empty', new Uint8Array()],
            ['Île', new Uint8Array([255, 0])],
        ]);
        expect(unpacked(packed(files).buffer)).toEqual(files);
    });
});
