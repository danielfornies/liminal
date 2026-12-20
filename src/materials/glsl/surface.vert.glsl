{
    vec4 surfaceWorldPosition = modelMatrix * vec4(transformed, 1.0);
    v_worldPosition = surfaceWorldPosition.xyz;
    v_floorPlane = modelMatrix[3].y;
    v_reflectionCoordinates = u_reflectionMatrix * surfaceWorldPosition;
    v_objectPosition = transformed;
    v_objectNormal = objectNormal;
}
