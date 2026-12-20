// The grain every lit surface shares: see `grainTexture.ts` for what its channels hold.
uniform sampler2D u_grain;

// Metres one repeat of the grain covers close to, and metres its mottling spans, sampled a second time.
const float GRAIN_FINE_METERS = 0.8;
const float GRAIN_BROAD_METERS = 4.7;
// The value that means no change in each of the grain's channels, as it lies in the texture.
const float GRAIN_CENTRE = 128.0 / 255.0;

// The surface's directions along the two axes of `plane`, in view space, as their change across the screen
// shows them, with its normal: a tangent frame for a surface whose geometry carries none.
mat3 grainFrame(vec3 position, vec3 surfaceNormal, vec2 plane) {
    vec3 acrossX = cross(surfaceNormal, dFdx(position));
    vec3 acrossY = cross(dFdy(position), surfaceNormal);
    vec2 planeX = dFdx(plane);
    vec2 planeY = dFdy(plane);
    vec3 tangent = acrossY * planeX.x + acrossX * planeY.x;
    vec3 bitangent = acrossY * planeX.y + acrossX * planeY.y;
    float scale = inversesqrt(max(max(dot(tangent, tangent), dot(bitangent, bitangent)), 1e-30));
    return mat3(tangent * scale, bitangent * scale, surfaceNormal);
}
