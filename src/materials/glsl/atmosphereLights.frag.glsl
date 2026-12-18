// The air around this surface: its sky and ground fill and its sun, sampled off the surface towards
// the room it faces.
vec3 atmosphereNormal = inverseTransformDirection(geometryNormal, viewMatrix);
vec2 atmospherePoint = v_worldPosition.xz + atmosphereNormal.xz * 0.6;
vec4 airSky = atmosphereLayer(atmospherePoint, 0.0);
vec4 airGround = atmosphereLayer(atmospherePoint, 1.0);
vec3 airSun = atmosphereLayer(atmospherePoint, 2.0).rgb;
