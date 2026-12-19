varying vec3 v_worldPosition;

#ifdef SUN_SHADOWED
    uniform vec3 u_boxMin;
    uniform vec3 u_boxMax;
    uniform vec2 u_shear;

    // Past this distance from the eye a shadowed beam is outside the sun's shadow map, where it shows nothing.
    const float SHADOWED_REACH = 32.0;

    // How far the eye stands, across the ground, from the beam's axis.
    float distanceToAxis() {
        vec2 top = (u_boxMin.xz + u_boxMax.xz) * 0.5;
        vec2 along = u_shear * (u_boxMax.y - u_boxMin.y);
        float t = clamp(dot(cameraPosition.xz - top, along) / max(dot(along, along), 1e-4), 0.0, 1.0);
        return distance(cameraPosition.xz, top + along * t);
    }
#endif

void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    v_worldPosition = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
    #ifdef SUN_SHADOWED
        // Beyond the far plane, so the whole box is clipped and none of it is shaded.
        if (distanceToAxis() > SHADOWED_REACH) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    #endif
}
