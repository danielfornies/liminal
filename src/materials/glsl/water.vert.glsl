#include <fog_pars_vertex>

uniform mat4 u_reflectionMatrix;
varying vec4 v_reflectionCoordinates;
varying vec3 v_worldPosition;

void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    v_worldPosition = worldPosition.xyz;
    v_reflectionCoordinates = u_reflectionMatrix * worldPosition;
    vec4 mvPosition = viewMatrix * worldPosition;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
}
