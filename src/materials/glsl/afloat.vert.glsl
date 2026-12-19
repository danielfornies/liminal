// Runs after `begin_vertex`: toys left in a pool ride its water. Every point goes where the water under it goes,
// so a toy heaves on the swell, tips as a crest passes beneath it, sways to and fro with the water's own circling
// under each wave, rocks on the rings of a splash nearby, and wanders as the pool's skin creeps slowly about.
// All of it is far longer than a toy, so each one moves nearly whole, as a floating thing does.
#ifdef USE_AFLOAT
{
    vec2 afloatAt = (modelMatrix * vec4(transformed, 1.0)).xz;
    // The swell the water's surface shows (see `waterNormal` in `water.frag.glsl`), with the same slow warp of its crests.
    vec2 afloatWarped = afloatAt + 0.22 * vec2(sin(afloatAt.y * 0.63 + u_time * 0.21), cos(afloatAt.x * 0.71 - u_time * 0.17));
    vec3 afloatSwell = swellMotion(afloatWarped, normalize(vec2(1.0, 0.3)), 1.7, 0.014)
        + swellMotion(afloatWarped, normalize(vec2(-0.4, 1.0)), 2.6, 0.011)
        + swellMotion(afloatAt, normalize(vec2(0.7, -0.8)), 4.3, 0.007);
    // A drift of a few centimetres, over a minute or two, as warm water turns over in a still hall.
    float afloatDrift = u_time * 0.05;
    vec2 afloatWander = vec2(
        sin(afloatDrift * 1.3 + afloatAt.y * 0.04) + 0.5 * sin(afloatDrift * 2.9 + 1.7),
        cos(afloatDrift * 1.1 + afloatAt.x * 0.04) + 0.5 * cos(afloatDrift * 2.3 + 0.4)
    ) * 0.045;
    transformed += afloatSwell * 1.6 + vec3(afloatWander.x, rippleHeight(afloatAt) * 2.5, afloatWander.y);
}
#endif
