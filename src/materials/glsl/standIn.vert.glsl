// What the stand-in's surface is and how it is lit: its colour from far off, the share of its place's sky
// and ground fill that reaches it, and whether the sun does.
attribute vec3 a_albedo;
attribute vec2 a_light;
// From 0 to 1: how much of the stand-in is there, while it dissolves in or out.
attribute float a_presence;
varying vec3 v_albedo;
varying vec2 v_light;
varying float v_presence;
varying vec3 v_worldPosition;
varying vec3 v_worldNormal;

void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    v_worldPosition = world.xyz;
    v_worldNormal = normalize(mat3(modelMatrix) * normal);
    v_albedo = a_albedo;
    v_light = a_light;
    v_presence = a_presence;
    gl_Position = projectionMatrix * viewMatrix * world;
}
