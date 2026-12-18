#ifdef USE_FOG
    gl_FragColor.rgb = applyAtmosphericFog(gl_FragColor.rgb, v_worldPosition);
#endif
