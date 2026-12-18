uniform highp sampler2DArray u_atmosphere;
uniform vec4 u_atmosphereWindow;
uniform float u_hazeBase;

// One layer of the air at a world point (see `channels` in atmosphereBlend.ts): 0 sky fill and
// environment, 1 ground fill and reflection, 2 sun and exposure, 3 fog colour and density, 4 zenith and stars,
// 5 rain, steam, sand and dust, 6 ash, leaves, fireflies and how much wind reaches the place.
vec4 atmosphereLayer(vec2 position, float layer) {
    vec2 coordinates = (position - u_atmosphereWindow.xy) / u_atmosphereWindow.z;
    return texture(u_atmosphere, vec3(coordinates, layer));
}

// How brightly the haze at `position` is lit, as a factor on its colour: dark in an unlit wing, glowing
// under working lights. Far off, past the chunks the light field holds, the haze keeps its own colour.
float hazeLight(vec3 position, float distanceFromEye) {
    vec4 field = sampleLightField(position);
    float lit = clamp(field.a + dot(field.rgb, vec3(0.2126, 0.7152, 0.0722)) * 0.12, 0.07, 1.05);
    return mix(lit, 1.0, smoothstep(40.0, 64.0, distanceFromEye));
}

#define ATMOSPHERE_FOG_STEPS 6

// The haze between the eye and `position`, marched through every place the ray crosses: each stretch
// dims what lies behind it and adds its own lit haze, so looking from a dark street into a sandstorm
// shows the street's night first and the desert's glow beyond.
vec3 applyAtmosphericFog(vec3 color, vec3 position) {
    vec3 ray = position - cameraPosition;
    float rayLength = length(ray);
    float stepLength = rayLength / float(ATMOSPHERE_FOG_STEPS);
    float opticalDepth = 0.0;
    float transmittance = 1.0;
    vec3 scattered = vec3(0.0);
    for (int i = 0; i < ATMOSPHERE_FOG_STEPS; i++) {
        float along = (float(i) + 0.5) / float(ATMOSPHERE_FOG_STEPS);
        vec3 point = cameraPosition + ray * along;
        vec4 fog = atmosphereLayer(point.xz, 3.0);
        float thinning = exp(-max(point.y - u_hazeBase - 4.0, 0.0) * u_atmosphereWindow.w);
        opticalDepth += fog.a * thinning * stepLength;
        // Squared depth, as exponential-squared fog: clear near the eye, closing in quickly beyond.
        float remaining = exp(-opticalDepth * opticalDepth);
        scattered += (transmittance - remaining) * fog.rgb * hazeLight(point, rayLength * along);
        transmittance = remaining;
    }
    return color * transmittance + scattered;
}
