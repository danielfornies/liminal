uniform mat4 u_reflectionMatrix;
varying vec4 v_reflectionCoordinates;
varying vec3 v_worldPosition;
varying float v_floorPlane;
// Position and normal in the surface's own frame: a chunk's, a door's.
varying vec3 v_objectPosition;
varying vec3 v_objectNormal;
