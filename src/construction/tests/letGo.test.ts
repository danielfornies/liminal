import { BufferAttribute, BufferGeometry } from 'three';
import { letGoOnceDrawn } from '../buildChunk';

test('a geometry keeps its counts and nothing else once the graphics card has it', () => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(9), 3));
    geometry.setIndex(new BufferAttribute(new Uint16Array([0, 1, 2]), 1));
    letGoOnceDrawn(geometry);
    const { index } = geometry;
    const position = geometry.getAttribute('position') as BufferAttribute;
    expect(position.array.length).toBe(9);
    for (const attribute of [position, index]) (attribute as BufferAttribute).onUploadCallback();
    expect([position.array, position.count]).toEqual([new Float32Array(0), 3]);
    expect([index?.array, index?.count]).toEqual([new Uint16Array(0), 3]);
});
