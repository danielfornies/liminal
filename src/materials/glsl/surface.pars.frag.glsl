uniform sampler2D u_reflectionMap;
uniform float u_reflectionIntensity;
uniform float u_reflectionHeight;
uniform float u_surfaceReflection;
uniform float u_time;
uniform float u_causticsIntensity;
uniform float u_causticsWaterLevel;
varying vec4 v_reflectionCoordinates;
varying vec3 v_worldPosition;
varying vec3 v_objectPosition;
varying vec3 v_objectNormal;
// World height of the frame the surface was built in: a chunk's floor plane, which caustics measure from.
varying float v_floorPlane;

// Tileable water caustics after Dave Hoskins' "Tileable Water Caustic"; tiles every unit of `position`.
float causticPattern(vec2 position, float time) {
    vec2 p = mod(position * 6.28318, 6.28318) - 250.0;
    vec2 i = p;
    float c = 1.0;
    const float strength = 0.005;
    for (int n = 0; n < 4; n++) {
        float t = time * (1.0 - (3.5 / float(n + 1)));
        i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
        c += 1.0 / length(vec2(p.x / (sin(i.x + t) / strength), p.y / (cos(i.y + t) / strength)));
    }
    c /= 4.0;
    c = 1.17 - pow(c, 1.4);
    return pow(abs(c), 8.0);
}
