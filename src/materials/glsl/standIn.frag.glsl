uniform vec3 u_sunDirection;
// The stand-in's own fill from the room environment, as a factor on its place's environment intensity.
uniform float u_environmentFill;
varying vec3 v_albedo;
varying vec2 v_light;
varying float v_presence;
varying vec3 v_worldPosition;
varying vec3 v_worldNormal;

float bayer2(vec2 cell) {
    cell = floor(cell);
    return fract(cell.x / 2.0 + cell.y * cell.y * 0.75);
}

// A 4×4 ordered dither threshold in [0, 1).
float bayer(vec2 cell) {
    return bayer2(cell * 0.5) * 0.25 + bayer2(cell);
}

void main() {
    if (v_presence < 1.0 && bayer(gl_FragCoord.xy) >= v_presence) discard;

    vec3 normal = normalize(v_worldNormal);
    // The air of the place this surface faces, as the surface shader reads it.
    vec2 point = v_worldPosition.xz + normal.xz * 0.6;
    vec4 sky = atmosphereLayer(point, 0.0);
    vec4 ground = atmosphereLayer(point, 1.0);
    vec3 sun = atmosphereLayer(point, 2.0).rgb;
    vec3 fill = mix(ground.rgb, sky.rgb, 0.5 * normal.y + 0.5) * v_light.x;
    vec3 direct = sun * max(dot(normal, u_sunDirection), 0.0) * v_light.y;
    vec3 environment = vec3(u_environmentFill * sky.a * v_light.x);
    vec3 color = v_albedo * ((fill + direct) * RECIPROCAL_PI + environment);
    gl_FragColor = vec4(applyAtmosphericFog(color, v_worldPosition), 1.0);
}
