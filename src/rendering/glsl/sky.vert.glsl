varying vec3 v_direction;

void main() {
    v_direction = position;
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
