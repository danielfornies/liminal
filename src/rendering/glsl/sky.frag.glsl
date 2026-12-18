uniform float u_skyDistance;
varying vec3 v_direction;

float starHash(vec3 cell) {
    return fract(sin(dot(cell, vec3(12.9898, 78.233, 45.164))) * 43758.5453);
}

// The sky over each place: its zenith overhead, its own haze at the horizon. Looking across a border
// shows the other place's sky above it, seen through the haze in between.
void main() {
    vec3 direction = normalize(v_direction);
    float up = direction.y;
    // The zenith of the place beneath where the ray climbs through a layer of high air.
    float climb = up > 0.02 ? min(u_skyDistance, 70.0 / up) : u_skyDistance;
    vec4 zenith = atmosphereLayer(cameraPosition.xz + direction.xz * climb, 4.0);
    vec3 horizon = atmosphereLayer(cameraPosition.xz + direction.xz * u_skyDistance * 0.6, 3.0).rgb;
    vec3 background = mix(horizon, zenith.rgb, smoothstep(-0.02, 0.5, up));
    float star = step(0.9965, starHash(floor(direction * 520.0)));
    float twinkle = 0.6 + 0.4 * sin(u_time * 2.3 + starHash(floor(direction * 520.0) + 7.0) * 40.0);
    background += vec3(0.9, 0.93, 1.0) * star * twinkle * zenith.a * 1.6 * smoothstep(0.08, 0.35, up);
    gl_FragColor = vec4(applyAtmosphericFog(background, cameraPosition + direction * u_skyDistance), 1.0);
}
