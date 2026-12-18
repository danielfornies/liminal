uniform mat4 u_reflectionMatrix;
varying vec4 v_reflectionCoordinates;
varying vec3 v_worldPosition;
varying float v_floorPlane;
#ifdef USE_SOLID_PATTERN
varying vec3 v_objectPosition;
#endif
